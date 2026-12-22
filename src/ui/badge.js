/**
 * Native Bilibili-styled plain-text DOM badge factory and idempotent upsert helper.
 * Internally tracks `kind` (`'home' | 'publish' | 'auth'`) while rendering App-aligned `IP属地：<region>` text.
 */
import { isHostHydrating } from '../core/hydration.js';
import { ensureShadowStyle } from './styles.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createIpBoxIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'bili-ip-card__icon');
  svg.setAttribute('viewBox', '0 0 18 14');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '12.5');
  svg.setAttribute('aria-hidden', 'true');

  const rect = document.createElementNS(SVG_NS, 'rect');
  rect.setAttribute('x', '0.75');
  rect.setAttribute('y', '0.75');
  rect.setAttribute('width', '16.5');
  rect.setAttribute('height', '12.5');
  rect.setAttribute('rx', '2.6');
  rect.setAttribute('fill', 'none');
  rect.setAttribute('stroke', 'currentColor');
  rect.setAttribute('stroke-width', '1.2');

  const lineI = document.createElementNS(SVG_NS, 'path');
  lineI.setAttribute('d', 'M5.4 4.1V9.9');
  lineI.setAttribute('fill', 'none');
  lineI.setAttribute('stroke', 'currentColor');
  lineI.setAttribute('stroke-width', '1.35');
  lineI.setAttribute('stroke-linecap', 'round');

  const lineP = document.createElementNS(SVG_NS, 'path');
  lineP.setAttribute('d', 'M8.6 9.9V4.1H11.1C12.2 4.1 12.9 4.75 12.9 5.75C12.9 6.75 12.2 7.4 11.1 7.4H8.6');
  lineP.setAttribute('fill', 'none');
  lineP.setAttribute('stroke', 'currentColor');
  lineP.setAttribute('stroke-width', '1.35');
  lineP.setAttribute('stroke-linecap', 'round');
  lineP.setAttribute('stroke-linejoin', 'round');

  svg.append(rect, lineI, lineP);
  return svg;
}

function createUidBoxIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'bili-ip-card__icon');
  svg.setAttribute('viewBox', '0 0 18 14');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '12.5');
  svg.setAttribute('aria-hidden', 'true');

  const rect = document.createElementNS(SVG_NS, 'rect');
  rect.setAttribute('x', '0.75');
  rect.setAttribute('y', '0.75');
  rect.setAttribute('width', '16.5');
  rect.setAttribute('height', '12.5');
  rect.setAttribute('rx', '2.6');
  rect.setAttribute('fill', 'none');
  rect.setAttribute('stroke', 'currentColor');
  rect.setAttribute('stroke-width', '1.2');

  const pathU = document.createElementNS(SVG_NS, 'path');
  pathU.setAttribute('d', 'M3.3 4.5V7.7C3.3 8.8 3.95 9.5 4.9 9.5C5.85 9.5 6.5 8.8 6.5 7.7V4.5');
  pathU.setAttribute('fill', 'none');
  pathU.setAttribute('stroke', 'currentColor');
  pathU.setAttribute('stroke-width', '1.15');
  pathU.setAttribute('stroke-linecap', 'round');
  pathU.setAttribute('stroke-linejoin', 'round');

  const pathI = document.createElementNS(SVG_NS, 'path');
  pathI.setAttribute('d', 'M8.9 4.5V9.5');
  pathI.setAttribute('fill', 'none');
  pathI.setAttribute('stroke', 'currentColor');
  pathI.setAttribute('stroke-width', '1.15');
  pathI.setAttribute('stroke-linecap', 'round');

  const pathD = document.createElementNS(SVG_NS, 'path');
  pathD.setAttribute('d', 'M11.2 4.5V9.5H12.9C14.15 9.5 14.9 8.55 14.9 7.0C14.9 5.45 14.15 4.5 12.9 4.5H11.2Z');
  pathD.setAttribute('fill', 'none');
  pathD.setAttribute('stroke', 'currentColor');
  pathD.setAttribute('stroke-width', '1.15');
  pathD.setAttribute('stroke-linecap', 'round');
  pathD.setAttribute('stroke-linejoin', 'round');

  svg.append(rect, pathU, pathI, pathD);
  return svg;
}

/**
 * Create a native-looking IP location element (`IP属地：XX`), or unified hover-card
 * metadata container with frameless `[IP]` and `[UID]` rows (`surface === 'card-row'`).
 * @param {{
 *   kind: 'home' | 'publish' | 'auth' | 'loading' | 'empty',
 *   location?: string,
 *   mid?: string,
 *   tooltip?: string,
 *   surface?: 'inline' | 'video-meta' | 'banner' | 'card-row' | 'popover-row',
 *   onClick?: (e: MouseEvent) => void,
 * }} opts
 * @returns {HTMLElement}
 */
