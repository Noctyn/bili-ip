/**
 * Shared CSS styles for Home IP vs Publish IP badges and Shadow DOM injection.
 */
import { gmAddStyle } from '../core/gm.js';

export const BILI_IP_BADGE_CSS = `
.bili-ip-badge {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  width: fit-content;
  gap: 3px;
  padding: 1px 6px;
  margin-left: 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  letter-spacing: 0.01em;
  vertical-align: middle;
  white-space: nowrap;
  user-select: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  transition: background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
}

.bili-ip-badge__icon {
  width: 11px;
  height: 11px;
  flex-shrink: 0;
  display: inline-block;
}

.bili-ip-badge--home {
  color: #0b6bcb;
  background-color: rgba(0, 174, 236, 0.10);
  border: 1px solid rgba(0, 174, 236, 0.28);
}

.bili-ip-badge--publish {
  color: #b45309;
  background-color: rgba(245, 158, 11, 0.11);
  border: 1px solid rgba(245, 158, 11, 0.30);
}

.bili-ip-badge--auth {
  color: #61666d;
  background-color: rgba(148, 153, 160, 0.08);
  border: 1px dashed rgba(148, 153, 160, 0.45);
  cursor: pointer;
}

.bili-ip-badge--auth:hover {
  color: #00aeec;
  border-color: rgba(0, 174, 236, 0.55);
  background-color: rgba(0, 174, 236, 0.10);
}

.bili-ip-badge--compact {
  padding: 0 5px;
  margin-left: 4px;
  font-size: 10.5px;
  line-height: 15px;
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

.bili-ip-hover-slot {
  display: inline-flex;
  align-items: center;
  margin-left: 6px;
  vertical-align: middle;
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
html.night-mode .bili-ip-badge--home,
html[data-theme="dark"] .bili-ip-badge--home,
:host([dark]) .bili-ip-badge--home {
  color: #56c6f5;
  background-color: rgba(0, 174, 236, 0.16);
  border-color: rgba(0, 174, 236, 0.36);
}

html.night-mode .bili-ip-badge--publish,
html[data-theme="dark"] .bili-ip-badge--publish,
:host([dark]) .bili-ip-badge--publish {
  color: #fbbf24;
  background-color: rgba(245, 158, 11, 0.16);
  border-color: rgba(245, 158, 11, 0.36);
}

html.night-mode .bili-ip-badge--auth,
html[data-theme="dark"] .bili-ip-badge--auth,
:host([dark]) .bili-ip-badge--auth {
  color: #a2a7ae;
  background-color: rgba(255, 255, 255, 0.06);
  border-color: rgba(255, 255, 255, 0.22);
}

@media (prefers-color-scheme: dark) {
  .bili-ip-badge--home {
    color: #56c6f5;
    background-color: rgba(0, 174, 236, 0.16);
    border-color: rgba(0, 174, 236, 0.36);
  }
  .bili-ip-badge--publish {
    color: #fbbf24;
    background-color: rgba(245, 158, 11, 0.16);
    border-color: rgba(245, 158, 11, 0.36);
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
