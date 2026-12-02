# Pull Tab app (`@app/mobile`)

Expo (SDK 58) + Expo Router. Visual values come only from the `@app/shared` tokens.

## Run it against the local API on your phone
You need: the phone and this computer on the same Wi-Fi, and **Expo Go** on the phone.

1. `npm install` (repo root).
2. `npm run seed:local -w @app/api`: local database with the invented demo drinks.
3. `npm run dev:phone:setup -w @app/api`: writes `apps/mobile/.env.local` with this computer's Wi-Fi address and a dev sign-in token. If it picks the wrong address, pass one: `-- --ip 192.168.1.20`.
4. `npm run dev:phone -w @app/api`: leave it running. On Windows, allow access on private networks if the firewall asks.
5. In a second terminal: `npm run start -w @app/mobile`, then scan the QR code (iPhone: Camera app; Android: Expo Go).
6. Check it: Collection shows the API's drinks. Scan → **Can't scan it? Search** → log one → **Continue with Google** (dev sign-in). Close Expo Go completely, reopen the app: you're still signed in and the drink is still in your collection.

Change `.env.local`? Restart step 5 with `npm run start -w @app/mobile -- --clear`, because Expo bakes env values into the bundle.

## Without the API
Delete `apps/mobile/.env.local` (or leave `EXPO_PUBLIC_API_URL` unset). The app runs on the bundled demo catalog with a stub sign-in, all on the phone.

## Public web demo (`pull-tab-web`)
A web build of the app with no API: the invented demo drinks, the stub sign-in and a collection saved in the browser. Nothing is sent anywhere. It's for showing the app (the portfolio links to it), not a web version of Pull Tab: on a computer the app runs inside a phone-sized frame beside a QR code (`src/web/`), and on a phone it fills the screen. See D-43.

Live at https://pull-tab-web.blaisewj.workers.dev, a Cloudflare Worker that only serves static files (`wrangler.jsonc` here). To update it, from `apps/mobile`:
```sh
npm run deploy:web-demo   # builds with no API address, writes the QR code, then wrangler deploy
```
Always deploy with this script: a plain `expo export` would bake in your `.env.local` API address.
