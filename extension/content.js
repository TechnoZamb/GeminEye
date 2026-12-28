/* global chrome, browser */
(function () {
    'use strict';

    const ext = globalThis.browser || globalThis.chrome;
    const CFG = globalThis.GEMINEYE_CONFIG;
    const I18N = globalThis.GemineyeI18n;
    const t = (key, vars) => I18N.t(key, vars);
    const getUiDir = () => (I18N.isRtl(I18N.detectLang()) ? 'rtl' : 'ltr');

    const SCRIPT_VERSION = (ext && ext.runtime && typeof ext.runtime.getManifest === 'function')
        ? ext.runtime.getManifest().version
        : '3.2.17';
    const OUTLINE_STORAGE_KEY = CFG.STORAGE_KEYS.OUTLINE_OPEN;
    const LEGACY_OUTLINE_STORAGE_KEY = CFG.STORAGE_KEYS.LEGACY_OUTLINE_OPEN;
    const FOLDERS_STORAGE_KEY = CFG.STORAGE_KEYS.FOLDERS;
    const LEGACY_FOLDERS_STORAGE_KEY = CFG.STORAGE_KEYS.LEGACY_FOLDERS;

    let extensionContextInvalidated = false;

    function isContextInvalidatedError(errOrMsg) {
        const msg = errOrMsg && errOrMsg.message ? errOrMsg.message : String(errOrMsg || '');
        return /Extension context invalidated/i.test(msg);
    }

    function sendBgMessage(msg) {
        return new Promise((resolve) => {
            if (extensionContextInvalidated) return resolve({ ok: false, contextInvalidated: true });
            if (!ext || !ext.runtime || !ext.runtime.sendMessage || !ext.runtime.id) {
                extensionContextInvalidated = true;
                return resolve({ ok: false, contextInvalidated: true });
            }
            try {
                ext.runtime.sendMessage(msg, (res) => {
                    const lastErr = ext.runtime && ext.runtime.lastError;
                    if (lastErr) {
                        if (isContextInvalidatedError(lastErr)) {
                            extensionContextInvalidated = true;
                            return resolve({ ok: false, contextInvalidated: true });
                        }
                        return resolve({ ok: false, error: lastErr.message || String(lastErr) });
                    }
                    resolve(res || { ok: false });
                });
            } catch (err) {
                if (isContextInvalidatedError(err)) {
                    extensionContextInvalidated = true;
                    return resolve({ ok: false, contextInvalidated: true });
                }
                resolve({ ok: false, error: err && err.message ? err.message : String(err) });
            }
        });
    }

    const SYNC_DEBOUNCE_MS = CFG.TIMINGS.SYNC_DEBOUNCE_MS;
    const SYNC_PULL_COOLDOWN_MS = CFG.TIMINGS.SYNC_PULL_COOLDOWN_MS;
    const TRASH_RETENTION_DAYS = CFG.TIMINGS.TRASH_RETENTION_DAYS;
    const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    const SIDEBAR_OPEN_WIDTH = CFG.LAYOUT.SIDEBAR_OPEN_WIDTH;
    const SIDEBAR_COLLAPSED_WIDTH = CFG.LAYOUT.SIDEBAR_COLLAPSED_WIDTH;
    const COLLAPSED_RESPONSE_HEIGHT = CFG.LAYOUT.COLLAPSED_RESPONSE_HEIGHT;
    const MOBILE_BREAKPOINT_PX = CFG.LAYOUT.MOBILE_BREAKPOINT_PX;
    const PRESET_FOLDER_COLORS = CFG.PRESET_FOLDER_COLORS;

    const USER_QUERY_SELECTORS = [
        'user-query',
        '[data-test-id="user-query"]',
        '.user-query-container'
    ];

    const MODEL_RESPONSE_SELECTORS = [
        'model-response',
        '[data-test-id="model-response"]'
    ];

    const SCROLL_CONTAINER_SELECTORS = [
        'infinite-scroller.chat-history',
        'infinite-scroller[data-test-id="chat-history-container"]',
        '[data-test-id="chat-history-container"]',
        'infinite-scroller'
    ];

    const STREAMING_STOP_SELECTOR = [
        'button[aria-label*="Stop" i]',
        'button[aria-label*="Interrompi" i]',
        'button[aria-label*="Ferma" i]',
        'mat-icon[fonticon="stop"]',
        'mat-icon[data-mat-icon-name="stop"]',
        '.stop-icon'
    ].join(', ');

    const LEFT_SIDEBAR_SELECTORS = [
        'bard-sidenav',
        'side-navigation-content',
        'mat-sidenav',
        '[data-test-id="side-nav"]',
        'nav[aria-label]'
    ];

    const NATIVE_CHAT_SELECTOR = [
        'a[data-test-id="conversation"]',
        '[data-test-id="conversation"]',
        'conversations-list a[href*="/app/"]',
        '.conversations-container a[href*="/app/"]',
        '.conversation-items-container a[href*="/app/"]'
    ].join(', ');

    function injectStyles() {
        const styleEl = document.createElement('style');
        styleEl.id = 'gmo-extension-styles';
        styleEl.textContent = (`
        :root {
            --gmo-current-width: 0px;
            --gmo-page-bg: var(--gem-sys-color--surface, #ffffff);
            --gmo-bg: var(--gem-sys-color--surface-container, #f0f4f9);
            --gmo-bg-hover: var(--gem-sys-color--surface-container-high, #e3e8ef);
            --gmo-surface-elevated: var(--gem-sys-color--surface-container-highest, #ffffff);
            --gmo-active-bg: var(--gem-sys-color--secondary-container, #d3e3fd);
            --gmo-active-text: var(--gem-sys-color--on-secondary-container, #041e49);
            --gmo-text: var(--gem-sys-color--on-surface, #1f1f1f);
            --gmo-text-muted: var(--gem-sys-color--on-surface-variant, #444746);
            --gmo-border: var(--gem-sys-color--outline-variant, rgba(0, 0, 0, 0.12));
            --gmo-accent: var(--lumi-sys-color-acc-color--accent-fixed, #3186ff);
            --gmo-btn-accent: var(--lumi-sys-color-acc-color--accent, #1a73e8);
            --gmo-danger: var(--lumi-sys-color--error, #d93025);
            --gmo-shadow: var(--lumi-sys-elevation--level1, 0 0 20px 0 rgba(0, 0, 0, 0.2));
            --gmo-lumi-surface: var(--lumi-sys-color--surface-bright, #ffffff);
            --gmo-lumi-surface-dim: var(--lumi-sys-color--surface-dim, #f2f2f2);
            --gmo-lumi-on-surface: var(--lumi-sys-color--on-surface, #1f1f1f);
            --gmo-lumi-on-surface-var: var(--lumi-sys-color--on-surface-variant, rgba(0, 0, 0, 0.58));
            --gmo-lumi-on-surface-low: var(--lumi-sys-color--on-surface-low, rgba(0, 0, 0, 0.12));
            --gmo-lumi-hover: var(--lumi-sys-color-states--hover-on-surface, rgba(0, 0, 0, 0.06));
            --gmo-lumi-pressed: var(--lumi-sys-color-states--pressed-on-surface, rgba(0, 0, 0, 0.1));
            --gmo-lumi-disabled-bg: var(--lumi-sys-color-states--disabled-on-surface, rgba(0, 0, 0, 0.12));
            --gmo-lumi-disabled-fg: var(--lumi-sys-color-states--disabled-label-on-surface, rgba(0, 0, 0, 0.38));
        }

        body.dark-theme,
        .dark-theme {
            --gmo-page-bg: var(--gem-sys-color--surface, #131314);
            --gmo-bg: var(--gem-sys-color--surface-container, #1e1f20);
            --gmo-bg-hover: var(--gem-sys-color--surface-container-high, #2b2d2f);
            --gmo-surface-elevated: var(--lumi-sys-color--surface-bright, #1f1f1f);
            --gmo-active-bg: var(--gem-sys-color--secondary-container, #004a77);
            --gmo-active-text: var(--gem-sys-color--on-secondary-container, #c2e7ff);
            --gmo-text: var(--gem-sys-color--on-surface, #e3e3e3);
            --gmo-text-muted: var(--gem-sys-color--on-surface-variant, #c4c7c5);
            --gmo-border: var(--gem-sys-color--outline-variant, rgba(255, 255, 255, 0.12));
            --gmo-accent: var(--lumi-sys-color-acc-color--accent-fixed, #3186ff);
            --gmo-btn-accent: var(--lumi-sys-color-acc-color--accent, #1f3b9b);
            --gmo-danger: var(--lumi-sys-color--error, #ff4c45);
            --gmo-shadow: var(--lumi-sys-elevation--level1, 0 0 20px 0 rgba(0, 0, 0, 0.28));
            --gmo-lumi-surface: var(--lumi-sys-color--surface-bright, #1f1f1f);
            --gmo-lumi-surface-dim: var(--lumi-sys-color--surface-dim, #171717);
            --gmo-lumi-on-surface: var(--lumi-sys-color--on-surface, #e6e6e6);
            --gmo-lumi-on-surface-var: var(--lumi-sys-color--on-surface-variant, rgba(255, 255, 255, 0.55));
            --gmo-lumi-on-surface-low: var(--lumi-sys-color--on-surface-low, rgba(255, 255, 255, 0.12));
            --gmo-lumi-hover: var(--lumi-sys-color-states--hover-on-surface, rgba(230, 230, 230, 0.08));
            --gmo-lumi-pressed: var(--lumi-sys-color-states--pressed-on-surface, rgba(230, 230, 230, 0.12));
            --gmo-lumi-disabled-bg: var(--lumi-sys-color-states--disabled-on-surface, rgba(230, 230, 230, 0.12));
            --gmo-lumi-disabled-fg: var(--lumi-sys-color-states--disabled-label-on-surface, rgba(230, 230, 230, 0.38));
        }

        @media (prefers-color-scheme: dark) {
            body:not(.light-theme) {
                --gmo-page-bg: var(--gem-sys-color--surface, #131314);
                --gmo-bg: var(--gem-sys-color--surface-container, #1e1f20);
                --gmo-bg-hover: var(--gem-sys-color--surface-container-high, #2b2d2f);
                --gmo-surface-elevated: var(--lumi-sys-color--surface-bright, #1f1f1f);
                --gmo-active-bg: var(--gem-sys-color--secondary-container, #004a77);
                --gmo-active-text: var(--gem-sys-color--on-secondary-container, #c2e7ff);
                --gmo-text: var(--gem-sys-color--on-surface, #e3e3e3);
                --gmo-text-muted: var(--gem-sys-color--on-surface-variant, #c4c7c5);
                --gmo-border: var(--gem-sys-color--outline-variant, rgba(255, 255, 255, 0.12));
                --gmo-accent: var(--lumi-sys-color-acc-color--accent-fixed, #3186ff);
                --gmo-btn-accent: var(--lumi-sys-color-acc-color--accent, #1f3b9b);
                --gmo-danger: var(--lumi-sys-color--error, #ff4c45);
                --gmo-shadow: var(--lumi-sys-elevation--level1, 0 0 20px 0 rgba(0, 0, 0, 0.28));
                --gmo-lumi-surface: var(--lumi-sys-color--surface-bright, #1f1f1f);
                --gmo-lumi-surface-dim: var(--lumi-sys-color--surface-dim, #171717);
                --gmo-lumi-on-surface: var(--lumi-sys-color--on-surface, #e6e6e6);
                --gmo-lumi-on-surface-var: var(--lumi-sys-color--on-surface-variant, rgba(255, 255, 255, 0.55));
                --gmo-lumi-on-surface-low: var(--lumi-sys-color--on-surface-low, rgba(255, 255, 255, 0.12));
                --gmo-lumi-hover: var(--lumi-sys-color-states--hover-on-surface, rgba(230, 230, 230, 0.08));
                --gmo-lumi-pressed: var(--lumi-sys-color-states--pressed-on-surface, rgba(230, 230, 230, 0.12));
                --gmo-lumi-disabled-bg: var(--lumi-sys-color-states--disabled-on-surface, rgba(230, 230, 230, 0.12));
                --gmo-lumi-disabled-fg: var(--lumi-sys-color-states--disabled-label-on-surface, rgba(230, 230, 230, 0.38));
            }
        }

        /* =========================================================
           SIDEBAR DESTRA (INDICE MESSAGGI)
           ========================================================= */

        body.gmo-visible {
            --gmo-current-width: ${SIDEBAR_OPEN_WIDTH}px;
        }

        body.gmo-visible.gmo-collapsed {
            --gmo-current-width: ${SIDEBAR_COLLAPSED_WIDTH}px;
        }

        chat-app {
            display: block !important;
            width: calc(100% - var(--gmo-current-width)) !important;
            max-width: calc(100% - var(--gmo-current-width)) !important;
            transition: width 0.22s cubic-bezier(0.2, 0, 0, 1), max-width 0.22s cubic-bezier(0.2, 0, 0, 1);
        }

        body.gmo-visible bard-sidenav-container,
        body.gmo-visible mat-sidenav-container {
            max-width: 100% !important;
        }

        #gmo-sidebar {
            position: fixed;
            top: 0;
            right: 0;
            bottom: 0;
            width: var(--gmo-current-width);
            z-index: 900;
            background: var(--gmo-bg);
            color: var(--gmo-text);
            border-left: 1px solid var(--gmo-border);
            display: flex;
            flex-direction: column;
            overflow: hidden;
            box-sizing: border-box;
            contain: layout style;
            font-family: "Google Sans", "Google Sans Text", Roboto, -apple-system, BlinkMacSystemFont, sans-serif;
            transition: width 0.22s cubic-bezier(0.2, 0, 0, 1);
        }

        body:not(.gmo-visible) #gmo-sidebar {
            display: none !important;
        }

        #gmo-header {
            height: 64px;
            min-height: 64px;
            padding: 0 12px 0 8px;
            display: flex;
            align-items: center;
            gap: 8px;
            flex-shrink: 0;
            box-sizing: border-box;
        }

        #gmo-toggle {
            width: 40px;
            height: 40px;
            min-width: 40px;
            padding: 0;
            border: none;
            border-radius: 50%;
            background: transparent;
            color: var(--gmo-text-muted);
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            transition: background-color 0.15s ease, color 0.15s ease;
        }

        #gmo-toggle:hover {
            background: var(--gmo-bg-hover);
            color: var(--gmo-text);
        }

        #gmo-toggle mat-icon.gmo-manual-before::before {
            content: attr(fonticon);
        }

        #gmo-title {
            font-size: 14px;
            font-weight: 500;
            color: var(--gmo-text-muted);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            flex: 1;
            transition: opacity 0.15s ease;
        }

        #gmo-count {
            font-size: 11px;
            font-weight: 500;
            color: var(--gmo-text-muted);
            background: var(--gmo-bg-hover);
            padding: 2px 8px;
            border-radius: 9999px;
            flex-shrink: 0;
            transition: opacity 0.15s ease;
        }

        #gmo-list {
            flex: 1;
            overflow-y: auto;
            padding: 4px 10px 8px 10px;
            display: flex;
            flex-direction: column;
            gap: 2px;
            scrollbar-width: thin;
            scrollbar-color: var(--gmo-border) transparent;
            transition: opacity 0.15s ease;
        }

        .gmo-item {
            width: 100%;
            height: 36px;
            min-height: 36px;
            padding: 0 14px;
            border: none;
            border-radius: 9999px;
            background: transparent;
            color: var(--gmo-text);
            font-family: inherit;
            font-size: 14px;
            font-weight: 400;
            line-height: 36px;
            text-align: left;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: pointer;
            transition: background-color 0.12s ease, color 0.12s ease;
            box-sizing: border-box;
        }

        .gmo-item:hover {
            background: var(--gmo-bg-hover);
        }

        .gmo-item.gmo-active {
            background: var(--gmo-active-bg);
            color: var(--gmo-active-text);
            font-weight: 500;
        }

        #gmo-footer {
            padding: 8px 10px;
            border-top: 1px solid var(--gmo-border);
            display: flex;
            flex-direction: column;
            gap: 4px;
            flex-shrink: 0;
            transition: opacity 0.15s ease;
        }

        .gmo-footer-btn {
            width: 100%;
            height: 34px;
            padding: 0 14px;
            border: none;
            border-radius: 9999px;
            background: transparent;
            color: var(--gmo-text-muted);
            opacity: 0.72;
            font-family: inherit;
            font-size: 13px;
            font-weight: 500;
            white-space: nowrap;
            cursor: pointer;
            transition: opacity 0.15s ease, background-color 0.15s ease;
        }

        .gmo-footer-btn:hover:not(:disabled) {
            opacity: 1;
            background: var(--gmo-bg-hover);
        }

        .gmo-footer-btn:disabled {
            cursor: default;
            pointer-events: none;
            opacity: 0.42;
        }

        body.gmo-collapsed #gmo-header {
            padding: 0 8px;
        }

        body.gmo-collapsed #gmo-title,
        body.gmo-collapsed #gmo-count,
        body.gmo-collapsed #gmo-list,
        body.gmo-collapsed #gmo-footer {
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
        }

        /* =========================================================
           COMPRESSIONE / ESPANSIONE RISPOSTE DEL MODELLO
           ========================================================= */

        .gmo-resp-managed {
            display: block;
            position: relative;
            padding-top: 16px;
            box-sizing: border-box;
        }

        .gmo-resp-managed.gmo-resp-collapsed {
            max-height: ${COLLAPSED_RESPONSE_HEIGHT}px !important;
            width: 100%;
            max-width: 808px;
            margin-inline: auto;
            padding-inline: 20px;
            overflow: hidden !important;
            border-radius: 14px;
            box-shadow: inset 0 0 0 1px var(--gmo-border);
            cursor: pointer;
            transition: box-shadow 0.15s ease;
        }

        .gmo-resp-managed.gmo-resp-collapsed:hover {
            box-shadow: inset 0 0 0 1px var(--gmo-text-muted);
        }

        .gmo-resp-expand-overlay {
            display: none;
            position: absolute;
            inset: 0;
            z-index: 12;
            align-items: flex-end;
            justify-content: center;
            padding-bottom: 8px;
            border-radius: 14px;
            cursor: pointer;
            background: linear-gradient(
                to bottom,
                transparent 28%,
                color-mix(in srgb, var(--gmo-page-bg) 82%, transparent) 70%,
                var(--gmo-page-bg) 95%
            );
            font-family: "Google Sans", "Google Sans Text", Roboto, -apple-system, BlinkMacSystemFont, sans-serif;
        }

        .gmo-resp-managed.gmo-resp-collapsed > .gmo-resp-expand-overlay {
            display: flex;
        }

        .gmo-resp-expand-pill {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 3px 12px;
            border-radius: 9999px;
            background: var(--gmo-bg);
            color: var(--gmo-text-muted);
            border: 1px solid var(--gmo-border);
            font-size: 12px;
            font-weight: 500;
            line-height: 18px;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1);
            transition: background-color 0.15s ease, color 0.15s ease;
        }

        .gmo-resp-expand-overlay:hover .gmo-resp-expand-pill {
            background: var(--gmo-bg-hover);
            color: var(--gmo-text);
        }

        .gmo-resp-rail {
            position: absolute;
            top: 18px;
            bottom: 8px;
            left: max(2px, calc(50% - 412px));
            width: 24px;
            z-index: 12;
            cursor: pointer;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: flex-start;
            outline: none;
            --gmo-rail-active: var(--gmo-text);
        }

        body.dark-theme .gmo-resp-rail,
        .dark-theme .gmo-resp-rail {
            --gmo-rail-active: #ffffff;
        }

        @media (prefers-color-scheme: dark) {
            body:not(.light-theme) .gmo-resp-rail {
                --gmo-rail-active: #ffffff;
            }
        }

        .gmo-resp-managed.gmo-resp-collapsed > .gmo-resp-rail,
        .gmo-resp-managed.gmo-resp-pending > .gmo-resp-rail {
            display: none;
        }

        .gmo-resp-rail::before {
            content: "";
            position: absolute;
            top: 0;
            bottom: 0;
            left: 50%;
            width: 2px;
            transform: translateX(-50%);
            border-radius: 9999px;
            background: color-mix(in srgb, var(--gmo-text-muted) 38%, transparent);
            transition: background-color 0.15s ease;
        }

        .gmo-resp-rail:hover::before,
        .gmo-resp-rail:focus-visible::before {
            background: var(--gmo-rail-active);
        }

        .gmo-resp-rail-badge {
            position: sticky;
            top: 16px;
            z-index: 1;
            width: 18px;
            height: 18px;
            margin-top: 2px;
            border-radius: 50%;
            background: var(--gmo-page-bg);
            border: 1.5px solid var(--gmo-rail-active);
            color: var(--gmo-rail-active);
            display: flex;
            align-items: center;
            justify-content: center;
            box-sizing: border-box;
            opacity: 0;
            transform: scale(0.75);
            transition: opacity 0.15s ease, transform 0.15s ease;
        }

        .gmo-resp-rail:hover .gmo-resp-rail-badge,
        .gmo-resp-rail:focus-visible .gmo-resp-rail-badge {
            opacity: 1;
            transform: scale(1);
        }

        .gmo-resp-rail-badge svg {
            width: 12px;
            height: 12px;
            fill: currentColor;
        }

        .gmo-resp-rail-label {
            display: none;
        }

        /* Ottimizzato: classe applicata via JS al posto di :has(> table) */
        .gmo-resp-managed.gmo-has-table > .gmo-resp-rail {
            left: 2px;
        }

        .gmo-resp-managed.gmo-has-table:not(.gmo-resp-collapsed) table-block,
        .gmo-resp-managed.gmo-has-table:not(.gmo-resp-collapsed) .gmo-table-wrap {
            display: block;
            padding-left: 30px;
            box-sizing: border-box;
        }

        .gmo-resp-chevron {
            width: 14px;
            height: 14px;
            fill: currentColor;
            flex-shrink: 0;
        }

        @keyframes gmo-flash {
            0%   { outline: 2px solid #8ab4f8; outline-offset: 4px; border-radius: 12px; }
            100% { outline: 2px solid transparent; outline-offset: 4px; border-radius: 12px; }
        }

        .gmo-target-highlight {
            animation: gmo-flash 1.4s ease-out;
        }

        /* =========================================================
           SIDEBAR SINISTRA - SEZIONE CARTELLE
           (replica esatta CSS verbatim di <expandable-section> LR26)
           ========================================================= */

        #gmo-folders-section {
            display: block;
            width: 100%;
            margin-top: var(--gem-sys-spacing--m, 12px);
            margin-bottom: var(--gem-sys-spacing--m, 12px);
            padding: 0;
            box-sizing: border-box;
            contain: layout style;
            user-select: none;
        }

        /* Quando preceduto da .section-divider (12px/16px), evita il doppio spazio */
        .section-divider + #gmo-folders-section {
            margin-top: 0;
        }

        /* Su desktop (>= 960px) replica il fade-in/out nativo di Notebook e Tutte all'apertura/chiusura della sidebar */
        @media screen and (min-width: 960px) {
            .sidenav-with-history-container #gmo-folders-section {
                opacity: 0;
                visibility: hidden;
                transition:
                    opacity var(--chat-opacity-duration, 100ms) var(--opacity-curve, linear) var(--chat-opacity-delay, 0ms),
                    visibility var(--chat-visibility-duration, 100ms);
            }

            .sidenav-with-history-container.collapsed #gmo-folders-section {
                pointer-events: none;
            }

            .sidenav-with-history-container.expanded.content-loaded #gmo-folders-section {
                opacity: 1;
                visibility: visible;
                pointer-events: auto;
            }

            #gmo-folders-section.gmo-sidenav-mini {
                opacity: 0 !important;
                visibility: hidden !important;
                pointer-events: none !important;
            }
        }

        .gmo-sec-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            width: 100%;
            height: 32px;
            padding: 0;
            margin: 0;
            background: transparent !important;
            box-sizing: border-box;
        }

        .gmo-sec-toggle {
            display: flex;
            align-items: center;
            cursor: pointer;
            height: 32px;
            user-select: none;
            color: var(--lumi-sys-color--on-surface-variant, var(--gmo-text-muted));
            padding: 0;
            padding-inline-start: var(--expandable-section-header-padding-inline-start, var(--gem-sys-spacing--l, 16px));
            margin: 0;
            background: transparent !important;
            border: none;
            text-align: start;
            flex: 1;
            min-width: 0;
            box-sizing: border-box;
        }

        .gmo-sec-toggle:focus-visible {
            outline: 3px solid var(--gem-sys-color--secondary, var(--gmo-accent));
            outline-offset: -3px;
        }

        .gmo-sec-title {
            white-space: nowrap;
            vertical-align: middle;
            color: var(--lumi-sys-color--on-surface-variant, var(--gmo-text-muted));
        }

        .gmo-sec-chevron-icon {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 16px;
            height: 16px;
            color: var(--lumi-sys-color--on-surface-variant, var(--gmo-text-muted));
            background: transparent !important;
            pointer-events: none;
            flex-shrink: 0;
            opacity: 0;
            margin-inline-start: var(--gem-sys-spacing--xs, 4px);
            transition: transform 0.2s cubic-bezier(0.2, 0, 0, 1), opacity 0.2s ease;
        }

        .gmo-sec-chevron-icon mat-icon.gmo-manual-before::before {
            content: attr(fonticon);
        }

        /* Identico a Gemini: visibile sempre da chiusa, solo su hover/focus da aperta */
        .gmo-sec-toggle:hover .gmo-sec-chevron-icon,
        .gmo-sec-toggle:focus-visible .gmo-sec-chevron-icon,
        #gmo-folders-section.gmo-sec-collapsed .gmo-sec-chevron-icon {
            opacity: 1;
        }

        .gmo-sync-btn {
            position: relative;
        }

        .gmo-sync-dot {
            width: 8px;
            height: 8px;
            min-width: 8px;
            border-radius: 50%;
            background: var(--lumi-sys-color--on-surface-variant, var(--gmo-text-muted));
            opacity: 0.55;
            flex-shrink: 0;
            transition: background-color 0.2s ease, opacity 0.2s ease, box-shadow 0.2s ease;
        }

        .gmo-sync-dot.gmo-sync-synced {
            background: #34a853;
            opacity: 0.92;
        }

        .gmo-sync-dot.gmo-sync-paused {
            background: #fbbc04;
            opacity: 0.95;
        }

        .gmo-sync-dot.gmo-sync-error {
            background: #ea4335;
            opacity: 0.95;
        }

        #gmo-sync-popover {
            position: fixed;
            z-index: 10051;
            width: 268px;
            max-width: calc(100vw - 24px);
            padding: 14px 16px;
            border-radius: var(--gem-sys-shape--corner-large-increased, 20px);
            background-color: var(--gmo-lumi-surface);
            color: var(--gmo-lumi-on-surface);
            border: none;
            box-shadow: var(--gmo-shadow);
            display: none;
            flex-direction: column;
            gap: 10px;
            box-sizing: border-box;
            transform-origin: top left;
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
        }

        #gmo-sync-popover.gmo-open {
            display: flex;
            animation: gmo-menu-enter 0.15s cubic-bezier(0.2, 0, 0, 1) both;
        }

        .gmo-sync-pop-row {
            display: flex;
            align-items: flex-start;
            gap: 10px;
        }

        .gmo-sync-pop-dot {
            width: 10px;
            height: 10px;
            border-radius: 50%;
            margin-top: 4px;
            flex-shrink: 0;
            background: #9aa0a6;
        }

        .gmo-sync-pop-dot.gmo-sync-synced {
            background: #34a853;
            box-shadow: 0 0 0 3px rgba(52, 168, 83, 0.2);
        }

        .gmo-sync-pop-dot.gmo-sync-paused {
            background: #fbbc04;
            box-shadow: 0 0 0 3px rgba(251, 188, 4, 0.2);
        }

        .gmo-sync-pop-dot.gmo-sync-error {
            background: #ea4335;
            box-shadow: 0 0 0 3px rgba(234, 67, 53, 0.2);
        }

        .gmo-sync-pop-text {
            min-width: 0;
            flex: 1;
            display: flex;
            flex-direction: column;
            gap: 3px;
        }

        .gmo-sync-pop-title {
            font-size: 13px;
            font-weight: 500;
            line-height: 1.3;
            color: var(--gmo-lumi-on-surface);
        }

        .gmo-sync-pop-sub {
            font-size: 12px;
            line-height: 1.4;
            color: var(--gmo-lumi-on-surface-variant);
            word-break: break-word;
        }

        .gmo-sync-pop-btn {
            width: 100%;
            height: 34px;
            border: none;
            border-radius: 9999px;
            background: #a8c7fa;
            color: #062e6f;
            font-family: inherit;
            font-size: 12.5px;
            font-weight: 500;
            padding: 0 14px;
            cursor: pointer;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            transition: filter 0.14s ease, opacity 0.14s ease;
        }

        .gmo-sync-pop-btn:hover:not(:disabled) {
            filter: brightness(1.06);
        }

        .gmo-sync-pop-btn:disabled {
            opacity: 0.55;
            cursor: default;
        }

        .gmo-sync-pop-err {
            font-size: 11.5px;
            line-height: 1.35;
            color: var(--gmo-danger);
            word-break: break-word;
        }

        .gmo-sec-actions {
            display: flex;
            align-items: center;
            gap: 2px;
            margin-inline-end: var(--gem-sys-spacing--xs, 4px);
            flex-shrink: 0;
        }

        .gmo-sec-icon-btn,
        .gmo-sec-add-btn {
            width: 24px;
            height: 24px;
            padding: 0;
            margin: 0;
            border: none;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
            background: transparent;
            color: var(--lumi-sys-color--on-surface-variant, var(--gmo-text-muted));
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            transition: background-color 0.14s ease, color 0.14s ease;
        }

        .gmo-sec-add-btn {
            margin-inline-end: 2px;
        }

        .gmo-sec-icon-btn:hover,
        .gmo-sec-add-btn:hover {
            background: color-mix(in srgb, var(--lumi-sys-color--on-surface, var(--gmo-text)) 10%, transparent);
            color: var(--lumi-sys-color--on-surface, var(--gmo-text));
        }

        .gmo-sec-icon-btn svg {
            width: 16px;
            height: 16px;
            fill: currentColor;
        }

        .gmo-sec-add-btn svg {
            width: 18px;
            height: 18px;
            fill: currentColor;
        }

        .gmo-sec-content {
            display: grid;
            grid-template-rows: 1fr;
            transition: grid-template-rows 0.2s cubic-bezier(0.2, 0, 0, 1);
        }

        #gmo-folders-section.gmo-sec-collapsed > .gmo-sec-content {
            grid-template-rows: 0fr;
        }

        .gmo-sec-content-inner {
            overflow: hidden;
            min-height: 0;
        }

        .gmo-folders-body {
            position: relative;
            display: flex;
            flex-direction: column;
            gap: 2px;
            padding: 0 0 0 var(--gem-sys-spacing--s, 8px);
            box-sizing: border-box;
        }

        /* Firefox usa scrollbar overlay (0px di layout invece degli 8px WebKit di Chrome): aggiungi padding destro */
        @supports (-moz-appearance: none) {
            .gmo-folders-body {
                padding-inline-end: var(--gem-sys-spacing--s, 8px);
            }
            .gmo-sec-actions {
                margin-inline-end: var(--gem-sys-spacing--s, 8px);
            }
        }

        .gmo-folder-drop-indicator {
            position: absolute;
            left: 10px;
            right: 10px;
            height: 2px;
            background: var(--gmo-accent);
            border-radius: 2px;
            pointer-events: none;
            z-index: 25;
            display: none;
            transform: translateY(-50%);
        }

        .gmo-folder-drop-indicator::before {
            content: "";
            position: absolute;
            left: -4px;
            top: 50%;
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: var(--gmo-accent);
            transform: translateY(-50%);
        }

        .gmo-folder-drop-indicator.gmo-drop-indicator-visible {
            display: block;
        }

        .gmo-folder-block.gmo-is-dragging {
            opacity: 0.4;
        }

        .gmo-folders-empty {
            display: flex;
            align-items: center;
            gap: 8px;
            height: 32px;
            padding: 0 12px;
            border: 1px dashed var(--gmo-border);
            border-radius: 9999px;
            background: transparent;
            color: var(--lumi-sys-color--on-surface-variant, var(--gmo-text-muted));
            font-family: "Google Sans Flex", "Google Sans Text", "Google Sans", "Helvetica Neue", Roboto, sans-serif;
            font-size: 13px;
            cursor: pointer;
            transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
        }

        .gmo-folders-empty:hover {
            background: var(--gmo-bg-hover);
            color: var(--gmo-text);
            border-color: var(--gmo-text-muted);
        }

        .gmo-folders-empty svg {
            width: 16px;
            height: 16px;
            fill: currentColor;
            flex-shrink: 0;
        }

        /* =========================================================
           SINGOLA CARTELLA
           ========================================================= */

        .gmo-folder-block {
            display: flex;
            flex-direction: column;
            gap: 0;
        }

        .gmo-folder-btn {
            position: relative;
            display: flex;
            align-items: center;
            gap: 8px;
            width: 100%;
            height: 32px;
            min-height: 32px;
            padding: 0 var(--gem-sys-spacing--s, 8px);
            border: none;
            border-radius: 9999px;
            background-color: var(--gmo-fld-bg);
            color: var(--gmo-fld-fg);
            box-shadow: inset 0 0 0 1px var(--gmo-fld-border);
            text-align: left;
            cursor: pointer;
            overflow: hidden;
            box-sizing: border-box;
            transition: filter 0.14s ease, box-shadow 0.14s ease;
        }

        .gmo-folder-btn:hover {
            filter: brightness(0.95);
        }

        .gmo-folder-btn.gmo-drop-target {
            box-shadow: inset 0 0 0 2px var(--gmo-fld-fg), 0 0 0 2px var(--gmo-accent);
        }

        .gmo-folder-icon {
            width: 17px;
            height: 17px;
            fill: currentColor;
            flex-shrink: 0;
            opacity: 0.94;
        }

        .gmo-folder-collapse-chevron {
            transform: rotate(0deg);
            transition: transform 0.18s cubic-bezier(0.2, 0, 0, 1);
        }

        .gmo-folder-block.gmo-folder-collapsed .gmo-folder-collapse-chevron {
            transform: rotate(-90deg);
        }

        .gmo-folder-name {
            flex: 1;
            min-width: 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: 20px;
        }

        .gmo-folder-actions {
            position: absolute;
            top: 0;
            right: 0;
            bottom: 0;
            display: flex;
            align-items: center;
            gap: 2px;
            padding: 0 4px 0 20px;
            background: linear-gradient(to right, transparent 0%, var(--gmo-fld-bg) 28%);
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.14s ease;
        }

        .gmo-folder-btn:hover .gmo-folder-actions,
        .gmo-folder-btn:focus-visible .gmo-folder-actions,
        .gmo-folder-btn.gmo-menu-open .gmo-folder-actions {
            opacity: 1;
            pointer-events: auto;
        }

        .gmo-folder-act-btn {
            width: 24px;
            height: 24px;
            padding: 0;
            border: none;
            border-radius: 50%;
            background: transparent;
            color: var(--gmo-fld-fg);
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            transition: background-color 0.12s ease;
        }

        .gmo-folder-act-btn:hover {
            background: var(--gmo-fld-btn-hover);
        }

        .gmo-folder-act-btn svg {
            width: 16px;
            height: 16px;
            fill: currentColor;
        }

        /* =========================================================
           CHAT DENTRO UNA CARTELLA
           ========================================================= */

        .gmo-folder-content {
            display: grid;
            grid-template-rows: 1fr;
            transition: grid-template-rows 0.2s cubic-bezier(0.2, 0, 0, 1);
        }

        .gmo-folder-block.gmo-folder-collapsed > .gmo-folder-content {
            grid-template-rows: 0fr;
        }

        .gmo-folder-content-inner {
            overflow: hidden;
            min-height: 0;
        }

        .gmo-folder-chats {
            position: relative;
            display: flex;
            flex-direction: column;
            gap: 0 !important;
            margin: 2px 0 10px 12px;
            padding: 0 0 0 8px;
            border-left: 2px solid var(--gmo-fld-accent-line, var(--gmo-border));
            box-sizing: border-box;
        }

        .gmo-folder-block:last-child .gmo-folder-chats {
            margin-bottom: 2px;
        }

        .gmo-folder-chats.gmo-drop-active {
            border-left-color: var(--gmo-accent);
        }

        .gmo-folder-empty-drop {
            height: 28px;
            padding: 0 8px;
            border-radius: 9999px;
            display: flex;
            align-items: center;
            font-family: "Google Sans Flex", "Google Sans Text", "Google Sans", "Helvetica Neue", Roboto, sans-serif;
            font-size: 12px;
            color: var(--lumi-sys-color--on-surface-variant, var(--gmo-text-muted));
            font-style: italic;
        }

        .gmo-folder-chat-item {
            position: relative;
            display: flex;
            align-items: center;
            width: 100%;
            height: 32px !important;
            min-height: 32px !important;
            margin: 0 !important;
            padding: 0 var(--gem-sys-spacing--s, 8px) !important;
            border: none;
            border-radius: 9999px;
            background: transparent;
            color: var(--lumi-sys-color--on-surface, var(--gmo-text));
            text-align: left;
            cursor: pointer;
            overflow: hidden;
            box-sizing: border-box;
            transition: background-color 0.12s ease, color 0.12s ease, opacity 0.12s ease;
        }

        .gmo-folder-chat-link {
            display: flex;
            align-items: center;
            flex: 1;
            min-width: 0;
            height: 100%;
            color: inherit;
            text-decoration: none !important;
            overflow: hidden;
        }

        .gmo-folder-chat-item:hover {
            background: var(--gmo-bg-hover);
        }

        .gmo-folder-chat-item.gmo-folder-chat-active {
            background: var(--gmo-active-bg);
            color: var(--gmo-active-text);
            font-weight: 500;
        }

        .gmo-folder-chat-item.gmo-is-dragging {
            opacity: 0.4;
        }

        .gmo-folder-chat-title {
            flex: 1;
            min-width: 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .gmo-folder-chat-warn {
            display: none;
            align-items: center;
            justify-content: center;
            width: 14px;
            height: 14px;
            min-width: 14px;
            margin-right: 6px;
            color: var(--gmo-danger);
            flex-shrink: 0;
        }

        .gmo-folder-chat-warn svg {
            width: 14px;
            height: 14px;
            fill: currentColor;
        }

        .gmo-folder-chat-item.gmo-chat-unavailable .gmo-folder-chat-warn {
            display: inline-flex;
        }

        .gmo-folder-chat-item.gmo-chat-unavailable .gmo-folder-chat-title {
            opacity: 0.72;
        }

        .gmo-folder-chat-remove {
            position: absolute;
            right: 4px;
            top: 50%;
            transform: translateY(-50%);
            width: 24px;
            height: 24px;
            padding: 0;
            border: none;
            border-radius: 50%;
            background: var(--gmo-bg-hover);
            color: var(--gmo-text-muted);
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.12s ease, background-color 0.12s ease, color 0.12s ease;
        }

        .gmo-folder-chat-item.gmo-folder-chat-active .gmo-folder-chat-remove {
            background: var(--gmo-active-bg);
            color: var(--gmo-active-text);
        }

        .gmo-folder-chat-item:hover .gmo-folder-chat-remove,
        .gmo-folder-chat-item:focus-visible .gmo-folder-chat-remove {
            opacity: 1;
            pointer-events: auto;
        }

        .gmo-folder-chat-remove:hover {
            background: color-mix(in srgb, var(--gmo-text) 14%, transparent);
            color: var(--gmo-text);
        }

        .gmo-folder-chat-remove svg {
            width: 14px;
            height: 14px;
            fill: currentColor;
        }

        /* Indicatore di posizione drop (zero reflow) */
        .gmo-drop-indicator {
            position: absolute;
            left: 8px;
            right: 6px;
            height: 2px;
            background: var(--gmo-accent);
            border-radius: 2px;
            pointer-events: none;
            z-index: 20;
            display: none;
            transform: translateY(-50%);
        }

        .gmo-drop-indicator::before {
            content: "";
            position: absolute;
            left: -4px;
            top: 50%;
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: var(--gmo-accent);
            transform: translateY(-50%);
        }

        .gmo-drop-indicator.gmo-drop-indicator-visible {
            display: block;
        }

        /* =========================================================
           PALLINO COLORATO / ARCOBALENO NELLA LISTA CHAT NORMALE
           ========================================================= */

        .gmo-chat-dot {
            display: inline-block !important;
            width: 8px !important;
            height: 8px !important;
            min-width: 8px !important;
            border-radius: 50% !important;
            margin: 0 7px 0 0 !important;
            padding: 0 !important;
            vertical-align: middle !important;
            position: relative;
            top: -1px;
            flex-shrink: 0 !important;
            line-height: 0 !important;
            box-shadow: 0 0 0 1px rgba(128, 128, 128, 0.32);
            box-sizing: border-box;
        }

        .gmo-chat-inline-host {
            display: inline-flex !important;
            flex-direction: row !important;
            align-items: center !important;
            max-width: 100%;
        }

        .gmo-chat-trailing-host {
            display: flex !important;
            flex-direction: row !important;
            flex-wrap: nowrap !important;
            align-items: center !important;
            justify-content: flex-end !important;
            width: auto !important;
            min-width: auto !important;
            max-width: none !important;
            overflow: visible !important;
            gap: 2px;
        }

        .gmo-chat-quick-trash {
            width: 24px;
            height: 24px;
            min-width: 24px;
            padding: 0;
            margin: 0;
            border: none;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
            background: transparent;
            color: var(--lumi-sys-color--on-surface-variant, var(--gmo-text-muted));
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            flex-shrink: 0;
            transition: background-color 0.14s ease, color 0.14s ease;
        }

        .gmo-chat-quick-trash svg {
            width: 15px;
            height: 15px;
            fill: currentColor;
            pointer-events: none;
        }

        .conversation-pin-icon ~ .gmo-chat-quick-trash {
            display: none;
        }

        [data-test-id="conversation"]:hover .conversation-pin-icon ~ .gmo-chat-quick-trash,
        [data-test-id="conversation"].menu-opened .conversation-pin-icon ~ .gmo-chat-quick-trash,
        [data-test-id="conversation"]:focus-within .conversation-pin-icon ~ .gmo-chat-quick-trash {
            display: inline-flex;
        }

        @media screen and (min-width: 960px) {
            [data-test-id="conversation"]:hover .mdc-list-item__content,
            [data-test-id="conversation"].menu-opened .mdc-list-item__content,
            [data-test-id="conversation"]:focus-within .mdc-list-item__content {
                padding-inline-end: 28px !important;
                box-sizing: border-box;
            }
        }

        .gmo-chat-quick-trash:hover {
            background: color-mix(in srgb, var(--gmo-danger, #f28b82) 16%, transparent);
            color: var(--gmo-danger, #f28b82);
        }

        .gmo-chat-quick-trash:focus-visible {
            outline: 2px solid var(--gmo-lumi-on-surface);
            outline-offset: 1px;
        }

        .gmo-chat-dot.gmo-chat-dot-rainbow {
            background: conic-gradient(
                from 0deg,
                #ff3b30,
                #ff9500,
                #ffcc00,
                #34c759,
                #00c7be,
                #007aff,
                #af52de,
                #ff2d55,
                #ff3b30
            ) !important;
        }

        /* =========================================================
           MENU OPZIONI CARTELLA (POPOVER NATIVO .lm-menu-theme)
           ========================================================= */

        @keyframes gmo-menu-enter {
            from { opacity: 0; transform: scale(0.95); }
            to   { opacity: 1; transform: scale(1); }
        }

        @keyframes gmo-dialog-enter {
            from { opacity: 0; transform: scale(0.96); }
            to   { opacity: 1; transform: scale(1); }
        }

        /* Backdrop trasparente identico a .cdk-overlay-transparent-backdrop */
        #gmo-popup-backdrop {
            position: fixed;
            inset: 0;
            z-index: 10050;
            background: transparent;
            display: none;
            touch-action: none;
        }

        #gmo-popup-backdrop.gmo-open {
            display: block;
        }

        #gmo-folder-menu {
            position: fixed;
            z-index: 10051;
            inline-size: 15rem;
            padding: var(--gem-sys-spacing--s, 8px);
            border-radius: var(--gem-sys-shape--corner-large-increased, 20px);
            background-color: var(--gmo-lumi-surface);
            color: var(--gmo-lumi-on-surface);
            border: none;
            box-shadow: var(--gmo-shadow);
            display: none;
            flex-direction: column;
            gap: 0;
            box-sizing: border-box;
            transform-origin: top left;
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
        }

        #gmo-folder-menu.gmo-open {
            display: flex;
            animation: gmo-menu-enter 0.15s cubic-bezier(0.2, 0, 0, 1) both;
        }

        .gmo-menu-item {
            display: flex;
            align-items: center;
            gap: var(--gem-sys-spacing--s, 8px);
            width: 100%;
            min-height: 36px;
            padding: 6px var(--gem-sys-spacing--s, 8px);
            border: none;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
            background: transparent;
            color: var(--gmo-lumi-on-surface);
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
            font-size: 0.8125rem;
            font-weight: 400;
            line-height: 1.0625rem;
            text-align: start;
            cursor: pointer;
            box-sizing: border-box;
            transition: background-color 0.12s ease;
        }

        .gmo-menu-item:hover {
            background-color: var(--gmo-lumi-hover);
        }

        .gmo-menu-item:active {
            background-color: var(--gmo-lumi-pressed);
        }

        .gmo-menu-item:focus-visible {
            outline: 3px solid var(--gmo-lumi-on-surface);
            outline-offset: 2px;
        }

        .gmo-menu-item.gmo-menu-danger {
            color: var(--gmo-danger);
        }

        .gmo-menu-item svg {
            width: 20px;
            height: 20px;
            fill: currentColor;
            flex-shrink: 0;
        }

        .gmo-menu-divider {
            height: 1px;
            background: var(--gmo-lumi-on-surface-low);
            margin: var(--gem-sys-spacing--s, 8px) var(--gem-sys-spacing--s, 8px);
        }

        .gmo-menu-colors-label {
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
            font-size: 0.8125rem;
            font-weight: 400;
            line-height: 1.0625rem;
            color: var(--gmo-lumi-on-surface-var);
            padding: 4px var(--gem-sys-spacing--s, 8px) 6px var(--gem-sys-spacing--s, 8px);
        }

        .gmo-menu-swatches {
            display: grid;
            grid-template-columns: repeat(8, 1fr);
            gap: 5px;
            padding: 2px 6px 4px 6px;
            justify-items: center;
            box-sizing: border-box;
        }

        .gmo-menu-swatches .gmo-swatch {
            width: 20px;
            height: 20px;
        }

        .gmo-menu-swatches .gmo-swatch svg {
            width: 11px;
            height: 11px;
        }

        /* =========================================================
           POPOVER SELEZIONE CARTELLE DA MENU CONTESTUALE CHAT (⋮)
           (replica nativa .conversation-actions-menu.lm-menu-theme)
           ========================================================= */

        .gmo-native-menu-svg {
            width: 20px;
            height: 20px;
            fill: currentColor;
            display: block;
            flex-shrink: 0;
        }

        #gmo-chat-folder-picker {
            position: fixed;
            z-index: 10051;
            inline-size: 15.5rem;
            padding: var(--gem-sys-spacing--s, 8px);
            border-radius: var(--gem-sys-shape--corner-large-increased, 20px);
            background-color: var(--gmo-lumi-surface);
            color: var(--gmo-lumi-on-surface);
            border: none;
            box-shadow: var(--gmo-shadow);
            display: none;
            flex-direction: column;
            gap: 0;
            box-sizing: border-box;
            transform-origin: top left;
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
        }

        #gmo-chat-folder-picker.gmo-open {
            display: flex;
            animation: gmo-menu-enter 0.15s cubic-bezier(0.2, 0, 0, 1) both;
        }

        .gmo-picker-header {
            padding: 4px var(--gem-sys-spacing--s, 8px) 4px var(--gem-sys-spacing--s, 8px);
            display: flex;
            flex-direction: column;
            gap: 2px;
        }

        .gmo-picker-heading {
            font-size: 0.8125rem;
            font-weight: 500;
            line-height: 1.0625rem;
            color: var(--gmo-lumi-on-surface);
        }

        .gmo-picker-chat-name {
            font-size: 0.75rem;
            line-height: 1rem;
            color: var(--gmo-lumi-on-surface-var);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .gmo-picker-list {
            display: flex;
            flex-direction: column;
            gap: 0;
            max-height: 252px;
            overflow-y: auto;
            scrollbar-width: thin;
            scrollbar-color: var(--gmo-lumi-on-surface-low) transparent;
        }

        .gmo-picker-row {
            display: flex;
            align-items: center;
            gap: var(--gem-sys-spacing--s, 8px);
            width: 100%;
            height: 36px;
            min-height: 36px;
            padding: 0 var(--gem-sys-spacing--s, 8px);
            border: none;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
            background: transparent;
            color: var(--gmo-lumi-on-surface);
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
            font-size: 0.8125rem;
            font-weight: 400;
            line-height: 1.0625rem;
            text-align: start;
            cursor: pointer;
            box-sizing: border-box;
            transition: background-color 0.12s ease;
        }

        .gmo-picker-row:hover {
            background-color: var(--gmo-lumi-hover);
        }

        .gmo-picker-row:active {
            background-color: var(--gmo-lumi-pressed);
        }

        .gmo-picker-row:focus-visible {
            outline: 3px solid var(--gmo-lumi-on-surface);
            outline-offset: 2px;
        }

        .gmo-picker-swatch {
            width: 12px;
            height: 12px;
            min-width: 12px;
            border-radius: 50%;
            box-shadow: 0 0 0 1px rgba(128, 128, 128, 0.35);
            flex-shrink: 0;
        }

        .gmo-picker-name {
            flex: 1;
            min-width: 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .gmo-picker-check {
            width: 18px;
            height: 18px;
            min-width: 18px;
            border-radius: 50%;
            border: 1.5px solid var(--gmo-lumi-on-surface-var);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            box-sizing: border-box;
            transition: background-color 0.14s ease, border-color 0.14s ease;
        }

        .gmo-picker-row.gmo-picker-checked .gmo-picker-check {
            background-color: var(--gmo-btn-accent);
            border-color: var(--gmo-btn-accent);
            color: var(--lumi-sys-color--white, #ffffff);
        }

        .gmo-picker-check svg {
            width: 12px;
            height: 12px;
            fill: currentColor;
            opacity: 0;
            transition: opacity 0.12s ease;
        }

        .gmo-picker-row.gmo-picker-checked .gmo-picker-check svg {
            opacity: 1;
        }

        .gmo-picker-empty {
            padding: 8px;
            font-size: 0.8125rem;
            color: var(--gmo-lumi-on-surface-var);
            font-style: italic;
        }

        /* =========================================================
           MODALE CREA / MODIFICA CARTELLA (NATIVO .lumi-dialog)
           ========================================================= */

        #gmo-folder-modal-backdrop {
            position: fixed;
            inset: 0;
            z-index: 10060;
            background: rgba(0, 0, 0, 0.32);
            display: none;
            align-items: center;
            justify-content: center;
            padding: 16px;
            box-sizing: border-box;
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
        }

        #gmo-folder-modal-backdrop.gmo-open {
            display: flex;
        }

        #gmo-folder-modal {
            width: 100%;
            max-width: min(440px, calc(100vw - 32px));
            background-color: var(--gmo-lumi-surface);
            color: var(--gmo-lumi-on-surface);
            border: none;
            border-radius: var(--gem-sys-shape--corner-extra-large-increased, 32px);
            padding: 0;
            box-shadow: var(--gmo-shadow);
            display: flex;
            flex-direction: column;
            overflow: hidden;
            box-sizing: border-box;
            animation: gmo-dialog-enter 0.18s cubic-bezier(0.2, 0, 0, 1) both;
        }

        .gmo-modal-title {
            margin: 0;
            padding: 24px 24px 0 24px;
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
            font-size: 1.25rem;
            font-weight: 470;
            line-height: 1.5rem;
            letter-spacing: 0;
            color: var(--gmo-lumi-on-surface);
        }

        .gmo-modal-content {
            padding: 16px 24px 0 24px;
            display: flex;
            flex-direction: column;
            gap: var(--gem-sys-spacing--l, 16px);
        }

        .gmo-modal-field-group {
            display: flex;
            flex-direction: column;
            gap: 6px;
        }

        .gmo-modal-label {
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
            font-size: 0.8125rem;
            font-weight: 400;
            line-height: 1.0625rem;
            color: var(--gmo-lumi-on-surface-var);
        }

        /* Replica fedele di <gem-text-field> -> .text-field-container */
        .gmo-text-field {
            display: flex;
            align-items: center;
            height: 48px;
            padding: 4px 14px;
            border-radius: var(--gem-sys-shape--corner-large, 16px);
            border: 1px solid var(--gmo-lumi-on-surface-var);
            background: transparent;
            box-sizing: border-box;
            transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }

        .gmo-text-field:focus-within {
            border-color: var(--gmo-lumi-on-surface);
            box-shadow: inset 0 0 0 0.5px var(--gmo-lumi-on-surface);
        }

        .gmo-modal-input {
            width: 100%;
            height: 32px;
            padding: 0;
            border: none;
            background: transparent;
            color: var(--gmo-lumi-on-surface);
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
            font-size: 0.9375rem;
            font-weight: 400;
            line-height: 1.25rem;
            outline: none;
            box-sizing: border-box;
        }

        .gmo-modal-input::placeholder {
            color: var(--gmo-lumi-on-surface-var);
        }

        .gmo-modal-counter {
            align-self: flex-end;
            font-size: 0.75rem;
            line-height: 1rem;
            color: var(--gmo-lumi-on-surface-var);
            padding-right: 4px;
        }

        .gmo-modal-swatches {
            display: grid;
            grid-template-columns: repeat(8, 1fr);
            gap: 8px;
            padding: 2px 0;
        }

        .gmo-swatch {
            width: 24px;
            height: 24px;
            padding: 0;
            border-radius: 50%;
            border: 2px solid transparent;
            box-shadow: inset 0 0 0 1px rgba(128, 128, 128, 0.35);
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            transition: transform 0.12s ease, border-color 0.12s ease;
            box-sizing: border-box;
            justify-self: center;
        }

        .gmo-swatch:hover {
            transform: scale(1.14);
        }

        .gmo-swatch.gmo-swatch-selected {
            border-color: var(--gmo-lumi-on-surface);
            transform: scale(1.1);
        }

        .gmo-swatch svg {
            width: 13px;
            height: 13px;
            fill: currentColor;
        }

        .gmo-custom-color-row {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 8px 12px;
            border-radius: var(--gem-sys-shape--corner-large, 16px);
            background-color: var(--gmo-lumi-surface-dim);
            border: 1px solid var(--gmo-lumi-on-surface-low);
        }

        .gmo-color-native {
            width: 28px;
            height: 28px;
            padding: 0;
            border: none;
            border-radius: 50%;
            background: transparent;
            cursor: pointer;
            flex-shrink: 0;
            overflow: hidden;
        }

        .gmo-color-native::-webkit-color-swatch-wrapper {
            padding: 0;
        }

        .gmo-color-native::-webkit-color-swatch {
            border: 1px solid var(--gmo-lumi-on-surface-low);
            border-radius: 50%;
        }

        .gmo-color-hex-input {
            width: 90px;
            height: 30px;
            padding: 0 10px;
            border-radius: var(--gem-sys-shape--corner-small, 8px);
            border: 1px solid var(--gmo-lumi-on-surface-low);
            background-color: var(--gmo-lumi-surface);
            color: var(--gmo-lumi-on-surface);
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
            font-size: 12.5px;
            outline: none;
            box-sizing: border-box;
            transition: border-color 0.14s ease;
        }

        .gmo-color-hex-input:focus {
            border-color: var(--gmo-lumi-on-surface);
        }

        .gmo-custom-color-hint {
            flex: 1;
            font-size: 0.8125rem;
            color: var(--gmo-lumi-on-surface-var);
        }

        /* Replica fedele di .mat-mdc-dialog-actions dentro .lumi-dialog */
        .gmo-modal-footer {
            display: flex;
            justify-content: flex-end;
            align-items: center;
            gap: var(--gem-sys-spacing--s, 8px);
            padding: 16px 20px 18px 24px;
        }

        .gmo-btn {
            height: 36px;
            padding: 0 16px;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
            border: none;
            font-family: "Google Sans Flex", "Google Sans Text", "Google Sans", sans-serif;
            font-size: 0.875rem;
            font-weight: 500;
            line-height: normal;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            transition: background-color 0.14s ease, filter 0.14s ease, color 0.14s ease;
        }

        .gmo-btn-secondary {
            background: transparent;
            color: var(--gmo-lumi-on-surface);
        }

        .gmo-btn-secondary:hover {
            background-color: var(--gmo-lumi-hover);
        }

        .gmo-btn-secondary:active {
            background-color: var(--gmo-lumi-pressed);
        }

        .gmo-btn-primary {
            background-color: var(--gmo-btn-accent);
            color: var(--lumi-sys-color--white, #ffffff);
        }

        .gmo-btn-primary:hover:not(:disabled) {
            filter: brightness(1.1);
        }

        .gmo-btn-primary:disabled {
            background-color: var(--gmo-lumi-disabled-bg);
            color: var(--gmo-lumi-disabled-fg);
            cursor: default;
            pointer-events: none;
        }

        /* =========================================================
           PANNELLO DEDICATO CARTELLE ARCHIVIATE (NATIVO .lumi-dialog)
           ========================================================= */

        #gmo-archive-backdrop {
            position: fixed;
            inset: 0;
            z-index: 10060;
            background: rgba(0, 0, 0, 0.32);
            display: none;
            align-items: center;
            justify-content: center;
            padding: 16px;
            box-sizing: border-box;
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
        }

        #gmo-archive-backdrop.gmo-open {
            display: flex;
        }

        #gmo-archive-panel {
            width: 100%;
            max-width: min(468px, calc(100vw - 32px));
            max-height: min(76vh, 620px);
            background-color: var(--gmo-lumi-surface);
            color: var(--gmo-lumi-on-surface);
            border: none;
            border-radius: var(--gem-sys-shape--corner-extra-large-increased, 32px);
            box-shadow: var(--gmo-shadow);
            display: flex;
            flex-direction: column;
            overflow: hidden;
            box-sizing: border-box;
            animation: gmo-dialog-enter 0.18s cubic-bezier(0.2, 0, 0, 1) both;
        }

        .gmo-archive-header {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 20px 16px 12px 24px;
            flex-shrink: 0;
        }

        .gmo-archive-header-icon {
            width: 20px;
            height: 20px;
            fill: var(--gmo-lumi-on-surface-var);
            flex-shrink: 0;
        }

        .gmo-archive-title {
            margin: 0;
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
            font-size: 1.25rem;
            font-weight: 470;
            line-height: 1.5rem;
            color: var(--gmo-lumi-on-surface);
            flex: 1;
        }

        .gmo-archive-count {
            font-size: 0.75rem;
            font-weight: 500;
            line-height: 1rem;
            color: var(--gmo-lumi-on-surface-var);
            background-color: var(--gmo-lumi-on-surface-low);
            padding: 3px 9px;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
        }

        .gmo-archive-close {
            width: 32px;
            height: 32px;
            padding: 0;
            border: none;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
            background: transparent;
            color: var(--gmo-lumi-on-surface-var);
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            transition: background-color 0.14s ease, color 0.14s ease;
        }

        .gmo-archive-close:hover {
            background-color: var(--gmo-lumi-hover);
            color: var(--gmo-lumi-on-surface);
        }

        .gmo-archive-close svg {
            width: 18px;
            height: 18px;
            fill: currentColor;
        }

        .gmo-archive-body {
            flex: 1;
            overflow-y: auto;
            padding: 4px 20px 22px 20px;
            display: flex;
            flex-direction: column;
            gap: 8px;
            scrollbar-width: thin;
            scrollbar-color: var(--gmo-lumi-on-surface-low) transparent;
        }

        .gmo-archive-empty {
            padding: 28px 16px 24px 16px;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 8px;
            color: var(--gmo-lumi-on-surface-var);
        }

        .gmo-archive-empty svg {
            width: 36px;
            height: 36px;
            fill: currentColor;
            opacity: 0.45;
        }

        .gmo-archive-empty-title {
            font-size: 0.9375rem;
            font-weight: 500;
            color: var(--gmo-lumi-on-surface);
        }

        .gmo-archive-empty-sub {
            font-size: 0.8125rem;
            color: var(--gmo-lumi-on-surface-var);
            max-width: 290px;
            line-height: 1.15rem;
        }

        .gmo-archive-card {
            display: flex;
            flex-direction: column;
            border-radius: var(--gem-sys-shape--corner-large-increased, 20px);
            background-color: var(--gmo-lumi-surface-dim);
            overflow: hidden;
        }

        .gmo-archive-card-head {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 4px 8px 4px 12px;
            background-color: var(--gmo-fld-bg);
            color: var(--gmo-fld-fg);
            cursor: pointer;
            min-height: 36px;
            box-sizing: border-box;
            transition: filter 0.14s ease;
        }

        .gmo-archive-card-head:hover {
            filter: brightness(0.95);
        }

        .gmo-archive-card-name {
            flex: 1;
            min-width: 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .gmo-archive-card-meta {
            font-size: 0.75rem;
            opacity: 0.82;
            flex-shrink: 0;
            margin-right: 4px;
        }

        .gmo-archive-card-actions {
            display: flex;
            align-items: center;
            gap: 2px;
            flex-shrink: 0;
        }

        .gmo-archive-chevron {
            transform: rotate(-90deg);
            transition: transform 0.18s cubic-bezier(0.2, 0, 0, 1);
        }

        .gmo-archive-card.gmo-archive-expanded .gmo-archive-chevron {
            transform: rotate(0deg);
        }

        .gmo-archive-card-content {
            display: grid;
            grid-template-rows: 0fr;
            transition: grid-template-rows 0.2s cubic-bezier(0.2, 0, 0, 1);
        }

        .gmo-archive-card.gmo-archive-expanded > .gmo-archive-card-content {
            grid-template-rows: 1fr;
        }

        .gmo-archive-card-content-inner {
            overflow: hidden;
            min-height: 0;
        }

        .gmo-archive-card-chats {
            display: flex;
            flex-direction: column;
            padding: 6px 8px;
            gap: 0;
        }

        .gmo-archive-chat-empty {
            padding: 6px 8px;
            font-size: 0.8125rem;
            color: var(--gmo-lumi-on-surface-var);
            font-style: italic;
        }

        /* =========================================================
           CESTINO: BOTTONE TOP SIDEBAR, HIDING, MODALE & TOAST
           ========================================================= */

        .gmo-chat-trashed {
            display: none !important;
        }

        .gmo-chat-deleting {
            display: block !important;
            position: fixed !important;
            left: -9999px !important;
            top: 0 !important;
            opacity: 0 !important;
            pointer-events: none !important;
        }

        body.gmo-silent-delete .cdk-overlay-container {
            opacity: 0 !important;
            pointer-events: none !important;
        }

        #gmo-trash-nav-item {
            display: block;
            width: 100%;
            height: 32px;
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        /* Come Nuova chat / Raccolta / Studenti: l'icona resta sempre visibile anche nel mini-rail, sfumano solo label e badge */
        .sidenav-with-history-container .gmo-trash-nav-label,
        .sidenav-with-history-container .gmo-trash-nav-badge {
            opacity: var(--nav-item-label-opacity, 1);
            visibility: var(--nav-item-label-visibility, visible);
            transition: var(--nav-item-label-transition, none);
        }

        .gmo-trash-nav-btn {
            display: flex;
            align-items: center;
            width: 100%;
            height: 32px;
            min-height: 32px;
            padding: 0 8px 0 6px;
            margin: 0;
            border: none;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
            background: transparent;
            color: var(--lumi-sys-color--on-surface, var(--gmo-lumi-on-surface));
            cursor: pointer;
            text-align: start;
            overflow: hidden;
            box-sizing: border-box;
            transition: background-color 0.12s ease;
        }

        .gmo-trash-nav-btn:hover {
            background-color: var(--gmo-lumi-hover);
        }

        .gmo-trash-nav-btn:active {
            background-color: var(--gmo-lumi-pressed);
        }

        .gmo-trash-nav-btn:focus-visible {
            outline: 3px solid var(--gem-sys-color--secondary, var(--gmo-accent));
            outline-offset: -3px;
        }

        .gmo-trash-nav-icon {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 24px;
            height: 24px;
            margin-inline-end: 10px;
            color: var(--lumi-sys-color--on-surface, var(--gmo-lumi-on-surface));
            flex-shrink: 0;
        }

        .gmo-trash-nav-icon mat-icon.gmo-manual-before::before {
            content: attr(fonticon);
        }

        .gmo-trash-nav-icon svg {
            width: 20px;
            height: 20px;
            fill: currentColor;
        }

        .gmo-trash-nav-label {
            flex: 1;
            min-width: 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            color: var(--lumi-sys-color--on-surface, var(--gmo-lumi-on-surface));
        }

        .gmo-trash-nav-badge {
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
            font-size: 0.75rem;
            font-weight: 500;
            line-height: 1rem;
            color: var(--gmo-lumi-on-surface-var);
            background-color: var(--gmo-lumi-on-surface-low);
            padding: 1px 7px;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
            flex-shrink: 0;
            display: none;
        }

        .gmo-trash-nav-badge.gmo-has-count {
            display: inline-flex;
            align-items: center;
        }

        #gmo-trash-backdrop {
            position: fixed;
            inset: 0;
            z-index: 10060;
            background: rgba(0, 0, 0, 0.32);
            display: none;
            align-items: center;
            justify-content: center;
            padding: 16px;
            box-sizing: border-box;
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
        }

        #gmo-trash-backdrop.gmo-open {
            display: flex;
        }

        #gmo-trash-panel {
            width: 100%;
            max-width: min(496px, calc(100vw - 32px));
            max-height: min(76vh, 640px);
            background-color: var(--gmo-lumi-surface);
            color: var(--gmo-lumi-on-surface);
            border: none;
            border-radius: var(--gem-sys-shape--corner-extra-large-increased, 32px);
            box-shadow: var(--gmo-shadow);
            display: flex;
            flex-direction: column;
            overflow: hidden;
            box-sizing: border-box;
            animation: gmo-dialog-enter 0.18s cubic-bezier(0.2, 0, 0, 1) both;
        }

        .gmo-trash-subbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 0 20px 12px 24px;
            flex-shrink: 0;
        }

        .gmo-trash-note {
            font-size: 0.75rem;
            line-height: 1rem;
            color: var(--gmo-lumi-on-surface-var);
        }

        .gmo-trash-empty-all {
            height: 28px;
            padding: 0 10px;
            border: none;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
            background: transparent;
            color: var(--gmo-danger);
            font-family: "Google Sans Flex", "Google Sans Text", "Google Sans", sans-serif;
            font-size: 0.75rem;
            font-weight: 500;
            cursor: pointer;
            white-space: nowrap;
            flex-shrink: 0;
            transition: background-color 0.14s ease;
        }

        .gmo-trash-empty-all:hover {
            background-color: color-mix(in srgb, var(--gmo-danger) 12%, transparent);
        }

        .gmo-trash-row {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 10px 10px 10px 14px;
            border-radius: var(--gem-sys-shape--corner-large, 16px);
            background-color: var(--gmo-lumi-surface-dim);
            box-sizing: border-box;
        }

        .gmo-trash-row-info {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 2px;
        }

        .gmo-trash-row-title {
            color: var(--gmo-lumi-on-surface);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .gmo-trash-row-ttl {
            font-size: 0.75rem;
            line-height: 1rem;
            color: var(--gmo-lumi-on-surface-var);
        }

        .gmo-trash-row-ttl.gmo-ttl-urgent {
            color: var(--gmo-danger);
        }

        .gmo-trash-row-actions {
            display: flex;
            align-items: center;
            gap: 4px;
            flex-shrink: 0;
        }

        .gmo-trash-act-btn {
            height: 30px;
            padding: 0 10px;
            border: none;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
            background: transparent;
            color: var(--gmo-lumi-on-surface);
            font-family: "Google Sans Flex", "Google Sans Text", "Google Sans", sans-serif;
            font-size: 0.75rem;
            font-weight: 500;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 5px;
            transition: background-color 0.12s ease, opacity 0.12s ease;
        }

        .gmo-trash-act-btn:hover:not(:disabled) {
            background-color: var(--gmo-lumi-hover);
        }

        .gmo-trash-act-btn:disabled {
            opacity: 0.45;
            cursor: default;
            pointer-events: none;
        }

        .gmo-trash-act-btn.gmo-trash-act-danger {
            color: var(--gmo-danger);
        }

        .gmo-trash-act-btn.gmo-trash-act-danger:hover:not(:disabled) {
            background-color: color-mix(in srgb, var(--gmo-danger) 12%, transparent);
        }

        .gmo-trash-act-btn svg {
            width: 15px;
            height: 15px;
            fill: currentColor;
            flex-shrink: 0;
        }

        #gmo-toast {
            position: fixed;
            left: 50%;
            bottom: 24px;
            transform: translateX(-50%) translateY(16px);
            z-index: 10070;
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 8px 10px 8px 16px;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
            background-color: var(--gmo-lumi-surface);
            color: var(--gmo-lumi-on-surface);
            box-shadow: var(--gmo-shadow);
            border: 1px solid var(--gmo-lumi-on-surface-low);
            font-family: "Google Sans Flex", "Google Sans", "Helvetica Neue", sans-serif;
            font-size: 0.8125rem;
            line-height: 1.0625rem;
            opacity: 0;
            pointer-events: none;
            transition: opacity 0.16s ease, transform 0.16s cubic-bezier(0.2, 0, 0, 1);
        }

        #gmo-toast.gmo-open {
            opacity: 1;
            pointer-events: auto;
            transform: translateX(-50%) translateY(0);
        }

        .gmo-toast-undo {
            height: 28px;
            padding: 0 10px;
            border: none;
            border-radius: var(--gem-sys-shape--corner-full, 9999px);
            background: transparent;
            color: var(--gmo-accent);
            font-family: "Google Sans Flex", "Google Sans Text", "Google Sans", sans-serif;
            font-size: 0.8125rem;
            font-weight: 500;
            cursor: pointer;
        }

        .gmo-toast-undo:hover {
            background-color: var(--gmo-lumi-hover);
        }

        /* Elementi solo-mobile: nascosti completamente su desktop (>= 960px) */
        #gmo-mobile-open-btn,
        #gmo-mobile-drawer-backdrop {
            display: none !important;
        }

        /* =========================================================
           ADATTAMENTI MOBILE (< 960px — nessuna modifica su desktop)
           ========================================================= */

        @media screen and (max-width: 959px) {
            /* 1. Sidebar destra: completamente nascosta da chiusa, drawer flottante da aperta */
            body.gmo-visible,
            body.gmo-visible.gmo-collapsed {
                --gmo-current-width: 0px !important;
            }

            chat-app {
                width: 100% !important;
                max-width: 100% !important;
                transition: none !important;
            }

            #gmo-mobile-drawer-backdrop {
                position: fixed;
                inset: 0;
                z-index: 1099;
                background: rgba(0, 0, 0, 0.32);
                opacity: 0;
                pointer-events: none;
                touch-action: pan-y;
                transition: opacity 0.22s cubic-bezier(0.2, 0, 0, 1);
            }

            body.gmo-visible #gmo-mobile-drawer-backdrop {
                display: block !important;
            }

            body.gmo-visible:not(.gmo-collapsed) #gmo-mobile-drawer-backdrop {
                opacity: 1;
                pointer-events: auto;
            }

            #gmo-sidebar {
                width: min(304px, 84vw) !important;
                z-index: 1100;
                border-left: none;
                background-color: var(--gmo-lumi-surface);
                box-shadow: var(--gmo-shadow);
                transform: translateX(0);
                visibility: visible;
                touch-action: pan-y;
                will-change: transform;
                transition: transform 0.24s cubic-bezier(0.2, 0, 0, 1), visibility 0.24s;
            }

            /* Pre-promuove il drawer sinistro su layer GPU per swipe fluidi senza scatti iniziali */
            mat-sidenav {
                will-change: transform;
            }

            /* Mantiene il layout interno del drawer sinistro così la chiusura non azzera scrollTop e l'apertura è più fluida */
            mat-sidenav:not(.mat-drawer-opened) .mat-drawer-inner-container {
                display: block !important;
            }

            /* Drawer sinistro virtuale su mobile: mantiene Angular idratato e anima solo via GPU translate3d + opacity (60/120fps, 0ms JS) */
            /* Usa visibility: visible (mai hidden!) perché visibility:hidden fa azzerare scrollTop a infinite-scroller */
            body.gmo-left-virtual:not(.gmo-left-virtual-open) mat-sidenav {
                transform: translate3d(-100%, 0, 0) !important;
                visibility: visible !important;
                pointer-events: none !important;
                box-shadow: none !important;
                transition: transform 0.24s cubic-bezier(0.2, 0, 0, 1) !important;
            }

            body.gmo-left-virtual:not(.gmo-left-virtual-open) .mat-drawer-backdrop {
                opacity: 0 !important;
                visibility: hidden !important;
                pointer-events: none !important;
                transition: opacity 0.22s cubic-bezier(0.2, 0, 0, 1), visibility 0.22s !important;
            }

            body.gmo-left-virtual.gmo-left-virtual-open mat-sidenav {
                transform: translate3d(0, 0, 0) !important;
                visibility: visible !important;
                pointer-events: auto !important;
                transition: transform 0.24s cubic-bezier(0.2, 0, 0, 1) !important;
            }

            body.gmo-left-virtual.gmo-left-virtual-open .mat-drawer-backdrop {
                opacity: 1 !important;
                visibility: visible !important;
                pointer-events: auto !important;
                transition: opacity 0.22s cubic-bezier(0.2, 0, 0, 1), visibility 0.22s !important;
            }

            /* Blocca lo scorrimento verticale della chat durante uno swipe orizzontale sui pannelli */
            body.gmo-swipe-locking infinite-scroller {
                touch-action: none !important;
                overscroll-behavior: none !important;
            }

            body.gmo-collapsed #gmo-sidebar {
                transform: translateX(100%);
                visibility: hidden;
                pointer-events: none;
            }

            body.gmo-collapsed #gmo-title,
            body.gmo-collapsed #gmo-count,
            body.gmo-collapsed #gmo-list,
            body.gmo-collapsed #gmo-footer {
                opacity: 1;
                visibility: inherit;
                pointer-events: inherit;
            }

            body.gmo-visible #gmo-mobile-open-btn {
                display: inline-flex !important;
                align-items: center;
                justify-content: center;
                width: 36px;
                height: 36px;
                min-width: 36px;
                padding: 0;
                margin: 0;
                border: none;
                border-radius: 9999px;
                background: transparent;
                color: var(--lumi-sys-color--on-surface, var(--gmo-lumi-on-surface));
                cursor: pointer;
                flex-shrink: 0;
                transition: background-color 0.14s ease;
            }

            body.gmo-visible #gmo-mobile-open-btn:hover,
            body.gmo-visible #gmo-mobile-open-btn:active {
                background-color: var(--gmo-lumi-hover);
            }

            body.gmo-visible #gmo-mobile-open-btn.gmo-mobile-btn-fallback {
                position: fixed;
                top: 14px;
                right: 84px;
                z-index: 950;
            }

            #gmo-mobile-open-btn mat-icon {
                font-size: 24px !important;
                width: 24px !important;
                height: 24px !important;
                line-height: 24px !important;
            }

            #gmo-mobile-open-btn mat-icon.gmo-manual-before::before {
                content: attr(fonticon);
            }

            /* Nasconde il banner "Scarica l'app" nel drawer mobile */
            .mavatar-signed-in-get-app-button-container {
                display: none !important;
            }

            /* 2. Pulsante Cestino nel drawer mobile: 44px, 16px padding, icona 28px, testo 17px (.gds-body-l) */
            #gmo-trash-nav-item {
                height: 44px;
            }

            .gmo-trash-nav-btn {
                height: 44px;
                min-height: 44px;
                padding: 0 16px;
            }

            .gmo-trash-nav-icon {
                width: 24px;
                height: 24px;
                margin-inline-end: 12px;
            }

            .gmo-trash-nav-icon mat-icon {
                font-size: 28px !important;
                width: 28px !important;
                height: 28px !important;
                line-height: 28px !important;
                font-weight: 260 !important;
                font-variation-settings: "FILL" 0, "wght" 260, "GRAD" 0, "opsz" 28, "ROND" 100 !important;
            }

            .gmo-trash-nav-icon svg {
                width: 24px;
                height: 24px;
            }

            .gmo-trash-nav-label {
                font-size: 1.0625rem !important;
                line-height: 1.5rem !important;
            }

            .gmo-trash-nav-badge {
                font-size: 0.8125rem;
                padding: 2px 8px;
            }

            /* 3. Sezione 'Cartelle' su mobile: header 44px, testo 17px (.gds-body-l), chevron 24px sempre visibile */
            .gmo-sec-header {
                height: 44px;
            }

            .gmo-sec-toggle {
                height: 44px;
                padding-inline-start: 16px;
            }

            .gmo-sec-title {
                font-size: 1.0625rem !important;
                line-height: 1.5rem !important;
            }

            .gmo-sec-chevron-icon {
                width: 24px;
                height: 24px;
                opacity: 1 !important;
            }

            .gmo-sec-chevron-icon mat-icon {
                font-size: 24px !important;
                width: 24px !important;
                height: 24px !important;
                line-height: 24px !important;
                font-weight: 300 !important;
                font-variation-settings: "FILL" 0, "wght" 300, "GRAD" 0, "opsz" 24, "ROND" 100 !important;
            }

            .gmo-sec-actions {
                gap: 4px;
                margin-inline-end: 8px;
            }

            .gmo-sec-icon-btn,
            .gmo-sec-add-btn {
                width: 36px;
                height: 36px;
                margin-inline-end: 0;
            }

            .gmo-sec-icon-btn svg {
                width: 20px;
                height: 20px;
            }

            .gmo-sec-add-btn svg {
                width: 22px;
                height: 22px;
            }

            /* 4. Pillole cartelle e chat nelle cartelle su mobile: 44px, testo 17px, padding destro 8px come le chat native */
            .gmo-folders-body {
                padding: 0 8px 0 0 !important;
                gap: 4px;
            }

            .gmo-folders-empty {
                height: 44px;
                padding: 0 16px;
                font-size: 0.9375rem;
            }

            .gmo-folder-btn {
                height: 44px;
                min-height: 44px;
                padding: 0 16px;
                gap: 12px;
            }

            .gmo-folder-icon {
                width: 20px;
                height: 20px;
            }

            .gmo-folder-name {
                font-size: 1.0625rem !important;
                line-height: 1.5rem !important;
            }

            /* Su touch non esiste hover: mantieni sempre accessibili freccia e ⋮ */
            .gmo-folder-actions {
                opacity: 1;
                pointer-events: auto;
                padding: 0 6px 0 18px;
                gap: 2px;
            }

            .gmo-folder-act-btn {
                width: 32px;
                height: 32px;
            }

            .gmo-folder-act-btn svg {
                width: 20px;
                height: 20px;
            }

            .gmo-folder-chats {
                margin: 2px 0 10px 16px;
                padding: 0 0 0 8px;
            }

            .gmo-folder-empty-drop {
                height: 36px;
                padding: 0 12px;
                font-size: 0.875rem;
            }

            .gmo-folder-chat-item {
                height: 44px !important;
                min-height: 44px !important;
                padding: 0 16px !important;
            }

            .gmo-folder-chat-title {
                font-size: 1.0625rem !important;
                line-height: 1.5rem !important;
            }

            .gmo-folder-chat-warn {
                width: 18px;
                height: 18px;
                min-width: 18px;
                margin-right: 8px;
            }

            .gmo-folder-chat-warn svg {
                width: 18px;
                height: 18px;
            }

            .gmo-chat-dot {
                width: 9px !important;
                height: 9px !important;
                min-width: 9px !important;
                margin: 0 8px 0 0 !important;
            }

            .gmo-chat-quick-trash {
                display: none !important;
            }

            /* 5. Risposta del modello compressa e spaziatura tra messaggi su mobile */
            .chat-history.lm {
                gap: 48px !important;
            }

            .gmo-resp-managed.gmo-resp-collapsed {
                width: calc(100% - 24px) !important;
                max-width: calc(100% - 24px) !important;
                margin: 6px 12px 8px 12px !important;
                padding: 10px 0 0 0 !important;
                max-height: 116px !important;
                min-height: 0 !important;
                border-radius: 16px;
            }

            /* Compensa il margine 12px del box compresso così il testo (<p> con padding 24px) resta esattamente a 24px..366px senza spostarsi all'espansione */
            .gmo-resp-managed.gmo-resp-collapsed > :not(.gmo-resp-rail):not(.gmo-resp-expand-overlay) {
                margin-inline: -12px !important;
            }

            .gmo-resp-managed.gmo-resp-collapsed > .gmo-resp-expand-overlay {
                padding-bottom: 6px;
                border-radius: 16px;
            }

            .gmo-resp-managed.gmo-resp-collapsed .response-container,
            .gmo-resp-managed.gmo-resp-collapsed .presented-response-container,
            .gmo-resp-managed.gmo-resp-collapsed message-content {
                margin-bottom: 0 !important;
                padding-bottom: 0 !important;
            }

            /* Su mobile sostituisce la barra verticale laterale con un pill flottante sticky "Comprimi" in basso a destra (sopra la barra input) */
            .gmo-resp-managed:not(.gmo-resp-collapsed):not(.gmo-resp-pending) {
                padding-bottom: 52px;
            }

            .gmo-resp-rail,
            .gmo-resp-managed.gmo-has-table > .gmo-resp-rail {
                left: auto;
                right: 12px;
                top: 8px;
                bottom: 4px;
                width: auto;
                justify-content: flex-end;
                align-items: flex-end;
                pointer-events: none;
            }

            .gmo-resp-rail::before {
                display: none;
            }

            .gmo-resp-managed.gmo-has-table:not(.gmo-resp-collapsed) table-block,
            .gmo-resp-managed.gmo-has-table:not(.gmo-resp-collapsed) .gmo-table-wrap {
                padding-left: 0;
            }

            .gmo-resp-rail .gmo-resp-rail-badge {
                position: sticky;
                top: auto;
                bottom: var(--gmo-mobile-sticky-bottom, 68px);
                width: auto;
                height: 40px;
                margin-top: 0;
                padding: 0 16px;
                border-radius: 9999px;
                background: var(--gmo-lumi-surface);
                border: 1px solid transparent;
                color: var(--gmo-lumi-on-surface);
                font-family: "Google Sans Flex", "Google Sans Text", "Google Sans", Roboto, sans-serif;
                font-size: 0.9375rem;
                font-weight: 500;
                line-height: 1;
                white-space: nowrap;
                box-shadow: 0 0 20px rgba(0, 0, 0, 0.4);
                opacity: 1;
                transform: none;
                pointer-events: auto;
                cursor: pointer;
                transition: background-color 0.14s ease, transform 0.12s ease;
            }

            .gmo-resp-rail .gmo-resp-rail-badge:active {
                transform: scale(0.95);
                background: var(--gmo-lumi-hover);
            }

            .gmo-resp-rail .gmo-resp-rail-badge svg {
                display: none;
            }

            .gmo-resp-rail .gmo-resp-rail-label {
                display: inline;
            }

            /* 6. Menu contestuali cartelle e picker cartelle su mobile: dimensioni native touch (44px, 16px, icone 24px) */
            #gmo-folder-menu,
            #gmo-chat-folder-picker {
                inline-size: min(17.5rem, calc(100vw - 24px));
                padding: 8px;
                border-radius: var(--gem-sys-shape--corner-large-increased, 20px);
            }

            .gmo-menu-item,
            .gmo-picker-row {
                min-height: 44px;
                padding: 8px 12px;
                gap: 12px;
                font-size: 1rem;
                line-height: 1.375rem;
            }

            .gmo-menu-item svg {
                width: 24px;
                height: 24px;
            }

            .gmo-menu-colors-label {
                font-size: 0.9375rem;
                line-height: 1.25rem;
                padding: 6px 12px;
            }

            .gmo-menu-divider {
                margin: 8px 12px;
            }

            .gmo-picker-header {
                padding: 8px 12px 4px 12px;
                gap: 2px;
            }

            .gmo-picker-heading {
                font-size: 0.9375rem;
                line-height: 1.25rem;
                padding: 0;
            }

            .gmo-picker-chat-name {
                font-size: 0.8125rem;
                line-height: 1.125rem;
            }

            .gmo-picker-empty {
                padding: 8px 12px;
                font-size: 0.9375rem;
            }

            .gmo-menu-swatches {
                gap: 6px;
                padding: 4px 8px 6px 8px;
            }

            .gmo-menu-swatches .gmo-swatch {
                width: 24px;
                height: 24px;
            }

            .gmo-menu-swatches .gmo-swatch svg {
                width: 13px;
                height: 13px;
            }

            .gmo-picker-swatch {
                width: 14px;
                height: 14px;
                min-width: 14px;
            }

            .gmo-picker-check {
                width: 22px;
                height: 22px;
                min-width: 22px;
            }

            .gmo-picker-check svg {
                width: 14px;
                height: 14px;
            }

            /* 7. Notifica toast in basso su mobile: larga tutta la schermata meno padding */
            #gmo-toast {
                left: 16px;
                right: 16px;
                bottom: 20px;
                width: auto;
                min-height: 48px;
                padding: 12px 12px 12px 18px;
                border-radius: var(--gem-sys-shape--corner-large, 16px);
                justify-content: space-between;
                font-size: 0.9375rem;
                line-height: 1.25rem;
                transform: translateY(16px);
                box-sizing: border-box;
            }

            #gmo-toast.gmo-open {
                transform: translateY(0);
            }

            .gmo-toast-undo {
                height: 34px;
                padding: 0 12px;
                font-size: 0.9375rem;
                flex-shrink: 0;
            }
        }
    `);
        (document.head || document.documentElement).appendChild(styleEl);
    }

    /* =========================================================================
       SVG & UTILITÀ COLORE / CONTRASTO
       ========================================================================= */

    const SVG_NS = 'http://www.w3.org/2000/svg';

    function createSvg(pathD, className) {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        if (className) svg.classList.add(className);
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', pathD);
        svg.appendChild(path);
        return svg;
    }

    function createLumiChevronIcon(expanded) {
        const iconName = expanded ? 'keyboard_arrow_down' : 'keyboard_arrow_right';
        const nativeChevron = document.querySelector(
            'expandable-section .toggle-icon mat-icon'
        );
        let icon;
        if (nativeChevron) {
            icon = nativeChevron.cloneNode(false);
        } else {
            icon = document.createElement('mat-icon');
            icon.setAttribute('role', 'img');
            icon.className = 'mat-icon notranslate lm-icon-s lumi-symbols mat-ligature-font mat-icon-no-color ng-star-inserted';
            icon.setAttribute('aria-hidden', 'true');
            icon.setAttribute('data-mat-icon-type', 'font');
            icon.setAttribute('data-mat-icon-namespace', 'lumi-symbols');
        }
        icon.setAttribute('data-mat-icon-name', iconName);
        icon.setAttribute('fonticon', iconName);

        requestAnimationFrame(() => {
            const beforeContent = getComputedStyle(icon, '::before').content;
            if (!beforeContent || beforeContent === 'none' || beforeContent === '""') {
                icon.classList.add('gmo-manual-before');
                if (nativeChevron) {
                    icon.style.fontFamily = getComputedStyle(nativeChevron).fontFamily;
                }
            }
        });

        return icon;
    }

    const ICON_PATHS = {
        chevronDown: 'M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z',
        chevronUp: 'M7.41 15.41L12 10.83l4.59 4.58L18 14l-6-6-6 6z',
        minus: 'M5 11h14v2H5z',
        plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
        folderClosed: 'M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z',
        folderOpen: 'M20 6h-8l-2-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 12H4V8h16v10z',
        moreVert: 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
        close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
        edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
        palette: 'M12 3a9 9 0 0 0 0 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z',
        trash: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
        arrowUp: 'M7.41 15.41L12 10.83l4.59 4.58L18 14l-6-6-6 6z',
        arrowDown: 'M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z',
        check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
        warning: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z',
        archive: 'M20.54 5.23l-1.39-1.68C18.88 3.21 18.47 3 18 3H6c-.47 0-.88.21-1.16.55L3.46 5.23C3.17 5.57 3 6.02 3 6.5V19c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6.5c0-.48-.17-.93-.46-1.27zM12 17.5L6.5 12H10v-2h4v2h3.5L12 17.5zM5.12 5l.81-1h12l.94 1H5.12z',
        unarchive: 'M20.54 5.23l-1.39-1.68C18.88 3.21 18.47 3 18 3H6c-.47 0-.88.21-1.16.55L3.46 5.23C3.17 5.57 3 6.02 3 6.5V19c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6.5c0-.48-.17-.93-.46-1.27zM12 9.5l5.5 5.5H14v2h-4v-2H6.5L12 9.5zM5.12 5l.81-1h12l.94 1H5.12z',
        restore: 'M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z'
    };

    function normalizeHex(input, fallback = '#1a73e8') {
        if (typeof input !== 'string') return fallback;
        let hex = input.trim();
        if (!hex.startsWith('#')) hex = '#' + hex;
        if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
            hex = '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
        }
        if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
            return hex.toLowerCase();
        }
        return fallback;
    }

    function hexToRgb(hex) {
        const clean = normalizeHex(hex).slice(1);
        return [
            parseInt(clean.slice(0, 2), 16),
            parseInt(clean.slice(2, 4), 16),
            parseInt(clean.slice(4, 6), 16)
        ];
    }

    function getRelativeLuminance(hex) {
        const [r, g, b] = hexToRgb(hex).map(v => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    function getContrastTheme(hex) {
        const lum = getRelativeLuminance(hex);
        const contrastWithWhite = (1.0 + 0.05) / (lum + 0.05);
        const contrastWithDark = (lum + 0.05) / (0.005 + 0.05);
        const useDarkText = contrastWithDark > contrastWithWhite;
        const [r, g, b] = hexToRgb(hex);

        return {
            bg: normalizeHex(hex),
            fg: useDarkText ? '#131314' : '#ffffff',
            btnHover: useDarkText ? 'rgba(0, 0, 0, 0.13)' : 'rgba(255, 255, 255, 0.22)',
            border: useDarkText ? 'rgba(0, 0, 0, 0.12)' : 'rgba(255, 255, 255, 0.14)',
            accentLine: `rgba(${r}, ${g}, ${b}, 0.52)`
        };
    }

    function applyFolderContrastVars(el, hex) {
        const theme = getContrastTheme(hex);
        el.style.setProperty('--gmo-fld-bg', theme.bg);
        el.style.setProperty('--gmo-fld-fg', theme.fg);
        el.style.setProperty('--gmo-fld-btn-hover', theme.btnHover);
        el.style.setProperty('--gmo-fld-border', theme.border);
        return theme;
    }

    function extractChatIdFromPath(pathOrUrl) {
        if (!pathOrUrl) return null;
        const match = String(pathOrUrl).match(/\/app\/([^/?#]+)/);
        return match ? match[1] : null;
    }

    function getAccountPrefix() {
        const match = location.pathname.match(/^(\/u\/\d+)/);
        return match ? match[1] : '';
    }

    function buildChatUrl(chatId) {
        return `${getAccountPrefix()}/app/${chatId}`;
    }

    /* =========================================================================
       STATO CONDIVISO (OUTLINE + RISPOSTE + CARTELLE)
       ========================================================================= */

    // Outline & risposte
    let sidebarEl, toggleBtn, listEl, countEl, toggleAllRespBtn, loadMoreBtn;
    let mobileOpenBtn = null;
    let mobileDrawerBackdropEl = null;
    let iconSyncedWithNative = false;
    let currentEntries = []; // [{ el, text, btn }]
    let entryByEl = new Map();
    let activeEntryBtn = null;
    const promptTextCache = new WeakMap();
    const seenResponses = new WeakSet();
    const controlsReady = new WeakSet();
    const settledResponses = new WeakSet();
    let currentPath = location.pathname;
    let activeChatId = extractChatIdFromPath(location.pathname);
    let autoKeptSingleResponse = null;
    let initialBatchSettled = false;
    let initialBatchTimer = null;
    let isLoadingMore = false;
    let reachedChatStart = false;
    let suppressActiveSyncUntil = 0;
    let intersectionObserver = null;

    // Cartelle & Cloud Sync (inizializzati in init() a DOM pronto)
    let currentAccountEmail = null;
    let folderState = { version: 1, updatedAt: 0, sectionOpen: true, folders: [], trash: [] };
    let chatToFoldersMap = new Map(); // chatId -> Folder[]
    let foldersSectionEl = null;
    let foldersHeaderEl = null;
    let foldersToggleEl = null;
    let foldersChevronEl = null;
    let foldersArchiveBtnEl = null;
    let foldersContentEl = null;
    let foldersBodyEl = null;
    let folderDropIndicatorEl = null;
    let popupBackdropEl = null;
    let folderMenuEl = null;
    let openMenuFolderId = null;
    let chatFolderPickerEl = null;
    let lastContextMenuChat = null; // { id, title, url }
    let lastContextMenuAt = 0;
    let modalBackdropEl = null;
    let modalConfig = null;
    let archiveBackdropEl = null;
    let trashNavItemEl = null;
    let trashNavBadgeEl = null;
    let trashBackdropEl = null;
    let toastEl = null;
    let toastTimer = null;
    let trashedChatIds = new Set();
    let bypassTrashInterceptForChatId = null;
    let permanentDeleteQueueRunning = false;
    let expiredTrashPurgedOnce = false;
    let leftSidebarResizeObserver = null;
    let observedLeftSidebar = null;
    const wiredNativeChats = new WeakSet();
    let nativeChatMap = new Map(); // chatId -> { el, titleEl, title, url }

    // Stato Cloud Sync & Verifica accessibilità chat
    let cloudPushTimer = null;
    let cloudSyncInFlight = false;
    let cloudInitialSynced = false;
    let lastCloudPullAt = 0;
    let sidebarChatsReady = false;
    let sidebarReadyTimer = null;
    const VERIFIED_CHATS_SESSION_KEY = CFG.STORAGE_KEYS.VERIFIED_CHATS;
    const UNAVAILABLE_CHATS_SESSION_KEY = CFG.STORAGE_KEYS.UNAVAILABLE_CHATS;
    const NAV_PROBE_SESSION_KEY = CFG.STORAGE_KEYS.NAV_PROBE;
    let verifiedAccessibleChats = new Set();
    let confirmedUnavailableChats = new Set();

    // Stato Drag & Drop
    // { type: 'chat', chat: { id, title, url }, sourceFolderId: string | null }
    // oppure { type: 'folder', folderId: string }
    let activeDragPayload = null;
    let autoExpandTimer = null;
    let autoExpandTargetId = null;

    // Scheduling ottimizzato
    let chatSyncTimer = null;
    let sidebarSyncTimer = null;
    let lastChatSyncAt = 0;

    function detectAccountEmail() {
        const meta = document.querySelector('meta[name="og-profile-acct"]');
        if (meta) {
            const val = (meta.getAttribute('content') || '').trim().toLowerCase();
            if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) return val;
        }
        const acctLinks = document.querySelectorAll(
            'sidenav-mavatar-footer a[aria-label*="@"], a[href*="SignOutOptions"][aria-label*="@"], button[aria-label*="@"]'
        );
        for (const el of acctLinks) {
            const label = el.getAttribute('aria-label') || '';
            const match = label.match(/([^\s()<>@,;:"[\]]+@[^\s()<>@,;:"[\]]+\.[^\s()<>@,;:"[\]]+)/);
            if (match) return match[1].toLowerCase();
        }
        return null;
    }

    function getFoldersStorageKey(email = currentAccountEmail) {
        return email ? `${FOLDERS_STORAGE_KEY}:${email}` : FOLDERS_STORAGE_KEY;
    }

    function normalizeFolderState(rawObj) {
        if (!rawObj || typeof rawObj !== 'object') {
            return { version: 1, updatedAt: 0, sectionOpen: true, folders: [], trash: [] };
        }
        return {
            version: 1,
            updatedAt: typeof rawObj.updatedAt === 'number' && Number.isFinite(rawObj.updatedAt) ? rawObj.updatedAt : 0,
            sectionOpen: rawObj.sectionOpen !== false,
            folders: Array.isArray(rawObj.folders) ? rawObj.folders.map(f => ({
                id: String(f.id || ('fld_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7))),
                name: String(f.name || 'Cartella'),
                color: normalizeHex(f.color, '#1a73e8'),
                collapsed: Boolean(f.collapsed),
                archived: Boolean(f.archived),
                chats: Array.isArray(f.chats) ? f.chats
                    .filter(c => c && c.id)
                    .map(c => ({
                        id: String(c.id),
                        title: String(c.title || 'Chat'),
                        url: buildChatUrl(String(c.id))
                    })) : []
            })) : [],
            trash: Array.isArray(rawObj.trash) ? rawObj.trash
                .filter(t => t && t.id)
                .map(t => ({
                    id: String(t.id),
                    title: String(t.title || 'Chat'),
                    trashedAt: typeof t.trashedAt === 'number' && Number.isFinite(t.trashedAt) ? t.trashedAt : Date.now()
                })) : []
        };
    }

    function getSessionSetKey(baseKey, email = currentAccountEmail) {
        return email ? `${baseKey}:${email}` : baseKey;
    }

    function loadSessionSet(baseKey) {
        try {
            const raw = sessionStorage.getItem(getSessionSetKey(baseKey));
            if (!raw) return new Set();
            const arr = JSON.parse(raw);
            return new Set(Array.isArray(arr) ? arr : []);
        } catch {
            return new Set();
        }
    }

    function saveSessionSet(baseKey, setObj) {
        try {
            sessionStorage.setItem(getSessionSetKey(baseKey), JSON.stringify(Array.from(setObj)));
        } catch {
            // Ignora errori quota sessionStorage
        }
    }

    function initAccountVerificationCaches() {
        verifiedAccessibleChats = loadSessionSet(VERIFIED_CHATS_SESSION_KEY);
        confirmedUnavailableChats = loadSessionSet(UNAVAILABLE_CHATS_SESSION_KEY);
        if (activeChatId) {
            verifiedAccessibleChats.add(activeChatId);
            confirmedUnavailableChats.delete(activeChatId);
            saveSessionSet(VERIFIED_CHATS_SESSION_KEY, verifiedAccessibleChats);
            saveSessionSet(UNAVAILABLE_CHATS_SESSION_KEY, confirmedUnavailableChats);
        }
    }

    function evaluateNavProbe() {
        try {
            const raw = sessionStorage.getItem(NAV_PROBE_SESSION_KEY);
            if (!raw) return;
            const probe = JSON.parse(raw);
            if (!probe || !probe.id || (Date.now() - probe.at) > 15000) {
                sessionStorage.removeItem(NAV_PROBE_SESSION_KEY);
                return;
            }
            if (probe.email && currentAccountEmail && probe.email !== currentAccountEmail) {
                sessionStorage.removeItem(NAV_PROBE_SESSION_KEY);
                return;
            }
            const nowChatId = extractChatIdFromPath(location.pathname);
            if (nowChatId === probe.id) {
                // La chat si è caricata correttamente (attendi conferma se Gemini non fa redirect entro 2.6s)
                setTimeout(() => {
                    const settledId = extractChatIdFromPath(location.pathname);
                    if (settledId === probe.id) {
                        verifiedAccessibleChats.add(probe.id);
                        confirmedUnavailableChats.delete(probe.id);
                    } else if (!settledId) {
                        confirmedUnavailableChats.add(probe.id);
                        verifiedAccessibleChats.delete(probe.id);
                    }
                    saveSessionSet(VERIFIED_CHATS_SESSION_KEY, verifiedAccessibleChats);
                    saveSessionSet(UNAVAILABLE_CHATS_SESSION_KEY, confirmedUnavailableChats);
                    sessionStorage.removeItem(NAV_PROBE_SESSION_KEY);
                    updateFolderChatAvailabilityUI();
                }, 2600);
            } else if (!nowChatId) {
                // Gemini ha già reindirizzato a /app -> chat non accessibile o eliminata
                confirmedUnavailableChats.add(probe.id);
                verifiedAccessibleChats.delete(probe.id);
                saveSessionSet(UNAVAILABLE_CHATS_SESSION_KEY, confirmedUnavailableChats);
                saveSessionSet(VERIFIED_CHATS_SESSION_KEY, verifiedAccessibleChats);
                sessionStorage.removeItem(NAV_PROBE_SESSION_KEY);
                updateFolderChatAvailabilityUI();
            }
        } catch {
            // Ignora
        }
    }

    function getChatAvailabilityStatus(chatId) {
        if (!chatId) return 'ok';
        if (nativeChatMap.has(chatId)) {
            if (confirmedUnavailableChats.has(chatId)) {
                confirmedUnavailableChats.delete(chatId);
                saveSessionSet(UNAVAILABLE_CHATS_SESSION_KEY, confirmedUnavailableChats);
            }
            return 'ok';
        }
        if (confirmedUnavailableChats.has(chatId)) {
            return 'confirmed_unavailable';
        }
        if (chatId === activeChatId || verifiedAccessibleChats.has(chatId)) {
            return 'ok';
        }
        if (!sidebarChatsReady) {
            return 'ok';
        }
        return 'not_in_list';
    }

    function applyChatAvailabilityToRow(rowEl, chat) {
        const status = getChatAvailabilityStatus(chat.id);
        const isUnavailable = status !== 'ok';
        rowEl.classList.toggle('gmo-chat-unavailable', isUnavailable);
        const warnEl = rowEl.querySelector('.gmo-folder-chat-warn');
        if (status === 'confirmed_unavailable') {
            const msg = t('chatUnavailableConfirmed');
            if (warnEl) warnEl.title = msg;
            rowEl.title = `${chat.title} — ${msg}`;
        } else if (status === 'not_in_list') {
            const msg = t('chatUnavailableNotInList');
            if (warnEl) warnEl.title = msg;
            rowEl.title = `${chat.title} — ${msg}`;
        } else {
            if (warnEl) warnEl.title = '';
            rowEl.title = chat.title;
        }
    }

    function updateFolderChatAvailabilityUI() {
        if (!foldersBodyEl) return;
        const rows = foldersBodyEl.querySelectorAll('.gmo-folder-chat-item');
        for (const row of rows) {
            const chatId = row.dataset.chatId;
            if (!chatId) continue;
            const title = row.dataset.chatTitle || t('chatFallback');
            applyChatAvailabilityToRow(row, { id: chatId, title });
        }
    }

    function loadFolderState() {
        try {
            const accountKey = getFoldersStorageKey();
            let raw = localStorage.getItem(accountKey);
            // One-time migration from legacy storage keys (gm_gemini_folders_v1:<email> / gm_gemini_folders_v1)
            if (!raw) {
                const legacyAccountKey = currentAccountEmail
                    ? `${LEGACY_FOLDERS_STORAGE_KEY}:${currentAccountEmail}`
                    : LEGACY_FOLDERS_STORAGE_KEY;
                const legacyAcct = localStorage.getItem(legacyAccountKey);
                if (legacyAcct) {
                    raw = legacyAcct;
                    localStorage.setItem(accountKey, legacyAcct);
                    localStorage.removeItem(legacyAccountKey);
                } else if (currentAccountEmail) {
                    const legacyGlobal = localStorage.getItem(LEGACY_FOLDERS_STORAGE_KEY);
                    if (legacyGlobal) {
                        raw = legacyGlobal;
                        localStorage.setItem(accountKey, legacyGlobal);
                        localStorage.removeItem(LEGACY_FOLDERS_STORAGE_KEY);
                    }
                }
            }
            if (!raw) return { version: 1, updatedAt: 0, sectionOpen: true, folders: [], trash: [] };
            return normalizeFolderState(JSON.parse(raw));
        } catch {
            return { version: 1, updatedAt: 0, sectionOpen: true, folders: [], trash: [] };
        }
    }

    function getActiveFolders() {
        return folderState.folders.filter(f => !f.archived);
    }

    function getArchivedFolders() {
        return folderState.folders.filter(f => f.archived);
    }

    function rebuildChatIndex() {
        trashedChatIds = new Set((folderState.trash || []).map(t => t.id));
        chatToFoldersMap = new Map();
        for (const folder of folderState.folders) {
            if (folder.archived) continue;
            for (const chat of folder.chats) {
                if (trashedChatIds.has(chat.id)) continue;
                let list = chatToFoldersMap.get(chat.id);
                if (!list) {
                    list = [];
                    chatToFoldersMap.set(chat.id, list);
                }
                list.push(folder);
            }
        }
        updateTrashNavBadge();
    }

    function persistLocalFolderState() {
        rebuildChatIndex();
        try {
            const payload = JSON.stringify(folderState);
            localStorage.setItem(getFoldersStorageKey(), payload);
        } catch {
            // Ignora errori quota localStorage
        }
    }

    function saveFolderState(options = {}) {
        const { pushCloud = true, touchTimestamp = true } = options;
        if (touchTimestamp) {
            folderState.updatedAt = Date.now();
        }
        persistLocalFolderState();
        if (pushCloud) {
            scheduleCloudPush();
        }
    }

    let currentSyncState = 'idle'; // 'synced' | 'paused' | 'error' | 'idle'
    let currentSyncDetail = t('syncChecking');
    let currentSyncReason = '';
    let syncDotBtnEl = null;
    let syncDotEl = null;
    let syncPopoverEl = null;
    let syncPopoverError = '';

    function setSyncState(state, detailText, reason = '') {
        currentSyncState = state || 'idle';
        currentSyncDetail = detailText || '';
        currentSyncReason = reason || '';
        if (currentSyncState === 'synced') {
            syncPopoverError = '';
        }
        if (syncDotEl) {
            syncDotEl.className = `gmo-sync-dot gmo-sync-${currentSyncState}`;
        }
        if (syncDotBtnEl) {
            syncDotBtnEl.setAttribute('aria-label', currentSyncDetail || t('syncStateLabel'));
        }
        if (syncPopoverEl && syncPopoverEl.classList.contains('gmo-open')) {
            renderSyncPopover();
        }
    }

    function serializeStateObjectForCloud() {
        return {
            version: 1,
            updatedAt: folderState.updatedAt || Date.now(),
            sectionOpen: folderState.sectionOpen !== false,
            folders: folderState.folders.map(f => ({
                id: f.id,
                name: f.name,
                color: f.color,
                collapsed: Boolean(f.collapsed),
                archived: Boolean(f.archived),
                chats: f.chats.map(c => ({
                    id: c.id,
                    title: c.title
                }))
            })),
            trash: (folderState.trash || []).map(t => ({
                id: t.id,
                title: t.title,
                trashedAt: t.trashedAt
            }))
        };
    }

    async function pushToCloud() {
        if (extensionContextInvalidated) return;
        const email = currentAccountEmail || detectAccountEmail();
        if (!email) {
            setSyncState('idle', t('syncAccountNotDetected'));
            return;
        }
        currentAccountEmail = email;

        try {
            const res = await sendBgMessage({
                type: 'SYNC_PUSH',
                accountEmail: email,
                payload: serializeStateObjectForCloud()
            });
            if (res.contextInvalidated) return;
            if (res.unauthenticated) {
                const msg = res.reason === 'token_expired'
                    ? t('syncSessionExpired', { email })
                    : t('syncPausedStatus', { email });
                setSyncState('paused', msg, res.reason || 'account_not_logged_in');
                return;
            }
            if (!res.ok) throw new Error(res.error || t('syncError'));
            setSyncState('synced', t('syncActiveStatus', { email }));
        } catch (err) {
            console.warn('[GeminEye] PUT error:', err);
            setSyncState('error', t('syncSaveError', { email }));
        }
    }

    function scheduleCloudPush() {
        clearTimeout(cloudPushTimer);
        cloudPushTimer = setTimeout(() => {
            cloudPushTimer = null;
            pushToCloud();
        }, SYNC_DEBOUNCE_MS);
    }

    async function pullFromCloud(force = false) {
        if (extensionContextInvalidated) return;
        const email = currentAccountEmail || detectAccountEmail();
        if (!email) {
            setSyncState('idle', t('syncAccountNotDetected'));
            return;
        }
        currentAccountEmail = email;

        const now = Date.now();
        if (!force && (cloudSyncInFlight || (now - lastCloudPullAt < SYNC_PULL_COOLDOWN_MS))) {
            return;
        }
        if (cloudPushTimer) return;

        cloudSyncInFlight = true;
        lastCloudPullAt = now;

        try {
            const res = await sendBgMessage({
                type: 'SYNC_PULL',
                accountEmail: email
            });
            if (res.contextInvalidated) return;
            if (res.unauthenticated) {
                const msg = res.reason === 'token_expired'
                    ? t('syncSessionExpired', { email })
                    : t('syncPausedStatus', { email });
                setSyncState('paused', msg, res.reason || 'account_not_logged_in');
                return;
            }
            if (!res.ok) throw new Error(res.error || t('syncError'));

            const remote = normalizeFolderState(res.data || {});
            const remoteIsUninitialized = remote.updatedAt === 0 && remote.folders.length === 0 && remote.trash.length === 0;
            const localHasData = folderState.folders.length > 0 || folderState.trash.length > 0;
            const label = (res.user && res.user.email) ? res.user.email : email;

            if (remoteIsUninitialized && localHasData) {
                if (!folderState.updatedAt) folderState.updatedAt = Date.now();
                persistLocalFolderState();
                await pushToCloud();
            } else if (remote.updatedAt > folderState.updatedAt || (!localHasData && (remote.folders.length > 0 || remote.trash.length > 0))) {
                folderState = remote;
                persistLocalFolderState();
                renderFolders();
                refreshAllNativeDots();
                applyTrashedNativeVisibility();
                if (archiveBackdropEl && archiveBackdropEl.classList.contains('gmo-open')) {
                    renderArchivePanel();
                }
                if (trashBackdropEl && trashBackdropEl.classList.contains('gmo-open')) {
                    renderTrashPanel();
                }
                setSyncState('synced', t('syncActiveStatus', { email: label }));
            } else if (folderState.updatedAt > remote.updatedAt && localHasData) {
                await pushToCloud();
            } else {
                setSyncState('synced', t('syncActiveStatus', { email: label }));
            }

            cloudInitialSynced = true;
        } catch (err) {
            console.warn('[GeminEye] GET error:', err);
            setSyncState('error', t('syncOfflineError', { email }));
        } finally {
            cloudSyncInFlight = false;
        }
    }

    /* =========================================================================
       SIDEBAR DESTRA: COSTRUZIONE UI & SINCRONIZZAZIONE OTTIMIZZATA
       ========================================================================= */

    function createSideNavIcon() {
        const nativeIcon = document.querySelector(
            'mat-icon[data-mat-icon-name="side_nav"], mat-icon[fonticon="side_nav"]'
        );

        let icon;
        if (nativeIcon) {
            icon = nativeIcon.cloneNode(false);
            iconSyncedWithNative = true;
        } else {
            icon = document.createElement('mat-icon');
            icon.setAttribute('role', 'img');
            icon.className = 'mat-icon notranslate lm-icon-m mat-icon-rtl-mirror mat-icon-no-color ng-star-inserted lumi-symbols mat-ligature-font';
            icon.setAttribute('aria-hidden', 'true');
            icon.setAttribute('data-mat-icon-type', 'font');
            icon.setAttribute('data-mat-icon-name', 'side_nav');
            icon.setAttribute('data-mat-icon-namespace', 'lumi-symbols');
            icon.setAttribute('fonticon', 'side_nav');
        }

        requestAnimationFrame(() => {
            const beforeContent = getComputedStyle(icon, '::before').content;
            if (!beforeContent || beforeContent === 'none' || beforeContent === '""') {
                icon.classList.add('gmo-manual-before');
                if (nativeIcon) {
                    icon.style.fontFamily = getComputedStyle(nativeIcon).fontFamily;
                }
            }
        });

        return icon;
    }

    const mobileViewportMq = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT_PX}px)`);

    function isMobileViewport() {
        return mobileViewportMq.matches;
    }

    function ensureNativeIcon() {
        if (iconSyncedWithNative || !toggleBtn) return;
        const nativeIcon = document.querySelector(
            'mat-icon[data-mat-icon-name="side_nav"], mat-icon[fonticon="side_nav"]'
        );
        if (nativeIcon) {
            toggleBtn.replaceChildren(createSideNavIcon());
            if (mobileOpenBtn) {
                mobileOpenBtn.replaceChildren(createSideNavIcon());
            }
        }
    }

    let mobileInputHeightObserver = null;
    let observedInputContainer = null;
    let lastMobileStickyBottom = -1;

    function syncMobileInputHeight() {
        if (!isMobileViewport()) return;
        const inp = document.querySelector('input-container');
        if (!inp) return;
        const update = () => {
            if (!isMobileViewport()) return;
            const iRect = inp.getBoundingClientRect();
            if (iRect.height <= 0) return;
            const scroller = document.querySelector('infinite-scroller.chat-history');
            const fab = document.querySelector('.back-to-bottom-fab');
            let fabGapAboveInput = 8;
            if (fab) {
                const fCS = getComputedStyle(fab);
                const fTop = parseFloat(fCS.top);
                const fH = parseFloat(fCS.height) || 40;
                if (Number.isFinite(fTop) && fTop < 0) {
                    fabGapAboveInput = Math.max(0, -fTop - fH);
                }
            }
            const targetBottomY = iRect.top - fabGapAboveInput;
            let stickyBottom;
            if (scroller) {
                const sRect = scroller.getBoundingClientRect();
                const sPadBottom = parseFloat(getComputedStyle(scroller).paddingBottom) || 0;
                stickyBottom = Math.round((sRect.bottom - sPadBottom) - targetBottomY);
            } else {
                stickyBottom = Math.round(iRect.height + fabGapAboveInput - 20);
            }
            const nextVal = Math.max(8, stickyBottom);
            if (nextVal !== lastMobileStickyBottom) {
                lastMobileStickyBottom = nextVal;
                document.documentElement.style.setProperty('--gmo-mobile-sticky-bottom', `${nextVal}px`);
            }
        };
        if (observedInputContainer !== inp) {
            if (mobileInputHeightObserver) mobileInputHeightObserver.disconnect();
            observedInputContainer = inp;
            if (typeof ResizeObserver === 'function') {
                mobileInputHeightObserver = new ResizeObserver(update);
                mobileInputHeightObserver.observe(inp);
                const scroller = document.querySelector('infinite-scroller.chat-history');
                if (scroller) mobileInputHeightObserver.observe(scroller);
            }
            update();
        }
    }

    function ensureMobileOpenButton() {
        if (!isMobileViewport()) return;
        syncMobileInputHeight();
        if (!mobileOpenBtn) {
            mobileOpenBtn = document.createElement('button');
            mobileOpenBtn.id = 'gmo-mobile-open-btn';
            mobileOpenBtn.type = 'button';
            mobileOpenBtn.title = t('messageIndex');
            mobileOpenBtn.setAttribute('aria-label', t('openMessageIndex'));
            mobileOpenBtn.appendChild(createSideNavIcon());
            mobileOpenBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                document.body.classList.remove('gmo-collapsed');
            });
        }

        // Su mobile lo aggancia nella barra in alto a destra accanto a 'Nuova chat'
        const rightSection = document.querySelector('.right-section');
        if (rightSection) {
            const btnsContainer = rightSection.querySelector('.buttons-container:last-of-type') || rightSection;
            mobileOpenBtn.classList.remove('gmo-mobile-btn-fallback');
            if (mobileOpenBtn.parentElement !== btnsContainer) {
                btnsContainer.prepend(mobileOpenBtn);
            }
        } else if (!mobileOpenBtn.isConnected) {
            mobileOpenBtn.classList.add('gmo-mobile-btn-fallback');
            document.body.appendChild(mobileOpenBtn);
        }
    }

    function findLeftSidenavMenuButton() {
        const direct = document.querySelector(
            'button[data-test-id="side-nav-menu-button"], ' +
            '.side-nav-menu-button button, ' +
            'button[aria-label="Menu principale"], ' +
            'button[aria-label="Main menu"]'
        );
        if (direct) return direct;

        const icons = document.querySelectorAll('mat-icon[fonticon="menu"], mat-icon[data-mat-icon-name="menu"]');
        for (const icon of icons) {
            const btn = icon.closest('button');
            if (!btn) continue;
            const r = btn.getBoundingClientRect();
            if (r.width > 0 && r.left < 120 && r.top < 100) return btn;
        }
        return null;
    }

    let bypassVirtualLeftClick = false;
    let leftPrewarmTimer = null;
    let lastUserTypingAt = 0;

    function isLeftVirtualHydrated() {
        if (!isMobileViewport()) return false;
        const ms = document.querySelector('mat-sidenav');
        return Boolean(
            ms &&
            ms.classList.contains('mat-drawer-opened') &&
            document.body.classList.contains('gmo-left-virtual')
        );
    }

    function syncMainContentAriaHidden(leftIsVisuallyOpen) {
        const bsc = document.querySelector('bard-sidenav-content');
        if (!bsc) return;
        if (leftIsVisuallyOpen) {
            bsc.setAttribute('aria-hidden', 'true');
        } else {
            bsc.removeAttribute('aria-hidden');
        }
    }

    function isLeftSidenavOpen() {
        if (isLeftVirtualHydrated()) {
            return document.body.classList.contains('gmo-left-virtual-open');
        }
        const ms = document.querySelector('mat-sidenav');
        if (ms) {
            return ms.classList.contains('mat-drawer-opened');
        }
        const container = document.querySelector('.sidenav-with-history-container');
        if (container) {
            if (container.classList.contains('collapsed')) return false;
            if (container.classList.contains('expanded')) return true;
        }
        const nav = document.querySelector('bard-sidenav, side-navigation-content');
        if (nav) {
            const cs = getComputedStyle(nav);
            if (cs.display === 'none' || cs.visibility === 'hidden') return false;
            const r = nav.getBoundingClientRect();
            return r.width > 80 && r.right > 80;
        }
        return false;
    }

    function clickNativeMenuButtonBypassingVirtual() {
        const menuBtn = findLeftSidenavMenuButton();
        if (!menuBtn) return false;
        bypassVirtualLeftClick = true;
        try {
            menuBtn.click();
        } finally {
            bypassVirtualLeftClick = false;
        }
        return true;
    }

    function setLeftSidenavOpen(wantOpen) {
        if (isLeftVirtualHydrated()) {
            document.body.classList.toggle('gmo-left-virtual-open', Boolean(wantOpen));
            syncMainContentAriaHidden(Boolean(wantOpen));
            return;
        }

        if (isMobileViewport() && wantOpen) {
            const ms = document.querySelector('mat-sidenav');
            if (ms && !ms.classList.contains('mat-drawer-opened')) {
                document.body.classList.add('gmo-left-virtual', 'gmo-left-virtual-open');
                clickNativeMenuButtonBypassingVirtual();
                syncMainContentAriaHidden(true);
                return;
            }
        }

        if (isLeftSidenavOpen() === wantOpen) return;

        if (!wantOpen) {
            const backdrop = document.querySelector('.mat-drawer-backdrop.mat-drawer-shown, .sidenav-backdrop');
            if (backdrop && backdrop.getBoundingClientRect().width > 0) {
                bypassVirtualLeftClick = true;
                try {
                    backdrop.click();
                } finally {
                    bypassVirtualLeftClick = false;
                }
                if (!isLeftSidenavOpen()) return;
            }
        }

        clickNativeMenuButtonBypassingVirtual();
    }

    function warmLeftSidenavOffscreen(attempt = 0) {
        if (!isMobileViewport()) return;
        const ms = document.querySelector('mat-sidenav');
        if (!ms) {
            if (attempt < 12) scheduleLeftSidenavPrewarm(500, attempt + 1);
            return;
        }
        if (ms.classList.contains('mat-drawer-opened')) {
            document.body.classList.add('gmo-left-virtual');
            if (!document.body.classList.contains('gmo-left-virtual-open')) {
                syncMainContentAriaHidden(false);
                triggerLeftSidebarScrollRestore();
            }
            return;
        }
        // Rimanda solo se l'utente sta davvero scrivendo ora (ignora l'auto-focus iniziale di Gemini su rich-textarea)
        if (Date.now() - lastUserTypingAt < 2500) {
            if (attempt < 12) scheduleLeftSidenavPrewarm(1000, attempt + 1);
            return;
        }
        if (document.querySelector('#gmo-folder-modal-backdrop.gmo-open, #gmo-archive-backdrop.gmo-open, #gmo-trash-backdrop.gmo-open')) {
            return;
        }

        document.body.classList.add('gmo-left-virtual');
        document.body.classList.remove('gmo-left-virtual-open');
        const prevActive = document.activeElement;
        const clicked = clickNativeMenuButtonBypassingVirtual();

        if (!clicked) {
            if (attempt < 12) scheduleLeftSidenavPrewarm(500, attempt + 1);
            return;
        }

        // Verifica che Angular abbia davvero idratato e aperto mat-sidenav (su SSR i primi click vengono ignorati finché Angular non è pronto)
        setTimeout(() => {
            if (!isMobileViewport()) return;
            if (!ms.classList.contains('mat-drawer-opened')) {
                if (attempt < 12) {
                    scheduleLeftSidenavPrewarm(500, attempt + 1);
                }
                return;
            }
            if (!document.body.classList.contains('gmo-left-virtual-open')) {
                const curFocus = document.activeElement;
                if (curFocus && curFocus.closest && curFocus.closest('mat-sidenav') && typeof curFocus.blur === 'function') {
                    curFocus.blur();
                    if (prevActive && prevActive !== document.body && prevActive.isConnected && !prevActive.closest('mat-sidenav') && typeof prevActive.focus === 'function') {
                        try { prevActive.focus({ preventScroll: true }); } catch { /* ignore */ }
                    }
                }
                syncMainContentAriaHidden(false);
                triggerLeftSidebarScrollRestore();
            }
        }, 250);
    }

    function scheduleLeftSidenavPrewarm(delayMs = 800, attempt = 0) {
        if (!isMobileViewport()) return;
        if (leftPrewarmTimer) clearTimeout(leftPrewarmTimer);
        leftPrewarmTimer = setTimeout(() => {
            leftPrewarmTimer = null;
            warmLeftSidenavOffscreen(attempt);
        }, delayMs);
    }

    function setupMobileVirtualLeftDrawer() {
        const markTyping = () => { lastUserTypingAt = Date.now(); };
        document.addEventListener('keydown', markTyping, { passive: true, capture: true });
        document.addEventListener('input', markTyping, { passive: true, capture: true });
        // Intercetta i click su hamburger, backdrop e X per aprire/chiudere istantaneamente via GPU senza smontare Angular
        document.addEventListener('click', (e) => {
            if (bypassVirtualLeftClick || !isMobileViewport()) return;
            const target = e.target && e.target.nodeType === 1 ? e.target : null;
            if (!target) return;

            if (isLeftVirtualHydrated()) {
                // 1. Click sul backdrop -> chiudi virtualmente
                if (target.closest('.mat-drawer-backdrop')) {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    setLeftSidenavOpen(false);
                    return;
                }

                // 2. Click sul pulsante hamburger in alto a sinistra -> toggle virtuale istantaneo
                const menuBtn = findLeftSidenavMenuButton();
                if (menuBtn && (target === menuBtn || menuBtn.contains(target))) {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    setLeftSidenavOpen(!document.body.classList.contains('gmo-left-virtual-open'));
                    return;
                }

                // 3. Click sul pulsante X dentro mat-sidenav -> chiudi virtualmente
                const ms = target.closest('mat-sidenav');
                if (ms) {
                    const closeBtn = target.closest(
                        'button[aria-label*="Chiudi barra" i], ' +
                        'button[aria-label*="Close side" i], ' +
                        'button[aria-label*="Chiudi menu" i], ' +
                        'button[aria-label*="Close menu" i]'
                    ) || (target.closest('button') && target.closest('button').querySelector('mat-icon[fonticon="close"], mat-icon[data-mat-icon-name="close"]')
                        ? target.closest('button')
                        : null);
                    if (closeBtn && !closeBtn.closest('#gmo-folders-section, #gmo-trash-nav-item, .gmo-folder-chat-remove')) {
                        e.preventDefault();
                        e.stopImmediatePropagation();
                        setLeftSidenavOpen(false);
                        return;
                    }

                    // 4. Click su una chat / Nuova chat / voce di navigazione -> chiudi subito il drawer virtuale e lascia navigare
                    if (target.closest('a[href], .gmo-folder-chat-item, #gmo-trash-nav-item, side-nav-action-button, [data-test-id="new-chat-button"]')) {
                        if (!target.closest('.gmo-folder-chat-remove, .gmo-folder-act-btn, .gmo-chat-quick-trash, [data-test-id="actions-menu-button"]')) {
                            setLeftSidenavOpen(false);
                        }
                    }
                }
            } else {
                // Prima apertura tramite hamburger prima del prewarm: abilita modalità virtuale
                const menuBtn = findLeftSidenavMenuButton();
                if (menuBtn && (target === menuBtn || menuBtn.contains(target))) {
                    document.body.classList.add('gmo-left-virtual', 'gmo-left-virtual-open');
                }
            }
        }, true);

        // Pulisci stato virtuale se si passa da viewport mobile a desktop
        window.addEventListener('resize', () => {
            if (!isMobileViewport()) {
                document.body.classList.remove('gmo-left-virtual', 'gmo-left-virtual-open');
            } else {
                scheduleLeftSidenavPrewarm(700);
            }
        });

        // Pre-idrata silenziosamente mat-sidenav off-screen poco dopo il caricamento su mobile
        scheduleLeftSidenavPrewarm(900);
    }

    let isMobileDrawerDragging = false;
    let pendingDragSidebarSync = false;
    let pendingDragChatSync = false;

    function setupMobileSwipeGestures() {
        let state = null;
        let suppressSwipeClickUntil = 0;
        let leftSnapCleanupTimer = null;
        let dragRafId = null;

        // Evita che uno swipe orizzontale sopra un'immagine o un link scateni un click utente involontario al rilascio
        // Controlla e.isTrusted così non blocca mai i click programmatici (.click()) usati per aprire/chiudere il drawer
        document.addEventListener('click', (e) => {
            if (e.isTrusted && Date.now() < suppressSwipeClickUntil) {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
            }
        }, true);

        function hasBlockingOverlayOpen() {
            if (document.querySelector(
                '#gmo-folder-modal-backdrop.gmo-open, ' +
                '#gmo-archive-backdrop.gmo-open, ' +
                '#gmo-trash-backdrop.gmo-open, ' +
                '#gmo-folder-menu.gmo-open, ' +
                '#gmo-chat-folder-picker.gmo-open'
            )) {
                return true;
            }
            const cdkPane = document.querySelector('.cdk-overlay-pane:not(:empty)');
            if (cdkPane && cdkPane.getBoundingClientRect().width > 0) return true;
            try {
                if (document.querySelector('.cdk-overlay-popover:popover-open')) return true;
            } catch {
                // ignore unsupported :popover-open
            }
            return false;
        }

        function isSwipeIgnoredTarget(target) {
            if (!target || target.nodeType !== 1) return false;
            return Boolean(target.closest('input, textarea, select, [contenteditable="true"], rich-textarea, input-container'));
        }

        function canScrollHorizontallyInDirection(target, dx) {
            let el = target && target.nodeType === 1 ? target : null;
            while (el && el !== document.body && el !== document.documentElement) {
                if (el.id === 'gmo-sidebar' || el.tagName === 'BARD-SIDENAV' || el.tagName === 'MAT-SIDENAV') break;
                if (el.scrollWidth > el.clientWidth + 2) {
                    const ovx = getComputedStyle(el).overflowX;
                    if (ovx === 'auto' || ovx === 'scroll') {
                        if (dx < 0 && el.scrollLeft < el.scrollWidth - el.clientWidth - 2) return true;
                        if (dx > 0 && el.scrollLeft > 2) return true;
                    }
                }
                el = el.parentElement;
            }
            return false;
        }

        function cancelScheduledDragRender() {
            if (dragRafId !== null) {
                cancelAnimationFrame(dragRafId);
                dragRafId = null;
            }
        }

        function clearRightDragInlineStyles() {
            if (sidebarEl) {
                sidebarEl.style.transition = '';
                sidebarEl.style.transform = '';
                sidebarEl.style.visibility = '';
            }
            if (mobileDrawerBackdropEl) {
                mobileDrawerBackdropEl.style.transition = '';
                mobileDrawerBackdropEl.style.opacity = '';
            }
        }

        function clearLeftDragInlineStyles(ms, bd) {
            if (ms) {
                ms.style.removeProperty('transition');
                ms.style.removeProperty('transform');
                ms.style.removeProperty('visibility');
                ms.style.removeProperty('pointer-events');
            }
            if (bd) {
                bd.style.removeProperty('transition');
                bd.style.removeProperty('opacity');
                bd.style.removeProperty('visibility');
                bd.style.removeProperty('pointer-events');
            }
        }

        function renderPendingDragFrame() {
            dragRafId = null;
            if (!state) return;

            const dx = state.lastX - state.startX;

            if ((state.mode === 'open-right' || state.mode === 'close-right') && sidebarEl) {
                const w = state.drawerWidth;
                let offsetPx;
                let progress;
                if (state.mode === 'open-right') {
                    const drag = Math.min(w, Math.max(0, -dx));
                    offsetPx = w - drag;
                    progress = drag / w;
                } else {
                    const drag = Math.min(w, Math.max(0, dx));
                    offsetPx = drag;
                    progress = 1 - drag / w;
                }

                sidebarEl.style.transition = 'none';
                sidebarEl.style.visibility = 'visible';
                sidebarEl.style.transform = `translate3d(${Math.round(offsetPx)}px, 0, 0)`;
                if (mobileDrawerBackdropEl) {
                    mobileDrawerBackdropEl.style.transition = 'none';
                    mobileDrawerBackdropEl.style.opacity = progress.toFixed(3);
                }
            } else if ((state.mode === 'open-left' || state.mode === 'close-left') && state.leftEl) {
                const ms = state.leftEl;
                const bd = state.leftBackdrop;
                const w = state.leftWidth;
                let offsetPx;
                let progress;
                if (state.mode === 'open-left') {
                    const drag = Math.min(w, Math.max(0, dx));
                    offsetPx = -(w - drag);
                    progress = drag / w;
                } else {
                    const drag = Math.min(w, Math.max(0, -dx));
                    offsetPx = -drag;
                    progress = 1 - drag / w;
                }

                ms.style.setProperty('transition', 'none', 'important');
                ms.style.setProperty('visibility', 'visible', 'important');
                ms.style.setProperty('transform', `translate3d(${Math.round(offsetPx)}px, 0, 0)`, 'important');
                if (bd) {
                    bd.style.setProperty('transition', 'none', 'important');
                    bd.style.setProperty('visibility', 'visible', 'important');
                    bd.style.setProperty('opacity', progress.toFixed(3), 'important');
                }
            }
        }

        function scheduleDragRender() {
            if (dragRafId === null) {
                dragRafId = requestAnimationFrame(renderPendingDragFrame);
            }
        }

        function endDragDeferral(delayMs = 0) {
            document.body.classList.remove('gmo-swipe-locking');
            const flush = () => {
                isMobileDrawerDragging = false;
                if (pendingDragSidebarSync) {
                    pendingDragSidebarSync = false;
                    scheduleSidebarSync(40);
                }
                if (pendingDragChatSync) {
                    pendingDragChatSync = false;
                    scheduleChatSync(60);
                }
            };
            if (delayMs > 0) {
                setTimeout(flush, delayMs);
            } else {
                flush();
            }
        }

        document.addEventListener('touchstart', (e) => {
            if (!isMobileViewport() || e.touches.length !== 1) {
                state = null;
                return;
            }
            if (hasBlockingOverlayOpen() || isSwipeIgnoredTarget(e.target)) {
                state = null;
                return;
            }
            const sel = window.getSelection && window.getSelection();
            if (sel && sel.toString().length > 0) {
                state = null;
                return;
            }

            if (leftSnapCleanupTimer) {
                clearTimeout(leftSnapCleanupTimer);
                leftSnapCleanupTimer = null;
            }
            cancelScheduledDragRender();

            const t = e.touches[0];
            const rightAvailable = document.body.classList.contains('gmo-visible');
            const rightOpen = rightAvailable && !document.body.classList.contains('gmo-collapsed');
            const leftOpen = isLeftSidenavOpen();
            const leftEl = document.querySelector('mat-sidenav');
            const leftBackdrop = document.querySelector('.mat-drawer-backdrop');
            const drawerWidth = (sidebarEl && sidebarEl.offsetWidth) || Math.min(304, Math.round(window.innerWidth * 0.84));
            const leftWidth = (leftEl && leftEl.offsetWidth) || 320;

            state = {
                startX: t.clientX,
                startY: t.clientY,
                lastX: t.clientX,
                startTime: Date.now(),
                target: e.target,
                rightAvailable,
                rightOpen,
                leftOpen,
                leftEl,
                leftBackdrop,
                drawerWidth,
                leftWidth,
                mode: null,
                draggingRight: false,
                draggingLeft: false,
                leftOpenedForDrag: false
            };
        }, { passive: true });

        document.addEventListener('touchmove', (e) => {
            if (!state) return;
            if (e.touches.length !== 1) {
                cancelScheduledDragRender();
                if (state.draggingRight) clearRightDragInlineStyles();
                if (state.draggingLeft) {
                    clearLeftDragInlineStyles(state.leftEl, state.leftBackdrop);
                    if (state.leftOpenedForDrag) setLeftSidenavOpen(false);
                }
                endDragDeferral(0);
                state = null;
                return;
            }

            const t = e.touches[0];
            const dx = t.clientX - state.startX;
            const dy = t.clientY - state.startY;
            state.lastX = t.clientX;

            if (state.mode === 'vertical') return;

            if (!state.mode) {
                if (Math.hypot(dx, dy) < 8) return;
                if (Math.abs(dx) <= Math.abs(dy) * 1.35) {
                    state.mode = 'vertical';
                    return;
                }
                if (canScrollHorizontallyInDirection(state.target, dx)) {
                    state.mode = 'vertical';
                    return;
                }

                if (state.rightOpen) {
                    state.mode = dx > 0 ? 'close-right' : 'vertical';
                } else if (state.leftOpen) {
                    state.mode = dx < 0 ? 'close-left' : 'vertical';
                } else if (dx > 0) {
                    state.mode = 'open-left';
                } else if (dx < 0 && state.rightAvailable) {
                    state.mode = 'open-right';
                } else {
                    state.mode = 'vertical';
                }

                if (state.mode === 'vertical') return;

                isMobileDrawerDragging = true;
                document.body.classList.add('gmo-swipe-locking');

                // Se il drawer sinistro è già idratato in modalità virtuale, ZERO chiamate Angular (60/120fps puri su GPU!)
                // Solo se non era ancora idratato, attiva Angular una volta off-screen
                if (state.mode === 'open-left' && state.leftEl) {
                    const ms = state.leftEl;
                    const bd = state.leftBackdrop;
                    const w = state.leftWidth;
                    ms.style.setProperty('transition', 'none', 'important');
                    ms.style.setProperty('visibility', 'visible', 'important');
                    ms.style.setProperty('transform', `translate3d(-${w}px, 0, 0)`, 'important');
                    if (bd) {
                        bd.style.setProperty('transition', 'none', 'important');
                        bd.style.setProperty('visibility', 'visible', 'important');
                        bd.style.setProperty('opacity', '0', 'important');
                    }
                    if (!isLeftVirtualHydrated()) {
                        document.body.classList.add('gmo-left-virtual');
                        clickNativeMenuButtonBypassingVirtual();
                        triggerLeftSidebarScrollRestore();
                        if (!state.leftBackdrop) {
                            state.leftBackdrop = document.querySelector('.mat-drawer-backdrop');
                        }
                        state.leftOpenedForDrag = true;
                    }
                }
            }

            // Blocca lo scorrimento verticale del documento/chat finché lo swipe orizzontale è attivo
            if (e.cancelable) {
                e.preventDefault();
            }

            if ((state.mode === 'open-right' || state.mode === 'close-right') && sidebarEl) {
                state.draggingRight = true;
                scheduleDragRender();
            } else if ((state.mode === 'open-left' || state.mode === 'close-left') && state.leftEl) {
                state.draggingLeft = true;
                scheduleDragRender();
            }
        }, { passive: false });

        const finishSwipe = (isCancel) => {
            cancelScheduledDragRender();
            if (!state) return;
            const cur = state;
            state = null;

            const dx = cur.lastX - cur.startX;
            const dt = Math.max(1, Date.now() - cur.startTime);
            const velocity = Math.abs(dx) / dt;
            const activeW = (cur.mode === 'open-left' || cur.mode === 'close-left') ? cur.leftWidth : cur.drawerWidth;
            const threshold = Math.min(104, activeW * 0.33);
            const triggered = !isCancel && (Math.abs(dx) >= threshold || (Math.abs(dx) >= 48 && velocity >= 0.45));

            if (cur.draggingRight || cur.draggingLeft) {
                suppressSwipeClickUntil = Date.now() + 350;
            }

            if (cur.draggingRight) {
                if (sidebarEl) sidebarEl.style.transition = '';
                if (mobileDrawerBackdropEl) mobileDrawerBackdropEl.style.transition = '';
                if (sidebarEl) void sidebarEl.offsetWidth;
                clearRightDragInlineStyles();

                if (cur.mode === 'open-right' && triggered && dx < 0) {
                    document.body.classList.remove('gmo-collapsed');
                } else if (cur.mode === 'close-right' && triggered && dx > 0) {
                    document.body.classList.add('gmo-collapsed');
                }
                endDragDeferral(260);
                return;
            }

            if (cur.draggingLeft || cur.leftOpenedForDrag) {
                const ms = cur.leftEl;
                const bd = cur.leftBackdrop;

                if (isLeftVirtualHydrated()) {
                    // Percorso veloce GPU-only: rimuove transition inline, forza commit del frame corrente, poi lascia scivolare la classe CSS
                    if (ms) ms.style.removeProperty('transition');
                    if (bd) bd.style.removeProperty('transition');
                    if (ms) void ms.offsetWidth;
                    clearLeftDragInlineStyles(ms, bd);

                    if (cur.mode === 'open-left') {
                        setLeftSidenavOpen(Boolean(triggered && dx > 0));
                    } else if (cur.mode === 'close-left') {
                        setLeftSidenavOpen(!(triggered && dx < 0));
                    }
                    endDragDeferral(260);
                    return;
                }

                const snapTransition = 'transform 0.24s cubic-bezier(0.2, 0, 0, 1)';
                if (ms) ms.style.setProperty('transition', snapTransition, 'important');
                if (bd) bd.style.setProperty('transition', 'opacity 0.22s cubic-bezier(0.2, 0, 0, 1)', 'important');
                if (ms) void ms.offsetWidth;
                if (ms) ms.style.removeProperty('transform');
                if (bd) bd.style.removeProperty('opacity');

                if (cur.mode === 'open-left') {
                    if (!(triggered && dx > 0)) {
                        setLeftSidenavOpen(false);
                    }
                } else if (cur.mode === 'close-left') {
                    if (triggered && dx < 0) {
                        setLeftSidenavOpen(false);
                    }
                }

                leftSnapCleanupTimer = setTimeout(() => {
                    leftSnapCleanupTimer = null;
                    clearLeftDragInlineStyles(ms, bd);
                }, 260);

                endDragDeferral(260);
                return;
            }

            endDragDeferral(0);

            // Fallback se mat-sidenav non era presente
            if (triggered) {
                if (cur.mode === 'open-left' && dx > 0) {
                    setLeftSidenavOpen(true);
                } else if (cur.mode === 'close-left' && dx < 0) {
                    setLeftSidenavOpen(false);
                }
            }
        };

        document.addEventListener('touchend', () => finishSwipe(false), { passive: true });
        document.addEventListener('touchcancel', () => finishSwipe(true), { passive: true });
    }

    function buildRightSidebarUI() {
        mobileDrawerBackdropEl = document.createElement('div');
        mobileDrawerBackdropEl.id = 'gmo-mobile-drawer-backdrop';
        mobileDrawerBackdropEl.addEventListener('click', () => {
            document.body.classList.add('gmo-collapsed');
        });
        document.body.appendChild(mobileDrawerBackdropEl);

        sidebarEl = document.createElement('aside');
        sidebarEl.id = 'gmo-sidebar';
        sidebarEl.dir = getUiDir();

        let savedOpen = localStorage.getItem(OUTLINE_STORAGE_KEY);
        if (savedOpen === null) {
            const legacyOpen = localStorage.getItem(LEGACY_OUTLINE_STORAGE_KEY);
            if (legacyOpen !== null) {
                savedOpen = legacyOpen;
                try {
                    localStorage.setItem(OUTLINE_STORAGE_KEY, legacyOpen);
                    localStorage.removeItem(LEGACY_OUTLINE_STORAGE_KEY);
                } catch {
                    // ignore
                }
            }
        }
        if (isMobileViewport() || savedOpen === 'false') {
            document.body.classList.add('gmo-collapsed');
        }

        const header = document.createElement('div');
        header.id = 'gmo-header';

        toggleBtn = document.createElement('button');
        toggleBtn.id = 'gmo-toggle';
        toggleBtn.type = 'button';
        toggleBtn.title = t('toggleMessageIndex');
        toggleBtn.appendChild(createSideNavIcon());
        toggleBtn.addEventListener('click', () => {
            const collapsed = document.body.classList.toggle('gmo-collapsed');
            if (!isMobileViewport()) {
                localStorage.setItem(OUTLINE_STORAGE_KEY, String(!collapsed));
            }
        });

        const title = document.createElement('span');
        title.id = 'gmo-title';
        title.textContent = t('messagesInChat');

        countEl = document.createElement('span');
        countEl.id = 'gmo-count';
        countEl.textContent = '0';

        header.appendChild(toggleBtn);
        header.appendChild(title);
        header.appendChild(countEl);

        listEl = document.createElement('div');
        listEl.id = 'gmo-list';

        const footer = document.createElement('div');
        footer.id = 'gmo-footer';

        toggleAllRespBtn = document.createElement('button');
        toggleAllRespBtn.id = 'gmo-toggle-all-resp';
        toggleAllRespBtn.className = 'gmo-footer-btn';
        toggleAllRespBtn.type = 'button';
        toggleAllRespBtn.textContent = t('expandResponses');
        toggleAllRespBtn.addEventListener('click', handleToggleAllResponses);

        loadMoreBtn = document.createElement('button');
        loadMoreBtn.id = 'gmo-load-more';
        loadMoreBtn.className = 'gmo-footer-btn';
        loadMoreBtn.type = 'button';
        loadMoreBtn.textContent = t('loadMore');
        loadMoreBtn.title = t('loadMoreTitle');
        loadMoreBtn.addEventListener('click', handleLoadMore);

        footer.appendChild(toggleAllRespBtn);
        footer.appendChild(loadMoreBtn);

        sidebarEl.appendChild(header);
        sidebarEl.appendChild(listEl);
        sidebarEl.appendChild(footer);

        document.body.appendChild(sidebarEl);
    }

    function resetChatState() {
        isLoadingMore = false;
        reachedChatStart = false;
        initialBatchSettled = false;
        clearTimeout(initialBatchTimer);
        initialBatchTimer = null;
        autoKeptSingleResponse = null;
        activeEntryBtn = null;
        if (loadMoreBtn) {
            loadMoreBtn.disabled = false;
            loadMoreBtn.textContent = t('loadMore');
        }
    }

    function getChatSearchRoot() {
        return document.querySelector('chat-window, infinite-scroller.chat-history, [data-test-id="chat-history-container"], main') || document;
    }

    function queryUserNodes(root = getChatSearchRoot()) {
        for (const sel of USER_QUERY_SELECTORS) {
            const found = root.querySelectorAll(sel);
            if (found.length > 0) return Array.from(found);
        }
        return [];
    }

    function queryResponseNodes(root = getChatSearchRoot()) {
        for (const sel of MODEL_RESPONSE_SELECTORS) {
            const found = root.querySelectorAll(sel);
            if (found.length > 0) return Array.from(found);
        }
        return [];
    }

    function isActivelyStreaming() {
        const scope = document.querySelector('input-container, .input-area-container') || document;
        const stopEls = scope.querySelectorAll(STREAMING_STOP_SELECTOR);
        if (stopEls.length === 0) return false;
        for (const el of stopEls) {
            if (typeof el.checkVisibility === 'function') {
                if (el.checkVisibility()) return true;
            } else if (el.getClientRects().length > 0) {
                return true;
            }
        }
        return false;
    }

    function isResponseThinkingOrStreaming(el, isLast, streamingNow) {
        if (isLast && streamingNow) return true;

        const hasActions = Boolean(
            el.querySelector('message-actions, .response-footer, [data-test-id="copy-button"]')
        );
        if (!hasActions) {
            const content = el.querySelector('message-content');
            const hasVisibleOutput = Boolean(
                content && (
                    content.textContent.trim() ||
                    content.querySelector('img, canvas, svg, table')
                )
            );
            if (!hasVisibleOutput) return true;
        }

        return false;
    }

    function syncTableLayoutFlag(el) {
        const tables = el.getElementsByTagName('table');
        const hasTable = tables.length > 0;
        el.classList.toggle('gmo-has-table', hasTable);
        if (hasTable && !el.querySelector('table-block')) {
            for (let i = 0; i < tables.length; i++) {
                const parent = tables[i].parentElement;
                if (parent && parent !== el && !parent.classList.contains('gmo-table-wrap')) {
                    parent.classList.add('gmo-table-wrap');
                }
            }
        }
    }

    function setResponseCollapsed(el, collapsed, keepInView = false) {
        el.classList.toggle('gmo-resp-collapsed', collapsed);
        if (collapsed && keepInView) {
            const rect = el.getBoundingClientRect();
            if (rect.top < 64) {
                el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        }
        updateToggleAllButtonLabel();
    }

    function ensureResponseControls(el) {
        if (controlsReady.has(el)) return;
        controlsReady.add(el);
        el.classList.add('gmo-resp-managed');

        if (!el.querySelector(':scope > .gmo-resp-rail')) {
            const rail = document.createElement('div');
            rail.className = 'gmo-resp-rail';
            rail.setAttribute('role', 'button');
            rail.setAttribute('tabindex', '0');
            rail.setAttribute('aria-label', t('collapseResponse'));
            rail.title = t('collapseResponse');

            const badge = document.createElement('span');
            badge.className = 'gmo-resp-rail-badge';
            badge.appendChild(createSvg(ICON_PATHS.minus));
            const badgeLabel = document.createElement('span');
            badgeLabel.className = 'gmo-resp-rail-label';
            badgeLabel.textContent = t('collapseShort');
            badge.appendChild(badgeLabel);
            rail.appendChild(badge);

            const collapseAction = (e) => {
                e.stopPropagation();
                setResponseCollapsed(el, true, true);
            };

            rail.addEventListener('click', collapseAction);
            rail.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    collapseAction(e);
                }
            });

            el.prepend(rail);
        }

        if (!el.querySelector(':scope > .gmo-resp-expand-overlay')) {
            const overlay = document.createElement('div');
            overlay.className = 'gmo-resp-expand-overlay';
            overlay.title = t('clickToExpandResponse');

            const pill = document.createElement('span');
            pill.className = 'gmo-resp-expand-pill';
            const label = document.createElement('span');
            label.textContent = t('expandResponse');
            pill.appendChild(label);
            pill.appendChild(createSvg(ICON_PATHS.chevronDown, 'gmo-resp-chevron'));

            overlay.appendChild(pill);
            overlay.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                setResponseCollapsed(el, false);
            });

            el.appendChild(overlay);
        }
    }

    function updateToggleAllButtonLabel(responsesArg) {
        if (!toggleAllRespBtn) return;
        const responses = responsesArg || queryResponseNodes();
        if (responses.length === 0) {
            toggleAllRespBtn.disabled = true;
            return;
        }
        toggleAllRespBtn.disabled = false;
        const anyExpanded = responses.some(el => !el.classList.contains('gmo-resp-collapsed'));
        toggleAllRespBtn.textContent = anyExpanded ? t('collapseResponses') : t('expandResponses');
    }

    function handleToggleAllResponses() {
        const responses = queryResponseNodes();
        if (responses.length === 0) return;
        const anyExpanded = responses.some(el => !el.classList.contains('gmo-resp-collapsed'));
        for (const el of responses) {
            ensureResponseControls(el);
            el.classList.toggle('gmo-resp-collapsed', anyExpanded);
        }
        updateToggleAllButtonLabel(responses);
    }

    function syncResponses(root, userNodeCount) {
        const responses = queryResponseNodes(root);
        if (responses.length === 0) {
            updateToggleAllButtonLabel(responses);
            return;
        }

        if (!initialBatchSettled && !initialBatchTimer) {
            initialBatchTimer = setTimeout(() => {
                initialBatchSettled = true;
            }, 1200);
        }

        const streamingNow = isActivelyStreaming();
        const isSingleTurnChat = responses.length === 1 && userNodeCount <= 1;

        if (!initialBatchSettled && responses.length > 1 && autoKeptSingleResponse) {
            autoKeptSingleResponse.classList.add('gmo-resp-collapsed');
            autoKeptSingleResponse = null;
        }

        let lastSeenIdx = -1;
        for (let i = responses.length - 1; i >= 0; i--) {
            if (seenResponses.has(responses[i])) {
                lastSeenIdx = i;
                break;
            }
        }

        const lastIdx = responses.length - 1;
        for (let idx = 0; idx < responses.length; idx++) {
            const el = responses[idx];
            ensureResponseControls(el);

            const isLast = idx === lastIdx;
            const alreadySettled = settledResponses.has(el);

            // Salta l'ispezione pesante sulle risposte già stabilizzate (anche l'ultima se lo streaming è finito)
            if (alreadySettled && (!isLast || !streamingNow)) {
                continue;
            }

            const pending = isResponseThinkingOrStreaming(el, isLast, streamingNow);
            el.classList.toggle('gmo-resp-pending', pending);

            if (!pending) {
                syncTableLayoutFlag(el);
                if (!isLast || !streamingNow) {
                    settledResponses.add(el);
                }
            } else {
                settledResponses.delete(el);
            }

            if (!seenResponses.has(el)) {
                seenResponses.add(el);

                const isPrependedHistory = lastSeenIdx !== -1 && idx < lastSeenIdx;
                const isNewlyAppendedReply = initialBatchSettled && lastSeenIdx !== -1 && idx > lastSeenIdx;

                const shouldCollapse =
                    !pending &&
                    (isPrependedHistory || (!isNewlyAppendedReply && !isSingleTurnChat));

                if (shouldCollapse) {
                    el.classList.add('gmo-resp-collapsed');
                } else if (!initialBatchSettled && isSingleTurnChat && !pending) {
                    autoKeptSingleResponse = el;
                }
            }
        }

        updateToggleAllButtonLabel(responses);
    }

    function extractPromptText(node) {
        const attachmentLabel = t('attachmentOrImage');
        const cached = promptTextCache.get(node);
        if (cached && cached !== attachmentLabel) {
            return cached;
        }

        let extracted = '';
        const lines = node.querySelectorAll('.query-text-line');
        if (lines.length > 0) {
            const parts = [];
            for (let i = 0; i < lines.length; i++) {
                const txt = lines[i].textContent.trim();
                if (txt) parts.push(txt);
            }
            extracted = parts.join(' ');
        }

        if (!extracted) {
            const queryText = node.querySelector('.query-text, [class*="query-text"]');
            if (queryText) {
                extracted = queryText.textContent.replace(/\s+/g, ' ').trim();
            }
        }

        if (!extracted) {
            const clone = node.cloneNode(true);
            clone.querySelectorAll('.cdk-visually-hidden, .sr-only, button, mat-icon').forEach(el => el.remove());
            extracted = clone.textContent.replace(/\s+/g, ' ').trim();
        }

        const result = extracted || attachmentLabel;
        promptTextCache.set(node, result);
        return result;
    }

    function findScrollContainer(sampleNode) {
        for (const sel of SCROLL_CONTAINER_SELECTORS) {
            const el = document.querySelector(sel);
            if (el && el.scrollHeight > el.clientHeight) return el;
        }

        let curr = sampleNode ? sampleNode.parentElement : null;
        while (curr && curr !== document.body) {
            const style = getComputedStyle(curr);
            const scrollableY = style.overflowY === 'auto' || style.overflowY === 'scroll';
            if (scrollableY && curr.scrollHeight > curr.clientHeight + 20) {
                return curr;
            }
            curr = curr.parentElement;
        }
        return document.scrollingElement || document.documentElement;
    }

    function setActiveButton(targetBtn) {
        if (activeEntryBtn === targetBtn) return;
        if (activeEntryBtn) activeEntryBtn.classList.remove('gmo-active');
        if (targetBtn) targetBtn.classList.add('gmo-active');
        activeEntryBtn = targetBtn || null;
    }

    function setupIntersectionObserver() {
        if (intersectionObserver) intersectionObserver.disconnect();

        intersectionObserver = new IntersectionObserver(
            (entries) => {
                if (Date.now() < suppressActiveSyncUntil) return;
                for (let i = 0; i < entries.length; i++) {
                    if (entries[i].isIntersecting) {
                        const match = entryByEl.get(entries[i].target);
                        if (match) {
                            setActiveButton(match.btn);
                            break;
                        }
                    }
                }
            },
            { threshold: 0.25 }
        );

        for (const entry of currentEntries) {
            intersectionObserver.observe(entry.el);
        }
    }

    function checkRouteChange() {
        if (location.pathname !== currentPath) {
            currentPath = location.pathname;
            activeChatId = extractChatIdFromPath(currentPath);
            if (activeChatId) {
                verifiedAccessibleChats.add(activeChatId);
                confirmedUnavailableChats.delete(activeChatId);
                saveSessionSet(VERIFIED_CHATS_SESSION_KEY, verifiedAccessibleChats);
                saveSessionSet(UNAVAILABLE_CHATS_SESSION_KEY, confirmedUnavailableChats);
            }
            resetChatState();
            updateActiveFolderChatHighlights();
            updateFolderChatAvailabilityUI();
            return true;
        }
        return false;
    }

    function syncMessages() {
        lastChatSyncAt = Date.now();
        ensureNativeIcon();
        ensureMobileOpenButton();
        checkRouteChange();

        const root = getChatSearchRoot();
        const nodes = queryUserNodes(root);

        if (nodes.length === 0) {
            if (document.body.classList.contains('gmo-visible')) {
                document.body.classList.remove('gmo-visible');
                currentEntries = [];
                entryByEl.clear();
                activeEntryBtn = null;
                listEl.replaceChildren();
                countEl.textContent = '0';
            }
            return;
        }

        document.body.classList.add('gmo-visible');

        // Percorso rapido: verifica identità dei nodi prima di estrarre il testo
        let sameNodes = nodes.length === currentEntries.length;
        if (sameNodes) {
            for (let i = 0; i < nodes.length; i++) {
                if (nodes[i] !== currentEntries[i].el) {
                    sameNodes = false;
                    break;
                }
            }
        }

        let needsRebuild = !sameNodes;
        let nextData = null;

        if (!sameNodes) {
            nextData = nodes.map(el => ({ el, text: extractPromptText(el) }));
        } else if (nodes.length > 0) {
            // Controlla solo l'ultimo prompt nel caso sia stato appena modificato o montato in ritardo
            const lastEntry = currentEntries[currentEntries.length - 1];
            if (lastEntry.text === t('attachmentOrImage')) {
                promptTextCache.delete(lastEntry.el);
                const fresh = extractPromptText(lastEntry.el);
                if (fresh !== lastEntry.text) {
                    lastEntry.text = fresh;
                    lastEntry.btn.textContent = fresh;
                    lastEntry.btn.title = fresh.length > 220 ? fresh.slice(0, 220) + '…' : fresh;
                }
            }
        }

        if (needsRebuild && nextData) {
            const activeEl = activeEntryBtn
                ? (currentEntries.find(e => e.btn === activeEntryBtn)?.el || null)
                : null;
            const prevScrollTop = listEl.scrollTop;

            const fragment = document.createDocumentFragment();
            const rebuiltEntries = [];
            const nextMap = new Map();
            let nextActiveBtn = null;

            for (const item of nextData) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'gmo-item';
                btn.textContent = item.text;
                btn.title = item.text.length > 220 ? item.text.slice(0, 220) + '…' : item.text;

                if (item.el === activeEl) {
                    btn.classList.add('gmo-active');
                    nextActiveBtn = btn;
                }

                btn.addEventListener('click', () => {
                    suppressActiveSyncUntil = Date.now() + 700;
                    setActiveButton(btn);
                    if (isMobileViewport()) {
                        document.body.classList.add('gmo-collapsed');
                    }
                    item.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    item.el.classList.remove('gmo-target-highlight');
                    void item.el.offsetWidth;
                    item.el.classList.add('gmo-target-highlight');
                });

                const entry = { el: item.el, text: item.text, btn };
                fragment.appendChild(btn);
                rebuiltEntries.push(entry);
                nextMap.set(item.el, entry);
            }

            currentEntries = rebuiltEntries;
            entryByEl = nextMap;
            activeEntryBtn = nextActiveBtn;
            listEl.replaceChildren(fragment);
            listEl.scrollTop = prevScrollTop;
            countEl.textContent = String(currentEntries.length);

            setupIntersectionObserver();
        }

        syncResponses(root, nodes.length);
    }

    async function handleLoadMore() {
        if (isLoadingMore || reachedChatStart || currentEntries.length === 0) return;

        const container = findScrollContainer(currentEntries[0].el);
        if (!container) return;

        const startedPath = currentPath;
        isLoadingMore = true;
        loadMoreBtn.disabled = true;
        loadMoreBtn.textContent = t('loading');

        const initialCount = queryUserNodes().length;

        container.scrollTo({ top: 0, behavior: 'auto' });
        container.dispatchEvent(new Event('scroll', { bubbles: true }));

        let loaded = false;
        for (let attempt = 0; attempt < 17; attempt++) {
            await new Promise(r => setTimeout(r, 200));
            if (location.pathname !== startedPath) return;

            if (queryUserNodes().length > initialCount) {
                loaded = true;
                break;
            }

            if (container.scrollTop > 10) {
                container.scrollTop = 0;
            }
        }

        if (location.pathname !== startedPath) return;

        syncMessages();

        if (loaded) {
            listEl.scrollTo({ top: 0, behavior: 'smooth' });
            loadMoreBtn.textContent = t('loadMore');
            loadMoreBtn.disabled = false;
        } else {
            reachedChatStart = true;
            loadMoreBtn.textContent = t('chatStartReached');
            loadMoreBtn.disabled = true;
        }

        isLoadingMore = false;
    }

    /* =========================================================================
       SIDEBAR SINISTRA: RILEVAMENTO SEZIONI & CHAT NATIVE
       ========================================================================= */

    function findLeftSidebar() {
        for (const sel of LEFT_SIDEBAR_SELECTORS) {
            const el = document.querySelector(sel);
            if (el && el !== sidebarEl && !el.closest('#gmo-sidebar')) {
                return el;
            }
        }
        const conv = document.querySelector('conversations-list, [data-test-id="conversation"]');
        if (conv) {
            return conv.closest('bard-sidenav, side-navigation-content, mat-sidenav, nav, aside') || conv.parentElement;
        }
        return null;
    }

    function isInsideConversationItem(el) {
        return Boolean(
            el.closest('[data-test-id="conversation"], .conversation-items-container, #gmo-folders-section')
        );
    }

    function getCleanLabelText(el) {
        let text = '';
        for (const child of el.childNodes) {
            if (child.nodeType === 3) {
                text += child.nodeValue;
            } else if (child.nodeType === 1) {
                const tag = child.tagName;
                if (tag === 'MAT-ICON' || tag === 'SVG') continue;
                if (child.classList.contains('mat-icon') || child.classList.contains('cdk-visually-hidden')) continue;
                text += child.textContent;
            }
        }
        return text.replace(/\s+/g, ' ').trim();
    }

    function findSectionHeaderByLabel(sidebar, regex) {
        const candidates = sidebar.querySelectorAll('h1, h2, h3, h4, button, span, div, p, a');
        for (const el of candidates) {
            if (el.closest('#gmo-folders-section')) continue;
            if (isInsideConversationItem(el)) continue;
            if (el.childElementCount > 4) continue;
            const text = getCleanLabelText(el);
            if (!text || text.length > 24) continue;
            if (regex.test(text)) {
                return el;
            }
        }
        return null;
    }

    function findChatsAnchor(sidebar) {
        // Preferisce prima l'intestazione 'Tutte' / 'Chat' così Cartelle sta sempre SOPRA 'Tutte'
        const chatHeader = findSectionHeaderByLabel(sidebar, /^(tutte|all|chat|chats|recenti|recent)$/i);
        if (chatHeader) return chatHeader;

        const direct = sidebar.querySelector(
            'conversations-list, [data-test-id="all-conversations"], .conversations-container, .chat-history-list'
        );
        if (direct) return direct;

        const firstChat = sidebar.querySelector(NATIVE_CHAT_SELECTOR);
        if (firstChat && !firstChat.closest('#gmo-folders-section')) {
            return firstChat.parentElement || firstChat;
        }
        return null;
    }

    function findSiblingAncestors(nodeA, nodeB, boundary) {
        if (!nodeA || !nodeB || nodeA === nodeB) return null;

        const ancestorsA = [];
        let curr = nodeA;
        while (curr && curr !== boundary.parentElement) {
            ancestorsA.push(curr);
            if (curr === boundary) break;
            curr = curr.parentElement;
        }
        const setA = new Set(ancestorsA);

        curr = nodeB;
        let prevB = null;
        while (curr && curr !== boundary.parentElement) {
            if (setA.has(curr)) {
                // curr è il lowest common ancestor
                const idxA = ancestorsA.indexOf(curr);
                const childA = idxA > 0 ? ancestorsA[idxA - 1] : null;
                const childB = prevB;
                if (childA && childB && childA !== childB) {
                    return { parent: curr, nodeA: childA, nodeB: childB };
                }
                return null;
            }
            prevB = curr;
            if (curr === boundary) break;
            curr = curr.parentElement;
        }
        return null;
    }

    function ascendToSectionWrapper(el, boundary) {
        let curr = el;
        while (curr && curr.parentElement && curr.parentElement !== boundary) {
            const parent = curr.parentElement;
            if (parent.children.length > 2 && parent.scrollHeight > 120) {
                return curr;
            }
            curr = parent;
        }
        return curr;
    }

    function findFoldersInsertionPoint(sidebar) {
        // Selettori nativi esatti di Gemini: <expandable-section storagekey="notebooks" / "chats">
        const notebooksSec = sidebar.querySelector('expandable-section[storagekey="notebooks"]');
        const chatsSec = sidebar.querySelector(
            'expandable-section[storagekey="chats"], expandable-section[data-test-id="chats-expandable-section"]'
        );

        if (chatsSec && chatsSec.parentElement) {
            return {
                parent: chatsSec.parentElement,
                referenceNode: chatsSec,
                notebookSectionEl: notebooksSec,
                chatsSectionEl: chatsSec
            };
        }

        if (notebooksSec && notebooksSec.parentElement) {
            return {
                parent: notebooksSec.parentElement,
                referenceNode: notebooksSec.nextSibling,
                notebookSectionEl: notebooksSec,
                chatsSectionEl: null
            };
        }

        // Fallback testuale se Google cambia gli attributi storagekey
        const tutteHeader = findSectionHeaderByLabel(sidebar, /^(tutte|all|chat|chats|recenti|recent)$/i);
        const chatsAnchor = tutteHeader || findChatsAnchor(sidebar);
        const notebookHeader = findSectionHeaderByLabel(sidebar, /^notebooks?$/i);

        if (notebookHeader && chatsAnchor) {
            const pair = findSiblingAncestors(notebookHeader, chatsAnchor, sidebar);
            if (pair && pair.parent) {
                return {
                    parent: pair.parent,
                    referenceNode: pair.nodeB,
                    notebookSectionEl: pair.nodeA,
                    chatsSectionEl: pair.nodeB
                };
            }
        }

        if (chatsAnchor) {
            const wrapper = ascendToSectionWrapper(chatsAnchor, sidebar);
            if (wrapper && wrapper.parentElement) {
                return {
                    parent: wrapper.parentElement,
                    referenceNode: wrapper,
                    notebookSectionEl: null,
                    chatsSectionEl: wrapper
                };
            }
        }

        if (notebookHeader) {
            const wrapper = ascendToSectionWrapper(notebookHeader, sidebar);
            if (wrapper && wrapper.parentElement) {
                return {
                    parent: wrapper.parentElement,
                    referenceNode: wrapper.nextSibling,
                    notebookSectionEl: wrapper,
                    chatsSectionEl: null
                };
            }
        }

        return null;
    }

    function attachSidebarResizeWatcher(sidebar) {
        if (observedLeftSidebar === sidebar) return;
        observedLeftSidebar = sidebar;

        if (leftSidebarResizeObserver) {
            leftSidebarResizeObserver.disconnect();
        }

        const updateMiniState = (width) => {
            const isMini = width > 0 && width < 150;
            if (foldersSectionEl) {
                foldersSectionEl.classList.toggle('gmo-sidenav-mini', isMini);
            }
            if (trashNavItemEl) {
                trashNavItemEl.classList.toggle('gmo-sidenav-mini', isMini);
            }
        };

        if (typeof ResizeObserver === 'function') {
            leftSidebarResizeObserver = new ResizeObserver((entries) => {
                for (const entry of entries) {
                    updateMiniState(entry.contentRect.width);
                }
            });
            leftSidebarResizeObserver.observe(sidebar);
        }
        updateMiniState(sidebar.getBoundingClientRect().width);
    }

    let savedLeftSidebarScrollTop = 0;
    let isRestoringSidebarScroll = false;
    let sidebarOpenGuardUntil = 0;
    let userInteractedWithSidebar = false;
    let sidebarScrollRestoreTimers = [];
    let sidebarScrollRestoreRafs = [];
    let observedLeftSidebarScroller = null;
    let leftSidebarOpenStateObserver = null;
    let lastKnownLeftSidebarOpen = null;
    let lastKnownSwhExpanded = null;

    function cancelSidebarScrollRestore() {
        isRestoringSidebarScroll = false;
        while (sidebarScrollRestoreTimers.length) {
            clearTimeout(sidebarScrollRestoreTimers.pop());
        }
        while (sidebarScrollRestoreRafs.length) {
            cancelAnimationFrame(sidebarScrollRestoreRafs.pop());
        }
    }

    function getLeftSidebarScroller(sidebarArg) {
        const root = sidebarArg || document.querySelector('side-navigation-content') || findLeftSidebar();
        return root ? root.querySelector('infinite-scroller') : null;
    }

    function getSidenavHistoryContainer(sidebarArg) {
        const root = sidebarArg || document.querySelector('side-navigation-content') || document;
        return root.querySelector('.sidenav-with-history-container') ||
            (root.closest && root.closest('.sidenav-with-history-container')) ||
            document.querySelector('.sidenav-with-history-container');
    }

    function isSidebarFullyExpanded(sidebarArg) {
        if (isLeftVirtualHydrated() && !document.body.classList.contains('gmo-left-virtual-open')) {
            return false;
        }
        const ms = document.querySelector('mat-sidenav');
        if (ms && isMobileViewport() && !ms.classList.contains('mat-drawer-opened')) {
            return false;
        }
        const swh = getSidenavHistoryContainer(sidebarArg);
        if (swh) {
            if (swh.classList.contains('collapsed')) return false;
            if (swh.classList.contains('expanded')) return true;
        }
        const scroller = getLeftSidebarScroller(sidebarArg);
        return Boolean(scroller && scroller.clientHeight > 0);
    }

    function isSidebarDrawerOpen(sidebarArg) {
        const ms = document.querySelector('mat-sidenav');
        if (ms && isMobileViewport()) {
            return ms.classList.contains('mat-drawer-opened');
        }
        return isSidebarFullyExpanded(sidebarArg);
    }

    function patchSidebarScrollerResetBlocker(scroller) {
        if (!scroller || scroller.__gmoScrollToPatched) return;
        scroller.__gmoScrollToPatched = true;

        const targetObj = scroller.wrappedJSObject || scroller;
        const origScrollTo = typeof targetObj.scrollTo === 'function'
            ? targetObj.scrollTo.bind(targetObj)
            : Element.prototype.scrollTo.bind(scroller);
        const origScroll = typeof targetObj.scroll === 'function'
            ? targetObj.scroll.bind(targetObj)
            : origScrollTo;

        const makeBlocker = (origFn) => function (arg1, arg2) {
            const top = (typeof arg1 === 'object' && arg1 !== null) ? arg1.top : arg2;
            // Blocca i reset forzati a top:0 di Gemini all'apertura/chiusura quando l'utente aveva scrollato la lista chat
            if (top === 0 && savedLeftSidebarScrollTop > 0) {
                return;
            }
            return origFn(arg1, arg2);
        };

        const blockedScrollTo = makeBlocker(origScrollTo);
        const blockedScroll = makeBlocker(origScroll);

        try {
            if (typeof exportFunction === 'function' && scroller.wrappedJSObject) {
                exportFunction(blockedScrollTo, scroller.wrappedJSObject, { defineAs: 'scrollTo' });
                exportFunction(blockedScroll, scroller.wrappedJSObject, { defineAs: 'scroll' });
            } else {
                scroller.scrollTo = blockedScrollTo;
                scroller.scroll = blockedScroll;
            }
        } catch {
            // Fallback: la guardia nell'evento scroll gestisce comunque il ripristino istantaneo
        }
    }

    function applySavedSidebarScroll(scroller) {
        if (!scroller || !scroller.isConnected || savedLeftSidebarScrollTop <= 0) return false;
        if (scroller.clientHeight <= 0 || scroller.scrollHeight <= scroller.clientHeight) return false;
        const maxScroll = scroller.scrollHeight - scroller.clientHeight;
        const clamped = Math.min(savedLeftSidebarScrollTop, maxScroll);
        if (Math.abs(scroller.scrollTop - clamped) > 1) {
            scroller.scrollTop = clamped;
        }
        return maxScroll >= savedLeftSidebarScrollTop - 2;
    }

    function triggerLeftSidebarScrollRestore(sidebarArg) {
        userInteractedWithSidebar = false;
        sidebarOpenGuardUntil = Date.now() + 420;
        if (savedLeftSidebarScrollTop <= 0) return;
        const scroller = getLeftSidebarScroller(sidebarArg);
        if (!scroller) return;

        cancelSidebarScrollRestore();
        isRestoringSidebarScroll = true;

        const tick = () => {
            if (!isRestoringSidebarScroll || userInteractedWithSidebar || !scroller.isConnected) return;
            applySavedSidebarScroll(scroller);
        };

        tick();
        sidebarScrollRestoreRafs.push(requestAnimationFrame(() => {
            tick();
            sidebarScrollRestoreRafs.push(requestAnimationFrame(tick));
        }));
        sidebarScrollRestoreTimers.push(setTimeout(tick, 30));
        sidebarScrollRestoreTimers.push(setTimeout(tick, 80));
        sidebarScrollRestoreTimers.push(setTimeout(tick, 170));
        sidebarScrollRestoreTimers.push(setTimeout(() => {
            tick();
            isRestoringSidebarScroll = false;
        }, 320));
    }

    function attachLeftSidebarScrollPreserver(sidebar) {
        const scroller = getLeftSidebarScroller(sidebar);
        if (!scroller) return;

        patchSidebarScrollerResetBlocker(scroller);

        if (observedLeftSidebarScroller !== scroller) {
            observedLeftSidebarScroller = scroller;

            scroller.addEventListener('scroll', () => {
                // Se siamo nella finestra di ripristino (e l'utente non ha toccato), ri-applica subito prima del paint
                if (isRestoringSidebarScroll && !userInteractedWithSidebar) {
                    if (savedLeftSidebarScrollTop > 0 && scroller.clientHeight > 0) {
                        applySavedSidebarScroll(scroller);
                    }
                    return;
                }
                if (scroller.clientHeight === 0) return;
                if (!isSidebarFullyExpanded(sidebar)) return;
                // Ignora un eventuale reset a 0 spuriamente emesso da Gemini subito dopo l'apertura
                if (scroller.scrollTop === 0 && !userInteractedWithSidebar && Date.now() < sidebarOpenGuardUntil && savedLeftSidebarScrollTop > 0) {
                    applySavedSidebarScroll(scroller);
                    return;
                }
                savedLeftSidebarScrollTop = scroller.scrollTop;
            }, { passive: true });

            const onUserManualScroll = () => {
                userInteractedWithSidebar = true;
                sidebarOpenGuardUntil = 0;
                if (isRestoringSidebarScroll) {
                    cancelSidebarScrollRestore();
                }
            };
            scroller.addEventListener('touchstart', onUserManualScroll, { passive: true });
            scroller.addEventListener('wheel', onUserManualScroll, { passive: true });
            scroller.addEventListener('pointerdown', onUserManualScroll, { passive: true });
        }

        const swh = getSidenavHistoryContainer(sidebar);
        const ms = document.querySelector('mat-sidenav');
        const targets = [swh, ms].filter(Boolean);

        if (targets.length > 0 && !leftSidebarOpenStateObserver) {
            lastKnownLeftSidebarOpen = isSidebarDrawerOpen(sidebar);
            lastKnownSwhExpanded = Boolean(swh && swh.classList.contains('expanded'));

            leftSidebarOpenStateObserver = new MutationObserver(() => {
                const nowOpen = isSidebarDrawerOpen(sidebar);
                const nowSwhExpanded = Boolean(swh && swh.classList.contains('expanded'));
                const openChanged = nowOpen !== lastKnownLeftSidebarOpen;
                const swhChanged = nowSwhExpanded !== lastKnownSwhExpanded;

                const prevOpen = lastKnownLeftSidebarOpen;
                lastKnownLeftSidebarOpen = nowOpen;
                lastKnownSwhExpanded = nowSwhExpanded;

                const curScroller = getLeftSidebarScroller(sidebar);

                if (openChanged && !nowOpen) {
                    // Salva la posizione esatta prima che il pannello si chiuda
                    if (curScroller && curScroller.clientHeight > 0 && !isRestoringSidebarScroll && prevOpen) {
                        savedLeftSidebarScrollTop = curScroller.scrollTop;
                    }
                    cancelSidebarScrollRestore();
                    // Se Angular ha chiuso nativamente mat-sidenav (es. dopo click su una chat), ri-idrata off-screen
                    if (isMobileViewport() && ms && !ms.classList.contains('mat-drawer-opened')) {
                        document.body.classList.remove('gmo-left-virtual-open');
                        scheduleLeftSidenavPrewarm(600);
                    }
                    return;
                }

                // Ripristina sia appena il drawer inizia ad aprirsi sia nell'istante in cui .expanded espande scrollHeight
                if ((openChanged && nowOpen) || (swhChanged && nowSwhExpanded && nowOpen)) {
                    triggerLeftSidebarScrollRestore(sidebar);
                }
            });

            for (const target of targets) {
                leftSidebarOpenStateObserver.observe(target, { attributes: true, attributeFilter: ['class'] });
            }
        }
    }

    const nativeChatInfoCache = new WeakMap();

    function extractNativeChatInfo(itemEl) {
        const cached = nativeChatInfoCache.get(itemEl);
        if (cached && cached.linkEl && cached.linkEl.isConnected) {
            const curHref = cached.linkEl.getAttribute('href') || '';
            const curAria = cached.linkEl.getAttribute('aria-label') || '';
            if (curHref === cached.cachedHref && curAria === cached.cachedAria && curAria) {
                return cached;
            }
        }

        let href = itemEl.getAttribute('href');
        const innerLink = href ? itemEl : itemEl.querySelector('a[href*="/app/"], a[href]');
        if (!href && innerLink) {
            href = innerLink.getAttribute('href');
        }

        let id = extractChatIdFromPath(href);
        if (!id) {
            const dataConvId = itemEl.getAttribute('data-conversation-id');
            if (dataConvId) {
                id = dataConvId.replace(/^c_/, '');
            }
        }
        if (!id) {
            const jslogHolder = itemEl.hasAttribute('jslog') ? itemEl : itemEl.closest('[jslog]');
            const jslog = jslogHolder ? jslogHolder.getAttribute('jslog') : '';
            const match = jslog && jslog.match(/c_([a-zA-Z0-9_-]{6,})/);
            if (match) id = match[1];
        }
        if (!id) return null;

        const url = href || buildChatUrl(id);
        const labelAndBadgeEl = itemEl.querySelector('.label-and-badge');
        const titleEl =
            itemEl.querySelector('.title-text, .mdc-list-item__primary-text, .conversation-title, [class*="conversation-title"]') ||
            (innerLink ? innerLink.querySelector('span:not(.gmo-chat-dot):not(.mat-mdc-button-touch-target):not(.mat-mdc-button-persistent-ripple)') : null);

        let title = '';
        const rawAria = innerLink ? (innerLink.getAttribute('aria-label') || '') : '';
        if (rawAria) {
            title = rawAria.replace(/\s+/g, ' ').trim();
        }
        if (!title && titleEl) {
            if (titleEl !== itemEl && !titleEl.querySelector('button, mat-icon, svg')) {
                title = titleEl.textContent.replace(/\s+/g, ' ').trim();
            } else {
                const clone = titleEl.cloneNode(true);
                clone.querySelectorAll('.gmo-chat-dot, button, mat-icon, svg').forEach(n => n.remove());
                title = clone.textContent.replace(/\s+/g, ' ').trim();
            }
        }
        if (!title) title = t('untitledChat');

        const info = {
            id,
            url,
            title,
            el: itemEl,
            linkEl: innerLink || null,
            labelAndBadgeEl,
            titleEl,
            cachedHref: href || '',
            cachedAria: rawAria
        };
        if (innerLink && rawAria) {
            nativeChatInfoCache.set(itemEl, info);
        }
        return info;
    }

    function findFirstVisibleTextNode(root) {
        if (!root) return null;
        for (const child of root.childNodes) {
            if (child.nodeType === 3) {
                if (child.nodeValue && child.nodeValue.trim().length > 0) {
                    return child;
                }
            } else if (child.nodeType === 1) {
                const tag = child.tagName;
                if (
                    tag === 'BUTTON' ||
                    tag === 'MAT-ICON' ||
                    tag === 'SVG' ||
                    child.classList.contains('gmo-chat-dot') ||
                    child.classList.contains('cdk-visually-hidden')
                ) {
                    continue;
                }
                const found = findFirstVisibleTextNode(child);
                if (found) return found;
            }
        }
        return null;
    }

    function updateNativeChatDot(info) {
        // Quando 'Tutte' è compressa, i <gem-nav-list-item> sono vuoti (nessun <a> renderizzato): non inserire nulla
        if (!info.linkEl && !info.labelAndBadgeEl && !info.titleEl) return;

        const folders = chatToFoldersMap.get(info.id) || [];
        let dot = info.el.querySelector('.gmo-chat-dot');

        if (folders.length === 0) {
            if (dot) {
                const prevParent = dot.parentElement;
                dot.remove();
                if (prevParent) prevParent.classList.remove('gmo-chat-inline-host');
            }
            return;
        }

        const sig = folders.length === 1
            ? `1:${folders[0].color}:${folders[0].name}`
            : `n:${folders.map(f => f.name).join('|')}`;

        // Preferisce .label-and-badge (già display:flex; align-items:center; davanti a .title-text)
        let host = info.labelAndBadgeEl || null;
        let beforeNode = host ? host.firstChild : null;

        if (!host) {
            const target = info.titleEl || info.el;
            const textNode = findFirstVisibleTextNode(target);
            host = (textNode && textNode.parentElement) ? textNode.parentElement : target;
            beforeNode = textNode || host.firstChild;
        }

        const properlyPlaced = dot &&
            dot.parentElement === host &&
            (info.labelAndBadgeEl ? host.firstChild === dot : (beforeNode ? dot.nextSibling === beforeNode : host.firstChild === dot));

        if (dot && dot.dataset.gmoSig === sig && properlyPlaced) {
            return;
        }

        if (!dot) {
            dot = document.createElement('span');
            dot.className = 'gmo-chat-dot';
            dot.setAttribute('aria-hidden', 'true');
        }

        if (!properlyPlaced) {
            if (info.labelAndBadgeEl) {
                host.prepend(dot);
            } else if (beforeNode && beforeNode.parentElement === host && beforeNode !== dot) {
                host.insertBefore(dot, beforeNode);
            } else {
                host.prepend(dot);
            }
            if (!info.labelAndBadgeEl) {
                const hostStyle = getComputedStyle(host);
                if (hostStyle.display.includes('flex') && hostStyle.flexDirection === 'column') {
                    host.classList.add('gmo-chat-inline-host');
                }
            }
        }

        dot.dataset.gmoSig = sig;
        if (folders.length === 1) {
            dot.classList.remove('gmo-chat-dot-rainbow');
            dot.style.background = folders[0].color;
            dot.title = t('folderTooltipSingle', { name: folders[0].name });
        } else {
            dot.classList.add('gmo-chat-dot-rainbow');
            dot.style.background = '';
            dot.title = t('folderTooltipMulti', { names: folders.map(f => f.name).join(', ') });
        }
    }

    function ensureNativeChatQuickTrash(info) {
        if (!info || !info.el || !info.el.isConnected) return;
        const actionsBtn = info.el.querySelector('[data-test-id="actions-menu-button"]');
        if (!actionsBtn || !actionsBtn.parentElement) return;
        const host = actionsBtn.parentElement;

        let trashBtn = info.el.querySelector('.gmo-chat-quick-trash');
        if (trashBtn && trashBtn.parentElement === host && trashBtn.nextSibling === actionsBtn) {
            return;
        }

        if (!trashBtn) {
            trashBtn = document.createElement('button');
            trashBtn.type = 'button';
            trashBtn.className = 'gmo-chat-quick-trash';
            trashBtn.title = t('moveToTrash');
            trashBtn.setAttribute('aria-label', t('moveToTrash'));
            trashBtn.appendChild(createSvg(ICON_PATHS.trash));

            const stopOnly = (e) => {
                e.stopPropagation();
            };
            trashBtn.addEventListener('pointerdown', stopOnly);
            trashBtn.addEventListener('mousedown', stopOnly);
            trashBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                const freshInfo = extractNativeChatInfo(info.el) || info;
                moveChatToTrash({
                    id: freshInfo.id,
                    title: freshInfo.title,
                    url: freshInfo.url
                });
            });
        }

        host.classList.add('gmo-chat-trailing-host');
        host.insertBefore(trashBtn, actionsBtn);
    }

    function syncNativeChatList(sidebar) {
        if (!sidebar) return;

        const rawItems = sidebar.querySelectorAll(NATIVE_CHAT_SELECTOR);
        const nextMap = new Map();
        const seenElements = new Set();
        let anyTitleUpdated = false;

        for (const itemEl of rawItems) {
            if (itemEl.closest('#gmo-folders-section')) continue;
            // Evita duplicati se un wrapper [data-test-id="conversation"] contiene un <a>
            const parentConv = itemEl.parentElement && itemEl.parentElement.closest('[data-test-id="conversation"]');
            if (parentConv && parentConv !== itemEl) continue;
            if (seenElements.has(itemEl)) continue;
            seenElements.add(itemEl);

            const info = extractNativeChatInfo(itemEl);
            if (!info) continue;

            nextMap.set(info.id, info);

            // Rende trascinabile ogni chat della lista nativa
            if (!wiredNativeChats.has(itemEl)) {
                wiredNativeChats.add(itemEl);
                itemEl.setAttribute('draggable', 'true');
                itemEl.addEventListener('dragstart', (e) => {
                    const freshInfo = extractNativeChatInfo(itemEl) || info;
                    activeDragPayload = {
                        type: 'chat',
                        chat: {
                            id: freshInfo.id,
                            title: freshInfo.title,
                            url: freshInfo.url
                        },
                        sourceFolderId: null
                    };
                    if (e.dataTransfer) {
                        e.dataTransfer.effectAllowed = 'copyMove';
                        try {
                            e.dataTransfer.setData('application/x-gmo-chat', JSON.stringify(activeDragPayload));
                            e.dataTransfer.setData('text/plain', freshInfo.title);
                        } catch {
                            // Ignora eventuali restrizioni browser
                        }
                    }
                });
                itemEl.addEventListener('dragend', clearDragState);
                itemEl.addEventListener('pointerenter', () => {
                    ensureNativeChatQuickTrash(extractNativeChatInfo(itemEl) || info);
                });
            }

            // Nasconde dalla lista nativa se la chat è nel cestino
            const isTrashed = trashedChatIds.has(info.id);
            if (!itemEl.classList.contains('gmo-chat-deleting')) {
                itemEl.classList.toggle('gmo-chat-trashed', isTrashed);
            }

            // Aggiorna pallino colorato / arcobaleno e pulsante cestino rapido
            updateNativeChatDot(info);
            ensureNativeChatQuickTrash(info);

            // Sincronizza il titolo se la chat è stata rinominata in Gemini
            const linkedFolders = chatToFoldersMap.get(info.id);
            if (linkedFolders && linkedFolders.length > 0) {
                for (const folder of linkedFolders) {
                    const entry = folder.chats.find(c => c.id === info.id);
                    if (entry && info.title && info.title !== t('untitledChat') && entry.title !== info.title) {
                        entry.title = info.title;
                        entry.url = info.url;
                        anyTitleUpdated = true;
                    }
                }
            }
        }

        nativeChatMap = nextMap;

        if (nativeChatMap.size > 0) {
            sidebarChatsReady = true;
            if (sidebarReadyTimer) {
                clearTimeout(sidebarReadyTimer);
                sidebarReadyTimer = null;
            }
            if (!expiredTrashPurgedOnce) {
                expiredTrashPurgedOnce = true;
                setTimeout(() => purgeExpiredTrash(), 1200);
            }
        } else if (!sidebarChatsReady && !sidebarReadyTimer && sidebar.querySelector('expandable-section[storagekey="chats"]')) {
            // Se l'account ha davvero 0 chat, abilita comunque la verifica dopo un breve assestamento
            sidebarReadyTimer = setTimeout(() => {
                sidebarReadyTimer = null;
                sidebarChatsReady = true;
                updateFolderChatAvailabilityUI();
                if (!expiredTrashPurgedOnce) {
                    expiredTrashPurgedOnce = true;
                    purgeExpiredTrash();
                }
            }, 1800);
        }

        if (anyTitleUpdated) {
            saveFolderState();
            renderFolders();
        } else {
            updateFolderChatAvailabilityUI();
        }
    }

    function refreshAllNativeDots() {
        for (const info of nativeChatMap.values()) {
            if (info.el && info.el.isConnected) {
                updateNativeChatDot(info);
            }
        }
    }

    function applyTrashedNativeVisibility() {
        for (const info of nativeChatMap.values()) {
            if (info.el && info.el.isConnected && !info.el.classList.contains('gmo-chat-deleting')) {
                info.el.classList.toggle('gmo-chat-trashed', trashedChatIds.has(info.id));
            }
        }
    }

    function navigateToChat(chat) {
        if (!chat || !chat.id) return;
        // Usa sempre il prefisso account corrente (/u/N/ oppure /) così i link sincronizzati funzionano su tutti i dispositivi
        const targetUrl = buildChatUrl(chat.id);
        const beforePath = location.pathname;
        if (extractChatIdFromPath(beforePath) === chat.id) return;

        // Trova il vero <a href="/u/.../app/..."> dentro <gem-nav-list-item data-test-id="conversation">
        let anchor = null;
        const native = nativeChatMap.get(chat.id);
        if (native && native.linkEl && native.linkEl.isConnected) {
            anchor = native.linkEl;
        } else if (native && native.el && native.el.isConnected) {
            anchor = native.el.matches('a[href]')
                ? native.el
                : native.el.querySelector('a[href]');
        }
        if (!anchor) {
            anchor = document.querySelector(
                `gem-nav-list-item[data-conversation-id="c_${chat.id}"] a[href], a[href$="/app/${chat.id}"]`
            );
        }

        if (anchor && typeof anchor.click === 'function') {
            anchor.click();
            // Fallback nel caso il router SPA non intercetti il click
            setTimeout(() => {
                if (location.pathname === beforePath && extractChatIdFromPath(location.pathname) !== chat.id) {
                    try {
                        sessionStorage.setItem(NAV_PROBE_SESSION_KEY, JSON.stringify({
                            id: chat.id,
                            email: currentAccountEmail,
                            at: Date.now()
                        }));
                    } catch {}
                    location.href = anchor.getAttribute('href') || targetUrl;
                }
            }, 250);
            return;
        }

        // Memorizza la sonda di navigazione per rilevare se Gemini fa redirect a /app (chat non accessibile)
        try {
            sessionStorage.setItem(NAV_PROBE_SESSION_KEY, JSON.stringify({
                id: chat.id,
                email: currentAccountEmail,
                at: Date.now()
            }));
        } catch {}
        location.href = targetUrl;
    }

    /* =========================================================================
       DRAG & DROP HELPER (POSIZIONAMENTO PRECISO NELLE CARTELLE)
       ========================================================================= */

    function clearAutoExpandTimer() {
        if (autoExpandTimer) {
            clearTimeout(autoExpandTimer);
            autoExpandTimer = null;
            autoExpandTargetId = null;
        }
    }

    function clearDragState() {
        activeDragPayload = null;
        clearAutoExpandTimer();
        document.querySelectorAll('.gmo-drop-target').forEach(el => el.classList.remove('gmo-drop-target'));
        document.querySelectorAll('.gmo-drop-active').forEach(el => el.classList.remove('gmo-drop-active'));
        document.querySelectorAll('.gmo-drop-indicator-visible').forEach(el => el.classList.remove('gmo-drop-indicator-visible'));
        document.querySelectorAll('.gmo-is-dragging').forEach(el => el.classList.remove('gmo-is-dragging'));
    }

    function getDragPayloadFromEvent(e) {
        if (activeDragPayload && activeDragPayload.type === 'chat') {
            return activeDragPayload;
        }
        if (e.dataTransfer) {
            try {
                const raw = e.dataTransfer.getData('application/x-gmo-chat');
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed && parsed.type === 'chat' && parsed.chat && parsed.chat.id) {
                        return parsed;
                    }
                }
                const uri = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
                const chatId = extractChatIdFromPath(uri);
                if (chatId) {
                    const native = nativeChatMap.get(chatId);
                    return {
                        type: 'chat',
                        chat: {
                            id: chatId,
                            title: native ? native.title : 'Chat',
                            url: native ? native.url : buildChatUrl(chatId)
                        },
                        sourceFolderId: null
                    };
                }
            } catch {
                // Ignora
            }
        }
        return null;
    }

    function hasChatDrag(e) {
        if (activeDragPayload) {
            return activeDragPayload.type === 'chat';
        }
        if (e.dataTransfer && e.dataTransfer.types) {
            const types = Array.from(e.dataTransfer.types);
            return types.includes('application/x-gmo-chat') || types.includes('text/uri-list');
        }
        return false;
    }

    function hasFolderDrag(e) {
        if (activeDragPayload) {
            return activeDragPayload.type === 'folder';
        }
        if (e.dataTransfer && e.dataTransfer.types) {
            return Array.from(e.dataTransfer.types).includes('application/x-gmo-folder');
        }
        return false;
    }

    function computeFolderDropPosition(bodyEl, clientY) {
        const blocks = Array.from(bodyEl.querySelectorAll(':scope > .gmo-folder-block'));
        const bodyRect = bodyEl.getBoundingClientRect();

        if (blocks.length === 0) {
            return { index: 0, indicatorTop: 4 };
        }

        for (let i = 0; i < blocks.length; i++) {
            const rect = blocks[i].getBoundingClientRect();
            const midY = rect.top + rect.height / 2;
            if (clientY < midY) {
                return {
                    index: i,
                    indicatorTop: Math.max(2, rect.top - bodyRect.top - 1)
                };
            }
        }

        const lastRect = blocks[blocks.length - 1].getBoundingClientRect();
        return {
            index: blocks.length,
            indicatorTop: lastRect.bottom - bodyRect.top + 1
        };
    }

    function reorderFolderToIndex(folderId, targetActiveIndex) {
        const activeList = getActiveFolders();
        const fromActiveIdx = activeList.findIndex(f => f.id === folderId);
        if (fromActiveIdx === -1) return;
        let toActiveIdx = targetActiveIndex;
        if (fromActiveIdx === toActiveIdx || fromActiveIdx + 1 === toActiveIdx) return;

        const [moved] = activeList.splice(fromActiveIdx, 1);
        if (fromActiveIdx < toActiveIdx) {
            toActiveIdx -= 1;
        }
        toActiveIdx = Math.max(0, Math.min(toActiveIdx, activeList.length));
        activeList.splice(toActiveIdx, 0, moved);

        folderState.folders = [...activeList, ...getArchivedFolders()];
        saveFolderState();
        renderFolders();
    }

    function computeDropPosition(chatsContainer, clientY) {
        const items = Array.from(chatsContainer.querySelectorAll(':scope > .gmo-folder-chat-item'));
        const containerRect = chatsContainer.getBoundingClientRect();

        if (items.length === 0) {
            return { index: 0, indicatorTop: 6 };
        }

        for (let i = 0; i < items.length; i++) {
            const rect = items[i].getBoundingClientRect();
            const midY = rect.top + rect.height / 2;
            if (clientY < midY) {
                return {
                    index: i,
                    indicatorTop: Math.max(2, rect.top - containerRect.top - 1)
                };
            }
        }

        const lastRect = items[items.length - 1].getBoundingClientRect();
        return {
            index: items.length,
            indicatorTop: lastRect.bottom - containerRect.top + 1
        };
    }

    function insertChatIntoFolder(targetFolderId, payload, insertIndex, copyMode = false) {
        const targetFolder = folderState.folders.find(f => f.id === targetFolderId);
        if (!targetFolder || !payload || !payload.chat || !payload.chat.id) return;

        const chatObj = {
            id: payload.chat.id,
            title: payload.chat.title || 'Chat',
            url: payload.chat.url || buildChatUrl(payload.chat.id)
        };

        let targetIndex = typeof insertIndex === 'number' ? insertIndex : targetFolder.chats.length;

        // Se proviene da un'altra cartella (senza Ctrl/Alt), la sposta
        if (payload.sourceFolderId && payload.sourceFolderId !== targetFolderId && !copyMode) {
            const sourceFolder = folderState.folders.find(f => f.id === payload.sourceFolderId);
            if (sourceFolder) {
                sourceFolder.chats = sourceFolder.chats.filter(c => c.id !== chatObj.id);
            }
        }

        // Se già presente nella cartella di destinazione, la riposiziona senza duplicarla
        const existingIdx = targetFolder.chats.findIndex(c => c.id === chatObj.id);
        if (existingIdx !== -1) {
            targetFolder.chats.splice(existingIdx, 1);
            if (existingIdx < targetIndex) {
                targetIndex -= 1;
            }
        }

        targetIndex = Math.max(0, Math.min(targetIndex, targetFolder.chats.length));
        targetFolder.chats.splice(targetIndex, 0, chatObj);
        targetFolder.collapsed = false;

        saveFolderState();
        renderFolders();
        refreshAllNativeDots();
    }

    /* =========================================================================
       SIDEBAR SINISTRA: SEZIONE CARTELLE, MENU OPZIONI & MODALE
       ========================================================================= */

    function buildFoldersSection() {
        if (foldersSectionEl) return foldersSectionEl;

        foldersSectionEl = document.createElement('section');
        foldersSectionEl.id = 'gmo-folders-section';
        foldersSectionEl.setAttribute('aria-label', t('folders'));

        foldersHeaderEl = document.createElement('div');
        foldersHeaderEl.className = 'gmo-sec-header';

        foldersToggleEl = document.createElement('button');
        foldersToggleEl.type = 'button';
        foldersToggleEl.className = 'gmo-sec-toggle';
        foldersToggleEl.setAttribute('aria-label', t('toggleFolders'));
        foldersToggleEl.setAttribute('aria-expanded', String(folderState.sectionOpen));

        const titleEl = document.createElement('span');
        titleEl.className = 'gmo-sec-title gds-body-s';
        titleEl.textContent = t('folders');

        foldersChevronEl = document.createElement('span');
        foldersChevronEl.className = 'gmo-sec-chevron-icon';
        foldersChevronEl.setAttribute('aria-hidden', 'true');
        foldersChevronEl.dataset.expanded = String(folderState.sectionOpen);
        foldersChevronEl.appendChild(createLumiChevronIcon(folderState.sectionOpen));

        foldersToggleEl.appendChild(titleEl);
        foldersToggleEl.appendChild(foldersChevronEl);

        const actionsWrap = document.createElement('div');
        actionsWrap.className = 'gmo-sec-actions';

        foldersArchiveBtnEl = document.createElement('button');
        foldersArchiveBtnEl.type = 'button';
        foldersArchiveBtnEl.className = 'gmo-sec-icon-btn';
        foldersArchiveBtnEl.title = t('archivedFolders');
        foldersArchiveBtnEl.setAttribute('aria-label', t('archivedFolders'));
        foldersArchiveBtnEl.appendChild(createSvg(ICON_PATHS.archive));
        foldersArchiveBtnEl.addEventListener('click', (e) => {
            e.stopPropagation();
            openArchivePanel();
        });

        const addBtnEl = document.createElement('button');
        addBtnEl.type = 'button';
        addBtnEl.className = 'gmo-sec-add-btn';
        addBtnEl.title = t('newFolder');
        addBtnEl.setAttribute('aria-label', t('newFolder'));
        addBtnEl.appendChild(createSvg(ICON_PATHS.plus));
        addBtnEl.addEventListener('click', (e) => {
            e.stopPropagation();
            openFolderModal({ mode: 'create' });
        });

        syncDotBtnEl = document.createElement('button');
        syncDotBtnEl.type = 'button';
        syncDotBtnEl.className = 'gmo-sec-icon-btn gmo-sync-btn';
        syncDotBtnEl.setAttribute('aria-label', currentSyncDetail || t('syncStateLabel'));
        syncDotBtnEl.setAttribute('aria-haspopup', 'dialog');
        syncDotBtnEl.setAttribute('aria-expanded', 'false');

        syncDotEl = document.createElement('span');
        syncDotEl.className = `gmo-sync-dot gmo-sync-${currentSyncState}`;
        syncDotEl.setAttribute('aria-hidden', 'true');
        syncDotBtnEl.appendChild(syncDotEl);

        syncDotBtnEl.addEventListener('click', (e) => {
            e.stopPropagation();
            openSyncPopover(syncDotBtnEl);
        });

        actionsWrap.appendChild(syncDotBtnEl);
        actionsWrap.appendChild(foldersArchiveBtnEl);
        actionsWrap.appendChild(addBtnEl);

        foldersHeaderEl.appendChild(foldersToggleEl);
        foldersHeaderEl.appendChild(actionsWrap);

        foldersContentEl = document.createElement('div');
        foldersContentEl.className = 'gmo-sec-content';
        foldersContentEl.inert = !folderState.sectionOpen;

        const contentInner = document.createElement('div');
        contentInner.className = 'gmo-sec-content-inner';

        foldersBodyEl = document.createElement('div');
        foldersBodyEl.className = 'gmo-folders-body';

        contentInner.appendChild(foldersBodyEl);
        foldersContentEl.appendChild(contentInner);

        const toggleSection = () => {
            folderState.sectionOpen = !folderState.sectionOpen;
            foldersSectionEl.classList.toggle('gmo-sec-collapsed', !folderState.sectionOpen);
            foldersToggleEl.setAttribute('aria-expanded', String(folderState.sectionOpen));
            foldersContentEl.inert = !folderState.sectionOpen;
            if (foldersChevronEl) {
                foldersChevronEl.dataset.expanded = String(folderState.sectionOpen);
                foldersChevronEl.replaceChildren(createLumiChevronIcon(folderState.sectionOpen));
            }
            saveFolderState();
        };

        foldersToggleEl.addEventListener('click', toggleSection);

        folderDropIndicatorEl = document.createElement('div');
        folderDropIndicatorEl.className = 'gmo-folder-drop-indicator';

        // Drag & Drop per riordinare le cartelle
        let currentFolderDropIdx = 0;
        foldersBodyEl.addEventListener('dragover', (e) => {
            if (!hasFolderDrag(e)) return;
            e.preventDefault();
            e.stopPropagation();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
            const pos = computeFolderDropPosition(foldersBodyEl, e.clientY);
            currentFolderDropIdx = pos.index;
            folderDropIndicatorEl.style.top = `${pos.indicatorTop}px`;
            folderDropIndicatorEl.classList.add('gmo-drop-indicator-visible');
        });

        foldersBodyEl.addEventListener('dragleave', (e) => {
            if (!foldersBodyEl.contains(e.relatedTarget)) {
                folderDropIndicatorEl.classList.remove('gmo-drop-indicator-visible');
            }
        });

        foldersBodyEl.addEventListener('drop', (e) => {
            if (!hasFolderDrag(e)) return;
            e.preventDefault();
            e.stopPropagation();
            const draggedFolderId =
                (activeDragPayload && activeDragPayload.type === 'folder' && activeDragPayload.folderId) ||
                (e.dataTransfer ? e.dataTransfer.getData('application/x-gmo-folder') : '');
            const pos = computeFolderDropPosition(foldersBodyEl, e.clientY);
            const dropIdx = typeof pos.index === 'number' ? pos.index : currentFolderDropIdx;
            clearDragState();
            if (draggedFolderId) {
                reorderFolderToIndex(draggedFolderId, dropIdx);
            }
        });

        foldersSectionEl.appendChild(foldersHeaderEl);
        foldersSectionEl.appendChild(foldersContentEl);

        foldersSectionEl.classList.toggle('gmo-sec-collapsed', !folderState.sectionOpen);

        renderFolders();
        return foldersSectionEl;
    }

    function updateActiveFolderChatHighlights() {
        if (!foldersBodyEl) return;
        const items = foldersBodyEl.querySelectorAll('.gmo-folder-chat-item');
        for (const item of items) {
            item.classList.toggle('gmo-folder-chat-active', Boolean(activeChatId) && item.dataset.chatId === activeChatId);
        }
    }

    function renderFolders() {
        if (!foldersBodyEl || !foldersSectionEl) return;

        foldersSectionEl.classList.toggle('gmo-sec-collapsed', !folderState.sectionOpen);
        if (foldersToggleEl) {
            foldersToggleEl.setAttribute('aria-expanded', String(folderState.sectionOpen));
        }
        if (foldersContentEl) {
            foldersContentEl.inert = !folderState.sectionOpen;
        }
        if (foldersChevronEl && foldersChevronEl.dataset.expanded !== String(folderState.sectionOpen)) {
            foldersChevronEl.dataset.expanded = String(folderState.sectionOpen);
            foldersChevronEl.replaceChildren(createLumiChevronIcon(folderState.sectionOpen));
        }

        const activeFolders = getActiveFolders();
        const archivedCount = getArchivedFolders().length;

        if (foldersArchiveBtnEl) {
            const label = archivedCount > 0 ? t('archivedFoldersCount', { count: archivedCount }) : t('archivedFolders');
            foldersArchiveBtnEl.title = label;
            foldersArchiveBtnEl.setAttribute('aria-label', label);
        }

        const fragment = document.createDocumentFragment();
        if (folderDropIndicatorEl) {
            folderDropIndicatorEl.classList.remove('gmo-drop-indicator-visible');
            fragment.appendChild(folderDropIndicatorEl);
        }

        if (activeFolders.length === 0) {
            const emptyBtn = document.createElement('button');
            emptyBtn.type = 'button';
            emptyBtn.className = 'gmo-folders-empty';
            emptyBtn.appendChild(createSvg(ICON_PATHS.plus));
            const label = document.createElement('span');
            label.textContent = archivedCount > 0 ? t('newFolder') : t('createFirstFolder');
            emptyBtn.appendChild(label);
            emptyBtn.addEventListener('click', () => openFolderModal({ mode: 'create' }));
            fragment.appendChild(emptyBtn);
            foldersBodyEl.replaceChildren(fragment);
            return;
        }

        for (const folder of activeFolders) {
            const block = document.createElement('div');
            block.className = 'gmo-folder-block';
            block.dataset.folderId = folder.id;
            if (folder.collapsed) {
                block.classList.add('gmo-folder-collapsed');
            }

            const visibleChats = folder.chats.filter(c => !trashedChatIds.has(c.id));

            // Bottone cartella (stesso stile dei bottoni chat, con icona cartella e sfondo colorato)
            const folderBtn = document.createElement('div');
            folderBtn.className = 'gmo-folder-btn';
            folderBtn.setAttribute('role', 'button');
            folderBtn.setAttribute('tabindex', '0');
            folderBtn.setAttribute('draggable', 'true');
            folderBtn.setAttribute('aria-expanded', String(!folder.collapsed));
            folderBtn.title = `${folder.name} (${visibleChats.length})`;
            if (openMenuFolderId === folder.id) {
                folderBtn.classList.add('gmo-menu-open');
            }

            folderBtn.addEventListener('dragstart', (e) => {
                if (e.target && e.target.closest && e.target.closest('.gmo-folder-actions')) {
                    e.preventDefault();
                    return;
                }
                e.stopPropagation();
                closeFolderOptionsMenu();
                activeDragPayload = {
                    type: 'folder',
                    folderId: folder.id
                };
                block.classList.add('gmo-is-dragging');
                if (e.dataTransfer) {
                    e.dataTransfer.effectAllowed = 'move';
                    try {
                        e.dataTransfer.setData('application/x-gmo-folder', folder.id);
                        e.dataTransfer.setData('text/plain', folder.name);
                    } catch {
                        // Ignora
                    }
                }
            });

            folderBtn.addEventListener('dragend', clearDragState);

            const theme = applyFolderContrastVars(folderBtn, folder.color);

            const icon = createSvg(ICON_PATHS.folderOpen, 'gmo-folder-icon');

            const nameSpan = document.createElement('span');
            nameSpan.className = 'gmo-folder-name gds-body-s';
            nameSpan.textContent = folder.name;

            const actions = document.createElement('div');
            actions.className = 'gmo-folder-actions';

            const collapseBtn = document.createElement('button');
            collapseBtn.type = 'button';
            collapseBtn.className = 'gmo-folder-act-btn gmo-folder-collapse-btn';
            collapseBtn.title = folder.collapsed ? t('expandFolder') : t('collapseFolder');
            collapseBtn.setAttribute('aria-label', collapseBtn.title);
            collapseBtn.appendChild(createSvg(ICON_PATHS.chevronDown, 'gmo-folder-collapse-chevron'));
            collapseBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleFolderCollapsed(folder.id);
            });

            const optionsBtn = document.createElement('button');
            optionsBtn.type = 'button';
            optionsBtn.className = 'gmo-folder-act-btn';
            optionsBtn.title = t('folderOptions');
            optionsBtn.setAttribute('aria-label', t('folderOptions'));
            optionsBtn.appendChild(createSvg(ICON_PATHS.moreVert));
            optionsBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                openFolderOptionsMenu(folder.id, optionsBtn, folderBtn);
            });

            actions.appendChild(collapseBtn);
            actions.appendChild(optionsBtn);

            folderBtn.appendChild(icon);
            folderBtn.appendChild(nameSpan);
            folderBtn.appendChild(actions);

            folderBtn.addEventListener('click', () => {
                toggleFolderCollapsed(folder.id);
            });

            folderBtn.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleFolderCollapsed(folder.id);
                }
            });

            // Drag & Drop sul bottone della cartella (espande automaticamente se si sosta sopra)
            folderBtn.addEventListener('dragover', (e) => {
                if (!hasChatDrag(e)) return;
                e.preventDefault();
                if (e.dataTransfer) {
                    e.dataTransfer.dropEffect = (e.ctrlKey || e.altKey || !activeDragPayload?.sourceFolderId) ? 'copy' : 'move';
                }
                folderBtn.classList.add('gmo-drop-target');

                if (folder.collapsed && autoExpandTargetId !== folder.id) {
                    clearAutoExpandTimer();
                    autoExpandTargetId = folder.id;
                    autoExpandTimer = setTimeout(() => {
                        const target = folderState.folders.find(f => f.id === folder.id);
                        if (target && target.collapsed) {
                            toggleFolderCollapsed(folder.id);
                        }
                        autoExpandTargetId = null;
                    }, 520);
                }
            });

            folderBtn.addEventListener('dragleave', (e) => {
                if (!folderBtn.contains(e.relatedTarget)) {
                    folderBtn.classList.remove('gmo-drop-target');
                    if (autoExpandTargetId === folder.id) {
                        clearAutoExpandTimer();
                    }
                }
            });

            folderBtn.addEventListener('drop', (e) => {
                const payload = getDragPayloadFromEvent(e);
                if (!payload) return;
                e.preventDefault();
                e.stopPropagation();
                clearDragState();
                insertChatIntoFolder(folder.id, payload, folder.chats.length, e.ctrlKey || e.altKey);
            });

            // Contenitore chat dentro la cartella
            const chatsWrap = document.createElement('div');
            chatsWrap.className = 'gmo-folder-chats';
            chatsWrap.style.setProperty('--gmo-fld-accent-line', theme.accentLine);

            const indicator = document.createElement('div');
            indicator.className = 'gmo-drop-indicator';
            chatsWrap.appendChild(indicator);

            if (visibleChats.length === 0) {
                const placeholder = document.createElement('div');
                placeholder.className = 'gmo-folder-empty-drop';
                placeholder.textContent = t('dragChatHere');
                chatsWrap.appendChild(placeholder);
            } else {
                for (const chat of visibleChats) {
                    const chatRow = document.createElement('div');
                    chatRow.className = 'gmo-folder-chat-item';
                    chatRow.dataset.chatId = chat.id;
                    chatRow.dataset.chatTitle = chat.title;
                    chatRow.setAttribute('draggable', 'true');
                    chatRow.title = chat.title;

                    if (activeChatId && chat.id === activeChatId) {
                        chatRow.classList.add('gmo-folder-chat-active');
                    }

                    const chatLink = document.createElement('a');
                    chatLink.className = 'gmo-folder-chat-link';
                    chatLink.href = buildChatUrl(chat.id);
                    chatLink.setAttribute('draggable', 'false');

                    const warnBadge = document.createElement('span');
                    warnBadge.className = 'gmo-folder-chat-warn';
                    warnBadge.setAttribute('aria-hidden', 'true');
                    warnBadge.appendChild(createSvg(ICON_PATHS.warning));

                    const chatTitle = document.createElement('span');
                    chatTitle.className = 'gmo-folder-chat-title gds-body-s';
                    chatTitle.textContent = chat.title;
                    chatLink.appendChild(warnBadge);
                    chatLink.appendChild(chatTitle);

                    const removeBtn = document.createElement('button');
                    removeBtn.type = 'button';
                    removeBtn.className = 'gmo-folder-chat-remove';
                    removeBtn.title = t('removeFromFolder');
                    removeBtn.setAttribute('aria-label', t('removeFromFolder'));
                    removeBtn.appendChild(createSvg(ICON_PATHS.close));
                    removeBtn.addEventListener('click', (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        removeChatFromFolder(folder.id, chat.id);
                    });

                    chatRow.appendChild(chatLink);
                    chatRow.appendChild(removeBtn);
                    applyChatAvailabilityToRow(chatRow, chat);

                    chatLink.addEventListener('click', (e) => {
                        // Lascia funzionare Ctrl+click / tasto centrale in una nuova scheda
                        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        e.stopPropagation();
                        navigateToChat(chat);
                    });

                    // Permette di riordinare dentro la cartella o spostare in un'altra cartella
                    chatRow.addEventListener('dragstart', (e) => {
                        e.stopPropagation();
                        activeDragPayload = {
                            type: 'chat',
                            chat: { id: chat.id, title: chat.title, url: chat.url },
                            sourceFolderId: folder.id
                        };
                        chatRow.classList.add('gmo-is-dragging');
                        if (e.dataTransfer) {
                            e.dataTransfer.effectAllowed = 'copyMove';
                            try {
                                e.dataTransfer.setData('application/x-gmo-chat', JSON.stringify(activeDragPayload));
                                e.dataTransfer.setData('text/plain', chat.title);
                            } catch {
                                // Ignora
                            }
                        }
                    });

                    chatRow.addEventListener('dragend', clearDragState);

                    chatsWrap.appendChild(chatRow);
                }
            }

            let currentDropIdx = folder.chats.length;

            chatsWrap.addEventListener('dragover', (e) => {
                if (!hasChatDrag(e)) return;
                e.preventDefault();
                e.stopPropagation();
                if (e.dataTransfer) {
                    e.dataTransfer.dropEffect = (e.ctrlKey || e.altKey || !activeDragPayload?.sourceFolderId) ? 'copy' : 'move';
                }

                const pos = computeDropPosition(chatsWrap, e.clientY);
                currentDropIdx = pos.index;
                indicator.style.top = `${pos.indicatorTop}px`;
                indicator.classList.add('gmo-drop-indicator-visible');
                chatsWrap.classList.add('gmo-drop-active');
            });

            chatsWrap.addEventListener('dragleave', (e) => {
                if (!chatsWrap.contains(e.relatedTarget)) {
                    indicator.classList.remove('gmo-drop-indicator-visible');
                    chatsWrap.classList.remove('gmo-drop-active');
                }
            });

            chatsWrap.addEventListener('drop', (e) => {
                const payload = getDragPayloadFromEvent(e);
                if (!payload) return;
                e.preventDefault();
                e.stopPropagation();
                const pos = computeDropPosition(chatsWrap, e.clientY);
                const dropIndex = typeof pos.index === 'number' ? pos.index : currentDropIdx;
                let actualDropIndex = folder.chats.length;
                if (dropIndex < visibleChats.length) {
                    const targetVisibleId = visibleChats[dropIndex].id;
                    const realIdx = folder.chats.findIndex(c => c.id === targetVisibleId);
                    if (realIdx !== -1) actualDropIndex = realIdx;
                }
                clearDragState();
                insertChatIntoFolder(folder.id, payload, actualDropIndex, e.ctrlKey || e.altKey);
            });

            const folderContent = document.createElement('div');
            folderContent.className = 'gmo-folder-content';
            folderContent.inert = Boolean(folder.collapsed);

            const folderContentInner = document.createElement('div');
            folderContentInner.className = 'gmo-folder-content-inner';
            folderContentInner.appendChild(chatsWrap);
            folderContent.appendChild(folderContentInner);

            block.appendChild(folderBtn);
            block.appendChild(folderContent);
            fragment.appendChild(block);
        }

        foldersBodyEl.replaceChildren(fragment);
    }

    function toggleFolderCollapsed(folderId) {
        const folder = folderState.folders.find(f => f.id === folderId);
        if (!folder) return;
        folder.collapsed = !folder.collapsed;
        saveFolderState();

        // Aggiorna in-place sul DOM per eseguire le transizioni CSS (grid-template-rows + rotazione icona 90°)
        const block = foldersBodyEl && foldersBodyEl.querySelector(`.gmo-folder-block[data-folder-id="${CSS.escape(folderId)}"]`);
        if (block) {
            block.classList.toggle('gmo-folder-collapsed', folder.collapsed);
            const btn = block.querySelector(':scope > .gmo-folder-btn');
            if (btn) btn.setAttribute('aria-expanded', String(!folder.collapsed));
            const content = block.querySelector(':scope > .gmo-folder-content');
            if (content) content.inert = Boolean(folder.collapsed);
            const cBtn = block.querySelector('.gmo-folder-collapse-btn');
            if (cBtn) {
                const label = folder.collapsed ? t('expandFolder') : t('collapseFolder');
                cBtn.title = label;
                cBtn.setAttribute('aria-label', label);
            }
        } else {
            renderFolders();
        }
    }

    function removeChatFromFolder(folderId, chatId) {
        const folder = folderState.folders.find(f => f.id === folderId);
        if (!folder) return;
        folder.chats = folder.chats.filter(c => c.id !== chatId);
        saveFolderState();
        renderFolders();
        refreshAllNativeDots();
    }

    function moveFolderOrder(folderId, delta) {
        const activeList = getActiveFolders();
        const idx = activeList.findIndex(f => f.id === folderId);
        if (idx === -1) return;
        const target = idx + delta;
        if (target < 0 || target >= activeList.length) return;
        const [moved] = activeList.splice(idx, 1);
        activeList.splice(target, 0, moved);
        folderState.folders = [...activeList, ...getArchivedFolders()];
        saveFolderState();
        renderFolders();
    }

    function setFolderArchived(folderId, archived) {
        const folder = folderState.folders.find(f => f.id === folderId);
        if (!folder) return;
        folder.archived = Boolean(archived);
        saveFolderState();
        renderFolders();
        refreshAllNativeDots();
        if (archiveBackdropEl && archiveBackdropEl.classList.contains('gmo-open')) {
            renderArchivePanel();
        }
    }

    function deleteFolder(folderId) {
        folderState.folders = folderState.folders.filter(f => f.id !== folderId);
        saveFolderState();
        renderFolders();
        refreshAllNativeDots();
        if (archiveBackdropEl && archiveBackdropEl.classList.contains('gmo-open')) {
            renderArchivePanel();
        }
    }

    function updateFolderColor(folderId, hex) {
        const folder = folderState.folders.find(f => f.id === folderId);
        if (!folder) return;
        folder.color = normalizeHex(hex, folder.color);
        saveFolderState();
        renderFolders();
        refreshAllNativeDots();
    }

    /* =========================================================================
       POPOVER MENU OPZIONI CARTELLA
       ========================================================================= */

    function ensurePopupBackdropEl() {
        if (popupBackdropEl) return popupBackdropEl;
        popupBackdropEl = document.createElement('div');
        popupBackdropEl.id = 'gmo-popup-backdrop';

        // Blocca down/start senza preventDefault (così su touch arriva comunque il click sul backdrop) e senza nascondere il backdrop prima del click
        const swallowDown = (e) => {
            e.stopImmediatePropagation();
            e.stopPropagation();
        };

        const dismissAllPopups = (e) => {
            e.preventDefault();
            e.stopImmediatePropagation();
            e.stopPropagation();
            closeFolderOptionsMenu();
            closeChatFolderPicker();
            closeSyncPopover();
        };

        popupBackdropEl.addEventListener('pointerdown', swallowDown);
        popupBackdropEl.addEventListener('mousedown', swallowDown);
        popupBackdropEl.addEventListener('touchstart', swallowDown, { passive: true });
        popupBackdropEl.addEventListener('click', dismissAllPopups);
        popupBackdropEl.addEventListener('contextmenu', dismissAllPopups);
        document.body.appendChild(popupBackdropEl);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeFolderOptionsMenu();
                closeChatFolderPicker();
                closeSyncPopover();
                closeFolderModal();
                closeArchivePanel();
                closeTrashPanel();
            }
        });

        window.addEventListener('resize', () => {
            closeFolderOptionsMenu();
            closeChatFolderPicker();
            closeSyncPopover();
        });

        return popupBackdropEl;
    }

    function syncPopupBackdrop() {
        const menuOpen = Boolean(folderMenuEl && folderMenuEl.classList.contains('gmo-open'));
        const pickerOpen = Boolean(chatFolderPickerEl && chatFolderPickerEl.classList.contains('gmo-open'));
        const syncOpen = Boolean(syncPopoverEl && syncPopoverEl.classList.contains('gmo-open'));
        if (menuOpen || pickerOpen || syncOpen) {
            ensurePopupBackdropEl().classList.add('gmo-open');
        } else if (popupBackdropEl) {
            popupBackdropEl.classList.remove('gmo-open');
        }
    }

    function ensureSyncPopoverEl() {
        if (syncPopoverEl) return syncPopoverEl;
        ensurePopupBackdropEl();
        syncPopoverEl = document.createElement('div');
        syncPopoverEl.id = 'gmo-sync-popover';
        syncPopoverEl.dir = getUiDir();
        syncPopoverEl.setAttribute('role', 'dialog');
        syncPopoverEl.setAttribute('aria-label', t('syncStateLabel'));
        document.body.appendChild(syncPopoverEl);
        return syncPopoverEl;
    }

    function closeSyncPopover() {
        if (!syncPopoverEl) return;
        syncPopoverEl.classList.remove('gmo-open');
        syncPopoverError = '';
        if (syncDotBtnEl) {
            syncDotBtnEl.setAttribute('aria-expanded', 'false');
        }
        syncPopupBackdrop();
    }

    function renderSyncPopover() {
        const pop = ensureSyncPopoverEl();
        pop.dir = getUiDir();
        pop.replaceChildren();

        const email = currentAccountEmail || detectAccountEmail();

        const row = document.createElement('div');
        row.className = 'gmo-sync-pop-row';

        const dot = document.createElement('span');
        dot.className = `gmo-sync-pop-dot gmo-sync-${currentSyncState}`;
        dot.setAttribute('aria-hidden', 'true');
        row.appendChild(dot);

        const textCol = document.createElement('div');
        textCol.className = 'gmo-sync-pop-text';

        const titleEl = document.createElement('div');
        titleEl.className = 'gmo-sync-pop-title';

        const subEl = document.createElement('div');
        subEl.className = 'gmo-sync-pop-sub';

        if (currentSyncState === 'synced') {
            titleEl.textContent = t('syncActive');
            subEl.textContent = email ? t('syncedWith', { email }) : currentSyncDetail;
        } else if (currentSyncState === 'paused') {
            titleEl.textContent = t('syncPausedUnlinked');
            if (currentSyncReason === 'token_expired' && email) {
                subEl.textContent = t('syncSessionExpired', { email });
            } else if (email) {
                subEl.textContent = t('syncPausedUnlinkedSub', { email });
            } else {
                subEl.textContent = currentSyncDetail;
            }
        } else if (currentSyncState === 'error') {
            titleEl.textContent = t('syncError');
            subEl.textContent = currentSyncDetail || (email ? t('syncErrorAccount', { email }) : '');
        } else {
            titleEl.textContent = email ? t('checking') : t('accountNotDetected');
            subEl.textContent = email ? currentSyncDetail : t('accountNotDetectedSub');
        }

        textCol.appendChild(titleEl);
        if (subEl.textContent) textCol.appendChild(subEl);
        row.appendChild(textCol);
        pop.appendChild(row);

        if (currentSyncState === 'paused') {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'gmo-sync-pop-btn';
            btn.textContent = email ? t('signInWith', { email }) : t('signInWithGoogle');
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                btn.disabled = true;
                btn.textContent = t('signingIn');
                syncPopoverError = '';
                const res = await sendBgMessage({ type: 'AUTH_LOGIN', loginHint: email || '' });
                if (!res || !res.ok) {
                    syncPopoverError = (res && res.error) || t('signInFailed');
                    renderSyncPopover();
                    return;
                }
                await pullFromCloud(true);
                if (syncPopoverEl && syncPopoverEl.classList.contains('gmo-open')) {
                    renderSyncPopover();
                }
            });
            pop.appendChild(btn);
        } else if (currentSyncState === 'error') {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'gmo-sync-pop-btn';
            btn.textContent = t('retrySync');
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                btn.disabled = true;
                btn.textContent = t('checking');
                syncPopoverError = '';
                await pullFromCloud(true);
                if (syncPopoverEl && syncPopoverEl.classList.contains('gmo-open')) {
                    renderSyncPopover();
                }
            });
            pop.appendChild(btn);
        }

        if (syncPopoverError) {
            const errEl = document.createElement('div');
            errEl.className = 'gmo-sync-pop-err';
            errEl.textContent = syncPopoverError;
            pop.appendChild(errEl);
        }
    }

    function openSyncPopover(anchorBtn) {
        const pop = ensureSyncPopoverEl();
        if (pop.classList.contains('gmo-open')) {
            closeSyncPopover();
            return;
        }
        closeFolderOptionsMenu();
        closeChatFolderPicker();
        syncPopoverError = '';
        renderSyncPopover();

        pop.style.left = '0px';
        pop.style.top = '0px';
        pop.classList.add('gmo-open');
        if (syncDotBtnEl) {
            syncDotBtnEl.setAttribute('aria-expanded', 'true');
        }
        syncPopupBackdrop();

        const rect = anchorBtn.getBoundingClientRect();
        const popRect = pop.getBoundingClientRect();
        const margin = 12;
        let left = rect.left;
        let top = rect.bottom + 6;
        if (left + popRect.width > window.innerWidth - margin) {
            left = Math.max(margin, window.innerWidth - popRect.width - margin);
        }
        if (left < margin) left = margin;
        if (top + popRect.height > window.innerHeight - margin) {
            top = Math.max(margin, rect.top - popRect.height - 6);
        }
        pop.style.left = `${Math.round(left)}px`;
        pop.style.top = `${Math.round(top)}px`;
    }

    function ensureFolderMenuEl() {
        if (folderMenuEl) return folderMenuEl;
        ensurePopupBackdropEl();
        folderMenuEl = document.createElement('div');
        folderMenuEl.id = 'gmo-folder-menu';
        folderMenuEl.dir = getUiDir();
        folderMenuEl.setAttribute('role', 'menu');
        document.body.appendChild(folderMenuEl);
        return folderMenuEl;
    }

    function closeFolderOptionsMenu() {
        if (!folderMenuEl) return;
        folderMenuEl.classList.remove('gmo-open');
        openMenuFolderId = null;
        document.querySelectorAll('.gmo-folder-btn.gmo-menu-open').forEach(el => {
            el.classList.remove('gmo-menu-open');
        });
        syncPopupBackdrop();
    }

    function openFolderOptionsMenu(folderId, anchorBtn, folderBtnEl) {
        const menu = ensureFolderMenuEl();
        if (openMenuFolderId === folderId && menu.classList.contains('gmo-open')) {
            closeFolderOptionsMenu();
            return;
        }

        closeFolderOptionsMenu();
        const activeList = getActiveFolders();
        const folderIdx = activeList.findIndex(f => f.id === folderId);
        if (folderIdx === -1) return;
        const folder = activeList[folderIdx];

        openMenuFolderId = folderId;
        if (folderBtnEl) folderBtnEl.classList.add('gmo-menu-open');

        const fragment = document.createDocumentFragment();

        // Selettore colore rapido direttamente nel menu
        const colorsLabel = document.createElement('div');
        colorsLabel.className = 'gmo-menu-colors-label';
        colorsLabel.textContent = t('quickColor');
        fragment.appendChild(colorsLabel);

        const swatches = document.createElement('div');
        swatches.className = 'gmo-menu-swatches';
        for (const preset of PRESET_FOLDER_COLORS) {
            const sw = document.createElement('button');
            sw.type = 'button';
            sw.className = 'gmo-swatch';
            sw.style.backgroundColor = preset.hex;
            sw.title = t(preset.key);
            const contrast = getContrastTheme(preset.hex);
            sw.style.color = contrast.fg;
            if (normalizeHex(folder.color) === normalizeHex(preset.hex)) {
                sw.classList.add('gmo-swatch-selected');
                sw.appendChild(createSvg(ICON_PATHS.check));
            }
            sw.addEventListener('click', (e) => {
                e.stopPropagation();
                updateFolderColor(folder.id, preset.hex);
                closeFolderOptionsMenu();
            });
            swatches.appendChild(sw);
        }
        fragment.appendChild(swatches);

        const divider1 = document.createElement('div');
        divider1.className = 'gmo-menu-divider';
        fragment.appendChild(divider1);

        const addMenuBtn = (label, iconPath, onClick, isDanger = false) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'gmo-menu-item' + (isDanger ? ' gmo-menu-danger' : '');
            btn.setAttribute('role', 'menuitem');
            btn.appendChild(createSvg(iconPath));
            const span = document.createElement('span');
            span.textContent = label;
            btn.appendChild(span);
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                closeFolderOptionsMenu();
                onClick();
            });
            fragment.appendChild(btn);
        };

        addMenuBtn(t('customColor'), ICON_PATHS.palette, () => {
            openFolderModal({ mode: 'edit', folderId: folder.id });
        });

        addMenuBtn(t('rename'), ICON_PATHS.edit, () => {
            openFolderModal({ mode: 'edit', folderId: folder.id, focusName: true });
        });

        if (folderIdx > 0) {
            addMenuBtn(t('moveUp'), ICON_PATHS.arrowUp, () => moveFolderOrder(folder.id, -1));
        }
        if (folderIdx < activeList.length - 1) {
            addMenuBtn(t('moveDown'), ICON_PATHS.arrowDown, () => moveFolderOrder(folder.id, 1));
        }

        const divider2 = document.createElement('div');
        divider2.className = 'gmo-menu-divider';
        fragment.appendChild(divider2);

        addMenuBtn(t('archiveFolder'), ICON_PATHS.archive, () => {
            setFolderArchived(folder.id, true);
        });

        addMenuBtn(t('deleteFolder'), ICON_PATHS.trash, () => {
            const msg = folder.chats.length > 0
                ? t('confirmDeleteFolderWithChats', { name: folder.name, count: folder.chats.length })
                : t('confirmDeleteFolderEmpty', { name: folder.name });
            if (window.confirm(msg)) {
                deleteFolder(folder.id);
            }
        }, true);

        menu.replaceChildren(fragment);
        menu.classList.add('gmo-open');
        syncPopupBackdrop();

        // Posiziona vicino al pulsante senza uscire dallo schermo
        const rect = anchorBtn.getBoundingClientRect();
        const menuRect = menu.getBoundingClientRect();
        let left = rect.right + 6;
        if (left + menuRect.width > window.innerWidth - 12) {
            left = Math.max(12, rect.left - menuRect.width - 6);
        }
        let top = rect.top;
        if (top + menuRect.height > window.innerHeight - 12) {
            top = Math.max(12, window.innerHeight - menuRect.height - 12);
        }
        menu.style.left = `${left}px`;
        menu.style.top = `${top}px`;
    }

    /* =========================================================================
       INTEGRAZIONE MENU CONTESTUALE NATIVO CHAT (⋮ -> AGGIUNGI A CARTELLA)
       ========================================================================= */

    function ensureChatFolderPickerEl() {
        if (chatFolderPickerEl) return chatFolderPickerEl;
        ensurePopupBackdropEl();
        chatFolderPickerEl = document.createElement('div');
        chatFolderPickerEl.id = 'gmo-chat-folder-picker';
        chatFolderPickerEl.dir = getUiDir();
        chatFolderPickerEl.setAttribute('role', 'dialog');
        chatFolderPickerEl.setAttribute('aria-label', t('addToFolder'));
        document.body.appendChild(chatFolderPickerEl);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && chatFolderPickerEl.classList.contains('gmo-open')) {
                closeChatFolderPicker();
            }
        });

        window.addEventListener('resize', closeChatFolderPicker);

        return chatFolderPickerEl;
    }

    function closeChatFolderPicker() {
        if (!chatFolderPickerEl) return;
        chatFolderPickerEl.classList.remove('gmo-open');
        syncPopupBackdrop();
    }

    function toggleChatInFolder(folderId, chat) {
        const folder = folderState.folders.find(f => f.id === folderId);
        if (!folder || !chat || !chat.id) return false;
        const existsIdx = folder.chats.findIndex(c => c.id === chat.id);
        let added = false;
        if (existsIdx !== -1) {
            folder.chats.splice(existsIdx, 1);
            added = false;
        } else {
            folder.chats.push({
                id: chat.id,
                title: chat.title || 'Chat',
                url: buildChatUrl(chat.id)
            });
            folder.collapsed = false;
            added = true;
        }
        saveFolderState();
        renderFolders();
        refreshAllNativeDots();
        return added;
    }

    function openChatFolderPicker(chat, anchorRect) {
        if (!chat || !chat.id) return;
        closeFolderOptionsMenu();
        const picker = ensureChatFolderPickerEl();

        const renderPickerContent = () => {
            const frag = document.createDocumentFragment();

            const header = document.createElement('div');
            header.className = 'gmo-picker-header';
            const heading = document.createElement('span');
            heading.className = 'gmo-picker-heading';
            heading.textContent = t('addToFolder');
            const chatName = document.createElement('span');
            chatName.className = 'gmo-picker-chat-name';
            chatName.textContent = chat.title || t('chatFallback');
            chatName.title = chat.title || t('chatFallback');
            header.appendChild(heading);
            header.appendChild(chatName);
            frag.appendChild(header);

            const div1 = document.createElement('div');
            div1.className = 'gmo-menu-divider';
            frag.appendChild(div1);

            const list = document.createElement('div');
            list.className = 'gmo-picker-list';

            const activeList = getActiveFolders();
            if (activeList.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'gmo-picker-empty';
                empty.textContent = t('noActiveFolders');
                list.appendChild(empty);
            } else {
                for (const folder of activeList) {
                    const isMember = folder.chats.some(c => c.id === chat.id);
                    const row = document.createElement('button');
                    row.type = 'button';
                    row.className = 'gmo-picker-row' + (isMember ? ' gmo-picker-checked' : '');
                    row.setAttribute('aria-pressed', String(isMember));

                    const swatch = document.createElement('span');
                    swatch.className = 'gmo-picker-swatch';
                    swatch.style.backgroundColor = folder.color;

                    const name = document.createElement('span');
                    name.className = 'gmo-picker-name';
                    name.textContent = folder.name;

                    const check = document.createElement('span');
                    check.className = 'gmo-picker-check';
                    check.appendChild(createSvg(ICON_PATHS.check));

                    row.appendChild(swatch);
                    row.appendChild(name);
                    row.appendChild(check);

                    row.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const nowAdded = toggleChatInFolder(folder.id, chat);
                        row.classList.toggle('gmo-picker-checked', nowAdded);
                        row.setAttribute('aria-pressed', String(nowAdded));
                    });

                    list.appendChild(row);
                }
            }

            frag.appendChild(list);

            const div2 = document.createElement('div');
            div2.className = 'gmo-menu-divider';
            frag.appendChild(div2);

            const newBtn = document.createElement('button');
            newBtn.type = 'button';
            newBtn.className = 'gmo-menu-item';
            newBtn.appendChild(createSvg(ICON_PATHS.plus));
            const newLabel = document.createElement('span');
            newLabel.textContent = t('newFolderEllipsis');
            newBtn.appendChild(newLabel);
            newBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                closeChatFolderPicker();
                openFolderModal({ mode: 'create', initialChat: chat });
            });
            frag.appendChild(newBtn);

            picker.replaceChildren(frag);
        };

        renderPickerContent();
        picker.classList.add('gmo-open');
        syncPopupBackdrop();

        const pickerRect = picker.getBoundingClientRect();
        let left = anchorRect ? anchorRect.left : 286;
        if (left + pickerRect.width > window.innerWidth - 12) {
            left = Math.max(12, window.innerWidth - pickerRect.width - 12);
        }
        let top = anchorRect ? anchorRect.top : 120;
        if (top + pickerRect.height > window.innerHeight - 12) {
            top = Math.max(12, window.innerHeight - pickerRect.height - 12);
        }
        picker.style.left = `${left}px`;
        picker.style.top = `${top}px`;
    }

    function dismissNativeCdkMenu() {
        const backdrop = document.querySelector('.cdk-overlay-backdrop.cdk-overlay-backdrop-showing');
        if (backdrop) {
            backdrop.click();
        }
        const popover = document.querySelector('conversation-actions-icon .cdk-overlay-popover, .cdk-overlay-popover[popover]');
        if (popover) {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
            document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            if (typeof popover.hidePopover === 'function') {
                try { popover.hidePopover(); } catch {}
            }
        }
        if (!backdrop && !popover) {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        }
    }

    function injectAddToFolderMenuItem(menuPanel) {
        if (!menuPanel) return;

        const targetChat = (lastContextMenuChat && (Date.now() - lastContextMenuAt) <= 15000)
            ? { ...lastContextMenuChat }
            : getActiveChatInfo();
        if (!targetChat) return;

        const deleteBtn = menuPanel.querySelector('[data-test-id="delete-button"]');

        // 1. Aggiorna l'etichetta del tasto Elimina nativo in "Sposta nel cestino"
        //    (supporta sia <button> nella sidebar sia <gem-menu-item> nel popover top-bar mobile)
        if (deleteBtn && !deleteBtn.dataset.gmoTrashLabeled && bypassTrashInterceptForChatId !== targetChat.id) {
            deleteBtn.dataset.gmoTrashLabeled = '1';
            const delLabel = deleteBtn.querySelector('.gem-menu-item-label, .label-container .label span, .label-container .label, .mat-mdc-menu-item-text span:last-child');
            if (delLabel) {
                delLabel.textContent = t('moveToTrash');
            }
        }

        if (menuPanel.querySelector('[data-gmo-menu-item="add-to-folder"]')) return;

        const templateBtn = menuPanel.querySelector('[data-test-id="rename-button"]') || deleteBtn || menuPanel.querySelector('[role="menuitem"]');
        if (!templateBtn || !templateBtn.parentElement) return;

        const count = (chatToFoldersMap.get(targetChat.id) || []).length;

        const itemBtn = templateBtn.cloneNode(true);
        itemBtn.removeAttribute('data-test-id');
        itemBtn.removeAttribute('jslog');
        itemBtn.removeAttribute('value');
        itemBtn.classList.remove('active');
        itemBtn.setAttribute('data-gmo-menu-item', 'add-to-folder');

        const iconHost = itemBtn.querySelector('gem-icon, mat-icon');
        if (iconHost) {
            iconHost.replaceChildren(createSvg(ICON_PATHS.folderOpen, 'gmo-native-menu-svg'));
            iconHost.removeAttribute('fonticonname');
        }

        const labelEl = itemBtn.querySelector('.gem-menu-item-label, .label-container .label span, .label-container .label, .mat-mdc-menu-item-text span:last-child');
        if (labelEl) {
            labelEl.textContent = count > 0 ? t('foldersCount', { count }) : t('addToFolder');
        }

        itemBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopImmediatePropagation();
            e.stopPropagation();
            const menuRect = menuPanel.getBoundingClientRect();
            dismissNativeCdkMenu();
            requestAnimationFrame(() => {
                openChatFolderPicker(targetChat, menuRect);
            });
        });

        if (deleteBtn && deleteBtn.parentElement === templateBtn.parentElement) {
            templateBtn.parentElement.insertBefore(itemBtn, deleteBtn);
        } else {
            templateBtn.parentElement.appendChild(itemBtn);
        }
    }

    function getActiveChatInfo() {
        const id = activeChatId || extractChatIdFromPath(location.pathname);
        if (!id) return null;
        const native = nativeChatMap.get(id);
        const pageTitle = document.title ? document.title.replace(/\s*[-–|]\s*Google Gemini$/i, '').trim() : '';
        const title = (native && native.title && native.title !== t('untitledChat'))
            ? native.title
            : (pageTitle && pageTitle !== 'Google Gemini' ? pageTitle : t('chatFallback'));
        return { id, title, url: buildChatUrl(id) };
    }

    function tryInjectIntoOpenChatMenu() {
        if (!lastContextMenuChat || (Date.now() - lastContextMenuAt) > 4000) return;
        const menuPanel =
            document.querySelector('.cdk-overlay-container .mat-mdc-menu-panel.conversation-actions-menu[role="menu"]') ||
            document.querySelector('gem-menu.conversation-actions-gem-menu[role="menu"]') ||
            document.querySelector('.cdk-overlay-popover [data-test-id="delete-button"]')?.closest('gem-menu, .mat-mdc-menu-panel, .cdk-overlay-pane');
        if (menuPanel) {
            injectAddToFolderMenuItem(menuPanel);
        }
    }

    function setupNativeChatContextMenuHook() {
        const captureTargetChat = (targetEl) => {
            if (!targetEl || !targetEl.closest) return;

            // Caso 1: pulsante ⋮ di una chat nella lista laterale 'Tutte'
            const actionsBtn = targetEl.closest('[data-test-id="actions-menu-button"]');
            if (actionsBtn) {
                const convEl = actionsBtn.closest('[data-test-id="conversation"]');
                if (convEl) {
                    const info = extractNativeChatInfo(convEl);
                    if (info) {
                        lastContextMenuChat = { id: info.id, title: info.title, url: info.url };
                        lastContextMenuAt = Date.now();
                        requestAnimationFrame(tryInjectIntoOpenChatMenu);
                        setTimeout(tryInjectIntoOpenChatMenu, 80);
                        return;
                    }
                }
            }

            // Caso 2: pulsante ⋮ nella barra in alto (conversation-actions-icon -> .cdk-overlay-popover -> gem-menu)
            const topBarMenuBtn = targetEl.closest('conversation-actions-icon, .right-section button[aria-haspopup="menu"], .right-section gem-icon-button button');
            if (topBarMenuBtn && !topBarMenuBtn.closest('#gmo-mobile-open-btn')) {
                const activeInfo = getActiveChatInfo();
                if (activeInfo) {
                    lastContextMenuChat = activeInfo;
                    lastContextMenuAt = Date.now();
                    requestAnimationFrame(tryInjectIntoOpenChatMenu);
                    setTimeout(tryInjectIntoOpenChatMenu, 80);
                    setTimeout(tryInjectIntoOpenChatMenu, 220);
                }
            }
        };

        document.addEventListener('pointerdown', (e) => captureTargetChat(e.target), { capture: true, passive: true });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                captureTargetChat(e.target);
            }
        }, true);

        // Intercetta in capture phase il click (o Invio/Spazio) su Elimina sia in <button> sidebar sia in <gem-menu-item> popover top-bar
        const interceptDeleteAction = (e) => {
            const delItem = e.target && e.target.closest && e.target.closest(
                '.conversation-actions-menu [data-test-id="delete-button"], .conversation-actions-gem-menu [data-test-id="delete-button"], .cdk-overlay-popover [data-test-id="delete-button"], .cdk-overlay-pane [data-test-id="delete-button"]'
            );
            if (!delItem) return;

            let targetChat = (lastContextMenuChat && (Date.now() - lastContextMenuAt) <= 15000)
                ? { ...lastContextMenuChat }
                : getActiveChatInfo();
            if (!targetChat) return;
            if (bypassTrashInterceptForChatId === targetChat.id) return;

            e.preventDefault();
            e.stopImmediatePropagation();
            e.stopPropagation();
            dismissNativeCdkMenu();
            moveChatToTrash(targetChat);
        };

        document.addEventListener('click', interceptDeleteAction, true);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                interceptDeleteAction(e);
            }
        }, true);
    }

    /* =========================================================================
       MODALE CREA / MODIFICA CARTELLA (CON ANTEPRIMA CONTRASTO LIVE)
       ========================================================================= */

    function ensureFolderModalEl() {
        if (modalBackdropEl) return modalBackdropEl;

        modalBackdropEl = document.createElement('div');
        modalBackdropEl.id = 'gmo-folder-modal-backdrop';
        modalBackdropEl.addEventListener('click', (e) => {
            if (e.target === modalBackdropEl) {
                closeFolderModal();
            }
        });

        const modal = document.createElement('div');
        modal.id = 'gmo-folder-modal';
        modal.dir = getUiDir();
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modalBackdropEl.appendChild(modal);

        document.body.appendChild(modalBackdropEl);
        return modalBackdropEl;
    }

    function closeFolderModal() {
        if (!modalBackdropEl) return;
        modalBackdropEl.classList.remove('gmo-open');
        modalConfig = null;
    }

    function openFolderModal({ mode, folderId = null, focusName = true, initialChat = null }) {
        ensureFolderModalEl();
        const modal = modalBackdropEl.firstElementChild;
        const existing = mode === 'edit' ? folderState.folders.find(f => f.id === folderId) : null;
        if (mode === 'edit' && !existing) return;

        let selectedColor = existing
            ? normalizeHex(existing.color)
            : PRESET_FOLDER_COLORS[folderState.folders.length % PRESET_FOLDER_COLORS.length].hex;
        let currentName = existing ? existing.name : '';

        modalConfig = { mode, folderId };

        const titleEl = document.createElement('h2');
        titleEl.className = 'gmo-modal-title gds-title-l';
        titleEl.textContent = mode === 'edit' ? t('editFolder') : t('newFolder');

        const contentEl = document.createElement('div');
        contentEl.className = 'gmo-modal-content';

        // Input nome stile nativo <gem-text-field> con contatore caratteri
        const nameWrap = document.createElement('div');
        nameWrap.className = 'gmo-modal-field-group';
        const textField = document.createElement('div');
        textField.className = 'gmo-text-field';
        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.className = 'gmo-modal-input gds-body-m';
        nameInput.placeholder = t('folderNamePlaceholder');
        nameInput.maxLength = 60;
        nameInput.value = currentName;
        nameInput.setAttribute('aria-label', t('folderNameAria'));
        textField.appendChild(nameInput);

        const counterEl = document.createElement('span');
        counterEl.className = 'gmo-modal-counter';
        counterEl.textContent = `${currentName.length}/60`;

        nameWrap.appendChild(textField);
        nameWrap.appendChild(counterEl);

        // Anteprima live del bottone cartella con contrasto automatico
        const previewWrap = document.createElement('div');
        previewWrap.className = 'gmo-modal-field-group';
        const previewLabel = document.createElement('span');
        previewLabel.className = 'gmo-modal-label';
        previewLabel.textContent = t('preview');

        const previewBtn = document.createElement('div');
        previewBtn.className = 'gmo-folder-btn gmo-menu-open';
        previewBtn.style.pointerEvents = 'none';
        const previewIcon = createSvg(ICON_PATHS.folderOpen, 'gmo-folder-icon');
        const previewName = document.createElement('span');
        previewName.className = 'gmo-folder-name gds-body-s';
        const previewActions = document.createElement('div');
        previewActions.className = 'gmo-folder-actions';
        const previewChev = document.createElement('span');
        previewChev.className = 'gmo-folder-act-btn';
        previewChev.appendChild(createSvg(ICON_PATHS.chevronDown));
        const previewDots = document.createElement('span');
        previewDots.className = 'gmo-folder-act-btn';
        previewDots.appendChild(createSvg(ICON_PATHS.moreVert));
        previewActions.appendChild(previewChev);
        previewActions.appendChild(previewDots);
        previewBtn.appendChild(previewIcon);
        previewBtn.appendChild(previewName);
        previewBtn.appendChild(previewActions);

        previewWrap.appendChild(previewLabel);
        previewWrap.appendChild(previewBtn);

        // Colori predefiniti + personalizzato
        const colorWrap = document.createElement('div');
        colorWrap.className = 'gmo-modal-field-group';
        const colorLabel = document.createElement('span');
        colorLabel.className = 'gmo-modal-label';
        colorLabel.textContent = t('color');

        const swatchGrid = document.createElement('div');
        swatchGrid.className = 'gmo-modal-swatches';
        const swatchButtons = [];

        const customRow = document.createElement('div');
        customRow.className = 'gmo-custom-color-row';
        const colorPicker = document.createElement('input');
        colorPicker.type = 'color';
        colorPicker.className = 'gmo-color-native';
        colorPicker.value = selectedColor;
        colorPicker.title = t('pickCustomColor');

        const hexInput = document.createElement('input');
        hexInput.type = 'text';
        hexInput.className = 'gmo-color-hex-input';
        hexInput.maxLength = 7;
        hexInput.value = selectedColor;
        hexInput.setAttribute('aria-label', t('hexColorAria'));

        const customHint = document.createElement('span');
        customHint.className = 'gmo-custom-color-hint';
        customHint.textContent = t('customColor');

        customRow.appendChild(colorPicker);
        customRow.appendChild(hexInput);
        customRow.appendChild(customHint);

        // Pulsanti azione (stesso stile di Annulla / Rinomina in Gemini)
        const footer = document.createElement('div');
        footer.className = 'gmo-modal-footer';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'gmo-btn gmo-btn-secondary';
        cancelBtn.textContent = t('cancel');
        cancelBtn.addEventListener('click', closeFolderModal);

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'gmo-btn gmo-btn-primary';
        saveBtn.textContent = mode === 'edit' ? t('save') : t('create');

        const refreshPreview = () => {
            const rawVal = nameInput.value;
            const trimmedVal = rawVal.trim();
            counterEl.textContent = `${rawVal.length}/60`;
            saveBtn.disabled = !trimmedVal;
            previewName.textContent = trimmedVal || t('folderNameDefault');
            applyFolderContrastVars(previewBtn, selectedColor);
            colorPicker.value = selectedColor;
            if (document.activeElement !== hexInput) {
                hexInput.value = selectedColor;
            }
            for (const { btn, hex } of swatchButtons) {
                const isSelected = normalizeHex(hex) === normalizeHex(selectedColor);
                btn.classList.toggle('gmo-swatch-selected', isSelected);
                btn.replaceChildren(isSelected ? createSvg(ICON_PATHS.check) : document.createTextNode(''));
            }
        };

        for (const preset of PRESET_FOLDER_COLORS) {
            const sw = document.createElement('button');
            sw.type = 'button';
            sw.className = 'gmo-swatch';
            sw.style.backgroundColor = preset.hex;
            sw.style.color = getContrastTheme(preset.hex).fg;
            sw.title = t(preset.key);
            sw.addEventListener('click', () => {
                selectedColor = normalizeHex(preset.hex);
                refreshPreview();
            });
            swatchGrid.appendChild(sw);
            swatchButtons.push({ btn: sw, hex: preset.hex });
        }

        colorPicker.addEventListener('input', () => {
            selectedColor = normalizeHex(colorPicker.value, selectedColor);
            refreshPreview();
        });

        hexInput.addEventListener('input', () => {
            const raw = hexInput.value.trim();
            if (/^#?[0-9a-fA-F]{6}$/.test(raw) || /^#?[0-9a-fA-F]{3}$/.test(raw)) {
                selectedColor = normalizeHex(raw, selectedColor);
                refreshPreview();
            }
        });

        nameInput.addEventListener('input', refreshPreview);

        colorWrap.appendChild(colorLabel);
        colorWrap.appendChild(swatchGrid);
        colorWrap.appendChild(customRow);

        contentEl.appendChild(nameWrap);
        contentEl.appendChild(previewWrap);
        contentEl.appendChild(colorWrap);

        const handleSubmit = () => {
            const trimmed = nameInput.value.trim();
            if (!trimmed) {
                nameInput.focus();
                return;
            }
            if (mode === 'edit' && existing) {
                existing.name = trimmed;
                existing.color = selectedColor;
            } else {
                folderState.sectionOpen = true;
                const initialChats = (initialChat && initialChat.id)
                    ? [{ id: initialChat.id, title: initialChat.title || 'Chat', url: buildChatUrl(initialChat.id) }]
                    : [];
                folderState.folders.push({
                    id: 'fld_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
                    name: trimmed,
                    color: selectedColor,
                    collapsed: false,
                    archived: false,
                    chats: initialChats
                });
            }
            saveFolderState();
            renderFolders();
            refreshAllNativeDots();
            closeFolderModal();
        };

        saveBtn.addEventListener('click', handleSubmit);
        nameInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleSubmit();
            }
        });

        footer.appendChild(cancelBtn);
        footer.appendChild(saveBtn);

        modal.replaceChildren(titleEl, contentEl, footer);
        refreshPreview();

        modalBackdropEl.classList.add('gmo-open');
        if (focusName) {
            requestAnimationFrame(() => {
                nameInput.focus();
                nameInput.select();
            });
        }
    }

    /* =========================================================================
       PANNELLO DEDICATO CARTELLE ARCHIVIATE
       ========================================================================= */

    function ensureArchivePanelEl() {
        if (archiveBackdropEl) return archiveBackdropEl;

        archiveBackdropEl = document.createElement('div');
        archiveBackdropEl.id = 'gmo-archive-backdrop';
        archiveBackdropEl.addEventListener('click', (e) => {
            if (e.target === archiveBackdropEl) {
                closeArchivePanel();
            }
        });

        const panel = document.createElement('div');
        panel.id = 'gmo-archive-panel';
        panel.dir = getUiDir();
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        panel.setAttribute('aria-label', t('archivedFolders'));
        archiveBackdropEl.appendChild(panel);

        document.body.appendChild(archiveBackdropEl);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && archiveBackdropEl.classList.contains('gmo-open')) {
                closeArchivePanel();
            }
        });

        return archiveBackdropEl;
    }

    function closeArchivePanel() {
        if (!archiveBackdropEl) return;
        archiveBackdropEl.classList.remove('gmo-open');
    }

    function openArchivePanel() {
        closeFolderOptionsMenu();
        closeChatFolderPicker();
        ensureArchivePanelEl();
        renderArchivePanel();
        archiveBackdropEl.classList.add('gmo-open');
    }

    function renderArchivePanel() {
        if (!archiveBackdropEl) return;
        const panel = archiveBackdropEl.firstElementChild;
        const archived = getArchivedFolders();

        const header = document.createElement('div');
        header.className = 'gmo-archive-header';
        header.appendChild(createSvg(ICON_PATHS.archive, 'gmo-archive-header-icon'));

        const title = document.createElement('h2');
        title.className = 'gmo-archive-title gds-title-l';
        title.textContent = t('archivedFolders');

        const count = document.createElement('span');
        count.className = 'gmo-archive-count';
        count.textContent = String(archived.length);

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'gmo-archive-close';
        closeBtn.title = t('close');
        closeBtn.setAttribute('aria-label', t('close'));
        closeBtn.appendChild(createSvg(ICON_PATHS.close));
        closeBtn.addEventListener('click', closeArchivePanel);

        header.appendChild(title);
        header.appendChild(count);
        header.appendChild(closeBtn);

        const body = document.createElement('div');
        body.className = 'gmo-archive-body';

        if (archived.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'gmo-archive-empty';
            empty.appendChild(createSvg(ICON_PATHS.archive));
            const emptyTitle = document.createElement('div');
            emptyTitle.className = 'gmo-archive-empty-title';
            emptyTitle.textContent = t('noArchivedFolders');
            const emptySub = document.createElement('div');
            emptySub.className = 'gmo-archive-empty-sub';
            emptySub.textContent = t('noArchivedFoldersSub');
            empty.appendChild(emptyTitle);
            empty.appendChild(emptySub);
            body.appendChild(empty);
        } else {
            for (const folder of archived) {
                const card = document.createElement('div');
                card.className = 'gmo-archive-card';

                const head = document.createElement('div');
                head.className = 'gmo-archive-card-head';
                applyFolderContrastVars(head, folder.color);

                const icon = createSvg(ICON_PATHS.folderOpen, 'gmo-folder-icon');
                const name = document.createElement('span');
                name.className = 'gmo-archive-card-name gds-body-s';
                name.textContent = folder.name;

                const visibleArchivedChats = folder.chats.filter(c => !trashedChatIds.has(c.id));

                const meta = document.createElement('span');
                meta.className = 'gmo-archive-card-meta';
                meta.textContent = visibleArchivedChats.length === 1
                    ? t('chatCountOne')
                    : t('chatCountMany', { count: visibleArchivedChats.length });

                const actions = document.createElement('div');
                actions.className = 'gmo-archive-card-actions';

                const expandBtn = document.createElement('button');
                expandBtn.type = 'button';
                expandBtn.className = 'gmo-folder-act-btn';
                expandBtn.title = t('toggleChats');
                expandBtn.setAttribute('aria-label', t('toggleChats'));
                expandBtn.appendChild(createSvg(ICON_PATHS.chevronDown, 'gmo-archive-chevron'));
                expandBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    card.classList.toggle('gmo-archive-expanded');
                });

                const restoreBtn = document.createElement('button');
                restoreBtn.type = 'button';
                restoreBtn.className = 'gmo-folder-act-btn';
                restoreBtn.title = t('restoreFolder');
                restoreBtn.setAttribute('aria-label', t('restoreFolder'));
                restoreBtn.appendChild(createSvg(ICON_PATHS.unarchive));
                restoreBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    setFolderArchived(folder.id, false);
                });

                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'gmo-folder-act-btn';
                delBtn.title = t('deleteFolder');
                delBtn.setAttribute('aria-label', t('deleteFolder'));
                delBtn.appendChild(createSvg(ICON_PATHS.trash));
                delBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const msg = folder.chats.length > 0
                        ? t('confirmDeleteArchivedWithChats', { name: folder.name, count: folder.chats.length })
                        : t('confirmDeleteArchivedEmpty', { name: folder.name });
                    if (window.confirm(msg)) {
                        deleteFolder(folder.id);
                    }
                });

                actions.appendChild(expandBtn);
                actions.appendChild(restoreBtn);
                actions.appendChild(delBtn);

                head.appendChild(icon);
                head.appendChild(name);
                head.appendChild(meta);
                head.appendChild(actions);
                head.addEventListener('click', () => {
                    card.classList.toggle('gmo-archive-expanded');
                });

                const chatsList = document.createElement('div');
                chatsList.className = 'gmo-archive-card-chats';

                if (visibleArchivedChats.length === 0) {
                    const noChats = document.createElement('div');
                    noChats.className = 'gmo-archive-chat-empty';
                    noChats.textContent = t('noChatsInFolder');
                    chatsList.appendChild(noChats);
                } else {
                    for (const chat of visibleArchivedChats) {
                        const row = document.createElement('div');
                        row.className = 'gmo-folder-chat-item';
                        row.dataset.chatId = chat.id;
                        row.dataset.chatTitle = chat.title;

                        const link = document.createElement('a');
                        link.className = 'gmo-folder-chat-link';
                        link.href = buildChatUrl(chat.id);
                        link.addEventListener('click', (e) => {
                            if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                            e.preventDefault();
                            e.stopPropagation();
                            closeArchivePanel();
                            navigateToChat(chat);
                        });

                        const warn = document.createElement('span');
                        warn.className = 'gmo-folder-chat-warn';
                        warn.setAttribute('aria-hidden', 'true');
                        warn.appendChild(createSvg(ICON_PATHS.warning));

                        const cTitle = document.createElement('span');
                        cTitle.className = 'gmo-folder-chat-title gds-body-s';
                        cTitle.textContent = chat.title;

                        link.appendChild(warn);
                        link.appendChild(cTitle);
                        row.appendChild(link);
                        applyChatAvailabilityToRow(row, chat);
                        chatsList.appendChild(row);
                    }
                }

                const chatsContent = document.createElement('div');
                chatsContent.className = 'gmo-archive-card-content';
                const chatsInner = document.createElement('div');
                chatsInner.className = 'gmo-archive-card-content-inner';
                chatsInner.appendChild(chatsList);
                chatsContent.appendChild(chatsInner);

                card.appendChild(head);
                card.appendChild(chatsContent);
                body.appendChild(card);
            }
        }

        panel.replaceChildren(header, body);
    }

    /* =========================================================================
       CESTINO (30 GIORNI, RIPRISTINO, ELIMINAZIONE DEFINITIVA & AUTO-PURGE)
       ========================================================================= */

    function showToast(message, undoCallback = null) {
        if (!toastEl) {
            toastEl = document.createElement('div');
            toastEl.id = 'gmo-toast';
            toastEl.setAttribute('role', 'status');
            toastEl.setAttribute('aria-live', 'polite');
            document.body.appendChild(toastEl);
        }
        clearTimeout(toastTimer);

        const textSpan = document.createElement('span');
        textSpan.textContent = message;
        const nodes = [textSpan];

        if (typeof undoCallback === 'function') {
            const undoBtn = document.createElement('button');
            undoBtn.type = 'button';
            undoBtn.className = 'gmo-toast-undo';
            undoBtn.textContent = t('undo');
            undoBtn.addEventListener('click', () => {
                clearTimeout(toastTimer);
                toastEl.classList.remove('gmo-open');
                undoCallback();
            });
            nodes.push(undoBtn);
        }

        toastEl.replaceChildren(...nodes);
        requestAnimationFrame(() => {
            toastEl.classList.add('gmo-open');
        });

        toastTimer = setTimeout(() => {
            if (toastEl) toastEl.classList.remove('gmo-open');
        }, 4200);
    }

    function createTrashNavIcon() {
        const nativeIcon = document.querySelector(
            'mat-nav-list.top-action-list-scrollable gem-nav-list-item mat-icon'
        );
        if (nativeIcon) {
            const icon = nativeIcon.cloneNode(false);
            icon.setAttribute('data-mat-icon-name', 'delete');
            icon.setAttribute('fonticon', 'delete');
            requestAnimationFrame(() => {
                const beforeContent = getComputedStyle(icon, '::before').content;
                if (!beforeContent || beforeContent === 'none' || beforeContent === '""') {
                    icon.classList.add('gmo-manual-before');
                    icon.style.fontFamily = getComputedStyle(nativeIcon).fontFamily;
                }
            });
            return icon;
        }
        return createSvg(ICON_PATHS.trash);
    }

    function updateTrashNavBadge() {
        if (!trashNavBadgeEl) return;
        const count = (folderState.trash || []).length;
        trashNavBadgeEl.textContent = String(count);
        trashNavBadgeEl.classList.toggle('gmo-has-count', count > 0);
    }

    function buildTrashNavItem() {
        if (trashNavItemEl) return trashNavItemEl;

        trashNavItemEl = document.createElement('div');
        trashNavItemEl.id = 'gmo-trash-nav-item';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gmo-trash-nav-btn';
        btn.setAttribute('aria-label', t('trash'));

        const iconWrap = document.createElement('span');
        iconWrap.className = 'gmo-trash-nav-icon';
        iconWrap.setAttribute('aria-hidden', 'true');
        iconWrap.appendChild(createTrashNavIcon());

        const label = document.createElement('span');
        label.className = 'gmo-trash-nav-label gds-body-s';
        label.textContent = t('trash');

        trashNavBadgeEl = document.createElement('span');
        trashNavBadgeEl.className = 'gmo-trash-nav-badge';

        btn.appendChild(iconWrap);
        btn.appendChild(label);
        btn.appendChild(trashNavBadgeEl);
        btn.addEventListener('click', openTrashPanel);

        trashNavItemEl.appendChild(btn);
        updateTrashNavBadge();
        return trashNavItemEl;
    }

    function mountTrashNavButton(sidebar) {
        if (!sidebar) return;
        const topList = sidebar.querySelector('mat-nav-list.top-action-list-scrollable');
        if (!topList) return;

        const item = buildTrashNavItem();

        // Trova sempre la voce "... Altro" / "More" per inserire Cestino subito PRIMA di essa (indipendentemente da Studenti/Personalizza)
        let altroEl = null;
        for (const child of topList.children) {
            if (child === item) continue;
            if (child.querySelector('mat-icon[fonticon="more_horiz"], mat-icon[data-mat-icon-name="more_horiz"]')) {
                altroEl = child;
                break;
            }
            const txt = (child.textContent || '').trim();
            if (/^(altro|more)$/i.test(txt)) {
                altroEl = child;
                break;
            }
        }

        if (altroEl) {
            if (item.parentElement !== topList || item.nextElementSibling !== altroEl) {
                topList.insertBefore(item, altroEl);
            }
        } else {
            const studentiEl = topList.querySelector('gem-nav-list-item[data-test-id="learn-side-nav-entry-button"]');
            const refNode = studentiEl ? studentiEl.nextSibling : null;
            if (item.parentElement !== topList || (studentiEl && item.previousElementSibling !== studentiEl)) {
                if (refNode) {
                    topList.insertBefore(item, refNode);
                } else {
                    topList.appendChild(item);
                }
            }
        }
        updateTrashNavBadge();
    }

    function formatRemainingTrashTime(trashedAt) {
        const remainingMs = (trashedAt + TRASH_RETENTION_MS) - Date.now();
        if (remainingMs <= 0) {
            return { text: t('trashDeletingNow'), urgent: true };
        }
        const totalHours = Math.ceil(remainingMs / (60 * 60 * 1000));
        if (totalHours < 1) {
            return { text: t('trashLessThanHour'), urgent: true };
        }
        if (totalHours < 24) {
            return {
                text: totalHours === 1 ? t('trashOneHour') : t('trashManyHours', { count: totalHours }),
                urgent: true
            };
        }
        const days = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
        return {
            text: days === 1 ? t('trashOneDay') : t('trashManyDays', { count: days }),
            urgent: days <= 3
        };
    }

    function moveChatToTrash(chat) {
        if (!chat || !chat.id) return;
        if (!Array.isArray(folderState.trash)) folderState.trash = [];

        const existing = folderState.trash.find(t => t.id === chat.id);
        if (existing) {
            existing.title = chat.title || existing.title;
            existing.trashedAt = Date.now();
        } else {
            folderState.trash.unshift({
                id: chat.id,
                title: chat.title || 'Chat',
                trashedAt: Date.now()
            });
        }

        saveFolderState();
        renderFolders();
        refreshAllNativeDots();
        applyTrashedNativeVisibility();
        if (archiveBackdropEl && archiveBackdropEl.classList.contains('gmo-open')) {
            renderArchivePanel();
        }
        if (trashBackdropEl && trashBackdropEl.classList.contains('gmo-open')) {
            renderTrashPanel();
        }

        // Se l'utente stava guardando proprio questa chat, torna a Nuova chat via SPA (senza ricaricare la pagina)
        if (activeChatId && activeChatId === chat.id) {
            const newChatSelectors = [
                '.right-section button[aria-label="Nuova chat"]',
                '.right-section button[aria-label="New chat"]',
                'button[aria-label="Nuova chat"]',
                'button[aria-label="New chat"]',
                'a[aria-label="Nuova chat"]',
                'a[aria-label="New chat"]',
                'a[data-test-id="side-nav-sparkle-button"]',
                'a[data-test-id="new-chat-button"]',
                '[data-test-id="new-chat-button"] a',
                '[data-test-id="new-chat-button"] button',
                'side-nav-action-button a[href*="/app"]'
            ];
            let newChatBtn = null;
            for (const sel of newChatSelectors) {
                const candidate = document.querySelector(sel);
                if (candidate && typeof candidate.click === 'function') {
                    newChatBtn = candidate;
                    break;
                }
            }
            if (!newChatBtn) {
                const editIcon = document.querySelector(
                    '.right-section mat-icon[fonticon="edit_square"], .right-section mat-icon[data-mat-icon-name="edit_square"], mat-icon[fonticon="edit_square"], mat-icon[data-mat-icon-name="edit_square"]'
                );
                if (editIcon) {
                    const iconBtn = editIcon.closest('button, a');
                    if (iconBtn && typeof iconBtn.click === 'function') {
                        newChatBtn = iconBtn;
                    }
                }
            }
            if (newChatBtn) {
                newChatBtn.click();
            } else {
                location.href = `${getAccountPrefix()}/app`;
            }
        }

        showToast(t('movedToTrashToast', { title: chat.title || t('chatFallback') }), () => {
            restoreChatFromTrash(chat.id);
        });
    }

    function restoreChatFromTrash(chatId) {
        if (!chatId || !Array.isArray(folderState.trash)) return;
        const beforeLen = folderState.trash.length;
        folderState.trash = folderState.trash.filter(t => t.id !== chatId);
        if (folderState.trash.length === beforeLen) return;

        saveFolderState();
        renderFolders();
        refreshAllNativeDots();
        applyTrashedNativeVisibility();
        if (archiveBackdropEl && archiveBackdropEl.classList.contains('gmo-open')) {
            renderArchivePanel();
        }
        if (trashBackdropEl && trashBackdropEl.classList.contains('gmo-open')) {
            renderTrashPanel();
        }
    }

    function waitForSelector(selector, timeoutMs = 1400, predicate = null) {
        return new Promise((resolve) => {
            const start = Date.now();
            const tick = () => {
                const els = document.querySelectorAll(selector);
                for (const el of els) {
                    if (!predicate || predicate(el)) {
                        resolve(el);
                        return;
                    }
                }
                if (Date.now() - start >= timeoutMs) {
                    resolve(null);
                    return;
                }
                setTimeout(tick, 40);
            };
            tick();
        });
    }

    async function triggerNativeGeminiDelete(chatId) {
        const convEl = document.querySelector(`gem-nav-list-item[data-conversation-id="c_${CSS.escape(chatId)}"]`);
        if (!convEl) return false;

        let wasChatsCollapsed = false;
        const chatsSec = document.querySelector('expandable-section[storagekey="chats"]');
        const chatsToggle = chatsSec && chatsSec.querySelector('button.expandable-section-header');

        bypassTrashInterceptForChatId = chatId;
        document.body.classList.add('gmo-silent-delete');

        try {
            // Se 'Tutte' è chiusa, i bottoni azioni non sono montati: la apre temporaneamente
            if (chatsSec && !chatsSec.classList.contains('expanded') && chatsToggle) {
                wasChatsCollapsed = true;
                chatsToggle.click();
                await waitForSelector(`gem-nav-list-item[data-conversation-id="c_${CSS.escape(chatId)}"] [data-test-id="actions-menu-button"] button`, 1200);
            }

            const freshConv = document.querySelector(`gem-nav-list-item[data-conversation-id="c_${CSS.escape(chatId)}"]`) || convEl;
            const actionsBtn = freshConv.querySelector('gem-icon-button[data-test-id="actions-menu-button"] button, [data-test-id="actions-menu-button"] button');
            if (!actionsBtn) return false;

            freshConv.classList.remove('gmo-chat-trashed');
            freshConv.classList.add('gmo-chat-deleting');

            actionsBtn.click();

            const delMenuBtn = await waitForSelector('.cdk-overlay-container .conversation-actions-menu button[data-test-id="delete-button"]', 1400);
            if (!delMenuBtn) {
                dismissNativeCdkMenu();
                return false;
            }
            delMenuBtn.click();

            const confirmBtn = await waitForSelector(
                '.cdk-overlay-container message-dialog mat-dialog-actions button',
                1600,
                (b) => /^(elimina|delete)$/i.test(b.textContent.trim())
            );
            if (!confirmBtn) {
                dismissNativeCdkMenu();
                return false;
            }
            confirmBtn.click();

            await new Promise(r => setTimeout(r, 220));
            return true;
        } finally {
            const stillEl = document.querySelector(`gem-nav-list-item[data-conversation-id="c_${CSS.escape(chatId)}"]`);
            if (stillEl) {
                stillEl.classList.remove('gmo-chat-deleting');
            }
            if (wasChatsCollapsed && chatsToggle && chatsSec && chatsSec.classList.contains('expanded')) {
                chatsToggle.click();
            }
            bypassTrashInterceptForChatId = null;
            document.body.classList.remove('gmo-silent-delete');
        }
    }

    async function permanentlyDeleteChat(chatId) {
        if (!chatId) return;
        await triggerNativeGeminiDelete(chatId);

        // Rimuove definitivamente sia dal cestino sia da tutte le cartelle
        folderState.trash = (folderState.trash || []).filter(t => t.id !== chatId);
        for (const folder of folderState.folders) {
            folder.chats = folder.chats.filter(c => c.id !== chatId);
        }

        saveFolderState();
        renderFolders();
        refreshAllNativeDots();
        applyTrashedNativeVisibility();
        if (archiveBackdropEl && archiveBackdropEl.classList.contains('gmo-open')) {
            renderArchivePanel();
        }
        if (trashBackdropEl && trashBackdropEl.classList.contains('gmo-open')) {
            renderTrashPanel();
        }
    }

    async function purgeExpiredTrash() {
        if (permanentDeleteQueueRunning) return;
        const now = Date.now();
        const expired = (folderState.trash || []).filter(t => (now - t.trashedAt) >= TRASH_RETENTION_MS);
        if (expired.length === 0) return;

        permanentDeleteQueueRunning = true;
        try {
            for (const item of expired) {
                await permanentlyDeleteChat(item.id);
            }
        } finally {
            permanentDeleteQueueRunning = false;
        }
    }

    function ensureTrashPanelEl() {
        if (trashBackdropEl) return trashBackdropEl;

        trashBackdropEl = document.createElement('div');
        trashBackdropEl.id = 'gmo-trash-backdrop';
        trashBackdropEl.addEventListener('click', (e) => {
            if (e.target === trashBackdropEl) {
                closeTrashPanel();
            }
        });

        const panel = document.createElement('div');
        panel.id = 'gmo-trash-panel';
        panel.dir = getUiDir();
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        panel.setAttribute('aria-label', t('trash'));
        trashBackdropEl.appendChild(panel);

        document.body.appendChild(trashBackdropEl);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && trashBackdropEl.classList.contains('gmo-open')) {
                closeTrashPanel();
            }
        });

        return trashBackdropEl;
    }

    function closeTrashPanel() {
        if (!trashBackdropEl) return;
        trashBackdropEl.classList.remove('gmo-open');
    }

    function openTrashPanel() {
        closeFolderOptionsMenu();
        closeChatFolderPicker();
        closeArchivePanel();
        ensureTrashPanelEl();
        renderTrashPanel();
        trashBackdropEl.classList.add('gmo-open');
        pullFromCloud(false);
        purgeExpiredTrash();
    }

    function renderTrashPanel() {
        if (!trashBackdropEl) return;
        const panel = trashBackdropEl.firstElementChild;
        const items = folderState.trash || [];

        const header = document.createElement('div');
        header.className = 'gmo-archive-header';
        header.appendChild(createSvg(ICON_PATHS.trash, 'gmo-archive-header-icon'));

        const title = document.createElement('h2');
        title.className = 'gmo-archive-title gds-title-l';
        title.textContent = t('trash');

        const count = document.createElement('span');
        count.className = 'gmo-archive-count';
        count.textContent = String(items.length);

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'gmo-archive-close';
        closeBtn.title = t('close');
        closeBtn.setAttribute('aria-label', t('close'));
        closeBtn.appendChild(createSvg(ICON_PATHS.close));
        closeBtn.addEventListener('click', closeTrashPanel);

        header.appendChild(title);
        header.appendChild(count);
        header.appendChild(closeBtn);

        const subbar = document.createElement('div');
        subbar.className = 'gmo-trash-subbar';

        const note = document.createElement('span');
        note.className = 'gmo-trash-note';
        note.textContent = t('trashRetentionNote', { days: TRASH_RETENTION_DAYS });
        subbar.appendChild(note);

        if (items.length > 0) {
            const emptyAllBtn = document.createElement('button');
            emptyAllBtn.type = 'button';
            emptyAllBtn.className = 'gmo-trash-empty-all';
            emptyAllBtn.textContent = t('emptyTrash');
            emptyAllBtn.addEventListener('click', async () => {
                if (permanentDeleteQueueRunning) return;
                if (!window.confirm(t('confirmEmptyTrash', { count: items.length }))) {
                    return;
                }
                emptyAllBtn.disabled = true;
                emptyAllBtn.textContent = t('deleting');
                permanentDeleteQueueRunning = true;
                try {
                    const snapshot = [...(folderState.trash || [])];
                    for (const entry of snapshot) {
                        await permanentlyDeleteChat(entry.id);
                    }
                } finally {
                    permanentDeleteQueueRunning = false;
                    renderTrashPanel();
                }
            });
            subbar.appendChild(emptyAllBtn);
        }

        const body = document.createElement('div');
        body.className = 'gmo-archive-body';

        if (items.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'gmo-archive-empty';
            empty.appendChild(createSvg(ICON_PATHS.trash));
            const emptyTitle = document.createElement('div');
            emptyTitle.className = 'gmo-archive-empty-title';
            emptyTitle.textContent = t('trashEmptyTitle');
            const emptySub = document.createElement('div');
            emptySub.className = 'gmo-archive-empty-sub';
            emptySub.textContent = t('trashEmptySub', { days: TRASH_RETENTION_DAYS });
            empty.appendChild(emptyTitle);
            empty.appendChild(emptySub);
            body.appendChild(empty);
        } else {
            for (const item of items) {
                const row = document.createElement('div');
                row.className = 'gmo-trash-row';

                const info = document.createElement('div');
                info.className = 'gmo-trash-row-info';

                const rowTitle = document.createElement('span');
                rowTitle.className = 'gmo-trash-row-title gds-body-s';
                rowTitle.textContent = item.title || t('chatFallback');
                rowTitle.title = item.title || t('chatFallback');

                const ttl = formatRemainingTrashTime(item.trashedAt);
                const rowTtl = document.createElement('span');
                rowTtl.className = 'gmo-trash-row-ttl' + (ttl.urgent ? ' gmo-ttl-urgent' : '');
                rowTtl.textContent = ttl.text;

                info.appendChild(rowTitle);
                info.appendChild(rowTtl);

                const actions = document.createElement('div');
                actions.className = 'gmo-trash-row-actions';

                const restoreBtn = document.createElement('button');
                restoreBtn.type = 'button';
                restoreBtn.className = 'gmo-trash-act-btn';
                restoreBtn.title = t('restoreChat');
                restoreBtn.appendChild(createSvg(ICON_PATHS.restore));
                const restoreLabel = document.createElement('span');
                restoreLabel.textContent = t('restore');
                restoreBtn.appendChild(restoreLabel);
                restoreBtn.addEventListener('click', () => {
                    restoreChatFromTrash(item.id);
                });

                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'gmo-trash-act-btn gmo-trash-act-danger';
                delBtn.title = t('deletePermanently');
                delBtn.appendChild(createSvg(ICON_PATHS.trash));
                const delLabel = document.createElement('span');
                delLabel.textContent = t('deleteShort');
                delBtn.appendChild(delLabel);
                delBtn.addEventListener('click', async () => {
                    if (permanentDeleteQueueRunning) return;
                    if (!window.confirm(t('confirmPermanentDelete', { title: item.title || t('chatFallback') }))) {
                        return;
                    }
                    delBtn.disabled = true;
                    restoreBtn.disabled = true;
                    permanentDeleteQueueRunning = true;
                    try {
                        await permanentlyDeleteChat(item.id);
                    } finally {
                        permanentDeleteQueueRunning = false;
                        if (trashBackdropEl && trashBackdropEl.classList.contains('gmo-open')) {
                            renderTrashPanel();
                        }
                    }
                });

                actions.appendChild(restoreBtn);
                actions.appendChild(delBtn);

                row.appendChild(info);
                row.appendChild(actions);
                body.appendChild(row);
            }
        }

        panel.replaceChildren(header, subbar, body);
    }

    /* =========================================================================
       MONTAGGIO E SINCRONIZZAZIONE SIDEBAR SINISTRA
       ========================================================================= */

    function syncLeftSidebar() {
        const sidebar = findLeftSidebar();
        if (!sidebar) return;

        const detected = detectAccountEmail();
        if (detected && detected !== currentAccountEmail) {
            currentAccountEmail = detected;
            cloudInitialSynced = false;
            lastCloudPullAt = 0;
            initAccountVerificationCaches();
            folderState = loadFolderState();
            rebuildChatIndex();
            renderFolders();
            refreshAllNativeDots();
            applyTrashedNativeVisibility();
            pullFromCloud(true);
        } else if (currentAccountEmail && !cloudInitialSynced && !cloudSyncInFlight) {
            pullFromCloud(false);
        }

        attachSidebarResizeWatcher(sidebar);
        attachLeftSidebarScrollPreserver(sidebar);
        mountTrashNavButton(sidebar);

        const section = buildFoldersSection();
        const point = findFoldersInsertionPoint(sidebar);

        if (point && point.parent) {
            let correctlyPlaced = section.parentElement === point.parent;
            if (correctlyPlaced) {
                if (point.chatsSectionEl) {
                    // Deve trovarsi subito prima della sezione Tutte/Chat (e dopo Notebook)
                    correctlyPlaced = section.nextElementSibling === point.chatsSectionEl;
                } else if (point.notebookSectionEl) {
                    correctlyPlaced = section.previousElementSibling === point.notebookSectionEl;
                }
            }
            if (!correctlyPlaced) {
                point.parent.insertBefore(section, point.referenceNode);
            }
        }

        syncNativeChatList(sidebar);
    }

    /* =========================================================================
       SCHEDULING E MUTATION OBSERVER OTTIMIZZATI
       ========================================================================= */

    function scheduleChatSync(delay) {
        if (isMobileDrawerDragging) {
            pendingDragChatSync = true;
            return;
        }
        const elapsed = Date.now() - lastChatSyncAt;
        // Evita di ritardare all'infinito durante lo streaming, ma mantiene un limite di frequenza leggero
        const effectiveDelay = typeof delay === 'number' ? delay : (elapsed > 600 ? 120 : 280);
        if (chatSyncTimer) return;
        chatSyncTimer = setTimeout(() => {
            chatSyncTimer = null;
            syncMessages();
        }, effectiveDelay);
    }

    function scheduleSidebarSync(delay = 180) {
        if (isMobileDrawerDragging) {
            pendingDragSidebarSync = true;
            return;
        }
        if (sidebarSyncTimer) return;
        sidebarSyncTimer = setTimeout(() => {
            sidebarSyncTimer = null;
            syncLeftSidebar();
        }, delay);
    }

    function isOwnOrOverlayNode(node) {
        if (!node || node.nodeType !== 1) return false;
        const el = node;
        if (
            el.id === 'gmo-sidebar' ||
            el.id === 'gmo-mobile-open-btn' ||
            el.id === 'gmo-mobile-drawer-backdrop' ||
            el.id === 'gmo-folders-section' ||
            el.id === 'gmo-trash-nav-item' ||
            el.id === 'gmo-popup-backdrop' ||
            el.id === 'gmo-folder-menu' ||
            el.id === 'gmo-chat-folder-picker' ||
            el.id === 'gmo-sync-popover' ||
            el.id === 'gmo-folder-modal-backdrop' ||
            el.id === 'gmo-archive-backdrop' ||
            el.id === 'gmo-trash-backdrop' ||
            el.id === 'gmo-toast'
        ) {
            return true;
        }
        if (el.closest('#gmo-sidebar, #gmo-mobile-open-btn, #gmo-mobile-drawer-backdrop, #gmo-folders-section, #gmo-trash-nav-item, #gmo-popup-backdrop, #gmo-folder-menu, #gmo-chat-folder-picker, #gmo-sync-popover, #gmo-folder-modal-backdrop, #gmo-archive-backdrop, #gmo-trash-backdrop, #gmo-toast, .cdk-overlay-container')) {
            return true;
        }
        return false;
    }

    function isOnlyOwnDotMutation(mutation) {
        if (mutation.addedNodes.length === 0 && mutation.removedNodes.length === 0) return false;
        for (const n of mutation.addedNodes) {
            if (n.nodeType !== 1 || (!n.classList.contains('gmo-chat-dot') && !n.classList.contains('gmo-chat-quick-trash') && n.id !== 'gmo-folders-section' && n.id !== 'gmo-trash-nav-item' && n.id !== 'gmo-mobile-open-btn')) {
                return false;
            }
        }
        for (const n of mutation.removedNodes) {
            if (n.nodeType !== 1 || (!n.classList.contains('gmo-chat-dot') && !n.classList.contains('gmo-chat-quick-trash') && n.id !== 'gmo-folders-section' && n.id !== 'gmo-trash-nav-item' && n.id !== 'gmo-mobile-open-btn')) {
                return false;
            }
        }
        return true;
    }

    function handleMutations(mutations) {
        if (isMobileDrawerDragging) {
            pendingDragSidebarSync = true;
            return;
        }

        const watchingMenu = Boolean(lastContextMenuChat && (Date.now() - lastContextMenuAt) < 4000);
        const routeChanged = location.pathname !== currentPath;
        if (!watchingMenu && !routeChanged && chatSyncTimer && sidebarSyncTimer) {
            return;
        }

        let chatDirty = routeChanged;
        let sidebarDirty = routeChanged;

        for (let i = 0; i < mutations.length; i++) {
            const m = mutations[i];
            const target = m.target;
            if (!target || target.nodeType !== 1) continue;

            // Intercetta solo l'apertura del menu contestuale (⋮) di una chat (sidebar o top-bar popover mobile) senza rallentare altri overlay
            if (
                watchingMenu &&
                m.addedNodes.length > 0 &&
                target.closest &&
                target.closest('.cdk-overlay-container, conversation-actions-icon, .cdk-overlay-popover')
            ) {
                for (const added of m.addedNodes) {
                    if (added.nodeType !== 1) continue;
                    const menu = (added.matches && added.matches('.conversation-actions-menu[role="menu"], gem-menu.conversation-actions-gem-menu[role="menu"]'))
                        ? added
                        : (added.querySelector && (
                            added.querySelector('.conversation-actions-menu[role="menu"], gem-menu.conversation-actions-gem-menu[role="menu"]') ||
                            added.querySelector('[data-test-id="delete-button"]')?.closest('gem-menu, .mat-mdc-menu-panel, .cdk-overlay-pane')
                        ));
                    if (menu) {
                        injectAddToFolderMenuItem(menu);
                        break;
                    }
                }
                continue;
            }

            if (isOwnOrOverlayNode(target) || isOnlyOwnDotMutation(m)) continue;

            // Classifica la mutazione: controlla PRIMA la sidebar sinistra (che può contenere un proprio infinite-scroller)
            if (
                !sidebarDirty &&
                !sidebarSyncTimer &&
                target.closest &&
                target.closest('bard-sidenav, side-navigation-content, mat-sidenav, conversations-list, [data-test-id="side-nav"]')
            ) {
                sidebarDirty = true;
            } else if (
                !chatDirty &&
                !chatSyncTimer &&
                target.closest &&
                target.closest('chat-window, infinite-scroller, user-query, model-response, main')
            ) {
                chatDirty = true;
            } else if (
                target === document.body ||
                target.tagName === 'CHAT-APP' ||
                target.tagName === 'BARD-SIDENAV-CONTAINER' ||
                target.tagName === 'MAT-SIDENAV-CONTAINER'
            ) {
                chatDirty = true;
                sidebarDirty = true;
            }

            if (!watchingMenu && (chatDirty || chatSyncTimer) && (sidebarDirty || sidebarSyncTimer)) break;
        }

        if (chatDirty) scheduleChatSync();
        if (sidebarDirty) scheduleSidebarSync();
    }

    function init() {
        injectStyles();
        currentAccountEmail = detectAccountEmail();
        folderState = loadFolderState();
        initAccountVerificationCaches();
        rebuildChatIndex();

        buildRightSidebarUI();
        setupMobileVirtualLeftDrawer();
        setupMobileSwipeGestures();
        setupNativeChatContextMenuHook();
        syncMessages();
        syncLeftSidebar();
        evaluateNavProbe();

        if (currentAccountEmail) {
            pullFromCloud(true);
        }

        // Risponde alle query del popup sullo Stato sync e reagisce subito a login/logout senza ricaricare la pagina
        if (ext && ext.runtime && ext.runtime.onMessage && typeof ext.runtime.onMessage.addListener === 'function') {
            ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
                if (!msg || !msg.type) return undefined;
                if (msg.type === 'GET_SYNC_STATE') {
                    const activeEmail = currentAccountEmail || detectAccountEmail() || '';
                    sendResponse({
                        activeEmail,
                        syncState: currentSyncState,
                        syncDetail: currentSyncDetail,
                        lang: (document.documentElement && document.documentElement.lang) || navigator.language || 'en'
                    });
                    return false;
                }
                if (msg.type === 'AUTH_UPDATED') {
                    cloudInitialSynced = false;
                    lastCloudPullAt = 0;
                    pullFromCloud(true);
                    sendResponse({ ok: true });
                    return false;
                }
                return undefined;
            });
        }

        const observer = new MutationObserver(handleMutations);
        observer.observe(document.body, { childList: true, subtree: true });

        const onRouteEvent = () => {
            if (checkRouteChange()) {
                scheduleChatSync(80);
                scheduleSidebarSync(120);
            }
        };

        window.addEventListener('popstate', onRouteEvent);
        if (window.navigation && typeof window.navigation.addEventListener === 'function') {
            window.navigation.addEventListener('navigatesuccess', onRouteEvent);
        }

        // Pull automatico dal cloud quando torni sulla scheda, flush immediato quando la lasci
        const flushPendingPush = () => {
            if (cloudPushTimer) {
                clearTimeout(cloudPushTimer);
                cloudPushTimer = null;
                pushToCloud();
            }
        };

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                pullFromCloud(false);
            } else {
                flushPendingPush();
            }
        });
        window.addEventListener('pagehide', flushPendingPush);
        window.addEventListener('focus', () => {
            pullFromCloud(false);
        });

        // Sincronizza le cartelle e il cestino tra più schede di Gemini aperte contemporaneamente
        window.addEventListener('storage', (e) => {
            if (e.key === getFoldersStorageKey() || e.key === FOLDERS_STORAGE_KEY) {
                folderState = loadFolderState();
                rebuildChatIndex();
                renderFolders();
                refreshAllNativeDots();
                applyTrashedNativeVisibility();
                if (archiveBackdropEl && archiveBackdropEl.classList.contains('gmo-open')) {
                    renderArchivePanel();
                }
                if (trashBackdropEl && trashBackdropEl.classList.contains('gmo-open')) {
                    renderTrashPanel();
                }
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
