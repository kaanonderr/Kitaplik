// Kitaplık mantığı (saf fonksiyonlar, tarayıcı ve Node'da test edilebilir).
//
// Konum modeli:
//   Kitaplık (case)  →  Bölme (cell, ör. "C2": yukarıdan 3. kat, soldan 2. bölme)
//                    →  Sıra (row, derinlik: 1 = en ön, 2 = arkası, 3 = en arka)
//                    →  Pozisyon (sıra içindeki soldan sıra numarası)
//
// Kitap: { id, isbn, title, authors[], publisher, year, pages, cover, categories[],
//          loc: { caseId, cell, row, pos } | null, lentTo, note, thicknessMm, addedAt, updatedAt }

import { norm, titleKey } from './text.js';
import { digitsOf, looksLikeIsbnQuery, normalizeIsbn } from './isbn.js';

export const DEFAULT_WIDTH_MM = 330; // IKEA Kallax iç genişliği ≈ 33 cm
export const collator = new Intl.Collator('tr', { sensitivity: 'base', numeric: true });

export function defaultConfig() {
  return {
    version: 1,
    cases: [
      { id: 'k1', name: 'Salon kitaplığı', rows: 5, cols: 5, depth: 3, widthMm: DEFAULT_WIDTH_MM, cells: {} },
    ],
  };
}

export function newCase(config) {
  let n = config.cases.length + 1;
  while (config.cases.some((c) => c.id === 'k' + n)) n++;
  return { id: 'k' + n, name: `Kitaplık ${n}`, rows: 4, cols: 4, depth: 2, widthMm: DEFAULT_WIDTH_MM, cells: {} };
}

// ---------------------------------------------------------------- hücreler

export const rowLetter = (r) => String.fromCharCode(65 + r); // 0 → A
export const cellCode = (r, c) => `${rowLetter(r)}${c + 1}`;

export function parseCell(code) {
  const m = /^([A-Z])(\d{1,2})$/.exec(String(code || ''));
  return m ? { r: m[1].charCodeAt(0) - 65, c: Number(m[2]) - 1 } : null;
}

export function getCase(config, caseId) {
  return config.cases.find((c) => c.id === caseId) || null;
}

export function cellInfo(kase, code) {
  const p = parseCell(code);
  const o = (kase.cells && kase.cells[code]) || {};
  const exists = !!p && p.r < kase.rows && p.c < kase.cols;
  return {
    code,
    r: p ? p.r : -1,
    c: p ? p.c : -1,
    exists,
    depth: Math.max(1, Number(o.depth) || Number(kase.depth) || 1),
    off: !!o.off,
    label: o.label || '',
    widthMm: Number(o.widthMm) || Number(kase.widthMm) || DEFAULT_WIDTH_MM,
  };
}

export function listCells(kase) {
  const out = [];
  for (let r = 0; r < kase.rows; r++) for (let c = 0; c < kase.cols; c++) out.push(cellInfo(kase, cellCode(r, c)));
  return out;
}

export function rowName(row, depth) {
  if (depth <= 1) return 'Tek sıra';
  if (row === 1) return '1. sıra (en ön)';
  if (row === depth) return `${row}. sıra (en arka)`;
  return `${row}. sıra (orta)`;
}

export function depthHint(row, depth) {
  if (depth <= 1 || row <= 1) return 'En önde — direkt görünüyor.';
  const n = row - 1;
  return n === 1
    ? 'Arkada: önündeki 1. sıradaki kitapları çekmen gerekiyor.'
    : `Arkada: önündeki ${n} sırayı (1–${n}. sıralar) çekmen gerekiyor.`;
}

export function cellDescription(info) {
  return `yukarıdan ${info.r + 1}. kat, soldan ${info.c + 1}. bölme`;
}

// ---------------------------------------------------------------- indeks

export const rowKey = (caseId, cell, row) => `${caseId}|${cell}|${row}`;

