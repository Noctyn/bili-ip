/**
 * Userscript entry point.
 * - Installs fetch/XHR passive interceptor immediately at `document-start` (zero DOM mutation).
 * - Waits via `createHydrationGate` until `load`, Vue SSR hydration, and settle window complete
 *   before bootstrapping styles, DOM observers, and IP badge injection.
 */
import { gmRegisterMenu, pageWindow } from './core/gm.js';
import { createHydrationGate, isDocumentHydrating } from './core/hydration.js';
import { installInterceptor } from './core/interceptor.js';
import { injectGlobalStyle } from './ui/styles.js';
import { openSettingsModal } from './ui/settingsModal.js';
import { initSpaceModule } from './modules/space.js';
import { initHoverCardModule } from './modules/hoverCard.js';
import { initCommentsModule, installCommentHooks } from './modules/comments.js';
import { initVideoModule } from './modules/video.js';
import { initDynamicModule } from './modules/dynamic.js';

// 1. Hook network and comment engines at document-start before page scripts make initial API calls
installInterceptor();
installCommentHooks();

const docRef = typeof document !== 'undefined' ? document : null;
const hydrationGate = createHydrationGate({ win: pageWindow, doc: docRef });

let modules = [];
let hoverCardMod = null;
let refreshScheduled = false;
let domBootstrapped = false;

const HOVER_CARD_FAST_SELECTOR =
  'bili-user-profile, .bili-user-profile, .user-card-m-exp, .user-card-m, .avatar-panel-popover';

function mutationsTouchHoverCard(records) {
  if (!hoverCardMod || !Array.isArray(records)) return false;
  for (const rec of records) {
    try {
      const target = rec.target;
      if (target && target.nodeType === 1 && target.closest?.(HOVER_CARD_FAST_SELECTOR)) {
        return true;
      }
      for (const node of rec.addedNodes || []) {
        if (
          node &&
          node.nodeType === 1 &&
          (node.matches?.(HOVER_CARD_FAST_SELECTOR) || node.querySelector?.(HOVER_CARD_FAST_SELECTOR))
        ) {
          return true;
        }
      }
    } catch {
      // ignore detached node selector errors
    }
  }
  return false;
}

function refreshAll() {
  if (!domBootstrapped || isDocumentHydrating(pageWindow, docRef)) return;
  for (const mod of modules) {
    try {
      mod.refresh();
    } catch {
      // keep other modules resilient
    }
  }
}

function scheduleRefresh(delay = 150) {
  if (!domBootstrapped || refreshScheduled) return;
  refreshScheduled = true;
  setTimeout(() => {
    refreshScheduled = false;
    refreshAll();
  }, delay);
}

function openSettings() {
  injectGlobalStyle();
  openSettingsModal({
    onChanged: () => {
      refreshAll();
    },
  });
}

function installSpaRouteHooks() {
  let lastHrefKey = `${location.pathname}${location.search}`;

  const onRouteMaybeChanged = () => {
    try {
      const nextKey = `${location.pathname}${location.search}`;
      if (nextKey === lastHrefKey) return;
      lastHrefKey = nextKey;
      if (!domBootstrapped) return;
      hydrationGate.resetSettle();
      scheduleRefresh(250);
      setTimeout(() => scheduleRefresh(150), 800);
    } catch {
      // never let script errors propagate into host router
    }
  };

  const wrapHistory = (method) => {
    const orig = pageWindow.history && pageWindow.history[method];
    if (typeof orig !== 'function') return;
    pageWindow.history[method] = function patchedHistory() {
      const res = orig.apply(this, arguments);
      onRouteMaybeChanged();
      return res;
    };
  };
  wrapHistory('pushState');
  wrapHistory('replaceState');
  pageWindow.addEventListener('popstate', onRouteMaybeChanged);
  if (typeof window !== 'undefined' && 'onurlchange' in window) {
    window.addEventListener('urlchange', onRouteMaybeChanged);
  }
}

function bootstrapDom() {
  if (domBootstrapped) return;
  domBootstrapped = true;

  injectGlobalStyle();

  const ctx = { openSettings };
  hoverCardMod = initHoverCardModule(ctx);
  modules = [
    initSpaceModule(ctx),
    hoverCardMod,
    initCommentsModule(ctx),
    initVideoModule(ctx),
    initDynamicModule(ctx),
  ];

  installSpaRouteHooks();

  const rootTarget = document.body || document.documentElement;
  if (rootTarget) {
    const mo = new MutationObserver((records) => {
      if (mutationsTouchHoverCard(records) && !isDocumentHydrating(pageWindow, docRef)) {
        try {
          hoverCardMod.refresh();
        } catch {
          // keep observer resilient
        }
      }
      scheduleRefresh();
    });
    mo.observe(rootTarget, { childList: true, subtree: true });
  }

  refreshAll();
  setTimeout(() => scheduleRefresh(150), 800);
}

if (docRef) {
  gmRegisterMenu('打开 Bilibili IP 设置 / 扫码授权', openSettings);
  try {
    pageWindow.__BILI_IP_OPEN_SETTINGS__ = openSettings;
  } catch {
    // ignore read-only window
  }
  hydrationGate.whenReady(bootstrapDom);
}
