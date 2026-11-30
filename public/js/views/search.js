// Ana ekran: arama + barkod okutma kısayolu + özet.

import { html, $, on } from '../ui.js';
import { app } from '../state.js';
import * as M from '../model.js';
import { bookItem } from '../components.js';
import { repairState, subscribeRepair, runRepair, missingInfoBooks } from '../repair.js';

const FILTERS = {
  all: { name: 'Tümü', fn: () => true },
  unplaced: { name: 'Yerleştirilmemiş', fn: (b) => !b.loc && !b.lentTo },
  lent: { name: 'Ödünçte', fn: (b) => !!b.lentTo },
  missing: { name: 'Bilgisi eksik', fn: (b) => !b.title },
};

let lastQuery = '';

export default {
  mount(el, params, query) {
    const filter = FILTERS[query.get('f')] ? query.get('f') : 'all';
    el.innerHTML = String(html`
      <div class="searchbox">
        <input type="search" id="q" placeholder="Kitap, yazar, yayınevi veya ISBN ara…" value="${lastQuery}"
          autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="Ara">
      </div>
      <div id="repair"></div>
      <div id="top"></div>
      <div class="chips" style="margin-bottom:10px" id="filters">
        ${Object.entries(FILTERS).map(([k, f]) => html`<button class="chip" data-f="${k}" aria-pressed="${k === filter}">${f.name}</button>`)}
      </div>
      <div id="results"></div>`);
    const input = $('#q', el);
    let current = filter;
    const paint = () => {
      const q = input.value.trim();
      lastQuery = input.value;
      const pool = app.books.filter(FILTERS[current].fn);
      const top = $('#top', el);
      if (!q && current === 'all') {
        const s = M.libraryStats(app.index, app.config);
        top.innerHTML = String(html`
          <a class="btn primary big block" href="#/okut" style="margin-bottom:12px">
            <svg viewBox="0 0 24 24"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13 8v8M17 8v8"/></svg>
            Barkod okut — var mı, nerede?</a>
          <div class="stats">
            <div class="stat"><b>${s.total}</b><span>kitap</span></div>
            <div class="stat"><b>${s.placed}</b><span>yerinde</span></div>
            <div class="stat"><b>${s.cells}</b><span>bölme</span></div>
          </div>`);
      } else top.innerHTML = '';
      const res = $('#results', el);
      let list;
      let headline = '';
      if (q) {
        list = M.searchBooks(pool, q);
        headline = list.length ? `${list.length} sonuç` : '';
      } else if (current !== 'all') {
        list = pool.slice().sort((a, b) => M.collator.compare(a.title || '', b.title || ''));
        headline = `${list.length} kitap`;
      } else {
        list = pool.slice().sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)).slice(0, 30);
        headline = list.length ? 'Son eklenenler' : '';
      }
      if (!list.length) {
        res.innerHTML = String(q
          ? html`<div class="empty"><p><b>“${q}”</b> bulunamadı.</p><p>Kitap evde yok gibi görünüyor.<br>
              Elindeyse barkodunu okutarak ekleyebilirsin.</p>
              <a class="btn" href="#/okut">Barkod okut</a></div>`
          : app.books.length
            ? html`<div class="empty">Bu listede kitap yok.</div>`
            : html`<div class="empty"><p><b>Henüz kitap yok.</b></p>
                <p>Başlamak için <b>Okut</b> sekmesinde <b>“Rafa diz”</b> modunu seç,<br>bir bölme ve sıra seç, sonra kitapları soldan sağa okut.</p>
                <a class="btn primary" href="#/okut?mod=diz">Rafa dizmeye başla</a></div>`);
        return;
      }
      res.innerHTML = String(html`<p class="muted" style="margin:0 0 8px;font-size:.85rem">${headline}</p>
        <div class="list">${list.slice(0, 200).map(bookItem)}</div>
        ${list.length > 200 ? html`<p class="muted center">İlk 200 sonuç gösteriliyor, aramayı daralt.</p>` : ''}`);
    };
    input.addEventListener('input', paint);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = $('#results .bookitem', el);
        if (first && M.searchBooks(app.books, input.value).length === 1) location.hash = first.getAttribute('href');
        input.blur();
      }
    });
    on(el, 'click', '[data-f]', (e, t) => {
      current = t.dataset.f;
      el.querySelectorAll('#filters [data-f]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.f === current)));
      paint();
      paintRepair();
    });
    const paintRepair = () => {
      const box = $('#repair', el);
      if (!box) return;
      const missing = missingInfoBooks();
      const r = repairState;
      if (r.running) {
        box.innerHTML = String(html`<div class="notice">Eksik kitap bilgileri internetten tamamlanıyor… <b>${r.done}/${r.total}</b>
          ${r.fixed ? html` · <b>${r.fixed}</b> tamamlandı` : ''}</div>`);
      } else if (missing.length && (current === 'missing' || r.total)) {
        const noIsbn = missing.filter((b) => !b.isbn).length;
        box.innerHTML = String(html`<div class="notice ${r.stoppedForQuota ? 'warn' : ''}">
          ${r.total ? html`Son deneme: <b>${r.fixed}</b> kitap tamamlandı${r.notFound ? html`, <b>${r.notFound}</b> kitap internette yok` : ''}.<br>` : ''}
          ${r.stoppedForQuota ? html`Kitap bilgi servisi şu an cevap vermiyor (kota). Uygulama sonra kendiliğinden tekrar dener.<br>` : ''}
          <b>${missing.length}</b> kitabın bilgisi eksik${noIsbn ? html` (${noIsbn} tanesi ISBN'siz)` : ''}. İnternette olmayanların adını kitaba dokunup <b>Düzenle</b>'den girebilirsin.
          <div class="btns" style="margin-top:8px"><button class="btn small" data-act="repair">İnternette tekrar ara</button>
          ${current !== 'missing' ? html`<button class="btn small" data-f="missing">Listeyi göster</button>` : ''}</div></div>`);
      } else box.innerHTML = '';
    };
    this.unRepair = subscribeRepair(paintRepair);
    on(el, 'click', '[data-act="repair"]', () => runRepair({ force: true }));
    paint();
    paintRepair();
    this.paintRepair = paintRepair;
    this.paint = paint;
    if (matchMedia('(pointer: fine)').matches) input.focus();
  },
  update() { this.paint && this.paint(); this.paintRepair && this.paintRepair(); },
  unmount() { this.unRepair && this.unRepair(); },
};
