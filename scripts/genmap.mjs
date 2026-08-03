// Generator peta M1 v2 — "Kantor yang Lupa" (Agen M)
// Menulis Tiled JSON 1.10 (finite, orthogonal) ke public/maps/office.tmj, memakai tileset
// asli LimeZu (lihat scripts/tilecatalog.mjs). Geometri (collision + zones) DIJAMIN identik
// dengan v1 lewat pemuatan office.tmj lama + assert deep-equal sebelum menulis apa pun.
// Jalankan: node scripts/genmap.mjs

import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOM_BUILDER, INTERIORS } from './tilecatalog.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const OUT_PATH = join(ROOT, 'public', 'maps', 'office.tmj');
const ASSETS_DIR = join(ROOT, 'public', 'assets');

const WIDTH = 40;
const HEIGHT = 30;
const TILE = 16;
const SIZE = WIDTH * HEIGHT;

// Skema lama (frozen): nilai placeholder dipakai HANYA di layer collision (bukan gid tileset).
const GID_WALL = 2;
const GID_FURN_BELOW = 3;

function idx(tx, ty) {
  return ty * WIDTH + tx;
}

/* ------------------------------------------------------------------ *
 * 0. Baca dimensi PNG asli dari header IHDR (tanpa dependency)
 * ------------------------------------------------------------------ */

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngDims(path) {
  if (!existsSync(path)) throw new Error(`PNG tidak ditemukan: ${path}`);
  const buf = readFileSync(path);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error(`${path}: bukan file PNG yang sah (signature salah).`);
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

const rbPngPath = join(ASSETS_DIR, ROOM_BUILDER.image);
const inPngPath = join(ASSETS_DIR, INTERIORS.image);
const rbDims = readPngDims(rbPngPath);
const inDims = readPngDims(inPngPath);

if (rbDims.width !== 272 || rbDims.height !== 368) {
  throw new Error(
    `Room_Builder_free_16x16.png: dimensi nyata ${rbDims.width}x${rbDims.height}, diharapkan 272x368.`
  );
}
if (inDims.width !== 256 || inDims.height !== 1424) {
  throw new Error(
    `Interiors_free_16x16.png: dimensi nyata ${inDims.width}x${inDims.height}, diharapkan 256x1424.`
  );
}

const RB_COLUMNS = rbDims.width / TILE; // 17
const RB_ROWS = rbDims.height / TILE; // 23
const RB_TILECOUNT = RB_COLUMNS * RB_ROWS; // 391
const IN_COLUMNS = inDims.width / TILE; // 16
const IN_ROWS = inDims.height / TILE; // 89
const IN_TILECOUNT = IN_COLUMNS * IN_ROWS; // 1424

if (RB_COLUMNS !== ROOM_BUILDER.columns || RB_TILECOUNT !== ROOM_BUILDER.tilecount) {
  throw new Error('scripts/tilecatalog.mjs ROOM_BUILDER.columns/tilecount tidak cocok dengan PNG nyata.');
}
if (IN_COLUMNS !== INTERIORS.columns || IN_TILECOUNT !== INTERIORS.tilecount) {
  throw new Error('scripts/tilecatalog.mjs INTERIORS.columns/tilecount tidak cocok dengan PNG nyata.');
}

const FIRSTGID_RB = 1;
const FIRSTGID_IN = FIRSTGID_RB + RB_TILECOUNT; // 392
if (FIRSTGID_IN !== 392) throw new Error(`firstgid Interiors dihitung ${FIRSTGID_IN}, diharapkan 392.`);

function gidRB(localIndex) {
  if (!Number.isInteger(localIndex) || localIndex < 0 || localIndex >= RB_TILECOUNT) {
    throw new Error(`Indeks Room_Builder di luar rentang: ${localIndex} (tilecount ${RB_TILECOUNT}).`);
  }
  return FIRSTGID_RB + localIndex;
}
function gidIN(localIndex) {
  if (!Number.isInteger(localIndex) || localIndex < 0 || localIndex >= IN_TILECOUNT) {
    throw new Error(`Indeks Interiors di luar rentang: ${localIndex} (tilecount ${IN_TILECOUNT}).`);
  }
  return FIRSTGID_IN + localIndex;
}

/* ------------------------------------------------------------------ *
 * 1. Geometri BEKU — SAMA PERSIS dengan v1 (koordinat, urutan operasi).
 *    Dipisah total dari layer visual: array `collision` di bawah ini
 *    HANYA memakai skema lama (0 / GID_WALL / GID_FURN_BELOW).
 * ------------------------------------------------------------------ */

const roomDefs = [
  { key: 'rapat', name: 'Ruang Rapat', x1: 2, y1: 2, x2: 13, y2: 11, door: 'bottom' },
  { key: 'fokus', name: 'Ruang Fokus', x1: 26, y1: 2, x2: 37, y2: 11, door: 'bottom' },
  { key: 'pantry', name: 'Pantry', x1: 2, y1: 18, x2: 13, y2: 27, door: 'top' },
];

for (const r of roomDefs) {
  const centerX = Math.floor((r.x1 + r.x2) / 2);
  r.doorTiles =
    r.door === 'bottom'
      ? [
          [centerX, r.y2],
          [centerX + 1, r.y2],
        ]
      : [
          [centerX, r.y1],
          [centerX + 1, r.y1],
        ];
}

const furnitureRects = [
  { x1: 4, y1: 5, x2: 5, y2: 5, deskKey: 'desk-rapat-1', deskName: 'Meja Rapat 1' }, // rapat desk 1
  { x1: 9, y1: 5, x2: 10, y2: 5, deskKey: 'desk-rapat-2', deskName: 'Meja Rapat 2' }, // rapat desk 2
  { x1: 28, y1: 5, x2: 29, y2: 5, deskKey: 'desk-fokus-1', deskName: 'Meja Fokus 1' }, // fokus desk 1
  { x1: 33, y1: 5, x2: 34, y2: 5, deskKey: 'desk-fokus-2', deskName: 'Meja Fokus 2' }, // fokus desk 2
  { x1: 5, y1: 23, x2: 8, y2: 23, deskKey: 'desk-pantry', deskName: 'Meja Pantry' }, // pantry meja panjang 4x1
  { x1: 18, y1: 13, x2: 20, y2: 13, deskKey: 'desk-lobi', deskName: 'Meja Lobi' }, // lobi meja bebas 3x1
];

// Dipakai juga oleh zona 'board'/'coffee' (persiapan M4, lihat zoneDefs) DAN oleh penempatan
// furnitur visual di bagian 2 — dihoist ke sini supaya satu sumber kebenaran (bukan duplikat).
const BOARD_TX = 7; // tengah rapat (x1=2..x2=13)
const COFFEE_TX = 6; // salah satu sel meja pantry (rentang 5..8)

const collision = new Array(SIZE).fill(0);

// Dinding keliling.
for (let tx = 0; tx < WIDTH; tx++) {
  collision[idx(tx, 0)] = GID_WALL;
  collision[idx(tx, HEIGHT - 1)] = GID_WALL;
}
for (let ty = 0; ty < HEIGHT; ty++) {
  collision[idx(0, ty)] = GID_WALL;
  collision[idx(WIDTH - 1, ty)] = GID_WALL;
}

// 3 ruangan berdinding + pintu.
for (const r of roomDefs) {
  for (let tx = r.x1; tx <= r.x2; tx++) {
    collision[idx(tx, r.y1)] = GID_WALL;
    collision[idx(tx, r.y2)] = GID_WALL;
  }
  for (let ty = r.y1; ty <= r.y2; ty++) {
    collision[idx(r.x1, ty)] = GID_WALL;
    collision[idx(r.x2, ty)] = GID_WALL;
  }
  for (const [tx, ty] of r.doorTiles) {
    collision[idx(tx, ty)] = 0;
  }
}

// Furnitur (collision).
for (const f of furnitureRects) {
  for (let ty = f.y1; ty <= f.y2; ty++) {
    for (let tx = f.x1; tx <= f.x2; tx++) {
      collision[idx(tx, ty)] = GID_FURN_BELOW;
    }
  }
}

// Zona (objectgroup 'zones') — 5 zona LAMA (4 room + spawn) SAMA PERSIS dengan v1 (byte-identik,
// diverifikasi di ATURAN EMAS di bawah). Sisanya adalah zona TAMBAHAN persiapan M4 (rencana
// teknis §7: kind desk/board/coffee) — ditambahkan setelahnya, TIDAK menyentuh 5 zona lama.
const OLD_ZONE_DEFS = [
  { kind: 'room', key: 'rapat', name: 'Ruang Rapat', tx: 3, ty: 3, tw: 10, th: 8 },
  { kind: 'room', key: 'fokus', name: 'Ruang Fokus', tx: 27, ty: 3, tw: 10, th: 8 },
  { kind: 'room', key: 'pantry', name: 'Pantry', tx: 3, ty: 19, tw: 10, th: 8 },
  { kind: 'room', key: 'lobi', name: 'Lobi', tx: 15, ty: 12, tw: 10, th: 6 },
  { kind: 'spawn', key: 'spawn', name: 'Spawn', tx: 19, ty: 16, tw: 1, th: 1 },
];

// Desk: rect = petak furnitur masing-masing (furnitureRects di bagian 1, urutan sama).
const deskZoneDefs = furnitureRects.map((f) => ({
  kind: 'desk',
  key: f.deskKey,
  name: f.deskName,
  tx: f.x1,
  ty: f.y1,
  tw: f.x2 - f.x1 + 1,
  th: f.y2 - f.y1 + 1,
}));

// Board: 2 petak papan tulis di dinding utara interior rapat (baris "below"/dinding, ty=2 —
// sama seperti footprint furnitur lain memakai baris collision, bukan baris "above" dekoratif).
const boardZoneDef = {
  kind: 'board',
  key: 'board-rapat',
  name: 'Papan Tulis Rapat',
  tx: BOARD_TX,
  ty: 2,
  tw: INTERIORS.board.w,
  th: 1,
};

// Coffee: petak mesin kopi di atas meja pantry (baris "below", ty=23).
const coffeeZoneDef = {
  kind: 'coffee',
  key: 'coffee-pantry',
  name: 'Mesin Kopi Pantry',
  tx: COFFEE_TX,
  ty: 23,
  tw: 1,
  th: 1,
};

const NEW_ZONE_DEFS = [...deskZoneDefs, boardZoneDef, coffeeZoneDef];
const zoneDefs = [...OLD_ZONE_DEFS, ...NEW_ZONE_DEFS];
const spawnZone = zoneDefs.find((z) => z.kind === 'spawn');

// --- Validasi keterjangkauan (BFS dari spawn) — sama seperti v1. ---
function isWalkable(tx, ty) {
  if (tx < 0 || tx >= WIDTH || ty < 0 || ty >= HEIGHT) return false;
  return collision[idx(tx, ty)] === 0;
}

function bfsReachable(startTx, startTy) {
  const visited = new Array(SIZE).fill(false);
  if (!isWalkable(startTx, startTy)) {
    throw new Error(`Petak spawn (${startTx},${startTy}) tidak walkable`);
  }
  const queue = [[startTx, startTy]];
  visited[idx(startTx, startTy)] = true;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (queue.length > 0) {
    const [tx, ty] = queue.shift();
    for (const [dx, dy] of dirs) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (isWalkable(nx, ny) && !visited[idx(nx, ny)]) {
        visited[idx(nx, ny)] = true;
        queue.push([nx, ny]);
      }
    }
  }
  return visited;
}

