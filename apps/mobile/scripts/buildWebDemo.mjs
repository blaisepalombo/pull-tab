// Builds the public web demo into apps/mobile/dist: the app with no API (bundled invented drinks,
// demo sign-in, collection saved in the browser), plus the QR code the desktop frame shows.
// Usage (from apps/mobile): npm run build:web-demo -- https://pull-tab-web.blaisewj.workers.dev, then npx wrangler deploy
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const url = process.argv[2];
if (!url || !/^https:\/\//.test(url)) {
  console.error('Pass the demo address, for example: npm run build:web-demo -- https://pull-tab-web.blaisewj.workers.dev');
  process.exit(1);
}

mkdirSync(join(root, 'public'), { recursive: true });
writeFileSync(join(root, 'public', 'demo-qr.svg'), await QRCode.toString(url, {
  type: 'svg',
  // A light quiet zone so it scans on the dark theme too. Colors are the paper theme's `text` and `card` tokens.
  margin: 2,
  color: { dark: '#16201C', light: '#F6F7F4' },
  errorCorrectionLevel: 'M',
}));

// An empty API address keeps the app on the bundled demo catalog, even if .env.local sets one.
const env = { ...process.env, EXPO_PUBLIC_API_URL: '', EXPO_PUBLIC_DEMO_LOGGING: '1', EXPO_PUBLIC_DEV_ID_TOKEN: '' };
const result = spawnSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist', '--clear'], {
  cwd: root,
  env,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(result.status ?? 1);
