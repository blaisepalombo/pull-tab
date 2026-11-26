/**
 * Build-time config from Expo public env vars (apps/mobile/.env.local, written by
 * `npm run dev:phone:setup -w @app/api`). Nothing secret lives here: EXPO_PUBLIC_* values
 * are bundled into the app.
 */
export interface AppConfig {
  /** e.g. http://192.168.1.20:8787. Null runs the app on the bundled demo catalog, offline. */
  apiBaseUrl: string | null;
  /**
   * Local-dev stand-in for a Google ID token until the OAuth clients exist (#10). Only the
   * API's dev entry (apps/api/src/dev.ts) accepts it; the production API rejects it.
   */
  devIdToken: string | null;
}

export function readConfig(env: Record<string, string | undefined>): AppConfig {
  const url = env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '') || null;
  if (url && !/^https?:\/\/[^\s/]+/.test(url)) throw new Error(`EXPO_PUBLIC_API_URL is not a URL: ${url}`);
  return { apiBaseUrl: url, devIdToken: env.EXPO_PUBLIC_DEV_ID_TOKEN?.trim() || null };
}

// Expo inlines each EXPO_PUBLIC_* reference at build time, so they're read by name. A release
// build ignores the dev token, so a local release build can't carry it by accident.
export const config: AppConfig = readConfig({
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  EXPO_PUBLIC_DEV_ID_TOKEN: __DEV__ ? process.env.EXPO_PUBLIC_DEV_ID_TOKEN : undefined,
});
