// Agen F1 — konstanta penyetelan RASA, terpusat di satu berkas.
//
// Semua nilai di sini sebelumnya tersebar sebagai `const` lokal di modul masing-masing.
// Memindahkannya ke sini adalah REFACTOR MURNI: tidak ada satu pun angka yang berubah,
// jadi rasa main persis sama. Tujuannya supaya penyetelan berikutnya (M4) cukup
// menyentuh satu berkas, bukan berburu angka di enam modul.
//
// Berkas ini TIDAK meng-import apa pun (termasuk ../types) supaya bebas dipakai
// modul mana saja — core/, world/, sim/, render/, maupun main — tanpa risiko siklus.

/* ------------------------------------------------------------------ *
 * Gerak aktor — src/world/actor.ts
 * ------------------------------------------------------------------ */

/** Kecepatan jalan pemain & bot (px/detik). */
export const PLAYER_SPEED = 70;

/* ------------------------------------------------------------------ *
 * Kamera — src/render/camera.ts
 * ------------------------------------------------------------------ */

/** Kekuatan smoothing kamera (per detik). Makin besar = makin cepat menempel. */
export const FOLLOW_K = 8;

/** Di bawah jarak ini kamera dianggap sudah sampai — hentikan sisa gerak float. */
export const SNAP_EPS = 0.05;

/* ------------------------------------------------------------------ *
 * Animasi sprite — src/render/sprites.ts
 * ------------------------------------------------------------------ */

/** LimeZu idle memang pelan: 6 frame @ 4 fps = satu siklus napas 1,5 detik. */
export const IDLE_FPS = 4;

/** Lari: 6 frame @ 10 fps = satu siklus langkah 0,6 detik. */
export const RUN_FPS = 10;

/* ------------------------------------------------------------------ *
 * Kadens bot — src/sim/bots.ts
 * ------------------------------------------------------------------ */

/** Detik diam minimal/maksimal di satu ruangan sebelum bot pindah. */
export const BOT_IDLE_MIN = 20;
export const BOT_IDLE_MAX = 60;

/** Kadens giliran bicara (detik). */
export const BOT_TALK_MIN = 3;
export const BOT_TALK_MAX = 8;

/** Jeda sebelum baris PERTAMA sebuah percakapan baru (detik). */
export const BOT_TALK_OPEN_MIN = 1.2;
export const BOT_TALK_OPEN_MAX = 2.8;

/** seedConversation: baris pertama harus terdengar <= 2 detik sejak boot. */
export const BOT_SEED_OPEN_MIN = 0.4;
export const BOT_SEED_OPEN_MAX = 1.2;

/** seedConversation: bot yang di-seed betah lama supaya obrolan bisa disaksikan. */
export const BOT_SEED_IDLE_MIN = 90;
export const BOT_SEED_IDLE_MAX = 120;

/** Ruangan yang sudah ada bot lain-nya sekian kali lebih menarik sebagai tujuan. */
export const BOT_OCCUPIED_WEIGHT = 2;

/* ------------------------------------------------------------------ *
 * Simulasi kantor — src/sim/office.ts
 * ------------------------------------------------------------------ */

/**
 * Batas pesan yang DISIMPAN per ruangan. Lewat batas, pesan tertua dibuang
 * (papan tulis tidak ikut terbuang — item papan menyalin isinya sendiri).
 * Sesi panjang dengan bot yang terus mengobrol karena itu tidak tumbuh selamanya.
 */
export const MAX_ROOM_MESSAGES = 500;

/* ------------------------------------------------------------------ *
 * Tampilan aktor di kanvas — dipakai src/main.ts
 * ------------------------------------------------------------------ */

/** Lama gelembung "sedang bicara" tampil setelah say() terakhir (ms). */
export const SPEAK_WINDOW_MS = 3000;

/** Bayangan ellipse tipis di kaki aktor. */
export const SHADOW_RX = 6;
export const SHADOW_RY = 2.5;
export const SHADOW_ALPHA = 0.28;
