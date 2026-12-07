/**
 * Site-wide User Profile Hover Card module.
 * Supports:
 * 1. `<bili-user-profile>` Web Component (comments / new UI) with open Shadow DOM
 * 2. `.bili-user-profile` / `.bili-user-profile-view` (t.bilibili.com / dynamic / legacy)
 *
 * Strictly displays Home IP (`主页IP · <loc>`), or clickable `主页IP · 需授权` when access_key is missing.
 */
import { fetchHomeIp } from '../core/api.js';
import { getSettings } from '../core/gm.js';
import { passiveStore } from '../core/interceptor.js';
import { extractMidFromUrl } from '../core/location.js';
import { createIpBadge, removeBadge, upsertBadge } from '../ui/badge.js';
import { ensureShadowStyle } from '../ui/styles.js';

const HOVER_SLOT = 'hover-home-ip';
const observedShadows = new WeakSet();

export function initHoverCardModule({ openSettings }) {
  async function updateShadowProfileCard(el) {
    const sr = el.shadowRoot;
    if (!sr) return;
    if (!observedShadows.has(sr)) {
      observedShadows.add(sr);
      ensureShadowStyle(sr);
      const mo = new MutationObserver(() => updateShadowProfileCard(el));
      mo.observe(sr, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
    }

    const settings = getSettings();
    const anchor = sr.querySelector('#content') || sr.querySelector('#title');
    if (!anchor) return;

    if (!settings.enableHoverCard) {
      removeBadge(sr, HOVER_SLOT);
      return;
    }

    const link = sr.querySelector('a#avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]');
    const mid = extractMidFromUrl(link?.getAttribute('href') || '') || passiveStore.lastHoverCardMid;
    if (!mid) return;

    const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}`;
    if (el.dataset.biliIpKey === reqKey && sr.querySelector(`[data-bili-ip-slot="${HOVER_SLOT}"]`)) {
      return;
    }
    el.dataset.biliIpKey = reqKey;

    const res = await fetchHomeIp(mid);
    // Re-check card wasn't recycled to a different mid while fetching
    const curLink = sr.querySelector('a#avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]');
    const curMid = extractMidFromUrl(curLink?.getAttribute('href') || '') || mid;
    if (curMid !== mid) return;

    const target = sr.querySelector('#stats') || sr.querySelector('#title');
    if (!target) return;

    if (res.status === 'ok' && res.location) {
      const badge = createIpBadge({
        kind: 'home',
        location: res.location,
        compact: true,
        tooltip: `主页 IP（账号近期常用属地）：${res.location}`,
      });
      badge.style.marginLeft = '0';
      badge.style.marginTop = '4px';
      upsertBadge(target, HOVER_SLOT, badge, { mode: 'after' });
    } else if (res.status === 'no_auth' || res.status === 'auth_invalid') {
      const badge = createIpBadge({
        kind: 'auth',
        compact: true,
        tooltip: '查看主页 IP 需要授权 access_key，点击扫码或配置',
        onClick: openSettings,
      });
      badge.style.marginLeft = '0';
      badge.style.marginTop = '4px';
      upsertBadge(target, HOVER_SLOT, badge, { mode: 'after' });
    } else {
      removeBadge(sr, HOVER_SLOT);
    }
  }

  async function updateClassicProfileCard(cardEl) {
    const settings = getSettings();
    const header = cardEl.querySelector('.bili-user-profile-view__info__header');
    if (!header) return;

    if (!settings.enableHoverCard) {
      removeBadge(cardEl, HOVER_SLOT);
      return;
    }

    const link = cardEl.querySelector(
      '.bili-user-profile-view__info__uname[href*="space.bilibili.com/"], .bili-user-profile-view__avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]'
    );
    const mid = extractMidFromUrl(link?.getAttribute('href') || '');
    if (!mid) return;

    const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}`;
    if (cardEl.dataset.biliIpKey === reqKey && cardEl.querySelector(`[data-bili-ip-slot="${HOVER_SLOT}"]`)) {
      return;
    }
    cardEl.dataset.biliIpKey = reqKey;

    const res = await fetchHomeIp(mid);
    const curLink = cardEl.querySelector('a[href*="space.bilibili.com/"]');
    const curMid = extractMidFromUrl(curLink?.getAttribute('href') || '') || mid;
    if (curMid !== mid) return;

    const curHeader = cardEl.querySelector('.bili-user-profile-view__info__header');
    if (!curHeader) return;

    if (res.status === 'ok' && res.location) {
      const badge = createIpBadge({
        kind: 'home',
        location: res.location,
        compact: true,
        tooltip: `主页 IP（账号近期常用属地）：${res.location}`,
      });
      upsertBadge(curHeader, HOVER_SLOT, badge, { extraClass: 'bili-ip-hover-slot' });
    } else if (res.status === 'no_auth' || res.status === 'auth_invalid') {
      const badge = createIpBadge({
        kind: 'auth',
        compact: true,
        tooltip: '查看主页 IP 需要授权 access_key，点击扫码或配置',
        onClick: openSettings,
      });
      upsertBadge(curHeader, HOVER_SLOT, badge, { extraClass: 'bili-ip-hover-slot' });
    } else {
      removeBadge(cardEl, HOVER_SLOT);
    }
  }

  function scan() {
    if (!getSettings().enableHoverCard) return;

    const wcCards = document.querySelectorAll('bili-user-profile');
    for (const el of wcCards) {
      if (el.shadowRoot) updateShadowProfileCard(el);
    }

    const classicCards = document.querySelectorAll('.bili-user-profile');
    for (const el of classicCards) {
      updateClassicProfileCard(el);
    }
  }

  passiveStore.onUpdate((kind) => {
    if (kind === 'hover') scan();
  });

  return { refresh: scan };
}
