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
  rect.setAttribute('stroke-width', '1.25');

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

/**
 * Create a native-looking IP location element (`IP属地：XX`).
 * @param {{
 *   kind: 'home' | 'publish' | 'auth' | 'loading' | 'empty',
 *   location?: string,
 *   tooltip?: string,
 *   surface?: 'inline' | 'video-meta' | 'banner' | 'card-row' | 'popover-row',
 *   onClick?: (e: MouseEvent) => void,
 * }} opts
 * @returns {HTMLSpanElement}
 */
export function createIpBadge({
  kind,
  location = '',
  tooltip = '',
  surface = 'inline',
  onClick,
}) {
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
  } else if (surface === 'card-row') {
    el.appendChild(createIpBoxIcon());
    const lbl = document.createElement('span');
    lbl.className = 'bili-ip-card__label';
    lbl.textContent = 'IP属地：';
    el.appendChild(lbl);

    if (kind === 'loading') {
      const skel = document.createElement('span');
      skel.className = 'bili-ip-skeleton bili-ip-skeleton--card';
      skel.setAttribute('aria-hidden', 'true');
      el.appendChild(skel);
      el.title = tooltip || '正在加载 IP 属地...';
    } else if (kind === 'home' || kind === 'publish') {
      const val = document.createElement('span');
      val.className = 'bili-ip-card__val';
      val.textContent = location;
      el.appendChild(val);
      el.title = tooltip || `IP属地：${location}`;
    } else if (kind === 'empty') {
      const val = document.createElement('span');
      val.className = 'bili-ip-card__val bili-ip-card__val--muted';
      val.textContent = '未知';
      el.appendChild(val);
      el.title = tooltip || 'IP属地：未知';
    } else {
      const val = document.createElement('span');
      val.className = 'bili-ip-card__val bili-ip-card__val--auth';
      val.textContent = '点击扫码授权';
      el.appendChild(val);
      el.title = tooltip || '查看 IP 属地需要扫码授权 access_key，点击配置';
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

/**
 * Insert or update a badge inside `parent` without creating duplicates.
 * Refuses to mutate DOM while `parent` (or its SSR root `#app`) is hydrating.
 * @param {Element} parent
 * @param {string} slotKey
 * @param {HTMLElement} badgeEl
 * @param {{ mode?: 'append' | 'after' | 'before', refEl?: Element | null, extraClass?: string }} [opts]
 * @returns {boolean}
 */
export function upsertBadge(parent, slotKey, badgeEl, opts = {}) {
  if (!parent || !parent.isConnected) return false;
  if (isHostHydrating(parent)) return false;
  const root = parent.getRootNode && parent.getRootNode();
  if (root && root instanceof ShadowRoot) {
    ensureShadowStyle(root);
  }

  badgeEl.setAttribute('data-bili-ip-slot', slotKey);
  if (opts.extraClass) {
    badgeEl.classList.add(opts.extraClass);
  }

  if (
    opts.mode === 'after' &&
    !badgeEl.classList.contains('bili-ip-badge--banner') &&
    !badgeEl.classList.contains('bili-ip-badge--card-row') &&
    !badgeEl.classList.contains('bili-ip-badge--popover-row') &&
    typeof getComputedStyle === 'function'
  ) {
    try {
      const cs = getComputedStyle(opts.refEl || parent);
      if (cs.fontSize) badgeEl.style.fontSize = cs.fontSize;
      if (cs.lineHeight && cs.lineHeight !== 'normal') {
        badgeEl.style.lineHeight = cs.lineHeight;
      }
    } catch {
      // ignore style lookup errors
    }
  }

  const searchRoot =
    (opts.mode === 'after' || opts.mode === 'before') && parent.parentNode
      ? parent.parentNode
      : parent;
  const existing = searchRoot.querySelector(`[data-bili-ip-slot="${slotKey}"]`);
  if (existing) {
    if (
      existing.textContent === badgeEl.textContent &&
      existing.getAttribute('data-bili-ip-kind') === badgeEl.getAttribute('data-bili-ip-kind') &&
      existing.style.fontSize === badgeEl.style.fontSize &&
      existing.style.lineHeight === badgeEl.style.lineHeight
    ) {
      return true;
    }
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
