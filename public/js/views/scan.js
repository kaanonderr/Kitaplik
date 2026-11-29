// Barkod okutma ekranı.
//  • "Var mı? / Ekle": Okut → evde varsa tam yerini göster; yoksa bilgisini getir ve nereye koyacağını öner.
//  • "Rafa diz": Bir bölme + sıra seç, kitapları soldan sağa okut → hepsi sırasıyla kaydedilir
//    (ilk envanter için en hızlı yol; bilgiler arka planda internetten doldurulur).

import { html, $, on, toast } from '../ui.js';
import { app, addBook, placeBook, updateBook, removeBook, setLoc } from '../state.js';
import * as M from '../model.js';
import { normalizeIsbn, isbnFromBarcode, prettyIsbn } from '../isbn.js';
import { lookupIsbn } from '../lookup.js';
import { createScanner, cameraSupported, decodeImageFile, beep } from '../scanner.js';
import { cover, authorsText, shelfRow, pickLocation, editBook } from '../components.js';

const TARGET_KEY = 'kitaplik.fillTarget';
const session = []; // rafa diz oturumu: { id, isbn, kind: 'new' | 'moved', prevLoc }
const lookups = new Map(); // isbn → Promise (aynı ISBN için tekrar sorgu yapma)

function cachedLookup(isbn) {
  if (!lookups.has(isbn)) {
    const p = lookupIsbn(isbn).catch(() => null);
    lookups.set(isbn, p);
    p.then((r) => { if (!r) lookups.delete(isbn); });
  }
  return lookups.get(isbn);
}

function loadTarget() {
  try {
    const t = JSON.parse(localStorage.getItem(TARGET_KEY) || 'null');
    if (t && M.getCase(app.config, t.caseId)) return t;
  } catch { /* yok say */ }
  return null;
}
function saveTarget(t) { localStorage.setItem(TARGET_KEY, JSON.stringify(t)); }

function cameraError(e) {
  if (!window.isSecureContext) return 'Kamera için site HTTPS üzerinden açılmalı (ör. Firebase adresi). Şimdilik ISBN\'i elle yazabilirsin.';
  const n = e && e.name;
  if (n === 'NotAllowedError') return 'Kamera izni verilmedi. Tarayıcı ayarlarından bu siteye kamera izni ver ve tekrar dene.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Bu cihazda kamera bulunamadı. ISBN\'i elle yazabilir veya fotoğraftan okutabilirsin.';
  if (n === 'NotReadableError') return 'Kamera başka bir uygulama tarafından kullanılıyor.';
  return 'Kamera açılamadı: ' + ((e && e.message) || e);
}

