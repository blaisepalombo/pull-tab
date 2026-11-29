import { POST_PHOTO_MAX_BYTES } from '@app/shared';
import { swaggerUI } from '@hono/swagger-ui';
import { HTTPException } from 'hono/http-exception';
import { bodyLimit } from 'hono/body-limit';
import type { AppDeps } from './context';
import { getDb } from './db/client';
import { ApiProblem, errorBody, sendError } from './lib/errors';
import { authRoutes } from './routes/auth';
import { catalogRoutes } from './routes/catalog';
import { collectionRoutes } from './routes/collection';
import { router } from './routes/common';
import { meRoutes } from './routes/me';
import { postRoutes } from './routes/posts';
import { submissionRoutes } from './routes/submissions';
import { suggestionRoutes } from './routes/suggestions';

const MAX_BODY_BYTES = 64 * 1024;

/** Builds the API. `deps` holds everything from outside the request (see AppDeps). */
export function createApp(deps: AppDeps) {
  const app = router();

  app.use('*', async (c, next) => {
    c.set('deps', deps);
    c.set('db', getDb(c.env.DB));
    await next();
  });
  const jsonLimit = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
      throw new ApiProblem(413, 'payload_too_large', 'The request body is too large.');
    },
  });
  const photoLimit = bodyLimit({
    maxSize: POST_PHOTO_MAX_BYTES,
    onError: () => {
      throw new ApiProblem(413, 'payload_too_large', 'The photo is too large.');
    },
  });
  // Photo uploads (D-39) are the one body larger than JSON; they get their own limit.
  app.use('*', (c, next) => (c.req.method === 'POST' && c.req.path === '/posts/photos' ? photoLimit(c, next) : jsonLimit(c, next)));

  app.route('/', authRoutes);
  app.route('/', meRoutes);
  app.route('/', catalogRoutes);
  app.route('/', collectionRoutes);
  app.route('/', suggestionRoutes);
  app.route('/', submissionRoutes);
  app.route('/', postRoutes);

  app.openAPIRegistry.registerComponent('securitySchemes', 'bearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
  });
  app.doc31('/openapi.json', {
    openapi: '3.1.0',
    info: {
      title: 'Pull Tab API',
      version: '0.1.0',
      description: 'Errors always use the ApiError body. List endpoints page with an opaque cursor.',
    },
  });
  app.get('/docs', swaggerUI({ url: '/openapi.json' }));

  app.notFound((c) => c.json(errorBody('not_found', 'No such endpoint.'), 404));
  app.onError((err, c) => {
    if (err instanceof ApiProblem) return sendError(c, err);
    if (err instanceof HTTPException && err.status < 500) {
      // Hono's own errors, e.g. a malformed JSON body.
      return c.json(errorBody('validation_failed', err.message || 'The request is invalid.'), err.status);
    }
    console.error(err);
    return c.json(errorBody('internal', 'Something went wrong.'), 500);
  });

  return app;
}
