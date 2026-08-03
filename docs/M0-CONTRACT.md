# M0 CONTRACT — Kantor yang Lupa (mesin klien, tanpa aset)

> Dokumen ini adalah KONTRAK antar-agen. Setiap agen HANYA boleh membuat/mengubah file yang
> menjadi miliknya (lihat §Kepemilikan). Semua modul harus mematuhi tanda tangan (signature)
> di sini PERSIS. Bahasa: TypeScript strict. Tanpa framework, tanpa dependency runtime.
> Rujukan produk: rencana teknis "Kantor yang Lupa" §6 (Mesin Klien) — M0 = petak warna polos.

## Konstanta global (di src/types.ts — SUDAH dibuat scaffold, JANGAN diubah)

- `TILE = 16` px per petak
- `BASE_W = 480`, `BASE_H = 270` — resolusi dasar canvas (di-scale integer via CSS)
- Peta uji: 40×30 petak (640×480 px dunia)

## Kepemilikan file

| Tugas | Pemilik | File |
|---|---|---|
| Scaffold | Agen S | package.json, tsconfig.json, vite.config.ts, index.html, src/style.css, src/types.ts, src/main.ts (stub), scripts/genmap.mjs, public/maps/office.tmj, .gitignore, README.md |
| Render | Agen R | src/render/tilemap.ts, src/render/camera.ts, src/render/ysort.ts |
| World | Agen W | src/core/loop.ts, src/world/collision.ts, src/world/pathfind.ts, src/world/actor.ts, src/world/zones.ts |
| Input/UI | Agen I | src/core/input.ts, src/ui/dpad.ts (+ tambahan CSS dpad di src/ui/dpad.css) |
| Integrasi | Agen X | src/main.ts (tulis ulang), perbaikan kecil lintas modul bila ada mismatch |

Aturan import: modul hanya boleh meng-import `src/types.ts` dan file milik tugasnya sendiri.
`main.ts` (Agen X) boleh meng-import semuanya.

## src/types.ts (isi persis — dibuat Agen S)

```ts
export const TILE = 16;
export const BASE_W = 480;
export const BASE_H = 270;

export interface Vec2 { x: number; y: number; }
export type Dir = 'up' | 'down' | 'left' | 'right';

export interface Zone {
  kind: string;          // 'room' | 'board' | 'desk' | 'coffee' | 'spawn'
  key: string;
  name: string;
  tx: number; ty: number; tw: number; th: number; // satuan petak
}

export interface GameMap {
  width: number; height: number;           // petak
  tileWidth: number; tileHeight: number;   // px (16)
  layers: Record<string, number[]>;        // nama -> array gid (panjang w*h): floor, walls, furniture_below, furniture_above
  collision: boolean[];                    // panjang w*h, true = tidak bisa dilewati (dari layer 'collision')
  zones: Zone[];
}

export interface RenderItem {
  footY: number;                            // posisi kaki (px dunia) untuk y-sort
  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number): void;
}
```

## Kontrak modul

### src/render/tilemap.ts (Agen R)
```ts
export async function loadMap(url: string): Promise<GameMap>;
// Parse Tiled JSON 1.10 (.tmj): map finite, orthogonal, tilelayer data = array angka polos (bukan base64).
// Layer 'collision' -> GameMap.collision (gid != 0 berarti blocked). Objectgroup 'zones' -> GameMap.zones
// (object.properties: kind, key, name; x/y/width/height px -> bagi TILE utk tx/ty/tw/th, Math.round).

export const GID_COLORS: Record<number, string>;
// 1 lantai #cfc6a8, 2 dinding #4a4458, 3 furnitur #7a5230, 4 furnitur-atas #96683c. Gid lain: '#f0f'.

export function drawTileLayer(
  ctx: CanvasRenderingContext2D, map: GameMap, layerName: string, camX: number, camY: number
): void;
// Gambar rect warna per gid != 0. Hanya petak yang terlihat (culling berdasarkan cam + BASE_W/H).
// Petak lantai: variasikan sedikit (checkerboard 2 warna beda tipis) supaya gerakan kamera terlihat.

export function furnitureRenderItems(map: GameMap, layerName: string): RenderItem[];
// Satu item per petak gid != 0 di layer itu. Furnitur digambar TINGGI 24px: rect dari (tx*16, ty*16-8)
// ukuran 16x24, warna GID_COLORS[gid]. footY = (ty+1)*16. Ini yang membuat y-sort terlihat di M0.
```

