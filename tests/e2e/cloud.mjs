// Bulut modu testi (Firebase emülatörü ile): giriş, e-posta doğrulama, üyelik kuralı, iki cihaz eşitlemesi.
// Önce emülatörü başlat:  npx firebase-tools emulators:start --only firestore,auth --project demo-kitaplik
// Sonra:                   node tests/e2e/cloud.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const PORT = 8124;
const PROJECT = 'demo-kitaplik';
const URL_ = `http://localhost:${PORT}/?emulator=${PROJECT}#/`;
const EMAIL = 'aile@example.com';
const PW = 'gizli123';

async function verifyAllEmails() {
  const r = await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/oobCodes`);
  const { oobCodes } = await r.json();
  for (const c of oobCodes.filter((x) => x.requestType === 'VERIFY_EMAIL')) {
    await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:update?key=demo-key', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode: c.oobCode }),
    });
  }
}
// eslint-disable-next-line no-unused-vars
async function addMember(email) {
  const r = await fetch(
    `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/members?documentId=${encodeURIComponent(email)}`,
    { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { name: { stringValue: 'Test' } } }) },
  );
  assert.ok(r.ok, 'üye eklenemedi: ' + (await r.text()));
}
async function reset() {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
}

const server = spawn(process.execPath, [path.join(root, 'scripts', 'serve.mjs'), String(PORT)], { stdio: 'pipe' });
await new Promise((r) => server.stdout.once('data', r));
const browser = await chromium.launch();
const errors = [];
try {
  await reset();
  const mkPage = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'tr-TR' });
    await ctx.route('https://www.googleapis.com/books/**', (route) => route.fulfill({
      json: { totalItems: 1, items: [{ volumeInfo: { title: 'Kürk Mantolu Madonna', authors: ['Sabahattin Ali'], pageCount: 160 } }] },
    }));
    await ctx.route('https://openlibrary.org/**', (route) => route.fulfill({ json: {} }));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  };

  // Cihaz 1: hesap oluştur
  const a = await mkPage();
  await a.goto(URL_);
  await a.waitForSelector('text=Evdeki kitapları görmek için giriş yap');
  await a.fill('input[name=email]', EMAIL);
  await a.fill('input[name=pw]', PW);
  await a.click('[data-mode="up"]');
  await a.waitForSelector('text=E-postanı doğrula');

  // E-posta doğrulandı ama üye değil → erişim yok
  await verifyAllEmails();
  await a.click('[data-act="reload"]');
  await a.waitForSelector('text=Erişim izni yok', { timeout: 15000 });

  // İlk kurulum: kitaplığı sahiplen → uygulama açılır
  await a.click('[data-act="claim"]');
  await a.waitForSelector('text=Henüz kitap yok', { timeout: 15000 });
  await a.waitForSelector('#sync >> text=Eşitlendi');

  // Kitap ekle (Var mı? → yeni → kaydet)
  await a.goto(URL_.replace('#/', '#/okut'));
  await a.fill('#manual input[name=isbn]', '9789750718533');
  await a.press('#manual input[name=isbn]', 'Enter');
  await a.waitForSelector('text=Bu kitap evde YOK');
  await a.click('[data-act="save"]');
  await a.waitForSelector('#toast.show >> text=Kaydedildi');

  // Cihaz 2: aynı hesapla giriş → kitabı ve konumunu görür
  const b = await mkPage();
  await b.goto(URL_);
  await b.fill('input[name=email]', EMAIL);
  await b.fill('input[name=pw]', PW);
  await b.click('[data-mode="in"]');
  await b.waitForSelector('.bookitem >> text=Kürk Mantolu Madonna', { timeout: 15000 });
  const chip = await b.textContent('.bookitem .chip');
  assert.match(chip, /A1 · 3\. sıra · 1\. kitap/);

  // Cihaz 2'de taşı → cihaz 1 anında görür
  await b.click('.bookitem');
  await b.click('[data-act="move"]');
  await b.click('.sheet [data-cell="B2"]');
  await b.click('.sheet [data-row="1"]');
  await b.click('.sheet [data-ok]');
  await a.goto(URL_);
  await a.waitForSelector('.bookitem .chip >> text=B2', { timeout: 10000 });

  // Sahip, Ayarlar → Üyeler'den aile üyesi ekler
  await a.goto(URL_.replace('#/', '#/ayarlar'));
  await a.waitForSelector('[data-members] >> text=sahip');
  await a.fill('form[data-member-form] input[name=email]', 'Es@Example.com');
  await a.press('form[data-member-form] input[name=email]', 'Enter');
  await a.waitForSelector('[data-members] >> text=es@example.com');

  // Eklenen aile üyesi hesap açınca kitapları görür
  const d = await mkPage();
  await d.goto(URL_);
  await d.fill('input[name=email]', 'es@example.com');
  await d.fill('input[name=pw]', PW);
  await d.click('[data-mode="up"]');
  await d.waitForSelector('text=E-postanı doğrula');
  await verifyAllEmails();
  await d.click('[data-act="reload"]');
  await d.waitForSelector('.bookitem >> text=Kürk Mantolu Madonna', { timeout: 15000 });

  // Üye olmayan doğrulanmış kullanıcı kitapları okuyamaz ve sahiplenemez
  const c = await mkPage();
  await c.goto(URL_);
  await c.fill('input[name=email]', 'yabanci@example.com');
  await c.fill('input[name=pw]', PW);
  await c.click('[data-mode="up"]');
  await c.waitForSelector('text=E-postanı doğrula');
  await verifyAllEmails();
  await c.click('[data-act="reload"]');
  await c.waitForSelector('text=Erişim izni yok', { timeout: 15000 });
  await c.click('[data-act="claim"]');
  await c.waitForSelector('#toast.show >> text=zaten bir sahibi var');

  // Sahip üyeyi çıkarır → üye artık göremez
  await a.click('[data-act="rmmember"][data-email="es@example.com"]');
  await a.click('.sheet .btn.danger');
  await a.waitForSelector('[data-members] >> text=es@example.com', { state: 'detached' });
  await d.reload();
  await d.waitForSelector('text=Erişim izni yok', { timeout: 15000 });

  assert.deepEqual(errors, []);
  console.log('Bulut E2E: tüm adımlar başarılı ✓');
} catch (e) {
  console.error('Bulut E2E HATA:', e.message);
  if (errors.length) console.error(errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
