// Kamera ile barkod okuma.
// Android Chrome'da tarayıcının yerleşik BarcodeDetector'ı, diğerlerinde (iPhone Safari vb.)
// ZXing WebAssembly kullanılır. Kamera yalnızca HTTPS (veya localhost) üzerinde açılabilir.

const FORMATS = ['ean_13', 'ean_8', 'upc_a'];
let detectorPromise = null;

export function getDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      if ('BarcodeDetector' in window) {
        try {
          const supported = await window.BarcodeDetector.getSupportedFormats();
          if (supported.includes('ean_13')) return new window.BarcodeDetector({ formats: FORMATS });
        } catch { /* yerleşik desteklenmiyor → ZXing */ }
      }
      const mod = await import('../vendor/barcode-detector.js');
      const wasmUrl = new URL('../vendor/zxing_reader.wasm', import.meta.url).href;
      mod.prepareZXingModule({
        overrides: { locateFile: (p, prefix) => (p.endsWith('.wasm') ? wasmUrl : prefix + p) },
      });
      return new mod.BarcodeDetector({ formats: FORMATS });
    })();
    detectorPromise.catch(() => { detectorPromise = null; });
  }
  return detectorPromise;
}

/** Fotoğraf dosyasından barkod oku. Bulunan ham değerleri döndürür. */
export async function decodeImageFile(file) {
  const det = await getDetector();
  const bmp = await createImageBitmap(file);
  try {
    const res = await det.detect(bmp);
    return res.map((r) => r.rawValue);
  } finally {
    bmp.close && bmp.close();
  }
}

export function cameraSupported() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext;
}

/**
 * Canlı tarayıcı. onCode(raw) aynı barkod art arda 3 karede görülünce çağrılır (yanlış okumaya karşı).
 * accept(raw) false dönerse (ör. kitap barkodu değilse) değer yok sayılır.
 */
export function createScanner(video, { onCode, accept = () => true, onError = () => {} }) {
  let stream = null;
  let running = false;
  let paused = false;
  let timer = null;
  let last = { value: '', count: 0, at: 0 };
  let detector = null;

  async function start() {
    if (running) return;
    running = true;
    try {
      detector = await getDetector();
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (!running) { stopTracks(); return; }
      video.srcObject = stream;
      video.setAttribute('playsinline', '');
      video.muted = true;
      await video.play();
      // Sürekli odaklama destekleniyorsa aç (yakın mesafe barkodlar için önemli)
      const track = stream.getVideoTracks()[0];
      const caps = track.getCapabilities ? track.getCapabilities() : {};
      if (caps.focusMode && caps.focusMode.includes('continuous')) {
        track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
      }
      loop();
    } catch (e) {
      running = false;
      stopTracks();
      onError(e);
    }
  }

  async function loop() {
    if (!running) return;
    if (!paused && video.readyState >= 2) {
      try {
        const res = await detector.detect(video);
        const hit = res.map((r) => r.rawValue).find((v) => accept(v));
        if (hit) {
          const now = Date.now();
          if (hit === last.value && now - last.at < 1500) last.count++;
          else last = { value: hit, count: 1, at: now };
          last.at = now;
          if (last.count >= 3 && !paused) { // 3 karede aynı sonuç: yanlış okumaya karşı
            last = { value: '', count: 0, at: 0 };
            paused = true;
            onCode(hit);
          }
        }
      } catch { /* geçici kare hatası */ }
    }
    timer = setTimeout(loop, 90);
  }

  function stopTracks() {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
  }

  return {
    start,
    stop() { running = false; clearTimeout(timer); stopTracks(); },
    pause() { paused = true; },
    resume() { paused = false; last = { value: '', count: 0, at: 0 }; },
    get running() { return running; },
    get paused() { return paused; },
    torchSupported() {
      const t = stream && stream.getVideoTracks()[0];
      return !!(t && t.getCapabilities && t.getCapabilities().torch);
    },
    async setTorch(on) {
      const t = stream && stream.getVideoTracks()[0];
      if (t) await t.applyConstraints({ advanced: [{ torch: !!on }] });
    },
  };
}

// Kısa "bip" sesi ve titreşim (okuma onayı)
let audioCtx = null;
export function beep(ok = true) {
  try {
    if (navigator.vibrate) navigator.vibrate(ok ? 60 : [60, 80, 60]);
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = ok ? 1320 : 330;
    g.gain.setValueAtTime(0.08, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.15);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + 0.16);
  } catch { /* ses yoksa sorun değil */ }
}
