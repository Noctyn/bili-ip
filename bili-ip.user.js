// ==UserScript==
// @name         Bilibili IP 属地增强显示 (区分主页IP与发布IP)
// @namespace    https://github.com/bili-ip/bili-ip
// @version      1.1.1
// @description  为 B 站网页版主页、悬浮卡片、视频详情/推荐卡片、评论区、动态与专栏显示 IP 属地，并严格区分「主页 IP（账号近期常用属地）」与「发布 IP（内容发布时的属地）」
// @author       bili-ip
// @match        https://www.bilibili.com/*
// @match        https://space.bilibili.com/*
// @match        https://t.bilibili.com/*
// @match        https://search.bilibili.com/*
// @match        https://live.bilibili.com/*
// @match        https://message.bilibili.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @grant        window.onurlchange
// @connect      app.bilibili.com
// @connect      api.bilibili.com
// @connect      passport.bilibili.com
// @run-at       document-start
// ==/UserScript==

(() => {
  'use strict';

  // --- src/core/gm.js ---
  /**
   * Tampermonkey GM_* API wrapper with optional test-bridge fallback
   * (`window.__BILI_IP_GM_BRIDGE__`) so the compiled userscript runs identically
   * in Tampermonkey and in Patchright E2E verification.
   */
  const pageWindow =
    typeof unsafeWindow !== 'undefined'
      ? unsafeWindow
      : typeof window !== 'undefined'
        ? window
        : globalThis;

  const MEMORY_STORE = new Map();

  function getBridge() {
    return pageWindow && pageWindow.__BILI_IP_GM_BRIDGE__ ? pageWindow.__BILI_IP_GM_BRIDGE__ : null;
  }

  /**
   * Read persisted setting or cache value.
   * @template T
   * @param {string} key
   * @param {T} defaultValue
   * @returns {T}
   */
  function gmGet(key, defaultValue) {
    const bridge = getBridge();
    if (bridge && typeof bridge.getValue === 'function') {
      const val = bridge.getValue(key);
      return val === undefined ? defaultValue : val;
    }
    if (typeof GM_getValue === 'function') {
      return GM_getValue(key, defaultValue);
    }
    return MEMORY_STORE.has(key) ? MEMORY_STORE.get(key) : defaultValue;
  }

  /**
   * Persist setting or cache value.
   * @param {string} key
   * @param {unknown} value
   */
  function gmSet(key, value) {
    const bridge = getBridge();
    if (bridge && typeof bridge.setValue === 'function') {
      bridge.setValue(key, value);
      return;
    }
    if (typeof GM_setValue === 'function') {
      GM_setValue(key, value);
      return;
    }
    MEMORY_STORE.set(key, value);
  }

  /**
   * Inject CSS stylesheet into the page document.
   * @param {string} css
   */
  function gmAddStyle(css) {
    if (typeof GM_addStyle === 'function') {
      GM_addStyle(css);
      return;
    }
    if (typeof document !== 'undefined') {
      const style = document.createElement('style');
      style.textContent = css;
      (document.head || document.documentElement).appendChild(style);
    }
  }

  /**
   * Register a Tampermonkey menu command.
   * @param {string} title
   * @param {() => void} callback
   */
  function gmRegisterMenu(title, callback) {
    if (typeof GM_registerMenuCommand === 'function') {
      GM_registerMenuCommand(title, callback);
    }
  }

  /**
   * Perform cross-origin HTTP request using GM_xmlhttpRequest or test bridge.
   * Supports text/json/arraybuffer responseType.
   * @param {{
   *   method?: string,
   *   url: string,
   *   headers?: Record<string, string>,
   *   data?: string | Uint8Array | ArrayBuffer,
   *   responseType?: 'text' | 'json' | 'arraybuffer',
   *   timeout?: number,
   *   anonymous?: boolean,
   * }} opts
   * @returns {Promise<{ status: number, responseText: string, response: unknown, headers: string }>}
   */
  function gmRequest(opts) {
    const bridge = getBridge();
    if (bridge && typeof bridge.request === 'function') {
      let payload = opts;
      if (opts.data instanceof Uint8Array) {
        let bin = '';
        for (let i = 0; i < opts.data.length; i++) bin += String.fromCharCode(opts.data[i]);
        payload = { ...opts, dataBase64: btoa(bin), data: undefined };
      }
      return Promise.resolve(bridge.request(payload)).then((res) => {
        if (opts.responseType === 'arraybuffer' && res && typeof res.responseBase64 === 'string') {
          const bin = atob(res.responseBase64);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          return { ...res, response: arr.buffer };
        }
        return res;
      });
    }

    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') {
        reject(new Error('GM_xmlhttpRequest is unavailable'));
        return;
      }
      GM_xmlhttpRequest({
        method: opts.method || 'GET',
        url: opts.url,
        headers: opts.headers || {},
        data: opts.data,
        responseType: opts.responseType || 'text',
        timeout: opts.timeout || 15000,
        anonymous: opts.anonymous !== undefined ? opts.anonymous : true,
        onload(res) {
          resolve({
            status: res.status,
            responseText: res.responseText || '',
            response: res.response,
            headers: res.responseHeaders || '',
          });
        },
        onerror(err) {
          reject(new Error(err?.error || 'GM_xmlhttpRequest network error'));
        },
        ontimeout() {
          reject(new Error('GM_xmlhttpRequest timeout'));
        },
      });
    });
  }
  const DEFAULT_SETTINGS = {
    accessKey: '',
    accessKeyAppKey: '783bbb7264451d82',
    enableSpace: true,
    enableHoverCard: true,
    enableComments: true,
    enableCommentHomeIp: false,
    enableVideoDetail: true,
    enableVideoCards: true,
    enableDynamic: true,
  };

  const SETTINGS_KEY = 'bili_ip_settings_v1';

  /**
   * Load user configuration merged with defaults.
   * @returns {typeof DEFAULT_SETTINGS}
   */
  function getSettings() {
    const saved = gmGet(SETTINGS_KEY, null);
    if (!saved || typeof saved !== 'object') {
      return { ...DEFAULT_SETTINGS };
    }
    return { ...DEFAULT_SETTINGS, ...saved };
  }

  /**
   * Persist partial configuration updates.
   * @param {Partial<typeof DEFAULT_SETTINGS>} partial
   * @returns {typeof DEFAULT_SETTINGS}
   */
  function saveSettings(partial) {
    const next = { ...getSettings(), ...partial };
    gmSet(SETTINGS_KEY, next);
    return next;
  }

  // --- src/core/hydration.js ---
  /**
   * SSR Hydration Gate to prevent mutating Bilibili DOM before Vue 2/3 finishes hydration.
   *
   * Bilibili video pages serve Vue 2 SSR markup (`#app[data-server-rendered="true"]`) and defer
   * loading `video.*.js` (`__INITIAL_STATE__.insertScripts`). Mutating any descendant inside `#app`
   * before `$mount('#app')` finishes triggers a hydration bailout -> `#app` rebuild -> duplicate
   * `BiliHeader` initialization -> 64px blank `#biliMainHeader`.
   */

  function readVueMarker(obj) {
    if (!obj || (typeof obj !== 'object' && typeof obj !== 'function')) return false;
    return Boolean(obj.__vue__ || obj.__vue_app__ || obj.__vueParentComponent);
  }

  /**
   * Check if a DOM node carries a mounted Vue 2 or Vue 3 instance.
   * @param {any} node
   * @returns {boolean}
   */
  function hasVueInstance(node) {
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
  function isHostHydrating(
    host,
    win = pageWindow,
    doc = typeof document !== 'undefined' ? document : null
  ) {
    if (!doc) return false;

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
  function isDocumentHydrating(
    win = pageWindow,
    doc = typeof document !== 'undefined' ? document : null
  ) {
    if (!doc) return false;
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
  function createHydrationGate({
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
    }

    function canInject(host = null) {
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

      return t - hydratedAt >= settleMs;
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

  // --- src/core/location.js ---
  /**
   * IP location text normalization and ID extraction helpers.
   */

  /**
   * Normalize raw Bilibili IP location strings into clean region labels.
   * E.g. "IP属地：广东" -> "广东", "发布于 浙江" -> "浙江".
   * @param {unknown} raw
   * @returns {string}
   */
  function normalizeLocation(raw) {
    if (typeof raw !== 'string') return '';
    let s = raw.trim();
    if (!s) return '';
    s = s.replace(/^(?:IP\s*属地|属地|IP|发布于)\s*[：:\s]*/i, '').trim();
    if (!s || s === 'null' || s === 'undefined') return '';
    return s;
  }

  /**
   * Extract BV ID from a URL or text string.
   * @param {unknown} str
   * @returns {string | null}
   */
  function extractBvid(str) {
    if (typeof str !== 'string' || !str) return null;
    const m = str.match(/BV1[0-9A-Za-z]{9}/);
    return m ? m[0] : null;
  }

  /**
   * Extract numeric user mid from a space URL or profile href.
   * @param {unknown} url
   * @returns {string | null}
   */
  function extractMidFromUrl(url) {
    if (typeof url !== 'string' || !url) return null;
    const m = url.match(/space\.bilibili\.com\/(\d+)/);
    return m ? m[1] : null;
  }

  // --- src/core/cache.js ---
  /**
   * Persistent TTL cache, in-flight promise deduplication, and rate-limited request queue.
   */
  const TTL_HOME_IP = 6 * 60 * 60 * 1000;
  const TTL_VIDEO_IP = 7 * 24 * 60 * 60 * 1000;
  const TTL_DYN_IP = 7 * 24 * 60 * 60 * 1000;

  const CACHE_STORAGE_KEY = 'bili_ip_cache_v1';
  const MAX_PERSISTED_ENTRIES = 600;
  class TtlCache {
    /**
     * @param {{ maxMemory?: number, persist?: boolean }} [opts]
     */
    constructor(opts = {}) {
      this.maxMemory = opts.maxMemory || 1200;
      this.persist = opts.persist !== false;
      this.mem = new Map();
      this.loaded = false;
    }

    _ensureLoaded() {
      if (this.loaded) return;
      this.loaded = true;
      if (!this.persist) return;
      const raw = gmGet(CACHE_STORAGE_KEY, null);
      if (raw && typeof raw === 'object') {
        const now = Date.now();
        for (const [k, entry] of Object.entries(raw)) {
          if (entry && typeof entry === 'object' && entry.exp > now) {
            this.mem.set(k, entry);
          }
        }
      }
    }

    _flush() {
      if (!this.persist) return;
      const now = Date.now();
      const obj = {};
      const entries = [...this.mem.entries()].filter(([, e]) => e.exp > now);
      const slice = entries.slice(-MAX_PERSISTED_ENTRIES);
      for (const [k, e] of slice) {
        obj[k] = e;
      }
      gmSet(CACHE_STORAGE_KEY, obj);
    }

    /**
     * @param {string} key
     * @returns {unknown | undefined}
     */
    get(key) {
      this._ensureLoaded();
      const entry = this.mem.get(key);
      if (!entry) return undefined;
      if (entry.exp <= Date.now()) {
        this.mem.delete(key);
        return undefined;
      }
      // LRU touch
      this.mem.delete(key);
      this.mem.set(key, entry);
      return entry.val;
    }

    /**
     * @param {string} key
     * @param {unknown} val
     * @param {number} ttlMs
     */
    set(key, val, ttlMs) {
      this._ensureLoaded();
      if (this.mem.has(key)) this.mem.delete(key);
      this.mem.set(key, { val, exp: Date.now() + ttlMs });
      while (this.mem.size > this.maxMemory) {
        const firstKey = this.mem.keys().next().value;
        this.mem.delete(firstKey);
      }
      this._flush();
    }

    clear() {
      this.mem.clear();
      this.loaded = true;
      if (this.persist) gmSet(CACHE_STORAGE_KEY, {});
    }
  }
  class RequestQueue {
    /**
     * @param {{ concurrency?: number, intervalMs?: number }} [opts]
     */
    constructor(opts = {}) {
      this.concurrency = opts.concurrency || 3;
      this.intervalMs = opts.intervalMs || 140;
      this.active = 0;
      this.queue = [];
      this.inFlight = new Map();
      this.lastRunAt = 0;
      this.backoffUntil = 0;
    }

    /**
     * Deduplicate identical keys in-flight and schedule within concurrency/rate bounds.
     * @template T
     * @param {string} dedupeKey
     * @param {() => Promise<T>} fn
     * @returns {Promise<T>}
     */
    run(dedupeKey, fn) {
      if (this.inFlight.has(dedupeKey)) {
        return this.inFlight.get(dedupeKey);
      }
      const p = new Promise((resolve, reject) => {
        this.queue.push({ fn, resolve, reject });
        this._drain();
      }).finally(() => {
        this.inFlight.delete(dedupeKey);
      });
      this.inFlight.set(dedupeKey, p);
      return p;
    }

    triggerBackoff(ms) {
      this.backoffUntil = Math.max(this.backoffUntil, Date.now() + ms);
    }

    _drain() {
      if (this.active >= this.concurrency || this.queue.length === 0) return;
      const now = Date.now();
      const waitMs = Math.max(0, this.backoffUntil - now, this.lastRunAt + this.intervalMs - now);
      if (waitMs > 0) {
        setTimeout(() => this._drain(), waitMs);
        return;
      }
      const item = this.queue.shift();
      if (!item) return;
      this.active++;
      this.lastRunAt = Date.now();
      Promise.resolve()
        .then(() => item.fn())
        .then(
          (res) => item.resolve(res),
          (err) => item.reject(err)
        )
        .finally(() => {
          this.active--;
          this._drain();
        });
    }
  }
  const sharedCache = new TtlCache();
  const apiQueue = new RequestQueue({ concurrency: 3, intervalMs: 140 });

  // --- src/core/interceptor.js ---
  /**
   * Passive network interceptor (fetch & XMLHttpRequest at document-start)
   * and structured in-memory store for:
   * - Comments (reply_control.location indexed by rpid + composite fallback keys)
   * - Videos (Related / Ranking / Popular / View pub_location)
   * - Dynamics & Opus (dynId -> mid, bvid, pubLocationText, pubTime)
   * - Hover Card user requests (/x/web-interface/card)
   */

  function normCommentText(txt) {
    if (typeof txt !== 'string') return '';
    return txt.replace(/\s+/g, '').slice(0, 24);
  }

  class PassiveStore {
    constructor() {
      this.replyById = new Map();
      this.replyByMidText = new Map();
      this.replyByMidTime = new Map();
      this.videoLocations = new Map();
      this.dynamics = new Map();
      this.lastHoverCardMid = null;
      this.listeners = new Set();
    }

    onUpdate(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    _emit(kind) {
      for (const fn of this.listeners) {
        try {
          fn(kind);
        } catch {
          // isolate listener errors
        }
      }
    }

    ingestRepliesPayload(json) {
      const data = json?.data;
      if (!data || typeof data !== 'object') return false;
      let count = 0;

      const visit = (item) => {
        if (!item || typeof item !== 'object') return;
        const loc = normalizeLocation(item.reply_control?.location);
        const rpid = item.rpid_str || (item.rpid ? String(item.rpid) : '');
        const mid = item.mid ? String(item.mid) : '';
        const msg = normCommentText(item.content?.message);
        const timeDesc = (item.reply_control?.time_desc || '').trim();

        if (loc) {
          if (rpid) this.replyById.set(rpid, loc);
          if (mid && msg) this.replyByMidText.set(`${mid}|${msg}`, loc);
          if (mid && timeDesc) this.replyByMidTime.set(`${mid}|${timeDesc}`, loc);
          count++;
        }
        if (Array.isArray(item.replies)) {
          for (const sub of item.replies) visit(sub);
        }
      };

      const lists = [data.replies, data.top_replies, data.hots];
      if (data.top?.upper) lists.push([data.top.upper]);
      if (data.root) lists.push([data.root]);
      for (const list of lists) {
        if (Array.isArray(list)) {
          for (const item of list) visit(item);
        }
      }

      if (count > 0) this._emit('reply');
      return count > 0;
    }

    lookupReplyLocation({ rpid, mid, text, timeText }) {
      if (rpid && this.replyById.has(String(rpid))) {
        return this.replyById.get(String(rpid));
      }
      const midStr = mid ? String(mid) : '';
      const normTxt = normCommentText(text);
      if (midStr && normTxt) {
        const k = `${midStr}|${normTxt}`;
        if (this.replyByMidText.has(k)) return this.replyByMidText.get(k);
      }
      const tStr = (timeText || '').trim();
      if (midStr && tStr) {
        const k2 = `${midStr}|${tStr}`;
        if (this.replyByMidTime.has(k2)) return this.replyByMidTime.get(k2);
      }
      return '';
    }

    recordVideoLocation(bvid, rawLocation) {
      const loc = normalizeLocation(rawLocation);
      if (!bvid || !loc) return;
      this.videoLocations.set(bvid, loc);
      sharedCache.set(`vid:${bvid}`, loc, TTL_VIDEO_IP);
    }

    getVideoLocation(bvid) {
      if (!bvid) return '';
      if (this.videoLocations.has(bvid)) return this.videoLocations.get(bvid);
      const c = sharedCache.get(`vid:${bvid}`);
      return typeof c === 'string' ? c : '';
    }

    ingestVideoPayload(url, json) {
      const data = json?.data;
      if (!data) return false;
      let updated = false;
      const ingestItem = (v) => {
        if (!v || typeof v !== 'object') return;
        if (v.bvid && v.pub_location) {
          this.recordVideoLocation(v.bvid, v.pub_location);
          updated = true;
        }
      };
      if (url.includes('/view/detail')) {
        ingestItem(data.View);
        if (Array.isArray(data.Related)) {
          for (const r of data.Related) ingestItem(r);
        }
      } else if (url.includes('/ranking') || url.includes('/popular')) {
        const list = data.list || [];
        if (Array.isArray(list)) {
          for (const r of list) ingestItem(r);
        }
      } else {
        ingestItem(data);
      }
      if (updated) this._emit('video');
      return updated;
    }

    ingestDynamicPayload(json) {
      const data = json?.data;
      if (!data) return false;
      let updated = false;

      const visitDyn = (item) => {
        if (!item || typeof item !== 'object') return;
        const id = item.id_str ? String(item.id_str) : '';
        const auth = item.modules?.module_author;
        const major = item.modules?.module_dynamic?.major;
        const bvid =
          major?.archive?.bvid ||
          extractBvid(major?.archive?.jump_url) ||
          extractBvid(major?.opus?.jump_url) ||
          null;
        const pubLoc = normalizeLocation(auth?.pub_location_text);

        if (id) {
          this.dynamics.set(id, {
            id,
            type: item.type || '',
            mid: auth?.mid ? String(auth.mid) : '',
            name: auth?.name || '',
            pubTime: (auth?.pub_time || '').trim(),
            pubAction: (auth?.pub_action || '').trim(),
            pubLocationText: pubLoc,
            bvid,
          });
          updated = true;
        }
        if (item.orig) visitDyn(item.orig);
      };

      if (Array.isArray(data.items)) {
        for (const it of data.items) visitDyn(it);
      }
      if (data.item) visitDyn(data.item);

      if (updated) this._emit('dynamic');
      return updated;
    }

    ingestUrlAndJson(url, json) {
      if (!url || !json || typeof json !== 'object') return;
      if (url.includes('/x/v2/reply/')) {
        this.ingestRepliesPayload(json);
      } else if (
        url.includes('/x/web-interface/view') ||
        url.includes('/x/web-interface/ranking') ||
        url.includes('/x/web-interface/popular')
      ) {
        this.ingestVideoPayload(url, json);
      } else if (url.includes('/x/polymer/web-dynamic/')) {
        this.ingestDynamicPayload(json);
      }
    }

    trackRequestUrl(url) {
      if (typeof url !== 'string') return;
      if (url.includes('/x/web-interface/card')) {
        const m = url.match(/[?&]mid=(\d+)/);
        if (m) {
          this.lastHoverCardMid = m[1];
          this._emit('hover');
        }
      }
    }
  }
  const passiveStore = new PassiveStore();

  let interceptorInstalled = false;

  function shouldInspectUrl(url) {
    if (typeof url !== 'string') return false;
    return (
      url.includes('/x/v2/reply/') ||
      url.includes('/x/web-interface/view') ||
      url.includes('/x/web-interface/ranking') ||
      url.includes('/x/web-interface/popular') ||
      url.includes('/x/polymer/web-dynamic/') ||
      url.includes('/x/web-interface/card')
    );
  }

  /**
   * Hook fetch and XMLHttpRequest on `pageWindow` at `document-start`.
   */
  function installInterceptor() {
    if (interceptorInstalled || !pageWindow) return;
    interceptorInstalled = true;

    // Hook fetch
    const origFetch = pageWindow.fetch;
    if (typeof origFetch === 'function') {
      pageWindow.fetch = function patchedFetch(input, init) {
        const url = typeof input === 'string' ? input : input?.url || '';
        if (shouldInspectUrl(url)) {
          passiveStore.trackRequestUrl(url);
        }
        const p = origFetch.apply(this, arguments);
        if (shouldInspectUrl(url)) {
          p.then((resp) => {
            if (!resp || typeof resp.clone !== 'function') return;
            resp
              .clone()
              .json()
              .then((json) => passiveStore.ingestUrlAndJson(url, json))
              .catch(() => {});
          }).catch(() => {});
        }
        return p;
      };
    }

    // Hook XMLHttpRequest
    const XHR = pageWindow.XMLHttpRequest;
    if (XHR && XHR.prototype) {
      const origOpen = XHR.prototype.open;
      const origSend = XHR.prototype.send;
      XHR.prototype.open = function patchedOpen(_method, url) {
        this.__biliIpUrl = typeof url === 'string' ? url : String(url || '');
        return origOpen.apply(this, arguments);
      };
      XHR.prototype.send = function patchedSend() {
        const url = this.__biliIpUrl || '';
        if (shouldInspectUrl(url)) {
          passiveStore.trackRequestUrl(url);
          this.addEventListener('load', () => {
            try {
              if (this.responseType === '' || this.responseType === 'text') {
                const json = JSON.parse(this.responseText);
                passiveStore.ingestUrlAndJson(url, json);
              } else if (this.responseType === 'json' && this.response) {
                passiveStore.ingestUrlAndJson(url, this.response);
              }
            } catch {
              // ignore non-JSON responses
            }
          });
        }
        return origSend.apply(this, arguments);
      };
    }
  }

  // --- src/ui/styles.js ---
  /**
   * Native Bilibili-inspired UI styles for Home IP vs Publish IP badges and Shadow DOM injection.
   */
  const BILI_IP_BADGE_CSS = `
  .bili-ip-badge {
    display: inline-flex;
    align-items: center;
    align-self: flex-start;
    width: fit-content;
    gap: 4px;
    padding: 0 6px;
    margin-left: 6px;
    border-radius: 4px;
    font-size: 11.5px;
    font-weight: 400;
    line-height: 17px;
    letter-spacing: 0;
    vertical-align: middle;
    white-space: nowrap;
    user-select: none;
    flex-shrink: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  }

  .bili-ip-badge__icon {
    width: 11px;
    height: 11px;
    flex-shrink: 0;
    display: inline-block;
  }

  /* 1. Home IP (账号近期常用属地) - subtle Bilibili blue micro-tag */
  .bili-ip-badge--home {
    color: #008ac5;
    background-color: rgba(0, 174, 236, 0.09);
    border: 1px solid rgba(0, 174, 236, 0.18);
    font-weight: 500;
  }

  .bili-ip-badge--home .bili-ip-badge__icon {
    color: #00aeec;
  }

  /* 2. Publish IP (内容发布时的属地) - native borderless inline metadata */
  .bili-ip-badge--publish {
    color: var(--text3, #9499a0);
    background-color: transparent;
    border: none;
    padding: 0 3px;
    font-size: 12px;
    line-height: 18px;
  }

  .bili-ip-badge--publish .bili-ip-badge__icon {
    color: #e08938;
  }

  .bili-ip-badge--publish:hover {
    background-color: rgba(148, 153, 160, 0.10);
    color: var(--text2, #61666d);
  }

  /* 3. Auth prompt - subtle ghost chip */
  .bili-ip-badge--auth {
    color: var(--text3, #9499a0);
    background-color: transparent;
    border: 1px dashed rgba(148, 153, 160, 0.36);
    cursor: pointer;
  }

  .bili-ip-badge--auth:hover {
    color: #00aeec;
    border-color: rgba(0, 174, 236, 0.55);
    background-color: rgba(0, 174, 236, 0.08);
  }

  /* Surface: Space Banner frosted glass pill */
  .bili-ip-badge--banner.bili-ip-badge--home {
    background: rgba(0, 0, 0, 0.38);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    color: rgba(255, 255, 255, 0.94);
    border: 1px solid rgba(255, 255, 255, 0.22);
    padding: 1px 7px;
    font-size: 12px;
    line-height: 18px;
  }

  .bili-ip-badge--banner.bili-ip-badge--home .bili-ip-badge__icon {
    color: #23ade5;
  }

  .bili-ip-badge--banner.bili-ip-badge--auth {
    background: rgba(0, 0, 0, 0.28);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    color: rgba(255, 255, 255, 0.85);
    border: 1px dashed rgba(255, 255, 255, 0.34);
    padding: 1px 7px;
    font-size: 12px;
    line-height: 18px;
  }

  .bili-ip-badge--banner.bili-ip-badge--auth:hover {
    background: rgba(0, 174, 236, 0.24);
    border-color: rgba(35, 173, 229, 0.72);
    color: #ffffff;
  }

  /* Surface: Hover Card dedicated metadata row */
  .bili-ip-badge--card-row {
    display: flex;
    align-items: center;
    gap: 5px;
    margin: 6px 0 2px 0;
    padding: 0;
    background: transparent;
    border: none;
    font-size: 12px;
    line-height: 18px;
    font-weight: 400;
    color: var(--text2, #61666d);
  }

  .bili-ip-badge--card-row.bili-ip-badge--home .bili-ip-badge__icon {
    color: #00aeec;
  }

  .bili-ip-badge--card-row.bili-ip-badge--auth {
    color: var(--text3, #9499a0);
    border: none;
    background: transparent;
    padding: 0;
  }

  .bili-ip-badge--card-row.bili-ip-badge--auth:hover {
    color: #00aeec;
    background: transparent;
  }

  /* Surface: Video Card muted footer metadata */
  .bili-ip-badge--card-meta {
    background: transparent;
    border: none;
    padding: 0;
    font-size: 12px;
    line-height: 16px;
    color: var(--text3, #9499a0);
  }

  .bili-ip-badge--card-meta:hover {
    background: transparent;
    color: var(--text2, #61666d);
  }

  /* Compact modifier */
  .bili-ip-badge--compact {
    font-size: 11.5px;
    line-height: 16px;
  }

  .bili-ip-badge--home.bili-ip-badge--compact {
    padding: 0 5px;
    margin-left: 5px;
  }

  .bili-ip-card-row {
    display: inline-flex;
    align-items: center;
    margin-left: 6px;
    flex-shrink: 0;
  }

  .bili-ip-space-header-slot {
    display: inline-flex;
    align-items: center;
    margin-left: 8px;
  }

  /* Keep dynamic author name + Home IP badge on a single horizontal line */
  .bili-dyn-title {
    display: inline-flex !important;
    align-items: center !important;
    flex-wrap: nowrap !important;
    width: fit-content !important;
    max-width: 100%;
    gap: 6px;
  }

  .bili-dyn-title__text {
    width: auto !important;
    flex: 0 1 auto !important;
  }

  .bili-dyn-title > .bili-ip-badge {
    margin-left: 0;
    flex-shrink: 0;
  }

  /* Dark theme support */
  html.night-mode .bili-ip-badge--home:not(.bili-ip-badge--banner):not(.bili-ip-badge--card-row),
  html[data-theme="dark"] .bili-ip-badge--home:not(.bili-ip-badge--banner):not(.bili-ip-badge--card-row),
  html.bili_dark .bili-ip-badge--home:not(.bili-ip-badge--banner):not(.bili-ip-badge--card-row),
  :host([dark]) .bili-ip-badge--home:not(.bili-ip-badge--banner):not(.bili-ip-badge--card-row) {
    color: #5bc6f5;
    background-color: rgba(0, 174, 236, 0.14);
    border-color: rgba(0, 174, 236, 0.24);
  }

  html.night-mode .bili-ip-badge--publish,
  html[data-theme="dark"] .bili-ip-badge--publish,
  html.bili_dark .bili-ip-badge--publish,
  :host([dark]) .bili-ip-badge--publish {
    color: var(--text3, #8d9299);
  }

  html.night-mode .bili-ip-badge--publish .bili-ip-badge__icon,
  html[data-theme="dark"] .bili-ip-badge--publish .bili-ip-badge__icon,
  html.bili_dark .bili-ip-badge--publish .bili-ip-badge__icon,
  :host([dark]) .bili-ip-badge--publish .bili-ip-badge__icon {
    color: #e6a25c;
  }

  html.night-mode .bili-ip-badge--publish:hover,
  html[data-theme="dark"] .bili-ip-badge--publish:hover,
  html.bili_dark .bili-ip-badge--publish:hover,
  :host([dark]) .bili-ip-badge--publish:hover {
    background-color: rgba(255, 255, 255, 0.07);
    color: var(--text2, #c9cdd4);
  }

  html.night-mode .bili-ip-badge--card-row,
  html[data-theme="dark"] .bili-ip-badge--card-row,
  html.bili_dark .bili-ip-badge--card-row,
  :host([dark]) .bili-ip-badge--card-row {
    color: var(--text2, #a2a7ae);
  }

  @media (prefers-color-scheme: dark) {
    .bili-ip-badge--home:not(.bili-ip-badge--banner):not(.bili-ip-badge--card-row) {
      color: #5bc6f5;
      background-color: rgba(0, 174, 236, 0.14);
      border-color: rgba(0, 174, 236, 0.24);
    }
    .bili-ip-badge--publish .bili-ip-badge__icon {
      color: #e6a25c;
    }
    .bili-ip-badge--publish:hover {
      background-color: rgba(255, 255, 255, 0.07);
      color: var(--text2, #c9cdd4);
    }
    .bili-ip-badge--card-row {
      color: var(--text2, #a2a7ae);
    }
  }
  `;

  let globalInjected = false;
  const styledShadows = new WeakSet();
  function injectGlobalStyle() {
    if (globalInjected) return;
    globalInjected = true;
    gmAddStyle(BILI_IP_BADGE_CSS);
  }

  /**
   * Ensure badge CSS is injected inside an open ShadowRoot.
   * @param {ShadowRoot | null | undefined} shadowRoot
   */
  function ensureShadowStyle(shadowRoot) {
    if (!shadowRoot || styledShadows.has(shadowRoot)) return;
    styledShadows.add(shadowRoot);
    try {
      const style = document.createElement('style');
      style.setAttribute('data-bili-ip-style', '1');
      style.textContent = BILI_IP_BADGE_CSS;
      shadowRoot.appendChild(style);
    } catch {
      // ignore closed/read-only shadow roots
    }
  }

  // --- src/core/qr.js ---
  /**
   * Self-contained pure-JS QR code generator (Byte mode, ECC Level M, Versions 1..10)
   * rendering directly to an HTMLCanvasElement.
   * Avoids any third-party QR image CDN requests.
   */

  // GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  }

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = new Uint8Array([1]);
    for (let i = 0; i < degree; i++) {
      const next = new Uint8Array(poly.length + 1);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = new Uint8Array(data.length + ecCount);
    res.set(data, 0);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.subarray(data.length);
  }

  // Version specs for ECC Level M: [version, totalDataCodewords, ecPerBlock, blocksG1, dataPerG1, blocksG2, dataPerG2, alignCoords]
  const QR_M_SPECS = [
    [1, 16, 10, 1, 16, 0, 0, []],
    [2, 28, 16, 1, 28, 0, 0, [6, 18]],
    [3, 44, 26, 1, 44, 0, 0, [6, 22]],
    [4, 64, 18, 2, 32, 0, 0, [6, 26]],
    [5, 86, 24, 2, 43, 0, 0, [6, 30]],
    [6, 108, 16, 4, 27, 0, 0, [6, 34]],
    [7, 124, 18, 4, 31, 0, 0, [6, 22, 38]],
    [8, 154, 22, 2, 38, 2, 39, [6, 24, 42]],
    [9, 182, 22, 3, 36, 2, 37, [6, 26, 46]],
    [10, 216, 26, 4, 43, 1, 44, [6, 28, 50]],
  ];

  function chooseSpec(byteLen) {
    for (const spec of QR_M_SPECS) {
      const version = spec[0];
      const totalData = spec[1];
      const countBits = version <= 9 ? 8 : 16;
      const totalBits = 4 + countBits + byteLen * 8;
      if (totalBits <= totalData * 8) {
        return spec;
      }
    }
    throw new Error('QR payload too long for versions 1-10');
  }

  function buildCodewords(bytes, spec) {
    const [version, totalData, ecPerBlock, b1, d1, b2, d2] = spec;
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) {
        bits.push((val >>> i) & 1);
      }
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);
    const maxBits = totalData * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      let val = 0;
      for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
      dataBytes.push(val);
    }
    const pads = [0xec, 0x11];
    let pIdx = 0;
    while (dataBytes.length < totalData) {
      dataBytes.push(pads[pIdx % 2]);
      pIdx++;
    }

    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < b1; i++) {
      const blk = new Uint8Array(dataBytes.slice(offset, offset + d1));
      offset += d1;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }
    for (let i = 0; i < b2; i++) {
      const blk = new Uint8Array(dataBytes.slice(offset, offset + d2));
      offset += d2;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }

    const out = [];
    const maxDataLen = Math.max(d1, d2);
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) {
        if (i < blk.length) out.push(blk[i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const ec of ecBlocks) {
        out.push(ec[i]);
      }
    }
    return out;
  }

  function drawFinder(grid, reserved, r0, c0) {
    const n = grid.length;
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        reserved[r][c] = true;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        grid[r][c] = inOuter && (onBorder || inInner) ? 1 : 0;
      }
    }
  }

  function drawAlignment(grid, reserved, cr, cc) {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const r = cr + dr;
        const c = cc + dc;
        reserved[r][c] = true;
        grid[r][c] = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0) ? 1 : 0;
      }
    }
  }

  function versionBits(version) {
    let d = version << 12;
    const gen = 0x1f25;
    for (let i = 17; i >= 12; i--) {
      if ((d >>> i) & 1) d ^= gen << (i - 12);
    }
    return (version << 12) | d;
  }

  function placeVersionInfo(grid, reserved, version) {
    if (version < 7) return;
    const n = grid.length;
    const bits = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = (bits >>> i) & 1;
      const r = Math.floor(i / 3);
      const c = n - 11 + (i % 3);
      reserved[r][c] = true;
      grid[r][c] = bit;
      reserved[c][r] = true;
      grid[c][r] = bit;
    }
  }

  function formatBitsForMask(maskId) {
    // ECC M = 00
    const data = (0b00 << 3) | maskId;
    let d = data << 10;
    const gen = 0b10100110111;
    for (let i = 14; i >= 10; i--) {
      if ((d >>> i) & 1) d ^= gen << (i - 10);
    }
    return ((data << 10) | d) ^ 0b101010000010010;
  }

  function placeFormat(grid, reserved, maskId) {
    const n = grid.length;
    const fmt = formatBitsForMask(maskId);
    const bit = (idx) => (fmt >>> idx) & 1;

    // Copy 1 around top-left finder: MSB (bit 14) at (8,0) .. LSB (bit 0) at (0,8)
    const coords1 = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    for (let i = 0; i < 15; i++) {
      const [r, c] = coords1[i];
      reserved[r][c] = true;
      grid[r][c] = bit(14 - i);
    }
    // Copy 2: bit 14..8 at bottom-left (n-1,8)..(n-7,8), bit 7..0 at top-right (8,n-8)..(8,n-1)
    for (let i = 0; i < 7; i++) {
      reserved[n - 1 - i][8] = true;
      grid[n - 1 - i][8] = bit(14 - i);
    }
    for (let i = 0; i < 8; i++) {
      reserved[8][n - 8 + i] = true;
      grid[8][n - 8 + i] = bit(7 - i);
    }
  }

  function penaltyScore(grid) {
    const n = grid.length;
    let score = 0;
    // Rule 1: runs of 5+
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (grid[r][c] === grid[r][c - 1]) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (grid[r][c] === grid[r - 1][c]) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = grid[r][c];
        if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
          score += 3;
        }
      }
    }
    // Rule 4: dark ratio
    let dark = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (grid[r][c]) dark++;
    }
    const pct = (dark * 100) / (n * n);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  const MASK_FNS = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];

  /**
   * Generate a QR matrix (2D array of 0/1) for the given UTF-8 text.
   * @param {string} text
   * @returns {number[][]}
   */
  function encodeQrMatrix(text) {
    const bytes = new TextEncoder().encode(text);
    const spec = chooseSpec(bytes.length);
    const version = spec[0];
    const alignCoords = spec[7];
    const codewords = buildCodewords(bytes, spec);
    const size = version * 4 + 17;

    const base = Array.from({ length: size }, () => new Uint8Array(size));
    const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

    drawFinder(base, reserved, 0, 0);
    drawFinder(base, reserved, 0, size - 7);
    drawFinder(base, reserved, size - 7, 0);

    for (const r of alignCoords) {
      for (const c of alignCoords) {
        if (reserved[r][c]) continue;
        drawAlignment(base, reserved, r, c);
      }
    }

    for (let i = 8; i < size - 8; i++) {
      reserved[6][i] = true;
      base[6][i] = i % 2 === 0 ? 1 : 0;
      reserved[i][6] = true;
      base[i][6] = i % 2 === 0 ? 1 : 0;
    }

    // Dark module
    reserved[4 * version + 9][8] = true;
    base[4 * version + 9][8] = 1;

    // Reserve and place Version Information for versions >= 7 before data placement
    placeVersionInfo(base, reserved, version);

    // Reserve format info area
    placeFormat(base, reserved, 0);

    // Place data bits in zigzag
    const bitStream = [];
    for (const cw of codewords) {
      for (let b = 7; b >= 0; b--) bitStream.push((cw >>> b) & 1);
    }
    let bitIdx = 0;
    let upward = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!reserved[r][c]) {
            base[r][c] = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
          }
        }
      }
      upward = !upward;
    }

    // Pick best mask
    let bestGrid = null;
    let bestScore = Infinity;
    for (let m = 0; m < MASK_FNS.length; m++) {
      const cand = base.map((row) => Array.from(row));
      const fn = MASK_FNS[m];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!reserved[r][c] && fn(r, c)) {
            cand[r][c] ^= 1;
          }
        }
      }
      placeFormat(cand, reserved.map((row) => row.slice()), m);
      const s = penaltyScore(cand);
      if (s < bestScore) {
        bestScore = s;
        bestGrid = cand;
      }
    }
    return bestGrid;
  }

  /**
   * Render a QR code directly onto a <canvas> element.
   * @param {HTMLCanvasElement} canvas
   * @param {string} text
   * @param {number} [pixelSize=220]
   */
  function renderQrToCanvas(canvas, text, pixelSize = 220) {
    const matrix = encodeQrMatrix(text);
    const n = matrix.length;
    const quiet = 4;
    const total = n + quiet * 2;
    const scale = Math.max(4, Math.floor(pixelSize / total));
    const dim = total * scale;
    canvas.width = dim;
    canvas.height = dim;
    canvas.style.width = `${dim}px`;
    canvas.style.height = `${dim}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = '#000000';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
  }

  // --- src/core/md5.js ---
  /**
   * Pure-JS UTF-8 aware RFC 1321 MD5 implementation and Bilibili APP API signer.
   * Verified against bilibili-API-collect/docs/misc/sign/APP.md.
   */

  const MD5_SHIFTS = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];

  const MD5_K = Array.from({ length: 64 }, (_, i) =>
    Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0
  );

  function utf8Bytes(str) {
    return new TextEncoder().encode(str);
  }

  /**
   * Compute lowercase hexadecimal MD5 digest of a UTF-8 string.
   * @param {string} input
   * @returns {string}
   */
  function md5(input) {
    const bytes = utf8Bytes(String(input));
    const bitLen = bytes.length * 8;
    const padLen = ((56 - ((bytes.length + 1) % 64)) + 64) % 64;
    const buf = new Uint8Array(bytes.length + 1 + padLen + 8);
    buf.set(bytes, 0);
    buf[bytes.length] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(buf.length - 8, bitLen >>> 0, true);
    view.setUint32(buf.length - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

    let a0 = 0x67452301;
    let b0 = 0xefcdab89;
    let c0 = 0x98badcfe;
    let d0 = 0x10325476;

    for (let offset = 0; offset < buf.length; offset += 64) {
      const M = new Uint32Array(16);
      for (let j = 0; j < 16; j++) {
        M[j] = view.getUint32(offset + j * 4, true);
      }
      let A = a0;
      let B = b0;
      let C = c0;
      let D = d0;
      for (let i = 0; i < 64; i++) {
        let F;
        let g;
        if (i < 16) {
          F = (B & C) | (~B & D);
          g = i;
        } else if (i < 32) {
          F = (D & B) | (~D & C);
          g = (5 * i + 1) % 16;
        } else if (i < 48) {
          F = B ^ C ^ D;
          g = (3 * i + 5) % 16;
        } else {
          F = C ^ (B | ~D);
          g = (7 * i) % 16;
        }
        F = (F + A + MD5_K[i] + M[g]) >>> 0;
        A = D;
        D = C;
        C = B;
        const s = MD5_SHIFTS[i];
        B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
      }
      a0 = (a0 + A) >>> 0;
      b0 = (b0 + B) >>> 0;
      c0 = (c0 + C) >>> 0;
      d0 = (d0 + D) >>> 0;
    }

    const out = [a0, b0, c0, d0]
      .map((w) => {
        let hex = '';
        for (let i = 0; i < 4; i++) {
          hex += ((w >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
        }
        return hex;
      })
      .join('');
    return out;
  }

  /**
   * Sign query parameters using Bilibili APP API signature algorithm.
   * @param {Record<string, string | number>} params
   * @param {string} appkey
   * @param {string} appsec
   * @returns {string} URL-encoded query string including appkey and sign
   */
  function appSign(params, appkey, appsec) {
    const entries = Object.entries({ ...params, appkey })
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => [String(k), String(v)])
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

    const sp = new URLSearchParams();
    for (const [k, v] of entries) {
      sp.append(k, v);
    }
    const query = sp.toString();
    const sign = md5(query + appsec);
    sp.append('sign', sign);
    return sp.toString();
  }

  // --- src/core/protobuf.js ---
  /**
   * Minimal pure-JS Protobuf wire encoder/decoder for Bilibili gRPC
   * (`bilibili.app.dynamic.v2.Dynamic/DynDetail` and metadata headers).
   */
  function pbVarint(n) {
    let v = BigInt(n);
    const out = [];
    while (true) {
      const b = Number(v & 0x7fn);
      v >>= 7n;
      if (v > 0n) {
        out.push(b | 0x80);
      } else {
        out.push(b);
        break;
      }
    }
    return new Uint8Array(out);
  }
  function pbConcat(...parts) {
    const total = parts.reduce((acc, p) => acc + p.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    for (const p of parts) {
      out.set(p, off);
      off += p.length;
    }
    return out;
  }
  function pbBytes(fieldNo, bytes) {
    return pbConcat(pbVarint((fieldNo << 3) | 2), pbVarint(bytes.length), bytes);
  }
  function pbStr(fieldNo, str) {
    return pbBytes(fieldNo, new TextEncoder().encode(str));
  }
  function pbInt(fieldNo, val) {
    return pbConcat(pbVarint((fieldNo << 3) | 0), pbVarint(val));
  }
  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  /**
   * Frame a protobuf payload into a gRPC-over-HTTP2/HTTP1.1 message (5-byte prefix).
   * @param {Uint8Array} payload
   * @returns {Uint8Array}
   */
  function grpcFrame(payload) {
    const framed = new Uint8Array(5 + payload.length);
    framed[0] = 0;
    new DataView(framed.buffer).setUint32(1, payload.length, false);
    framed.set(payload, 5);
    return framed;
  }

  /**
   * Read a single varint at offset, returning [value, nextOffset].
   */
  function readVarint(buf, offset) {
    let res = 0n;
    let shift = 0n;
    let i = offset;
    while (i < buf.length) {
      const b = buf[i++];
      res |= BigInt(b & 0x7f) << shift;
      if ((b & 0x80) === 0) return [res, i];
      shift += 7n;
    }
    throw new Error('Truncated varint');
  }

  /**
   * Parse raw protobuf fields into a list of { fieldNo, wireType, value }.
   * @param {Uint8Array} buf
   * @returns {Array<{ fieldNo: number, wireType: number, value: bigint | Uint8Array }>}
   */
  function pbDecodeFields(buf) {
    const fields = [];
    let i = 0;
    while (i < buf.length) {
      const [tag, nextI] = readVarint(buf, i);
      i = nextI;
      const fieldNo = Number(tag >> 3n);
      const wireType = Number(tag & 7n);
      if (wireType === 0) {
        const [val, n] = readVarint(buf, i);
        fields.push({ fieldNo, wireType, value: val });
        i = n;
      } else if (wireType === 1) {
        fields.push({ fieldNo, wireType, value: buf.subarray(i, i + 8) });
        i += 8;
      } else if (wireType === 2) {
        const [len, n] = readVarint(buf, i);
        const end = n + Number(len);
        fields.push({ fieldNo, wireType, value: buf.subarray(n, end) });
        i = end;
      } else if (wireType === 5) {
        fields.push({ fieldNo, wireType, value: buf.subarray(i, i + 4) });
        i += 4;
      } else {
        break;
      }
    }
    return fields;
  }

  /**
   * Extract `ptime_location_text` from a `DynDetailReply` gRPC body.
   * Structure from grpc_api/bilibili/app/dynamic/v2/dynamic.proto:
   *   DynDetailReply { DynamicItem item = 1; }
   *   DynamicItem { repeated Module modules = 3; }
   *   Module { ModuleAuthor module_author = 2; } // module_type = 1
   *   ModuleAuthor { string ptime_location_text = 14; }
   * @param {ArrayBuffer | Uint8Array} rawBuffer
   * @returns {string}
   */
  function extractDynDetailLocationFromGrpc(rawBuffer) {
    const raw = rawBuffer instanceof Uint8Array ? rawBuffer : new Uint8Array(rawBuffer);
    if (raw.length < 5) return '';
    const compressed = raw[0];
    const msgLen = new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint32(1, false);
    if (compressed !== 0 || 5 + msgLen > raw.length) return '';
    const msg = raw.subarray(5, 5 + msgLen);
    const replyFields = pbDecodeFields(msg);
    const itemField = replyFields.find((f) => f.fieldNo === 1 && f.wireType === 2);
    if (!itemField) return '';
    const itemFields = pbDecodeFields(itemField.value);
    for (const modField of itemFields) {
      if (modField.fieldNo !== 3 || modField.wireType !== 2) continue;
      const modFields = pbDecodeFields(modField.value);
      const authorField = modFields.find((f) => f.fieldNo === 2 && f.wireType === 2);
      if (!authorField) continue;
      const authorFields = pbDecodeFields(authorField.value);
      const locField = authorFields.find((f) => f.fieldNo === 14 && f.wireType === 2);
      if (locField) {
        return new TextDecoder().decode(locField.value);
      }
    }
    return '';
  }

  // --- src/core/api.js ---
  /**
   * Bilibili IP APIs:
   * - Home IP (账号近期常用 IP 属地): app.bilibili.com/x/v2/space (requires access_key)
   * - Video Publish IP (视频投稿时的发布 IP 属地): app.bilibili.com/x/v2/view (no access_key needed)
   * - Dynamic Publish IP (动态/图文发布时的 IP 属地): api.bilibili.com/x/v2/dynamic/dyn/space & gRPC DynDetail
   * - TV QR Login for access_key acquisition
   */
  const APP_KEY_PINK = '1d8b6e7d45233436';
  const APP_SEC_PINK = '560c52ccd288fed045859ed18bffd973';
  const APP_KEY_LOGIN = '783bbb7264451d82';
  const APP_SEC_LOGIN = '2653583c8873dea268ab9386918b1d65';

  const APP_UA =
    'Mozilla/5.0 BiliDroid/9.22.0 (bbcallen@gmail.com) os/android model/Pixel 7 mobi_app/android build/9220300 channel/bili innerVer/9220310 osVer/14 network/2';

  function parseJsonSafe(text) {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  function getAppSecForKey(appkey) {
    if (appkey === APP_KEY_LOGIN) return APP_SEC_LOGIN;
    if (appkey === '4409e2ce8ffd12b8') return '59b43e04ad6965f34319062b478f83dd';
    return APP_SEC_PINK;
  }

  /**
   * Extract Home IP from `app.bilibili.com/x/v2/space` response JSON.
   * @param {Record<string, any>} data
   * @returns {string}
   */
  function parseSpaceTagLocation(data) {
    const card = data?.data?.card;
    if (!card) return '';
    const tags = [
      ...(Array.isArray(card.space_tag) ? card.space_tag : []),
      ...(Array.isArray(card.space_tag_bottom) ? card.space_tag_bottom : []),
    ];
    for (const tag of tags) {
      if (tag && tag.type === 'location' && tag.title) {
        const loc = normalizeLocation(tag.title);
        if (loc) return loc;
      }
    }
    return '';
  }

  /**
   * Fetch a user's Home IP (账号近期常用 IP 属地).
   * Returns `{ status: 'ok' | 'no_auth' | 'auth_invalid' | 'empty' | 'error', location: string, message?: string }`.
   * NEVER falls back to Publish IP so the two concepts are never conflated.
   * @param {string | number} mid
   * @returns {Promise<{ status: string, location: string, message?: string }>}
   */
  async function fetchHomeIp(mid) {
    const midStr = String(mid || '').trim();
    if (!midStr || !/^\d+$/.test(midStr)) {
      return { status: 'error', location: '' };
    }

    const settings = getSettings();
    const accessKey = (settings.accessKey || '').trim();
    if (!accessKey) {
      return { status: 'no_auth', location: '' };
    }

    const cacheKey = `home:${midStr}`;
    const cached = sharedCache.get(cacheKey);
    if (cached && typeof cached === 'object') {
      return cached;
    }

    return apiQueue.run(cacheKey, async () => {
      const again = sharedCache.get(cacheKey);
      if (again && typeof again === 'object') return again;

      const appkeysToTry = [
        [APP_KEY_PINK, APP_SEC_PINK],
        [settings.accessKeyAppKey || APP_KEY_LOGIN, getAppSecForKey(settings.accessKeyAppKey || APP_KEY_LOGIN)],
      ];

      for (let idx = 0; idx < appkeysToTry.length; idx++) {
        const [ak, asec] = appkeysToTry[idx];
        const qs = appSign(
          {
            access_key: accessKey,
            vmid: midStr,
            build: 9220300,
            mobi_app: 'android',
            platform: 'android',
            channel: 'bili',
            c_locale: 'zh_CN',
            s_locale: 'zh_CN',
            local_time: 8,
            ts: Math.floor(Date.now() / 1000),
          },
          ak,
          asec
        );

        let res;
        try {
          res = await gmRequest({
            method: 'GET',
            url: `https://app.bilibili.com/x/v2/space?${qs}`,
            headers: { 'User-Agent': APP_UA },
            anonymous: true,
          });
        } catch (err) {
          return { status: 'error', location: '', message: err.message };
        }

        const json = parseJsonSafe(res.responseText);
        if (!json) {
          return { status: 'error', location: '' };
        }

        if (json.code === -412 || json.code === -799 || res.status === 412) {
          apiQueue.triggerBackoff(15000);
          return { status: 'error', location: '', message: `rate limited (${json.code})` };
        }

        if (json.code === -663 && idx === 0) {
          continue;
        }

        if (json.code === -101 || json.code === -663) {
          return { status: 'auth_invalid', location: '', message: json.message || String(json.code) };
        }

        if (json.code !== 0) {
          return { status: 'error', location: '', message: json.message || String(json.code) };
        }

        const loc = parseSpaceTagLocation(json);
        const out = loc
          ? { status: 'ok', location: loc }
          : { status: 'empty', location: '' };
        sharedCache.set(cacheKey, out, TTL_HOME_IP);
        return out;
      }

      return { status: 'auth_invalid', location: '' };
    });
  }

  /**
   * Fetch a video's Publish IP (`pub_location`) using `app.bilibili.com/x/v2/view`.
   * Does NOT require access_key or Cookie.
   * @param {{ bvid?: string, aid?: string | number }} idObj
   * @returns {Promise<string>}
   */
  async function fetchVideoPublishIp(idObj) {
    const bvid = idObj?.bvid ? String(idObj.bvid).trim() : '';
    const aid = idObj?.aid ? String(idObj.aid).trim() : '';
    const idKey = bvid || (aid ? `av${aid}` : '');
    if (!idKey) return '';

    const cacheKey = `vid:${idKey}`;
    const cached = sharedCache.get(cacheKey);
    if (typeof cached === 'string') return cached;

    return apiQueue.run(cacheKey, async () => {
      const again = sharedCache.get(cacheKey);
      if (typeof again === 'string') return again;

      const params = {
        build: 9220300,
        mobi_app: 'android',
        platform: 'android',
        ts: Math.floor(Date.now() / 1000),
      };
      if (bvid) params.bvid = bvid;
      else params.aid = aid;

      const qs = appSign(params, APP_KEY_PINK, APP_SEC_PINK);
      try {
        const res = await gmRequest({
          method: 'GET',
          url: `https://app.bilibili.com/x/v2/view?${qs}`,
          headers: { 'User-Agent': APP_UA },
          anonymous: true,
        });
        const json = parseJsonSafe(res.responseText);
        if (!json) return '';
        if (json.code === -412 || json.code === -799 || res.status === 412) {
          apiQueue.triggerBackoff(15000);
          return '';
        }
        if (json.code !== 0) return '';
        const loc = normalizeLocation(json.data?.pub_location);
        sharedCache.set(cacheKey, loc, TTL_VIDEO_IP);
        return loc;
      } catch {
        return '';
      }
    });
  }

  /**
   * Fetch Opus/Dynamic detail via web-dynamic API (used on SSR Opus pages where no XHR fires).
   * @param {string} opusId
   * @returns {Promise<{ mid: string, pubLocationText: string, bvid: string | null } | null>}
   */
  async function fetchOpusDetail(opusId) {
    const idStr = String(opusId || '').trim();
    if (!idStr) return null;
    const cacheKey = `opus:${idStr}`;
    const cached = sharedCache.get(cacheKey);
    if (cached && typeof cached === 'object') return cached;

    return apiQueue.run(cacheKey, async () => {
      const again = sharedCache.get(cacheKey);
      if (again && typeof again === 'object') return again;
      try {
        const res = await gmRequest({
          method: 'GET',
          url: `https://api.bilibili.com/x/polymer/web-dynamic/v1/detail?id=${encodeURIComponent(idStr)}&features=itemOpusStyle`,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Referer': `https://www.bilibili.com/opus/${idStr}`,
          },
          anonymous: true,
        });
        const json = parseJsonSafe(res.responseText);
        const item = json?.data?.item;
        if (!item) return null;
        const auth = item.modules?.module_author;
        const major = item.modules?.module_dynamic?.major;
        const out = {
          mid: auth?.mid ? String(auth.mid) : '',
          pubLocationText: normalizeLocation(auth?.pub_location_text),
          bvid: major?.archive?.bvid || null,
        };
        sharedCache.set(cacheKey, out, TTL_HOME_IP);
        return out;
      } catch {
        return null;
      }
    });
  }

  /**
   * Fetch dynamic Publish IP via `api.bilibili.com/x/v2/dynamic/dyn/space` (requires access_key).
   * Caches all returned dynamics for `hostMid` in one batch.
   * @param {string | number} hostMid
   * @returns {Promise<Record<string, string>>} map of dynId -> normalized location
   */
  async function fetchDynamicSpacePublishIps(hostMid) {
    const midStr = String(hostMid || '').trim();
    const accessKey = (getSettings().accessKey || '').trim();
    if (!midStr || !accessKey) return {};

    const batchKey = `dynspace:${midStr}`;
    const cachedBatch = sharedCache.get(batchKey);
    if (cachedBatch && typeof cachedBatch === 'object') return cachedBatch;

    return apiQueue.run(batchKey, async () => {
      const again = sharedCache.get(batchKey);
      if (again && typeof again === 'object') return again;

      const qs = appSign(
        {
          access_key: accessKey,
          host_uid: midStr,
          local_time: 8,
          build: 9220300,
          mobi_app: 'android',
          platform: 'android',
          ts: Math.floor(Date.now() / 1000),
        },
        APP_KEY_PINK,
        APP_SEC_PINK
      );

      try {
        const res = await gmRequest({
          method: 'GET',
          url: `https://api.bilibili.com/x/v2/dynamic/dyn/space?${qs}`,
          headers: { 'User-Agent': APP_UA },
          anonymous: true,
        });
        const json = parseJsonSafe(res.responseText);
        if (!json || json.code !== 0) return {};
        const out = {};
        const list = json.data?.list;
        if (Array.isArray(list)) {
          for (const item of list) {
            const dynId = item?.extend?.dyn_id_str;
            if (!dynId) continue;
            const mods = Array.isArray(item.modules) ? item.modules : [];
            for (const mod of mods) {
              const loc = normalizeLocation(mod?.module_author?.ptime_location_text);
              if (loc) {
                out[dynId] = loc;
                sharedCache.set(`dyn:${dynId}`, loc, TTL_DYN_IP);
              }
            }
          }
        }
        sharedCache.set(batchKey, out, TTL_HOME_IP);
        return out;
      } catch {
        return {};
      }
    });
  }

  /**
   * Fetch single dynamic/opus Publish IP via gRPC `Dynamic/DynDetail` (requires access_key).
   * @param {string} dynId
   * @returns {Promise<string>}
   */
  async function fetchDynamicDetailGrpc(dynId) {
    const idStr = String(dynId || '').trim();
    if (!idStr) return '';
    const cacheKey = `dyn:${idStr}`;
    const cached = sharedCache.get(cacheKey);
    if (typeof cached === 'string') return cached;

    const accessKey = (getSettings().accessKey || '').trim();
    if (!accessKey) return '';

    return apiQueue.run(`grpc:${cacheKey}`, async () => {
      const again = sharedCache.get(cacheKey);
      if (typeof again === 'string') return again;

      const buvid = 'XY1234567890ABCDEF1234567890ABCDEF123';
      const metadataBin = new Uint8Array([
        ...pbStr(1, accessKey),
        ...pbStr(2, 'android'),
        ...pbInt(4, 9220300),
        ...pbStr(5, 'bili'),
        ...pbStr(6, buvid),
        ...pbStr(7, 'android'),
      ]);
      const deviceBin = new Uint8Array([
        ...pbInt(1, 1),
        ...pbInt(2, 9220300),
        ...pbStr(3, buvid),
        ...pbStr(4, 'android'),
        ...pbStr(5, 'android'),
        ...pbStr(7, 'bili'),
        ...pbStr(8, 'Google'),
        ...pbStr(9, 'Pixel 7'),
        ...pbStr(10, '14'),
        ...pbStr(13, '9.22.0'),
      ]);
      const fawkesBin = new Uint8Array([...pbStr(1, 'android'), ...pbStr(2, 'prod')]);
      const networkBin = pbInt(1, 2);
      const localeBin = new Uint8Array([
        ...pbStr(1, new Uint8Array([...pbStr(1, 'zh'), ...pbStr(3, 'CN')])),
        ...pbStr(2, new Uint8Array([...pbStr(1, 'zh'), ...pbStr(3, 'CN')])),
      ]);

      const reqPb = new Uint8Array([...pbStr(2, idStr), ...pbInt(6, 8)]);
      const body = grpcFrame(reqPb);

      try {
        const res = await gmRequest({
          method: 'POST',
          url: 'https://app.bilibili.com/bilibili.app.dynamic.v2.Dynamic/DynDetail',
          headers: {
            'Content-Type': 'application/grpc',
            'Accept-Encoding': 'identity',
            'User-Agent': APP_UA,
            'authorization': `identify_v1 ${accessKey}`,
            'x-bili-metadata-bin': bytesToBase64(metadataBin),
            'x-bili-device-bin': bytesToBase64(deviceBin),
            'x-bili-fawkes-req-bin': bytesToBase64(fawkesBin),
            'x-bili-network-bin': bytesToBase64(networkBin),
            'x-bili-locale-bin': bytesToBase64(localeBin),
            'x-bili-restriction-bin': '',
            'x-bili-exps-bin': '',
            'x-bili-aurora-eid': '',
            'x-bili-mid': '0',
            'x-bili-aurora-zone': '',
            'x-bili-trace-id': '11111111111111111111111111111111:1111111111111111:0:0',
            'buvid': buvid,
            'bili-http-engine': 'cronet',
          },
          data: body,
          responseType: 'arraybuffer',
          anonymous: true,
        });

        if (!res.response) return '';
        const rawLoc = extractDynDetailLocationFromGrpc(res.response);
        const loc = normalizeLocation(rawLoc);
        sharedCache.set(cacheKey, loc, TTL_DYN_IP);
        return loc;
      } catch {
        return '';
      }
    });
  }

  /**
   * Generate a TV/App QR login session to obtain an access_key.
   * Uses APP_KEY_LOGIN (783bbb7264451d82) per docs/login/login_action/QR.md.
   * @returns {Promise<{ url: string, authCode: string }>}
   */
  async function tvQrGenerate() {
    const qs = appSign(
      {
        local_id: '0',
        ts: Math.floor(Date.now() / 1000),
      },
      APP_KEY_LOGIN,
      APP_SEC_LOGIN
    );
    const res = await gmRequest({
      method: 'POST',
      url: 'https://passport.bilibili.com/x/passport-tv-login/qrcode/auth_code',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': APP_UA,
      },
      data: qs,
      anonymous: true,
    });
    const json = parseJsonSafe(res.responseText);
    if (!json || json.code !== 0 || !json.data?.auth_code) {
      throw new Error(json?.message || `QR generate failed (${res.status})`);
    }
    return { url: json.data.url, authCode: json.data.auth_code };
  }

  /**
   * Poll TV QR login status.
   * @param {string} authCode
   * @returns {Promise<{ status: 'waiting' | 'scanned' | 'expired' | 'success' | 'error', accessKey?: string, mid?: number, message?: string }>}
   */
  async function tvQrPoll(authCode) {
    const qs = appSign(
      {
        auth_code: authCode,
        local_id: '0',
        ts: Math.floor(Date.now() / 1000),
      },
      APP_KEY_LOGIN,
      APP_SEC_LOGIN
    );
    const res = await gmRequest({
      method: 'POST',
      url: 'https://passport.bilibili.com/x/passport-tv-login/qrcode/poll',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': APP_UA,
      },
      data: qs,
      anonymous: true,
    });
    const json = parseJsonSafe(res.responseText);
    if (!json) return { status: 'error', message: 'Invalid response' };
    if (json.code === 0 && json.data?.access_token) {
      saveSettings({
        accessKey: json.data.access_token,
        accessKeyAppKey: APP_KEY_LOGIN,
      });
      return {
        status: 'success',
        accessKey: json.data.access_token,
        mid: json.data.mid,
      };
    }
    if (json.code === 86039) return { status: 'waiting', message: json.message };
    if (json.code === 86090) return { status: 'scanned', message: json.message };
    if (json.code === 86038) return { status: 'expired', message: json.message };
    return { status: 'error', message: json.message || String(json.code) };
  }

  /**
   * Verify whether an access_key is accepted by `app.bilibili.com/x/v2/space`.
   * @param {string} accessKey
   * @returns {Promise<{ ok: boolean, location: string, message: string }>}
   */
  async function verifyAccessKey(accessKey) {
    const key = (accessKey || '').trim();
    if (!key) return { ok: false, location: '', message: 'access_key 为空' };
    const qs = appSign(
      {
        access_key: key,
        vmid: 946974,
        build: 9220300,
        mobi_app: 'android',
        platform: 'android',
        channel: 'bili',
        c_locale: 'zh_CN',
        s_locale: 'zh_CN',
        local_time: 8,
        ts: Math.floor(Date.now() / 1000),
      },
      APP_KEY_PINK,
      APP_SEC_PINK
    );
    const res = await gmRequest({
      method: 'GET',
      url: `https://app.bilibili.com/x/v2/space?${qs}`,
      headers: { 'User-Agent': APP_UA },
      anonymous: true,
    });
    const json = parseJsonSafe(res.responseText);
    if (!json) return { ok: false, location: '', message: '响应解析失败' };
    if (json.code !== 0) {
      return { ok: false, location: '', message: `错误 ${json.code}: ${json.message || ''}` };
    }
    const loc = parseSpaceTagLocation(json);
    return {
      ok: true,
      location: loc,
      message: loc ? `验证成功，示例主页 IP：${loc}` : '接口返回成功，但未返回 space_tag 属地（请确认账号权限）',
    };
  }

  // --- src/ui/settingsModal.js ---
  /**
   * Shadow-DOM-isolated Settings & TV QR Authorization Modal.
   * Adapts to Bilibili light/dark theme, uses native Bilibili #00aeec toggle switches,
   * and keeps the QR canvas crisp on a high-contrast white padded card.
   */

  const MODAL_HOST_ID = 'bili-ip-settings-modal-host';

  function isBiliDarkTheme() {
    const html = document.documentElement;
    if (
      html.classList.contains('night-mode') ||
      html.classList.contains('bili_dark') ||
      html.getAttribute('data-theme') === 'dark'
    ) {
      return true;
    }
    try {
      const bg = getComputedStyle(document.body).backgroundColor;
      const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (m) {
        const lum = 0.2126 * +m[1] + 0.7152 * +m[2] + 0.0722 * +m[3];
        if (lum < 90) return true;
      }
    } catch {
      // ignore
    }
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  }

  const MODAL_CSS = `
  :host {
    all: initial;
    font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  }
  .backdrop {
    --bg: #ffffff;
    --bg-soft: #f6f7f8;
    --bg-card: #fafafa;
    --bg-input: #ffffff;
    --text1: #18191c;
    --text2: #61666d;
    --text3: #9499a0;
    --line: #e3e5e7;
    --border-input: #c9ccd0;
    --brand: #00aeec;
    --brand-hover: #009bd4;
    --switch-off: #cfd3d8;
    position: fixed;
    inset: 0;
    z-index: 2147483640;
    background: rgba(0, 0, 0, 0.56);
    backdrop-filter: blur(3px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }
  .backdrop[data-theme="dark"] {
    --bg: #1f2023;
    --bg-soft: #292b2f;
    --bg-card: #25272b;
    --bg-input: #18191c;
    --text1: #e7e9eb;
    --text2: #a2a7ae;
    --text3: #7f848c;
    --line: #34373c;
    --border-input: #42464d;
    --switch-off: #4a4e56;
  }
  .panel {
    width: 468px;
    max-width: 96vw;
    max-height: 90vh;
    overflow-y: auto;
    background: var(--bg);
    color: var(--text1);
    border: 1px solid var(--line);
    border-radius: 12px;
    box-shadow: 0 20px 54px rgba(0, 0, 0, 0.32);
    padding: 18px 22px;
    box-sizing: border-box;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--line);
  }
  .title {
    font-size: 15px;
    font-weight: 600;
    margin: 0;
    color: var(--text1);
  }
  .close-btn {
    border: none;
    background: transparent;
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
    color: var(--text2);
    padding: 4px 8px;
    border-radius: 6px;
  }
  .close-btn:hover {
    background: var(--bg-soft);
    color: var(--text1);
  }
  .section {
    margin-bottom: 16px;
  }
  .section-title {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text2);
    margin: 0 0 8px 0;
  }
  .legend {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 8px 10px;
    align-items: center;
    font-size: 12px;
    color: var(--text2);
    background: var(--bg-soft);
    padding: 10px 12px;
    border-radius: 8px;
    margin-bottom: 14px;
  }
  .pill-home {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: #008ac5;
    background: rgba(0, 174, 236, 0.11);
    border: 1px solid rgba(0, 174, 236, 0.22);
    padding: 0 6px;
    line-height: 18px;
    border-radius: 4px;
    font-size: 11.5px;
    font-weight: 500;
    width: fit-content;
  }
  .backdrop[data-theme="dark"] .pill-home {
    color: #5bc6f5;
    background: rgba(0, 174, 236, 0.15);
    border-color: rgba(0, 174, 236, 0.28);
  }
  .pill-pub {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: var(--text2);
    padding: 0 4px;
    line-height: 18px;
    font-size: 12px;
    width: fit-content;
  }
  .pill-pub-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #e08938;
    display: inline-block;
  }
  .auth-box {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 12px;
    background: var(--bg-card);
  }
  .auth-status {
    font-size: 12px;
    color: var(--text2);
    margin-bottom: 10px;
    line-height: 1.5;
  }
  .row {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  input[type="text"] {
    flex: 1;
    min-width: 170px;
    padding: 7px 10px;
    border: 1px solid var(--border-input);
    border-radius: 6px;
    background: var(--bg-input);
    color: var(--text1);
    font-size: 12.5px;
    outline: none;
    box-sizing: border-box;
  }
  input[type="text"]::placeholder {
    color: var(--text3);
  }
  input[type="text"]:focus {
    border-color: var(--brand);
  }
  .btn {
    padding: 7px 12px;
    border-radius: 6px;
    border: 1px solid var(--border-input);
    background: var(--bg-input);
    color: var(--text1);
    font-size: 12.5px;
    cursor: pointer;
    font-weight: 500;
    transition: background-color 0.15s ease, border-color 0.15s ease;
  }
  .btn:hover {
    background: var(--bg-soft);
  }
  .btn-primary {
    background: var(--brand);
    border-color: var(--brand);
    color: #ffffff;
  }
  .btn-primary:hover {
    background: var(--brand-hover);
    border-color: var(--brand-hover);
  }
  .qr-wrap {
    margin-top: 12px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 14px;
    background: #ffffff;
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  .qr-msg {
    font-size: 12px;
    color: #61666d;
    text-align: center;
  }
  .toggle-list {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px 14px;
  }
  .toggle-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12.5px;
    color: var(--text1);
    cursor: pointer;
    padding: 6px 10px;
    border-radius: 8px;
    background: var(--bg-soft);
  }
  .switch {
    position: relative;
    width: 32px;
    height: 18px;
    flex-shrink: 0;
  }
  .switch input {
    opacity: 0;
    width: 0;
    height: 0;
    position: absolute;
  }
  .slider {
    position: absolute;
    inset: 0;
    border-radius: 999px;
    background: var(--switch-off);
    transition: background-color 0.18s ease;
  }
  .slider::before {
    content: "";
    position: absolute;
    left: 2px;
    top: 2px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
    transition: transform 0.18s ease;
  }
  .switch input:checked + .slider {
    background: var(--brand);
  }
  .switch input:checked + .slider::before {
    transform: translateX(14px);
  }
  .msg-line {
    margin-top: 8px;
    font-size: 12px;
    color: var(--brand);
    min-height: 16px;
  }
  .footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 14px;
    padding-top: 10px;
    border-top: 1px solid var(--line);
    font-size: 12px;
    color: var(--text3);
  }
  `;

  let pollTimer = null;

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }
  function closeSettingsModal() {
    stopPolling();
    const host = document.getElementById(MODAL_HOST_ID);
    if (host) host.remove();
  }

  /**
   * Open the Settings & QR Auth Modal.
   * @param {{ onChanged?: () => void }} [opts]
   */
  function openSettingsModal(opts = {}) {
    closeSettingsModal();
    const host = document.createElement('div');
    host.id = MODAL_HOST_ID;
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = MODAL_CSS;
    shadow.appendChild(style);

    const backdrop = document.createElement('div');
    backdrop.className = 'backdrop';
    backdrop.setAttribute('data-theme', isBiliDarkTheme() ? 'dark' : 'light');
    const panel = document.createElement('div');
    panel.className = 'panel';
    backdrop.appendChild(panel);
    shadow.appendChild(backdrop);

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeSettingsModal();
    });

    const s = getSettings();

    // Header
    const header = document.createElement('div');
    header.className = 'header';
    const title = document.createElement('h3');
    title.className = 'title';
    title.textContent = 'Bilibili IP 属地显示设置';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'close-btn';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', closeSettingsModal);
    header.append(title, closeBtn);
    panel.appendChild(header);

    // Legend distinguishing Home IP vs Publish IP
    const legend = document.createElement('div');
    legend.className = 'legend';
    const pHome = document.createElement('span');
    pHome.className = 'pill-home';
    pHome.textContent = '主页IP · 地区';
    const tHome = document.createElement('span');
    tHome.textContent = '账号近期常用属地（需扫码授权 access_key）';
    const pPub = document.createElement('span');
    pPub.className = 'pill-pub';
    const pubDot = document.createElement('span');
    pubDot.className = 'pill-pub-dot';
    const pubText = document.createElement('span');
    pubText.textContent = '发布IP · 地区';
    pPub.append(pubDot, pubText);
    const tPub = document.createElement('span');
    tPub.textContent = '视频/评论/动态发布时属地（免授权，二者严格区分）';
    legend.append(pHome, tHome, pPub, tPub);
    panel.appendChild(legend);

    // Auth section
    const authSec = document.createElement('div');
    authSec.className = 'section';
    const authTitle = document.createElement('div');
    authTitle.className = 'section-title';
    authTitle.textContent = '主页 IP 授权（access_key）';
    const authBox = document.createElement('div');
    authBox.className = 'auth-box';

    const statusLine = document.createElement('div');
    statusLine.className = 'auth-status';
    const updateStatusLine = () => {
      const cur = getSettings();
      statusLine.textContent = cur.accessKey
        ? `当前状态：已配置 access_key（长度 ${cur.accessKey.length}，仅本地存储）`
        : '当前状态：未配置（评论、视频发布 IP 仍可直接显示；主页 IP 需要授权）';
    };
    updateStatusLine();

    const inputRow = document.createElement('div');
    inputRow.className = 'row';
    const keyInput = document.createElement('input');
    keyInput.type = 'text';
    keyInput.placeholder = '粘贴 access_key 或点击下方扫码获取';
    keyInput.value = s.accessKey || '';

    const saveBtn = document.createElement('button');
    saveBtn.className = 'btn';
    saveBtn.textContent = '保存';

    const verifyBtn = document.createElement('button');
    verifyBtn.className = 'btn';
    verifyBtn.textContent = '验证';

    const clearAuthBtn = document.createElement('button');
    clearAuthBtn.className = 'btn';
    clearAuthBtn.textContent = '清除';

    inputRow.append(keyInput, saveBtn, verifyBtn, clearAuthBtn);

    const actionRow = document.createElement('div');
    actionRow.className = 'row';
    actionRow.style.marginTop = '10px';
    const qrBtn = document.createElement('button');
    qrBtn.className = 'btn btn-primary';
    qrBtn.textContent = '扫码获取 access_key（B站 APP 扫码）';
    actionRow.appendChild(qrBtn);

    const msgLine = document.createElement('div');
    msgLine.className = 'msg-line';

    const qrWrap = document.createElement('div');
    qrWrap.className = 'qr-wrap';
    qrWrap.style.display = 'none';
    const qrCanvas = document.createElement('canvas');
    const qrMsg = document.createElement('div');
    qrMsg.className = 'qr-msg';
    qrWrap.append(qrCanvas, qrMsg);

    authBox.append(statusLine, inputRow, actionRow, qrWrap, msgLine);
    authSec.append(authTitle, authBox);
    panel.appendChild(authSec);

    saveBtn.addEventListener('click', () => {
      saveSettings({ accessKey: keyInput.value.trim() });
      updateStatusLine();
      msgLine.textContent = '已保存 access_key';
      if (opts.onChanged) opts.onChanged();
    });

    clearAuthBtn.addEventListener('click', () => {
      keyInput.value = '';
      saveSettings({ accessKey: '' });
      updateStatusLine();
      msgLine.textContent = '已清除 access_key';
      if (opts.onChanged) opts.onChanged();
    });

    verifyBtn.addEventListener('click', async () => {
      const val = keyInput.value.trim();
      msgLine.textContent = '正在验证...';
      const res = await verifyAccessKey(val);
      msgLine.textContent = res.message;
      if (res.ok) {
        saveSettings({ accessKey: val });
        updateStatusLine();
        if (opts.onChanged) opts.onChanged();
      }
    });

    qrBtn.addEventListener('click', async () => {
      stopPolling();
      qrWrap.style.display = 'flex';
      qrMsg.textContent = '正在申请登录二维码...';
      msgLine.textContent = '';
      try {
        const { url, authCode } = await tvQrGenerate();
        renderQrToCanvas(qrCanvas, url, 220);
        qrMsg.textContent = '请使用哔哩哔哩手机客户端扫码并确认登录（180秒内有效）';
        const deadline = Date.now() + 180000;
        pollTimer = setInterval(async () => {
          if (Date.now() > deadline) {
            stopPolling();
            qrMsg.textContent = '二维码已超时，请重新点击生成';
            return;
          }
          try {
            const r = await tvQrPoll(authCode);
            if (r.status === 'scanned') {
              qrMsg.textContent = '已扫码，请在手机上点击确认授权...';
            } else if (r.status === 'expired') {
              stopPolling();
              qrMsg.textContent = '二维码已失效，请重新生成';
            } else if (r.status === 'success' && r.accessKey) {
              stopPolling();
              keyInput.value = r.accessKey;
              updateStatusLine();
              qrMsg.textContent = '授权成功！access_key 已自动保存。';
              msgLine.textContent = '授权成功，正在刷新页面 IP 显示...';
              if (opts.onChanged) opts.onChanged();
            }
          } catch {
            // ignore transient poll error
          }
        }, 2500);
      } catch (err) {
        qrMsg.textContent = `二维码申请失败：${err.message}`;
      }
    });

    // Toggles section
    const togSec = document.createElement('div');
    togSec.className = 'section';
    const togTitle = document.createElement('div');
    togTitle.className = 'section-title';
    togTitle.textContent = '组件显示开关';
    const togList = document.createElement('div');
    togList.className = 'toggle-list';

    const toggles = [
      ['enableSpace', '个人主页头部（主页IP）'],
      ['enableHoverCard', '用户名片悬浮卡（主页IP）'],
      ['enableComments', '评论区（发布IP）'],
      ['enableCommentHomeIp', '评论区附加主页IP'],
      ['enableVideoDetail', '视频详情页（发布/主页）'],
      ['enableVideoCards', '视频卡片列表（发布IP）'],
      ['enableDynamic', '动态页与专栏（发布/主页）'],
    ];

    for (const [key, labelText] of toggles) {
      const lbl = document.createElement('label');
      lbl.className = 'toggle-item';
      const span = document.createElement('span');
      span.textContent = labelText;

      const sw = document.createElement('span');
      sw.className = 'switch';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!s[key];
      cb.addEventListener('change', () => {
        saveSettings({ [key]: cb.checked });
        if (opts.onChanged) opts.onChanged();
      });
      const slider = document.createElement('span');
      slider.className = 'slider';
      sw.append(cb, slider);

      lbl.append(span, sw);
      togList.appendChild(lbl);
    }
    togSec.append(togTitle, togList);
    panel.appendChild(togSec);

    // Footer
    const footer = document.createElement('div');
    footer.className = 'footer';
    const cacheBtn = document.createElement('button');
    cacheBtn.className = 'btn';
    cacheBtn.textContent = '清空 IP 缓存';
    cacheBtn.addEventListener('click', () => {
      sharedCache.clear();
      msgLine.textContent = '已清空本地 IP 缓存';
      if (opts.onChanged) opts.onChanged();
    });
    const ver = document.createElement('span');
    ver.textContent = 'bili-ip v1.1.1';
    footer.append(cacheBtn, ver);
    panel.appendChild(footer);

    (document.body || document.documentElement).appendChild(host);
  }

  // --- src/ui/badge.js ---
  /**
   * Safe DOM badge factory and idempotent upsert helper.
   * Uses document.createElement + textContent + static SVG paths (no innerHTML with untrusted text).
   */

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function createIconSvg(kind) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'bili-ip-badge__icon');

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('fill', 'currentColor');

    if (kind === 'home') {
      // House icon for Home IP (账号近期常用属地)
      path.setAttribute(
        'd',
        'M8 1.6L1.7 6.8a.6.6 0 0 0 .38 1.06H3.3v5.44c0 .44.36.8.8.8h2.5v-3.8c0-.33.27-.6.6-.6h1.6c.33 0 .6.27.6.6v3.8h2.5c.44 0 .8-.36.8-.8V7.86h1.22a.6.6 0 0 0 .38-1.06L8 1.6z'
      );
    } else if (kind === 'auth') {
      // Key icon for auth prompt
      path.setAttribute(
        'd',
        'M10.5 2a3.5 3.5 0 0 0-3.34 4.54L2.4 11.3a.6.6 0 0 0-.17.42V13.6c0 .33.27.6.6.6h1.88a.6.6 0 0 0 .6-.6v-.9h.9a.6.6 0 0 0 .6-.6v-.9h.75l1.4-1.4A3.5 3.5 0 1 0 10.5 2zm.75 2.25a1 1 0 1 1 0 2 1 1 0 0 1 0-2z'
      );
    } else {
      // Location pin icon for Publish IP (内容发布时的属地)
      path.setAttribute(
        'd',
        'M8 1.3a4.6 4.6 0 0 0-4.6 4.6c0 3.22 3.87 7.6 4.1 7.86a.67.67 0 0 0 1 0c.23-.26 4.1-4.64 4.1-7.86A4.6 4.6 0 0 0 8 1.3zm0 6.3a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4z'
      );
    }
    svg.appendChild(path);
    return svg;
  }

  /**
   * Create a styled IP badge element.
   * @param {{
   *   kind: 'home' | 'publish' | 'auth',
   *   location?: string,
   *   tooltip?: string,
   *   compact?: boolean,
   *   surface?: 'default' | 'banner' | 'card-row' | 'card-meta',
   *   onClick?: (e: MouseEvent) => void,
   * }} opts
   * @returns {HTMLSpanElement}
   */
  function createIpBadge({
    kind,
    location = '',
    tooltip = '',
    compact = false,
    surface = 'default',
    onClick,
  }) {
    const el = document.createElement('span');
    const classes = ['bili-ip-badge', `bili-ip-badge--${kind}`];
    if (compact) classes.push('bili-ip-badge--compact');
    if (surface && surface !== 'default') classes.push(`bili-ip-badge--${surface}`);
    el.className = classes.join(' ');
    el.setAttribute('data-bili-ip-kind', kind);

    el.appendChild(createIconSvg(kind));

    const label = document.createElement('span');
    if (kind === 'home') {
      label.textContent = `主页IP · ${location}`;
      el.title = tooltip || `主页 IP（账号近期常用属地）：${location}`;
    } else if (kind === 'publish') {
      label.textContent = `发布IP · ${location}`;
      el.title = tooltip || `发布 IP（内容发布时的属地）：${location}`;
    } else {
      label.textContent = surface === 'card-row' ? '主页IP · 点击扫码授权' : '主页IP · 需授权';
      el.title = tooltip || '查看「主页 IP」需要授权 access_key，点击扫码或配置';
    }
    el.appendChild(label);

    if (typeof onClick === 'function') {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick(e);
      });
    }

    return el;
  }

  /**
   * Insert or update a badge inside `parent` without creating duplicates.
   * @param {Element} parent
   * @param {string} slotKey
   * @param {HTMLElement} badgeEl
   * @param {{ mode?: 'append' | 'after' | 'before', refEl?: Element | null, extraClass?: string }} [opts]
   */
  function upsertBadge(parent, slotKey, badgeEl, opts = {}) {
    if (!parent || !parent.isConnected) return false;
    if (isHostHydrating(parent)) return false;
    const root = parent.getRootNode && parent.getRootNode();
    if (root && root instanceof ShadowRoot) {
      ensureShadowStyle(root);
    }

    badgeEl.setAttribute('data-bili-ip-slot', slotKey);
    if (opts.extraClass) {
      badgeEl.classList.add(opts.extraClass);
    }

    const searchRoot =
      (opts.mode === 'after' || opts.mode === 'before') && parent.parentNode
        ? parent.parentNode
        : parent;
    const existing = searchRoot.querySelector(`[data-bili-ip-slot="${slotKey}"]`);
    if (existing) {
      if (
        existing.textContent === badgeEl.textContent &&
        existing.getAttribute('data-bili-ip-kind') === badgeEl.getAttribute('data-bili-ip-kind')
      ) {
        return true;
      }
      existing.replaceWith(badgeEl);
      return true;
    }

    if (opts.mode === 'after') {
      const ref = opts.refEl || parent;
      if (ref.parentNode) {
        ref.parentNode.insertBefore(badgeEl, ref.nextSibling);
        return true;
      }
      return false;
    } else if (opts.mode === 'before') {
      const ref = opts.refEl || parent;
      if (ref.parentNode) {
        ref.parentNode.insertBefore(badgeEl, ref);
        return true;
      }
      return false;
    } else {
      parent.appendChild(badgeEl);
      return true;
    }
  }
  function removeBadge(container, slotKey) {
    if (!container || isHostHydrating(container)) return;
    const existing = container.querySelector(`[data-bili-ip-slot="${slotKey}"]`);
    if (existing) existing.remove();
  }

  // --- src/modules/space.js ---
  /**
   * Space page module (`space.bilibili.com/<mid>/*`).
   * Displays Home IP (账号近期常用 IP 属地) on the Space header.
   */

  const SLOT_KEY = 'space-home-ip';

  function getSpaceMid() {
    const m = location.pathname.match(/^\/(\d+)/);
    return m ? m[1] : null;
  }

  function findHeaderAnchor() {
    // New Vue 3 Space header
    const top = document.querySelector('.upinfo-detail__top');
    if (top) {
      return { container: top, mode: 'append', extraClass: 'bili-ip-space-header-slot' };
    }
    // Legacy Space header fallback
    const legacy = document.querySelector('.h-basic > div:first-child, .h-basic');
    if (legacy) {
      return { container: legacy, mode: 'append', extraClass: 'bili-ip-space-header-slot' };
    }
    return null;
  }
  function initSpaceModule({ openSettings }) {
    let lastKey = '';

    async function refresh() {
      if (!location.hostname.startsWith('space.bilibili.com')) return;
      const settings = getSettings();
      const anchor = findHeaderAnchor();
      if (!anchor || isHostHydrating(anchor.container)) return;

      if (!settings.enableSpace) {
        removeBadge(anchor.container, SLOT_KEY);
        lastKey = '';
        return;
      }

      const mid = getSpaceMid();
      if (!mid) return;

      const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}`;
      if (
        lastKey === reqKey &&
        anchor.container.querySelector(`[data-bili-ip-slot="${SLOT_KEY}"]`)
      ) {
        return;
      }
      lastKey = reqKey;

      const res = await fetchHomeIp(mid);
      // Re-check anchor & current mid after async wait
      if (getSpaceMid() !== mid) return;
      const curAnchor = findHeaderAnchor();
      if (!curAnchor || isHostHydrating(curAnchor.container)) {
        lastKey = '';
        return;
      }

      if (res.status === 'ok' && res.location) {
        const badge = createIpBadge({
          kind: 'home',
          location: res.location,
          surface: 'banner',
          tooltip: `主页 IP（账号近期常用属地）：${res.location}`,
        });
        upsertBadge(curAnchor.container, SLOT_KEY, badge, {
          mode: curAnchor.mode,
          extraClass: curAnchor.extraClass,
        });
      } else if (res.status === 'no_auth' || res.status === 'auth_invalid') {
        const badge = createIpBadge({
          kind: 'auth',
          surface: 'banner',
          tooltip:
            res.status === 'auth_invalid'
              ? 'access_key 已失效或权限不足，点击重新扫码授权'
              : '查看主页 IP 需要授权 access_key，点击扫码或配置',
          onClick: openSettings,
        });
        upsertBadge(curAnchor.container, SLOT_KEY, badge, {
          mode: curAnchor.mode,
          extraClass: curAnchor.extraClass,
        });
      }
    }

    return { refresh };
  }

  // --- src/modules/hoverCard.js ---
  /**
   * Site-wide User Profile Hover Card module.
   * Supports:
   * 1. `<bili-user-profile>` Web Component (comments / new UI) with open Shadow DOM
   * 2. `.bili-user-profile` / `.bili-user-profile-view` (t.bilibili.com / dynamic / legacy)
   *
   * Injects a dedicated metadata row (`surface: 'card-row'`) inside the card body
   * rather than crowding the username/VIP header line.
   */

  const HOVER_SLOT = 'hover-home-ip';
  const observedShadows = new WeakSet();
  function initHoverCardModule({ openSettings }) {
    async function updateShadowProfileCard(el) {
      const sr = el.shadowRoot;
      if (!sr) return;
      if (!observedShadows.has(sr)) {
        observedShadows.add(sr);
        ensureShadowStyle(sr);
        const mo = new MutationObserver(() => updateShadowProfileCard(el));
        mo.observe(sr, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
      }

      const settings = getSettings();
      const contentEl = sr.querySelector('#content');
      if (!contentEl) return;

      if (!settings.enableHoverCard) {
        removeBadge(sr, HOVER_SLOT);
        return;
      }

      const link = sr.querySelector('a#avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]');
      const mid = extractMidFromUrl(link?.getAttribute('href') || '') || passiveStore.lastHoverCardMid;
      if (!mid) return;

      const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}`;
      if (el.dataset.biliIpKey === reqKey && sr.querySelector(`[data-bili-ip-slot="${HOVER_SLOT}"]`)) {
        return;
      }
      el.dataset.biliIpKey = reqKey;

      const res = await fetchHomeIp(mid);
      const curLink = sr.querySelector('a#avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]');
      const curMid = extractMidFromUrl(curLink?.getAttribute('href') || '') || mid;
      if (curMid !== mid) return;

      const curContent = sr.querySelector('#content');
      if (!curContent) return;

      if (res.status === 'ok' && res.location) {
        const badge = createIpBadge({
          kind: 'home',
          location: res.location,
          surface: 'card-row',
          tooltip: `主页 IP（账号近期常用属地）：${res.location}`,
        });
        upsertBadge(curContent, HOVER_SLOT, badge);
      } else if (res.status === 'no_auth' || res.status === 'auth_invalid') {
        const badge = createIpBadge({
          kind: 'auth',
          surface: 'card-row',
          tooltip: '查看主页 IP 需要授权 access_key，点击扫码或配置',
          onClick: openSettings,
        });
        upsertBadge(curContent, HOVER_SLOT, badge);
      } else {
        removeBadge(sr, HOVER_SLOT);
      }
    }

    async function updateClassicProfileCard(cardEl) {
      const settings = getSettings();
      const infoEl = cardEl.querySelector('.bili-user-profile-view__info');
      if (!infoEl) return;

      if (!settings.enableHoverCard) {
        removeBadge(cardEl, HOVER_SLOT);
        return;
      }

      const link = cardEl.querySelector(
        '.bili-user-profile-view__info__uname[href*="space.bilibili.com/"], .bili-user-profile-view__avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]'
      );
      const mid = extractMidFromUrl(link?.getAttribute('href') || '');
      if (!mid) return;

      const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}`;
      if (cardEl.dataset.biliIpKey === reqKey && cardEl.querySelector(`[data-bili-ip-slot="${HOVER_SLOT}"]`)) {
        return;
      }
      cardEl.dataset.biliIpKey = reqKey;

      const res = await fetchHomeIp(mid);
      const curLink = cardEl.querySelector('a[href*="space.bilibili.com/"]');
      const curMid = extractMidFromUrl(curLink?.getAttribute('href') || '') || mid;
      if (curMid !== mid) return;

      const curInfo = cardEl.querySelector('.bili-user-profile-view__info');
      if (!curInfo) return;
      const footerEl = curInfo.querySelector('.bili-user-profile-view__info__footer');

      if (res.status === 'ok' && res.location) {
        const badge = createIpBadge({
          kind: 'home',
          location: res.location,
          surface: 'card-row',
          tooltip: `主页 IP（账号近期常用属地）：${res.location}`,
        });
        if (footerEl) {
          upsertBadge(footerEl, HOVER_SLOT, badge, { mode: 'before' });
        } else {
          upsertBadge(curInfo, HOVER_SLOT, badge);
        }
      } else if (res.status === 'no_auth' || res.status === 'auth_invalid') {
        const badge = createIpBadge({
          kind: 'auth',
          surface: 'card-row',
          tooltip: '查看主页 IP 需要授权 access_key，点击扫码或配置',
          onClick: openSettings,
        });
        if (footerEl) {
          upsertBadge(footerEl, HOVER_SLOT, badge, { mode: 'before' });
        } else {
          upsertBadge(curInfo, HOVER_SLOT, badge);
        }
      } else {
        removeBadge(cardEl, HOVER_SLOT);
      }
    }

    function scan() {
      if (!getSettings().enableHoverCard) return;

      const wcCards = document.querySelectorAll('bili-user-profile');
      for (const el of wcCards) {
        if (el.shadowRoot) updateShadowProfileCard(el);
      }

      const classicCards = document.querySelectorAll('.bili-user-profile');
      for (const el of classicCards) {
        updateClassicProfileCard(el);
      }
    }

    passiveStore.onUpdate((kind) => {
      if (kind === 'hover') scan();
    });

    return { refresh: scan };
  }

  // --- src/modules/comments.js ---
  /**
   * Comments module (`bili-comments` Shadow DOM + legacy `.reply-list`).
   * Displays Publish IP (评论发布时的 IP 属地) on top-level comments and sub-replies.
   * Optionally displays commenter Home IP if `enableCommentHomeIp` is enabled and access_key is configured.
   */

  const observedRoots = new WeakSet();
  const PUB_SLOT = 'comment-pub-ip';
  const HOME_SLOT = 'comment-home-ip';

  function getLitDataLocation(rendererEl) {
    const candidates = [rendererEl?.data, rendererEl?.__data, rendererEl?._data];
    for (const d of candidates) {
      const loc = normalizeLocation(d?.reply_control?.location);
      if (loc) return loc;
    }
    return '';
  }

  function getLitDataMeta(rendererEl) {
    const d = rendererEl?.data || rendererEl?.__data || rendererEl?._data;
    if (!d) return { rpid: '', mid: '', text: '', timeText: '' };
    return {
      rpid: d.rpid_str || (d.rpid ? String(d.rpid) : ''),
      mid: d.mid ? String(d.mid) : '',
      text: d.content?.message || '',
      timeText: d.reply_control?.time_desc || '',
    };
  }

  function extractRendererDomMeta(rendererEl) {
    const sr = rendererEl.shadowRoot;
    if (!sr) return { mid: '', text: '', timeText: '' };
    const userInfo = sr.querySelector('bili-comment-user-info');
    const userNameEl = userInfo?.shadowRoot?.querySelector('#user-name');
    const mid =
      userNameEl?.getAttribute('data-user-profile-id') ||
      extractMidFromUrl(userNameEl?.querySelector('a')?.getAttribute('href') || '') ||
      '';

    let text = '';
    const richText = sr.querySelector('bili-rich-text');
    if (richText?.shadowRoot) {
      text = richText.shadowRoot.textContent || '';
    } else if (richText) {
      text = richText.textContent || '';
    }

    const actions = sr.querySelector('bili-comment-action-buttons-renderer');
    const pubdateEl = actions?.shadowRoot?.querySelector('#pubdate');
    const timeText = pubdateEl ? pubdateEl.textContent.trim() : '';

    return { mid, text, timeText };
  }
  function initCommentsModule() {
    let scheduled = false;

    const homeIpObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                const userInfo = entry.target;
                homeIpObserver.unobserve(userInfo);
                attachCommentHomeIp(userInfo);
              }
            },
            { rootMargin: '120px' }
          )
        : null;

    async function attachCommentHomeIp(userInfo) {
      const settings = getSettings();
      if (!settings.enableCommentHomeIp || !settings.accessKey) return;
      const sr = userInfo.shadowRoot;
      if (!sr) return;
      const userNameEl = sr.querySelector('#user-name');
      if (!userNameEl) return;
      const mid =
        userNameEl.getAttribute('data-user-profile-id') ||
        extractMidFromUrl(userNameEl.querySelector('a')?.getAttribute('href') || '');
      if (!mid) return;
      const res = await fetchHomeIp(mid);
      if (res.status === 'ok' && res.location) {
        ensureShadowStyle(sr);
        const badge = createIpBadge({
          kind: 'home',
          location: res.location,
          compact: true,
          tooltip: `评论者主页 IP（近期常用属地）：${res.location}`,
        });
        upsertBadge(userNameEl, HOME_SLOT, badge, { mode: 'after' });
      }
    }

    function processCommentRenderer(rendererEl) {
      const sr = rendererEl.shadowRoot;
      if (!sr) return;
      observeRoot(sr);

      const actions = sr.querySelector('bili-comment-action-buttons-renderer');
      if (actions && actions.shadowRoot) {
        observeRoot(actions.shadowRoot);
        const pubdate = actions.shadowRoot.querySelector('#pubdate');
        if (pubdate) {
          let loc = getLitDataLocation(rendererEl);
          if (!loc) {
            const litMeta = getLitDataMeta(rendererEl);
            const domMeta = extractRendererDomMeta(rendererEl);
            loc = passiveStore.lookupReplyLocation({
              rpid: litMeta.rpid || rendererEl.getAttribute('data-id') || '',
              mid: litMeta.mid || domMeta.mid,
              text: litMeta.text || domMeta.text,
              timeText: litMeta.timeText || domMeta.timeText,
            });
          }
          if (loc) {
            ensureShadowStyle(actions.shadowRoot);
            const badge = createIpBadge({
              kind: 'publish',
              location: loc,
              compact: true,
              tooltip: `评论发布 IP（发送该评论时的属地）：${loc}`,
            });
            upsertBadge(pubdate, PUB_SLOT, badge, { mode: 'after' });
          }
        }
      }

      const settings = getSettings();
      if (settings.enableCommentHomeIp && settings.accessKey) {
        const userInfo = sr.querySelector('bili-comment-user-info');
        if (userInfo && userInfo.shadowRoot) {
          observeRoot(userInfo.shadowRoot);
          if (!userInfo.dataset.biliIpObserved) {
            userInfo.dataset.biliIpObserved = '1';
            if (homeIpObserver) homeIpObserver.observe(userInfo);
            else attachCommentHomeIp(userInfo);
          }
        }
      }
    }

    function scanShadowTree(root) {
      if (!root) return;
      observeRoot(root);

      const hosts = root.querySelectorAll('bili-comments');
      for (const h of hosts) {
        if (h.shadowRoot) scanShadowTree(h.shadowRoot);
      }

      const threads = root.querySelectorAll('bili-comment-thread-renderer');
      for (const t of threads) {
        if (t.shadowRoot) scanShadowTree(t.shadowRoot);
      }

      const repliesBoxes = root.querySelectorAll('bili-comment-replies-renderer');
      for (const rb of repliesBoxes) {
        if (rb.shadowRoot) scanShadowTree(rb.shadowRoot);
      }

      const renderers = root.querySelectorAll('bili-comment-renderer, bili-comment-reply-renderer');
      for (const r of renderers) {
        processCommentRenderer(r);
      }

      // Legacy non-shadow comment fallback
      const legacyItems = root.querySelectorAll('.reply-item, .sub-reply-item');
      for (const item of legacyItems) {
        const rpid = item.getAttribute('data-id') || '';
        const timeEl = item.querySelector('.reply-time, .sub-reply-time');
        if (!timeEl) continue;
        const userLink = item.querySelector('.user-name, .sub-user-name');
        const mid =
          userLink?.getAttribute('data-user-id') ||
          extractMidFromUrl(userLink?.getAttribute('href') || '') ||
          '';
        const msgEl = item.querySelector('.reply-content, .sub-reply-content');
        const loc = passiveStore.lookupReplyLocation({
          rpid,
          mid,
          text: msgEl?.textContent || '',
          timeText: timeEl.textContent || '',
        });
        if (loc) {
          const badge = createIpBadge({
            kind: 'publish',
            location: loc,
            compact: true,
            tooltip: `评论发布 IP（发送该评论时的属地）：${loc}`,
          });
          upsertBadge(timeEl, PUB_SLOT, badge, { mode: 'after' });
        }
      }
    }

    function scheduleScan() {
      if (scheduled) return;
      scheduled = true;
      setTimeout(() => {
        scheduled = false;
        if (!getSettings().enableComments) return;
        scanShadowTree(document);
      }, 120);
    }

    function observeRoot(root) {
      if (!root || observedRoots.has(root)) return;
      observedRoots.add(root);
      if (root instanceof ShadowRoot) {
        ensureShadowStyle(root);
      }
      const mo = new MutationObserver(() => {
        scheduleScan();
      });
      mo.observe(root, { childList: true, subtree: true });
    }

    // Listen to passive interceptor updates
    passiveStore.onUpdate((kind) => {
      if (kind === 'reply') scheduleScan();
    });

    function refresh() {
      if (!getSettings().enableComments) return;
      scanShadowTree(document);
    }

    return { refresh };
  }

  // --- src/modules/video.js ---
  /**
   * Video detail page module (`www.bilibili.com/video/*`, `/list/*`, `/bangumi/play/*`).
   * - Video Publish IP (`发布IP · <loc>`) inside `.video-info-detail-list`
   * - UP Home IP (`主页IP · <loc>` or clickable auth pill) inside `.up-info-container` / `.membersinfo-upcard`
   * - Sidebar recommended cards (`.video-page-card-small`) Publish IP from passive cache or lazy lookup
   */

  const VID_PUB_SLOT = 'video-pub-ip';
  const UP_HOME_SLOT = 'video-up-home-ip';
  const REC_PUB_SLOT = 'rec-pub-ip';

  function getCurrentVideoId() {
    const bvid = extractBvid(location.pathname) || extractBvid(location.href);
    if (bvid) return { bvid };
    const state = pageWindow?.__INITIAL_STATE__;
    if (state?.bvid) return { bvid: state.bvid };
    if (state?.aid) return { aid: state.aid };
    return null;
  }
  function initVideoModule({ openSettings }) {
    let lastVidKey = '';
    let lastUpKey = '';

    const recObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                const card = entry.target;
                recObserver.unobserve(card);
                hydrateRecCard(card);
              }
            },
            { rootMargin: '150px' }
          )
        : null;

    async function hydrateRecCard(card) {
      if (!getSettings().enableVideoDetail) return;
      if (!card.isConnected || isHostHydrating(card)) return;
      const link = card.querySelector('a[href*="/video/BV"]');
      const bvid = extractBvid(link?.getAttribute('href') || '');
      if (!bvid) return;

      let loc = passiveStore.getVideoLocation(bvid);
      if (!loc) {
        loc = await fetchVideoPublishIp({ bvid });
      }
      if (!loc) return;
      if (!card.isConnected || isHostHydrating(card)) return;
      const infoEl = card.querySelector('.info');
      if (!infoEl) return;
      const badge = createIpBadge({
        kind: 'publish',
        location: loc,
        compact: true,
        surface: 'card-meta',
        tooltip: `视频发布 IP（投稿时的属地）：${loc}`,
      });
      badge.style.marginLeft = '0';
      badge.style.marginTop = '3px';
      upsertBadge(infoEl, REC_PUB_SLOT, badge);
    }

    async function refreshVideoPublishIp() {
      const metaList = document.querySelector('.video-info-detail-list');
      if (!metaList || isHostHydrating(metaList)) return;
      const settings = getSettings();
      if (!settings.enableVideoDetail) {
        removeBadge(metaList, VID_PUB_SLOT);
        lastVidKey = '';
        return;
      }

      const vid = getCurrentVideoId();
      if (!vid) return;
      const vidKey = vid.bvid || String(vid.aid);

      if (lastVidKey === vidKey && metaList.querySelector(`[data-bili-ip-slot="${VID_PUB_SLOT}"]`)) {
        return;
      }
      lastVidKey = vidKey;

      let loc = vid.bvid ? passiveStore.getVideoLocation(vid.bvid) : '';
      if (!loc) {
        loc = await fetchVideoPublishIp(vid);
      }
      if (!loc) return;
      const curVid = getCurrentVideoId();
      if (!curVid || (curVid.bvid || String(curVid.aid)) !== vidKey) return;

      const curMeta = document.querySelector('.video-info-detail-list');
      if (!curMeta || isHostHydrating(curMeta)) {
        lastVidKey = '';
        return;
      }
      const pubdateEl = curMeta.querySelector('.pubdate-ip, .pubdate');
      const badge = createIpBadge({
        kind: 'publish',
        location: loc,
        tooltip: `视频发布 IP（投稿时的属地）：${loc}`,
      });
      if (pubdateEl) {
        upsertBadge(pubdateEl, VID_PUB_SLOT, badge);
      } else {
        upsertBadge(curMeta, VID_PUB_SLOT, badge);
      }
    }

    async function refreshUpHomeIp() {
      const settings = getSettings();
      const upTop = document.querySelector('.up-detail-top, .up-info__detail .up-detail-top');
      if (!upTop || isHostHydrating(upTop)) return;

      if (!settings.enableVideoDetail) {
        removeBadge(upTop, UP_HOME_SLOT);
        lastUpKey = '';
        return;
      }

      const upLink = upTop.querySelector('a.up-name[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]');
      const mid = extractMidFromUrl(upLink?.getAttribute('href') || '');
      if (!mid) return;

      const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}`;
      if (lastUpKey === reqKey && upTop.querySelector(`[data-bili-ip-slot="${UP_HOME_SLOT}"]`)) {
        return;
      }
      lastUpKey = reqKey;

      const res = await fetchHomeIp(mid);
      const curTop = document.querySelector('.up-detail-top, .up-info__detail .up-detail-top');
      if (!curTop || isHostHydrating(curTop)) {
        lastUpKey = '';
        return;
      }

      if (res.status === 'ok' && res.location) {
        const badge = createIpBadge({
          kind: 'home',
          location: res.location,
          compact: true,
          tooltip: `UP 主主页 IP（近期常用属地）：${res.location}`,
        });
        upsertBadge(curTop, UP_HOME_SLOT, badge);
      } else if (res.status === 'no_auth' || res.status === 'auth_invalid') {
        const badge = createIpBadge({
          kind: 'auth',
          compact: true,
          tooltip: '查看 UP 主主页 IP 需要授权 access_key，点击扫码或配置',
          onClick: openSettings,
        });
        upsertBadge(curTop, UP_HOME_SLOT, badge);
      }

      // Also handle multi-member collab UP cards if present
      const memberCards = document.querySelectorAll('.membersinfo-upcard');
      for (const mc of memberCards) {
        if (!mc.isConnected || isHostHydrating(mc)) continue;
        const a = mc.querySelector('a[href*="space.bilibili.com/"]');
        const mmid = extractMidFromUrl(a?.getAttribute('href') || '');
        if (!mmid || mc.dataset.biliIpDone === `${mmid}|${settings.accessKey ? 1 : 0}`) continue;
        mc.dataset.biliIpDone = `${mmid}|${settings.accessKey ? 1 : 0}`;
        fetchHomeIp(mmid).then((r) => {
          if (r.status === 'ok' && r.location) {
            const nameBox = mc.querySelector('.staff-name, .info') || mc;
            upsertBadge(
              nameBox,
              `${UP_HOME_SLOT}-${mmid}`,
              createIpBadge({
                kind: 'home',
                location: r.location,
                compact: true,
                tooltip: `联合投稿人主页 IP：${r.location}`,
              })
            );
          }
        });
      }
    }

    function scanRecCards() {
      if (!getSettings().enableVideoDetail) return;
      const cards = document.querySelectorAll('.video-page-card-small');
      for (const card of cards) {
        if (!card.isConnected || isHostHydrating(card)) continue;
        const link = card.querySelector('a[href*="/video/BV"]');
        const bvid = extractBvid(link?.getAttribute('href') || '');
        if (!bvid) continue;
        if (card.dataset.biliIpBvid === bvid && card.querySelector(`[data-bili-ip-slot="${REC_PUB_SLOT}"]`)) {
          continue;
        }
        card.dataset.biliIpBvid = bvid;
        const passiveLoc = passiveStore.getVideoLocation(bvid);
        if (passiveLoc) {
          const infoEl = card.querySelector('.info');
          if (infoEl) {
            const badge = createIpBadge({
              kind: 'publish',
              location: passiveLoc,
              compact: true,
              surface: 'card-meta',
              tooltip: `视频发布 IP（投稿时的属地）：${passiveLoc}`,
            });
            badge.style.marginLeft = '0';
            badge.style.marginTop = '3px';
            upsertBadge(infoEl, REC_PUB_SLOT, badge);
          }
        } else if (recObserver) {
          recObserver.observe(card);
        }
      }
    }

    passiveStore.onUpdate((kind) => {
      if (kind === 'video') {
        refreshVideoPublishIp();
        scanRecCards();
      }
    });

    function refresh() {
      if (!/^\/(video|list|bangumi\/play)\//.test(location.pathname)) return;
      refreshVideoPublishIp();
      refreshUpHomeIp();
      scanRecCards();
    }

    return { refresh };
  }

  // --- src/modules/dynamic.js ---
  /**
   * Dynamic feed & Opus detail module (`t.bilibili.com/*`, `space.bilibili.com/<uid>/dynamic`, `www.bilibili.com/opus/*`).
   * Strictly distinguishes:
   * - Author Home IP (`主页IP · <loc>`) next to `.bili-dyn-title__text` / `.opus-module-author__name`
   * - Dynamic/Video Publish IP (`发布IP · <loc>`) next to `.bili-dyn-time` / `.opus-module-author__pub__text`
   */

  const DYN_PUB_SLOT = 'dyn-pub-ip';
  const DYN_HOME_SLOT = 'dyn-home-ip';
  const OPUS_PUB_SLOT = 'opus-pub-ip';
  const OPUS_HOME_SLOT = 'opus-home-ip';
  function initDynamicModule({ openSettings }) {
    const itemObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                const el = entry.target;
                itemObserver.unobserve(el);
                hydrateDynamicItem(el);
              }
            },
            { rootMargin: '160px' }
          )
        : null;

    function findDynMetadata(itemEl) {
      // 1. Check direct video link ONLY outside forwarded .bili-dyn-card-orig
      const ownVideoLink = [...itemEl.querySelectorAll('a[href*="/video/BV"]')].find(
        (a) => !a.closest('.bili-dyn-card-orig')
      );
      const domBvid = extractBvid(ownVideoLink?.getAttribute('href') || '');

      // 2. Check opus / dynamic link or data attributes (outside .bili-dyn-card-orig)
      const dynIdAttr = itemEl.getAttribute('dyn-id') || itemEl.getAttribute('data-id') || '';
      const opusLink = [...itemEl.querySelectorAll('a[href*="/opus/"], a[href*="t.bilibili.com/"]')].find(
        (a) => !a.closest('.bili-dyn-card-orig')
      );
      let dynId = dynIdAttr;
      if (!dynId && opusLink) {
        const m = (opusLink.getAttribute('href') || '').match(/(?:opus|t\.bilibili\.com)\/(\d+)/);
        if (m) dynId = m[1];
      }

      // 3. Match against passiveStore.dynamics by dynId or (name + pubTime)
      let meta = dynId ? passiveStore.dynamics.get(dynId) : null;
      if (!meta) {
        const nameText = itemEl.querySelector('.bili-dyn-title__text')?.textContent?.trim() || '';
        const timeText = itemEl.querySelector('.bili-dyn-time')?.textContent?.trim() || '';
        for (const candidate of passiveStore.dynamics.values()) {
          if (candidate.name && candidate.name === nameText) {
            if (!timeText || (candidate.pubTime && timeText.includes(candidate.pubTime))) {
              meta = candidate;
              break;
            }
          }
        }
      }

      // 4. Author mid (only from outer card header, not .bili-dyn-card-orig)
      const avatarLink = [...itemEl.querySelectorAll('a[href*="space.bilibili.com/"]')].find(
        (a) => !a.closest('.bili-dyn-card-orig')
      );
      const spacePathMid = location.hostname.startsWith('space.bilibili.com')
        ? (location.pathname.match(/^\/(\d+)/) || [])[1] || ''
        : '';
      const mid = meta?.mid || extractMidFromUrl(avatarLink?.getAttribute('href') || '') || spacePathMid;

      // For forwarded dynamics, never borrow the inner forwarded video's bvid as outer Publish IP
      const isForward = meta?.type === 'DYNAMIC_TYPE_FORWARD' || !!itemEl.querySelector('.bili-dyn-card-orig');
      const bvid = isForward ? (meta?.bvid || null) : (meta?.bvid || domBvid || null);

      return {
        dynId: meta?.id || dynId,
        mid,
        bvid,
        pubLocationText: meta?.pubLocationText || '',
      };
    }

    async function hydrateDynamicItem(itemEl) {
      const settings = getSettings();
      if (!settings.enableDynamic) return;
      if (!itemEl.isConnected || isHostHydrating(itemEl)) return;
      const { dynId, mid, bvid, pubLocationText } = findDynMetadata(itemEl);

      // A. Publish IP (video pub_location OR dynamic pub_location_text / ptime_location_text)
      const timeEl = itemEl.querySelector('.bili-dyn-time');
      if (timeEl) {
        let pubLoc = pubLocationText;
        let tipPrefix = '动态发布 IP（发布时的属地）';
        if (bvid) {
          pubLoc = passiveStore.getVideoLocation(bvid) || (await fetchVideoPublishIp({ bvid }));
          tipPrefix = '视频发布 IP（投稿时的属地）';
        } else if (!pubLoc && settings.accessKey && dynId) {
          if (mid) {
            const map = await fetchDynamicSpacePublishIps(mid);
            pubLoc = map[dynId] || '';
          }
          if (!pubLoc) {
            pubLoc = await fetchDynamicDetailGrpc(dynId);
          }
        }
        if (pubLoc) {
          upsertBadge(
            timeEl,
            DYN_PUB_SLOT,
            createIpBadge({
              kind: 'publish',
              location: pubLoc,
              compact: true,
              tooltip: `${tipPrefix}：${pubLoc}`,
            }),
            { mode: 'after' }
          );
        }
      }

      // B. Home IP (only when access_key is present, so dense feeds aren't cluttered with auth prompts)
      if (mid && settings.accessKey) {
        const titleEl = itemEl.querySelector('.bili-dyn-title__text, .bili-dyn-title');
        if (titleEl) {
          const res = await fetchHomeIp(mid);
          if (res.status === 'ok' && res.location) {
            upsertBadge(
              titleEl,
              DYN_HOME_SLOT,
              createIpBadge({
                kind: 'home',
                location: res.location,
                compact: true,
                tooltip: `作者主页 IP（近期常用属地）：${res.location}`,
              }),
              { mode: 'after' }
            );
          }
        }
      }
    }

    async function hydrateOpusPage() {
      const m = location.pathname.match(/^\/opus\/(\d+)/);
      if (!m) return;
      const opusId = m[1];
      const settings = getSettings();
      if (!settings.enableDynamic) return;

      const authEl = document.querySelector('.opus-module-author');
      if (!authEl || isHostHydrating(authEl)) return;

      let meta = passiveStore.dynamics.get(opusId);
      let mid = meta?.mid || '';
      if (!mid) {
        const link = authEl.querySelector('a[href*="space.bilibili.com/"]');
        mid = extractMidFromUrl(link?.getAttribute('href') || '') || '';
      }
      if (!mid) {
        const nameText = authEl.querySelector('.opus-module-author__name')?.textContent?.trim() || '';
        for (const candidate of passiveStore.dynamics.values()) {
          if (candidate.name === nameText && candidate.mid) {
            mid = candidate.mid;
            break;
          }
        }
      }
      if (!mid) {
        const fetched = await fetchOpusDetail(opusId);
        if (fetched) {
          meta = fetched;
          mid = fetched.mid || '';
        }
      }

      // 1. Author Home IP
      const nameRow = authEl.querySelector('.opus-module-author__name-row');
      const nameEl = authEl.querySelector('.opus-module-author__name');
      if (mid && (nameEl || nameRow)) {
        const targetKey = `${opusId}|${mid}|${settings.accessKey ? 1 : 0}`;
        if (authEl.dataset.biliIpHomeKey !== targetKey) {
          authEl.dataset.biliIpHomeKey = targetKey;
          const res = await fetchHomeIp(mid);
          const target = nameEl || nameRow;
          if (res.status === 'ok' && res.location) {
            upsertBadge(
              target,
              OPUS_HOME_SLOT,
              createIpBadge({
                kind: 'home',
                location: res.location,
                tooltip: `作者主页 IP（近期常用属地）：${res.location}`,
              }),
              { mode: 'after' }
            );
          } else if (res.status === 'no_auth' || res.status === 'auth_invalid') {
            upsertBadge(
              target,
              OPUS_HOME_SLOT,
              createIpBadge({
                kind: 'auth',
                compact: true,
                tooltip: '查看作者主页 IP 需要授权 access_key，点击扫码或配置',
                onClick: openSettings,
              }),
              { mode: 'after' }
            );
          }
        }
      }

      // 2. Opus Publish IP
      const pubTextEl = authEl.querySelector('.opus-module-author__pub__text');
      if (pubTextEl && authEl.dataset.biliIpPubKey !== `${opusId}|${settings.accessKey ? 1 : 0}`) {
        authEl.dataset.biliIpPubKey = `${opusId}|${settings.accessKey ? 1 : 0}`;
        let pubLoc = meta?.pubLocationText || '';
        if (!pubLoc && meta?.bvid) {
          pubLoc = await fetchVideoPublishIp({ bvid: meta.bvid });
        }
        if (!pubLoc && settings.accessKey) {
          pubLoc = await fetchDynamicDetailGrpc(opusId);
        }
        if (pubLoc) {
          upsertBadge(
            pubTextEl,
            OPUS_PUB_SLOT,
            createIpBadge({
              kind: 'publish',
              location: pubLoc,
              compact: true,
              tooltip: `动态/专栏发布 IP（发布时的属地）：${pubLoc}`,
            }),
            { mode: 'after' }
          );
        }
      }
    }

    function scanDynamicItems() {
      if (!getSettings().enableDynamic) return;
      const items = document.querySelectorAll('.bili-dyn-item');
      for (const item of items) {
        if (!item.isConnected || isHostHydrating(item)) continue;
        const sig = `${item.querySelector('.bili-dyn-title__text')?.textContent?.trim() || ''}|${
          item.querySelector('.bili-dyn-time')?.textContent?.trim() || ''
        }|${getSettings().accessKey ? 1 : 0}`;
        if (item.dataset.biliIpSig === sig) continue;
        item.dataset.biliIpSig = sig;
        if (itemObserver) itemObserver.observe(item);
        else hydrateDynamicItem(item);
      }
    }

    passiveStore.onUpdate((kind) => {
      if (kind === 'dynamic' || kind === 'video') {
        scanDynamicItems();
        hydrateOpusPage();
      }
    });

    function refresh() {
      if (!getSettings().enableDynamic) return;
      scanDynamicItems();
      hydrateOpusPage();
    }

    return { refresh };
  }

  // --- src/modules/videoCards.js ---
  /**
   * Home, Ranking, Popular, Search, and Space video card Publish IP module.
   * Uses passive cache first (`ranking/v2`, `popular`, `view/detail`), then IntersectionObserver
   * with a short dwell debounce + rate-limited queue to query `app.bilibili.com/x/v2/view`.
   */

  const CARD_SLOT = 'card-pub-ip';
  const CARD_SELECTOR = [
    '.bili-video-card',
    '.rank-item',
    '.video-card',
    '.small-item',
    '.bili-rank-list-video__item',
  ].join(', ');
  function initVideoCardsModule() {
    const pendingTimers = new WeakMap();

    async function hydrateCard(cardEl, bvid) {
      if (!getSettings().enableVideoCards) return;
      let loc = passiveStore.getVideoLocation(bvid);
      if (!loc) {
        loc = await fetchVideoPublishIp({ bvid });
      }
      if (!loc || !cardEl.isConnected || isHostHydrating(cardEl)) return;
      // Verify card wasn't recycled to a different bvid
      const curLink = cardEl.querySelector('a[href*="/video/BV"]');
      const curBvid = extractBvid(curLink?.getAttribute('href') || '');
      if (curBvid && curBvid !== bvid) return;

      const target =
        cardEl.querySelector('.bili-video-card__info--bottom') ||
        cardEl.querySelector('.bili-video-card__subtitle') ||
        cardEl.querySelector('.video-card__info .video-stat, .video-card__info') ||
        cardEl.querySelector('.detail-state, .playinfo, .meta') ||
        cardEl.querySelector('.bili-video-card__info, .bili-video-card__details');
      if (!target) return;

      const badge = createIpBadge({
        kind: 'publish',
        location: loc,
        compact: true,
        surface: 'card-meta',
        tooltip: `视频发布 IP（投稿时的属地）：${loc}`,
      });
      const isOwnLine =
        target.classList.contains('bili-video-card__details') ||
        target.classList.contains('video-card__info');
      if (isOwnLine) {
        badge.style.marginLeft = '0';
        badge.style.marginTop = '3px';
      }
      upsertBadge(target, CARD_SLOT, badge, { extraClass: isOwnLine ? '' : 'bili-ip-card-row' });
    }

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                const card = entry.target;
                if (entry.isIntersecting) {
                  if (pendingTimers.has(card)) continue;
                  const tid = setTimeout(() => {
                    pendingTimers.delete(card);
                    io.unobserve(card);
                    const bvid = card.dataset.biliIpCardBvid;
                    if (bvid) hydrateCard(card, bvid);
                  }, 220);
                  pendingTimers.set(card, tid);
                } else if (pendingTimers.has(card)) {
                  clearTimeout(pendingTimers.get(card));
                  pendingTimers.delete(card);
                }
              }
            },
            { rootMargin: '80px' }
          )
        : null;

    function scan() {
      if (!getSettings().enableVideoCards) return;
      // Skip video detail page sidebar (handled by video.js)
      if (/^\/video\//.test(location.pathname)) return;

      const cards = document.querySelectorAll(CARD_SELECTOR);
      for (const card of cards) {
        if (!card.isConnected || isHostHydrating(card)) continue;
        // Skip skeleton placeholders
        if (
          card.classList.contains('bili-video-card') &&
          !card.querySelector(
            '.bili-video-card__info--tit, .bili-video-card__info--bottom, .bili-video-card__title, .bili-video-card__subtitle'
          )
        ) {
          continue;
        }
        const link = card.querySelector('a[href*="/video/BV"]');
        const bvid = extractBvid(link?.getAttribute('href') || '');
        if (!bvid) continue;

        if (
          card.dataset.biliIpCardBvid === bvid &&
          card.querySelector(`[data-bili-ip-slot="${CARD_SLOT}"]`)
        ) {
          continue;
        }
        card.dataset.biliIpCardBvid = bvid;

        const cached = passiveStore.getVideoLocation(bvid);
        if (cached) {
          hydrateCard(card, bvid);
        } else if (io) {
          io.observe(card);
        } else {
          hydrateCard(card, bvid);
        }
      }
    }

    passiveStore.onUpdate((kind) => {
      if (kind === 'video') scan();
    });

    function refresh() {
      scan();
    }

    return { refresh };
  }

  // --- src/main.js ---
  /**
   * Userscript entry point.
   * - Installs fetch/XHR passive interceptor immediately at `document-start` (zero DOM mutation).
   * - Waits via `createHydrationGate` until `load`, Vue SSR hydration, and settle window complete
   *   before bootstrapping styles, DOM observers, and IP badge injection.
   */

  // 1. Hook network at document-start before page scripts make initial API calls
  installInterceptor();

  const docRef = typeof document !== 'undefined' ? document : null;
  const hydrationGate = createHydrationGate({ win: pageWindow, doc: docRef });

  let modules = [];
  let refreshScheduled = false;
  let domBootstrapped = false;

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
    modules = [
      initSpaceModule(ctx),
      initHoverCardModule(ctx),
      initCommentsModule(ctx),
      initVideoModule(ctx),
      initDynamicModule(ctx),
      initVideoCardsModule(ctx),
    ];

    installSpaRouteHooks();

    const rootTarget = document.body || document.documentElement;
    if (rootTarget) {
      const mo = new MutationObserver(() => scheduleRefresh());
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
})();
