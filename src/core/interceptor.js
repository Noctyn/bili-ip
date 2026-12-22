/**
 * Passive network interceptor (fetch & XMLHttpRequest at document-start)
 * and structured in-memory store for:
 * - Comments (reply_control.location indexed by rpid + composite fallback keys)
 * - Videos (Related / Ranking / Popular / View pub_location)
 * - Dynamics & Opus (dynId -> mid, bvid, pubLocationText, pubTime)
 * - Hover Card user requests (/x/web-interface/card)
 */
import { getSettings, pageWindow } from './gm.js';
import { extractBvid, normalizeLocation } from './location.js';
import { sharedCache, TTL_VIDEO_IP } from './cache.js';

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

export const passiveStore = new PassiveStore();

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
export function installInterceptor() {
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
