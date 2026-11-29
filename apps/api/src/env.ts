declare global {
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      JWT_SECRET: string;
      GOOGLE_CLIENT_IDS: string;
      APPLE_AUDIENCES: string;
      LOG_RATE_LIMITER: RateLimit;
      POST_RATE_LIMITER: RateLimit;
      PHOTO_RATE_LIMITER: RateLimit;
      REPORT_RATE_LIMITER: RateLimit;
      /** R2 bucket pull-tab-images (D-39). Never a bagspec-* bucket. */
      IMAGES: R2Bucket;
    }
  }
}

export type Env = Cloudflare.Env;
