/**
 * Cloudflare Worker + D1 backend for Gemineye
 *
 * Endpoints:
 *   GET    /health       -> { ok: true }
 *   POST   /auth/google  -> Verifies Google access_token or id_token, returns 30-day HS256 JWT
 *   GET    /sync         -> Reads authenticated user's folders & trash JSON from D1
 *   PUT    /sync         -> Saves authenticated user's folders & trash JSON to D1
 *   DELETE /sync         -> Permanently deletes authenticated user's cloud data from D1
 */

const JWT_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const MAX_PAYLOAD_BYTES = 512 * 1024; // 512 KB safety cap per user
const DEFAULT_GEMINI_ORIGIN = 'https://gemini.google.com';

const API_PATHS = {
    HEALTH: '/health',
    AUTH_GOOGLE: '/auth/google',
    SYNC: '/sync'
};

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
