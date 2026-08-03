// tests/office.unit.mjs — Uji unit ATURAN SAKSI LocalOffice, TANPA browser (persiapan M4 §9).
//
// Milik Agen F3 (scripts/genmap.mjs, vite.config.ts, package.json, tests/*). TIDAK mengubah
// src/sim/office.ts (milik F1) — hanya mengompilasinya apa adanya lalu mengujinya dari luar
// (black-box) lewat API publiknya, dengan jam palsu (fake clock) yang bisa diset presisi per
// langkah supaya batas [enter, leave) bisa diuji sampai ke milidetik.
//
// Alur:
//   1. Kompilasi src/sim/office.ts (+ src/types.ts, + src/config.ts kalau ada) via
//      `tsc --ignoreConfig --outDir <tmp>` ke folder sementara — os.tmpdir(), BUKAN repo.
//   2. require() hasil kompilasi (CommonJS, supaya import relatif tanpa ekstensi
//      ("../config") otomatis ter-resolve oleh Node — ESM murni menuntut ekstensi eksplisit).
//   3. Jalankan 8 kelompok uji (a)-(h) dari kontrak, cetak ringkasan, bersihkan folder temp.
//   4. exit 0 kalau semua lulus, exit 1 kalau ada yang gagal.
//
// Jalankan: npm run test:unit  (atau: node tests/office.unit.mjs)

import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

/* ------------------------------------------------------------------ *
 * 1. Kompilasi src/sim/office.ts ke folder temp (os.tmpdir()).
 * ------------------------------------------------------------------ */

function compileOffice() {
  const tscBin = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  if (!existsSync(tscBin)) {
    throw new Error(`typescript belum ter-install (${tscBin} tidak ada) — jalankan "npm install" dulu.`);
  }

  const outDir = mkdtempSync(join(tmpdir(), 'kyl-office-unit-'));

  // src/types.ts selalu ada (dasar M1). src/config.ts baru dibuat F1 belakangan — sertakan
  // kalau sudah ada saat ini; office.ts sendiri yang menentukan lewat importnya apa yang
  // benar-benar dipakai (tsc --ignoreConfig menyusul dependensi impor secara transitif juga,
  // ini hanya untuk berjaga-jaga sesuai instruksi tugas).
  const entryFiles = ['src/sim/office.ts'];
  if (existsSync(join(ROOT, 'src', 'types.ts'))) entryFiles.push('src/types.ts');
  if (existsSync(join(ROOT, 'src', 'config.ts'))) entryFiles.push('src/config.ts');

  try {
    execFileSync(
      process.execPath,
      [
        tscBin,
        '--ignoreConfig',
        '--outDir', outDir,
        '--module', 'CommonJS',
        '--target', 'ES2022',
        '--strict',
        '--skipLibCheck',
        '--esModuleInterop',
        ...entryFiles,
      ],
      { cwd: ROOT, stdio: 'pipe' }
    );
  } catch (err) {
    rmSync(outDir, { recursive: true, force: true });
    const out = (err.stdout ? err.stdout.toString() : '') + (err.stderr ? err.stderr.toString() : '');
    throw new Error(`Kompilasi src/sim/office.ts (tsc --ignoreConfig) GAGAL:\n${out || err.message}`);
  }

  const officeJs = join(outDir, 'sim', 'office.js');
  if (!existsSync(officeJs)) {
    rmSync(outDir, { recursive: true, force: true });
    throw new Error(`Kompilasi "sukses" tapi ${officeJs} tidak ditemukan — struktur output tak terduga.`);
  }

  return { outDir, officeJs };
}

/* ------------------------------------------------------------------ *
 * 2. Mini test-harness: kelompok per huruf kontrak (a)-(h).
 * ------------------------------------------------------------------ */

const groups = [];
let current = null;

function group(letter, title, fn) {
  current = { letter, title, checks: [] };
  groups.push(current);
  try {
    fn();
  } catch (err) {
    current.checks.push({ ok: false, desc: `(exception tak tertangani di kelompok ini) ${err && err.stack ? err.stack : err}` });
  }
  current = null;
}

function check(desc, ok) {
  if (!current) throw new Error('check() dipanggil di luar group() — bug di file tes ini.');
  current.checks.push({ ok: !!ok, desc });
}

/** Jam palsu: nilai `t` yang bisa diset manual per langkah (bukan berjalan sendiri). */
function makeClock(start) {
  let t = start;
  return { now: () => t, set(v) { t = v; } };
}

/* ------------------------------------------------------------------ *
 * 3. Kelompok uji (a)-(h).
 * ------------------------------------------------------------------ */

