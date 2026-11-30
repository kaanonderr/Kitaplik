// ISBN'den kitap bilgisi bulma.
// Kaynaklar (hepsi ücretsiz): Google Books (ISBN-13, ISBN-10 ve düz metin aramasıyla) + Open Library
// (kitap kaydı ve arama). Sonuç durumları:
//   found    → bilgi bulundu
//   notfound → kaynaklar cevap verdi ama kitap yok
//   error    → kaynaklardan biri cevap veremedi (kota/ağ) → sonra tekrar denenmeli

import { tidyCase } from './text.js';
import { isbn13to10 } from './isbn.js';

/** Kaynaklar değiştiğinde artırılır: daha önce "bulunamadı" denen kitaplar yeniden denenir. */
export const LOOKUP_VERSION = 2;

// Google Books anahtarları (sırayla denenir); '' = anahtarsız istek.
// Anahtarsız istekler herkesin paylaştığı günlük kotaya düşer ve sık sık "kota doldu" (429) hatası verir.
let googleKeys = [''];
const badKeys = new Set();
export function setGoogleBooksKeys(list) {
  googleKeys = [...new Set((list || []).filter(Boolean)), ''];
}
// Eski adla uyumluluk
export function setGoogleBooksKey(k) { setGoogleBooksKeys([k]); }

async function getJson(url, ms = 9000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) {
      const e = new Error('HTTP ' + r.status);
      e.status = r.status;
      throw e;
    }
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

/** Google Books sorgusu; anahtar yetkisizse/kota dolmuşsa sıradaki anahtarı (en son anahtarsız) dener. */
async function googleQuery(q, max = 5) {
  let lastErr = null;
  for (const k of googleKeys) {
    if (k && badKeys.has(k)) continue;
    try {
      // country=TR: Google bazı durumlarda konumu belirleyemeyince 403 veriyor
      const j = await getJson(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=${max}&country=TR${k ? '&key=' + encodeURIComponent(k) : ''}`);
      return { items: j.items || [], key: k };
    } catch (e) {
      lastErr = e;
      if (k && (e.status === 400 || e.status === 403)) badKeys.add(k); // bu anahtar Books API'ye yetkili değil
    }
  }
  throw lastErr || new Error('google');
}

function idsOf(it) {
  return ((it.volumeInfo || {}).industryIdentifiers || []).map((x) => String(x.identifier).replace(/-/g, '').toUpperCase());
}

async function google(isbn13) {
  const isbn10 = isbn13to10(isbn13);
  const queries = [`isbn:${isbn13}`, isbn10 && `isbn:${isbn10}`, isbn13, isbn10].filter(Boolean);
  let errored = false;
  let answered = false;
  for (const q of queries) {
    try {
      const { items } = await googleQuery(q);
      answered = true;
      const exact = items.find((it) => idsOf(it).some((id) => id === isbn13 || id === isbn10));
      const it = exact || (q.startsWith('isbn:') ? items[0] : null);
      if (it) {
        const r = fromGoogle(it.volumeInfo);
        if (r) return r;
      }
    } catch {
      errored = true;
      if (!answered) break; // hiç cevap alamıyorsak (kota) diğer sorguları boşuna deneme
    }
  }
  if (errored) throw new Error('google-unavailable');
  return null;
}

async function openLibrary(isbn13) {
  const j = await getJson(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn13}&format=json&jscmd=data`);
  const d = j[`ISBN:${isbn13}`];
  if (d && d.title) {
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
  // Bazı kayıtlar sadece aramada çıkar
  const s = await getJson(`https://openlibrary.org/search.json?isbn=${isbn13}&fields=title,subtitle,author_name,publisher,first_publish_year,number_of_pages_median,cover_i&limit=1`);
  const doc = s.docs && s.docs[0];
  if (!doc || !doc.title) return null;
  return {
    title: tidyCase(doc.title),
    subtitle: tidyCase(doc.subtitle || ''),
    authors: (doc.author_name || []).map(tidyCase),
    publisher: tidyCase((doc.publisher || [])[0] || ''),
    year: doc.first_publish_year ? String(doc.first_publish_year) : '',
    pages: doc.number_of_pages_median || null,
    categories: [],
    language: '',
    cover: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : '',
    source: 'Open Library',
  };
}

const settle = (p) => p.then((value) => ({ ok: true, value }), (error) => ({ ok: false, error }));

/** ISBN ile kitap bilgisi: { status: 'found'|'notfound'|'error', info } */
export async function lookupIsbnDetailed(isbn) {
  const [g, o] = await Promise.all([settle(google(isbn)), settle(openLibrary(isbn))]);
  const gi = g.ok ? g.value : null;
  const oi = o.ok ? o.value : null;
  // Google cevap veremediyse (kota/ağ) "bulunamadı" deme: sonra tekrar denenecek
  if (!gi && !oi) return { status: g.ok ? 'notfound' : 'error', info: null };
  const merged = { ...(gi || oi) };
  const other = gi ? oi : null;
  if (other) {
    for (const k of ['subtitle', 'publisher', 'year', 'pages', 'cover']) if (!merged[k] && other[k]) merged[k] = other[k];
    if (!merged.authors.length && other.authors.length) merged.authors = other.authors;
  }
  if (!merged.cover) merged.cover = `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;
  delete merged.isbn;
  return { status: 'found', info: merged };
}

/** ISBN ile kitap bilgisi; bulunamazsa null. */
export async function lookupIsbn(isbn) {
  return (await lookupIsbnDetailed(isbn)).info;
}

/** Başlık/yazar ile internette arama (barkodu bulunamayan kitaplar için). */
export async function searchOnline(query) {
  const { items } = await googleQuery(query, 12);
  return items.map((it) => fromGoogle(it.volumeInfo)).filter(Boolean);
}

/** Ayarlar ekranı için: kaynaklar çalışıyor mu? */
export async function diagnoseSources() {
  const probe = '9789750718533';
  const out = [];
  for (const k of googleKeys) {
    const label = k ? `Google Books (anahtar …${k.slice(-4)})` : 'Google Books (anahtarsız)';
    try {
      const j = await getJson(`https://www.googleapis.com/books/v1/volumes?q=isbn:${probe}&country=TR${k ? '&key=' + encodeURIComponent(k) : ''}`);
      out.push({ label, ok: true, note: (j.items || []).length ? 'çalışıyor' : 'cevap veriyor' });
    } catch (e) {
      const note = e.status === 429 ? 'günlük kota dolu' : e.status === 403 ? 'bu anahtar Books API için yetkili değil' : e.status === 400 ? 'anahtar geçersiz' : 'ulaşılamadı';
      out.push({ label, ok: false, note });
    }
  }
  try {
    await getJson(`https://openlibrary.org/api/books?bibkeys=ISBN:${probe}&format=json`);
    out.push({ label: 'Open Library', ok: true, note: 'çalışıyor' });
  } catch {
    out.push({ label: 'Open Library', ok: false, note: 'ulaşılamadı' });
  }
  return out;
}
