/**
 * Shadow-DOM-isolated Settings & TV QR Authorization Modal.
 * Adapts to Bilibili light/dark theme, uses native Bilibili #00aeec toggle switches,
 * and keeps the QR canvas crisp on a high-contrast white padded card.
 */
import { getSettings, saveSettings } from '../core/gm.js';
import { sharedCache } from '../core/cache.js';
import { renderQrToCanvas } from '../core/qr.js';
import { tvQrGenerate, tvQrPoll, verifyAccessKey } from '../core/api.js';

const MODAL_HOST_ID = 'bili-ip-settings-modal-host';

/**
 * Parse a CSS hex or rgb()/rgba() color string into relative luminance (0..255).
 * Returns `null` when empty, unparseable, or effectively transparent (`alpha <= 0.01`).
 * @param {string | null | undefined} colorStr
 * @returns {number | null}
 */
export function parseColorLuminance(colorStr) {
  if (typeof colorStr !== 'string') return null;
  const s = colorStr.trim().toLowerCase();
  if (!s || s === 'transparent' || s === 'none' || s === 'inherit' || s === 'initial') {
    return null;
  }

  let r;
  let g;
  let b;
  let a = 1;

  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      r = parseInt(hex[0] + hex[0], 16);
      g = parseInt(hex[1] + hex[1], 16);
      b = parseInt(hex[2] + hex[2], 16);
      if (hex.length === 4) a = parseInt(hex[3] + hex[3], 16) / 255;
    } else if (hex.length === 6 || hex.length === 8) {
      r = parseInt(hex.slice(0, 2), 16);
      g = parseInt(hex.slice(2, 4), 16);
      b = parseInt(hex.slice(4, 6), 16);
      if (hex.length === 8) a = parseInt(hex.slice(6, 8), 16) / 255;
    } else {
      return null;
    }
  } else {
    const m = s.match(
      /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/
    );
    if (!m) return null;
    r = Number(m[1]);
    g = Number(m[2]);
    b = Number(m[3]);
    if (m[4] !== undefined) {
      a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : Number(m[4]);
    }
  }

  if (![r, g, b, a].every(Number.isFinite) || a <= 0.01) {
    return null;
  }
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isBiliDarkTheme() {
  const html = typeof document !== 'undefined' ? document.documentElement : null;
  if (html) {
    if (
      html.classList.contains('night-mode') ||
      html.classList.contains('bili_dark') ||
      html.getAttribute('data-theme') === 'dark'
    ) {
      return true;
    }
    if (html.getAttribute('data-theme') === 'light') {
      return false;
    }

    try {
      const bg1Lum = parseColorLuminance(getComputedStyle(html).getPropertyValue('--bg1'));
      if (bg1Lum !== null) return bg1Lum < 128;
    } catch {
      // ignore
    }
  }

  if (typeof document !== 'undefined') {
    for (const el of [document.body, document.documentElement]) {
      if (!el) continue;
      try {
        const lum = parseColorLuminance(getComputedStyle(el).backgroundColor);
        if (lum !== null) return lum < 128;
      } catch {
        // ignore
      }
    }

    const cm = (document.cookie || '').match(/(?:^|;\s*)theme_style=(dark|light)\b/i);
    if (cm) return cm[1].toLowerCase() === 'dark';
  }

  return Boolean(
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
  );
}

