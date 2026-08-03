// Agen R2 — src/render/tilemap.ts
// Parser Tiled JSON 1.10 (.tmj) + penggambar layer petak dari TILESET GAMBAR (M1),
// dengan fallback rect warna polos (M0) kalau aset belum/gagal dimuat.
// Hanya boleh meng-import dari ../types (lihat docs/M0-CONTRACT.md §Kepemilikan file).

import { TILE, BASE_W, BASE_H } from '../types';
import type { GameMap, RenderItem, Tileset, Zone } from '../types';

/* ------------------------------------------------------------------ *
 * Bentuk mentah Tiled JSON (dipakai internal, semua opsional/unknown
 * karena datanya datang dari jaringan dan harus divalidasi dulu).
 * ------------------------------------------------------------------ */

interface TiledProperty {
  name?: unknown;
  value?: unknown;
}

interface TiledObject {
  name?: unknown;
  type?: unknown;
  x?: unknown;
  y?: unknown;
  width?: unknown;
  height?: unknown;
  properties?: unknown;
}

interface TiledLayer {
  type?: unknown;
  name?: unknown;
  data?: unknown;
  objects?: unknown;
}

interface TiledTileset {
  firstgid?: unknown;
  name?: unknown;
  image?: unknown;
  columns?: unknown;
  tilecount?: unknown;
  tilewidth?: unknown;
  tileheight?: unknown;
  imagewidth?: unknown;
  imageheight?: unknown;
}

interface TiledMap {
  orientation?: unknown;
  infinite?: unknown;
  width?: unknown;
  height?: unknown;
  tilewidth?: unknown;
  tileheight?: unknown;
  layers?: unknown;
  tilesets?: unknown;
}

/** Layer tile yang WAJIB ada di peta. */
const REQUIRED_TILE_LAYERS = [
  'floor',
  'walls',
  'furniture_below',
  'furniture_above',
  'collision',
] as const;

/** Nama objectgroup zona yang WAJIB ada. */
const ZONES_LAYER = 'zones';

/** Bit flag flip/rotate Tiled disimpan di 3 bit teratas gid — dibuang saat parsing. */
const GID_FLAGS_MASK = 0x1fffffff;

/* ------------------------------------------------------------------ *
 * Warna (fallback M0: dipakai kalau tileset gambar belum siap)
 * ------------------------------------------------------------------ */

/** Warna per gid — fallback saat gambar tileset tidak tersedia. */
export const GID_COLORS: Record<number, string> = {
  1: '#cfc6a8', // lantai
  2: '#4a4458', // dinding
  3: '#7a5230', // furnitur (di bawah aktor, y-sort)
  4: '#96683c', // furnitur-atas (selalu menimpa aktor)
};

/** Warna untuk gid yang tidak dikenal — sengaja mencolok supaya kelihatan salah. */
const UNKNOWN_COLOR = '#f0f';

function colorForGid(gid: number): string {
  const c = GID_COLORS[gid];
  return c !== undefined ? c : UNKNOWN_COLOR;
}

/* ------------------------------------------------------------------ *
 * Peringatan sekali-saja (supaya console tidak banjir tiap frame)
 * ------------------------------------------------------------------ */

const warnedLayers = new Set<string>();

function warnOnce(key: string, msg: string): void {
  if (warnedLayers.has(key)) return;
  warnedLayers.add(key);
  console.warn(msg);
}

/* ------------------------------------------------------------------ *
 * loadMap — parser + validasi
 * ------------------------------------------------------------------ */

function fail(url: string, msg: string): never {
  throw new Error(`Peta "${url}": ${msg}`);
}

function isPosInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && Math.floor(v) === v;
}

