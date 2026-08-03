// Agen B — bot kantor: berkeliling antar ruangan + mengobrol berpasangan.
// Lihat docs/M2-CONTRACT.md §src/sim/bots.ts.
//
// Bot memakai ulang world/actor (setPath/update/renderPos) supaya gerak, tabrakan,
// dan interpolasi render-nya PERSIS sama dengan pemain: inputDir selalu {0,0},
// jalannya murni mengikuti jalur A* dari world/pathfind.
//
// Modul ini TIDAK tahu apa-apa soal DOM/canvas — semua efek keluar lewat LocalOffice
// (setRoom/say), jadi aturan saksi tetap ditegakkan di lapisan sim.

import {
  BOT_IDLE_MIN as IDLE_MIN,
  BOT_IDLE_MAX as IDLE_MAX,
  BOT_TALK_MIN as TALK_MIN,
  BOT_TALK_MAX as TALK_MAX,
  BOT_TALK_OPEN_MIN as TALK_OPEN_MIN,
  BOT_TALK_OPEN_MAX as TALK_OPEN_MAX,
  BOT_SEED_OPEN_MIN as SEED_OPEN_MIN,
  BOT_SEED_OPEN_MAX as SEED_OPEN_MAX,
  BOT_SEED_IDLE_MIN as SEED_IDLE_MIN,
  BOT_SEED_IDLE_MAX as SEED_IDLE_MAX,
  BOT_OCCUPIED_WEIGHT as OCCUPIED_WEIGHT,
  BOT_SIT_CHANCE as SIT_CHANCE,
  BOT_TYPE_LEAD_MIN as TYPE_LEAD_MIN,
  BOT_TYPE_LEAD_MAX as TYPE_LEAD_MAX,
  BOT_PHONE_CHANCE as PHONE_CHANCE,
  BOT_PHONE_MIN as PHONE_MIN,
  BOT_PHONE_MAX as PHONE_MAX,
  BOT_PHONE_RECHECK as PHONE_RECHECK,
  BOT_COFFEE_EVERY_MIN as COFFEE_EVERY_MIN,
  BOT_COFFEE_EVERY_MAX as COFFEE_EVERY_MAX,
  BOT_COFFEE_STAY_MIN as COFFEE_STAY_MIN,
  BOT_COFFEE_STAY_MAX as COFFEE_STAY_MAX,
  BOT_COFFEE_RETRY_MIN as COFFEE_RETRY_MIN,
  BOT_COFFEE_RETRY_MAX as COFFEE_RETRY_MAX,
} from '../config';
import { TILE } from '../types';
import type { Dir, GameMap, Vec2, Zone } from '../types';
import { Actor } from '../world/actor';
import { isWalkableTile } from '../world/collision';
import { findPath } from '../world/pathfind';
import { occupiedTile, roomAtTile } from '../world/zones';
import type { LocalOffice } from './office';

export interface BotConfig {
  id: string;
  name: string;
  idleUrl: string;
  runUrl: string;
}

/* ------------------------------------------------------------------ *
 * Tuning
 * ------------------------------------------------------------------ */

// Kadens bot (IDLE_*, TALK_*, SEED_*, OCCUPIED_WEIGHT) sekarang tinggal di
// src/config.ts dan di-import dengan nama lokal yang sama — nilainya tidak berubah.
const RETRY_MIN = 2; // gagal cari jalur → coba lagi sebentar
const RETRY_MAX = 5;
const WALK_TIMEOUT = 90; // jaring pengaman kalau jalur aneh
const DEST_TILE_TRIES = 6;

const ZERO: Vec2 = { x: 0, y: 0 };

/* ------------------------------------------------------------------ *
 * Tuning M4 — "rasa hidup". Sudah DIANGKAT ke src/config.ts oleh Agen X5
 * (grup "M4 rasa hidup — perilaku bot"), di-import di atas dengan nama lokal
 * yang sama persis: SIT_CHANCE, TYPE_LEAD_*, PHONE_*, COFFEE_*. Nilainya tidak
 * berubah — penyetelan rasa berikutnya cukup menyentuh config.ts.
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * Pandangan untuk renderer (M4-CONTRACT §src/sim/bots.ts)
 * ------------------------------------------------------------------ */

export type BotPose = 'stand' | 'sit' | 'phone';

/** Semua yang perlu diketahui penggambar tentang satu bot, di luar posisi. */
export interface BotView {
  pose: BotPose;
  typing: boolean;
  sitDir: Dir | null;
}

const DEFAULT_VIEW: BotView = { pose: 'stand', typing: false, sitDir: null };

/* ------------------------------------------------------------------ *
 * Naskah — 64 baris, dikelompokkan per tema ruangan.
 * Tiap entri = SATU pertukaran utuh (tanya → jawab → timpal), diucapkan
 * bergantian A/B/A/B, bukan baris acak lepas. "{other}" diganti nama lawan bicara.
 * ------------------------------------------------------------------ */

