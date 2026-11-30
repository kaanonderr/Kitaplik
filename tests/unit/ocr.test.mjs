import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findIsbns, analyzeLines, matchLocal } from '../../public/js/ocr.js';

test('Yazıdan ISBN: tireli, boşluklu, OCR karışıklıkları, ISBN-10', () => {
  assert.deepEqual(findIsbns('ISBN 978-975-07-1853-3'), ['9789750718533']);
  assert.deepEqual(findIsbns('ISBN: 978 975 O7 1853 3'), ['9789750718533']); // O → 0
  assert.deepEqual(findIsbns('ISBN 975-07-1853-4'), ['9789750718533']); // eski 10 haneli
  assert.deepEqual(findIsbns('Fiyatı 9750718534 TL'), []); // ISBN kelimesi yoksa 10 haneliyi alma
  assert.deepEqual(findIsbns('Telefon 0212 555 12 12'), []);
});

test('En büyük yazılardan arama metni', () => {
  const a = analyzeLines([
    { text: 'YAPI KREDİ YAYINLARI', conf: 80, h: 12 },
    { text: 'KÜRK MANTOLU', conf: 90, h: 60 },
    { text: 'MADONNA', conf: 88, h: 58 },
    { text: 'Sabahattin Ali', conf: 85, h: 30 },
    { text: '~ ;; ..', conf: 20, h: 70 },
  ]);
  assert.equal(a.isbns.length, 0);
  assert.match(a.query, /^KÜRK MANTOLU MADONNA Sabahattin Ali/);
});

test('Evdeki kitaplarla eşleştirme (OCR hatasına toleranslı)', () => {
  const books = [
    { id: '1', title: 'Kürk Mantolu Madonna', authors: ['Sabahattin Ali'] },
    { id: '2', title: 'İçimizdeki Şeytan', authors: ['Sabahattin Ali'] },
    { id: '3', title: 'Aşk', authors: ['Elif Şafak'] },
  ];
  assert.deepEqual(matchLocal(books, 'KURK MANT0LU MAD0NNA Sabahatin Ali').map((b) => b.id)[0], '1');
  assert.deepEqual(matchLocal(books, 'ELİF ŞAFAK AŞK').map((b) => b.id), ['3']);
  assert.deepEqual(matchLocal(books, 'Tutunamayanlar Oğuz Atay'), []);
});
