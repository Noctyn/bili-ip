/**
 * Userscript entry point.
 * - Installs fetch/XHR passive interceptor immediately at `document-start`.
 * - Initializes global styles, Tampermonkey menu commands, SPA route listeners,
 *   MutationObserver scheduler, and all page/component modules.
 */
import { gmRegisterMenu, pageWindow } from './core/gm.js';
import { installInterceptor } from './core/interceptor.js';
import { injectGlobalStyle } from './ui/styles.js';
import { openSettingsModal } from './ui/settingsModal.js';
import { initSpaceModule } from './modules/space.js';
import { initHoverCardModule } from './modules/hoverCard.js';
import { initCommentsModule } from './modules/comments.js';
import { initVideoModule } from './modules/video.js';
import { initDynamicModule } from './modules/dynamic.js';
import { initVideoCardsModule } from './modules/videoCards.js';

// 1. Hook network at document-start before page scripts make initial API calls
installInterceptor();

let modules = [];
let refreshScheduled = false;

function refreshAll() {
  for (const mod of modules) {
    try {
      mod.refresh();
    } catch {
      // keep other modules resilient
    }
  }
}

function scheduleRefresh() {
  if (refreshScheduled) return;
  refreshScheduled = true;
  setTimeout(() => {
    refreshScheduled = false;
    refreshAll();
  }, 150);
}

function openSettings() {
  openSettingsModal({
    onChanged: () => {
      refreshAll();
    },
  });
}

function installSpaRouteHooks() {
  const wrapHistory = (method) => {
    const orig = pageWindow.history && pageWindow.history[method];
    if (typeof orig !== 'function') return;
    pageWindow.history[method] = function patchedHistory() {
      const res = orig.apply(this, arguments);
      setTimeout(refreshAll, 250);
      return res;
    };
  };
  wrapHistory('pushState');
  wrapHistory('replaceState');
  pageWindow.addEventListener('popstate', () => setTimeout(refreshAll, 250));
  if (typeof window !== 'undefined' && 'onurlchange' in window) {
    window.addEventListener('urlchange', () => setTimeout(refreshAll, 250));
  }
}

function bootstrapDom() {
  injectGlobalStyle();

  const ctx = { openSettings };
  modules = [
    initSpaceModule(ctx),
    initHoverCardModule(ctx),
    initCommentsModule(ctx),
    initVideoModule(ctx),
    initDynamicModule(ctx),
    initVideoCardsModule(ctx),
  ];

  gmRegisterMenu('打开 Bilibili IP 设置 / 扫码授权', openSettings);
  installSpaRouteHooks();

  // Expose minimal debug/test hook for E2E verification
  try {
    pageWindow.__BILI_IP_OPEN_SETTINGS__ = openSettings;
  } catch {
    // ignore read-only window
  }

  const rootTarget = document.body || document.documentElement;
  if (rootTarget) {
    const mo = new MutationObserver(() => scheduleRefresh());
    mo.observe(rootTarget, { childList: true, subtree: true });
  }

  refreshAll();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapDom, { once: true });
  } else {
    bootstrapDom();
  }
}
