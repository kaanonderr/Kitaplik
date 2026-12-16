# Atasever Ticaret: web sitesi ve logo paketi

Burdur'daki **Atasever Ticaret** (Özgür Mah. Çelik Sk. No:7, 15200 Merkez/Burdur · 0248 233 25 72) için sade, tek sayfalık site ve yeniden çizilmiş logo dosyaları.

Bu klasör depodaki Kitaplık uygulamasından bağımsızdır. Kitaplık'ın GitHub Pages yayını yalnızca `public/` klasörünü yayınlar.

## Site

Yalnızca `index.html` ve `css/site.css`. JavaScript, kütüphane ya da derleme adımı yok.

Sayfada şunlar var: logo ve telefon, kısa tanıtım ile "Ara" / "Yol tarifi" düğmeleri, markalarıyla ürün grupları, adres, telefon, çalışma saatleri ve harita.

- **Bilgisayarda açmak için:** klasörde `python3 -m http.server` çalıştırıp `http://localhost:8000` adresini açın.
- **Yayınlamak için:** klasörü olduğu gibi herhangi bir statik barındırmaya yükleyin (GitHub Pages, Netlify, alan adının hosting'i). Alan adı belli olunca `og:image` adresini tam adresle (`https://alanadi.com/img/og-image.jpg`) değiştirin; WhatsApp önizlemesi bunu ister.
- **Bilgi değiştirmek için:** telefon, adres ve saatler doğrudan `index.html` içinde yazılı.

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
