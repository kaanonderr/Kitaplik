// Bilgisi eksik kitapları (adı olmayan, "?" görünenler) arka planda internetten tamamlar.
// Uygulama açılınca ve internet geri gelince kendiliğinden çalışır; Ara → "Bilgisi eksik"ten elle de başlatılır.

import { app, updateBook } from './state.js';
import { lookupIsbnDetailed, LOOKUP_VERSION } from './lookup.js';

export const repairState = { running: false, total: 0, done: 0, fixed: 0, notFound: 0, errors: 0, stoppedForQuota: false };
const subs = new Set();
export function subscribeRepair(fn) { subs.add(fn); return () => subs.delete(fn); }
const emit = () => subs.forEach((fn) => fn(repairState));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Otomatik denenecek mi? (bulunamadı denenler, kaynaklar güncellenince tekrar denenir) */
export function needsRepair(b) {
  if (b.title || !b.isbn) return false;
  if (b.lookupStatus === 'notfound' && (b.lookupVersion || 0) >= LOOKUP_VERSION) return false;
  return true;
}

export function missingInfoBooks() {
  return app.books.filter((b) => !b.title);
}

export async function runRepair({ force = false } = {}) {
  if (repairState.running) return repairState;
  const todo = app.books.filter((b) => (force ? !b.title && b.isbn : needsRepair(b)));
  Object.assign(repairState, { running: true, total: todo.length, done: 0, fixed: 0, notFound: 0, errors: 0, stoppedForQuota: false });
  emit();
  let errorStreak = 0;
  for (const b of todo) {
    const cur = app.index.byId.get(b.id);
    if (!cur || cur.title) { repairState.done++; emit(); continue; } // silinmiş veya bu arada elle doldurulmuş
    const r = await lookupIsbnDetailed(b.isbn);
    const latest = app.index.byId.get(b.id);
    if (latest && !latest.title) {
      if (r.status === 'found') {
        await updateBook(b.id, { ...r.info, lookupStatus: 'found', lookupVersion: LOOKUP_VERSION });
        repairState.fixed++;
        errorStreak = 0;
      } else if (r.status === 'notfound') {
        await updateBook(b.id, { lookupStatus: 'notfound', lookupVersion: LOOKUP_VERSION });
        repairState.notFound++;
        errorStreak = 0;
      } else {
        repairState.errors++;
        errorStreak++;
      }
    }
    repairState.done++;
    emit();
    if (errorStreak >= 3) { repairState.stoppedForQuota = true; break; } // servis cevap vermiyor: sonra tekrar
    await sleep(700);
  }
  repairState.running = false;
  emit();
  return repairState;
}
