/* ------------------------------------------------------------------
   Koordinasi modal (dipakai bersama board.ts & note.ts).

   Dulu tiap modal memasang handler Escape global sendiri tanpa saling tahu:
   dua modal bisa terbuka bersamaan dan satu Escape menutup keduanya. Sekarang
   ada SATU handler + tumpukan: Escape hanya menutup modal yang paling akhir
   dibuka, dan open() menutup modal lain yang masih terbuka.
   ------------------------------------------------------------------ */

export interface ModalLike {
  close(): void;
}

const modalStack: ModalLike[] = [];
let escapeBound = false;

function bindEscapeOnce(): void {
  if (escapeBound) return;
  escapeBound = true;
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    const top = modalStack.length > 0 ? modalStack[modalStack.length - 1] : null;
    if (!top) return;
    e.preventDefault();
    e.stopPropagation();
    top.close(); // close() memanggil popModal() -> tumpukan ikut rapi
  });
}

/** Jadikan modal ini yang teratas; modal lain yang masih terbuka ditutup dulu. */
export function pushModal(modal: ModalLike): void {
  bindEscapeOnce();
  for (const other of modalStack.slice()) {
    if (other !== modal) other.close();
  }
  const i = modalStack.indexOf(modal);
  if (i !== -1) modalStack.splice(i, 1);
  modalStack.push(modal);
}

/** Lepas modal dari tumpukan; aman dipanggil walau modal sudah tidak terdaftar. */
export function popModal(modal: ModalLike): void {
  const i = modalStack.indexOf(modal);
  if (i !== -1) modalStack.splice(i, 1);
}

export class BoardPanel {
  private overlay: HTMLDivElement;
  private titleEl: HTMLHeadingElement;
  private listEl: HTMLUListElement;
  private emptyEl: HTMLParagraphElement;
  private onRemove: (itemId: number) => void;
  private open_ = false;

  constructor(container: HTMLElement, onRemove: (itemId: number) => void) {
    this.onRemove = onRemove;

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay board-panel';
    overlay.addEventListener('click', (e: MouseEvent) => {
      if (e.target === overlay) this.close();
    });

    const card = document.createElement('div');
    card.className = 'modal-card board-panel__card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');

    const header = document.createElement('div');
    header.className = 'modal-card__header';

    const titleEl = document.createElement('h2');
    titleEl.className = 'modal-card__title';
    titleEl.textContent = 'Papan';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'modal-card__close';
    closeBtn.textContent = '×'; // ×
    closeBtn.setAttribute('aria-label', 'Tutup');
    closeBtn.addEventListener('click', () => this.close());

    header.appendChild(titleEl);
    header.appendChild(closeBtn);

    const listEl = document.createElement('ul');
    listEl.className = 'board-panel__list';

    const emptyEl = document.createElement('p');
    emptyEl.className = 'board-panel__empty';
    emptyEl.textContent = 'Papan masih kosong.';

    card.appendChild(header);
    card.appendChild(listEl);
    card.appendChild(emptyEl);
    overlay.appendChild(card);
    container.appendChild(overlay);

    this.overlay = overlay;
    this.titleEl = titleEl;
    this.listEl = listEl;
    this.emptyEl = emptyEl;
  }

  open(roomName: string, items: { id: number; body: string; byName: string }[]): void {
    this.titleEl.textContent = `Papan — ${roomName}`;
    this.listEl.textContent = '';

    for (const item of items) {
      const li = document.createElement('li');
      li.className = 'board-panel__item';

      const bodyEl = document.createElement('div');
      bodyEl.className = 'board-panel__body';
      bodyEl.textContent = item.body; // textContent saja -> aman dari HTML injection

      const byEl = document.createElement('div');
      byEl.className = 'board-panel__by';
      byEl.textContent = `— ${item.byName}`; // textContent saja

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'board-panel__remove';
      removeBtn.textContent = '×'; // ×
      removeBtn.setAttribute('aria-label', 'Hapus dari papan');
      removeBtn.addEventListener('click', () => this.onRemove(item.id));

      li.appendChild(bodyEl);
      li.appendChild(byEl);
      li.appendChild(removeBtn);
      this.listEl.appendChild(li);
    }

    this.emptyEl.classList.toggle('board-panel__empty--hidden', items.length > 0);

    this.open_ = true;
    this.overlay.classList.add('is-open');
    pushModal(this); // menutup modal lain yang terbuka + jadi target Escape
  }

  close(): void {
    popModal(this);
    this.open_ = false;
    this.overlay.classList.remove('is-open');
  }

  isOpen(): boolean {
    return this.open_;
  }
}
