# Cutloom · Premiere Pro paneli

Kurguyu Claude'a anlat, Premiere Pro'da yapsın. Sonuç hazır bir video değil; sekansında normal klipler,
kesimler ve anahtar kareler olarak durur, son dokunuşu sen yaparsın.

## Neler yapar

- **Sessizlik ve "eee" temizliği:** sesi analiz eder, duraklamaları tüm izlerden siler, ses-görüntü senkronu bozulmaz.
- **Konuşmayı yazıya dökme:** kelime kelime, zamanıyla (bilgisayarda çalışır, internete gönderilmez).
- **Zoom:** ani (jump zoom) ya da yumuşak yaklaşma; birden çok kesime yayılabilir.
- **Kamera geçişleri (29):** zoom, whip, spin, kayma, sarsıntı, düşme, sallanma, fırlat, nabız, glitch… Anahtar kareyle yapılır, sonradan elle düzenlenir. Hareketli olanlarda Dönüştür (Transform) efektiyle gerçek hareket bulanıklığı (360° deklanşör). Güç ayarı, isteğe bağlı otomatik ses.
- **Katman geçişleri (9):** ışık sızıntısı, ışık hüzmesi, film yanığı, beyaz flaş, çift flaş, daire, şerit, perde, glitch bantları. Kesimin üstüne ayrı katman olarak oturur, kliplere dokunmaz; renk seçilebilir. Premiere'in hazır geçişleri de çalışır.
- **Grafikler (21):** alt bant, başlık, bölüm kartı, vurgu kelimesi, etiket, ok, daire, abone düğmesi, anket, sayaç, geri sayım, konum, uyarı şeridi, liste, doğru/yanlış işareti, yıldız puanı, konuşma balonu, kayan yazı, ilerleme çubuğu, alıntı kartı, sosyal hesap rozeti. Animasyonlu, şeffaf arka planlı video (ProRes 4444) olarak üretilir ve V2 ve üstüne konur.
- **Renk filtreleri (10):** sinematik, sıcak, soğuk, canlı, soluk, siyah-beyaz, gece, retro, pastel, dram. Lumetri Renk ayarı olarak yazılır; aynı görünümün .cube LUT dosyası da üretilir.
- **Altyazı:** konuşmadan otomatik; Premiere altyazı izi ya da animasyonlu viral altyazı (karaoke: söylenen kelime yanar; yığın: büyük harf, kelime renkli vurguyla).
- **Ses:** 10 ses efekti (whoosh, impact, riser, pop, tık, ding, glitch, flaş…; ffmpeg ile üretilir), konuşmada müziği kısma, ses eşitleme (-14 LUFS vb.), müzik vuruşlarına işaret ya da kesim.
- **Sarsıntı ve sahne algılama:** istenen anda vuruşlu sarsıntı; çekim değişimlerinde işaret ya da kesim.
- **İşaretler:** kesit ve bölüm başlarına marker.
- **Stiller:** YouTube kesiti, Reels/Shorts, podcast, belgesel.
- **Yedek:** Claude ilk değişiklikten önce sekansın yedeğini alır; paneldeki "Yedeğe dön" ile geri dönülür.

## Kurulum

1. `kurulum\Kurulum.bat` dosyasına çift tıkla.
2. Claude'u ve Premiere Pro'yu yeniden başlat.
3. Premiere'de **Pencere > Uzantılar > Cutloom**.
4. Claude'a yaz ya da söyle: *"Sekansın sessizliklerini kes, YouTube kesiti stilinde zoom ekle."*

Gerekenler: Windows, Premiere Pro 2020 (14.0) ya da üstü, Claude Desktop ya da Claude Code, Node.js 18+
(yoksa kurulum winget ile kurar).

## Nasıl çalışır

```
Claude ──(MCP)──> sunucu (Node) ──(yerel WebSocket 127.0.0.1:47160)──> Premiere paneli ──> ExtendScript
```

- `sunucu/`: Claude'un kullandığı araçlar, ses analizi (ffmpeg), yazıya dökme (Whisper), grafik şablonları (`sablonlar.js`) ve renk filtreleri (`renk.js`).
- `panel/`: Premiere içindeki panel (CEP) ve sekansı düzenleyen komutlar (`jsx/cutloom.jsx`).
- `stiller/`: kurgu tarifleri; yeni stil için yeni bir JSON dosyası eklemek yeterli.

## Demo (Premiere olmadan görmek için)

```
node demo/demo.mjs
```

http://127.0.0.1:8770 adresinde gerçek panel, kurgulanan videonun önizlemesi ve zaman çizelgesi açılır.
"Senaryoyu başlat" Claude'un yerine örnek bir istek çalıştırır; sunucu, panel ve kurgu komutları gerçektir.

## Test

```
npm test
```

Premiere olmadan çalışır: komut dosyası, Premiere'i taklit eden bir ortamda gerçekten çalıştırılır ve
sunucuya Claude gibi bağlanılır.
