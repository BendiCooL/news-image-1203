// News Image 3 December 2026 — "The World in One Picture"
// A program that draws one newspaper-style front page summarising the
// world news of Thursday 3 December 2026 and writes it to /output/entry.png.
// Written from scratch in this session: own 5x7 bitmap font, own drawing
// primitives, own PNG encoder (zlib from Node stdlib for compression).
// Deterministic: no clock, no randomness, no network. Two runs are
// byte-identical.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1000;
const H = 1000;

// ---------- palette ----------
type RGB = [number, number, number];
const PAPER: RGB = [245, 239, 224];
const NAVY: RGB = [22, 35, 63];
const GOLD: RGB = [201, 162, 39];
const WHITE: RGB = [255, 255, 255];
const INK: RGB = [26, 26, 26];
const MUTED: RGB = [90, 90, 90];
const RED: RGB = [176, 58, 46];
const DARKNAVY: RGB = [31, 56, 100];
const SAFFRON: RGB = [214, 106, 24];
const BLUE: RGB = [36, 113, 163];
const SLATE: RGB = [44, 62, 80];
const GREY: RGB = [93, 109, 126];
const SKY: RGB = [174, 214, 241];
const LIGHTBLUE: RGB = [214, 234, 248];
const GREEN: RGB = [39, 174, 96];
const SAND: RGB = [237, 220, 180];

// ---------- framebuffer ----------
const fb = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  fb[i * 3] = PAPER[0];
  fb[i * 3 + 1] = PAPER[1];
  fb[i * 3 + 2] = PAPER[2];
}

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  fb[i] = c[0];
  fb[i + 1] = c[1];
  fb[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 3;
      fb[i] = c[0];
      fb[i + 1] = c[1];
      fb[i + 2] = c[2];
    }
  }
}

function hline(x0: number, x1: number, y: number, c: RGB): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) setPx(x, y, c);
}

function vline(x: number, y0: number, y1: number, c: RGB): void {
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) setPx(x, y, c);
}

// Bresenham line.
function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    setPx(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function thickLine(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
  const half = Math.floor(t / 2);
  for (let d = -half; d <= half; d++) {
    line(x0 + d, y0, x1 + d, y1, c);
    line(x0, y0 + d, x1, y1 + d, c);
  }
}

// Filled circle (midpoint scanline).
function circle(cx: number, cy: number, r: number, c: RGB): void {
  for (let dy = -r; dy <= r; dy++) {
    const dx = Math.floor(Math.sqrt(r * r - dy * dy));
    hline(cx - dx, cx + dx, cy + dy, c);
  }
}

// Circle outline, 1px.
function circleOutline(cx: number, cy: number, r: number, c: RGB): void {
  for (let a = 0; a < 360; a += 1) {
    const rad = (a * Math.PI) / 180;
    setPx(Math.round(cx + r * Math.cos(rad)), Math.round(cy + r * Math.sin(rad)), c);
  }
}

// Filled triangle via scanline interpolation.
function triangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minY = Math.max(0, Math.min(y0, y1, y2));
  const maxY = Math.min(H - 1, Math.max(y0, y1, y2));
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges: Array<[number, number, number, number]> = [
      [x0, y0, x1, y1],
      [x1, y1, x2, y2],
      [x2, y2, x0, y0],
    ];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        const t = (y - ay) / (by - ay);
        xs.push(Math.round(ax + t * (bx - ax)));
      }
    }
    if (xs.length >= 2) {
      xs.sort((a, b) => a - b);
      hline(xs[0], xs[xs.length - 1], y, c);
    }
  }
}

// Five-point star centred at (cx, cy), outer radius r, inner radius r*0.45.
function star(cx: number, cy: number, r: number, c: RGB): void {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const ang = (i * Math.PI) / 5 - Math.PI / 2;
    pts.push([Math.round(cx + rad * Math.cos(ang)), Math.round(cy + rad * Math.sin(ang))]);
  }
  for (let i = 1; i < 9; i++) {
    triangle(pts[0][0], pts[0][1], pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], c);
  }
}

// ---------- CRC32 (for PNG chunks) ----------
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

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

