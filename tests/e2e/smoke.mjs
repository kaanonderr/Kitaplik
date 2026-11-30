// Uçtan uca duman testi (yerel mod). Çalıştır: npm run test:e2e
// İnternet istekleri (Google Books / Open Library) sahte yanıtlarla taklit edilir.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';

// playwright: projede kurulu değilse genel kurulumdan (NODE_PATH) yüklenir
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const PORT = 8123;
const BASE = `http://localhost:${PORT}/?local`;
const SHOTS = process.env.SHOTS || '';

const BOOKS = {
  '9786050959307': { title: 'GÖKYÜZÜNDE NEHİRLER VAR', authors: ['Elif Şafak'], publisher: 'Doğan Kitap', publishedDate: '2024', pageCount: 520, categories: ['Fiction'] },
  '9789750718533': { title: 'Kürk Mantolu Madonna', authors: ['Sabahattin Ali'], publisher: 'YKY', publishedDate: '2013', pageCount: 160 },
  '9786050943337': { title: 'Aşk', authors: ['Elif Şafak'], publisher: 'Doğan Kitap', publishedDate: '2009', pageCount: 420 },
  '9789750726439': { title: 'Satın Al Rock Yıldızı', authors: ['Teoman'], publisher: 'Everest', publishedDate: '2012', pageCount: 200 },
  '9789750502231': { title: 'Baba ve Piç', authors: ['Elif Şafak'], publisher: 'Metis', publishedDate: '2006', pageCount: 360 },
};

