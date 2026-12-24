/* global chrome, browser */
const ext = globalThis.browser || globalThis.chrome;
const CFG = globalThis.GEMINEYE_CONFIG;
const I18N = globalThis.GemineyeI18n;

const extVersionEl = document.getElementById('ext-version');
const syncSectionLabelEl = document.getElementById('sync-section-label');
const accountsSectionLabelEl = document.getElementById('accounts-section-label');
const redirectSummaryEl = document.getElementById('redirect-summary');
const syncDotEl = document.getElementById('sync-dot');
const syncTitleEl = document.getElementById('sync-title');
const syncSubEl = document.getElementById('sync-sub');
const quickLoginBtn = document.getElementById('quick-login-btn');
const errorStatusEl = document.getElementById('error-status');
const accountsListEl = document.getElementById('accounts-list');
const addAccountBtn = document.getElementById('add-account-btn');
const redirectBoxEl = document.getElementById('redirect-box');
const redirectUriEl = document.getElementById('redirect-uri');
const privacyLinkEl = document.getElementById('privacy-link');

if (privacyLinkEl && CFG && CFG.PRIVACY_POLICY_URL) {
    privacyLinkEl.href = CFG.PRIVACY_POLICY_URL;
}

if (extVersionEl && ext && ext.runtime && ext.runtime.getManifest) {
    extVersionEl.textContent = `v${ext.runtime.getManifest().version}`;
}

let currentLang = I18N.detectLang();
let currentAccounts = [];
let activePageInfo = null; // { onGemini, activeEmail, syncState, syncDetail, lang }

const t = (key, vars) => I18N.t(key, vars, currentLang);

function applyStaticLabels() {
    document.documentElement.lang = currentLang;
    document.documentElement.dir = I18N.isRtl(currentLang) ? 'rtl' : 'ltr';
    syncSectionLabelEl.textContent = t('syncStateLabel');
    accountsSectionLabelEl.textContent = t('connectedAccountsLabel');
    redirectSummaryEl.textContent = t('oauthRedirectUri');
    if (privacyLinkEl) privacyLinkEl.textContent = t('privacyPolicy');
}

function normalizeEmail(email) {
    return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function sendBgMessage(msg) {
    return new Promise((resolve) => {
        ext.runtime.sendMessage(msg, (res) => resolve(res || { ok: false, error: t('errNoResponse') }));
    });
}

function queryActiveGeminiTabState() {
    const geminiPrefix = `${CFG.GEMINI_ORIGIN}/`;
    return new Promise((resolve) => {
        if (!ext.tabs || !ext.tabs.query) {
            return resolve({ onGemini: false, activeEmail: '', syncState: 'idle', syncDetail: '', lang: '' });
        }
        ext.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const tab = Array.isArray(tabs) ? tabs[0] : null;
            const isGemini = Boolean(tab && tab.url && tab.url.startsWith(geminiPrefix));
            if (!isGemini || tab.id == null) {
                return resolve({ onGemini: false, activeEmail: '', syncState: 'idle', syncDetail: '', lang: '' });
            }
            try {
                ext.tabs.sendMessage(tab.id, { type: 'GET_SYNC_STATE' }, (res) => {
                    const err = ext.runtime && ext.runtime.lastError;
                    if (err || !res) {
                        return resolve({ onGemini: true, activeEmail: '', syncState: 'idle', syncDetail: '', lang: '' });
                    }
                    resolve({
                        onGemini: true,
                        activeEmail: normalizeEmail(res.activeEmail),
                        syncState: res.syncState || 'idle',
                        syncDetail: res.syncDetail || '',
                        lang: res.lang || ''
                    });
                });
            } catch {
                resolve({ onGemini: true, activeEmail: '', syncState: 'idle', syncDetail: '', lang: '' });
            }
        });
    });
}

