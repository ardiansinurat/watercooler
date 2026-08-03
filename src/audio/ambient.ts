// Agen A1 — audio ambient prosedural (ketukan keyboard kantor).
// Lihat docs/M4-CONTRACT.md §src/audio/ambient.ts.
//
// TANPA aset, TANPA dependency: satu buffer noise pendek dibuat sekali lalu dipakai
// ulang untuk tiap "ketuk" (BufferSource baru per ketuk, data buffer sama). Semua
// penjadwalan memakai AudioContext.currentTime + lookahead pendek — timer JS di sini
// HANYA pompa longgar (bukan pewaktu presisi), supaya jitter setTimeout/setInterval
// tidak pernah terdengar sebagai jitter irama.
//
// Modul ini tidak tahu apa-apa soal DOM game (kantor/bots/main) — satu-satunya kontak
// dengan dunia luar adalah: localStorage (persist enabled), window (gesture pertama +
// pompa jadwal), document.visibilitychange (jangan menumpuk saat tab disembunyikan).

/* ------------------------------------------------------------------ *
 * Tuning RASA (kepadatan, irama, warna bunyi, kekerasan) sudah diangkat Agen X5
 * ke src/config.ts grup "M4 — audio ambient", di-import dengan nama lokal yang
 * sama persis. Nilainya tidak berubah.
 *
 * Yang TETAP lokal di bawah adalah mekanika penjadwalan (lookahead, interval
 * pompa, pagar pengaman, durasi buffer, kunci localStorage): itu detail
 * implementasi WebAudio, bukan tombol rasa — tidak ada gunanya di config.
 * ------------------------------------------------------------------ */

import {
  AMBIENT_DENSITY_CAP as DENSITY_CAP,
  AMBIENT_KNOCK_GAP_MIN_S as KNOCK_GAP_MIN_S,
  AMBIENT_KNOCK_GAP_MAX_S as KNOCK_GAP_MAX_S,
  AMBIENT_BURST_KNOCK_RANGE as BURST_KNOCK_RANGE,
  AMBIENT_BURST_GAP_RANGE_S as BURST_GAP_RANGE_S,
  AMBIENT_KNOCK_FILTER_FREQ_MIN as KNOCK_FILTER_FREQ_MIN,
  AMBIENT_KNOCK_FILTER_FREQ_MAX as KNOCK_FILTER_FREQ_MAX,
  AMBIENT_KNOCK_FILTER_Q as KNOCK_FILTER_Q,
  AMBIENT_KNOCK_ATTACK_S as KNOCK_ATTACK_S,
  AMBIENT_KNOCK_DECAY_S as KNOCK_DECAY_S,
  AMBIENT_KNOCK_GAIN_PEAK as KNOCK_GAIN_PEAK,
  AMBIENT_KNOCK_GAIN_VARIATION as KNOCK_GAIN_VARIATION,
} from '../config';

const STORAGE_KEY = 'kyl:ambient';

// M4-TUNE: lama ramp gain master saat toggle enable/disable (detik) — hindari klik.
const ENABLE_RAMP_S = 0.02;

// M4-TUNE: seberapa jauh di depan AudioContext.currentTime kita menjadwalkan (detik).
const LOOKAHEAD_S = 0.12;

// M4-TUNE: interval timer JS pemompa jadwal (ms). Longgar (60-80ms) — cuma pompa,
// ketepatan waktu bunyi sesungguhnya datang dari AudioContext.currentTime, bukan ini.
const PUMP_INTERVAL_MS = 70;

// M4-TUNE: pagar pengaman — satu pump tidak boleh menjadwalkan event tanpa batas.
const MAX_EVENTS_PER_PUMP = 16;

// M4-TUNE: jeda sebelum ketukan pertama sebuah sesi penjadwalan baru dimulai (detik).
const SCHEDULE_START_DELAY_S = 0.05;

// Durasi buffer noise mentah yang dipakai ulang untuk tiap ketukan (detik).
const NOISE_BUFFER_DURATION_S = 0.045;

/* ------------------------------------------------------------------ *
 * Util acak kecil (lokal — tidak ada RNG bersama di proyek ini untuk audio).
 * ------------------------------------------------------------------ */

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function randInt(minInclusive: number, maxInclusive: number): number {
  return Math.floor(randRange(minInclusive, maxInclusive + 1));
}

/** AudioContext (atau prefix webkit lama) — bisa tidak ada sama sekali di lingkungan aneh. */
function getAudioContextCtor(): (new () => AudioContext) | undefined {
  const w = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext;
}

/**
 * Ambient audio prosedural: bunyi ketukan keyboard yang sangat pelan, dijadwalkan
 * sebagai burst tak-metronomis. Nol aset, nol dependency — semuanya disintesis.
 */
