import { defineConfig, type Plugin } from 'vite';
import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Halaman QA internal public/debug-tiles.html ikut ter-copy apa adanya ke dist (semua isi
 * public/ disalin oleh Vite). Plugin ini menghapusnya SETELAH build supaya tidak bocor ke
 * produksi. File aslinya TIDAK dipindah/dihapus — masih dipakai QA lewat `npm run dev`.
 */
function stripDebugTilesPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'strip-debug-tiles',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const target = resolve(outDir, 'debug-tiles.html');
      if (existsSync(target)) {
        rmSync(target);
        console.log(`[strip-debug-tiles] dihapus dari build: ${target}`);
      }
    },
  };
}

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    host: true
  },
  plugins: [stripDebugTilesPlugin()]
});
