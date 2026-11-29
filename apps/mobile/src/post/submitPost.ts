/**
 * Posting from the composer (D-39). A post shares one log: an existing one, or one made now for a
 * drink picked from search or a scan. A log made here goes through the normal offline queue, so
 * it stays in your collection even if the post can't be sent. The rating is the log's own (D-35).
 */
import { checkNote, normalizeNote, type CreatePostRequest, type NoteProblem } from '@app/shared';
import type { Gtin14 } from '@app/shared/gtin';
import type { Id } from '@app/shared/types';
import { ApiFailure, NetworkFailure, SessionExpired } from '../data/api/ApiClient';
import type { Services } from '../data/services';
import { createPost, uploadPhoto } from '../feed/feedApi';
import { logDrink } from '../log/logDrink';

export interface PostDraft {
  /** The log being shared; null until a picked drink is logged. */
  clientLogId: string | null;
  drinkId: Id;
  /** The barcode a scan read, so the log records that variant. */
  gtin?: Gtin14;
  photoUri: string | null;
  note: string;
  /** 1-5, or null to leave the log's rating as it is. */
  rating: number | null;
}

export type PostResult =
  | { kind: 'posted'; postId: string; clientLogId: string }
  | { kind: 'needsSignIn' }
  | { kind: 'noServer'; clientLogId: null }
  /** Nothing was sent. A log made here is saved and will sync; `clientLogId` keeps it for a retry. */
  | { kind: 'offline'; clientLogId: string | null }
  | { kind: 'alreadyPosted'; clientLogId: string | null }
  | { kind: 'note'; problem: NoteProblem; clientLogId: string | null }
  | { kind: 'photo'; clientLogId: string | null }
  | { kind: 'rateLimited'; clientLogId: string | null }
  | { kind: 'failed'; clientLogId: string | null };

/**
 * Photos already uploaded, by local file. A retry after a failed post reuses the upload instead of
 * sending it again (the server holds an upload for an hour, and caps how many can wait).
 */
const uploaded = new Map<string, string>();

/** The note's problem as the person types, or null when it can be posted. */
export function noteProblem(raw: string): NoteProblem | null {
  const note = normalizeNote(raw);
  if (!note) return null;
  const check = checkNote(note);
  return check.ok ? null : check.problem;
}

export async function submitPost(s: Services, draft: PostDraft, now: Date): Promise<PostResult> {
  const session = s.auth.getSnapshot();
  if (!session) return { kind: 'needsSignIn' };
  if (!s.api) return { kind: 'noServer', clientLogId: null };
  const problem = noteProblem(draft.note);
  if (problem) return { kind: 'note', problem, clientLogId: draft.clientLogId };

  let clientLogId = draft.clientLogId;
  if (!clientLogId) {
    const logged = await logDrink(s, draft.drinkId, now, draft.gtin);
    if (logged.outcome === 'needsSignIn') return { kind: 'needsSignIn' };
    if (!logged.clientLogId) return { kind: 'failed', clientLogId: null };
    clientLogId = logged.clientLogId;
  }
  const ratedAt = now.toISOString();
  if (draft.rating !== null) {
    // Saved on the phone and queued as usual; the post sends the same time, so the newer one wins either way.
    const log = s.collection.getSnapshot().logs.get(clientLogId);
    await s.collection.rate(clientLogId, { rating: draft.rating, note: log?.note ?? null }, ratedAt).catch(() => undefined);
  }
  // Still queued here? Then the server may not have the log yet: send what it needs to make it.
  const queued = s.collection.outbox().find((q) => q.clientLogId === clientLogId);
  const note = normalizeNote(draft.note);
  try {
    let photoId: string | undefined;
    if (draft.photoUri) {
      photoId = uploaded.get(draft.photoUri) ?? (await uploadPhoto(s.api, draft.photoUri)).photoId;
      uploaded.set(draft.photoUri, photoId);
    }
    const body: CreatePostRequest = {
      clientLogId,
      ...(queued ? { log: { barcode: queued.barcode, seenAt: queued.seenAt, ...(queued.format ? { format: queued.format } : null) } } : null),
      ...(draft.rating !== null ? { rating: draft.rating, ratedAt } : null),
      ...(note ? { note } : null),
      ...(photoId ? { photoId } : null),
    };
    const entry = await createPost(s.api, body);
    if (draft.photoUri) uploaded.delete(draft.photoUri);
    return { kind: 'posted', postId: entry.id, clientLogId };
  } catch (e) {
    if (e instanceof NetworkFailure) return { kind: 'offline', clientLogId };
    if (e instanceof SessionExpired) return { kind: 'needsSignIn' };
    if (e instanceof ApiFailure) {
      if (e.code === 'already_posted') return { kind: 'alreadyPosted', clientLogId };
      // The phone runs the same check first, so this is rare (a newer word list on the server).
      if (e.code === 'note_not_allowed') return { kind: 'note', problem: 'blocked_word', clientLogId };
      if (e.code === 'invalid_photo' || e.code === 'photo_not_found' || e.code === 'payload_too_large' || e.code === 'photo_in_use') {
        // Expired or unusable: the next try uploads it again.
        if (draft.photoUri) uploaded.delete(draft.photoUri);
        return { kind: 'photo', clientLogId };
      }
      if (e.code === 'rate_limited') return { kind: 'rateLimited', clientLogId };
    }
    return { kind: 'failed', clientLogId };
  }
}
