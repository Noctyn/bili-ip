/**
 * Self-contained pure-JS QR code generator (Byte mode, ECC Level M, Versions 1..10)
 * rendering directly to an HTMLCanvasElement.
 * Avoids any third-party QR image CDN requests.
 */

// GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
}

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data, 0);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.subarray(data.length);
}

// Version specs for ECC Level M: [version, totalDataCodewords, ecPerBlock, blocksG1, dataPerG1, blocksG2, dataPerG2, alignCoords]
const QR_M_SPECS = [
  [1, 16, 10, 1, 16, 0, 0, []],
  [2, 28, 16, 1, 28, 0, 0, [6, 18]],
  [3, 44, 26, 1, 44, 0, 0, [6, 22]],
  [4, 64, 18, 2, 32, 0, 0, [6, 26]],
  [5, 86, 24, 2, 43, 0, 0, [6, 30]],
  [6, 108, 16, 4, 27, 0, 0, [6, 34]],
  [7, 124, 18, 4, 31, 0, 0, [6, 22, 38]],
  [8, 154, 22, 2, 38, 2, 39, [6, 24, 42]],
  [9, 182, 22, 3, 36, 2, 37, [6, 26, 46]],
  [10, 216, 26, 4, 43, 1, 44, [6, 28, 50]],
];

function chooseSpec(byteLen) {
  for (const spec of QR_M_SPECS) {
    const version = spec[0];
    const totalData = spec[1];
    const countBits = version <= 9 ? 8 : 16;
    const totalBits = 4 + countBits + byteLen * 8;
    if (totalBits <= totalData * 8) {
      return spec;
    }
  }
  throw new Error('QR payload too long for versions 1-10');
}

function buildCodewords(bytes, spec) {
  const [version, totalData, ecPerBlock, b1, d1, b2, d2] = spec;
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = totalData * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    dataBytes.push(val);
  }
  const pads = [0xec, 0x11];
  let pIdx = 0;
  while (dataBytes.length < totalData) {
    dataBytes.push(pads[pIdx % 2]);
    pIdx++;
  }

  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let i = 0; i < b1; i++) {
    const blk = new Uint8Array(dataBytes.slice(offset, offset + d1));
    offset += d1;
    dataBlocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecPerBlock));
  }
  for (let i = 0; i < b2; i++) {
    const blk = new Uint8Array(dataBytes.slice(offset, offset + d2));
    offset += d2;
    dataBlocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecPerBlock));
  }

  const out = [];
  const maxDataLen = Math.max(d1, d2);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      out.push(ec[i]);
    }
  }
  return out;
}

function drawFinder(grid, reserved, r0, c0) {
  const n = grid.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= n || c < 0 || c >= n) continue;
      reserved[r][c] = true;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      grid[r][c] = inOuter && (onBorder || inInner) ? 1 : 0;
    }
  }
}

function drawAlignment(grid, reserved, cr, cc) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = cr + dr;
      const c = cc + dc;
      reserved[r][c] = true;
      grid[r][c] = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0) ? 1 : 0;
    }
  }
}

function versionBits(version) {
  let d = version << 12;
  const gen = 0x1f25;
  for (let i = 17; i >= 12; i--) {
    if ((d >>> i) & 1) d ^= gen << (i - 12);
  }
  return (version << 12) | d;
}

function placeVersionInfo(grid, reserved, version) {
  if (version < 7) return;
  const n = grid.length;
  const bits = versionBits(version);
  for (let i = 0; i < 18; i++) {
    const bit = (bits >>> i) & 1;
    const r = Math.floor(i / 3);
    const c = n - 11 + (i % 3);
    reserved[r][c] = true;
    grid[r][c] = bit;
    reserved[c][r] = true;
    grid[c][r] = bit;
  }
}

function formatBitsForMask(maskId) {
  // ECC M = 00
  const data = (0b00 << 3) | maskId;
  let d = data << 10;
  const gen = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((d >>> i) & 1) d ^= gen << (i - 10);
  }
  return ((data << 10) | d) ^ 0b101010000010010;
}