const visited = bfsReachable(spawnZone.tx, spawnZone.ty);

for (const room of zoneDefs.filter((z) => z.kind === 'room')) {
  let reached = false;
  for (let ty = room.ty; ty < room.ty + room.th && !reached; ty++) {
    for (let tx = room.tx; tx < room.tx + room.tw && !reached; tx++) {
      if (isWalkable(tx, ty) && visited[idx(tx, ty)]) {
        reached = true;
      }
    }
  }
  if (!reached) {
    throw new Error(`Ruangan '${room.key}' tidak tercapai dari spawn (BFS gagal)`);
  }
}

const blockedCount = collision.filter((g) => g !== 0).length;
if (blockedCount !== 265) {
  throw new Error(`Total collision blocked = ${blockedCount}, seharusnya 265. Dibatalkan.`);
}

/* ------------------------------------------------------------------ *
 * 2. Layer VISUAL (baru di v2) — floor / walls / furniture_below/above
 * ------------------------------------------------------------------ */

const floorGid = new Array(SIZE).fill(0);
const wallsGid = new Array(SIZE).fill(0);
const furnBelowGid = new Array(SIZE).fill(0);
const furnAboveGid = new Array(SIZE).fill(0);

// --- floor: wood (rapat/fokus), alt (pantry), stone (lobi + sisanya/koridor). ---
// Motif 3x2 menyambung, deterministik murni dari (tx, ty) — tanpa Math.random.
function floorKindAt(tx, ty) {
  for (const r of roomDefs) {
    if (tx >= r.x1 && tx <= r.x2 && ty >= r.y1 && ty <= r.y2) {
      return r.key === 'pantry' ? 'alt' : 'wood';
    }
  }
  return 'stone';
}

