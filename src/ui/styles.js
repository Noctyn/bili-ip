/**
 * Native Bilibili-aligned plain metadata styles for IP属地 display and Shadow DOM injection.
 */
import { gmAddStyle, pageWindow } from '../core/gm.js';

export const BILI_IP_COMMENT_SHADOW_CSS = `
.bili-ip-badge {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  margin-left: 10px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--text3, #9499a0);
  font-size: 13px;
  font-weight: 400;
  line-height: 18px;
  letter-spacing: 0;
  vertical-align: baseline;
  white-space: nowrap;
  user-select: none;
  flex-shrink: 0;
}
:host([dark]) .bili-ip-badge {
  color: var(--text3, #757a81);
}
@media (prefers-color-scheme: dark) {
  .bili-ip-badge {
    color: var(--text3, #757a81);
  }
}
`;

export const BILI_IP_CARD_SHADOW_CSS = `
.bili-ip-badge {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--text3, #9499a0);
  font-size: 12px;
  font-weight: 400;
  line-height: 18px;
  white-space: nowrap;
  user-select: none;
  flex-shrink: 0;
}
.bili-ip-card-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  margin: 8px 0 4px 0;
  padding: 0;
  background: transparent;
  border: none;
  box-sizing: border-box;
}
.bili-ip-card-meta .bili-ip-badge--card-row {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  max-width: 100%;
  height: 18px;
  line-height: 18px;
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  background: transparent;
  border: none;
  border-radius: 0;
  font-size: 12px;
  font-weight: 400;
  color: var(--text2, #61666d);
  transition: color 0.15s ease;
}
.bili-ip-card-meta .bili-ip-card__icon {
  display: inline-block;
  flex-shrink: 0;
  margin: 0 6px 0 0;
  color: currentColor;
}
.bili-ip-card-meta .bili-ip-card__text {
  color: var(--text2, #61666d);
  line-height: 18px;
}
.bili-ip-card-meta .bili-ip-card__text--muted {
  color: var(--text3, #9499a0);
}
.bili-ip-card-meta .bili-ip-card__text--auth {
  color: var(--text2, #61666d);
}
.bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty {
  color: var(--text3, #9499a0);
}
.bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth {
  cursor: pointer;
}
.bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
.bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text {
  color: #00aeec;
}
.bili-ip-card-meta .bili-ip-card-uid {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  max-width: 100%;
  height: 18px;
  line-height: 18px;
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  background: transparent;
  border: none;
  font-size: 12px;
  font-weight: 400;
  color: var(--text3, #9499a0);
  cursor: pointer;
  user-select: text;
  white-space: nowrap;
  transition: color 0.15s ease;
}
.bili-ip-card-meta .bili-ip-card-uid:hover {
  color: #00aeec;
}
.bili-ip-card-meta .bili-ip-card-uid__text {
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}
.bili-ip-card-meta .bili-ip-card-uid__copied {
  margin-left: 6px;
  font-size: 11px;
  color: #00aeec;
}
.bili-ip-skeleton {
  display: inline-block;
  width: 38px;
  height: 11px;
  border-radius: 3px;
  vertical-align: middle;
  background: linear-gradient(
    90deg,
    rgba(148, 153, 160, 0.16) 25%,
    rgba(148, 153, 160, 0.32) 50%,
    rgba(148, 153, 160, 0.16) 75%
  );
  background-size: 200% 100%;
  animation: bili-ip-shimmer 1.2s ease-in-out infinite;
}
.bili-ip-skeleton--card {
  width: 38px;
  height: 10px;
}
@keyframes bili-ip-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
@media (prefers-reduced-motion: reduce) {
  .bili-ip-skeleton { animation: none; }
}
:host([dark]) .bili-ip-skeleton {
  background: linear-gradient(
    90deg,
    rgba(255, 255, 255, 0.08) 25%,
    rgba(255, 255, 255, 0.18) 50%,
    rgba(255, 255, 255, 0.08) 75%
  );
  background-size: 200% 100%;
}
:host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row,
:host([dark]) .bili-ip-card-meta .bili-ip-card__text {
  color: var(--text2, #a2a7ae);
}
:host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty,
:host([dark]) .bili-ip-card-meta .bili-ip-card__text--muted,
:host([dark]) .bili-ip-card-meta .bili-ip-card-uid {
  color: var(--text3, #757a81);
}
:host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
:host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text,
:host([dark]) .bili-ip-card-meta .bili-ip-card-uid:hover {
  color: #36b9ec;
}
`;

