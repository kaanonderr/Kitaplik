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

/** Görüntüleme için: 978-605-123-456-7 gibi kesin gruplama bilinmediğinden 3-10 ayırır. */
export function prettyIsbn(isbn13) {
  if (!isbn13) return '';
  return isbn13.length === 13 ? `${isbn13.slice(0, 3)}-${isbn13.slice(3)}` : isbn13;
}

export function looksLikeIsbnQuery(q) {
  const d = digitsOf(q);
  return d.length >= 5 && d.length / String(q).replace(/\s/g, '').length > 0.7;
}
