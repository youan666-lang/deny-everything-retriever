// Deny Everything — a golden retriever, an exploded sofa cushion,
// and the unshakeable calm of a dog who is certain nothing happened.
// The program draws the cartoon pixel by pixel (no dependencies, no
// image files) and writes a 1024x1024 PNG to /output/entry.png.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

type RGB = [number, number, number];
const INK: RGB = [58, 42, 32];
const WALL: RGB = [243, 229, 207];
const WALL_LOW: RGB = [232, 211, 178];
const FLOOR: RGB = [176, 122, 79];
const FLOOR_DARK: RGB = [150, 100, 62];
const RUG: RGB = [200, 85, 61];
const RUG_RING: RGB = [230, 170, 90];
const SOFA: RGB = [31, 122, 114];
const SOFA_DARK: RGB = [22, 92, 86];
const SOFA_LIGHT: RGB = [52, 150, 140];
const HOLE: RGB = [24, 52, 50];
const FLUFF: RGB = [255, 252, 245];
const FLUFF_SHADE: RGB = [226, 220, 205];
const GOLD: RGB = [232, 170, 74];
const GOLD_DARK: RGB = [199, 132, 46];
const GOLD_DEEP: RGB = [170, 105, 34];
const CREAM: RGB = [250, 231, 196];
const COLLAR: RGB = [190, 52, 52];
const TAG: RGB = [245, 197, 66];
const WHITE: RGB = [255, 255, 255];

function set(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fill(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = Math.max(0, y); j < Math.min(H, y + h); j++)
    for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) set(i, j, c);
}

function ellipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  c: RGB,
  rot = 0,
): void {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const ext = Math.ceil(Math.max(rx, ry)) + 2;
  for (let y = Math.floor(cy - ext); y <= cy + ext; y++) {
    for (let x = Math.floor(cx - ext); x <= cx + ext; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const u = (dx * cos + dy * sin) / rx;
      const v = (-dx * sin + dy * cos) / ry;
      if (u * u + v * v <= 1) set(x, y, c);
    }
  }
}

function outlinedEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  c: RGB,
  rot = 0,
  outline = 7,
): void {
  ellipse(cx, cy, rx + outline, ry + outline, INK, rot);
  ellipse(cx, cy, rx, ry, c, rot);
}

function rrect(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  c: RGB,
): void {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) {
      const qx = Math.max(x + r - i, 0, i - (x + w - r - 1));
      const qy = Math.max(y + r - j, 0, j - (y + h - r - 1));
      if (qx * qx + qy * qy <= r * r) set(i, j, c);
    }
  }
}

function outlinedRRect(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  c: RGB,
  outline = 7,
): void {
  rrect(x - outline, y - outline, w + outline * 2, h + outline * 2, r + outline, INK);
  rrect(x, y, w, h, r, c);
}

function poly(points: Array<[number, number]>, c: RGB): void {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x0 = Math.floor(Math.min(...xs));
  const x1 = Math.ceil(Math.max(...xs));
  const y0 = Math.floor(Math.min(...ys));
  const y1 = Math.ceil(Math.max(...ys));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (
          yi > y !== yj > y &&
          x < ((xj - xi) * (y - yi)) / (yj - yi) + xi
        )
          inside = !inside;
      }
      if (inside) set(x, y, c);
    }
  }
}

function line(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  c: RGB,
): void {
  const steps = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1)));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    ellipse(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, width / 2, width / 2, c);
  }
}

function arc(
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number,
  width: number,
  c: RGB,
): void {
  const steps = 64;
  let prev: [number, number] | null = null;
  for (let s = 0; s <= steps; s++) {
    const a = a0 + ((a1 - a0) * s) / steps;
    const p: [number, number] = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    if (prev) line(prev[0], prev[1], p[0], p[1], width, c);
    prev = p;
  }
}