export function buildIndex(books) {
  const rows = new Map();
  const byIsbn = new Map();
  const byBarcode = new Map();
  const byId = new Map();
  const unplaced = [];
  for (const b of books) {
    byId.set(b.id, b);
    if (b.isbn) {
      if (!byIsbn.has(b.isbn)) byIsbn.set(b.isbn, []);
      byIsbn.get(b.isbn).push(b);
    }
    if (b.barcode) {
      if (!byBarcode.has(b.barcode)) byBarcode.set(b.barcode, []);
      byBarcode.get(b.barcode).push(b);
    }
    if (b.loc && b.loc.cell) {
      const k = rowKey(b.loc.caseId, b.loc.cell, b.loc.row);
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k).push(b);
    } else unplaced.push(b);
  }
  for (const list of rows.values()) {
    list.sort((a, b) => (a.loc.pos ?? 0) - (b.loc.pos ?? 0) || (a.addedAt || 0) - (b.addedAt || 0));
  }
  return { rows, byIsbn, byBarcode, byId, unplaced, books };
}

export const rowBooks = (index, caseId, cell, row) => index.rows.get(rowKey(caseId, cell, row)) || [];

// ---------------------------------------------------------------- kalınlık / doluluk

/** Kitap kalınlığı tahmini (mm). Sayfa sayısından: ~0,06 mm/sayfa + kapak. */
export function thicknessMm(book) {
  if (Number(book.thicknessMm) > 0) return Number(book.thicknessMm);
  const p = Number(book.pages);
  if (p > 0) return Math.min(90, Math.max(6, Math.round(p * 0.06 + 4)));
  return 22;
}

export function rowUsage(list, info) {
  const used = list.reduce((s, b) => s + thicknessMm(b), 0);
  const cap = info.widthMm;
  return { used, cap, free: cap - used, ratio: cap ? used / cap : 0, count: list.length };
}

export function cellUsage(index, kase, info) {
  const rows = [];
  for (let row = 1; row <= info.depth; row++) rows.push(rowUsage(rowBooks(index, kase.id, info.code, row), info));
  const count = rows.reduce((s, r) => s + r.count, 0);
  const ratio = rows.length ? rows.reduce((s, r) => s + Math.min(1, r.ratio), 0) / rows.length : 0;
  return { rows, count, ratio };
}

// ---------------------------------------------------------------- konum tarifi

export function locate(book, index, config) {
  if (!book || !book.loc || !book.loc.cell) return null;
  const { caseId, cell, row } = book.loc;
  const kase = getCase(config, caseId);
  if (!kase) return { invalid: true, reason: 'Kitaplık bulunamadı', loc: book.loc };
  const info = cellInfo(kase, cell);
  const list = rowBooks(index, caseId, cell, row);
  const i = list.findIndex((b) => b.id === book.id);
  const invalid = !info.exists || row > info.depth || row < 1;
  return {
    invalid,
    reason: invalid ? 'Bu konum kitaplık ayarlarında artık yok' : '',
    kase,
    info,
    row,
    depth: info.depth,
    list,
    index: i,
    fromLeft: i + 1,
    fromRight: list.length - i,
    total: list.length,
    left: i > 0 ? list[i - 1] : null,
    right: i >= 0 && i < list.length - 1 ? list[i + 1] : null,
    code: `${cell}-${row}-${i + 1}`,
    rowName: rowName(row, info.depth),
    depthHint: depthHint(row, info.depth),
    cellDesc: info.exists ? cellDescription(info) : '',
  };
}

export function shortLocation(book, index, config, { withCase } = {}) {
  const l = locate(book, index, config);
  if (!l) return book.lentTo ? `Ödünçte: ${book.lentTo}` : 'Yerleştirilmemiş';
  if (l.invalid) return `${book.loc.cell} · ? (geçersiz konum)`;
  const parts = [];
  if (withCase) parts.push(l.kase.name);
  parts.push(l.info.code);
  if (l.depth > 1) parts.push(`${l.row}. sıra`);
  parts.push(`${l.fromLeft}. kitap`);
  return parts.join(' · ');
}

// ---------------------------------------------------------------- yerleştirme önerisi

function sharedAuthor(a, b) {
  const as = (a.authors || []).map(norm).filter(Boolean);
  if (!as.length) return false;
  return (b.authors || []).some((x) => as.includes(norm(x)));
}

/**
 * Yeni (veya taşınacak) kitap için en uygun yerleri önerir.
 * Öncelik: aynı yazarın kitaplarının yanı → bölme teması (etiket) eşleşmesi → boş yeri olan sıra.
 * Ön sırada kitap varken arkaya koymak cezalandırılır; boş bölmelerde önce arka sıra doldurulur.
 */
