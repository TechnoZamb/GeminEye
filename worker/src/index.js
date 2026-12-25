/**
 * Cloudflare Worker + D1 backend for Gemineye
 *
 * Endpoints:
 *   GET    /             -> Landing page & Google Search Console verification tag
 *   GET    /privacy      -> Privacy Policy page
 *   GET    /health       -> { ok: true }
 *   POST   /auth/google  -> Verifies Google access_token or id_token, returns 30-day HS256 JWT
 *   GET    /sync         -> Reads authenticated user's folders & trash JSON from D1
 *   PUT    /sync         -> Saves authenticated user's folders & trash JSON to D1
 *   DELETE /sync         -> Permanently deletes authenticated user's cloud data from D1
 */

const JWT_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const MAX_PAYLOAD_BYTES = 512 * 1024; // 512 KB safety cap per user
const DEFAULT_GEMINI_ORIGIN = 'https://gemini.google.com';
const GOOGLE_SITE_VERIFICATION = 'W4LAsmtfc7okshltStX1w_C56dbTpQaD2V8q92tTmDc';
const GITHUB_REPO_URL = 'https://github.com/TechnoZamb/GeminEye';

const API_PATHS = {
    HOME: '/',
    PRIVACY: '/privacy',
    HEALTH: '/health',
    AUTH_GOOGLE: '/auth/google',
    SYNC: '/sync'
};

function htmlResponse(html, status = 200) {
    return new Response(html, {
        status,
        headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'public, max-age=300'
        }
    });
}

function renderHomePage() {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="google-site-verification" content="${GOOGLE_SITE_VERIFICATION}" />
  <title>GeminEye — Folders, Trash &amp; Index for Google Gemini</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #131314; color: #e3e3e3; line-height: 1.6; }
    main { max-width: 680px; margin: 0 auto; padding: 64px 24px; }
    h1 { margin: 0 0 8px; font-size: 2rem; font-weight: 600; }
    h1 span { color: #7cc4fa; }
    p.sub { margin: 0 0 28px; color: #c4c7c5; }
    ul { padding-left: 20px; color: #c4c7c5; }
    li { margin-bottom: 8px; }
    .links { margin-top: 32px; display: flex; gap: 16px; flex-wrap: wrap; }
    a { color: #a8c7fa; text-decoration: none; }
    a:hover { text-decoration: underline; }
    footer { margin-top: 48px; font-size: 0.85rem; color: #8e918f; }
  </style>
</head>
<body>
  <main>
    <h1>Gemin<span>Eye</span></h1>
    <p class="sub">Folders, 30-day Trash, Message Index &amp; optional cloud sync for Google Gemini.</p>
    <ul>
      <li>Colored folders with drag &amp; drop, inline dots, and archiving</li>
      <li>30-day Trash bin with instant Undo and restore</li>
      <li>Collapsible message outline sidebar and auto-collapsed responses</li>
      <li>Optional multi-account Google OAuth cloud sync across devices</li>
    </ul>
    <div class="links">
      <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer">GitHub Repository</a>
      <a href="/privacy">Privacy Policy</a>
    </div>
    <footer>GeminEye is an independent browser extension and is not affiliated with or endorsed by Google.</footer>
  </main>
</body>
</html>`;
}

function renderPrivacyPage() {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Privacy Policy — GeminEye</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #131314; color: #e3e3e3; line-height: 1.65; }
    main { max-width: 720px; margin: 0 auto; padding: 56px 24px; }
    h1 { margin: 0 0 6px; font-size: 1.85rem; }
    h2 { margin: 28px 0 8px; font-size: 1.15rem; color: #a8c7fa; }
    p, li { color: #c4c7c5; }
    a { color: #a8c7fa; }
    .muted { color: #8e918f; font-size: 0.9rem; }
  </style>
</head>
<body>
  <main>
    <h1>Privacy Policy — GeminEye</h1>
    <p class="muted">Last updated: December 24, 2026</p>
    <p>GeminEye is an independent browser extension for Google Gemini and is not affiliated with or endorsed by Google.</p>

    <h2>1. Local-Only Mode (Default)</h2>
    <p>By default, GeminEye stores your folders, archived folders, trash list, and UI preferences locally in your browser. No data is sent to any server unless you explicitly sign in with Google to enable Cloud Sync.</p>

    <h2>2. Optional Cloud Sync</h2>
    <p>When you opt in by signing in with Google (using non-sensitive <code>openid</code>, <code>email</code>, and <code>profile</code> scopes), our Cloudflare Worker &amp; D1 database stores:</p>
    <ul>
      <li>Your Google account ID (<code>sub</code>) and email address, used strictly to identify your account and match your active Gemini session.</li>
      <li>Your GeminEye folder names, colors, archived folders, chat IDs, chat titles, and 30-day trash list.</li>
    </ul>
    <p>We never read, collect, or store the contents of your Gemini conversations, never track browsing outside <code>gemini.google.com</code>, and never sell or share your data with third parties.</p>

    <h2>3. Data Retention &amp; Deletion</h2>
    <p>Chats in the Trash are automatically purged after 30 days. You can permanently delete all cloud data for your account at any time by clicking the trash icon next to your account in the GeminEye popup, which immediately deletes your row from Cloudflare D1 and signs you out.</p>

    <h2>4. Contact</h2>
    <p>Questions or privacy requests: <a href="${GITHUB_REPO_URL}">GitHub Repository</a> or <strong>technozamb19@gmail.com</strong>.</p>
    <p style="margin-top:32px;"><a href="/">&larr; Back to GeminEye</a></p>
  </main>
</body>
</html>`;
}

const GOOGLE_ENDPOINTS = {
    TOKEN_INFO: 'https://oauth2.googleapis.com/tokeninfo',
    USER_INFO: 'https://www.googleapis.com/oauth2/v3/userinfo'
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function getCorsHeaders(request, env) {
    const geminiOrigin = (env && env.GEMINI_ORIGIN) || DEFAULT_GEMINI_ORIGIN;
    const origin = request.headers.get('Origin') || '';
    const allowed =
        origin === geminiOrigin ||
        origin.startsWith('chrome-extension://') ||
        origin.startsWith('moz-extension://');

    return {
        'Access-Control-Allow-Origin': allowed ? origin : geminiOrigin,
        'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Vary': 'Origin'
    };
}

function jsonResponse(body, status, request, env) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            ...getCorsHeaders(request, env),
            'Content-Type': 'application/json; charset=utf-8'
        }
    });
}

function base64UrlEncode(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str) {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

async function importHmacKey(secret) {
    return crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign', 'verify']
    );
}

async function signJwt(payload, secret) {
    const header = { alg: 'HS256', typ: 'JWT' };
    const headerB64 = base64UrlEncode(encoder.encode(JSON.stringify(header)));
    const payloadB64 = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
    const signingInput = `${headerB64}.${payloadB64}`;

    const key = await importHmacKey(secret);
    const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput));
    const sigB64 = base64UrlEncode(new Uint8Array(sigBuf));
    return `${signingInput}.${sigB64}`;
}

