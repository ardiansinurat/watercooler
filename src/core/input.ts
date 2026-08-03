import { BASE_W, BASE_H } from '../types';

export interface TapEvent { sx: number; sy: number; }

const TAP_MAX_MOVE = 8; // px layar (CSS px) — geser lebih dari ini = drag, bukan tap

export class Input {
  private canvas: HTMLCanvasElement;

  // Keyboard (panah + WASD), digabung jadi 4 flag arah.
  private kUp = false;
  private kDown = false;
  private kLeft = false;
  private kRight = false;

  // Arah dari dpad on-screen (-1|0|1 per sumbu), digabung dengan keyboard.
  private padDx = 0;
  private padDy = 0;

  // Tap-to-walk: satu pointer dilacak dari pointerdown sampai pointerup.
  private activePointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private moved = false;
  private pendingTap: TapEvent | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    // Cegah sentuhan men-scroll/zoom halaman saat berinteraksi dengan canvas.
    this.canvas.style.touchAction = 'none';

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerCancel);
  }

  get dirX(): number {
    const kx = (this.kRight ? 1 : 0) - (this.kLeft ? 1 : 0);
    const combined = kx + this.padDx;
    return combined > 0 ? 1 : combined < 0 ? -1 : 0;
  }

  get dirY(): number {
    const ky = (this.kDown ? 1 : 0) - (this.kUp ? 1 : 0);
    const combined = ky + this.padDy;
    return combined > 0 ? 1 : combined < 0 ? -1 : 0;
  }

  setDpadDir(dx: number, dy: number): void {
    this.padDx = dx;
    this.padDy = dy;
  }

  consumeTap(): TapEvent | null {
    const t = this.pendingTap;
    this.pendingTap = null;
    return t;
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return; // abaikan auto-repeat OS
    if (this.isTypingTarget(e.target)) return; // jangan tangkap saat mengetik di form

    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        this.kUp = true;
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.kDown = true;
        break;
      case 'ArrowLeft':
      case 'KeyA':
        this.kLeft = true;
        break;
      case 'ArrowRight':
      case 'KeyD':
        this.kRight = true;
        break;
      default:
        return;
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    // Selalu proses keyup (walau target berpindah ke form) supaya arah tidak "nyangkut".
    switch (e.code) {
      case 'ArrowUp':
      case 'KeyW':
        this.kUp = false;
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.kDown = false;
        break;
      case 'ArrowLeft':
      case 'KeyA':
        this.kLeft = false;
        break;
      case 'ArrowRight':
      case 'KeyD':
        this.kRight = false;
        break;
      default:
        break;
    }
  };

  private onBlur = (): void => {
    // Window kehilangan fokus -> tidak ada lagi event keyup yang akan datang; reset semua.
    this.kUp = this.kDown = this.kLeft = this.kRight = false;
  };

  private toBaseCoords(clientX: number, clientY: number): TapEvent {
    const rect = this.canvas.getBoundingClientRect();
    const sx = (clientX - rect.left) * (BASE_W / rect.width);
    const sy = (clientY - rect.top) * (BASE_H / rect.height);
    return { sx, sy };
  }

  private onPointerDown = (e: PointerEvent): void => {
    // preventDefault di bawah membatalkan perpindahan fokus bawaan browser, jadi
    // fokus bisa TERKUNCI di kolom chat: sesudah mengetik, klik canvas tidak
    // mengembalikan kendali dan WASD terus masuk ke kotak teks (keydown di
    // INPUT/TEXTAREA memang sengaja diabaikan). Lepas fokusnya dulu, baru cegah
    // default — sentuh dunia = kembali bermain.
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) active.blur();

    if (this.activePointerId !== null) return; // hanya lacak satu pointer sekaligus
    this.activePointerId = e.pointerId;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.moved = false;
    // Pointer capture: pointerup tetap sampai walau pointer keluar dari canvas.
    if (this.canvas.setPointerCapture) {
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* noop */ }
    }
    e.preventDefault();
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    const dx = e.clientX - this.startX;
    const dy = e.clientY - this.startY;
    if (dx * dx + dy * dy > TAP_MAX_MOVE * TAP_MAX_MOVE) {
      this.moved = true;
    }
    e.preventDefault();
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    if (!this.moved) {
      this.pendingTap = this.toBaseCoords(e.clientX, e.clientY);
    }
    this.activePointerId = null;
    e.preventDefault();
  };

  private onPointerCancel = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    this.activePointerId = null;
    this.moved = false;
  };
}