// Deterministic scatter for the stuffing, so every run draws the same wreck.
let seed = 20261215;
function rand(): number {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

function fluffPuff(cx: number, cy: number, r: number): void {
  ellipse(cx + r * 0.18, cy + r * 0.3, r * 0.95, r * 0.72, FLUFF_SHADE);
  ellipse(cx - r * 0.55, cy + r * 0.12, r * 0.62, r * 0.5, FLUFF);
  ellipse(cx + r * 0.55, cy + r * 0.1, r * 0.66, r * 0.52, FLUFF);
  ellipse(cx, cy - r * 0.28, r * 0.72, r * 0.6, FLUFF);
  ellipse(cx, cy + r * 0.12, r * 0.85, r * 0.62, FLUFF);
}

function drawRoom(): void {
  fill(WALL);
  rect(0, 560, W, 90, WALL_LOW);
  rect(0, 640, W, 10, INK);
  rect(0, 650, W, H - 650, FLOOR);
  for (let i = 0; i < 7; i++) rect(0, 700 + i * 52, W, 5, FLOOR_DARK);
  for (let i = 0; i < 9; i++)
    rect(60 + i * 118 + (i % 2) * 40, 650, 5, H - 650, FLOOR_DARK);
  // Rug the wreckage has colonised.
  outlinedEllipse(512, 905, 430, 105, RUG, 0, 6);
  ellipse(512, 905, 355, 78, RUG_RING);
  ellipse(512, 905, 300, 60, RUG);
  // A picture frame knocked crooked, paw print inside.
  poly(
    [
      [118, 108],
      [318, 78],
      [338, 252],
      [138, 282],
    ],
    INK,
  );
  poly(
    [
      [134, 120],
      [306, 94],
      [322, 240],
      [150, 266],
    ],
    [250, 243, 226],
  );
  ellipse(228, 196, 34, 27, GOLD_DARK);
  for (const [x, y] of [
    [186, 152],
    [218, 138],
    [252, 140],
    [278, 158],
  ] as Array<[number, number]>)
    ellipse(x, y, 14, 18, GOLD_DARK);
  // A second frame, still straight, of nobody in particular.
  outlinedRRect(716, 84, 196, 150, 8, [250, 243, 226], 8);
  ellipse(814, 150, 52, 40, [168, 205, 196]);
  poly(
    [
      [740, 220],
      [800, 150],
      [850, 196],
      [882, 164],
      [896, 220],
    ],
    [92, 140, 120],
  );
  ellipse(862, 112, 20, 20, TAG);
}

function drawSofa(): void {
  // Legs and shadow.
  ellipse(512, 838, 430, 42, FLOOR_DARK);
  rect(150, 792, 34, 58, INK);
  rect(840, 792, 34, 58, INK);
  // Back, with the middle cushion's stuffing bursting over the top.
  outlinedRRect(118, 348, 788, 330, 64, SOFA);
  rrect(150, 380, 724, 60, 30, SOFA_LIGHT);
  line(386, 372, 386, 650, 8, SOFA_DARK);
  line(638, 372, 638, 650, 8, SOFA_DARK);
  for (const x of [252, 512, 772]) {
    ellipse(x, 470, 13, 13, SOFA_DARK);
    ellipse(x, 560, 13, 13, SOFA_DARK);
  }
  // Seat base.
  outlinedRRect(118, 640, 788, 168, 42, SOFA_DARK);
  // The two surviving seat cushions.
  outlinedRRect(150, 612, 228, 112, 34, SOFA_LIGHT);
  outlinedRRect(646, 612, 228, 112, 34, SOFA_LIGHT);
  line(168, 640, 360, 640, 6, SOFA);
  line(664, 640, 856, 640, 6, SOFA);
  // The middle cushion: a torn hole with fabric flaps peeled back.
  outlinedEllipse(512, 672, 138, 62, HOLE, 0, 6);
  poly(
    [
      [392, 636],
      [470, 596],
      [452, 668],
      [404, 690],
    ],
    SOFA_LIGHT,
  );
  poly(
    [
      [632, 636],
      [554, 596],
      [572, 668],
      [620, 690],
    ],
    SOFA_LIGHT,
  );
  poly(
    [
      [448, 716],
      [512, 668],
      [576, 716],
      [512, 742],
    ],
    SOFA,
  );
  // Arms.
  outlinedRRect(84, 478, 150, 300, 58, SOFA);
  outlinedRRect(790, 478, 150, 300, 58, SOFA);
  ellipse(159, 520, 52, 34, SOFA_LIGHT);
  ellipse(865, 520, 52, 34, SOFA_LIGHT);
  // A cushion spring that has escaped and is proud of itself.
  arc(742, 596, 30, Math.PI * 0.2, Math.PI * 2.5, 9, [120, 128, 138]);
  arc(742, 596, 17, 0, Math.PI * 2.2, 8, [150, 158, 168]);
  line(716, 622, 690, 652, 9, [120, 128, 138]);
}

function drawBurstAndFluff(): void {
  // Stuffing halo behind the dog: the explosion, frozen.
  const spikes: Array<[number, number]> = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = i % 2 === 0 ? 268 : 202;
    spikes.push([512 + r * Math.cos(a) * 1.22, 500 + r * Math.sin(a) * 0.95]);
  }
  poly(spikes, [255, 246, 220]);
  // Drifts on the sofa and floor, puffs still in the air.
  const drifts: Array<[number, number, number]> = [
    [210, 640, 54], [300, 700, 44], [724, 700, 48], [820, 636, 56],
    [160, 820, 62], [300, 872, 70], [470, 902, 76], [660, 896, 72],
    [820, 856, 64], [906, 780, 50], [118, 742, 46], [386, 806, 52],
    [640, 812, 54], [512, 842, 60],
  ];
  for (const [x, y, r] of drifts) fluffPuff(x, y, r);
  for (let i = 0; i < 26; i++) {
    const x = 70 + rand() * 884;
    const y = 120 + rand() * 560;
    if (Math.hypot(x - 512, y - 470) < 215) continue;
    fluffPuff(x, y, 15 + rand() * 24);
  }
}