// Encode the framebuffer as a PNG (filter 0 on every scanline).
function encodePng(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(fb.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- 5x7 bitmap font ----------
// Each glyph is 7 rows; each row is a 5-bit number, bit 4 = leftmost pixel.
// Only uppercase letters, digits and common punctuation are needed: all
// text in the picture is set in capitals, poster style.
const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04],
  "'": [0x04, 0x04, 0x08, 0x00, 0x00, 0x00, 0x00],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  ",": [0x00, 0x00, 0x00, 0x00, 0x0c, 0x04, 0x08],
  "-": [0x00, 0x00, 0x00, 0x0e, 0x00, 0x00, 0x00],
  ".": [0x00, 0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c],
  "/": [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  ":": [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x0c, 0x00],
  ";": [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x04, 0x08],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x00, 0x04],
  "&": [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  "%": [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  "+": [0x00, 0x04, 0x04, 0x1f, 0x04, 0x04, 0x00],
  "=": [0x00, 0x00, 0x1f, 0x00, 0x1f, 0x00, 0x00],
  _: [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1f],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
};

// One glyph is 5 units wide plus 1 unit of spacing: 6 units per character.
function textWidth(s: string, scale: number): number {
  if (s.length === 0) return 0;
  return s.length * 6 * scale - scale;
}

function drawChar(x: number, y: number, ch: string, scale: number, c: RGB): void {
  const g = FONT[ch] ?? FONT["?"]!;
  for (let row = 0; row < 7; row++) {
    const bits = g[row]!;
    for (let col = 0; col < 5; col++) {
      if (bits & (1 << (4 - col))) {
        fillRect(x + col * scale, y + row * scale, scale, scale, c);
      }
    }
  }
}

function drawText(x: number, y: number, s: string, scale: number, c: RGB): void {
  const up = s.toUpperCase();
  for (let i = 0; i < up.length; i++) {
    drawChar(x + i * 6 * scale, y, up[i]!, scale, c);
  }
}

function drawTextCentered(cx: number, y: number, s: string, scale: number, c: RGB): void {
  drawText(cx - Math.floor(textWidth(s, scale) / 2), y, s, scale, c);
}

// Greedy word wrap; returns at most maxLines lines (drops the rest).
function wrapText(s: string, scale: number, maxWidth: number, maxLines: number): string[] {
  const words = s.toUpperCase().split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur === "" ? w : cur + " " + w;
    if (textWidth(next, scale) <= maxWidth || cur === "") {
      cur = next;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines.slice(0, maxLines);
}

// ---------- panel scenes ----------
// Each scene is drawn inside a box (x, y, w, h) and is a simple iconic
// drawing: a gate, a bust, a parliament dome, a boat, a skyline, papers.

// Panel 1 — Kim in Beijing: a red gate under a red flag, yellow stars.
function sceneBeijing(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, LIGHTBLUE);
  // ground
  fillRect(x, y + h - 18, w, 18, SAND);
  // flag pole + flag
  fillRect(x + 28, y + 8, 4, h - 26, INK);
  triangle(x + 32, y + 8, x + 32, y + 30, x + 66, y + 19, RED);
  star(x + 44, y + 19, 6, GOLD);
  // gate: red walls, yellow roof, two columns, dark door
  const gx = x + w - 150;
  const gy = y + 34;
  fillRect(gx, gy, 120, 8, GOLD); // roof base
  triangle(gx - 8, gy, gx + 60, gy - 22, gx + 128, gy, RED); // roof
  fillRect(gx, gy + 8, 120, h - 34 - 26, RED);
  fillRect(gx + 10, gy + 8, 8, h - 34 - 26, GOLD);
  fillRect(gx + 102, gy + 8, 8, h - 34 - 26, GOLD);
  fillRect(gx + 46, gy + 28, 28, h - 34 - 46, NAVY); // door
  star(gx + 60, gy + 20, 7, GOLD);
  // two small figures shaking hands
  circle(x + 150, y + h - 44, 9, INK);
  fillRect(x + 143, y + h - 36, 14, 20, INK);
  circle(x + 186, y + h - 44, 9, RED);
  fillRect(x + 179, y + h - 36, 14, 20, RED);
  line(x + 157, y + h - 30, x + 179, y + h - 30, INK);
}

// Panel 2 — Buffett dies at 96: bust silhouette on a gold disc, rising chart.
function sceneBuffett(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [250, 243, 205]);
  circle(x + 130, y + 52, 44, GOLD);
  // bust: head + shoulders + tie
  circle(x + 130, y + 44, 20, NAVY);
  triangle(x + 108, y + 96, x + 152, y + 96, x + 130, y + 62, NAVY);
  triangle(x + 126, y + 68, x + 134, y + 68, x + 130, y + 92, RED);
  // rising chart bottom right
  const bx = x + 210;
  const by = y + h - 16;
  line(bx, by, bx + 34, by - 22, GREEN);
  line(bx + 34, by - 22, bx + 62, by - 30, GREEN);
  line(bx + 62, by - 30, bx + 96, by - 52, GREEN);
  line(bx + 96, by - 52, bx + 130, by - 62, GREEN);
  triangle(bx + 130, by - 62, bx + 118, by - 62, bx + 130, by - 74, GREEN);
  line(bx, by, bx + 140, by, INK);
}

// Panel 3 — India expands parliament: domed building + tricolour band.
function sceneIndia(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [253, 245, 230]);
  const bx = x + 40;
  const by = y + h - 22;
  // dome
  circle(bx + 110, by - 34, 34, SAFFRON);
  fillRect(bx + 76, by - 34, 68, 34, SAFFRON);
  fillRect(bx + 104, by - 66, 12, 32, SAFFRON);
  circle(bx + 110, by - 68, 6, GOLD);
  // main block + columns
  fillRect(bx, by - 34, 220, 34, [232, 214, 180]);
  for (let i = 0; i < 6; i++) {
    fillRect(bx + 12 + i * 36, by - 30, 10, 30, WHITE);
  }
  // tricolour band at the bottom
  fillRect(x, y + h - 22, w, 8, [255, 153, 51]);
  fillRect(x, y + h - 14, w, 7, WHITE);
  fillRect(x, y + h - 7, w, 7, [19, 136, 8]);
}

