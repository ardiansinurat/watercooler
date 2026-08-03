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

/** M4 — duduk sepelan idle: 6 frame @ 4 fps = satu siklus napas 1,5 detik. */
export const SIT_FPS = 4;

/** M4 — main ponsel juga pelan: 9 frame @ 5 fps = satu siklus 1,8 detik. */
export const PHONE_FPS = 5;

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
 * M4 "rasa hidup" — perilaku bot (src/sim/bots.ts)
 * ------------------------------------------------------------------ */

/**
 * Peluang bot yang pindah ke ruangan ber-meja memilih PETAK DUDUK (petak walkable
 * tepat di atas petak zona desk) alih-alih petak acak. Naikkan = kantor terlihat
 * lebih "kerja"; turunkan = lebih banyak yang berdiri/berkeliaran.
 */
export const BOT_SIT_CHANCE = 0.75;

/**
 * Lama "mengetik" (bongo) sebelum satu baris diucapkan, detik.
 * HARUS <= BOT_TALK_MIN supaya jendela mengetik selalu muat di jeda antar baris.
 */
export const BOT_TYPE_LEAD_MIN = 1.2;
export const BOT_TYPE_LEAD_MAX = 2.5;

/** Bot idle yang TIDAK mengobrol dan TIDAK duduk kadang main ponsel. */
export const BOT_PHONE_CHANCE = 0.3;
export const BOT_PHONE_MIN = 6;
export const BOT_PHONE_MAX = 15;
/** Jarak antar undian ponsel selama bot berdiri diam (detik). */
export const BOT_PHONE_RECHECK = 15;

/** Jeda antar kunjungan mesin kopi per bot (detik) — 2..4 menit. */
export const BOT_COFFEE_EVERY_MIN = 120;
export const BOT_COFFEE_EVERY_MAX = 240;

/** Lama berdiri diam di depan mesin kopi (detik). */
export const BOT_COFFEE_STAY_MIN = 4;
export const BOT_COFFEE_STAY_MAX = 8;

/**
 * Kalau mesin kopi tidak terjangkau (tak ada jalur), jangan mengunci state
 * machine — cukup jadwalkan ulang niatnya sebentar lagi (detik).
 */
export const BOT_COFFEE_RETRY_MIN = 8;
export const BOT_COFFEE_RETRY_MAX = 20;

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

/* ------------------------------------------------------------------ *
 * M4 — gelembung MENGETIK (src/main.ts)
 * ------------------------------------------------------------------ */

/** Satu putaran penuh 3 titik berkedip (ms). Satu titik menyala per sepertiga. */
export const TYPING_CYCLE_MS = 900;

/** Setelah keystroke terakhir di input chat, pemain masih dianggap mengetik (ms). */
export const TYPING_PLAYER_WINDOW_MS = 2000;

/* ------------------------------------------------------------------ *
 * M4 — glow meja yang sedang diduduki (src/main.ts)
 *
 * Pengganti "lampu meja": free pack tidak punya asetnya, jadi kehangatannya
 * digambar langsung ke kanvas dengan composite 'lighter'. Kalau ragu: LEBIH REDUP.
 * ------------------------------------------------------------------ */

export const GLOW_COLOR = '#ffd9a0';

/**
 * Lapisan glow dari luar ke dalam: [jari-jari X, jari-jari Y, alpha].
 * Yang terluar paling lebar & paling redup — itu yang membuat tepinya lembut.
 */
export const GLOW_LAYERS: ReadonlyArray<readonly [number, number, number]> = [
  [15, 13, 0.045],
  [11, 9, 0.055],
  [7, 6, 0.07],
];

/* ------------------------------------------------------------------ *
 * M4 — audio ambient (src/audio/ambient.ts + pemanggilan di src/main.ts)
 * ------------------------------------------------------------------ */

/** Seberapa sering main menghitung ulang jumlah pengetik di ruangan pemain (ms). */
export const AMBIENT_POLL_MS = 500;

/** Cap kepadatan — n di atas ini diperlakukan sama seperti n = cap. */
export const AMBIENT_DENSITY_CAP = 3;

/**
 * Jarak antar ketuk DALAM satu burst (detik) — tidak berubah dengan kepadatan;
 * ini yang bikin ritme terasa seperti jari mengetik, bukan metronom.
 */
export const AMBIENT_KNOCK_GAP_MIN_S = 0.055;
export const AMBIENT_KNOCK_GAP_MAX_S = 0.14;

/**
 * Jumlah ketuk per burst, per level kepadatan
 * (index 0 = n:1 ... index AMBIENT_DENSITY_CAP-1 = n:cap). Makin padat, makin ramai.
 */
export const AMBIENT_BURST_KNOCK_RANGE: ReadonlyArray<readonly [number, number]> = [
  [3, 5],
  [4, 6],
  [5, 7],
];

/** Jeda ANTAR burst (detik), per level kepadatan — makin padat, jeda makin rapat. */
export const AMBIENT_BURST_GAP_RANGE_S: ReadonlyArray<readonly [number, number]> = [
  [1.0, 1.6],
  [0.7, 1.2],
  [0.4, 0.9],
];

/**
 * Rentang frekuensi tengah bandpass per ketuk (Hz) — beda tiap ketuk supaya
 * "pitch" tiap ketukan tidak identik.
 */
export const AMBIENT_KNOCK_FILTER_FREQ_MIN = 1800;
export const AMBIENT_KNOCK_FILTER_FREQ_MAX = 4200;
export const AMBIENT_KNOCK_FILTER_Q = 1.2;

/** Amplop tiap ketuk (detik) — serangan nyaris instan, peluruhan cepat. */
export const AMBIENT_KNOCK_ATTACK_S = 0.002;
export const AMBIENT_KNOCK_DECAY_S = 0.05;

/** Puncak gain tiap ketuk (~0.04 ≈ -28 dB dari full scale) + variasi acak ±30%. */
export const AMBIENT_KNOCK_GAIN_PEAK = 0.04;
export const AMBIENT_KNOCK_GAIN_VARIATION = 0.3;
