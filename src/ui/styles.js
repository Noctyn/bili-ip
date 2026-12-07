/**
 * Native Bilibili-inspired UI styles for Home IP vs Publish IP badges and Shadow DOM injection.
 */
import { gmAddStyle } from '../core/gm.js';

export const BILI_IP_BADGE_CSS = `
.bili-ip-badge {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  width: fit-content;
  gap: 4px;
  padding: 0 6px;
  margin-left: 6px;
  border-radius: 4px;
  font-size: 11.5px;
  font-weight: 400;
  line-height: 17px;
  letter-spacing: 0;
  vertical-align: middle;
  white-space: nowrap;
  user-select: none;
  flex-shrink: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.bili-ip-badge__icon {
  width: 11px;
  height: 11px;
  flex-shrink: 0;
  display: inline-block;
}

/* 1. Home IP (账号近期常用属地) - subtle Bilibili blue micro-tag */
.bili-ip-badge--home {
  color: #008ac5;
  background-color: rgba(0, 174, 236, 0.09);
  border: 1px solid rgba(0, 174, 236, 0.18);
  font-weight: 500;
}

.bili-ip-badge--home .bili-ip-badge__icon {
  color: #00aeec;
}

/* 2. Publish IP (内容发布时的属地) - native borderless inline metadata */
.bili-ip-badge--publish {
  color: var(--text3, #9499a0);
  background-color: transparent;
  border: none;
  padding: 0 3px;
  font-size: 12px;
  line-height: 18px;
}

.bili-ip-badge--publish .bili-ip-badge__icon {
  color: #e08938;
}

.bili-ip-badge--publish:hover {
  background-color: rgba(148, 153, 160, 0.10);
  color: var(--text2, #61666d);
}

/* 3. Auth prompt - subtle ghost chip */
.bili-ip-badge--auth {
  color: var(--text3, #9499a0);
  background-color: transparent;
  border: 1px dashed rgba(148, 153, 160, 0.36);
  cursor: pointer;
}

.bili-ip-badge--auth:hover {
  color: #00aeec;
  border-color: rgba(0, 174, 236, 0.55);
  background-color: rgba(0, 174, 236, 0.08);
}

/* Surface: Space Banner frosted glass pill */
.bili-ip-badge--banner.bili-ip-badge--home {
  background: rgba(0, 0, 0, 0.38);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.22);
  padding: 1px 7px;
  font-size: 12px;
  line-height: 18px;
}

.bili-ip-badge--banner.bili-ip-badge--home .bili-ip-badge__icon {
  color: #23ade5;
}

.bili-ip-badge--banner.bili-ip-badge--auth {
  background: rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  color: rgba(255, 255, 255, 0.85);
  border: 1px dashed rgba(255, 255, 255, 0.34);
  padding: 1px 7px;
  font-size: 12px;
  line-height: 18px;
}

.bili-ip-badge--banner.bili-ip-badge--auth:hover {
  background: rgba(0, 174, 236, 0.24);
  border-color: rgba(35, 173, 229, 0.72);
  color: #ffffff;
}

/* Surface: Hover Card dedicated metadata row */
.bili-ip-badge--card-row {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 6px 0 2px 0;
  padding: 0;
  background: transparent;
  border: none;
  font-size: 12px;
  line-height: 18px;
  font-weight: 400;
  color: var(--text2, #61666d);
}

.bili-ip-badge--card-row.bili-ip-badge--home .bili-ip-badge__icon {
  color: #00aeec;
}

.bili-ip-badge--card-row.bili-ip-badge--auth {
  color: var(--text3, #9499a0);
  border: none;
  background: transparent;
  padding: 0;
}

.bili-ip-badge--card-row.bili-ip-badge--auth:hover {
  color: #00aeec;
  background: transparent;
}

/* Surface: Video Card muted footer metadata */
.bili-ip-badge--card-meta {
  background: transparent;
  border: none;
  padding: 0;
  font-size: 12px;
  line-height: 16px;
  color: var(--text3, #9499a0);
}

.bili-ip-badge--card-meta:hover {
  background: transparent;
  color: var(--text2, #61666d);
}

/* Compact modifier */
.bili-ip-badge--compact {
  font-size: 11.5px;
  line-height: 16px;
}

.bili-ip-badge--home.bili-ip-badge--compact {
  padding: 0 5px;
  margin-left: 5px;
}

.bili-ip-card-row {
  display: inline-flex;
  align-items: center;
  margin-left: 6px;
  flex-shrink: 0;
}

.bili-ip-space-header-slot {
  display: inline-flex;
  align-items: center;
  margin-left: 8px;
}

/* Keep dynamic author name + Home IP badge on a single horizontal line */
.bili-dyn-title {
  display: inline-flex !important;
  align-items: center !important;
  flex-wrap: nowrap !important;
  width: fit-content !important;
  max-width: 100%;
  gap: 6px;
}

.bili-dyn-title__text {
  width: auto !important;
  flex: 0 1 auto !important;
}

.bili-dyn-title > .bili-ip-badge {
  margin-left: 0;
  flex-shrink: 0;
}

/* Dark theme support */
html.night-mode .bili-ip-badge--home:not(.bili-ip-badge--banner):not(.bili-ip-badge--card-row),
html[data-theme="dark"] .bili-ip-badge--home:not(.bili-ip-badge--banner):not(.bili-ip-badge--card-row),
html.bili_dark .bili-ip-badge--home:not(.bili-ip-badge--banner):not(.bili-ip-badge--card-row),
:host([dark]) .bili-ip-badge--home:not(.bili-ip-badge--banner):not(.bili-ip-badge--card-row) {
  color: #5bc6f5;
  background-color: rgba(0, 174, 236, 0.14);
  border-color: rgba(0, 174, 236, 0.24);
}

html.night-mode .bili-ip-badge--publish,
html[data-theme="dark"] .bili-ip-badge--publish,
html.bili_dark .bili-ip-badge--publish,
:host([dark]) .bili-ip-badge--publish {
  color: var(--text3, #8d9299);
}

html.night-mode .bili-ip-badge--publish .bili-ip-badge__icon,
html[data-theme="dark"] .bili-ip-badge--publish .bili-ip-badge__icon,
html.bili_dark .bili-ip-badge--publish .bili-ip-badge__icon,
:host([dark]) .bili-ip-badge--publish .bili-ip-badge__icon {
  color: #e6a25c;
}

html.night-mode .bili-ip-badge--publish:hover,
html[data-theme="dark"] .bili-ip-badge--publish:hover,
html.bili_dark .bili-ip-badge--publish:hover,
:host([dark]) .bili-ip-badge--publish:hover {
  background-color: rgba(255, 255, 255, 0.07);
  color: var(--text2, #c9cdd4);
}

html.night-mode .bili-ip-badge--card-row,
html[data-theme="dark"] .bili-ip-badge--card-row,
html.bili_dark .bili-ip-badge--card-row,
:host([dark]) .bili-ip-badge--card-row {
  color: var(--text2, #a2a7ae);
}

@media (prefers-color-scheme: dark) {
  .bili-ip-badge--home:not(.bili-ip-badge--banner):not(.bili-ip-badge--card-row) {
    color: #5bc6f5;
    background-color: rgba(0, 174, 236, 0.14);
    border-color: rgba(0, 174, 236, 0.24);
  }
  .bili-ip-badge--publish .bili-ip-badge__icon {
    color: #e6a25c;
  }
  .bili-ip-badge--publish:hover {
    background-color: rgba(255, 255, 255, 0.07);
    color: var(--text2, #c9cdd4);
  }
  .bili-ip-badge--card-row {
    color: var(--text2, #a2a7ae);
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
