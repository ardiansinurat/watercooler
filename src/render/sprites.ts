// Kecepatan animasi (IDLE_FPS, RUN_FPS, SIT_FPS, PHONE_FPS) tinggal di src/config.ts —
// nilainya sama, hanya dipusatkan supaya penyetelan rasa ada di satu tempat.
import { IDLE_FPS, RUN_FPS, SIT_FPS, PHONE_FPS } from '../config';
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
 *
 * ==================================================================
 * M4 — POSE TAMBAHAN (sit & phone). Tata letaknya BEDA dari idle/run.
 * ==================================================================
 *
 * Diverifikasi empiris untuk KEEMPAT karakter (Adam, Alex, Amelia, Bob):
 * dimensi + perbandingan piksel per frame, bukan tebakan.
 *
 * --- public/assets/char/<Nama>_sit_16x16.png -> 384 x 32 px ---
 *
 * Satu baris, TAPI langkah selnya 32 px, bukan 16: 12 sel animasi @ 32x32.
 * Karakter yang duduk hanya 16 px lebar dan digambar TIDAK di tepi kiri sel —
 * ia digeser ke dalam, dan geserannya berbeda untuk hadap-kanan vs hadap-kiri
 * (sosok yang duduk bersandar ke belakang, jadi mencerminkannya menggeser
 * kotak isinya). Jendela 16x32 yang benar:
 *
 *   sel  0..5   RIGHT   sx = sel*32 + 6
 *   sel  6..11  LEFT    sx = sel*32 + 10
 *   UP / DOWN           TIDAK ADA di sheet ini (hanya 2 arah!)
 *
 * Bukti bahwa jendela +6/+10 memang yang dimaksud senimannya:
 *   - Nol piksel opaque jatuh di luar jendela itu (keempat karakter, 12 sel).
 *   - Kotak isi horizontal di dalam jendela SAMA PERSIS dengan kotak isi frame
 *     idle karakter yang sama (Adam x0..15, Alex/Amelia x1..14, Bob x1..13).
 *   - Badan atas (baris 0..23) tiap jendela beda hanya 1..49 px dari frame idle
 *     BERNOMOR SAMA arah itu, sementara terhadap tiga arah idle lain bedanya
 *     122..212 px — jadi penetapan RIGHT/LEFT terukur, bukan tafsiran mata.
 *   - Sel 0..5 adalah cermin horizontal sel 6..11: 0..13 px beda, setara
 *     asimetri bawaan cermin kanan/kiri sheet idle sendiri (0..24 px).
 *
 * 6 frame per arah, kadensnya sama dengan idle (frame 0,1 dan 4,5 di y-atas 9;
 * frame 2,3 naik 1 px) — jadi SIT_FPS boleh disamakan dengan IDLE_FPS.
 *
 * ANCHOR: piksel terbawah sosok duduk ada di y = 30, satu px DI ATAS baris
 * terakhir frame (idle: 31). Itu memang pantatnya, bukan telapak kaki, dan
 * baris teratas kepalanya sama persis dengan idle — jadi tidak ada offset
 * yang perlu dikompensasi: menggambar di footY - FRAME_H membuat kepala
 * sosok duduk sejajar kepala sosok berdiri, tanpa lompatan saat pose berganti.
 *
 * --- public/assets/char/<Nama>_phone_16x16.png -> 144 x 32 px ---
 *
 * Satu baris, 9 frame @ 16x32 biasa (langkah 16, seperti idle) — TAPI hanya
 * SATU arah: DOWN (menghadap kamera). Terukur: pita wajah (baris 16..22) tujuh
 * frame "kepala menunduk" (0-4, 7, 8) beda 0..23 px dari idle-DOWN f18 dan dua
 * frame "kepala terangkat" (5, 6) beda 48..63 px — semuanya masih di bawah beda
 * terhadap up/left/right yang 66..104 px. Tidak ada satu pun pasangan frame yang
 * saling mencerminkan, jadi memang bukan sheet multi-arah.
 *
 *   frame 0..8  DOWN    sx = frame*16
 *   RIGHT / UP / LEFT   TIDAK ADA di sheet ini
 *
 * Kotak isinya identik dengan idle (y 9..31 / 10..31), jadi anchor kaki sama
 * persis dengan idle — nol offset.
 *
 * --- Varian sit yang TIDAK dipakai (didokumentasikan supaya tidak dicoba lagi) ---
 *
 *   <Nama>_sit2_16x16.png  384x32, 12 sel @32 — sosok duduk kaki menjulur ke
 *     depan, digambar 7 px LEBIH TINGGI (kotak isi y 2..24). Perlu kursi supaya
 *     tidak melayang, dan pada Adam isinya 17 px lebar sehingga TIDAK muat di
 *     frame 16 px. Ditolak.
 *   <Nama>_sit3_16x16.png  192x32, 12 frame @16 — duduk santai dengan satu kaki
 *     menjulur ke samping; isinya bergeser 1 px terhadap idle pada Alex/Amelia/
 *     Bob (kotak isi x2..15 vs idle x1..14) sehingga anchor horizontalnya tidak
 *     konsisten dengan idle. Ditolak.
 */

const FRAME_W = 16;
const FRAME_H = 32;
const HALF_W = FRAME_W / 2; // 8 — anchor tengah horizontal
const FRAMES_PER_DIR = 6;

/** Pose gambar. 'stand' = perilaku draw() lama (idle/run). */
export type Pose = 'stand' | 'sit' | 'phone';

/* --- sheet sit --- */

/** Langkah sel animasi sheet sit: 32 px, BUKAN 16 (lihat catatan tata letak). */
const SIT_CELL_W = 32;

