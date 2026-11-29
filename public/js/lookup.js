// ISBN'den kitap bilgisi bulma: Google Books + Open Library (ikisi de ücretsiz, anahtar gerekmez).

import { tidyCase } from './text.js';

let apiKey = '';
export function setGoogleBooksKey(k) { apiKey = k || ''; }

async function getJson(url, ms = 8000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

const https = (u) => (u ? String(u).replace(/^http:\/\//, 'https://') : '');

function fromGoogle(v) {
  if (!v || !v.title) return null;
  const img = v.imageLinks || {};
  return {
    title: tidyCase(v.title),
    subtitle: tidyCase(v.subtitle || ''),
    authors: (v.authors || []).map(tidyCase),
    publisher: tidyCase(v.publisher || ''),
    year: (v.publishedDate || '').slice(0, 4),
    pages: v.pageCount || null,
    categories: v.categories || [],
    language: v.language || '',
    cover: https(img.thumbnail || img.smallThumbnail || '').replace('&edge=curl', ''),
    isbn: ((v.industryIdentifiers || []).find((x) => x.type === 'ISBN_13') || {}).identifier || '',
    source: 'Google Books',
  };
}

async function google(isbn) {
  const key = apiKey ? `&key=${encodeURIComponent(apiKey)}` : '';
  const j = await getJson(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}${key}`);
  return j.items && j.items.length ? fromGoogle(j.items[0].volumeInfo) : null;
}

async function openLibrary(isbn) {
  const j = await getJson(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
  const d = j[`ISBN:${isbn}`];
  if (!d || !d.title) return null;
  return {
    title: tidyCase(d.title),
    subtitle: tidyCase(d.subtitle || ''),
    authors: (d.authors || []).map((a) => tidyCase(a.name)),
    publisher: tidyCase(((d.publishers || [])[0] || {}).name || ''),
    year: ((d.publish_date || '').match(/\d{4}/) || [''])[0],
    pages: d.number_of_pages || null,
    categories: (d.subjects || []).slice(0, 3).map((s) => s.name),
    language: '',
    cover: https((d.cover || {}).medium || ''),
    source: 'Open Library',
  };
}

const settle = (p) => p.then((v) => v, () => null);

/** ISBN ile kitap bilgisi. Bulunamazsa null. */
export async function lookupIsbn(isbn) {
  const [g, o] = await Promise.all([settle(google(isbn)), settle(openLibrary(isbn))]);
  if (!g && !o) return null;
  const base = g || o;
  const other = g ? o : null;
  const merged = { ...base };
  if (other) {
    for (const k of ['subtitle', 'publisher', 'year', 'pages', 'cover']) if (!merged[k] && other[k]) merged[k] = other[k];
    if (!merged.authors.length && other.authors.length) merged.authors = other.authors;
  }
  if (!merged.cover) merged.cover = `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;
  delete merged.isbn;
  return merged;
}

/** Başlık/yazar ile internette arama (barkodu bulunamayan kitaplar için). */
export async function searchOnline(query) {
  const key = apiKey ? `&key=${encodeURIComponent(apiKey)}` : '';
  const j = await getJson(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=12${key}`);
  return (j.items || []).map((it) => fromGoogle(it.volumeInfo)).filter(Boolean);
}
