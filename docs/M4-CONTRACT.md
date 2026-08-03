# M4 CONTRACT — Rasa hidup (bongo, duduk, ambient) — Watercooler

> Addendum kontrak M0–M2 + gelombang pra-M4. Rujukan produk §8 M4:
> "Animasi mengetik, lampu meja, suara ketikan ambient, putaran penyetelan rasa."
> **Definisi selesai:** ruangan berisi tiga orang terasa hidup tanpa ada yang menulis apa pun.
> Penyesuaian hasil audit: lampu meja TIDAK ada di free pack → diganti glow canvas di meja
> yang diduduki; audio TIDAK ada di pack → dibuat prosedural WebAudio (nol aset, nol lisensi).
> Geometri peta TIDAK berubah (zona desk/board/coffee sudah ada — 13 zona).

## Kepemilikan file M4

| Tugas | Pemilik | File |
|---|---|---|
| Sprite pose | Agen S3 | src/render/sprites.ts (perluasan), public/assets/char/*_sit*_16x16.png + *_phone_16x16.png (copy), scripts/setup-assets.mjs (tambah entri file baru) |
| Perilaku bot | Agen B2 | src/sim/bots.ts (perluasan) |
| Audio ambient | Agen A1 | src/audio/ambient.ts (baru) |
| Integrasi | Agen X5 | src/main.ts, src/style.css (minor) |

Konstanta rasa baru ditaruh di src/config.ts (file bersama — HANYA Agen X5 yang menambah
entri config atas usulan agen lain; agen lain memakai nilai lokal dulu, X5 memindahkannya).
KOREKSI: supaya paralel aman, S3/B2/A1 defini konstanta LOKAL di modul masing-masing dengan
komentar `// M4-TUNE:` — X5 yang mengangkatnya ke config.ts saat integrasi.

## src/render/sprites.ts (Agen S3 — perluasan, JANGAN ubah signature lama)

```ts
export type Pose = 'stand' | 'sit' | 'phone';
export class PlayerSprite {
  // lama, tetap: static load(idleUrl, runUrl), draw(ctx, footX, footY, dir, moving, timeMs)
  static loadFull(urls: { idle: string; run: string; sit?: string; phone?: string }): Promise<PlayerSprite>;
  drawPose(ctx: CanvasRenderingContext2D, footX: number, footY: number,
           dir: Dir, moving: boolean, timeMs: number, pose: Pose): void;
  // pose 'stand' => perilaku draw() lama. 'sit'/'phone': pakai sheet terkait; kalau sheet
  // tidak dimuat ATAU arah tidak tersedia di sheet → fallback ke frame idle arah itu.
  hasPose(pose: Pose): boolean;
}
```
- Sheet sumber per karakter (assets/.../Characters_free/): `<Nama>_sit_16x16.png` (dan/atau
  sit2/sit3 — PILIH SATU varian yang paling cocok untuk "duduk kerja di meja", verifikasi
  VISUAL: arah apa saja yang tersedia, jumlah frame, apakah anchor kaki sama), dan
  `<Nama>_phone_16x16.png`. Copy YANG DIPAKAI SAJA ke public/assets/char/ untuk 4 karakter
  (Adam, Alex, Amelia, Bob). Tata letak sheet WAJIB diverifikasi empiris per pola M1
  (dimensi + inspeksi piksel; jangan mengasumsikan sama dengan idle/run).
- Update scripts/setup-assets.mjs: tambahkan file baru ke daftar copy (repo publik harus
  tetap bisa setup dari pack).
- Animasi: sit pelan (≈ idle), phone pelan; frame timing dari timeMs seperti biasa.

## src/sim/bots.ts (Agen B2 — perluasan)

```ts
export type BotPose = 'stand' | 'sit' | 'phone';
export interface BotView { pose: BotPose; typing: boolean; sitDir: Dir | null; }
// method baru di class Bots:
viewOf(id: string): BotView;   // untuk renderer; default {pose:'stand', typing:false, sitDir:null}
```
Perilaku baru (state machine diperluas):
- **Duduk kerja:** saat bot memilih ruangan ber-zona desk (rapat/fokus/pantry/lobi punya),
  dengan probabilitas tinggi ia menuju PETAK DUDUK meja: petak walkable TEPAT DI ATAS petak
  zona desk (baris atas meja; y-sort membuatnya tampak duduk di belakang meja). Sampai di
  sana → pose 'sit', dir 'down', selama sisa idle. Satu petak duduk hanya untuk satu bot
  (klaim sederhana di memori). Kalau penuh → perilaku lama (berdiri).
- **Mengetik (bongo):** saat bot dalam percakapan dan gilirannya menyusun baris berikut,
  set typing=true selama 1,2–2,5 dtk SEBELUM office.say-nya, lalu false. Bot duduk yang
  mengetik tetap pose 'sit' (typing hanya flag — renderer yang memvisualkan).
- **Main ponsel:** bot idle yang TIDAK dalam percakapan dan tidak duduk, kadang (≈30%)
  pose 'phone' selama 6–15 dtk.
- **Ke mesin kopi:** sesekali (≈ tiap 2–4 menit per bot) bot berjalan ke petak walkable
  bersebelahan dengan zona coffee, diam 4–8 dtk (pose stand menghadap mesin), lalu lanjut.
- Semua durasi = konstanta lokal `// M4-TUNE:`.
- update() tetap satu-satunya penggerak; TIDAK menyentuh office kecuali say (tetap lewat
  jalur percakapan lama).

## src/audio/ambient.ts (Agen A1 — baru; TANPA aset, TANPA dependency)

```ts
export class AmbientAudio {
  constructor();
  // AudioContext dibuat lazy; auto-resume pada gesture user pertama (pointerdown/keydown
  // sekali di window). Sebelum resume: diam tanpa error.
  get enabled(): boolean;                 // persist localStorage 'kyl:ambient' (default true)
  setEnabled(v: boolean): void;
  setTypingSources(n: number): void;      // 0 = hening; n>=1 = penjadwal ketukan internal
  dispose(): void;
}
```
- Suara ketukan: sintesis prosedural (noise burst sangat pendek + bandpass + envelope cepat,
  pitch/gain diacak tipis per ketuk), volume SANGAT pelan (kira-kira -28 dB dari full scale),
  ritme ketukan tidak metronomis (burst 3-7 ketuk + jeda acak), kepadatan naik moderat dengan
  n (cap wajar di n=3).
- Tanpa setInterval ketat — pakai penjadwalan AudioContext.currentTime (lookahead kecil).
  Saat tab hidden, wajib tidak menumpuk (cek visibilitychange atau lookahead pendek).
- Uji mandiri: file harus typecheck; perilaku audio diverifikasi evaluator manual.

## src/main.ts (Agen X5 — integrasi)

- Muat sprite via loadFull untuk pemain + 3 bot (sit/phone opsional — gagal → tetap jalan).
- Render aktor: ganti pemanggilan draw() → drawPose(..., pose) dengan pose dari
  bots.viewOf(id) (bot) atau pose pemain ('stand'; pemain belum bisa duduk di M4 — catat).
- **Indikator mengetik**: aktor dengan typing=true (bot) ATAU pemain yang sedang mengetik di
  input chat (keystroke < 2 dtk lalu — pasang listener input di form chat via DOM, jangan
  ubah ui/chat.ts) → gambar gelembung "..." versi ANIMASI (3 titik berkedip bergantian,
  siklus ~900ms) menggantikan gelembung statis; gelembung bicara statis 3 dtk yang lama
  tetap untuk yang baru saja say.
- **Glow meja terpakai** (pengganti lampu): untuk tiap petak duduk yang sedang diduduki bot,
  gambar glow hangat lembut (radial 2-3 rect/arc alpha rendah, warna #ffd9a0, composite
  'lighter') di area meja+pendudukanya, SETELAH layer walls SEBELUM drawSorted. Halus —
  kalau ragu intensitas, lebih redup.
- **Audio**: instansiasi AmbientAudio; tiap ~500ms hitung jumlah aktor typing DI RUANGAN
  PEMAIN (termasuk pemain sendiri? TIDAK — hanya orang lain) → setTypingSources(n).
  Tombol toggle 🔊/🔇 kecil DOM pojok kanan-bawah area canvas (file main + style.css),
  state dari .enabled.
- Konstanta baru diangkat ke src/config.ts dengan komentar per grup (TYPING_*, GLOW_*,
  AMBIENT_*, dst) — nilai awal dari agen masing-masing.
- __kyl DEV ditambah: `botView: (id) => bots.viewOf(id)` dan `ambient: audio` (eval butuh).
- npm run build && npm run test:unit && (kalau server hidup) smoke __kyl. 

## Definisi selesai M4 (eval + rasa)

1. Regresi penuh 30 cek tetap hijau (suite evaluator; nav mungkin perlu penyesuaian karena
   bot kini duduk — evaluator yang urus).
2. Bot terlihat: duduk di meja (pose sit di petak duduk), mengetik dengan gelembung animasi
   sebelum tiap barisnya, sesekali main ponsel / ke mesin kopi. Diverifikasi via __kyl +
   screenshot.
3. Ambient: setTypingSources dipanggil sesuai ruangan; toggle bekerja; tidak ada suara
   sebelum gesture; evaluator cek manual + state via __kyl.
4. Nol error console; build hijau.
5. **Penilaian akhir "terasa hidup" ada di Ardian** — putaran penyetelan rasa (config.ts)
   dilakukan bersama setelah build hijau.
