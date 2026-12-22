/**
 * Comments module covering all 3 Bilibili web comment engines:
 * 1. Lit Web Components (`bili-comments` / `bili-comment-action-buttons-renderer` Shadow DOM hook + scanner)
 *    — Video, List, Bangumi, Cheese, Topic, Festival, Manga, Live, Space Dynamic, Dynamic/Opus
 * 2. Legacy `bbComment` (`window.bbComment` `_createListCon` / `_createSubReplyItem` hook)
 *    — Blackboard activity/topic pages, Blackroom ban pages, legacy dynamic detail
 * 3. Vue 3 comment lists (`.reply-list` -> `.reply-item` / `.sub-reply-item` / `.list-item`)
 *    — Newer Blackboard activity pages (via Vue props + passiveStore fallback)
 */
import { getSettings, pageWindow } from '../core/gm.js';
import { passiveStore } from '../core/interceptor.js';
import { extractMidFromUrl, normalizeLocation } from '../core/location.js';
import { createIpBadge, isBadgeCurrent, removeBadge, upsertBadge } from '../ui/badge.js';
import { ensureShadowStyle } from '../ui/styles.js';

const observedRoots = new WeakSet();
const patchedLitPrototypes = new WeakSet();
const patchedBbConstructors = new WeakSet();
const PUB_SLOT = 'comment-pub-ip';

let commentHooksInstalled = false;
let commentHooksActive = true;
let litPrototypePatched = false;
let hasPendingLitFallback = false;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Inject our unified IP badge HTML into a legacy `bbComment` rendered string
 * (supports both standard `<span class="reply-time">` and variation `<span class="time">`).
 * @param {string} html
 * @param {unknown} rawLocation
 * @returns {string}
 */
export function injectBbCommentLocationHtml(html, rawLocation) {
  if (typeof html !== 'string' || !html) return html;
  if (html.includes(`data-bili-ip-slot="${PUB_SLOT}"`)) return html;
  const loc = normalizeLocation(rawLocation);
  if (!loc) return html;

  const safeLoc = escapeHtml(loc);
  const badgeHtml = `<span class="bili-ip-badge bili-ip-badge--publish" data-bili-ip-kind="publish" data-bili-ip-slot="${PUB_SLOT}" title="IP属地：${safeLoc}">IP属地：${safeLoc}</span>`;

  if (/<span class="reply-time">[\s\S]*?<\/span>/.test(html)) {
    return html.replace(/(<span class="reply-time">[\s\S]*?<\/span>)/, `$1${badgeHtml}`);
  }
  if (/<span class="time">[\s\S]*?<\/span>/.test(html)) {
    return html.replace(/(<span class="time">[\s\S]*?<\/span>)/, `$1${badgeHtml}`);
  }
  return html;
}