async function verifyJwt(token, secret) {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [headerB64, payloadB64, sigB64] = parts;
    const signingInput = `${headerB64}.${payloadB64}`;

    const key = await importHmacKey(secret);
    const sigBytes = base64UrlDecode(sigB64);
    const valid = await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(signingInput));
    if (!valid) return null;

    const payload = JSON.parse(decoder.decode(base64UrlDecode(payloadB64)));
    const now = Math.floor(Date.now() / 1000);
    if (!payload.sub || !payload.exp || payload.exp < now) return null;
    return payload;
}

async function authenticateRequest(request, env) {
    const auth = request.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return null;
    const token = auth.slice(7).trim();
    if (!token || !env.JWT_SECRET) return null;
    try {
        return await verifyJwt(token, env.JWT_SECRET);
    } catch {
        return null;
    }
}

async function verifyGoogleToken({ idToken, accessToken }, env) {
    if (idToken) {
        const res = await fetch(`${GOOGLE_ENDPOINTS.TOKEN_INFO}?id_token=${encodeURIComponent(idToken)}`);
        if (!res.ok) return null;
        const info = await res.json();
        if (!info.sub) return null;
        if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_ID !== 'REPLACE_WITH_YOUR_GOOGLE_CLIENT_ID') {
            if (info.aud !== env.GOOGLE_CLIENT_ID) return null;
        }
        return {
            sub: String(info.sub),
            email: info.email || '',
            name: info.name || '',
            picture: info.picture || ''
        };
    }

    if (accessToken) {
        if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_ID !== 'REPLACE_WITH_YOUR_GOOGLE_CLIENT_ID') {
            const check = await fetch(`${GOOGLE_ENDPOINTS.TOKEN_INFO}?access_token=${encodeURIComponent(accessToken)}`);
            if (!check.ok) return null;
            const meta = await check.json();
            if (meta.aud && meta.aud !== env.GOOGLE_CLIENT_ID) return null;
        }
        const res = await fetch(GOOGLE_ENDPOINTS.USER_INFO, {
            headers: { Authorization: `Bearer ${accessToken}` }
        });
        if (!res.ok) return null;
        const info = await res.json();
        if (!info.sub) return null;
        return {
            sub: String(info.sub),
            email: info.email || '',
            name: info.name || '',
            picture: info.picture || ''
        };
    }

    return null;
}

