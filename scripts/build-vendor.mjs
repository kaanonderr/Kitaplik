// Dış CDN'lere bağımlı olmamak için barkod okuyucu (ZXing WASM) ve Firebase
// kütüphanelerini public/vendor/ altına tek dosya halinde paketler.
// Kullanım:  npm install && npm run vendor
import { build } from 'esbuild';
import { copyFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'public', 'vendor');
const tmp = path.join(root, 'node_modules', '.vendor-tmp');
await mkdir(out, { recursive: true });
await mkdir(tmp, { recursive: true });

const common = {
  bundle: true,
  format: 'esm',
  minify: true,
  target: ['es2020', 'safari15'],
  platform: 'browser',
  legalComments: 'none',
  logLevel: 'info',
};

// 1) Barkod okuyucu (BarcodeDetector API'si olmayan tarayıcılar, örn. iPhone Safari için)
const bdEntry = path.join(tmp, 'barcode-entry.js');
await writeFile(bdEntry, "export { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill';\n");
await build({
  ...common,
  entryPoints: [bdEntry],
  outfile: path.join(out, 'barcode-detector.js'),
  nodePaths: [path.join(root, 'node_modules')],
});
const wasm = path.join(path.dirname(require.resolve('zxing-wasm/reader')), '..', '..', 'reader', 'zxing_reader.wasm');
await copyFile(wasm, path.join(out, 'zxing_reader.wasm'));

// 1b) Kapaktan tanıma için metin okuma (Tesseract OCR, Türkçe) — sadece kullanılınca indirilir
const tessOut = path.join(out, 'tesseract');
await mkdir(tessOut, { recursive: true });
const tessDist = path.join(root, 'node_modules', 'tesseract.js', 'dist');
const tessCore = path.join(root, 'node_modules', 'tesseract.js-core');
for (const f of ['tesseract.esm.min.js', 'worker.min.js']) await copyFile(path.join(tessDist, f), path.join(tessOut, f));
for (const f of ['tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js']) {
  await copyFile(path.join(tessCore, f), path.join(tessOut, f));
}
await copyFile(
  path.join(root, 'node_modules', '@tesseract.js-data', 'tur', '4.0.0_best_int', 'tur.traineddata.gz'),
  path.join(tessOut, 'tur.traineddata.gz'),
);
// kaynak haritası yorumlarını temizle (harita dosyaları kopyalanmıyor)
for (const f of ['tesseract.esm.min.js', 'worker.min.js']) {
  const fp = path.join(tessOut, f);
  const { readFile } = await import('node:fs/promises');
  await writeFile(fp, (await readFile(fp, 'utf8')).replace(/\n\/\/# sourceMappingURL=.*$/m, ''));
}

// 2) Firebase (yalnızca kullanılan fonksiyonlar)
const fbEntry = path.join(tmp, 'firebase-entry.js');
await writeFile(fbEntry, `
export { initializeApp } from 'firebase/app';
export {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendEmailVerification, sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup,
  signOut, connectAuthEmulator
} from 'firebase/auth';
export {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache,
  collection, doc, getDoc, onSnapshot, setDoc, deleteDoc, writeBatch, connectFirestoreEmulator
} from 'firebase/firestore';
`);
await build({
  ...common,
  entryPoints: [fbEntry],
  outfile: path.join(out, 'firebase.js'),
  nodePaths: [path.join(root, 'node_modules')],
});
await rm(tmp, { recursive: true, force: true });
console.log('vendor hazır:', out);
