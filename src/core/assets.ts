// Agen R2 — src/core/assets.ts
// Pemuat gambar (tileset & sprite) untuk M1. Tanpa dependency, tanpa framework.
// Lihat docs/M1-CONTRACT.md §src/core/assets.ts.

/**
 * Muat SATU gambar. Resolve dengan HTMLImageElement yang siap dipakai drawImage,
 * reject dengan pesan yang MENYEBUT path-nya kalau gagal.
 *
 * onload/onerror adalah sumber kebenaran (selalu jalan di semua browser);
 * decode() dipakai sebagai pra-dekode best-effort supaya frame pertama tidak
 * tersendat. Kegagalan decode() setelah onload TIDAK dianggap fatal — gambarnya
 * sudah sah, browser akan mendekode saat menggambar.
 *
 * PENTING: decode() bisa menggantung SELAMANYA di halaman yang tidak meng-komposit
 * (tab tersembunyi/latar, sebagian lingkungan headless) — di sana onload sudah kena
 * dan img.complete true, tapi promise decode tidak pernah settle. Karena itu
 * pra-dekode dibatasi waktu: lewat batas, gambar tetap dipakai apa adanya.
 */
const DECODE_TIMEOUT_MS = 150;

function loadImage(path: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    let settled = false;

    img.onload = (): void => {
      if (settled) return;
      settled = true;
      if (typeof img.decode === 'function') {
        const timer = setTimeout(() => resolve(img), DECODE_TIMEOUT_MS);
        const done = (): void => {
          clearTimeout(timer);
          resolve(img);
        };
        img.decode().then(done, done);
      } else {
        resolve(img);
      }
    };

    img.onerror = (): void => {
      if (settled) return;
      settled = true;
      reject(new Error(`Gagal memuat gambar "${path}".`));
    };

    img.src = path;
  });
}

/**
 * Muat banyak gambar PARALEL.
 *
 * Kunci hasil = path yang diminta (persis, tanpa normalisasi) — jadi cocok
 * dipakai langsung sebagai kunci `Tileset.image` untuk setTileImages().
 * Path kosong/duplikat diabaikan (dimuat sekali).
 *
 * TIDAK PERNAH reject. Satu tileset yang hilang dulu menggagalkan SELURUH boot —
 * layar hitam total gara-gara satu berkas. Sekarang yang gagal cuma dilewati:
 * hasilnya berisi gambar yang berhasil saja, tiap kegagalan dicatat lewat
 * console.warn (menyebut path-nya), dan pemanggil tinggal memeriksa kunci mana
 * yang ada. Lebih baik kantor tanpa satu tekstur daripada tidak ada kantor.
 */
export async function loadImages(paths: string[]): Promise<Record<string, HTMLImageElement>> {
  const out: Record<string, HTMLImageElement> = {};
  if (!Array.isArray(paths)) return out;

  const wanted: string[] = [];
  for (const p of paths) {
    if (typeof p !== 'string') continue;
    const path = p.trim();
    if (path === '' || wanted.indexOf(path) !== -1) continue;
    wanted.push(path);
  }
  if (wanted.length === 0) return out;

  const results = await Promise.allSettled(wanted.map((p) => loadImage(p)));

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    if (r.status === 'fulfilled') out[wanted[i]] = r.value;
    else console.warn(`[assets] Gagal memuat gambar "${wanted[i]}" — dilewati.`, r.reason);
  }

  return out;
}