export class AmbientAudio {
  private ctx: AudioContext | undefined;
  private masterGain: GainNode | undefined;
  private noiseBuffer: AudioBuffer | undefined;

  private _enabled: boolean;

  /** 0 = penjadwal berhenti; 1..DENSITY_CAP = target kepadatan saat aktif. */
  private density = 0;
  private running = false;

  /** Waktu (AudioContext.currentTime) untuk event berikutnya yang akan dijadwalkan. */
  private nextEventAt = 0;
  /** Sisa ketuk pada burst yang sedang "dijadwalkan" (bukan yang sudah bunyi). */
  private burstKnocksLeft = 0;

  private pumpTimer: number | undefined;
  private disposed = false;

  constructor() {
    this._enabled = AmbientAudio.readPersistedEnabled();

    // Gesture pertama = izin browser untuk audio. Dipasang sekali saat konstruksi,
    // masing-masing jenis {once:true} supaya otomatis lepas sendiri setelah terpakai.
    window.addEventListener('pointerdown', this.handleGesture, { once: true });
    window.addEventListener('keydown', this.handleGesture, { once: true });

    // Jangan menumpuk jadwal saat tab disembunyikan lama lalu kembali.
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  get enabled(): boolean {
    return this._enabled;
  }

  setEnabled(v: boolean): void {
    this._enabled = v;
    AmbientAudio.persistEnabled(v);

    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return; // belum ada context → tidak ada apa pun untuk di-mute

    const now = ctx.currentTime;
    const target = v ? 1 : 0;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(target, now + ENABLE_RAMP_S);
  }

  /** 0 = hening (penjadwal berhenti). n>=1 = jadwalkan burst ketukan, kepadatan naik dengan n. */
  setTypingSources(n: number): void {
    if (this.disposed) return;

    const nEff = n >= 1 ? Math.min(Math.max(Math.round(n), 1), DENSITY_CAP) : 0;
    if (nEff === this.density) return; // sumber sama persis (termasuk 0==0) → jangan restart

    const wasRunning = this.running;
    this.density = nEff;
    this.running = nEff > 0;

    if (this.running && !wasRunning) {
      this.startScheduler();
    } else if (!this.running && wasRunning) {
      this.stopScheduler();
    }
    // Kalau tetap running dan cuma density yang berubah: sengaja TIDAK menyentuh
    // nextEventAt/burstKnocksLeft. Burst yang sedang berjalan selesai dengan parameter
    // lama; burst/jeda berikutnya baru memakai density baru → transisi halus, bukan restart.
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.running = false;
    this.stopPump();

    window.removeEventListener('pointerdown', this.handleGesture);
    window.removeEventListener('keydown', this.handleGesture);
    document.removeEventListener('visibilitychange', this.handleVisibility);

    const ctx = this.ctx;
    if (ctx) {
      try {
        this.masterGain?.disconnect();
      } catch {
        /* node mungkin sudah lepas — abaikan */
      }
      void ctx.close().catch(() => {
        /* context mungkin sudah closed — abaikan */
      });
    }
    this.ctx = undefined;
    this.masterGain = undefined;
    this.noiseBuffer = undefined;
  }

  /* ---------------------------------------------------------------- *
   * Gesture & visibility
   * ---------------------------------------------------------------- */

  private readonly handleGesture = (): void => {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        /* browser menolak resume (jarang) — tetap diam, tidak error ke pemanggil */
      });
    }
  };

  private readonly handleVisibility = (): void => {
    if (document.hidden) {
      this.stopPump();
      return;
    }
    if (!this.running) return;
    // Kembali visible: jangan kejar semua ketuk yang "terlewat" selagi hidden — cukup
    // majukan titik mulai ke sedikit di depan currentTime, seolah baru mulai lagi.
    if (this.ctx) {
      this.nextEventAt = Math.max(this.nextEventAt, this.ctx.currentTime + SCHEDULE_START_DELAY_S);
    }
    this.startPump();
  };

  /* ---------------------------------------------------------------- *
   * AudioContext lazy
   * ---------------------------------------------------------------- */

  private ensureContext(): AudioContext | undefined {
    if (this.disposed) return undefined;
    if (this.ctx) return this.ctx;

    const Ctor = getAudioContextCtor();
    if (!Ctor) return undefined; // lingkungan tanpa Web Audio — diam, tidak error

    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = this._enabled ? 1 : 0;
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.noiseBuffer = AmbientAudio.createNoiseBuffer(ctx);
      return ctx;
    } catch {
      return undefined;
    }
  }

  private static createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.round(ctx.sampleRate * NOISE_BUFFER_DURATION_S));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /* ---------------------------------------------------------------- *
   * Penjadwal burst — pompa timer JS longgar, waktu sesungguhnya dari currentTime.
   * ---------------------------------------------------------------- */

  private startScheduler(): void {
    const ctx = this.ensureContext();
    this.burstKnocksLeft = 0; // mulai burst baru dari nol pada tick berikutnya
    this.nextEventAt = ctx ? ctx.currentTime + SCHEDULE_START_DELAY_S : 0;
    if (!document.hidden) {
      this.startPump();
    }
  }

  private stopScheduler(): void {
    this.stopPump();
    // Ketukan yang sudah terlanjur dijadwalkan (dalam jendela lookahead pendek) tetap
    // dibiarkan selesai sendiri oleh audio graph — tidak perlu dibatalkan, sudah senyap.
  }

  private startPump(): void {
    if (this.pumpTimer !== undefined) return; // sudah jalan
    if (document.hidden) return;
    this.pumpTimer = window.setInterval(this.pump, PUMP_INTERVAL_MS);
    this.pump(); // tick langsung supaya burst pertama tidak menunggu interval penuh
  }

  private stopPump(): void {
    if (this.pumpTimer !== undefined) {
      window.clearInterval(this.pumpTimer);
      this.pumpTimer = undefined;
    }
  }

  private readonly pump = (): void => {
    if (!this.running || document.hidden) return;
    const ctx = this.ctx;
    // Sebelum resume (context masih 'suspended'), sengaja TIDAK menjadwalkan apa pun:
    // aman & diam sampai gesture pertama, sesuai kontrak.
    if (!ctx || ctx.state !== 'running') return;

    const horizon = ctx.currentTime + LOOKAHEAD_S;
    let guard = 0;
    while (this.nextEventAt < horizon && guard < MAX_EVENTS_PER_PUMP) {
      this.scheduleNextEvent();
      guard += 1;
    }
  };

  private densityIndex(): number {
    return Math.min(Math.max(this.density - 1, 0), BURST_KNOCK_RANGE.length - 1);
  }

  private scheduleNextEvent(): void {
    const idx = this.densityIndex();

    if (this.burstKnocksLeft <= 0) {
      const [kMin, kMax] = BURST_KNOCK_RANGE[idx];
      this.burstKnocksLeft = randInt(kMin, kMax);
    }

    this.scheduleKnock(this.nextEventAt);
    this.burstKnocksLeft -= 1;

    if (this.burstKnocksLeft > 0) {
      this.nextEventAt += randRange(KNOCK_GAP_MIN_S, KNOCK_GAP_MAX_S);
    } else {
      const [gMin, gMax] = BURST_GAP_RANGE_S[idx];
      this.nextEventAt += randRange(gMin, gMax);
    }
  }

  /* ---------------------------------------------------------------- *
   * Satu ketukan: BufferSource(noise) → Bandpass → Gain(envelope) → master.
   * ---------------------------------------------------------------- */

  private scheduleKnock(time: number): void {
    const ctx = this.ctx;
    const buffer = this.noiseBuffer;
    const master = this.masterGain;
    if (!ctx || !buffer || !master) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = randRange(KNOCK_FILTER_FREQ_MIN, KNOCK_FILTER_FREQ_MAX);
    filter.Q.value = KNOCK_FILTER_Q;

    const knockGain = ctx.createGain();
    const peak = Math.max(
      0.0001,
      KNOCK_GAIN_PEAK * (1 + randRange(-KNOCK_GAIN_VARIATION, KNOCK_GAIN_VARIATION)),
    );
    const attackEnd = time + KNOCK_ATTACK_S;
    const decayEnd = attackEnd + KNOCK_DECAY_S;

    knockGain.gain.setValueAtTime(0, time);
    knockGain.gain.linearRampToValueAtTime(peak, attackEnd);
    knockGain.gain.exponentialRampToValueAtTime(0.0001, decayEnd);
    knockGain.gain.setValueAtTime(0, decayEnd);

    src.connect(filter);
    filter.connect(knockGain);
    knockGain.connect(master);

    const stopAt = decayEnd + 0.02;
    src.start(time);
    src.stop(stopAt);
    src.onended = (): void => {
      src.disconnect();
      filter.disconnect();
      knockGain.disconnect();
    };
  }

  /* ---------------------------------------------------------------- *
   * Persist localStorage — try/catch, storage bisa diblokir/penuh/tidak ada.
   * ---------------------------------------------------------------- */

  private static readPersistedEnabled(): boolean {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === null) return true; // default true
      return raw === '1' || raw === 'true';
    } catch {
      return true;
    }
  }

  private static persistEnabled(v: boolean): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, v ? '1' : '0');
    } catch {
      /* quota/security error — bukan hal fatal, biarkan enabled tetap in-memory */
    }
  }
}
