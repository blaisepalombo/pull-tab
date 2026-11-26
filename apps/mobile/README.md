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

## How data moves (D-11)
- **Catalog:** `GET /catalog/sync` pages with a cursor until `hasMore` is false, is stored on the phone, and later launches ask only for changes. A `409 resync_required` drops it and starts over.
- **Logs:** saved on the phone first (the stamp never waits on the network), queued with a `clientLogId`, and sent to `POST /collection` when there's a connection. Resends are safe.
- **Rating and notes:** saved on the phone, then `PATCH /collection/:drinkId`.
- **Your list:** `GET /collection` after sending, so another phone's logs show up too.
- **Session:** tokens in secure-store; a 401 triggers one shared refresh; a refused refresh signs you out and keeps unsent logs for your next sign-in.
