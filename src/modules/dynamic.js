/**
 * Dynamic feed & Opus detail module (`t.bilibili.com/*`, `space.bilibili.com/<uid>/dynamic`, `www.bilibili.com/opus/*`).
 * Displays Publish IP (`IP属地：XX`) next to `.bili-dyn-time` / `.opus-module-author__pub__text`,
 * matching Bilibili App's presentation without adding badges to author names.
 */
import {
  fetchArticleViewCount,
  fetchDynamicDetailMeta,
  fetchDynamicSpaceMeta,
  fetchOpusDetail,
  fetchVideoPublishIp,
} from '../core/api.js';
import { getSettings } from '../core/gm.js';
import { isHostHydrating } from '../core/hydration.js';
import { passiveStore } from '../core/interceptor.js';
import {
  extractBvid,
  extractCvId,
  extractMidFromUrl,
  extractViewText,
  normalizeLocation,
} from '../core/location.js';
import { createIpBadge, createViewsBadge, removeBadge, upsertBadge } from '../ui/badge.js';

const DYN_PUB_SLOT = 'dyn-pub-ip';
const DYN_VIEWS_SLOT = 'dyn-views';
const OPUS_PUB_SLOT = 'opus-pub-ip';
const OPUS_VIEWS_SLOT = 'opus-views';