const SCRIPT: Record<string, string[][]> = {
  // Ruang Rapat — status proyek, deadline, blocker. (17 baris)
  rapat: [
    [
      '{other}, status modul login gimana? Sudah bisa dites?',
      'Sudah 80 persen. Sisa validasi sesi doang, besok kelar.',
      'Oke, aku catat di agenda ya. Jangan lupa demo hari Kamis.',
    ],
    [
      'Deadline sprint ini jadi Jumat atau digeser?',
      'Tetap Jumat. Yang digeser cuma bagian laporannya.',
      'Berarti aku prioritaskan yang kelihatan di layar dulu.',
      'Setuju. Sisanya kita kejar sprint depan.',
    ],
    [
      'Ada blocker yang perlu diangkat sekarang?',
      'Ada satu: akses staging masih menunggu tim infra.',
      'Aku follow up habis rapat ini, {other}.',
    ],
    [
      'Ringkas dong hasil minggu lalu, biar aku tulis di papan.',
      'Tiga tiket kelar, satu tertunda karena menunggu desain.',
      'Yang tertunda itu yang mana ya?',
      'Yang halaman pengaturan. Desainnya belum final.',
    ],
    [
      'Kita perlu rapat lagi minggu depan nggak sih?',
      'Kalau nggak ada yang mentok, cukup update tertulis saja.',
      'Nah setuju. Rapat kebanyakan malah bikin lambat.',
    ],
  ],

  // Ruang Fokus — kerjaan teknis, bug, review. (17 baris)
  fokus: [
    [
      '{other}, sempat lihat PR-ku yang soal jalur A*?',
      'Sudah. Cuma satu komentar kecil soal penamaan variabel.',
      'Siap, aku rapikan sekarang lalu minta review lagi.',
    ],
    [
      'Ini ada bug aneh: karakternya getar kalau menempel dinding.',
      'Coba cek pembulatan posisi kamera, biasanya dari situ.',
      'Oh iya, aku lupa membulatkan koordinatnya ke piksel.',
      'Nah, klasik. Aku pernah kena persis begitu.',
    ],
    [
      'Menurutmu ini dipisah jadi modul sendiri nggak?',
      'Kalau dipakai di dua tempat, pisah saja. Kalau nggak, biarkan.',
      'Oke, aku biarkan dulu biar nggak kebanyakan file.',
    ],
    [
      'Tesnya masih merah satu, tapi aku belum paham kenapa.',
      'Jalankan satu-satu, {other}. Kadang urutannya yang bikin bocor.',
      'Benar, ternyata state-nya nggak direset antar tes.',
      'Tambahkan reset di awal tiap tes, beres.',
    ],
    [
      'Refactor ini kelamaan nggak sih buat sprint sekarang?',
      'Ambil separuh saja: yang bikin sakit tiap hari duluan.',
      'Deal. Sisanya aku tulis di catatan biar nggak lupa.',
    ],
  ],

  // Pantry — kopi, makan siang, basa-basi. (17 baris)
  pantry: [
    [
      'Kopinya masih ada nggak? Aku butuh banget.',
      'Tinggal separuh teko, buruan sebelum habis.',
      'Terima kasih {other}, penyelamat pagi ini.',
    ],
    [
      'Siang ini makan di luar atau pesan saja?',
      'Pesan saja, di luar panas banget.',
      'Ayam geprek? Aku lapar berat.',
      'Boleh, aku ikut. Jangan yang pedas level dewa ya.',
    ],
    [
      'Kamu kelihatan ngantuk, {other}. Semalam begadang?',
      'Iya, nge-debug sampai jam dua pagi.',
      'Wah, istirahat dulu. Nanti kodenya makin ngawur.',
    ],
    [
      'Ada yang bawa camilan nggak?',
      'Ada biskuit di lemari atas, sisa rapat kemarin.',
      'Sisa rapat kemarin masih layak makan?',
      'Masih kok, bungkusnya belum dibuka.',
    ],
    [
      'Galonnya habis lagi ya?',
      'Iya, aku sudah kabari bagian umum tadi.',
      'Oke, aku minum kopi dulu deh sambil menunggu.',
    ],
  ],

  // Lobi — sapaan singkat. (13 baris)
  lobi: [
    [
      'Pagi {other}, baru sampai juga?',
      'Iya, jalanan tadi macet parah.',
      'Sama. Aku memutar lewat belakang.',
    ],
    [
      'Mau ke mana? Kelihatan buru-buru.',
      'Ke ruang rapat, hampir telat.',
      'Duluan saja, nanti aku menyusul.',
    ],
    [
      'Eh {other}, lama nggak kelihatan di sini.',
      'Kemarin aku kerja dari rumah dua hari.',
      'Pantas sepi. Selamat datang kembali.',
    ],
    [
      'Sudah makan siang belum?',
      'Belum, ini mau ke pantry dulu.',
      'Titip lihat kopinya masih ada atau nggak ya.',
      'Siap, nanti aku kabari.',
    ],
  ],
};

/** Tema cadangan kalau ada ruangan yang tidak punya naskah sendiri. */
const FALLBACK_THEME = 'lobi';

/* ------------------------------------------------------------------ *
 * Struktur internal
 * ------------------------------------------------------------------ */

type BotState = 'idle' | 'walk';

/** Kenapa bot sedang berjalan — menentukan apa yang terjadi saat sampai. */
type BotGoal = 'room' | 'seat' | 'coffee';

interface BotRuntime {
  cfg: BotConfig;
  actor: Actor;
  state: BotState;
  timer: number; // detik tersisa sebelum pindah (state 'idle')
  walked: number; // detik sudah berjalan (state 'walk')
  room: string | null; // cache ruangan; sumber kebenaran untuk setRoom
  destRoom: string | null;

  // --- M4 ---
  goal: BotGoal | null; // niat jalan yang sedang berlangsung
  pose: BotPose;
  poseLeft: number; // sisa detik pose 'phone'
  sitDir: Dir | null; // arah hadap saat duduk: 'left'/'right' menghadap tengah meja
  typing: boolean; // diturunkan tiap tick dari penjadwal percakapan
  seat: Vec2 | null; // petak duduk yang DIKLAIM (sedang dituju atau sudah diduduki)
  coffeeTimer: number; // detik menuju niat ke mesin kopi berikutnya
  coffeeDue: boolean; // niat ke kopi sudah jatuh tempo, tinggal menunggu bisa jalan
  phoneCheck: number; // detik menuju undian "main ponsel" berikutnya
}

