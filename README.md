# 📚 Kitaplık

Evdeki kitaplığın için barkodlu katalog. Telefonla kitabın barkodunu okutursun; uygulama:

- **Evde var mı?** sorusunu anında cevaplar (kitapçıdayken "bu kitaptan var mıydı?" derdi biter),
- varsa **tam yerini** söyler: *hangi bölme → kaçıncı sıra (ön/arka) → soldan kaçıncı kitap → solunda ve sağında hangi kitaplar var*,
- yoksa kitap bilgisini internetten getirir ve **nereye koyman gerektiğini önerir** (aynı yazarın kitaplarının yanı, bölme teması, boş yer).

Telefon, tablet ve bilgisayardan, evin Wi‑Fi'ı dışında da her yerden çalışır. Veriler tüm cihazlarda anlık eşitlenir, internet yokken de açılır.

---

## Konum sistemi

Kitaplık bir ızgara olarak modellenir (varsayılan: fotoğraftaki gibi **5×5**, her bölmede **3 sıra** derinlik):

```
        1     2     3     4     5      ← sütun (soldan sağa)
A    [A1]  [A2]  [A3]  [A4]  [A5]      ← en üst kat
B    [B1]  [B2]  [B3]  [B4]  [B5]
C    [C1]  [C2]  [C3]  [C4]  [C5]
D    [D1]  [D2]  [D3]  [D4]  [D5]
E    [E1]  [E2]  [E3]  [E4]  [E5]      ← en alt kat
```

Her kitabın konum kodu: **`C2-3-5`** = **C2** bölmesi (yukarıdan 3. kat, soldan 2. bölme) → **3. sıra** (1 = en ön, 3 = en arka) → **soldan 5.** kitap.

Kitap detayında bunu hem yazıyla hem çizimle görürsün: kitaplıkta bölme yanıp söner, üstten görünümde hangi sırada olduğu ve önden görünümde kitabın sırtı işaretlenir. Arka sıradaysa "önündeki 2 sırayı çekmen gerekiyor" der.

Ayarlardan her bölme için ayrı sıra sayısı (2 veya 3 gibi), tema (*Roman*, *Gezi*, *Sınav*…) verebilir, biblo/kutu konan bölmeleri "kullanılmıyor" yapabilirsin. Evde başka kitaplık varsa onu da ekleyebilirsin.

---

## İlk envanter: tüm kitapları hızlıca kodlamak

1. **Etiketleri yapıştır:** *Kitaplık → Bölme etiketlerini yazdır*. Kes, her bölmenin ön kenarına yapıştır (A1 … E5).
2. **Bölmeleri ayarla:** *Ayarlar → Bölmeleri ayarla*. Biblo olan bölmeleri "kullanılmıyor", sadece 2 sıra kitap sığanları "2 sıra" yap.
3. **Okut → Rafa diz** modunu seç, bölmeyi ve sırayı seç. Kitapları **soldan sağa** okut; her biri sırasıyla kaydedilir (bip sesi + titreşim). Kitap bilgileri arkada otomatik dolar, beklemen gerekmez.
   - Önerilen sıra: ön sıradaki kitapları çıkar → **3. sırayı (en arka)** soldan sağa okut → **2. sıra** → ön sıradaki kitapları **yerine koyarken** soldan sağa okut (**1. sıra**). Sıra numarasını üstteki `1 2 3` düğmeleriyle değiştirirsin.
   - Yanlış okuttun mu? Listede **Geri al**. Ters yönde mi okuttun? Bölme sayfasında **Sırayı ters çevir**.
   - Barkodu olmayan eski kitaplar: **Barkodsuz kitap ekle** (adını yaz, "İnternette ara ve doldur").
4. İnternette bilgisi bulunamayan kitaplar: *Ara → "Bilgisi eksik"* filtresiyle bulup düzenle.

## Günlük kullanım

