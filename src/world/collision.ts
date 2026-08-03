// Agen W — tabrakan grid.
import { TILE } from '../types';
import type { GameMap, Vec2 } from '../types';

// Kotak tabrak aktor relatif titik KAKI (tengah-bawah):
//   x-5 .. x+5  (lebar 10, tepi kanan eksklusif)
//   y-7 .. y-1  (tinggi 6, tepi bawah eksklusif)
const HALF_W = 5;
const BOX_TOP = 7;
const BOX_BOTTOM = 1;

/** Petak yang memuat koordinat px `v` (tepi awal, inklusif). */
function tileMin(v: number): number {
  return Math.floor(v / TILE);
}

/** Petak terakhir yang tersentuh oleh tepi px `v` yang EKSKLUSIF. */
function tileMax(v: number): number {
  return Math.ceil(v / TILE) - 1;
}

/** true = tidak bisa dilewati. Di luar peta juga dianggap blocked. */
export function isBlocked(map: GameMap, tx: number, ty: number): boolean {
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return true;
  const ix = Math.floor(tx);
  const iy = Math.floor(ty);
  if (ix < 0 || iy < 0 || ix >= map.width || iy >= map.height) return true;
  return map.collision[iy * map.width + ix] === true;
}

export function isWalkableTile(map: GameMap, tx: number, ty: number): boolean {
  return !isBlocked(map, tx, ty);
}

/** Kolom petak paling kiri/kanan yang disentuh kotak tabrak pada posisi kaki x. */
function colRange(x: number): [number, number] {
  return [tileMin(x - HALF_W), tileMax(x + HALF_W)];
}

/** Baris petak paling atas/bawah yang disentuh kotak tabrak pada posisi kaki y. */
function rowRange(y: number): [number, number] {
  return [tileMin(y - BOX_TOP), tileMax(y - BOX_BOTTOM)];
}

/**
 * Apakah kotak tabrak pada posisi kaki (x, y) bebas?
 * Kotak 10x6 px pada grid 16 px selalu menyentuh maksimal 2x2 petak,
 * jadi ini persis pemeriksaan 4 sudut.
 */
function boxFree(map: GameMap, x: number, y: number): boolean {
  const [c0, c1] = colRange(x);
  const [r0, r1] = rowRange(y);
  for (let ty = r0; ty <= r1; ty++) {
    for (let tx = c0; tx <= c1; tx++) {
      if (isBlocked(map, tx, ty)) return false;
    }
  }
  return true;
}

function rowsBlockedAt(map: GameMap, col: number, r0: number, r1: number): boolean {
  for (let r = r0; r <= r1; r++) {
    if (isBlocked(map, col, r)) return true;
  }
  return false;
}

function colsBlockedAt(map: GameMap, row: number, c0: number, c1: number): boolean {
  for (let c = c0; c <= c1; c++) {
    if (isBlocked(map, c, row)) return true;
  }
  return false;
}

/**
 * Geser sumbu X sejauh mungkin (menempel dinding) — bukan membatalkan total,
 * supaya gerakan tidak terasa "lengket" saat menyerempet tembok.
 */
function slideX(map: GameMap, x: number, y: number, dx: number): number {
  const [r0, r1] = rowRange(y);
  const target = x + dx;

  if (dx > 0) {
    const cStart = tileMax(x + HALF_W);
    const cEnd = tileMax(target + HALF_W);
    for (let c = cStart + 1; c <= cEnd; c++) {
      if (rowsBlockedAt(map, c, r0, r1)) {
        return Math.max(x, c * TILE - HALF_W);
      }
    }
  } else {
    const cStart = tileMin(x - HALF_W);
    const cEnd = tileMin(target - HALF_W);
    for (let c = cStart - 1; c >= cEnd; c--) {
      if (rowsBlockedAt(map, c, r0, r1)) {
        return Math.min(x, (c + 1) * TILE + HALF_W);
      }
    }
  }
  return target;
}

/** Sama seperti slideX tetapi untuk sumbu Y. */
function slideY(map: GameMap, x: number, y: number, dy: number): number {
  const [c0, c1] = colRange(x);
  const target = y + dy;

  if (dy > 0) {
    const rStart = tileMax(y - BOX_BOTTOM);
    const rEnd = tileMax(target - BOX_BOTTOM);
    for (let r = rStart + 1; r <= rEnd; r++) {
      if (colsBlockedAt(map, r, c0, c1)) {
        return Math.max(y, r * TILE + BOX_BOTTOM);
      }
    }
  } else {
    const rStart = tileMin(y - BOX_TOP);
    const rEnd = tileMin(target - BOX_TOP);
    for (let r = rStart - 1; r >= rEnd; r--) {
      if (colsBlockedAt(map, r, c0, c1)) {
        return Math.min(y, (r + 1) * TILE + BOX_TOP);
      }
    }
  }
  return target;
}

/**
 * Gerakkan titik kaki aktor sejauh (dx, dy) dengan tabrakan per-sumbu.
 * X dulu, lalu Y (memakai X yang sudah terkoreksi) — sehingga menabrak
 * dinding pada satu sumbu tidak menghentikan sumbu lainnya (slide).
 * Mengembalikan Vec2 BARU; `pos` tidak dimutasi.
 */
export function moveActor(map: GameMap, pos: Vec2, dx: number, dy: number): Vec2 {
  let nx = pos.x;
  let ny = pos.y;

  if (dx !== 0) {
    const tx = nx + dx;
    if (boxFree(map, tx, ny)) {
      nx = tx;
    } else {
      const partial = slideX(map, nx, ny, dx);
      if (partial !== nx && boxFree(map, partial, ny)) nx = partial;
    }
  }

  if (dy !== 0) {
    const ty = ny + dy;
    if (boxFree(map, nx, ty)) {
      ny = ty;
    } else {
      const partial = slideY(map, nx, ny, dy);
      if (partial !== ny && boxFree(map, nx, partial)) ny = partial;
    }
  }

  return { x: nx, y: ny };
}