/** Satu petak duduk: petak walkable tepat DI ATAS satu petak zona desk. */
interface Seat {
  tile: Vec2;
  desk: string; // key zona desk-nya (dipakai seed: sebisa mungkin beda meja)
  /**
   * Arah hadap saat duduk: MENGHADAP TENGAH MEJA, jadi hanya 'left'/'right'.
   * Sheet duduk LimeZu memang cuma punya dua arah itu (temuan Agen S3) — 'down'
   * akan selalu jatuh ke fallback idle dan pose duduknya tidak pernah terlihat.
   */
  dir: Dir;
}

interface Turn {
  speaker: string;
  line: string;
}

interface Conversation {
  room: string;
  a: string;
  b: string;
  queue: Turn[];
  next: number; // detik menuju giliran berikutnya
  lastSpeaker: string; // '' kalau belum ada yang bicara
  typeLead: number; // detik terakhir dari `next` yang dipakai untuk animasi mengetik
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function randInt(n: number): number {
  return Math.floor(Math.random() * n);
}

/** Pusat petak = titik kaki aktor, sama persis dengan waypoint di world/actor. */
function tileCenter(t: Vec2): Vec2 {
  return { x: t.x * TILE + 8, y: t.y * TILE + 12 };
}

/** Kunci Map untuk sebuah petak. */
function tileKey(t: Vec2): string {
  return `${t.x},${t.y}`;
}

function manhattan(a: Vec2, b: Vec2): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/** Arah hadap dari petak `from` ke petak `to` (komponen terbesar yang menang). */
function dirTowards(from: Vec2, to: Vec2): Dir {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : dx < 0 ? 'left' : 'down';
  return dy > 0 ? 'down' : 'up';
}

/** Acak urutan salinan array (Fisher–Yates) — tidak menyentuh array asal. */
function shuffled<T>(items: readonly T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    const t = out[i];
    out[i] = out[j];
    out[j] = t;
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * Bots
 * ------------------------------------------------------------------ */

export class Bots {
  readonly actors: ReadonlyMap<string, Actor>;
  readonly configs: readonly BotConfig[];

  private readonly map: GameMap;
  private readonly office: LocalOffice;
  private readonly list: BotRuntime[] = [];
  private readonly byId = new Map<string, BotRuntime>();
  private readonly actorMap = new Map<string, Actor>();
  private readonly names = new Map<string, string>();
  private readonly rooms: Zone[];
  private readonly roomTiles = new Map<string, Vec2[]>();
  private readonly convs = new Map<string, Conversation>();
  private readonly recentExchange = new Map<string, number[]>();
  private readonly lastSpoke = new Map<string, number>();

  /** roomKey -> petak duduk di ruangan itu (petak di atas meja, sudah dicek walkable). */
  private readonly seatsByRoom = new Map<string, Seat[]>();
  /** tileKey -> petak duduk, untuk mencari arah hadapnya dari posisi saja. */
  private readonly seatByTile = new Map<string, Seat>();
  /** tileKey petak duduk -> id bot yang mengklaimnya (satu petak = satu bot). */
  private readonly seatClaims = new Map<string, string>();
  /** Petak walkable yang BERSEBELAHAN dengan zona coffee (tujuan kunjungan kopi). */
  private readonly coffeeSpots: Vec2[] = [];
  /** Semua petak zona coffee — untuk menentukan arah hadap saat sampai. */
  private readonly coffeeTiles: Vec2[] = [];

  constructor(map: GameMap, office: LocalOffice, configs: BotConfig[], spawnTiles: Vec2[]) {
    this.map = map;
    this.office = office;
    this.configs = configs.slice();
    this.actors = this.actorMap;

    // Petak walkable interior tiap ruangan (dipakai untuk tujuan jalan & seed).
    this.rooms = map.zones.filter((z) => z.kind === 'room');
    for (const z of this.rooms) {
      const tiles: Vec2[] = [];
      for (let ty = z.ty; ty < z.ty + z.th; ty++) {
        for (let tx = z.tx; tx < z.tx + z.tw; tx++) {
          if (isWalkableTile(map, tx, ty)) tiles.push({ x: tx, y: ty });
        }
      }
      this.roomTiles.set(z.key, tiles);
    }

    this.buildSeats();
    this.buildCoffeeSpots();

    for (let i = 0; i < configs.length; i++) {
      const cfg = configs[i];
      const tile = this.safeSpawn(spawnTiles[i]);
      const p = tileCenter(tile);
      const actor = new Actor(p.x, p.y);

      const bot: BotRuntime = {
        cfg,
        actor,
        state: 'idle',
        timer: randRange(IDLE_MIN, IDLE_MAX),
        walked: 0,
        room: null,
        destRoom: null,
        goal: null,
        pose: 'stand',
        poseLeft: 0,
        sitDir: null,
        typing: false,
        seat: null,
        coffeeTimer: randRange(COFFEE_EVERY_MIN, COFFEE_EVERY_MAX),
        coffeeDue: false,
        phoneCheck: randRange(0, PHONE_RECHECK),
      };

      this.list.push(bot);
      this.byId.set(cfg.id, bot);
      this.actorMap.set(cfg.id, actor);
      this.names.set(cfg.id, cfg.name);

      // Bot mendaftarkan diri sendiri supaya say() selalu sah walau main lupa.
      this.office.addActor(cfg.id, cfg.name);

      // Kehadiran awal sesuai posisi spawn.
      const key = this.roomKeyAt(actor.x, actor.y);
      bot.room = key;
      this.office.setRoom(cfg.id, key);
    }
  }

  update(dt: number): void {
    if (!(dt > 0)) {
      for (const b of this.list) b.actor.update(dt, this.map, ZERO);
      return;
    }

    for (const b of this.list) {
      this.tickPose(b, dt);

      // Niat ke mesin kopi matang di latar belakang, apa pun yang sedang dilakukan bot;
      // eksekusinya menunggu bot idle supaya jalur yang sedang ditempuh tidak dipotong.
      if (b.coffeeTimer > 0) {
        b.coffeeTimer -= dt;
        if (b.coffeeTimer <= 0) b.coffeeDue = true;
      }

      if (b.state === 'idle') {
        b.timer -= dt;
        if (b.coffeeDue) {
          // Gagal (mesin kopi tak terjangkau) TIDAK mengunci apa pun: niat dibatalkan
          // dan dijadwalkan ulang, jadwal idle/pindah ruangan biasa tetap berjalan.
          if (!this.startCoffeeWalk(b)) {
            b.coffeeDue = false;
            b.coffeeTimer = randRange(COFFEE_RETRY_MIN, COFFEE_RETRY_MAX);
          }
        } else if (b.timer <= 0) {
          if (!this.startWalk(b)) b.timer = randRange(RETRY_MIN, RETRY_MAX);
        }
      } else {
        b.walked += dt;
        if (b.walked > WALK_TIMEOUT) {
          b.actor.clearPath();
        }
      }

      b.actor.update(dt, this.map, ZERO);

      if (b.state === 'walk' && !b.actor.hasPath()) {
        this.arrive(b);
      }

      // Pindah ruangan terdeteksi dari posisi aktor, bukan dari niat bot.
      const key = this.roomKeyAt(b.actor.x, b.actor.y);
      if (key !== b.room) {
        b.room = key;
        this.office.setRoom(b.cfg.id, key);
      }
    }

    this.tickTalk(dt);
  }

  /**
   * Pandangan bot untuk penggambar (pose, mengetik, arah duduk).
   * Id yang tidak dikenal → nilai netral, jadi pemanggil tidak perlu menjaga null.
   */
  viewOf(id: string): BotView {
    const b = this.byId.get(id);
    if (!b) return { ...DEFAULT_VIEW };
    return {
      pose: b.pose,
      typing: b.typing,
      sitDir: b.pose === 'sit' ? b.sitDir : null,
    };
  }

  /**
   * Petak duduk yang SEDANG diduduki bot (null kalau bot berdiri/berjalan).
   * Dipakai integrasi untuk menggambar glow meja yang terpakai — supaya main
   * tidak perlu menebak petak dari posisi piksel.
   */
  sitTileOf(id: string): Vec2 | null {
    const b = this.byId.get(id);
    if (!b || b.pose !== 'sit' || !b.seat) return null;
    return { x: b.seat.x, y: b.seat.y };
  }

  lastSpokeAt(id: string): number {
    return this.lastSpoke.get(id) ?? 0;
  }

  /**
   * Tempatkan dua bot LANGSUNG di satu ruangan (teleport + setRoom) dan mulai
   * percakapan saat itu juga (baris pertama <= 2 detik). Dipakai main untuk
   * momen penentu: pemain masuk ke ruangan yang sudah ramai → panel tetap kosong.
   */
  seedConversation(roomKey: string, botIds: [string, string]): void {
    const tiles = this.roomTiles.get(roomKey);
    if (!tiles || tiles.length === 0) return;

    const a = this.byId.get(botIds[0]);
    const b = this.byId.get(botIds[1]);
    if (!a || !b || a === b) return;

    // Kalau ruangan punya meja, dua bot seed langsung DUDUK KERJA di sana (M4):
    // momen penentu jadi terlihat hidup sejak frame pertama, bukan dua orang
    // berdiri berhadapan di tengah ruangan.
    const seats = this.seedSeats(roomKey, [a, b]);
    const spots: [Vec2, Vec2] = seats ? [seats[0].tile, seats[1].tile] : this.pairSpots(tiles);

    const place = (bot: BotRuntime, tile: Vec2): void => {
      const p = tileCenter(tile);
      this.releaseSeat(bot);
      bot.actor.clearPath();
      bot.actor.x = p.x;
      bot.actor.y = p.y;
      bot.actor.prevX = p.x;
      bot.actor.prevY = p.y;
      bot.actor.moving = false;
      bot.state = 'idle';
      bot.destRoom = null;
      bot.goal = null;
      bot.pose = 'stand';
      bot.poseLeft = 0;
      bot.sitDir = null;
      bot.typing = false;
      bot.phoneCheck = PHONE_RECHECK;
      bot.timer = randRange(SEED_IDLE_MIN, SEED_IDLE_MAX);

      const key = this.roomKeyAt(bot.actor.x, bot.actor.y);
      bot.room = key;
      this.office.setRoom(bot.cfg.id, key);
    };

    place(a, spots[0]);
    place(b, spots[1]);

    if (seats) {
      this.sitDown(a, spots[0]);
      this.sitDown(b, spots[1]);
    } else {
      a.actor.dir = 'right';
      b.actor.dir = 'left';
    }

    // Percakapan aktif sejak sekarang.
    this.convs.set(roomKey, {
      room: roomKey,
      a: a.cfg.id,
      b: b.cfg.id,
      queue: [],
      next: randRange(SEED_OPEN_MIN, SEED_OPEN_MAX),
      lastSpeaker: '',
      typeLead: randRange(TYPE_LEAD_MIN, TYPE_LEAD_MAX),
    });
  }

  /**
   * Dua petak duduk untuk seedConversation: sebisa mungkin di DUA meja berbeda
   * (terlihat seperti dua orang di meja kerja masing-masing), dan yang paling
   * berdekatan supaya keduanya muat di layar bersamaan. null kalau ruangan itu
   * tidak punya cukup petak duduk bebas → pemanggil pakai perilaku lama.
   */
  private seedSeats(roomKey: string, bots: readonly BotRuntime[]): [Seat, Seat] | null {
    const ids = new Set(bots.map((b) => b.cfg.id));
    const free = (this.seatsByRoom.get(roomKey) ?? []).filter((s) => {
      const owner = this.seatClaims.get(tileKey(s.tile));
      return owner === undefined || ids.has(owner);
    });
    if (free.length < 2) return null;

    let best: [Seat, Seat] | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) {
        const [l, r] = free[i].tile.x <= free[j].tile.x ? [free[i], free[j]] : [free[j], free[i]];
        const d = manhattan(l.tile, r.tile);
        // Meja berbeda diberi bonus besar; lalu pasangan yang arah duduknya
        // SALING MENGHADAP (kiri hadap kanan, kanan hadap kiri) supaya momen
        // penentu terlihat seperti dua orang mengobrol; sisanya jarak terdekat.
        const faceEachOther = l.dir === 'right' && r.dir === 'left';
        const score = d + (l.desk === r.desk ? 100 : 0) + (faceEachOther ? 0 : 10);
        if (score < bestScore) {
          bestScore = score;
          best = [l, r];
        }
      }
    }
    return best;
  }

