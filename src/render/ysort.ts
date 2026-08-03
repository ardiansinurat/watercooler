// Agen R — src/render/ysort.ts
// Urutkan item render berdasarkan posisi kaki (footY) lalu gambar dari belakang ke depan.

import type { RenderItem } from '../types';

/** footY yang tidak valid dianggap 0 supaya perbandingan sort tetap total (tanpa NaN). */
function key(it: RenderItem): number {
  const v = it.footY;
  return Number.isFinite(v) ? v : 0;
}

/**
 * Gambar semua item terurut menaik berdasarkan footY (sort STABIL: urutan masuk
 * dipertahankan untuk footY yang sama). Array `items` milik pemanggil tidak dimutasi.
 */
export function drawSorted(
  ctx: CanvasRenderingContext2D,
  items: RenderItem[],
  camX: number,
  camY: number
): void {
  const n = items.length;
  if (n === 0) return;

  // Sort indeks + tiebreak indeks = stabil di mesin JS mana pun.
  const order = new Array<number>(n);
  for (let i = 0; i < n; i++) order[i] = i;
  order.sort((a, b) => key(items[a]) - key(items[b]) || a - b);

  for (let i = 0; i < n; i++) {
    const it = items[order[i]];
    it.draw(ctx, camX, camY);
  }
}
