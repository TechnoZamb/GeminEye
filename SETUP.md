# Setup Guide: Google OAuth + Cloudflare Workers & D1

This project now has two folders:
- `worker/` — Cloudflare Worker + D1 SQLite backend (Google OAuth verification + 30-day JWT + `/sync` API)
- `extension/` — Manifest V3 browser extension (Chrome + Firefox / Firefox Android)

---

## Step 1: Deploy the Cloudflare Worker + D1 Database

From a terminal inside `worker/`:

1. **Create the D1 database**:
   ```bash
   npx wrangler d1 create gemini-folders-db
   ```
   Copy the `database_id` from the output and paste it into `worker/wrangler.toml`.

2. **Create the `user_sync` table**:
   ```bash
   npx wrangler d1 execute gemini-folders-db --remote --file=./schema.sql
   ```

3. **Set a strong random `JWT_SECRET`** (at least 32 random characters):
   ```bash
   npx wrangler secret put JWT_SECRET
   ```

4. **Deploy the Worker** (you can update `GOOGLE_CLIENT_ID` right after Step 2 and re-deploy):
   ```bash
   npx wrangler deploy
   ```
   Copy your deployed Worker URL (e.g. `https://gemini-folders-sync.<your-subdomain>.workers.dev`).

---

## Step 2: Load the Extension & Get Your OAuth Redirect URI

1. **Chrome**: open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select the `extension/` folder.
2. **Firefox**: open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select `extension/manifest.json`.
3. Click the extension icon in your browser toolbar — the popup displays your exact **OAuth Redirect URI**, e.g.:
   - Chrome: `https://<extension-id>.chromiumapp.org/oauth2`
   - Firefox: `https://<uuid>.extensions.allizom.org/oauth2`

---

## Step 3: Create a Google OAuth 2.0 Client ID

1. Go to [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services** → **OAuth consent screen**:
   - Choose **External**, fill in App name & support email.
   - Add only the non-sensitive scopes: `openid`, `email`, `profile`.
   - While in Testing mode, add your own Google email under **Test users** (later click **Publish App** for public users).
2. Go to **Credentials** → **Create Credentials** → **OAuth client ID**:
   - Application type: **Web application**
   - Under **Authorized redirect URIs**, add the Redirect URI(s) copied in Step 2 (you can add both your Chrome and Firefox redirect URIs to the same Client ID).
3. Copy the generated **Client ID** (`...apps.googleusercontent.com`).

---

## Step 4: Wire Client ID & Worker URL

1. Paste your Client ID into `worker/wrangler.toml` (`GOOGLE_CLIENT_ID`) and re-deploy:
   ```bash
   npx wrangler deploy
   ```
2. Paste your `WORKER_API_URL` and `GOOGLE_CLIENT_ID` into `extension/config.js`.
3. Reload the extension in `chrome://extensions` / `about:debugging`, click the extension icon, and press **Accedi con Google**.
