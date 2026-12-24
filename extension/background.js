/* global chrome, browser, importScripts */
if (typeof importScripts === 'function') {
    importScripts('config.js', 'i18n.js');
}

const ext = globalThis.browser || globalThis.chrome;
const CFG = globalThis.GEMINEYE_CONFIG;
const I18N = globalThis.GemineyeI18n;
const t = (key, vars) => I18N.t(key, vars);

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
    const { AUTH_ACCOUNTS, LEGACY_AUTH_ACCOUNTS, LEGACY_AUTH_SINGLE } = CFG.STORAGE_KEYS;
    const res = await storageGet([AUTH_ACCOUNTS, LEGACY_AUTH_ACCOUNTS, LEGACY_AUTH_SINGLE]);
    const accounts = (res[AUTH_ACCOUNTS] && typeof res[AUTH_ACCOUNTS] === 'object')
        ? { ...res[AUTH_ACCOUNTS] }
        : {};
    let migrated = false;
    const keysToRemove = [];

    // One-time migration from legacy multi-account key (gmo_auth_accounts)
    const legacyMap = res[LEGACY_AUTH_ACCOUNTS];
    if (legacyMap && typeof legacyMap === 'object') {
        for (const [k, session] of Object.entries(legacyMap)) {
            const norm = normalizeEmail((session && session.user && session.user.email) || k);
            if (norm && !accounts[norm] && session && session.token) {
                accounts[norm] = session;
                migrated = true;
            }
        }
        keysToRemove.push(LEGACY_AUTH_ACCOUNTS);
    }

    // One-time migration from legacy single-account key (gmo_auth_session)
    const legacySingle = res[LEGACY_AUTH_SINGLE];
    if (legacySingle && legacySingle.token && legacySingle.user && legacySingle.user.email) {
        const key = normalizeEmail(legacySingle.user.email);
        if (key && !accounts[key]) {
            accounts[key] = legacySingle;
            migrated = true;
        }
        keysToRemove.push(LEGACY_AUTH_SINGLE);
    } else if (LEGACY_AUTH_SINGLE in res) {
        keysToRemove.push(LEGACY_AUTH_SINGLE);
    }

    if (migrated) {
        await storageSet({ [AUTH_ACCOUNTS]: accounts });
    }
    if (keysToRemove.length > 0) {
        await storageRemove(keysToRemove);
    }

    return accounts;
}

async function saveAccountsMap(accounts) {
    await storageSet({ [CFG.STORAGE_KEYS.AUTH_ACCOUNTS]: accounts });
}

function notifyGeminiTabsAuthChanged() {
    if (!ext.tabs || !ext.tabs.query) return;
    try {
        ext.tabs.query({ url: `${CFG.GEMINI_ORIGIN}/*` }, (tabs) => {
            if (!Array.isArray(tabs)) return;
            for (const tab of tabs) {
                if (tab && tab.id != null) {
                    try {
                        ext.tabs.sendMessage(tab.id, { type: 'AUTH_UPDATED' }, () => {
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
                    if (err) return reject(new Error(err.message || t('errAuthCancelled')));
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
    const workerBase = CFG.WORKER_API_URL.replace(/\/+$/, '');
    if (!CFG.GOOGLE_CLIENT_ID || CFG.GOOGLE_CLIENT_ID.includes('REPLACE_WITH_YOUR')) {
        throw new Error(t('errMissingClientId'));
    }

    const redirectUri = ext.identity.getRedirectURL(CFG.OAUTH.REDIRECT_PATH);
    const authUrl = new URL(CFG.OAUTH.AUTH_ENDPOINT);
    authUrl.searchParams.set('client_id', CFG.GOOGLE_CLIENT_ID);
    authUrl.searchParams.set('response_type', 'token');
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', CFG.OAUTH.SCOPE);
    authUrl.searchParams.set('prompt', 'select_account');
    const hint = normalizeEmail(loginHint);
    if (hint) {
        authUrl.searchParams.set('login_hint', hint);
    }

    const redirectResponse = await launchWebAuthFlow(authUrl.toString());
    if (!redirectResponse) {
        throw new Error(t('errAuthCancelled'));
    }

    const hash = new URL(redirectResponse).hash.replace(/^#/, '');
    const params = new URLSearchParams(hash);
    const accessToken = params.get('access_token');
    if (!accessToken) {
        throw new Error(params.get('error_description') || params.get('error') || t('errMissingGoogleToken'));
    }

    const res = await fetch(`${workerBase}${CFG.API_PATHS.AUTH_GOOGLE}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: accessToken })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token || !data.user || !data.user.email) {
        throw new Error(data.error || t('errWorkerAuth', { status: res.status }));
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

    const syncUrl = `${CFG.WORKER_API_URL.replace(/\/+$/, '')}${CFG.API_PATHS.SYNC}?_t=${Date.now()}`;
    const res = await fetch(syncUrl, {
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

    const syncUrl = `${CFG.WORKER_API_URL.replace(/\/+$/, '')}${CFG.API_PATHS.SYNC}`;
    const res = await fetch(syncUrl, {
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

async function syncDelete(accountEmail) {
    const match = await getMatchingSession(accountEmail);
    if (!match.session) {
        return {
            ok: false,
            unauthenticated: true,
            reason: match.reason,
            activeEmail: normalizeEmail(accountEmail)
        };
    }

    const syncUrl = `${CFG.WORKER_API_URL.replace(/\/+$/, '')}${CFG.API_PATHS.SYNC}`;
    const res = await fetch(syncUrl, {
        method: 'DELETE',
        headers: {
            Authorization: `Bearer ${match.session.token}`
        }
    });
    if (res.status === 401) {
        delete match.accounts[match.emailKey];
        await saveAccountsMap(match.accounts);
        notifyGeminiTabsAuthChanged();
        return {
            ok: false,
            unauthenticated: true,
            reason: 'token_expired',
            activeEmail: match.emailKey,
            accounts: serializeAccountsList(match.accounts)
        };
    }
    if (!res.ok) {
        return { ok: false, error: `HTTP ${res.status}` };
    }

    // Sign out locally so an open Gemini tab does not immediately re-upload the deleted row
    delete match.accounts[match.emailKey];
    await saveAccountsMap(match.accounts);
    notifyGeminiTabsAuthChanged();

    return {
        ok: true,
        deleted: true,
        accounts: serializeAccountsList(match.accounts)
    };
}

ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return undefined;

    (async () => {
        try {
            if (msg.type === 'AUTH_STATUS') {
                const accounts = await getAccountsMap();
                const list = serializeAccountsList(accounts);
                const redirectUri = ext.identity && ext.identity.getRedirectURL
                    ? ext.identity.getRedirectURL(CFG.OAUTH.REDIRECT_PATH)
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

            if (msg.type === 'SYNC_DELETE') {
                sendResponse(await syncDelete(msg.accountEmail));
                return;
            }

            sendResponse({ ok: false, error: t('errUnknownMessage') });
        } catch (err) {
            sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
        }
    })();

    return true;
});