| Ne yapmak istiyorsun? | Nasıl |
|---|---|
| Kitapçıda "bu evde var mı?" | **Okut → Var mı? / Ekle**, barkodu okut. *VAR* (yeriyle) veya *YOK* der. Benzer isimli farklı baskı varsa uyarır. |
| Yeni aldığın kitabı yerleştirmek | Okut → önerilen yeri gösterir (rafta nereye gireceğini kesik çizgili sırtla çizer) → **Buraya koydum, kaydet**. İstersen **Başka yer seç**. |
| Barkod okunmuyor | **Fotoğrafla tanı**: kapağın, arka kapağın ya da iç sayfadaki künyenin fotoğrafını çek. Uygulama sırayla barkodu, yazılı ISBN'i, o da yoksa kitap adı ve yazarı okur (metin okuma telefonda yapılır, fotoğraf hiçbir yere gönderilmez); evde olabilecek kitapları ve internetteki adayları gösterir. |
| Kitap aramak | **Ara** — ad, yazar, yayınevi veya ISBN. Türkçe karaktersiz de yazabilirsin (`safak` → *Şafak*). |
| Kitabın yerini değiştirmek | Kitap detayı → **Taşı**. Bölme sayfasında ▲▼ ile sıra içinde kaydır. |
| Ödünç vermek | Kitap detayı → **Ödünç ver**. Yeri saklanır; geri gelince nereye koyacağını söyler. |
| Yedek almak / Excel | Ayarlar → **Yedeği indir (JSON)** / **Excel için indir (CSV)**. |

Barkod okutma Android'de tarayıcının kendi okuyucusunu, iPhone'da uygulamayla gelen ZXing okuyucusunu kullanır. Kamera açılmazsa **Fotoğraftan oku** veya ISBN'i elle yazma her zaman çalışır. USB/Bluetooth el tipi barkod okuyucu da ISBN kutusuna yazar.

> **İpucu:** Telefonda tarayıcı menüsünden **"Ana ekrana ekle"** dersen uygulama gibi açılır.

---

## Sorun giderme

