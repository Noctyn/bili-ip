/**
 * Video detail page module (`www.bilibili.com/video/*`, `/list/*`, `/bangumi/play/*`).
 * - Video Publish IP (`发布IP · <loc>`) inside `.video-info-detail-list`
 * - UP Home IP (`主页IP · <loc>` or clickable auth pill) inside `.up-info-container` / `.membersinfo-upcard`
 * - Sidebar recommended cards (`.video-page-card-small`) Publish IP from passive cache or lazy lookup
 */
import { fetchHomeIp, fetchVideoPublishIp } from '../core/api.js';
import { getSettings, pageWindow } from '../core/gm.js';
import { isHostHydrating } from '../core/hydration.js';
import { passiveStore } from '../core/interceptor.js';
import { extractBvid, extractMidFromUrl } from '../core/location.js';
import { createIpBadge, removeBadge, upsertBadge } from '../ui/badge.js';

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

export function initVideoModule({ openSettings }) {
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
