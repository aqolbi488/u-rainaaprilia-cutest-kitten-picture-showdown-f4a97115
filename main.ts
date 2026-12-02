// Cutest Kitten Picture Showdown — program/v1 entry.
// Draws one endearing kitten moment with pure Node shapes only:
// a tiny orange tabby kitten, head tilted, huge glossy eyes crossed
// up at a butterfly perched on its nose, one paw lifted mid-reach.
// Renders at 2x supersampling, box-downsamples, and encodes PNG by hand.
// Deterministic: no Math.random, no network, no dependencies.

import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const SS = 2; // supersampling factor
const RW = W * SS;
const RH = H * SS;

type RGBA = [number, number, number, number];

// ---------- canvas (supersampled) ----------
const buf = new Uint8ClampedArray(RW * RH * 4);

function blend(px: number, py: number, c: RGBA): void {
  if (px < 0 || py < 0 || px >= RW || py >= RH) return;
  const i = (py * RW + px) * 4;
  const a = c[3] / 255;
  buf[i] = Math.round(c[0] * a + buf[i] * (1 - a));
  buf[i + 1] = Math.round(c[1] * a + buf[i + 1] * (1 - a));
  buf[i + 2] = Math.round(c[2] * a + buf[i + 2] * (1 - a));
  buf[i + 3] = Math.max(buf[i + 3], c[3]);
}

// coordinates below are in final-image space; helpers scale to render space
function fillEllipse(cx: number, cy: number, rx: number, ry: number, rot: number, c: RGBA): void {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const R = Math.max(rx, ry) + 2;
  const x0 = Math.floor((cx - R) * SS), x1 = Math.ceil((cx + R) * SS);
  const y0 = Math.floor((cy - R) * SS), y1 = Math.ceil((cy + R) * SS);
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = px / SS - cx, dy = py / SS - cy;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;
      if ((lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1) blend(px, py, c);
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGBA): void {
  fillEllipse(cx, cy, r, r, 0, c);
}

function fillTriangle(
  ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: RGBA,
): void {
  const x0 = Math.floor(Math.min(ax, bx, cx) * SS), x1 = Math.ceil(Math.max(ax, bx, cx) * SS);
  const y0 = Math.floor(Math.min(ay, by, cy) * SS), y1 = Math.ceil(Math.max(ay, by, cy) * SS);
  const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (den === 0) return;
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const x = px / SS, y = py / SS;
      const a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den;
      const b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den;
      const g = 1 - a - b;
      if (a >= 0 && b >= 0 && g >= 0) blend(px, py, c);
    }
  }
}