for (let ty = 0; ty < HEIGHT; ty++) {
  for (let tx = 0; tx < WIDTH; tx++) {
    const kind = floorKindAt(tx, ty);
    const pattern =
      kind === 'wood'
        ? ROOM_BUILDER.floorWoodPattern
        : kind === 'alt'
          ? ROOM_BUILDER.floorAltPattern
          : ROOM_BUILDER.floorStonePattern;
    const local = pattern[ty % 2][tx % 3];
    floorGid[idx(tx, ty)] = gidRB(local);
  }
}

// --- walls: ring dinding di-tile-kan dari set dinding kayu terang. ---
// REVISI QA: ring dinding kita SETINGGI 1 PETAK — tile ber-pita-putih (cap*/contCap*/ceiling*)
// dirancang untuk dinding 2-petak (badan+atas) dan tampak sebagai strip putih mengambang di
// sini. Maka SEMUA jalur horizontal (atas MAUPUN bawah ruangan & perimeter) memakai baris
// BASE (baseL/baseM/baseR — muka kayu + lis, tanpa pita putih). Sudut otomatis jadi
// cornerBL/cornerBR karena wall.baseL===cornerBL (204) dan wall.baseR===cornerBR (206) di
// katalog (angka yang sama, nama beda). Jalur vertikal tetap bodyL/bodyR.
const WALL = ROOM_BUILDER.wall;

