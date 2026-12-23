/* global chrome, browser */
const ext = globalThis.browser || globalThis.chrome;

const extVersionEl = document.getElementById('ext-version');
const syncDotEl = document.getElementById('sync-dot');
const syncTitleEl = document.getElementById('sync-title');
const syncSubEl = document.getElementById('sync-sub');
const quickLoginBtn = document.getElementById('quick-login-btn');
const errorStatusEl = document.getElementById('error-status');
const accountsListEl = document.getElementById('accounts-list');
const addAccountBtn = document.getElementById('add-account-btn');
const redirectBoxEl = document.getElementById('redirect-box');
const redirectUriEl = document.getElementById('redirect-uri');

if (extVersionEl && ext.runtime && ext.runtime.getManifest) {
    extVersionEl.textContent = `v${ext.runtime.getManifest().version}`;
}

let currentAccounts = [];
let activePageInfo = null; // { onGemini, activeEmail, syncState, syncDetail }

function normalizeEmail(email) {
    return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function sendBgMessage(msg) {
    return new Promise((resolve) => {
        ext.runtime.sendMessage(msg, (res) => resolve(res || { ok: false, error: 'Nessuna risposta' }));
    });
}

function queryActiveGeminiTabState() {
    return new Promise((resolve) => {
        if (!ext.tabs || !ext.tabs.query) {
            return resolve({ onGemini: false, activeEmail: '', syncState: 'idle', syncDetail: '' });
        }
        ext.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const tab = Array.isArray(tabs) ? tabs[0] : null;
            const isGemini = Boolean(tab && tab.url && tab.url.startsWith('https://gemini.google.com/'));
            if (!isGemini || tab.id == null) {
                return resolve({ onGemini: false, activeEmail: '', syncState: 'idle', syncDetail: '' });
            }
            try {
                ext.tabs.sendMessage(tab.id, { type: 'GET_SYNC_STATE' }, (res) => {
                    const err = ext.runtime && ext.runtime.lastError;
                    if (err || !res) {
                        return resolve({ onGemini: true, activeEmail: '', syncState: 'idle', syncDetail: '' });
                    }
                    resolve({
                        onGemini: true,
                        activeEmail: normalizeEmail(res.activeEmail),
                        syncState: res.syncState || 'idle',
                        syncDetail: res.syncDetail || ''
                    });
                });
            } catch {
                resolve({ onGemini: true, activeEmail: '', syncState: 'idle', syncDetail: '' });
            }
        });
    });
}

function setError(text) {
    if (!text) {
        errorStatusEl.textContent = '';
        errorStatusEl.classList.add('hidden');
        return;
    }
    errorStatusEl.textContent = text;
    errorStatusEl.classList.remove('hidden');
}

function renderAll() {
    const activeEmail = activePageInfo ? activePageInfo.activeEmail : '';
    const onGemini = Boolean(activePageInfo && activePageInfo.onGemini);
    const matchedAccount = activeEmail
        ? currentAccounts.find(u => normalizeEmail(u.email) === activeEmail)
        : null;

    // 1. Sezione "Stato sync"
    syncDotEl.className = 'sync-dot';
    quickLoginBtn.classList.add('hidden');
    quickLoginBtn.dataset.hint = '';

    if (!onGemini) {
        syncDotEl.classList.add('idle');
        syncTitleEl.textContent = 'Apri Gemini per sincronizzare';
        syncSubEl.textContent = currentAccounts.length > 0
            ? `${currentAccounts.length} account collegat${currentAccounts.length === 1 ? 'o' : 'i'} pronti al sync automatico.`
            : 'Nessun account collegato.';
    } else if (!activeEmail) {
        syncDotEl.classList.add('idle');
        syncTitleEl.textContent = 'Account Gemini non rilevato';
        syncSubEl.textContent = 'Ricarica la pagina di Gemini o attendi il caricamento del profilo.';
    } else if (matchedAccount) {
        if (activePageInfo && activePageInfo.syncState === 'error') {
            syncDotEl.classList.add('error');
            syncTitleEl.textContent = 'Errore di sincronizzazione';
            syncSubEl.textContent = activePageInfo.syncDetail || `Account: ${matchedAccount.email}`;
        } else {
            syncDotEl.classList.add('synced');
            syncTitleEl.textContent = 'Sync attivo';
            syncSubEl.textContent = `Sincronizzato con ${matchedAccount.email}`;
        }
    } else {
        syncDotEl.classList.add('paused');
        syncTitleEl.textContent = 'Sync in pausa • Account non collegato';
        syncSubEl.textContent = `Su Gemini stai usando ${activeEmail}, ma questo account non è connesso all'estensione. Le modifiche restano solo in locale.`;
        quickLoginBtn.textContent = `Accedi con ${activeEmail}`;
        quickLoginBtn.dataset.hint = activeEmail;
        quickLoginBtn.classList.remove('hidden');
    }

    // 2. Lista account collegati
    accountsListEl.replaceChildren();
    if (currentAccounts.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'accounts-empty';
        empty.textContent = 'Nessun account Google collegato.';
        accountsListEl.appendChild(empty);
        addAccountBtn.textContent = 'Accedi con Google';
        addAccountBtn.className = quickLoginBtn.classList.contains('hidden') ? 'btn btn-primary' : 'btn btn-secondary';
    } else {
        addAccountBtn.textContent = '+ Aggiungi altro account Google';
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
                badge.textContent = 'In uso';
                nameRow.appendChild(badge);
            }

            const emailEl = document.createElement('div');
            emailEl.className = 'account-email';
            emailEl.textContent = user.email;

            info.appendChild(nameRow);
            info.appendChild(emailEl);
            row.appendChild(info);

            const logoutBtn = document.createElement('button');
            logoutBtn.type = 'button';
            logoutBtn.className = 'btn-mini';
            logoutBtn.textContent = 'Esci';
            logoutBtn.title = `Disconnetti ${user.email}`;
            logoutBtn.addEventListener('click', async () => {
                logoutBtn.disabled = true;
                setError('');
                const res = await sendBgMessage({ type: 'AUTH_LOGOUT', email: user.email });
                if (res && res.ok) {
                    currentAccounts = res.accounts || [];
                }
                activePageInfo = await queryActiveGeminiTabState();
                renderAll();
            });
            row.appendChild(logoutBtn);

            accountsListEl.appendChild(row);
        }
    }
}

async function handleLogin(loginHint = '') {
    quickLoginBtn.disabled = true;
    addAccountBtn.disabled = true;
    setError('');
    syncTitleEl.textContent = 'Accesso con Google in corso…';

    const res = await sendBgMessage({ type: 'AUTH_LOGIN', loginHint });
    quickLoginBtn.disabled = false;
    addAccountBtn.disabled = false;

    if (!res || !res.ok) {
        setError((res && res.error) || 'Accesso annullato o fallito');
    } else {
        currentAccounts = res.accounts || [];
    }
    // Attende un attimo che la scheda Gemini riceva AUTH_UPDATED e avvii il pull
    await new Promise(r => setTimeout(r, 150));
    activePageInfo = await queryActiveGeminiTabState();
    renderAll();
}

quickLoginBtn.addEventListener('click', () => handleLogin(quickLoginBtn.dataset.hint || ''));
addAccountBtn.addEventListener('click', () => handleLogin(''));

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