  /* ---------------------------------------------------------------- *
   * Gerak
   * ---------------------------------------------------------------- */

  /** IDLE_IN_ROOM → PICK_DEST → WALKING. false kalau tidak ada jalur sama sekali. */
  private startWalk(bot: BotRuntime): boolean {
    // Petak asal memakai rumus yang sama dengan deteksi ruangan & dengan tap-to-walk
    // pemain di main.ts: kalau bot berhenti menempel dinding, floor(y/16) menunjuk
    // petak DINDING dan A* akan mulai dari petak yang tidak bisa dilewati.
    const from: Vec2 = occupiedTile(bot.actor.x, bot.actor.y);

    for (const room of this.weightedRoomOrder(bot)) {
      const tiles = this.roomTiles.get(room.key);
      if (!tiles || tiles.length === 0) continue;

      // M4 — duduk kerja: ruangan ber-meja lebih sering dituju untuk DUDUK di petak
      // atas meja. Petak duduk yang sudah diklaim bot lain dilewati; kalau semuanya
      // penuh (atau undian jatuh ke "tidak duduk") → perilaku lama di bawah.
      if (Math.random() < SIT_CHANCE) {
        for (const seat of shuffled(this.freeSeats(room.key))) {
          if (seat.tile.x === from.x && seat.tile.y === from.y) continue;
          const path = findPath(this.map, from, seat.tile);
          if (!path || path.length === 0) continue;

          this.beginWalk(bot, path, room.key, 'seat');
          this.claimSeat(bot, seat.tile);
          return true;
        }
      }

      for (let i = 0; i < DEST_TILE_TRIES; i++) {
        const target = tiles[randInt(tiles.length)];
        if (target.x === from.x && target.y === from.y) continue;
        const path = findPath(this.map, from, target);
        if (!path || path.length === 0) continue;

        this.beginWalk(bot, path, room.key, 'room');
        return true;
      }
    }
    return false;
  }

