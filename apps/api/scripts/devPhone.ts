/**
 * LOCAL DEVELOPMENT ONLY. Gets the app on a phone talking to `npm run dev:phone`:
 *   npm run dev:phone:setup -w @app/api [-- --ip 192.168.1.20]
 *
 * 1. Makes a dev ID-token key pair in apps/api/.dev-keys.json (gitignored), once.
 * 2. Writes its public key into apps/api/.dev.vars as DEV_ID_TOKEN_JWKS (and a JWT_SECRET if missing).
 *    Only the dev entry (src/dev.ts) reads it; production never sees it (D-24).
 * 3. Signs a Google-shaped dev ID token for one local test user, valid for 30 days.
 * 4. Writes apps/mobile/.env.local with this computer's LAN address and that token.
 * Run it again to refresh the token or after the Wi-Fi address changes.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportJWK, generateKeyPair, importJWK, SignJWT, type JWK } from 'jose';

export const DEV_AUDIENCE = 'pull-tab-dev-phone';
const KID = 'pull-tab-dev-phone-key';
const PORT = 8787;
const TOKEN_DAYS = 30;

const here = dirname(fileURLToPath(import.meta.url));
const apiDir = join(here, '..');
const keysPath = join(apiDir, '.dev-keys.json');
const devVarsPath = join(apiDir, '.dev.vars');
const mobileEnvPath = join(apiDir, '..', 'mobile', '.env.local');

interface DevKeys {
  privateJwk: JWK;
  publicJwk: JWK;
}

async function loadOrCreateKeys(): Promise<DevKeys> {
  if (existsSync(keysPath)) return JSON.parse(readFileSync(keysPath, 'utf8')) as DevKeys;
  const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
  const keys: DevKeys = {
    privateJwk: { ...(await exportJWK(privateKey)), kid: KID, alg: 'RS256' },
    publicJwk: { ...(await exportJWK(publicKey)), kid: KID, alg: 'RS256', use: 'sig' },
  };
  writeFileSync(keysPath, JSON.stringify(keys, null, 2));
  return keys;
}

/** Sets KEY=value lines in a dotenv-style file, keeping every other line. */
function upsertVars(path: string, vars: Record<string, string>, keepExisting: string[] = []): void {
  const lines = existsSync(path) ? readFileSync(path, 'utf8').split(/\r?\n/) : [];
  const present = new Set(lines.map((l) => l.split('=')[0]));
  const out = lines.filter((l) => {
    const key = l.split('=')[0] ?? '';
    return !(key in vars) || keepExisting.includes(key);
  });
  for (const [key, value] of Object.entries(vars)) {
    if (keepExisting.includes(key) && present.has(key)) continue;
    out.push(`${key}=${value}`);
  }
  writeFileSync(path, `${out.filter((l, i) => l !== '' || i < out.length - 1).join('\n')}\n`);
}

/** The first private IPv4 address, which a phone on the same Wi-Fi can reach. */
function lanAddress(): string | null {
  const isPrivate = (ip: string) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal && isPrivate(a.address)) return a.address;
  }
  return null;
}

async function main() {
  const ipArg = process.argv.indexOf('--ip');
  const ip = ipArg > 0 ? process.argv[ipArg + 1] : lanAddress();
  if (!ip) throw new Error('Could not find a Wi-Fi address. Pass one: npm run dev:phone:setup -w @app/api -- --ip 192.168.1.20');

  const keys = await loadOrCreateKeys();
  upsertVars(
    devVarsPath,
    {
      JWT_SECRET: randomBytes(48).toString('base64'),
      DEV_ID_TOKEN_JWKS: `'${JSON.stringify({ keys: [keys.publicJwk] })}'`,
    },
    ['JWT_SECRET'],
  );

  const now = Math.floor(Date.now() / 1000);
  const idToken = await new SignJWT({ name: 'Dev user' })
    .setProtectedHeader({ alg: 'RS256', kid: KID })
    .setSubject('dev-phone-owner')
    .setIssuer('https://accounts.google.com')
    .setAudience(DEV_AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(now + TOKEN_DAYS * 86400)
    .sign(await importJWK(keys.privateJwk, 'RS256'));

  const apiUrl = `http://${ip}:${PORT}`;
  upsertVars(mobileEnvPath, { EXPO_PUBLIC_API_URL: apiUrl, EXPO_PUBLIC_DEV_ID_TOKEN: idToken });

  console.log(`Wrote ${devVarsPath}`);
  console.log(`Wrote ${mobileEnvPath}`);
  console.log(`\nThe app will call ${apiUrl}. The dev sign-in token is good for ${TOKEN_DAYS} days.`);
  console.log('Next: npm run dev:phone -w @app/api   (then start the app: npm run start -w @app/mobile)');
}

await main();
