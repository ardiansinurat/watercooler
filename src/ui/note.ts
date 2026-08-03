const STORAGE_KEY = 'kyl:desknote';
const SAVE_DEBOUNCE_MS = 400;

function loadNote(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveNote(text: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, text);
  } catch {
    // localStorage tidak tersedia (mis. privat/penuh) -> abaikan diam-diam.
  }
}

export class NotePanel {
  private overlay: HTMLDivElement;
  private textarea: HTMLTextAreaElement;
  private open_ = false;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(container: HTMLElement) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay note-panel';
    overlay.addEventListener('click', (e: MouseEvent) => {
      if (e.target === overlay) this.close();
    });

    const card = document.createElement('div');
    card.className = 'modal-card note-panel__card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');

    const header = document.createElement('div');
    header.className = 'modal-card__header';

    const titleEl = document.createElement('h2');
    titleEl.className = 'modal-card__title';
    titleEl.textContent = 'Catatan Meja';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'modal-card__close';
    closeBtn.textContent = '×'; // ×
    closeBtn.setAttribute('aria-label', 'Tutup');
    closeBtn.addEventListener('click', () => this.close());

    header.appendChild(titleEl);
    header.appendChild(closeBtn);

    const textarea = document.createElement('textarea');
    textarea.className = 'note-panel__textarea';
    textarea.placeholder = 'Tulis catatan pribadimu di sini...';
    textarea.addEventListener('input', () => this.scheduleSave());

    card.appendChild(header);
    card.appendChild(textarea);
    overlay.appendChild(card);
    container.appendChild(overlay);

    this.overlay = overlay;
    this.textarea = textarea;

    document.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.isOpen()) this.close();
    });
  }

  open(): void {
    this.textarea.value = loadNote();
    this.open_ = true;
    this.overlay.classList.add('is-open');
    this.textarea.focus();
  }

  close(): void {
    this.flushSave();
    this.open_ = false;
    this.overlay.classList.remove('is-open');
  }

  isOpen(): boolean {
    return this.open_;
  }

  private scheduleSave(): void {
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      saveNote(this.textarea.value);
    }, SAVE_DEBOUNCE_MS);
  }

  private flushSave(): void {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    saveNote(this.textarea.value);
  }
}