export function suggestPlacements(book, index, config, { limit = 4 } = {}) {
  const t = thicknessMm(book);
  const cats = [...(book.categories || []), book.genre || ''].map(norm).filter(Boolean);
  const bestPerCell = new Map();
  config.cases.forEach((kase, caseOrder) => {
    for (const info of listCells(kase)) {
      if (info.off) continue;
      const lists = [];
      for (let row = 1; row <= info.depth; row++) {
        lists.push(rowBooks(index, kase.id, info.code, row).filter((b) => b.id !== book.id));
      }
      const cellHasAuthor = lists.some((l) => l.some((b) => sharedAuthor(book, b)));
      const label = norm(info.label);
      const themeMatch = !!label && cats.some((c) => c.includes(label) || label.includes(c));
      for (let row = 1; row <= info.depth; row++) {
        const list = lists[row - 1];
        const usage = rowUsage(list, info);
        if (usage.free < t) continue;
        let score = 0;
        const reasons = [];
        let after = 'end';
        let authorIdx = -1;
        list.forEach((b, i) => { if (sharedAuthor(book, b)) authorIdx = i; });
        if (authorIdx >= 0) {
          score += 100;
          after = list[authorIdx].id;
          reasons.push(`Aynı yazarın kitaplarının yanında (${(book.authors || [])[0] || ''})`);
        } else if (cellHasAuthor) {
          score += 50;
          reasons.push('Aynı yazarın kitapları bu bölmede');
        }
        if (themeMatch) {
          score += 40;
          reasons.push(`Bölme teması: ${info.label}`);
        }
        const frontFilled = lists.slice(0, row - 1).filter((l) => l.length).length;
        score -= 15 * frontFilled;
        if (frontFilled === 0 && usage.count === 0) score += row * 0.5; // boş bölmede önce arkayı doldur
        score += usage.count ? 10 * usage.ratio : -2;
        if (!reasons.length) {
          const fits = Math.floor(usage.free / t);
          reasons.push(usage.count ? `Boş yer var (yaklaşık ${fits} kitaplık)` : 'Boş sıra');
        }
        const cand = {
          caseId: kase.id, cell: info.code, row, after, score, reasons,
          free: usage.free, count: usage.count, order: caseOrder * 10000 + info.r * 100 + info.c,
        };
        const key = kase.id + '|' + info.code;
        const prev = bestPerCell.get(key);
        if (!prev || cand.score > prev.score) bestPerCell.set(key, cand);
      }
    }
  });
  return [...bestPerCell.values()]
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit);
}

/** Hedefin sözlü tarifi: "C2 · 1. sıra · en sağa (X kitabının sağına)" */
export function describeTarget(target, index, config) {
  const kase = getCase(config, target.caseId);
  const info = cellInfo(kase, target.cell);
  const list = rowBooks(index, target.caseId, target.cell, target.row).filter((b) => b.id !== target.bookId);
  let where;
  if (!list.length) where = 'sıra boş, ilk kitap';
  else if (target.after === 'start') where = `en sola (“${list[0].title}” kitabının soluna)`;
  else if (target.after && target.after !== 'end') {
    const i = list.findIndex((b) => b.id === target.after);
    const b = list[i];
    where = b ? `“${b.title}” kitabının sağına (soldan ${i + 2}.)` : 'en sağa';
  } else where = `en sağa (“${list[list.length - 1].title}” kitabının sağına)`;
  const parts = [];
  if (config.cases.length > 1) parts.push(kase.name);
  parts.push(info.code);
  if (info.depth > 1) parts.push(rowName(target.row, info.depth));
  return { title: parts.join(' · '), where };
}

// ---------------------------------------------------------------- sıra numaralandırma

function sameLoc(a, b) {
  return !!a && a.caseId === b.caseId && a.cell === b.cell && a.row === b.row && a.pos === b.pos;
}

/** Verilen id sırasına göre konum yamaları üretir (sadece değişenler). */
export function renumber(ids, base, index) {
  const patches = [];
  ids.forEach((id, i) => {
    const loc = { caseId: base.caseId, cell: base.cell, row: base.row, pos: i + 1 };
    const b = index.byId.get(id);
    if (!b || !sameLoc(b.loc, loc)) patches.push({ id, loc });
  });
  return patches;
}

/**
 * Kitabı hedefe yerleştirmek için gereken konum yamaları.
 * target: { caseId, cell, row, after: 'start' | 'end' | <kitap id> }
 */
