/**
 * Tampermonkey GM_* API wrapper with optional test-bridge fallback
 * (`window.__BILI_IP_GM_BRIDGE__`) so the compiled userscript runs identically
 * in Tampermonkey and in Patchright E2E verification.
 */

export const pageWindow =
  typeof unsafeWindow !== 'undefined'
    ? unsafeWindow
    : typeof window !== 'undefined'
      ? window
      : globalThis;

const MEMORY_STORE = new Map();

function getBridge() {
  return pageWindow && pageWindow.__BILI_IP_GM_BRIDGE__ ? pageWindow.__BILI_IP_GM_BRIDGE__ : null;
}

/**
 * Read persisted setting or cache value.
 * @template T
 * @param {string} key
 * @param {T} defaultValue
 * @returns {T}
 */
export function gmGet(key, defaultValue) {
  const bridge = getBridge();
  if (bridge && typeof bridge.getValue === 'function') {
    const val = bridge.getValue(key);
    return val === undefined ? defaultValue : val;
  }
  if (typeof GM_getValue === 'function') {
    return GM_getValue(key, defaultValue);
  }
  return MEMORY_STORE.has(key) ? MEMORY_STORE.get(key) : defaultValue;
}

/**
 * Persist setting or cache value.
 * @param {string} key
 * @param {unknown} value
 */
export function gmSet(key, value) {
  if (key === SETTINGS_KEY) {
    cachedSettings = null;
  }
  const bridge = getBridge();
  if (bridge && typeof bridge.setValue === 'function') {
    bridge.setValue(key, value);
    return;
  }
  if (typeof GM_setValue === 'function') {
    GM_setValue(key, value);
    return;
  }
  MEMORY_STORE.set(key, value);
}

/**
 * Inject CSS stylesheet into the page document.
 * @param {string} css
 */
export function gmAddStyle(css) {
  if (typeof GM_addStyle === 'function') {
    GM_addStyle(css);
    return;
  }
  if (typeof document !== 'undefined') {
    const style = document.createElement('style');
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }
}

/**
 * Register a Tampermonkey menu command.
 * @param {string} title
 * @param {() => void} callback
 */
export function gmRegisterMenu(title, callback) {
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand(title, callback);
  }
}

/**
 * Perform cross-origin HTTP request using GM_xmlhttpRequest or test bridge.
 * Supports text/json/arraybuffer responseType.
 * @param {{
 *   method?: string,
 *   url: string,
 *   headers?: Record<string, string>,
 *   data?: string | Uint8Array | ArrayBuffer,
 *   responseType?: 'text' | 'json' | 'arraybuffer',
 *   timeout?: number,
 *   anonymous?: boolean,
 * }} opts
 * @returns {Promise<{ status: number, responseText: string, response: unknown, headers: string }>}
 */
export function gmRequest(opts) {
  const bridge = getBridge();
  if (bridge && typeof bridge.request === 'function') {
    let payload = opts;
    if (opts.data instanceof Uint8Array) {
      let bin = '';
      for (let i = 0; i < opts.data.length; i++) bin += String.fromCharCode(opts.data[i]);
      payload = { ...opts, dataBase64: btoa(bin), data: undefined };
    }
    return Promise.resolve(bridge.request(payload)).then((res) => {
      if (opts.responseType === 'arraybuffer' && res && typeof res.responseBase64 === 'string') {
        const bin = atob(res.responseBase64);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return { ...res, response: arr.buffer };
      }
      return res;
    });
  }

  return new Promise((resolve, reject) => {
    if (typeof GM_xmlhttpRequest !== 'function') {
      reject(new Error('GM_xmlhttpRequest is unavailable'));
      return;
    }
    GM_xmlhttpRequest({
      method: opts.method || 'GET',
      url: opts.url,
      headers: opts.headers || {},
      data: opts.data,
      responseType: opts.responseType || 'text',
      timeout: opts.timeout || 15000,
      anonymous: opts.anonymous !== undefined ? opts.anonymous : true,
      onload(res) {
        resolve({
          status: res.status,
          responseText: res.responseText || '',
          response: res.response,
          headers: res.responseHeaders || '',
        });
      },
      onerror(err) {
        reject(new Error(err?.error || 'GM_xmlhttpRequest network error'));
      },
      ontimeout() {
        reject(new Error('GM_xmlhttpRequest timeout'));
      },
    });
  });
}

export const DEFAULT_SETTINGS = {
  accessKey: '',
  accessKeyAppKey: '783bbb7264451d82',
  enableSpace: true,
  enableHoverCard: true,
  enableVideoDetail: true,
  enableComments: true,
  enableDynamic: true,
};

const SETTINGS_KEY = 'bili_ip_settings_v1';
let cachedSettings = null;
let cachedSettingsBridge = undefined;

/**
 * Invalidate in-memory settings cache.
 */
export function invalidateSettingsCache() {
  cachedSettings = null;
  cachedSettingsBridge = undefined;
}

/**
 * Load user configuration merged with defaults (memoized in memory to avoid
 * repeated GM_getValue calls on hot paths like pointerover and comment rendering).
 * @returns {typeof DEFAULT_SETTINGS}
 */
export function getSettings() {
  const bridge = getBridge();
  if (cachedSettings && cachedSettingsBridge === bridge) {
    return cachedSettings;
  }
  const saved = gmGet(SETTINGS_KEY, null);
  cachedSettingsBridge = bridge;
  if (!saved || typeof saved !== 'object') {
    cachedSettings = { ...DEFAULT_SETTINGS };
    return cachedSettings;
  }
  cachedSettings = { ...DEFAULT_SETTINGS, ...saved };
  return cachedSettings;
}

/**
 * Persist partial configuration updates.
 * @param {Partial<typeof DEFAULT_SETTINGS>} partial
 * @returns {typeof DEFAULT_SETTINGS}
 */
export function saveSettings(partial) {
  const next = { ...getSettings(), ...partial };
  gmSet(SETTINGS_KEY, next);
  cachedSettings = next;
  cachedSettingsBridge = getBridge();
  return next;
}
