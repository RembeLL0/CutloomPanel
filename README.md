# Cutloom · Premiere Pro paneli

Kurguyu Claude'a anlat, Premiere Pro'da yapsın. Sonuç hazır bir video değil; sekansında normal klipler,
kesimler ve anahtar kareler olarak durur, son dokunuşu sen yaparsın.

## Neler yapar

- **Sessizlik ve "eee" temizliği:** sesi analiz eder, duraklamaları tüm izlerden siler, ses-görüntü senkronu bozulmaz.
- **Konuşmayı yazıya dökme:** kelime kelime, zamanıyla (bilgisayarda çalışır, internete gönderilmez).
- **Zoom:** ani (jump zoom) ya da yumuşak yaklaşma; birden çok kesime yayılabilir.
- **Geçişler:** kendi geçişlerimiz (zoom, whip, spin, kayma) ve Premiere'in hazır geçişleri.
- **Altyazı:** konuşmadan otomatik altyazı izi.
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

- `sunucu/`: Claude'un kullandığı araçlar, ses analizi (ffmpeg) ve yazıya dökme (Whisper).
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
