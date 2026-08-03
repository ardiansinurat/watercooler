// scripts/tilecatalog.mjs — Katalog tile "Kantor yang Lupa" (M1, Agen T)
//
// Sumber: LimeZu "Modern Interiors" FREE v2.2, ukuran 16x16.
//   public/assets/Room_Builder_free_16x16.png   272 x 368  -> 17 kolom x 23 baris = 391 tile
//   public/assets/Interiors_free_16x16.png      256 x 1424 -> 16 kolom x 89 baris = 1424 tile
//
// SEMUA angka di file ini adalah INDEKS TILE LOKAL (0-based, per tileset, BUKAN gid).
//   indeks = baris * kolom + kolom_ke
//   gid    = firstgid_tileset + indeks
// Balik ke koordinat sumber:
//   sx = (indeks % columns) * 16 ; sy = Math.floor(indeks / columns) * 16
//
// Bentuk objek furnitur (dipakai konsisten oleh scripts/genmap.mjs):
//   { w, h, rows, above, below }
//     w, h  : ukuran objek dalam petak (lebar, tinggi)
//     rows  : array[h] berisi array[w] indeks tile, urut ATAS -> BAWAH, KIRI -> KANAN
//     below : baris PALING BAWAH (= baris kaki/collision) -> layer furniture_below
//     above : baris-baris di atasnya, digabung urut atas->bawah (panjang w*(h-1))
//             -> layer furniture_above (digambar menutupi aktor)
//   Untuk objek h = 1: above = [] (kosong), below = rows[0].
//
// Jalankan langsung untuk menulis public/assets/tilecatalog.json:
//   node scripts/tilecatalog.mjs

/** Bantu bangun objek furnitur dari daftar baris tile (atas -> bawah). */
function obj(rows, name) {
  const h = rows.length;
  const w = rows[0].length;
  for (const r of rows) {
    if (r.length !== w) throw new Error(`tilecatalog: "${name}" punya baris dengan lebar berbeda`);
  }
  const above = [];
  for (let y = 0; y < h - 1; y++) above.push(...rows[y]);
  return { name, w, h, rows, above, below: rows[h - 1].slice() };
}

// ---------------------------------------------------------------------------
// ROOM_BUILDER — lantai & dinding
// ---------------------------------------------------------------------------
// Tata letak lembar (hasil pemeriksaan visual + hitung dimensi):
//   baris  0..3   kol 5..16 : "room border / ceiling" (putih polos) — kol 14..16 = blok masif
//   baris  5..20  kol 0..9  : DINDING (8 tema wallpaper, tiap tema 2 baris)
//        kol 0,1,2 = kiri/tengah/kanan, baris ATAS  (ada pita putih langit-langit di puncaknya)
//        kol 3     = dinding selebar 1 petak (bertepi kiri DAN kanan)
//        kol 4,5,6 = kiri/tengah/kanan, badan POLOS (tanpa pita putih, tanpa lis lantai)
//        kol 7,8,9 = sama seperti 0,1,2 tapi TANPA garis batas atas (dinding menyambung ke atas)
//        baris bawah tema (kol 0..3 & 7..9) = separuh bawah dinding + lis lantai (baseboard)
//   baris  5..14  kol 11..13 : LANTAI (blok 3x2 per motif)
//   baris  5..12  kol 14..16 : LANTAI karpet/beton abu-abu
// Tema dinding yang dipakai: KAYU TERANG (baris 11 = atas, baris 12 = bawah).

