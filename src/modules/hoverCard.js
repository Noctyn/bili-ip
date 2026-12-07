/**
 * Site-wide User Profile Hover Card module.
 * Supports:
 * 1. `<bili-user-profile>` Web Component (comments / new UI) with open Shadow DOM
 * 2. `.bili-user-profile` / `.bili-user-profile-view` (t.bilibili.com / dynamic / legacy)
 * 3. `.user-card-m-exp` / `.user-card-m` (video page UP hover card)
 * 4. `.avatar-panel-popover` (top navbar self avatar hover card)
 *
 * Injects a dedicated metadata row (`surface: 'card-row'`) inside the card body
 * rather than crowding the username/VIP header line.
 */
import { fetchHomeIp } from '../core/api.js';
import { getSettings } from '../core/gm.js';
import { isHostHydrating } from '../core/hydration.js';
import { passiveStore } from '../core/interceptor.js';
import { extractMidFromUrl } from '../core/location.js';
import { createIpBadge, removeBadge, upsertBadge } from '../ui/badge.js';
import { ensureShadowStyle } from '../ui/styles.js';

const HOVER_SLOT = 'hover-home-ip';
const observedShadows = new WeakSet();

export function initHoverCardModule({ openSettings }) {
  function buildCardBadge(res, surface = 'card-row') {
    if (res.status === 'ok' && res.location) {
      return createIpBadge({
        kind: 'home',
        location: res.location,
        surface,
        tooltip: `IP属地：${res.location}`,
      });
    }
    if (res.status === 'no_auth' || res.status === 'auth_invalid') {
      return createIpBadge({
        kind: 'auth',
        surface,
        tooltip: '查看个人 IP 属地需要扫码授权 access_key，点击配置',
        onClick: openSettings,
      });
    }
    return null;
  }

  async function updateShadowProfileCard(el) {
    if (isHostHydrating(el)) return;
    const sr = el.shadowRoot;
    if (!sr) return;
    if (!observedShadows.has(sr)) {
      observedShadows.add(sr);
      ensureShadowStyle(sr);
      const mo = new MutationObserver(() => updateShadowProfileCard(el));
      mo.observe(sr, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
    }

    const settings = getSettings();
    const contentEl = sr.querySelector('#content');
    if (!contentEl) return;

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
    if (!el.isConnected || isHostHydrating(el)) {
      delete el.dataset.biliIpKey;
      return;
    }
    const curLink = sr.querySelector('a#avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]');
    const curMid = extractMidFromUrl(curLink?.getAttribute('href') || '') || mid;
    if (curMid !== mid) return;

    const curContent = sr.querySelector('#content');
    if (!curContent) return;

    const badge = buildCardBadge(res);
    if (badge) {
      upsertBadge(curContent, HOVER_SLOT, badge);
    } else {
      removeBadge(sr, HOVER_SLOT);
    }
  }

  async function updateLightDomProfileCard(cardEl, { infoSelector, linkSelector, footerSelector }) {
    const infoEl = cardEl.querySelector(infoSelector);
    if (!infoEl || isHostHydrating(infoEl)) return;

    const settings = getSettings();
    if (!settings.enableHoverCard) {
      removeBadge(cardEl, HOVER_SLOT);
      return;
    }

    const link = cardEl.querySelector(linkSelector);
    const mid = extractMidFromUrl(link?.getAttribute('href') || '');
    if (!mid) return;

    const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}`;
    if (cardEl.dataset.biliIpKey === reqKey && cardEl.querySelector(`[data-bili-ip-slot="${HOVER_SLOT}"]`)) {
      return;
    }
    cardEl.dataset.biliIpKey = reqKey;

    const res = await fetchHomeIp(mid);
    if (!cardEl.isConnected) {
      delete cardEl.dataset.biliIpKey;
      return;
    }
    const curLink = cardEl.querySelector(linkSelector) || cardEl.querySelector('a[href*="space.bilibili.com/"]');
    const curMid = extractMidFromUrl(curLink?.getAttribute('href') || '') || mid;
    if (curMid !== mid) return;

    const curInfo = cardEl.querySelector(infoSelector);
    if (!curInfo || isHostHydrating(curInfo)) {
      delete cardEl.dataset.biliIpKey;
      return;
    }
    const footerEl = curInfo.querySelector(footerSelector);

    const badge = buildCardBadge(res);
    if (badge) {
      const ok = footerEl
        ? upsertBadge(footerEl, HOVER_SLOT, badge, { mode: 'before' })
        : upsertBadge(curInfo, HOVER_SLOT, badge);
      if (!ok) delete cardEl.dataset.biliIpKey;
    } else {
      removeBadge(cardEl, HOVER_SLOT);
    }
  }

  async function updateAvatarPanelPopover(pop) {
    if (!pop || !pop.isConnected || isHostHydrating(pop)) return;

    const settings = getSettings();
    if (!settings.enableHoverCard) {
      removeBadge(pop, HOVER_SLOT);
      return;
    }

    const link = pop.querySelector(
      'a.nickname-item[href*="space.bilibili.com/"], .counts-item a[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]'
    );
    const mid = extractMidFromUrl(link?.getAttribute('href') || '');
    if (!mid) return;

    const reqKey = `${mid}|${settings.accessKey ? '1' : '0'}`;
    if (pop.dataset.biliIpKey === reqKey && pop.querySelector(`[data-bili-ip-slot="${HOVER_SLOT}"]`)) {
      return;
    }
    pop.dataset.biliIpKey = reqKey;

    const res = await fetchHomeIp(mid);
    if (!pop.isConnected || isHostHydrating(pop)) {
      delete pop.dataset.biliIpKey;
      return;
    }

    const badge = buildCardBadge(res, 'popover-row');
    if (badge) {
      const coinsEl = pop.querySelector('.coins-item');
      const countsEl = pop.querySelector('.counts-item');
      let ok = false;
      if (coinsEl) {
        const links = coinsEl.querySelectorAll('a');
        const lastLink = links.length ? links[links.length - 1] : null;
        ok = lastLink
          ? upsertBadge(lastLink, HOVER_SLOT, badge, { mode: 'after' })
          : upsertBadge(coinsEl, HOVER_SLOT, badge);
      } else if (countsEl) {
        ok = upsertBadge(countsEl, HOVER_SLOT, badge, { mode: 'before' });
      } else {
        ok = upsertBadge(pop, HOVER_SLOT, badge);
      }
      if (!ok) delete pop.dataset.biliIpKey;
    } else {
      removeBadge(pop, HOVER_SLOT);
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
      updateLightDomProfileCard(el, {
        infoSelector: '.bili-user-profile-view__info',
        linkSelector:
          '.bili-user-profile-view__info__uname[href*="space.bilibili.com/"], .bili-user-profile-view__avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]',
        footerSelector: '.bili-user-profile-view__info__footer',
      });
    }

    const videoUpCards = document.querySelectorAll('.user-card-m-exp, .user-card-m');
    for (const el of videoUpCards) {
      updateLightDomProfileCard(el, {
        infoSelector: '.user-info-wrapper .info, .info',
        linkSelector:
          '.user a.name[href*="space.bilibili.com/"], a.face[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]',
        footerSelector: '.btn-box',
      });
    }

    const avatarPopovers = document.querySelectorAll('.avatar-panel-popover');
    for (const el of avatarPopovers) {
      updateAvatarPanelPopover(el);
    }
  }

  passiveStore.onUpdate((kind) => {
    if (kind === 'hover') scan();
  });

  return { refresh: scan };
}
