// Evaluasi M2 "Kantor yang Lupa" — headless. Momen penentu produk + regresi M1.
// Prasyarat: npm run dev hidup, puppeteer-core + Chrome. Hook DEV window.__kyl (+ sim, bots).
import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL = 'http://localhost:5173';
const SHOT_DIR = process.env.SHOT_DIR || '.';
const results = [];
const errors = { console: [], page: [] };

function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: String(detail) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  — ${detail}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const kyl = (page) => page.evaluate(() => {
  const k = window.__kyl;
  if (!k) return null;
  return { ax: k.actor.x, ay: k.actor.y, moving: k.actor.moving, sx: k.screen.x, sy: k.screen.y };
});
const overlayText = (page) => page.evaluate(() => (document.getElementById('room-overlay') || {}).textContent || '');
const simInfo = (page, room) => page.evaluate((r) => {
  const s = window.__kyl && window.__kyl.sim;
  if (!s) return null;
  return { total: s.totalMessages(r), visible: s.visibleMessages('you', r).length, occupants: s.occupantNames(r) };
}, room);
const panelMsgCount = (page) => page.evaluate(() => document.querySelectorAll('.chat-panel__messages .chat-msg').length);
async function tapBase(page, sx, sy) {
  const r = await page.evaluate(() => {
    const b = document.getElementById('game').getBoundingClientRect();
    return { left: b.left, top: b.top, width: b.width, height: b.height };
  });
  await page.mouse.click(r.left + (sx * r.width) / 480, r.top + (sy * r.height) / 270);
}
async function waitStill(page, timeoutMs = 12000) {
  const t0 = Date.now();
  let prev = await kyl(page);
  while (Date.now() - t0 < timeoutMs) {
    await sleep(250);
    const cur = await kyl(page);
    if (cur && prev && cur.ax === prev.ax && cur.ay === prev.ay && !cur.moving) return cur;
    prev = cur;
  }
  return prev;
}
// Tap petak dunia (wx,wy dalam px dunia) dengan kamera saat ini (pemain harus diam dulu).
async function tapWorld(page, wx, wy) {
  const cam = await page.evaluate(() => ({ x: window.__kyl.camera.rx, y: window.__kyl.camera.ry }));
  await tapBase(page, wx - cam.x, wy - cam.y);
}
async function shot(page, name) {
  writeFileSync(`${SHOT_DIR}/${name}.png`, await page.screenshot());
  console.log(`      [screenshot] ${name}.png`);
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu'] });
try {
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.console.push(m.text()); });
  page.on('pageerror', (e) => errors.page.push(String(e)));
  const respFail = [];
  page.on('response', (r) => { if (r.status() >= 400) respFail.push(`${r.status()} ${r.url()}`); });
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await sleep(2000);

  // ===== Boot & regresi dasar M1 =====
  const k0 = await kyl(page);
  check('boot: __kyl + spawn (312,268)', k0 && k0.ax === 312 && k0.ay === 268, JSON.stringify(k0));
  check('boot: overlay "Lobi"', (await overlayText(page)) === 'Lobi', await overlayText(page));
  const hasSim = await page.evaluate(() => !!(window.__kyl && window.__kyl.sim && window.__kyl.bots));
  check('boot: __kyl.sim & __kyl.bots ada', hasSim, String(hasSim));
  const botCount = await page.evaluate(() => window.__kyl.bots.actors.size);
  check('boot: 3 bot aktif', botCount === 3, `${botCount} bot`);
  check('aset: nol request gagal', respFail.filter((u) => u.includes('/assets/')).length === 0, respFail.join('|') || 'bersih');

  // ===== M4: bot seed langsung duduk berhadapan =====
  let sit = null;
  for (let i = 0; i < 16; i++) {
    sit = await page.evaluate(() => ({ alex: window.__kyl.botView('alex'), amelia: window.__kyl.botView('amelia') }));
    if (sit.alex.pose === 'sit' && sit.amelia.pose === 'sit') break;
    await sleep(400);
  }
  const sitOk = sit && sit.alex.pose === 'sit' && sit.amelia.pose === 'sit' &&
    ['left', 'right'].includes(sit.alex.sitDir) && ['left', 'right'].includes(sit.amelia.sitDir) &&
    sit.alex.sitDir !== sit.amelia.sitDir;
  check('M4: bot seed duduk (sit) saling berhadapan', sitOk, JSON.stringify(sit));

  // ===== MOMEN PENENTU =====
  // Bot alex+amelia di-seed mengobrol di fokus sejak boot. Tunggu >=2 pesan total.
  let info = null;
  for (let i = 0; i < 30; i++) { info = await simInfo(page, 'fokus'); if (info && info.total >= 2) break; await sleep(500); }
  check('seed: bot mengobrol di fokus (total >= 2)', info && info.total >= 2, JSON.stringify(info));
  check('pra-masuk: visibleMessages(you,fokus) = 0', info && info.visible === 0, `visible=${info && info.visible}`);

  // Jalan ke Ruang Fokus: interior (27..36, 3..10), rute 2 hop via (28,14) lalu (28,8).
  // preTotal = pesan yang terjadi SEBELUM kita mulai masuk — semua itu wajib tersembunyi.
  // (Pesan yang diucapkan bot SETELAH kita melewati batas ruangan sah disaksikan — bukan bocor.)
  const preTotal = (await simInfo(page, 'fokus')).total;
  await tapWorld(page, 28 * 16 + 8, 14 * 16 + 12);
  await waitStill(page);
  await tapWorld(page, 28 * 16 + 8, 8 * 16 + 12);
  await waitStill(page, 15000);
  check('masuk fokus: overlay "Ruang Fokus"', (await overlayText(page)) === 'Ruang Fokus', await overlayText(page));
  info = await simInfo(page, 'fokus');
  const panelN = await panelMsgCount(page);
  const hiddenN = info.total - info.visible;
  check('MOMEN PENENTU: semua pesan pra-masuk tersembunyi', hiddenN >= preTotal && preTotal >= 2, `hidden=${hiddenN} >= preTotal=${preTotal}`);
  check('MOMEN PENENTU: UI = lapisan data (panel == visible)', panelN === info.visible, `panel=${panelN} visible=${info.visible}`);
  await shot(page, 'm2-momen-penentu');

  // Pesan bot BERIKUTNYA muncul live (+ M4: pantau flag mengetik selama menunggu)
  let appeared = false, after = null, typingSeen = false;
  for (let i = 0; i < 30; i++) {
    await sleep(500);
    const t = await page.evaluate(() => window.__kyl.botView('alex').typing || window.__kyl.botView('amelia').typing);
    if (t) typingSeen = true;
    after = await simInfo(page, 'fokus');
    if (after.visible >= 1 && typingSeen) { appeared = true; break; }
    if (after.visible >= 1 && i > 20) { appeared = true; break; }
  }
  check('M4 bongo: bot terlihat MENGETIK sebelum baris keluar', typingSeen, `typingSeen=${typingSeen}`);
  const panelAfter = await panelMsgCount(page);
  check('live: pesan bot berikutnya muncul (visible>=1, panel>=1)', appeared && panelAfter >= 1, `visible=${after && after.visible} panel=${panelAfter}`);
  check('live: yang tersembunyi tetap tersembunyi (visible<total)', after && after.visible < after.total, JSON.stringify(after));
  await shot(page, 'm2-percakapan-live');

  // ===== LUPA SAAT KELUAR =====
  const Vbefore = after ? after.visible : -1;
  await tapWorld(page, 31 * 16 + 8, 14 * 16 + 12);  // keluar lewat pintu
  await waitStill(page);
  await tapWorld(page, 20 * 16 + 8, 15 * 16 + 12);  // ke lobi
  await waitStill(page);
  check('keluar: overlay "Lobi"', (await overlayText(page)) === 'Lobi', await overlayText(page));
  let grew = false, out = null;
  for (let i = 0; i < 24; i++) { await sleep(500); out = await simInfo(page, 'fokus'); if (out.total > after.total) { grew = true; break; } }
  check('bot terus bicara setelah kita pergi (total naik)', grew, `total ${after && after.total} -> ${out && out.total}`);
  check('LUPA: visible fokus tidak bertambah setelah keluar', out && out.visible === Vbefore, `visible tetap ${out && out.visible} (sebelum: ${Vbefore})`);

  // ===== KIRIM PESAN + PROMOTE + PAPAN =====
  const lobiBefore = await panelMsgCount(page);
  await page.evaluate(() => document.querySelector('.chat-panel__form input').focus());
  await page.keyboard.type('halo semua, papan tulis dites ya');
  await page.keyboard.press('Enter');
  await sleep(600);
  const lobiInfo = await simInfo(page, 'lobi');
  const lobiPanel = await panelMsgCount(page);
  check('kirim: pesan sendiri masuk (visible & panel bertambah)', lobiInfo.visible >= 1 && lobiPanel === lobiBefore + 1, `visible=${lobiInfo.visible} panel=${lobiBefore}->${lobiPanel}`);
  const mineText = await page.evaluate(() => {
    const items = [...document.querySelectorAll('.chat-panel__messages .chat-msg')];
    const last = items[items.length - 1];
    return last ? last.textContent : '';
  });
  check('kirim: nama "Kamu" + isi tampil', mineText.includes('Kamu') && mineText.includes('papan tulis dites'), mineText.slice(0, 80));

  const promoted = await page.evaluate(() => {
    const items = [...document.querySelectorAll('.chat-panel__messages .chat-msg')];
    const last = items[items.length - 1];
    const btn = last && last.querySelector('.chat-msg__promote');
    if (!btn) return false;
    btn.click();
    return true;
  });
  await sleep(600);
  const boardState = await page.evaluate(() => {
    const s = window.__kyl.sim;
    const items = s.board('lobi');
    const modalOpen = !!document.querySelector('.board-panel') &&
      getComputedStyle(document.querySelector('.board-panel')).display !== 'none';
    return { count: items.length, body: items[0] && items[0].body, modalOpen };
  });
  check('promote: item papan tercipta dari pesan', promoted && boardState.count === 1 && String(boardState.body).includes('papan tulis dites'), JSON.stringify(boardState));
  await shot(page, 'm2-papan');
  await page.keyboard.press('Escape');
  await sleep(300);

  // ===== CATATAN MEJA (persist reload) =====
  const noteOpened = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.chat-panel button')];
    const b = btns.find((x) => (x.textContent || '').toLowerCase().includes('catatan'));
    if (!b) return false;
    b.click();
    return true;
  });
  await sleep(400);
  const typed = await page.evaluate(() => {
    const ta = document.querySelector('.modal-card textarea, textarea');
    if (!ta) return false;
    ta.focus();
    return true;
  });
  if (typed) { await page.keyboard.type('beli kopi sebelum rapat'); }
  await sleep(800); // debounce 400ms
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.reload({ waitUntil: 'networkidle0' });
  await sleep(2000);
  const notePersist = await page.evaluate(() => {
    try { return localStorage.getItem('kyl:desknote') || ''; } catch { return ''; }
  });
  check('catatan meja: bertahan setelah reload', noteOpened && typed && notePersist.includes('beli kopi'), `"${notePersist}"`);

  // ===== WAVE PRA-M4: regresi bug yang diperbaiki (3 Agu) =====
  // (halaman baru saja di-reload; pemain di spawn, lobi)
  const zoneCount = await page.evaluate(() => window.__kyl.map.zones.length);
  check('zona interaksi M4: 13 zona (6 desk + board + coffee + 5 lama)', zoneCount === 13, `${zoneCount} zona`);

  // [P1 gutter] panel tidak lagi menutupi canvas
  const gut = await page.evaluate(() => {
    const r = document.getElementById('game').getBoundingClientRect();
    return { right: r.right, iw: window.innerWidth };
  });
  check('gutter: canvas bebas dari panel 300px', gut.right <= gut.iw - 300 + 2, `canvas.right=${gut.right} vs ${gut.iw - 300}`);

  // [P0 auto-scroll] kirim 20 pesan -> daftar scrollable & menempel bawah
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => document.querySelector('.chat-panel__form input').focus());
    await page.keyboard.type(`pesan uji nomor ${i + 1}`);
    await page.keyboard.press('Enter');
    await sleep(150);
  }
  const scr = await page.evaluate(() => {
    const b = document.querySelector('.chat-panel__body');
    return { sh: b.scrollHeight, ch: b.clientHeight, gap: b.scrollHeight - b.scrollTop - b.clientHeight };
  });
  check('auto-scroll: daftar scrollable & menempel bawah (<40px)', scr.sh > scr.ch && scr.gap < 40, JSON.stringify(scr));

  // [P1 fokus] setelah kirim chat, klik canvas memulihkan WASD
  const kb0 = await kyl(page);
  await tapBase(page, 120, 135); // klik canvas (bukan jalan jauh; tap = jalan, tapi yang diuji keyboard sesudahnya)
  await waitStill(page);
  const kb1 = await kyl(page);
  await page.keyboard.down('KeyD');
  await sleep(600);
  await page.keyboard.up('KeyD');
  const kb2 = await kyl(page);
  check('fokus pulih: WASD jalan setelah kirim chat + klik canvas', kb2.ax > kb1.ax, `x ${kb1.ax} -> ${kb2.ax} (awal ${kb0.ax})`);
  await waitStill(page);

  // [P1 modal] gerak diblokir saat modal papan terbuka; Escape menutup
  const opened = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('.chat-panel button')];
    const b = btns.find((x) => (x.textContent || '').toLowerCase().includes('papan'));
    if (!b) return false;
    b.click();
    return true;
  });
  await sleep(400);
  const modalShown = await page.evaluate(() => !!document.querySelector('.board-panel') && getComputedStyle(document.querySelector('.board-panel')).display !== 'none');
  const mv0 = await kyl(page);
  await page.keyboard.down('KeyW');
  await sleep(500);
  await page.keyboard.up('KeyW');
  const mv1 = await kyl(page);
  await page.keyboard.press('Escape');
  await sleep(300);
  const modalGone = await page.evaluate(() => { const el = document.querySelector('.board-panel'); return !el || getComputedStyle(el).display === 'none'; });
  check('modal papan: terbuka, blokir gerak, Escape menutup', opened && modalShown && mv0.ay === mv1.ay && modalGone, `open=${modalShown} dy=${mv1.ay - mv0.ay} closed=${modalGone}`);

  // [P0 dinding selatan] masuk rapat, tempel dinding selatan -> TETAP dianggap di ruangan
  await tapWorld(page, 7 * 16 + 8, 13 * 16 + 12);
  await waitStill(page);
  await tapWorld(page, 4 * 16 + 8, 10 * 16 + 12);
  await waitStill(page, 15000);
  check('nav: masuk Ruang Rapat kolom 4', (await overlayText(page)) === 'Ruang Rapat', await overlayText(page));
  await page.keyboard.down('ArrowDown');
  await sleep(1500);
  await page.keyboard.up('ArrowDown');
  const wall = await page.evaluate(() => ({ room: window.__kyl.sim.roomOf('you'), y: window.__kyl.actor.y, ov: (document.getElementById('room-overlay') || {}).textContent }));
  check('P0 dinding selatan: menempel dinding tetap DI DALAM rapat', wall.room === 'rapat' && wall.ov === 'Ruang Rapat', JSON.stringify(wall));

  // ===== M4: gelembung mengetik pemain (probe piksel) + toggle audio =====
  const bubbleRegion = () => page.evaluate(() => {
    const k = window.__kyl;
    const c = document.getElementById('game');
    const x0 = Math.max(0, k.screen.x - 6), y0 = Math.max(0, k.screen.y - 42);
    const d = c.getContext('2d').getImageData(x0, y0, 13, 10).data;
    let light = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 225 && d[i + 1] > 220 && d[i + 2] > 205) light++;
    return light;
  });
  await page.evaluate(() => document.querySelector('.chat-panel__form input').focus());
  await page.keyboard.type('sedang mengetik uji bongo', { delay: 60 });
  const lightTyping = await bubbleRegion();
  await tapBase(page, 100, 100); // blur ke canvas (tidak jalan jauh; fokus lepas)
  await sleep(2600);
  await waitStill(page);
  const lightIdle = await bubbleRegion();
  check('M4: gelembung mengetik pemain muncul & hilang', lightTyping >= 12 && lightIdle < 6, `saat mengetik=${lightTyping} px, setelah diam=${lightIdle} px`);

  const amb = await page.evaluate(() => {
    const a = window.__kyl.ambient;
    const btn = document.getElementById('audio-toggle');
    if (!a || !btn) return null;
    const e0 = a.enabled;
    btn.click();
    const e1 = a.enabled;
    btn.click();
    const e2 = a.enabled;
    let stored = '';
    try { stored = localStorage.getItem('kyl:ambient') || ''; } catch {}
    return { e0, e1, e2, stored };
  });
  check('M4: ambient ada + toggle 🔊 membalik state', amb && amb.e1 === !amb.e0 && amb.e2 === amb.e0, JSON.stringify(amb));

  // ===== REGRESI M1: getar jalan + diam =====
  // Target (28,16): sx aman dari panel; cek anti-vakum: pemain HARUS benar-benar sampai.
  await tapWorld(page, 28 * 16 + 8, 16 * 16 + 12);
  await sleep(500);
  const sx = [];
  for (let i = 0; i < 35; i++) { const kk = await kyl(page); sx.push(kk.sx); await sleep(40); }
  let negD = 0;
  for (let i = 1; i < sx.length; i++) if (sx[i] - sx[i - 1] < 0) negD++;
  const arrived = await waitStill(page, 18000);
  check('regresi: jalan mulus (nol mundur) + benar-benar sampai', negD === 0 && arrived && arrived.ax === 28 * 16 + 8, `neg=${negD} pos akhir (${arrived && arrived.ax},${arrived && arrived.ay})`);
  await waitStill(page);
  const still = [];
  for (let i = 0; i < 15; i++) { const kk = await kyl(page); still.push(`${kk.sx},${kk.sy}`); await sleep(50); }
  check('regresi: diam nol getar', new Set(still).size === 1, [...new Set(still)].join('|'));

  check('nol error console', errors.console.length === 0, errors.console.slice(0, 3).join(' | ') || 'bersih');
  check('nol pageerror', errors.page.length === 0, errors.page.slice(0, 3).join(' | ') || 'bersih');
  await page.close();
} finally {
  await browser.close();
}
const fail = results.filter((r) => !r.ok);
console.log(`\n=== HASIL: ${results.length - fail.length}/${results.length} lulus ===`);
process.exit(fail.length ? 1 : 0);
