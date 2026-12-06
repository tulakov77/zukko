// Belgilarni PNG qilib chizadi (tashqi kutubxonasiz): node tools/make_icons.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const BG = [0x24, 0x40, 0xB3], FG = [0xFF, 0xE5, 0x5C];
// «Z» harfi, 512 lik maydonda
const Z = [[150, 128], [362, 128], [362, 176], [226, 336], [362, 336], [362, 384], [150, 384], [150, 336], [286, 176], [150, 176]];

function inPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inRound(x, y, r) {
  const cx = x < r ? r : x > 512 - r ? 512 - r : x, cy = y < r ? r : y > 512 - r ? 512 - r : y;
  return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r;
}
function crc(buf) { return zlib.crc32(buf) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(body));
  return Buffer.concat([len, body, c]);
}
function png(size, radius, scale) {
  const SS = 4, row = size * 4 + 1, raw = Buffer.alloc(row * size);
  const pts = Z.map(p => [256 + (p[0] - 256) * scale, 256 + (p[1] - 256) * scale]);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let a = 0, f = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const u = (x + (sx + 0.5) / SS) * 512 / size, v = (y + (sy + 0.5) / SS) * 512 / size;
        if (radius < 0 || inRound(u, v, radius)) { a++; if (inPoly(u, v, pts)) f++; }
      }
      const o = y * row + 1 + x * 4, n = SS * SS, t = a ? f / a : 0;
      raw[o] = Math.round(BG[0] + (FG[0] - BG[0]) * t);
      raw[o + 1] = Math.round(BG[1] + (FG[1] - BG[1]) * t);
      raw[o + 2] = Math.round(BG[2] + (FG[2] - BG[2]) * t);
      raw[o + 3] = Math.round(255 * a / n);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))
  ]);
}

const dir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(dir, { recursive: true });
[['icon-192.png', 192, 112, 1], ['icon-512.png', 512, 112, 1], ['icon-180.png', 180, -1, 0.86], ['maskable-512.png', 512, -1, 0.7]]
  .forEach(([name, size, radius, scale]) => {
    fs.writeFileSync(path.join(dir, name), png(size, radius, scale));
    console.log(name, size);
  });