/** Cat satu baris horizontal [xStart..xEnd] pada ty, memakai baseL/baseM/baseR per segmen,
 *  MELEWATI (tidak menulis apa pun ke) sel yang ada di doorSet — supaya dinding berujung rapi
 *  (baseR tepat sebelum celah, baseL tepat sesudah celah) alih-alih menyambung lewat celah. */
function paintHorizontalWallRun(ty, xStart, xEnd, doorSet) {
  let segStart = null;
  for (let tx = xStart; tx <= xEnd + 1; tx++) {
    const inRange = tx <= xEnd;
    const isGap = inRange && doorSet.has(`${tx},${ty}`);
    if (inRange && !isGap) {
      if (segStart === null) segStart = tx;
      continue;
    }
    if (segStart !== null) {
      const segEnd = tx - 1;
      for (let sx = segStart; sx <= segEnd; sx++) {
        const local = sx === segStart ? WALL.baseL : sx === segEnd ? WALL.baseR : WALL.baseM;
        wallsGid[idx(sx, ty)] = gidRB(local);
      }
      segStart = null;
    }
  }
}

function paintWallRing(x1, y1, x2, y2, doorSet) {
  const ds = doorSet || new Set();
  paintHorizontalWallRun(y1, x1, x2, ds); // baris atas — base juga (tanpa pita putih)
  paintHorizontalWallRun(y2, x1, x2, ds); // baris bawah
  for (let ty = y1 + 1; ty <= y2 - 1; ty++) {
    if (!ds.has(`${x1},${ty}`)) wallsGid[idx(x1, ty)] = gidRB(WALL.bodyL);
    if (!ds.has(`${x2},${ty}`)) wallsGid[idx(x2, ty)] = gidRB(WALL.bodyR);
  }
}