export default {
    async fetch(request, env) {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: getCorsHeaders(request, env) });
        }

        const url = new URL(request.url);

        if (request.method === 'GET' && url.pathname === API_PATHS.HOME) {
            return htmlResponse(renderHomePage());
        }

        if (request.method === 'GET' && url.pathname === API_PATHS.PRIVACY) {
            return htmlResponse(renderPrivacyPage());
        }

        if (request.method === 'GET' && url.pathname === API_PATHS.HEALTH) {
            return jsonResponse({ ok: true }, 200, request, env);
        }

        // POST /auth/google -> Exchange Google OAuth token for a 30-day session JWT
        if (request.method === 'POST' && url.pathname === API_PATHS.AUTH_GOOGLE) {
            if (!env.JWT_SECRET) {
                return jsonResponse({ error: 'Server misconfigured: missing JWT_SECRET' }, 500, request, env);
            }
            let body;
            try {
                body = await request.json();
            } catch {
                return jsonResponse({ error: 'Invalid JSON body' }, 400, request, env);
            }

            const googleUser = await verifyGoogleToken(
                { idToken: body.id_token, accessToken: body.access_token },
                env
            );
            if (!googleUser) {
                return jsonResponse({ error: 'Invalid Google token' }, 401, request, env);
            }

            const now = Math.floor(Date.now() / 1000);
            const jwt = await signJwt(
                {
                    sub: googleUser.sub,
                    email: googleUser.email,
                    iat: now,
                    exp: now + JWT_TTL_SECONDS
                },
                env.JWT_SECRET
            );

            return jsonResponse({ token: jwt, user: googleUser }, 200, request, env);
        }

        // Protected sync endpoints
        if (url.pathname === API_PATHS.SYNC) {
            const session = await authenticateRequest(request, env);
            if (!session) {
                return jsonResponse({ error: 'Unauthorized' }, 401, request, env);
            }

            if (request.method === 'GET') {
                const row = await env.DB.prepare(
                    'SELECT data, updated_at FROM user_sync WHERE user_id = ?'
                )
                    .bind(session.sub)
                    .first();

                if (!row) {
                    return jsonResponse(
                        { version: 1, updatedAt: 0, sectionOpen: true, folders: [], trash: [] },
                        200,
                        request,
                        env
                    );
                }

                return new Response(row.data, {
                    status: 200,
                    headers: {
                        ...getCorsHeaders(request, env),
                        'Content-Type': 'application/json; charset=utf-8'
                    }
                });
            }

            if (request.method === 'PUT') {
                const raw = await request.text();
                if (encoder.encode(raw).length > MAX_PAYLOAD_BYTES) {
                    return jsonResponse({ error: 'Payload too large' }, 413, request, env);
                }

                let parsed;
                try {
                    parsed = JSON.parse(raw);
                } catch {
                    return jsonResponse({ error: 'Invalid JSON' }, 400, request, env);
                }

                const updatedAt = typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now();
                await env.DB.prepare(
                    `INSERT INTO user_sync (user_id, email, data, updated_at)
                     VALUES (?, ?, ?, ?)
                     ON CONFLICT(user_id) DO UPDATE SET
                       email = excluded.email,
                       data = excluded.data,
                       updated_at = excluded.updated_at`
                )
                    .bind(session.sub, session.email || '', raw, updatedAt)
                    .run();

                return jsonResponse({ ok: true, updatedAt }, 200, request, env);
            }

            if (request.method === 'DELETE') {
                await env.DB.prepare('DELETE FROM user_sync WHERE user_id = ?')
                    .bind(session.sub)
                    .run();

                return jsonResponse({ ok: true, deleted: true }, 200, request, env);
            }
        }

        return jsonResponse({ error: 'Not Found' }, 404, request, env);
    }
};