/** Frame per arah di sheet sit — sama dengan idle. */
const SIT_FRAMES_PER_DIR = 6;

/**
 * Indeks kelompok arah di sheet sit; -1 = arah itu tidak ada di sheet
 * (pemanggil akan jatuh ke frame idle).
 */
const SIT_DIR_INDEX: Record<Dir, number> = {
  right: 0,
  left: 1,
  up: -1,
  down: -1,
};

/** Geseran jendela 16 px di dalam sel 32 px, per arah. */
const SIT_DIR_INSET: Record<Dir, number> = {
  right: 6,
  left: 10,
  up: 0,
  down: 0,
};

/* --- sheet phone --- */

/** Sheet phone cuma punya arah DOWN; 9 frame berurutan @16 px. */
const PHONE_FRAMES = 9;

/* --- kecepatan animasi pose baru: SIT_FPS & PHONE_FPS ada di src/config.ts --- */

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

/** Sheet opsional yang gagal dimuat menjadi null, bukan penolakan promise. */
function loadOptional(url: string | undefined): Promise<HTMLImageElement | null> {
  if (url === undefined) return Promise.resolve(null);
  return loadImage(url).then(
    (img): HTMLImageElement | null => img,
    (): HTMLImageElement | null => null,
  );
}

export class PlayerSprite {
  private readonly idleSheet: HTMLImageElement;
  private readonly runSheet: HTMLImageElement;
  private readonly sitSheet: HTMLImageElement | null;
  private readonly phoneSheet: HTMLImageElement | null;

  private constructor(
    idleSheet: HTMLImageElement,
    runSheet: HTMLImageElement,
    sitSheet: HTMLImageElement | null,
    phoneSheet: HTMLImageElement | null,
  ) {
    this.idleSheet = idleSheet;
    this.runSheet = runSheet;
    this.sitSheet = sitSheet;
    this.phoneSheet = phoneSheet;
  }

  static load(idleUrl: string, runUrl: string): Promise<PlayerSprite> {
    return Promise.all([loadImage(idleUrl), loadImage(runUrl)]).then(
      (sheets) => new PlayerSprite(sheets[0], sheets[1], null, null),
    );
  }

  /**
   * Seperti load(), plus sheet pose opsional. idle/run WAJIB (gagal = promise
   * ditolak, sama seperti load()); sit/phone BOLEH gagal — sheet-nya cuma
   * dianggap tidak ada, dan drawPose jatuh ke frame idle. Jadi satu file pack
   * yang hilang tidak pernah menjatuhkan game.
   */
  static loadFull(urls: {
    idle: string;
    run: string;
    sit?: string;
    phone?: string;
  }): Promise<PlayerSprite> {
    return Promise.all([
      loadImage(urls.idle),
      loadImage(urls.run),
      loadOptional(urls.sit),
      loadOptional(urls.phone),
    ]).then((sheets) => new PlayerSprite(sheets[0], sheets[1], sheets[2], sheets[3]));
  }

  /** Apakah pose ini benar-benar punya sheet. 'stand' selalu true. */
  hasPose(pose: Pose): boolean {
    if (pose === 'sit') return this.sitSheet !== null;
    if (pose === 'phone') return this.phoneSheet !== null;
    return true;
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

    this.blit(ctx, sheet, sx, footX, footY);
  }

  /**
   * Menggambar satu pose. 'stand' identik dengan draw().
   *
   * BERJALAN MENGALAHKAN POSE: aktor yang moving=true digambar dengan sheet run
   * apa pun pose-nya — sosok duduk yang meluncur di lantai jelas salah, dan
   * pemanggil (bots) memang hanya menyetel 'sit'/'phone' saat aktor diam.
   *
   * Kalau sheet pose tidak dimuat ATAU arahnya tidak ada di sheet itu
   * (sit hanya punya left/right, phone hanya punya down), yang digambar adalah
   * frame IDLE arah tersebut — bentuknya tetap benar, cuma tidak berpose.
   *
   * Sama seperti draw(): tanpa alokasi apa pun per frame.
   */
  drawPose(
    ctx: CanvasRenderingContext2D,
    footX: number,
    footY: number,
    dir: Dir,
    moving: boolean,
    timeMs: number,
    pose: Pose,
  ): void {
    if (pose === 'stand' || moving) {
      this.draw(ctx, footX, footY, dir, moving, timeMs);
      return;
    }

    const t = timeMs > 0 ? timeMs : 0;

    if (pose === 'sit') {
      const sheet = this.sitSheet;
      const group = SIT_DIR_INDEX[dir];
      if (sheet !== null && group >= 0) {
        const frame = Math.floor((t * SIT_FPS) / 1000) % SIT_FRAMES_PER_DIR;
        // Langkah sel 32 px + geseran jendela per arah — lihat catatan tata letak.
        const sx = (group * SIT_FRAMES_PER_DIR + frame) * SIT_CELL_W + SIT_DIR_INSET[dir];
        this.blit(ctx, sheet, sx, footX, footY);
        return;
      }
    } else {
      const sheet = this.phoneSheet;
      if (sheet !== null && dir === 'down') {
        const frame = Math.floor((t * PHONE_FPS) / 1000) % PHONE_FRAMES;
        this.blit(ctx, sheet, frame * FRAME_W, footX, footY);
        return;
      }
    }

    // Fallback: frame idle arah itu — moving sudah pasti false di titik ini.
    this.draw(ctx, footX, footY, dir, false, timeMs);
  }

  /** Satu drawImage 16x32 dengan anchor kaki yang sama untuk semua sheet. */
  private blit(
    ctx: CanvasRenderingContext2D,
    sheet: HTMLImageElement,
    sx: number,
    footX: number,
    footY: number,
  ): void {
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