/** Ambil nilai properti Tiled (array {name,value}) sebagai string. */
function propString(props: unknown, key: string): string | null {
  if (!Array.isArray(props)) return null;
  for (const raw of props as TiledProperty[]) {
    if (raw && typeof raw === 'object' && raw.name === key) {
      const v = raw.value;
      if (typeof v === 'string') return v;
      if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    }
  }
  return null;
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

/**
 * Baca `tilesets[]` .tmj.
 * - Peta LAMA tanpa field "tilesets" → [] (bukan error; fallback warna tetap jalan).
 * - Validasi keras: harus array, tiap entri objek, firstgid bilangan bulat > 0 dan MENAIK.
 * - Entri tanpa gambar / tanpa columns TETAP disimpan (supaya rentang gid tidak bergeser),
 *   tapi tidak akan pernah menghasilkan drawImage — otomatis jatuh ke fallback warna.
 */
function readTilesets(url: string, raw: unknown, tileWidth: number, tileHeight: number): Tileset[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) fail(url, '"tilesets" ada tapi bukan array.');

  const list = raw as TiledTileset[];
  const out: Tileset[] = [];
  let prev = 0;

  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (!t || typeof t !== 'object') fail(url, `tilesets[${i}] bukan objek.`);
    if (!isPosInt(t.firstgid)) {
      fail(url, `tilesets[${i}].firstgid tidak valid (harus bilangan bulat > 0).`);
    }
    const firstgid = t.firstgid;
    if (firstgid <= prev) {
      fail(url, `tilesets[${i}].firstgid=${firstgid} tidak menaik (sebelumnya ${prev}).`);
    }
    prev = firstgid;

    const name = typeof t.name === 'string' && t.name !== '' ? t.name : `tileset${i}`;
    const image = typeof t.image === 'string' ? t.image.trim() : '';

    const tw = isPosInt(t.tilewidth) ? t.tilewidth : tileWidth;
    const th = isPosInt(t.tileheight) ? t.tileheight : tileHeight;

    let columns = isPosInt(t.columns) ? t.columns : 0;
    if (columns === 0 && isPosInt(t.imagewidth) && tw > 0) {
      columns = Math.floor(t.imagewidth / tw);
    }

    let tilecount = isPosInt(t.tilecount) ? t.tilecount : 0;
    if (tilecount === 0 && columns > 0 && isPosInt(t.imageheight) && th > 0) {
      tilecount = columns * Math.floor(t.imageheight / th);
    }

    if (image !== '' && columns <= 0) {
      warnOnce(
        `ts:${url}:${i}`,
        `Peta "${url}": tilesets[${i}] ("${name}") punya image tapi tanpa "columns"/"imagewidth" yang sah — dipakai fallback warna.`
      );
    }

    out.push({ firstgid, name, image, columns, tilecount });
  }

  return out;
}

/**
 * Muat peta Tiled JSON (.tmj) dan ubah jadi GameMap.
 * Syarat: finite, orthogonal, tilelayer data = array angka polos (bukan base64),
 * layer floor/walls/furniture_below/furniture_above/collision + objectgroup zones ada.
 */
