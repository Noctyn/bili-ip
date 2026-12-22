// ==UserScript==
// @name         哔哩哔哩网页版 IP 属地
// @namespace    https://github.com/Noctyn/bili-ip
// @version      1.3.7
// @description  在 B 站网页版视频、评论、动态、个人主页及用户悬浮名片上显示 IP 属地
// @author       Noctyn
// @license      MIT
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4IiB3aWR0aD0iMTI4IiBoZWlnaHQ9IjEyOCI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJiaWxpLWlwLWJnIiB4MT0iMCIgeTE9IjAiIHgyPSIxIiB5Mj0iMSI+PHN0b3Agb2Zmc2V0PSIwJSIgc3RvcC1jb2xvcj0iIzIzQkRGNSIgLz48c3RvcCBvZmZzZXQ9IjEwMCUiIHN0b3AtY29sb3I9IiMwMDhBQzUiIC8+PC9saW5lYXJHcmFkaWVudD48L2RlZnM+PHJlY3Qgd2lkdGg9IjEyOCIgaGVpZ2h0PSIxMjgiIHJ4PSIyOCIgZmlsbD0idXJsKCNiaWxpLWlwLWJnKSIgLz48cmVjdCB4PSIyIiB5PSIyIiB3aWR0aD0iMTI0IiBoZWlnaHQ9IjEyNCIgcng9IjI2IiBmaWxsPSJub25lIiBzdHJva2U9InJnYmEoMjU1LDI1NSwyNTUsMC4yMikiIHN0cm9rZS13aWR0aD0iMiIgLz48cGF0aCBkPSJNNDMgMjEgTDU1IDM0IE04NSAyMSBMNzMgMzQiIHN0cm9rZT0iI0ZGRkZGRiIgc3Ryb2tlLXdpZHRoPSI3IiBzdHJva2UtbGluZWNhcD0icm91bmQiIC8+PHBhdGggZD0iTTY0IDMxIEM0NC41IDMxIDI5IDQ2LjUgMjkgNjYgQzI5IDg4LjggNTUuNiAxMDYuOCA2MS41IDExMC40IEM2My4wIDExMS4zIDY1LjAgMTExLjMgNjYuNSAxMTAuNCBDNzIuNCAxMDYuOCA5OSA4OC44IDk5IDY2IEM5OSA0Ni41IDgzLjUgMzEgNjQgMzEgWiIgZmlsbD0iI0ZGRkZGRiIgLz48cmVjdCB4PSI0MiIgeT0iNDciIHdpZHRoPSI0NCIgaGVpZ2h0PSIzMSIgcng9IjgiIGZpbGw9IiMwMDk1RDkiIC8+PHJlY3QgeD0iNTEiIHk9IjU2IiB3aWR0aD0iNi41IiBoZWlnaHQ9IjEyIiByeD0iMy4yNSIgZmlsbD0iI0ZGRkZGRiIgLz48cmVjdCB4PSI3MC41IiB5PSI1NiIgd2lkdGg9IjYuNSIgaGVpZ2h0PSIxMiIgcng9IjMuMjUiIGZpbGw9IiNGRkZGRkYiIC8+PGNpcmNsZSBjeD0iNjQiIGN5PSI3MiIgcj0iMi42IiBmaWxsPSIjRkI3Mjk5IiAvPjwvc3ZnPg==
// @homepageURL  https://github.com/Noctyn/bili-ip
// @supportURL   https://github.com/Noctyn/bili-ip/issues
// @updateURL    https://raw.githubusercontent.com/Noctyn/bili-ip/main/bili-ip.user.js
// @downloadURL  https://raw.githubusercontent.com/Noctyn/bili-ip/main/bili-ip.user.js
// @match        https://www.bilibili.com/*
// @match        https://space.bilibili.com/*
// @match        https://t.bilibili.com/*
// @match        https://search.bilibili.com/*
// @match        https://live.bilibili.com/*
// @match        https://message.bilibili.com/*
// @match        https://manga.bilibili.com/*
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

  const BILI_IP_VERSION = "1.3.7";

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
    if (key === SETTINGS_KEY) {
      cachedSettings = null;
    }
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
    enableVideoDetail: true,
    enableComments: true,
    enableDynamic: true,
  };

  const SETTINGS_KEY = 'bili_ip_settings_v1';
  let cachedSettings = null;
  let cachedSettingsBridge = undefined;

  /**
   * Invalidate in-memory settings cache.
   */
  function invalidateSettingsCache() {
    cachedSettings = null;
    cachedSettingsBridge = undefined;
  }

  /**
   * Load user configuration merged with defaults (memoized in memory to avoid
   * repeated GM_getValue calls on hot paths like pointerover and comment rendering).
   * @returns {typeof DEFAULT_SETTINGS}
   */
  function getSettings() {
    const bridge = getBridge();
    if (cachedSettings && cachedSettingsBridge === bridge) {
      return cachedSettings;
    }
    const saved = gmGet(SETTINGS_KEY, null);
    cachedSettingsBridge = bridge;
    if (!saved || typeof saved !== 'object') {
      cachedSettings = { ...DEFAULT_SETTINGS };
      return cachedSettings;
    }
    cachedSettings = { ...DEFAULT_SETTINGS, ...saved };
    return cachedSettings;
  }

  /**
   * Persist partial configuration updates.
   * @param {Partial<typeof DEFAULT_SETTINGS>} partial
   * @returns {typeof DEFAULT_SETTINGS}
   */
  function saveSettings(partial) {
    const next = { ...getSettings(), ...partial };
    gmSet(SETTINGS_KEY, next);
    cachedSettings = next;
    cachedSettingsBridge = getBridge();
    return next;
  }

  // --- src/core/location.js ---
  /**
   * IP location text normalization and ID extraction helpers.
   */

  const MARKER_RE = /(?:IP\s*属地|属地|发布于)\s*[：:\s]*/gi;
  const IP_PREFIX_RE = /^IP\s*[：:\s]/i;
  const IP_PREFIX_STRIP_RE = /^IP\s*[：:\s]*/i;
  const SPLIT_RE = /[·•|｜]/;
  const VIEW_SUFFIX_RE = /\s+\d+(?:\.\d+)?[万亿]?浏览.*$/;
  const INVALID_LITERAL_RE = /^(?:null|undefined)$/i;
  const DIGITS_ONLY_RE = /^\d+$/;
  const NON_LOC_RE = /(?:浏览|阅读|点赞|评论|转发|编辑于|分钟前|小时前|天前|昨天|刚刚|\d{4}[-年/.]\d{1,2})/;
  const BVID_RE = /BV1[0-9A-Za-z]{9}/;
  const SPACE_MID_RE = /space\.bilibili\.com\/(\d+)/;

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

    MARKER_RE.lastIndex = 0;
    let lastEnd = -1;
    let match;
    while ((match = MARKER_RE.exec(s)) !== null) {
      lastEnd = match.index + match[0].length;
    }
    if (lastEnd >= 0) {
      s = s.slice(lastEnd).trim();
    } else if (IP_PREFIX_RE.test(s)) {
      s = s.replace(IP_PREFIX_STRIP_RE, '').trim();
    }

    s = s
      .split(SPLIT_RE)[0]
      .replace(VIEW_SUFFIX_RE, '')
      .trim();

    if (
      !s ||
      INVALID_LITERAL_RE.test(s) ||
      DIGITS_ONLY_RE.test(s) ||
      NON_LOC_RE.test(s)
    ) {
      return '';
    }
    return s;
  }

  /**
   * Extract BV ID from a URL or text string.
   * @param {unknown} str
   * @returns {string | null}
   */
  function extractBvid(str) {
    if (typeof str !== 'string' || !str) return null;
    const m = str.match(BVID_RE);
    return m ? m[0] : null;
  }

  /**
   * Extract numeric user mid from a space URL or profile href.
   * @param {unknown} url
   * @returns {string | null}
   */
  function extractMidFromUrl(url) {
    if (typeof url !== 'string' || !url) return null;
    const m = url.match(SPACE_MID_RE);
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
  const DEFAULT_FLUSH_DELAY_MS = 1500;
  class TtlCache {
    /**
     * @param {{ maxMemory?: number, persist?: boolean, flushDelayMs?: number }} [opts]
     */
    constructor(opts = {}) {
      this.maxMemory = opts.maxMemory || 1200;
      this.persist = opts.persist !== false;
      this.flushDelayMs = opts.flushDelayMs !== undefined ? opts.flushDelayMs : DEFAULT_FLUSH_DELAY_MS;
      this.mem = new Map();
      this.loaded = false;
      this._dirty = false;
      this._flushTimer = null;
      this._unloadHooked = false;
    }

    _bindUnloadFlush() {
      if (!this.persist || this._unloadHooked) return;
      this._unloadHooked = true;
      const onFlush = () => {
        if (this._dirty) this.flushNow();
      };
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('pagehide', onFlush);
      }
      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') onFlush();
        });
      }
    }

    _ensureLoaded() {
      if (this.loaded) return;
      this.loaded = true;
      if (!this.persist) return;
      this._bindUnloadFlush();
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
      this._dirty = false;
      const now = Date.now();
      const obj = {};
      const entries = [...this.mem.entries()].filter(([, e]) => e.exp > now);
      const slice = entries.slice(-MAX_PERSISTED_ENTRIES);
      for (const [k, e] of slice) {
        obj[k] = e;
      }
      gmSet(CACHE_STORAGE_KEY, obj);
    }

    _scheduleFlush() {
      if (!this.persist) return;
      this._bindUnloadFlush();
      this._dirty = true;
      if (this.flushDelayMs <= 0) {
        this._flush();
        return;
      }
      if (this._flushTimer !== null) return;
      this._flushTimer = setTimeout(() => {
        this._flushTimer = null;
        if (this._dirty) this._flush();
      }, this.flushDelayMs);
      if (typeof this._flushTimer?.unref === 'function') {
        this._flushTimer.unref();
      }
    }

    /**
     * Immediately persist any pending dirty cache entries.
     */
    flushNow() {
      if (this._flushTimer !== null) {
        clearTimeout(this._flushTimer);
        this._flushTimer = null;
      }
      if (this._dirty) {
        this._flush();
      }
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
      this._scheduleFlush();
    }

    clear() {
      if (this._flushTimer !== null) {
        clearTimeout(this._flushTimer);
        this._flushTimer = null;
      }
      this._dirty = false;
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

  const textEncoder = new TextEncoder();
  const textDecoder = new TextDecoder();
  function pbStr(fieldNo, str) {
    return pbBytes(fieldNo, textEncoder.encode(str));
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
        return textDecoder.decode(locField.value);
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

  const BUVID_CACHE_KEY = 'bili_ip_buvid_v1';
  const BUVID_RE = /^XY[0-9A-F]{35}$/;
  let cachedBuvid = '';

  function randomHex(length) {
    const byteCount = Math.ceil(length / 2);
    let hex = '';
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(byteCount);
      globalThis.crypto.getRandomValues(bytes);
      for (let i = 0; i < bytes.length; i += 1) {
        hex += bytes[i].toString(16).padStart(2, '0');
      }
    } else {
      for (let i = 0; i < byteCount; i += 1) {
        hex += Math.floor(Math.random() * 256).toString(16).padStart(2, '0');
      }
    }
    return hex.slice(0, length);
  }

  /**
   * Generate a 37-char Bilibili Android `XY` buvid matching official checksum positions.
   * @returns {string}
   */
  function generateBuvid() {
    const hash = md5(`${randomHex(32)}|${Date.now()}`).toUpperCase();
    return `XY${hash[2]}${hash[12]}${hash[22]}${hash}`;
  }

  /**
   * Return a persisted per-install Android `XY` buvid, generating and caching one on first use.
   * @returns {string}
   */
  function getOrCreateBuvid() {
    if (BUVID_RE.test(cachedBuvid)) {
      return cachedBuvid;
    }
    const stored = String(gmGet(BUVID_CACHE_KEY, '') || '').trim();
    if (BUVID_RE.test(stored)) {
      cachedBuvid = stored;
      return stored;
    }
    const next = generateBuvid();
    cachedBuvid = next;
    gmSet(BUVID_CACHE_KEY, next);
    return next;
  }

  /**
   * Generate a per-request `x-bili-trace-id` header (`32hex:16hex:0:0`).
   * @returns {string}
   */
  function generateBiliTraceId() {
    const tsHex = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0').slice(-8);
    return `${randomHex(24)}${tsHex}:${randomHex(8)}${tsHex}:0:0`;
  }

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
   * Synchronously check whether Home IP is already resolved in cache or auth is absent.
   * Returns `null` when an async `fetchHomeIp` call is needed.
   * @param {string | number} mid
   * @returns {{ status: string, location: string } | null}
   */
  function getCachedHomeIp(mid) {
    const midStr = String(mid || '').trim();
    if (!midStr || !/^\d+$/.test(midStr)) {
      return null;
    }
    const accessKey = (getSettings().accessKey || '').trim();
    if (!accessKey) {
      return { status: 'no_auth', location: '' };
    }
    const cached = sharedCache.get(`home:${midStr}`);
    return cached && typeof cached === 'object' ? cached : null;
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
    if (cached && typeof cached === 'object') {
      return { ...cached, pubLocationText: normalizeLocation(cached.pubLocationText) };
    }

    return apiQueue.run(cacheKey, async () => {
      const again = sharedCache.get(cacheKey);
      if (again && typeof again === 'object') {
        return { ...again, pubLocationText: normalizeLocation(again.pubLocationText) };
      }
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
   * Fetch article author Publish IP via `api.bilibili.com/x/article/viewinfo` (uses web login cookies, no access_key required).
   * Works for classic `/read/cv<id>` and Opus articles (`__INITIAL_STATE__.detail.basic.article_type === 0`).
   * @param {string | number} cvId
   * @returns {Promise<string>}
   */
  async function fetchArticlePublishIp(cvId) {
    const idStr = String(cvId || '').trim();
    if (!idStr || !/^\d+$/.test(idStr)) return '';
    const cacheKey = `articleip:${idStr}`;
    const cached = sharedCache.get(cacheKey);
    if (typeof cached === 'string') return normalizeLocation(cached);

    return apiQueue.run(cacheKey, async () => {
      const again = sharedCache.get(cacheKey);
      if (typeof again === 'string') return normalizeLocation(again);
      try {
        const res = await gmRequest({
          method: 'GET',
          url: `https://api.bilibili.com/x/article/viewinfo?id=${encodeURIComponent(idStr)}`,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Referer': `https://www.bilibili.com/read/cv${idStr}`,
          },
          anonymous: false,
        });
        const json = parseJsonSafe(res.responseText);
        if (!json || json.code !== 0) return '';
        const loc = normalizeLocation(json.data?.location);
        sharedCache.set(cacheKey, loc, loc ? TTL_DYN_IP : 5 * 60 * 1000);
        return loc;
      } catch {
        return '';
      }
    });
  }

  /**
   * Fetch dynamic Publish IP via `api.bilibili.com/x/v2/dynamic/dyn/space` (requires access_key).
   * Caches all returned dynamics for `hostMid` in one batch.
   * @param {string | number} hostMid
   * @returns {Promise<Record<string, string>>} map of dynId -> normalized location
   */
  function normalizeBatchMap(batch) {
    const out = {};
    for (const [k, v] of Object.entries(batch)) {
      const clean = normalizeLocation(v);
      if (clean) out[k] = clean;
    }
    return out;
  }
  async function fetchDynamicSpacePublishIps(hostMid) {
    const midStr = String(hostMid || '').trim();
    const accessKey = (getSettings().accessKey || '').trim();
    if (!midStr || !accessKey) return {};

    const batchKey = `dynspace:${midStr}`;
    const cachedBatch = sharedCache.get(batchKey);
    if (cachedBatch && typeof cachedBatch === 'object') {
      return normalizeBatchMap(cachedBatch);
    }

    return apiQueue.run(batchKey, async () => {
      const again = sharedCache.get(batchKey);
      if (again && typeof again === 'object') {
        return normalizeBatchMap(again);
      }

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
    if (typeof cached === 'string') return normalizeLocation(cached);

    const accessKey = (getSettings().accessKey || '').trim();
    if (!accessKey) return '';

    return apiQueue.run(`grpc:${cacheKey}`, async () => {
      const again = sharedCache.get(cacheKey);
      if (typeof again === 'string') return normalizeLocation(again);

      const buvid = getOrCreateBuvid();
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
            'x-bili-trace-id': generateBiliTraceId(),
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
        sharedCache.set(cacheKey, loc, loc ? TTL_DYN_IP : 5 * 60 * 1000);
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

  // --- src/core/hydration.js ---
  /**
   * SSR Hydration Gate to prevent mutating Bilibili DOM before Vue 2/3 finishes hydration.
   *
   * Bilibili video pages serve Vue 2 SSR markup (`#app[data-server-rendered="true"]`) and defer
   * loading `video.*.js` (`__INITIAL_STATE__.insertScripts`). Mutating any descendant inside `#app`
   * before `$mount('#app')` finishes triggers a hydration bailout -> `#app` rebuild -> duplicate
   * `BiliHeader` initialization -> 64px blank `#biliMainHeader`.
   */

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
  function isDocumentHydrating(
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

  // --- src/core/interceptor.js ---
  /**
   * Passive network interceptor (fetch & XMLHttpRequest at document-start)
   * and structured in-memory store for:
   * - Comments (reply_control.location indexed by rpid + composite fallback keys)
   * - Videos (Related / Ranking / Popular / View pub_location)
   * - Dynamics & Opus (dynId -> mid, bvid, pubLocationText, pubTime)
   * - Hover Card user requests (/x/web-interface/card)
   */

  const MAX_REPLY_ENTRIES = 2500;
  const MAX_VIDEO_ENTRIES = 1000;
  const MAX_DYNAMIC_ENTRIES = 1000;

  function boundedSet(map, key, value, maxSize) {
    if (map.has(key)) map.delete(key);
    map.set(key, value);
    while (map.size > maxSize) {
      const oldest = map.keys().next().value;
      map.delete(oldest);
    }
  }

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
      this.dynamicsByName = new Map();
      this.lastHoverCardMid = null;
      this.listeners = new Set();
    }

    clearReplies() {
      this.replyById.clear();
      this.replyByMidText.clear();
      this.replyByMidTime.clear();
    }

    _recordDynamic(record) {
      const prev = this.dynamics.get(record.id);
      if (prev && prev.name && prev.name !== record.name) {
        const oldBucket = this.dynamicsByName.get(prev.name);
        if (oldBucket) {
          oldBucket.delete(record.id);
          if (oldBucket.size === 0) this.dynamicsByName.delete(prev.name);
        }
      }
      if (this.dynamics.has(record.id)) this.dynamics.delete(record.id);
      this.dynamics.set(record.id, record);
      if (record.name) {
        let bucket = this.dynamicsByName.get(record.name);
        if (!bucket) {
          bucket = new Set();
          this.dynamicsByName.set(record.name, bucket);
        }
        bucket.add(record.id);
      }
      while (this.dynamics.size > MAX_DYNAMIC_ENTRIES) {
        const oldestKey = this.dynamics.keys().next().value;
        const oldestVal = this.dynamics.get(oldestKey);
        this.dynamics.delete(oldestKey);
        if (oldestVal?.name) {
          const b = this.dynamicsByName.get(oldestVal.name);
          if (b) {
            b.delete(oldestKey);
            if (b.size === 0) this.dynamicsByName.delete(oldestVal.name);
          }
        }
      }
    }

    findDynamicByNameAndTime(nameText, timeText) {
      if (!nameText) return null;
      const bucket = this.dynamicsByName.get(nameText);
      if (!bucket || bucket.size === 0) return null;
      for (const id of bucket) {
        const candidate = this.dynamics.get(id);
        if (!candidate) continue;
        if (
          !timeText ||
          !candidate.pubTime ||
          timeText.includes(candidate.pubTime) ||
          candidate.pubTime.includes(timeText)
        ) {
          return candidate;
        }
      }
      return null;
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
          if (rpid) boundedSet(this.replyById, rpid, loc, MAX_REPLY_ENTRIES);
          if (mid && msg) boundedSet(this.replyByMidText, `${mid}|${msg}`, loc, MAX_REPLY_ENTRIES);
          if (mid && timeDesc) boundedSet(this.replyByMidTime, `${mid}|${timeDesc}`, loc, MAX_REPLY_ENTRIES);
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
      boundedSet(this.videoLocations, bvid, loc, MAX_VIDEO_ENTRIES);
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
          this._recordDynamic({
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
    const s = getSettings();
    if (url.includes('/x/v2/reply/')) return Boolean(s.enableComments);
    if (
      url.includes('/x/web-interface/view') ||
      url.includes('/x/web-interface/ranking') ||
      url.includes('/x/web-interface/popular')
    ) {
      return Boolean(s.enableVideoDetail || s.enableDynamic);
    }
    if (url.includes('/x/polymer/web-dynamic/')) return Boolean(s.enableDynamic);
    if (url.includes('/x/web-interface/card')) return Boolean(s.enableHoverCard);
    return false;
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
   * Native Bilibili-aligned plain metadata styles for IP属地 display and Shadow DOM injection.
   */
  const BILI_IP_COMMENT_SHADOW_CSS = `
  .bili-ip-badge {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    margin-left: 10px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--text3, #9499a0);
    font-size: 13px;
    font-weight: 400;
    line-height: 18px;
    letter-spacing: 0;
    vertical-align: baseline;
    white-space: nowrap;
    user-select: none;
    flex-shrink: 0;
  }
  :host([dark]) .bili-ip-badge {
    color: var(--text3, #757a81);
  }
  @media (prefers-color-scheme: dark) {
    .bili-ip-badge {
      color: var(--text3, #757a81);
    }
  }
  `;
  const BILI_IP_CARD_SHADOW_CSS = `
  .bili-ip-badge {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--text3, #9499a0);
    font-size: 12px;
    font-weight: 400;
    line-height: 18px;
    white-space: nowrap;
    user-select: none;
    flex-shrink: 0;
  }
  .bili-ip-card-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    margin: 8px 0 4px 0;
    padding: 0;
    background: transparent;
    border: none;
    box-sizing: border-box;
  }
  .bili-ip-card-meta .bili-ip-badge--card-row {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    max-width: 100%;
    height: 18px;
    line-height: 18px;
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: 0;
    font-size: 12px;
    font-weight: 400;
    color: var(--text2, #61666d);
    transition: color 0.15s ease;
  }
  .bili-ip-card-meta .bili-ip-card__icon {
    display: inline-block;
    flex-shrink: 0;
    margin: 0 6px 0 0;
    color: currentColor;
  }
  .bili-ip-card-meta .bili-ip-card__text {
    color: var(--text2, #61666d);
    line-height: 18px;
  }
  .bili-ip-card-meta .bili-ip-card__text--muted {
    color: var(--text3, #9499a0);
  }
  .bili-ip-card-meta .bili-ip-card__text--auth {
    color: var(--text2, #61666d);
  }
  .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty {
    color: var(--text3, #9499a0);
  }
  .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth {
    cursor: pointer;
  }
  .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
  .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text {
    color: #00aeec;
  }
  .bili-ip-card-meta .bili-ip-card-uid {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    max-width: 100%;
    height: 18px;
    line-height: 18px;
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    background: transparent;
    border: none;
    font-size: 12px;
    font-weight: 400;
    color: var(--text3, #9499a0);
    cursor: pointer;
    user-select: text;
    white-space: nowrap;
    transition: color 0.15s ease;
  }
  .bili-ip-card-meta .bili-ip-card-uid:hover {
    color: #00aeec;
  }
  .bili-ip-card-meta .bili-ip-card-uid__text {
    line-height: 18px;
    font-variant-numeric: tabular-nums;
  }
  .bili-ip-card-meta .bili-ip-card-uid__copied {
    margin-left: 6px;
    font-size: 11px;
    color: #00aeec;
  }
  .bili-ip-skeleton {
    display: inline-block;
    width: 38px;
    height: 11px;
    border-radius: 3px;
    vertical-align: middle;
    background: linear-gradient(
      90deg,
      rgba(148, 153, 160, 0.16) 25%,
      rgba(148, 153, 160, 0.32) 50%,
      rgba(148, 153, 160, 0.16) 75%
    );
    background-size: 200% 100%;
    animation: bili-ip-shimmer 1.2s ease-in-out infinite;
  }
  .bili-ip-skeleton--card {
    width: 38px;
    height: 10px;
  }
  @keyframes bili-ip-shimmer {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }
  @media (prefers-reduced-motion: reduce) {
    .bili-ip-skeleton { animation: none; }
  }
  :host([dark]) .bili-ip-skeleton {
    background: linear-gradient(
      90deg,
      rgba(255, 255, 255, 0.08) 25%,
      rgba(255, 255, 255, 0.18) 50%,
      rgba(255, 255, 255, 0.08) 75%
    );
    background-size: 200% 100%;
  }
  :host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row,
  :host([dark]) .bili-ip-card-meta .bili-ip-card__text {
    color: var(--text2, #a2a7ae);
  }
  :host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty,
  :host([dark]) .bili-ip-card-meta .bili-ip-card__text--muted,
  :host([dark]) .bili-ip-card-meta .bili-ip-card-uid {
    color: var(--text3, #757a81);
  }
  :host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
  :host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text,
  :host([dark]) .bili-ip-card-meta .bili-ip-card-uid:hover {
    color: #36b9ec;
  }
  `;
  const BILI_IP_BADGE_CSS = `
  /* Default inline metadata (comments, sub-replies, dynamic/opus timestamps) */
  .bili-ip-badge {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    margin-left: 10px;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--text3, #9499a0);
    font-size: 13px;
    font-weight: 400;
    line-height: 18px;
    letter-spacing: 0;
    vertical-align: baseline;
    white-space: nowrap;
    user-select: none;
    flex-shrink: 0;
  }

  /* Video detail metadata bar (.video-info-detail-list / .pubdate-ip) */
  .bili-ip-badge--video-meta {
    margin-left: 12px;
    font-size: 13px;
    line-height: 18px;
    color: var(--text3, #9499a0);
  }

  /* Auth prompt styling (compact inline) */
  .bili-ip-badge--auth {
    cursor: pointer;
    color: var(--text3, #9499a0);
    transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
  }

  .bili-ip-badge--auth:hover {
    color: #00aeec;
  }

  /* Space header banner pill */
  .bili-ip-badge--banner {
    background: rgba(0, 0, 0, 0.34);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    color: rgba(255, 255, 255, 0.90);
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: 4px;
    padding: 1px 7px;
    margin-left: 8px;
    font-size: 12px;
    line-height: 18px;
  }

  .bili-ip-badge--banner.bili-ip-badge--auth {
    background: rgba(0, 0, 0, 0.26);
    color: rgba(255, 255, 255, 0.85);
    border: 1px dashed rgba(255, 255, 255, 0.34);
  }

  .bili-ip-badge--banner.bili-ip-badge--auth:hover {
    background: rgba(0, 174, 236, 0.22);
    border-color: rgba(35, 173, 229, 0.72);
    color: #ffffff;
  }

  /* Hover Card Bilibili-App-aligned frameless [IP] + [UID] metadata rows (fixed height prevents layout bounce) */
  .bili-ip-card-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    margin: 8px 0 4px 0;
    padding: 0;
    background: transparent;
    border: none;
    box-sizing: border-box;
  }

  .user-card-m-exp .info .bili-ip-card-meta {
    margin: 6px 0 6px 0;
  }

  .bili-ip-card-meta .bili-ip-badge--card-row {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    max-width: 100%;
    height: 18px;
    line-height: 18px;
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: 0;
    font-size: 12px;
    font-weight: 400;
    color: var(--text2, #61666d);
    transition: color 0.15s ease;
  }

  .bili-ip-card-meta .bili-ip-card__icon {
    display: inline-block;
    flex-shrink: 0;
    margin: 0 6px 0 0;
    color: currentColor;
  }

  .bili-ip-card-meta .bili-ip-card__text {
    color: var(--text2, #61666d);
    line-height: 18px;
  }

  .bili-ip-card-meta .bili-ip-card__text--muted {
    color: var(--text3, #9499a0);
  }

  .bili-ip-card-meta .bili-ip-card__text--auth {
    color: var(--text2, #61666d);
  }

  .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty {
    color: var(--text3, #9499a0);
  }

  .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth {
    cursor: pointer;
  }

  .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
  .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text {
    color: #00aeec;
  }

  .bili-ip-card-meta .bili-ip-card-uid {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    max-width: 100%;
    height: 18px;
    line-height: 18px;
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    background: transparent;
    border: none;
    font-size: 12px;
    font-weight: 400;
    color: var(--text3, #9499a0);
    cursor: pointer;
    user-select: text;
    white-space: nowrap;
    transition: color 0.15s ease;
  }

  .bili-ip-card-meta .bili-ip-card-uid:hover {
    color: #00aeec;
  }

  .bili-ip-card-meta .bili-ip-card-uid__text {
    line-height: 18px;
    font-variant-numeric: tabular-nums;
  }

  .bili-ip-card-meta .bili-ip-card-uid__copied {
    margin-left: 6px;
    font-size: 11px;
    color: #00aeec;
  }

  .bili-ip-skeleton--card {
    width: 38px;
    height: 10px;
  }

  @keyframes bili-ip-shimmer {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }

  .bili-ip-loading-label {
    color: var(--text3, #9499a0);
  }

  .bili-ip-skeleton {
    display: inline-block;
    width: 38px;
    height: 11px;
    border-radius: 3px;
    vertical-align: middle;
    background: linear-gradient(
      90deg,
      rgba(148, 153, 160, 0.16) 25%,
      rgba(148, 153, 160, 0.32) 50%,
      rgba(148, 153, 160, 0.16) 75%
    );
    background-size: 200% 100%;
    animation: bili-ip-shimmer 1.2s ease-in-out infinite;
  }

  .bili-ip-skeleton--inline {
    width: 28px;
    height: 11px;
  }

  @media (prefers-reduced-motion: reduce) {
    .bili-ip-skeleton {
      animation: none;
    }
  }

  /* Navbar self avatar hover popover inline coins-row item */
  .bili-header .avatar-panel-popover .coins-item,
  .avatar-panel-popover .coins-item {
    flex-wrap: wrap;
    row-gap: 4px;
  }

  .bili-header .avatar-panel-popover .bili-ip-badge--popover-row,
  .avatar-panel-popover .bili-ip-badge--popover-row {
    display: inline-flex;
    align-items: center;
    margin: 0;
    padding: 0;
    background: transparent;
    border: none;
    font-size: 12px;
    line-height: 19.2px;
    font-weight: 400;
    white-space: nowrap;
  }

  .bili-header .avatar-panel-popover .bili-ip-popover__label,
  .avatar-panel-popover .bili-ip-popover__label {
    display: inline-block;
    color: var(--text3, #9499a0);
    margin: 0 5px 0 0;
  }

  .bili-header .avatar-panel-popover .bili-ip-popover__val,
  .avatar-panel-popover .bili-ip-popover__val {
    display: inline-block;
    color: var(--text1, #18191c);
    margin: 0;
  }

  .bili-header .avatar-panel-popover .bili-ip-badge--popover-row.bili-ip-badge--auth,
  .avatar-panel-popover .bili-ip-badge--popover-row.bili-ip-badge--auth {
    cursor: pointer;
  }

  .bili-header .avatar-panel-popover .bili-ip-badge--popover-row.bili-ip-badge--auth:hover .bili-ip-popover__label,
  .bili-header .avatar-panel-popover .bili-ip-badge--popover-row.bili-ip-badge--auth:hover .bili-ip-popover__val,
  .avatar-panel-popover .bili-ip-badge--popover-row.bili-ip-badge--auth:hover .bili-ip-popover__label,
  .avatar-panel-popover .bili-ip-badge--popover-row.bili-ip-badge--auth:hover .bili-ip-popover__val {
    color: #00aeec;
  }

  .bili-ip-space-header-slot {
    display: inline-flex;
    align-items: center;
    margin-left: 8px;
  }

  /* Dark theme support */
  html.night-mode .bili-ip-badge:not(.bili-ip-badge--banner),
  html[data-theme="dark"] .bili-ip-badge:not(.bili-ip-badge--banner),
  html.bili_dark .bili-ip-badge:not(.bili-ip-badge--banner),
  :host([dark]) .bili-ip-badge:not(.bili-ip-badge--banner) {
    color: var(--text3, #757a81);
  }

  html.night-mode .bili-header .avatar-panel-popover .bili-ip-popover__label,
  html[data-theme="dark"] .bili-header .avatar-panel-popover .bili-ip-popover__label,
  html.bili_dark .bili-header .avatar-panel-popover .bili-ip-popover__label,
  :host([dark]) .bili-header .avatar-panel-popover .bili-ip-popover__label,
  html.night-mode .avatar-panel-popover .bili-ip-popover__label,
  html[data-theme="dark"] .avatar-panel-popover .bili-ip-popover__label,
  html.bili_dark .avatar-panel-popover .bili-ip-popover__label,
  :host([dark]) .avatar-panel-popover .bili-ip-popover__label {
    color: var(--text3, #757a81);
  }

  html.night-mode .bili-header .avatar-panel-popover .bili-ip-popover__val,
  html[data-theme="dark"] .bili-header .avatar-panel-popover .bili-ip-popover__val,
  html.bili_dark .bili-header .avatar-panel-popover .bili-ip-popover__val,
  :host([dark]) .bili-header .avatar-panel-popover .bili-ip-popover__val,
  html.night-mode .avatar-panel-popover .bili-ip-popover__val,
  html[data-theme="dark"] .avatar-panel-popover .bili-ip-popover__val,
  html.bili_dark .avatar-panel-popover .bili-ip-popover__val,
  :host([dark]) .avatar-panel-popover .bili-ip-popover__val {
    color: var(--text1, #e7e9eb);
  }

  html.night-mode .bili-ip-skeleton,
  html[data-theme="dark"] .bili-ip-skeleton,
  html.bili_dark .bili-ip-skeleton,
  :host([dark]) .bili-ip-skeleton {
    background: linear-gradient(
      90deg,
      rgba(255, 255, 255, 0.08) 25%,
      rgba(255, 255, 255, 0.18) 50%,
      rgba(255, 255, 255, 0.08) 75%
    );
    background-size: 200% 100%;
  }

  html.night-mode .bili-ip-card-meta .bili-ip-badge--card-row,
  html[data-theme="dark"] .bili-ip-card-meta .bili-ip-badge--card-row,
  html.bili_dark .bili-ip-card-meta .bili-ip-badge--card-row,
  :host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row,
  html.night-mode .bili-ip-card-meta .bili-ip-card__text,
  html[data-theme="dark"] .bili-ip-card-meta .bili-ip-card__text,
  html.bili_dark .bili-ip-card-meta .bili-ip-card__text,
  :host([dark]) .bili-ip-card-meta .bili-ip-card__text {
    color: var(--text2, #a2a7ae);
  }

  html.night-mode .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty,
  html[data-theme="dark"] .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty,
  html.bili_dark .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty,
  :host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty,
  html.night-mode .bili-ip-card-meta .bili-ip-card__text--muted,
  html[data-theme="dark"] .bili-ip-card-meta .bili-ip-card__text--muted,
  html.bili_dark .bili-ip-card-meta .bili-ip-card__text--muted,
  :host([dark]) .bili-ip-card-meta .bili-ip-card__text--muted,
  html.night-mode .bili-ip-card-meta .bili-ip-card-uid,
  html[data-theme="dark"] .bili-ip-card-meta .bili-ip-card-uid,
  html.bili_dark .bili-ip-card-meta .bili-ip-card-uid,
  :host([dark]) .bili-ip-card-meta .bili-ip-card-uid {
    color: var(--text3, #757a81);
  }

  html.night-mode .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
  html[data-theme="dark"] .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
  html.bili_dark .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
  :host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
  html.night-mode .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text,
  html[data-theme="dark"] .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text,
  html.bili_dark .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text,
  :host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text,
  html.night-mode .bili-ip-card-meta .bili-ip-card-uid:hover,
  html[data-theme="dark"] .bili-ip-card-meta .bili-ip-card-uid:hover,
  html.bili_dark .bili-ip-card-meta .bili-ip-card-uid:hover,
  :host([dark]) .bili-ip-card-meta .bili-ip-card-uid:hover {
    color: #36b9ec;
  }

  html.night-mode .bili-ip-badge--auth:not(.bili-ip-badge--banner):hover,
  html[data-theme="dark"] .bili-ip-badge--auth:not(.bili-ip-badge--banner):hover,
  html.bili_dark .bili-ip-badge--auth:not(.bili-ip-badge--banner):hover,
  :host([dark]) .bili-ip-badge--auth:not(.bili-ip-badge--banner):hover {
    color: #36b9ec;
  }

  @media (prefers-color-scheme: dark) {
    .bili-ip-badge:not(.bili-ip-badge--banner) {
      color: var(--text3, #757a81);
    }
    .bili-header .avatar-panel-popover .bili-ip-popover__label,
    .avatar-panel-popover .bili-ip-popover__label {
      color: var(--text3, #757a81);
    }
    .bili-header .avatar-panel-popover .bili-ip-popover__val,
    .avatar-panel-popover .bili-ip-popover__val {
      color: var(--text1, #e7e9eb);
    }
    .bili-ip-badge--auth:not(.bili-ip-badge--banner):hover {
      color: #36b9ec;
    }
  }
  `;

  let globalInjected = false;
  const styledShadows = new WeakMap();
  const sharedSheets = new Map();

  function getShadowCssByVariant(variant) {
    if (variant === 'comment') return BILI_IP_COMMENT_SHADOW_CSS;
    if (variant === 'card') return BILI_IP_CARD_SHADOW_CSS;
    return BILI_IP_BADGE_CSS;
  }

  function getSharedStyleSheet(variant) {
    if (sharedSheets.has(variant)) return sharedSheets.get(variant);
    let sheet = null;
    try {
      const SheetCtor =
        (pageWindow && typeof pageWindow.CSSStyleSheet === 'function' && pageWindow.CSSStyleSheet) ||
        (typeof CSSStyleSheet === 'function' ? CSSStyleSheet : null);
      if (SheetCtor) {
        const s = new SheetCtor();
        if (typeof s.replaceSync === 'function') {
          s.replaceSync(getShadowCssByVariant(variant));
          sheet = s;
        }
      }
    } catch {
      sheet = null;
    }
    sharedSheets.set(variant, sheet);
    return sheet;
  }
  function injectGlobalStyle() {
    if (globalInjected) return;
    globalInjected = true;
    gmAddStyle(BILI_IP_BADGE_CSS);
  }

  /**
   * Ensure badge CSS is injected inside an open ShadowRoot.
   * Prefers Constructable Stylesheets (`adoptedStyleSheets`) so hundreds of comment
   * ShadowRoots share a single parsed CSSStyleSheet instance with zero CSS duplication.
   * @param {ShadowRoot | null | undefined} shadowRoot
   * @param {'comment' | 'card' | 'full'} [variant]
   */
  function ensureShadowStyle(shadowRoot, variant = 'full') {
    if (!shadowRoot) return;
    const applied = styledShadows.get(shadowRoot);
    if (applied === variant || applied === 'full') return;
    styledShadows.set(shadowRoot, variant);

    try {
      if (Array.isArray(shadowRoot.adoptedStyleSheets)) {
        const sheet = getSharedStyleSheet(variant);
        if (sheet) {
          if (!shadowRoot.adoptedStyleSheets.includes(sheet)) {
            shadowRoot.adoptedStyleSheets = [...shadowRoot.adoptedStyleSheets, sheet];
          }
          return;
        }
      }
    } catch {
      // fallback to <style> injection when adoptedStyleSheets is restricted
    }

    try {
      const style = document.createElement('style');
      style.setAttribute('data-bili-ip-style', variant);
      style.textContent = getShadowCssByVariant(variant);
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

  // --- src/ui/settingsModal.js ---
  /**
   * Shadow-DOM-isolated Settings & TV QR Authorization Modal.
   * Adapts to Bilibili light/dark theme, uses native Bilibili #00aeec toggle switches,
   * and keeps the QR canvas crisp on a high-contrast white padded card.
   */

  const MODAL_HOST_ID = 'bili-ip-settings-modal-host';

  /**
   * Parse a CSS hex or rgb()/rgba() color string into relative luminance (0..255).
   * Returns `null` when empty, unparseable, or effectively transparent (`alpha <= 0.01`).
   * @param {string | null | undefined} colorStr
   * @returns {number | null}
   */
  function parseColorLuminance(colorStr) {
    if (typeof colorStr !== 'string') return null;
    const s = colorStr.trim().toLowerCase();
    if (!s || s === 'transparent' || s === 'none' || s === 'inherit' || s === 'initial') {
      return null;
    }

    let r;
    let g;
    let b;
    let a = 1;

    if (s.startsWith('#')) {
      const hex = s.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        r = parseInt(hex[0] + hex[0], 16);
        g = parseInt(hex[1] + hex[1], 16);
        b = parseInt(hex[2] + hex[2], 16);
        if (hex.length === 4) a = parseInt(hex[3] + hex[3], 16) / 255;
      } else if (hex.length === 6 || hex.length === 8) {
        r = parseInt(hex.slice(0, 2), 16);
        g = parseInt(hex.slice(2, 4), 16);
        b = parseInt(hex.slice(4, 6), 16);
        if (hex.length === 8) a = parseInt(hex.slice(6, 8), 16) / 255;
      } else {
        return null;
      }
    } else {
      const m = s.match(
        /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/
      );
      if (!m) return null;
      r = Number(m[1]);
      g = Number(m[2]);
      b = Number(m[3]);
      if (m[4] !== undefined) {
        a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : Number(m[4]);
      }
    }

    if (![r, g, b, a].every(Number.isFinite) || a <= 0.01) {
      return null;
    }
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function isBiliDarkTheme() {
    const html = typeof document !== 'undefined' ? document.documentElement : null;
    if (html) {
      if (
        html.classList.contains('night-mode') ||
        html.classList.contains('bili_dark') ||
        html.getAttribute('data-theme') === 'dark'
      ) {
        return true;
      }
      if (html.getAttribute('data-theme') === 'light') {
        return false;
      }

      try {
        const bg1Lum = parseColorLuminance(getComputedStyle(html).getPropertyValue('--bg1'));
        if (bg1Lum !== null) return bg1Lum < 128;
      } catch {
        // ignore
      }
    }

    if (typeof document !== 'undefined') {
      for (const el of [document.body, document.documentElement]) {
        if (!el) continue;
        try {
          const lum = parseColorLuminance(getComputedStyle(el).backgroundColor);
          if (lum !== null) return lum < 128;
        } catch {
          // ignore
        }
      }

      const cm = (document.cookie || '').match(/(?:^|;\s*)theme_style=(dark|light)\b/i);
      if (cm) return cm[1].toLowerCase() === 'dark';
    }

    return Boolean(
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
    );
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
  .title-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .title-icon {
    width: 20px;
    height: 20px;
    flex-shrink: 0;
    border-radius: 5px;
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
    const titleWrap = document.createElement('div');
    titleWrap.className = 'title-wrap';
    const svgNs = 'http://www.w3.org/2000/svg';
    const brandIcon = document.createElementNS(svgNs, 'svg');
    brandIcon.setAttribute('viewBox', '0 0 128 128');
    brandIcon.setAttribute('class', 'title-icon');
    brandIcon.setAttribute('aria-hidden', 'true');
    const iconParts = [
      ['rect', { width: '128', height: '128', rx: '28', fill: '#00AEEC' }],
      ['path', { d: 'M43 21 L55 34 M85 21 L73 34', stroke: '#FFFFFF', 'stroke-width': '8', 'stroke-linecap': 'round' }],
      ['path', { d: 'M64 31 C44.5 31 29 46.5 29 66 C29 88.8 55.6 106.8 61.5 110.4 C63.0 111.3 65.0 111.3 66.5 110.4 C72.4 106.8 99 88.8 99 66 C99 46.5 83.5 31 64 31 Z', fill: '#FFFFFF' }],
      ['rect', { x: '42', y: '47', width: '44', height: '31', rx: '8', fill: '#0095D9' }],
      ['rect', { x: '51', y: '56', width: '6.5', height: '12', rx: '3.25', fill: '#FFFFFF' }],
      ['rect', { x: '70.5', y: '56', width: '6.5', height: '12', rx: '3.25', fill: '#FFFFFF' }],
      ['circle', { cx: '64', cy: '72', r: '2.6', fill: '#FB7299' }],
    ];
    for (const [tag, attrs] of iconParts) {
      const node = document.createElementNS(svgNs, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      brandIcon.appendChild(node);
    }
    const title = document.createElement('h3');
    title.className = 'title';
    title.textContent = 'Bili IP 设置';
    titleWrap.append(brandIcon, title);
    const closeBtn = document.createElement('button');
    closeBtn.className = 'close-btn';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', closeSettingsModal);
    header.append(titleWrap, closeBtn);
    panel.appendChild(header);

    // Auth section
    const authSec = document.createElement('div');
    authSec.className = 'section';
    const authTitle = document.createElement('div');
    authTitle.className = 'section-title';
    authTitle.textContent = '授权配置（access_key）';
    const authBox = document.createElement('div');
    authBox.className = 'auth-box';

    const statusLine = document.createElement('div');
    statusLine.className = 'auth-status';
    const updateStatusLine = () => {
      const cur = getSettings();
      statusLine.textContent = cur.accessKey
        ? `当前状态：已授权 access_key（长度 ${cur.accessKey.length}，仅本地存储）`
        : '当前状态：未配置（评论、视频属地可直接显示；个人主页、名片卡及图文动态属地需扫码授权）';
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
      ['enableSpace', '个人主页'],
      ['enableHoverCard', '用户名片悬浮卡'],
      ['enableVideoDetail', '视频详情页'],
      ['enableComments', '评论区'],
      ['enableDynamic', '动态与专栏'],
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
    const appVer = typeof BILI_IP_VERSION === 'string' ? BILI_IP_VERSION : 'dev';
    ver.textContent = `Bili IP v${appVer}`;
    footer.append(cacheBtn, ver);
    panel.appendChild(footer);

    (document.body || document.documentElement).appendChild(host);
  }

  // --- src/ui/badge.js ---
  /**
   * Native Bilibili-styled plain-text DOM badge factory and idempotent upsert helper.
   * Internally tracks `kind` (`'home' | 'publish' | 'auth'`) while rendering App-aligned `IP属地：<region>` text.
   */

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function createIpBoxIcon() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'bili-ip-card__icon');
    svg.setAttribute('viewBox', '0 0 18 14');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '12.5');
    svg.setAttribute('aria-hidden', 'true');

    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', '0.75');
    rect.setAttribute('y', '0.75');
    rect.setAttribute('width', '16.5');
    rect.setAttribute('height', '12.5');
    rect.setAttribute('rx', '2.6');
    rect.setAttribute('fill', 'none');
    rect.setAttribute('stroke', 'currentColor');
    rect.setAttribute('stroke-width', '1.2');

    const lineI = document.createElementNS(SVG_NS, 'path');
    lineI.setAttribute('d', 'M5.4 4.1V9.9');
    lineI.setAttribute('fill', 'none');
    lineI.setAttribute('stroke', 'currentColor');
    lineI.setAttribute('stroke-width', '1.35');
    lineI.setAttribute('stroke-linecap', 'round');

    const lineP = document.createElementNS(SVG_NS, 'path');
    lineP.setAttribute('d', 'M8.6 9.9V4.1H11.1C12.2 4.1 12.9 4.75 12.9 5.75C12.9 6.75 12.2 7.4 11.1 7.4H8.6');
    lineP.setAttribute('fill', 'none');
    lineP.setAttribute('stroke', 'currentColor');
    lineP.setAttribute('stroke-width', '1.35');
    lineP.setAttribute('stroke-linecap', 'round');
    lineP.setAttribute('stroke-linejoin', 'round');

    svg.append(rect, lineI, lineP);
    return svg;
  }

  function createUidBoxIcon() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'bili-ip-card__icon');
    svg.setAttribute('viewBox', '0 0 18 14');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '12.5');
    svg.setAttribute('aria-hidden', 'true');

    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', '0.75');
    rect.setAttribute('y', '0.75');
    rect.setAttribute('width', '16.5');
    rect.setAttribute('height', '12.5');
    rect.setAttribute('rx', '2.6');
    rect.setAttribute('fill', 'none');
    rect.setAttribute('stroke', 'currentColor');
    rect.setAttribute('stroke-width', '1.2');

    const pathU = document.createElementNS(SVG_NS, 'path');
    pathU.setAttribute('d', 'M3.3 4.5V7.7C3.3 8.8 3.95 9.5 4.9 9.5C5.85 9.5 6.5 8.8 6.5 7.7V4.5');
    pathU.setAttribute('fill', 'none');
    pathU.setAttribute('stroke', 'currentColor');
    pathU.setAttribute('stroke-width', '1.15');
    pathU.setAttribute('stroke-linecap', 'round');
    pathU.setAttribute('stroke-linejoin', 'round');

    const pathI = document.createElementNS(SVG_NS, 'path');
    pathI.setAttribute('d', 'M8.9 4.5V9.5');
    pathI.setAttribute('fill', 'none');
    pathI.setAttribute('stroke', 'currentColor');
    pathI.setAttribute('stroke-width', '1.15');
    pathI.setAttribute('stroke-linecap', 'round');

    const pathD = document.createElementNS(SVG_NS, 'path');
    pathD.setAttribute('d', 'M11.2 4.5V9.5H12.9C14.15 9.5 14.9 8.55 14.9 7.0C14.9 5.45 14.15 4.5 12.9 4.5H11.2Z');
    pathD.setAttribute('fill', 'none');
    pathD.setAttribute('stroke', 'currentColor');
    pathD.setAttribute('stroke-width', '1.15');
    pathD.setAttribute('stroke-linecap', 'round');
    pathD.setAttribute('stroke-linejoin', 'round');

    svg.append(rect, pathU, pathI, pathD);
    return svg;
  }

  /**
   * Create a native-looking IP location element (`IP属地：XX`), or unified hover-card
   * metadata container with frameless `[IP]` and `[UID]` rows (`surface === 'card-row'`).
   * @param {{
   *   kind: 'home' | 'publish' | 'auth' | 'loading' | 'empty',
   *   location?: string,
   *   mid?: string,
   *   tooltip?: string,
   *   surface?: 'inline' | 'video-meta' | 'banner' | 'card-row' | 'popover-row',
   *   onClick?: (e: MouseEvent) => void,
   * }} opts
   * @returns {HTMLElement}
   */
  function createIpBadge({
    kind,
    location = '',
    mid = '',
    tooltip = '',
    surface = 'inline',
    onClick,
  }) {
    if (surface === 'card-row') {
      const wrap = document.createElement('div');
      wrap.className = 'bili-ip-card-meta';
      wrap.setAttribute('data-bili-ip-state', `${kind}|${location}|${mid}`);

      const ipRow = document.createElement('span');
      ipRow.className = `bili-ip-badge bili-ip-badge--${kind} bili-ip-badge--card-row`;
      ipRow.setAttribute('data-bili-ip-kind', kind);
      ipRow.appendChild(createIpBoxIcon());

      const textEl = document.createElement('span');
      textEl.className = 'bili-ip-card__text';

      if (kind === 'loading') {
        textEl.textContent = 'IP属地：';
        const skel = document.createElement('span');
        skel.className = 'bili-ip-skeleton bili-ip-skeleton--card';
        skel.setAttribute('aria-hidden', 'true');
        ipRow.append(textEl, skel);
        ipRow.title = tooltip || '正在加载 IP 属地...';
      } else if (kind === 'home' || kind === 'publish') {
        textEl.textContent = `IP属地：${location}`;
        ipRow.appendChild(textEl);
        ipRow.title = tooltip || `IP属地：${location}`;
      } else if (kind === 'empty') {
        textEl.classList.add('bili-ip-card__text--muted');
        textEl.textContent = 'IP属地：未知';
        ipRow.appendChild(textEl);
        ipRow.title = tooltip || 'IP属地：未知';
      } else {
        textEl.classList.add('bili-ip-card__text--auth');
        textEl.textContent = 'IP属地：点击扫码授权';
        ipRow.appendChild(textEl);
        ipRow.title = tooltip || '查看 IP 属地需要扫码授权 access_key，点击配置';
      }

      if (typeof onClick === 'function') {
        ipRow.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          onClick(e);
        });
      }

      wrap.appendChild(ipRow);

      if (mid) {
        const uidRow = document.createElement('span');
        uidRow.className = 'bili-ip-card-uid';
        uidRow.setAttribute('data-bili-ip-uid', String(mid));
        uidRow.title = '点击复制 UID';
        uidRow.appendChild(createUidBoxIcon());
        const uidText = document.createElement('span');
        uidText.className = 'bili-ip-card-uid__text';
        uidText.textContent = String(mid);
        uidRow.appendChild(uidText);

        let copiedTimer = null;
        uidRow.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(String(mid)).catch(() => {});
          }
          let copied = uidRow.querySelector('.bili-ip-card-uid__copied');
          if (!copied) {
            copied = document.createElement('span');
            copied.className = 'bili-ip-card-uid__copied';
            copied.textContent = '已复制';
            uidRow.appendChild(copied);
          }
          if (copiedTimer !== null) clearTimeout(copiedTimer);
          copiedTimer = setTimeout(() => {
            copiedTimer = null;
            copied?.remove();
          }, 1200);
        });

        wrap.appendChild(uidRow);
      }

      return wrap;
    }

    const el = document.createElement('span');
    const classes = ['bili-ip-badge', `bili-ip-badge--${kind}`];
    if (surface && surface !== 'inline') {
      classes.push(`bili-ip-badge--${surface}`);
    }
    el.className = classes.join(' ');
    el.setAttribute('data-bili-ip-kind', kind);

    if (surface === 'popover-row') {
      const lbl = document.createElement('span');
      lbl.className = 'bili-ip-popover__label';
      lbl.textContent = 'IP属地:';
      el.appendChild(lbl);
      if (kind === 'loading') {
        const skel = document.createElement('span');
        skel.className = 'bili-ip-skeleton bili-ip-skeleton--inline';
        skel.setAttribute('aria-hidden', 'true');
        el.appendChild(skel);
        el.title = tooltip || '正在加载 IP 属地...';
      } else {
        const val = document.createElement('span');
        val.className = 'bili-ip-popover__val';
        if (kind === 'home' || kind === 'publish') {
          val.textContent = location;
          el.title = tooltip || `IP属地：${location}`;
        } else if (kind === 'empty') {
          val.textContent = '未知';
          el.title = tooltip || 'IP属地：未知';
        } else {
          val.textContent = '需授权';
          el.title = tooltip || '查看 IP 属地需要扫码授权 access_key，点击配置';
        }
        el.appendChild(val);
      }
    } else if (kind === 'loading') {
      const lbl = document.createElement('span');
      lbl.className = 'bili-ip-loading-label';
      lbl.textContent = 'IP属地：';
      const skel = document.createElement('span');
      skel.className = 'bili-ip-skeleton';
      skel.setAttribute('aria-hidden', 'true');
      el.append(lbl, skel);
      el.title = tooltip || '正在加载 IP 属地...';
    } else if (kind === 'empty') {
      el.textContent = 'IP属地：未知';
      el.title = tooltip || 'IP属地：未知';
    } else if (kind === 'home' || kind === 'publish') {
      el.textContent = `IP属地：${location}`;
      el.title = tooltip || `IP属地：${location}`;
    } else {
      el.textContent = surface === 'card-row' ? 'IP属地：点击扫码授权' : 'IP属地 · 需授权';
      el.title = tooltip || '查看 IP 属地需要扫码授权 access_key，点击配置';
    }

    if (typeof onClick === 'function') {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick(e);
      });
    }

    return el;
  }

  const typoBatchCache = new Map();
  let typoCacheClearScheduled = false;

  function readInlineTypography(slotKey, refEl) {
    if (!refEl || typeof getComputedStyle !== 'function') return null;
    const cacheKey = `${slotKey}|${refEl.tagName || ''}|${refEl.id || ''}|${refEl.className || ''}`;
    if (typoBatchCache.has(cacheKey)) {
      return typoBatchCache.get(cacheKey);
    }
    let res = null;
    try {
      const cs = getComputedStyle(refEl);
      res = {
        fontSize: cs.fontSize || '',
        lineHeight: cs.lineHeight && cs.lineHeight !== 'normal' ? cs.lineHeight : '',
      };
    } catch {
      res = null;
    }
    typoBatchCache.set(cacheKey, res);
    if (!typoCacheClearScheduled) {
      typoCacheClearScheduled = true;
      const clear = () => {
        typoCacheClearScheduled = false;
        typoBatchCache.clear();
      };
      if (typeof queueMicrotask === 'function') queueMicrotask(clear);
      else Promise.resolve().then(clear);
    }
    return res;
  }

  /**
   * Fast check whether a badge slot already displays the expected kind and text,
   * avoiding element creation and style reads on unchanged items.
   * @param {Element} parent
   * @param {string} slotKey
   * @param {string} expectedKind
   * @param {string} expectedText
   * @param {{ mode?: 'append' | 'after' | 'before' }} [opts]
   * @returns {boolean}
   */
  function isBadgeCurrent(parent, slotKey, expectedKind, expectedText, opts = {}) {
    if (!parent || !parent.isConnected) return false;
    const searchRoot =
      (opts.mode === 'after' || opts.mode === 'before') && parent.parentNode
        ? parent.parentNode
        : parent;
    const existing = searchRoot.querySelector(`[data-bili-ip-slot="${slotKey}"]`);
    if (!existing) return false;
    return (
      existing.getAttribute('data-bili-ip-kind') === expectedKind &&
      existing.textContent === expectedText
    );
  }

  /**
   * Insert or update a badge inside `parent` without creating duplicates.
   * Refuses to mutate DOM while `parent` (or its SSR root `#app`) is hydrating.
   * @param {Element} parent
   * @param {string} slotKey
   * @param {HTMLElement} badgeEl
   * @param {{ mode?: 'append' | 'after' | 'before', refEl?: Element | null, extraClass?: string, shadowVariant?: 'comment' | 'card' | 'full' }} [opts]
   * @returns {boolean}
   */
  function upsertBadge(parent, slotKey, badgeEl, opts = {}) {
    if (!parent || !parent.isConnected) return false;
    if (isHostHydrating(parent)) return false;

    const searchRoot =
      (opts.mode === 'after' || opts.mode === 'before') && parent.parentNode
        ? parent.parentNode
        : parent;
    const existing = searchRoot.querySelector(`[data-bili-ip-slot="${slotKey}"]`);
    if (existing) {
      if (existing.hasAttribute('data-bili-ip-state') || badgeEl.hasAttribute('data-bili-ip-state')) {
        if (existing.getAttribute('data-bili-ip-state') === badgeEl.getAttribute('data-bili-ip-state')) {
          return true;
        }
      } else if (
        existing.textContent === badgeEl.textContent &&
        existing.getAttribute('data-bili-ip-kind') === badgeEl.getAttribute('data-bili-ip-kind')
      ) {
        return true;
      }
    }

    const root = parent.getRootNode && parent.getRootNode();
    if (root && root instanceof ShadowRoot) {
      ensureShadowStyle(root, opts.shadowVariant || 'full');
    }

    badgeEl.setAttribute('data-bili-ip-slot', slotKey);
    if (opts.extraClass) {
      badgeEl.classList.add(opts.extraClass);
    }

    if (
      opts.mode === 'after' &&
      !badgeEl.classList.contains('bili-ip-badge--banner') &&
      !badgeEl.classList.contains('bili-ip-badge--card-row') &&
      !badgeEl.classList.contains('bili-ip-badge--popover-row')
    ) {
      const typo = readInlineTypography(slotKey, opts.refEl || parent);
      if (typo) {
        if (typo.fontSize) badgeEl.style.fontSize = typo.fontSize;
        if (typo.lineHeight) badgeEl.style.lineHeight = typo.lineHeight;
      }
    }

    if (existing) {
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
          tooltip: `IP属地：${res.location}`,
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
              : '查看个人主页 IP 属地需要扫码授权 access_key，点击配置',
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
   * 3. `.user-card-m-exp` / `.user-card-m` (video page UP hover card)
   * 4. `.avatar-panel-popover` (top navbar self avatar hover card)
   *
   * Uses parallel prefetch, synchronous cache hits, and a fixed-height loading shimmer
   * placeholder so hover cards never bounce or jump vertically.
   */

  const HOVER_SLOT = 'hover-home-ip';
  const observedShadows = new WeakSet();
  const LIGHT_HOVER_TRIGGER_SELECTOR =
    'a[href*="space.bilibili.com/"], [data-user-profile-id], .header-avatar-wrap';

  function extractHoverTargetFromEvent(e) {
    const target = e.target;
    if (!target || target.nodeType !== 1) return null;

    // For Shadow Hosts (events retargeted from inside open Shadow DOM), inspect composedPath
    if (target.shadowRoot && typeof e.composedPath === 'function') {
      return extractHoverTargetFromComposedPath(e.composedPath());
    }

    // Fast Light DOM path avoids allocating composedPath() on every pointerover
    const match = typeof target.closest === 'function' ? target.closest(LIGHT_HOVER_TRIGGER_SELECTOR) : null;
    if (!match) return null;
    const pid = match.getAttribute('data-user-profile-id');
    if (pid && /^\d+$/.test(pid)) return { mid: pid, el: match };
    const href = match.getAttribute('href');
    if (href && href.includes('space.bilibili.com/')) {
      const mid = extractMidFromUrl(href);
      if (mid) return { mid, el: match };
    }
    if (match.classList?.contains('header-avatar-wrap')) {
      const popLink = match.querySelector('.avatar-panel-popover a[href*="space.bilibili.com/"]');
      const mid = extractMidFromUrl(popLink?.getAttribute('href') || '');
      if (mid) return { mid, el: match };
    }
    return null;
  }

  function extractHoverTargetFromComposedPath(path) {
    for (const node of path || []) {
      if (!node || node.nodeType !== 1) continue;
      if (typeof node.getAttribute === 'function') {
        const pid = node.getAttribute('data-user-profile-id');
        if (pid && /^\d+$/.test(pid)) return { mid: pid, el: node };
        const href = node.getAttribute('href');
        if (href && href.includes('space.bilibili.com/')) {
          const mid = extractMidFromUrl(href);
          if (mid) return { mid, el: node };
        }
      }
      if (node.classList?.contains('header-avatar-wrap')) {
        const popLink = node.querySelector('.avatar-panel-popover a[href*="space.bilibili.com/"]');
        const mid = extractMidFromUrl(popLink?.getAttribute('href') || '');
        if (mid) return { mid, el: node };
      }
    }
    return null;
  }
  function initHoverCardModule({ openSettings }) {
    const inFlightKeys = new WeakMap();

    function buildCardBadge(res, surface = 'card-row', mid = '') {
      if (res.status === 'loading') {
        return createIpBadge({ kind: 'loading', surface, mid });
      }
      if (res.status === 'ok' && res.location) {
        return createIpBadge({
          kind: 'home',
          location: res.location,
          mid,
          surface,
          tooltip: `IP属地：${res.location}`,
        });
      }
      if (res.status === 'no_auth' || res.status === 'auth_invalid') {
        return createIpBadge({
          kind: 'auth',
          mid,
          surface,
          tooltip: '查看个人 IP 属地需要扫码授权 access_key，点击配置',
          onClick: openSettings,
        });
      }
      return createIpBadge({
        kind: 'empty',
        mid,
        surface,
        tooltip: 'IP属地：未知',
      });
    }

    function isAlreadySettledOrActive(el, root, reqKey) {
      const existing = root.querySelector(`[data-bili-ip-slot="${HOVER_SLOT}"]`);
      if (el.dataset.biliIpKey !== reqKey || !existing) return false;
      const kind =
        existing.getAttribute('data-bili-ip-kind') ||
        existing.querySelector('[data-bili-ip-kind]')?.getAttribute('data-bili-ip-kind') ||
        '';
      return kind !== 'loading' || inFlightKeys.get(el) === reqKey;
    }

    async function updateShadowProfileCard(el) {
      if (isHostHydrating(el)) return;
      const sr = el.shadowRoot;
      if (!sr) return;
      if (!observedShadows.has(sr)) {
        observedShadows.add(sr);
        ensureShadowStyle(sr, 'card');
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
      if (isAlreadySettledOrActive(el, sr, reqKey)) return;
      el.dataset.biliIpKey = reqKey;

      const cached = getCachedHomeIp(mid);
      if (cached) {
        upsertBadge(contentEl, HOVER_SLOT, buildCardBadge(cached, 'card-row', mid), { shadowVariant: 'card' });
        return;
      }

      inFlightKeys.set(el, reqKey);
      upsertBadge(contentEl, HOVER_SLOT, buildCardBadge({ status: 'loading' }, 'card-row', mid), {
        shadowVariant: 'card',
      });

      let res;
      try {
        res = await fetchHomeIp(mid);
      } finally {
        if (inFlightKeys.get(el) === reqKey) inFlightKeys.delete(el);
      }

      if (!el.isConnected || isHostHydrating(el)) {
        delete el.dataset.biliIpKey;
        return;
      }
      const curLink = sr.querySelector('a#avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]');
      const curMid = extractMidFromUrl(curLink?.getAttribute('href') || '') || mid;
      if (curMid !== mid) return;

      const curContent = sr.querySelector('#content');
      if (!curContent) return;
      upsertBadge(curContent, HOVER_SLOT, buildCardBadge(res, 'card-row', mid), { shadowVariant: 'card' });
    }

    function insertLightBadge(cardEl, infoEl, footerSelector, badge) {
      const footerEl = infoEl.querySelector(footerSelector);
      const ok = footerEl
        ? upsertBadge(footerEl, HOVER_SLOT, badge, { mode: 'before' })
        : upsertBadge(infoEl, HOVER_SLOT, badge);
      if (!ok) delete cardEl.dataset.biliIpKey;
    }

    async function updateLightDomProfileCard(cardEl, { infoSelector, linkSelector, footerSelector }) {
      const infoEl = cardEl.querySelector(infoSelector);
      if (!infoEl || isHostHydrating(infoEl)) return;

      const settings = getSettings();
      if (!settings.enableHoverCard) {
        removeBadge(cardEl, HOVER_SLOT);
        return;
      }

      const link = cardEl.querySelector(linkSelector);
      const mid = extractMidFromUrl(link?.getAttribute('href') || '');
      if (!mid) return;

      const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}`;
      if (isAlreadySettledOrActive(cardEl, cardEl, reqKey)) return;
      cardEl.dataset.biliIpKey = reqKey;

      const cached = getCachedHomeIp(mid);
      if (cached) {
        insertLightBadge(cardEl, infoEl, footerSelector, buildCardBadge(cached, 'card-row', mid));
        return;
      }

      inFlightKeys.set(cardEl, reqKey);
      insertLightBadge(cardEl, infoEl, footerSelector, buildCardBadge({ status: 'loading' }, 'card-row', mid));

      let res;
      try {
        res = await fetchHomeIp(mid);
      } finally {
        if (inFlightKeys.get(cardEl) === reqKey) inFlightKeys.delete(cardEl);
      }

      if (!cardEl.isConnected) {
        delete cardEl.dataset.biliIpKey;
        return;
      }
      const curLink = cardEl.querySelector(linkSelector) || cardEl.querySelector('a[href*="space.bilibili.com/"]');
      const curMid = extractMidFromUrl(curLink?.getAttribute('href') || '') || mid;
      if (curMid !== mid) return;

      const curInfo = cardEl.querySelector(infoSelector);
      if (!curInfo || isHostHydrating(curInfo)) {
        delete cardEl.dataset.biliIpKey;
        return;
      }
      insertLightBadge(cardEl, curInfo, footerSelector, buildCardBadge(res, 'card-row', mid));
    }

    function insertPopoverBadge(pop, badge) {
      const coinsEl = pop.querySelector('.coins-item');
      const countsEl = pop.querySelector('.counts-item');
      let ok = false;
      if (coinsEl) {
        const links = coinsEl.querySelectorAll('a');
        const lastLink = links.length ? links[links.length - 1] : null;
        ok = lastLink
          ? upsertBadge(lastLink, HOVER_SLOT, badge, { mode: 'after' })
          : upsertBadge(coinsEl, HOVER_SLOT, badge);
      } else if (countsEl) {
        ok = upsertBadge(countsEl, HOVER_SLOT, badge, { mode: 'before' });
      } else {
        ok = upsertBadge(pop, HOVER_SLOT, badge);
      }
      if (!ok) delete pop.dataset.biliIpKey;
    }

    async function updateAvatarPanelPopover(pop) {
      if (!pop || !pop.isConnected || isHostHydrating(pop)) return;

      const settings = getSettings();
      if (!settings.enableHoverCard) {
        removeBadge(pop, HOVER_SLOT);
        return;
      }

      const link = pop.querySelector(
        'a.nickname-item[href*="space.bilibili.com/"], .counts-item a[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]'
      );
      const mid = extractMidFromUrl(link?.getAttribute('href') || '');
      if (!mid) return;

      const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}`;
      if (isAlreadySettledOrActive(pop, pop, reqKey)) return;
      pop.dataset.biliIpKey = reqKey;

      const cached = getCachedHomeIp(mid);
      if (cached) {
        insertPopoverBadge(pop, buildCardBadge(cached, 'popover-row'));
        return;
      }

      inFlightKeys.set(pop, reqKey);
      insertPopoverBadge(pop, buildCardBadge({ status: 'loading' }, 'popover-row'));

      let res;
      try {
        res = await fetchHomeIp(mid);
      } finally {
        if (inFlightKeys.get(pop) === reqKey) inFlightKeys.delete(pop);
      }

      if (!pop.isConnected || isHostHydrating(pop)) {
        delete pop.dataset.biliIpKey;
        return;
      }
      insertPopoverBadge(pop, buildCardBadge(res, 'popover-row'));
    }

    function scan() {
      if (!getSettings().enableHoverCard) return;

      const wcCards = document.querySelectorAll('bili-user-profile');
      for (const el of wcCards) {
        if (el.shadowRoot) updateShadowProfileCard(el);
      }

      const classicCards = document.querySelectorAll('.bili-user-profile');
      for (const el of classicCards) {
        updateLightDomProfileCard(el, {
          infoSelector: '.bili-user-profile-view__info',
          linkSelector:
            '.bili-user-profile-view__info__uname[href*="space.bilibili.com/"], .bili-user-profile-view__avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]',
          footerSelector: '.bili-user-profile-view__info__footer',
        });
      }

      const videoUpCards = document.querySelectorAll('.user-card-m-exp, .user-card-m');
      for (const el of videoUpCards) {
        updateLightDomProfileCard(el, {
          infoSelector: '.user-info-wrapper .info, .info',
          linkSelector:
            '.user a.name[href*="space.bilibili.com/"], a.face[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]',
          footerSelector: '.btn-box',
        });
      }

      const avatarPopovers = document.querySelectorAll('.avatar-panel-popover');
      for (const el of avatarPopovers) {
        updateAvatarPanelPopover(el);
      }
    }

    // Hover-intent prefetch (120ms dwell) warms cache before hover card mounts
    if (typeof document !== 'undefined') {
      let dwellTimer = null;
      let dwellMid = '';
      let dwellEl = null;
      const cancelDwell = () => {
        if (dwellTimer !== null) {
          clearTimeout(dwellTimer);
          dwellTimer = null;
        }
        dwellMid = '';
        dwellEl = null;
      };
      document.addEventListener(
        'pointerover',
        (e) => {
          const s = getSettings();
          if (!s.enableHoverCard || !s.accessKey) return;
          const found = extractHoverTargetFromEvent(e);
          if (!found) return;
          if (found.mid === dwellMid) return;
          cancelDwell();
          if (getCachedHomeIp(found.mid)) return;
          dwellMid = found.mid;
          dwellEl = found.el;
          dwellTimer = setTimeout(() => {
            dwellTimer = null;
            const m = dwellMid;
            dwellMid = '';
            dwellEl = null;
            if (m && !getCachedHomeIp(m)) {
              fetchHomeIp(m).catch(() => {});
            }
          }, 120);
        },
        { passive: true, capture: true }
      );
      document.addEventListener(
        'pointerout',
        (e) => {
          if (!dwellEl) return;
          if (e.relatedTarget && typeof dwellEl.contains === 'function' && dwellEl.contains(e.relatedTarget)) {
            return;
          }
          cancelDwell();
        },
        { passive: true, capture: true }
      );
    }

    // Parallel prefetch immediately when /x/web-interface/card request starts
    passiveStore.onUpdate((kind) => {
      if (kind === 'hover') {
        const s = getSettings();
        const mid = passiveStore.lastHoverCardMid;
        if (s.enableHoverCard && s.accessKey && mid && !getCachedHomeIp(mid)) {
          fetchHomeIp(mid).catch(() => {});
        }
        scan();
      }
    });

    return { refresh: scan };
  }

  // --- src/modules/comments.js ---
  /**
   * Comments module covering all 3 Bilibili web comment engines:
   * 1. Lit Web Components (`bili-comments` / `bili-comment-action-buttons-renderer` Shadow DOM hook + scanner)
   *    — Video, List, Bangumi, Cheese, Topic, Festival, Manga, Live, Space Dynamic, Dynamic/Opus
   * 2. Legacy `bbComment` (`window.bbComment` `_createListCon` / `_createSubReplyItem` hook)
   *    — Blackboard activity/topic pages, Blackroom ban pages, legacy dynamic detail
   * 3. Vue 3 comment lists (`.reply-list` -> `.reply-item` / `.sub-reply-item` / `.list-item`)
   *    — Newer Blackboard activity pages (via Vue props + passiveStore fallback)
   */

  const observedRoots = new WeakSet();
  const patchedLitPrototypes = new WeakSet();
  const patchedBbConstructors = new WeakSet();
  const PUB_SLOT = 'comment-pub-ip';

  let commentHooksInstalled = false;
  let commentHooksActive = true;
  let litPrototypePatched = false;
  let hasPendingLitFallback = false;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * Inject our unified IP badge HTML into a legacy `bbComment` rendered string
   * (supports both standard `<span class="reply-time">` and variation `<span class="time">`).
   * @param {string} html
   * @param {unknown} rawLocation
   * @returns {string}
   */
  function injectBbCommentLocationHtml(html, rawLocation) {
    if (typeof html !== 'string' || !html) return html;
    if (html.includes(`data-bili-ip-slot="${PUB_SLOT}"`)) return html;
    const loc = normalizeLocation(rawLocation);
    if (!loc) return html;

    const safeLoc = escapeHtml(loc);
    const badgeHtml = `<span class="bili-ip-badge bili-ip-badge--publish" data-bili-ip-kind="publish" data-bili-ip-slot="${PUB_SLOT}" title="IP属地：${safeLoc}">IP属地：${safeLoc}</span>`;

    if (/<span class="reply-time">[\s\S]*?<\/span>/.test(html)) {
      return html.replace(/(<span class="reply-time">[\s\S]*?<\/span>)/, `$1${badgeHtml}`);
    }
    if (/<span class="time">[\s\S]*?<\/span>/.test(html)) {
      return html.replace(/(<span class="time">[\s\S]*?<\/span>)/, `$1${badgeHtml}`);
    }
    return html;
  }

  function getLitDataLocation(el) {
    const candidates = [el?.data, el?.__data, el?._data];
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

  function getVueReplyLocation(itemEl) {
    try {
      const nodes = [itemEl, itemEl?.wrappedJSObject];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const vueEntries = Array.isArray(node.__vue__)
          ? node.__vue__
          : node.__vue__
            ? [node.__vue__]
            : [];
        for (const v of vueEntries) {
          const props = v?.vnode?.props || v?.$props || v?.props;
          const loc = normalizeLocation(
            props?.subReply?.reply_control?.location || props?.reply?.reply_control?.location
          );
          if (loc) return loc;
        }
        const pc = node.__vueParentComponent;
        if (pc?.props) {
          const loc = normalizeLocation(
            pc.props.subReply?.reply_control?.location || pc.props.reply?.reply_control?.location
          );
          if (loc) return loc;
        }
      }
    } catch {
      // ignore cross-realm Vue access errors
    }
    return '';
  }

  function updateLitActionButtons(actionsEl) {
    const sr = actionsEl?.shadowRoot;
    if (!sr) return;
    const pubdate = sr.querySelector('#pubdate');
    if (!pubdate) return;

    if (!commentHooksActive || !getSettings().enableComments) {
      removeBadge(sr, PUB_SLOT);
      return;
    }

    let loc = getLitDataLocation(actionsEl);
    if (!loc) {
      const litMeta = getLitDataMeta(actionsEl);
      if (litMeta.rpid || litMeta.mid) {
        loc = passiveStore.lookupReplyLocation(litMeta);
      }
    }
    if (!loc) {
      hasPendingLitFallback = true;
      return;
    }

    const label = `IP属地：${loc}`;
    if (isBadgeCurrent(pubdate, PUB_SLOT, 'publish', label, { mode: 'after' })) {
      return;
    }
    ensureShadowStyle(sr, 'comment');
    const badge = createIpBadge({
      kind: 'publish',
      location: loc,
      surface: 'inline',
      tooltip: label,
    });
    const ok = upsertBadge(pubdate, PUB_SLOT, badge, { mode: 'after', shadowVariant: 'comment' });
    if (!ok) {
      hasPendingLitFallback = true;
    }
  }

  function patchLitActionButtonsClass(ctor) {
    const proto = ctor?.prototype;
    if (!proto || typeof proto.update !== 'function' || patchedLitPrototypes.has(proto)) {
      return ctor;
    }
    patchedLitPrototypes.add(proto);
    litPrototypePatched = true;
    const origUpdate = proto.update;
    proto.update = function patchedUpdate(...args) {
      const res = origUpdate.apply(this, args);
      try {
        updateLitActionButtons(this);
      } catch {
        // keep host comment component resilient
      }
      return res;
    };
    return ctor;
  }

  function patchBbCommentClass(bbCommentCtor) {
    const proto = bbCommentCtor?.prototype;
    if (!proto || patchedBbConstructors.has(bbCommentCtor)) return;
    patchedBbConstructors.add(bbCommentCtor);

    for (const method of ['_createListCon', '_createSubReplyItem']) {
      const orig = proto[method];
      if (typeof orig !== 'function') continue;
      proto[method] = function patchedCreateReply(item, ...rest) {
        const html = orig.call(this, item, ...rest);
        if (!commentHooksActive || !getSettings().enableComments) {
          return html;
        }
        try {
          return injectBbCommentLocationHtml(html, item?.reply_control?.location);
        } catch {
          return html;
        }
      };
    }
  }
  function setCommentHooksActive(flag) {
    commentHooksActive = Boolean(flag);
  }
  function installCommentHooks() {
    if (commentHooksInstalled || !pageWindow) return;
    commentHooksInstalled = true;

    // 1. Hook Lit `bili-comment-action-buttons-renderer`
    try {
      const ce = pageWindow.customElements;
      if (ce && typeof ce.define === 'function') {
        const existing = typeof ce.get === 'function' ? ce.get('bili-comment-action-buttons-renderer') : null;
        if (existing) {
          patchLitActionButtonsClass(existing);
        } else {
          const origDefine = ce.define.bind(ce);
          ce.define = function patchedDefine(name, ctor, options) {
            if (name === 'bili-comment-action-buttons-renderer' && typeof ctor === 'function') {
              try {
                patchLitActionButtonsClass(ctor);
              } catch {
                // fallback to unpatched ctor
              }
            }
            return origDefine(name, ctor, options);
          };
        }
      }
    } catch {
      // ignore environments with non-configurable customElements
    }

    // 2. Hook legacy `window.bbComment`
    try {
      if (pageWindow.bbComment) {
        patchBbCommentClass(pageWindow.bbComment);
      } else {
        let currentBbComment;
        Object.defineProperty(pageWindow, 'bbComment', {
          configurable: true,
          get() {
            return currentBbComment;
          },
          set(val) {
            currentBbComment = val;
            if (val) {
              try {
                patchBbCommentClass(val);
              } catch {
                // ignore patch error
              }
            }
          },
        });
      }
    } catch {
      // ignore non-configurable window.bbComment
    }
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
    let pendingForceScan = false;

    function processCommentRenderer(rendererEl, enabled) {
      const sr = rendererEl.shadowRoot;
      if (!sr) return;
      if (!litPrototypePatched) {
        observeRoot(sr);
      }

      const actions = sr.querySelector('bili-comment-action-buttons-renderer');
      if (actions && actions.shadowRoot) {
        if (!litPrototypePatched) {
          observeRoot(actions.shadowRoot);
        }
        const pubdate = actions.shadowRoot.querySelector('#pubdate');
        if (!pubdate) return;
        if (!enabled) {
          removeBadge(actions.shadowRoot, PUB_SLOT);
          return;
        }
        let loc = getLitDataLocation(actions) || getLitDataLocation(rendererEl);
        if (!loc) {
          const litMeta = getLitDataMeta(actions).rpid
            ? getLitDataMeta(actions)
            : getLitDataMeta(rendererEl);
          const domMeta = extractRendererDomMeta(rendererEl);
          loc = passiveStore.lookupReplyLocation({
            rpid: litMeta.rpid || rendererEl.getAttribute('data-id') || '',
            mid: litMeta.mid || domMeta.mid,
            text: litMeta.text || domMeta.text,
            timeText: litMeta.timeText || domMeta.timeText,
          });
        }
        if (loc) {
          const label = `IP属地：${loc}`;
          if (isBadgeCurrent(pubdate, PUB_SLOT, 'publish', label, { mode: 'after' })) {
            return;
          }
          ensureShadowStyle(actions.shadowRoot, 'comment');
          const badge = createIpBadge({
            kind: 'publish',
            location: loc,
            surface: 'inline',
            tooltip: label,
          });
          upsertBadge(pubdate, PUB_SLOT, badge, { mode: 'after', shadowVariant: 'comment' });
        }
      }
    }

    function scanLegacyItems(root, enabled) {
      const legacyItems = root.querySelectorAll('.reply-item, .sub-reply-item, .list-item');
      for (const item of legacyItems) {
        const timeEl = item.querySelector(
          '.reply-time, .sub-reply-time, .info > .time, .reply-info > .time, .sub-reply-info > .time'
        );
        if (!timeEl) continue;
        if (!enabled) {
          removeBadge(item, PUB_SLOT);
          continue;
        }
        let loc = getVueReplyLocation(item);
        if (!loc) {
          const rpid = item.getAttribute('data-id') || '';
          const userLink = item.querySelector('.user-name, .sub-user-name, .user .name');
          const mid =
            userLink?.getAttribute('data-user-id') ||
            userLink?.getAttribute('data-usercard-mid') ||
            extractMidFromUrl(userLink?.getAttribute('href') || '') ||
            '';
          const msgEl = item.querySelector('.reply-content, .sub-reply-content, .text, .text-con');
          loc = passiveStore.lookupReplyLocation({
            rpid,
            mid,
            text: msgEl?.textContent || '',
            timeText: timeEl.textContent || '',
          });
        }
        if (loc) {
          const label = `IP属地：${loc}`;
          if (isBadgeCurrent(timeEl, PUB_SLOT, 'publish', label, { mode: 'after' })) {
            continue;
          }
          const badge = createIpBadge({
            kind: 'publish',
            location: loc,
            surface: 'inline',
            tooltip: label,
          });
          upsertBadge(timeEl, PUB_SLOT, badge, { mode: 'after' });
        }
      }
    }

    function scanShadowTree(root, enabled) {
      if (!root) return;
      if (!litPrototypePatched) {
        observeRoot(root);
      }

      const hosts = root.querySelectorAll('bili-comments');
      for (const h of hosts) {
        if (h.shadowRoot) scanShadowTree(h.shadowRoot, enabled);
      }

      const threads = root.querySelectorAll('bili-comment-thread-renderer');
      for (const t of threads) {
        if (t.shadowRoot) scanShadowTree(t.shadowRoot, enabled);
      }

      const repliesBoxes = root.querySelectorAll('bili-comment-replies-renderer');
      for (const rb of repliesBoxes) {
        if (rb.shadowRoot) scanShadowTree(rb.shadowRoot, enabled);
      }

      const renderers = root.querySelectorAll('bili-comment-renderer, bili-comment-reply-renderer');
      for (const r of renderers) {
        processCommentRenderer(r, enabled);
      }

      scanLegacyItems(root, enabled);
    }

    function scheduleScan(force = false) {
      if (force) pendingForceScan = true;
      if (scheduled) return;
      scheduled = true;
      setTimeout(() => {
        scheduled = false;
        const useForce = pendingForceScan;
        pendingForceScan = false;
        refresh({ force: useForce });
      }, 120);
    }

    function observeRoot(root) {
      if (!root || observedRoots.has(root)) return;
      observedRoots.add(root);
      const mo = new MutationObserver(() => {
        scheduleScan(false);
      });
      mo.observe(root, { childList: true, subtree: true });
    }

    passiveStore.onUpdate((kind) => {
      if (kind === 'reply') {
        if (!litPrototypePatched || hasPendingLitFallback || document.querySelector('.reply-item, .sub-reply-item, .list-item')) {
          scheduleScan(hasPendingLitFallback);
        }
      }
    });

    function refresh({ force = false } = {}) {
      const enabled = !!getSettings().enableComments;
      if (force || !litPrototypePatched || hasPendingLitFallback) {
        hasPendingLitFallback = false;
        scanShadowTree(document, enabled);
        return;
      }
      // When Lit custom element hook is active, routine mutations only need to handle
      // non-Shadow legacy/Vue 3 comment lists (e.g. blackboard activity pages).
      scanLegacyItems(document, enabled);
    }

    return { refresh };
  }

  // --- src/modules/video.js ---
  /**
   * Video detail page module (`www.bilibili.com/video/*`, `/list/*`, `/bangumi/play/*`).
   * Displays Video Publish IP (`IP属地：XX`) in the video metadata bar (`.video-info-detail-list` / `.pubdate-ip`),
   * matching Bilibili App's video detail presentation.
   */

  const VID_PUB_SLOT = 'video-pub-ip';

  function getCurrentVideoId() {
    const bvid = extractBvid(location.pathname) || extractBvid(location.href);
    if (bvid) return { bvid };
    const state = pageWindow?.__INITIAL_STATE__;
    if (state?.bvid) return { bvid: state.bvid };
    if (state?.aid) return { aid: state.aid };
    return null;
  }
  function initVideoModule() {
    let lastVidKey = '';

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
        surface: 'video-meta',
        tooltip: `IP属地：${loc}`,
      });
      const inserted = pubdateEl
        ? upsertBadge(pubdateEl, VID_PUB_SLOT, badge)
        : upsertBadge(curMeta, VID_PUB_SLOT, badge);
      if (!inserted) lastVidKey = '';
    }

    passiveStore.onUpdate((kind) => {
      if (kind === 'video') {
        refreshVideoPublishIp();
      }
    });

    function refresh() {
      if (!/^\/(video|list|bangumi\/play|cheese\/play|festival)\//.test(location.pathname)) return;
      refreshVideoPublishIp();
    }

    return { refresh };
  }

  // --- src/modules/dynamic.js ---
  /**
   * Dynamic feed & Opus detail module (`t.bilibili.com/*`, `space.bilibili.com/<uid>/dynamic`, `www.bilibili.com/opus/*`).
   * Displays Publish IP (`IP属地：XX`) next to `.bili-dyn-time` / `.opus-module-author__pub__text`,
   * matching Bilibili App's presentation without adding badges to author names.
   */

  const DYN_PUB_SLOT = 'dyn-pub-ip';
  const OPUS_PUB_SLOT = 'opus-pub-ip';
  const ARTICLE_PUB_SLOT = 'article-pub-ip';

  function extractPageDetailDynId() {
    if (location.hostname === 't.bilibili.com') {
      const m = location.pathname.match(/^\/(\d+)/);
      return m ? m[1] : '';
    }
    const opusMatch = location.pathname.match(/^\/opus\/(\d+)/);
    return opusMatch ? opusMatch[1] : '';
  }

  function readVueDataCandidate(el) {
    try {
      const nodes = [el, el?.wrappedJSObject];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const v = node.__vue__;
        if (v) {
          const data = v.data || v.item || v.$props?.data || v.$props?.item;
          if (data && typeof data === 'object') return data;
        }
        const pc = node.__vueParentComponent;
        if (pc) {
          const data = pc.props?.data || pc.props?.item || pc.ctx?.data;
          if (data && typeof data === 'object') return data;
        }
      }
    } catch {
      // ignore cross-realm Vue access failures
    }
    return null;
  }

  function extractVueDynMeta(itemEl) {
    const data = readVueDataCandidate(itemEl);
    if (!data) return null;
    const auth = data.modules?.module_author;
    const major = data.modules?.module_dynamic?.major;
    return {
      id: data.id_str ? String(data.id_str) : data.id ? String(data.id) : '',
      type: data.type || '',
      mid: auth?.mid ? String(auth.mid) : '',
      pubLocationText: normalizeLocation(auth?.pub_location_text),
      bvid:
        major?.archive?.bvid ||
        extractBvid(major?.archive?.jump_url) ||
        extractBvid(major?.opus?.jump_url) ||
        null,
    };
  }
  function initDynamicModule() {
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

      // 2. Check opus / dynamic link, data attributes, Vue component state, or page URL
      const dynIdAttr = itemEl.getAttribute('dyn-id') || itemEl.getAttribute('data-id') || '';
      const opusLink = [...itemEl.querySelectorAll('a[href*="/opus/"], a[href*="t.bilibili.com/"]')].find(
        (a) => !a.closest('.bili-dyn-card-orig')
      );
      let dynId = dynIdAttr;
      if (!dynId && opusLink) {
        const m = (opusLink.getAttribute('href') || '').match(/(?:opus|t\.bilibili\.com)\/(\d+)/);
        if (m) dynId = m[1];
      }
      const vueMeta = extractVueDynMeta(itemEl);
      if (!dynId && vueMeta?.id) {
        dynId = vueMeta.id;
      }
      if (!dynId && !itemEl.closest('.bili-dyn-card-orig')) {
        const isDetailContext =
          location.hostname === 't.bilibili.com' ||
          document.querySelectorAll('.bili-dyn-item').length === 1;
        if (isDetailContext) {
          dynId = extractPageDetailDynId();
        }
      }

      // 3. Match against passiveStore.dynamics by dynId or O(1) author name bucket
      let meta = dynId ? passiveStore.dynamics.get(dynId) : null;
      if (!meta) {
        const nameText = itemEl.querySelector('.bili-dyn-title__text')?.textContent?.trim() || '';
        const timeText = itemEl.querySelector('.bili-dyn-time')?.textContent?.trim() || '';
        meta = passiveStore.findDynamicByNameAndTime(nameText, timeText);
      }

      // 4. Author mid (only from outer card header, not .bili-dyn-card-orig)
      const avatarLink = [...itemEl.querySelectorAll('a[href*="space.bilibili.com/"]')].find(
        (a) => !a.closest('.bili-dyn-card-orig')
      );
      const spacePathMid = location.hostname.startsWith('space.bilibili.com')
        ? (location.pathname.match(/^\/(\d+)/) || [])[1] || ''
        : '';
      const mid =
        meta?.mid ||
        vueMeta?.mid ||
        extractMidFromUrl(avatarLink?.getAttribute('href') || '') ||
        spacePathMid;

      // For forwarded dynamics, never borrow the inner forwarded video's bvid as outer Publish IP
      const isForward =
        (meta?.type || vueMeta?.type) === 'DYNAMIC_TYPE_FORWARD' ||
        !!itemEl.querySelector('.bili-dyn-card-orig');
      const bvid = isForward
        ? meta?.bvid || vueMeta?.bvid || null
        : meta?.bvid || vueMeta?.bvid || domBvid || null;

      return {
        dynId: meta?.id || dynId,
        mid,
        bvid,
        pubLocationText: normalizeLocation(meta?.pubLocationText || vueMeta?.pubLocationText || ''),
      };
    }

    async function hydrateDynamicItem(itemEl) {
      const settings = getSettings();
      if (!settings.enableDynamic) return;
      if (!itemEl.isConnected || isHostHydrating(itemEl)) return;
      const { dynId, mid, bvid, pubLocationText } = findDynMetadata(itemEl);

      const timeEl = itemEl.querySelector('.bili-dyn-time');
      if (!timeEl) {
        delete itemEl.dataset.biliIpSig;
        return;
      }
      if (!dynId && !bvid && !pubLocationText) {
        delete itemEl.dataset.biliIpSig;
        return;
      }

      let pubLoc = normalizeLocation(pubLocationText);
      let resolvedMid = mid;
      let resolvedBvid = bvid;

      if (!pubLoc && !resolvedBvid && dynId && !resolvedMid) {
        const detail = await fetchOpusDetail(dynId);
        if (detail) {
          pubLoc = normalizeLocation(detail.pubLocationText);
          resolvedMid = detail.mid || '';
          resolvedBvid = detail.bvid || null;
        }
      }

      if (!pubLoc && resolvedBvid) {
        pubLoc = passiveStore.getVideoLocation(resolvedBvid) || (await fetchVideoPublishIp({ bvid: resolvedBvid }));
      } else if (!pubLoc && settings.accessKey && dynId) {
        if (resolvedMid) {
          const map = await fetchDynamicSpacePublishIps(resolvedMid);
          pubLoc = normalizeLocation(map[dynId] || '');
        }
        if (!pubLoc) {
          pubLoc = normalizeLocation(await fetchDynamicDetailGrpc(dynId));
        }
      }

      pubLoc = normalizeLocation(pubLoc);
      if (!pubLoc || !timeEl.isConnected || isHostHydrating(timeEl)) return;
      upsertBadge(
        timeEl,
        DYN_PUB_SLOT,
        createIpBadge({
          kind: 'publish',
          location: pubLoc,
          surface: 'inline',
          tooltip: `IP属地：${pubLoc}`,
        }),
        { mode: 'after' }
      );
    }

    async function hydrateArticlePage() {
      const m = location.pathname.match(/^\/read\/cv(\d+)/i);
      if (!m) return;
      const cvId = m[1];
      const settings = getSettings();

      const detailEl = document.querySelector('.article-detail, .article-read-info');
      if (!detailEl || isHostHydrating(detailEl)) return;
      if (!settings.enableDynamic) {
        removeBadge(detailEl, ARTICLE_PUB_SLOT);
        delete detailEl.dataset.biliIpPubKey;
        return;
      }

      const publishText = detailEl.querySelector('.publish-text');
      if (!publishText || isHostHydrating(publishText)) return;

      if (
        detailEl.dataset.biliIpPubKey === cvId &&
        detailEl.querySelector(`[data-bili-ip-slot="${ARTICLE_PUB_SLOT}"]`)
      ) {
        return;
      }
      detailEl.dataset.biliIpPubKey = cvId;

      const loc = await fetchArticlePublishIp(cvId);
      if (!loc) return;

      const curDetail = document.querySelector('.article-detail, .article-read-info');
      const curPublishText = curDetail?.querySelector('.publish-text');
      if (!curDetail || !curPublishText || isHostHydrating(curPublishText)) {
        delete detailEl.dataset.biliIpPubKey;
        return;
      }

      const ok = upsertBadge(
        curPublishText,
        ARTICLE_PUB_SLOT,
        createIpBadge({
          kind: 'publish',
          location: loc,
          surface: 'inline',
          tooltip: `IP属地：${loc}`,
        }),
        { mode: 'after' }
      );
      if (!ok) {
        delete detailEl.dataset.biliIpPubKey;
      }
    }

    async function hydrateOpusPage() {
      const m = location.pathname.match(/^\/opus\/(\d+)/);
      if (!m) return;
      const opusId = m[1];
      const settings = getSettings();

      const authEl = document.querySelector('.opus-module-author');
      if (!authEl || isHostHydrating(authEl)) return;
      if (!settings.enableDynamic) {
        removeBadge(authEl, OPUS_PUB_SLOT);
        delete authEl.dataset.biliIpPubKey;
        return;
      }

      const pubTextEl =
        authEl.querySelector('.opus-module-author__pub__text') ||
        authEl.querySelector('.opus-module-author__pub');
      if (!pubTextEl || isHostHydrating(pubTextEl)) return;

      const reqKey = `${opusId}|${settings.accessKey ? 1 : 0}`;
      if (
        authEl.dataset.biliIpPubKey === reqKey &&
        authEl.querySelector(`[data-bili-ip-slot="${OPUS_PUB_SLOT}"]`)
      ) {
        return;
      }
      authEl.dataset.biliIpPubKey = reqKey;

      let meta = passiveStore.dynamics.get(opusId);
      if (!meta) {
        meta = await fetchOpusDetail(opusId);
      }

      let pubLoc = meta?.pubLocationText || '';
      if (!pubLoc) {
        const basic = pageWindow?.__INITIAL_STATE__?.detail?.basic;
        if (basic?.rid_str && basic.article_type === 0) {
          pubLoc = await fetchArticlePublishIp(basic.rid_str);
        }
      }
      if (!pubLoc && meta?.bvid) {
        pubLoc =
          passiveStore.getVideoLocation(meta.bvid) ||
          (await fetchVideoPublishIp({ bvid: meta.bvid }));
      }
      if (!pubLoc && settings.accessKey) {
        pubLoc = await fetchDynamicDetailGrpc(opusId);
      }
      if (!pubLoc) return;

      const curAuth = document.querySelector('.opus-module-author');
      const curPubText =
        curAuth?.querySelector('.opus-module-author__pub__text') ||
        curAuth?.querySelector('.opus-module-author__pub');
      if (!curPubText || isHostHydrating(curPubText)) {
        delete authEl.dataset.biliIpPubKey;
        return;
      }

      const ok = upsertBadge(
        curPubText,
        OPUS_PUB_SLOT,
        createIpBadge({
          kind: 'publish',
          location: pubLoc,
          surface: 'inline',
          tooltip: `IP属地：${pubLoc}`,
        }),
        { mode: 'after' }
      );
      if (!ok) {
        delete authEl.dataset.biliIpPubKey;
      }
    }

    function scanDynamicItems() {
      if (!getSettings().enableDynamic) return;
      const items = document.querySelectorAll('.bili-dyn-item');
      for (const item of items) {
        if (!item.isConnected || isHostHydrating(item)) continue;
        const meta = findDynMetadata(item);
        const sig = `${meta.dynId || ''}|${meta.bvid || ''}|${
          item.querySelector('.bili-dyn-title__text')?.textContent?.trim() || ''
        }|${item.querySelector('.bili-dyn-time')?.textContent?.trim() || ''}|${
          getSettings().accessKey ? 1 : 0
        }`;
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

    function isDynamicEligiblePage() {
      const host = location.hostname;
      if (host === 't.bilibili.com' || host.startsWith('space.bilibili.com')) return true;
      const p = location.pathname;
      return p.startsWith('/opus/') || /^\/read\/cv\d+/i.test(p) || p.startsWith('/v/topic/');
    }

    function refresh() {
      if (!isDynamicEligiblePage()) return;
      scanDynamicItems();
      hydrateOpusPage();
      hydrateArticlePage();
    }

    return { refresh };
  }

  // --- src/main.js ---
  /**
   * Userscript entry point.
   * - Installs fetch/XHR passive interceptor immediately at `document-start` (zero DOM mutation).
   * - Starts zero-DOM network prefetching for current video/space/article IP while waiting for
   *   `createHydrationGate` so badges appear immediately once hydration finishes.
   * - Filters noisy player/danmaku mutations and dispatches modules by route.
   */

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
})();