function hasNativeViewText(anchorEl) {
  const container = anchorEl?.parentElement;
  if (!container) return false;
  for (const child of container.children) {
    if (child.hasAttribute('data-bili-ip-slot')) continue;
    if (/\d+(?:\.\d+)?\s*[万亿]?\s*(?:浏览|阅读)/.test(child.textContent || '')) {
      return true;
    }
  }
  return false;
}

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
    viewsText: extractViewText(auth?.views_text || auth?.pub_location_text),
    bvid:
      major?.archive?.bvid ||
      extractBvid(major?.archive?.jump_url) ||
      extractBvid(major?.opus?.jump_url) ||
      null,
    cvId:
      (major?.article?.id ? String(major.article.id) : null) ||
      extractCvId(major?.article?.jump_url || major?.opus?.jump_url || '') ||
      (data?.basic?.rid_type === 12 && data?.basic?.rid_str ? String(data.basic.rid_str) : null),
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

    // 3. Match against passiveStore.dynamics by dynId or (name + pubTime)
    let meta = dynId ? passiveStore.dynamics.get(dynId) : null;
    if (!meta) {
      const nameText = itemEl.querySelector('.bili-dyn-title__text')?.textContent?.trim() || '';
      const timeText = itemEl.querySelector('.bili-dyn-time')?.textContent?.trim() || '';
      for (const candidate of passiveStore.dynamics.values()) {
        if (candidate.name && candidate.name === nameText) {
          if (
            !timeText ||
            !candidate.pubTime ||
            timeText.includes(candidate.pubTime) ||
            candidate.pubTime.includes(timeText)
          ) {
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

    const ownArticleLink = [...itemEl.querySelectorAll('a[href*="/read/cv"]')].find(
      (a) => !a.closest('.bili-dyn-card-orig')
    );
    const domCvId = extractCvId(ownArticleLink?.getAttribute('href') || '');

    return {
      dynId: meta?.id || dynId,
      mid,
      bvid,
      cvId: meta?.cvId || vueMeta?.cvId || (isForward ? null : domCvId),
      pubLocationText: normalizeLocation(meta?.pubLocationText || vueMeta?.pubLocationText || ''),
      viewsText: extractViewText(meta?.viewsText || vueMeta?.viewsText || ''),
    };
  }

  async function hydrateDynamicItem(itemEl) {
    const settings = getSettings();
    const showIp = !!settings.enableDynamic;
    const showViews = !!settings.showDynamicViews;
    if (!showIp) removeBadge(itemEl, DYN_PUB_SLOT);
    if (!showViews) removeBadge(itemEl, DYN_VIEWS_SLOT);
    if (!showIp && !showViews) {
      delete itemEl.dataset.biliIpSig;
      return;
    }
    if (!itemEl.isConnected || isHostHydrating(itemEl)) return;
    const { dynId, mid, bvid, cvId, pubLocationText, viewsText: initViews } = findDynMetadata(itemEl);

    const timeEl = itemEl.querySelector('.bili-dyn-time');
    if (!timeEl) {
      delete itemEl.dataset.biliIpSig;
      return;
    }
    if (!dynId && !bvid && !cvId && !pubLocationText && !initViews) {
      delete itemEl.dataset.biliIpSig;
      return;
    }

    let pubLoc = normalizeLocation(pubLocationText);
    let viewsText = extractViewText(initViews);
    let exactCount;
    let resolvedMid = mid;
    let resolvedBvid = bvid;
    let resolvedCvId = cvId;

    if ((!pubLoc || (showViews && !viewsText && !resolvedCvId)) && !resolvedBvid && dynId && !resolvedMid) {
      const detail = await fetchOpusDetail(dynId);
      if (detail) {
        if (!pubLoc) pubLoc = normalizeLocation(detail.pubLocationText);
        if (!viewsText) viewsText = extractViewText(detail.viewsText);
        resolvedMid = detail.mid || '';
        resolvedBvid = detail.bvid || null;
        if (!resolvedCvId) resolvedCvId = detail.cvId || null;
      }
    }

    if (showIp && !pubLoc && resolvedBvid) {
      pubLoc = passiveStore.getVideoLocation(resolvedBvid) || (await fetchVideoPublishIp({ bvid: resolvedBvid }));
    } else if ((showIp || showViews) && settings.accessKey && dynId && !resolvedBvid) {
      if ((!pubLoc || (showViews && !viewsText)) && resolvedMid) {
        const metaMap = await fetchDynamicSpaceMeta(resolvedMid);
        const spaceMeta = metaMap[dynId];
        if (spaceMeta) {
          if (!pubLoc) pubLoc = normalizeLocation(spaceMeta.location);
          if (!viewsText) viewsText = extractViewText(spaceMeta.viewsText);
        }
      }
      if (!pubLoc || (showViews && !viewsText)) {
        const grpcMeta = await fetchDynamicDetailMeta(dynId);
        if (!pubLoc) pubLoc = normalizeLocation(grpcMeta.location);
        if (!viewsText) viewsText = extractViewText(grpcMeta.viewsText);
      }
    }

    if (showViews && !viewsText && resolvedCvId) {
      const articleMeta = await fetchArticleViewCount(resolvedCvId);
      if (articleMeta) {
        viewsText = articleMeta.viewsText;
        exactCount = articleMeta.view;
      }
    }

    pubLoc = normalizeLocation(pubLoc);
    viewsText = extractViewText(viewsText);
    if (!itemEl.isConnected || !timeEl.isConnected || isHostHydrating(timeEl)) return;

    const latest = getSettings();
    if (latest.enableDynamic && pubLoc) {
      const existingViews = timeEl.parentElement?.querySelector(`[data-bili-ip-slot="${DYN_VIEWS_SLOT}"]`);
      upsertBadge(
        timeEl,
        DYN_PUB_SLOT,
        createIpBadge({
          kind: 'publish',
          location: pubLoc,
          surface: 'inline',
          tooltip: `IP属地：${pubLoc}`,
        }),
        { mode: 'after', refEl: existingViews || timeEl }
      );
    } else if (!latest.enableDynamic) {
      removeBadge(itemEl, DYN_PUB_SLOT);
    }

    if (latest.showDynamicViews && viewsText && !hasNativeViewText(timeEl)) {
      upsertBadge(
        timeEl,
        DYN_VIEWS_SLOT,
        createViewsBadge({
          viewsText,
          exactCount,
          surface: 'inline',
        }),
        { mode: 'after' }
      );
    } else if (!latest.showDynamicViews) {
      removeBadge(itemEl, DYN_VIEWS_SLOT);
    }
  }

  async function hydrateOpusPage() {
    const m = location.pathname.match(/^\/opus\/(\d+)/);
    if (!m) return;
    const opusId = m[1];
    const settings = getSettings();
    const showIp = !!settings.enableDynamic;
    const showViews = !!settings.showDynamicViews;

    const authEl = document.querySelector('.opus-module-author');
    if (!authEl || isHostHydrating(authEl)) return;

    if (!showIp) removeBadge(authEl, OPUS_PUB_SLOT);
    if (!showViews) removeBadge(authEl, OPUS_VIEWS_SLOT);
    if (!showIp && !showViews) {
      delete authEl.dataset.biliIpPubKey;
      return;
    }

    const pubTextEl = authEl.querySelector('.opus-module-author__pub__text');
    if (!pubTextEl || isHostHydrating(pubTextEl)) return;

    const reqKey = `${opusId}|${settings.accessKey ? 1 : 0}|${showIp ? 1 : 0}|${showViews ? 1 : 0}`;
    if (
      authEl.dataset.biliIpPubKey === reqKey &&
      (!showIp || authEl.querySelector(`[data-bili-ip-slot="${OPUS_PUB_SLOT}"]`)) &&
      (!showViews ||
        hasNativeViewText(pubTextEl) ||
        authEl.querySelector(`[data-bili-ip-slot="${OPUS_VIEWS_SLOT}"]`))
    ) {
      return;
    }
    authEl.dataset.biliIpPubKey = reqKey;

    let meta = passiveStore.dynamics.get(opusId);
    if (!meta) {
      meta = await fetchOpusDetail(opusId);
    }

    let pubLoc = normalizeLocation(meta?.pubLocationText);
    let viewsText = extractViewText(meta?.viewsText);
    let exactCount;
    const cvId =
      meta?.cvId ||
      extractCvId(
        document.querySelector('a[href*="/read/cv"]')?.getAttribute('href') || document.referrer || ''
      );

    if (showIp && !pubLoc && meta?.bvid) {
      pubLoc =
        passiveStore.getVideoLocation(meta.bvid) ||
        (await fetchVideoPublishIp({ bvid: meta.bvid }));
    }
    if ((showIp || showViews) && settings.accessKey && (!pubLoc || (showViews && !viewsText && !meta?.bvid))) {
      const grpcMeta = await fetchDynamicDetailMeta(opusId);
      if (!pubLoc) pubLoc = normalizeLocation(grpcMeta.location);
      if (!viewsText) viewsText = extractViewText(grpcMeta.viewsText);
    }
    if (showViews && !viewsText && cvId) {
      const articleMeta = await fetchArticleViewCount(cvId);
      if (articleMeta) {
        viewsText = articleMeta.viewsText;
        exactCount = articleMeta.view;
      }
    }

    pubLoc = normalizeLocation(pubLoc);
    viewsText = extractViewText(viewsText);
    if (!pubLoc && !viewsText) return;

    const curAuth = document.querySelector('.opus-module-author');
    const curPubText = curAuth?.querySelector('.opus-module-author__pub__text');
    if (!curAuth || !curPubText || isHostHydrating(curPubText)) {
      delete authEl.dataset.biliIpPubKey;
      return;
    }

    const latest = getSettings();
    let ok = true;
    if (latest.enableDynamic && pubLoc) {
      const existingViews = curPubText.parentElement?.querySelector(
        `[data-bili-ip-slot="${OPUS_VIEWS_SLOT}"]`
      );
      ok = upsertBadge(
        curPubText,
        OPUS_PUB_SLOT,
        createIpBadge({
          kind: 'publish',
          location: pubLoc,
          surface: 'inline',
          tooltip: `IP属地：${pubLoc}`,
        }),
        { mode: 'after', refEl: existingViews || curPubText }
      );
    }
    if (latest.showDynamicViews && viewsText && !hasNativeViewText(curPubText)) {
      const viewsOk = upsertBadge(
        curPubText,
        OPUS_VIEWS_SLOT,
        createViewsBadge({
          viewsText,
          exactCount,
          surface: 'inline',
        }),
        { mode: 'after' }
      );
      ok = ok && viewsOk;
    }
    if (!ok) {
      delete authEl.dataset.biliIpPubKey;
    }
  }

  function scanDynamicItems() {
    const settings = getSettings();
    const showIp = !!settings.enableDynamic;
    const showViews = !!settings.showDynamicViews;
    const items = document.querySelectorAll('.bili-dyn-item');
    for (const item of items) {
      if (!item.isConnected || isHostHydrating(item)) continue;
      if (!showIp) removeBadge(item, DYN_PUB_SLOT);
      if (!showViews) removeBadge(item, DYN_VIEWS_SLOT);
      if (!showIp && !showViews) {
        delete item.dataset.biliIpSig;
        continue;
      }
      const meta = findDynMetadata(item);
      const sig = `${meta.dynId || ''}|${meta.bvid || ''}|${meta.cvId || ''}|${
        item.querySelector('.bili-dyn-title__text')?.textContent?.trim() || ''
      }|${item.querySelector('.bili-dyn-time')?.textContent?.trim() || ''}|${
        settings.accessKey ? 1 : 0
      }|${showIp ? 1 : 0}|${showViews ? 1 : 0}`;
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
    scanDynamicItems();
    hydrateOpusPage();
  }

  return { refresh };
}