export const ROOM_BUILDER = {
  image: 'Room_Builder_free_16x16.png',
  imageWidth: 272,
  imageHeight: 368,
  columns: 17,
  rows: 23,
  tilecount: 391,

  // --- LANTAI -------------------------------------------------------------
  // Lantai kayu (parket herringbone) — SATU-SATUNYA lantai kayu di free pack.
  // 6 varian, blok 3x2 di (baris 13..14, kolom 11..13).
  floorWood: [232, 233, 234, 249, 250, 251],
  // Bila ingin motif parket menyambung sempurna, pakai pola 3x2 ini:
  //   tile = floorWoodPattern[ty % 2][tx % 3]
  floorWoodPattern: [
    [232, 233, 234],
    [249, 250, 251],
  ],

  // Lantai pembeda untuk PANTRY — ubin toska/mint (baris 9..10, kolom 11..13).
  floorAlt: [164, 165, 166, 181, 182, 183],
  floorAltPattern: [
    [164, 165, 166],
    [181, 182, 183],
  ],

  // Lantai batu/abu terang — cocok untuk LOBI (baris 11..12, kolom 11..13).
  floorStone: [198, 199, 200, 215, 216, 217],
  floorStonePattern: [
    [198, 199, 200],
    [215, 216, 217],
  ],

  // Karpet/beton abu-abu (baris 5..12, kolom 14..16) — cadangan variasi.
  floorCarpet: [
    99, 100, 101, 116, 117, 118, 133, 134, 135, 150, 151, 152,
    167, 168, 169, 184, 185, 186, 201, 202, 203, 218, 219, 220,
  ],

  // --- DINDING (nama sesuai kontrak M1) ------------------------------------
  // Muka dinding horizontal yang tampak dari selatan: separuh BAWAH dinding kayu,
  // sudah ada lis lantai (baseboard) di tepi bawahnya.
  wallFaceH: 205,
  // Tutup/atas dinding: separuh ATAS (pita putih langit-langit + kayu).
  // Pasangkan di atas wallFaceH (baris ty-1) — boleh lewat furniture_above.
  // Untuk dinding setebal 1 petak, tile ini SENDIRIAN juga sudah enak dilihat.
  wallTop: 188,
  // Sisi vertikal: badan kayu polos dengan garis tepi gelap di kiri / di kanan.
  wallVertL: 191,
  wallVertR: 193,
  // Sudut (memakai varian bertepi yang sesuai).
  cornerTL: 187,
  cornerTR: 189,
  cornerBL: 204,
  cornerBR: 206,

  // Set dinding lengkap (kayu terang) — pakai ini kalau butuh kontrol penuh.
  wall: {
    // baris ATAS: pita putih langit-langit + kayu, ADA garis batas atas
    capL: 187, capM: 188, capR: 189,
    // baris ATAS tanpa garis batas atas (dinding menyambung ke atas)
    contCapL: 194, contCapM: 195, contCapR: 196,
    // badan POLOS 1 petak (tanpa pita putih, tanpa lis lantai) — untuk kolom vertikal
    bodyL: 191, bodyM: 192, bodyR: 193,
    // baris BAWAH: kayu + lis lantai
    baseL: 204, baseM: 205, baseR: 206,
    // dinding selebar 1 petak (bertepi kiri DAN kanan)
    narrowCap: 190, narrowBase: 207,
  },

  // Langit-langit putih masif (blok "room border / ceiling", kolom 14..16).
  // Berguna sebagai furniture_above di atas dinding sisi selatan.
  ceiling: {
    topL: 48, topM: 49, topR: 50, // baris 2 — ada garis batas atas
    midL: 65, midM: 66, midR: 67, // baris 3 — badan, boleh diulang ke bawah
    colCap: 15, // kolom langit-langit selebar 1 petak, ujung atas
    colBody: 32, // kolom langit-langit selebar 1 petak, badan
  },
};

// ---------------------------------------------------------------------------
// INTERIORS — furnitur
// ---------------------------------------------------------------------------
// Catatan kejujuran soal isi free pack (lihat juga README balasan Agen T):
//   - PAPAN TULIS: ADA. Papan tulis hitam berbingkai kayu + kapur & penghapus
//     (baris 40..41, kolom 13..14). Ada juga papan hijau di kolom 10..11 tapi
//     menempel pada meja guru, jadi tidak dipakai.
//   - MESIN KOPI: ADA. Mesin kopi kecil bercangkir (baris 8..9, kolom 3).
//   - Tidak ada meja kantor modern / kursi roda / komputer di free pack;
//     "desk" memakai MEJA GURU berlaci dengan buku terbuka, dan "deskSmall"
//     memakai MEJA SEKOLAH kayu berisi alat tulis. Keduanya membaca sebagai
//     meja kerja pada resolusi 16x16.

