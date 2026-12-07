/**
 * Shadow-DOM-isolated Settings & TV QR Authorization Modal.
 * Lets users configure module toggles, scan TV QR code to get `access_key`,
 * or manually paste & verify `access_key`, and clear cached IP entries.
 */
import { getSettings, saveSettings } from '../core/gm.js';
import { sharedCache } from '../core/cache.js';
import { renderQrToCanvas } from '../core/qr.js';
import { tvQrGenerate, tvQrPoll, verifyAccessKey } from '../core/api.js';

const MODAL_HOST_ID = 'bili-ip-settings-modal-host';

const MODAL_CSS = `
:host {
  all: initial;
  color-scheme: light;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483640;
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.panel {
  width: 460px;
  max-width: 96vw;
  max-height: 90vh;
  overflow-y: auto;
  background: #ffffff;
  color: #18191c;
  border-radius: 12px;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.24);
  padding: 20px 22px;
  box-sizing: border-box;
}
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
  padding-bottom: 10px;
  border-bottom: 1px solid #e3e5e7;
}
.title {
  font-size: 16px;
  font-weight: 600;
  margin: 0;
}
.close-btn {
  border: none;
  background: transparent;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
  color: #61666d;
  padding: 4px 8px;
  border-radius: 6px;
}
.close-btn:hover {
  background: #f1f2f3;
  color: #18191c;
}
.section {
  margin-bottom: 16px;
}
.section-title {
  font-size: 13px;
  font-weight: 600;
  color: #61666d;
  margin: 0 0 8px 0;
}
.legend {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 12px;
  background: #f6f7f8;
  padding: 10px 12px;
  border-radius: 8px;
  margin-bottom: 14px;
}
.pill-home {
  color: #0b6bcb;
  background: rgba(0, 174, 236, 0.12);
  border: 1px solid rgba(0, 174, 236, 0.35);
  padding: 1px 6px;
  border-radius: 4px;
  font-weight: 500;
}
.pill-pub {
  color: #b45309;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.35);
  padding: 1px 6px;
  border-radius: 4px;
  font-weight: 500;
}
.auth-box {
  border: 1px solid #e3e5e7;
  border-radius: 8px;
  padding: 12px;
  background: #fafafa;
}
.auth-status {
  font-size: 12.5px;
  margin-bottom: 10px;
}
.row {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
input[type="text"] {
  flex: 1;
  min-width: 180px;
  padding: 7px 10px;
  border: 1px solid #c9ccd0;
  border-radius: 6px;
  background: #ffffff;
  color: #18191c;
  font-size: 12.5px;
  outline: none;
  box-sizing: border-box;
}
input[type="text"]:focus {
  border-color: #00aeec;
}
.btn {
  padding: 7px 12px;
  border-radius: 6px;
  border: 1px solid #c9ccd0;
  background: #ffffff;
  color: #18191c;
  font-size: 12.5px;
  cursor: pointer;
  font-weight: 500;
}
.btn:hover {
  background: #f1f2f3;
}
.btn-primary {
  background: #00aeec;
  border-color: #00aeec;
  color: #ffffff;
}
.btn-primary:hover {
  background: #009bd4;
}
.qr-wrap {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 12px;
  background: #ffffff;
  border: 1px solid #e3e5e7;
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
  gap: 8px 12px;
}
.toggle-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  cursor: pointer;
}
.msg-line {
  margin-top: 8px;
  font-size: 12px;
  color: #0b6bcb;
  min-height: 16px;
}
.footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 14px;
  padding-top: 10px;
  border-top: 1px solid #e3e5e7;
  font-size: 12px;
  color: #9499a0;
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
  const title = document.createElement('h3');
  title.className = 'title';
  title.textContent = 'Bilibili IP 属地显示设置';
  const closeBtn = document.createElement('button');
  closeBtn.className = 'close-btn';
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', closeSettingsModal);
  header.append(title, closeBtn);
  panel.appendChild(header);

  // Legend distinguishing Home IP vs Publish IP
  const legend = document.createElement('div');
  legend.className = 'legend';
  const pHome = document.createElement('span');
  pHome.className = 'pill-home';
  pHome.textContent = '主页IP · 地区';
  const tHome = document.createElement('span');
  tHome.textContent = '账号近期常用属地（需 access_key）';
  const pPub = document.createElement('span');
  pPub.className = 'pill-pub';
  pPub.textContent = '发布IP · 地区';
  const tPub = document.createElement('span');
  tPub.textContent = '视频/评论/动态发布时属地（二者严格区分）';
  legend.append(pHome, tHome, pPub, tPub);
  panel.appendChild(legend);

  // Auth section
  const authSec = document.createElement('div');
  authSec.className = 'section';
  const authTitle = document.createElement('div');
  authTitle.className = 'section-title';
  authTitle.textContent = '主页 IP 授权（access_key）';
  const authBox = document.createElement('div');
  authBox.className = 'auth-box';

  const statusLine = document.createElement('div');
  statusLine.className = 'auth-status';
  const updateStatusLine = () => {
    const cur = getSettings();
    statusLine.textContent = cur.accessKey
      ? `当前状态：已配置 access_key（长度 ${cur.accessKey.length}，仅本地存储）`
      : '当前状态：未配置（评论、视频发布 IP 仍可直接显示；主页 IP 需要授权）';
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
    ['enableSpace', '个人主页头部（主页IP）'],
    ['enableHoverCard', '用户名片悬浮卡（主页IP）'],
    ['enableComments', '评论区（发布IP）'],
    ['enableCommentHomeIp', '评论区附加主页IP（耗请求）'],
    ['enableVideoDetail', '视频详情页（发布IP/主页IP）'],
    ['enableVideoCards', '首页/推荐/排行视频卡片（发布IP）'],
    ['enableDynamic', '动态页与专栏（发布IP/主页IP）'],
  ];

  for (const [key, labelText] of toggles) {
    const lbl = document.createElement('label');
    lbl.className = 'toggle-item';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!s[key];
    cb.addEventListener('change', () => {
      saveSettings({ [key]: cb.checked });
      if (opts.onChanged) opts.onChanged();
    });
    const span = document.createElement('span');
    span.textContent = labelText;
    lbl.append(cb, span);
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
  ver.textContent = 'bili-ip v1.0.0';
  footer.append(cacheBtn, ver);
  panel.appendChild(footer);

  (document.body || document.documentElement).appendChild(host);
}
