/**
 * Video detail page module (`www.bilibili.com/video/*`, `/list/*`, `/bangumi/play/*`).
 * Displays Video Publish IP (`IP属地：XX`) in the video metadata bar (`.video-info-detail-list` / `.pubdate-ip`),
 * matching Bilibili App's video detail presentation.
 */
import { fetchVideoPublishIp } from '../core/api.js';
import { getSettings, pageWindow } from '../core/gm.js';
import { isHostHydrating } from '../core/hydration.js';
import { passiveStore } from '../core/interceptor.js';
import { extractBvid } from '../core/location.js';
import { createIpBadge, removeBadge, upsertBadge } from '../ui/badge.js';

const VID_PUB_SLOT = 'video-pub-ip';

function getCurrentVideoId() {
  const bvid = extractBvid(location.pathname) || extractBvid(location.href);
  if (bvid) return { bvid };
  const state = pageWindow?.__INITIAL_STATE__;
  if (state?.bvid) return { bvid: state.bvid };
  if (state?.aid) return { aid: state.aid };
  return null;
}

export function initVideoModule() {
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
