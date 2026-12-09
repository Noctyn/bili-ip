/**
 * Bilibili IP APIs:
 * - Home IP (账号近期常用 IP 属地): app.bilibili.com/x/v2/space (requires access_key)
 * - Video Publish IP (视频投稿时的发布 IP 属地): app.bilibili.com/x/v2/view (no access_key needed)
 * - Dynamic Publish IP (动态/图文发布时的 IP 属地): api.bilibili.com/x/v2/dynamic/dyn/space & gRPC DynDetail
 * - TV QR Login for access_key acquisition
 */
import { appSign, md5 } from './md5.js';
import { getSettings, gmGet, gmRequest, gmSet, saveSettings } from './gm.js';
import { extractCvId, extractViewText, formatViewCount, normalizeLocation } from './location.js';
import {
  apiQueue,
  sharedCache,
  TTL_DYN_IP,
  TTL_HOME_IP,
  TTL_VIDEO_IP,
} from './cache.js';
import {
  bytesToBase64,
  extractDynDetailLocationFromGrpc,
  grpcFrame,
  pbInt,
  pbStr,
} from './protobuf.js';

export const APP_KEY_PINK = '1d8b6e7d45233436';
export const APP_SEC_PINK = '560c52ccd288fed045859ed18bffd973';

export const APP_KEY_LOGIN = '783bbb7264451d82';
export const APP_SEC_LOGIN = '2653583c8873dea268ab9386918b1d65';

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
export function generateBuvid() {
  const hash = md5(`${randomHex(32)}|${Date.now()}`).toUpperCase();
  return `XY${hash[2]}${hash[12]}${hash[22]}${hash}`;
}

/**
 * Return a persisted per-install Android `XY` buvid, generating and caching one on first use.
 * @returns {string}
 */
