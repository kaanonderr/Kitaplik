// Ortak görsel bileşenler: kapak, kitap satırı, kitaplık ızgarası, derinlik çizimi,
// raf (kitap sırtları), konum seçici ve kitap bilgi formu.

import { html, sheet, on, $, toast } from './ui.js';
import { app } from './state.js';
import * as M from './model.js';
import { normalizeIsbn, prettyIsbn } from './isbn.js';
import { searchOnline } from './lookup.js';

// ---------------------------------------------------------------- renkler / kapak

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function spineColor(book) {
  const h = hash((book.title || '') + (book.isbn || '') + book.id);
  return `hsl(${h % 360} ${30 + (h >> 9) % 30}% ${26 + (h >> 17) % 18}%)`;
}
function initials(title) {
  return (title || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toLocaleUpperCase('tr');
}

export function cover(book, cls = '') {
  return html`<span class="cover ${cls}" style="position:relative;background:${spineColor(book)}">${initials(book.title)}${
    book.cover
      ? html`<img src="${book.cover}" alt="" loading="lazy" referrerpolicy="no-referrer"
          style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit"
          onerror="this.remove()">`
      : ''
  }</span>`;
}

export function authorsText(b) {
  return (b.authors || []).join(', ');
}

export function locChip(book) {
  if (book.lentTo) return html`<span class="chip warn">Ödünçte: ${book.lentTo}</span>`;
  const l = M.locate(book, app.index, app.config);
  if (!l) return html`<span class="chip gray">Yerleştirilmemiş</span>`;
  if (l.invalid) return html`<span class="chip warn">${book.loc.cell} · geçersiz konum</span>`;
  const multi = app.config.cases.length > 1;
  return html`<span class="chip">${multi ? l.kase.name + ' · ' : ''}<span class="loc-code">${l.info.code}</span>${
    l.depth > 1 ? ` · ${l.row}. sıra` : ''} · ${l.fromLeft}. kitap</span>`;
}

export function bookItem(book) {
  return html`<a class="bookitem" href="#/kitap/${book.id}">
    ${cover(book)}
    <span class="meta">
      <span class="t">${book.title || html`<i class="muted">Bilgisi eksik — ${book.isbn ? 'ISBN ' + prettyIsbn(book.isbn) : 'barkod ' + (book.barcode || '?')}</i>`}</span>
      <span class="a">${authorsText(book)}</span>
      <span class="loc">${locChip(book)}</span>
    </span>
  </a>`;
}

// ---------------------------------------------------------------- kitaplık ızgarası (önden)

/**
 * mode: 'link' (bölmeye git), 'pick' (seçim butonu), 'mini' (sadece gösterim)
 */
export function caseGrid(kase, { mode = 'link', highlight = null, selected = null, cls = '', allowOff = false } = {}) {
  const cells = M.listCells(kase).map((info) => {
    const u = M.cellUsage(app.index, kase, info);
    const isHl = highlight === info.code;
    const isSel = selected === info.code;
    const classes = `cell${info.off ? ' off' : ''}${isHl ? ' hl' : ''}${isSel ? ' sel' : ''}`;
    if (mode === 'mini') return html`<div class="${classes}"><span class="code">${info.code}</span></div>`;
    const inner = html`
      <span class="row" style="justify-content:space-between"><span class="code">${info.code}</span>
        <span class="cnt">${info.off ? '' : u.count || ''}</span></span>
      ${info.label ? html`<span class="label">${info.label}</span>` : ''}
      ${info.off ? '' : html`<span class="bars">${[...u.rows].reverse().map(
        (r) => html`<span class="bar"><i class="${r.ratio >= 0.98 ? 'full' : ''}" style="width:${Math.min(100, Math.round(r.ratio * 100))}%"></i></span>`,
      )}</span>`}`;
    if (mode === 'pick') {
      return html`<button type="button" class="${classes}" data-cell="${info.code}" ${info.off && !allowOff ? 'disabled' : ''}
        aria-label="${info.code} bölmesi">${inner}</button>`;
    }
    return info.off
      ? html`<div class="${classes}" title="Kullanılmıyor">${inner}</div>`
      : html`<a class="${classes}" href="#/bolme/${kase.id}/${info.code}" aria-label="${info.code} bölmesi">${inner}</a>`;
  });
  return html`<div class="case ${mode === 'mini' ? 'mini' : ''} ${cls}" style="grid-template-columns:repeat(${kase.cols},1fr)">${cells}</div>`;
}

// ---------------------------------------------------------------- derinlik (üstten görünüm)

export function depthDiagram(l, bookId) {
  const lanes = [];
  for (let row = l.depth; row >= 1; row--) {
    const list = M.rowBooks(app.index, l.kase.id, l.info.code, row);
    const cap = l.info.widthMm;
    const label = row === 1 ? 'Ön' : row === l.depth ? 'Arka' : 'Orta';
    lanes.push(html`<div class="lane ${row === l.row ? 'target' : ''}">
      <span>${row}. ${label}</span>
      <div class="track">${list.map((b) => html`<i class="${b.id === bookId ? 'me' : ''}" style="width:${Math.max(0.6, (M.thicknessMm(b) / cap) * 100)}%"></i>`)}</div>
    </div>`);
  }
  return html`<div class="depth" aria-label="Bölmenin üstten görünümü">
    ${lanes}
    <div class="you">▲ üstten görünüm · sen buradasın (ön) ▼</div>
  </div>`;
}

// ---------------------------------------------------------------- raf sırası (kitap sırtları)

const MM = 1.05; // px / mm
/** Adı olmayan kitaplarda "?" yerine kodunun son haneleri */
export const spineLabel = (b) => b.title || (b.isbn ? '? …' + b.isbn.slice(-5) : b.barcode ? '? …' + b.barcode.slice(-5) : '?');
export function shelfRow(list, info, { meId = null, ghostAfter = undefined, ghostTitle = '' } = {}) {
  const spines = [];
  const ghost = html`<span class="spine ghost" style="width:${22 * MM}px">${ghostTitle || 'BURAYA'}</span>`;
  if (ghostAfter === 'start') spines.push(ghost);
  for (const b of list) {
    const w = Math.max(12, M.thicknessMm(b) * MM);
    const col = spineColor(b);
    spines.push(html`<a class="spine ${b.id === meId ? 'me' : ''}" href="#/kitap/${b.id}" title="${b.title}"
      style="width:${w}px;background:${col};color:#f6efe7;text-decoration:none">${spineLabel(b)}</a>`);
    if (ghostAfter === b.id) spines.push(ghost);
  }
  if (ghostAfter === 'end' || (ghostAfter && ghostAfter !== 'start' && !list.some((b) => b.id === ghostAfter))) spines.push(ghost);
  const u = M.rowUsage(list, info);
  return html`<div class="shelfrow">
    <div class="spines ${spines.length ? '' : 'empty'}">${spines.length ? spines : html`<span style="color:#a99;padding:0 8px;font-size:.85rem">Boş</span>`}</div>
    <div class="cap"><span>← sol</span><span>${list.length} kitap · ~%${Math.round(u.ratio * 100)} dolu</span><span>sağ →</span></div>
  </div>`;
}

// ---------------------------------------------------------------- konum seçici

/**
 * Konum seçici alt sayfası.
 * opts.book: (isteğe bağlı) yerleştirilecek kitap → öneriler gösterilir
 * opts.initial: { caseId, cell, row }
 * opts.mode: 'place' (pozisyon da seçilir) | 'target' (sadece bölme + sıra)
 * Döner: { caseId, cell, row, after } veya null
 */
export function pickLocation({ book = null, initial = null, mode = 'place', title = 'Yer seç' } = {}) {
  const sugg = book ? M.suggestPlacements(book, app.index, app.config) : [];
  const first = initial || (sugg[0] ? { caseId: sugg[0].caseId, cell: sugg[0].cell, row: sugg[0].row } : null);
  const st = {
    caseId: (first && first.caseId) || app.config.cases[0].id,
    cell: first ? first.cell : null,
    row: first ? first.row : 1,
    after: (initial && initial.after) || (sugg[0] && first && sugg[0].cell === first.cell && sugg[0].row === first.row ? sugg[0].after : 'end'),
  };

  const content = html`<div class="picker">
    <h2>${title}</h2>
    ${sugg.length ? html`<p class="muted" style="margin-top:0">Öneriler:</p>
      <div class="stack" style="margin-bottom:12px">${sugg.map((s, i) => {
        const d = M.describeTarget({ ...s, bookId: book.id }, app.index, app.config);
        return html`<button type="button" class="btn block small" data-sugg="${i}" style="justify-content:flex-start;text-align:left">
          <span class="grow"><b>${d.title}</b><br><small>${s.reasons.join(' · ')}</small></span></button>`;
      })}</div>` : ''}
    ${app.config.cases.length > 1 ? html`<label class="field"><span>Kitaplık</span>
      <select data-case>${app.config.cases.map((k) => html`<option value="${k.id}">${k.name}</option>`)}</select></label>` : ''}
    <div data-grid></div>
    <p class="center muted" style="margin:6px 0 10px;font-size:.85rem">Bölmeye dokun</p>
    <div data-rows></div>
    ${mode === 'place' ? html`<div data-pos style="margin-top:12px"></div>` : ''}
    <div class="sheet-actions">
      <button class="btn" data-close>Vazgeç</button>
      <button class="btn primary" data-ok>Tamam</button>
    </div>
  </div>`;

  return sheet(String(content), (el, close) => {
    const kase = () => M.getCase(app.config, st.caseId);
    function paint() {
      const k = kase();
      $('[data-grid]', el).innerHTML = String(caseGrid(k, { mode: 'pick', selected: st.cell }));
      const rowsEl = $('[data-rows]', el);
      if (!st.cell) { rowsEl.innerHTML = ''; } else {
        const info = M.cellInfo(k, st.cell);
        if (st.row > info.depth) st.row = info.depth;
        const btns = [];
        for (let r = 1; r <= info.depth; r++) {
          const list = M.rowBooks(app.index, k.id, st.cell, r).filter((b) => !book || b.id !== book.id);
          const u = M.rowUsage(list, info);
          btns.push(html`<button type="button" class="btn" data-row="${r}" aria-pressed="${st.row === r}">
            <span class="grow">${M.rowName(r, info.depth)}</span><small>${list.length} kitap · %${Math.round(u.ratio * 100)}</small></button>`);
        }
        rowsEl.innerHTML = String(html`<p style="margin:0 0 6px"><b>${st.cell}</b> <small>${M.cellDescription(info)}</small></p>
          <div class="rowpick">${btns}</div>`);
      }
      const posEl = $('[data-pos]', el);
      if (posEl) {
        if (!st.cell) { posEl.innerHTML = ''; } else {
          const list = M.rowBooks(app.index, st.caseId, st.cell, st.row).filter((b) => !book || b.id !== book.id);
          if (st.after !== 'start' && st.after !== 'end' && !list.some((b) => b.id === st.after)) st.after = 'end';
          posEl.innerHTML = String(html`<label class="field"><span>Sıradaki yeri</span>
            <select data-after>
              <option value="end" ${st.after === 'end' ? 'selected' : ''}>En sağa (sona)</option>
              <option value="start" ${st.after === 'start' ? 'selected' : ''}>En sola (başa)</option>
              ${list.map((b, i) => html`<option value="${b.id}" ${st.after === b.id ? 'selected' : ''}>${i + 1}. “${b.title || b.isbn}” kitabının sağına</option>`)}
            </select></label>
            ${shelfRow(list, M.cellInfo(kase(), st.cell), { ghostAfter: list.length ? st.after : 'end' })}`);
        }
      }
      $('[data-ok]', el).disabled = !st.cell;
    }
    paint();
    const caseSel = $('[data-case]', el);
    if (caseSel) {
      caseSel.value = st.caseId;
      caseSel.onchange = () => { st.caseId = caseSel.value; st.cell = null; st.after = 'end'; paint(); };
    }
    on(el, 'click', '[data-cell]', (e, t) => { st.cell = t.dataset.cell; st.after = 'end'; paint(); });
    on(el, 'click', '[data-row]', (e, t) => { st.row = Number(t.dataset.row); st.after = 'end'; paint(); });
    on(el, 'change', '[data-after]', (e, t) => { st.after = t.value; paint(); });
    on(el, 'click', '[data-sugg]', (e, t) => {
      const s = sugg[Number(t.dataset.sugg)];
      close({ caseId: s.caseId, cell: s.cell, row: s.row, after: s.after });
    });
    $('[data-ok]', el).onclick = () => st.cell && close({ caseId: st.caseId, cell: st.cell, row: st.row, after: st.after });
  });
}

// ---------------------------------------------------------------- kitap bilgi formu

const splitList = (s) => String(s || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean);

/** Kitap bilgisi düzenleme formu. Döner: alanlar veya null. */
export function editBook(initial = {}, { title = 'Kitap bilgileri' } = {}) {
  const b = { title: '', authors: [], publisher: '', year: '', pages: '', isbn: '', cover: '', categories: [], note: '', thicknessMm: '', ...initial };
  const content = html`<form data-form autocomplete="off">
    <h2>${title}</h2>
    <label class="field"><span>Kitap adı *</span><input name="title" required value="${b.title}" enterkeyhint="next"></label>
    <label class="field"><span>Yazar(lar) — virgülle ayır</span><input name="authors" value="${(b.authors || []).join(', ')}"></label>
    <div class="row" style="margin:-2px 0 12px"><button type="button" class="btn small" data-online>İnternette ara ve doldur</button></div>
    <div data-results></div>
    <div class="grid2">
      <label class="field"><span>Yayınevi</span><input name="publisher" value="${b.publisher}"></label>
      <label class="field"><span>Yıl</span><input name="year" inputmode="numeric" value="${b.year}"></label>
      <label class="field"><span>Sayfa sayısı</span><input name="pages" inputmode="numeric" value="${b.pages ?? ''}"></label>
      <label class="field"><span>Kalınlık (mm, boşsa tahmin)</span><input name="thicknessMm" inputmode="numeric" value="${b.thicknessMm ?? ''}"></label>
    </div>
    <label class="field"><span>ISBN</span><input name="isbn" inputmode="numeric" value="${b.isbn}"></label>
    <label class="field"><span>Tür / kategori — virgülle ayır</span><input name="categories" value="${(b.categories || []).join(', ')}"></label>
    <label class="field"><span>Kapak resmi adresi</span><input name="cover" type="url" value="${b.cover}"></label>
    <label class="field"><span>Not</span><textarea name="note" rows="2">${b.note}</textarea></label>
    <div class="sheet-actions"><button type="button" class="btn" data-close>Vazgeç</button><button class="btn primary">Kaydet</button></div>
  </form>`;

  return sheet(String(content), (el, close) => {
    const form = $('[data-form]', el);
    let found = [];
    form.onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const isbnRaw = String(f.get('isbn') || '').trim();
      const isbn = isbnRaw ? normalizeIsbn(isbnRaw) : '';
      if (isbnRaw && !isbn) { toast('ISBN geçersiz görünüyor'); return; }
      close({
        title: String(f.get('title')).trim(),
        authors: splitList(f.get('authors')),
        publisher: String(f.get('publisher')).trim(),
        year: String(f.get('year')).trim(),
        pages: Number(f.get('pages')) || null,
        thicknessMm: Number(f.get('thicknessMm')) || null,
        isbn: isbn || '',
        categories: splitList(f.get('categories')),
        cover: String(f.get('cover')).trim(),
        note: String(f.get('note')).trim(),
      });
    };
    $('[data-online]', el).onclick = async () => {
      const q = [form.title.value, form.authors.value].join(' ').trim();
      if (!q) { toast('Önce kitap adını yaz'); return; }
      const box = $('[data-results]', el);
      box.innerHTML = '<p class="muted">Aranıyor…</p>';
      try {
        found = await searchOnline(q);
      } catch {
        box.innerHTML = '<p class="muted">İnternete ulaşılamadı.</p>';
        return;
      }
      box.innerHTML = found.length
        ? String(html`<ul class="list">${found.map((r, i) => html`<li><button type="button" class="bookitem btn block" data-pick="${i}" style="justify-content:flex-start;text-align:left">
            ${cover(r)}<span class="meta"><span class="t">${r.title}</span><span class="a">${authorsText(r)} · ${r.publisher} ${r.year}</span></span></button></li>`)}</ul>`)
        : '<p class="muted">Sonuç yok.</p>';
    };
    on(el, 'click', '[data-pick]', (e, t) => {
      const r = found[Number(t.dataset.pick)];
      form.title.value = r.title;
      form.authors.value = (r.authors || []).join(', ');
      form.publisher.value = r.publisher || form.publisher.value;
      form.year.value = r.year || form.year.value;
      form.pages.value = r.pages || form.pages.value;
      form.cover.value = r.cover || form.cover.value;
      form.categories.value = (r.categories || []).join(', ');
      if (!form.isbn.value && r.isbn) form.isbn.value = r.isbn;
      $('[data-results]', el).innerHTML = '';
      toast('Bilgiler dolduruldu');
    });
    setTimeout(() => { if (!b.title) form.title.focus(); }, 50);
  });
}
