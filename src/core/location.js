/**
 * IP location text normalization and ID extraction helpers.
 */

/**
 * Normalize raw Bilibili IP location strings into clean region labels.
 * E.g. "IP属地：广东" -> "广东", "发布于 浙江" -> "浙江".
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeLocation(raw) {
  if (typeof raw !== 'string') return '';
  let s = raw.trim();
  if (!s) return '';
  s = s.replace(/^(?:IP\s*属地|属地|IP|发布于)\s*[：:\s]*/i, '').trim();
  if (!s || s === 'null' || s === 'undefined') return '';
  return s;
}

/**
 * Extract BV ID from a URL or text string.
 * @param {unknown} str
 * @returns {string | null}
 */
export function extractBvid(str) {
  if (typeof str !== 'string' || !str) return null;
  const m = str.match(/BV1[0-9A-Za-z]{9}/);
  return m ? m[0] : null;
}

/**
 * Extract numeric user mid from a space URL or profile href.
 * @param {unknown} url
 * @returns {string | null}
 */
export function extractMidFromUrl(url) {
  if (typeof url !== 'string' || !url) return null;
  const m = url.match(/space\.bilibili\.com\/(\d+)/);
  return m ? m[1] : null;
}