function setStatus(text, isSuccess = false) {
    if (!text) {
        errorStatusEl.textContent = '';
        errorStatusEl.classList.remove('is-success');
        errorStatusEl.classList.add('hidden');
        return;
    }
    errorStatusEl.textContent = text;
    errorStatusEl.classList.toggle('is-success', Boolean(isSuccess));
    errorStatusEl.classList.remove('hidden');
}

function setError(text) {
    setStatus(text, false);
}

function createTrashIconSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const paths = [
        'M3 6h18',
        'M8 6V4h8v2',
        'M19 6l-1 14H6L5 6',
        'M10 11v6',
        'M14 11v6'
    ];
    for (const d of paths) {
        const p = document.createElementNS(ns, 'path');
        p.setAttribute('d', d);
        svg.appendChild(p);
    }
    return svg;
}

function renderAll() {
    if (activePageInfo && activePageInfo.lang) {
        currentLang = I18N.detectLang(activePageInfo.lang);
    }
    applyStaticLabels();

    const activeEmail = activePageInfo ? activePageInfo.activeEmail : '';
    const onGemini = Boolean(activePageInfo && activePageInfo.onGemini);
    const matchedAccount = activeEmail
        ? currentAccounts.find(u => normalizeEmail(u.email) === activeEmail)
        : null;

    // 1. Sync state section
    syncDotEl.className = 'sync-dot';
    quickLoginBtn.classList.add('hidden');
    quickLoginBtn.dataset.hint = '';

    if (!onGemini) {
        syncDotEl.classList.add('idle');
        syncTitleEl.textContent = t('openGeminiToSync');
        syncSubEl.textContent = currentAccounts.length === 1
            ? t('accountsReadyOne')
            : (currentAccounts.length > 1
                ? t('accountsReadyMany', { count: currentAccounts.length })
                : t('noAccountsConnected'));
    } else if (!activeEmail) {
        syncDotEl.classList.add('idle');
        syncTitleEl.textContent = t('accountNotDetected');
        syncSubEl.textContent = t('accountNotDetectedSub');
    } else if (matchedAccount) {
        if (activePageInfo && activePageInfo.syncState === 'error') {
            syncDotEl.classList.add('error');
            syncTitleEl.textContent = t('syncError');
            syncSubEl.textContent = activePageInfo.syncDetail || t('syncErrorAccount', { email: matchedAccount.email });
        } else {
            syncDotEl.classList.add('synced');
            syncTitleEl.textContent = t('syncActive');
            syncSubEl.textContent = t('syncedWith', { email: matchedAccount.email });
        }
    } else {
        syncDotEl.classList.add('paused');
        syncTitleEl.textContent = t('syncPausedUnlinked');
        syncSubEl.textContent = t('syncPausedUnlinkedSub', { email: activeEmail });
        quickLoginBtn.textContent = t('signInWith', { email: activeEmail });
        quickLoginBtn.dataset.hint = activeEmail;
        quickLoginBtn.classList.remove('hidden');
    }

    // 2. Connected accounts list
    accountsListEl.replaceChildren();
    if (currentAccounts.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'accounts-empty';
        empty.textContent = t('noAccountsConnected');
        accountsListEl.appendChild(empty);
        addAccountBtn.textContent = t('signInWithGoogle');
        addAccountBtn.className = quickLoginBtn.classList.contains('hidden') ? 'btn btn-primary' : 'btn btn-secondary';
    } else {
        addAccountBtn.textContent = t('addAnotherAccount');
        addAccountBtn.className = 'btn btn-secondary';

        for (const user of currentAccounts) {
            const isMatch = Boolean(activeEmail && normalizeEmail(user.email) === activeEmail);

            const row = document.createElement('div');
            row.className = 'account-row' + (isMatch ? ' is-active' : '');

            const img = document.createElement('img');
            img.className = 'avatar';
            img.alt = '';
            if (user.picture) img.src = user.picture;
            row.appendChild(img);

            const info = document.createElement('div');
            info.className = 'account-info';

            const nameRow = document.createElement('div');
            nameRow.className = 'account-name-row';

            const nameEl = document.createElement('span');
            nameEl.className = 'account-name';
            nameEl.textContent = user.name || user.email;
            nameRow.appendChild(nameEl);

            if (isMatch) {
                const badge = document.createElement('span');
                badge.className = 'active-pill';
                badge.textContent = t('inUseBadge');
                nameRow.appendChild(badge);
            }

            const emailEl = document.createElement('div');
            emailEl.className = 'account-email';
            emailEl.textContent = user.email;

            info.appendChild(nameRow);
            info.appendChild(emailEl);
            row.appendChild(info);

            const actions = document.createElement('div');
            actions.className = 'account-actions';

            const deleteBtn = document.createElement('button');
            deleteBtn.type = 'button';
            deleteBtn.className = 'btn-icon-danger';
            deleteBtn.title = t('deleteCloudDataTitle', { email: user.email });
            deleteBtn.setAttribute('aria-label', t('deleteCloudDataTitle', { email: user.email }));
            deleteBtn.appendChild(createTrashIconSvg());

            const logoutBtn = document.createElement('button');
            logoutBtn.type = 'button';
            logoutBtn.className = 'btn-mini';
            logoutBtn.textContent = t('signOut');
            logoutBtn.title = t('signOutTitle', { email: user.email });

            deleteBtn.addEventListener('click', async () => {
                if (!window.confirm(t('confirmDeleteCloudData', { email: user.email }))) return;
                deleteBtn.disabled = true;
                logoutBtn.disabled = true;
                setError('');
                const res = await sendBgMessage({ type: 'SYNC_DELETE', accountEmail: user.email });
                if (res && res.ok) {
                    currentAccounts = res.accounts || [];
                    setStatus(t('cloudDataDeleted', { email: user.email }), true);
                } else {
                    if (res && Array.isArray(res.accounts)) {
                        currentAccounts = res.accounts;
                    }
                    setError((res && res.error) || t('deleteCloudDataFailed'));
                }
                activePageInfo = await queryActiveGeminiTabState();
                renderAll();
            });

            logoutBtn.addEventListener('click', async () => {
                deleteBtn.disabled = true;
                logoutBtn.disabled = true;
                setError('');
                const res = await sendBgMessage({ type: 'AUTH_LOGOUT', email: user.email });
                if (res && res.ok) {
                    currentAccounts = res.accounts || [];
                }
                activePageInfo = await queryActiveGeminiTabState();
                renderAll();
            });

            actions.appendChild(deleteBtn);
            actions.appendChild(logoutBtn);
            row.appendChild(actions);

            accountsListEl.appendChild(row);
        }
    }
}

