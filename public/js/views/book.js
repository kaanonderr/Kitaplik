// Kitap detayı: tam konum tarifi (bölme → sıra → soldan kaçıncı → komşular) + görseller.

import { html, $, on, sheet, toast, confirmSheet } from '../ui.js';
import { app, placeBook, updateBook, removeBook, setLoc } from '../state.js';
import * as M from '../model.js';
import { prettyIsbn, isbn13to10 } from '../isbn.js';
import { lookupIsbnDetailed, LOOKUP_VERSION } from '../lookup.js';
import { cover, authorsText, caseGrid, depthDiagram, shelfRow, pickLocation, editBook, bookItem } from '../components.js';

function locationCard(book) {
  const l = M.locate(book, app.index, app.config);
  if (book.lentTo) {
    return html`<div class="notice warn"><b>Ödünçte: ${book.lentTo}</b>
      ${l && !l.invalid ? html`<br><small>Geri gelince yeri: ${l.info.code}${l.depth > 1 ? ` · ${l.row}. sıra` : ''} · ${l.fromLeft}. kitap</small>` : ''}
      <div class="btns" style="margin-top:8px"><button class="btn small ok" data-act="return">Geri geldi</button></div></div>`;
  }
  if (!l) {
    return html`<div class="notice"><b>Bu kitap henüz rafa yerleştirilmemiş.</b>
      <div class="btns" style="margin-top:8px"><button class="btn primary" data-act="move">Yer seç (öneri al)</button></div></div>`;
  }
  if (l.invalid) {
    return html`<div class="notice warn"><b>Konum geçersiz:</b> ${l.reason} (${book.loc.cell}, ${book.loc.row}. sıra).
      <div class="btns" style="margin-top:8px"><button class="btn primary" data-act="move">Yeni yer seç</button></div></div>`;
  }
  const multi = app.config.cases.length > 1;
  return html`<div class="card">
    <div class="row" style="justify-content:space-between;align-items:flex-start">
      <div><small class="muted">Konum kodu</small><div class="bigcode">${l.code}</div></div>
      <button class="btn small" data-act="move">Taşı</button>
    </div>
    <ol class="steps">
      ${multi ? html`<li><b>${l.kase.name}</b></li>` : ''}
      <li><b>${l.info.code}</b> bölmesi — ${l.cellDesc}${l.info.label ? html` <span class="chip gray">${l.info.label}</span>` : ''}</li>
      ${l.depth > 1 ? html`<li><b>${l.rowName}</b> — ${l.depthHint}</li>` : ''}
      <li><b>Soldan ${l.fromLeft}.</b> kitap <small class="muted">(sağdan ${l.fromRight}., sırada ${l.total} kitap)</small></li>
      ${l.left || l.right ? html`<li>${l.left ? html`Solunda: <b>“${l.left.title || l.left.isbn}”</b>` : 'Sıranın en solunda'}${
        l.right ? html`<br>Sağında: <b>“${l.right.title || l.right.isbn}”</b>` : html`<br>Sıranın en sağında`}</li>` : ''}
    </ol>
    <div class="sep"></div>
    <div class="where">
      ${caseGrid(l.kase, { mode: 'mini', highlight: l.info.code })}
      ${l.depth > 1 ? depthDiagram(l, book.id) : ''}
    </div>
    <p class="muted" style="margin:12px 0 6px;font-size:.85rem">${l.info.code}${l.depth > 1 ? ` · ${l.rowName}` : ''} — önden görünüm:</p>
    ${shelfRow(l.list, l.info, { meId: book.id })}
  </div>`;
}