function getLitDataLocation(el) {
  const candidates = [el?.data, el?.__data, el?._data];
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

function getVueReplyLocation(itemEl) {
  try {
    const nodes = [itemEl, itemEl?.wrappedJSObject];
    for (const node of nodes) {
      if (!node || typeof node !== 'object') continue;
      const vueEntries = Array.isArray(node.__vue__)
        ? node.__vue__
        : node.__vue__
          ? [node.__vue__]
          : [];
      for (const v of vueEntries) {
        const props = v?.vnode?.props || v?.$props || v?.props;
        const loc = normalizeLocation(
          props?.subReply?.reply_control?.location || props?.reply?.reply_control?.location
        );
        if (loc) return loc;
      }
      const pc = node.__vueParentComponent;
      if (pc?.props) {
        const loc = normalizeLocation(
          pc.props.subReply?.reply_control?.location || pc.props.reply?.reply_control?.location
        );
        if (loc) return loc;
      }
    }
  } catch {
    // ignore cross-realm Vue access errors
  }
  return '';
}

function updateLitActionButtons(actionsEl) {
  const sr = actionsEl?.shadowRoot;
  if (!sr) return;
  const pubdate = sr.querySelector('#pubdate');
  if (!pubdate) return;

  if (!commentHooksActive || !getSettings().enableComments) {
    removeBadge(sr, PUB_SLOT);
    return;
  }

  let loc = getLitDataLocation(actionsEl);
  if (!loc) {
    const litMeta = getLitDataMeta(actionsEl);
    if (litMeta.rpid || litMeta.mid) {
      loc = passiveStore.lookupReplyLocation(litMeta);
    }
  }
  if (!loc) {
    hasPendingLitFallback = true;
    return;
  }

  const label = `IP属地：${loc}`;
  if (isBadgeCurrent(pubdate, PUB_SLOT, 'publish', label, { mode: 'after' })) {
    return;
  }
  ensureShadowStyle(sr, 'comment');
  const badge = createIpBadge({
    kind: 'publish',
    location: loc,
    surface: 'inline',
    tooltip: label,
  });
  const ok = upsertBadge(pubdate, PUB_SLOT, badge, { mode: 'after', shadowVariant: 'comment' });
  if (!ok) {
    hasPendingLitFallback = true;
  }
}

function patchLitActionButtonsClass(ctor) {
  const proto = ctor?.prototype;
  if (!proto || typeof proto.update !== 'function' || patchedLitPrototypes.has(proto)) {
    return ctor;
  }
  patchedLitPrototypes.add(proto);
  litPrototypePatched = true;
  const origUpdate = proto.update;
  proto.update = function patchedUpdate(...args) {
    const res = origUpdate.apply(this, args);
    try {
      updateLitActionButtons(this);
    } catch {
      // keep host comment component resilient
    }
    return res;
  };
  return ctor;
}

function patchBbCommentClass(bbCommentCtor) {
  const proto = bbCommentCtor?.prototype;
  if (!proto || patchedBbConstructors.has(bbCommentCtor)) return;
  patchedBbConstructors.add(bbCommentCtor);

  for (const method of ['_createListCon', '_createSubReplyItem']) {
    const orig = proto[method];
    if (typeof orig !== 'function') continue;
    proto[method] = function patchedCreateReply(item, ...rest) {
      const html = orig.call(this, item, ...rest);
      if (!commentHooksActive || !getSettings().enableComments) {
        return html;
      }
      try {
        return injectBbCommentLocationHtml(html, item?.reply_control?.location);
      } catch {
        return html;
      }
    };
  }
}

export function setCommentHooksActive(flag) {
  commentHooksActive = Boolean(flag);
}

export function installCommentHooks() {
  if (commentHooksInstalled || !pageWindow) return;
  commentHooksInstalled = true;

  // 1. Hook Lit `bili-comment-action-buttons-renderer`
  try {
    const ce = pageWindow.customElements;
    if (ce && typeof ce.define === 'function') {
      const existing = typeof ce.get === 'function' ? ce.get('bili-comment-action-buttons-renderer') : null;
      if (existing) {
        patchLitActionButtonsClass(existing);
      } else {
        const origDefine = ce.define.bind(ce);
        ce.define = function patchedDefine(name, ctor, options) {
          if (name === 'bili-comment-action-buttons-renderer' && typeof ctor === 'function') {
            try {
              patchLitActionButtonsClass(ctor);
            } catch {
              // fallback to unpatched ctor
            }
          }
          return origDefine(name, ctor, options);
        };
      }
    }
  } catch {
    // ignore environments with non-configurable customElements
  }

  // 2. Hook legacy `window.bbComment`
  try {
    if (pageWindow.bbComment) {
      patchBbCommentClass(pageWindow.bbComment);
    } else {
      let currentBbComment;
      Object.defineProperty(pageWindow, 'bbComment', {
        configurable: true,
        get() {
          return currentBbComment;
        },
        set(val) {
          currentBbComment = val;
          if (val) {
            try {
              patchBbCommentClass(val);
            } catch {
              // ignore patch error
            }
          }
        },
      });
    }
  } catch {
    // ignore non-configurable window.bbComment
  }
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
  let pendingForceScan = false;

  function processCommentRenderer(rendererEl, enabled) {
    const sr = rendererEl.shadowRoot;
    if (!sr) return;
    if (!litPrototypePatched) {
      observeRoot(sr);
    }

    const actions = sr.querySelector('bili-comment-action-buttons-renderer');
    if (actions && actions.shadowRoot) {
      if (!litPrototypePatched) {
        observeRoot(actions.shadowRoot);
      }
      const pubdate = actions.shadowRoot.querySelector('#pubdate');
      if (!pubdate) return;
      if (!enabled) {
        removeBadge(actions.shadowRoot, PUB_SLOT);
        return;
      }
      let loc = getLitDataLocation(actions) || getLitDataLocation(rendererEl);
      if (!loc) {
        const litMeta = getLitDataMeta(actions).rpid
          ? getLitDataMeta(actions)
          : getLitDataMeta(rendererEl);
        const domMeta = extractRendererDomMeta(rendererEl);
        loc = passiveStore.lookupReplyLocation({
          rpid: litMeta.rpid || rendererEl.getAttribute('data-id') || '',
          mid: litMeta.mid || domMeta.mid,
          text: litMeta.text || domMeta.text,
          timeText: litMeta.timeText || domMeta.timeText,
        });
      }
      if (loc) {
        const label = `IP属地：${loc}`;
        if (isBadgeCurrent(pubdate, PUB_SLOT, 'publish', label, { mode: 'after' })) {
          return;
        }
        ensureShadowStyle(actions.shadowRoot, 'comment');
        const badge = createIpBadge({
          kind: 'publish',
          location: loc,
          surface: 'inline',
          tooltip: label,
        });
        upsertBadge(pubdate, PUB_SLOT, badge, { mode: 'after', shadowVariant: 'comment' });
      }
    }
  }

  function scanLegacyItems(root, enabled) {
    const legacyItems = root.querySelectorAll('.reply-item, .sub-reply-item, .list-item');
    for (const item of legacyItems) {
      const timeEl = item.querySelector(
        '.reply-time, .sub-reply-time, .info > .time, .reply-info > .time, .sub-reply-info > .time'
      );
      if (!timeEl) continue;
      if (!enabled) {
        removeBadge(item, PUB_SLOT);
        continue;
      }
      let loc = getVueReplyLocation(item);
      if (!loc) {
        const rpid = item.getAttribute('data-id') || '';
        const userLink = item.querySelector('.user-name, .sub-user-name, .user .name');
        const mid =
          userLink?.getAttribute('data-user-id') ||
          userLink?.getAttribute('data-usercard-mid') ||
          extractMidFromUrl(userLink?.getAttribute('href') || '') ||
          '';
        const msgEl = item.querySelector('.reply-content, .sub-reply-content, .text, .text-con');
        loc = passiveStore.lookupReplyLocation({
          rpid,
          mid,
          text: msgEl?.textContent || '',
          timeText: timeEl.textContent || '',
        });
      }
      if (loc) {
        const label = `IP属地：${loc}`;
        if (isBadgeCurrent(timeEl, PUB_SLOT, 'publish', label, { mode: 'after' })) {
          continue;
        }
        const badge = createIpBadge({
          kind: 'publish',
          location: loc,
          surface: 'inline',
          tooltip: label,
        });
        upsertBadge(timeEl, PUB_SLOT, badge, { mode: 'after' });
      }
    }
  }

  function scanShadowTree(root, enabled) {
    if (!root) return;
    if (!litPrototypePatched) {
      observeRoot(root);
    }

    const hosts = root.querySelectorAll('bili-comments');
    for (const h of hosts) {
      if (h.shadowRoot) scanShadowTree(h.shadowRoot, enabled);
    }

    const threads = root.querySelectorAll('bili-comment-thread-renderer');
    for (const t of threads) {
      if (t.shadowRoot) scanShadowTree(t.shadowRoot, enabled);
    }

    const repliesBoxes = root.querySelectorAll('bili-comment-replies-renderer');
    for (const rb of repliesBoxes) {
      if (rb.shadowRoot) scanShadowTree(rb.shadowRoot, enabled);
    }

    const renderers = root.querySelectorAll('bili-comment-renderer, bili-comment-reply-renderer');
    for (const r of renderers) {
      processCommentRenderer(r, enabled);
    }

    scanLegacyItems(root, enabled);
  }

  function scheduleScan(force = false) {
    if (force) pendingForceScan = true;
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      const useForce = pendingForceScan;
      pendingForceScan = false;
      refresh({ force: useForce });
    }, 120);
  }

  function observeRoot(root) {
    if (!root || observedRoots.has(root)) return;
    observedRoots.add(root);
    const mo = new MutationObserver(() => {
      scheduleScan(false);
    });
    mo.observe(root, { childList: true, subtree: true });
  }

  passiveStore.onUpdate((kind) => {
    if (kind === 'reply') {
      if (!litPrototypePatched || hasPendingLitFallback || document.querySelector('.reply-item, .sub-reply-item, .list-item')) {
        scheduleScan(hasPendingLitFallback);
      }
    }
  });

  function refresh({ force = false } = {}) {
    const enabled = !!getSettings().enableComments;
    if (force || !litPrototypePatched || hasPendingLitFallback) {
      hasPendingLitFallback = false;
      scanShadowTree(document, enabled);
      return;
    }
    // When Lit custom element hook is active, routine mutations only need to handle
    // non-Shadow legacy/Vue 3 comment lists (e.g. blackboard activity pages).
    scanLegacyItems(document, enabled);
  }

  return { refresh };
}
