'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function createSolidPng(width, height, rgba = [59, 130, 246, 255]) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const rowSize = 1 + width * 4;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0; // filter type None
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 4;
      raw[px] = rgba[0];
      raw[px + 1] = rgba[1];
      raw[px + 2] = rgba[2];
      raw[px + 3] = rgba[3];
    }
  }

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createCampusSvg(title = 'CampusCircle') {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100" viewBox="0 0 160 100">',
    '  <defs>',
    '    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">',
    '      <stop offset="0%" stop-color="#2563eb"/>',
    '      <stop offset="100%" stop-color="#10b981"/>',
    '    </linearGradient>',
    '  </defs>',
    '  <rect width="160" height="100" rx="12" fill="url(#g)"/>',
    '  <circle cx="42" cy="44" r="18" fill="#ffffff" fill-opacity="0.9"/>',
    `  <text x="72" y="55" font-family="sans-serif" font-size="13" font-weight="bold" fill="#ffffff">${title}</text>`,
    '</svg>',
    '',
  ].join('\n');
}

function createMinimalMp4Buffer() {
  // Minimal valid ISO Base Media File Format header (ftyp + free) so MIME/file extension checks succeed cleanly
  const ftyp = Buffer.from([
    0x00, 0x00, 0x00, 0x18, // size 24
    0x66, 0x74, 0x79, 0x70, // 'ftyp'
    0x69, 0x73, 0x6f, 0x6d, // 'isom'
    0x00, 0x00, 0x02, 0x00, // minor version
    0x69, 0x73, 0x6f, 0x6d, // 'isom'
    0x6d, 0x70, 0x34, 0x31, // 'mp41'
  ]);
  const freeBox = Buffer.from([
    0x00, 0x00, 0x00, 0x10,
    0x66, 0x72, 0x65, 0x65, // 'free'
    0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00,
  ]);
  return Buffer.concat([ftyp, freeBox]);
}

function createTempAssets() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-e2e-assets-'));

  const avatarPng = path.join(dir, 'avatar-sample.png');
  const photoPng1 = path.join(dir, 'campus-photo-1.png');
  const photoPng2 = path.join(dir, 'campus-photo-2.png');
  const photoPng3 = path.join(dir, 'campus-photo-3.png');
  const campusSvg = path.join(dir, 'campus-banner.svg');
  const videoMp4 = path.join(dir, 'campus-clip.mp4');
  const invalidTxt = path.join(dir, 'not-an-image.txt');

  fs.writeFileSync(avatarPng, createSolidPng(64, 64, [37, 99, 235, 255]));
  fs.writeFileSync(photoPng1, createSolidPng(120, 90, [16, 185, 129, 255]));
  fs.writeFileSync(photoPng2, createSolidPng(120, 90, [245, 158, 11, 255]));
  fs.writeFileSync(photoPng3, createSolidPng(120, 90, [239, 68, 68, 255]));
  fs.writeFileSync(campusSvg, createCampusSvg('CampusCircle'), 'utf8');
  fs.writeFileSync(videoMp4, createMinimalMp4Buffer());
  fs.writeFileSync(invalidTxt, 'This is plain text, not an image or video.\n', 'utf8');

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup
    }
  };

  return {
    dir,
    avatarPng,
    photoPng1,
    photoPng2,
    photoPng3,
    campusSvg,
    videoMp4,
    invalidTxt,
    cleanup,
  };
}

module.exports = {
  createSolidPng,
  createCampusSvg,
  createMinimalMp4Buffer,
  createTempAssets,
};
