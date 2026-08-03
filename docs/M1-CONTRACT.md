# M1 CONTRACT — Aset masuk (LimeZu Modern Interiors Free, 16×16)

> Addendum dari docs/M0-CONTRACT.md — aturan lama tetap berlaku kecuali diubah di sini.
> Tujuan M1 (rencana §8): tukar petak polos dengan tileset asli + karakter beranimasi.
> **Selesai kalau screenshot terlihat seperti game RPG, bukan prototipe.**
> ATURAN EMAS: **geometri TIDAK berubah** — layer `collision` dan objectgroup `zones` di
> office.tmj harus identik dengan M0 (265 petak blocked, zona sama persis). Semua uji M0
> harus tetap lulus tanpa modifikasi logika.

## Sumber aset

`D:\Project\Game\assets\Modern_Interiors_Free_v2.2\Modern tiles_Free\`
- `Interiors_free\16x16\Room_Builder_free_16x16.png` — lantai/dinding
- `Interiors_free\16x16\Interiors_free_16x16.png` — furnitur
- `Characters_free\Adam_idle_anim_16x16.png`, `Adam_run_16x16.png` (karakter 16×32)

File yang dipakai runtime DI-COPY ke `public/assets/` (tercakup .gitignore `assets/` — lisensi
melarang redistribusi; percobaan non-komersial sah). JANGAN referensi langsung ke folder pack.

## Kepemilikan file M1

| Tugas | Pemilik | File |
|---|---|---|
| Katalog tile | Agen T | scripts/tilecatalog.mjs, public/assets/Room_Builder_free_16x16.png, public/assets/Interiors_free_16x16.png, public/debug-tiles.html |
| Peta v2 | Agen M | scripts/genmap.mjs (edit), public/maps/office.tmj (regen) |
| Render gambar | Agen R2 | src/render/tilemap.ts (edit), src/core/assets.ts (baru), src/types.ts (tambahan persis di bawah) |
| Sprite karakter | Agen S2 | src/render/sprites.ts (baru), public/assets/char/*.png |
| Integrasi | Agen X2 | src/main.ts, src/style.css (minor) |

## Tambahan src/types.ts (Agen R2, persis ini, di akhir file)

```ts
export interface Tileset {
  firstgid: number;
  name: string;
  image: string;      // path server, mis. '/assets/Room_Builder_free_16x16.png'
  columns: number;
  tilecount: number;
}
```
Dan field baru di `GameMap`: `tilesets: Tileset[];`

## scripts/tilecatalog.mjs (Agen T)

ESM yang meng-export konstanta indeks tile LOKAL (0-based, per tileset, BUKAN gid):
```js
export const ROOM_BUILDER = { image: 'Room_Builder_free_16x16.png',
  floorWood: [i1, i2],      // >=2 varian lantai kayu (area kerja)
  floorAlt:  [i1, i2],      // lantai pembeda (pantry)
  wallFaceH: i,             // muka dinding horizontal (yang tampak dari selatan)
  wallTop:   i,             // tutup/atas dinding (untuk furniture_above di sisi yang tepat)
  wallVertL: i, wallVertR: i, cornerXX: ...,  // sisi & sudut secukupnya
};
export const INTERIORS = { image: 'Interiors_free_16x16.png',
  desk: {below: [[..]], above: [[..]]},   // meja kerja 2×1 (baris bawah/atas bila 2 baris)
  tableLong: {...},                        // meja panjang (pantry & lobi)
  board: {...}, coffee: {...},             // papan tulis & mesin kopi (kalau ada di free)
  plant: i, chair: i, ...                  // pemanis secukupnya
};
```
Nama properti boleh disesuaikan kebutuhan nyata pack, TAPI harus dipakai konsisten oleh genmap.
Verifikasi indeks: lihat PNG-nya langsung (multimodal), hitung dari dimensi gambar
(kolom = width/16), dan buat `public/debug-tiles.html` — halaman statis mandiri yang
menggambar SETIAP tile terpilih dengan labelnya di canvas (grid rapi, latar gelap,
imageRendering pixelated, skala 3×). Evaluator memakai halaman ini untuk QA visual.

## scripts/genmap.mjs v2 (Agen M)

- Import scripts/tilecatalog.mjs. Geometri ruangan/pintu/furnitur/zona SAMA PERSIS dengan v1.
- `tilesets[]` di .tmj: entri per gambar dengan `firstgid` berurutan; `columns`/`tilecount`/
  `imagewidth`/`imageheight` dihitung dari PNG asli di public/assets (baca dimensi dari header
  IHDR PNG: width = bytes 16-19 big-endian, height = 20-23 — tanpa dependency).
- gid = firstgid + indeks lokal katalog.
- `floor`: varian lantai dibakar ke data (checkerboard/acak-deterministik dari katalog);
  pantry pakai floorAlt.
- `walls`: muka/atas/sudut yang sesuai arah. Bagian dinding yang secara visual harus MENUTUPI
  karakter (tutup atas dinding sisi selatan ruangan) boleh dipindah ke `furniture_above` —
  asal `collision` TIDAK berubah.
- `furniture_below`/`furniture_above`: furnitur dari katalog; petak collision furnitur sama
  seperti v1 (meja 2×1 ×2 di rapat, ×2 di fokus, 4×1 pantry, 3×1 lobi). Boleh menambah
  pemanis NON-collision (tanaman, kursi) di furniture_below.
- Validasi lama tetap + baru: setiap gid ada di rentang tileset yang benar; collision total
  tetap 265; zones identik v1 (assert nilai literal); BFS lolos.

## src/core/assets.ts (Agen R2)

```ts
export async function loadImages(paths: string[]): Promise<Record<string, HTMLImageElement>>;
// Muat paralel, tolak (reject) dengan pesan jelas menyebut path yang gagal.
```

## src/render/tilemap.ts (Agen R2 — edit)

- `loadMap` juga mem-parse `tilesets[]` (validasi: ada, firstgid menaik) → `GameMap.tilesets`.
- Baru: `export function setTileImages(imgs: Record<string, HTMLImageElement>): void` —
  dipanggil main sekali setelah loadImages; kunci = path image tileset (sama dgn Tileset.image).
- `drawTileLayer` & `furnitureRenderItems`: resolve gid → tileset (tileset terakhir dengan
  firstgid <= gid), lokal = gid-firstgid, sx=(lokal%columns)*16, sy=floor(lokal/columns)*16,
  `drawImage` 16×16 pas di sel (TANPA ekstensi 24px lagi; hilangkan juga checkerboard runtime —
  variasi sudah dibakar genmap). footY furnitur tetap (ty+1)*16.
- Fallback: kalau setTileImages belum dipanggil / gid di luar rentang → rect warna
  GID_COLORS/magenta seperti M0 (jangan crash; dev tetap hidup tanpa aset).
- Signature lama TIDAK berubah.

## src/render/sprites.ts (Agen S2)

```ts
import type { Dir } from '../types';
export class PlayerSprite {
  static load(idleUrl: string, runUrl: string): Promise<PlayerSprite>;
  draw(ctx: CanvasRenderingContext2D, footX: number, footY: number,
       dir: Dir, moving: boolean, timeMs: number): void;
  // Anchor: kaki (tengah-bawah). Frame dipilih dari timeMs (idle ~1.5-4 fps efektif LimeZu
  // memang pelan; run ~10 fps). footX/footY SUDAH koordinat layar (pemanggil yang mengurus kamera).
}
```
- Karakter: Adam (16×32/frame). Copy PNG yang dipakai ke `public/assets/char/`.
- Tentukan tata letak sheet dari DIMENSI file nyata + lihat gambarnya (multimodal): jumlah
  frame per arah dan URUTAN ARAH di sheet LimeZu wajib diverifikasi visual, jangan tebak.
- Ada offset kaki (const FOOT_OFFSET) kalau kaki sprite tidak tepat di piksel terbawah.
- drawImage dengan koordinat sumber integer; tanpa alokasi per frame.

## src/main.ts (Agen X2)

- Muat paralel: loadMap + loadImages(semua Tileset.image) + PlayerSprite.load; layar status
  "memuat aset..." sampai semua siap; error → layar merah seperti M0.
- setTileImages(imgs) sebelum frame pertama.
- playerItem.draw: ganti rect 12×16 dengan sprite.draw(ctx, px, py, actor.dir, actor.moving,
  performance.now()); bayangan ellipse tetap digambar sebelum sprite. footY tetap dari renderPos.
- Skema anti-getar M0 DIPERTAHANKAN persis (drawX = camX + (rp.x - cr.x), dst).
- Debug hook DEV-only (untuk harness eval; produksi tidak kena):
  ```ts
  if (import.meta.env.DEV) {
    (window as any).__kyl = { actor, camera, map, screen: { x: 0, y: 0 } };
  }
  ```
  dan di render() (dalam guard DEV yang sama): `__kyl.screen.x = Math.round(rp.x - cr.x);`
  `__kyl.screen.y = Math.round(rp.y - cr.y);`
- `npm run build` wajib exit 0.

## Definisi selesai M1

1. Semua perilaku M0 utuh (suite eval lulus — evaluator yang memigrasi harness ke hook __kyl).
2. Screenshot desktop terlihat seperti game RPG: lantai kayu, dinding bertekstur, furnitur
   nyata, karakter beranimasi idle/jalan 4 arah.
3. Tanpa error console; build exit 0; fallback warna masih bekerja bila aset gagal dimuat.
