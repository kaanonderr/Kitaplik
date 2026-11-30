// ISBN yardımcıları: doğrulama, ISBN-10 → ISBN-13 dönüşümü, barkoddan ISBN çıkarma.

export function digitsOf(s) {
  return String(s ?? '').toUpperCase().replace(/[^0-9X]/g, '');
}

export function isValidIsbn13(s) {
  if (!/^\d{13}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(s[i]) * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === Number(s[12]);
}

export function isValidIsbn10(s) {
  if (!/^\d{9}[\dX]$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (s[i] === 'X' ? 10 : Number(s[i])) * (10 - i);
  return sum % 11 === 0;
}

export function isbn13to10(s) {
  if (!/^978\d{10}$/.test(s)) return null; // 979 ile başlayanların 10 haneli karşılığı yok
  const core = s.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(core[i]) * (10 - i);
  const c = (11 - (sum % 11)) % 11;
  return core + (c === 10 ? 'X' : String(c));
}

export function isbn10to13(s) {
  const core = '978' + s.slice(0, 9);
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(core[i]) * (i % 2 ? 3 : 1);
  return core + ((10 - (sum % 10)) % 10);
}

/** Kullanıcı girdisini veya barkodu normalize eder. Geçerli değilse null döner. */
export function normalizeIsbn(input) {
  const d = digitsOf(input);
  if (d.length === 13 && isValidIsbn13(d) && /^97[89]/.test(d)) return d;
  if (d.length === 10 && isValidIsbn10(d)) return isbn10to13(d);
  return null;
}

/** Barkod okuyucudan gelen ham değer bir kitap barkodu mu? (978/979 ile başlayan EAN-13) */
export function isbnFromBarcode(raw) {
  const d = String(raw ?? '').replace(/\D/g, '');
  // Bazı kitaplarda fiyat eki (EAN-5) bitişik okunabilir: ilk 13 haneyi dene
  const first = d.slice(0, 13);
  if (/^97[89]/.test(first) && isValidIsbn13(first)) return first;
  return null;
}

/**
 * Barkod okuyucudan gelen değeri çözümle.
 *  { isbn }  → kitap barkodu (978/979)
 *  { ean }   → ISBN olmayan ürün barkodu (ör. bazı yayınevlerinin bastığı 869… mağaza barkodu)
 *  null      → geçersiz
 */
export function parseBarcode(raw) {
  const isbn = isbnFromBarcode(raw);
  if (isbn) return { isbn };
  const d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 13 && isValidIsbn13(d)) return { ean: d }; // EAN-13 kontrol hanesi ISBN-13 ile aynı
  if (d.length === 12 && isValidIsbn13('0' + d)) return { ean: '0' + d }; // UPC-A
  if (d.length === 8) return { ean: d }; // EAN-8 (kontrolü okuyucu yapar)
  return null;
}

/** Elle yazılan değer: önce ISBN, değilse geçerli bir EAN barkod mu? */
export function parseManualCode(input) {
  const isbn = normalizeIsbn(input);
  if (isbn) return { isbn };
  const d = String(input ?? '').replace(/\D/g, '');
  if ((d.length === 13 && isValidIsbn13(d)) || (d.length === 12 && isValidIsbn13('0' + d))) return parseBarcode(d);
  return null;
}

/** Görüntüleme için: 978-605-123-456-7 gibi kesin gruplama bilinmediğinden 3-10 ayırır. */
export function prettyIsbn(isbn13) {
  if (!isbn13) return '';
  return isbn13.length === 13 ? `${isbn13.slice(0, 3)}-${isbn13.slice(3)}` : isbn13;
}

export function looksLikeIsbnQuery(q) {
  const d = digitsOf(q);
  return d.length >= 5 && d.length / String(q).replace(/\s/g, '').length > 0.7;
}
