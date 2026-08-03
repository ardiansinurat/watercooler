// Agen X — integrasi (lihat docs/M0-CONTRACT.md §src/main.ts + docs/M1-CONTRACT.md §src/main.ts).
// Menyatukan render (tilemap/camera/ysort/sprites), dunia (loop/collision/pathfind/actor/zones),
// input (keyboard/tap) dan UI (dpad + overlay ruangan) menjadi satu game yang berjalan.

import './style.css';

import { TILE, BASE_W, BASE_H } from './types';
import type { GameMap, RenderItem, Vec2 } from './types';
import { SPEAK_WINDOW_MS, SHADOW_RX, SHADOW_RY, SHADOW_ALPHA } from './config';

import { loadMap, drawTileLayer, furnitureRenderItems, setTileImages } from './render/tilemap';
import { Camera } from './render/camera';
import { drawSorted } from './render/ysort';
import { PlayerSprite } from './render/sprites';

import { startLoop } from './core/loop';
import { Input } from './core/input';
import { loadImages } from './core/assets';

import { Actor } from './world/actor';
import { isWalkableTile } from './world/collision';
import { findPath } from './world/pathfind';
import { occupiedTile, roomAtTile } from './world/zones';

import { LocalOffice } from './sim/office';
import type { ChatMessage } from './sim/office';
import { Bots } from './sim/bots';
import type { BotConfig } from './sim/bots';

import { createDpad } from './ui/dpad';
import { ChatPanel } from './ui/chat';
import type { ChatMsgView } from './ui/chat';
import { BoardPanel } from './ui/board';
import { NotePanel } from './ui/note';

/* ------------------------------------------------------------------ *
 * Konstanta lokal
 * ------------------------------------------------------------------ */

const MAP_URL = '/maps/office.tmj';

/** Sheet karakter Adam (16×32/frame) — lihat src/render/sprites.ts. Pemain = Adam. */
const SPRITE_IDLE_URL = '/assets/char/Adam_idle_anim_16x16.png';
const SPRITE_RUN_URL = '/assets/char/Adam_run_16x16.png';

/** Id aktor pemain di LocalOffice. */
const YOU = 'you';

/** Bot kantor (M2). Sheet-nya sama formatnya dengan Adam. */
const BOT_CONFIGS: BotConfig[] = [
  {
    id: 'alex',
    name: 'Alex',
    idleUrl: '/assets/char/Alex_idle_anim_16x16.png',
    runUrl: '/assets/char/Alex_run_16x16.png',
  },
  {
    id: 'amelia',
    name: 'Amelia',
    idleUrl: '/assets/char/Amelia_idle_anim_16x16.png',
    runUrl: '/assets/char/Amelia_run_16x16.png',
  },
  {
    id: 'bob',
    name: 'Bob',
    idleUrl: '/assets/char/Bob_idle_anim_16x16.png',
    runUrl: '/assets/char/Bob_run_16x16.png',
  },
];

/** Petak walkable yang berbeda-beda di area terbuka (pemain spawn di (19,16)). */
const BOT_SPAWN_TILES: Vec2[] = [
  { x: 16, y: 14 }, // alex   — lobi
  { x: 23, y: 14 }, // amelia — lobi
  { x: 28, y: 16 }, // bob    — koridor terbuka di luar zona ruangan
];

/** Ruangan yang sudah ramai sejak boot — inti "momen penentu" M2. */
const SEED_ROOM = 'fokus';
const SEED_BOTS: [string, string] = ['alex', 'amelia'];

/** Indikator bicara: gelembung 8×6 + 3 titik (lamanya dari config.SPEAK_WINDOW_MS). */
const BUBBLE_W = 8;
const BUBBLE_H = 6;
/** Titik BAWAH gelembung relatif kaki (kepala sprite berakhir di -32 → sisa 2px celah). */
const BUBBLE_ANCHOR_DY = -34;

/** Penyegaran daftar penghuni panel chat saat panel aktif (detik). */
const OCCUPANT_REFRESH_S = 2;

/** Latar di luar peta (sama dengan background body di style.css). */
const BG_COLOR = '#1a1721';