- **"Bilgi bulunamadı / servise ulaşılamadı":** Kitap bilgileri Google Books ve Open Library'den gelir. Google Books anahtarsız kullanılınca herkesin paylaştığı günlük kota sık sık dolar. Kalıcı çözüm: Firebase projesinde **Books API**'yi aç
  (<https://console.cloud.google.com/apis/library/books.googleapis.com?project=kitaplik-8aa59> → *Etkinleştir*) ve
  <https://console.cloud.google.com/apis/credentials?project=kitaplik-8aa59> → *Browser key (auto created by Firebase)* → *API kısıtlamaları* listesine **Books API**'yi ekle → *Kaydet*. Uygulama bu anahtarı kendiliğinden kullanır. *Ayarlar → Kitap bilgi kaynakları → Kaynakları test et* ile kontrol edebilirsin.
- **Bilgisi eksik ("?") kitaplar:** Uygulama her açılışta bunları internette tekrar arar. *Ara → Bilgisi eksik* listesinden ilerlemeyi görebilir, **İnternette tekrar ara** diyebilirsin. İnternette hiç kaydı olmayan (özellikle eski veya küçük yayınevi) kitapların adını kitaba dokunup **Düzenle**'den gir.
- **Barkod okunmuyor:** Bazı yayınevleri ISBN yerine 869… ile başlayan mağaza barkodu basar; uygulama bunu da okur ve kaydeder, ama bilgi için kitaptaki ISBN'i (arka kapak veya künye) yazman gerekir. Eski kitaplardaki 10 haneli ISBN'i (ör. 975-…) olduğu gibi yazabilirsin; 978 ile başlayan 13 haneli karşılığına otomatik çevrilir ve iki biçimle de aranır.

## Kurulum: internete açmak (ücretsiz, telefondan yapılabilir)

Site **GitHub Pages**'te yayınlanır (`https://kaanonderr.github.io/Kitaplik/`), kitap verileri Google'ın **Firebase** veritabanında durur (ücretsiz "Spark" planı; kredi kartı gerekmez). Firebase ayarlanmadan açılırsa uygulama **yerel modda** çalışır: veriler sadece o tarayıcıda kalır.

### 1. GitHub ayarları
1. Depo → **Settings → General → Danger Zone → Change visibility → Public**.
2. Depo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.

Bundan sonra varsayılan dala yapılan her gönderim siteyi otomatik günceller (`.github/workflows/pages.yml`).

### 2. Firebase projesi
1. <https://console.firebase.google.com> → **Proje oluştur** → ad: `kitaplik` → Google Analytics kapalı → oluştur.
2. **Firestore Database → Veritabanı oluştur** → *Standard* → konum `eur3 (europe)` → **Üretim modunda başlat**.
   Sonra **Kurallar (Rules)** sekmesi → içeriği sil → bu depodaki [`firestore.rules`](firestore.rules) dosyasının tamamını yapıştır → **Yayınla**.
3. **Authentication → Başlayın → Sign-in method**: **Google**'ı etkinleştir (destek e-postanı seç → Kaydet). İstersen **E-posta/Şifre**'yi de aç (Google hesabı olmayan aile üyeleri için).
   **Settings → Yetkili alanlar (Authorized domains) → Alan ekle →** `kaanonderr.github.io`
4. Proje ayarları (⚙️) → **Uygulamalarınız → Web (</>)** → takma ad `kitaplik` → **Kaydet**. Gösterilen `firebaseConfig` değerlerini [`public/config.js`](public/config.js) dosyasına yaz.
   (Bu değerler parola değildir; zaten sitede herkese açık durur. Güvenliği kurallar sağlar.)

### 3. Sahiplen ve aileni ekle
1. Siteyi aç, **Google ile giriş yap**.
2. "Erişim izni yok" ekranında **Bu kitaplığı sahiplen**'e bas — sadece ilk kişi sahiplenebilir.
3. **Ayarlar → Üyeler**'den aile üyelerinin e-postalarını ekle. Listede olmayan biri giriş yapsa bile hiçbir şey göremez.

### Yerel moddaki verileri buluta taşımak
Yerel modda kitap eklediysen: o tarayıcıda *Ayarlar → Yedeği indir*, bulut modunda giriş yapıp *Ayarlar → Yedek yükle*.

### Alternatif: Firebase Hosting
Depoyu gizli tutmak istersen site Firebase Hosting'de de yayınlanabilir (bilgisayar gerekir):
`npx firebase-tools login && npx firebase-tools use --add && npx firebase-tools deploy --only hosting,firestore:rules`

---

## Geliştirici notları

```
public/                 ← yayınlanan site (derleme adımı yok, saf ES modülleri)
  index.html, config.js, sw.js, manifest.webmanifest
  css/app.css
  js/model.js           ← konum modeli, yerleştirme önerisi, arama (saf fonksiyonlar)
  js/isbn.js, text.js   ← ISBN doğrulama, Türkçe normalizasyon
  js/lookup.js          ← Google Books + Open Library
  js/scanner.js         ← kamera + BarcodeDetector / ZXing WASM
  js/state.js           ← uygulama durumu ve tüm yazma işlemleri
  js/store/local.js     ← yerel mod (localStorage)
  js/store/firebase.js  ← bulut modu (Auth + Firestore, çevrimdışı önbellek)
  js/views/*.js         ← ekranlar
  vendor/               ← paketlenmiş Firebase ve ZXing (npm run vendor ile üretilir)
firestore.rules         ← sadece members listesindeki doğrulanmış e-postalar erişir; ilk kişi sahiplenir
.github/workflows/pages.yml ← GitHub Pages'e otomatik yayın
firebase.json
```

```bash
npm install            # sadece geliştirme/test için
npm start              # http://localhost:8000 (yerel mod)
npm test               # birim testleri
npm run test:e2e       # tarayıcı testi, yerel mod (Playwright gerekir)
npm run emulators      # Firebase emülatörü (Java gerekir), ayrı terminalde
npm run test:cloud     # tarayıcı testi, bulut modu (emülatöre karşı)
npm run vendor         # vendor/ paketlerini yeniden üret
```

Emülatörle elle denemek için: `npm run emulators` + `npm start`, sonra <http://localhost:8000/?emulator>.

**Veri modeli** (Firestore): `books/{id}` → `{ isbn, title, authors[], publisher, year, pages, cover, categories[], loc: { caseId, cell, row, pos }, lentTo, note, thicknessMm, addedAt, updatedAt }`; `meta/config` → kitaplık ölçüleri ve bölme ayarları; `members/{e-posta}` → erişim listesi; `meta/owner` → kitaplığın sahibi.

**Yerleştirme önerisi:** Her sıranın doluluğu kitap kalınlıklarından tahmin edilir (sayfa sayısı × ~0,06 mm; istersen kitaba elle kalınlık girebilirsin; bölme iç genişliği varsayılan 33 cm). Puanlama: aynı yazarın kitabının hemen sağı > aynı yazarın olduğu bölme > bölme teması ile tür eşleşmesi > dolmaya başlamış sıra. Önünde kitap olan arka sıralar cezalandırılır; boş bölmede önce arka sıra doldurulur.
