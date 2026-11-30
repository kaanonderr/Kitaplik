// Uygulama girişi: depo seçimi (yerel / Firebase), giriş ekranı, yönlendirme.

import userConfig from '../config.js';
import { app, setBooks, setConfig, subscribe } from './state.js';
import { createLocalStore } from './store/local.js';
import { setGoogleBooksKeys } from './lookup.js';
import { runRepair } from './repair.js';
import { html, $, toast, closeAllSheets } from './ui.js';
import * as M from './model.js';
import search from './views/search.js';
import book from './views/book.js';
import scan from './views/scan.js';
import { shelfView, cellView } from './views/shelf.js';
import settings from './views/settings.js';
import labels from './views/labels.js';

const routes = [
  [/^\/?$/, search, 'search'],
  [/^\/kitap\/([^/]+)$/, book, 'search'],
  [/^\/okut$/, scan, 'scan'],
  [/^\/raf(?:\/([^/]+))?$/, shelfView, 'shelf'],
  [/^\/bolme\/([^/]+)\/([A-Z]\d{1,2})$/, cellView, 'shelf'],
  [/^\/ayarlar$/, settings, 'settings'],
  [/^\/etiketler$/, labels, 'settings'],
];

let current = null;

function route() {
  if (!app.ready) return;
  const hash = decodeURIComponent(location.hash.slice(1)) || '/';
  const [path, qs] = hash.split('?');
  const query = new URLSearchParams(qs || '');
  closeAllSheets();
  for (const [re, view, tab] of routes) {
    const m = re.exec(path);
    if (!m) continue;
    if (current && current.unmount) current.unmount();
    current = view;
    // Her ekran için yeni kap: eski olay dinleyicileri birikmesin
    const el = document.createElement('div');
    $('#view').replaceChildren(el);
    window.scrollTo(0, 0);
    document.querySelectorAll('#tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
    view.mount(el, m.slice(1).filter((x) => x !== undefined), query);
    return;
  }
  location.replace('#/');
}

window.addEventListener('hashchange', route);
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-back]')) return;
  if (history.length > 1) history.back();
  else location.hash = '#/';
});
let projectKey = '';
function applyBookKeys() {
  // Sırayla: config.js'teki anahtar, Ayarlar'dan girilen anahtar, Firebase proje anahtarı, en son anahtarsız
  setGoogleBooksKeys([userConfig.googleBooksApiKey, app.config.googleBooksApiKey, projectKey]);
}
let lastKeySig = '';
subscribe(() => {
  const sig = app.config.googleBooksApiKey || '';
  if (sig !== lastKeySig) { lastKeySig = sig; applyBookKeys(); }
  if (app.ready && current && current.update) current.update();
});
// Bilgisi eksik kitapları arka planda tamamla (açılışta ve internet geri gelince)
window.addEventListener('online', () => { if (app.ready) runRepair(); });

// ------------------------------------------------------------------ bağlantı göstergesi
let syncState = { pending: false, fromCache: false };
function paintSync() {
  const s = $('#sync');
  if (!app.store || app.store.mode === 'local') {
    s.className = 'sync local';
    s.textContent = 'Yerel mod';
  } else if (navigator.onLine && syncState.pending) {
    s.className = 'sync off';
    s.textContent = 'Kaydediliyor…';
  } else if (navigator.onLine) {
    s.className = 'sync on';
    s.textContent = 'Eşitlendi';
  } else {
    s.className = 'sync off';
    s.textContent = 'Çevrimdışı — sonra eşitlenecek';
  }
}
window.addEventListener('online', paintSync);
window.addEventListener('offline', paintSync);

// ------------------------------------------------------------------ veri başlatma
let started = false;
function startData() {
  if (started) return;
  started = true;
  let gotBooks = false;
  let gotConfig = false;
  const ready = () => {
    if (app.ready || !gotBooks || !gotConfig) return;
    app.ready = true;
    $('#tabbar').hidden = false;
    paintSync();
    route();
    setTimeout(() => runRepair(), 2500);
  };
  app.store.start({
    onBooks: (b) => { setBooks(b); gotBooks = true; ready(); },
    onConfig: (c) => { setConfig(c); gotConfig = true; ready(); },
    onDenied: () => showDenied(),
    onSync: (st) => { syncState = st; paintSync(); },
  });
  // İlk açılış çevrimdışıysa ayar belgesi gelmeyebilir: varsayılanla devam et
  setTimeout(() => { if (gotBooks && !gotConfig) { setConfig(M.defaultConfig()); gotConfig = true; ready(); } }, 5000);
}

