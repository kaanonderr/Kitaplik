// Kitaplık görünümü (bütün bölmeler) ve bölme detayı (sıralar, kitap sırası, yeniden sıralama).

import { html, $, on, toast } from '../ui.js';
import { app, shiftBook, reverseRow, placeBook } from '../state.js';
import * as M from '../model.js';
import { caseGrid, shelfRow, pickLocation, bookItem } from '../components.js';

export const shelfView = {
  mount(el, params) {
    this.el = el;
    this.caseId = params[0] || (this.caseId && M.getCase(app.config, this.caseId) ? this.caseId : app.config.cases[0].id);
    this.paint();
  },
  update() { this.paint(); },
  paint() {
    const kase = M.getCase(app.config, this.caseId) || app.config.cases[0];
    const s = M.libraryStats(app.index, app.config);
    this.el.innerHTML = String(html`
      ${app.config.cases.length > 1 ? html`<div class="chips" style="margin-bottom:10px">${app.config.cases.map((k) =>
        html`<a class="chip ${k.id === kase.id ? '' : 'gray'}" href="#/raf/${k.id}">${k.name}</a>`)}</div>` : ''}
      <div class="row" style="justify-content:space-between;margin-bottom:8px">
        <h1 style="margin:0">${kase.name}</h1>
        <a class="btn small" href="#/ayarlar">Düzenle</a>
      </div>
      <p class="muted" style="margin-top:0;font-size:.85rem">Satırlar yukarıdan aşağı <b>A, B, C…</b>, sütunlar soldan sağa <b>1, 2, 3…</b>
        Çubuklar her bölmedeki sıraların doluluğu (üstteki = en arka).</p>
      ${caseGrid(kase, { mode: 'link' })}
      <div class="btns" style="margin-top:14px">
        <a class="btn" href="#/etiketler">🏷️ Bölme etiketlerini yazdır</a>
        <a class="btn" href="#/okut?mod=diz">Rafa diz</a>
      </div>
      ${s.unplaced ? html`<div class="card" style="margin-top:14px"><h2>Yerleştirilmemiş kitaplar (${s.unplaced})</h2>
        <div class="list">${app.index.unplaced.filter((b) => !b.lentTo).slice(0, 20).map(bookItem)}</div>
        ${s.unplaced > 20 ? html`<a href="#/?f=unplaced">Tümünü gör →</a>` : ''}</div>` : ''}
    `);
  },
};

export const cellView = {
  mount(el, params) {
    this.el = el;
    this.caseId = params[0];
    this.cell = params[1];
    this.paint();
    on(el, 'click', '[data-act]', (e, t) => this.act(t.dataset.act, t.dataset));
  },
  update() { this.paint(); },
  paint() {
    const kase = M.getCase(app.config, this.caseId);
    if (!kase) { this.el.innerHTML = '<div class="empty">Kitaplık bulunamadı.</div>'; return; }
    const info = M.cellInfo(kase, this.cell);
    const sections = [];
    for (let row = 1; row <= info.depth; row++) {
      const list = M.rowBooks(app.index, kase.id, info.code, row);
      sections.push(html`<section class="rowsec card">
        <h3><span>${M.rowName(row, info.depth)}</span>
          <a class="btn small" href="#/okut?mod=diz&k=${kase.id}&b=${info.code}&s=${row}">+ Okutarak ekle</a></h3>
        ${row > 1 ? html`<small class="muted">${M.depthHint(row, info.depth)}</small>` : ''}
        <div style="margin-top:8px">${shelfRow(list, info)}</div>
        ${list.length ? html`<ol class="olist">${list.map((b, i) => html`<li>
            <span class="n">${i + 1}.</span>
            <a href="#/kitap/${b.id}">${b.title || html`<i class="muted">ISBN ${b.isbn}</i>`}<span class="a">${(b.authors || []).join(', ')}${b.lentTo ? ' · ödünçte: ' + b.lentTo : ''}</span></a>
            <button class="iconbtn" data-act="left" data-id="${b.id}" ${i === 0 ? 'disabled' : ''} aria-label="Sola kaydır">▲</button>
            <button class="iconbtn" data-act="right" data-id="${b.id}" ${i === list.length - 1 ? 'disabled' : ''} aria-label="Sağa kaydır">▼</button>
            <button class="iconbtn" data-act="move" data-id="${b.id}" aria-label="Taşı">⇄</button>
          </li>`)}</ol>
          <div class="btns" style="margin-top:8px"><button class="btn small" data-act="reverse" data-row="${row}">Sırayı ters çevir</button></div>`
          : html`<p class="muted">Bu sıra boş.</p>`}
      </section>`);
    }
    this.el.innerHTML = String(html`
      <div class="row" style="margin-bottom:10px"><a class="btn small ghost" href="#/raf/${kase.id}">← ${kase.name}</a></div>
      <div class="row" style="align-items:flex-start;gap:14px;margin-bottom:12px">
        ${caseGrid(kase, { mode: 'mini', highlight: info.code, cls: 'mini' })}
        <div class="grow">
          <h1 class="bigcode" style="margin:0">${info.code}</h1>
          <p style="margin:0">${M.cellDescription(info)}</p>
          ${info.label ? html`<span class="chip gray">${info.label}</span>` : ''}
          <p class="muted" style="font-size:.85rem">${info.depth} sıra derin · ~${Math.round(info.widthMm / 10)} cm genişlik</p>
        </div>
      </div>
      ${info.off ? html`<div class="notice warn">Bu bölme “kullanılmıyor” olarak işaretli (Ayarlar).</div>` : ''}
      <p class="muted" style="font-size:.85rem">Liste soldan sağa sıralıdır: ▲ sola, ▼ sağa kaydırır.</p>
      ${sections}`);
  },
  async act(a, d) {
    const book = d.id && app.index.byId.get(d.id);
    if (a === 'left' && book) await shiftBook(book, -1);
    else if (a === 'right' && book) await shiftBook(book, +1);
    else if (a === 'reverse') { await reverseRow(this.caseId, this.cell, Number(d.row)); toast('Sıra ters çevrildi'); }
    else if (a === 'move' && book) {
      const t = await pickLocation({ book, initial: { ...book.loc, after: undefined }, title: `“${book.title}” nereye?` });
      if (t) { await placeBook(book.id, t); toast('Taşındı → ' + M.shortLocation(app.index.byId.get(book.id), app.index, app.config)); }
    }
  },
};