export function getOrCreateBuvid() {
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
export function generateBiliTraceId() {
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
export function parseSpaceTagLocation(data) {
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
export function getCachedHomeIp(mid) {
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
export async function fetchHomeIp(mid) {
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
export async function fetchVideoPublishIp(idObj) {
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
 * @returns {Promise<{ mid: string, pubLocationText: string, viewsText: string, bvid: string | null, cvId: string | null } | null>}
 */
export async function fetchOpusDetail(opusId) {
  const idStr = String(opusId || '').trim();
  if (!idStr) return null;
  const cacheKey = `opus:${idStr}`;
  const cached = sharedCache.get(cacheKey);
  if (cached && typeof cached === 'object') {
    return {
      ...cached,
      pubLocationText: normalizeLocation(cached.pubLocationText),
      viewsText: extractViewText(cached.viewsText),
      cvId: cached.cvId || null,
    };
  }

  return apiQueue.run(cacheKey, async () => {
    const again = sharedCache.get(cacheKey);
    if (again && typeof again === 'object') {
      return {
        ...again,
        pubLocationText: normalizeLocation(again.pubLocationText),
        viewsText: extractViewText(again.viewsText),
        cvId: again.cvId || null,
      };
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
        viewsText: extractViewText(auth?.views_text || auth?.pub_location_text),
        bvid: major?.archive?.bvid || null,
        cvId:
          (major?.article?.id ? String(major.article.id) : null) ||
          extractCvId(major?.article?.jump_url || major?.opus?.jump_url || '') ||
          (item?.basic?.rid_type === 12 && item?.basic?.rid_str ? String(item.basic.rid_str) : null),
      };
      sharedCache.set(cacheKey, out, TTL_HOME_IP);
      return out;
    } catch {
      return null;
    }
  });
}

/**
 * Fetch exact view count for a classic `cv` article (works without `access_key`).
 * @param {string | number} cvId
 * @returns {Promise<{ view: number, viewsText: string } | null>}
 */
export async function fetchArticleViewCount(cvId) {
  const idStr = String(cvId || '').trim();
  if (!idStr || !/^\d+$/.test(idStr)) return null;
  const cacheKey = `article:${idStr}`;
  const cached = sharedCache.get(cacheKey);
  if (cached && typeof cached === 'object') return cached;

  return apiQueue.run(cacheKey, async () => {
    const again = sharedCache.get(cacheKey);
    if (again && typeof again === 'object') return again;
    try {
      const res = await gmRequest({
        method: 'GET',
        url: `https://api.bilibili.com/x/article/viewinfo?id=${encodeURIComponent(idStr)}`,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Referer': `https://www.bilibili.com/read/cv${idStr}`,
        },
        anonymous: true,
      });
      const json = parseJsonSafe(res.responseText);
      if (!json || json.code !== 0) return null;
      const view = Number(json.data?.stats?.view);
      const viewsText = formatViewCount(view);
      if (!viewsText) return null;
      const out = { view, viewsText };
      sharedCache.set(cacheKey, out, 10 * 60 * 1000);
      return out;
    } catch {
      return null;
    }
  });
}

/**
 * Fetch dynamic Publish IP & view counts via `api.bilibili.com/x/v2/dynamic/dyn/space` (requires access_key).
 * Caches all returned dynamics for `hostMid` in one batch.
 * @param {string | number} hostMid
 * @returns {Promise<Record<string, { location: string, viewsText: string }>>}
 */
export async function fetchDynamicSpaceMeta(hostMid) {
  const midStr = String(hostMid || '').trim();
  const accessKey = (getSettings().accessKey || '').trim();
  if (!midStr || !accessKey) return {};

  const batchKey = `dynspacemeta:${midStr}`;
  const cachedBatch = sharedCache.get(batchKey);
  if (cachedBatch && typeof cachedBatch === 'object') {
    return cachedBatch;
  }

  return apiQueue.run(batchKey, async () => {
    const again = sharedCache.get(batchKey);
    if (again && typeof again === 'object') {
      return again;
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
            const rawText = mod?.module_author?.ptime_location_text;
            const loc = normalizeLocation(rawText);
            const viewsText = extractViewText(rawText);
            if (loc || viewsText) {
              out[dynId] = { location: loc, viewsText };
              sharedCache.set(`dynmeta:${dynId}`, { location: loc, viewsText }, TTL_DYN_IP);
              if (loc) sharedCache.set(`dyn:${dynId}`, loc, TTL_DYN_IP);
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
 * Compatibility helper returning only dynId -> normalized IP location.
 * @param {string | number} hostMid
 * @returns {Promise<Record<string, string>>}
 */
export async function fetchDynamicSpacePublishIps(hostMid) {
  const metaMap = await fetchDynamicSpaceMeta(hostMid);
  const out = {};
  for (const [k, entry] of Object.entries(metaMap)) {
    if (entry?.location) out[k] = entry.location;
  }
  return out;
}

/**
 * Fetch single dynamic/opus Publish IP & view count via gRPC `Dynamic/DynDetail` (requires access_key).
 * @param {string} dynId
 * @returns {Promise<{ location: string, viewsText: string }>}
 */
export async function fetchDynamicDetailMeta(dynId) {
  const idStr = String(dynId || '').trim();
  if (!idStr) return { location: '', viewsText: '' };
  const cacheKey = `dynmeta:${idStr}`;
  const cached = sharedCache.get(cacheKey);
  if (cached && typeof cached === 'object') {
    return {
      location: normalizeLocation(cached.location),
      viewsText: extractViewText(cached.viewsText),
    };
  }

  const accessKey = (getSettings().accessKey || '').trim();
  if (!accessKey) return { location: '', viewsText: '' };

  return apiQueue.run(`grpc:${cacheKey}`, async () => {
    const again = sharedCache.get(cacheKey);
    if (again && typeof again === 'object') {
      return {
        location: normalizeLocation(again.location),
        viewsText: extractViewText(again.viewsText),
      };
    }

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

      if (!res.response) return { location: '', viewsText: '' };
      const rawLoc = extractDynDetailLocationFromGrpc(res.response);
      const location = normalizeLocation(rawLoc);
      const viewsText = extractViewText(rawLoc);
      const out = { location, viewsText };
      sharedCache.set(cacheKey, out, location || viewsText ? TTL_DYN_IP : 5 * 60 * 1000);
      if (location) sharedCache.set(`dyn:${idStr}`, location, TTL_DYN_IP);
      return out;
    } catch {
      return { location: '', viewsText: '' };
    }
  });
}

/**
 * Compatibility helper returning only normalized IP location from gRPC `DynDetail`.
 * @param {string} dynId
 * @returns {Promise<string>}
 */
export async function fetchDynamicDetailGrpc(dynId) {
  const res = await fetchDynamicDetailMeta(dynId);
  return res.location;
}

/**
 * Generate a TV/App QR login session to obtain an access_key.
 * Uses APP_KEY_LOGIN (783bbb7264451d82) per docs/login/login_action/QR.md.
 * @returns {Promise<{ url: string, authCode: string }>}
 */
export async function tvQrGenerate() {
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
export async function tvQrPoll(authCode) {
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
export async function verifyAccessKey(accessKey) {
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
