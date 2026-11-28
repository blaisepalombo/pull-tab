import { createApp } from './app';
import { remoteIdTokenKeys } from './auth/idToken';
import type { LogRateLimiter } from './context';
import { liveOffProduct } from './services/off';

/** Per user, via the Workers rate limiting binding (D-08: logging is rate-limited). */
const logRateLimiter: LogRateLimiter = async (env, userId) => {
  const { success } = await env.LOG_RATE_LIMITER.limit({ key: userId });
  return success;
};

// Production wiring: provider keys come from Google's and Apple's published JWKS.
export default createApp({ idTokenKeys: remoteIdTokenKeys(), logRateLimiter, offProduct: liveOffProduct });
