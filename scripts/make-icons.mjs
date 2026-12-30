// Draws the app icons (no dependencies): a white chord sheet on the app's teal, with cyan chord marks above
// dark lyric lines. Run: node scripts/make-icons.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';

const TEAL = [0x00, 0x67, 0x80], PAPER = [0xff, 0xff, 0xff], CHORD = [0x1e, 0xb1, 0xc6], INK = [0x3d, 0x48, 0x4e];

const sdRoundRect = (x, y, cx, cy, hw, hh, r) => {
  const qx = Math.abs(x - cx) - hw + r, qy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};

/** A square icon of `size` pixels; the sheet takes `scale` of the safe area (maskable icons need a smaller mark). */
function draw(size, scale) {
  const px = new Uint8Array(size * size * 3);
  const s = (v) => (v * size * scale) / 512;
  const c = size / 2;
  const bar = (x, y, w, col) => ({
    col,
    d: (px_, py_) => sdRoundRect(px_, py_, c + s(x + w / 2), c + s(y), s(w / 2), s(9), s(9)),
  });
  const layers = [
    { col: PAPER, d: (x, y) => sdRoundRect(x, y, c, c, s(150), s(185), s(22)) },
    // three lines: chord marks above lyric lines (x, y relative to the centre)
    bar(-108, -118, 46, CHORD), bar(16, -118, 46, CHORD),
    bar(-108, -82, 216, INK),
    bar(-60, -18, 46, CHORD), bar(52, -18, 46, CHORD),
    bar(-108, 18, 196, INK),
    bar(-108, 82, 46, CHORD), bar(0, 82, 46, CHORD),
    bar(-108, 118, 160, INK),
  ];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let col = TEAL;
      for (const l of layers) {
        const a = Math.max(0, Math.min(1, 0.5 - l.d(x + 0.5, y + 0.5)));
        if (a > 0) col = col.map((v, i) => v + (l.col[i] - v) * a);
      }
      px.set(col.map(Math.round), (y * size + x) * 3);
    }
  }
  return png(size, size, px);
}

function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const out = new URL('../public/', import.meta.url);
fs.writeFileSync(new URL('icon-192.png', out), draw(192, 1));
fs.writeFileSync(new URL('icon-512.png', out), draw(512, 1));
fs.writeFileSync(new URL('icon-maskable-512.png', out), draw(512, 0.75));
fs.writeFileSync(new URL('apple-touch-icon.png', out), draw(180, 0.9));

/** Windows icon file with a PNG for each size. */
function ico(sizes) {
  const images = sizes.map((size) => draw(size, 1));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((size, i) => {
    const entry = 6 + 16 * i;
    head[entry] = head[entry + 1] = size % 256; // 0 stands for 256
    head.writeUInt16LE(1, entry + 4);
    head.writeUInt16LE(24, entry + 6);
    head.writeUInt32LE(images[i].length, entry + 8);
    head.writeUInt32LE(offset, entry + 12);
    offset += images[i].length;
  });
  return Buffer.concat([head, ...images]);
}

/** macOS icon file; the types name the size of the PNG. */
function icns(types) {
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.write(type, 'latin1');
    head.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([head, data]);
  };
  return chunk('icns', Buffer.concat(Object.entries(types).map(([type, size]) => chunk(type, draw(size, 1)))));
}

// Songs Hub, the program for the computer at church
const hub = new URL('../hub/assets/', import.meta.url);
fs.writeFileSync(new URL('icon.ico', hub), ico([16, 24, 32, 48, 64, 128, 256]));
fs.writeFileSync(new URL('icon.icns', hub), icns({ ic07: 128, ic08: 256, ic09: 512, ic10: 1024 }));
console.log('icons written to public/ and hub/assets/');
