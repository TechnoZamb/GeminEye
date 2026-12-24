// Central configuration for the Gemineye extension.
// Keep endpoints, OAuth settings, storage keys, timings, layout constants, and preset colors here.
globalThis.GEMINEYE_CONFIG = {
    APP_NAME: 'GeminEye',
    WORKER_API_URL: 'https://gemineye-sync.technozamb19.workers.dev',
    GOOGLE_CLIENT_ID: '70960201376-7aih2trkv0u8ou3flldbs50k7i89lj3o.apps.googleusercontent.com',
    GEMINI_ORIGIN: 'https://gemini.google.com',
    PRIVACY_POLICY_URL: 'https://github.com/TechnoZamb/GeminEye/blob/main/PRIVACY.md',
    OAUTH: {
        AUTH_ENDPOINT: 'https://accounts.google.com/o/oauth2/v2/auth',
        SCOPE: 'openid email profile',
        REDIRECT_PATH: 'oauth2'
    },
    API_PATHS: {
        AUTH_GOOGLE: '/auth/google',
        SYNC: '/sync',
        HEALTH: '/health'
    },
    STORAGE_KEYS: {
        AUTH_ACCOUNTS: 'gemineye_auth_accounts',
        LEGACY_AUTH_ACCOUNTS: 'gmo_auth_accounts',
        LEGACY_AUTH_SINGLE: 'gmo_auth_session',
        OUTLINE_OPEN: 'gemineye_outline_open',
        LEGACY_OUTLINE_OPEN: 'gm_gemini_outline_open',
        FOLDERS: 'gemineye_folders_v1',
        LEGACY_FOLDERS: 'gm_gemini_folders_v1',
        VERIFIED_CHATS: 'gemineye_verified_chats_v1',
        UNAVAILABLE_CHATS: 'gemineye_unavailable_chats_v1',
        NAV_PROBE: 'gemineye_nav_probe_v1'
    },
    TIMINGS: {
        SYNC_DEBOUNCE_MS: 650,
        SYNC_PULL_COOLDOWN_MS: 15000,
        TRASH_RETENTION_DAYS: 30
    },
    LAYOUT: {
        SIDEBAR_OPEN_WIDTH: 272,
        SIDEBAR_COLLAPSED_WIDTH: 56,
        COLLAPSED_RESPONSE_HEIGHT: 148,
        MOBILE_BREAKPOINT_PX: 959
    },
    PRESET_FOLDER_COLORS: [
        { key: 'colorBlue', hex: '#1a73e8' },
        { key: 'colorLightBlue', hex: '#8ab4f8' },
        { key: 'colorCyan', hex: '#00acc1' },
        { key: 'colorTeal', hex: '#00897b' },
        { key: 'colorGreen', hex: '#34a853' },
        { key: 'colorMint', hex: '#81c995' },
        { key: 'colorYellow', hex: '#fbbc04' },
        { key: 'colorAmber', hex: '#fdd663' },
        { key: 'colorOrange', hex: '#fa7b17' },
        { key: 'colorCoral', hex: '#f28b82' },
        { key: 'colorRed', hex: '#ea4335' },
        { key: 'colorPink', hex: '#e91e63' },
        { key: 'colorPurple', hex: '#9334e6' },
        { key: 'colorLavender', hex: '#c58af9' },
        { key: 'colorGray', hex: '#5f6368' },
        { key: 'colorGraphite', hex: '#282a2d' }
    ]
};
