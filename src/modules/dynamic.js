/**
 * Dynamic feed & Opus detail module (`t.bilibili.com/*`, `space.bilibili.com/<uid>/dynamic`, `www.bilibili.com/opus/*`).
 * Strictly distinguishes:
 * - Author Home IP (`主页IP · <loc>`) next to `.bili-dyn-title__text` / `.opus-module-author__name`
 * - Dynamic/Video Publish IP (`发布IP · <loc>`) next to `.bili-dyn-time` / `.opus-module-author__pub__text`
 */
import {
  fetchDynamicDetailGrpc,
  fetchDynamicSpacePublishIps,
  fetchHomeIp,
  fetchOpusDetail,
  fetchVideoPublishIp,
} from '../core/api.js';
import { getSettings } from '../core/gm.js';
import { isHostHydrating } from '../core/hydration.js';
import { passiveStore } from '../core/interceptor.js';
import { extractBvid, extractMidFromUrl } from '../core/location.js';
import { createIpBadge, upsertBadge } from '../ui/badge.js';

const DYN_PUB_SLOT = 'dyn-pub-ip';
const DYN_HOME_SLOT = 'dyn-home-ip';
const OPUS_PUB_SLOT = 'opus-pub-ip';
const OPUS_HOME_SLOT = 'opus-home-ip';

export function initDynamicModule({ openSettings }) {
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
