/**
 * Home, Ranking, Popular, Search, and Space video card Publish IP module.
 * Uses passive cache first (`ranking/v2`, `popular`, `view/detail`), then IntersectionObserver
 * with a short dwell debounce + rate-limited queue to query `app.bilibili.com/x/v2/view`.
 */
import { fetchVideoPublishIp } from '../core/api.js';
import { getSettings } from '../core/gm.js';
import { isHostHydrating } from '../core/hydration.js';
import { passiveStore } from '../core/interceptor.js';
import { extractBvid } from '../core/location.js';
import { createIpBadge, upsertBadge } from '../ui/badge.js';

const CARD_SLOT = 'card-pub-ip';
const CARD_SELECTOR = [
  '.bili-video-card',
  '.rank-item',
  '.video-card',
  '.small-item',
  '.bili-rank-list-video__item',
].join(', ');

export function initVideoCardsModule() {
  const pendingTimers = new WeakMap();

  async function hydrateCard(cardEl, bvid) {
    if (!getSettings().enableVideoCards) return;
    let loc = passiveStore.getVideoLocation(bvid);
    if (!loc) {
      loc = await fetchVideoPublishIp({ bvid });
    }
    if (!loc || !cardEl.isConnected || isHostHydrating(cardEl)) return;
    // Verify card wasn't recycled to a different bvid
    const curLink = cardEl.querySelector('a[href*="/video/BV"]');
    const curBvid = extractBvid(curLink?.getAttribute('href') || '');
    if (curBvid && curBvid !== bvid) return;

    const target =
      cardEl.querySelector('.bili-video-card__info--bottom') ||
      cardEl.querySelector('.bili-video-card__subtitle') ||
      cardEl.querySelector('.video-card__info .video-stat, .video-card__info') ||
      cardEl.querySelector('.detail-state, .playinfo, .meta') ||
      cardEl.querySelector('.bili-video-card__info, .bili-video-card__details');
    if (!target) return;

    const badge = createIpBadge({
      kind: 'publish',
      location: loc,
      compact: true,
      surface: 'card-meta',
      tooltip: `视频发布 IP（投稿时的属地）：${loc}`,
    });
    const isOwnLine =
      target.classList.contains('bili-video-card__details') ||
      target.classList.contains('video-card__info');
    if (isOwnLine) {
      badge.style.marginLeft = '0';
      badge.style.marginTop = '3px';
    }
    upsertBadge(target, CARD_SLOT, badge, { extraClass: isOwnLine ? '' : 'bili-ip-card-row' });
  }

  const io =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const card = entry.target;
              if (entry.isIntersecting) {
                if (pendingTimers.has(card)) continue;
                const tid = setTimeout(() => {
                  pendingTimers.delete(card);
                  io.unobserve(card);
                  const bvid = card.dataset.biliIpCardBvid;
                  if (bvid) hydrateCard(card, bvid);
                }, 220);
                pendingTimers.set(card, tid);
              } else if (pendingTimers.has(card)) {
                clearTimeout(pendingTimers.get(card));
                pendingTimers.delete(card);
              }
            }
          },
          { rootMargin: '80px' }
        )
      : null;

  function scan() {
    if (!getSettings().enableVideoCards) return;
    // Skip video detail page sidebar (handled by video.js)
    if (/^\/video\//.test(location.pathname)) return;

    const cards = document.querySelectorAll(CARD_SELECTOR);
    for (const card of cards) {
      if (!card.isConnected || isHostHydrating(card)) continue;
      // Skip skeleton placeholders
      if (
        card.classList.contains('bili-video-card') &&
        !card.querySelector(
          '.bili-video-card__info--tit, .bili-video-card__info--bottom, .bili-video-card__title, .bili-video-card__subtitle'
        )
      ) {
        continue;
      }
      const link = card.querySelector('a[href*="/video/BV"]');
      const bvid = extractBvid(link?.getAttribute('href') || '');
      if (!bvid) continue;

      if (
        card.dataset.biliIpCardBvid === bvid &&
        card.querySelector(`[data-bili-ip-slot="${CARD_SLOT}"]`)
      ) {
        continue;
      }
      card.dataset.biliIpCardBvid = bvid;

      const cached = passiveStore.getVideoLocation(bvid);
      if (cached) {
        hydrateCard(card, bvid);
      } else if (io) {
        io.observe(card);
      } else {
        hydrateCard(card, bvid);
      }
    }
  }

  passiveStore.onUpdate((kind) => {
    if (kind === 'video') scan();
  });

  function refresh() {
    scan();
  }

  return { refresh };
}
