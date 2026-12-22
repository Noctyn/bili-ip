/**
 * IP location text normalization and ID extraction helpers.
 */

const MARKER_RE = /(?:IP\s*属地|属地|发布于)\s*[：:\s]*/gi;
const IP_PREFIX_RE = /^IP\s*[：:\s]/i;
const IP_PREFIX_STRIP_RE = /^IP\s*[：:\s]*/i;
const SPLIT_RE = /[·•|｜]/;
const VIEW_SUFFIX_RE = /\s+\d+(?:\.\d+)?[万亿]?浏览.*$/;
const INVALID_LITERAL_RE = /^(?:null|undefined)$/i;
const DIGITS_ONLY_RE = /^\d+$/;
const NON_LOC_RE = /(?:浏览|阅读|点赞|评论|转发|编辑于|分钟前|小时前|天前|昨天|刚刚|\d{4}[-年/.]\d{1,2})/;
const BVID_RE = /BV1[0-9A-Za-z]{9}/;
const SPACE_MID_RE = /space\.bilibili\.com\/(\d+)/;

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

  MARKER_RE.lastIndex = 0;
  let lastEnd = -1;
  let match;
  while ((match = MARKER_RE.exec(s)) !== null) {
    lastEnd = match.index + match[0].length;
  }
  if (lastEnd >= 0) {
    s = s.slice(lastEnd).trim();
  } else if (IP_PREFIX_RE.test(s)) {
    s = s.replace(IP_PREFIX_STRIP_RE, '').trim();
  }

  s = s
    .split(SPLIT_RE)[0]
    .replace(VIEW_SUFFIX_RE, '')
    .trim();

  if (
    !s ||
    INVALID_LITERAL_RE.test(s) ||
    DIGITS_ONLY_RE.test(s) ||
    NON_LOC_RE.test(s)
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
  const m = str.match(BVID_RE);
  return m ? m[0] : null;
}

/**
 * Extract numeric user mid from a space URL or profile href.
 * @param {unknown} url
 * @returns {string | null}
 */
export function extractMidFromUrl(url) {
  if (typeof url !== 'string' || !url) return null;
  const m = url.match(SPACE_MID_RE);
  return m ? m[1] : null;
}
