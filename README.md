# IPTV Player

Electron + React + TypeScript + Tailwind ile IPTV oynatıcı. M3U/M3U8 (URL veya dosya) ve Xtream Codes (Canlı TV, Filmler, Diziler), XMLTV EPG, HLS/MPEG-TS oynatma, favoriler, "Devam Et".

> Uygulama hiçbir hazır playlist içermez. Yalnızca yasal olarak erişim hakkınız olan kaynakları ekleyin.

## Gereksinimler (Windows)
- Node.js 20 veya üzeri (testler için 22+): https://nodejs.org
- İnternet bağlantısı (ilk `npm install` için)

## Çalıştırma
```powershell
npm install
npm run dev
```

## Windows kurulum dosyası (.exe) üretme
```powershell
npm install
npm test
npm run dist
```
Çıktı: `release\IPTV Player-Setup-0.8.2.exe`

Notlar:
- Kod imzası olmadığı için Windows SmartScreen "Bilinmeyen yayıncı" uyarısı verebilir. "Ek bilgi → Yine de çalıştır" ile açılır. Uyarısız dağıtım için kod imzalama sertifikası gerekir.
- `npm run dist` sırasında electron-builder, Electron ve NSIS araçlarını indirir; ilk çalıştırma birkaç dakika sürebilir.
- Özel simge için `build/icon.ico` (256x256) dosyası ekleyebilirsiniz.

## Kullanım
1. **+ Ekle** → M3U URL/dosya veya Xtream bilgileri (EPG URL isteğe bağlı).
2. Canlı TV: arama, kategori, ★ favori. Film/Dizi: Xtream profillerinde.
3. Kısayollar: **Boşluk** oynat/duraklat · **F** tam ekran · **M** sessiz · **↑/↓** kanal değiştir · **←/→** 10 sn geri/ileri (film/dizi).
4. Oynatılamayan biçimler (MKV/HEVC/AC3) için Ayarlar'da `vlc.exe` veya `mpv.exe` yolunu verip "Harici oynatıcıda aç" kullanın.

## Özellikler (özet)
- **Kaynaklar:** M3U/M3U8 (URL/dosya), Xtream Codes, Stalker (MAC). M3U'da canlı/film/dizi otomatik ayrılır.
- **Canlı TV listesinde** kanal adının altında o an yayındaki program ve ilerleme çubuğu görünür (EPG varsa).
- **Link denetleyici:** TXT dosyasındaki (veya yapıştırdığınız) linkleri tek tek dener; M3U listeleri, Xtream hesapları ve doğrudan yayın adreslerini destekler. Aktif/kısmen/pasif ayırır; yanıt süresi, kanal/film/dizi sayısı, Xtream hesap durumu, bitiş tarihi ve bağlantı sayısını gösterir; derin kontrolle listeden 3 rastgele kanalı açar. Sonuçları hıza, kanal sayısına veya bitiş tarihine göre sıralar, aktifleri TXT olarak kaydeder, CSV rapor üretir, tek tıkla profil ekler.
- **Oynatma:** hls.js / mpegts.js, tampon ve biriktirme ayarları, harici oynatıcı (mpv/VLC), mini oynatıcı.
- **Kayıt:** anında veya zamanlı başlatma, süreli/elle durdurma, kopunca yeniden bağlanma, tepsiye küçültme.
- **İndirme:** film/dizi/sezon indirme, kuyruk, kaldığı yerden devam. Kayıt ve indirmeler uygulama içinde izlenebilir.
- **Rehber (EPG ızgarası)**, **geçmiş yayın (Xtream catch-up)**, **ebeveyn kilidi (PIN)**, **tanılama ekranı**, **Türkçe/İngilizce**.
- **Modern arayüz:** üst çubuk, gruplanmış kenar çubuğu ve profil kartı, SVG simgeler, **Ctrl K** hızlı arama/komut paleti (kanal, film, dizi, sayfa ve tema komutları), bildirim kutucukları (toast), poster kartları, iskelet yükleme animasyonları, yeniden tasarlanmış oynatıcı kontrolleri ve kartlı ayarlar sayfası.
- **Görünüm:** Koyu, AMOLED siyah, Açık ve sistemi izleyen tema; 7 vurgu rengi; liste yoğunluğu, arayüz ölçeği (%90–140), poster boyutu, daraltılabilir kenar çubuğu.
- **Otomatik güncelleme:** aşağıya bakın.

## Hızlı açılış
Kanal listeleri (M3U, Xtream, Stalker) ilk yüklemeden sonra önbelleğe alınır: uygulama açıldığında liste **anında** görünür ve arka planda güncellenir. İnternet yokken veya sağlayıcı yanıt vermezken önbellekteki sürüm gösterilir. Ayarlar → Önbellek ile temizlenir; profil düzenlenince o profilin önbelleği silinir.

## Kayıt sırasında donma
Çoğu IPTV hesabı aynı anda tek bağlantıya izin verir. İzlediğiniz kanalı kaydederken oynatıcı, yayını sağlayıcıdan değil **kayıt dosyasından** (yerel) okur; böylece sağlayıcıya tek bağlantı gider. Kayıt başlarken yayın bir kez yeniden başlar. Kayıt bitince oynatıcı özgün yayına döner. Zamanlı kayıt başladığında aynı kanalı izliyorsanız oynatıcı yine kayıt dosyasından devam eder (Stalker gibi her seferinde farklı adres üreten kaynaklarda bu eşleşme yapılamaz).

## Kategoriler
M3U listelerinde kategori `group-title`, `tvg-group`, `group` veya `#EXTGRP` ile okunur (çift/tek/tırnaksız); "=== SPOR ===" gibi ayırıcı satırlar kategoriye çevrilir. Hiç kategori bilgisi yoksa "TR | Kanal" gibi ad öneklerinden türetilir. Xtream/Stalker'da kategori listesi nesne olarak gelse de okunur. Liste hâlâ kategorisiz görünüyorsa üstte uyarı çıkar.

## Donma / takılma sorunları
1. Oynatıcıda **ⓘ** düğmesine (veya **I** tuşuna) basın: tampon, indirme hızı, düşen kare, ses/video codec'i ve CPU/GPU kullanımı görünür.
2. Ayarlar → Oynatıcı → **Oynatma motoru: Kararlı (ffmpeg)** yayını ffmpeg ile dönüştürüp oynatır (AC3/MP2 ses, bozuk akış, kopmalar için).
3. Ayarlar → Akış tamponu: biriktirme 6–10 sn, ileri tampon 40–60 sn deneyin; Xtream biçimini .ts / .m3u8 arasında değiştirin.
4. **Tanılama** sekmesindeki raporu kopyalayıp paylaşabilirsiniz.

Not: ffmpeg ikilisi (`ffmpeg-static`, GPL lisanslı derleme) kurulum dosyasına ~70 MB ekler. Uygulamayı başkalarına dağıtacaksanız GPL yükümlülüklerini göz önünde bulundurun.

## Otomatik güncelleme
Yalnızca GitHub Releases üzerinden ve **herkese açık (public)** bir depoyla çalışır (özel depo için jeton gerekir, uygulamaya gömülmez).
1. `package.json` içindeki `version` değerini artırın (örn. `0.4.1`).
2. Depoda `v0.4.1` etiketiyle bir sürüm oluşturun (Releases → Draft a new release → yeni etiket yazın → Publish).
3. "Sürüm yayınla" akışı kurulum dosyasını ve `latest.yml` dosyasını sürüme yükler; kurulu uygulamalar bir sonraki denetimde yeni sürümü görür.

## Proje yapısı
Ayrıntılar için `CLAUDE.md`.
