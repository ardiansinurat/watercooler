// Agen W — pencarian zona dari koordinat px dunia.
import { TILE } from '../types';
import type { GameMap, Vec2, Zone } from '../types';

/**
 * Petak yang DITEMPATI aktor yang titik kakinya ada di (x, y) px dunia.
 *
 * X: floor biasa. Y: baris TERBAWAH kotak tabrak (y-7 .. y-1, tepi bawah eksklusif).
 * Bedanya dengan floor(y/16) cuma satu kasus, tapi kasus itu sering terjadi:
 * ketika aktor menempel dinding selatan sebuah ruangan, tabrakan menghentikan
 * kakinya tepat di y = baris*16 + 1 — satu piksel MASUK ke baris dinding — padahal
 * seluruh kotak tabraknya masih di dalam ruangan. floor() akan menunjuk petak
 * DINDING (bukan bagian ruangan mana pun) sehingga roomAt() mengembalikan null
 * padahal pemain jelas-jelas berdiri di dalam ruangan.
 *
 * Rumus ini sama persis dengan tileMax() di world/collision, jadi "petak yang
 * ditempati" selalu petak yang sama dengan yang dipakai pemeriksaan tabrakan.
 */
export function occupiedTile(x: number, y: number): Vec2 {
  return { x: Math.floor(x / TILE), y: Math.ceil((y - 1) / TILE) - 1 };
}

/**
 * Zona pertama yang memuat PETAK (tx, ty). Uji rect dalam satuan petak —
 * tidak ada konversi px sama sekali, jadi tidak ada lagi selisih satu piksel.
 * `kind` opsional untuk menyaring jenis zona.
 */
export function zoneAtTile(map: GameMap, tx: number, ty: number, kind?: string): Zone | null {
  const ix = Math.floor(tx);
  const iy = Math.floor(ty);
  for (const z of map.zones) {
    if (kind !== undefined && z.kind !== kind) continue;
    if (ix >= z.tx && ix < z.tx + z.tw && iy >= z.ty && iy < z.ty + z.th) return z;
  }
  return null;
}

/** Shorthand: zona kind='room' pada petak tersebut. */
export function roomAtTile(map: GameMap, tx: number, ty: number): Zone | null {
  return zoneAtTile(map, tx, ty, 'room');
}

/**
 * Zona pertama yang memuat titik (x, y) px dunia.
 * Rect zona dalam petak → px: tx*16 <= x < (tx+tw)*16, ty*16 <= y < (ty+th)*16.
 * `kind` opsional untuk menyaring jenis zona.
 *
 * CATATAN: untuk posisi KAKI aktor pakai occupiedTile() + zoneAtTile() — versi px
 * ini memakai titik mentah, jadi kaki yang menempel dinding selatan bisa terbaca
 * di luar ruangan. Versi px tetap ada untuk titik bebas (mis. hasil tap layar).
 */
export function zoneAt(map: GameMap, x: number, y: number, kind?: string): Zone | null {
  for (const z of map.zones) {
    if (kind !== undefined && z.kind !== kind) continue;
    const x0 = z.tx * TILE;
    const y0 = z.ty * TILE;
    const x1 = (z.tx + z.tw) * TILE;
    const y1 = (z.ty + z.th) * TILE;
    if (x >= x0 && x < x1 && y >= y0 && y < y1) return z;
  }
  return null;
}

/** Shorthand: zona kind='room' pada titik tersebut. */
export function roomAt(map: GameMap, x: number, y: number): Zone | null {
  return zoneAt(map, x, y, 'room');
}
