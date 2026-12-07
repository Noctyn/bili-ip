/**
 * Safe DOM badge factory and idempotent upsert helper.
 * Uses document.createElement + textContent + static SVG paths (no innerHTML with untrusted text).
 */
import { isHostHydrating } from '../core/hydration.js';
import { ensureShadowStyle } from './styles.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createIconSvg(kind) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'bili-ip-badge__icon');

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('fill', 'currentColor');

  if (kind === 'home') {
    // House icon for Home IP (账号近期常用属地)
    path.setAttribute(
      'd',
      'M8 1.6L1.7 6.8a.6.6 0 0 0 .38 1.06H3.3v5.44c0 .44.36.8.8.8h2.5v-3.8c0-.33.27-.6.6-.6h1.6c.33 0 .6.27.6.6v3.8h2.5c.44 0 .8-.36.8-.8V7.86h1.22a.6.6 0 0 0 .38-1.06L8 1.6z'
    );
  } else if (kind === 'auth') {
    // Key icon for auth prompt
    path.setAttribute(
      'd',
      'M10.5 2a3.5 3.5 0 0 0-3.34 4.54L2.4 11.3a.6.6 0 0 0-.17.42V13.6c0 .33.27.6.6.6h1.88a.6.6 0 0 0 .6-.6v-.9h.9a.6.6 0 0 0 .6-.6v-.9h.75l1.4-1.4A3.5 3.5 0 1 0 10.5 2zm.75 2.25a1 1 0 1 1 0 2 1 1 0 0 1 0-2z'
    );
  } else {
    // Location pin icon for Publish IP (内容发布时的属地)
    path.setAttribute(
      'd',
      'M8 1.3a4.6 4.6 0 0 0-4.6 4.6c0 3.22 3.87 7.6 4.1 7.86a.67.67 0 0 0 1 0c.23-.26 4.1-4.64 4.1-7.86A4.6 4.6 0 0 0 8 1.3zm0 6.3a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4z'
    );
  }
  svg.appendChild(path);
  return svg;
}

/**
 * Create a styled IP badge element.
 * @param {{
 *   kind: 'home' | 'publish' | 'auth',
 *   location?: string,
 *   tooltip?: string,
 *   compact?: boolean,
 *   surface?: 'default' | 'banner' | 'card-row' | 'card-meta',
 *   onClick?: (e: MouseEvent) => void,
 * }} opts
 * @returns {HTMLSpanElement}
 */
export function createIpBadge({
  kind,
  location = '',
  tooltip = '',
  compact = false,
  surface = 'default',
  onClick,
}) {
  const el = document.createElement('span');
  const classes = ['bili-ip-badge', `bili-ip-badge--${kind}`];
  if (compact) classes.push('bili-ip-badge--compact');
  if (surface && surface !== 'default') classes.push(`bili-ip-badge--${surface}`);
  el.className = classes.join(' ');
  el.setAttribute('data-bili-ip-kind', kind);

  el.appendChild(createIconSvg(kind));

  const label = document.createElement('span');
  if (kind === 'home') {
    label.textContent = `主页IP · ${location}`;
    el.title = tooltip || `主页 IP（账号近期常用属地）：${location}`;
  } else if (kind === 'publish') {
    label.textContent = `发布IP · ${location}`;
    el.title = tooltip || `发布 IP（内容发布时的属地）：${location}`;
  } else {
    label.textContent = surface === 'card-row' ? '主页IP · 点击扫码授权' : '主页IP · 需授权';
    el.title = tooltip || '查看「主页 IP」需要授权 access_key，点击扫码或配置';
  }
  el.appendChild(label);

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
 * @param {Element} parent
 * @param {string} slotKey
 * @param {HTMLElement} badgeEl
 * @param {{ mode?: 'append' | 'after' | 'before', refEl?: Element | null, extraClass?: string }} [opts]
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

  const searchRoot =
    (opts.mode === 'after' || opts.mode === 'before') && parent.parentNode
      ? parent.parentNode
      : parent;
  const existing = searchRoot.querySelector(`[data-bili-ip-slot="${slotKey}"]`);
  if (existing) {
    if (
      existing.textContent === badgeEl.textContent &&
      existing.getAttribute('data-bili-ip-kind') === badgeEl.getAttribute('data-bili-ip-kind')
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
