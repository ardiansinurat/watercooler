// Salin file pack LimeZu yang dipakai runtime ke public/assets/.
// Pack TIDAK disertakan di repo (lisensinya melarang redistribusi) — unduh
// "Modern Interiors" (gratis) dari https://limezu.itch.io/moderninteriors
// lalu ekstrak ke: assets/Modern_Interiors_Free_v2.2/
// Jalankan: npm run setup:assets
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';

const PACK = join('assets', 'Modern_Interiors_Free_v2.2', 'Modern tiles_Free');
const OUT = join('public', 'assets');

if (!existsSync(PACK)) {
  console.error(`Pack tidak ditemukan di "${PACK}".`);
  console.error('Unduh "Modern Interiors" (free) dari https://limezu.itch.io/moderninteriors');
  console.error('lalu ekstrak sehingga ada folder "assets/Modern_Interiors_Free_v2.2/Modern tiles_Free/".');
  console.error('Tanpa aset, game tetap jalan dengan petak warna polos (fallback).');
  process.exit(1);
}

const CHARS = ['Adam', 'Alex', 'Amelia', 'Bob'];
const FILES = [
  [join('Interiors_free', '16x16', 'Room_Builder_free_16x16.png'), 'Room_Builder_free_16x16.png'],
  [join('Interiors_free', '16x16', 'Interiors_free_16x16.png'), 'Interiors_free_16x16.png'],
  ...CHARS.flatMap((n) => [
    [join('Characters_free', `${n}_idle_anim_16x16.png`), join('char', `${n}_idle_anim_16x16.png`)],
    [join('Characters_free', `${n}_run_16x16.png`), join('char', `${n}_run_16x16.png`)],
    // M4: pose duduk & main ponsel. Varian "sit" (bukan sit2/sit3) — lihat catatan
    // tata letak di src/render/sprites.ts. sit2/sit3 sengaja TIDAK disalin.
    [join('Characters_free', `${n}_sit_16x16.png`), join('char', `${n}_sit_16x16.png`)],
    [join('Characters_free', `${n}_phone_16x16.png`), join('char', `${n}_phone_16x16.png`)],
  ]),
];

mkdirSync(join(OUT, 'char'), { recursive: true });
for (const [src, dst] of FILES) {
  copyFileSync(join(PACK, src), join(OUT, dst));
  console.log(`ok  ${dst}`);
}
// Katalog tile (dipakai public/debug-tiles.html untuk QA visual).
execSync('node scripts/tilecatalog.mjs', { stdio: 'inherit' });
console.log('\nSelesai. Jalankan: npm run dev');
