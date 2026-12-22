/**
 * SSR Hydration Gate to prevent mutating Bilibili DOM before Vue 2/3 finishes hydration.
 *
 * Bilibili video pages serve Vue 2 SSR markup (`#app[data-server-rendered="true"]`) and defer
 * loading `video.*.js` (`__INITIAL_STATE__.insertScripts`). Mutating any descendant inside `#app`
 * before `$mount('#app')` finishes triggers a hydration bailout -> `#app` rebuild -> duplicate
 * `BiliHeader` initialization -> 64px blank `#biliMainHeader`.
 */
import { pageWindow } from './gm.js';

const settledDocuments = new WeakSet();

function readVueMarker(obj) {
  if (!obj || (typeof obj !== 'object' && typeof obj !== 'function')) return false;
  return Boolean(obj.__vue__ || obj.__vue_app__ || obj.__vueParentComponent);
}

/**
 * Check if a DOM node carries a mounted Vue 2 or Vue 3 instance.
 * @param {any} node
 * @returns {boolean}
 */
export function hasVueInstance(node) {
  if (!node) return false;
  if (readVueMarker(node)) return true;
  if (node.wrappedJSObject && readVueMarker(node.wrappedJSObject)) return true;
  return false;
}

/**
 * Determine if `host` (or its SSR root `#app`) is still awaiting Vue hydration.
 * Hard gate: returns `true` unconditionally while SSR markers or unmounted deferred scripts persist.
 * @param {Element | null | undefined} host
 * @param {Window | any} [win]
 * @param {Document | any} [doc]
 * @returns {boolean}
 */
export function isHostHydrating(
  host,
  win = pageWindow,
  doc = typeof document !== 'undefined' ? document : null
) {
  if (!doc) return false;
  if (settledDocuments.has(doc)) return false;

  // 1) Host or any ancestor (including traversing ShadowRoot host boundaries) still has Vue 2 SSR marker
  let node = host;
  while (node) {
    if (typeof node.getAttribute === 'function' && node.getAttribute('data-server-rendered') !== null) {
      return true;
    }
    node = node.parentNode || node.host || null;
  }

  const app = typeof doc.getElementById === 'function' ? doc.getElementById('app') : null;
  if (app && typeof app.getAttribute === 'function' && app.getAttribute('data-server-rendered') !== null) {
    return true;
  }

  // 2) Deferred SSR pages (`__INITIAL_STATE__.insertScripts`) must have Vue mounted before DOM edits
  const state = win?.__INITIAL_STATE__;
  const isDeferredSsr = !!(state && Array.isArray(state.insertScripts) && state.insertScripts.length > 0);
  if (isDeferredSsr && app) {
    if (hasVueInstance(app) || hasVueInstance(app.firstElementChild)) {
      return false;
    }
    node = host;
    while (node) {
      if (hasVueInstance(node)) return false;
      node = node.parentNode || node.host || null;
    }
    return true;
  }

  return false;
}

/**
 * Check document-level SSR hydration status.
 * @param {Window | any} [win]
 * @param {Document | any} [doc]
 * @returns {boolean}
 */
export function isDocumentHydrating(
  win = pageWindow,
  doc = typeof document !== 'undefined' ? document : null
) {
  if (!doc) return false;
  if (settledDocuments.has(doc)) return false;
  const app = typeof doc.getElementById === 'function' ? doc.getElementById('app') : null;
  if (app) {
    return isHostHydrating(app, win, doc);
  }
  if (typeof doc.querySelector === 'function' && doc.querySelector('[data-server-rendered]')) {
    return true;
  }
  return false;
}

/**
 * Create a lifecycle gate ensuring load + SSR hydration + brief post-hydration settle
 * all complete before any DOM observers or badge injections run.
 */
export function createHydrationGate({
  win = pageWindow,
  doc = typeof document !== 'undefined' ? document : null,
  postLoadWaitMs = 400,
  settleMs = 600,
  loadFallbackMs = 8000,
  now = () => Date.now(),
} = {}) {
  let pageLoadStamp = doc && doc.readyState === 'complete' ? 0 : -1;
  let domReadyStamp = doc && doc.readyState && doc.readyState !== 'loading' ? now() : 0;
  let hydratedAt = 0;

  const onLoad = () => {
    if (pageLoadStamp < 0) pageLoadStamp = now();
  };
  const onDomReady = () => {
    if (domReadyStamp === 0) domReadyStamp = now();
  };

  if (pageLoadStamp < 0 && win && typeof win.addEventListener === 'function') {
    win.addEventListener('load', onLoad, { once: true });
  }
  if (domReadyStamp === 0 && doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('DOMContentLoaded', onDomReady, { once: true });
  }

  function markLoaded(ts = now()) {
    pageLoadStamp = ts;
  }

  function markDomReady(ts = now()) {
    domReadyStamp = ts;
  }

  function resetSettle() {
    hydratedAt = 0;
    if (doc) settledDocuments.delete(doc);
  }

  function canInject(host = null) {
    if (doc && settledDocuments.has(doc)) {
      return true;
    }
    if (isDocumentHydrating(win, doc) || (host && isHostHydrating(host, win, doc))) {
      hydratedAt = 0;
      return false;
    }

    const t = now();
    const loadReady =
      pageLoadStamp === 0 ||
      (pageLoadStamp > 0 && t - pageLoadStamp >= postLoadWaitMs) ||
      (domReadyStamp > 0 && t - domReadyStamp >= loadFallbackMs);

    if (!loadReady) {
      hydratedAt = 0;
      return false;
    }

    if (hydratedAt === 0) {
      hydratedAt = t;
      return false;
    }

    const ready = t - hydratedAt >= settleMs;
    if (ready && doc && !host) {
      settledDocuments.add(doc);
    }
    return ready;
  }

  function whenReady(callback, pollMs = 200) {
    if (canInject()) {
      callback();
      return () => {};
    }

    let timer = null;
    let done = false;

    const cleanup = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('load', check);
      }
    };

    const check = () => {
      if (done) return;
      if (canInject()) {
        done = true;
        cleanup();
        callback();
      }
    };

    timer = setInterval(check, pollMs);
    if (win && typeof win.addEventListener === 'function') {
      win.addEventListener('load', check, { once: true });
    }

    return () => {
      done = true;
      cleanup();
    };
  }

  return {
    markLoaded,
    markDomReady,
    resetSettle,
    canInject,
    whenReady,
  };
}