// Panel 4 — Boat sinks off Mauritania: waves, tilted boat, life ring.
function sceneBoat(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, SKY);
  // sun (left, clear of the boat mast)
  circle(x + 44, y + 22, 14, GOLD);
  // sea
  fillRect(x, y + 52, w, h - 52, BLUE);
  for (let r = 0; r < 3; r++) {
    const wy = y + 62 + r * 14;
    for (let px = x; px < x + w; px += 2) {
      const yy = wy + Math.round(3 * Math.sin((px - x) / 14 + r * 2));
      setPx(px, yy, WHITE);
      setPx(px, yy + 1, WHITE);
    }
  }
  // tilted hull
  const hx = x + 70;
  const hy = y + 66;
  triangle(hx, hy, hx + 150, hy - 22, hx + 132, hy + 6, [120, 72, 20]);
  triangle(hx, hy, hx + 132, hy + 6, hx + 18, hy + 6, [120, 72, 20]);
  // mast + flag
  line(hx + 66, hy - 14, hx + 66, hy - 44, INK);
  triangle(hx + 66, hy - 44, hx + 66, hy - 30, hx + 92, hy - 37, RED);
  // life ring
  circleOutline(x + w - 64, y + h - 34, 16, [255, 69, 0]);
  circleOutline(x + w - 64, y + h - 34, 15, [255, 69, 0]);
  circleOutline(x + w - 64, y + h - 34, 8, [255, 69, 0]);
}

// Panel 5 — Strikes hit Kyiv: skyline, cracked tower, smoke, blast star.
function sceneKyiv(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [235, 222, 200]);
  const base = y + h - 14;
  // buildings
  fillRect(x + 30, base - 46, 52, 46, SLATE);
  fillRect(x + 96, base - 70, 56, 70, GREY);
  fillRect(x + 166, base - 38, 48, 38, SLATE);
  fillRect(x + 228, base - 58, 54, 58, GREY);
  // windows
  for (let i = 0; i < 3; i++) {
    fillRect(x + 40 + i * 14, base - 38, 6, 8, GOLD);
    fillRect(x + 106 + i * 16, base - 60, 6, 8, GOLD);
  }
  // crack down the tall tower
  line(x + 118, base - 70, x + 126, base - 52, INK);
  line(x + 126, base - 52, x + 116, base - 34, INK);
  line(x + 116, base - 34, x + 126, base - 14, INK);
  // smoke
  circle(x + 124, base - 82, 12, GREY);
  circle(x + 138, base - 94, 10, [120, 120, 120]);
  circle(x + 112, base - 96, 9, [120, 120, 120]);
  // blast star
  star(x + 250, y + 26, 16, [255, 128, 0]);
  star(x + 250, y + 26, 8, GOLD);
}

