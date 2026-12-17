/* global chrome, browser, importScripts, GMO_CONFIG */
if (typeof importScripts === 'function') {
    importScripts('config.js');
}

const ext = globalThis.browser || globalThis.chrome;
const AUTH_STORAGE_KEY = 'gmo_auth_session';

function getConfig() {
    return globalThis.GMO_CONFIG || {
        WORKER_API_URL: 'https://gemini-folders-sync.zambitofrancesco03.workers.dev',
        GOOGLE_CLIENT_ID: 'REPLACE_WITH_YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com'
    };
}

function storageGet(keys) {
    return new Promise((resolve) => {
        ext.storage.local.get(keys, (res) => resolve(res || {}));
    });
}

function storageSet(obj) {
    return new Promise((resolve) => {
        ext.storage.local.set(obj, () => resolve());
    });
}

function storageRemove(keys) {
    return new Promise((resolve) => {
        ext.storage.local.remove(keys, () => resolve());
    });
}

async function getSession() {
    const res = await storageGet([AUTH_STORAGE_KEY]);
    return res[AUTH_STORAGE_KEY] || null;
}

function launchWebAuthFlow(url) {
    return new Promise((resolve, reject) => {
        try {
            const maybePromise = ext.identity.launchWebAuthFlow(
                { url, interactive: true },
                (redirectUrl) => {
                    const err = ext.runtime && ext.runtime.lastError;
                    if (err) return reject(new Error(err.message || 'OAuth cancelled'));
                    resolve(redirectUrl);
                }
            );
            if (maybePromise && typeof maybePromise.then === 'function') {
                maybePromise.then(resolve, reject);
            }
        } catch (err) {
            reject(err);
        }
    });
}

async function loginWithGoogle() {
    const { WORKER_API_URL, GOOGLE_CLIENT_ID } = getConfig();
    if (!GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID.includes('REPLACE_WITH_YOUR')) {
        throw new Error('Configura GOOGLE_CLIENT_ID in extension/config.js prima di accedere.');
    }

    const redirectUri = ext.identity.getRedirectURL('oauth2');
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', GOOGLE_CLIENT_ID);
    authUrl.searchParams.set('response_type', 'token');
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('prompt', 'select_account');

    const redirectResponse = await launchWebAuthFlow(authUrl.toString());
    if (!redirectResponse) {
        throw new Error('Accesso annullato');
    }

    const hash = new URL(redirectResponse).hash.replace(/^#/, '');
    const params = new URLSearchParams(hash);
    const accessToken = params.get('access_token');
    if (!accessToken) {
        throw new Error(params.get('error_description') || params.get('error') || 'Token Google mancante');
    }

    const res = await fetch(`${WORKER_API_URL.replace(/\/+$/, '')}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: accessToken })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) {
        throw new Error(data.error || `Errore autenticazione Worker (HTTP ${res.status})`);
    }

    const session = {
        token: data.token,
        user: data.user,
        signedInAt: Date.now()
    };
    await storageSet({ [AUTH_STORAGE_KEY]: session });
    return session;
}

async function syncPull() {
    const session = await getSession();
    if (!session || !session.token) {
        return { ok: false, unauthenticated: true };
    }
    const { WORKER_API_URL } = getConfig();
    const res = await fetch(`${WORKER_API_URL.replace(/\/+$/, '')}/sync?_t=${Date.now()}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${session.token}` },
        cache: 'no-store'
    });
    if (res.status === 401) {
        await storageRemove([AUTH_STORAGE_KEY]);
        return { ok: false, unauthenticated: true };
    }
    if (!res.ok) {
        return { ok: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    return { ok: true, data, user: session.user };
}

async function syncPush(payload) {
    const session = await getSession();
    if (!session || !session.token) {
        return { ok: false, unauthenticated: true };
    }
    const { WORKER_API_URL } = getConfig();
    const res = await fetch(`${WORKER_API_URL.replace(/\/+$/, '')}/sync`, {
        method: 'PUT',
        headers: {
            Authorization: `Bearer ${session.token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
    });
    if (res.status === 401) {
        await storageRemove([AUTH_STORAGE_KEY]);
        return { ok: false, unauthenticated: true };
    }
    if (!res.ok) {
        return { ok: false, error: `HTTP ${res.status}` };
    }
    return { ok: true };
}

ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return undefined;

    (async () => {
        try {
            if (msg.type === 'AUTH_STATUS') {
                const session = await getSession();
                const redirectUri = ext.identity && ext.identity.getRedirectURL
                    ? ext.identity.getRedirectURL('oauth2')
                    : '';
                sendResponse({
                    ok: true,
                    signedIn: Boolean(session && session.token),
                    user: session ? session.user : null,
                    redirectUri
                });
                return;
            }

            if (msg.type === 'AUTH_LOGIN') {
                const session = await loginWithGoogle();
                sendResponse({ ok: true, signedIn: true, user: session.user });
                return;
            }

            if (msg.type === 'AUTH_LOGOUT') {
                await storageRemove([AUTH_STORAGE_KEY]);
                sendResponse({ ok: true, signedIn: false, user: null });
                return;
            }

            if (msg.type === 'SYNC_PULL') {
                sendResponse(await syncPull());
                return;
            }

            if (msg.type === 'SYNC_PUSH') {
                sendResponse(await syncPush(msg.payload));
                return;
            }

            sendResponse({ ok: false, error: 'Unknown message type' });
        } catch (err) {
            sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
        }
    })();

    return true; // keep message channel open for async response
});
