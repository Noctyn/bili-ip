/**
 * Native Bilibili-aligned plain metadata styles for IP属地 display and Shadow DOM injection.
 */
import { gmAddStyle } from '../core/gm.js';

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

/* Hover Card dedicated [IP] chip row (fixed 22px height prevents layout bounce) */
.bili-ip-badge--card-row {
  display: flex;
  align-items: center;
  width: fit-content;
  max-width: 100%;
  height: 22px;
  line-height: 20px;
  box-sizing: border-box;
  margin: 8px 0 2px 0;
  padding: 0 8px 0 5px;
  border-radius: 5px;
  background: var(--graph_bg_thin, #f6f7f8);
  border: 1px solid var(--line_regular, #e3e5e7);
  font-size: 12px;
  font-weight: 400;
  color: var(--text3, #9499a0);
  transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
}

.bili-ip-card__icon {
  display: inline-block;
  flex-shrink: 0;
  margin-right: 5px;
  color: var(--text3, #9499a0);
  transition: color 0.15s ease;
}

.bili-ip-card__label {
  color: var(--text3, #9499a0);
  transition: color 0.15s ease;
}

.bili-ip-card__val {
  color: var(--text2, #61666d);
  font-weight: 500;
  transition: color 0.15s ease;
}

.bili-ip-card__val--muted {
  color: var(--text3, #9499a0);
  font-weight: 400;
}

.bili-ip-card__val--auth {
  color: var(--text2, #61666d);
  font-weight: 400;
}

.bili-ip-skeleton--card {
  width: 34px;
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

.bili-ip-badge--card-row.bili-ip-badge--auth {
  cursor: pointer;
  border-style: dashed;
}

.bili-ip-badge--card-row.bili-ip-badge--auth:hover {
  border-color: rgba(0, 174, 236, 0.55);
  background: rgba(0, 174, 236, 0.08);
  color: #00aeec;
}

.bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__icon,
.bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__label,
.bili-ip-badge--card-row.bili-ip-badge--auth:hover .bili-ip-card__val {
  color: #00aeec;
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

html.night-mode .bili-ip-badge--card-row,
html[data-theme="dark"] .bili-ip-badge--card-row,
html.bili_dark .bili-ip-badge--card-row,
:host([dark]) .bili-ip-badge--card-row {
  background: var(--graph_bg_thin, rgba(255, 255, 255, 0.06));
  border-color: var(--line_regular, rgba(255, 255, 255, 0.12));
}

html.night-mode .bili-ip-card__icon,
html[data-theme="dark"] .bili-ip-card__icon,
html.bili_dark .bili-ip-card__icon,
:host([dark]) .bili-ip-card__icon,
html.night-mode .bili-ip-card__label,
html[data-theme="dark"] .bili-ip-card__label,
html.bili_dark .bili-ip-card__label,
:host([dark]) .bili-ip-card__label,
html.night-mode .bili-ip-card__val--muted,
html[data-theme="dark"] .bili-ip-card__val--muted,
html.bili_dark .bili-ip-card__val--muted,
:host([dark]) .bili-ip-card__val--muted {
  color: var(--text3, #757a81);
}

html.night-mode .bili-ip-card__val,
html[data-theme="dark"] .bili-ip-card__val,
html.bili_dark .bili-ip-card__val,
:host([dark]) .bili-ip-card__val {
  color: var(--text2, #a2a7ae);
}

html.night-mode .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
html[data-theme="dark"] .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
html.bili_dark .bili-ip-badge--card-row.bili-ip-badge--auth:hover,
:host([dark]) .bili-ip-badge--card-row.bili-ip-badge--auth:hover {
  border-color: rgba(54, 185, 236, 0.55);
  background: rgba(54, 185, 236, 0.12);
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
const styledShadows = new WeakSet();

export function injectGlobalStyle() {
  if (globalInjected) return;
  globalInjected = true;
  gmAddStyle(BILI_IP_BADGE_CSS);
}

/**
 * Ensure badge CSS is injected inside an open ShadowRoot.
 * @param {ShadowRoot | null | undefined} shadowRoot
 */
export function ensureShadowStyle(shadowRoot) {
  if (!shadowRoot || styledShadows.has(shadowRoot)) return;
  styledShadows.add(shadowRoot);
  try {
    const style = document.createElement('style');
    style.setAttribute('data-bili-ip-style', '1');
    style.textContent = BILI_IP_BADGE_CSS;
    shadowRoot.appendChild(style);
  } catch {
    // ignore closed/read-only shadow roots
  }
}
