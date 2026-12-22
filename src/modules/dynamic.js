/**
 * Dynamic feed & Opus detail module (`t.bilibili.com/*`, `space.bilibili.com/<uid>/dynamic`, `www.bilibili.com/opus/*`).
 * Displays Publish IP (`IP属地：XX`) next to `.bili-dyn-time` / `.opus-module-author__pub__text`,
 * matching Bilibili App's presentation without adding badges to author names.
 */
import {
  fetchArticlePublishIp,
  fetchDynamicDetailGrpc,
  fetchDynamicSpacePublishIps,
  fetchOpusDetail,
  fetchVideoPublishIp,
} from '../core/api.js';
import { getSettings, pageWindow } from '../core/gm.js';
import { isHostHydrating } from '../core/hydration.js';
import { passiveStore } from '../core/interceptor.js';
import { extractBvid, extractMidFromUrl, normalizeLocation } from '../core/location.js';
import { createIpBadge, removeBadge, upsertBadge } from '../ui/badge.js';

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

export function initDynamicModule() {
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
