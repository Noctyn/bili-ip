/**
 * Space page module (`space.bilibili.com/<mid>/*`).
 * Displays Home IP (账号近期常用 IP 属地) on the Space header.
 */
import { fetchHomeIp } from '../core/api.js';
import { getSettings } from '../core/gm.js';
import { isHostHydrating } from '../core/hydration.js';
import { createIpBadge, removeBadge, upsertBadge } from '../ui/badge.js';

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

export function initSpaceModule({ openSettings }) {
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
        tooltip: `主页 IP（账号近期常用属地）：${res.location}`,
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
            : '查看主页 IP 需要授权 access_key，点击扫码或配置',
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