/** Fallback pemain M0 (dipakai hanya kalau sheet sprite gagal dimuat). */
const PLAYER_W = 12;
const PLAYER_H = 16;
const PLAYER_FILL = '#e8e4d8';
const PLAYER_OUTLINE = '#2b2733';

/** Lebar panel chat kanan di desktop (harus cocok dengan .chat-panel di panels.css). */
const PANEL_W = 300;
/** Di bawah/sama dengan lebar ini panel jadi lembar bawah, bukan kolom kanan. */
const PANEL_BREAKPOINT = 700;

const TEXT_COLOR = '#c9c2d8';
const ERROR_COLOR = '#ff8a8a';

/* ------------------------------------------------------------------ *
 * DOM + canvas
 * ------------------------------------------------------------------ */

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Elemen #${id} tidak ada di index.html.`);
  return node as T;
}

function get2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d');
  if (!g) throw new Error('Canvas 2D context tidak tersedia di browser ini.');
  return g;
}

const canvas = el<HTMLCanvasElement>('game');
const ctx = get2d(canvas);
const overlay = el<HTMLElement>('room-overlay');
const dpadContainer = el<HTMLElement>('dpad-container');
const chatRoot = el<HTMLElement>('chat-root');

/**
 * Penskalaan integer (WAJIB persis — docs/M0-CONTRACT.md §src/main.ts).
 * Dipanggil sekali di awal dan setiap kali window di-resize.
 */
function fitCanvas(): void {
  // Panel chat kanan (300px) menutupi layar di desktop — kalau tidak dikurangi,
  // skala integer dihitung dari lebar yang tidak pernah benar-benar terlihat dan
  // sisi kanan peta tertimbun panel. Di ponsel panel jadi lembar bawah → tidak dikurangi.
  const vw =
    window.innerWidth > PANEL_BREAKPOINT ? window.innerWidth - PANEL_W : window.innerWidth;
  const vh = window.innerHeight;
  const scale = Math.max(1, Math.floor(Math.min(vw / BASE_W, vh / BASE_H)));
  canvas.width = BASE_W;
  canvas.height = BASE_H;
  canvas.style.width = BASE_W * scale + 'px';
  canvas.style.height = BASE_H * scale + 'px';
  canvas.style.imageRendering = 'pixelated';
  ctx.imageSmoothingEnabled = false;
}

/* ------------------------------------------------------------------ *
 * Layar status (memuat / error) — dipakai sebelum loop berjalan
 * ------------------------------------------------------------------ */

let statusLines: string[] | null = ['memuat aset...'];
let statusColor = TEXT_COLOR;

