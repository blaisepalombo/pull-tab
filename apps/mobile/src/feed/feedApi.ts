/** The feed endpoints (D-39). Every call needs the API: the offline demo build has no feed. */
import type { CreatePostRequest, FeedEntry, HiddenUser, Page, PostPhotoUpload, ReportRequest } from '@app/shared';
import type { ApiClient } from '../data/api/ApiClient';

export const FEED_PAGE = 20;

export function fetchFeed(api: ApiClient, signedIn: boolean, cursor?: string): Promise<Page<FeedEntry>> {
  return api.request<Page<FeedEntry>>('GET', '/feed', { auth: signedIn, query: { limit: FEED_PAGE, cursor } });
}

export function createPost(api: ApiClient, body: CreatePostRequest): Promise<FeedEntry> {
  return api.request<FeedEntry>('POST', '/posts', { auth: true, body });
}

export function deletePost(api: ApiClient, postId: string): Promise<void> {
  return api.request<void>('DELETE', `/posts/${encodeURIComponent(postId)}`, { auth: true });
}

export function reportPost(api: ApiClient, postId: string, body: ReportRequest): Promise<void> {
  return api.request<void>('POST', `/posts/${encodeURIComponent(postId)}/report`, { auth: true, body });
}

export function hideUser(api: ApiClient, userId: string): Promise<void> {
  return api.request<void>('POST', `/me/hides/${encodeURIComponent(userId)}`, { auth: true });
}

export function unhideUser(api: ApiClient, userId: string): Promise<void> {
  return api.request<void>('DELETE', `/me/hides/${encodeURIComponent(userId)}`, { auth: true });
}

export function listHidden(api: ApiClient, cursor?: string): Promise<Page<HiddenUser>> {
  return api.request<Page<HiddenUser>>('GET', '/me/hides', { auth: true, query: { cursor } });
}

/** Uploads a saved JPEG from the phone (see pickPhoto). */
export async function uploadPhoto(api: ApiClient, uri: string): Promise<PostPhotoUpload> {
  const blob = await (await fetch(uri)).blob();
  return api.request<PostPhotoUpload>('POST', '/posts/photos', { auth: true, raw: { body: blob, contentType: 'image/jpeg' }, timeoutMs: 30_000 });
}
