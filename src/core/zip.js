/* === src/core/zip.js — minimal STORE-method zip reader/writer (no deps) === */
/* Used for project export/import. Handles stored (uncompressed) entries, which
 * is what we write; on import, deflate entries are skipped with a warning. */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const time = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((date.getSeconds() / 2) & 0x1f);
  const day = (((date.getFullYear() - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0xf) << 5) | (date.getDate() & 0x1f);
  return { time, day };
}

/* files: [{ path, data(Uint8Array) }] → Uint8Array zip */
export function zipFiles(files) {
  const enc = new TextEncoder();
  const { time, day } = dosDateTime(new Date());
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const nameBytes = enc.encode(f.path);
    const data = f.data || enc.encode(f.content ?? "");
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);   // version needed
    local.setUint16(6, 0, true);    // flags
    local.setUint16(8, 0, true);    // method: stored
    local.setUint16(10, time, true);
    local.setUint16(12, day, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, data);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);      // version made by
    cd.setUint16(6, 20, true);      // version needed
    cd.setUint16(8, 0, true);       // flags
    cd.setUint16(10, 0, true);      // method: stored
    cd.setUint16(12, time, true);
    cd.setUint16(14, day, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, nameBytes.length, true);
    cd.setUint16(30, 0, true);      // extra len
    cd.setUint16(32, 0, true);      // comment len
    cd.setUint16(34, 0, true);      // disk number
    cd.setUint16(36, 0, true);      // internal attrs
    cd.setUint32(38, 0, true);      // external attrs
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((a, c) => a + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const total = all.reduce((a, c) => a + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of all) { out.set(c, pos); pos += c.length; }
  return out;
}

/* zip Uint8Array → [{ path, data }] (stored entries only) */
export function unzipFiles(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = [];
  let i = 0;
  while (i < bytes.length - 4) {
    const sig = dv.getUint32(i, true);
    if (sig !== 0x04034b50) {
      // scan forward to next local header (skips central directory etc.)
      const next = bytes.indexOf(0x50, i + 1);
      if (next === -1) break;
      if (dv.getUint32(next, true) !== 0x04034b50) { i = next; continue; }
      i = next;
      continue;
    }
    const method = dv.getUint16(i + 8, true);
    const size = dv.getUint32(i + 18, true);
    const nameLen = dv.getUint16(i + 26, true);
    const extraLen = dv.getUint16(i + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(i + 30, i + 30 + nameLen));
    const start = i + 30 + nameLen + extraLen;
    if (method === 0) {
      out.push({ path: name, data: bytes.slice(start, start + size) });
    } else {
      out.push({ path: name, data: null }); // compressed — unsupported
    }
    i = start + size;
  }
  return out;
}