function placeFormat(grid, reserved, maskId) {
  const n = grid.length;
  const fmt = formatBitsForMask(maskId);
  const bit = (idx) => (fmt >>> idx) & 1;

  // Copy 1 around top-left finder: MSB (bit 14) at (8,0) .. LSB (bit 0) at (0,8)
  const coords1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  for (let i = 0; i < 15; i++) {
    const [r, c] = coords1[i];
    reserved[r][c] = true;
    grid[r][c] = bit(14 - i);
  }
  // Copy 2: bit 14..8 at bottom-left (n-1,8)..(n-7,8), bit 7..0 at top-right (8,n-8)..(8,n-1)
  for (let i = 0; i < 7; i++) {
    reserved[n - 1 - i][8] = true;
    grid[n - 1 - i][8] = bit(14 - i);
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][n - 8 + i] = true;
    grid[8][n - 8 + i] = bit(7 - i);
  }
}

function penaltyScore(grid) {
  const n = grid.length;
  let score = 0;
  // Rule 1: runs of 5+
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (grid[r][c] === grid[r][c - 1]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (grid[r][c] === grid[r - 1][c]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
        score += 3;
      }
    }
  }
  // Rule 4: dark ratio
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (grid[r][c]) dark++;
  }
  const pct = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

const MASK_FNS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/**
 * Generate a QR matrix (2D array of 0/1) for the given UTF-8 text.
 * @param {string} text
 * @returns {number[][]}
 */
export function encodeQrMatrix(text) {
  const bytes = new TextEncoder().encode(text);
  const spec = chooseSpec(bytes.length);
  const version = spec[0];
  const alignCoords = spec[7];
  const codewords = buildCodewords(bytes, spec);
  const size = version * 4 + 17;

  const base = Array.from({ length: size }, () => new Uint8Array(size));
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

  drawFinder(base, reserved, 0, 0);
  drawFinder(base, reserved, 0, size - 7);
  drawFinder(base, reserved, size - 7, 0);

  for (const r of alignCoords) {
    for (const c of alignCoords) {
      if (reserved[r][c]) continue;
      drawAlignment(base, reserved, r, c);
    }
  }

  for (let i = 8; i < size - 8; i++) {
    reserved[6][i] = true;
    base[6][i] = i % 2 === 0 ? 1 : 0;
    reserved[i][6] = true;
    base[i][6] = i % 2 === 0 ? 1 : 0;
  }

  // Dark module
  reserved[4 * version + 9][8] = true;
  base[4 * version + 9][8] = 1;

  // Reserve and place Version Information for versions >= 7 before data placement
  placeVersionInfo(base, reserved, version);

  // Reserve format info area
  placeFormat(base, reserved, 0);

  // Place data bits in zigzag
  const bitStream = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b--) bitStream.push((cw >>> b) & 1);
  }
  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!reserved[r][c]) {
          base[r][c] = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
        }
      }
    }
    upward = !upward;
  }

  // Pick best mask
  let bestGrid = null;
  let bestScore = Infinity;
  for (let m = 0; m < MASK_FNS.length; m++) {
    const cand = base.map((row) => Array.from(row));
    const fn = MASK_FNS[m];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r][c] && fn(r, c)) {
          cand[r][c] ^= 1;
        }
      }
    }
    placeFormat(cand, reserved.map((row) => row.slice()), m);
    const s = penaltyScore(cand);
    if (s < bestScore) {
      bestScore = s;
      bestGrid = cand;
    }
  }
  return bestGrid;
}

/**
 * Render a QR code directly onto a <canvas> element.
 * @param {HTMLCanvasElement} canvas
 * @param {string} text
 * @param {number} [pixelSize=220]
 */
export function renderQrToCanvas(canvas, text, pixelSize = 220) {
  const matrix = encodeQrMatrix(text);
  const n = matrix.length;
  const quiet = 4;
  const total = n + quiet * 2;
  const scale = Math.max(4, Math.floor(pixelSize / total));
  const dim = total * scale;
  canvas.width = dim;
  canvas.height = dim;
  canvas.style.width = `${dim}px`;
  canvas.style.height = `${dim}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, dim, dim);
  ctx.fillStyle = '#000000';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
  }
}
