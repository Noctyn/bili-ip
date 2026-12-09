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

  const markerRe = /(?:IP\s*属地|属地|发布于)\s*[：:\s]*/gi;
  let lastEnd = -1;
  let match;
  while ((match = markerRe.exec(s)) !== null) {
    lastEnd = match.index + match[0].length;
  }
  if (lastEnd >= 0) {
    s = s.slice(lastEnd).trim();
  } else if (/^IP\s*[：:\s]/i.test(s)) {
    s = s.replace(/^IP\s*[：:\s]*/i, '').trim();
  }

  s = s
    .split(/[·•|｜]/)[0]
    .replace(/\s+\d+(?:\.\d+)?[万亿]?浏览.*$/, '')
    .trim();

  if (
    !s ||
    /^(?:null|undefined)$/i.test(s) ||
    /^\d+$/.test(s) ||
    /(?:浏览|阅读|点赞|评论|转发|编辑于|分钟前|小时前|天前|昨天|刚刚|\d{4}[-年/.]\d{1,2})/.test(s)
  ) {
    return '';
  }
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