export function createIpBadge({
  kind,
  location = '',
  mid = '',
  tooltip = '',
  surface = 'inline',
  onClick,
}) {
  if (surface === 'card-row') {
    const wrap = document.createElement('div');
    wrap.className = 'bili-ip-card-meta';
    wrap.setAttribute('data-bili-ip-state', `${kind}|${location}|${mid}`);

    const ipRow = document.createElement('span');
    ipRow.className = `bili-ip-badge bili-ip-badge--${kind} bili-ip-badge--card-row`;
    ipRow.setAttribute('data-bili-ip-kind', kind);
    ipRow.appendChild(createIpBoxIcon());

    const textEl = document.createElement('span');
    textEl.className = 'bili-ip-card__text';

    if (kind === 'loading') {
      textEl.textContent = 'IP属地：';
      const skel = document.createElement('span');
      skel.className = 'bili-ip-skeleton bili-ip-skeleton--card';
      skel.setAttribute('aria-hidden', 'true');
      ipRow.append(textEl, skel);
      ipRow.title = tooltip || '正在加载 IP 属地...';
    } else if (kind === 'home' || kind === 'publish') {
      textEl.textContent = `IP属地：${location}`;
      ipRow.appendChild(textEl);
      ipRow.title = tooltip || `IP属地：${location}`;
    } else if (kind === 'empty') {
      textEl.classList.add('bili-ip-card__text--muted');
      textEl.textContent = 'IP属地：未知';
      ipRow.appendChild(textEl);
      ipRow.title = tooltip || 'IP属地：未知';
    } else {
      textEl.classList.add('bili-ip-card__text--auth');
      textEl.textContent = 'IP属地：点击扫码授权';
      ipRow.appendChild(textEl);
      ipRow.title = tooltip || '查看 IP 属地需要扫码授权 access_key，点击配置';
    }

    if (typeof onClick === 'function') {
      ipRow.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick(e);
      });
    }

    wrap.appendChild(ipRow);

    if (mid) {
      const uidRow = document.createElement('span');
      uidRow.className = 'bili-ip-card-uid';
      uidRow.setAttribute('data-bili-ip-uid', String(mid));
      uidRow.title = '点击复制 UID';
      uidRow.appendChild(createUidBoxIcon());
      const uidText = document.createElement('span');
      uidText.className = 'bili-ip-card-uid__text';
      uidText.textContent = String(mid);
      uidRow.appendChild(uidText);

      let copiedTimer = null;
      uidRow.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(String(mid)).catch(() => {});
        }
        let copied = uidRow.querySelector('.bili-ip-card-uid__copied');
        if (!copied) {
          copied = document.createElement('span');
          copied.className = 'bili-ip-card-uid__copied';
          copied.textContent = '已复制';
          uidRow.appendChild(copied);
        }
        if (copiedTimer !== null) clearTimeout(copiedTimer);
        copiedTimer = setTimeout(() => {
          copiedTimer = null;
          copied?.remove();
        }, 1200);
      });

      wrap.appendChild(uidRow);
    }

    return wrap;
  }

  const el = document.createElement('span');
  const classes = ['bili-ip-badge', `bili-ip-badge--${kind}`];
  if (surface && surface !== 'inline') {
    classes.push(`bili-ip-badge--${surface}`);
  }
  el.className = classes.join(' ');
  el.setAttribute('data-bili-ip-kind', kind);

  if (surface === 'popover-row') {
    const lbl = document.createElement('span');
    lbl.className = 'bili-ip-popover__label';
    lbl.textContent = 'IP属地:';
    el.appendChild(lbl);
    if (kind === 'loading') {
      const skel = document.createElement('span');
      skel.className = 'bili-ip-skeleton bili-ip-skeleton--inline';
      skel.setAttribute('aria-hidden', 'true');
      el.appendChild(skel);
      el.title = tooltip || '正在加载 IP 属地...';
    } else {
      const val = document.createElement('span');
      val.className = 'bili-ip-popover__val';
      if (kind === 'home' || kind === 'publish') {
        val.textContent = location;
        el.title = tooltip || `IP属地：${location}`;
      } else if (kind === 'empty') {
        val.textContent = '未知';
        el.title = tooltip || 'IP属地：未知';
      } else {
        val.textContent = '需授权';
        el.title = tooltip || '查看 IP 属地需要扫码授权 access_key，点击配置';
      }
      el.appendChild(val);
    }
  } else if (kind === 'loading') {
    const lbl = document.createElement('span');
    lbl.className = 'bili-ip-loading-label';
    lbl.textContent = 'IP属地：';
    const skel = document.createElement('span');
    skel.className = 'bili-ip-skeleton';
    skel.setAttribute('aria-hidden', 'true');
    el.append(lbl, skel);
    el.title = tooltip || '正在加载 IP 属地...';
  } else if (kind === 'empty') {
    el.textContent = 'IP属地：未知';
    el.title = tooltip || 'IP属地：未知';
  } else if (kind === 'home' || kind === 'publish') {
    el.textContent = `IP属地：${location}`;
    el.title = tooltip || `IP属地：${location}`;
  } else {
    el.textContent = surface === 'card-row' ? 'IP属地：点击扫码授权' : 'IP属地 · 需授权';
    el.title = tooltip || '查看 IP 属地需要扫码授权 access_key，点击配置';
  }

  if (typeof onClick === 'function') {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick(e);
    });
  }

  return el;
}

