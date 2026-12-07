/**
 * Persistent TTL cache, in-flight promise deduplication, and rate-limited request queue.
 */
import { gmGet, gmSet } from './gm.js';

export const TTL_HOME_IP = 6 * 60 * 60 * 1000;
export const TTL_VIDEO_IP = 7 * 24 * 60 * 60 * 1000;
export const TTL_DYN_IP = 7 * 24 * 60 * 60 * 1000;

const CACHE_STORAGE_KEY = 'bili_ip_cache_v1';
const MAX_PERSISTED_ENTRIES = 600;

export class TtlCache {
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

export class RequestQueue {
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

export const sharedCache = new TtlCache();
export const apiQueue = new RequestQueue({ concurrency: 3, intervalMs: 140 });