async function handleLogin(loginHint = '') {
    quickLoginBtn.disabled = true;
    addAccountBtn.disabled = true;
    setError('');
    syncTitleEl.textContent = t('signingIn');

    const res = await sendBgMessage({ type: 'AUTH_LOGIN', loginHint });
    quickLoginBtn.disabled = false;
    addAccountBtn.disabled = false;

    if (!res || !res.ok) {
        setError((res && res.error) || t('signInFailed'));
    } else {
        currentAccounts = res.accounts || [];
    }
    await new Promise(r => setTimeout(r, 150));
    activePageInfo = await queryActiveGeminiTabState();
    renderAll();
}

quickLoginBtn.addEventListener('click', () => handleLogin(quickLoginBtn.dataset.hint || ''));
addAccountBtn.addEventListener('click', () => handleLogin(''));

applyStaticLabels();
syncTitleEl.textContent = t('checking');

(async () => {
    const [authRes, pageRes] = await Promise.all([
        sendBgMessage({ type: 'AUTH_STATUS' }),
        queryActiveGeminiTabState()
    ]);

    if (authRes && authRes.redirectUri) {
        redirectUriEl.textContent = authRes.redirectUri;
        redirectBoxEl.classList.remove('hidden');
    }
    currentAccounts = (authRes && Array.isArray(authRes.accounts)) ? authRes.accounts : [];
    activePageInfo = pageRes;
    renderAll();
})();
