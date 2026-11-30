import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { isbn13to10, parseBarcode, parseManualCode } from '../../public/js/isbn.js';
import { lookupIsbnDetailed, setGoogleBooksKeys } from '../../public/js/lookup.js';

const calls = [];
let handler = () => ({ status: 404, body: {} });
globalThis.fetch = async (url) => {
  calls.push(String(url));
  const { status, body } = handler(String(url));
  return { ok: status >= 200 && status < 300, status, json: async () => body };
};
beforeEach(() => { calls.length = 0; });

const gItem = (title, ids) => ({ volumeInfo: { title, authors: ['Yazar'], industryIdentifiers: ids.map((identifier) => ({ type: identifier.length === 13 ? 'ISBN_13' : 'ISBN_10', identifier })) } });

test('ISBN-13 → ISBN-10 ve barkod türleri', () => {
  assert.equal(isbn13to10('9789750718533'), '9750718534');
  assert.equal(isbn13to10('9790000000001'), null);
  assert.deepEqual(parseBarcode('9789750718533'), { isbn: '9789750718533' });
  assert.deepEqual(parseBarcode('8690637000010'), { ean: '8690637000010' }); // ISBN olmayan mağaza barkodu
  assert.equal(parseBarcode('8690637000011'), null); // hatalı kontrol hanesi
  assert.deepEqual(parseManualCode('975-07-1853-4'), { isbn: '9789750718533' }); // ISBN-10 elle
});

test('Kota dolu (429) → "bulunamadı" değil "error" döner', async () => {
  setGoogleBooksKeys([]);
  handler = (u) => (u.includes('googleapis') ? { status: 429, body: {} } : { status: 200, body: {} });
  const r = await lookupIsbnDetailed('9789750718533');
  assert.equal(r.status, 'error');
});

test('Anahtar yetkisizse (403) anahtarsız dener', async () => {
  setGoogleBooksKeys(['KEY1']);
  handler = (u) => {
    if (u.includes('googleapis') && u.includes('key=KEY1')) return { status: 403, body: {} };
    if (u.includes('googleapis')) return { status: 200, body: { items: [gItem('Kürk Mantolu Madonna', ['9789750718533'])] } };
    return { status: 200, body: {} };
  };
  const r = await lookupIsbnDetailed('9789750718533');
  assert.equal(r.status, 'found');
  assert.equal(r.info.title, 'Kürk Mantolu Madonna');
});

test('ISBN-13 ile yoksa ISBN-10 ile bulur (eski 975… kitaplar)', async () => {
  setGoogleBooksKeys([]);
  handler = (u) => {
    if (u.includes('googleapis') && u.includes('isbn%3A9750718534')) return { status: 200, body: { items: [gItem('Eski Baskı', ['9750718534'])] } };
    if (u.includes('googleapis')) return { status: 200, body: { totalItems: 0 } };
    return { status: 200, body: {} };
  };
  const r = await lookupIsbnDetailed('9789750718533');
  assert.equal(r.status, 'found');
  assert.equal(r.info.title, 'Eski Baskı');
  assert.ok(calls.some((c) => c.includes('isbn%3A9750718534')));
});

test('Hiçbir kaynakta yoksa "notfound"', async () => {
  setGoogleBooksKeys([]);
  handler = (u) => (u.includes('googleapis') ? { status: 200, body: { totalItems: 0 } } : { status: 200, body: { docs: [] } });
  const r = await lookupIsbnDetailed('9789750718533');
  assert.equal(r.status, 'notfound');
});

test('Open Library arama yedeği', async () => {
  setGoogleBooksKeys([]);
  handler = (u) => {
    if (u.includes('googleapis')) return { status: 200, body: { totalItems: 0 } };
    if (u.includes('search.json')) return { status: 200, body: { docs: [{ title: 'OL Kitap', author_name: ['A'], cover_i: 5 }] } };
    return { status: 200, body: {} };
  };
  const r = await lookupIsbnDetailed('9789750718533');
  assert.equal(r.status, 'found');
  assert.equal(r.info.title, 'OL Kitap');
});