  /**
   * Kunjungan mesin kopi: jalan ke petak walkable BERSEBELAHAN zona coffee,
   * lalu diam beberapa detik menghadap mesin. false kalau tidak ada jalur —
   * pemanggil menjadwalkan ulang, TIDAK menahan state machine.
   */
  private startCoffeeWalk(bot: BotRuntime): boolean {
    if (this.coffeeSpots.length === 0) return false;
    const from: Vec2 = occupiedTile(bot.actor.x, bot.actor.y);

    // Petak yang sedang diklaim sebagai kursi bot lain dihindari (satu petak kopi
    // di pantry kebetulan juga petak duduk meja pantry).
    const spots = shuffled(this.coffeeSpots).sort((p, q) => {
      const pc = this.seatClaims.has(tileKey(p)) ? 1 : 0;
      const qc = this.seatClaims.has(tileKey(q)) ? 1 : 0;
      return pc - qc;
    });

    for (const spot of spots) {
      if (spot.x === from.x && spot.y === from.y) {
        // Sudah berdiri di depan mesin: tidak perlu jalan, langsung "ambil kopi".
        this.releaseSeat(bot);
        bot.pose = 'stand';
        bot.poseLeft = 0;
        bot.sitDir = null;
        this.arriveAtCoffee(bot);
        return true;
      }
      const path = findPath(this.map, from, spot);
      if (!path || path.length === 0) continue;

      const room = roomAtTile(this.map, spot.x, spot.y);
      this.beginWalk(bot, path, room ? room.key : null, 'coffee');
      bot.coffeeDue = false;
      bot.coffeeTimer = randRange(COFFEE_EVERY_MIN, COFFEE_EVERY_MAX);
      return true;
    }
    return false;
  }

  /** Bagian yang sama untuk semua jenis jalan: lepas kursi, hapus pose diam, set jalur. */
  private beginWalk(bot: BotRuntime, path: Vec2[], destRoom: string | null, goal: BotGoal): void {
    this.releaseSeat(bot);
    bot.actor.setPath(path);
    bot.state = 'walk';
    bot.destRoom = destRoom;
    bot.goal = goal;
    bot.walked = 0;
    bot.pose = 'stand';
    bot.poseLeft = 0;
    bot.sitDir = null;
  }

  /** WALKING → IDLE. Apa yang terjadi tergantung niat jalannya (dan apakah sampai). */
  private arrive(bot: BotRuntime): void {
    const goal = bot.goal;
    bot.state = 'idle';
    bot.destRoom = null;
    bot.goal = null;

    const at = occupiedTile(bot.actor.x, bot.actor.y);

    if (goal === 'coffee') {
      this.arriveAtCoffee(bot);
      return;
    }

    bot.timer = randRange(IDLE_MIN, IDLE_MAX);

    if (goal === 'seat' && bot.seat) {
      // Kalau niat ke mesin kopi kebetulan matang saat perjalanan ini, jangan
      // duduk satu frame lalu berdiri lagi — langsung berdiri saja.
      if (!bot.coffeeDue && at.x === bot.seat.x && at.y === bot.seat.y) {
        this.sitDown(bot, bot.seat);
        return;
      }
      // Tidak sampai (jalur aneh / WALK_TIMEOUT): jangan tahan klaim petaknya.
      this.releaseSeat(bot);
    }

    bot.pose = 'stand';
    bot.sitDir = null;
    // Sampai di tujuan sambil berdiri → undi ponsel tick berikutnya (kecuali kopi menunggu).
    bot.phoneCheck = bot.coffeeDue ? PHONE_RECHECK : 0;
  }

