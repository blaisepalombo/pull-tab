declare global {
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      JWT_SECRET: string;
      GOOGLE_CLIENT_IDS: string;
      APPLE_AUDIENCES: string;
      LOG_RATE_LIMITER: RateLimit;
    }
  }
}

export type Env = Cloudflare.Env;