### src/render/camera.ts (Agen R)
```ts
export class Camera {
  x: number; y: number;                    // pojok kiri-atas viewport, px dunia (float internal)
  follow(target: Vec2, map: GameMap, dt: number): void;
  // Smoothing eksponensial (k ~ 8/dtk): x += (tx - x) * (1 - exp(-8*dt)). Target = pemain di tengah layar.
  // Clamp ke [0, mapPx - BASE_W/H]; kalau peta lebih kecil dari layar, tengahkan.
  snapTo(target: Vec2, map: GameMap): void;   // tanpa smoothing (untuk frame pertama)
  get rx(): number;  get ry(): number;        // Math.round(x/y) — SEMUA penggambaran pakai ini (anti getar)
  screenToWorld(sx: number, sy: number): Vec2; // koordinat layar basis (0..BASE_W/H) -> px dunia (pakai rx/ry)
}
```

### src/render/ysort.ts (Agen R)
```ts
export function drawSorted(ctx: CanvasRenderingContext2D, items: RenderItem[], camX: number, camY: number): void;
// Sort stabil menaik berdasarkan footY, lalu panggil draw() satu per satu.
```

### src/core/loop.ts (Agen W)
```ts
export function startLoop(opts: { update: (dt: number) => void; render: (alpha: number) => void }): void;
// Fixed timestep 1/60 dtk (akumulator; clamp delta frame maks 0.25 dtk), render tiap requestAnimationFrame.
// alpha = sisa akumulator / step, untuk interpolasi render.
```

### src/world/collision.ts (Agen W)
```ts
export function isBlocked(map: GameMap, tx: number, ty: number): boolean;  // di luar peta = blocked
export function isWalkableTile(map: GameMap, tx: number, ty: number): boolean;
export function moveActor(map: GameMap, pos: Vec2, dx: number, dy: number): Vec2;
// pos = titik KAKI aktor (tengah-bawah). Kotak tabrak: x-5..x+5, y-7..y-1 (lebar 10, tinggi 6, dekat kaki).
// Per-sumbu terpisah: geser X, cek 4 sudut kotak vs grid collision, batalkan sumbu itu kalau kena; lalu Y.
// Kembalikan posisi baru (jangan mutasi pos).
```

### src/world/pathfind.ts (Agen W)
```ts
export function findPath(map: GameMap, fromTile: Vec2, toTile: Vec2): Vec2[] | null;
// A* 4 arah di grid collision. Hasil: daftar petak TERMASUK toTile, TANPA fromTile. null kalau tak tercapai.
// Kalau toTile blocked: cari petak walkable terdekat radius <= 3 (BFS) dan jadikan target; kalau tak ada, null.
```

### src/world/actor.ts (Agen W)
```ts
export class Actor {
  x: number; y: number;            // KAKI, px dunia
  prevX: number; prevY: number;    // posisi step sebelumnya (utk interpolasi render)
  dir: Dir; moving: boolean;
  speed: number;                   // default 70 px/dtk
  constructor(x: number, y: number);
  setPath(tiles: Vec2[]): void;    // waypoint = pusat petak: (tx*16+8, ty*16+12)
  clearPath(): void;
  hasPath(): boolean;
  update(dt: number, map: GameMap, inputDir: Vec2): void;
  // inputDir != 0 -> batalkan path, gerak manual via moveActor (normalisasi diagonal).
  // Kalau ada path -> jalan waypoint ke waypoint (tanpa moveActor; path sudah dijamin walkable).
  // Set dir dari komponen gerakan dominan; moving = benar-benar berpindah.
  // Di awal update: prevX=x, prevY=y.
  renderPos(alpha: number): Vec2;  // lerp(prev, sekarang, alpha)
}
```

### src/world/zones.ts (Agen W)
```ts
export function zoneAt(map: GameMap, x: number, y: number, kind?: string): Zone | null; // titik px dunia dalam rect zona
export function roomAt(map: GameMap, x: number, y: number): Zone | null;                // shorthand kind='room'
```

### src/core/input.ts (Agen I)
```ts
export interface TapEvent { sx: number; sy: number; }  // koordinat layar BASIS (0..BASE_W/H)
export class Input {
  constructor(canvas: HTMLCanvasElement);
  get dirX(): number;   // -1|0|1 gabungan panah/WASD + dpad
  get dirY(): number;
  setDpadDir(dx: number, dy: number): void;   // dipanggil ui/dpad; 0,0 saat lepas
  consumeTap(): TapEvent | null;              // klik/ketuk canvas -> koordinat basis; sekali baca lalu null
}
// Mapping klik -> basis: pakai canvas.getBoundingClientRect(); sx=(clientX-rect.left)*(BASE_W/rect.width).
// Tangani pointerdown (mouse + sentuh). Ketuk = pointerdown yang tidak digeser jauh (< 8px) — geser bukan tap.
// preventDefault di canvas supaya sentuhan tidak men-scroll halaman.
```