// Panel 6 — Epstein files: paper stack + magnifier + check mark.
function sceneFiles(x: number, y: number, w: number, h: number): void {
  fillRect(x, y, w, h, [226, 233, 240]);
  // three stacked papers
  for (let i = 0; i < 3; i++) {
    const px = x + 40 + i * 26;
    const py = y + 14 + i * 8;
    fillRect(px, py, 150, 66, WHITE);
    fillRect(px, py, 150, 3, NAVY);
    for (let r = 0; r < 4; r++) {
      fillRect(px + 12, py + 14 + r * 12, 110 - r * 18, 4, MUTED);
    }
  }
  // magnifier over the top paper
  circleOutline(x + 300, y + 44, 26, INK);
  circleOutline(x + 300, y + 44, 25, INK);
  line(x + 318, y + 62, x + 344, y + 88, INK);
  line(x + 320, y + 60, x + 346, y + 86, INK);
  // big green check
  thickLine(x + 292, y + 46, x + 302, y + 58, 4, GREEN);
  thickLine(x + 302, y + 58, x + 322, y + 30, 4, GREEN);
}

// ---------- page layout ----------
// 1000x1000. Header band 0..140. Six panels in a 2x3 grid starting at
// y=156 (panel 476x248, gutters 16/12). Footer strip 936..1000.

function drawHeader(): void {
  fillRect(0, 0, W, 140, NAVY);
  fillRect(0, 140, W, 4, GOLD);
  drawTextCentered(W / 2, 26, "3 DECEMBER 2026", 7, WHITE);
  drawTextCentered(W / 2, 96, "THE WORLD IN ONE PICTURE", 3, GOLD);
}

// One story panel: coloured top strip, scene, title lines, body lines.
function drawPanel(
  col: number,
  row: number,
  accent: RGB,
  tag: string,
  scene: (x: number, y: number, w: number, h: number) => void,
  title: string[],
  body: string,
): void {
  const x0 = 16 + col * (476 + 16);
  const y0 = 156 + row * (248 + 12);
  fillRect(x0, y0, 476, 248, WHITE);
  fillRect(x0, y0, 476, 8, accent);
  scene(x0 + 14, y0 + 8, 448, 100);
  // tag chip, top right of the scene area (drawn after the scene)
  const tagW = textWidth(tag, 2) + 16;
  fillRect(x0 + 476 - tagW - 10, y0 + 16, tagW, 20, accent);
  drawText(x0 + 476 - tagW - 10 + 8, y0 + 20, tag, 2, WHITE);
  // title lines, scale 4
  for (let i = 0; i < title.length; i++) {
    drawText(x0 + 14, y0 + 118 + i * 32, title[i]!, 4, INK);
  }
  // body, wrapped, scale 3, at most 2 lines
  const lines = wrapText(body, 3, 448, 2);
  for (let i = 0; i < lines.length; i++) {
    drawText(x0 + 14, y0 + 188 + i * 24, lines[i]!, 3, MUTED);
  }
}

// ---------- main ----------
function main(): void {
  drawHeader();

  drawPanel(0, 0, RED, "CHINA", sceneBeijing, ["KIM IN BEIJING"], "First state visit in 15 years, meets Xi");
  drawPanel(1, 0, DARKNAVY, "USA", sceneBuffett, ["BUFFETT DIES AT 96"], "Berkshire Hathaway investor, 1930-2026");
  drawPanel(0, 1, SAFFRON, "INDIA", sceneIndia, ["INDIA EXPANDS", "PARLIAMENT 790-850"], "Delimitation Bill: 33% quota for women");
  drawPanel(1, 1, BLUE, "AFRICA", sceneBoat, ["BOAT SINKS OFF", "MAURITANIA"], "Migrant boat sinks, 224 dead");
  drawPanel(0, 2, SLATE, "UKRAINE", sceneKyiv, ["STRIKES HIT KYIV"], "17-25 killed, German embassy damaged");
  drawPanel(1, 2, GREY, "USA", sceneFiles, ["EPSTEIN FILES"], "House votes 419-4 to release the files");

  // Footer: navy strip with the remaining stories (3 lines, scale 2,
  // 16px line pitch so the 14px glyphs never touch).
  fillRect(0, 928, W, 72, NAVY);
  drawText(16, 932, "ALSO IN THE NEWS:", 2, GOLD);
  const rest =
    "Oxford word of the year is 'slopaganda' - Gukesh draws Game 7, still trails - November first month 2C above pre-industrial - 41 elephants die in Botswana - India-NZ Test drawn - UAE quits Sudan peace group";
  const flines = wrapText(rest, 2, W - 32, 3);
  for (let i = 0; i < flines.length; i++) {
    drawText(16, 950 + i * 16, flines[i]!, 2, WHITE);
  }

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  // Never delete the output directory itself (it is a grader mount point):
  // only create it if missing and write the file inside it.
  fs.mkdirSync(outDir, { recursive: true });
  const png = encodePng();
  fs.writeFileSync(path.join(outDir, "entry.png"), png);
}

main();