// Perimeter peta: pola sama (semua jalur horizontal = base*, sisi = body*).
paintWallRing(0, 0, WIDTH - 1, HEIGHT - 1, null);

// Ruangan.
for (const r of roomDefs) {
  const doorSet = new Set(r.doorTiles.map(([tx, ty]) => `${tx},${ty}`));
  paintWallRing(r.x1, r.y1, r.x2, r.y2, doorSet);
}

// REVISI QA: kanopi/lintel pintu (contCapM) DIHAPUS — juga sebuah tile ber-pita-putih yang
// mengambang aneh di ring 1-petak. Celah pintu dibiarkan terbuka polos: furniture_above di
// sel pintu tetap 0 (tidak ditulis apa pun), collision di situ sudah 0 dari langkah geometri.

// --- furniture_below/above: pasangan baris katalog (below = sel collision, above = sel di atasnya). ---
function placeFurnitureObject(o, tx0, ty) {
  if (o.h !== 2) throw new Error(`placeFurnitureObject: objek "${o.name}" punya h=${o.h}, diharapkan 2.`);
  if (o.below.length !== o.w || o.above.length !== o.w) {
    throw new Error(`placeFurnitureObject: objek "${o.name}" panjang below/above tidak cocok dengan w.`);
  }
  for (let i = 0; i < o.w; i++) {
    furnBelowGid[idx(tx0 + i, ty)] = gidIN(o.below[i]);
    furnAboveGid[idx(tx0 + i, ty - 1)] = gidIN(o.above[i]);
  }
}

// Rapat: 2 meja -> desk (2x2: below di sel meja/collision, above di sel atasnya).
placeFurnitureObject(INTERIORS.desk, 4, 5);
placeFurnitureObject(INTERIORS.desk, 9, 5);
// Fokus: 2 meja -> desk juga.
placeFurnitureObject(INTERIORS.desk, 28, 5);
placeFurnitureObject(INTERIORS.desk, 33, 5);
// Pantry: meja 4x1 -> deskRow4.
placeFurnitureObject(INTERIORS.deskRow4, 5, 23);
// Lobi: meja bebas 3x1 -> deskRow3.
placeFurnitureObject(INTERIORS.deskRow3, 18, 13);

// Mesin kopi DI ATAS meja pantry: kedua baris coffee masuk furniture_above (bukan below) —
// coffee.below di sel meja itu sendiri (tampak berdiri di atas meja), coffee.above di sel atasnya.
// (COFFEE_TX dihoist ke bagian 1, dipakai juga oleh zona 'coffee-pantry'.)
furnAboveGid[idx(COFFEE_TX, 23)] = gidIN(INTERIORS.coffee.below[0]);
furnAboveGid[idx(COFFEE_TX, 22)] = gidIN(INTERIORS.coffee.above[0]);

