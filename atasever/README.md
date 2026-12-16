# Atasever Ticaret: web sitesi ve logo paketi

Burdur'daki **Atasever Ticaret** (Özgür Mah. Çelik Sk. No:7, 15200 Merkez/Burdur · 0248 233 25 72) için tek sayfalık, mobil uyumlu tanıtım sitesi ve yeniden çizilmiş logo dosyaları.

Bu klasör, depodaki Kitaplık uygulamasından tamamen bağımsızdır. Kitaplık'ın GitHub Pages yayını yalnızca `public/` klasörünü yayınlar, bu klasöre dokunmaz.

## Site

Saf HTML, CSS ve biraz JavaScript. Derleme adımı ya da kütüphane yok; fontlar da klasörün içinde.

```
atasever/
├── index.html          sayfa
├── css/site.css        stiller (renkler tabeladan: kırmızı #d42a2f, tente bordosu #7f1519)
├── js/site.js          açık/kapalı durumu, mobil menü, 3D tur ayarı
├── fonts/              Manrope (SIL OFL lisanslı, Türkçe karakterli)
├── img/                simgeler, paylaşım görseli, marka logoları
├── logo/               Atasever logo paketi (aşağıda)
└── favicon.svg
```

**Bilgisayarda açmak için:** klasörde `python3 -m http.server` çalıştırıp tarayıcıda `http://localhost:8000` adresini açın.

**Yayınlamak için:** klasörün içeriğini herhangi bir statik barındırmaya (GitHub Pages, Netlify, Cloudflare Pages, alan adının hosting'i) olduğu gibi yükleyin. Alan adı belli olunca `index.html` içindeki `og:image` adresini tam adresle (`https://alanadi.com/img/og-image.jpg`) değiştirin. WhatsApp ve Facebook önizlemeleri tam adres ister.

### Sayfada neler var

- **Üst şerit:** İstanbul saatine göre "Şu an açık / kapalı" bilgisi. Tabela çizimindeki kapı levhası da buna göre AÇIK/KAPALI olur.
- **Tabela ve tente:** Dükkânın kırmızı tabelası ve bordo tentesinden esinlenen başlık.
- **Ürün grupları:** Beyaz eşya, ankastre, TV ve elektronik, küçük ev aletleri, mobilya, bisiklet.
- **Markalar:** Vestel, Whirlpool, LG ve Tefal resmi logolarıyla; Altus, Çetintaş Evii, Vino Mobilya, Evvimo ve Salcano şimdilik yazıyla.
- **Mağaza:** 3D tur alanı ve Google Haritalar bağlantısı.
- **İletişim:** Adres, telefon, çalışma saatleri (bugünün satırı vurgulanır), harita.
- **Mobil:** Altta sabit "Ara" ve "Yol tarifi" düğmeleri.
- **Arama motorları:** `LocalBusiness` yapılandırılmış verisi (adres, telefon, saatler, markalar).

### 3D turu sayfaya gömmek

1. Bilgisayarda Google Haritalar'da mağazanın 3D turunu açın.
2. **Paylaş → Harita yerleştir** sekmesindeki `<iframe ...>` kodunu kopyalayın.
3. Koddaki `src="..."` adresini `js/site.js` dosyasının başındaki `TOUR_EMBED_URL` değişkenine yapıştırın.

Bu boş kaldığı sürece "3D turu başlat" düğmesi turu Google Haritalar'da yeni sekmede açar.

### Saatleri ya da bilgileri değiştirmek

- Çalışma saatleri hem `index.html` içindeki tabloda hem de `js/site.js` içindeki `HOURS` nesnesinde bulunur (dakika cinsinden; 540 = 09:00, 1140 = 19:00). İkisini birlikte güncelleyin.
- Telefon ve adres `index.html` içinde birkaç yerde geçer (üst şerit, başlık, iletişim, alt bilgi, yapılandırılmış veri).

## Logo paketi (`logo/`)

Eski dijital logo (588×330 px'lik taranmış bir JPEG) yeniden ölçülüp **tamamen vektör olarak** yeniden çizildi:

- Görüntü önce yaklaşık 0,33° eğiklikten düzeltildi.
- Büyük mavi yay, sarı yay, "t" gövdesi ve amblemdeki "a" aynı merkezli daire ve doğrulardan oluşuyor. Bunlar görüntüden ölçülen değerlerle kesin geometri olarak çizildi.
- Amblemdeki "s" serbest biçimli olduğu için eğri uydurmayla izlendi.
- "atasever" yazısında orijinalde mavi harfler (a, t, s) ile sarı harfler farklı fontlardaydı. Yeni logo mavi harflerin fontunu baz alır: en yakın eşleşme **DejaVu Sans Book** (mavi harflerle yaklaşık %91 örtüşme). Harfler eğriye çevrildi, yani dosyayı açmak için font gerekmez.

| Dosya | Kullanım |
|---|---|
| `svg/atasever-logo-renkli.svg` | Orijinal renkler (mavi/sarı), amblem üstte |
| `svg/atasever-logo-beyaz.svg`, `-kirmizi.svg` | Tek renk: kırmızı zemin üstüne beyaz, beyaz zemin üstüne kırmızı |
| `svg/atasever-logo-yatay-*.svg` | Tabeladaki gibi amblem solda, yazı sağda |
| `svg/atasever-amblem-*.svg` | Yalnız amblem (kare) |
| `png/…` | Aynı dosyaların şeffaf PNG'leri (logo 3000 px, yatay 3600 px, amblem 2048 px) |

Baskı (tabela, kartvizit, araç giydirme) için SVG dosyalarını kullanın; her boyutta keskin kalırlar.

`logo/kaynak/` klasöründe orijinal görüntü ile yeniden çizim betikleri bulunur:

```
pip install opencv-python-headless numpy shapely fonttools uharfbuzz
# potrace kurulu olmalı (apt-get install potrace)
python build_logo.py orijinal-logo.jpg dejavu-sans-latin-400-normal.woff cikti/
python compose_logo.py cikti/paths.json svg/
```

DejaVu Sans font dosyası npm'deki `@fontsource/dejavu-sans` paketinden alınabilir.

## Marka logoları (`img/markalar/`)

- **Vestel, LG:** [Simple Icons](https://simpleicons.org) (CC0)
- **Whirlpool, Tefal:** Wikimedia Commons'taki resmi logo SVG'leri (kamu malı; marka hakları sahiplerine aittir)

Bu dosyalar sitede tek renk (koyu gri) kullanılıyor. Altus, Salcano, Çetintaş Evii, Vino Mobilya ve Evvimo için güvenilir resmi vektör bulunamadı. Bayiden ya da markadan logo dosyası gelirse `img/markalar/` klasörüne ekleyip `index.html` içindeki ilgili kutuda yazının yerine `<img>` koymak yeterli.

## Teyit edilmesi iyi olacaklar

- Teslimat, kurulum veya taksit gibi hizmetler sitede **yazmıyor**, çünkü doğrulanmadı. Varsa eklenebilir.
- Ürün gruplarının açıklamaları genel tutuldu ("buzdolabı, çamaşır makinesi…"). Dükkânda olmayan bir ürün türü varsa çıkarılmalı.
- WhatsApp hattı ya da cep telefonu varsa mobil alt çubuğa WhatsApp düğmesi eklenebilir.
