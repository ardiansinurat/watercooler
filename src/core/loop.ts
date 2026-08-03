// Agen W — game loop dengan fixed timestep.
// Tidak boleh meng-import apa pun selain ../types (di sini tidak butuh apa-apa).

const STEP = 1 / 60;        // detik per langkah simulasi
const MAX_DELTA = 0.25;     // clamp lonjakan frame (tab di-background, dsb.)

/**
 * Jalankan game loop.
 * - `update(dt)` dipanggil 0..N kali per frame dengan dt konstan = 1/60 detik.
 * - `render(alpha)` dipanggil sekali per requestAnimationFrame; `alpha` = sisa
 *   akumulator dibagi STEP (0..1) untuk interpolasi posisi saat menggambar.
 */
export function startLoop(opts: { update: (dt: number) => void; render: (alpha: number) => void }): void {
  let acc = 0;
  let last = -1; // ms; diisi pada frame pertama

  const frame = (now: number): void => {
    // Frame BERIKUTNYA dijadwalkan lewat finally: satu exception dari update/render
    // tidak boleh mematikan rAF selamanya (sebelumnya loop berhenti total dan
    // layar membeku sampai reload). Error-nya tetap dilempar ke luar supaya
    // muncul di console — yang berubah cuma: loop tetap hidup di frame berikutnya.
    try {
      if (last < 0) last = now;

      let delta = (now - last) / 1000;
      last = now;

      // Jaga-jaga terhadap timestamp aneh / lonjakan besar.
      if (!(delta > 0)) delta = 0;
      if (delta > MAX_DELTA) delta = MAX_DELTA;

      acc += delta;

      while (acc >= STEP) {
        opts.update(STEP);
        acc -= STEP;
      }

      opts.render(acc / STEP);
    } finally {
      requestAnimationFrame(frame);
    }
  };

  requestAnimationFrame(frame);
}
