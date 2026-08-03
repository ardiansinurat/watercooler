// Agen W — aktor (pemain / NPC) dengan gerak manual + ikut jalur A*.
import { PLAYER_SPEED } from '../config';
import { TILE } from '../types';
import type { Dir, GameMap, Vec2 } from '../types';
import { moveActor } from './collision';
import { occupiedTile } from './zones';

const EPS = 1e-6;

/** Pusat petak sebagai waypoint: (tx*16+8, ty*16+12) — kaki sedikit di bawah tengah. */
function tileToWaypoint(t: Vec2): Vec2 {
  return { x: t.x * TILE + 8, y: t.y * TILE + 12 };
}

export class Actor {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  dir: Dir = 'down';
  moving = false;
  speed = PLAYER_SPEED; // px/detik

  private path: Vec2[] = []; // waypoint dalam px dunia
  private idx = 0;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
  }

  /**
   * Ikuti daftar petak (hasil A*, TANPA petak asal) sebagai jalur waypoint.
   *
   * Waypoint pertama disisipi PUSAT PETAK YANG SEDANG DITEMPATI, kecuali aktor
   * memang sudah tepat di pusatnya. Alasannya: penelusuran jalur menggerakkan
   * aktor lurus dari posisi sekarang ke waypoint berikutnya TANPA uji tabrakan.
   * Kalau posisi awal tidak di pusat petak (habis jalan manual, berhenti menempel
   * dinding, dsb.), segmen pertama menuju pusat petak TETANGGA jadi miring dan
   * menyerempet sudut tembok — terlihat sebagai badan menembus dinding ~0,7 px.
   * Dengan sisipan ini setiap segmen selalu pusat→pusat petak bertetangga
   * (lurus horizontal/vertikal), jadi tidak ada lagi potongan sudut.
   *
   * Petak yang ditempati memakai zones.occupiedTile — SATU rumus yang sama
   * dengan pemeriksaan ruangan (main/bots), supaya tidak ada dua definisi
   * "aktor ini ada di petak mana" yang bisa berbeda satu baris.
   */
  setPath(tiles: Vec2[]): void {
    this.idx = 0;
    if (tiles.length === 0) {
      this.path = [];
      return;
    }

    const wps = tiles.map(tileToWaypoint);
    const here = tileToWaypoint(occupiedTile(this.x, this.y));
    if (Math.abs(here.x - this.x) > EPS || Math.abs(here.y - this.y) > EPS) {
      wps.unshift(here);
    }
    this.path = wps;
  }

  clearPath(): void {
    this.path = [];
    this.idx = 0;
  }

  hasPath(): boolean {
    return this.idx < this.path.length;
  }

  update(dt: number, map: GameMap, inputDir: Vec2): void {
    this.prevX = this.x;
    this.prevY = this.y;

    if (dt <= 0) {
      this.moving = false;
      return;
    }

    const hasInput = inputDir.x !== 0 || inputDir.y !== 0;

    if (hasInput) {
      // Input manual membatalkan jalur yang sedang diikuti.
      this.clearPath();

      let ux = inputDir.x;
      let uy = inputDir.y;
      const len = Math.sqrt(ux * ux + uy * uy);
      if (len > 0) {
        ux /= len;
        uy /= len;
      }
      const dx = ux * this.speed * dt;
      const dy = uy * this.speed * dt;

      const next = moveActor(map, { x: this.x, y: this.y }, dx, dy);
      this.x = next.x;
      this.y = next.y;

      // Hadap mengikuti INPUT, meski gerakan tertahan dinding.
      this.faceBy(dx, dy);
    } else if (this.hasPath()) {
      let budget = this.speed * dt;
      let mvx = 0;
      let mvy = 0;

      // Satu step bisa melewati beberapa waypoint sekaligus (tanpa overshoot).
      while (budget > EPS && this.idx < this.path.length) {
        const wp = this.path[this.idx];
        const ddx = wp.x - this.x;
        const ddy = wp.y - this.y;
        const dist = Math.sqrt(ddx * ddx + ddy * ddy);

        if (dist <= budget || dist <= EPS) {
          // Sisa jarak lebih kecil dari langkah: snap ke waypoint, lanjut yang berikutnya.
          this.x = wp.x;
          this.y = wp.y;
          mvx += ddx;
          mvy += ddy;
          budget -= dist;
          this.idx++;
        } else {
          const s = budget / dist;
          this.x += ddx * s;
          this.y += ddy * s;
          mvx += ddx * s;
          mvy += ddy * s;
          budget = 0;
        }
      }

      if (this.idx >= this.path.length) this.clearPath();
      this.faceBy(mvx, mvy);
    }

    this.moving = Math.abs(this.x - this.prevX) > EPS || Math.abs(this.y - this.prevY) > EPS;
  }

  renderPos(alpha: number): Vec2 {
    return {
      x: this.prevX + (this.x - this.prevX) * alpha,
      y: this.prevY + (this.y - this.prevY) * alpha,
    };
  }

  /** Arah hadap dari komponen gerakan yang dominan. */
  private faceBy(dx: number, dy: number): void {
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (ax <= EPS && ay <= EPS) return;
    if (ax >= ay) this.dir = dx > 0 ? 'right' : 'left';
    else this.dir = dy > 0 ? 'down' : 'up';
  }
}
