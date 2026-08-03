// Kecepatan animasi (IDLE_FPS, RUN_FPS) tinggal di src/config.ts — nilainya sama,
// hanya dipusatkan supaya penyetelan rasa ada di satu tempat.
import { IDLE_FPS, RUN_FPS } from '../config';
import type { Dir } from '../types';

/**
 * Sprite karakter Adam (LimeZu Modern Interiors Free v2.2, 16x16 pack).
 *
 * TATA LETAK SHEET — diverifikasi empiris, bukan tebakan:
 *   public/assets/char/Adam_idle_anim_16x16.png  ->  384 x 32 px
 *   public/assets/char/Adam_run_16x16.png        ->  384 x 32 px
 *
 * Keduanya SATU BARIS berisi 24 frame @ 16x32 px (384/16 = 24, 32/32 = 1 baris),
 * dikelompokkan per arah 6 frame, dengan urutan (dicek dengan melihat piksel wajah):
 *
 *   frame  0..5   RIGHT  wajah/mata di sisi KANAN kepala (profil menghadap kanan)
 *   frame  6..11  UP     tidak ada piksel kulit wajah sama sekali (punggung kepala)
 *   frame 12..17  LEFT   wajah/mata di sisi KIRI kepala (cermin dari kelompok RIGHT)
 *   frame 18..23  DOWN   wajah penuh, dua mata menghadap kamera
 *
 * Karena hanya ada satu baris, sy SELALU 0 dan sx = (indeksArah * 6 + frame) * 16.
 *
 * ANCHOR: kaki (tengah-bawah). Pada sheet idle, piksel paling bawah setiap frame
 * ada tepat di y = 31 (baris terakhir frame), jadi menggambar di
 * footY - FRAME_H sudah membuat telapak kaki mendarat persis di footY.
 * Sebagian frame run memang naik 1 px (maxY = 30) — itu pantulan langkah yang
 * disengaja oleh senimannya, bukan offset sistematis, jadi TIDAK dikompensasi.
 */

const FRAME_W = 16;
const FRAME_H = 32;
const HALF_W = FRAME_W / 2; // 8 — anchor tengah horizontal
const FRAMES_PER_DIR = 6;

/**
 * Geseran vertikal tambahan (px, positif = turun) kalau kaki sprite tidak
 * menyentuh piksel terbawah frame. Untuk Adam kaki tepat di baris terakhir,
 * sehingga nilainya 0.
 */
const FOOT_OFFSET = 0;

/** Indeks kelompok arah di dalam baris tunggal sheet. */
const DIR_INDEX: Record<Dir, number> = {
  right: 0,
  up: 1,
  left: 2,
  down: 3,
};

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = (): void => resolve(img);
    img.onerror = (): void => {
      reject(new Error(`PlayerSprite: gagal memuat sprite '${url}'`));
    };
    img.src = url;
  });
}

export class PlayerSprite {
  private readonly idleSheet: HTMLImageElement;
  private readonly runSheet: HTMLImageElement;

  private constructor(idleSheet: HTMLImageElement, runSheet: HTMLImageElement) {
    this.idleSheet = idleSheet;
    this.runSheet = runSheet;
  }

  static load(idleUrl: string, runUrl: string): Promise<PlayerSprite> {
    return Promise.all([loadImage(idleUrl), loadImage(runUrl)]).then(
      (sheets) => new PlayerSprite(sheets[0], sheets[1]),
    );
  }

  /**
   * footX/footY SUDAH koordinat layar (pemanggil yang mengurus kamera).
   * Tanpa alokasi apa pun per frame: hanya aritmetika + satu drawImage.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    footX: number,
    footY: number,
    dir: Dir,
    moving: boolean,
    timeMs: number,
  ): void {
    const sheet = moving ? this.runSheet : this.idleSheet;
    const fps = moving ? RUN_FPS : IDLE_FPS;

    // `timeMs > 0` sekaligus menjaring NaN dan waktu negatif (NaN > 0 === false),
    // supaya indeks frame tidak pernah keluar dari 0..FRAMES_PER_DIR-1.
    const t = timeMs > 0 ? timeMs : 0;
    const frame = Math.floor((t * fps) / 1000) % FRAMES_PER_DIR;

    // Koordinat sumber selalu integer: kelipatan 16 pada sumbu x, 0 pada sumbu y.
    const sx = (DIR_INDEX[dir] * FRAMES_PER_DIR + frame) * FRAME_W;

    ctx.drawImage(
      sheet,
      sx,
      0,
      FRAME_W,
      FRAME_H,
      Math.round(footX) - HALF_W,
      Math.round(footY) - FRAME_H + FOOT_OFFSET,
      FRAME_W,
      FRAME_H,
    );
  }
}