const MODAL_CSS = `
:host {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
.backdrop {
  --bg: #ffffff;
  --bg-soft: #f6f7f8;
  --bg-card: #fafafa;
  --bg-input: #ffffff;
  --text1: #18191c;
  --text2: #61666d;
  --text3: #9499a0;
  --line: #e3e5e7;
  --border-input: #c9ccd0;
  --brand: #00aeec;
  --brand-hover: #009bd4;
  --switch-off: #cfd3d8;
  position: fixed;
  inset: 0;
  z-index: 2147483640;
  background: rgba(0, 0, 0, 0.56);
  backdrop-filter: blur(3px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.backdrop[data-theme="dark"] {
  --bg: #1f2023;
  --bg-soft: #292b2f;
  --bg-card: #25272b;
  --bg-input: #18191c;
  --text1: #e7e9eb;
  --text2: #a2a7ae;
  --text3: #7f848c;
  --line: #34373c;
  --border-input: #42464d;
  --switch-off: #4a4e56;
}
.panel {
  width: 468px;
  max-width: 96vw;
  max-height: 90vh;
  overflow-y: auto;
  background: var(--bg);
  color: var(--text1);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 20px 54px rgba(0, 0, 0, 0.32);
  padding: 18px 22px;
  box-sizing: border-box;
}
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line);
}
.title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}
.title-icon {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 5px;
}
.title {
  font-size: 15px;
  font-weight: 600;
  margin: 0;
  color: var(--text1);
}
.close-btn {
  border: none;
  background: transparent;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
  color: var(--text2);
  padding: 4px 8px;
  border-radius: 6px;
}
.close-btn:hover {
  background: var(--bg-soft);
  color: var(--text1);
}
.section {
  margin-bottom: 16px;
}
.section-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text2);
  margin: 0 0 8px 0;
}
.auth-box {
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 12px;
  background: var(--bg-card);
}
.auth-status {
  font-size: 12px;
  color: var(--text2);
  margin-bottom: 10px;
  line-height: 1.5;
}
.row {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
input[type="text"] {
  flex: 1;
  min-width: 170px;
  padding: 7px 10px;
  border: 1px solid var(--border-input);
  border-radius: 6px;
  background: var(--bg-input);
  color: var(--text1);
  font-size: 12.5px;
  outline: none;
  box-sizing: border-box;
}
input[type="text"]::placeholder {
  color: var(--text3);
}
input[type="text"]:focus {
  border-color: var(--brand);
}
.btn {
  padding: 7px 12px;
  border-radius: 6px;
  border: 1px solid var(--border-input);
  background: var(--bg-input);
  color: var(--text1);
  font-size: 12.5px;
  cursor: pointer;
  font-weight: 500;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
.btn:hover {
  background: var(--bg-soft);
}
.btn-primary {
  background: var(--brand);
  border-color: var(--brand);
  color: #ffffff;
}
.btn-primary:hover {
  background: var(--brand-hover);
  border-color: var(--brand-hover);
}
.qr-wrap {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 14px;
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 8px;
}
.qr-msg {
  font-size: 12px;
  color: #61666d;
  text-align: center;
}
.toggle-list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 14px;
}
.toggle-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
  color: var(--text1);
  cursor: pointer;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--bg-soft);
}
.switch {
  position: relative;
  width: 32px;
  height: 18px;
  flex-shrink: 0;
}
.switch input {
  opacity: 0;
  width: 0;
  height: 0;
  position: absolute;
}
.slider {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  background: var(--switch-off);
  transition: background-color 0.18s ease;
}
.slider::before {
  content: "";
  position: absolute;
  left: 2px;
  top: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transition: transform 0.18s ease;
}
.switch input:checked + .slider {
  background: var(--brand);
}
.switch input:checked + .slider::before {
  transform: translateX(14px);
}
.msg-line {
  margin-top: 8px;
  font-size: 12px;
  color: var(--brand);
  min-height: 16px;
}
.footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 14px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
  font-size: 12px;
  color: var(--text3);
}
`;

let pollTimer = null;

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

export function closeSettingsModal() {
  stopPolling();
  const host = document.getElementById(MODAL_HOST_ID);
  if (host) host.remove();
}

/**
 * Open the Settings & QR Auth Modal.
 * @param {{ onChanged?: () => void }} [opts]
 */
