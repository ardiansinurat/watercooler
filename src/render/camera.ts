// Agen R — src/render/camera.ts
// Kamera pengikut: smoothing eksponensial (frame-rate-independent), clamp ke tepi peta,
// pemusatan bila peta lebih kecil dari viewport, dan pembulatan koordinat gambar (anti getar).

import { BASE_W, BASE_H, TILE } from '../types';
import type { GameMap, Vec2 } from '../types';

/** Kekuatan smoothing (per detik). Makin besar = makin cepat menempel ke target. */
const FOLLOW_K = 8;

/** Di bawah jarak ini kamera dianggap sudah sampai — hentikan sisa gerak float. */
const SNAP_EPS = 0.05;

/** Clamp nilai ke [lo, hi]; kalau hi < lo (peta lebih kecil dari layar) -> tengahkan. */
function clampAxis(v: number, mapPx: number, viewPx: number): number {
  const max = mapPx - viewPx;
  if (max <= 0) return max / 2; // peta lebih kecil/sama: pusatkan (nilai negatif = geser ke kanan/bawah)
  return v < 0 ? 0 : v > max ? max : v;
}

export class Camera {
  /** Pojok kiri-atas viewport dalam px dunia (float internal). */
  x = 0;
  y = 0;

  /** Posisi kamera pada step update SEBELUMNYA (untuk interpolasi render). */
  prevX = 0;
  prevY = 0;

  /** Target ideal (sudah di-clamp) supaya `target` berada di tengah layar. */
  private desired(target: Vec2, map: GameMap, out: Vec2): Vec2 {
    const tw = map.tileWidth || TILE;
    const th = map.tileHeight || TILE;
    const mapPxW = map.width * tw;
    const mapPxH = map.height * th;
    out.x = clampAxis(target.x - BASE_W / 2, mapPxW, BASE_W);
    out.y = clampAxis(target.y - BASE_H / 2, mapPxH, BASE_H);
    return out;
  }

  /** Buffer supaya follow() tidak mengalokasi objek tiap frame. */
  private _tmp: Vec2 = { x: 0, y: 0 };

  /**
   * Ikuti target dengan smoothing eksponensial yang tidak tergantung frame rate:
   * x += (tx - x) * (1 - exp(-k*dt)).
   */
  follow(target: Vec2, map: GameMap, dt: number): void {
    // Simpan posisi step sebelumnya SEKALI per update — dasar interpolasi render.
    this.prevX = this.x;
    this.prevY = this.y;

    const d = this.desired(target, map, this._tmp);
    if (!Number.isFinite(dt) || dt <= 0) {
      // Tidak ada waktu berlalu: cukup pastikan posisi tetap valid.
      this.clamp(map);
      return;
    }
    const f = 1 - Math.exp(-FOLLOW_K * dt);
    this.x += (d.x - this.x) * f;
    this.y += (d.y - this.y) * f;
    if (Math.abs(d.x - this.x) < SNAP_EPS) this.x = d.x;
    if (Math.abs(d.y - this.y) < SNAP_EPS) this.y = d.y;
    this.clamp(map);
  }

  /** Langsung ke target tanpa smoothing (frame pertama / teleport). */
  snapTo(target: Vec2, map: GameMap): void {
    const d = this.desired(target, map, this._tmp);
    this.x = d.x;
    this.y = d.y;
    // Tanpa smoothing: tidak ada gerak antar step, jadi prev = posisi baru.
    this.prevX = d.x;
    this.prevY = d.y;
  }

  /** Paksa posisi kamera kembali ke dalam batas peta. */
  clamp(map: GameMap): void {
    const tw = map.tileWidth || TILE;
    const th = map.tileHeight || TILE;
    const mapPxW = map.width * tw;
    const mapPxH = map.height * th;
    this.x = clampAxis(this.x, mapPxW, BASE_W);
    this.y = clampAxis(this.y, mapPxH, BASE_H);
    // prev ikut di-clamp dengan cara yang sama supaya interpolasi tidak
    // "meloncat" satu frame setelah clamp (mis. sesudah resize).
    this.prevX = clampAxis(this.prevX, mapPxW, BASE_W);
    this.prevY = clampAxis(this.prevY, mapPxH, BASE_H);
  }

  /**
   * Posisi kamera terinterpolasi antara step update sebelumnya dan sekarang
   * (float, BELUM dibulatkan). Dipakai render() supaya kamera bergerak semulus
   * aktor: kalau kamera hanya berubah tiap step 60Hz sementara aktor digambar
   * di renderPos(alpha), posisi pemain relatif layar akan maju-mundur 1px.
   */
  renderPos(alpha: number): Vec2 {
    return {
      x: this.prevX + (this.x - this.prevX) * alpha,
      y: this.prevY + (this.y - this.prevY) * alpha,
    };
  }

  /** Koordinat gambar (dibulatkan). SEMUA penggambaran harus pakai ini — anti getar. */
  get rx(): number {
    return Math.round(this.x);
  }

  get ry(): number {
    return Math.round(this.y);
  }

  /** Layar basis (0..BASE_W, 0..BASE_H) -> px dunia. Pakai rx/ry agar konsisten dgn gambar. */
  screenToWorld(sx: number, sy: number): Vec2 {
    return { x: sx + this.rx, y: sy + this.ry };
  }
}