// Papan tulis (2x2) di dinding UTARA interior rapat (tempel di wall row ty=2, meluas ke ty=1).
// (BOARD_TX dihoist ke bagian 1, dipakai juga oleh zona 'board-rapat'.)
for (let i = 0; i < INTERIORS.board.w; i++) {
  furnAboveGid[idx(BOARD_TX + i, 2)] = gidIN(INTERIORS.board.below[i]); // sel dinding
  furnAboveGid[idx(BOARD_TX + i, 1)] = gidIN(INTERIORS.board.above[i]); // sel di atas dinding
}

// REVISI QA: window DIHAPUS SEPENUHNYA — objek window 2 baris tidak muat di ring dinding
// 1-petak; memakai baris atas saja menghasilkan "setengah jendela" yang dilaporkan sebagai
// artefak. Tidak ada pengganti; dinding selatan dibiarkan polos (base* saja).

/* ------------------------------------------------------------------ *
 * 3. Validasi rentang gid (layer visual saja; 'collision' pakai skema lama).
 * ------------------------------------------------------------------ */

function assertGidRange(name, arr) {
  for (let i = 0; i < arr.length; i++) {
    const g = arr[i];
    if (g === 0) continue;
    const okRB = g >= FIRSTGID_RB && g <= FIRSTGID_RB + RB_TILECOUNT - 1;
    const okIN = g >= FIRSTGID_IN && g <= FIRSTGID_IN + IN_TILECOUNT - 1;
    if (!okRB && !okIN) {
      throw new Error(`Layer "${name}" idx ${i} (tx=${i % WIDTH},ty=${Math.floor(i / WIDTH)}): gid ${g} di luar rentang tileset.`);
    }
  }
}
assertGidRange('floor', floorGid);
assertGidRange('walls', wallsGid);
assertGidRange('furniture_below', furnBelowGid);
assertGidRange('furniture_above', furnAboveGid);
if (floorGid.length !== SIZE || wallsGid.length !== SIZE || furnBelowGid.length !== SIZE || furnAboveGid.length !== SIZE || collision.length !== SIZE) {
  throw new Error('Panjang salah satu layer tidak sama dengan width*height.');
}

/* ------------------------------------------------------------------ *
 * 4. Rakit Tiled JSON
 * ------------------------------------------------------------------ */

let nextLayerId = 1;
function tileLayer(name, data) {
  return {
    type: 'tilelayer',
    name,
    width: WIDTH,
    height: HEIGHT,
    data,
    visible: true,
    opacity: 1,
    x: 0,
    y: 0,
    id: nextLayerId++,
  };
}

const layers = [
  tileLayer('floor', floorGid),
  tileLayer('walls', wallsGid),
  tileLayer('furniture_below', furnBelowGid),
  tileLayer('furniture_above', furnAboveGid),
  tileLayer('collision', collision),
];

let nextObjectId = 1;
const zoneObjects = zoneDefs.map((z) => ({
  id: nextObjectId++,
  name: z.name,
  x: z.tx * TILE,
  y: z.ty * TILE,
  width: z.tw * TILE,
  height: z.th * TILE,
  properties: [
    { name: 'kind', type: 'string', value: z.kind },
    { name: 'key', type: 'string', value: z.key },
    { name: 'name', type: 'string', value: z.name },
  ],
}));

layers.push({
  type: 'objectgroup',
  name: 'zones',
  draworder: 'topdown',
  visible: true,
  opacity: 1,
  x: 0,
  y: 0,
  id: nextLayerId++,
  objects: zoneObjects,
});

const tilesets = [
  {
    firstgid: FIRSTGID_RB,
    name: 'Room_Builder_free_16x16',
    tilewidth: TILE,
    tileheight: TILE,
    tilecount: RB_TILECOUNT,
    columns: RB_COLUMNS,
    image: '/assets/Room_Builder_free_16x16.png',
    imagewidth: rbDims.width,
    imageheight: rbDims.height,
  },
  {
    firstgid: FIRSTGID_IN,
    name: 'Interiors_free_16x16',
    tilewidth: TILE,
    tileheight: TILE,
    tilecount: IN_TILECOUNT,
    columns: IN_COLUMNS,
    image: '/assets/Interiors_free_16x16.png',
    imagewidth: inDims.width,
    imageheight: inDims.height,
  },
];

