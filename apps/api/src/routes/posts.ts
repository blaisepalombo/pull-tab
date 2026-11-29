import { POST_PHOTO_MAX_BYTES, type CreatePostRequest, type ReportRequest } from '@app/shared';
import { createRoute, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { optionalUser, requireUser } from '../auth/middleware';
import type { ActionKind, AppEnv } from '../context';
import { ApiProblem } from '../lib/errors';
import {
  CreatePostRequestSchema,
  FeedEntrySchema,
  FeedPageSchema,
  FeedQuerySchema,
  HiddenUserPageSchema,
  HidesQuerySchema,
  PhotoIdPathSchema,
  PostIdPathSchema,
  PostPhotoUploadSchema,
  ReportRequestSchema,
  UserIdPathSchema,
} from '../schemas';
import { listFeed } from '../services/feed';
import { hideUser, listHides, reportPost, unhideUser } from '../services/moderation';
import { servedPhoto, uploadPostPhoto } from '../services/postPhotos';
import { createPost, deletePost } from '../services/posts';
import { bearer, errorResponses, jsonBody, router } from './common';

const MINUTE = '60';

/** A per-user limit for a feed action; 429 with Retry-After when it's used up. */
function limiter(c: Context<AppEnv>, kind: ActionKind | 'log') {
  return async () => {
    const userId = c.var.user.id;
    const ok = kind === 'log' ? await c.var.deps.logRateLimiter(c.env, userId) : await c.var.deps.actionRateLimiter(c.env, kind, userId);
    if (!ok) {
      c.header('Retry-After', MINUTE);
      throw new ApiProblem(429, 'rate_limited', 'Too many at once. Try again in a minute.');
    }
  };
}

const origin = (c: Context<AppEnv>) => new URL(c.req.url).origin;

/** Work that can finish after the response. Without an execution context (tests) it just runs. */
function later(c: Context<AppEnv>, work: Promise<unknown>): void {
  try {
    c.executionCtx.waitUntil(work);
  } catch {
    void work;
  }
}

const feedRoute = createRoute({
  method: 'get',
  path: '/feed',
  tags: ['Feed'],
  summary: 'The feed: posts, newest first',
  description:
    'Shared logs (D-39), newest first, paged with a cursor. No counts and never a location. Guests can read it; signed in, ' +
    "people you've hidden are left out, and your own posts have isMine.",
  middleware: [optionalUser] as const,
  request: { query: FeedQuerySchema },
  responses: {
    200: { description: 'A page of the feed', content: { 'application/json': { schema: FeedPageSchema } } },
    ...errorResponses(400),
  },
});

const createPostRoute = createRoute({
  method: 'post',
  path: '/posts',
  tags: ['Feed'],
  summary: 'Share a log',
  description:
    'One post per log (D-39). Send `log` too when the server may not have the log yet: it is created in the same request. ' +
    'Resending returns the same post with 200. 409 already_posted: this drink was posted in the last day (details.postId). ' +
    '400 note_not_allowed: details.note is too_long, link or blocked_word.',
  security: bearer,
  middleware: [requireUser] as const,
  request: { body: jsonBody(CreatePostRequestSchema) },
  responses: {
    201: { description: 'Posted', content: { 'application/json': { schema: FeedEntrySchema } } },
    200: { description: 'This log was already posted', content: { 'application/json': { schema: FeedEntrySchema } } },
    ...errorResponses(400, 401, 404, 409, 429),
  },
});

const deletePostRoute = createRoute({
  method: 'delete',
  path: '/posts/{postId}',
  tags: ['Feed'],
  summary: 'Delete your post',
  description: 'The log and its rating stay in your collection. The photo is removed.',
  security: bearer,
  middleware: [requireUser] as const,
  request: { params: PostIdPathSchema },
  responses: { 204: { description: 'Deleted' }, ...errorResponses(401, 404) },
});

const reportRoute = createRoute({
  method: 'post',
  path: '/posts/{postId}/report',
  tags: ['Feed'],
  summary: 'Report a post, its note or its photo',
  description: 'Goes to the review queue (D-21). Reporting the same thing again changes nothing.',
  security: bearer,
  middleware: [requireUser] as const,
  request: { params: PostIdPathSchema, body: jsonBody(ReportRequestSchema) },
  responses: { 204: { description: 'Reported' }, ...errorResponses(400, 401, 404, 429) },
});

const uploadPhotoRoute = createRoute({
  method: 'post',
  path: '/posts/photos',
  tags: ['Feed'],
  summary: 'Upload a photo for a post',
  description:
    `A JPEG body (Content-Type image/jpeg), at most ${POST_PHOTO_MAX_BYTES} bytes, 320 to 4096 pixels on a side. Metadata ` +
    '(Exif, GPS, XMP, comments) is removed before it is stored. Attach it with POST /posts within an hour.',
  security: bearer,
  middleware: [requireUser] as const,
  request: { body: { content: { 'image/jpeg': { schema: z.string().openapi({ format: 'binary' }) } }, required: true } },
  responses: {
    201: { description: 'Stored', content: { 'application/json': { schema: PostPhotoUploadSchema } } },
    ...errorResponses(400, 401, 413, 415, 429),
  },
});

const photoRoute = createRoute({
  method: 'get',
  path: '/photos/{photoId}',
  tags: ['Feed'],
  summary: 'A feed photo',
  description: 'Only photos a post shows. Cached for an hour.',
  request: { params: PhotoIdPathSchema },
  responses: { 200: { description: 'The JPEG', content: { 'image/jpeg': { schema: z.string().openapi({ format: 'binary' }) } } }, ...errorResponses(404) },
});

const hideRoute = createRoute({
  method: 'post',
  path: '/me/hides/{userId}',
  tags: ['Feed'],
  summary: 'Hide someone from your feed',
  security: bearer,
  middleware: [requireUser] as const,
  request: { params: UserIdPathSchema },
  responses: { 204: { description: 'Hidden' }, ...errorResponses(400, 401, 404, 429) },
});

const unhideRoute = createRoute({
  method: 'delete',
  path: '/me/hides/{userId}',
  tags: ['Feed'],
  summary: 'Show someone in your feed again',
  security: bearer,
  middleware: [requireUser] as const,
  request: { params: UserIdPathSchema },
  responses: { 204: { description: 'Shown again' }, ...errorResponses(401) },
});

const hidesRoute = createRoute({
  method: 'get',
  path: '/me/hides',
  tags: ['Feed'],
  summary: "People you've hidden",
  security: bearer,
  middleware: [requireUser] as const,
  request: { query: HidesQuerySchema },
  responses: {
    200: { description: 'A page of hidden people', content: { 'application/json': { schema: HiddenUserPageSchema } } },
    ...errorResponses(400, 401),
  },
});

export const postRoutes = router()
  .openapi(feedRoute, async (c) => {
    const { cursor, limit } = c.req.valid('query');
    return c.json(await listFeed(c.var.db, c.var.viewerId, origin(c), cursor, limit), 200);
  })
  .openapi(uploadPhotoRoute, async (c) => {
    const type = (c.req.header('Content-Type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (type !== 'image/jpeg') throw new ApiProblem(415, 'unsupported_media_type', 'Send the photo as image/jpeg.');
    const declared = Number(c.req.header('Content-Length') ?? '0');
    if (declared > POST_PHOTO_MAX_BYTES) throw new ApiProblem(413, 'payload_too_large', 'The photo is too large.');
    await limiter(c, 'photo')();
    const body = new Uint8Array(await c.req.arrayBuffer());
    return c.json(await uploadPostPhoto(c.var.db, c.env.IMAGES, c.var.user, body), 201);
  })
  .openapi(createPostRoute, async (c) => {
    const body = c.req.valid('json');
    const req: CreatePostRequest = {
      clientLogId: body.clientLogId,
      ...(body.log ? { log: { barcode: body.log.barcode, seenAt: body.log.seenAt, ...(body.log.format ? { format: body.log.format } : null) } } : null),
      ...(body.rating !== undefined && body.ratedAt !== undefined ? { rating: body.rating, ratedAt: body.ratedAt } : null),
      ...(body.note !== undefined ? { note: body.note } : null),
      ...(body.photoId ? { photoId: body.photoId } : null),
    };
    const { entry, created } = await createPost(c.var.db, c.var.user, req, { log: limiter(c, 'log'), post: limiter(c, 'post') }, origin(c));
    return created ? c.json(entry, 201) : c.json(entry, 200);
  })
  .openapi(deletePostRoute, async (c) => {
    const { postId } = c.req.valid('param');
    await deletePost(c.var.db, c.env.IMAGES, c.var.user.id, postId, (work) => later(c, work));
    return c.body(null, 204);
  })
  .openapi(reportRoute, async (c) => {
    const { postId } = c.req.valid('param');
    const body = c.req.valid('json');
    await limiter(c, 'report')();
    const req: ReportRequest = {
      reason: body.reason,
      ...(body.target ? { target: body.target } : null),
      ...(body.comment !== undefined ? { comment: body.comment } : null),
    };
    await reportPost(c.var.db, c.var.user.id, postId, req);
    return c.body(null, 204);
  })
  .openapi(photoRoute, async (c) => {
    const { photoId } = c.req.valid('param');
    const object = await servedPhoto(c.var.db, c.env.IMAGES, photoId);
    if (!object) throw new ApiProblem(404, 'not_found', 'No such photo.');
    return c.body(object.body, 200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' });
  })
  .openapi(hideRoute, async (c) => {
    const { userId } = c.req.valid('param');
    await limiter(c, 'report')();
    await hideUser(c.var.db, c.var.user.id, userId);
    return c.body(null, 204);
  })
  .openapi(unhideRoute, async (c) => {
    const { userId } = c.req.valid('param');
    await unhideUser(c.var.db, c.var.user.id, userId);
    return c.body(null, 204);
  })
  .openapi(hidesRoute, async (c) => {
    const { cursor, limit } = c.req.valid('query');
    return c.json(await listHides(c.var.db, c.var.user.id, cursor, limit), 200);
  });
