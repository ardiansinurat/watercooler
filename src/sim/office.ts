// Agen O — simulasi kantor lokal: kehadiran, pesan, aturan saksi, dan papan ruangan.
//
// JANTUNG PRODUK: pesan hanya terlihat oleh SAKSI. Sebuah pesan di ruangan R pada waktu t
// terlihat bagi aktor A hanya bila A punya interval kehadiran di R yang mencakup t,
// dengan interval setengah terbuka [enter, leave) — leave null berarti masih di dalam.
// Konsekuensi yang disengaja: masuk saat percakapan berlangsung → riwayat KOSONG bagimu;
// keluar → pesan sesudahnya tidak pernah kamu lihat; yang sudah disaksikan tetap diingat.
//
// Aturan itu ditegakkan DI SINI (lapisan data), bukan di UI. Karena itu kelas ini sengaja
// tidak menyediakan jalan pintas apa pun untuk membaca seluruh pesan sebuah ruangan:
// satu-satunya cara memperoleh isi pesan adalah visibleMessages() (lolos aturan saksi),
// board() (papan = memori eksplisit tim, aturan berbeda), dan callback onMessage() yang
// hanya menyala untuk pesan yang baru saja diucapkan (live, jadi pasti disaksikan penghuni).
// totalMessages() hanya mengembalikan ANGKA dan khusus untuk uji/eval.
//
// Semua struktur di memori: tidak ada localStorage, tidak ada jaringan, tidak ada persist.
// Karena semuanya di memori dan bot mengobrol terus-menerus, dua sumber pertumbuhan
// tak terbatas ditutup di sini: (1) pesan per ruangan dibatasi MAX_ROOM_MESSAGES,
// (2) interval kehadiran yang berdempet digabung supaya tidak menumpuk jadi ribuan
// potongan (kalau tidak, visibleMessages jadi kuadratik: pesan × interval).

import { MAX_ROOM_MESSAGES } from '../config';

/** Satu ucapan di sebuah ruangan pada waktu `t` (ms epoch dari jam yang disuntikkan). */
export interface ChatMessage {
  id: number;
  room: string;
  author: string;
  authorName: string;
  body: string;
  t: number;
}

/** Satu tempelan di papan tulis ruangan (memori eksplisit tim, bebas aturan saksi). */
export interface BoardItem {
  id: number;
  room: string;
  body: string;
  byName: string;
  t: number;
}

/** Interval kehadiran setengah terbuka: [enter, leave). leave null = masih di dalam. */
interface Presence {
  enter: number;
  leave: number | null;
}

interface ActorState {
  id: string;
  name: string;
  room: string | null;
  /** roomKey -> daftar interval kehadiran (append-only, urut waktu). */
  presence: Map<string, Presence[]>;
}

/** Batas panjang isi pesan setelah di-trim. */
const MAX_BODY = 2000;

export class LocalOffice {
  /** SATU-SATUNYA sumber jam: dipakai interval kehadiran, pesan, dan papan. */
  readonly #now: () => number;

  #actors = new Map<string, ActorState>();
  /** roomKey -> pesan ruangan itu, urut pembuatan. */
  #messages = new Map<string, ChatMessage[]>();
  /** messageId -> pesan (indeks untuk promote). */
  #messageById = new Map<number, ChatMessage>();
  /** roomKey -> isi papan ruangan. */
  #board = new Map<string, BoardItem[]>();
  /** messageId -> item papan, untuk dedup promote. */
  #boardByMessage = new Map<number, BoardItem>();
  /** boardItemId -> messageId, untuk membersihkan dedup saat item dihapus. */
  #messageByBoardItem = new Map<number, number>();

  #nextMessageId = 1;
  #nextBoardId = 1;

  #messageListeners = new Set<(m: ChatMessage) => void>();
  #boardListeners = new Set<(room: string) => void>();

  /** @param now jam injectable (default Date.now) — dipakai untuk tes dengan jam palsu. */
  constructor(now: () => number = Date.now) {
    this.#now = now;
  }

  /** Daftarkan aktor. Memanggil ulang dengan id sama hanya memperbarui nama (riwayat aman). */
  addActor(id: string, name: string): void {
    const existing = this.#actors.get(id);
    if (existing) {
      existing.name = name;
      return;
    }
    this.#actors.set(id, { id, name, room: null, presence: new Map() });
  }

