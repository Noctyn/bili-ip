/**
 * Minimal pure-JS Protobuf wire encoder/decoder for Bilibili gRPC
 * (`bilibili.app.dynamic.v2.Dynamic/DynDetail` and metadata headers).
 */

export function pbVarint(n) {
  let v = BigInt(n);
  const out = [];
  while (true) {
    const b = Number(v & 0x7fn);
    v >>= 7n;
    if (v > 0n) {
      out.push(b | 0x80);
    } else {
      out.push(b);
      break;
    }
  }
  return new Uint8Array(out);
}

export function pbConcat(...parts) {
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

export function pbBytes(fieldNo, bytes) {
  return pbConcat(pbVarint((fieldNo << 3) | 2), pbVarint(bytes.length), bytes);
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function pbStr(fieldNo, str) {
  return pbBytes(fieldNo, textEncoder.encode(str));
}

export function pbInt(fieldNo, val) {
  return pbConcat(pbVarint((fieldNo << 3) | 0), pbVarint(val));
}

export function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

/**
 * Frame a protobuf payload into a gRPC-over-HTTP2/HTTP1.1 message (5-byte prefix).
 * @param {Uint8Array} payload
 * @returns {Uint8Array}
 */
export function grpcFrame(payload) {
  const framed = new Uint8Array(5 + payload.length);
  framed[0] = 0;
  new DataView(framed.buffer).setUint32(1, payload.length, false);
  framed.set(payload, 5);
  return framed;
}

/**
 * Read a single varint at offset, returning [value, nextOffset].
 */
function readVarint(buf, offset) {
  let res = 0n;
  let shift = 0n;
  let i = offset;
  while (i < buf.length) {
    const b = buf[i++];
    res |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) return [res, i];
    shift += 7n;
  }
  throw new Error('Truncated varint');
}

/**
 * Parse raw protobuf fields into a list of { fieldNo, wireType, value }.
 * @param {Uint8Array} buf
 * @returns {Array<{ fieldNo: number, wireType: number, value: bigint | Uint8Array }>}
 */
export function pbDecodeFields(buf) {
  const fields = [];
  let i = 0;
  while (i < buf.length) {
    const [tag, nextI] = readVarint(buf, i);
    i = nextI;
    const fieldNo = Number(tag >> 3n);
    const wireType = Number(tag & 7n);
    if (wireType === 0) {
      const [val, n] = readVarint(buf, i);
      fields.push({ fieldNo, wireType, value: val });
      i = n;
    } else if (wireType === 1) {
      fields.push({ fieldNo, wireType, value: buf.subarray(i, i + 8) });
      i += 8;
    } else if (wireType === 2) {
      const [len, n] = readVarint(buf, i);
      const end = n + Number(len);
      fields.push({ fieldNo, wireType, value: buf.subarray(n, end) });
      i = end;
    } else if (wireType === 5) {
      fields.push({ fieldNo, wireType, value: buf.subarray(i, i + 4) });
      i += 4;
    } else {
      break;
    }
  }
  return fields;
}

/**
 * Extract `ptime_location_text` from a `DynDetailReply` gRPC body.
 * Structure from grpc_api/bilibili/app/dynamic/v2/dynamic.proto:
 *   DynDetailReply { DynamicItem item = 1; }
 *   DynamicItem { repeated Module modules = 3; }
 *   Module { ModuleAuthor module_author = 2; } // module_type = 1
 *   ModuleAuthor { string ptime_location_text = 14; }
 * @param {ArrayBuffer | Uint8Array} rawBuffer
 * @returns {string}
 */
export function extractDynDetailLocationFromGrpc(rawBuffer) {
  const raw = rawBuffer instanceof Uint8Array ? rawBuffer : new Uint8Array(rawBuffer);
  if (raw.length < 5) return '';
  const compressed = raw[0];
  const msgLen = new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint32(1, false);
  if (compressed !== 0 || 5 + msgLen > raw.length) return '';
  const msg = raw.subarray(5, 5 + msgLen);
  const replyFields = pbDecodeFields(msg);
  const itemField = replyFields.find((f) => f.fieldNo === 1 && f.wireType === 2);
  if (!itemField) return '';
  const itemFields = pbDecodeFields(itemField.value);
  for (const modField of itemFields) {
    if (modField.fieldNo !== 3 || modField.wireType !== 2) continue;
    const modFields = pbDecodeFields(modField.value);
    const authorField = modFields.find((f) => f.fieldNo === 2 && f.wireType === 2);
    if (!authorField) continue;
    const authorFields = pbDecodeFields(authorField.value);
    const locField = authorFields.find((f) => f.fieldNo === 14 && f.wireType === 2);
    if (locField) {
      return textDecoder.decode(locField.value);
    }
  }
  return '';
}