const map = {
  type: 'map',
  version: '1.10',
  orientation: 'orthogonal',
  renderorder: 'right-down',
  infinite: false,
  width: WIDTH,
  height: HEIGHT,
  tilewidth: TILE,
  tileheight: TILE,
  layers,
  tilesets,
  nextlayerid: nextLayerId,
  nextobjectid: nextObjectId,
};

/* ------------------------------------------------------------------ *
 * 5. ATURAN EMAS — verifikasi geometri beku vs office.tmj LAMA sebelum menulis.
 * ------------------------------------------------------------------ */

function deepEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
    return true;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ak = Object.keys(a).sort();
    const bk = Object.keys(b).sort();
    if (ak.length !== bk.length) return false;
    for (let i = 0; i < ak.length; i++) if (ak[i] !== bk[i]) return false;
    for (const k of ak) if (!deepEqual(a[k], b[k])) return false;
    return true;
  }
  return false;
}

if (!existsSync(OUT_PATH)) {
  throw new Error(
    `ATURAN EMAS: office.tmj LAMA tidak ditemukan di ${OUT_PATH} — tidak bisa memverifikasi geometri-beku sebelum menimpa. Dibatalkan.`
  );
}
let oldMap;
try {
  oldMap = JSON.parse(readFileSync(OUT_PATH, 'utf8'));
} catch (e) {
  throw new Error(`ATURAN EMAS: gagal membaca/parse office.tmj lama: ${e.message}`);
}

const oldCollisionLayer = Array.isArray(oldMap.layers)
  ? oldMap.layers.find((l) => l && l.type === 'tilelayer' && l.name === 'collision')
  : null;
if (!oldCollisionLayer || !Array.isArray(oldCollisionLayer.data)) {
  throw new Error('ATURAN EMAS: office.tmj lama tidak punya layer "collision" yang valid. Dibatalkan.');
}
const oldZonesLayer = Array.isArray(oldMap.layers)
  ? oldMap.layers.find((l) => l && l.type === 'objectgroup' && l.name === 'zones')
  : null;
if (!oldZonesLayer || !Array.isArray(oldZonesLayer.objects)) {
  throw new Error('ATURAN EMAS: office.tmj lama tidak punya objectgroup "zones" yang valid. Dibatalkan.');
}

// 5a. Layer "collision" tetap byte-identik dengan v1 — TIDAK BOLEH berubah sama sekali.
if (!deepEqual(collision, oldCollisionLayer.data)) {
  throw new Error(
    'ATURAN EMAS GAGAL: layer "collision" baru TIDAK identik (byte-identik) dengan office.tmj LAMA. Geometri berubah — file TIDAK ditulis.'
  );
}

// 5b. 5 zona LAMA (4 room + spawn) tetap identik persis dengan office.tmj LAMA. Zona baru
// (desk/board/coffee, persiapan M4) TIDAK ikut dibandingkan di sini — memang belum ada di file lama.
function zoneKind(zoneObj) {
  const p = zoneObj.properties.find((pr) => pr.name === 'kind');
  return p ? p.value : undefined;
}
function zoneKey(zoneObj) {
  const p = zoneObj.properties.find((pr) => pr.name === 'key');
  return p ? p.value : undefined;
}
const OLD_KINDS = new Set(['room', 'spawn']);
const oldZoneObjectsInNewMap = zoneObjects.filter((z) => OLD_KINDS.has(zoneKind(z)));
const addedZoneObjects = zoneObjects.filter((z) => !OLD_KINDS.has(zoneKind(z)));
// office.tmj LAMA bisa jadi sudah punya zona tambahan juga (mis. dari jalan genmap sebelumnya) —
// ambil HANYA subset kind lama darinya supaya assert ini tetap idempoten lintas beberapa kali jalan.
const oldOldZoneObjects = oldZonesLayer.objects.filter((z) => OLD_KINDS.has(zoneKind(z)));

