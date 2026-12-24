# Setup Guide: GeminEye (Google OAuth + Cloudflare Workers & D1)

This project has two folders:
- `worker/` — Cloudflare Worker + D1 SQLite backend (Google OAuth verification + 30-day JWT + `/sync` API)
- `extension/` — **GeminEye** Manifest V3 browser extension (Chrome + Firefox / Firefox Android)

Configuration lives in two single places:
- Client settings (endpoints, OAuth client ID, storage keys, timings, layout constants, preset colors): [extension/config.js](extension/config.js)
- Worker settings (CORS origin, D1 database binding, Google Client ID): [worker/wrangler.toml](worker/wrangler.toml)

---

## Step 1: Deploy the Cloudflare Worker + D1 Database

From a terminal inside `worker/`:

1. **Create the D1 database**:
   ```bash
   npx wrangler d1 create gemineye-db
   ```
   Copy the `database_id` from the output and paste it into `worker/wrangler.toml`.

2. **Create the `user_sync` table**:
   ```bash
   npx wrangler d1 execute gemineye-db --remote --file=./schema.sql
   ```

3. **Set a strong random `JWT_SECRET`** (at least 32 random characters):
   ```bash
   npx wrangler secret put JWT_SECRET
   ```
   Paste the secret value when prompted.

4. **Deploy the Worker**:
   ```bash
   npx wrangler deploy
   ```
   Copy your deployed Worker URL (e.g. `https://gemineye-sync.<your-subdomain>.workers.dev`).

---

## Step 2: Load the Extension & Get Your OAuth Redirect URI

1. **Chrome**: open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select the `extension/` folder.
2. **Firefox**: open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select `extension/manifest.json`.
3. Click the **GeminEye** icon in your browser toolbar — open **OAuth Redirect URI (Google Cloud Console)** to copy your exact Redirect URI:
   - Chrome: `https://<extension-id>.chromiumapp.org/oauth2`
   - Firefox: `https://<uuid>.extensions.allizom.org/oauth2`

---

## Step 3: Create a Google OAuth 2.0 Client ID

1. Go to [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services** → **OAuth consent screen**:
   - Choose **External**, fill in App name (`GeminEye`) & support email.
   - Add only the non-sensitive scopes: `openid`, `email`, `profile`.
   - While in Testing mode, add your own Google email under **Test users** (later click **Publish App** for public users).
2. Go to **Credentials** → **Create Credentials** → **OAuth client ID**:
   - Application type: **Web application**
   - Under **Authorized redirect URIs**, add the Redirect URI(s) copied in Step 2 (you can add both Chrome and Firefox URIs to the same Client ID).
3. Copy the generated **Client ID** (`...apps.googleusercontent.com`).

---

## Step 4: Wire Client ID & Worker URL

1. Paste your Client ID into `worker/wrangler.toml` (`GOOGLE_CLIENT_ID`) and re-deploy:
   ```bash
   npx wrangler deploy
   ```
2. Paste your `WORKER_API_URL` and `GOOGLE_CLIENT_ID` into `extension/config.js`.
3. Reload **GeminEye** in `chrome://extensions` / `about:debugging`, click the extension icon, and press **Sign in with Google**.

---

## Localization

**GeminEye** automatically matches Gemini's interface language (no manual selector needed) across 11 languages:
English, Italian, Spanish, French, German, Portuguese, Chinese, Japanese, Russian, Korean, and Arabic (with automatic RTL layout).
