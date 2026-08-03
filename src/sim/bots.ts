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
} from '../config';
import { TILE } from '../types';
import type { GameMap, Vec2, Zone } from '../types';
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

interface BotRuntime {
  cfg: BotConfig;
  actor: Actor;
  state: BotState;
  timer: number; // detik tersisa sebelum pindah (state 'idle')
  walked: number; // detik sudah berjalan (state 'walk')
  room: string | null; // cache ruangan; sumber kebenaran untuk setRoom
  destRoom: string | null;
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
      if (b.state === 'idle') {
        b.timer -= dt;
        if (b.timer <= 0) {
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
        b.state = 'idle';
        b.destRoom = null;
        b.timer = randRange(IDLE_MIN, IDLE_MAX);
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

    const spots = this.pairSpots(tiles);

    const place = (bot: BotRuntime, tile: Vec2): void => {
      const p = tileCenter(tile);
      bot.actor.clearPath();
      bot.actor.x = p.x;
      bot.actor.y = p.y;
      bot.actor.prevX = p.x;
      bot.actor.prevY = p.y;
      bot.actor.moving = false;
      bot.state = 'idle';
      bot.destRoom = null;
      bot.timer = randRange(SEED_IDLE_MIN, SEED_IDLE_MAX);

      const key = this.roomKeyAt(bot.actor.x, bot.actor.y);
      bot.room = key;
      this.office.setRoom(bot.cfg.id, key);
    };

    place(a, spots[0]);
    place(b, spots[1]);
    a.actor.dir = 'right';
    b.actor.dir = 'left';

    // Percakapan aktif sejak sekarang.
    this.convs.set(roomKey, {
      room: roomKey,
      a: a.cfg.id,
      b: b.cfg.id,
      queue: [],
      next: randRange(SEED_OPEN_MIN, SEED_OPEN_MAX),
      lastSpeaker: '',
    });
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

      for (let i = 0; i < DEST_TILE_TRIES; i++) {
        const target = tiles[randInt(tiles.length)];
        if (target.x === from.x && target.y === from.y) continue;
        const path = findPath(this.map, from, target);
        if (!path || path.length === 0) continue;

        bot.actor.setPath(path);
        bot.state = 'walk';
        bot.destRoom = room.key;
        bot.walked = 0;
        return true;
      }
    }
    return false;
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
      });
    }

    // Giliran bicara.
    for (const [room, c] of this.convs) {
      c.next -= dt;
      if (c.next > 0) continue;

      const here = byRoom.get(room);
      if (!here || here.length < 2) continue;

      if (c.queue.length === 0) this.fillQueue(c, here);
      const turn = c.queue.shift();
      if (!turn) continue;

      const speaker = this.byId.get(turn.speaker);
      if (!speaker || speaker.room !== room) {
        c.queue.length = 0;
        c.next = randRange(TALK_MIN, TALK_MAX);
        continue;
      }

      const msg = this.office.say(turn.speaker, turn.line);
      if (msg) {
        const t = typeof msg.t === 'number' && Number.isFinite(msg.t) ? msg.t : Date.now();
        this.lastSpoke.set(turn.speaker, t);
        c.lastSpeaker = turn.speaker;
      }
      c.next = randRange(TALK_MIN, TALK_MAX);
    }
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
