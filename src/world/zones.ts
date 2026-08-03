// Agen W — pencarian zona dari koordinat px dunia.
import { TILE } from '../types';
import type { GameMap, Zone } from '../types';

/**
 * Zona pertama yang memuat titik (x, y) px dunia.
 * Rect zona dalam petak → px: tx*16 <= x < (tx+tw)*16, ty*16 <= y < (ty+th)*16.
 * `kind` opsional untuk menyaring jenis zona.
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
