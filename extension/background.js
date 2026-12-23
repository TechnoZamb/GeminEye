/* global chrome, browser, importScripts, GMO_CONFIG */
if (typeof importScripts === 'function') {
    importScripts('config.js');
}

const ext = globalThis.browser || globalThis.chrome;
const LEGACY_AUTH_KEY = 'gmo_auth_session';
const ACCOUNTS_STORAGE_KEY = 'gmo_auth_accounts';

function getConfig() {
    return (typeof GMO_CONFIG !== 'undefined' ? GMO_CONFIG : globalThis.GMO_CONFIG) || {
        WORKER_API_URL: 'https://gemini-folders-sync.zambitofrancesco03.workers.dev',
        GOOGLE_CLIENT_ID: 'REPLACE_WITH_YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com'
    };
}

function normalizeEmail(email) {
    return typeof email === 'string' ? email.trim().toLowerCase() : '';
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

async function getAccountsMap() {
    const res = await storageGet([ACCOUNTS_STORAGE_KEY, LEGACY_AUTH_KEY]);
    const accounts = (res[ACCOUNTS_STORAGE_KEY] && typeof res[ACCOUNTS_STORAGE_KEY] === 'object')
        ? { ...res[ACCOUNTS_STORAGE_KEY] }
        : {};

    // Migrazione una tantum dalla vecchia chiave singolo-account
    const legacy = res[LEGACY_AUTH_KEY];
    if (legacy && legacy.token && legacy.user && legacy.user.email) {
        const key = normalizeEmail(legacy.user.email);
        if (key && !accounts[key]) {
            accounts[key] = legacy;
            await storageSet({ [ACCOUNTS_STORAGE_KEY]: accounts });
        }
        await storageRemove([LEGACY_AUTH_KEY]);
    }

    return accounts;
}

async function saveAccountsMap(accounts) {
    await storageSet({ [ACCOUNTS_STORAGE_KEY]: accounts });
}

function notifyGeminiTabsAuthChanged() {
    if (!ext.tabs || !ext.tabs.query) return;
    try {
        ext.tabs.query({ url: 'https://gemini.google.com/*' }, (tabs) => {
            if (!Array.isArray(tabs)) return;
            for (const tab of tabs) {
                if (tab && tab.id != null) {
                    try {
                        ext.tabs.sendMessage(tab.id, { type: 'AUTH_UPDATED' }, () => {
                            // Ignora lastError se il content script non è pronto
                            void (ext.runtime && ext.runtime.lastError);
                        });
                    } catch {
                        // ignore
                    }
                }
            }
        });
    } catch {
        // ignore
    }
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

async function loginWithGoogle(loginHint = '') {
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
    const hint = normalizeEmail(loginHint);
    if (hint) {
        authUrl.searchParams.set('login_hint', hint);
    }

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
    if (!res.ok || !data.token || !data.user || !data.user.email) {
        throw new Error(data.error || `Errore autenticazione Worker (HTTP ${res.status})`);
    }

    const emailKey = normalizeEmail(data.user.email);
    const session = {
        token: data.token,
        user: {
            sub: data.user.sub,
            email: data.user.email,
            name: data.user.name || '',
            picture: data.user.picture || ''
        },
        signedInAt: Date.now()
    };

    const accounts = await getAccountsMap();
    accounts[emailKey] = session;
    await saveAccountsMap(accounts);
    notifyGeminiTabsAuthChanged();

    return { session, accounts };
}

async function logoutAccount(email = '') {
    const accounts = await getAccountsMap();
    const key = normalizeEmail(email);
    if (key) {
        delete accounts[key];
    } else {
        for (const k of Object.keys(accounts)) {
            delete accounts[k];
        }
    }
    await saveAccountsMap(accounts);
    notifyGeminiTabsAuthChanged();
    return accounts;
}

function serializeAccountsList(accounts) {
    return Object.values(accounts)
        .filter(s => s && s.token && s.user && s.user.email)
        .sort((a, b) => (b.signedInAt || 0) - (a.signedInAt || 0))
        .map(s => s.user);
}

async function getMatchingSession(accountEmail) {
    const key = normalizeEmail(accountEmail);
    const accounts = await getAccountsMap();
    const accountKeys = Object.keys(accounts);
    if (!key) {
        return { session: null, reason: 'no_page_account', hasOtherAccounts: accountKeys.length > 0 };
    }
    const session = accounts[key];
    if (!session || !session.token) {
        return { session: null, reason: 'account_not_logged_in', hasOtherAccounts: accountKeys.length > 0 };
    }
    return { session, emailKey: key, accounts };
}

async function syncPull(accountEmail) {
    const match = await getMatchingSession(accountEmail);
    if (!match.session) {
        return {
            ok: false,
            unauthenticated: true,
            reason: match.reason,
            hasOtherAccounts: match.hasOtherAccounts,
            activeEmail: normalizeEmail(accountEmail)
        };
    }

    const { WORKER_API_URL } = getConfig();
    const res = await fetch(`${WORKER_API_URL.replace(/\/+$/, '')}/sync?_t=${Date.now()}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${match.session.token}` },
        cache: 'no-store'
    });
    if (res.status === 401) {
        delete match.accounts[match.emailKey];
        await saveAccountsMap(match.accounts);
        notifyGeminiTabsAuthChanged();
        return {
            ok: false,
            unauthenticated: true,
            reason: 'token_expired',
            activeEmail: match.emailKey
        };
    }
    if (!res.ok) {
        return { ok: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    return { ok: true, data, user: match.session.user };
}

async function syncPush(accountEmail, payload) {
    const match = await getMatchingSession(accountEmail);
    if (!match.session) {
        return {
            ok: false,
            unauthenticated: true,
            reason: match.reason,
            hasOtherAccounts: match.hasOtherAccounts,
            activeEmail: normalizeEmail(accountEmail)
        };
    }

    const { WORKER_API_URL } = getConfig();
    const res = await fetch(`${WORKER_API_URL.replace(/\/+$/, '')}/sync`, {
        method: 'PUT',
        headers: {
            Authorization: `Bearer ${match.session.token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
    });
    if (res.status === 401) {
        delete match.accounts[match.emailKey];
        await saveAccountsMap(match.accounts);
        notifyGeminiTabsAuthChanged();
        return {
            ok: false,
            unauthenticated: true,
            reason: 'token_expired',
            activeEmail: match.emailKey
        };
    }
    if (!res.ok) {
        return { ok: false, error: `HTTP ${res.status}` };
    }
    return { ok: true, user: match.session.user };
}

ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return undefined;

    (async () => {
        try {
            if (msg.type === 'AUTH_STATUS') {
                const accounts = await getAccountsMap();
                const list = serializeAccountsList(accounts);
                const redirectUri = ext.identity && ext.identity.getRedirectURL
                    ? ext.identity.getRedirectURL('oauth2')
                    : '';
                sendResponse({
                    ok: true,
                    signedIn: list.length > 0,
                    accounts: list,
                    redirectUri
                });
                return;
            }

            if (msg.type === 'AUTH_LOGIN') {
                const { session, accounts } = await loginWithGoogle(msg.loginHint || '');
                sendResponse({
                    ok: true,
                    signedIn: true,
                    user: session.user,
                    accounts: serializeAccountsList(accounts)
                });
                return;
            }

            if (msg.type === 'AUTH_LOGOUT') {
                const accounts = await logoutAccount(msg.email || '');
                const list = serializeAccountsList(accounts);
                sendResponse({
                    ok: true,
                    signedIn: list.length > 0,
                    accounts: list
                });
                return;
            }

            if (msg.type === 'SYNC_PULL') {
                sendResponse(await syncPull(msg.accountEmail));
                return;
            }

            if (msg.type === 'SYNC_PUSH') {
                sendResponse(await syncPush(msg.accountEmail, msg.payload));
                return;
            }

            sendResponse({ ok: false, error: 'Unknown message type' });
        } catch (err) {
            sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
        }
    })();

    return true;
});