// ------------------------------------------------------------------ giriş ekranları (bulut modu)
function authError(e) {
  const c = (e && e.code) || '';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return 'E-posta veya şifre hatalı.';
  if (c.includes('email-already-in-use')) return 'Bu e-posta ile zaten hesap var; giriş yap.';
  if (c.includes('weak-password')) return 'Şifre en az 6 karakter olmalı.';
  if (c.includes('invalid-email')) return 'E-posta adresi geçersiz.';
  if (c.includes('popup')) return 'Google penceresi kapatıldı veya engellendi.';
  if (c.includes('unauthorized-domain')) return 'Bu alan adı Firebase\'de yetkili değil (Authentication → Settings → Authorized domains).';
  if (c.includes('operation-not-allowed')) return 'Bu giriş yöntemi Firebase\'de açık değil (Authentication → Sign-in method).';
  if (c.includes('network')) return 'İnternet bağlantısı yok.';
  return 'Giriş yapılamadı: ' + (c || (e && e.message));
}

function showLogin() {
  $('#tabbar').hidden = true;
  const el = document.createElement('div');
  $('#view').replaceChildren(el);
  el.innerHTML = String(html`<div class="login">
    <div class="card">
      <h1>Kitaplık</h1>
      <p class="muted">Evdeki kitapları görmek için giriş yap.</p>
      <button class="btn block big" data-google>
        <svg viewBox="0 0 24 24" style="stroke:none"><path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.2-2.7l-3.5-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.2v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.2a11 11 0 0 0 0 9.8l3.6-2.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.1-3.1A11 11 0 0 0 2.2 7.1l3.6 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>
        Google ile giriş yap</button>
      <div class="sep"></div>
      <form data-form>
        <label class="field"><span>E-posta</span><input name="email" type="email" autocomplete="username" required></label>
        <label class="field"><span>Şifre</span><input name="pw" type="password" autocomplete="current-password" required minlength="6"></label>
        <p class="muted" data-err style="color:var(--danger)"></p>
        <div class="btns"><button class="btn primary" data-mode="in">Giriş yap</button><button class="btn" data-mode="up">Hesap oluştur</button></div>
        <p><a href="#" data-reset>Şifremi unuttum</a></p>
      </form>
    </div></div>`);
  const f = $('[data-form]', el);
  const err = $('[data-err]', el);
  let mode = 'in';
  el.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { mode = b.dataset.mode; }));
  f.onsubmit = async (e) => {
    e.preventDefault();
    err.textContent = '';
    try {
      if (mode === 'up') await app.store.signUpEmail(f.email.value.trim(), f.pw.value);
      else await app.store.signInEmail(f.email.value.trim(), f.pw.value);
    } catch (x) { err.textContent = authError(x); }
  };
  $('[data-google]', el).onclick = async () => {
    err.textContent = '';
    try { await app.store.signInGoogle(); } catch (x) { err.textContent = authError(x); }
  };
  $('[data-reset]', el).onclick = async (e) => {
    e.preventDefault();
    if (!f.email.value) { err.textContent = 'Önce e-posta adresini yaz.'; return; }
    try { await app.store.resetPassword(f.email.value.trim()); toast('Şifre sıfırlama e-postası gönderildi'); } catch (x) { err.textContent = authError(x); }
  };
}