function thickLine(x1: number, y1: number, x2: number, y2: number, r: number, c: RGBA): void {
  const x0 = Math.floor((Math.min(x1, x2) - r - 2) * SS), x1b = Math.ceil((Math.max(x1, x2) + r + 2) * SS);
  const y0 = Math.floor((Math.min(y1, y2) - r - 2) * SS), y1b = Math.ceil((Math.max(y1, y2) + r + 2) * SS);
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  for (let py = y0; py <= y1b; py++) {
    for (let px = x0; px <= x1b; px++) {
      const x = px / SS, y = py / SS;
      let t = ((x - x1) * dx + (y - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const qx = x1 + t * dx, qy = y1 + t * dy;
      if ((x - qx) * (x - qx) + (y - qy) * (y - qy) <= r * r) blend(px, py, c);
    }
  }
}

// ---------- palette ----------
const BG_TOP: RGBA = [255, 243, 222, 255];
const BG_BOT: RGBA = [255, 214, 178, 255];
const GROUND: RGBA = [255, 230, 198, 255];
const SHADOW: RGBA = [214, 150, 110, 110];
const FUR: RGBA = [245, 166, 91, 255];       // warm orange tabby
const FUR_DARK: RGBA = [224, 123, 57, 255];  // stripes
const FUR_LIGHT: RGBA = [255, 201, 140, 255];
const CREAM: RGBA = [255, 246, 232, 255];    // muzzle / chest
const PINK: RGBA = [255, 159, 178, 255];
const PINK_DARK: RGBA = [242, 109, 141, 255];
const NOSE: RGBA = [255, 122, 152, 255];
const EYE_WHITE: RGBA = [255, 255, 255, 255];
const IRIS: RGBA = [58, 122, 96, 255];       // green
const PUPIL: RGBA = [38, 28, 24, 255];
const WHISKER: RGBA = [120, 84, 60, 200];
const BLUSH: RGBA = [255, 158, 158, 120];
const BUTTERFLY: RGBA = [74, 163, 223, 255];
const BUTTERFLY_D: RGBA = [43, 108, 176, 255];
const BUTTERFLY_B: RGBA = [58, 48, 70, 255];

// ---------- background: warm vertical gradient + soft glow ----------
for (let py = 0; py < RH; py++) {
  const t = py / (RH - 1);
  const r = Math.round(BG_TOP[0] + (BG_BOT[0] - BG_TOP[0]) * t);
  const g = Math.round(BG_TOP[1] + (BG_BOT[1] - BG_TOP[1]) * t);
  const b = Math.round(BG_TOP[2] + (BG_BOT[2] - BG_TOP[2]) * t);
  for (let px = 0; px < RW; px++) {
    const i = (py * RW + px) * 4;
    buf[i] = r; buf[i + 1] = g; buf[i + 2] = b; buf[i + 3] = 255;
  }
}
// soft sun glow behind the kitten
fillCircle(512, 430, 380, [255, 238, 200, 70]);
fillCircle(512, 430, 290, [255, 242, 210, 70]);

// ground + shadow
fillEllipse(512, 920, 520, 130, 0, GROUND);
fillEllipse(512, 885, 320, 62, 0, SHADOW);

// ---------- tail curling around the right side ----------
fillEllipse(800, 800, 150, 62, -0.35, FUR);
fillEllipse(880, 760, 70, 46, -0.5, FUR_LIGHT);
fillEllipse(845, 782, 26, 40, -0.4, FUR_DARK);

// ---------- body (sitting, front facing) ----------
fillEllipse(512, 740, 250, 215, 0, FUR);
fillEllipse(512, 770, 165, 150, 0, CREAM); // chest patch
// body side stripes
fillEllipse(315, 700, 34, 70, 0.3, FUR_DARK);
fillEllipse(709, 700, 34, 70, -0.3, FUR_DARK);
fillEllipse(300, 790, 30, 58, 0.35, FUR_DARK);
fillEllipse(724, 790, 30, 58, -0.35, FUR_DARK);

// ---------- head (big, tilted slightly) ----------
const HX = 512, HY = 430, HRX = 265, HRY = 235, HROT = -0.06;
// ears first (behind head)
fillTriangle(HX - 235, HY - 140, HX - 130, HY - 275, HX - 40, HY - 170, FUR);
fillTriangle(HX + 235, HY - 140, HX + 130, HY - 275, HX + 40, HY - 170, FUR);
fillTriangle(HX - 200, HY - 152, HX - 135, HY - 238, HX - 68, HY - 172, PINK);
fillTriangle(HX + 200, HY - 152, HX + 135, HY - 238, HX + 68, HY - 172, PINK);
// head base
fillEllipse(HX, HY, HRX, HRY, HROT, FUR);
// forehead tabby stripes (soft, short)
fillEllipse(HX - 78, HY - 180, 17, 40, 0.18, [224, 123, 57, 190]);
fillEllipse(HX, HY - 192, 19, 44, 0, [224, 123, 57, 190]);
fillEllipse(HX + 78, HY - 180, 17, 40, -0.18, [224, 123, 57, 190]);
// cheek patches (light)
fillEllipse(HX - 175, HY + 60, 78, 66, 0.2, FUR_LIGHT);
fillEllipse(HX + 175, HY + 60, 78, 66, -0.2, FUR_LIGHT);
// muzzle
fillEllipse(HX, HY + 118, 128, 84, 0, CREAM);
fillEllipse(HX - 58, HY + 104, 62, 52, 0, CREAM);
fillEllipse(HX + 58, HY + 104, 62, 52, 0, CREAM);

// ---------- eyes: huge, glossy, crossed up toward the nose ----------
function eye(cx: number, cy: number, lookX: number, lookY: number): void {
  fillEllipse(cx, cy, 62, 74, 0, EYE_WHITE);
  fillEllipse(cx + lookX, cy + lookY, 44, 54, 0, IRIS);
  fillEllipse(cx + lookX, cy + lookY, 27, 36, 0, PUPIL);
  fillCircle(cx + lookX - 12, cy + lookY - 18, 13, EYE_WHITE);
  fillCircle(cx + lookX + 10, cy + lookY + 14, 6, EYE_WHITE);
}
eye(HX - 112, HY - 8, 30, 20);  // left eye crossed in + down toward the butterfly
eye(HX + 112, HY - 8, -30, 20); // right eye crossed in + down toward the butterfly

// ---------- nose + mouth ----------
fillEllipse(HX, HY + 96, 30, 20, 0, NOSE);
fillCircle(HX - 9, HY + 90, 6, [255, 205, 218, 255]);
thickLine(HX, HY + 114, HX, HY + 126, 4, PINK_DARK);
// omega mouth: two small downward arcs
thickLine(HX, HY + 126, HX - 16, HY + 138, 4, PINK_DARK);
thickLine(HX - 16, HY + 138, HX - 36, HY + 134, 4, PINK_DARK);
thickLine(HX, HY + 126, HX + 16, HY + 138, 4, PINK_DARK);
thickLine(HX + 16, HY + 138, HX + 36, HY + 134, 4, PINK_DARK);

// blush cheeks
fillEllipse(HX - 185, HY + 108, 46, 28, 0.1, BLUSH);
fillEllipse(HX + 185, HY + 108, 46, 28, -0.1, BLUSH);

// whiskers
thickLine(HX - 120, HY + 110, HX - 300, HY + 88, 3.2, WHISKER);
thickLine(HX - 120, HY + 128, HX - 300, HY + 132, 3.2, WHISKER);
thickLine(HX - 116, HY + 144, HX - 285, HY + 172, 3.2, WHISKER);
thickLine(HX + 120, HY + 110, HX + 300, HY + 88, 3.2, WHISKER);
thickLine(HX + 120, HY + 128, HX + 300, HY + 132, 3.2, WHISKER);
thickLine(HX + 116, HY + 144, HX + 285, HY + 172, 3.2, WHISKER);

// ---------- butterfly perched on the nose ----------
const BX = HX, BY = HY + 58;
// wings
fillEllipse(BX - 52, BY - 26, 54, 34, -0.6, BUTTERFLY);
fillEllipse(BX + 52, BY - 26, 54, 34, 0.6, BUTTERFLY);
fillEllipse(BX - 38, BY + 8, 38, 24, 0.5, BUTTERFLY_D);
fillEllipse(BX + 38, BY + 8, 38, 24, -0.5, BUTTERFLY_D);
// wing dots
fillCircle(BX - 66, BY - 38, 9, EYE_WHITE);
fillCircle(BX + 66, BY - 38, 9, EYE_WHITE);
fillCircle(BX - 44, BY - 12, 6, EYE_WHITE);
fillCircle(BX + 44, BY - 12, 6, EYE_WHITE);
// body + head + antennae
fillEllipse(BX, BY - 6, 11, 30, 0, BUTTERFLY_B);
fillCircle(BX, BY - 38, 12, BUTTERFLY_B);
thickLine(BX - 4, BY - 48, BX - 30, BY - 74, 3, BUTTERFLY_B);
thickLine(BX + 4, BY - 48, BX + 30, BY - 74, 3, BUTTERFLY_B);
fillCircle(BX - 31, BY - 75, 5, BUTTERFLY_B);
fillCircle(BX + 31, BY - 75, 5, BUTTERFLY_B);

// ---------- paws: one lifted mid-reach toward the butterfly, one down ----------
// lifted left paw reaching up
fillEllipse(338, 600, 58, 120, 0.55, FUR);
fillEllipse(292, 508, 52, 60, 0.4, FUR);
fillEllipse(292, 508, 30, 34, 0.4, CREAM);
// toe beans on the lifted paw
fillCircle(276, 482, 8, PINK);
fillCircle(296, 472, 8, PINK);
fillCircle(314, 480, 8, PINK);
fillEllipse(294, 502, 14, 11, 0, PINK);
// sitting front paws
fillEllipse(440, 918, 66, 34, 0, FUR);
fillEllipse(584, 918, 66, 34, 0, FUR);
fillEllipse(440, 922, 40, 20, 0, CREAM);
fillEllipse(584, 922, 40, 20, 0, CREAM);
thickLine(424, 906, 424, 930, 3, FUR_DARK);
thickLine(456, 906, 456, 930, 3, FUR_DARK);
thickLine(568, 906, 568, 930, 3, FUR_DARK);
thickLine(600, 906, 600, 930, 3, FUR_DARK);

// ---------- downsample 2x (box filter) ----------
const out = new Uint8Array(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let dy = 0; dy < SS; dy++) {
      for (let dx = 0; dx < SS; dx++) {
        const i = ((y * SS + dy) * RW + (x * SS + dx)) * 4;
        r += buf[i]; g += buf[i + 1]; b += buf[i + 2]; a += buf[i + 3];
      }
    }
    const n = SS * SS;
    const o = (y * W + x) * 4;
    out[o] = Math.round(r / n);
    out[o + 1] = Math.round(g / n);
    out[o + 2] = Math.round(b / n);
    out[o + 3] = Math.round(a / n);
  }
}

// ---------- PNG encode by hand ----------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, Buffer.from(data)])), 0);
  return Buffer.concat([len, typeBuf, Buffer.from(data), crc]);
}

// scanlines with filter byte 0
const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0;
  Buffer.from(out.buffer, y * W * 4, W * 4).copy(raw, y * (1 + W * 4) + 1);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;  // bit depth
ihdr[9] = 6;  // RGBA
ihdr[10] = 0; // compression
ihdr[11] = 0; // filter
ihdr[12] = 0; // interlace

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", new Uint8Array(0)),
]);

mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", png);
console.log(`wrote /output/entry.png ${png.length} bytes`);