export async function loadMap(url: string): Promise<GameMap> {
  const res = await fetch(url);
  if (!res.ok) fail(url, `gagal dimuat (HTTP ${res.status} ${res.statusText}).`);

  let raw: unknown;
  try {
    raw = await res.json();
  } catch {
    fail(url, 'bukan JSON yang sah.');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    fail(url, 'isi bukan objek Tiled JSON.');
  }
  const tmj = raw as TiledMap;

  if (tmj.infinite === true) fail(url, 'peta infinite tidak didukung (harus finite).');
  if (tmj.orientation !== undefined && tmj.orientation !== 'orthogonal') {
    fail(url, `orientasi "${String(tmj.orientation)}" tidak didukung (harus orthogonal).`);
  }
  if (!isPosInt(tmj.width) || !isPosInt(tmj.height)) {
    fail(url, 'width/height peta tidak valid (harus bilangan bulat > 0).');
  }
  const width = tmj.width;
  const height = tmj.height;
  const tileWidth = isPosInt(tmj.tilewidth) ? tmj.tilewidth : TILE;
  const tileHeight = isPosInt(tmj.tileheight) ? tmj.tileheight : TILE;

  if (!Array.isArray(tmj.layers)) fail(url, 'tidak punya array "layers".');
  const layerList = tmj.layers as TiledLayer[];

  // Indeks layer berdasarkan nama.
  const byName = new Map<string, TiledLayer>();
  for (const l of layerList) {
    if (l && typeof l === 'object' && typeof l.name === 'string') byName.set(l.name, l);
  }

  const expected = width * height;
  const layers: Record<string, number[]> = {};

  const readTileLayer = (name: string): number[] => {
    const l = byName.get(name);
    if (!l) {
      fail(url, `layer wajib "${name}" tidak ditemukan (ada: ${[...byName.keys()].join(', ') || '-'}).`);
    }
    if (l.type !== 'tilelayer') {
      fail(url, `layer "${name}" bertipe "${String(l.type)}", seharusnya "tilelayer".`);
    }
    if (typeof l.data === 'string') {
      fail(url, `layer "${name}" memakai data terenkode (base64/csv-string); butuh array angka polos.`);
    }
    if (!Array.isArray(l.data)) {
      fail(url, `layer "${name}" tidak punya array "data".`);
    }
    const src = l.data as unknown[];
    if (src.length !== expected) {
      fail(url, `layer "${name}" punya ${src.length} petak, seharusnya ${expected} (${width}x${height}).`);
    }
    const out = new Array<number>(expected);
    for (let i = 0; i < expected; i++) {
      const v = src[i];
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        fail(url, `layer "${name}" indeks ${i} bukan angka (gid harus angka polos).`);
      }
      out[i] = (v >>> 0) & GID_FLAGS_MASK;
    }
    return out;
  };

  for (const name of REQUIRED_TILE_LAYERS) layers[name] = readTileLayer(name);

  // Layer tile tambahan (kalau ada) ikut dibawa supaya generik.
  for (const l of layerList) {
    if (!l || l.type !== 'tilelayer' || typeof l.name !== 'string') continue;
    if (layers[l.name] !== undefined) continue;
    if (Array.isArray(l.data) && l.data.length === expected) {
      layers[l.name] = readTileLayer(l.name);
    }
  }

  // collision: gid != 0 -> blocked.
  const colData = layers['collision'];
  const collision = new Array<boolean>(expected);
  for (let i = 0; i < expected; i++) collision[i] = colData[i] !== 0;

  // zones: objectgroup.
  const zoneLayer = byName.get(ZONES_LAYER);
  if (!zoneLayer) {
    fail(url, `objectgroup wajib "${ZONES_LAYER}" tidak ditemukan (ada: ${[...byName.keys()].join(', ') || '-'}).`);
  }
  if (zoneLayer.type !== 'objectgroup') {
    fail(url, `layer "${ZONES_LAYER}" bertipe "${String(zoneLayer.type)}", seharusnya "objectgroup".`);
  }
  if (!Array.isArray(zoneLayer.objects)) {
    fail(url, `objectgroup "${ZONES_LAYER}" tidak punya array "objects".`);
  }

  const zones: Zone[] = [];
  for (const o of zoneLayer.objects as TiledObject[]) {
    if (!o || typeof o !== 'object') continue;
    const objName = typeof o.name === 'string' ? o.name : '';
    const kind = propString(o.properties, 'kind') ?? (typeof o.type === 'string' ? o.type : '');
    const key = propString(o.properties, 'key') ?? objName;
    const name = propString(o.properties, 'name') ?? objName;
    zones.push({
      kind,
      key,
      name,
      tx: Math.round(num(o.x) / tileWidth),
      ty: Math.round(num(o.y) / tileHeight),
      tw: Math.round(num(o.width) / tileWidth),
      th: Math.round(num(o.height) / tileHeight),
    });
  }

  const tilesets = readTilesets(url, tmj.tilesets, tileWidth, tileHeight);

  return { width, height, tileWidth, tileHeight, layers, collision, zones, tilesets };
}

/* ------------------------------------------------------------------ *
 * Gambar tileset (M1)
 * ------------------------------------------------------------------ */

/** Kunci = Tileset.image (path server, persis seperti di .tmj). */
let tileImages: Record<string, HTMLImageElement> = {};

/**
 * Daftarkan gambar tileset yang sudah dimuat (lihat src/core/assets.ts).
 * Dipanggil main SEKALI setelah loadImages, sebelum frame pertama.
 * Sebelum ini dipanggil (atau untuk gambar yang tidak ada), penggambaran
 * otomatis memakai fallback rect warna — dev tetap hidup tanpa aset.
 */
export function setTileImages(imgs: Record<string, HTMLImageElement>): void {
  tileImages = imgs !== null && typeof imgs === 'object' ? imgs : {};
}

/** Hasil sampingan tileImageFor — dipakai langsung, tanpa alokasi per petak. */
let srcX = 0;
let srcY = 0;