export default {
  mount(el, params) {
    this.el = el;
    this.id = params[0];
    this.paint();
    on(el, 'click', '[data-act]', (e, t) => this.act(t.dataset.act));
    // Raf şeridini (sayfayı değil) yatayda kitabın sırtına kaydır
    requestAnimationFrame(() => {
      const me = el.querySelector('.spine.me');
      if (me) { const c = me.parentElement; c.scrollLeft = me.offsetLeft - c.offsetLeft - c.clientWidth / 2; }
    });
  },
  update() { this.paint(); },
  paint() {
    const el = this.el;
    const book = app.index.byId.get(this.id);
    if (!book) {
      el.innerHTML = String(html`<div class="empty"><p>Kitap bulunamadı (silinmiş olabilir).</p><a class="btn" href="#/">Aramaya dön</a></div>`);
      return;
    }
    const copies = (book.isbn ? app.index.byIsbn.get(book.isbn) || [] : []).filter((b) => b.id !== book.id);
    const similar = M.findSimilar(app.books, book).filter((b) => !copies.includes(b));
    el.innerHTML = String(html`
      <div class="row" style="margin-bottom:10px"><button class="btn small ghost" data-back>← Geri</button></div>
      <div class="card"><div class="row" style="align-items:flex-start;gap:14px">
        ${cover(book, 'lg')}
        <div class="grow">
          <h1>${book.title || 'Bilgisi eksik kitap'}</h1>
          ${book.subtitle ? html`<p class="muted" style="margin-top:-4px">${book.subtitle}</p>` : ''}
          <p><b>${authorsText(book)}</b></p>
          <p class="muted" style="font-size:.9rem">${[book.publisher, book.year, book.pages ? book.pages + ' sayfa' : ''].filter(Boolean).join(' · ')}</p>
          ${book.isbn ? html`<p class="muted" style="font-size:.85rem">ISBN ${prettyIsbn(book.isbn)}${isbn13to10(book.isbn) ? ' · ' + isbn13to10(book.isbn) : ''}</p>` : ''}
          ${book.barcode ? html`<p class="muted" style="font-size:.85rem">Barkod ${book.barcode}</p>` : ''}
          ${(book.categories || []).length ? html`<div class="chips">${book.categories.map((c) => html`<span class="chip gray">${c}</span>`)}</div>` : ''}
        </div>
      </div>
      ${book.note ? html`<p style="margin-top:10px">📝 ${book.note}</p>` : ''}
      ${!book.title ? html`<div class="notice warn" style="margin:10px 0 0">Bu kitabın bilgisi eksik${
        book.lookupStatus === 'notfound' ? ' — Google Books ve Open Library\'de kaydı yok' : ''}.
        <div class="btns" style="margin-top:8px">
          <button class="btn small primary" data-act="edit">Adını gir</button>
          ${book.isbn ? html`<button class="btn small" data-act="relookup">İnternette tekrar ara</button>` : ''}</div></div>` : ''}
      </div>
      ${locationCard(book)}
      <div class="btns" style="margin-bottom:14px">
        <button class="btn" data-act="edit">Düzenle</button>
        ${book.lentTo ? '' : html`<button class="btn" data-act="lend">Ödünç ver</button>`}
        ${book.loc ? html`<button class="btn" data-act="unplace">Raftan kaldır</button>` : ''}
        <button class="btn danger" data-act="delete">Sil</button>
      </div>
      ${copies.length ? html`<h3>Aynı kitaptan ${copies.length} kopya daha</h3><div class="list">${copies.map(bookItem)}</div>` : ''}
      ${similar.length ? html`<h3>Benzer isimli kitaplar</h3><div class="list">${similar.map(bookItem)}</div>` : ''}
      <p class="muted center" style="font-size:.78rem">Eklenme: ${new Date(book.addedAt || 0).toLocaleDateString('tr-TR')}${book.addedBy ? ' · ' + book.addedBy : ''}</p>
    `);
  },
  async act(a) {
    const book = app.index.byId.get(this.id);
    if (!book) return;
    if (a === 'move') {
      const t = await pickLocation({ book, title: book.loc ? 'Nereye taşıyorsun?' : 'Nereye koyuyorsun?' });
      if (t) {
        await placeBook(book.id, t);
        toast('Konum güncellendi: ' + M.shortLocation(app.index.byId.get(book.id), app.index, app.config));
      }
    } else if (a === 'relookup') {
      toast('Aranıyor…');
      const r = await lookupIsbnDetailed(book.isbn);
      if (r.status === 'found') { await updateBook(book.id, { ...r.info, lookupStatus: 'found', lookupVersion: LOOKUP_VERSION }); toast('Bilgiler bulundu ✓'); }
      else if (r.status === 'notfound') { await updateBook(book.id, { lookupStatus: 'notfound', lookupVersion: LOOKUP_VERSION }); toast('İnternette kaydı yok — adını elle gir', 3500); }
      else toast('Kitap bilgi servisine ulaşılamadı (kota). Biraz sonra tekrar dene.', 3500);
    } else if (a === 'edit') {
      const f = await editBook(book);
      if (f) { await updateBook(book.id, f); toast('Kaydedildi'); }
    } else if (a === 'lend') {
      const who = await sheet(String(html`<form data-f><h2>Kime ödünç verdin?</h2>
        <label class="field"><span>İsim</span><input name="who" required></label>
        <p class="muted" style="font-size:.85rem">Rafdaki yeri saklanır; geri gelince aynı yere koyarsın.</p>
        <div class="sheet-actions"><button type="button" class="btn" data-close>Vazgeç</button><button class="btn primary">Kaydet</button></div></form>`),
      (el, close) => {
        const f = $('[data-f]', el);
        setTimeout(() => f.who.focus(), 50);
        f.onsubmit = (e) => { e.preventDefault(); close(f.who.value.trim()); };
      });
      if (who) await updateBook(book.id, { lentTo: who, lentAt: Date.now() });
    } else if (a === 'return') {
      await updateBook(book.id, { lentTo: '', lentAt: null });
      toast(book.loc ? 'Yerine koy: ' + M.shortLocation({ ...book, lentTo: '' }, app.index, app.config) : 'Geri geldi');
    } else if (a === 'unplace') {
      if (await confirmSheet('Kitap raftan kaldırılsın mı? (Kayıt silinmez, “Yerleştirilmemiş” olarak kalır.)', { ok: 'Kaldır' })) {
        await setLoc(book.id, null);
      }
    } else if (a === 'delete') {
      if (await confirmSheet(`“${book.title || book.isbn}” tamamen silinsin mi?`, { ok: 'Sil', danger: true })) {
        await removeBook(book.id);
        toast('Silindi');
        location.hash = '#/';
      }
    }
  },
};
