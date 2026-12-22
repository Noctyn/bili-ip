/**
 * Userscript entry point.
 * - Installs fetch/XHR passive interceptor immediately at `document-start` (zero DOM mutation).
 * - Starts zero-DOM network prefetching for current video/space/article IP while waiting for
 *   `createHydrationGate` so badges appear immediately once hydration finishes.
 * - Filters noisy player/danmaku mutations and dispatches modules by route.
 */
import { fetchArticlePublishIp, fetchHomeIp, fetchVideoPublishIp } from './core/api.js';
import { getSettings, gmRegisterMenu, pageWindow } from './core/gm.js';
import { createHydrationGate, isDocumentHydrating } from './core/hydration.js';
import { installInterceptor, passiveStore } from './core/interceptor.js';
import { extractBvid } from './core/location.js';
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

let spaceMod = null;
let hoverCardMod = null;
let commentsMod = null;
let videoMod = null;
let dynamicMod = null;
let refreshScheduled = false;
let pendingForceRefresh = false;
let domBootstrapped = false;

const HOVER_CARD_FAST_SELECTOR =
  'bili-user-profile, .bili-user-profile, .user-card-m-exp, .user-card-m, .avatar-panel-popover';
const NOISY_MUTATION_SELECTOR =
  '#bilibili-player, .bpx-player-container, .bpx-player-row-dm-wrap, .bili-danmaku-x-dm, [data-bili-ip-slot]';

/**
 * Pure network prefetch (zero DOM reads/writes) so IP data is already warm in cache
 * by the time SSR hydration completes.
 */
function prefetchCurrentPageIp() {
  if (typeof location === 'undefined') return;
  try {
    const s = getSettings();
    const host = location.hostname;
    const path = location.pathname;

    if (host.startsWith('space.bilibili.com')) {
      if (s.enableSpace && s.accessKey) {
        const m = path.match(/^\/(\d+)/);
        if (m) fetchHomeIp(m[1]).catch(() => {});
      }
      return;
    }

    if (host === 'www.bilibili.com') {
      if (s.enableVideoDetail && /^\/(video|list|bangumi\/play|cheese\/play|festival)\//.test(path)) {
        const bvid = extractBvid(path) || extractBvid(location.href);
        if (bvid) fetchVideoPublishIp({ bvid }).catch(() => {});
        return;
      }
      if (s.enableDynamic) {
        const cvMatch = path.match(/^\/read\/cv(\d+)/i);
        if (cvMatch) {
          fetchArticlePublishIp(cvMatch[1]).catch(() => {});
        }
      }
    }
  } catch {
    // never block page startup
  }
}

function getActiveModules() {
  const host = typeof location !== 'undefined' ? location.hostname : '';
  const path = typeof location !== 'undefined' ? location.pathname : '';
  const active = [];

  if (host.startsWith('space.bilibili.com')) {
    if (spaceMod) active.push(spaceMod);
    if (dynamicMod) active.push(dynamicMod);
    if (commentsMod) active.push(commentsMod);
    return active;
  }

  if (host === 't.bilibili.com') {
    if (dynamicMod) active.push(dynamicMod);
    if (commentsMod) active.push(commentsMod);
    return active;
  }

  if (host === 'search.bilibili.com' || host === 'message.bilibili.com') {
    return active;
  }

  if (host === 'www.bilibili.com') {
    if (videoMod && /^\/(video|list|bangumi\/play|cheese\/play|festival)\//.test(path)) {
      active.push(videoMod);
    }
    if (dynamicMod && (path.startsWith('/opus/') || /^\/read\/cv\d+/i.test(path) || path.startsWith('/v/topic/'))) {
      active.push(dynamicMod);
    }
  }

  if (commentsMod) active.push(commentsMod);
  return active;
}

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

function areAllMutationsNoisy(records) {
  if (!Array.isArray(records) || records.length === 0) return true;
  for (const rec of records) {
    try {
      const target = rec.target;
      if (!target || target.nodeType !== 1) return false;
      if (!target.closest?.(NOISY_MUTATION_SELECTOR)) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function refreshAll({ force = false } = {}) {
  if (!domBootstrapped || isDocumentHydrating(pageWindow, docRef)) return;
  const active = getActiveModules();
  if (force && hoverCardMod) {
    active.push(hoverCardMod);
  }
  for (const mod of active) {
    try {
      mod.refresh({ force });
    } catch {
      // keep other modules resilient
    }
  }
}

function scheduleRefresh(delay = 150, { force = false } = {}) {
  if (!domBootstrapped) return;
  if (force) pendingForceRefresh = true;
  if (refreshScheduled) return;
  refreshScheduled = true;
  setTimeout(() => {
    refreshScheduled = false;
    const useForce = pendingForceRefresh;
    pendingForceRefresh = false;
    refreshAll({ force: useForce });
  }, delay);
}

function openSettings() {
  injectGlobalStyle();
  openSettingsModal({
    onChanged: () => {
      refreshAll({ force: true });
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
      passiveStore.clearReplies();
      prefetchCurrentPageIp();
      if (!domBootstrapped) return;
      hydrationGate.resetSettle();
      scheduleRefresh(250, { force: true });
      setTimeout(() => {
        hydrationGate.canInject();
        scheduleRefresh(150, { force: true });
      }, 800);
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
  spaceMod = initSpaceModule(ctx);
  hoverCardMod = initHoverCardModule(ctx);
  commentsMod = initCommentsModule(ctx);
  videoMod = initVideoModule(ctx);
  dynamicMod = initDynamicModule(ctx);

  installSpaRouteHooks();

  const rootTarget = document.body || document.documentElement;
  if (rootTarget) {
    const mo = new MutationObserver((records) => {
      if (areAllMutationsNoisy(records)) return;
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

  refreshAll({ force: true });
  setTimeout(() => scheduleRefresh(150, { force: true }), 800);
}

if (docRef) {
  prefetchCurrentPageIp();
  gmRegisterMenu('打开 Bilibili IP 设置 / 扫码授权', openSettings);
  try {
    pageWindow.__BILI_IP_OPEN_SETTINGS__ = openSettings;
  } catch {
    // ignore read-only window
  }
  hydrationGate.whenReady(bootstrapDom);
}