/** Indeks tileset TERAKHIR yang firstgid <= gid; -1 kalau tidak ada. */
function tilesetIndexForGid(tilesets: Tileset[], gid: number): number {
  let lo = 0;
  let hi = tilesets.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (tilesets[mid].firstgid <= gid) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

/**
 * Resolve gid -> gambar sumber + (srcX, srcY) potongan tile.
 * Kembalikan null kalau tidak bisa digambar (belum setTileImages, gid di luar
 * rentang, tileset tanpa gambar, dll) — pemanggil pakai fallback warna.
 */
function tileImageFor(map: GameMap, gid: number, tw: number, th: number): HTMLImageElement | null {
  if (gid <= 0) return null;
  const sets = map.tilesets;
  if (!sets || sets.length === 0) return null;

  const idx = tilesetIndexForGid(sets, gid);
  if (idx < 0) return null;
  const ts = sets[idx];
  if (ts.columns <= 0 || ts.image === '') return null;

  const local = gid - ts.firstgid;
  if (local < 0) return null;
  if (ts.tilecount > 0 && local >= ts.tilecount) return null;

  const img = tileImages[ts.image];
  if (img === undefined || img === null) return null;
  // Gambar belum selesai dimuat / rusak -> jangan drawImage (Chrome melempar).
  if (img.complete === false || img.naturalWidth === 0) return null;

  const sx = (local % ts.columns) * tw;
  const sy = Math.floor(local / ts.columns) * th;
  if (sx + tw > img.naturalWidth || sy + th > img.naturalHeight) return null;

  srcX = sx;
  srcY = sy;
  return img;
}

/* ------------------------------------------------------------------ *
 * drawTileLayer
 * ------------------------------------------------------------------ */

/**
 * Gambar satu layer tile (gid != 0): potongan 16×16 dari tileset, PAS di sel.
 * Kalau gambar tidak tersedia → rect warna GID_COLORS/magenta (fallback M0).
 * Hanya petak yang masuk viewport (culling camX..camX+BASE_W, camY..camY+BASE_H).
 * camX/camY diasumsikan SUDAH dibulatkan pemanggil (Camera.rx/ry) — anti getar.
 */
export function drawTileLayer(
  ctx: CanvasRenderingContext2D,
  map: GameMap,
  layerName: string,
  camX: number,
  camY: number
): void {
  const data = map.layers[layerName];
  if (!data) {
    warnOnce(`draw:${layerName}`, `drawTileLayer: layer "${layerName}" tidak ada di peta.`);
    return;
  }

  const tw = map.tileWidth || TILE;
  const th = map.tileHeight || TILE;

  // Culling: hanya kolom/baris yang bersinggungan dengan viewport.
  const x0 = Math.max(0, Math.floor(camX / tw));
  const y0 = Math.max(0, Math.floor(camY / th));
  const x1 = Math.min(map.width - 1, Math.floor((camX + BASE_W - 1) / tw));
  const y1 = Math.min(map.height - 1, Math.floor((camY + BASE_H - 1) / th));
  if (x1 < x0 || y1 < y0) return;

  let cur = '';
  for (let ty = y0; ty <= y1; ty++) {
    const row = ty * map.width;
    const dy = ty * th - camY;
    for (let tx = x0; tx <= x1; tx++) {
      const gid = data[row + tx];
      if (gid === 0) continue;
      const dx = tx * tw - camX;

      const img = tileImageFor(map, gid, tw, th);
      if (img !== null) {
        ctx.drawImage(img, srcX, srcY, tw, th, dx, dy, tw, th);
        continue;
      }

      const color = colorForGid(gid);
      if (color !== cur) {
        cur = color;
        ctx.fillStyle = color;
      }
      ctx.fillRect(dx, dy, tw, th);
    }
  }
}

/* ------------------------------------------------------------------ *
 * furnitureRenderItems
 * ------------------------------------------------------------------ */

/**
 * Satu RenderItem per petak gid != 0 di layer itu.
 * Furnitur digambar 16×16 PAS di selnya (variasi/tinggi sudah dibakar di data peta);
 * footY = (ty+1)*16 — tepi bawah petak — yang menentukan urutan y-sort.
 * Gambar diresolve saat draw(), jadi aset yang datang belakangan tetap terpakai;
 * kalau tidak ada → rect warna fallback.
 */
export function furnitureRenderItems(map: GameMap, layerName: string): RenderItem[] {
  const data = map.layers[layerName];
  if (!data) {
    warnOnce(`furn:${layerName}`, `furnitureRenderItems: layer "${layerName}" tidak ada di peta.`);
    return [];
  }

  const tw = map.tileWidth || TILE;
  const th = map.tileHeight || TILE;
  const items: RenderItem[] = [];

  for (let ty = 0; ty < map.height; ty++) {
    const row = ty * map.width;
    for (let tx = 0; tx < map.width; tx++) {
      const gid = data[row + tx];
      if (gid === 0) continue;

      const wx = tx * tw; // px dunia, sisi kiri
      const wy = ty * th; // px dunia, sisi atas (pas di sel)

      items.push({
        footY: (ty + 1) * th, // kaki = tepi bawah petak
        draw(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
          const dx = wx - camX;
          const dy = wy - camY;
          const img = tileImageFor(map, gid, tw, th);
          if (img !== null) {
            ctx.drawImage(img, srcX, srcY, tw, th, dx, dy, tw, th);
            return;
          }
          ctx.fillStyle = colorForGid(gid);
          ctx.fillRect(dx, dy, tw, th);
        },
      });
    }
  }

  return items;
}
