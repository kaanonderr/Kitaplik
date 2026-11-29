// Küçük arayüz yardımcıları: güvenli HTML şablonu, olay delegasyonu, bildirim, alt sayfa.

export class Raw {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}
export const raw = (s) => new Raw(String(s));

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

function part(v) {
  if (v == null || v === false || v === true) return '';
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  return esc(v);
}

/** Etiketli şablon: değerler otomatik kaçışlanır; raw()/html`` ile sarılanlar olduğu gibi kalır. */
export function html(strings, ...vals) {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += part(vals[i]) + strings[i + 1];
  return new Raw(out);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function on(root, type, selector, fn) {
  const h = (e) => {
    const t = e.target.closest(selector);
    if (t && root.contains(t)) fn(e, t);
  };
  root.addEventListener(type, h);
  return () => root.removeEventListener(type, h);
}

let toastTimer;
export function toast(msg, ms = 2400) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

const openSheets = new Set();

/**
 * Alt sayfa aç. setup(el, close) içinde olaylar bağlanır. close(değer) ile kapanır.
 * Promise kapanış değeriyle çözülür (arka plana dokunulursa null).
 */
export function sheet(content, setup = () => {}, { dismissable = true } = {}) {
  return new Promise((resolve) => {
    const root = document.getElementById('sheet-root');
    const back = document.createElement('div');
    back.className = 'sheet-backdrop';
    back.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${content}</div>`;
    root.appendChild(back);
    const el = back.firstElementChild;
    let done = false;
    const close = (val = null) => {
      if (done) return;
      done = true;
      openSheets.delete(close);
      back.remove();
      document.removeEventListener('keydown', onKey);
      resolve(val);
    };
    const onKey = (e) => { if (e.key === 'Escape' && dismissable) close(null); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', (e) => { if (e.target === back && dismissable) close(null); });
    on(el, 'click', '[data-close]', () => close(null));
    openSheets.add(close);
    setup(el, close);
  });
}

export function closeAllSheets() {
  [...openSheets].forEach((c) => c(null));
}

export function confirmSheet(message, { ok = 'Evet', cancel = 'Vazgeç', danger = false } = {}) {
  return sheet(
    String(html`<p style="font-size:1.05rem">${message}</p>
      <div class="sheet-actions"><button class="btn" data-close>${cancel}</button>
      <button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${ok}</button></div>`),
    (el, close) => { el.querySelector('[data-ok]').onclick = () => close(true); },
  ).then((v) => !!v);
}

export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
