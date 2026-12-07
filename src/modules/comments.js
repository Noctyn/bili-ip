/**
 * Comments module (`bili-comments` Shadow DOM + legacy `.reply-list`).
 * Displays Publish IP (评论发布时的 IP 属地) on top-level comments and sub-replies.
 * Optionally displays commenter Home IP if `enableCommentHomeIp` is enabled and access_key is configured.
 */
import { fetchHomeIp } from '../core/api.js';
import { getSettings } from '../core/gm.js';
import { passiveStore } from '../core/interceptor.js';
import { extractMidFromUrl, normalizeLocation } from '../core/location.js';
import { createIpBadge, upsertBadge } from '../ui/badge.js';
import { ensureShadowStyle } from '../ui/styles.js';

const observedRoots = new WeakSet();
const PUB_SLOT = 'comment-pub-ip';
const HOME_SLOT = 'comment-home-ip';

function getLitDataLocation(rendererEl) {
  const candidates = [rendererEl?.data, rendererEl?.__data, rendererEl?._data];
  for (const d of candidates) {
    const loc = normalizeLocation(d?.reply_control?.location);
    if (loc) return loc;
  }
  return '';
}

function getLitDataMeta(rendererEl) {
  const d = rendererEl?.data || rendererEl?.__data || rendererEl?._data;
  if (!d) return { rpid: '', mid: '', text: '', timeText: '' };
  return {
    rpid: d.rpid_str || (d.rpid ? String(d.rpid) : ''),
    mid: d.mid ? String(d.mid) : '',
    text: d.content?.message || '',
    timeText: d.reply_control?.time_desc || '',
  };
}

function extractRendererDomMeta(rendererEl) {
  const sr = rendererEl.shadowRoot;
  if (!sr) return { mid: '', text: '', timeText: '' };
  const userInfo = sr.querySelector('bili-comment-user-info');
  const userNameEl = userInfo?.shadowRoot?.querySelector('#user-name');
  const mid =
    userNameEl?.getAttribute('data-user-profile-id') ||
    extractMidFromUrl(userNameEl?.querySelector('a')?.getAttribute('href') || '') ||
    '';

  let text = '';
  const richText = sr.querySelector('bili-rich-text');
  if (richText?.shadowRoot) {
    text = richText.shadowRoot.textContent || '';
  } else if (richText) {
    text = richText.textContent || '';
  }

  const actions = sr.querySelector('bili-comment-action-buttons-renderer');
  const pubdateEl = actions?.shadowRoot?.querySelector('#pubdate');
  const timeText = pubdateEl ? pubdateEl.textContent.trim() : '';

  return { mid, text, timeText };
}