export const BILI_IP_BADGE_CSS = `
/* Default inline metadata (comments, sub-replies, dynamic/opus timestamps) */
.bili-ip-badge {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  margin-left: 10px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--text3, #9499a0);
  font-size: 13px;
  font-weight: 400;
  line-height: 18px;
  letter-spacing: 0;
  vertical-align: baseline;
  white-space: nowrap;
  user-select: none;
  flex-shrink: 0;
}

/* Video detail metadata bar (.video-info-detail-list / .pubdate-ip) */
.bili-ip-badge--video-meta {
  margin-left: 12px;
  font-size: 13px;
  line-height: 18px;
  color: var(--text3, #9499a0);
}

/* Auth prompt styling (compact inline) */
.bili-ip-badge--auth {
  cursor: pointer;
  color: var(--text3, #9499a0);
  transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
}

.bili-ip-badge--auth:hover {
  color: #00aeec;
}

/* Space header banner pill */
.bili-ip-badge--banner {
  background: rgba(0, 0, 0, 0.34);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  color: rgba(255, 255, 255, 0.90);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 4px;
  padding: 1px 7px;
  margin-left: 8px;
  font-size: 12px;
  line-height: 18px;
}

.bili-ip-badge--banner.bili-ip-badge--auth {
  background: rgba(0, 0, 0, 0.26);
  color: rgba(255, 255, 255, 0.85);
  border: 1px dashed rgba(255, 255, 255, 0.34);
}

.bili-ip-badge--banner.bili-ip-badge--auth:hover {
  background: rgba(0, 174, 236, 0.22);
  border-color: rgba(35, 173, 229, 0.72);
  color: #ffffff;
}

/* Hover Card Bilibili-App-aligned frameless [IP] + [UID] metadata rows (fixed height prevents layout bounce) */
.bili-ip-card-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  margin: 8px 0 4px 0;
  padding: 0;
  background: transparent;
  border: none;
  box-sizing: border-box;
}

.user-card-m-exp .info .bili-ip-card-meta {
  margin: 6px 0 6px 0;
}

.bili-ip-card-meta .bili-ip-badge--card-row {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  max-width: 100%;
  height: 18px;
  line-height: 18px;
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  background: transparent;
  border: none;
  border-radius: 0;
  font-size: 12px;
  font-weight: 400;
  color: var(--text2, #61666d);
  transition: color 0.15s ease;
}

.bili-ip-card-meta .bili-ip-card__icon {
  display: inline-block;
  flex-shrink: 0;
  margin: 0 6px 0 0;
  color: currentColor;
}

.bili-ip-card-meta .bili-ip-card__text {
  color: var(--text2, #61666d);
  line-height: 18px;
}

.bili-ip-card-meta .bili-ip-card__text--muted {
  color: var(--text3, #9499a0);
}

.bili-ip-card-meta .bili-ip-card__text--auth {
  color: var(--text2, #61666d);
}

.bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty {
  color: var(--text3, #9499a0);
}

.bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth {
  cursor: pointer;
}

.bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
.bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text {
  color: #00aeec;
}

.bili-ip-card-meta .bili-ip-card-uid {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  max-width: 100%;
  height: 18px;
  line-height: 18px;
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  background: transparent;
  border: none;
  font-size: 12px;
  font-weight: 400;
  color: var(--text3, #9499a0);
  cursor: pointer;
  user-select: text;
  white-space: nowrap;
  transition: color 0.15s ease;
}

.bili-ip-card-meta .bili-ip-card-uid:hover {
  color: #00aeec;
}

.bili-ip-card-meta .bili-ip-card-uid__text {
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}

.bili-ip-card-meta .bili-ip-card-uid__copied {
  margin-left: 6px;
  font-size: 11px;
  color: #00aeec;
}

.bili-ip-skeleton--card {
  width: 38px;
  height: 10px;
}

@keyframes bili-ip-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

.bili-ip-loading-label {
  color: var(--text3, #9499a0);
}

.bili-ip-skeleton {
  display: inline-block;
  width: 38px;
  height: 11px;
  border-radius: 3px;
  vertical-align: middle;
  background: linear-gradient(
    90deg,
    rgba(148, 153, 160, 0.16) 25%,
    rgba(148, 153, 160, 0.32) 50%,
    rgba(148, 153, 160, 0.16) 75%
  );
  background-size: 200% 100%;
  animation: bili-ip-shimmer 1.2s ease-in-out infinite;
}

.bili-ip-skeleton--inline {
  width: 28px;
  height: 11px;
}

@media (prefers-reduced-motion: reduce) {
  .bili-ip-skeleton {
    animation: none;
  }
}

/* Navbar self avatar hover popover inline coins-row item */
.bili-header .avatar-panel-popover .coins-item,
.avatar-panel-popover .coins-item {
  flex-wrap: wrap;
  row-gap: 4px;
}

.bili-header .avatar-panel-popover .bili-ip-badge--popover-row,
.avatar-panel-popover .bili-ip-badge--popover-row {
  display: inline-flex;
  align-items: center;
  margin: 0;
  padding: 0;
  background: transparent;
  border: none;
  font-size: 12px;
  line-height: 19.2px;
  font-weight: 400;
  white-space: nowrap;
}

.bili-header .avatar-panel-popover .bili-ip-popover__label,
.avatar-panel-popover .bili-ip-popover__label {
  display: inline-block;
  color: var(--text3, #9499a0);
  margin: 0 5px 0 0;
}

.bili-header .avatar-panel-popover .bili-ip-popover__val,
.avatar-panel-popover .bili-ip-popover__val {
  display: inline-block;
  color: var(--text1, #18191c);
  margin: 0;
}

.bili-header .avatar-panel-popover .bili-ip-badge--popover-row.bili-ip-badge--auth,
.avatar-panel-popover .bili-ip-badge--popover-row.bili-ip-badge--auth {
  cursor: pointer;
}

.bili-header .avatar-panel-popover .bili-ip-badge--popover-row.bili-ip-badge--auth:hover .bili-ip-popover__label,
.bili-header .avatar-panel-popover .bili-ip-badge--popover-row.bili-ip-badge--auth:hover .bili-ip-popover__val,
.avatar-panel-popover .bili-ip-badge--popover-row.bili-ip-badge--auth:hover .bili-ip-popover__label,
.avatar-panel-popover .bili-ip-badge--popover-row.bili-ip-badge--auth:hover .bili-ip-popover__val {
  color: #00aeec;
}

.bili-ip-space-header-slot {
  display: inline-flex;
  align-items: center;
  margin-left: 8px;
}

/* Dark theme support */
html.night-mode .bili-ip-badge:not(.bili-ip-badge--banner),
html[data-theme="dark"] .bili-ip-badge:not(.bili-ip-badge--banner),
html.bili_dark .bili-ip-badge:not(.bili-ip-badge--banner),
:host([dark]) .bili-ip-badge:not(.bili-ip-badge--banner) {
  color: var(--text3, #757a81);
}

html.night-mode .bili-header .avatar-panel-popover .bili-ip-popover__label,
html[data-theme="dark"] .bili-header .avatar-panel-popover .bili-ip-popover__label,
html.bili_dark .bili-header .avatar-panel-popover .bili-ip-popover__label,
:host([dark]) .bili-header .avatar-panel-popover .bili-ip-popover__label,
html.night-mode .avatar-panel-popover .bili-ip-popover__label,
html[data-theme="dark"] .avatar-panel-popover .bili-ip-popover__label,
html.bili_dark .avatar-panel-popover .bili-ip-popover__label,
:host([dark]) .avatar-panel-popover .bili-ip-popover__label {
  color: var(--text3, #757a81);
}

html.night-mode .bili-header .avatar-panel-popover .bili-ip-popover__val,
html[data-theme="dark"] .bili-header .avatar-panel-popover .bili-ip-popover__val,
html.bili_dark .bili-header .avatar-panel-popover .bili-ip-popover__val,
:host([dark]) .bili-header .avatar-panel-popover .bili-ip-popover__val,
html.night-mode .avatar-panel-popover .bili-ip-popover__val,
html[data-theme="dark"] .avatar-panel-popover .bili-ip-popover__val,
html.bili_dark .avatar-panel-popover .bili-ip-popover__val,
:host([dark]) .avatar-panel-popover .bili-ip-popover__val {
  color: var(--text1, #e7e9eb);
}

html.night-mode .bili-ip-skeleton,
html[data-theme="dark"] .bili-ip-skeleton,
html.bili_dark .bili-ip-skeleton,
:host([dark]) .bili-ip-skeleton {
  background: linear-gradient(
    90deg,
    rgba(255, 255, 255, 0.08) 25%,
    rgba(255, 255, 255, 0.18) 50%,
    rgba(255, 255, 255, 0.08) 75%
  );
  background-size: 200% 100%;
}

html.night-mode .bili-ip-card-meta .bili-ip-badge--card-row,
html[data-theme="dark"] .bili-ip-card-meta .bili-ip-badge--card-row,
html.bili_dark .bili-ip-card-meta .bili-ip-badge--card-row,
:host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row,
html.night-mode .bili-ip-card-meta .bili-ip-card__text,
html[data-theme="dark"] .bili-ip-card-meta .bili-ip-card__text,
html.bili_dark .bili-ip-card-meta .bili-ip-card__text,
:host([dark]) .bili-ip-card-meta .bili-ip-card__text {
  color: var(--text2, #a2a7ae);
}

html.night-mode .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty,
html[data-theme="dark"] .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty,
html.bili_dark .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty,
:host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--empty,
html.night-mode .bili-ip-card-meta .bili-ip-card__text--muted,
html[data-theme="dark"] .bili-ip-card-meta .bili-ip-card__text--muted,
html.bili_dark .bili-ip-card-meta .bili-ip-card__text--muted,
:host([dark]) .bili-ip-card-meta .bili-ip-card__text--muted,
html.night-mode .bili-ip-card-meta .bili-ip-card-uid,
html[data-theme="dark"] .bili-ip-card-meta .bili-ip-card-uid,
html.bili_dark .bili-ip-card-meta .bili-ip-card-uid,
:host([dark]) .bili-ip-card-meta .bili-ip-card-uid {
  color: var(--text3, #757a81);
}

html.night-mode .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
html[data-theme="dark"] .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
html.bili_dark .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
:host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
html.night-mode .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text,
html[data-theme="dark"] .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text,
html.bili_dark .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text,
:host([dark]) .bili-ip-card-meta .bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__text,
html.night-mode .bili-ip-card-meta .bili-ip-card-uid:hover,
html[data-theme="dark"] .bili-ip-card-meta .bili-ip-card-uid:hover,
html.bili_dark .bili-ip-card-meta .bili-ip-card-uid:hover,
:host([dark]) .bili-ip-card-meta .bili-ip-card-uid:hover {
  color: #36b9ec;
}

html.night-mode .bili-ip-badge--auth:not(.bili-ip-badge--banner):hover,
html[data-theme="dark"] .bili-ip-badge--auth:not(.bili-ip-badge--banner):hover,
html.bili_dark .bili-ip-badge--auth:not(.bili-ip-badge--banner):hover,
:host([dark]) .bili-ip-badge--auth:not(.bili-ip-badge--banner):hover {
  color: #36b9ec;
}

@media (prefers-color-scheme: dark) {
  .bili-ip-badge:not(.bili-ip-badge--banner) {
    color: var(--text3, #757a81);
  }
  .bili-header .avatar-panel-popover .bili-ip-popover__label,
  .avatar-panel-popover .bili-ip-popover__label {
    color: var(--text3, #757a81);
  }
  .bili-header .avatar-panel-popover .bili-ip-popover__val,
  .avatar-panel-popover .bili-ip-popover__val {
    color: var(--text1, #e7e9eb);
  }
  .bili-ip-badge--auth:not(.bili-ip-badge--banner):hover {
    color: #36b9ec;
  }
}
`;

