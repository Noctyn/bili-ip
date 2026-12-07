/**
 * Dynamic feed & Opus detail module (`t.bilibili.com/*`, `space.bilibili.com/<uid>/dynamic`, `www.bilibili.com/opus/*`).
 * Displays Publish IP (`IP属地：XX`) next to `.bili-dyn-time` / `.opus-module-author__pub__text`,
 * matching Bilibili App's presentation without adding badges to author names.
 */
import {
  fetchDynamicDetailGrpc,
  fetchDynamicSpacePublishIps,
  fetchOpusDetail,
  fetchVideoPublishIp,
} from '../core/api.js';
import { getSettings } from '../core/gm.js';
import { isHostHydrating } from '../core/hydration.js';
import { passiveStore } from '../core/interceptor.js';
import { extractBvid, extractMidFromUrl } from '../core/location.js';
import { createIpBadge, upsertBadge } from '../ui/badge.js';

const DYN_PUB_SLOT = 'dyn-pub-ip';
const OPUS_PUB_SLOT = 'opus-pub-ip';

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

    const timeEl = itemEl.querySelector('.bili-dyn-time');
    if (!timeEl) return;

    let pubLoc = pubLocationText;
    if (bvid) {
      pubLoc = passiveStore.getVideoLocation(bvid) || (await fetchVideoPublishIp({ bvid }));
    } else if (!pubLoc && settings.accessKey && dynId) {
      if (mid) {
        const map = await fetchDynamicSpacePublishIps(mid);
        pubLoc = map[dynId] || '';
      }
      if (!pubLoc) {
        pubLoc = await fetchDynamicDetailGrpc(dynId);
      }
    }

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

  async function hydrateOpusPage() {
    const m = location.pathname.match(/^\/opus\/(\d+)/);
    if (!m) return;
    const opusId = m[1];
    const settings = getSettings();
    if (!settings.enableDynamic) return;

    const authEl = document.querySelector('.opus-module-author');
    if (!authEl || isHostHydrating(authEl)) return;

    const pubTextEl = authEl.querySelector('.opus-module-author__pub__text');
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
    const curPubText = curAuth?.querySelector('.opus-module-author__pub__text');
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
