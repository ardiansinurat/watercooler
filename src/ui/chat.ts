import './panels.css';

export interface ChatMsgView { id: number; authorName: string; body: string; t: number; mine: boolean; }
export interface ChatCallbacks {
  onSend(body: string): void;
  onPromote(messageId: number): void;
  onOpenBoard(): void;
  onOpenNote(): void;
}

const NEAR_BOTTOM_PX = 40;

export class ChatPanel {
  private root: HTMLDivElement;
  private roomNameEl: HTMLSpanElement;
  private occupantsEl: HTMLSpanElement;
  private toggleBtn: HTMLButtonElement;
  private messagesEl: HTMLUListElement;
  private inputEl: HTMLInputElement;
  private sendBtn: HTMLButtonElement;

  private cb: ChatCallbacks;
  private collapsed = false;
  private inRoom = false;

  constructor(container: HTMLElement, cb: ChatCallbacks) {
    this.cb = cb;

    const root = document.createElement('div');
    root.className = 'chat-panel';

    // Header: nama ruangan / daftar penghuni + tombol Papan/Catatan + toggle collapse.
    const header = document.createElement('div');
    header.className = 'chat-panel__header';

    const roomInfo = document.createElement('div');
    roomInfo.className = 'chat-panel__room';

    const roomNameEl = document.createElement('span');
    roomNameEl.className = 'chat-panel__room-name';
    const occupantsEl = document.createElement('span');
    occupantsEl.className = 'chat-panel__occupants';
    roomInfo.appendChild(roomNameEl);
    roomInfo.appendChild(occupantsEl);

    const actions = document.createElement('div');
    actions.className = 'chat-panel__actions';

    const boardBtn = document.createElement('button');
    boardBtn.type = 'button';
    boardBtn.className = 'chat-panel__btn';
    boardBtn.textContent = 'Papan';
    boardBtn.addEventListener('click', () => this.cb.onOpenBoard());

    const noteBtn = document.createElement('button');
    noteBtn.type = 'button';
    noteBtn.className = 'chat-panel__btn';
    noteBtn.textContent = 'Catatan';
    noteBtn.addEventListener('click', () => this.cb.onOpenNote());

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'chat-panel__toggle';
    toggleBtn.textContent = '▾'; // ▾
    toggleBtn.setAttribute('aria-label', 'Tutup panel');
    toggleBtn.addEventListener('click', () => this.toggleCollapsed());

    actions.appendChild(boardBtn);
    actions.appendChild(noteBtn);
    actions.appendChild(toggleBtn);

    header.appendChild(roomInfo);
    header.appendChild(actions);

    // Badan: daftar pesan scrollable.
    const body = document.createElement('div');
    body.className = 'chat-panel__body';
    const messagesEl = document.createElement('ul');
    messagesEl.className = 'chat-panel__messages';
    body.appendChild(messagesEl);

    // Form kirim.
    const form = document.createElement('form');
    form.className = 'chat-panel__form';
    const inputEl = document.createElement('input');
    inputEl.type = 'text';
    inputEl.className = 'chat-panel__input';
    inputEl.placeholder = 'Ketik pesan...';
    inputEl.autocomplete = 'off';
    inputEl.maxLength = 2000;
    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'chat-panel__send';
    sendBtn.textContent = 'Kirim';
    form.appendChild(inputEl);
    form.appendChild(sendBtn);
    form.addEventListener('submit', (e: SubmitEvent) => {
      e.preventDefault();
      if (!this.inRoom) return;
      const body = inputEl.value.trim();
      if (!body) return;
      this.cb.onSend(body);
      inputEl.value = '';
      inputEl.focus();
    });

    root.appendChild(header);
    root.appendChild(body);
    root.appendChild(form);
    container.appendChild(root);

    this.root = root;
    this.roomNameEl = roomNameEl;
    this.occupantsEl = occupantsEl;
    this.toggleBtn = toggleBtn;
    this.messagesEl = messagesEl;
    this.inputEl = inputEl;
    this.sendBtn = sendBtn;

    // Status awal: di luar ruangan sampai main.ts memanggil setRoom().
    this.applyRoom(null, []);
  }

  setRoom(room: { key: string; name: string } | null, occupantNames: string[]): void {
    this.applyRoom(room, occupantNames);
  }

  setMessages(msgs: ChatMsgView[]): void {
    this.messagesEl.textContent = '';
    for (const m of msgs) this.messagesEl.appendChild(this.renderMessage(m));
    this.scrollToBottom();
  }

  append(msg: ChatMsgView): void {
    const wasNear = this.isNearBottom();
    this.messagesEl.appendChild(this.renderMessage(msg));
    if (wasNear) this.scrollToBottom();
  }

  focusInput(): void {
    this.inputEl.focus();
  }

  private applyRoom(room: { key: string; name: string } | null, occupantNames: string[]): void {
    // Ruangan berganti -> daftar pesan lama tidak relevan lagi; setMessages() yang menyusul
    // (dipanggil bersamaan oleh main.ts) akan mengisi ulang sesuai aturan saksi ruangan baru.
    this.messagesEl.textContent = '';

    if (room === null) {
      this.inRoom = false;
      this.roomNameEl.textContent = 'Bukan di ruangan — masuk ruangan untuk mengobrol';
      this.roomNameEl.classList.add('chat-panel__room-name--empty');
      this.occupantsEl.textContent = '';
    } else {
      this.inRoom = true;
      this.roomNameEl.textContent = room.name;
      this.roomNameEl.classList.remove('chat-panel__room-name--empty');
      this.occupantsEl.textContent = occupantNames.length > 0 ? `Di sini: ${occupantNames.join(', ')}` : '';
    }

    this.inputEl.disabled = !this.inRoom;
    this.sendBtn.disabled = !this.inRoom;
  }

  private renderMessage(msg: ChatMsgView): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'chat-msg' + (msg.mine ? ' chat-msg--mine' : '');
    li.dataset.id = String(msg.id);

    const row = document.createElement('div');
    row.className = 'chat-msg__row';

    const author = document.createElement('span');
    author.className = 'chat-msg__author';
    author.textContent = msg.authorName; // textContent saja -> aman dari HTML injection

    const bodyEl = document.createElement('span');
    bodyEl.className = 'chat-msg__body';
    bodyEl.textContent = msg.body; // textContent saja -> aman dari HTML injection

    row.appendChild(author);
    row.appendChild(bodyEl);

    const promote = document.createElement('button');
    promote.type = 'button';
    promote.className = 'chat-msg__promote';
    promote.textContent = '→ papan'; // → papan
    promote.addEventListener('click', () => this.cb.onPromote(msg.id));

    li.appendChild(row);
    li.appendChild(promote);
    return li;
  }

  private isNearBottom(): boolean {
    const el = this.messagesEl;
    return el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  }

  private scrollToBottom(): void {
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  private toggleCollapsed(): void {
    this.collapsed = !this.collapsed;
    this.root.classList.toggle('chat-panel--collapsed', this.collapsed);
    this.toggleBtn.textContent = this.collapsed ? '▸' : '▾'; // ▸ : ▾
    this.toggleBtn.setAttribute('aria-label', this.collapsed ? 'Buka panel' : 'Tutup panel');
  }
}
