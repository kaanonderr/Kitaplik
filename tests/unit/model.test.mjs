import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIsbn, isbnFromBarcode, isValidIsbn13 } from '../../public/js/isbn.js';
import { norm, tidyCase } from '../../public/js/text.js';
import {
  defaultConfig, buildIndex, locate, suggestPlacements, planPlacement, planShift, planReverse,
  searchBooks, findSimilar, thicknessMm, cellInfo, listCells, describeTarget, shortLocation,
} from '../../public/js/model.js';

const cfg = defaultConfig();
const L = (cell, row, pos) => ({ caseId: 'k1', cell, row, pos });
const mk = (id, title, authors, loc, extra = {}) => ({ id, title, authors, loc, isbn: '', addedAt: 0, ...extra });

function apply(books, patches) {
  const byId = new Map(books.map((b) => [b.id, { ...b }]));
  for (const p of patches) byId.set(p.id, { ...(byId.get(p.id) || { id: p.id, title: p.id, authors: [] }), loc: p.loc });
  return [...byId.values()];
}

test('ISBN doğrulama ve dönüşüm', () => {
  assert.equal(isValidIsbn13('9789750718533'), true);
  assert.equal(normalizeIsbn('978-975-07-1853-3'), '9789750718533');
  assert.equal(normalizeIsbn('0140328726'), '9780140328721'); // ISBN-10 → 13
  assert.equal(normalizeIsbn('9789750718534'), null); // hatalı kontrol hanesi
  assert.equal(isbnFromBarcode('978975071853351299'), '9789750718533'); // fiyat ekli barkod
  assert.equal(isbnFromBarcode('8690000000000'), null); // kitap olmayan ürün
});

test('Türkçe normalizasyon', () => {
  assert.equal(norm('IŞIK Şafak'), 'isik safak');
  assert.equal(norm('İstanbul Hatırası'), 'istanbul hatirasi');
  assert.equal(norm('Gökyüzünde Nehirler Var'), 'gokyuzunde nehirler var');
  assert.equal(tidyCase('KÜRK MANTOLU MADONNA'), 'Kürk Mantolu Madonna');
  assert.equal(tidyCase('Kürk Mantolu Madonna'), 'Kürk Mantolu Madonna');
});

test('Varsayılan kitaplık 5x5, 3 sıra derin', () => {
  const k = cfg.cases[0];
  assert.equal(listCells(k).length, 25);
  assert.equal(cellInfo(k, 'E5').exists, true);
  assert.equal(cellInfo(k, 'F1').exists, false);
  assert.equal(cellInfo(k, 'C2').depth, 3);
});

test('Konum tarifi: sıra, soldan/sağdan, komşular', () => {
  const books = [
    mk('a', 'Aaa', ['X'], L('C2', 2, 1)),
    mk('b', 'Bbb', ['Y'], L('C2', 2, 2)),
    mk('c', 'Ccc', ['Z'], L('C2', 2, 3)),
    mk('d', 'Ddd', ['Z'], L('C2', 1, 1)),
  ];
  const idx = buildIndex(books);
  const l = locate(books[1], idx, cfg);
  assert.equal(l.code, 'C2-2-2');
  assert.equal(l.fromLeft, 2);
  assert.equal(l.fromRight, 2);
  assert.equal(l.left.id, 'a');
  assert.equal(l.right.id, 'c');
  assert.match(l.depthHint, /önündeki 1\. sıradaki/);
  assert.equal(l.cellDesc, 'yukarıdan 3. kat, soldan 2. bölme');
  assert.equal(shortLocation(books[1], idx, cfg), 'C2 · 2. sıra · 2. kitap');
});

test('Yerleştirme: aynı yazarın yanına önerir', () => {
  const books = [
    mk('a', 'Kitap 1', ['Elif Şafak'], L('B4', 1, 1)),
    mk('b', 'Başka', ['Biri'], L('B4', 1, 2)),
    mk('c', 'Üçüncü', ['Öteki'], L('A1', 3, 1)),
  ];
  const idx = buildIndex(books);
  const s = suggestPlacements({ id: 'new', title: 'Yeni', authors: ['Elif ŞAFAK'], pages: 300 }, idx, cfg);
  assert.equal(s[0].cell, 'B4');
  assert.equal(s[0].row, 1);
  assert.equal(s[0].after, 'a');
  const d = describeTarget({ ...s[0], bookId: 'new' }, idx, cfg);
  assert.match(d.where, /Kitap 1/);
});