  /** Sampai (atau sudah berada) di depan mesin kopi: diam sebentar menghadap mesin. */
  private arriveAtCoffee(bot: BotRuntime): void {
    bot.state = 'idle';
    bot.goal = null;
    bot.destRoom = null;
    bot.timer = randRange(COFFEE_STAY_MIN, COFFEE_STAY_MAX);
    bot.coffeeDue = false;
    if (bot.coffeeTimer <= 0) bot.coffeeTimer = randRange(COFFEE_EVERY_MIN, COFFEE_EVERY_MAX);
    bot.pose = 'stand';
    bot.poseLeft = 0;
    bot.sitDir = null;
    bot.phoneCheck = PHONE_RECHECK; // di depan mesin kopi bot tidak main ponsel

    const at = occupiedTile(bot.actor.x, bot.actor.y);
    let near: Vec2 | null = null;
    let best = Infinity;
    for (const t of this.coffeeTiles) {
      const d = manhattan(at, t);
      if (d < best) {
        best = d;
        near = t;
      }
    }
    if (near) bot.actor.dir = dirTowards(at, near);
  }

  /**
   * Duduk di petak duduk (klaim dipastikan miliknya). Arah hadap diambil dari
   * petaknya: selalu menghadap tengah meja ('left'/'right') — lihat buildSeats.
   * actor.dir ikut disamakan supaya fallback frame idle menghadap arah yang sama.
   */
  private sitDown(bot: BotRuntime, tile: Vec2): void {
    this.claimSeat(bot, tile);
    const seat = this.seatByTile.get(tileKey(tile));
    const dir: Dir = seat ? seat.dir : 'left';
    bot.pose = 'sit';
    bot.sitDir = dir;
    bot.poseLeft = 0;
    bot.phoneCheck = PHONE_RECHECK;
    bot.actor.dir = dir;
  }

  /**
   * Pose sementara: hitung mundur 'phone', lalu undi apakah bot mulai main ponsel.
   * Syarat undian: idle, BERDIRI (bukan duduk), dan sendirian di ruangan itu —
   * bot yang sedang/akan mengobrol tidak menunduk ke ponselnya.
   */
  private tickPose(bot: BotRuntime, dt: number): void {
    if (bot.pose === 'phone') {
      bot.poseLeft -= dt;
      if (bot.poseLeft <= 0 || bot.state === 'walk' || this.hasCompany(bot)) {
        bot.pose = 'stand';
        bot.poseLeft = 0;
        bot.phoneCheck = PHONE_RECHECK;
      }
      return;
    }

    if (bot.state !== 'idle' || bot.pose !== 'stand') return;
    bot.phoneCheck -= dt;
    if (bot.phoneCheck > 0) return;
    bot.phoneCheck = PHONE_RECHECK;
    if (this.hasCompany(bot)) return;
    if (Math.random() >= PHONE_CHANCE) return;
    bot.pose = 'phone';
    bot.poseLeft = randRange(PHONE_MIN, PHONE_MAX);
  }

  /** Ada bot lain di ruangan yang sama? (koridor / luar ruangan = selalu sendiri) */
  private hasCompany(bot: BotRuntime): boolean {
    if (bot.room === null) return false;
    for (const other of this.list) {
      if (other !== bot && other.room === bot.room) return true;
    }
    return false;
  }

  /* ---------------------------------------------------------------- *
   * Petak duduk & mesin kopi
   * ---------------------------------------------------------------- */

  /**
   * Petak duduk = petak walkable TEPAT DI ATAS petak zona desk. Baris itu memang
   * digambar sebagai bagian meja (layer furniture_above) tetapi TIDAK punya
   * collision, jadi bot bisa berdiri di sana dan y-sort membuatnya tampak duduk
   * di belakang meja. Petak yang ternyata blocked (mis. meja menempel dinding)
   * otomatis tersaring di sini.
   *
   * Arah hadap dihitung sekali di sini: MENGHADAP TENGAH rect meja — kursi di kiri
   * pusat hadap 'right', sisanya hadap 'left'. Meja 2-lebar jadi saling berhadapan,
   * meja pantry 4-lebar jadi dua-dua menghadap tengah. Sengaja TIDAK 'down' karena
   * sheet duduk LimeZu cuma punya arah kiri/kanan (temuan Agen S3).
   */
  private buildSeats(): void {
    for (const z of this.map.zones) {
      if (z.kind !== 'desk') continue;
      const centerX = z.tx + z.tw / 2;
      for (let tx = z.tx; tx < z.tx + z.tw; tx++) {
        const ty = z.ty - 1;
        const tile: Vec2 = { x: tx, y: ty };
        const key = tileKey(tile);
        if (this.seatByTile.has(key)) continue;
        if (!isWalkableTile(this.map, tx, ty)) continue;
        const room = roomAtTile(this.map, tx, ty);
        if (!room) continue; // petak duduk harus tetap terhitung "di dalam ruangan"
        const seat: Seat = { tile, desk: z.key, dir: tx < centerX ? 'right' : 'left' };
        this.seatByTile.set(key, seat);
        const list = this.seatsByRoom.get(room.key);
        if (list) list.push(seat);
        else this.seatsByRoom.set(room.key, [seat]);
      }
    }
  }