let deniedShown = false;
function showDenied() {
  app.ready = false;
  $('#tabbar').hidden = true;
  if (deniedShown) return; // iki dinleyici de aynı anda reddedilebilir
  deniedShown = true;
  const u = app.store.user;
  const el = document.createElement('div');
  $('#view').replaceChildren(el);
  const verified = u && u.emailVerified;
  el.innerHTML = String(html`<div class="login"><div class="card">
    ${verified
      ? html`<h1>Erişim izni yok</h1>
        <p><b>${u.email}</b> hesabı bu kitaplığa üye değil.</p>
        <p class="muted" style="font-size:.9rem">Kitaplığa zaten üye olan biri seni uygulamada
          <b>Ayarlar → Üyeler</b> bölümünden eklemeli. Sonra “Yenile”ye bas.</p>
        <div class="notice" style="margin-top:12px"><b>İlk kurulum mu?</b> Kitaplığı ilk kez kuruyorsan
          sahibi sen ol; sonra ailenden kişileri sen eklersin.
          <div class="btns" style="margin-top:8px"><button class="btn primary" data-act="claim">Bu kitaplığı sahiplen</button></div></div>`
      : html`<h1>E-postanı doğrula</h1>
        <p><b>${u && u.email}</b> adresine bir doğrulama bağlantısı gönderdik. Bağlantıya tıkla, sonra “Doğruladım”a bas.</p>
        <p class="muted" style="font-size:.9rem">Gelmediyse istenmeyen (spam) klasörüne bak.</p>`}
    <div class="btns" style="margin-top:12px">
      <button class="btn ${verified ? '' : 'primary'}" data-act="reload">${verified ? 'Yenile' : 'Doğruladım'}</button>
      ${verified ? '' : html`<button class="btn" data-act="resend">Tekrar gönder</button>`}
      <button class="btn ghost" data-act="out">Çıkış yap</button>
    </div></div></div>`);
  el.querySelector('[data-act="reload"]').onclick = async () => { await app.store.refreshUser().catch(() => {}); location.reload(); };
  const rs = el.querySelector('[data-act="resend"]');
  if (rs) rs.onclick = () => app.store.sendVerification().then(() => toast('Gönderildi'), () => toast('Biraz bekleyip tekrar dene'));
  const cl = el.querySelector('[data-act="claim"]');
  if (cl) {
    cl.onclick = async () => {
      cl.disabled = true;
      try {
        await app.store.claimOwnership();
        toast('Kitaplık senin! Açılıyor…');
        setTimeout(() => location.reload(), 600);
      } catch (e) {
        cl.disabled = false;
        toast(e && e.code === 'permission-denied'
          ? 'Sahiplenilemedi: kitaplığın zaten bir sahibi var (seni Ayarlar → Üyeler\'den eklemeli) ya da Firestore kuralları henüz yayınlanmamış.'
          : 'Olmadı: ' + ((e && (e.code || e.message)) || e), 5000);
      }
    };
  }
  el.querySelector('[data-act="out"]').onclick = async () => { await app.store.signOut(); location.reload(); };
}

// ------------------------------------------------------------------ açılış
async function boot() {
  const params = new URLSearchParams(location.search);
  let fbConfig = userConfig.firebase || {};
  let emulator = false;
  const isLocalhost = ['localhost', '127.0.0.1'].includes(location.hostname);
  // Geliştirme: http://localhost:8000/?local → yerel mod (Firebase'e bağlanma)
  if (isLocalhost && params.has('local')) fbConfig = {};
  // Geliştirme: http://localhost:8000/?emulator → yerel Firebase emülatörüne bağlan
  if (isLocalhost && params.has('emulator')) {
    fbConfig = { apiKey: 'demo-key', authDomain: 'localhost', projectId: params.get('emulator') || 'demo-kitaplik', appId: 'demo' };
    emulator = true;
  }
  if (!emulator) projectKey = fbConfig.apiKey || '';
  applyBookKeys();
  if (fbConfig.apiKey && fbConfig.projectId) {
    try {
      const { createFirebaseStore } = await import('./store/firebase.js');
      app.store = await createFirebaseStore(fbConfig, {
        emulator,
        onError: (e) => {
          console.error(e);
          if (e && e.code === 'permission-denied') showDenied();
          else toast('Kaydedilemedi: ' + ((e && (e.code || e.message)) || e));
        },
      });
    } catch (e) {
      console.error(e);
      $('#view').innerHTML = String(html`<div class="empty"><p>Firebase başlatılamadı. config.js ayarlarını kontrol et.</p><p class="muted">${e.message}</p></div>`);
      return;
    }
    paintSync();
    app.store.onAuth((user) => {
      if (!user) { started = false; app.ready = false; showLogin(); } else startData();
    });
  } else {
    app.store = createLocalStore();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    startData();
  }
}

if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

window.__kitaplik = app; // hata ayıklama için
boot();
