// Ayarlar: kitaplık ölçüleri, bölme ayarları (sıra sayısı, tema, kullanılmıyor), yedekleme, hesap.

import { html, $, on, sheet, toast, confirmSheet, download } from '../ui.js';
import { app, saveConfig, importAll } from '../state.js';
import * as M from '../model.js';
import { caseGrid } from '../components.js';
import { diagnoseSources } from '../lookup.js';
import { runRepair, missingInfoBooks, repairState } from '../repair.js';

const VERSION = '1.0.0';

function booksIn(caseId, predicate = () => true) {
  return app.books.filter((b) => b.loc && b.loc.caseId === caseId && predicate(b));
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default {
  mount(el) {
    this.el = el;
    this.paint();
    on(el, 'click', '[data-act]', (e, t) => this.act(t.dataset.act, t));
    on(el, 'click', '[data-cell]', (e, t) => this.editCell(t.closest('[data-case-id]').dataset.caseId, t.dataset.cell));
    on(el, 'submit', 'form[data-case-form]', (e, f) => { e.preventDefault(); this.saveCase(f); });
    on(el, 'submit', 'form[data-member-form]', (e, f) => { e.preventDefault(); this.addMember(f); });
    on(el, 'submit', 'form[data-key-form]', async (e, f) => {
      e.preventDefault();
      const cfg = structuredClone(app.config);
      cfg.googleBooksApiKey = f.key.value.trim();
      await saveConfig(cfg);
      toast('Kaydedildi');
    });
    this.members = null;
    this.owner = null;
    if (app.store.mode === 'cloud') {
      this.unMembers = app.store.watchMembers((list) => { this.members = list; this.paintMembers(); });
      app.store.getOwner().then((o) => { this.owner = o; this.paintMembers(); }, () => {});
    }
  },
  unmount() {
    if (this.unMembers) this.unMembers();
    this.unMembers = null;
  },
  update() {
    // Form doldururken ekranı yenileme (yazılanlar kaybolmasın)
    if (this.el.contains(document.activeElement) && document.activeElement.matches('input,select,textarea')) return;
    this.paint();
  },
  paint() {
    const st = app.store;
    this.el.innerHTML = String(html`
      <h1>Ayarlar</h1>
      <div class="card">
        <h2>Hesap ve eşitleme</h2>
        ${st.mode === 'cloud'
          ? html`<p>☁️ <b>Bulut modu</b> — veriler tüm cihazlarda eşitleniyor.</p>
              <p class="muted">Giriş: ${st.user && st.user.email}</p>
              <button class="btn" data-act="signout">Çıkış yap</button>
              <div class="sep"></div>
              <h2>Üyeler</h2>
              <p class="muted" style="font-size:.9rem">Kitaplığı sadece bu listedeki kişiler görebilir. Aile üyesinin Google (veya giriş yapacağı) e-postasını ekle.</p>
              <div data-members><p class="muted">Yükleniyor…</p></div>
              <form data-member-form class="row" style="margin-top:8px" autocomplete="off">
                <input name="email" type="email" placeholder="ornek@gmail.com" required aria-label="Üye e-postası">
                <button class="btn primary">Ekle</button>
              </form>`
          : html`<p>💾 <b>Yerel mod</b> — veriler sadece <b>bu tarayıcıda</b> saklanıyor.</p>
              <p class="muted" style="font-size:.9rem">Telefon, bilgisayar ve kitapçıda her yerden aynı listeyi görmek için Firebase'i bağla
              (README dosyasındaki adımlar, ~15 dk). Sonra buradaki verileri “Yedeği indir” ile alıp bulut modunda “Yedek yükle” ile aktarabilirsin.</p>`}
      </div>

      ${app.config.cases.map((k) => this.caseCard(k))}
      <div class="btns" style="margin-bottom:12px"><button class="btn" data-act="addcase">+ Başka bir kitaplık ekle</button></div>

      <div class="card">
        <h2>Kitap bilgi kaynakları</h2>
        <p class="muted" style="font-size:.9rem">Barkoddan kitap bilgisi Google Books ve Open Library'den gelir.
          <b>${missingInfoBooks().length}</b> kitabın bilgisi eksik.</p>
        <div data-diag></div>
        <div class="btns">
          <button class="btn" data-act="diag">Kaynakları test et</button>
          <button class="btn" data-act="repairnow" ${repairState.running ? 'disabled' : ''}>Eksik bilgileri şimdi ara</button>
        </div>
        <details style="margin-top:10px"><summary class="muted">Google Books API anahtarı (isteğe bağlı)</summary>
          <form data-key-form class="row" style="margin-top:8px" autocomplete="off">
            <input name="key" placeholder="AIza…" value="${app.config.googleBooksApiKey || ''}" aria-label="Google Books API anahtarı">
            <button class="btn">Kaydet</button>
          </form>
          <p class="muted" style="font-size:.82rem">Varsayılan olarak Firebase projesinin anahtarı kullanılır; bunun için Google Cloud'da
            Books API'nin açık olması gerekir. Ayrı bir anahtar oluşturduysan buraya yaz (tüm üyelerin cihazlarında kullanılır).</p>
        </details>
      </div>

      <div class="card">
        <h2>Etiketler</h2>
        <p class="muted" style="font-size:.9rem">Her bölmeye kodunu (A1, B3…) yapıştırırsan aranan kitap saniyede bulunur.</p>
        <a class="btn" href="#/etiketler">🏷️ Bölme etiketlerini yazdır</a>
      </div>

      <div class="card">
        <h2>Yedekleme</h2>
        <div class="btns">
          <button class="btn" data-act="export">Yedeği indir (JSON)</button>
          <button class="btn" data-act="csv">Excel için indir (CSV)</button>
          <label class="btn">Yedek yükle<input type="file" accept="application/json,.json" hidden data-import></label>
        </div>
      </div>
      <p class="muted center" style="font-size:.78rem">Kitaplık v${VERSION} · ${app.books.length} kitap</p>`);
    this.paintMembers();
    const imp = $('[data-import]', this.el);
    imp.onchange = () => { const f = imp.files[0]; imp.value = ''; if (f) this.importFile(f); };
  },

  paintMembers() {
    const box = $('[data-members]', this.el);
    if (!box || !this.members) return;
    const me = (app.store.user && app.store.user.email || '').toLowerCase();
    const list = this.members.slice().sort((a, b) => (a.email === this.owner ? -1 : b.email === this.owner ? 1 : a.email.localeCompare(b.email)));
    box.innerHTML = String(html`<ul class="list session">${list.map((m) => html`<li>
      <span class="grow">${m.email}</span>
      ${m.email === this.owner ? html`<span class="chip">sahip</span>` : m.email === me ? html`<span class="chip gray">sen</span>` : ''}
      ${m.email !== this.owner && m.email !== me ? html`<button class="btn small danger" data-act="rmmember" data-email="${m.email}">Çıkar</button>` : ''}
    </li>`)}</ul>`);
  },

  async addMember(f) {
    const email = f.email.value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('E-posta geçersiz'); return; }
    try {
      await app.store.addMember(email);
      f.reset();
      toast(email + ' eklendi. Artık giriş yapınca kitaplığı görecek.', 4000);
    } catch (e) {
      toast('Eklenemedi: ' + ((e && e.code) || e));
    }
  },

  caseCard(k) {
    const count = booksIn(k.id).length;
    return html`<div class="card" data-case-id="${k.id}">
      <form data-case-form data-id="${k.id}">
        <h2>${k.name}</h2>
        <label class="field"><span>Adı</span><input name="name" value="${k.name}"></label>
        <div class="grid2">
          <label class="field"><span>Kat (yukarıdan aşağı)</span><input name="rows" type="number" min="1" max="12" value="${k.rows}"></label>
          <label class="field"><span>Sütun (soldan sağa)</span><input name="cols" type="number" min="1" max="12" value="${k.cols}"></label>
          <label class="field"><span>Her bölmede kaç sıra (derinlik)</span><input name="depth" type="number" min="1" max="5" value="${k.depth}"></label>
          <label class="field"><span>Bölme iç genişliği (cm)</span><input name="width" type="number" min="10" max="200" step="0.5" value="${k.widthMm / 10}"></label>
        </div>
        <div class="btns"><button class="btn primary">Kaydet</button>
          ${app.config.cases.length > 1 ? html`<button type="button" class="btn danger" data-act="delcase" data-id="${k.id}">Sil</button>` : ''}</div>
      </form>
      <div class="sep"></div>
      <h3>Bölmeleri ayarla</h3>
      <p class="muted" style="font-size:.85rem">Bir bölmeye dokun: sıra sayısını değiştir, tema ver (ör. “Roman”, “Gezi”, “Sınav”)
        ya da biblo/dekor için “kullanılmıyor” yap. Tema verilen bölmeler, aynı türdeki yeni kitaplara önerilir.</p>
      ${caseGrid(k, { mode: 'pick', allowOff: true })}
      <p class="muted" style="font-size:.8rem;margin-top:8px">${count} kitap bu kitaplıkta.</p>
    </div>`;
  },

  async saveCase(f) {
    const id = f.dataset.id;
    const cfg = structuredClone(app.config);
    const k = cfg.cases.find((c) => c.id === id);
    const next = {
      name: f.name.value.trim() || k.name,
      rows: Math.min(12, Math.max(1, Number(f.rows.value) || k.rows)),
      cols: Math.min(12, Math.max(1, Number(f.cols.value) || k.cols)),
      depth: Math.min(5, Math.max(1, Number(f.depth.value) || k.depth)),
      widthMm: Math.round((Number(f.width.value) || k.widthMm / 10) * 10),
    };
    const lost = booksIn(id, (b) => {
      const p = M.parseCell(b.loc.cell);
      const ov = k.cells[b.loc.cell] || {};
      const depth = Number(ov.depth) || next.depth;
      return !p || p.r >= next.rows || p.c >= next.cols || b.loc.row > depth;
    });
    if (lost.length && !(await confirmSheet(`${lost.length} kitabın konumu bu değişiklikle kitaplığın dışında kalacak (“geçersiz konum” olarak işaretlenir). Devam edilsin mi?`, { ok: 'Devam' }))) return;
    Object.assign(k, next);
    await saveConfig(cfg);
    toast('Kaydedildi');
    this.paint();
  },

  async editCell(caseId, code) {
    const cfg = structuredClone(app.config);
    const k = cfg.cases.find((c) => c.id === caseId);
    const info = M.cellInfo(k, code);
    const n = app.books.filter((b) => b.loc && b.loc.caseId === caseId && b.loc.cell === code).length;
    const res = await sheet(String(html`<form data-f>
      <h2>${code} bölmesi</h2>
      <p class="muted" style="margin-top:-4px">${M.cellDescription(info)} · ${n} kitap</p>
      <label class="field"><span>Kaç sıra derin?</span>
        <select name="depth">${[1, 2, 3, 4, 5].map((d) => html`<option value="${d}" ${d === info.depth ? 'selected' : ''}>${d} sıra${d === k.depth ? ' (varsayılan)' : ''}</option>`)}</select></label>
      <label class="field"><span>Tema / etiket (isteğe bağlı)</span><input name="label" value="${info.label}" placeholder="ör. Roman, Gezi, Çocuk, Sınav"></label>
      <label class="field"><span>İç genişlik (cm)</span><input name="width" type="number" step="0.5" value="${info.widthMm / 10}"></label>
      <label class="check"><input type="checkbox" name="off" ${info.off ? 'checked' : ''}> Kullanılmıyor (biblo, kutu vb.)</label>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Vazgeç</button><button class="btn primary">Kaydet</button></div>
    </form>`), (el, close) => {
      const f = $('[data-f]', el);
      f.onsubmit = (e) => {
        e.preventDefault();
        close({ depth: Number(f.depth.value), label: f.label.value.trim(), widthMm: Math.round(Number(f.width.value) * 10), off: f.off.checked });
      };
    });
    if (!res) return;
    const deep = app.books.filter((b) => b.loc && b.loc.caseId === caseId && b.loc.cell === code && b.loc.row > res.depth).length;
    if (deep && !(await confirmSheet(`${code} bölmesinde ${res.depth}. sıradan arkada ${deep} kitap var; konumları geçersiz olacak. Devam?`, { ok: 'Devam' }))) return;
    const o = {};
    if (res.depth !== k.depth) o.depth = res.depth;
    if (res.label) o.label = res.label;
    if (res.widthMm && res.widthMm !== k.widthMm) o.widthMm = res.widthMm;
    if (res.off) o.off = true;
    k.cells = { ...k.cells };
    if (Object.keys(o).length) k.cells[code] = o;
    else delete k.cells[code];
    await saveConfig(cfg);
    this.paint();
  },

  async act(a, t) {
    if (a === 'diag') {
      const box = $('[data-diag]', this.el);
      box.innerHTML = '<p class="muted">Test ediliyor…</p>';
      const res = await diagnoseSources();
      box.innerHTML = String(html`<ul class="list session">${res.map((r) => html`<li><span class="grow">${r.label}</span>
        <span class="chip ${r.ok ? 'ok' : 'warn'}">${r.ok ? '✓ ' : '✗ '}${r.note}</span></li>`)}</ul>`);
      return;
    }
    if (a === 'repairnow') {
      t.disabled = true;
      toast('Eksik bilgiler aranıyor… (Ara ekranında ilerleme görünür)');
      const r = await runRepair({ force: true });
      toast(`${r.fixed} kitap tamamlandı${r.notFound ? `, ${r.notFound} kitap internette yok` : ''}${r.stoppedForQuota ? ' — servis kotası dolu, sonra tekrar denenecek' : ''}`, 4500);
      this.paint();
      return;
    }
    if (a === 'rmmember') {
      const email = t.dataset.email;
      if (!(await confirmSheet(`${email} üyelikten çıkarılsın mı? Artık kitaplığı göremez.`, { ok: 'Çıkar', danger: true }))) return;
      try { await app.store.removeMember(email); toast('Çıkarıldı'); } catch (e) { toast('Çıkarılamadı: ' + ((e && e.code) || e)); }
    } else if (a === 'signout') {
      if (await confirmSheet('Çıkış yapılsın mı?', { ok: 'Çıkış yap' })) { await app.store.signOut(); location.reload(); }
    } else if (a === 'addcase') {
      const cfg = structuredClone(app.config);
      cfg.cases.push(M.newCase(cfg));
      await saveConfig(cfg);
      this.paint();
      toast('Yeni kitaplık eklendi — ölçülerini ayarla');
    } else if (a === 'delcase') {
      const id = t.dataset.id;
      const n = booksIn(id).length;
      if (n) { toast(`Bu kitaplıkta ${n} kitap var; önce taşı veya raftan kaldır.`); return; }
      if (!(await confirmSheet('Bu kitaplık silinsin mi?', { ok: 'Sil', danger: true }))) return;
      const cfg = structuredClone(app.config);
      cfg.cases = cfg.cases.filter((c) => c.id !== id);
      await saveConfig(cfg);
      this.paint();
    } else if (a === 'export') {
      const data = { app: 'kitaplik', version: 1, exportedAt: new Date().toISOString(), config: app.config, books: app.books };
      download(`kitaplik-yedek-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 1));
    } else if (a === 'csv') {
      const head = ['Konum kodu', 'Kitaplık', 'Bölme', 'Sıra', 'Soldan', 'Kitap adı', 'Yazar', 'Yayınevi', 'Yıl', 'Sayfa', 'ISBN', 'Ödünçte', 'Not'];
      const rows = app.books.map((b) => {
        const l = M.locate(b, app.index, app.config);
        return [l && !l.invalid ? l.code : '', l && l.kase ? l.kase.name : '', b.loc ? b.loc.cell : '', b.loc ? b.loc.row : '', l ? l.fromLeft : '',
          b.title, (b.authors || []).join(', '), b.publisher, b.year, b.pages || '', b.isbn, b.lentTo, b.note];
      }).sort((x, y) => M.collator.compare(String(x[0]), String(y[0])));
      const csv = '﻿' + [head, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
      download(`kitaplik-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    }
  },

  async importFile(file) {
    let data;
    try {
      data = JSON.parse(await file.text());
      if (!Array.isArray(data.books)) throw new Error();
    } catch {
      toast('Bu dosya geçerli bir Kitaplık yedeği değil');
      return;
    }
    const replace = await sheet(String(html`<h2>Yedek yükle</h2>
      <p>${data.books.length} kitap bulundu.</p>
      <div class="stack">
        <button class="btn block" data-v="merge">Mevcutlarla birleştir</button>
        <button class="btn block danger" data-v="replace">Tümünü yedektekiyle değiştir</button>
        <button class="btn block ghost" data-close>Vazgeç</button>
      </div>`), (el, close) => on(el, 'click', '[data-v]', (e, b) => close(b.dataset.v)));
    if (!replace) return;
    await importAll({ books: data.books, config: data.config || null }, replace === 'replace');
    toast(`${data.books.length} kitap yüklendi`);
    this.paint();
  },
};
