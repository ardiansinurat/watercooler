# M2 CONTRACT — Lapisan chat lokal + mekanik lupa + bot (tanpa server)

> Addendum docs/M0-CONTRACT.md + docs/M1-CONTRACT.md. Aturan lama berlaku kecuali diubah.
> Rujukan produk: rencana teknis §8 M2. **Definisi selesai / momen penentu:**
> "kamu bisa berjalan ke ruangan tempat bot sedang mengobrol dan layarmu tetap kosong."
> Semuanya lokal di browser — TANPA WebSocket, TANPA penyimpanan pesan lintas reload.
> Peta & geometri TIDAK berubah sama sekali (office.tmj tidak disentuh).

## Kepemilikan file M2

| Tugas | Pemilik | File |
|---|---|---|
| Sim kantor | Agen O | src/sim/office.ts |
| Bot | Agen B | src/sim/bots.ts, public/assets/char/{Alex,Amelia,Bob}_{idle_anim,run}_16x16.png (copy) |
| UI chat | Agen C | src/ui/chat.ts, src/ui/board.ts, src/ui/note.ts, src/ui/panels.css |
| Integrasi | Agen X3 | src/main.ts, index.html (container panel), src/style.css (minor) |

Aturan import M2: modul sim/* boleh import types, world/*, sim/*. ui/* boleh import types saja
(UI murni DOM; data masuk lewat parameter). main.ts boleh semua. ui TIDAK meng-import sim.

## ATURAN INTI (dari dokumen produk — ditegakkan di sim, bukan di UI)

1. **Pesan hanya terlihat oleh saksi.** Pesan pada waktu `t` di ruangan R terlihat bagi aktor A
   hanya bila A punya interval kehadiran di R yang mencakup `t` (interval [masuk, keluar); keluar
   null = masih di dalam). Masuk ruangan saat percakapan berlangsung → riwayat KOSONG bagimu.
   Keluar → pesan setelahnya tidak pernah kamu lihat, tapi yang sudah kamu saksikan tetap kamu "ingat".
2. **UI tidak boleh menerima data yang tidak boleh tampil.** setMessages/append hanya diberi pesan
   yang sudah lolos aturan saksi. UI tidak pernah memegang daftar pesan lengkap. (Latihan untuk
   aturan keamanan M3: visibilitas ditegakkan di lapisan data.)
3. **Tidak ada hitungan pesan tersembunyi** yang bocor ke UI.
4. Papan tulis milik RUANGAN: bisa dibaca siapa pun yang SEDANG berada di ruangan itu, tidak kena
   aturan saksi (papan = memori eksplisit tim). Promote hanya boleh untuk pesan yang terlihat olehmu
   dan kamu masih di ruangan tempat pesan itu diucapkan.

## src/sim/office.ts (Agen O)

```ts
export interface ChatMessage { id: number; room: string; author: string; authorName: string; body: string; t: number; }
export interface BoardItem  { id: number; room: string; body: string; byName: string; t: number; }

export class LocalOffice {
  constructor(now?: () => number);                 // default Date.now; injectable utk tes
  addActor(id: string, name: string): void;
  setRoom(id: string, room: string | null): void;  // tutup interval lama (kalau ada), buka baru; idempoten bila sama
  roomOf(id: string): string | null;
  occupantNames(room: string): string[];
  say(id: string, body: string): ChatMessage | null;   // null kalau aktor tidak sedang di ruangan; body di-trim, maks 2000
  visibleMessages(id: string, room: string): ChatMessage[];  // aturan saksi, urut waktu
  totalMessages(room: string): number;                 // KHUSUS uji/eval — TIDAK boleh dipakai UI
  promote(id: string, messageId: number): BoardItem | null;  // aturan #4; dedup: pesan sama dua kali → item lama dikembalikan
  board(room: string): BoardItem[];
  removeBoardItem(room: string, itemId: number): boolean;
  onMessage(cb: (m: ChatMessage) => void): () => void;   // fire saat say() sukses; return unsubscribe
  onBoard(cb: (room: string) => void): () => void;
}
```
Interval kehadiran: array per (aktor, ruangan): {enter: number, leave: number | null}. setRoom(X, sama)
tidak menutup-buka interval. Semua struktur di memori; tidak ada localStorage di sim.

## src/sim/bots.ts (Agen B)

```ts
export interface BotConfig { id: string; name: string; idleUrl: string; runUrl: string; }
export class Bots {
  constructor(map: GameMap, office: LocalOffice, configs: BotConfig[], spawnTiles: Vec2[]);
  readonly actors: ReadonlyMap<string, Actor>;      // id -> Actor (reuse world/actor)
  update(dt: number): void;
  lastSpokeAt(id: string): number;                  // ms epoch; 0 kalau belum pernah
  seedConversation(roomKey: string, botIds: [string, string]): void;
  // pindahkan kedua bot LANGSUNG (teleport posisi + setRoom) ke ruangan itu dan mulai
  // percakapan aktif sejak dipanggil — dipakai main utk momen penentu & eval.
}
```
- Gerak: pilih ruangan tujuan (bobot: ruangan berisi bot lain lebih menarik), findPath, Actor.setPath,
  jalan. Diam 20–60 dtk di ruangan, lalu pindah. Saat berpindah petak, cek roomAt → office.setRoom.
- Percakapan: kalau ≥2 bot satu ruangan, mereka bergiliran `office.say` tiap 3–8 dtk dengan naskah
  kantor berbahasa Indonesia santai (siapkan ≥40 baris variatif per tema ruangan: rapat = status
  proyek/deadline, fokus = kerjaan teknis, pantry = kopi/makan siang/basa-basi, lobi = sapaan).
  Naskah berpasangan wajar (tanya→jawab→timpal), bukan baris acak lepas.
- Determinisme tidak wajib; Math.random boleh.

## src/ui/*.ts (Agen C) — DOM murni, tanpa canvas, import types saja

```ts
// chat.ts
export interface ChatMsgView { id: number; authorName: string; body: string; t: number; mine: boolean; }
export interface ChatCallbacks { onSend(body: string): void; onPromote(messageId: number): void;
                                 onOpenBoard(): void; onOpenNote(): void; }
export class ChatPanel {
  constructor(container: HTMLElement, cb: ChatCallbacks);
  setRoom(room: { key: string; name: string } | null, occupantNames: string[]): void;
  setMessages(msgs: ChatMsgView[]): void;   // ganti seluruh isi (saat pindah ruangan)
  append(msg: ChatMsgView): void;
  focusInput(): void;
}
// board.ts
export class BoardPanel {
  constructor(container: HTMLElement, onRemove: (itemId: number) => void);
  open(roomName: string, items: { id: number; body: string; byName: string }[]): void;
  close(): void;  isOpen(): boolean;
}
// note.ts — catatan meja pribadi, persist localStorage key 'kyl:desknote'
export class NotePanel {
  constructor(container: HTMLElement);
  open(): void; close(): void; isOpen(): boolean;   // textarea autosave (debounce) ke localStorage
}
```
Perilaku ChatPanel:
- Di luar ruangan: header "Bukan di ruangan — masuk ruangan untuk mengobrol", input nonaktif,
  daftar pesan kosong. (Lobi ADALAH ruangan — chat aktif di sana.)
- Pesan: nama tebal + isi; milikku rata kanan/beda warna. Auto-scroll ke bawah. Escape HTML (textContent).
- Tiap pesan punya aksi hover/tap "→ papan" → cb.onPromote(id).
- Tombol kecil di header: "Papan" (onOpenBoard) & "Catatan" (onOpenNote).
- Enter kirim; input TIDAK menangkap WASD saat tidak fokus (core/input sudah mengabaikan
  keydown di INPUT/TEXTAREA — jangan tambah handler keyboard global sendiri).
- panels.css: desktop = panel kanan lebar 300px, tinggi penuh, latar gelap semi-transparan (#1a1721ee),
  font sistem; ponsel (max-width 700px / pointer coarse) = lembar bawah tinggi 40% yang bisa
  ditutup/buka lewat tombol di header panel. Board & Note = kartu modal di tengah, tutup dengan × / Escape.
  Panel JANGAN menutupi dpad (dpad kiri-bawah). z-index di atas canvas. pointer-events hanya pada panel.

## src/main.ts (Agen X3)

- Buat LocalOffice + addActor('you','Kamu') + 4 bot (Alex, Amelia, Bob + Adam kedua? TIDAK —
  pemain memakai Adam; bot: Alex, Amelia, Bob). Bots spawn di petak walkable berbeda.
- Boot: `bots.seedConversation('fokus', ['alex','amelia'])` — supaya momen penentu langsung bisa
  dialami: berjalan ke Ruang Fokus yang sedang ramai → panel kosong.
- Tiap update: bots.update(dt); sinkron ruangan pemain → office.setRoom('you', roomKey|null)
  HANYA saat berubah (sudah ada lastRoomKey utk overlay — pakai titik yang sama).
- Saat ruangan pemain berubah: chat.setRoom(zona, office.occupantNames) + chat.setMessages(
  office.visibleMessages('you', key) → map ke ChatMsgView). Saat null: chat.setRoom(null, []).
- office.onMessage(m): kalau m.room === ruangan pemain SAAT INI dan office pemain hadir (pesan baru
  pasti disaksikan karena live) → chat.append; juga perbarui occupantNames saat ada aktor pindah
  (cek di titik setRoom bot? cukup refresh occupants tiap kali pesan masuk + saat pindah ruangan).
- Callbacks: onSend → office.say('you', body) (kalau null → abaikan); onPromote → office.promote →
  kalau sukses buka BoardPanel ruangan itu (feedback visual); onOpenBoard → BoardPanel.open(
  office.board(ruangan sekarang)); onOpenNote → NotePanel.open().
- Render bot: bot Actor ikut daftar y-sort (RenderItem per bot, sprite masing-masing, bayangan sama
  seperti pemain, renderPos(alpha) juga). Interpolasi bot pakai prev/x sama seperti pemain.
- Indikator bicara: aktor (bot/pemain) yang say() < 3 dtk lalu → gambar gelembung kecil 8×6 px
  putih dengan 3 titik di atas kepala (canvas, offset -34). Terlihat siapa pun (fakta "sedang bicara"
  memang terlihat di kantor nyata; ISINYA tidak).
- index.html: tambah <div id="chat-root"></div> di #ui (container semua panel).
- __kyl DEV ditambah: `sim: office, bots` (harness eval bergantung ini).
- npm run build exit 0.

## Definisi selesai M2 (dieval otomatis + dirasakan manual)

1. **Momen penentu:** bot mengobrol di Ruang Fokus sejak boot; pemain berjalan masuk →
   panel chat KOSONG (visibleMessages 0) padahal totalMessages(fokus) > 0; pesan bot BERIKUTNYA
   muncul live. Keluar ruangan → pesan bot selanjutnya tidak pernah muncul; yang sudah disaksikan tetap.
2. Kirim pesan sendiri, promote ke papan, papan terbaca ulang saat kembali ke ruangan.
3. Catatan meja bertahan setelah reload (localStorage).
4. Seluruh regresi M1 lulus (gerak, tabrakan, A*, y-sort, anti-getar, dpad, skala).
5. Nol error console; build exit 0.
