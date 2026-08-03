import { popModal, pushModal } from './board';

const STORAGE_KEY = 'kyl:desknote';
const SAVE_DEBOUNCE_MS = 400;
const SAVE_FAIL_TEXT = 'catatan tidak bisa disimpan di peramban ini';

function loadNote(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

/** true kalau tulisan benar-benar masuk localStorage. */
function saveNote(text: string): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, text);
    return true;
  } catch {
    // Privat/penuh/diblokir — pemanggil yang memberi tahu pemain, jangan senyap.
    return false;
  }
}

export class NotePanel {
  private overlay: HTMLDivElement;
  private textarea: HTMLTextAreaElement;
  private statusEl: HTMLParagraphElement;
  private open_ = false;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  /** Ada perubahan yang belum tersimpan. Mencegah flush menimpa catatan dengan '' */
  /* (mis. pagehide sebelum panel pernah dibuka: textarea masih kosong). */
  private dirty = false;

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
    textarea.addEventListener('input', () => {
      this.dirty = true;
      this.scheduleSave();
    });

    const statusEl = document.createElement('p');
    statusEl.className = 'note-panel__status';
    statusEl.setAttribute('role', 'status');

    card.appendChild(header);
    card.appendChild(textarea);
    card.appendChild(statusEl);
    overlay.appendChild(card);
    container.appendChild(overlay);

    this.overlay = overlay;
    this.textarea = textarea;
    this.statusEl = statusEl;

    // Tab ditutup / aplikasi ke latar / navigasi keluar: tulisan yang masih menunggu
    // debounce ikut tersimpan. 'hidden' + pagehide = jalur andal di ponsel.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.flushSave();
    });
    window.addEventListener('pagehide', () => this.flushSave());
  }

  open(): void {
    this.flushSave(); // simpan perubahan lama sebelum isi textarea ditimpa
    this.textarea.value = loadNote();
    this.dirty = false;
    this.open_ = true;
    this.overlay.classList.add('is-open');
    pushModal(this); // menutup modal lain yang terbuka + jadi target Escape
    this.textarea.focus();
  }

  close(): void {
    popModal(this);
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
      this.doSave();
    }, SAVE_DEBOUNCE_MS);
  }

  private flushSave(): void {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.doSave();
  }

  private doSave(): void {
    if (!this.dirty) return; // tidak ada yang perlu ditulis -> jangan timpa isi lama
    const ok = saveNote(this.textarea.value);
    // Gagal: tetap 'dirty' supaya percobaan berikutnya mencoba lagi, dan pemain diberi tahu.
    this.dirty = !ok;
    this.statusEl.textContent = ok ? '' : SAVE_FAIL_TEXT;
  }
}