export const INTERIORS = {
  image: 'Interiors_free_16x16.png',
  imageWidth: 256,
  imageHeight: 1424,
  columns: 16,
  rows: 89,
  tilecount: 1424,

  // Meja kerja 2x1 — meja guru berlaci + buku terbuka (baris 36..37, kolom 5..6).
  desk: obj([[581, 582], [597, 598]], 'desk'),

  // Meja sekolah 1x1 dengan alat tulis (baris 36..37, kolom 1..4).
  // Empat varian yang bisa dirangkai jadi deretan meja; lebarnya PAS 16 px per petak.
  deskSmall: [
    obj([[577], [593]], 'deskSmall0'), // palet cat + kuas
    obj([[578], [594]], 'deskSmall1'), // meja polos
    obj([[579], [595]], 'deskSmall2'), // kertas + pensil merah
    obj([[580], [596]], 'deskSmall3'), // pensil + buku biru
  ],
  // Deretan 4 meja sekolah sebagai satu objek 4x2 (untuk meja panjang 4x1).
  deskRow4: obj([[577, 578, 579, 580], [593, 594, 595, 596]], 'deskRow4'),
  deskRow3: obj([[578, 579, 580], [594, 595, 596]], 'deskRow3'),

  // Meja panjang kayu 2x2 petak (baris 59..60, kolom 5..6).
  // Dua buah bersebelahan membentuk meja 4x1 yang meyakinkan (sudah diuji visual).
  tableLong: obj([[949, 950], [965, 966]], 'tableLong'),
  // Varian meja kayu terang (baris 55..56, kolom 5..6).
  tableLight: obj([[885, 886], [901, 902]], 'tableLight'),
  // Meja kecil / nakas (baris 59..60, kolom 3..4).
  tableSmall: obj([[947, 948], [963, 964]], 'tableSmall'),

  // Papan tulis hitam berbingkai kayu, ada kapur + penghapus (baris 40..41, kolom 13..14).
  board: obj([[653, 654], [669, 670]], 'board'),
  // Papan pengumuman gabus 2x1 (baris 41, kolom 0..1) — 1 baris saja.
  noticeBoard: obj([[656, 657]], 'noticeBoard'),

  // Mesin kopi bercangkir, 1x2 petak (baris 8..9, kolom 3).
  coffee: obj([[131], [147]], 'coffee'),
  // Kulkas putih 3x5 petak (baris 5..9, kolom 0..2) — pelengkap pantry.
  fridge: obj([
    [80, 81, 82],
    [96, 97, 98],
    [112, 113, 114],
    [128, 129, 130],
    [144, 145, 146],
  ], 'fridge'),

  // Tanaman.
  plant: obj([[732], [748]], 'plant'), // tanaman pot kecil 1x2 (baris 45..46, kolom 12)
  palm: obj([[717, 718], [733, 734]], 'palm'), // palem dalam planter 2x2 (baris 44..45, kolom 13..14)
  tree: obj([[714, 715], [730, 731], [746, 747]], 'tree'), // pohon planter 2x3 (baris 44..46, kolom 10..11)

  // Kursi (semuanya 1x2 petak).
  chairUp: obj([[610], [626]], 'chairUp'), // sandaran menghadap kamera (aktor duduk membelakangi)
  chairDown: obj([[611], [627]], 'chairDown'), // dudukan menghadap kamera
  chairRight: obj([[505], [521]], 'chairRight'), // sandaran di kiri, menghadap kanan
  chairLeft: obj([[509], [525]], 'chairLeft'), // sandaran di kanan, menghadap kiri

  // Pemanis lain.
  sofa: obj([[296, 297], [312, 313]], 'sofa'), // sofa merah muda 2x2 (baris 18..19, kolom 8..9)
  shelf: obj([[229, 230], [245, 246]], 'shelf'), // rak berisi barang 2x2 (baris 14..15, kolom 5..6)
  shelfLow: obj([[261, 262], [277, 278]], 'shelfLow'), // rak varian 2 (baris 16..17, kolom 5..6)
  globe: obj([[589], [605]], 'globe'), // globe di atas dudukan 1x2 (baris 36..37, kolom 13)
  rug: obj([[675, 676, 677], [691, 692, 693]], 'rug'), // permadani 3x2 (baris 42..43, kolom 3..5)
  door: obj([[395, 396], [411, 412]], 'door'), // pintu kayu 2x2 (baris 24..25, kolom 11..12)
  window: obj([[391, 392], [407, 408]], 'window'), // jendela 2x2 (baris 24..25, kolom 7..8)
};

export const CATALOG = { roomBuilder: ROOM_BUILDER, interiors: INTERIORS };
export default CATALOG;

// ---------------------------------------------------------------------------
// Util
// ---------------------------------------------------------------------------

/** Indeks tile lokal -> {row, col, sx, sy} pada gambar tileset. */
export function tileSrc(tileset, index) {
  const col = index % tileset.columns;
  const row = Math.floor(index / tileset.columns);
  return { row, col, sx: col * 16, sy: row * 16 };
}

/**
 * Daftar datar semua tile terpilih: [{ group, label, image, columns, index, row, col }].
 * Dipakai public/debug-tiles.html untuk QA visual.
 */
