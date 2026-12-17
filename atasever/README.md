# Atasever Ticaret: web sitesi ve logo paketi

Burdur'daki **Atasever Ticaret** (Özgür Mah. Çelik Sk. No:7, 15200 Merkez/Burdur · 0248 233 25 72) için sade, tek sayfalık site ve yeniden çizilmiş logo dosyaları.

Bu klasör depodaki Kitaplık uygulamasından bağımsızdır. Kitaplık'ın GitHub Pages yayını yalnızca `public/` klasörünü yayınlar.

## Site

Yalnızca `index.html` ve `css/site.css`. Kütüphane ya da derleme adımı yok; sayfanın sonunda açık/kapalı bilgisi için birkaç satırlık bir betik var.

Sayfada şunlar var:

- Kaydırınca üstte kalan başlık: logo ve telefon (mobilde "Ara" düğmesi)
- Kısa tanıtım, "Ara" ve "Yol tarifi" düğmeleri, Türkiye saatine göre "Şu an açık / kapalı"
- Hizmetler: eve teslimat, kurulum ve montaj, taksitli ödeme
- Ürün grupları: ne satıldığı ve markaları
- Markalarımız: Vestel, Whirlpool, LG ve Tefal resmi logolarıyla; Altus, Çetintaş Evii, Vino Mobilya, Evvimo ve Salcano yazıyla
- "Aradığınız ürünü sorun" bandı: stok, model ve fiyat için arama
- Mağaza: adres, yol tarifi, 360° tur bağlantısı, çalışma saatleri (bugünün satırı vurgulu) ve harita
- Alt bilgide "Google'da değerlendirin" bağlantısı

- **Bilgisayarda açmak için:** klasörde `python3 -m http.server` çalıştırıp `http://localhost:8000` adresini açın.
- **Yayınlamak için:** klasörü olduğu gibi herhangi bir statik barındırmaya yükleyin (GitHub Pages, Netlify, alan adının hosting'i). Alan adı belli olunca `og:image` adresini tam adresle (`https://alanadi.com/img/og-image.jpg`) değiştirin; WhatsApp önizlemesi bunu ister.
- **Bilgi değiştirmek için:** telefon, adres ve saatler doğrudan `index.html` içinde yazılı. Saatler değişirse sayfa sonundaki betikteki 540 (09:00) ve 1140 (19:00) dakika değerlerini de güncelleyin.

## Logo paketi (`logo/`)

Eski dijital logo (588×330 px'lik taranmış bir JPEG) ölçülüp vektör olarak yeniden çizildi. Yazı, orijinaldeki mavi harflerin fontu olan **DejaVu Sans** ile kuruldu ve eğriye çevrildi; dosyaları açmak için font gerekmez.

| Dosya | Kullanım |
|---|---|
| `svg/atasever-logo-renkli.svg` | Orijinal renkler (mavi/sarı) |
| `svg/atasever-logo-beyaz.svg`, `-kirmizi.svg` | Tek renk (kırmızı zemine beyaz, beyaz zemine kırmızı) |
| `svg/atasever-logo-yatay-*.svg` | Tabeladaki gibi amblem solda, yazı sağda |
| `svg/atasever-amblem-*.svg` | Yalnız amblem |
| `png/…` | Aynı dosyaların şeffaf PNG'leri (3000 px'e kadar) |

Baskı işleri (tabela, kartvizit) için SVG'leri kullanın. Yeniden çizim betikleri ve orijinal görüntü `logo/kaynak/` içinde.

## Marka logoları (`img/markalar/`)

- **Vestel, LG:** [Simple Icons](https://simpleicons.org) (CC0)
- **Whirlpool, Tefal:** Wikimedia Commons'taki resmi logo SVG'leri (marka hakları sahiplerine aittir)

Altus, Salcano, Çetintaş Evii, Vino Mobilya ve Evvimo için güvenilir resmi vektör bulunamadı; sitede yazıyla duruyorlar. Logo dosyası gelirse `img/markalar/` klasörüne ekleyip `index.html` içindeki ilgili kutuda `<span class="brand-word">` yerine `<img>` koymak yeterli.