  /** Petak walkable yang bersebelahan (4 arah) dengan petak zona coffee mana pun. */
  private buildCoffeeSpots(): void {
    const seen = new Set<string>();
    const zoneTiles = new Set<string>();
    for (const z of this.map.zones) {
      if (z.kind !== 'coffee') continue;
      for (let ty = z.ty; ty < z.ty + z.th; ty++) {
        for (let tx = z.tx; tx < z.tx + z.tw; tx++) {
          this.coffeeTiles.push({ x: tx, y: ty });
          zoneTiles.add(tileKey({ x: tx, y: ty }));
        }
      }
    }
    for (const t of this.coffeeTiles) {
      const cand: Vec2[] = [
        { x: t.x + 1, y: t.y },
        { x: t.x - 1, y: t.y },
        { x: t.x, y: t.y + 1 },
        { x: t.x, y: t.y - 1 },
      ];
      for (const c of cand) {
        const key = tileKey(c);
        if (seen.has(key) || zoneTiles.has(key)) continue;
        if (!isWalkableTile(this.map, c.x, c.y)) continue;
        seen.add(key);
        this.coffeeSpots.push(c);
      }
    }
  }

  /** Petak duduk ruangan yang belum diklaim bot lain. */
  private freeSeats(roomKey: string): Seat[] {
    const seats = this.seatsByRoom.get(roomKey);
    if (!seats || seats.length === 0) return [];
    return seats.filter((s) => !this.seatClaims.has(tileKey(s.tile)));
  }

  /** Klaim satu petak duduk untuk bot (klaim lamanya dilepas dulu). */
  private claimSeat(bot: BotRuntime, tile: Vec2): void {
    this.releaseSeat(bot);
    bot.seat = { x: tile.x, y: tile.y };
    this.seatClaims.set(tileKey(tile), bot.cfg.id);
  }

  /** Lepas klaim petak duduk bot (aman dipanggil walau tidak sedang mengklaim). */
  private releaseSeat(bot: BotRuntime): void {
    if (!bot.seat) return;
    const key = tileKey(bot.seat);
    if (this.seatClaims.get(key) === bot.cfg.id) this.seatClaims.delete(key);
    bot.seat = null;
  }