function drawDog(): void {
  // Tail, curled round the wreckage like it owns the place. It does.
  arc(676, 706, 84, Math.PI * 0.85, Math.PI * 1.95, 48, INK);
  arc(676, 706, 84, Math.PI * 0.85, Math.PI * 1.95, 34, GOLD_DARK);
  // Haunches and body, sitting bolt upright in the cushion crater.
  outlinedEllipse(404, 656, 96, 84, GOLD, -0.35);
  outlinedEllipse(620, 656, 96, 84, GOLD, 0.35);
  outlinedEllipse(512, 592, 146, 160, GOLD);
  ellipse(512, 616, 96, 126, CREAM);
  // Hind paws planted on the seat either side, toes out.
  outlinedEllipse(372, 744, 62, 30, GOLD);
  outlinedEllipse(652, 744, 62, 30, GOLD);
  for (const x of [344, 372, 400, 624, 652, 680])
    line(x, 726, x, 752, 6, GOLD_DEEP);
  // Front legs straight as columns, paws together in the fluff.
  outlinedRRect(444, 584, 52, 158, 24, GOLD);
  outlinedRRect(528, 584, 52, 158, 24, GOLD);
  outlinedEllipse(470, 752, 44, 26, GOLD);
  outlinedEllipse(554, 752, 44, 26, GOLD);
  for (const x of [452, 470, 488, 536, 554, 572])
    line(x, 736, x, 760, 6, GOLD_DEEP);
  // Ears: long, darker, entirely unbothered.
  outlinedEllipse(390, 392, 54, 118, GOLD_DARK, 0.28);
  outlinedEllipse(634, 392, 54, 118, GOLD_DARK, -0.28);
  ellipse(400, 410, 27, 80, GOLD_DEEP, 0.28);
  ellipse(624, 410, 27, 80, GOLD_DEEP, -0.28);
  // Head, held high.
  outlinedEllipse(512, 382, 144, 132, GOLD);
  ellipse(512, 320, 110, 60, [240, 186, 96]);
  // Collar and tag.
  arc(512, 466, 102, Math.PI * 0.22, Math.PI * 0.78, 28, INK);
  arc(512, 466, 102, Math.PI * 0.22, Math.PI * 0.78, 18, COLLAR);
  outlinedEllipse(512, 560, 23, 23, TAG, 0, 5);
  ellipse(512, 560, 8, 8, GOLD_DEEP);
  // Muzzle, nose, and the smirk of a dog with an alibi.
  outlinedEllipse(512, 456, 82, 58, CREAM, 0, 6);
  outlinedEllipse(512, 424, 32, 22, INK, 0, 4);
  ellipse(500, 417, 10, 6, [110, 96, 88]);
  line(512, 446, 512, 468, 7, INK);
  arc(487, 456, 28, Math.PI * 0.15, Math.PI * 0.75, 8, INK);
  arc(539, 450, 32, Math.PI * 0.1, Math.PI * 0.62, 8, INK);
  // Half-lidded eyes, glancing sideways at the evidence.
  for (const cx of [452, 572]) {
    outlinedEllipse(cx, 376, 32, 28, WHITE, 0, 6);
    ellipse(cx - 11, 382, 14, 16, INK);
    ellipse(cx - 16, 376, 5, 6, WHITE);
    // The lid comes down over the top half: pure innocence.
    poly(
      [
        [cx - 36, 372],
        [cx + 36, 372],
        [cx + 28, 342],
        [cx - 28, 342],
      ],
      GOLD,
    );
    line(cx - 36, 372, cx + 36, 372, 9, INK);
  }
  // One eyebrow up. The other cannot be bothered.
  arc(452, 330, 34, Math.PI * 1.12, Math.PI * 1.78, 10, GOLD_DEEP);
  line(540, 338, 602, 332, 10, GOLD_DEEP);
  // Cheek fluff and a stuffing wig it has not noticed.
  fluffPuff(512, 252, 52);
  fluffPuff(444, 274, 36);
  fluffPuff(580, 274, 36);
  fluffPuff(408, 486, 32);
  fluffPuff(618, 494, 28);
  // One guilty puff, still in its mouth.
  fluffPuff(562, 486, 24);
}

function drawSpeech(): void {
  // The whole defence, in one bubble.
  outlinedEllipse(806, 300, 118, 74, WHITE, 0, 7);
  poly(
    [
      [716, 348],
      [664, 402],
      [756, 366],
    ],
    INK,
  );
  poly(
    [
      [722, 344],
      [680, 388],
      [748, 358],
    ],
    WHITE,
  );
  for (const x of [756, 806, 856]) ellipse(x, 300, 13, 13, INK);
}

// ---- PNG encoding (truecolour, no interlace) ----
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function encodePng(): Uint8Array {
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, W);
  view.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const png = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    png.set(p, at);
    at += p.length;
  }
  return png;
}

function main(): void {
  drawRoom();
  drawSofa();
  drawBurstAndFluff();
  drawDog();
  drawSpeech();
  const png = encodePng();
  if (png.length > 1048576) {
    throw new Error(`entry.png is ${png.length} bytes, over the 1 MiB cap`);
  }
  const targetDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");
  if (!existsSync(targetDir)) mkdirSync(targetDir, { recursive: true });
  writeFileSync(join(targetDir, "entry.png"), png, { mode: 0o644 });
}

main();
