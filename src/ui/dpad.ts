import type { Input } from '../core/input';
import './dpad.css';

type PadDir = 'up' | 'down' | 'left' | 'right';

const DIRS: { dir: PadDir; label: string; cls: string }[] = [
  { dir: 'up', label: '▲', cls: 'dpad__btn--up' },
  { dir: 'down', label: '▼', cls: 'dpad__btn--down' },
  { dir: 'left', label: '◀', cls: 'dpad__btn--left' },
  { dir: 'right', label: '▶', cls: 'dpad__btn--right' },
];

export function createDpad(container: HTMLElement, input: Input): { setVisible(v: boolean): void } {
  const root = document.createElement('div');
  root.className = 'dpad';

  const held: Record<PadDir, boolean> = { up: false, down: false, left: false, right: false };

  function recompute(): void {
    const dx = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    const dy = (held.down ? 1 : 0) - (held.up ? 1 : 0);
    input.setDpadDir(dx, dy);
  }

  function press(dir: PadDir, btn: HTMLButtonElement): void {
    held[dir] = true;
    btn.classList.add('is-active');
    recompute();
  }

  function release(dir: PadDir, btn: HTMLButtonElement): void {
    held[dir] = false;
    btn.classList.remove('is-active');
    recompute();
  }

  for (const { dir, label, cls } of DIRS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `dpad__btn ${cls}`;
    btn.textContent = label;
    // Setiap tombol menangkap pointer-nya sendiri -> aman untuk multi-touch
    // (dua jari bisa menekan dua tombol berbeda sekaligus, mis. diagonal).
    btn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch { /* noop */ }
      press(dir, btn);
    });
    const onRelease = (e: PointerEvent) => {
      e.preventDefault();
      release(dir, btn);
    };
    btn.addEventListener('pointerup', onRelease);
    btn.addEventListener('pointercancel', onRelease);
    btn.addEventListener('lostpointercapture', () => release(dir, btn));

    root.appendChild(btn);
  }

  container.appendChild(root);

  const coarsePointer = window.matchMedia('(pointer: coarse)');
  const applyVisibility = (visible: boolean): void => {
    root.classList.toggle('dpad--hidden', !visible);
  };
  applyVisibility(coarsePointer.matches);

  return {
    setVisible(v: boolean): void {
      applyVisibility(v);
    },
  };
}
