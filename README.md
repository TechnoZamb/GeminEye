<p align="center">
  <img src="store_assets/marquee_1400x560.png" alt="GeminEye — Folders, Trash & Message Index for Google Gemini" width="100%" />
</p>

# GeminEye — Folders, Trash & Message Index for Gemini

**GeminEye** adds the missing organization and navigation tools to Google Gemini — designed to look and feel native on both desktop and mobile (Firefox Android).

## Features

- 📁 **Colored Folders & Archiving** — Group chats into custom-colored folders with drag & drop, inline color dots in the chat list, and folder archiving.
- 🗑️ **30-Day Trash Bin** — Safe 1-click trash with instant Undo, restore anytime, and automatic 30-day purge.
- 📑 **Message Index & Collapsible Replies** — Jump to any prompt from a collapsible right sidebar and auto-collapse long AI responses.
- ☁️ **Optional Cloud Sync** — Works 100% locally by default; optionally sign in with Google to sync across browsers and devices (with multi-account support and 1-click cloud data deletion).
- 🌍 **11 Languages** — Automatically matches Gemini's UI language (EN, IT, ES, FR, DE, PT, ZH, JA, RU, KO, AR with RTL support).

## Screenshots

| Folders & Sidebar | Message Index & Collapsible Replies |
| :---: | :---: |
| ![Folders & Sidebar](store_assets/screenshot1.png) | ![Message Index](store_assets/screenshot2.png) |

| New Folder Modal | 30-Day Trash & Cloud Sync |
| :---: | :---: |
| ![New Folder Modal](store_assets/screenshot3.png) | ![Popup & Sync](store_assets/screenshot4.png) |

## Project Structure

```text
├── extension/      # Manifest V3 browser extension (Chrome + Firefox / Firefox Android)
├── worker/         # Cloudflare Worker + D1 SQLite backend for optional cloud sync
├── store_assets/   # Chrome Web Store promo tiles & screenshots
├── PRIVACY.md      # Privacy Policy
└── SETUP.md        # Self-hosting & development setup guide
```

## Self-Hosting & Development

See [SETUP.md](SETUP.md) for instructions on deploying your own Cloudflare Worker + D1 backend and loading the unpacked extension in Chrome or Firefox.

## Support

GeminEye is 100% free and open source. If you find it useful, you can support development on [Ko-fi](https://ko-fi.com/zamb24492).

## Privacy

See [PRIVACY.md](PRIVACY.md). GeminEye is an independent project and is not affiliated with or endorsed by Google.