/** Pecah teks jadi baris <= max karakter (kata panjang dipotong paksa). */
function wrapText(text: string, max: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const raw of text.split(/\s+/)) {
    let w = raw;
    while (w.length > max) {
      if (cur !== '') {
        lines.push(cur);
        cur = '';
      }
      lines.push(w.slice(0, max));
      w = w.slice(max);
    }
    if (w === '') continue;
    if (cur === '') cur = w;
    else if (cur.length + 1 + w.length <= max) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

function drawStatus(): void {
  if (!statusLines) return;
  ctx.fillStyle = BG_COLOR;
  ctx.fillRect(0, 0, BASE_W, BASE_H);

  ctx.font = '10px ui-monospace, "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = statusColor;

  const lh = 13;
  const y0 = Math.round(BASE_H / 2 - ((statusLines.length - 1) * lh) / 2);
  for (let i = 0; i < statusLines.length; i++) {
    ctx.fillText(statusLines[i], Math.round(BASE_W / 2), y0 + i * lh);
  }

  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
}

function showStatus(lines: string[], color: string): void {
  statusLines = lines;
  statusColor = color;
  drawStatus();
}

/* ------------------------------------------------------------------ *
 * Bantuan dunia
 * ------------------------------------------------------------------ */

/**
 * Indikator "sedang bicara": gelembung putih kecil + 3 titik di atas kepala.
 * Yang terlihat hanya FAKTA seseorang bicara — isinya tetap tunduk aturan saksi.
 */
function drawSpeechBubble(c: CanvasRenderingContext2D, px: number, py: number): void {
  const bx = px - BUBBLE_W / 2;
  const by = py + BUBBLE_ANCHOR_DY - BUBBLE_H;
  c.fillStyle = '#f4f2ec';
  c.fillRect(bx, by, BUBBLE_W, BUBBLE_H);
  c.fillStyle = '#2b2733';
  const dy = by + 2;
  c.fillRect(bx + 1, dy, 1, 2);
  c.fillRect(bx + 3, dy, 1, 2);
  c.fillRect(bx + 5, dy, 1, 2);
}

/** Bayangan ellipse tipis di kaki — sama untuk pemain maupun bot. */
function drawShadow(c: CanvasRenderingContext2D, px: number, py: number): void {
  c.save();
  c.globalAlpha = SHADOW_ALPHA;
  c.fillStyle = '#000000';
  c.beginPath();
  c.ellipse(px, py - 1, SHADOW_RX, SHADOW_RY, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** Pemain versi M0 (kotak 12×16) — dipakai kalau sheet sprite gagal dimuat. */
function drawRectPlayer(c: CanvasRenderingContext2D, px: number, py: number): void {
  const bx = px - PLAYER_W / 2;
  const by = py - PLAYER_H;
  c.fillStyle = PLAYER_OUTLINE;
  c.fillRect(bx, by, PLAYER_W, PLAYER_H);
  c.fillStyle = PLAYER_FILL;
  c.fillRect(bx + 1, by + 1, PLAYER_W - 2, PLAYER_H - 2);
}

/** Petak spawn: zona kind='spawn' (pusat petak zona), fallback tengah peta. */
function spawnTile(map: GameMap): Vec2 {
  const z = map.zones.find((zz) => zz.kind === 'spawn');
  const want: Vec2 = z
    ? { x: z.tx + Math.floor(z.tw / 2), y: z.ty + Math.floor(z.th / 2) }
    : { x: Math.floor(map.width / 2), y: Math.floor(map.height / 2) };

  if (isWalkableTile(map, want.x, want.y)) return want;

  // Jaga-jaga: cari petak walkable terdekat supaya pemain tidak lahir di dalam dinding.
  const maxR = Math.max(map.width, map.height);
  for (let r = 1; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const tx = want.x + dx;
        const ty = want.y + dy;
        if (isWalkableTile(map, tx, ty)) return { x: tx, y: ty };
      }
    }
  }
  return want;
}

/* ------------------------------------------------------------------ *
 * Boot
 * ------------------------------------------------------------------ */

const input = new Input(canvas);
createDpad(dpadContainer, input);

const camera = new Camera();

/** Diisi setelah peta termuat; dipakai resize handler agar kamera tetap valid. */
let world: GameMap | null = null;

fitCanvas();
drawStatus();

window.addEventListener('resize', () => {
  fitCanvas();
  if (world) {
    // Ukuran viewport basis tidak berubah, tapi clamp ulang itu murah dan aman.
    camera.clamp(world);
  } else {
    // Mengubah canvas.width menghapus isi canvas — gambar ulang layar status.
    drawStatus();
  }
});

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Urutan pemuatan (latensi minimal):
 * - sheet karakter mulai dimuat SEKARANG, paralel dengan peta;
 * - gambar tileset baru bisa mulai setelah peta ada (path-nya dari map.tilesets).
 *
 * Hanya kegagalan PETA yang fatal. Tileset gagal → fallback rect warna M0,
 * sprite gagal → fallback kotak 12×16 M0. Dev/eval tetap bisa jalan tanpa aset.
 */
async function boot(): Promise<void> {
  const spritePromise = PlayerSprite.load(SPRITE_IDLE_URL, SPRITE_RUN_URL).catch(
    (err: unknown): null => {
      console.error('Sprite karakter gagal dimuat:', err);
      console.warn('Fallback: pemain digambar sebagai kotak 12×16 (M0).');
      return null;
    }
  );

  // Sheet tiap bot ikut dimuat sekarang juga (paralel dengan peta & sheet pemain).
  const botSpritePromises = BOT_CONFIGS.map((cfg) =>
    PlayerSprite.load(cfg.idleUrl, cfg.runUrl).catch((err: unknown): null => {
      console.error(`Sprite bot "${cfg.id}" gagal dimuat:`, err);
      console.warn(`Fallback: ${cfg.name} digambar sebagai kotak 12×16 (M0).`);
      return null;
    })
  );

  let map: GameMap;
  try {
    map = await loadMap(MAP_URL);
  } catch (err) {
    console.error('Gagal memuat peta:', err);
    showStatus(['GAGAL MEMUAT PETA', '', ...wrapText(errText(err), 54)], ERROR_COLOR);
    // Sprite sudah punya .catch sendiri — tidak akan jadi unhandled rejection.
    return;
  }

  // loadImages TIDAK PERNAH reject: hasilnya berisi gambar yang berhasil saja.
  // Satu tekstur hilang tidak boleh menggagalkan seluruh kantor.
  const tilesetPaths = map.tilesets.map((t) => t.image).filter((p) => p !== '');
  const images = await loadImages(tilesetPaths);
  const missing = tilesetPaths.filter((p) => images[p] === undefined);
  if (missing.length > 0) {
    console.warn(
      `Tileset tidak termuat (${missing.length}/${tilesetPaths.length}): ${missing.join(', ')} — ` +
        'petak dari tileset itu memakai fallback rect warna.'
    );
  }
  // WAJIB sebelum frame pertama.
  setTileImages(images);

  const botSheets = await Promise.all(botSpritePromises);
  const botSprites = new Map<string, PlayerSprite | null>();
  for (let i = 0; i < BOT_CONFIGS.length; i++) botSprites.set(BOT_CONFIGS[i].id, botSheets[i]);

  startGame(map, await spritePromise, botSprites);
}

boot().catch((err: unknown) => {
  console.error('Gagal memulai game:', err);
  showStatus(['GAGAL MEMULAI GAME', '', ...wrapText(errText(err), 54)], ERROR_COLOR);
});

function startGame(
  map: GameMap,
  sprite: PlayerSprite | null,
  botSprites: Map<string, PlayerSprite | null>
): void {
  world = map;
  statusLines = null;

  const st = spawnTile(map);
  // Waypoint pusat petak: (tx*16+8, ty*16+12) — sama dengan Actor.setPath.
  const actor = new Actor(st.x * TILE + 8, st.y * TILE + 12);

  camera.snapTo({ x: actor.x, y: actor.y }, map); // frame pertama: tanpa smoothing

  /* ---------------- simulasi kantor + bot ---------------- */

  const office = new LocalOffice();
  office.addActor(YOU, 'Kamu'); // sebelum Bots supaya "Kamu" tampil pertama di daftar penghuni
  const bots = new Bots(map, office, BOT_CONFIGS, BOT_SPAWN_TILES);
  // Ruang Fokus sudah ramai sejak boot: masuk ke sana → riwayat KOSONG bagimu.
  bots.seedConversation(SEED_ROOM, SEED_BOTS);

  /** Waktu terakhir PEMAIN berhasil bicara (bots.lastSpokeAt hanya untuk bot). */
  let youSpokeAt = 0;

  // Peta statis: item furnitur cukup dibuat sekali, dipakai ulang tiap frame.
  // furniture_above ikut y-sort (bukan lagi lapisan datar di atas segalanya):
  // kanopi/tutup dinding memang harus menutupi aktor yang BERDIRI DI BELAKANGNYA,
  // tapi tidak boleh menutupi aktor yang sudah lewat di depannya.
  const furnitureBelow = furnitureRenderItems(map, 'furniture_below');
  const furnitureAbove = furnitureRenderItems(map, 'furniture_above');

  // Posisi gambar pemain (hasil interpolasi) — dibaca oleh playerItem.draw.
  let drawX = actor.x;
  let drawY = actor.y;

  const playerItem: RenderItem = {
    footY: actor.y,
    draw(c: CanvasRenderingContext2D, camX: number, camY: number): void {
      const px = Math.round(drawX - camX);
      const py = Math.round(drawY - camY); // kaki

      // 1) bayangan di kaki (sebelum badan)
      drawShadow(c, px, py);

      // 2) badan: sprite Adam 16×32 (anchor kaki tengah-bawah, diurus sprite)
      if (sprite) sprite.draw(c, px, py, actor.dir, actor.moving, performance.now());
      else drawRectPlayer(c, px, py);
    },
  };

  /* ---------------- item render bot (dibuat SEKALI) ---------------- */

  interface BotDraw {
    id: string;
    actor: Actor;
    sprite: PlayerSprite | null;
    /** Posisi gambar hasil interpolasi, sudah memakai trik anti-getar. */
    x: number;
    y: number;
    item: RenderItem;
  }

  const botDraws: BotDraw[] = [];
  for (const cfg of BOT_CONFIGS) {
    const a = bots.actors.get(cfg.id);
    if (!a) continue;
    const bd: BotDraw = {
      id: cfg.id,
      actor: a,
      sprite: botSprites.get(cfg.id) ?? null,
      x: a.x,
      y: a.y,
      item: {
        footY: a.y,
        draw(c: CanvasRenderingContext2D, camX: number, camY: number): void {
          const px = Math.round(bd.x - camX);
          const py = Math.round(bd.y - camY);
          drawShadow(c, px, py);
          if (bd.sprite) bd.sprite.draw(c, px, py, bd.actor.dir, bd.actor.moving, performance.now());
          else drawRectPlayer(c, px, py);
        },
      },
    };
    botDraws.push(bd);
  }

  // Daftar y-sort dibangun SEKALI: isinya objek yang sama tiap frame (hanya footY
  // yang berubah), dan drawSorted tidak memutasi array pemanggil.
  const sortItems: RenderItem[] = [
    ...furnitureBelow,
    ...furnitureAbove,
    playerItem,
    ...botDraws.map((b) => b.item),
  ];

  /* ---------------- panel UI ---------------- */

  /** Ruangan pemain SAAT INI — satu-satunya konteks yang boleh dibaca panel. */
  let room: { key: string; name: string } | null = null;

  const toView = (m: ChatMessage): ChatMsgView => ({
    id: m.id,
    authorName: m.authorName,
    body: m.body,
    t: m.t,
    mine: m.author === YOU,
  });

  /**
   * Ruangan yang isinya SEDANG ditampilkan papan. Bukan `room`: papan bisa saja
   * masih terbuka sepersekian detik setelah pemain melangkah keluar, dan menghapus
   * item harus mengenai papan yang benar-benar dilihat, bukan ruangan yang baru.
   */
  let boardRoomKey: string | null = null;

  const board = new BoardPanel(chatRoot, (itemId: number): void => {
    if (boardRoomKey !== null) office.removeBoardItem(boardRoomKey, itemId);
  });
  const note = new NotePanel(chatRoot);

  /** Buka papan sebuah ruangan sambil mencatat ruangan mana yang sedang dilihat. */
  const openBoard = (key: string, name: string): void => {
    boardRoomKey = key;
    board.open(name, office.board(key));
  };

  const chat = new ChatPanel(chatRoot, {
    onSend(body: string): void {
      // say() mengembalikan null kalau pemain tidak di ruangan → abaikan.
      // Penambahan ke panel terjadi lewat onMessage (satu jalur, tanpa duplikat).
      const m = office.say(YOU, body);
      if (m) youSpokeAt = m.t;
    },
    onPromote(messageId: number): void {
      const item = office.promote(YOU, messageId);
      // Dedup mengembalikan item lama (tanpa event papan) — tetap buka sebagai umpan balik.
      if (item && room) openBoard(room.key, room.name);
    },
    onOpenBoard(): void {
      // Papan milik RUANGAN: tidak ada ruangan, tidak ada papan.
      if (room) openBoard(room.key, room.name);
    },
    onOpenNote(): void {
      note.open();
    },
  });

  /** Papan yang sedang terbuka ikut menyegarkan diri saat isinya berubah. */
  office.onBoard((changed: string): void => {
    if (!board.isOpen() || boardRoomKey === null || changed !== boardRoomKey) return;
    const z = map.zones.find((zz) => zz.kind === 'room' && zz.key === boardRoomKey);
    board.open(z ? z.name : boardRoomKey, office.board(boardRoomKey));
  });

  /**
   * Isi panel SELALU dibangun ulang dari office.visibleMessages — main tidak
   * pernah menyimpan daftar pesannya sendiri (ATURAN INTI #2).
   */
  const rebuildChat = (occupants: string[]): void => {
    if (room === null) {
      chat.setRoom(null, []);
      chat.setMessages([]);
      return;
    }
    chat.setRoom(room, occupants);
    chat.setMessages(office.visibleMessages(YOU, room.key).map(toView));
  };

  /** Tanda tangan daftar penghuni terakhir — supaya DOM tidak dibangun ulang percuma. */
  let lastOccupants = '';

  /**
   * Penghuni saja: HANYA teks header yang diperbarui (chat.setOccupants).
   * Daftar pesan TIDAK disentuh, jadi bot yang keluar-masuk ruangan tidak lagi
   * membangun ulang riwayat dan menyeret gulir pemain ke bawah.
   * Pembangunan ulang penuh hanya terjadi saat PINDAH ruangan.
   */
  const refreshOccupants = (): void => {
    if (room === null) return;
    const names = office.occupantNames(room.key);
    const sig = names.join('');
    if (sig === lastOccupants) return;
    lastOccupants = sig;
    chat.setOccupants(names);
  };

  // Overlay nama ruangan + kehadiran di office + isi panel — semuanya di SATU titik,
  // hanya saat ruangan pemain benar-benar berubah.
  let lastRoomKey: string | null | undefined = undefined;
  const syncRoomOverlay = (): void => {
    // Petak yang DITEMPATI kaki aktor, bukan titik px mentah: saat menempel dinding
    // selatan, titik kaki masuk 1px ke baris dinding sehingga roomAt() versi px
    // bilang "di luar ruangan" padahal pemain jelas masih berdiri di dalamnya.
    const t = occupiedTile(actor.x, actor.y);
    const z = roomAtTile(map, t.x, t.y);
    const key = z ? z.key : null;
    if (key === lastRoomKey) return;
    lastRoomKey = key;
    overlay.textContent = z ? z.name : '';

    room = z ? { key: z.key, name: z.name } : null;

    // Papan milik ruangan yang baru saja ditinggalkan — tutup supaya tidak jadi
    // jendela ke ruangan lain. Catatan pribadi TIDAK ditutup (bukan milik ruangan).
    if (board.isOpen()) board.close();
    boardRoomKey = null;

    // Kehadiran dibuka SEBELUM membaca visibleMessages: interval mulai sekarang,
    // jadi percakapan yang sudah berlangsung TIDAK ikut terbaca — inti mekanik lupa.
    office.setRoom(YOU, key);

    const names = key !== null ? office.occupantNames(key) : [];
    lastOccupants = names.join('');
    rebuildChat(names);
  };
  syncRoomOverlay();

  // Pesan baru: hanya yang terjadi di ruangan pemain SAAT INI yang boleh sampai ke UI.
  // Pesan live di ruangan yang sedang kita tempati pasti disaksikan, jadi aman.
  office.onMessage((m: ChatMessage): void => {
    if (room === null || m.room !== room.key) return;
    chat.append(toView(m));
    refreshOccupants(); // murah: hanya menulis ulang teks header bila berubah
  });

  // Hook debug untuk harness eval — DEV saja, hilang total dari build produksi.
  if (import.meta.env.DEV) {
    (window as any).__kyl = { actor, camera, map, screen: { x: 0, y: 0 }, sim: office, bots };
  }

  const inputDir: Vec2 = { x: 0, y: 0 };
  let occupantTimer = 0;

  const update = (dt: number): void => {
    // Modal terbuka = dunia dijeda untuk pemain: tap dibuang dan arah dianggap nol,
    // supaya karakter tidak diam-diam berjalan (dan berpindah ruangan!) di balik
    // papan/catatan yang sedang dibaca. Escape tetap ditangani modal sendiri.
    const modalOpen = board.isOpen() || note.isOpen();

    // Ketuk-untuk-jalan: layar basis -> px dunia -> petak -> A*.
    // consumeTap() TETAP dipanggil walau modal terbuka — supaya ketukan tidak
    // mengendap dan tiba-tiba dieksekusi begitu modal ditutup.
    const tap = input.consumeTap();
    if (tap && !modalOpen) {
      const w = camera.screenToWorld(tap.sx, tap.sy);
      const goal: Vec2 = { x: Math.floor(w.x / TILE), y: Math.floor(w.y / TILE) };
      const from = occupiedTile(actor.x, actor.y);
      const path = findPath(map, from, goal);
      // null = tak tercapai (abaikan). [] = sudah di petak itu (setPath -> berhenti).
      if (path) actor.setPath(path);
    }

    if (modalOpen) {
      inputDir.x = 0;
      inputDir.y = 0;
      actor.clearPath(); // jalur yang sedang berjalan pun ikut berhenti
    } else {
      inputDir.x = input.dirX;
      inputDir.y = input.dirY;
    }
    actor.update(dt, map, inputDir);

    // Kehadiran pemain ditetapkan DULU, baru bot boleh bicara: kalau bots.update
    // jalan lebih dahulu, bot bisa mengucapkan sesuatu pada milidetik yang sama
    // dengan pemain melangkah masuk — dan pesan itu bocor ke ruangan yang secara
    // interval belum dimasuki (atau sudah ditinggalkan) oleh pemain.
    syncRoomOverlay();

    bots.update(dt);

    // Kamera mengikuti posisi LOGIKA (bukan renderPos) supaya tidak getar.
    camera.follow({ x: actor.x, y: actor.y }, map, dt);

    // Bot keluar-masuk ruangan: segarkan daftar penghuni sesekali (murah — hanya
    // menulis ulang teks header kalau daftarnya benar-benar berubah).
    occupantTimer += dt;
    if (occupantTimer >= OCCUPANT_REFRESH_S) {
      occupantTimer = 0;
      refreshOccupants();
    }
  };

  const render = (alpha: number): void => {
    // Kamera ikut diinterpolasi seperti aktor; kalau tidak, kamera "melompat"
    // per step 60Hz sementara pemain halus per frame -> pemain getar 1px.
    const cr = camera.renderPos(alpha);
    const camX = Math.round(cr.x); // offset integer untuk petak & furnitur
    const camY = Math.round(cr.y);

    const rp = actor.renderPos(alpha);
    // playerItem.draw menghitung Math.round(drawX - camX); dengan bentuk di bawah
    // itu setara Math.round(rp.x - cr.x) — SELISIH terhadap kamera float, bukan
    // selisih dua angka yang sudah dibulatkan sendiri-sendiri (sumber getar ±1px).
    drawX = camX + (rp.x - cr.x);
    drawY = camY + (rp.y - cr.y);
    playerItem.footY = rp.y; // y-sort tetap pakai posisi DUNIA

    // Bot: interpolasi + trik anti-getar yang sama persis dengan pemain.
    for (const bd of botDraws) {
      const bp = bd.actor.renderPos(alpha);
      bd.x = camX + (bp.x - cr.x);
      bd.y = camY + (bp.y - cr.y);
      bd.item.footY = bp.y;
    }

    if (import.meta.env.DEV) {
      const __kyl = (window as any).__kyl;
      __kyl.screen.x = Math.round(rp.x - cr.x);
      __kyl.screen.y = Math.round(rp.y - cr.y);
    }

    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, BASE_W, BASE_H);

    drawTileLayer(ctx, map, 'floor', camX, camY);
    drawTileLayer(ctx, map, 'walls', camX, camY);
    // furniture_below + furniture_above + pemain + bot semuanya dalam SATU pass
    // y-sort: kanopi menutupi yang di belakangnya, tidak menutupi yang di depannya.
    drawSorted(ctx, sortItems, camX, camY);

    // Indikator bicara digambar PALING AKHIR: fakta "sedang bicara" adalah
    // informasi dunia yang selalu terlihat (isinya tetap tunduk aturan saksi).
    const now = Date.now();
    if (now - youSpokeAt < SPEAK_WINDOW_MS) {
      drawSpeechBubble(ctx, Math.round(drawX - camX), Math.round(drawY - camY));
    }
    for (const bd of botDraws) {
      if (now - bots.lastSpokeAt(bd.id) < SPEAK_WINDOW_MS) {
        drawSpeechBubble(ctx, Math.round(bd.x - camX), Math.round(bd.y - camY));
      }
    }
  };

  startLoop({ update, render });
}