const typoBatchCache = new Map();
let typoCacheClearScheduled = false;

function readInlineTypography(slotKey, refEl) {
  if (!refEl || typeof getComputedStyle !== 'function') return null;
  const cacheKey = `${slotKey}|${refEl.tagName || ''}|${refEl.id || ''}|${refEl.className || ''}`;
  if (typoBatchCache.has(cacheKey)) {
    return typoBatchCache.get(cacheKey);
  }
  let res = null;
  try {
    const cs = getComputedStyle(refEl);
    res = {
      fontSize: cs.fontSize || '',
      lineHeight: cs.lineHeight && cs.lineHeight !== 'normal' ? cs.lineHeight : '',
    };
  } catch {
    res = null;
  }
  typoBatchCache.set(cacheKey, res);
  if (!typoCacheClearScheduled) {
    typoCacheClearScheduled = true;
    const clear = () => {
      typoCacheClearScheduled = false;
      typoBatchCache.clear();
    };
    if (typeof queueMicrotask === 'function') queueMicrotask(clear);
    else Promise.resolve().then(clear);
  }
  return res;
}

/**
 * Fast check whether a badge slot already displays the expected kind and text,
 * avoiding element creation and style reads on unchanged items.
 * @param {Element} parent
 * @param {string} slotKey
 * @param {string} expectedKind
 * @param {string} expectedText
 * @param {{ mode?: 'append' | 'after' | 'before' }} [opts]
 * @returns {boolean}
 */
export function isBadgeCurrent(parent, slotKey, expectedKind, expectedText, opts = {}) {
  if (!parent || !parent.isConnected) return false;
  const searchRoot =
    (opts.mode === 'after' || opts.mode === 'before') && parent.parentNode
      ? parent.parentNode
      : parent;
  const existing = searchRoot.querySelector(`[data-bili-ip-slot="${slotKey}"]`);
  if (!existing) return false;
  return (
    existing.getAttribute('data-bili-ip-kind') === expectedKind &&
    existing.textContent === expectedText
  );
}

/**
 * Insert or update a badge inside `parent` without creating duplicates.
 * Refuses to mutate DOM while `parent` (or its SSR root `#app`) is hydrating.
 * @param {Element} parent
 * @param {string} slotKey
 * @param {HTMLElement} badgeEl
 * @param {{ mode?: 'append' | 'after' | 'before', refEl?: Element | null, extraClass?: string, shadowVariant?: 'comment' | 'card' | 'full' }} [opts]
 * @returns {boolean}
 */
export function upsertBadge(parent, slotKey, badgeEl, opts = {}) {
  if (!parent || !parent.isConnected) return false;
  if (isHostHydrating(parent)) return false;

  const searchRoot =
    (opts.mode === 'after' || opts.mode === 'before') && parent.parentNode
      ? parent.parentNode
      : parent;
  const existing = searchRoot.querySelector(`[data-bili-ip-slot="${slotKey}"]`);
  if (existing) {
    if (existing.hasAttribute('data-bili-ip-state') || badgeEl.hasAttribute('data-bili-ip-state')) {
      if (existing.getAttribute('data-bili-ip-state') === badgeEl.getAttribute('data-bili-ip-state')) {
        return true;
      }
    } else if (
      existing.textContent === badgeEl.textContent &&
      existing.getAttribute('data-bili-ip-kind') === badgeEl.getAttribute('data-bili-ip-kind')
    ) {
      return true;
    }
  }

  const root = parent.getRootNode && parent.getRootNode();
  if (root && root instanceof ShadowRoot) {
    ensureShadowStyle(root, opts.shadowVariant || 'full');
  }

  badgeEl.setAttribute('data-bili-ip-slot', slotKey);
  if (opts.extraClass) {
    badgeEl.classList.add(opts.extraClass);
  }

  if (
    opts.mode === 'after' &&
    !badgeEl.classList.contains('bili-ip-badge--banner') &&
    !badgeEl.classList.contains('bili-ip-badge--card-row') &&
    !badgeEl.classList.contains('bili-ip-badge--popover-row')
  ) {
    const typo = readInlineTypography(slotKey, opts.refEl || parent);
    if (typo) {
      if (typo.fontSize) badgeEl.style.fontSize = typo.fontSize;
      if (typo.lineHeight) badgeEl.style.lineHeight = typo.lineHeight;
    }
  }

  if (existing) {
    existing.replaceWith(badgeEl);
    return true;
  }

  if (opts.mode === 'after') {
    const ref = opts.refEl || parent;
    if (ref.parentNode) {
      ref.parentNode.insertBefore(badgeEl, ref.nextSibling);
      return true;
    }
    return false;
  } else if (opts.mode === 'before') {
    const ref = opts.refEl || parent;
    if (ref.parentNode) {
      ref.parentNode.insertBefore(badgeEl, ref);
      return true;
    }
    return false;
  } else {
    parent.appendChild(badgeEl);
    return true;
  }
}

export function removeBadge(container, slotKey) {
  if (!container || isHostHydrating(container)) return;
  const existing = container.querySelector(`[data-bili-ip-slot="${slotKey}"]`);
  if (existing) existing.remove();
}
