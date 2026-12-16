/* global chrome, browser */
const ext = globalThis.browser || globalThis.chrome;

const signedOutView = document.getElementById('signed-out-view');
const signedInView = document.getElementById('signed-in-view');
const loginBtn = document.getElementById('login-btn');
const logoutBtn = document.getElementById('logout-btn');
const userAvatar = document.getElementById('user-avatar');
const userName = document.getElementById('user-name');
const userEmail = document.getElementById('user-email');
const statusEl = document.getElementById('status');
const redirectBox = document.getElementById('redirect-box');
const redirectUriEl = document.getElementById('redirect-uri');

function sendMessage(msg) {
    return new Promise((resolve) => {
        ext.runtime.sendMessage(msg, (res) => resolve(res || { ok: false, error: 'Nessuna risposta' }));
    });
}

function setStatus(text, isError = false) {
    statusEl.textContent = text || '';
    statusEl.classList.toggle('error', isError);
}

function renderState(res) {
    if (res.redirectUri) {
        redirectUriEl.textContent = res.redirectUri;
        redirectBox.classList.remove('hidden');
    }
    if (res.signedIn && res.user) {
        signedOutView.classList.add('hidden');
        signedInView.classList.remove('hidden');
        userName.textContent = res.user.name || 'Account Google';
        userEmail.textContent = res.user.email || '';
        if (res.user.picture) {
            userAvatar.src = res.user.picture;
            userAvatar.classList.remove('hidden');
        } else {
            userAvatar.classList.add('hidden');
        }
        setStatus('Sync cloud attivo su Cloudflare D1');
    } else {
        signedInView.classList.add('hidden');
        signedOutView.classList.remove('hidden');
        setStatus('Accedi per sincronizzare cartelle e cestino tra dispositivi.');
    }
}

loginBtn.addEventListener('click', async () => {
    loginBtn.disabled = true;
    setStatus('Accesso con Google in corso...');
    const res = await sendMessage({ type: 'AUTH_LOGIN' });
    loginBtn.disabled = false;
    if (!res.ok) {
        setStatus(res.error || 'Accesso fallito', true);
        return;
    }
    renderState(res);
});

logoutBtn.addEventListener('click', async () => {
    logoutBtn.disabled = true;
    await sendMessage({ type: 'AUTH_LOGOUT' });
    logoutBtn.disabled = false;
    renderState({ signedIn: false });
});

sendMessage({ type: 'AUTH_STATUS' }).then(renderState);