export function flatten() {
  const out = [];
  const push = (group, label, ts, index) => {
    const { row, col } = tileSrc(ts, index);
    out.push({ group, label, image: ts.image, columns: ts.columns, index, row, col });
  };

  const RB = ROOM_BUILDER;
  RB.floorWood.forEach((i, n) => push('Lantai kayu (parket)', `floorWood[${n}]`, RB, i));
  RB.floorAlt.forEach((i, n) => push('Lantai pantry (ubin toska)', `floorAlt[${n}]`, RB, i));
  RB.floorStone.forEach((i, n) => push('Lantai lobi (batu abu)', `floorStone[${n}]`, RB, i));
  RB.floorCarpet.forEach((i, n) => push('Lantai karpet/beton', `floorCarpet[${n}]`, RB, i));

  for (const k of ['wallFaceH', 'wallTop', 'wallVertL', 'wallVertR',
    'cornerTL', 'cornerTR', 'cornerBL', 'cornerBR']) {
    push('Dinding (nama kontrak)', k, RB, RB[k]);
  }
  for (const [k, v] of Object.entries(RB.wall)) push('Dinding (set lengkap)', `wall.${k}`, RB, v);
  for (const [k, v] of Object.entries(RB.ceiling)) push('Langit-langit', `ceiling.${k}`, RB, v);

  const IN = INTERIORS;
  const pushObj = (group, key, o) => {
    for (let y = 0; y < o.h; y++) {
      for (let x = 0; x < o.w; x++) {
        const suffix = o.w === 1 && o.h === 1 ? '' : ` [${y}][${x}]`;
        push(group, `${key}${suffix}`, IN, o.rows[y][x]);
      }
    }
  };
  pushObj('Meja kerja', 'desk', IN.desk);
  IN.deskSmall.forEach((o, n) => pushObj('Meja sekolah 1x1', `deskSmall[${n}]`, o));
  pushObj('Meja panjang', 'tableLong', IN.tableLong);
  pushObj('Meja panjang', 'tableLight', IN.tableLight);
  pushObj('Meja panjang', 'tableSmall', IN.tableSmall);
  pushObj('Papan tulis', 'board', IN.board);
  pushObj('Papan tulis', 'noticeBoard', IN.noticeBoard);
  pushObj('Pantry', 'coffee', IN.coffee);
  pushObj('Pantry', 'fridge', IN.fridge);
  pushObj('Tanaman', 'plant', IN.plant);
  pushObj('Tanaman', 'palm', IN.palm);
  pushObj('Tanaman', 'tree', IN.tree);
  pushObj('Kursi', 'chairUp', IN.chairUp);
  pushObj('Kursi', 'chairDown', IN.chairDown);
  pushObj('Kursi', 'chairRight', IN.chairRight);
  pushObj('Kursi', 'chairLeft', IN.chairLeft);
  pushObj('Pemanis', 'sofa', IN.sofa);
  pushObj('Pemanis', 'shelf', IN.shelf);
  pushObj('Pemanis', 'shelfLow', IN.shelfLow);
  pushObj('Pemanis', 'globe', IN.globe);
  pushObj('Pemanis', 'rug', IN.rug);
  pushObj('Pemanis', 'door', IN.door);
  pushObj('Pemanis', 'window', IN.window);

  return out;
}

// ---------------------------------------------------------------------------
// Mode CLI: tulis public/assets/tilecatalog.json (dibaca public/debug-tiles.html)
// ---------------------------------------------------------------------------
// Benar hanya kalau node dijalankan LANGSUNG pada file ini
// (`node scripts/tilecatalog.mjs`), bukan saat di-import genmap.mjs.
const entry = typeof process !== 'undefined' && process.argv ? process.argv[1] : '';
const isMain = !!entry && /(^|[\\/])tilecatalog\.mjs$/.test(entry);

if (isMain) {
  const { writeFileSync, mkdirSync } = await import('node:fs');
  const { dirname, join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');

  const here = dirname(fileURLToPath(import.meta.url));
  const outDir = join(here, '..', 'public', 'assets');
  const outFile = join(outDir, 'tilecatalog.json');

  const items = flatten();
  // Validasi: setiap indeks harus berada di dalam rentang tileset-nya.
  for (const it of items) {
    const ts = it.image === ROOM_BUILDER.image ? ROOM_BUILDER : INTERIORS;
    if (!Number.isInteger(it.index) || it.index < 0 || it.index >= ts.tilecount) {
      throw new Error(`indeks di luar rentang: ${it.label} = ${it.index} (${ts.image}, tilecount ${ts.tilecount})`);
    }
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(outFile, JSON.stringify({
    generatedBy: 'scripts/tilecatalog.mjs',
    tilesets: [
      {
        image: ROOM_BUILDER.image, columns: ROOM_BUILDER.columns, rows: ROOM_BUILDER.rows,
        tilecount: ROOM_BUILDER.tilecount,
        imagewidth: ROOM_BUILDER.imageWidth, imageheight: ROOM_BUILDER.imageHeight,
      },
      {
        image: INTERIORS.image, columns: INTERIORS.columns, rows: INTERIORS.rows,
        tilecount: INTERIORS.tilecount,
        imagewidth: INTERIORS.imageWidth, imageheight: INTERIORS.imageHeight,
      },
    ],
    roomBuilder: ROOM_BUILDER,
    interiors: INTERIORS,
    items,
  }, null, 2) + '\n');

  console.log(`tilecatalog: ${items.length} tile terpilih -> ${outFile}`);
}