  /**
   * Pindahkan aktor: tutup interval lama (kalau ada), buka interval baru.
   * Idempoten — setRoom ke ruangan yang SAMA tidak menutup-buka interval.
   * room = null menutup interval (aktor keluar, tidak di ruangan mana pun).
   */
  setRoom(id: string, room: string | null): void {
    const a = this.#actors.get(id);
    if (!a) return;
    if (a.room === room) return; // idempoten: termasuk null -> null

    const t = this.#now();

    if (a.room !== null) {
      const list = a.presence.get(a.room);
      if (list && list.length > 0) {
        const open = list[list.length - 1];
        if (open.leave === null) {
          // Interval nol-panjang ([t, t) tidak mencakup apa pun) dibuang, bukan disimpan:
          // aktor yang cuma menyerempet ruangan tidak meninggalkan sampah interval.
          if (open.enter === t) list.pop();
          else open.leave = t;
        }
      }
    }

    a.room = room;

    if (room !== null) {
      let list = a.presence.get(room);
      if (!list) {
        list = [];
        a.presence.set(room, list);
      }
      const last = list.length > 0 ? list[list.length - 1] : undefined;
      if (last && last.leave === t) {
        // Keluar lalu masuk lagi ke ruangan yang SAMA pada milidetik yang sama
        // (mis. melangkah ke ambang pintu lalu balik dalam satu tick): buka lagi
        // interval terakhir, jangan tumpuk interval baru. [e, t) ∪ [t, ∞) = [e, ∞),
        // jadi visibilitas persis sama — yang hilang cuma penumpukannya.
        last.leave = null;
      } else {
        list.push({ enter: t, leave: null });
      }
    }
  }

  /** Ruangan aktor saat ini (null = tidak di ruangan / aktor tidak dikenal). */
  roomOf(id: string): string | null {
    const a = this.#actors.get(id);
    return a ? a.room : null;
  }

  /** Nama aktor yang SEDANG berada di ruangan itu, urut pendaftaran. */
  occupantNames(room: string): string[] {
    const out: string[] = [];
    for (const a of this.#actors.values()) {
      if (a.room === room) out.push(a.name);
    }
    return out;
  }

  /**
   * Ucapkan sesuatu di ruangan tempat aktor berada saat ini.
   * null bila aktor tidak dikenal, tidak sedang di ruangan, atau isi kosong setelah di-trim.
   * Isi dipotong maksimal 2000 karakter. Waktu pesan memakai jam yang sama dengan interval.
   */
  say(id: string, body: string): ChatMessage | null {
    const a = this.#actors.get(id);
    if (!a || a.room === null) return null;

    let text = body.trim();
    if (text.length === 0) return null;
    if (text.length > MAX_BODY) text = text.slice(0, MAX_BODY);

    const room = a.room;
    const msg: ChatMessage = {
      id: this.#nextMessageId++,
      room,
      author: a.id,
      authorName: a.name,
      body: text,
      t: this.#now(),
    };

    let list = this.#messages.get(room);
    if (!list) {
      list = [];
      this.#messages.set(room, list);
    }
    list.push(msg);
    this.#messageById.set(msg.id, msg);
    this.#trim(list);

    this.#emitMessage(msg);
    return { ...msg };
  }