// EAN-13 barkod SVG'si (fotoğraftan okuma testi için)
function ean13Svg(code) {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
  const R = L.map((p) => p.replace(/./g, (c) => (c === '0' ? '1' : '0')));
  const P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const d = code.split('').map(Number);
  let bits = '101';
  for (let i = 1; i <= 6; i++) bits += (P[d[0]][i - 1] === 'L' ? L : G)[d[i]];
  bits += '01010';
  for (let i = 7; i <= 12; i++) bits += R[d[i]];
  bits += '101';
  const w = 4;
  const rects = [...bits].map((b, i) => (b === '1' ? `<rect x="${(i + 12) * w}" y="20" width="${w}" height="160"/>` : '')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${(bits.length + 24) * w}" height="220" style="background:#fff">${rects}</svg>`;
}

const server = spawn(process.execPath, [path.join(root, 'scripts', 'serve.mjs'), String(PORT)], { stdio: 'pipe' });
await new Promise((r) => server.stdout.once('data', r));

const browser = await chromium.launch();
const errors = [];
let step = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'tr-TR' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });

  await ctx.route('https://www.googleapis.com/books/**', (route) => {
    const u = new URL(route.request().url());
    const q = u.searchParams.get('q') || '';
    const isbn = (q.match(/isbn:(\d+)/) || [])[1];
    const v = BOOKS[isbn];
    if (q.includes('9789758457007') || q.includes('9758457004')) { route.fulfill({ status: 429, json: { error: { code: 429 } } }); return; } // kota dolu taklidi
    if (/madonna/i.test(q) && !q.startsWith('isbn:')) { // kapaktan tanıma araması
      route.fulfill({ json: { totalItems: 1, items: [{ volumeInfo: { ...BOOKS['9789750718533'], industryIdentifiers: [{ type: 'ISBN_13', identifier: '9789750718533' }] } }] } });
      return;
    }
    route.fulfill({ json: v ? { totalItems: 1, items: [{ volumeInfo: { ...v, industryIdentifiers: [{ type: 'ISBN_13', identifier: isbn }] } }] } : { totalItems: 0 } });
  });
  await ctx.route('https://openlibrary.org/**', (route) => route.fulfill({ json: {} }));
  await ctx.route('https://covers.openlibrary.org/**', (route) => route.fulfill({ status: 404, body: '' }));

  const shot = async (name) => {
    if (!SHOTS) return;
    await mkdir(SHOTS, { recursive: true });
    await page.screenshot({ path: path.join(SHOTS, `${String(++step).padStart(2, '0')}-${name}.png`), fullPage: true });
  };
  const typeIsbn = async (isbn) => {
    await page.fill('#manual input[name=isbn]', isbn);
    await page.press('#manual input[name=isbn]', 'Enter');
  };

  // 1) Boş açılış
  await page.goto(BASE);
  await page.waitForSelector('text=Henüz kitap yok');
  await shot('bos');

  // 2) Rafa diz: C2, 3. sıra
  await page.click('text=Rafa dizmeye başla');
  await page.waitForSelector('.sheet >> text=Hangi bölme ve sıraya');
  await page.click('.sheet [data-cell="C2"]');
  await page.click('.sheet [data-row="3"]');
  await shot('hedef-sec');
  await page.click('.sheet [data-ok]');
  await page.waitForSelector('.target >> text=C2');
  for (const isbn of ['9789750718533', '9786050959307', '9789750726439']) {
    await typeIsbn(isbn);
    await page.waitForTimeout(150);
  }
  await page.waitForSelector('.session >> text=Satın Al Rock Yıldızı');
  await page.waitForSelector('.session >> text=Gökyüzünde Nehirler Var'); // BÜYÜK HARF düzeltildi
  // aynı kitabı tekrar okut → "zaten bu sırada"
  await typeIsbn('9789750718533');
  await page.waitForSelector('#toast.show >> text=Zaten bu sırada (1.)');
  await shot('rafa-diz');

  // 3) Var mı?: kayıtlı kitap → konum
  await page.click('[data-mode="check"]');
  await typeIsbn('9786050959307');
  await page.waitForSelector('text=Bu kitap evde VAR');
  const big = await page.textContent('.result .suggest .big');
  assert.match(big, /C2 · 3\. sıra · soldan 2\./);
  await shot('var');

  // 4) Var mı?: yeni kitap, aynı yazar → C2 3. sıra, Gökyüzü'nün sağı önerilmeli
  await page.click('[data-act="next"]');
  await typeIsbn('9786050943337');
  await page.waitForSelector('text=Bu kitap evde YOK');
  await page.waitForSelector('.suggest >> text=Aynı yazarın kitaplarının yanında');
  const sugg = await page.textContent('.suggest');
  assert.match(sugg, /C2/);
  assert.match(sugg, /Gökyüzünde Nehirler Var/);
  await shot('yeni-oneri');
  await page.click('[data-act="save"]');
  await page.waitForSelector('#toast.show >> text=Kaydedildi');

  // 4b) ISBN olmayan mağaza barkodu (869…) → açıklama + ISBN girme kutusu
  await typeIsbn('8690637000010');
  await page.waitForSelector('text=bir ISBN değil');
  await page.waitForSelector('[data-isbnform]');
  await shot('isbn-degil');
  await page.click('[data-act="next"]');

  // 4c) Kota dolu → "bulunamadı" demez; ISBN-10 elle girilir, kaydedilir, bilgisi sonra tamamlanacak
  await typeIsbn('975-8457-00-4');
  await page.waitForSelector('text=Kitap bilgi servisine şu an ulaşılamadı');
  await shot('kota');
  await page.click('[data-act="save"]');
  await page.waitForSelector('#toast.show >> text=Kaydedildi');

  // 5) Fotoğraftan barkod okuma (ZXing WASM)
  const tmp = await browser.newPage();
  await tmp.setContent(`<body style="margin:0">${ean13Svg('9789750502231')}</body>`);
  const png = await tmp.locator('svg').screenshot();
  await tmp.close();
  await page.setInputFiles('#photo', { name: 'barkod.png', mimeType: 'image/png', buffer: png });
  await page.waitForSelector('text=Baba ve Piç', { timeout: 15000 });
  await page.click('[data-act="saveunplaced"]');
  await page.waitForSelector('#toast.show >> text=yerleştirilmemiş');

  // 5b) Kapaktan tanıma (telefonda OCR): kapak yazıları → evde olabilir + internetten aday
  const coverPage = await browser.newPage();
  await coverPage.setViewportSize({ width: 600, height: 860 });
  await coverPage.setContent(`<body style="margin:0;background:#f3e9d2;font-family:Georgia,serif;text-align:center">
    <div style="padding:70px 30px"><div style="font-size:30px;color:#333">SABAHATTİN ALİ</div>
    <div style="font-size:66px;font-weight:bold;color:#7a1f1f;margin-top:60px;line-height:1.1">KÜRK MANTOLU<br>MADONNA</div>
    <div style="font-size:20px;color:#555;margin-top:200px">YAPI KREDİ YAYINLARI</div></div></body>`);
  const coverPng = await coverPage.screenshot();
  await coverPage.close();
  await page.setInputFiles('#photo', { name: 'kapak.png', mimeType: 'image/png', buffer: coverPng });
  await page.waitForSelector('text=Evde olabilir', { timeout: 90000 });
  await page.waitForSelector('[data-act="cover-pick"]', { timeout: 20000 });
  await shot('kapaktan-tani');
  await page.click('[data-act="cover-pick"]');
  await page.waitForSelector('text=Bu kitap evde VAR');
  await page.click('[data-act="next"]');

  // 5c) Künye/arka kapak fotoğrafındaki yazılı ISBN
  const isbnPage = await browser.newPage();
  await isbnPage.setViewportSize({ width: 700, height: 300 });
  await isbnPage.setContent(`<body style="margin:0;background:#fff;font:28px Arial;padding:40px">Doğan Kitap 2024<br>ISBN 978-605-09-5930-7<br>Sertifika No: 12345</body>`);
  const isbnPng = await isbnPage.screenshot();
  await isbnPage.close();
  await page.setInputFiles('#photo', { name: 'kunye.png', mimeType: 'image/png', buffer: isbnPng });
  await page.waitForSelector('text=Bu kitap evde VAR', { timeout: 60000 });
  assert.match(await page.textContent('.result'), /Gökyüzünde Nehirler Var/);
  await page.click('[data-act="next"]');

  // 6) Arama (Türkçe karaktersiz) ve detay
  await page.goto(BASE + '#/');
  await page.fill('#q', 'safak ask');
  await page.waitForSelector('.bookitem >> text=Aşk');
  await shot('arama');
  await page.click('.bookitem >> text=Aşk');
  await page.waitForSelector('.bigcode');
  assert.equal((await page.textContent('.bigcode')).trim(), 'C2-3-3');
  await page.waitForSelector('text=Solunda:');
  await shot('detay');

  // 7) Bölme görünümü + kaydırma
  await page.goto(BASE + '#/bolme/k1/C2');
  await page.waitForSelector('h1.bigcode >> text=C2');
  const before = await page.$$eval('.rowsec:nth-of-type(3) .olist li a', (as) => as.map((a) => a.firstChild.textContent.trim()));
  await page.click('.olist li:nth-child(2) [data-act="right"]');
  await page.waitForTimeout(100);
  const after = await page.$$eval('.olist li a', (as) => as.map((a) => a.firstChild.textContent.trim()));
  assert.notDeepEqual(before, after);
  await shot('bolme');

  // 8) Kitaplık görünümü + etiketler + ayarlar
  await page.goto(BASE + '#/raf');
  await page.waitForSelector('.case a.cell');
  assert.equal(await page.locator('.case a.cell').count(), 25);
  await shot('kitaplik');
  await page.goto(BASE + '#/etiketler');
  await page.waitForSelector('.lbl >> text=E5');
  await page.goto(BASE + '#/ayarlar');
  await page.waitForSelector('text=Yerel mod');
  await page.click('[data-case-id] [data-cell="A1"]');
  await page.fill('.sheet input[name=label]', 'Gezi');
  await page.click('.sheet button.primary');
  await page.waitForSelector('[data-case-id] [data-cell="A1"] >> text=Gezi');
  await shot('ayarlar');

  // 9) Yeniden yükleyince veriler duruyor mu?
  await page.reload();
  await page.goto(BASE + '#/');
  await page.waitForSelector('.stat b');
  assert.equal((await page.textContent('.stat b')).trim(), '6');
  await page.click('[data-f="missing"]');
  await page.waitForSelector('#repair >> text=kitabın bilgisi eksik');
  await page.waitForSelector('.bookitem >> text=ISBN 978-9758457007');

  assert.deepEqual(errors, []);
  console.log('E2E: tüm adımlar başarılı ✓');
} catch (e) {
  console.error('E2E HATA:', e.message);
  if (errors.length) console.error(errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