  /**
   * Urutan ruangan tujuan (selain ruangan sekarang), diacak dengan bobot:
   * ruangan yang ada bot lain-nya bernilai OCCUPIED_WEIGHT kali lipat.
   */
  private weightedRoomOrder(bot: BotRuntime): Zone[] {
    const occupied = new Set<string>();
    for (const other of this.list) {
      if (other === bot) continue;
      const key = other.destRoom ?? other.room;
      if (key) occupied.add(key);
    }

    const pool: Zone[] = [];
    const weights: number[] = [];
    for (const z of this.rooms) {
      if (z.key === bot.room) continue;
      const tiles = this.roomTiles.get(z.key);
      if (!tiles || tiles.length === 0) continue;
      pool.push(z);
      weights.push(occupied.has(z.key) ? OCCUPIED_WEIGHT : 1);
    }

    // Pengambilan berbobot tanpa pengembalian → daftar urutan coba.
    const order: Zone[] = [];
    let total = 0;
    for (const w of weights) total += w;
    while (pool.length > 0) {
      let r = Math.random() * total;
      let pick = pool.length - 1;
      for (let i = 0; i < pool.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          pick = i;
          break;
        }
      }
      order.push(pool[pick]);
      total -= weights[pick];
      pool.splice(pick, 1);
      weights.splice(pick, 1);
    }
    return order;
  }

  /* ---------------------------------------------------------------- *
   * Percakapan
   * ---------------------------------------------------------------- */

  private tickTalk(dt: number): void {
    // Siapa ada di ruangan apa (dari cache yang baru saja disegarkan).
    const byRoom = new Map<string, string[]>();
    for (const b of this.list) {
      if (!b.room) continue;
      const arr = byRoom.get(b.room);
      if (arr) arr.push(b.cfg.id);
      else byRoom.set(b.room, [b.cfg.id]);
    }

    // Percakapan bubar kalau pesertanya pergi / tinggal sendirian.
    for (const [room, c] of this.convs) {
      const here = byRoom.get(room);
      if (!here || here.length < 2 || here.indexOf(c.a) < 0 || here.indexOf(c.b) < 0) {
        this.convs.delete(room);
      }
    }

    // Dua bot atau lebih di satu ruangan → mulai percakapan baru.
    for (const [room, here] of byRoom) {
      if (here.length < 2 || this.convs.has(room)) continue;
      this.convs.set(room, {
        room,
        a: here[0],
        b: here[1],
        queue: [],
        next: randRange(TALK_OPEN_MIN, TALK_OPEN_MAX),
        lastSpeaker: '',
        typeLead: randRange(TYPE_LEAD_MIN, TYPE_LEAD_MAX),
      });
    }

    // Giliran bicara.
    for (const [room, c] of this.convs) {
      const here = byRoom.get(room);
      if (!here || here.length < 2) continue;

      // Antrean diisi SEBELUM jeda habis (dulu: tepat saat baris diucapkan) supaya
      // penutur berikutnya sudah diketahui selama jeda — itulah yang dipakai
      // indikator mengetik di bawah. Isi barisnya sendiri tidak berubah.
      if (c.queue.length === 0) this.fillQueue(c, here);

      c.next -= dt;
      if (c.next > 0) continue;

      const turn = c.queue.shift();
      if (!turn) continue;

      const speaker = this.byId.get(turn.speaker);
      if (!speaker || speaker.room !== room) {
        c.queue.length = 0;
        c.next = randRange(TALK_MIN, TALK_MAX);
        c.typeLead = randRange(TYPE_LEAD_MIN, TYPE_LEAD_MAX);
        continue;
      }

      const msg = this.office.say(turn.speaker, turn.line);
      if (msg) {
        const t = typeof msg.t === 'number' && Number.isFinite(msg.t) ? msg.t : Date.now();
        this.lastSpoke.set(turn.speaker, t);
        c.lastSpeaker = turn.speaker;
      }
      c.next = randRange(TALK_MIN, TALK_MAX);
      c.typeLead = randRange(TYPE_LEAD_MIN, TYPE_LEAD_MAX);
    }

    this.tickTyping();
  }

  /**
   * Flag "sedang mengetik" DITURUNKAN ulang tiap tick dari penjadwal di atas —
   * bukan disimpan sebagai timer sendiri — supaya tidak mungkin nyangkut:
   * begitu percakapannya bubar, penuturnya pergi, atau barisnya sudah diucapkan,
   * flag-nya hilang dengan sendirinya pada tick yang sama.
   *
   * Jendela mengetik = `typeLead` detik TERAKHIR dari jeda menuju baris berikutnya,
   * jadi tiap typing=true berakhir dengan office.say oleh bot itu di ruangan itu
   * (kecuali dibatalkan karena lawan/penuturnya keluar — persis kasus di atas).
   */
  private tickTyping(): void {
    const typers = new Set<string>();
    for (const [room, c] of this.convs) {
      if (c.next > c.typeLead) continue;
      const turn = c.queue.length > 0 ? c.queue[0] : null;
      if (!turn) continue;
      const speaker = this.byId.get(turn.speaker);
      if (!speaker || speaker.room !== room) continue;
      typers.add(turn.speaker);
    }
    for (const b of this.list) b.typing = typers.has(b.cfg.id);
  }

  /** Isi antrean dengan SATU pertukaran utuh, berselang-seling A/B. */
  private fillQueue(c: Conversation, here: string[]): void {
    // Pasangan disegarkan tiap pertukaran supaya bot ketiga kebagian bicara.
    const i = randInt(here.length);
    let j = randInt(here.length - 1);
    if (j >= i) j++;
    c.a = here[i];
    c.b = here[j];

    const theme = SCRIPT[c.room] ?? SCRIPT[FALLBACK_THEME];
    const lines = theme[this.pickExchange(c.room, theme.length)];
    // Pembuka pertukaran baru sebisa mungkin BUKAN orang yang baru saja bicara,
    // supaya tidak ada dua baris berurutan dari mulut yang sama.
    let startWithA = Math.random() < 0.5;
    if (c.lastSpeaker === c.a) startWithA = false;
    else if (c.lastSpeaker === c.b) startWithA = true;
    for (let n = 0; n < lines.length; n++) {
      const speaker = (n % 2 === 0) === startWithA ? c.a : c.b;
      const other = speaker === c.a ? c.b : c.a;
      c.queue.push({
        speaker,
        line: lines[n].replace(/\{other\}/g, this.names.get(other) ?? 'kamu'),
      });
    }
  }

  /**
   * Pertukaran acak yang BUKAN 2 pertukaran terakhir di ruangan itu.
   * Riwayat disimpan per RUANGAN (bukan per objek percakapan) supaya obrolan
   * tidak mengulang tema yang sama begitu ada bot yang keluar-masuk.
   */
  private pickExchange(room: string, count: number): number {
    const recent = this.recentExchange.get(room) ?? [];
    const free: number[] = [];
    for (let i = 0; i < count; i++) if (recent.indexOf(i) < 0) free.push(i);
    const pool = free.length > 0 ? free : [randInt(count)];
    const k = pool[randInt(pool.length)];

    recent.push(k);
    while (recent.length > Math.min(2, count - 1)) recent.shift();
    this.recentExchange.set(room, recent);
    return k;
  }

  /* ---------------------------------------------------------------- *
   * Bantuan
   * ---------------------------------------------------------------- */

  /**
   * Ruangan bot dibaca dari PETAK yang ditempati, bukan dari titik kaki mentah —
   * persis cara main.ts membaca ruangan pemain. Kalau bot berhenti menempel
   * dinding selatan, kakinya duduk di y = baris*16+1 (satu piksel di baris dinding)
   * sehingga uji titik akan bilang "tidak di ruangan mana pun" padahal badannya
   * jelas di dalam. Satu rumus untuk semua aktor = tidak ada bot hantu.
   */
  private roomKeyAt(x: number, y: number): string | null {
    const t = occupiedTile(x, y);
    const z = roomAtTile(this.map, t.x, t.y);
    return z ? z.key : null;
  }

  /** Petak spawn yang dijamin walkable (kalau tidak, cari yang terdekat). */
  private safeSpawn(want: Vec2 | undefined): Vec2 {
    if (want && isWalkableTile(this.map, want.x, want.y)) {
      return { x: Math.floor(want.x), y: Math.floor(want.y) };
    }
    const cx = want ? Math.floor(want.x) : Math.floor(this.map.width / 2);
    const cy = want ? Math.floor(want.y) : Math.floor(this.map.height / 2);
    const maxR = Math.max(this.map.width, this.map.height);
    for (let r = 1; r <= maxR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const tx = cx + dx;
          const ty = cy + dy;
          if (isWalkableTile(this.map, tx, ty)) return { x: tx, y: ty };
        }
      }
    }
    return { x: cx, y: cy };
  }

  /** Dua petak berbeda yang berdekatan (<= 3 langkah) supaya terlihat mengobrol. */
  private pairSpots(tiles: Vec2[]): [Vec2, Vec2] {
    const first = tiles[randInt(tiles.length)];
    const near: Vec2[] = [];
    for (const t of tiles) {
      if (t === first) continue;
      const d = Math.abs(t.x - first.x) + Math.abs(t.y - first.y);
      if (d >= 1 && d <= 3) near.push(t);
    }
    if (near.length > 0) return [first, near[randInt(near.length)]];

    for (const t of tiles) {
      if (t !== first) return [first, t];
    }
    return [first, first];
  }
}
