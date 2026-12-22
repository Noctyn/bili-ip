/**
 * Site-wide User Profile Hover Card module.
 * Supports:
 * 1. `<bili-user-profile>` Web Component (comments / new UI) with open Shadow DOM
 * 2. `.bili-user-profile` / `.bili-user-profile-view` (t.bilibili.com / dynamic / legacy)
 * 3. `.user-card-m-exp` / `.user-card-m` (video page UP hover card)
 * 4. `.avatar-panel-popover` (top navbar self avatar hover card)
 *
 * Uses parallel prefetch, synchronous cache hits, and a fixed-height loading shimmer
 * placeholder so hover cards never bounce or jump vertically.
 */
import { fetchHomeIp, getCachedHomeIp } from '../core/api.js';
import { getSettings } from '../core/gm.js';
import { isHostHydrating } from '../core/hydration.js';
import { passiveStore } from '../core/interceptor.js';
import { extractMidFromUrl } from '../core/location.js';
import { createIpBadge, removeBadge, upsertBadge } from '../ui/badge.js';
import { ensureShadowStyle } from '../ui/styles.js';

const HOVER_SLOT = 'hover-home-ip';
const observedShadows = new WeakSet();
const LIGHT_HOVER_TRIGGER_SELECTOR =
  'a[href*="space.bilibili.com/"], [data-user-profile-id], .header-avatar-wrap';

function extractHoverTargetFromEvent(e) {
  const target = e.target;
  if (!target || target.nodeType !== 1) return null;

  // For Shadow Hosts (events retargeted from inside open Shadow DOM), inspect composedPath
  if (target.shadowRoot && typeof e.composedPath === 'function') {
    return extractHoverTargetFromComposedPath(e.composedPath());
  }

  // Fast Light DOM path avoids allocating composedPath() on every pointerover
  const match = typeof target.closest === 'function' ? target.closest(LIGHT_HOVER_TRIGGER_SELECTOR) : null;
  if (!match) return null;
  const pid = match.getAttribute('data-user-profile-id');
  if (pid && /^\d+$/.test(pid)) return { mid: pid, el: match };
  const href = match.getAttribute('href');
  if (href && href.includes('space.bilibili.com/')) {
    const mid = extractMidFromUrl(href);
    if (mid) return { mid, el: match };
  }
  if (match.classList?.contains('header-avatar-wrap')) {
    const popLink = match.querySelector('.avatar-panel-popover a[href*="space.bilibili.com/"]');
    const mid = extractMidFromUrl(popLink?.getAttribute('href') || '');
    if (mid) return { mid, el: match };
  }
  return null;
}

function extractHoverTargetFromComposedPath(path) {
  for (const node of path || []) {
    if (!node || node.nodeType !== 1) continue;
    if (typeof node.getAttribute === 'function') {
      const pid = node.getAttribute('data-user-profile-id');
      if (pid && /^\d+$/.test(pid)) return { mid: pid, el: node };
      const href = node.getAttribute('href');
      if (href && href.includes('space.bilibili.com/')) {
        const mid = extractMidFromUrl(href);
        if (mid) return { mid, el: node };
      }
    }
    if (node.classList?.contains('header-avatar-wrap')) {
      const popLink = node.querySelector('.avatar-panel-popover a[href*="space.bilibili.com/"]');
      const mid = extractMidFromUrl(popLink?.getAttribute('href') || '');
      if (mid) return { mid, el: node };
    }
  }
  return null;
}