test('Yerleştirme: bölme teması ve dolu sıra atlanır', () => {
  const c = defaultConfig();
  c.cases[0].cells.E5 = { label: 'Gezi' };
  c.cases[0].cells.A1 = { off: true };
  const full = Array.from({ length: 16 }, (_, i) => mk('f' + i, 'Kalın ' + i, ['Q'], L('E5', 3, i + 1), { pages: 300 }));
  const idx = buildIndex(full);
  const s = suggestPlacements({ id: 'n', title: 'İrlanda', authors: ['K'], categories: ['Travel', 'Gezi rehberi'], pages: 200 }, idx, c);
  assert.equal(s[0].cell, 'E5');
  assert.notEqual(s[0].row, 3); // 3. sıra dolu (16 × 22 mm > 330 mm)
  assert.ok(!s.some((x) => x.cell === 'A1'), 'kapalı bölme önerilmemeli');
});

test('Boş bölmede önce arka sıra; önü doluysa ön sıra', () => {
  const idx0 = buildIndex([]);
  const s0 = suggestPlacements({ id: 'n', title: 'T', authors: [] }, idx0, cfg);
  assert.equal(s0[0].row, 3);
  const books = [mk('a', 'A', ['x'], L('A1', 1, 1))];
  const s1 = suggestPlacements({ id: 'n', title: 'T', authors: [] }, buildIndex(books), cfg);
  assert.equal(s1[0].cell, 'A1');
  assert.equal(s1[0].row, 1);
});

test('planPlacement / planShift / planReverse yeniden numaralandırır', () => {
  let books = [mk('a', 'A', [], L('C1', 1, 1)), mk('b', 'B', [], L('C1', 1, 2)), mk('c', 'C', [], L('C1', 1, 3))];
  // yeni kitabı a'dan sonra ekle
  let p = planPlacement(buildIndex(books), 'n', { caseId: 'k1', cell: 'C1', row: 1, after: 'a' });
  books = apply(books, p);
  const order = () => buildIndex(books).rows.get('k1|C1|1').map((b) => b.id).join('');
  assert.equal(order(), 'anbc');
  // c'yi başka sıraya taşı → eski sırada boşluk kalır ama sıra korunur
  books = apply(books, planPlacement(buildIndex(books), 'c', { caseId: 'k1', cell: 'C1', row: 2, after: 'end' }));
  assert.equal(order(), 'anb');
  books = apply(books, planShift(buildIndex(books), books.find((b) => b.id === 'b'), -1));
  assert.equal(order(), 'abn');
  books = apply(books, planReverse(buildIndex(books), 'k1', 'C1', 1));
  assert.equal(order(), 'nba');
  // en başa
  books = apply(books, planPlacement(buildIndex(books), 'c', { caseId: 'k1', cell: 'C1', row: 1, after: 'start' }));
  assert.equal(order(), 'cnba');
});

test('Arama: Türkçe karakter, yazar, ISBN', () => {
  const books = [
    mk('1', 'Gökyüzünde Nehirler Var', ['Elif Şafak'], null, { isbn: '9786050959307' }),
    mk('2', 'Satın Al Rock Yıldızı', ['Teoman'], null),
    mk('3', 'Kürk Mantolu Madonna', ['Sabahattin Ali'], null, { publisher: 'YKY' }),
  ];
  assert.deepEqual(searchBooks(books, 'gokyuzu').map((b) => b.id), ['1']);
  assert.deepEqual(searchBooks(books, 'ŞAFAK').map((b) => b.id), ['1']);
  assert.deepEqual(searchBooks(books, 'yildiz').map((b) => b.id), ['2']);
  assert.deepEqual(searchBooks(books, 'sabahattin madonna').map((b) => b.id), ['3']);
  assert.deepEqual(searchBooks(books, '0959307').map((b) => b.id), ['1']);
  assert.deepEqual(searchBooks(books, 'yky').map((b) => b.id), ['3']);
});

test('Benzer başlık (farklı baskı) tespiti', () => {
  const books = [mk('1', 'Kürk Mantolu Madonna', ['Sabahattin Ali'], null, { isbn: '9789753638029' })];
  const sim = findSimilar(books, { title: 'KÜRK MANTOLU MADONNA', authors: [], isbn: '9789750718533' });
  assert.equal(sim.length, 1);
  assert.equal(findSimilar(books, { title: 'Başka Kitap', authors: [], isbn: '1' }).length, 0);
});

test('Kalınlık tahmini', () => {
  assert.equal(thicknessMm({ pages: 300 }), 22);
  assert.equal(thicknessMm({}), 22);
  assert.equal(thicknessMm({ thicknessMm: 45, pages: 100 }), 45);
});