if (!deepEqual(oldZoneObjectsInNewMap, oldOldZoneObjects)) {
  throw new Error(
    'ATURAN EMAS GAGAL: 5 zona LAMA (4 room + spawn) TIDAK identik persis dengan office.tmj LAMA. File TIDAK ditulis.'
  );
}

// 5c. Zona TAMBAHAN hanya boleh kind desk/board/coffee, dan TIDAK boleh tumpang tindih zona spawn.
const ALLOWED_NEW_KINDS = new Set(['desk', 'board', 'coffee']);
function rectsOverlap(a, b) {
  return a.tx < b.tx + b.tw && a.tx + a.tw > b.tx && a.ty < b.ty + b.th && a.ty + a.th > b.ty;
}
for (const z of addedZoneObjects) {
  const kind = zoneKind(z);
  const key = zoneKey(z);
  if (!ALLOWED_NEW_KINDS.has(kind)) {
    throw new Error(
      `ATURAN EMAS GAGAL: zona tambahan "${key}" punya kind "${kind}" — hanya desk/board/coffee yang diizinkan. File TIDAK ditulis.`
    );
  }
  const rect = { tx: z.x / TILE, ty: z.y / TILE, tw: z.width / TILE, th: z.height / TILE };
  if (rectsOverlap(rect, spawnZone)) {
    throw new Error(
      `ATURAN EMAS GAGAL: zona tambahan "${key}" tumpang tindih dengan zona spawn. File TIDAK ditulis.`
    );
  }
}

// 5d. Total blocked tetap 265, lama maupun baru (collision tidak berubah — cek silang saja).
const oldBlockedCount = oldCollisionLayer.data.filter((g) => g !== 0).length;
if (oldBlockedCount !== 265 || blockedCount !== 265) {
  throw new Error(
    `ATURAN EMAS GAGAL: total blocked lama=${oldBlockedCount}, baru=${blockedCount} (harus 265 keduanya). File TIDAK ditulis.`
  );
}

console.log('ATURAN EMAS: layer "collision" byte-identik dengan v1 (LULUS).');
console.log(`ATURAN EMAS: 5 zona LAMA (4 room + spawn) identik dengan v1 (LULUS).`);
console.log(
  `ATURAN EMAS: ${addedZoneObjects.length} zona TAMBAHAN (desk/board/coffee) valid, tidak tumpang tindih spawn (LULUS).`
);
console.log(`ATURAN EMAS: total collision blocked = ${blockedCount} (LULUS, target 265).`);

/* ------------------------------------------------------------------ *
 * 6. Tulis file — HANYA setelah semua assert di atas lolos.
 * ------------------------------------------------------------------ */

mkdirSync(dirname(OUT_PATH), { recursive: true });
writeFileSync(OUT_PATH, JSON.stringify(map, null, 2));

function countNonZero(arr) {
  return arr.filter((g) => g !== 0).length;
}
console.log(`Peta v2 ditulis ke ${OUT_PATH}`);
console.log(
  `Sel != 0 -> floor: ${countNonZero(floorGid)}, walls: ${countNonZero(wallsGid)}, ` +
    `furniture_below: ${countNonZero(furnBelowGid)}, furniture_above: ${countNonZero(furnAboveGid)}, ` +
    `collision: ${countNonZero(collision)}`
);
console.log(`tilesets: Room_Builder firstgid=${FIRSTGID_RB} (${RB_TILECOUNT} tile), Interiors firstgid=${FIRSTGID_IN} (${IN_TILECOUNT} tile)`);
