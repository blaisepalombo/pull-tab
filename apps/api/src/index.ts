import { createApp } from './app';
import { remoteIdTokenKeys } from './auth/idToken';
import type { ActionRateLimiter, LogRateLimiter } from './context';
import { getDb } from './db/client';
import type { Env } from './env';
import { sweepUnattachedPhotos } from './services/postPhotos';
import { liveOffProduct } from './services/off';

/** Per user, via the Workers rate limiting binding (D-08: logging is rate-limited). */
const logRateLimiter: LogRateLimiter = async (env, userId) => {
  const { success } = await env.LOG_RATE_LIMITER.limit({ key: userId });
  return success;
};

/** Feed actions (D-39), each with its own binding. */
const actionRateLimiter: ActionRateLimiter = async (env, kind, userId) => {
  const binding = kind === 'post' ? env.POST_RATE_LIMITER : kind === 'photo' ? env.PHOTO_RATE_LIMITER : env.REPORT_RATE_LIMITER;
  const { success } = await binding.limit({ key: userId });
  return success;
};

// Production wiring: provider keys come from Google's and Apple's published JWKS.
const app = createApp({ idTokenKeys: remoteIdTokenKeys(), logRateLimiter, actionRateLimiter, offProduct: liveOffProduct });

export default {
  fetch: app.fetch,
  /** Daily: feed photos that were uploaded but never posted (D-39). */
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(sweepUnattachedPhotos(getDb(env.DB), env.IMAGES));
  },
} satisfies ExportedHandler<Env>;
