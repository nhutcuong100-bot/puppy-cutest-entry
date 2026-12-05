// Draw the Cutest Puppy — "Peek-over-blanket" (panel winner, final entry)
// Pure Node stdlib: rasterizer + PNG encoder, no dependencies, no network.
// Output: <MAKEFUN_OUTPUT_DIR>/entry.png  (default /output/entry.png)
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const SS = 2; // supersample factor
const IW = W * SS;
const IH = W * SS;
const px = new Uint8Array(IW * IH * 4); // RGBA, opaque canvas

type C = [number, number, number, number]; // r,g,b,a 0..255

function blend(i: number, c: C): void {
  const a = c[3] / 255;
  if (a <= 0) return;
  if (a >= 1) {
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
    return;
  }
  const ia = 1 - a;
  px[i] = Math.round(c[0] * a + px[i] * ia);
  px[i + 1] = Math.round(c[1] * a + px[i + 1] * ia);
  px[i + 2] = Math.round(c[2] * a + px[i + 2] * ia);
  px[i + 3] = 255;
}

// design coords are 0..1024; converted to internal pixels by SS
function ellipse(cx: number, cy: number, rx: number, ry: number, rot: number, c: C): void {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const x0 = Math.max(0, Math.floor((cx - rx - 4) * SS));
  const x1 = Math.min(IW - 1, Math.ceil((cx + rx + 4) * SS));
  const y0 = Math.max(0, Math.floor((cy - ry - 4) * SS));
  const y1 = Math.min(IH - 1, Math.ceil((cy + ry + 4) * SS));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5) / SS - cx;
      const dy = (y + 0.5) / SS - cy;
      const u = dx * cos + dy * sin;
      const v = -dx * sin + dy * cos;
      const q = (u / rx) * (u / rx) + (v / ry) * (v / ry);
      if (q <= 1) blend((y * IW + x) * 4, c);
    }
  }
}

function circle(cx: number, cy: number, r: number, c: C): void {
  ellipse(cx, cy, r, r, 0, c);
}

function rrect(x: number, y: number, w: number, h: number, r: number, c: C): void {
  const x0 = Math.max(0, Math.floor(x * SS));
  const x1 = Math.min(IW - 1, Math.ceil((x + w) * SS));
  const y0 = Math.max(0, Math.floor(y * SS));
  const y1 = Math.min(IH - 1, Math.ceil((y + h) * SS));
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const pxd = (xx + 0.5) / SS;
      const pyd = (yy + 0.5) / SS;
      const cx = Math.min(Math.max(pxd, x + r), x + w - r);
      const cy = Math.min(Math.max(pyd, y + r), y + h - r);
      const dx = pxd - cx, dy = pyd - cy;
      if (dx * dx + dy * dy <= r * r) blend((yy * IW + xx) * 4, c);
    }
  }
}

function poly(pts: Array<[number, number]>, c: C): void {
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const x0 = Math.max(0, Math.floor(minX * SS));
  const x1 = Math.min(IW - 1, Math.ceil(maxX * SS));
  const y0 = Math.max(0, Math.floor(minY * SS));
  const y1 = Math.min(IH - 1, Math.ceil(maxY * SS));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const pxd = (x + 0.5) / SS;
      const pyd = (y + 0.5) / SS;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if ((yi > pyd) !== (yj > pyd) && pxd < ((xj - xi) * (pyd - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) blend((y * IW + x) * 4, c);
    }
  }
}

