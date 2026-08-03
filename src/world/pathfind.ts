// Agen W — A* 4 arah di grid collision.
import type { GameMap, Vec2 } from '../types';
import { isBlocked, isWalkableTile } from './collision';

const NEAR_RADIUS = 3; // radius pencarian petak walkable pengganti bila target blocked

/** Heap biner minimum sederhana di atas array biasa (prioritas = fScore). */
class MinHeap {
  private items: number[] = [];
  constructor(private readonly f: Float64Array) {}

  get size(): number {
    return this.items.length;
  }

  push(idx: number): void {
    const a = this.items;
    a.push(idx);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.f[a[i]] < this.f[a[parent]]) {
        const t = a[i];
        a[i] = a[parent];
        a[parent] = t;
        i = parent;
      } else break;
    }
  }

  pop(): number {
    const a = this.items;
    const top = a[0];
    const last = a.pop() as number;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.f[a[l]] < this.f[a[m]]) m = l;
        if (r < a.length && this.f[a[r]] < this.f[a[m]]) m = r;
        if (m === i) break;
        const t = a[i];
        a[i] = a[m];
        a[m] = t;
        i = m;
      }
    }
    return top;
  }
}

/**
 * BFS 4 arah (menembus dinding) dari `tile` untuk mencari petak walkable
 * terdekat dengan jarak langkah <= NEAR_RADIUS. null kalau tidak ada.
 */
function nearestWalkable(map: GameMap, tx: number, ty: number): Vec2 | null {
  if (isWalkableTile(map, tx, ty)) return { x: tx, y: ty };

  const seen = new Set<number>();
  let frontier: Vec2[] = [{ x: tx, y: ty }];
  seen.add(ty * map.width + tx);

  for (let d = 1; d <= NEAR_RADIUS; d++) {
    const next: Vec2[] = [];
    for (const cur of frontier) {
      const cand: Vec2[] = [
        { x: cur.x + 1, y: cur.y },
        { x: cur.x - 1, y: cur.y },
        { x: cur.x, y: cur.y + 1 },
        { x: cur.x, y: cur.y - 1 },
      ];
      for (const c of cand) {
        if (c.x < 0 || c.y < 0 || c.x >= map.width || c.y >= map.height) continue;
        const key = c.y * map.width + c.x;
        if (seen.has(key)) continue;
        seen.add(key);
        if (isWalkableTile(map, c.x, c.y)) return c;
        next.push(c);
      }
    }
    frontier = next;
    if (frontier.length === 0) break;
  }
  return null;
}

/**
 * A* 4 arah. Hasil: daftar petak TERMASUK toTile, TANPA fromTile.
 * Kalau toTile blocked → target dialihkan ke petak walkable terdekat (radius <= 3).
 * null kalau tak tercapai.
 */
export function findPath(map: GameMap, fromTile: Vec2, toTile: Vec2): Vec2[] | null {
  const W = map.width;
  const H = map.height;

  const sx = Math.floor(fromTile.x);
  const sy = Math.floor(fromTile.y);
  if (sx < 0 || sy < 0 || sx >= W || sy >= H) return null;

  let gx = Math.floor(toTile.x);
  let gy = Math.floor(toTile.y);
  if (gx < 0 || gy < 0 || gx >= W || gy >= H) return null;

  if (isBlocked(map, gx, gy)) {
    const alt = nearestWalkable(map, gx, gy);
    if (!alt) return null;
    gx = alt.x;
    gy = alt.y;
  }

  const start = sy * W + sx;
  const goal = gy * W + gx;
  if (start === goal) return [];

  const n = W * H;
  const g = new Float64Array(n).fill(Infinity);
  const f = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);

  const h = (idx: number): number => Math.abs((idx % W) - gx) + Math.abs(Math.floor(idx / W) - gy);

  const open = new MinHeap(f);
  g[start] = 0;
  f[start] = h(start);
  open.push(start);

  let found = false;
  while (open.size > 0) {
    const cur = open.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;

    if (cur === goal) {
      found = true;
      break;
    }

    const cx = cur % W;
    const cy = (cur - cx) / W;
    const ng = g[cur] + 1;

    for (let k = 0; k < 4; k++) {
      const nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0);
      const ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (isBlocked(map, nx, ny)) continue;

      const ni = ny * W + nx;
      if (closed[ni]) continue;
      if (ng < g[ni]) {
        g[ni] = ng;
        f[ni] = ng + h(ni);
        parent[ni] = cur;
        open.push(ni);
      }
    }
  }

  if (!found) return null;

  const out: Vec2[] = [];
  let node = goal;
  while (node !== start && node !== -1) {
    out.push({ x: node % W, y: Math.floor(node / W) });
    node = parent[node];
  }
  if (node !== start) return null;

  out.reverse();
  return out;
}
