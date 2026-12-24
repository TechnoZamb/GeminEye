# Privacy Policy — GeminEye

**Last updated:** December 24, 2026

GeminEye ("the Extension") is an independent browser extension for Google Gemini that adds colored folders, a 30-day trash bin, a message outline sidebar, collapsible responses, and optional cloud sync. GeminEye is not affiliated with or endorsed by Google.

---

## 1. Local-Only Mode (Default)
By default, GeminEye operates **100% locally** in your browser. Your folders, archived folders, trash list, and UI preferences are stored exclusively in your browser's local storage (`localStorage` / `chrome.storage.local`). **No data is sent to any external server unless you explicitly sign in with Google to enable Cloud Sync.**

---

## 2. Optional Cloud Sync (When Signed In)
If you choose to click **"Sign in with Google"** in the GeminEye popup to sync across browsers or devices, the following data is collected and stored on our Cloudflare Workers & D1 database:

- **Account identifiers:** Your Google account ID (`sub`) and email address (requested via Google OAuth `openid`, `email`, and `profile` scopes) to identify your account and match it with your active Gemini session.
- **Extension data:** Your GeminEye folder names, folder colors, archived folders, chat IDs, chat titles, and 30-day trash list.

**What we do NOT collect:**
- We do **not** read, transmit, or store the contents of your Gemini conversations or prompts.
- We do **not** track your browsing history outside `https://gemini.google.com/*`.
- We do **not** sell, rent, or share your data with third parties, advertisers, or analytics services.

---

## 3. Data Retention & Deletion
- **Automatic trash purge:** Chats placed in the GeminEye Trash are automatically deleted after 30 days.
- **Delete your cloud data anytime:** You can permanently delete all data associated with your account from our server at any time by clicking the **trash icon** next to your connected account in the GeminEye extension popup. This immediately deletes your row from our Cloudflare D1 database and signs you out.
- **Local data:** Uninstalling the extension or clearing site data for `gemini.google.com` removes all local data.

---

## 4. Security
- All communication between the extension, Google OAuth, and the sync backend uses HTTPS.
- Authentication tokens are stored locally in your browser's extension storage and expire after 30 days.
- Cloud data is stored in Cloudflare D1, which encrypts data at rest.

---

## 5. Contact
If you have any questions or privacy/deletion requests, please contact: **<technozamb19@gmail.com>** (or open an issue on the GitHub repository).
