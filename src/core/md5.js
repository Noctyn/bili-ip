/**
 * Pure-JS UTF-8 aware RFC 1321 MD5 implementation and Bilibili APP API signer.
 * Verified against bilibili-API-collect/docs/misc/sign/APP.md.
 */

const MD5_SHIFTS = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const MD5_K = Array.from({ length: 64 }, (_, i) =>
  Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0
);

function utf8Bytes(str) {
  return new TextEncoder().encode(str);
}

/**
 * Compute lowercase hexadecimal MD5 digest of a UTF-8 string.
 * @param {string} input
 * @returns {string}
 */
export function md5(input) {
  const bytes = utf8Bytes(String(input));
  const bitLen = bytes.length * 8;
  const padLen = ((56 - ((bytes.length + 1) % 64)) + 64) % 64;
  const buf = new Uint8Array(bytes.length + 1 + padLen + 8);
  buf.set(bytes, 0);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(buf.length - 8, bitLen >>> 0, true);
  view.setUint32(buf.length - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < buf.length; offset += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) {
      M[j] = view.getUint32(offset + j * 4, true);
    }
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i++) {
      let F;
      let g;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      F = (F + A + MD5_K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      const s = MD5_SHIFTS[i];
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = [a0, b0, c0, d0]
    .map((w) => {
      let hex = '';
      for (let i = 0; i < 4; i++) {
        hex += ((w >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
      }
      return hex;
    })
    .join('');
  return out;
}

/**
 * Sign query parameters using Bilibili APP API signature algorithm.
 * @param {Record<string, string | number>} params
 * @param {string} appkey
 * @param {string} appsec
 * @returns {string} URL-encoded query string including appkey and sign
 */
export function appSign(params, appkey, appsec) {
  const entries = Object.entries({ ...params, appkey })
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => [String(k), String(v)])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  const sp = new URLSearchParams();
  for (const [k, v] of entries) {
    sp.append(k, v);
  }
  const query = sp.toString();
  const sign = md5(query + appsec);
  sp.append('sign', sign);
  return sp.toString();
}