function line(x1: number, y1: number, x2: number, y2: number, w: number, c: C): void {
  const minX = Math.min(x1, x2) - w, maxX = Math.max(x1, x2) + w;
  const minY = Math.min(y1, y2) - w, maxY = Math.max(y1, y2) + w;
  const x0 = Math.max(0, Math.floor(minX * SS));
  const x1p = Math.min(IW - 1, Math.ceil(maxX * SS));
  const y0 = Math.max(0, Math.floor(minY * SS));
  const y1p = Math.min(IH - 1, Math.ceil(maxY * SS));
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  for (let y = y0; y <= y1p; y++) {
    for (let x = x0; x <= x1p; x++) {
      const pxd = (x + 0.5) / SS;
      const pyd = (y + 0.5) / SS;
      let t = len2 === 0 ? 0 : ((pxd - x1) * dx + (pyd - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const ex = x1 + t * dx - pxd, ey = y1 + t * dy - pyd;
      if (ex * ex + ey * ey <= (w / 2) * (w / 2)) blend((y * IW + x) * 4, c);
    }
  }
}

// soft glow: layered translucent ellipses
function glow(cx: number, cy: number, rx: number, ry: number, c: C, layers: number): void {
  for (let i = layers; i >= 1; i--) {
    const f = i / layers;
    ellipse(cx, cy, rx * f, ry * f, 0, [c[0], c[1], c[2], Math.round(c[3] * 0.35 / layers)]);
  }
}

// ---------- PNG encode ----------
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function encodePNG(w: number, h: number, rgba: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- scene: peek-over-blanket ----------
// palette
const CREAM_TOP: C = [255, 246, 232, 255];
const CREAM_BOT: C = [255, 224, 188, 255];
const FUR: C = [233, 184, 114, 255];
const FUR_DARK: C = [176, 122, 62, 255];
const FUR_LIGHT: C = [250, 226, 185, 255];
const EAR_INNER: C = [232, 164, 140, 255];
const BLANKET: C = [222, 150, 128, 255];
const BLANKET_DARK: C = [198, 120, 100, 255];
const BLANKET_LIGHT: C = [238, 178, 156, 255];
const NOSE: C = [74, 52, 42, 255];
const EYE: C = [58, 40, 32, 255];
const BLUSH: C = [244, 150, 140, 110];
const MOUTH: C = [120, 80, 60, 255];

// background: vertical gradient + soft glow
for (let y = 0; y < IH; y++) {
  const t = y / IH;
  const r = Math.round(CREAM_TOP[0] * (1 - t) + CREAM_BOT[0] * t);
  const g = Math.round(CREAM_TOP[1] * (1 - t) + CREAM_BOT[1] * t);
  const b = Math.round(CREAM_TOP[2] * (1 - t) + CREAM_BOT[2] * t);
  for (let x = 0; x < IW; x++) blend((y * IW + x) * 4, [r, g, b, 255]);
}
glow(512, 430, 420, 330, [255, 255, 255, 255], 6);

// soft shadow under head
ellipse(512, 800, 330, 42, 0, [190, 130, 90, 60]);

// ears (behind head): floppy, angled outward
ellipse(258, 470, 105, 175, 0.5, FUR_DARK);
ellipse(766, 470, 105, 175, -0.5, FUR_DARK);
ellipse(272, 490, 62, 118, 0.5, EAR_INNER);
ellipse(752, 490, 62, 118, -0.5, EAR_INNER);

// head
ellipse(512, 500, 300, 262, 0, FUR);
// forehead light patch
ellipse(512, 400, 150, 95, 0, FUR_LIGHT);
// muzzle: two overlapping light ellipses + chin
ellipse(445, 620, 118, 92, 0, FUR_LIGHT);
ellipse(579, 620, 118, 92, 0, FUR_LIGHT);
ellipse(512, 660, 105, 62, 0, FUR_LIGHT);

// eyes: big, looking up (pupils shifted up), with double highlights
for (const ex of [392, 632]) {
  circle(ex, 505, 62, [255, 255, 255, 255]); // white of eye glow ring
  circle(ex, 500, 54, EYE);
  circle(ex, 478, 20, [255, 255, 255, 255]); // big highlight
  circle(ex + 22, 522, 9, [255, 255, 255, 220]); // small highlight
  // tiny sparkle
  poly([[ex - 34, 452], [ex - 28, 458], [ex - 22, 452], [ex - 28, 446]], [255, 255, 255, 200]);
}
// eyebrows: small light tufts above eyes
ellipse(392, 420, 42, 16, -0.12, FUR_LIGHT);
ellipse(632, 420, 42, 16, 0.12, FUR_LIGHT);

// nose: rounded heart-ish triangle
poly([[512, 585], [468, 612], [478, 640], [512, 652], [546, 640], [556, 612]], NOSE);
ellipse(512, 612, 44, 26, 0, NOSE);
circle(496, 606, 8, [255, 255, 255, 160]); // nose shine

// mouth: small "w" curve under nose
line(512, 652, 512, 672, 7, MOUTH);
line(512, 672, 478, 690, 7, MOUTH);
line(512, 672, 546, 690, 7, MOUTH);
// tongue tip peeking (tiny, cute)
ellipse(512, 700, 26, 16, 0, [240, 140, 150, 255]);

// blush
ellipse(330, 610, 46, 28, 0, BLUSH);
ellipse(694, 610, 46, 28, 0, BLUSH);
// whisker dots
for (const [wx, wy] of [[352, 640], [672, 640], [368, 664], [656, 664]] as Array<[number, number]>) {
  circle(wx, wy, 5, [150, 105, 70, 130]);
}

// blanket: bottom ledge the puppy peeks over
rrect(0, 780, 1024, 244, 28, BLANKET);
rrect(0, 780, 1024, 26, 13, BLANKET_LIGHT);
// stitched edge dashes
for (let x = 24; x < 1024; x += 48) {
  line(x, 812, x + 26, 812, 6, [255, 235, 220, 200]);
}
// blanket fold shadow under top edge
rrect(0, 806, 1024, 14, 7, BLANKET_DARK);

// paws over the blanket edge
for (const pxc of [380, 644]) {
  ellipse(pxc, 792, 92, 58, 0, FUR);
  ellipse(pxc, 782, 92, 40, 0, FUR_LIGHT);
  // toe lines
  line(pxc - 34, 756, pxc - 34, 800, 6, FUR_DARK);
  line(pxc + 2, 752, pxc + 2, 802, 6, FUR_DARK);
  line(pxc + 36, 756, pxc + 36, 800, 6, FUR_DARK);
  // paw pads (tiny)
  ellipse(pxc, 806, 16, 10, 0, [214, 140, 120, 255]);
}
// tiny heart on blanket corner
poly([[916, 950], [900, 932], [908, 920], [916, 928], [924, 920], [932, 932]], [255, 255, 255, 220]);

// ---------- downsample 2x2 -> 1024 ----------
const out = Buffer.alloc(W * W * 4);
for (let y = 0; y < W; y++) {
  for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let dy = 0; dy < SS; dy++) {
      for (let dx = 0; dx < SS; dx++) {
        const i = ((y * SS + dy) * IW + (x * SS + dx)) * 4;
        r += px[i]; g += px[i + 1]; b += px[i + 2]; a += px[i + 3];
      }
    }
    const o = (y * W + x) * 4;
    out[o] = Math.round(r / 4); out[o + 1] = Math.round(g / 4);
    out[o + 2] = Math.round(b / 4); out[o + 3] = Math.round(a / 4);
  }
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const outPath = outDir + "/entry.png";
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outPath, encodePNG(W, W, out));
console.log("wrote " + outPath + " " + fs.statSync(outPath).size + " bytes");