export function planPlacement(index, bookId, target) {
  const list = rowBooks(index, target.caseId, target.cell, target.row).filter((b) => b.id !== bookId);
  let at = list.length;
  if (target.after === 'start') at = 0;
  else if (target.after && target.after !== 'end') {
    const i = list.findIndex((b) => b.id === target.after);
    if (i >= 0) at = i + 1;
  }
  const ids = list.map((b) => b.id);
  ids.splice(at, 0, bookId);
  return renumber(ids, target, index);
}

/** Sıra içinde bir kitabı delta kadar kaydır (-1 sola, +1 sağa). */
export function planShift(index, book, delta) {
  const { caseId, cell, row } = book.loc;
  const ids = rowBooks(index, caseId, cell, row).map((b) => b.id);
  const i = ids.indexOf(book.id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= ids.length) return [];
  [ids[i], ids[j]] = [ids[j], ids[i]];
  return renumber(ids, book.loc, index);
}

export function planReverse(index, caseId, cell, row) {
  const ids = rowBooks(index, caseId, cell, row).map((b) => b.id).reverse();
  return renumber(ids, { caseId, cell, row }, index);
}

// ---------------------------------------------------------------- arama

const searchCache = new WeakMap();
function searchFields(b) {
  let f = searchCache.get(b);
  if (!f) {
    f = {
      title: norm([b.title, b.subtitle].filter(Boolean).join(' ')),
      authors: norm((b.authors || []).join(' ')),
      other: norm([b.publisher, b.note, b.lentTo, (b.categories || []).join(' '), b.series].filter(Boolean).join(' ')),
      code: b.loc ? norm(b.loc.cell) : '',
    };
    searchCache.set(b, f);
  }
  return f;
}

function wordMatch(hay, tok) {
  if (!hay) return 0;
  if ((' ' + hay).includes(' ' + tok)) return 2; // kelime başı
  if (hay.includes(tok)) return 1;
  return 0;
}

export function searchBooks(books, query) {
  const q = norm(query);
  if (!q) return [];
  const toks = q.split(' ');
  const out = [];
  const isbnQ = looksLikeIsbnQuery(query) ? digitsOf(query) : null;
  const isbnQ13 = isbnQ ? normalizeIsbn(isbnQ) : null;
  for (const b of books) {
    let score = 0;
    if (isbnQ && ((b.isbn && (b.isbn.includes(isbnQ) || b.isbn === isbnQ13)) || (b.barcode && b.barcode.includes(isbnQ)))) score = 1000;
    else {
      const f = searchFields(b);
      let ok = true;
      for (const t of toks) {
        const s = Math.max(wordMatch(f.title, t) * 3, wordMatch(f.authors, t) * 2.5, wordMatch(f.other, t), f.code === t ? 3 : 0);
        if (!s) { ok = false; break; }
        score += s;
      }
      if (!ok) continue;
      if (f.title.startsWith(q)) score += 5;
      if (f.title === q) score += 10;
    }
    out.push({ book: b, score });
  }
  out.sort((a, b) => b.score - a.score || collator.compare(a.book.title || '', b.book.title || ''));
  return out.map((x) => x.book);
}

/** Aynı/benzer başlıklı kitaplar (farklı baskı olabilir) */
export function findSimilar(books, cand) {
  const k = titleKey(cand.title);
  if (k.length < 3) return [];
  return books.filter((b) => {
    if (b.id === cand.id || (cand.isbn && b.isbn === cand.isbn)) return false;
    const bk = titleKey(b.title);
    if (!bk) return false;
    if (bk === k) return true;
    const [s, l] = bk.length < k.length ? [bk, k] : [k, bk];
    return s.length >= 10 && l.includes(s) && sharedAuthor(cand, b);
  });
}

export function libraryStats(index, config) {
  let capacityRows = 0;
  let cells = 0;
  for (const kase of config.cases) for (const info of listCells(kase)) {
    if (info.off) continue;
    cells++;
    capacityRows += info.depth;
  }
  return {
    total: index.books.length,
    placed: index.books.length - index.unplaced.length,
    unplaced: index.unplaced.length,
    lent: index.books.filter((b) => b.lentTo).length,
    missingInfo: index.books.filter((b) => !b.title).length,
    cells,
    rows: capacityRows,
  };
}
