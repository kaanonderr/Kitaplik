// Yerel mod: veriler sadece bu tarayıcıda (localStorage). Firebase ayarlanmadan denemek için.

import { defaultConfig } from '../model.js';

const KEY = 'kitaplik.v1';

export function createLocalStore() {
  let data = load();
  let listeners = null;

  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (d && d.books && d.config) return d;
    } catch { /* bozuk veri: sıfırdan başla */ }
    return { books: {}, config: defaultConfig() };
  }
  function persist() {
    localStorage.setItem(KEY, JSON.stringify(data));
    emit();
  }
  function emit() {
    if (!listeners) return;
    listeners.onConfig(structuredClone(data.config));
    listeners.onBooks(Object.values(data.books).map((b) => ({ ...b })));
  }

  window.addEventListener('storage', (e) => {
    if (e.key === KEY) { data = load(); emit(); }
  });

  return {
    mode: 'local',
    user: null,
    newId: () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    async start(l) { listeners = l; emit(); },
    async saveBook(book) { data.books[book.id] = { ...book }; persist(); },
    async patchBooks(patches) {
      for (const p of patches) {
        const { id, ...rest } = p;
        data.books[id] = { ...(data.books[id] || { id }), ...rest, id };
      }
      persist();
    },
    async deleteBook(id) { delete data.books[id]; persist(); },
    async saveConfig(config) { data.config = structuredClone(config); persist(); },
    async importAll({ books, config }, { replace }) {
      if (replace) data.books = {};
      for (const b of books) data.books[b.id] = b;
      if (config) data.config = config;
      persist();
    },
    async signOut() {},
  };
}