export default {
  mount(el, params, query) {
    this.el = el;
    this.mode = query.get('mod') === 'diz' ? 'fill' : (this.mode || 'check');
    if (query.get('b')) {
      const t = { caseId: query.get('k') || app.config.cases[0].id, cell: query.get('b'), row: Number(query.get('s')) || 1 };
      saveTarget(t);
    }
    this.seq = 0;
    this.recent = { isbn: '', at: 0 };

    el.innerHTML = String(html`
      <div class="seg" role="tablist">
        <button data-mode="check">Var mı? / Ekle</button>
        <button data-mode="fill">Rafa diz</button>
      </div>
      <div id="targetbar"></div>
      <div class="camera" id="cam">
        <video playsinline muted></video>
        <div class="guide"></div>
        <div class="tools"><button data-act="torch" hidden>🔦 Fener</button><button data-act="camtoggle">Durdur</button></div>
        <div class="msg" id="cammsg">Barkodu çerçevenin içine getir</div>
        <div class="start" id="camstart" hidden></div>
      </div>
      <form id="manual" class="row" style="margin-top:10px" autocomplete="off">
        <input name="isbn" inputmode="numeric" placeholder="ISBN yaz (veya el tipi okuyucu)" aria-label="ISBN" enterkeyhint="search">
        <button class="btn">Bul</button>
      </form>
      <div class="btns" style="margin-top:8px">
        <label class="btn small">📷 Fotoğraftan oku<input type="file" accept="image/*" capture="environment" hidden id="photo"></label>
        <button class="btn small" data-act="nobarcode">Barkodsuz kitap ekle</button>
      </div>
      <div id="result" class="result"></div>
      <div id="session"></div>`);

    const video = $('video', el);
    this.scanner = createScanner(video, {
      accept: (raw) => !!isbnFromBarcode(raw),
      onCode: (raw) => this.handle(isbnFromBarcode(raw), 'camera'),
      onError: (e) => this.showCamMessage(cameraError(e), true),
    });

    on(el, 'click', '[data-mode]', (e, t) => this.setMode(t.dataset.mode));
    on(el, 'click', '[data-act]', (e, t) => this.act(t.dataset.act, t));
    $('#manual', el).onsubmit = (e) => {
      e.preventDefault();
      const v = e.target.isbn.value;
      const isbn = normalizeIsbn(v);
      if (!isbn) { toast('Geçerli bir ISBN değil'); return; }
      e.target.isbn.value = '';
      this.handle(isbn, 'manual');
    };
    $('#photo', el).onchange = async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      toast('Fotoğraf okunuyor…');
      try {
        const codes = await decodeImageFile(f);
        const isbn = codes.map(isbnFromBarcode).find(Boolean);
        if (isbn) this.handle(isbn, 'photo');
        else toast('Fotoğrafta kitap barkodu bulunamadı');
      } catch {
        toast('Fotoğraf okunamadı');
      }
    };
    this.onVis = () => {
      if (document.hidden) { if (this.scanner.running) { this.wasRunning = true; this.scanner.stop(); } }
      else if (this.wasRunning) { this.wasRunning = false; this.startCamera(); }
    };
    document.addEventListener('visibilitychange', this.onVis);

    this.setMode(this.mode, true);
    if (cameraSupported()) this.startCamera();
    else this.showCamMessage(cameraError(), false);
  },

  unmount() {
    this.seq++;
    this.scanner && this.scanner.stop();
    document.removeEventListener('visibilitychange', this.onVis);
  },

  update() {
    this.paintTarget();
    this.paintSession();
    if (this.panel && this.panel.refresh) this.panel.refresh();
  },

  // ------------------------------------------------------------ kamera
  async startCamera() {
    $('#camstart', this.el).hidden = true;
    $('#cam', this.el).classList.remove('paused');
    $('[data-act="camtoggle"]', this.el).textContent = 'Durdur';
    this.setMsg('Kamera açılıyor…');
    await this.scanner.start();
    if (this.scanner.running) {
      this.setMsg('Barkodu çerçevenin içine getir');
      $('[data-act="torch"]', this.el).hidden = !this.scanner.torchSupported();
    }
  },
  showCamMessage(msg, retry) {
    const s = $('#camstart', this.el);
    if (!s) return;
    s.hidden = false;
    s.innerHTML = String(html`<p>${msg}</p>${retry ? html`<button class="btn" data-act="camstart">Kamerayı başlat</button>` : ''}`);
    this.setMsg('');
  },
  setMsg(m) { const e = $('#cammsg', this.el); if (e) e.textContent = m; },
  pauseScan(msg = 'Duraklatıldı') {
    this.scanner.pause();
    $('#cam', this.el).classList.add('paused');
    this.setMsg(msg);
  },
  resumeScan() {
    $('#cam', this.el).classList.remove('paused');
    this.scanner.resume();
    this.setMsg(this.mode === 'fill' ? 'Sıradaki kitabı okut (soldan sağa)' : 'Barkodu çerçevenin içine getir');
  },

  // ------------------------------------------------------------ mod / hedef
  setMode(mode, initial) {
    this.mode = mode;
    this.el.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    this.seq++;
    this.panel = null;
    $('#result', this.el).innerHTML = '';
    this.paintTarget();
    this.paintSession();
    if (!initial) this.resumeScan();
    if (mode === 'fill' && !loadTarget()) this.chooseTarget();
  },
  async chooseTarget() {
    const cur = loadTarget();
    const t = await pickLocation({ mode: 'target', initial: cur, title: 'Hangi bölme ve sıraya diziyorsun?' });
    if (t) { saveTarget({ caseId: t.caseId, cell: t.cell, row: t.row }); this.paintTarget(); this.paintSession(); }
  },
  paintTarget() {
    const bar = $('#targetbar', this.el);
    if (this.mode !== 'fill') { bar.innerHTML = ''; return; }
    const t = loadTarget();
    if (!t) {
      bar.innerHTML = String(html`<div class="target"><span class="grow">Önce hedef bölme ve sırayı seç</span>
        <button class="btn small" data-act="target">Seç</button></div>`);
      return;
    }
    const kase = M.getCase(app.config, t.caseId);
    const info = M.cellInfo(kase, t.cell);
    const n = M.rowBooks(app.index, t.caseId, t.cell, t.row).length;
    const rowBtns = [];
    if (info.depth > 1) for (let r = 1; r <= info.depth; r++) {
      rowBtns.push(html`<button class="btn small" data-act="row" data-row="${r}" style="${r === t.row ? 'background:var(--hl);color:#000' : ''}" aria-label="${r}. sıra">${r}</button>`);
    }
    bar.innerHTML = String(html`<div class="target">
      <span class="grow">Hedef: <b>${app.config.cases.length > 1 ? kase.name + ' · ' : ''}${t.cell}</b>${info.depth > 1 ? html` · <b>${M.rowName(t.row, info.depth)}</b>` : ''}<br>
        <small>${n} kitap · yeni okutulan en sağa eklenir</small></span>
      ${rowBtns}
      <button class="btn small" data-act="target">Değiştir</button>
    </div>`);
  },
  paintSession() {
    const box = $('#session', this.el);
    if (this.mode !== 'fill') { box.innerHTML = ''; return; }
    const t = loadTarget();
    const items = session.slice(-12).reverse().filter((s) => app.index.byId.has(s.id));
    const kase = t && M.getCase(app.config, t.caseId);
    box.innerHTML = String(html`
      ${t && kase ? html`<h3 style="margin-top:14px">${t.cell}${M.cellInfo(kase, t.cell).depth > 1 ? ` · ${t.row}. sıra` : ''} şu an:</h3>
        ${shelfRow(M.rowBooks(app.index, t.caseId, t.cell, t.row), M.cellInfo(kase, t.cell))}
        <div class="row" style="justify-content:flex-end;margin-top:6px"><a class="btn small ghost" href="#/bolme/${t.caseId}/${t.cell}">Bölmeyi düzenle →</a></div>` : ''}
      ${items.length ? html`<div class="card" style="margin-top:10px"><h3>Bu oturumda okutulanlar</h3><ul class="list session">
        ${items.map((s) => {
          const b = app.index.byId.get(s.id);
          return html`<li><span class="grow">${b.title || html`<span class="muted">${prettyIsbn(b.isbn)} — bilgi aranıyor…</span>`}</span>
            <span class="chip ${s.kind === 'moved' ? 'warn' : ''}">${s.kind === 'moved' ? 'taşındı' : M.shortLocation(b, app.index, app.config)}</span>
            <button class="btn small" data-act="undo" data-id="${s.id}">Geri al</button></li>`;
        })}</ul></div>` : ''}`);
  },

  // ------------------------------------------------------------ okuma
  async handle(isbn, source) {
    if (!isbn) return;
    const nowT = Date.now();
    if (source === 'camera' && this.recent.isbn === isbn && nowT - this.recent.at < 4000) {
      setTimeout(() => this.scanner.paused && !this.panel && this.resumeScan(), 300);
      return;
    }
    this.recent = { isbn, at: nowT };
    beep(true);
    if (this.mode === 'fill') return this.handleFill(isbn);
    return this.handleCheck(isbn);
  },

  async handleFill(isbn) {
    const t = loadTarget();
    if (!t) { this.pauseScan('Önce hedef seç'); await this.chooseTarget(); this.resumeScan(); return; }
    const copies = app.index.byIsbn.get(isbn) || [];
    const here = copies.find((b) => b.loc && b.loc.caseId === t.caseId && b.loc.cell === t.cell && b.loc.row === t.row);
    if (here) {
      const l = M.locate(here, app.index, app.config);
      toast(`Zaten bu sırada (${l.fromLeft}.): ${here.title || isbn}`);
      setTimeout(() => this.resumeScan(), 600);
      return;
    }
    if (copies.length) {
      this.pauseScan();
      const my = ++this.seq;
      const b = copies[0];
      const res = $('#result', this.el);
      res.innerHTML = String(html`<div class="card"><div class="notice warn"><b>Bu kitap zaten kayıtlı:</b>
        ${M.shortLocation(b, app.index, app.config, { withCase: app.config.cases.length > 1 })}</div>
        <div class="head">${cover(b)}<div><b>${b.title || isbn}</b><br><small>${authorsText(b)}</small></div></div>
        <div class="btns" style="margin-top:10px">
          <button class="btn primary" data-act="fill-move">Buraya taşı</button>
          <button class="btn" data-act="fill-copy">Yeni kopya olarak ekle</button>
          <button class="btn ghost" data-act="next">Atla</button></div></div>`);
      this.panel = {
        move: async () => {
          if (my !== this.seq) return;
          const prevLoc = b.loc ? { ...b.loc } : null;
          await placeBook(b.id, { ...t, after: 'end' });
          session.push({ id: b.id, isbn, kind: 'moved', prevLoc });
          this.afterFill();
        },
        copy: async () => { if (my === this.seq) { await this.addToTarget(isbn, t); this.afterFill(); } },
      };
      return;
    }
    await this.addToTarget(isbn, t);
    setTimeout(() => this.resumeScan(), 500);
  },
  async addToTarget(isbn, t) {
    const book = await addBook({ isbn }, { ...t, after: 'end' });
    session.push({ id: book.id, isbn, kind: 'new' });
    const l = M.locate(app.index.byId.get(book.id), app.index, app.config);
    toast(`Eklendi → ${t.cell}${l && l.depth > 1 ? ` · ${t.row}. sıra` : ''} · ${l ? l.fromLeft : '?'}. kitap`);
    this.paintTarget();
    this.paintSession();
    cachedLookup(isbn).then((info) => {
      if (info) updateBook(book.id, info);
      else if (app.index.byId.has(book.id)) toast(`${prettyIsbn(isbn)} için bilgi bulunamadı — sonra düzenleyebilirsin`);
    });
  },
  afterFill() {
    this.seq++;
    this.panel = null;
    $('#result', this.el).innerHTML = '';
    this.paintTarget();
    this.paintSession();
    this.resumeScan();
  },

  async handleCheck(isbn) {
    this.pauseScan('Okundu: ' + prettyIsbn(isbn));
    const my = ++this.seq;
    const res = $('#result', this.el);
    const copies = app.index.byIsbn.get(isbn) || [];
    if (copies.length) {
      this.renderExists(copies);
      return;
    }
    res.innerHTML = String(html`<div class="card"><div class="notice"><b>Bu kitap evde YOK.</b></div>
      <p class="muted">${prettyIsbn(isbn)} — bilgileri getiriliyor…</p></div>`);
    const info = await cachedLookup(isbn);
    if (my !== this.seq) return;
    this.renderNew({ isbn, ...(info || {}) }, !!info);
  },

  renderExists(copies) {
    const b = copies[0];
    const l = M.locate(b, app.index, app.config);
    $('#result', this.el).innerHTML = String(html`<div class="card found">
      <div class="notice ok"><b>✓ Bu kitap evde VAR${copies.length > 1 ? ` (${copies.length} kopya)` : ''}!</b></div>
      <div class="head">${cover(b)}<div class="grow"><b>${b.title || b.isbn}</b><br><small>${authorsText(b)}</small></div></div>
      ${b.lentTo ? html`<p class="notice warn" style="margin-top:10px">Şu an ödünçte: <b>${b.lentTo}</b></p>` : ''}
      ${l && !l.invalid ? html`<div class="suggest"><div class="big">${l.info.code}${l.depth > 1 ? ` · ${l.row}. sıra` : ''} · soldan ${l.fromLeft}.</div>
        <small>${l.cellDesc}${l.depth > 1 ? ' · ' + l.depthHint : ''}</small></div>` : html`<p class="muted">Rafta yeri kayıtlı değil.</p>`}
      <div class="btns">
        <a class="btn primary" href="#/kitap/${b.id}">📍 Tam konumu göster</a>
        <button class="btn" data-act="addcopy" data-isbn="${b.isbn}">+ Bir kopya daha ekle</button>
        <button class="btn ghost" data-act="next">Sıradaki ▸</button>
      </div></div>`);
    this.panel = { book: b };
  },

  renderNew(info, foundOnline) {
    const res = $('#result', this.el);
    const pseudo = { id: '__new', authors: [], categories: [], ...info };
    const sugg = M.suggestPlacements(pseudo, app.index, app.config);
    const best = sugg[0];
    const similar = info.title ? M.findSimilar(app.books, pseudo) : [];
    this.panel = { info, target: best ? { caseId: best.caseId, cell: best.cell, row: best.row, after: best.after } : null, reasons: best ? best.reasons : [] };
    const paint = () => {
      const p = this.panel;
      let suggestHtml = html`<p class="muted">Kitaplıkta uygun boş yer bulunamadı — konumsuz kaydedip sonra yerleştirebilirsin.</p>`;
      if (p.target) {
        const d = M.describeTarget({ ...p.target, bookId: '__new' }, app.index, app.config);
        const kase = M.getCase(app.config, p.target.caseId);
        const info2 = M.cellInfo(kase, p.target.cell);
        suggestHtml = html`<div class="suggest">
          <small>Önerilen yer</small>
          <div class="big">${d.title}</div>
          <div>${d.where}</div>
          ${p.reasons && p.reasons.length ? html`<small class="muted">${p.reasons.join(' · ')}</small>` : ''}
          <div style="margin-top:8px">${shelfRow(M.rowBooks(app.index, p.target.caseId, p.target.cell, p.target.row), info2, { ghostAfter: p.target.after, ghostTitle: info.title || 'YENİ' })}</div>
        </div>`;
      }
      res.innerHTML = String(html`<div class="card">
        <div class="notice"><b>Bu kitap evde YOK.</b>${foundOnline ? '' : html`<br><small>İnternette bilgisi bulunamadı (ISBN ${prettyIsbn(info.isbn)}).</small>`}</div>
        ${similar.length ? html`<div class="notice warn">⚠️ Ama benzer isimli bir kitap var (farklı baskı olabilir):
          ${similar.slice(0, 3).map((s) => html`<br><a href="#/kitap/${s.id}"><b>${s.title}</b></a> — ${M.shortLocation(s, app.index, app.config)}`)}</div>` : ''}
        ${info.title ? html`<div class="head">${cover(pseudo)}<div class="grow"><b>${info.title}</b>${info.subtitle ? html`<br><small>${info.subtitle}</small>` : ''}
          <br>${authorsText(info)}<br><small class="muted">${[info.publisher, info.year, info.pages ? info.pages + ' s.' : ''].filter(Boolean).join(' · ')}</small></div></div>`
          : html`<p>Bilgileri girersen ekleyebilirsin.</p>`}
        ${info.title ? suggestHtml : ''}
        <div class="btns" style="margin-top:6px">
          ${info.title
            ? html`${p.target ? html`<button class="btn ok big block" data-act="save">✓ Buraya koydum, kaydet</button>` : ''}
              <button class="btn" data-act="other">Başka yer seç</button>
              <button class="btn" data-act="editinfo">Bilgileri düzenle</button>
              <button class="btn" data-act="saveunplaced">Konumsuz kaydet</button>`
            : html`<button class="btn primary" data-act="editinfo">Bilgileri gir ve ekle</button>`}
          <button class="btn ghost" data-act="next">Vazgeç / Sıradaki ▸</button>
        </div></div>`);
    };
    this.panel.paint = paint;
    this.panel.refresh = paint;
    paint();
  },

  async act(a, t) {
    const p = this.panel;
    switch (a) {
      case 'camstart': return this.startCamera();
      case 'camtoggle':
        if (this.scanner.running) {
          this.scanner.stop();
          this.showCamMessage('Kamera durduruldu.', true);
          t.textContent = 'Başlat';
        } else this.startCamera();
        return;
      case 'torch':
        this.torch = !this.torch;
        await this.scanner.setTorch(this.torch).catch(() => toast('Fener açılamadı'));
        return;
      case 'target': return this.chooseTarget();
      case 'row': {
        const tg = loadTarget();
        saveTarget({ ...tg, row: Number(t.dataset.row) });
        this.paintTarget();
        this.paintSession();
        return;
      }
      case 'undo': {
        const i = session.findIndex((s) => s.id === t.dataset.id);
        if (i < 0) return;
        const s = session[i];
        session.splice(i, 1);
        if (s.kind === 'new') await removeBook(s.id);
        else await setLoc(s.id, s.prevLoc);
        toast('Geri alındı');
        this.paintSession();
        return;
      }
      case 'next':
        this.seq++;
        this.panel = null;
        $('#result', this.el).innerHTML = '';
        this.recent.at = Date.now(); // elden çekilene kadar aynı barkodu tekrar açma
        this.paintSession();
        return this.resumeScan();
      case 'fill-move': return p && p.move && p.move();
      case 'fill-copy': return p && p.copy && p.copy();
      case 'addcopy': {
        const isbn = t.dataset.isbn;
        const src = p && p.book;
        const info = src ? { title: src.title, subtitle: src.subtitle, authors: src.authors, publisher: src.publisher, year: src.year, pages: src.pages, cover: src.cover, categories: src.categories } : {};
        return this.renderNew({ isbn, ...info }, true);
      }
      case 'save': {
        if (!p || !p.target) return;
        const book = await addBook(p.info, p.target);
        toast('Kaydedildi → ' + M.shortLocation(app.index.byId.get(book.id), app.index, app.config));
        return this.act('next');
      }
      case 'saveunplaced': {
        if (!p) return;
        await addBook(p.info, null);
        toast('Kaydedildi (yerleştirilmemiş)');
        return this.act('next');
      }
      case 'other': {
        if (!p) return;
        const tg = await pickLocation({ book: { id: '__new', authors: [], ...p.info }, initial: p.target, title: 'Nereye koyuyorsun?' });
        if (tg) { p.target = tg; p.reasons = ['Senin seçimin']; p.paint(); }
        return;
      }
      case 'editinfo': {
        if (!p) return;
        const f = await editBook(p.info, { title: p.info.title ? 'Bilgileri düzenle' : 'Kitap bilgilerini gir' });
        if (f) this.renderNew({ ...p.info, ...f, isbn: f.isbn || p.info.isbn }, true);
        return;
      }
      case 'nobarcode': {
        this.pauseScan();
        const f = await editBook({}, { title: 'Barkodsuz kitap ekle' });
        if (!f) { this.resumeScan(); return; }
        if (this.mode === 'fill' && loadTarget()) {
          const tg = loadTarget();
          const book = await addBook(f, { ...tg, after: 'end' });
          session.push({ id: book.id, isbn: f.isbn, kind: 'new' });
          this.afterFill();
        } else {
          this.seq++;
          this.renderNew(f, true);
        }
        return;
      }
      default:
    }
  },
};
