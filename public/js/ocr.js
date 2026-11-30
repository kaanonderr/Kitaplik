// Kapaktan tanıma: fotoğraftaki yazıları telefonda okur (Tesseract, Türkçe; internete görüntü gönderilmez).
// Sonra: metinde ISBN varsa onu kullanır; yoksa en büyük yazılardan (genelde kitap adı ve yazar)
// bir arama metni çıkarır ve önce evdeki kitaplarda, sonra internette arar.

import { norm, tokens } from './text.js';
import { isValidIsbn13, isValidIsbn10, isbn10to13 } from './isbn.js';

let workerP = null;
let onProgressRef = () => {};

/** OCR motorunu yükle (ilk kullanımda ~6 MB indirilir, sonra önbellekte). */
export function getOcrWorker(onProgress = () => {}) {
  if (!workerP) {
    workerP = (async () => {
      const { default: T } = await import('../vendor/tesseract/tesseract.esm.min.js');
      const base = new URL('../vendor/tesseract/', import.meta.url).href;
      return T.createWorker('tur', 1, {
        workerPath: base + 'worker.min.js',
        corePath: base,
        langPath: base.replace(/\/$/, ''),
        logger: (m) => { try { onProgressRef(m); } catch { /* yok say */ } },
      });
    })();
    workerP.catch(() => { workerP = null; });
  }
  onProgressRef = onProgress;
  return workerP;
}

/** Fotoğrafı makul boyuta küçült (hız ve doğruluk için ~1600 px). */
async function prepare(file, max = 1600) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return c;
}

/** Fotoğraftaki yazı satırları: [{ text, conf, h }] */
export async function readText(file, onProgress) {
  const worker = await getOcrWorker(onProgress);
  const canvas = await prepare(file);
  const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
  const lines = [];
  for (const b of data.blocks || []) {
    for (const p of b.paragraphs || []) {
      for (const l of p.lines || []) {
        lines.push({ text: String(l.text || '').trim(), conf: l.confidence || 0, h: (l.bbox.y1 - l.bbox.y0) || 0 });
      }
    }
  }
  if (!lines.length && data.text) data.text.split('\n').forEach((t) => lines.push({ text: t.trim(), conf: data.confidence || 50, h: 10 }));
  return lines.filter((l) => l.text);
}

/** Metindeki geçerli ISBN'ler (arka kapak veya künye fotoğrafı için) */
export function findIsbns(text) {
  const found = new Set();
  const src = String(text).toUpperCase();
  for (const line of src.split('\n')) {
    const hasKey = /I\s*S\s*B\s*N/.test(line);
    // OCR'ın sık karıştırdığı karakterler: O→0, I/l→1, S→5, B→8 (sadece rakam bloklarında)
    const chunks = line.match(/[0-9OISB][0-9OISBX\s.-]{8,22}[0-9X]/g) || [];
    for (const ch of chunks) {
      const d = ch.replace(/[\s.-]/g, '').replace(/O/g, '0').replace(/I/g, '1').replace(/S/g, '5').replace(/B/g, '8');
      for (let i = 0; i + 13 <= d.length; i++) {
        const w = d.slice(i, i + 13);
        if (/^97[89]\d{10}$/.test(w) && isValidIsbn13(w)) found.add(w);
      }
      if (hasKey) {
        for (let i = 0; i + 10 <= d.length; i++) {
          const w = d.slice(i, i + 10);
          if (/^\d{9}[\dX]$/.test(w) && isValidIsbn10(w)) found.add(isbn10to13(w));
        }
      }
    }
  }
  return [...found];
}

const LETTERS = /[A-Za-zÇĞİÖŞÜÂÎÛçğıöşüâîû]/g;

/** OCR satırlarından arama metni: en büyük ve güvenilir yazılar (kitap adı, yazar). */
export function analyzeLines(lines) {
  const text = lines.map((l) => l.text).join('\n');
  const isbns = findIsbns(text);
  const good = lines
    .map((l) => ({ ...l, clean: l.text.replace(/[^\p{L}\p{N}\s'’-]/gu, ' ').replace(/\s+/g, ' ').trim() }))
    .filter((l) => l.conf >= 40 && (l.clean.match(LETTERS) || []).length >= 3)
    // gürültü: çok kısa kelimelerden oluşan satırlar
    .filter((l) => l.clean.split(' ').some((w) => w.length >= 3))
    .sort((a, b) => b.h - a.h || b.conf - a.conf);
  const picked = [];
  let words = 0;
  for (const l of good) {
    if (words >= 9) break;
    if (picked.some((p) => norm(p) === norm(l.clean))) continue;
    picked.push(l.clean);
    words += l.clean.split(' ').length;
  }
  return { isbns, query: picked.join(' ').trim(), lines: good.map((l) => l.clean) };
}

function lev1(a, b) {
  // en fazla 1 harf farkı mı? (OCR hatalarına tolerans)
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}

/** Okunan yazılarla evdeki kitapları eşleştir. */
export function matchLocal(books, ocrText) {
  const toks = [...new Set(tokens(ocrText).filter((t) => t.length >= 3))];
  if (!toks.length) return [];
  const has = (t) => toks.some((o) => o === t || (t.length >= 5 && lev1(o, t)));
  const out = [];
  for (const b of books) {
    const tt = tokens(b.title).filter((t) => t.length >= 3);
    if (!tt.length) continue;
    const at = tokens((b.authors || []).join(' ')).filter((t) => t.length >= 3);
    const tm = tt.filter(has).length;
    const am = at.filter(has).length;
    const score = tm / tt.length + (am ? 0.35 : 0);
    if ((tm >= Math.min(2, tt.length) && tm / tt.length >= 0.5) || (tm >= 1 && am >= 1 && tm / tt.length >= 0.5)) {
      out.push({ book: b, score });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5).map((x) => x.book);
}
