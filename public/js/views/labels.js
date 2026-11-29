// Yazdırılabilir bölme etiketleri (A1, A2 … E5). Kesip her bölmenin ön kenarına yapıştırın.

import { html } from '../ui.js';
import { app } from '../state.js';
import * as M from '../model.js';

export default {
  mount(el) {
    el.innerHTML = String(html`
      <div class="noprint">
        <div class="row" style="margin-bottom:10px"><button class="btn small ghost" data-back>← Geri</button></div>
        <h1>Bölme etiketleri</h1>
        <p class="muted">Yazdır, kes ve her bölmenin üst/ön kenarına yapıştır. Bölme kodu = <b>harf</b> (yukarıdan kat) + <b>sayı</b> (soldan bölme).</p>
        <button class="btn primary" onclick="window.print()">Yazdır</button>
        <div class="sep"></div>
      </div>
      ${app.config.cases.map((k) => html`<div class="case-print">
        <h2>${k.name}</h2>
        <div class="labels" style="--cols:${k.cols}">
          ${M.listCells(k).map((info) => html`<div class="lbl" style="${info.off ? 'opacity:.35' : ''}">
            <b>${info.code}</b>
            ${app.config.cases.length > 1 ? html`<small>${k.name}</small>` : ''}
            <small>${info.r + 1}. kat · soldan ${info.c + 1}.</small>
            ${info.depth > 1 ? html`<div class="rows">${info.depth} sıra: 1 = ön … ${info.depth} = arka</div>` : ''}
          </div>`)}
        </div>
      </div>`)}`);
  },
};