export function openSettingsModal(opts = {}) {
  closeSettingsModal();
  const host = document.createElement('div');
  host.id = MODAL_HOST_ID;
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = MODAL_CSS;
  shadow.appendChild(style);

  const backdrop = document.createElement('div');
  backdrop.className = 'backdrop';
  backdrop.setAttribute('data-theme', isBiliDarkTheme() ? 'dark' : 'light');
  const panel = document.createElement('div');
  panel.className = 'panel';
  backdrop.appendChild(panel);
  shadow.appendChild(backdrop);

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeSettingsModal();
  });

  const s = getSettings();

  // Header
  const header = document.createElement('div');
  header.className = 'header';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'title-wrap';
  const svgNs = 'http://www.w3.org/2000/svg';
  const brandIcon = document.createElementNS(svgNs, 'svg');
  brandIcon.setAttribute('viewBox', '0 0 128 128');
  brandIcon.setAttribute('class', 'title-icon');
  brandIcon.setAttribute('aria-hidden', 'true');
  const iconParts = [
    ['rect', { width: '128', height: '128', rx: '28', fill: '#00AEEC' }],
    ['path', { d: 'M43 21 L55 34 M85 21 L73 34', stroke: '#FFFFFF', 'stroke-width': '8', 'stroke-linecap': 'round' }],
    ['path', { d: 'M64 31 C44.5 31 29 46.5 29 66 C29 88.8 55.6 106.8 61.5 110.4 C63.0 111.3 65.0 111.3 66.5 110.4 C72.4 106.8 99 88.8 99 66 C99 46.5 83.5 31 64 31 Z', fill: '#FFFFFF' }],
    ['rect', { x: '42', y: '47', width: '44', height: '31', rx: '8', fill: '#0095D9' }],
    ['rect', { x: '51', y: '56', width: '6.5', height: '12', rx: '3.25', fill: '#FFFFFF' }],
    ['rect', { x: '70.5', y: '56', width: '6.5', height: '12', rx: '3.25', fill: '#FFFFFF' }],
    ['circle', { cx: '64', cy: '72', r: '2.6', fill: '#FB7299' }],
  ];
  for (const [tag, attrs] of iconParts) {
    const node = document.createElementNS(svgNs, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    brandIcon.appendChild(node);
  }
  const title = document.createElement('h3');
  title.className = 'title';
  title.textContent = 'Bili IP 设置';
  titleWrap.append(brandIcon, title);
  const closeBtn = document.createElement('button');
  closeBtn.className = 'close-btn';
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', closeSettingsModal);
  header.append(titleWrap, closeBtn);
  panel.appendChild(header);

  // Auth section
  const authSec = document.createElement('div');
  authSec.className = 'section';
  const authTitle = document.createElement('div');
  authTitle.className = 'section-title';
  authTitle.textContent = '授权配置（access_key）';
  const authBox = document.createElement('div');
  authBox.className = 'auth-box';

  const statusLine = document.createElement('div');
  statusLine.className = 'auth-status';
  const updateStatusLine = () => {
    const cur = getSettings();
    statusLine.textContent = cur.accessKey
      ? `当前状态：已授权 access_key（长度 ${cur.accessKey.length}，仅本地存储）`
      : '当前状态：未配置（评论、视频属地可直接显示；个人主页、名片卡及图文动态属地需扫码授权）';
  };
  updateStatusLine();

  const inputRow = document.createElement('div');
  inputRow.className = 'row';
  const keyInput = document.createElement('input');
  keyInput.type = 'text';
  keyInput.placeholder = '粘贴 access_key 或点击下方扫码获取';
  keyInput.value = s.accessKey || '';

  const saveBtn = document.createElement('button');
  saveBtn.className = 'btn';
  saveBtn.textContent = '保存';

  const verifyBtn = document.createElement('button');
  verifyBtn.className = 'btn';
  verifyBtn.textContent = '验证';

  const clearAuthBtn = document.createElement('button');
  clearAuthBtn.className = 'btn';
  clearAuthBtn.textContent = '清除';

  inputRow.append(keyInput, saveBtn, verifyBtn, clearAuthBtn);

  const actionRow = document.createElement('div');
  actionRow.className = 'row';
  actionRow.style.marginTop = '10px';
  const qrBtn = document.createElement('button');
  qrBtn.className = 'btn btn-primary';
  qrBtn.textContent = '扫码获取 access_key（B站 APP 扫码）';
  actionRow.appendChild(qrBtn);

  const msgLine = document.createElement('div');
  msgLine.className = 'msg-line';

  const qrWrap = document.createElement('div');
  qrWrap.className = 'qr-wrap';
  qrWrap.style.display = 'none';
  const qrCanvas = document.createElement('canvas');
  const qrMsg = document.createElement('div');
  qrMsg.className = 'qr-msg';
  qrWrap.append(qrCanvas, qrMsg);

  authBox.append(statusLine, inputRow, actionRow, qrWrap, msgLine);
  authSec.append(authTitle, authBox);
  panel.appendChild(authSec);

  saveBtn.addEventListener('click', () => {
    saveSettings({ accessKey: keyInput.value.trim() });
    updateStatusLine();
    msgLine.textContent = '已保存 access_key';
    if (opts.onChanged) opts.onChanged();
  });

  clearAuthBtn.addEventListener('click', () => {
    keyInput.value = '';
    saveSettings({ accessKey: '' });
    updateStatusLine();
    msgLine.textContent = '已清除 access_key';
    if (opts.onChanged) opts.onChanged();
  });

  verifyBtn.addEventListener('click', async () => {
    const val = keyInput.value.trim();
    msgLine.textContent = '正在验证...';
    const res = await verifyAccessKey(val);
    msgLine.textContent = res.message;
    if (res.ok) {
      saveSettings({ accessKey: val });
      updateStatusLine();
      if (opts.onChanged) opts.onChanged();
    }
  });

  qrBtn.addEventListener('click', async () => {
    stopPolling();
    qrWrap.style.display = 'flex';
    qrMsg.textContent = '正在申请登录二维码...';
    msgLine.textContent = '';
    try {
      const { url, authCode } = await tvQrGenerate();
      renderQrToCanvas(qrCanvas, url, 220);
      qrMsg.textContent = '请使用哔哩哔哩手机客户端扫码并确认登录（180秒内有效）';
      const deadline = Date.now() + 180000;
      pollTimer = setInterval(async () => {
        if (Date.now() > deadline) {
          stopPolling();
          qrMsg.textContent = '二维码已超时，请重新点击生成';
          return;
        }
        try {
          const r = await tvQrPoll(authCode);
          if (r.status === 'scanned') {
            qrMsg.textContent = '已扫码，请在手机上点击确认授权...';
          } else if (r.status === 'expired') {
            stopPolling();
            qrMsg.textContent = '二维码已失效，请重新生成';
          } else if (r.status === 'success' && r.accessKey) {
            stopPolling();
            keyInput.value = r.accessKey;
            updateStatusLine();
            qrMsg.textContent = '授权成功！access_key 已自动保存。';
            msgLine.textContent = '授权成功，正在刷新页面 IP 显示...';
            if (opts.onChanged) opts.onChanged();
          }
        } catch {
          // ignore transient poll error
        }
      }, 2500);
    } catch (err) {
      qrMsg.textContent = `二维码申请失败：${err.message}`;
    }
  });

  // Toggles section
  const togSec = document.createElement('div');
  togSec.className = 'section';
  const togTitle = document.createElement('div');
  togTitle.className = 'section-title';
  togTitle.textContent = '组件显示开关';
  const togList = document.createElement('div');
  togList.className = 'toggle-list';

  const toggles = [
    ['enableSpace', '个人主页'],
    ['enableHoverCard', '用户名片悬浮卡'],
    ['enableVideoDetail', '视频详情页'],
    ['enableComments', '评论区'],
    ['enableDynamic', '动态与专栏'],
  ];

  for (const [key, labelText] of toggles) {
    const lbl = document.createElement('label');
    lbl.className = 'toggle-item';
    const span = document.createElement('span');
    span.textContent = labelText;

    const sw = document.createElement('span');
    sw.className = 'switch';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!s[key];
    cb.addEventListener('change', () => {
      saveSettings({ [key]: cb.checked });
      if (opts.onChanged) opts.onChanged();
    });
    const slider = document.createElement('span');
    slider.className = 'slider';
    sw.append(cb, slider);

    lbl.append(span, sw);
    togList.appendChild(lbl);
  }
  togSec.append(togTitle, togList);
  panel.appendChild(togSec);

  // Footer
  const footer = document.createElement('div');
  footer.className = 'footer';
  const cacheBtn = document.createElement('button');
  cacheBtn.className = 'btn';
  cacheBtn.textContent = '清空 IP 缓存';
  cacheBtn.addEventListener('click', () => {
    sharedCache.clear();
    msgLine.textContent = '已清空本地 IP 缓存';
    if (opts.onChanged) opts.onChanged();
  });
  const ver = document.createElement('span');
  const appVer = typeof BILI_IP_VERSION === 'string' ? BILI_IP_VERSION : 'dev';
  ver.textContent = `Bili IP v${appVer}`;
  footer.append(cacheBtn, ver);
  panel.appendChild(footer);

  (document.body || document.documentElement).appendChild(host);
}