  /**
   * Buang pesan TERTUA sebuah ruangan sampai muat MAX_ROOM_MESSAGES.
   *
   * Yang dibuang cuma pesannya (dan indeks id-nya). Papan tulis TIDAK ikut hilang:
   * BoardItem menyalin isi & penempelnya sendiri saat dipromosikan, dan peta dedup
   * (#boardByMessage / #messageByBoardItem) sengaja TIDAK dibersihkan di sini —
   * jadi item papan lama tetap terbaca dan tetap terhitung sebagai "sudah pernah
   * dipromosikan". Pesan yang sudah terbuang memang tidak bisa dipromosikan lagi:
   * promote() tidak menemukannya di #messageById dan mengembalikan null.
   */
  #trim(list: ChatMessage[]): void {
    if (list.length <= MAX_ROOM_MESSAGES) return;
    const drop = list.length - MAX_ROOM_MESSAGES;
    for (let i = 0; i < drop; i++) {
      this.#messageById.delete(list[i].id);
    }
    list.splice(0, drop);
  }

  /**
   * Pesan di `room` yang benar-benar DISAKSIKAN oleh aktor, urut waktu, tanpa duplikat.
   * Aktor boleh punya banyak interval di ruangan yang sama (keluar-masuk berkali-kali);
   * hasilnya gabungan semua interval. Aktor tanpa interval di ruangan itu → [].
   */
  visibleMessages(id: string, room: string): ChatMessage[] {
    const a = this.#actors.get(id);
    if (!a) return [];
    const intervals = a.presence.get(room);
    if (!intervals || intervals.length === 0) return [];
    const all = this.#messages.get(room);
    if (!all) return [];

    const out: ChatMessage[] = [];
    for (const m of all) {
      // satu pesan diperiksa sekali → interval bertumpuk pun tak menghasilkan duplikat
      if (LocalOffice.#covers(intervals, m.t)) out.push({ ...m });
    }
    out.sort((x, y) => x.t - y.t || x.id - y.id);
    return out;
  }

  /** KHUSUS uji/eval — jumlah pesan ruangan. Angka saja; UI TIDAK boleh memakainya. */
  totalMessages(room: string): number {
    const list = this.#messages.get(room);
    return list ? list.length : 0;
  }

  /**
   * Tempel pesan ke papan ruangan. Hanya boleh bila pesan itu TERLIHAT bagi pemromosi
   * DAN pemromosi masih berada di ruangan tempat pesan itu diucapkan.
   * Pesan yang sama dipromosikan dua kali → item lama dikembalikan (dedup by messageId).
   */
  promote(id: string, messageId: number): BoardItem | null {
    const a = this.#actors.get(id);
    if (!a || a.room === null) return null;

    const msg = this.#messageById.get(messageId);
    if (!msg) return null;
    if (msg.room !== a.room) return null; // harus masih di ruangan asal pesan

    const intervals = a.presence.get(msg.room);
    if (!intervals || !LocalOffice.#covers(intervals, msg.t)) return null; // aturan saksi

    const existing = this.#boardByMessage.get(messageId);
    if (existing) return { ...existing }; // dedup: tidak ada perubahan papan → tidak ada event

    const item: BoardItem = {
      id: this.#nextBoardId++,
      room: msg.room,
      body: msg.body,
      byName: a.name,
      t: this.#now(), // waktu penempelan (byName = penempelnya)
    };

    let list = this.#board.get(item.room);
    if (!list) {
      list = [];
      this.#board.set(item.room, list);
    }
    list.push(item);
    this.#boardByMessage.set(messageId, item);
    this.#messageByBoardItem.set(item.id, messageId);

    this.#emitBoard(item.room);
    return { ...item };
  }

  /** Isi papan ruangan — siapa pun boleh membaca (papan milik RUANGAN, bukan saksi). */
  board(room: string): BoardItem[] {
    const list = this.#board.get(room);
    if (!list) return [];
    return list.map((i) => ({ ...i }));
  }

  /** Copot item papan. false bila ruangan/itemnya tidak ada. */
  removeBoardItem(room: string, itemId: number): boolean {
    const list = this.#board.get(room);
    if (!list) return false;
    const idx = list.findIndex((i) => i.id === itemId);
    if (idx < 0) return false;

    list.splice(idx, 1);
    const msgId = this.#messageByBoardItem.get(itemId);
    if (msgId !== undefined) {
      this.#messageByBoardItem.delete(itemId);
      this.#boardByMessage.delete(msgId); // boleh dipromosikan lagi nanti
    }

    this.#emitBoard(room);
    return true;
  }

  /** Dengarkan pesan baru (hanya menyala saat say() sukses). Mengembalikan unsubscribe. */
  onMessage(cb: (m: ChatMessage) => void): () => void {
    this.#messageListeners.add(cb);
    return () => {
      this.#messageListeners.delete(cb);
    };
  }

  /** Dengarkan perubahan papan sebuah ruangan. Mengembalikan unsubscribe. */
  onBoard(cb: (room: string) => void): () => void {
    this.#boardListeners.add(cb);
    return () => {
      this.#boardListeners.delete(cb);
    };
  }

  // --- internal ---------------------------------------------------------

  /** Apakah salah satu interval mencakup t? [enter, leave) — t == leave TIDAK tercakup. */
  static #covers(intervals: readonly Presence[], t: number): boolean {
    for (const p of intervals) {
      if (t >= p.enter && (p.leave === null || t < p.leave)) return true;
    }
    return false;
  }

  /** Salinan Set dulu supaya unsubscribe di dalam callback aman; satu listener error tidak menular. */
  #emitMessage(m: ChatMessage): void {
    for (const cb of Array.from(this.#messageListeners)) {
      try {
        cb({ ...m });
      } catch (err) {
        console.error('[office] listener onMessage melempar error:', err);
      }
    }
  }

  #emitBoard(room: string): void {
    for (const cb of Array.from(this.#boardListeners)) {
      try {
        cb(room);
      } catch (err) {
        console.error('[office] listener onBoard melempar error:', err);
      }
    }
  }
}