let globalInjected = false;
const styledShadows = new WeakMap();
const sharedSheets = new Map();

function getShadowCssByVariant(variant) {
  if (variant === 'comment') return BILI_IP_COMMENT_SHADOW_CSS;
  if (variant === 'card') return BILI_IP_CARD_SHADOW_CSS;
  return BILI_IP_BADGE_CSS;
}

function getSharedStyleSheet(variant) {
  if (sharedSheets.has(variant)) return sharedSheets.get(variant);
  let sheet = null;
  try {
    const SheetCtor =
      (pageWindow && typeof pageWindow.CSSStyleSheet === 'function' && pageWindow.CSSStyleSheet) ||
      (typeof CSSStyleSheet === 'function' ? CSSStyleSheet : null);
    if (SheetCtor) {
      const s = new SheetCtor();
      if (typeof s.replaceSync === 'function') {
        s.replaceSync(getShadowCssByVariant(variant));
        sheet = s;
      }
    }
  } catch {
    sheet = null;
  }
  sharedSheets.set(variant, sheet);
  return sheet;
}

export function injectGlobalStyle() {
  if (globalInjected) return;
  globalInjected = true;
  gmAddStyle(BILI_IP_BADGE_CSS);
}

/**
 * Ensure badge CSS is injected inside an open ShadowRoot.
 * Prefers Constructable Stylesheets (`adoptedStyleSheets`) so hundreds of comment
 * ShadowRoots share a single parsed CSSStyleSheet instance with zero CSS duplication.
 * @param {ShadowRoot | null | undefined} shadowRoot
 * @param {'comment' | 'card' | 'full'} [variant]
 */
export function ensureShadowStyle(shadowRoot, variant = 'full') {
  if (!shadowRoot) return;
  const applied = styledShadows.get(shadowRoot);
  if (applied === variant || applied === 'full') return;
  styledShadows.set(shadowRoot, variant);

  try {
    if (Array.isArray(shadowRoot.adoptedStyleSheets)) {
      const sheet = getSharedStyleSheet(variant);
      if (sheet) {
        if (!shadowRoot.adoptedStyleSheets.includes(sheet)) {
          shadowRoot.adoptedStyleSheets = [...shadowRoot.adoptedStyleSheets, sheet];
        }
        return;
      }
    }
  } catch {
    // fallback to <style> injection when adoptedStyleSheets is restricted
  }

  try {
    const style = document.createElement('style');
    style.setAttribute('data-bili-ip-style', variant);
    style.textContent = getShadowCssByVariant(variant);
    shadowRoot.appendChild(style);
  } catch {
    // ignore closed/read-only shadow roots
  }
}