function runTests(LocalOffice) {
  group('a', 'pesan sebelum masuk tidak terlihat meski totalMessages > 0', () => {
    const clock = makeClock(0);
    const o = new LocalOffice(clock.now);
    o.addActor('bot', 'Bot');
    o.addActor('you', 'Kamu');

    clock.set(0);
    o.setRoom('bot', 'fokus');
    clock.set(0);
    const m = o.say('bot', 'sebelum kamu datang');

    check('say() sukses (bot memang di ruangan)', m !== null);
    check('totalMessages("fokus") > 0', o.totalMessages('fokus') === 1);
    check('visibleMessages("you") masih [] — belum pernah masuk fokus', o.visibleMessages('you', 'fokus').length === 0);
  });

  group('b', 'hadir di ruangan → pesan berikutnya terlihat', () => {
    const clock = makeClock(0);
    const o = new LocalOffice(clock.now);
    o.addActor('bot', 'Bot');
    o.addActor('you', 'Kamu');

    clock.set(0);
    o.setRoom('bot', 'fokus');
    clock.set(0);
    o.say('bot', 'sebelum'); // tidak disaksikan
    clock.set(10);
    o.setRoom('you', 'fokus');
    clock.set(20);
    o.say('bot', 'sesudah'); // disaksikan

    const vis = o.visibleMessages('you', 'fokus');
    check('hanya pesan SESUDAH masuk yang terlihat (panjang 1)', vis.length === 1);
    check('isi pesan yang terlihat benar ("sesudah")', vis[0] && vis[0].body === 'sesudah');
  });

  group('c', 'keluar-masuk: dua interval tergabung, urut waktu, tanpa duplikat', () => {
    const clock = makeClock(0);
    const o = new LocalOffice(clock.now);
    o.addActor('bot', 'Bot');
    o.addActor('you', 'Kamu');

    clock.set(0);
    o.setRoom('bot', 'fokus');
    clock.set(10);
    o.setRoom('you', 'fokus'); // interval 1: [10, ..)
    clock.set(20);
    o.say('bot', 'pesan-1'); // disaksikan (interval 1)
    clock.set(30);
    o.setRoom('you', null); // keluar → interval 1 = [10,30)
    clock.set(40);
    o.say('bot', 'pesan-2'); // saat kamu di luar → TIDAK disaksikan
    clock.set(50);
    o.setRoom('you', 'fokus'); // interval 2: [50, ..)
    clock.set(60);
    o.say('bot', 'pesan-3'); // disaksikan (interval 2)

    const vis = o.visibleMessages('you', 'fokus');
    check('panjang tepat 2 (pesan-2 di masa keluar TIDAK ikut)', vis.length === 2);
    check(
      'urut waktu naik (pesan-1 lalu pesan-3), bukan urut acak',
      vis.length === 2 && vis[0].body === 'pesan-1' && vis[1].body === 'pesan-3'
    );
    const ids = vis.map((m) => m.id);
    check('tanpa id duplikat', new Set(ids).size === ids.length);
    const vis2 = o.visibleMessages('you', 'fokus');
    check('panggilan ulang stabil (bukan makin bertambah)', vis2.length === vis.length);
  });

  group('d', 'batas eksak: t == enter TERLIHAT, t == leave TIDAK', () => {
    const clock = makeClock(0);
    const o = new LocalOffice(clock.now);
    o.addActor('bot', 'Bot');
    o.addActor('you', 'Kamu');

    clock.set(100);
    o.setRoom('bot', 'rapat');
    clock.set(100);
    o.setRoom('you', 'rapat'); // enter = 100
    clock.set(100);
    o.say('bot', 'tepat-di-enter'); // t == enter
    clock.set(150);
    o.setRoom('you', null); // leave = 150
    clock.set(150);
    o.say('bot', 'tepat-di-leave'); // t == leave

    const bodies = o.visibleMessages('you', 'rapat').map((m) => m.body);
    check('t == enter: TERLIHAT ([enter, leave) inklusif di enter)', bodies.includes('tepat-di-enter'));
    check('t == leave: TIDAK terlihat (eksklusif di leave)', !bodies.includes('tepat-di-leave'));
  });

  group('e', 'say(): null bila di luar ruangan / aktor tak dikenal / isi kosong', () => {
    const clock = makeClock(0);
    const o = new LocalOffice(clock.now);
    o.addActor('you', 'Kamu');

    check('null: aktor terdaftar tapi belum pernah masuk ruangan', o.say('you', 'halo') === null);

    clock.set(0);
    o.setRoom('you', 'lobi');
    clock.set(10);
    o.setRoom('you', null); // keluar lagi

    check('null: aktor SUDAH KELUAR ruangan', o.say('you', 'halo lagi') === null);
    check('null: id aktor tidak terdaftar sama sekali', o.say('hantu-tak-dikenal', 'boo') === null);

    clock.set(20);
    o.setRoom('you', 'lobi');
    check('null: isi kosong setelah trim (spasi saja)', o.say('you', '   ') === null);
    check('null: isi string kosong', o.say('you', '') === null);
    check('totalMessages tidak berubah oleh percobaan say() yang gagal', o.totalMessages('lobi') === 0);
  });

  group('f', 'promote(): tak-terlihat/luar-ruangan → null, sah → item, dedup, remove → item baru', () => {
    const clock = makeClock(0);
    const o = new LocalOffice(clock.now);
    o.addActor('bot', 'Bot');
    o.addActor('you', 'Kamu');

    clock.set(200);
    o.setRoom('bot', 'promo');
    clock.set(200);
    const msgA = o.say('bot', 'sebelum kamu datang');
    clock.set(210);
    o.setRoom('you', 'promo'); // kamu masuk SETELAH pesan A diucapkan

    check(
      'null: pesan TAK TERLIHAT olehmu (belum masuk saat diucapkan)',
      msgA !== null && o.promote('you', msgA.id) === null
    );

    clock.set(220);
    const msgB = o.say('bot', 'terlihat olehmu'); // diucapkan saat kamu hadir
    clock.set(225);
    const item1 = msgB && o.promote('you', msgB.id);
    check('sah: promote() mengembalikan BoardItem', !!item1);
    check(
      'isi BoardItem benar (body/room/byName)',
      !!item1 && item1.body === 'terlihat olehmu' && item1.room === 'promo' && item1.byName === 'Kamu'
    );

    clock.set(226);
    const item2 = msgB && o.promote('you', msgB.id);
    check('dedup: promote pesan yang sama dua kali → item LAMA (id sama)', !!item2 && !!item1 && item2.id === item1.id);
    check('papan tidak bertambah akibat dedup', o.board('promo').length === 1);

    clock.set(230);
    o.setRoom('you', null); // keluar total dari ruangan mana pun
    check('null: aktor sedang di luar ruangan mana pun', !!msgB && o.promote('you', msgB.id) === null);

    clock.set(240);
    o.setRoom('you', 'lain'); // pindah ke ruangan LAIN (bukan tempat pesan diucapkan)
    check('null: aktor ada di ruangan BERBEDA dari tempat pesan diucapkan', !!msgB && o.promote('you', msgB.id) === null);

    clock.set(250);
    o.setRoom('you', 'promo'); // kembali; interval LAMA yang menyaksikan msgB tetap berlaku
    const removed = o.removeBoardItem('promo', item1.id);
    check('removeBoardItem() sukses menghapus item lama', removed === true);
    check('papan kosong setelah remove', o.board('promo').length === 0);

    clock.set(255);
    const item3 = msgB && o.promote('you', msgB.id);
    check(
      'setelah remove: promote pesan sama lagi → item BARU (id BEDA, bukan dedup lama)',
      !!item3 && !!item1 && item3.id !== item1.id
    );
    check('isi item baru tetap benar', !!item3 && item3.body === 'terlihat olehmu');

    check('null: messageId tidak dikenal', o.promote('you', 999999) === null);
    check(
      'removeBoardItem() false: item/ruangan tidak ada',
      o.removeBoardItem('promo', 999999) === false && o.removeBoardItem('ruangan-asing', 1) === false
    );
  });

  group('g', 'listener: onMessage/onBoard terpanggil, unsubscribe, throw tidak menghentikan yang lain', () => {
    const clock = makeClock(0);
    const o = new LocalOffice(clock.now);
    o.addActor('bot', 'Bot');
    clock.set(0);
    o.setRoom('bot', 'lobi');

    // --- onMessage: terpanggil dengan payload yang benar ---
    const calls = [];
    const unsubA = o.onMessage((m) => calls.push(['A', m.body]));
    clock.set(1);
    o.say('bot', 'satu');
    check('onMessage terpanggil dengan pesan yang benar', calls.length === 1 && calls[0][1] === 'satu');

    // --- listener yang throw TIDAK menghentikan listener lain (sebelum & sesudahnya) ---
    const origConsoleError = console.error;
    console.error = () => {}; // office.ts sengaja menelan+log error listener; bungkam log selama tes ini
    const unsubThrow = o.onMessage(() => {
      throw new Error('sengaja meledak untuk tes ketahanan listener');
    });
    const unsubB = o.onMessage((m) => calls.push(['B', m.body]));
    clock.set(2);
    o.say('bot', 'dua');
    console.error = origConsoleError;

    check('listener SEBELUM yang error tetap terpanggil', calls.some((c) => c[0] === 'A' && c[1] === 'dua'));
    check('listener SESUDAH yang error tetap terpanggil (error tidak menghentikan rantai)', calls.some((c) => c[0] === 'B' && c[1] === 'dua'));

    // --- unsubscribe: berhenti menerima setelahnya ---
    unsubA();
    unsubThrow();
    unsubB();
    const before = calls.length;
    clock.set(3);
    o.say('bot', 'tiga');
    check('setelah unsubscribe semua onMessage: tidak ada yang terpanggil lagi', calls.length === before);

    // --- onBoard: terpanggil + unsubscribe (dedup promote tidak boleh memicu event ganda) ---
    const boardCalls = [];
    const unsubBoard = o.onBoard((room) => boardCalls.push(room));
    clock.set(4);
    const m4 = o.say('bot', 'empat');
    clock.set(5);
    o.promote('bot', m4.id);
    check('onBoard terpanggil dengan nama ruangan yang benar', boardCalls.length === 1 && boardCalls[0] === 'lobi');

    clock.set(6);
    o.promote('bot', m4.id); // dedup — TIDAK boleh memicu onBoard lagi
    check('dedup promote tidak memicu onBoard tambahan', boardCalls.length === 1);

    unsubBoard();
    clock.set(7);
    const m7 = o.say('bot', 'tujuh');
    clock.set(8);
    o.promote('bot', m7.id); // promote baru & sah, tapi listener sudah unsubscribe
    check('setelah unsubscribe onBoard: tidak terpanggil lagi', boardCalls.length === 1);
  });

  group('h', 'setRoom(): idempoten untuk ruangan sama, termasuk null → null', () => {
    const clock = makeClock(0);
    const o = new LocalOffice(clock.now);
    o.addActor('you', 'Kamu');
    o.addActor('bot', 'Bot');

    clock.set(0);
    o.setRoom('bot', 'r1');
    clock.set(0);
    o.setRoom('you', 'r1'); // enter = 0
    clock.set(0);
    const early = o.say('bot', 'pesan-awal'); // t == enter, batas persis

    clock.set(100);
    o.setRoom('you', 'r1'); // panggilan idempoten #1 (ruangan SAMA)
    clock.set(200);
    o.setRoom('you', 'r1'); // panggilan idempoten #2
    check('roomOf() tidak berubah setelah setRoom() idempoten berulang', o.roomOf('you') === 'r1');

    clock.set(300);
    const late = o.say('bot', 'pesan-akhir');
    const bodies = o.visibleMessages('you', 'r1').map((m) => m.body);
    check(
      'interval TIDAK tertutup-buka oleh panggilan idempoten: pesan sebelum & sesudahnya tetap terlihat',
      !!early && !!late && bodies.includes('pesan-awal') && bodies.includes('pesan-akhir')
    );

    // Idempoten juga berlaku untuk null -> null.
    clock.set(400);
    o.setRoom('you', null); // keluar sungguhan
    check('keluar sungguhan: roomOf() jadi null', o.roomOf('you') === null);
    clock.set(500);
    o.setRoom('you', null); // idempoten: null -> null
    clock.set(600);
    o.setRoom('you', null); // idempoten lagi
    check('roomOf() tetap null setelah setRoom(null) berulang', o.roomOf('you') === null);
    check('say() tetap null (masih dianggap di luar ruangan)', o.say('you', 'halo') === null);
  });
}

