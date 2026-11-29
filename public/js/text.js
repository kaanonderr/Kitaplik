// Türkçe duyarlı metin normalizasyonu: "Şafak" == "safak", "IŞIK" == "isik", "İstanbul" == "istanbul"

const FOLD = { ı: 'i', ş: 's', ğ: 'g', ç: 'c', ö: 'o', ü: 'u', â: 'a', î: 'i', û: 'u' };

export function norm(s) {
  return String(s ?? '')
    .toLocaleLowerCase('tr')
    .replace(/[ışğçöüâîû]/g, (ch) => FOLD[ch])
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function tokens(s) {
  return norm(s).split(' ').filter(Boolean);
}

/** Başlıkları kaba karşılaştırma için (farklı baskıları yakalamak) */
export function titleKey(title) {
  return tokens(title)
    .filter((t) => !['ve', 'bir', 'the', 'a', 'an', 'of', 'and'].includes(t))
    .join(' ');
}

/** Google Books bazen başlıkları BÜYÜK HARF verir; okunur hale getir. */
export function tidyCase(s) {
  if (!s) return s;
  const letters = s.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '');
  if (letters.length > 3 && letters === letters.toLocaleUpperCase('tr')) {
    return s
      .toLocaleLowerCase('tr')
      .replace(/(^|[\s(“"'-])(\p{L})/gu, (m, pre, ch) => pre + ch.toLocaleUpperCase('tr'));
  }
  return s;
}