export function initCommentsModule() {
  let scheduled = false;

  const homeIpObserver =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              const userInfo = entry.target;
              homeIpObserver.unobserve(userInfo);
              attachCommentHomeIp(userInfo);
            }
          },
          { rootMargin: '120px' }
        )
      : null;

  async function attachCommentHomeIp(userInfo) {
    const settings = getSettings();
    if (!settings.enableCommentHomeIp || !settings.accessKey) return;
    const sr = userInfo.shadowRoot;
    if (!sr) return;
    const userNameEl = sr.querySelector('#user-name');
    if (!userNameEl) return;
    const mid =
      userNameEl.getAttribute('data-user-profile-id') ||
      extractMidFromUrl(userNameEl.querySelector('a')?.getAttribute('href') || '');
    if (!mid) return;
    const res = await fetchHomeIp(mid);
    if (res.status === 'ok' && res.location) {
      ensureShadowStyle(sr);
      const badge = createIpBadge({
        kind: 'home',
        location: res.location,
        compact: true,
        tooltip: `评论者主页 IP（近期常用属地）：${res.location}`,
      });
      upsertBadge(userNameEl, HOME_SLOT, badge, { mode: 'after' });
    }
  }

  function processCommentRenderer(rendererEl) {
    const sr = rendererEl.shadowRoot;
    if (!sr) return;
    observeRoot(sr);

    const actions = sr.querySelector('bili-comment-action-buttons-renderer');
    if (actions && actions.shadowRoot) {
      observeRoot(actions.shadowRoot);
      const pubdate = actions.shadowRoot.querySelector('#pubdate');
      if (pubdate) {
        let loc = getLitDataLocation(rendererEl);
        if (!loc) {
          const litMeta = getLitDataMeta(rendererEl);
          const domMeta = extractRendererDomMeta(rendererEl);
          loc = passiveStore.lookupReplyLocation({
            rpid: litMeta.rpid || rendererEl.getAttribute('data-id') || '',
            mid: litMeta.mid || domMeta.mid,
            text: litMeta.text || domMeta.text,
            timeText: litMeta.timeText || domMeta.timeText,
          });
        }
        if (loc) {
          ensureShadowStyle(actions.shadowRoot);
          const badge = createIpBadge({
            kind: 'publish',
            location: loc,
            compact: true,
            tooltip: `评论发布 IP（发送该评论时的属地）：${loc}`,
          });
          upsertBadge(pubdate, PUB_SLOT, badge, { mode: 'after' });
        }
      }
    }

    const settings = getSettings();
    if (settings.enableCommentHomeIp && settings.accessKey) {
      const userInfo = sr.querySelector('bili-comment-user-info');
      if (userInfo && userInfo.shadowRoot) {
        observeRoot(userInfo.shadowRoot);
        if (!userInfo.dataset.biliIpObserved) {
          userInfo.dataset.biliIpObserved = '1';
          if (homeIpObserver) homeIpObserver.observe(userInfo);
          else attachCommentHomeIp(userInfo);
        }
      }
    }
  }

  function scanShadowTree(root) {
    if (!root) return;
    observeRoot(root);

    const hosts = root.querySelectorAll('bili-comments');
    for (const h of hosts) {
      if (h.shadowRoot) scanShadowTree(h.shadowRoot);
    }

    const threads = root.querySelectorAll('bili-comment-thread-renderer');
    for (const t of threads) {
      if (t.shadowRoot) scanShadowTree(t.shadowRoot);
    }

    const repliesBoxes = root.querySelectorAll('bili-comment-replies-renderer');
    for (const rb of repliesBoxes) {
      if (rb.shadowRoot) scanShadowTree(rb.shadowRoot);
    }

    const renderers = root.querySelectorAll('bili-comment-renderer, bili-comment-reply-renderer');
    for (const r of renderers) {
      processCommentRenderer(r);
    }

    // Legacy non-shadow comment fallback
    const legacyItems = root.querySelectorAll('.reply-item, .sub-reply-item');
    for (const item of legacyItems) {
      const rpid = item.getAttribute('data-id') || '';
      const timeEl = item.querySelector('.reply-time, .sub-reply-time');
      if (!timeEl) continue;
      const userLink = item.querySelector('.user-name, .sub-user-name');
      const mid =
        userLink?.getAttribute('data-user-id') ||
        extractMidFromUrl(userLink?.getAttribute('href') || '') ||
        '';
      const msgEl = item.querySelector('.reply-content, .sub-reply-content');
      const loc = passiveStore.lookupReplyLocation({
        rpid,
        mid,
        text: msgEl?.textContent || '',
        timeText: timeEl.textContent || '',
      });
      if (loc) {
        const badge = createIpBadge({
          kind: 'publish',
          location: loc,
          compact: true,
          tooltip: `评论发布 IP（发送该评论时的属地）：${loc}`,
        });
        upsertBadge(timeEl, PUB_SLOT, badge, { mode: 'after' });
      }
    }
  }

  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      if (!getSettings().enableComments) return;
      scanShadowTree(document);
    }, 120);
  }

  function observeRoot(root) {
    if (!root || observedRoots.has(root)) return;
    observedRoots.add(root);
    if (root instanceof ShadowRoot) {
      ensureShadowStyle(root);
    }
    const mo = new MutationObserver(() => {
      scheduleScan();
    });
    mo.observe(root, { childList: true, subtree: true });
  }

  // Listen to passive interceptor updates
  passiveStore.onUpdate((kind) => {
    if (kind === 'reply') scheduleScan();
  });

  function refresh() {
    if (!getSettings().enableComments) return;
    scanShadowTree(document);
  }

  return { refresh };
}