/* ------------------------------------------------------------------ *
 * 4. Jalankan: kompilasi → import → uji → ringkasan → bersih-bersih → exit.
 * ------------------------------------------------------------------ */

let compiled = null;
let exitCode = 1;

try {
  compiled = compileOffice();
  console.log(`[office.unit] Kompilasi OK -> ${compiled.officeJs}`);

  const require = createRequire(import.meta.url);
  const mod = require(compiled.officeJs);
  const LocalOffice = mod.LocalOffice;
  if (typeof LocalOffice !== 'function') {
    throw new Error('Hasil kompilasi tidak mengekspor kelas LocalOffice — periksa src/sim/office.ts.');
  }

  runTests(LocalOffice);

  let totalOk = 0;
  let totalChecks = 0;
  console.log('');
  for (const g of groups) {
    const ok = g.checks.filter((c) => c.ok).length;
    const total = g.checks.length;
    totalOk += ok;
    totalChecks += total;
    const status = ok === total ? 'LULUS' : 'GAGAL';
    console.log(`(${g.letter}) [${status} ${ok}/${total}] ${g.title}`);
    for (const c of g.checks) {
      if (!c.ok) console.log(`      GAGAL: ${c.desc}`);
    }
  }
  console.log('');
  console.log(`=== HASIL: ${totalOk}/${totalChecks} pemeriksaan lulus, ${groups.length} kelompok (a)-(h) ===`);
  exitCode = totalOk === totalChecks ? 0 : 1;
} catch (err) {
  console.error('[office.unit] GAGAL TOTAL:', err && err.stack ? err.stack : err);
  exitCode = 1;
} finally {
  if (compiled) {
    rmSync(compiled.outDir, { recursive: true, force: true });
    console.log(`[office.unit] folder temp dibersihkan: ${compiled.outDir}`);
  }
}

process.exit(exitCode);