export function initHoverCardModule({ openSettings }) {
  const inFlightKeys = new WeakMap();

  function buildCardBadge(res, surface = 'card-row', mid = '') {
    if (res.status === 'loading') {
      return createIpBadge({ kind: 'loading', surface, mid });
    }
    if (res.status === 'ok' && res.location) {
      return createIpBadge({
        kind: 'home',
        location: res.location,
        mid,
        surface,
        tooltip: `IP属地：${res.location}`,
      });
    }
    if (res.status === 'no_auth' || res.status === 'auth_invalid') {
      return createIpBadge({
        kind: 'auth',
        mid,
        surface,
        tooltip: '查看个人 IP 属地需要扫码授权 access_key，点击配置',
        onClick: openSettings,
      });
    }
    return createIpBadge({
      kind: 'empty',
      mid,
      surface,
      tooltip: 'IP属地：未知',
    });
  }

  function isAlreadySettledOrActive(el, root, reqKey) {
    const existing = root.querySelector(`[data-bili-ip-slot="${HOVER_SLOT}"]`);
    if (el.dataset.biliIpKey !== reqKey || !existing) return false;
    const kind =
      existing.getAttribute('data-bili-ip-kind') ||
      existing.querySelector('[data-bili-ip-kind]')?.getAttribute('data-bili-ip-kind') ||
      '';
    return kind !== 'loading' || inFlightKeys.get(el) === reqKey;
  }

  async function updateShadowProfileCard(el) {
    if (isHostHydrating(el)) return;
    const sr = el.shadowRoot;
    if (!sr) return;
    if (!observedShadows.has(sr)) {
      observedShadows.add(sr);
      ensureShadowStyle(sr, 'card');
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
    if (isAlreadySettledOrActive(el, sr, reqKey)) return;
    el.dataset.biliIpKey = reqKey;

    const cached = getCachedHomeIp(mid);
    if (cached) {
      upsertBadge(contentEl, HOVER_SLOT, buildCardBadge(cached, 'card-row', mid), { shadowVariant: 'card' });
      return;
    }

    inFlightKeys.set(el, reqKey);
    upsertBadge(contentEl, HOVER_SLOT, buildCardBadge({ status: 'loading' }, 'card-row', mid), {
      shadowVariant: 'card',
    });

    let res;
    try {
      res = await fetchHomeIp(mid);
    } finally {
      if (inFlightKeys.get(el) === reqKey) inFlightKeys.delete(el);
    }

    if (!el.isConnected || isHostHydrating(el)) {
      delete el.dataset.biliIpKey;
      return;
    }
    const curLink = sr.querySelector('a#avatar[href*="space.bilibili.com/"], a[href*="space.bilibili.com/"]');
    const curMid = extractMidFromUrl(curLink?.getAttribute('href') || '') || mid;
    if (curMid !== mid) return;

    const curContent = sr.querySelector('#content');
    if (!curContent) return;
    upsertBadge(curContent, HOVER_SLOT, buildCardBadge(res, 'card-row', mid), { shadowVariant: 'card' });
  }

  function insertLightBadge(cardEl, infoEl, footerSelector, badge) {
    const footerEl = infoEl.querySelector(footerSelector);
    const ok = footerEl
      ? upsertBadge(footerEl, HOVER_SLOT, badge, { mode: 'before' })
      : upsertBadge(infoEl, HOVER_SLOT, badge);
    if (!ok) delete cardEl.dataset.biliIpKey;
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
    if (isAlreadySettledOrActive(cardEl, cardEl, reqKey)) return;
    cardEl.dataset.biliIpKey = reqKey;

    const cached = getCachedHomeIp(mid);
    if (cached) {
      insertLightBadge(cardEl, infoEl, footerSelector, buildCardBadge(cached, 'card-row', mid));
      return;
    }

    inFlightKeys.set(cardEl, reqKey);
    insertLightBadge(cardEl, infoEl, footerSelector, buildCardBadge({ status: 'loading' }, 'card-row', mid));

    let res;
    try {
      res = await fetchHomeIp(mid);
    } finally {
      if (inFlightKeys.get(cardEl) === reqKey) inFlightKeys.delete(cardEl);
    }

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
    insertLightBadge(cardEl, curInfo, footerSelector, buildCardBadge(res, 'card-row', mid));
  }

  function insertPopoverBadge(pop, badge) {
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
    if (isAlreadySettledOrActive(pop, pop, reqKey)) return;
    pop.dataset.biliIpKey = reqKey;

    const cached = getCachedHomeIp(mid);
    if (cached) {
      insertPopoverBadge(pop, buildCardBadge(cached, 'popover-row'));
      return;
    }

    inFlightKeys.set(pop, reqKey);
    insertPopoverBadge(pop, buildCardBadge({ status: 'loading' }, 'popover-row'));

    let res;
    try {
      res = await fetchHomeIp(mid);
    } finally {
      if (inFlightKeys.get(pop) === reqKey) inFlightKeys.delete(pop);
    }

    if (!pop.isConnected || isHostHydrating(pop)) {
      delete pop.dataset.biliIpKey;
      return;
    }
    insertPopoverBadge(pop, buildCardBadge(res, 'popover-row'));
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

  // Hover-intent prefetch (120ms dwell) warms cache before hover card mounts
  if (typeof document !== 'undefined') {
    let dwellTimer = null;
    let dwellMid = '';
    let dwellEl = null;
    const cancelDwell = () => {
      if (dwellTimer !== null) {
        clearTimeout(dwellTimer);
        dwellTimer = null;
      }
      dwellMid = '';
      dwellEl = null;
    };
    document.addEventListener(
      'pointerover',
      (e) => {
        const s = getSettings();
        if (!s.enableHoverCard || !s.accessKey) return;
        const found = extractHoverTargetFromEvent(e);
        if (!found) return;
        if (found.mid === dwellMid) return;
        cancelDwell();
        if (getCachedHomeIp(found.mid)) return;
        dwellMid = found.mid;
        dwellEl = found.el;
        dwellTimer = setTimeout(() => {
          dwellTimer = null;
          const m = dwellMid;
          dwellMid = '';
          dwellEl = null;
          if (m && !getCachedHomeIp(m)) {
            fetchHomeIp(m).catch(() => {});
          }
        }, 120);
      },
      { passive: true, capture: true }
    );
    document.addEventListener(
      'pointerout',
      (e) => {
        if (!dwellEl) return;
        if (e.relatedTarget && typeof dwellEl.contains === 'function' && dwellEl.contains(e.relatedTarget)) {
          return;
        }
        cancelDwell();
      },
      { passive: true, capture: true }
    );
  }

  // Parallel prefetch immediately when /x/web-interface/card request starts
  passiveStore.onUpdate((kind) => {
    if (kind === 'hover') {
      const s = getSettings();
      const mid = passiveStore.lastHoverCardMid;
      if (s.enableHoverCard && s.accessKey && mid && !getCachedHomeIp(mid)) {
        fetchHomeIp(mid).catch(() => {});
      }
      scan();
    }
  });

  return { refresh: scan };
}