### src/ui/dpad.ts (Agen I)
```ts
export function createDpad(container: HTMLElement, input: Input): { setVisible(v: boolean): void };
// Dpad DOM 4 arah di pojok kiri-bawah. Pointer events (multi-touch aman: pointer capture per tombol).
// Default terlihat hanya bila matchMedia('(pointer: coarse)') cocok. CSS di src/ui/dpad.css (di-import dari dpad.ts).
// Tekan tombol -> input.setDpadDir; lepas/keluar -> (0,0). Jangan halangi tap-to-walk di canvas.
```

### src/main.ts (Agen X — integrasi)
Urutan render per frame:
1. `drawTileLayer` floor → walls
2. `drawSorted([...furnitureRenderItems(map,'furniture_below'), playerItem], ...)` — playerItem: rect 12×16 (kaki di posisi renderPos, jadi rect dari (x-6, y-16) sampai (x+6, y)), warna #e8e4d8, footY = y. Tambah "bayangan" ellipse gelap tipis di kaki.
3. `drawTileLayer` furniture_above (selalu di atas aktor)

Update per step: taps → `camera.screenToWorld` → petak → `findPath` dari petak pemain → `actor.setPath`.
Input manual dari `input.dirX/dirY`. `camera.follow(pemain)`. Spawn: zona kind='spawn', fallback tengah peta.
Overlay DOM kecil (pojok kanan-atas): nama ruangan saat ini via `roomAt` ("Lobi", "Ruang Fokus", …) — bukti zona jalan.

Penskalaan canvas (WAJIB persis, dari rencana teknis):
```ts
const scale = Math.max(1, Math.floor(Math.min(vw / BASE_W, vh / BASE_H)));
canvas.width = BASE_W; canvas.height = BASE_H;
canvas.style.width = BASE_W * scale + 'px'; canvas.style.height = BASE_H * scale + 'px';
canvas.style.imageRendering = 'pixelated'; ctx.imageSmoothingEnabled = false;
```
Dipanggil ulang saat resize. Canvas dipusatkan, sisa tepi dibiarkan (latar #1a1721).

## Peta uji (scripts/genmap.mjs — Agen S)

Node script yang MEN-GENERATE `public/maps/office.tmj` (Tiled JSON 1.10, finite, orthogonal,
40×30, tile 16, layer data array angka polos). Jalankan: `node scripts/genmap.mjs`.

Isi peta:
- Dinding keliling (gid 2 + collision).
- 3 ruangan berdinding dengan PINTU (celah 2 petak, tanpa collision):
  - `rapat` "Ruang Rapat": rect petak (2,2)-(13,11), pintu di dinding bawah tengah
  - `fokus` "Ruang Fokus": rect petak (26,2)-(37,11), pintu di dinding bawah tengah
  - `pantry` "Pantry": rect petak (2,18)-(13,27), pintu di dinding atas tengah
- Zona `lobi` "Lobi": area terbuka tengah (15,12)-(24,17), TANPA dinding (rect zona saja).
- Furnitur (gid 3 di furniture_below + collision): 2 meja 2×1 di rapat, 2 meja di fokus,
  meja panjang 4×1 di pantry, dan SATU meja bebas 3×1 di area terbuka dekat lobi
  (untuk uji y-sort: bisa dilewati dari atas dan bawah).
- Beberapa petak furniture_above (gid 4, TANPA collision di petak itu sendiri): ambang/kanopi
  di atas pintu ruangan — aktor lewat di bawahnya dan tertutup gambar.
- Objectgroup `zones`: 4 objek kind='room' (rect INTERIOR ruangan, tanpa dinding) dengan
  key/name di atas + 1 objek kind='spawn' key='spawn' di area terbuka (petak walkable).
- Zona rooms harus mencakup interior TERMASUK petak pintu tidak masalah; yang penting interior.

Semua petak collision: dinding + semua furnitur gid 3. Validasi di script: setiap ruangan
tercapai dari spawn (BFS sederhana); kalau tidak, throw.

## Perintah npm (package.json — Agen S)

- `dev`: `vite`
- `build`: `tsc --noEmit && vite build`
- `genmap`: `node scripts/genmap.mjs`

devDependencies: `vite`, `typescript` saja. `"type": "module"`.

## Definisi selesai M0 (dari rencana teknis §8)

Karakter kotak berjalan keliling peta, tidak menembus dinding, lewat di belakang meja lalu
muncul di depannya, kamera mengikuti tanpa getar. Ketuk-untuk-jalan bekerja (A*), dpad muncul
di layar sentuh, skala selalu bilangan bulat. Satu pemain, tanpa server.
