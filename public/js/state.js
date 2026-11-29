// Uygulama durumu ve veri değiştiren işlemler (tüm yazmalar buradan geçer).

import * as M from './model.js';

export const app = {
  store: null,
  books: [],
  config: M.defaultConfig(),
  index: M.buildIndex([]),
  ready: false,
};

const subs = new Set();
let scheduled = false;
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
function notify() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => { scheduled = false; subs.forEach((fn) => fn()); });
}

function sanitizeConfig(c) {
  const d = M.defaultConfig();
  if (!c || !Array.isArray(c.cases) || !c.cases.length) return d;
  return {
    ...c,
    cases: c.cases.map((k) => ({
      id: String(k.id),
      name: k.name || 'Kitaplık',
      rows: Math.min(12, Math.max(1, Number(k.rows) || 1)),
      cols: Math.min(12, Math.max(1, Number(k.cols) || 1)),
      depth: Math.min(5, Math.max(1, Number(k.depth) || 1)),
      widthMm: Number(k.widthMm) || M.DEFAULT_WIDTH_MM,
      cells: k.cells || {},
    })),
  };
}

export function setBooks(books) {
  app.books = books;
  app.index = M.buildIndex(books);
  notify();
}
export function setConfig(c) {
  app.config = sanitizeConfig(c);
  notify();
}

/** İyimser güncelleme: ekran anında değişir, depo arka planda yazar. */
function applyLocal(newBooks, patches) {
  const byId = new Map(app.books.map((b) => [b.id, b]));
  for (const b of newBooks) byId.set(b.id, b);
  for (const { id, ...rest } of patches) if (byId.has(id)) byId.set(id, { ...byId.get(id), ...rest });
  setBooks([...byId.values()]);
}

const now = () => Date.now();

export function blankBook(fields = {}) {
  return {
    id: app.store.newId(),
    isbn: '', title: '', subtitle: '', authors: [], publisher: '', year: '', pages: null,
    cover: '', categories: [], note: '', lentTo: '', thicknessMm: null, loc: null,
    addedAt: now(), updatedAt: now(), addedBy: (app.store.user && app.store.user.email) || '',
    ...fields,
  };
}

/** Yeni kitap ekle; target verilirse oraya yerleştir. */
export async function addBook(fields, target = null) {
  const book = blankBook(fields);
  let patches = [];
  if (target) {
    patches = M.planPlacement(app.index, book.id, target);
    const own = patches.find((p) => p.id === book.id);
    book.loc = own.loc;
    patches = patches.filter((p) => p.id !== book.id);
  }
  applyLocal([book], patches);
  await app.store.saveBook(book);
  if (patches.length) await app.store.patchBooks(patches);
  return book;
}

export async function placeBook(bookId, target) {
  const patches = M.planPlacement(app.index, bookId, target).map((p) => (p.id === bookId ? { ...p, updatedAt: now() } : p));
  applyLocal([], patches);
  await app.store.patchBooks(patches);
}

export async function setLoc(bookId, loc) {
  const p = [{ id: bookId, loc, updatedAt: now() }];
  applyLocal([], p);
  await app.store.patchBooks(p);
}

export async function updateBook(id, fields) {
  if (!app.index.byId.has(id)) return; // silinmiş olabilir
  const p = [{ id, ...fields, updatedAt: now() }];
  applyLocal([], p);
  await app.store.patchBooks(p);
}

export async function removeBook(id) {
  setBooks(app.books.filter((b) => b.id !== id));
  await app.store.deleteBook(id);
}

export async function shiftBook(book, delta) {
  const patches = M.planShift(app.index, book, delta);
  if (!patches.length) return;
  applyLocal([], patches);
  await app.store.patchBooks(patches);
}

export async function reverseRow(caseId, cell, row) {
  const patches = M.planReverse(app.index, caseId, cell, row);
  if (!patches.length) return;
  applyLocal([], patches);
  await app.store.patchBooks(patches);
}

export async function saveConfig(config) {
  setConfig(config);
  await app.store.saveConfig(app.config);
}

export async function importAll(data, replace) {
  await app.store.importAll(data, { replace, existingIds: app.books.map((b) => b.id) });
  if (app.store.mode === 'cloud') {
    const byId = new Map(replace ? [] : app.books.map((b) => [b.id, b]));
    for (const b of data.books) byId.set(b.id, b);
    setBooks([...byId.values()]);
    if (data.config) setConfig(data.config);
  }
}
