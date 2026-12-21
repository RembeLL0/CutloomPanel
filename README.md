# Cutloom · Premiere Pro paneli

Kurguyu Claude'a anlat, Premiere Pro'da yapsın. Yazarak ya da konuşarak "sessizlikleri kes, girişe zoom yap,
çekim değişimlerine geçiş koy" dersin, Cutloom bunu sekansında yapar. Sonuç hazır bir video değildir:
her şey sekansında normal klip, kesim ve anahtar kare olarak durur, beğenmediğin yeri elle düzeltirsin.

Claude'a hiç yazmadan da kullanılır: paneldeki geçiş, yazı, renk ve ses kartlarına tıklamak yeterli.

![Cutloom paneli](docs/ekran.jpg)

---

## İçindekiler

1. [Ne gerekir](#ne-gerekir)
2. [Kurulum (adım adım)](#kurulum-adım-adım)
3. [Claude'a giriş (asistan için)](#claudea-giriş-asistan-için)
4. [İlk kullanım](#ilk-kullanım)
5. [Panel menüleri](#panel-menüleri)
6. [Claude'a neler söyleyebilirsin](#claudea-neler-söyleyebilirsin)
7. [Nasıl çalışır: Adobe ve Claude bağlantısı](#nasıl-çalışır-adobe-ve-claude-bağlantısı)
8. [Dosyalar nereye gider](#dosyalar-nereye-gider)
9. [Güncelleme](#güncelleme)
10. [Kaldırma](#kaldırma)
11. [Sorun giderme](#sorun-giderme)
12. [Sık sorulanlar](#sık-sorulanlar)
13. [Geliştirici notları](#geliştirici-notları)

---

## Ne gerekir

| Gerekli | Not |
|---|---|
| **Windows 10 / 11** | macOS desteklenmiyor. |
| **Adobe Premiere Pro 2020 (14.0) ya da üstü** | |
| **Claude hesabı** | Asistan ve Claude sohbeti için. Sadece panel düğmelerini kullanacaksan gerekmez. |
| **Claude Desktop** ya da **Claude Code** | En az biri. Asistan sekmesi Claude Code'u kullanır; Claude Desktop ile birlikte gelen Claude Code da olur. |
| **Node.js 18 ya da üstü** | Yoksa kurulum kendisi kurar (winget ile). |
| **İnternet** | Kurulumda (paketler ~150 MB) ve konuşmayı yazıya dökmeyi ilk kullanışta (model ~250 MB, bir kez). Kurgu işlemleri bilgisayarında çalışır. |
| **Disk** | Kurulumdan sonra ~600 MB. |

---

## Kurulum (adım adım)

### 1. İndir

**[CutloomPanel-main.zip dosyasını indir](https://github.com/RembeLL0/CutloomPanel/archive/refs/heads/main.zip)**

Ya da bu sayfada yeşil **Code** düğmesi → **Download ZIP**.

### 2. Klasöre çıkar

ZIP dosyasına sağ tıkla → **Tümünü ayıkla** → **Ayıkla**. Masaüstü ya da İndirilenler, fark etmez.
ZIP'in içinden çalıştırma, önce mutlaka çıkar.

### 3. Premiere Pro'yu ve Claude'u kapat

Kurulum sırasında Premiere açık olmasın. Claude Desktop açıksa onu da kapat: saat yanındaki simgeye sağ tık → **Quit**.
Sadece pencereyi kapatmak yetmez, arka planda çalışmaya devam eder.

### 4. Kurulumu çalıştır

Çıkardığın klasörde `kurulum` klasörüne gir, **`Kurulum.bat`** dosyasına çift tıkla.

- Windows "Bilgisayarınız korundu" (SmartScreen) derse: **Ek bilgi** → **Yine de çalıştır**. Dosya imzasız olduğu için bu uyarı çıkar.
- Siyah bir pencere açılır ve sırayla şunları yapar:
  1. **Node.js kontrolü.** Yoksa ya da eskiyse winget ile kurar. Onay penceresi çıkarsa **Evet** de.
  2. **Cutloom servisini kurar.** Dosyaları `%APPDATA%\Cutloom\premiere` klasörüne kopyalar, gerekli paketleri indirir (ilk seferde 1-3 dakika).
  3. **Premiere panelini kurar.** Paneli `%APPDATA%\Adobe\CEP\extensions\com.cutloom.panel` klasörüne kopyalar ve Adobe'nin imzasız panellere izin veren ayarını açar.
  4. **Claude'a tanıtır.** Claude Desktop'un ayar dosyasına ve kuruluysa Claude Code'a "cutloom" bağlantısını ekler. Claude Desktop ayar dosyasının önce yedeğini alır (`claude_desktop_config.json.cutloom-yedek`).
- Sonda yeşil **"Kurulum bitti"** yazısını görmelisin. Kırmızı bir hata çıkarsa [Sorun giderme](#sorun-giderme) bölümüne bak.
- Bir tuşa basıp pencereyi kapat.

> Kurulumdan sonra indirdiğin ZIP'i ve çıkardığın klasörü silebilirsin. Gereken her şey kendi yerine kopyalandı.

### 5. Programları yeniden aç

Claude Desktop'u ve Premiere Pro'yu aç.

### 6. Paneli aç

Premiere'de bir proje aç, üst menüden **Pencere (Window) → Uzantılar (Extensions) → Cutloom**.
Panel açılır. İstediğin yere sürükleyip yerleştirebilirsin, Premiere bu yerleşimi hatırlar.

Panelin üstündeki küçük ışıklar:

| Işık | Yeşilse |
|---|---|
| **Premiere** | Panel açık bir sekans görüyor. Sekans açık değilse gri kalır. |
| **Servis** | Cutloom servisi çalışıyor. Panel servisi kendisi başlatır. |
| **Claude** | Asistan için bilgisayarda Claude Code bulundu. |
| **Ses** | Sesli yanıt açık: asistan sonucu sesli okur. |

---

## Claude'a giriş (asistan için)

Paneldeki **Asistan** sekmesi arka planda **Claude Code**'u çalıştırır. Claude Code'a bir kez giriş yapmak gerekir.

**Claude Code kuruluysa** PowerShell'i aç ve şunu yaz:

```powershell
claude auth login
```

**Sadece Claude Desktop varsa**, Desktop'un içindeki Claude Code ile giriş yap:

```powershell
& (Get-ChildItem "$env:LOCALAPPDATA\Claude-Data\*\claude-code\*\*\claude.exe" | Sort-Object LastWriteTime | Select-Object -Last 1).FullName auth login
```

**İkisi de yoksa** önce Claude Code'u kur, sonra `claude auth login` yaz:

```powershell
irm https://claude.ai/install.ps1 | iex
```

Tarayıcı açılır, Claude hesabınla onay verirsin, bu kadar.

Claude Code standart olmayan bir yerdeyse `%APPDATA%\Cutloom\ayar.json` dosyasına
`"claude": "C:\\yol\\claude.exe"` satırını ekleyerek yerini gösterebilirsin.

> Panel düğmeleri (geçiş, yazı, renk, ses...) Claude girişi olmadan da çalışır. Giriş sadece Asistan için gerekir.

---

## İlk kullanım

Üç yol var, üçü de aynı sekans üzerinde çalışır.

### A. Panelin Asistan sekmesi

1. Premiere'de kurgulamak istediğin sekansı aç.
2. Panelde **Asistan** sekmesine gel.
3. Alttaki kutuya isteğini yaz ve **Gönder**'e bas. Ya da mikrofon düğmesine basıp söyle.
   Örnek: *"Sessizlikleri kes, girişe yumuşak zoom yap, sinematik renk ver."*
4. Asistan ne yaptığını adım adım yazar. **Sesli yanıt** işaretliyse sonucu sesli okur.
5. Hazır istek düğmeleri de var: "Sessizlikleri ve eee'leri kes", "YouTube kesiti tarzında kurgula" gibi.

### B. Claude Desktop sohbeti

Claude Desktop'ta yeni bir sohbet aç ve isteğini yaz:
*"Premiere'deki sekansın sessizliklerini kes ve altyazı ekle."*
Claude, Cutloom araçlarını kullanmak için izin ister; **İzin ver** de.

### C. Elle, panel düğmeleriyle

Menüden bir sayfa seç, ayarları yap, karta tıkla. Çoğu işlem **oynatma kafasının** (Premiere'deki mavi çizgi)
olduğu yerde yapılır: önce oynatma kafasını istediğin ana getir, sonra karta tıkla.

### Geri alma

- Premiere'in kendi **Ctrl+Z**'si çalışır.
- Cutloom ilk değişiklikten önce sekansın **yedeğini** alır. Proje panelinde "<sekans adı> · yedek <saat>" adıyla durur.
  Hepsini baştan almak için panelde **Ana → Yedeğe dön**.

---

## Panel menüleri

| Menü | İçinde ne var |
|---|---|
| **Asistan** | Konuşarak ya da yazarak kurgu. Bağlantı ışıkları, zaman kodu, küçük zaman çizelgesi (tıklanınca oynatma kafası oraya gider), hazır istekler, sesli yanıt. |
| **Ana** | Sessizlik kesme (eşik ayarlı), "eee" silme, zoom (ani / yumuşak, eğri seçimli), hız (yavaş, hızlı, geri) ve hız rampası, çoklu ekran (yan yana, üst alta, köşede), podcast kamerası (konuşana geç), oynatma kafasında kes / işaret koy, yedeğe dön. |
| **Geçiş** | Kamera, Işık, Film, Şekil, Flaş, Glitch ve Premiere sekmelerinde 43 geçiş. Kartın üstüne gelince önizleme oynar. Güç, süre, yön, renk, otomatik ses ve hareket bulanıklığı ayarı. |
| **Metin** | Başlıklar ve grafikler (alt bant, vurgu, etiket, bölüm kartı, sayaç, abone düğmesi...), isteğe bağlı parlama, Anim (10 giriş/çıkış animasyonu), Takip (karede bir noktaya tıkla, yazı onu izlesin), altyazı (karaoke ve yığın stilleri). |
| **Sound Lab** | Ses efektleri (whoosh, impact, riser, pop...; dinle / ekle), seslendirme (yazdığını bilgisayarın Türkçe sesi okur), ses karakteri (telefon, telsiz, su altı, megafon), gürültü azaltma, konuşmada müziği kısma, ses eşitleme (-14 LUFS vb.), ritim ve sahne algılama. |
| **Renk** | 10 filtre (sinematik, sıcak, soğuk, canlı, soluk, siyah-beyaz, gece, retro, pastel, dram). Kendi karenle önizleme, güç ayarı, tüm sekansa ya da tek klibe uygulama. |
| **Sarsıntı** | Hazır sarsıntılar, isteğe bağlı impact sesi. |
| **Arka plan** | 6 hareketli arka plan, 8 renk paleti, videodan 3D karusel, TikTok / Reels / Shorts / YouTube güvenli alan kılavuzu. |
| **Yayın** | Videodan YouTube kapağı (1280×720), kareyi PNG kaydetme, dikey (9:16) / kare (1:1) / 4:5 kopya, işaretlerden YouTube zaman damgaları. |
| **Ayarlar** | Vurgu rengi, asistan konuşmasını sıfırlama, bağlantı bilgisi, işlem kaydı. |

---

## Claude'a neler söyleyebilirsin

Doğal cümleyle yazman yeterli. Örnekler:

- *"Sessizlikleri ve eee'leri kes."*
- *"YouTube kesiti tarzında kurgula: vurgularda zoom, ara yerlere geçiş, altyazı."*
- *"Çekim değişimlerini bul, oralara whip geçişi ve whoosh sesi koy."*
- *"12. saniyeye ani zoom yap."*
- *"Başa 'Bölüm 1' başlığı koy, 3 saniye kalsın."*
- *"Karaoke altyazı ekle, satırda 3 kelime olsun."*
- *"Konuşma olan yerlerde müziği kıs, sesi -14 LUFS yap."*
- *"Bu sekansın dikey (9:16) kopyasını çıkar."*
- *"15 ile 18. saniye arası yavaş çekim, sonra normale dönsün."*
- *"Videodan bir YouTube kapağı yap, üstünde 'EN HIZLI TUR' yazsın."*
- *"Reels stilinde kurgula."* Hazır stiller: YouTube kesiti, Reels/Shorts, podcast, belgesel.

Sonuç istediğin gibi olmadıysa *"son zoom'u kaldır"* ya da *"geçişi 0.5 saniye yap"* gibi düzeltme isteyebilirsin.

### Tam özellik listesi

- **Sessizlik ve "eee" temizliği:** sesi analiz eder, duraklamaları tüm izlerden siler; ses-görüntü senkronu bozulmaz.
- **Konuşmayı yazıya dökme:** kelime kelime, zamanıyla. Bilgisayarda çalışır, ses internete gönderilmez.
- **Zoom:** ani (jump zoom) ya da yumuşak yaklaşma; birden çok kesime yayılabilir.
- **Kamera geçişleri (29):** zoom, whip, spin, kayma, sarsıntı, düşme, sallanma, fırlat, nabız, glitch… Anahtar kareyle yapılır, sonradan elle düzenlenir. Hareketli olanlarda Dönüştür (Transform) efektiyle gerçek hareket bulanıklığı var.
- **Katman geçişleri (9):** ışık sızıntısı, ışık hüzmesi, film yanığı, beyaz flaş, çift flaş, daire, şerit, perde, glitch bantları. Kesimin üstüne ayrı katman olarak oturur, kliplere dokunmaz. Premiere'in hazır geçişleri de kullanılabilir.
- **Grafikler (21):** alt bant, başlık, bölüm kartı, vurgu kelimesi, etiket, ok, daire, abone düğmesi, anket, sayaç, geri sayım, konum, uyarı şeridi, liste, doğru/yanlış işareti, yıldız puanı, konuşma balonu, kayan yazı, ilerleme çubuğu, alıntı kartı, sosyal hesap rozeti. Şeffaf arka planlı video (ProRes 4444) olarak üretilir, V2 ve üstündeki izlere konur.
- **Renk filtreleri (10):** Lumetri Renk ayarı olarak yazılır, Lumetri panelinden elle değiştirilebilir. Aynı görünümün .cube LUT dosyası da üretilir.
- **Altyazı:** Premiere altyazı izi ya da animasyonlu altyazı (karaoke: söylenen kelime yanar; yığın: büyük harf, renkli vurgu).
- **Ses:** 10 ses efekti, konuşmada müziği kısma, ses eşitleme, müzik vuruşlarına işaret ya da kesim.
- **Seslendirme:** metni bilgisayarın Türkçe sesiyle okur ve sekansa koyar (internet gerekmez).
- **Ses karakteri:** telefon, telsiz, su altı, megafon; gürültü azaltma.
- **Hız:** yavaş çekim, hızlandırma, geri oynatma, hız rampası.
- **Animasyon ve takip:** yazı ve grafiklere giriş-çıkış animasyonu; bir noktayı takip edip yazıyı ona yapıştırma.
- **3D karusel ve parlama:** videodan alınan karelerle dönen karusel; grafiklere ışık halesi.
- **Çoklu ekran ve podcast:** iki çekimi yan yana / üst alta / köşede; çok kameralı podcast'te konuşanın kamerası.
- **Format:** sekansın dikey (9:16), kare (1:1) ya da 4:5 kopyası. Orijinal sekansa dokunmaz.
- **Kapak ve bölümler:** videodan YouTube kapağı, kare PNG, işaretlerden zaman damgaları.
- **Arka planlar ve güvenli alan:** hareketli arka planlar; platform arayüzünün kapladığı yeri gösteren kılavuz.
- **Sarsıntı ve sahne algılama:** istenen anda sarsıntı; çekim değişimlerinde işaret ya da kesim.
- **İşaretler:** kesit ve bölüm başlarına marker.
- **Yedek:** ilk değişiklikten önce sekansın yedeği alınır.

---

## Nasıl çalışır: Adobe ve Claude bağlantısı

```
Claude Desktop ──(MCP)──┐
Asistan (Claude Code) ──┼──> Cutloom servisi ──(yerel bağlantı)──> Premiere paneli ──> Premiere Pro
Panel düğmeleri ────────┘      127.0.0.1:47160
```

**Premiere tarafı:** Cutloom, Premiere'e bir **CEP paneli** olarak kurulur (Adobe'nin eklenti sistemi).
Panel, Premiere'in kendi komut dili ExtendScript ile sekansı düzenler: klip keser, anahtar kare yazar,
efekt ekler, izlere klip koyar. Panel imzasız olduğu için kurulum Adobe'nin `PlayerDebugMode` ayarını açar
(kayıt defterinde `HKCU\Software\Adobe\CSXS.9` ile `CSXS.12` arası). Bu ayar imzasız panellerin yüklenmesine izin verir, başka bir şeyi değiştirmez.

**Claude tarafı:** Cutloom servisi bir **MCP sunucusudur**. MCP (Model Context Protocol), Claude'un dış araçları kullanma yoludur.
Kurulum servisi Claude Desktop'un `claude_desktop_config.json` dosyasına ve `claude mcp add` ile Claude Code'a ekler.
Claude'a bir şey söylediğinde hangi araçları hangi sırayla kullanacağına Claude karar verir
(`sessizlikleri_bul`, `zoom`, `gecis`, `grafik_ekle`...). Servis bu komutları panele, panel de Premiere'e iletir.

**Asistan sekmesi:** Panel, Claude Code'u arka planda kendi ayarıyla çalıştırır ve ona sadece Cutloom araçlarını verir.
Bu yüzden asistan bilgisayarındaki dosyalara ya da başka programlara dokunamaz, sadece Premiere sekansında çalışır.

**Servis:** Claude ya da panel, hangisi önce açılırsa servisi o başlatır, diğeri ona bağlanır.
Servis sadece bu bilgisayardan (`127.0.0.1`) bağlantı kabul eder; ağdaki başka bir cihaz erişemez.

**İnternete ne gider?** Claude'a yazdığın istek ve Claude'un araçlardan aldığı özet bilgiler
(sekans süresi, konuşmanın yazıya dökülmüş metni, zamanlar) Claude'a gider; bu normal Claude kullanımıdır.
Video ve ses dosyaların gönderilmez. Yazıya dökme, seslendirme, ses analizi ve grafik üretimi bilgisayarında yapılır.

---

## Dosyalar nereye gider

| Yer | Ne |
|---|---|
| `%APPDATA%\Cutloom\premiere` | Cutloom servisi ve paketleri. |
| `%APPDATA%\Cutloom\ayar.json` | Panelin servisi ve Claude Code'u bulması için ayar. |
| `%APPDATA%\Adobe\CEP\extensions\com.cutloom.panel` | Premiere paneli. |
| `%USERPROFILE%\.cutloom` | Üretilen grafikler, ses efektleri, seslendirmeler, LUT dosyaları ve yazıya dökme modeli. Premiere projelerin bu dosyaları kullanır. Projeyi başka bilgisayara taşırken **Dosya → Proje Yöneticisi** ile topla. |
| `Masaüstü\Cutloom` | Kapaklar ve PNG kareler. |

`%APPDATA%` genelde `C:\Users\<kullanıcı adın>\AppData\Roaming` demektir. Dosya Gezgini'nin adres çubuğuna `%APPDATA%` yazıp Enter'a basarak açabilirsin.

---

## Güncelleme

Yeni ZIP'i indir, çıkar, `kurulum\Kurulum.bat`'ı yeniden çalıştır. Eski dosyaların üstüne yazar; ayarların ve
ürettiğin grafikler kalır. Sonra Claude'u ve Premiere'i yeniden başlat.

---

## Kaldırma

1. Premiere'i ve Claude'u kapat.
2. Şu klasörleri sil:
   - `%APPDATA%\Adobe\CEP\extensions\com.cutloom.panel`
   - `%APPDATA%\Cutloom`
   - İstersen `%USERPROFILE%\.cutloom`. Ürettiğin grafikleri kullanan projeler varsa silme, yoksa o projelerde medya çevrimdışı olur.
3. Claude Desktop: `%APPDATA%\Claude\claude_desktop_config.json` dosyasını Not Defteri ile aç ve `"cutloom": { ... }` kısmını sil.
   Ya da kurulumun aldığı `claude_desktop_config.json.cutloom-yedek` dosyasını geri koy.
4. Claude Code: PowerShell'de şunu çalıştır:
   ```powershell
   claude mcp remove --scope user cutloom
   ```

---

## Sorun giderme

**Kurulum "npm install başarısız" diyor.**
İnternet bağlantını kontrol et ve `Kurulum.bat`'ı yeniden çalıştır. Antivirüs `npm`'i engelliyorsa geçici olarak izin ver.
Okul ya da şirket ağındaysan farklı bir ağda dene.

**Kurulum "Node.js kurulamadı" diyor.**
https://nodejs.org adresinden **LTS** sürümünü indirip kur, bilgisayarı yeniden başlat, `Kurulum.bat`'ı yeniden çalıştır.

**Premiere'de Pencere → Uzantılar menüsünde Cutloom yok.**
- Premiere'i tamamen kapatıp yeniden aç. Kurulumdan önce açıksa paneli görmez.
- Premiere sürümün 2020 (14.0) ya da üstü olmalı. **Yardım → Premiere Pro Hakkında**'dan bakabilirsin.
- `Kurulum.bat`'ı yeniden çalıştır. Pencerede "Adobe paneli yükleme izni verildi." satırını görmelisin.
- Hâlâ yoksa `%APPDATA%\Adobe\CEP\extensions\com.cutloom.panel` klasörünün içinde `CSXS\manifest.xml` dosyası olmalı.

**Panel açılıyor ama boş ya da beyaz.**
Paneli kapatıp yeniden aç (Pencere → Uzantılar → Cutloom). Olmazsa Premiere'i yeniden başlat.

**"Premiere" ışığı gri.**
Premiere'de bir sekans açık olmalı. Proje panelinde sekansa çift tıkla, zaman çizelgesinde görünsün.

**"Servis" ışığı yanmıyor, altta "Servis bekleniyor" yazıyor.**
- `Kurulum.bat`'ı yeniden çalıştır; servis dosyaları eksik olabilir.
- Antivirüs ya da güvenlik duvarı `node.exe`'yi engelliyor olabilir. Bağlantı sadece bilgisayarın içinde (127.0.0.1), izin vermek güvenli.
- 47160 portunu başka bir program kullanıyorsa servis açılamaz. Bilgisayarı yeniden başlatmak çoğu zaman çözer.

**"Claude" ışığı yanmıyor ya da asistan çalışmıyor.**
Claude Code bulunamamış ya da giriş yapılmamış. [Claude'a giriş](#claudea-giriş-asistan-için) bölümündeki adımları yap,
sonra paneli kapatıp yeniden aç.

**Claude "Premiere paneli bağlı değil" diyor.**
Premiere açık olmalı ve Cutloom paneli açılmış olmalı (Pencere → Uzantılar → Cutloom). Panel kapalıyken Claude Premiere'e ulaşamaz.

**Claude Desktop'ta Cutloom araçları görünmüyor.**
- Claude Desktop'u saat yanındaki simgeden **Quit** ile tamamen kapatıp yeniden aç.
- Claude Desktop'u Cutloom'dan *sonra* kurduysan `Kurulum.bat`'ı yeniden çalıştır.
- Claude Desktop'ta **Ayarlar → Geliştirici (Developer)** bölümünde "cutloom" görünmeli. Hata yazıyorsa `Kurulum.bat`'ı yeniden çalıştır.

**Mikrofon çalışmıyor.**
Windows **Ayarlar → Gizlilik ve güvenlik → Mikrofon** bölümünde "Masaüstü uygulamalarının mikrofona erişmesine izin ver" açık olmalı.
Windows'un varsayılan mikrofonu kullanılır; **Ayarlar → Sistem → Ses → Giriş**'ten doğru mikrofonu seç.
İlk sesli istekte yazıya dökme modeli indirildiği için biraz bekler (~250 MB, bir kez).

**Bir işlem "klip bulunamadı" ya da "oynatma kafasında V1 klibi yok" diyor.**
Çoğu işlem oynatma kafasının olduğu yerde çalışır ve V1 izindeki videoya bakar. Oynatma kafasını bir klibin üstüne getir.

**Bir şey bozuldu, en başa dönmek istiyorum.**
Panelde **Ana → Yedeğe dön**. Ya da Proje panelindeki "· yedek" adlı sekansı aç.

**Grafikler ya da geçişler kırmızı "medya çevrimdışı" görünüyor.**
`%USERPROFILE%\.cutloom` klasörü silinmiş ya da proje başka bilgisayara taşınmış olabilir. Medyayı yeniden bağla
ya da grafiği panelden yeniden ekle.

**Hiçbiri çözmedi.**
GitHub'da **Issues** sekmesinden yeni bir konu aç. Premiere sürümünü, ne yaptığını ve gördüğün hata yazısını (varsa ekran görüntüsüyle) yaz.
Panelde **Ayarlar → Kayıt** bölümündeki satırları da eklersen sorun daha hızlı bulunur.

---

## Sık sorulanlar

**Ücretli mi?**
Cutloom ücretsiz. Asistan senin Claude hesabını kullanır.

**Video internete yükleniyor mu?**
Hayır. Video ve ses dosyaların bilgisayarında kalır. Claude'a sadece yazdığın istek ve konuşmanın yazıya dökülmüş metni gibi özet bilgiler gider.

**Premiere'in Türkçe ve İngilizce sürümünde çalışır mı?**
Evet, dil fark etmez. Sadece menü adları değişir: Türkçe'de Pencere → Uzantılar, İngilizce'de Window → Extensions.

**Mac'te çalışır mı?**
Hayır, sadece Windows.

**After Effects ya da DaVinci Resolve'da çalışır mı?**
Hayır, sadece Premiere Pro.

**Claude'un yaptığını beğenmezsem ne olur?**
Ctrl+Z, **Yedeğe dön** ya da Claude'a "geri al / şunu değiştir" de. Her şey normal klip ve anahtar kare olduğu için elle de düzeltebilirsin.

**Panel düğmeleri için Claude gerekli mi?**
Hayır. Geçiş, yazı, renk, ses, hız ve diğer bütün düğmeler Claude olmadan çalışır.

---

## Geliştirici notları

```
sunucu/   araçlar (araclar.js, araclar2.js), merkez (merkez.js), servis (servis.js), MCP girişi (index.js),
          ses analizi (ffmpeg), yazıya dökme (Whisper), grafik şablonları (sablonlar.js), renk filtreleri (renk.js)
panel/    Premiere paneli (CEP) ve sekansı düzenleyen komutlar (jsx/cutloom.jsx)
stiller/  kurgu tarifleri; yeni stil için yeni bir JSON dosyası eklemek yeterli
kurulum/  Kurulum.bat ve kurulum.ps1
demo/     Premiere olmadan çalışan canlı demo
test/     Premiere'i taklit eden ortamda uçtan uca test
docs/     README görselleri
```

Kaynaktan çalıştırmak için:

```powershell
npm install
npm test
```

**Test:** Premiere olmadan çalışır. Komut dosyası, Premiere'i taklit eden bir ortamda gerçekten çalıştırılır ve
sunucuya Claude gibi bağlanılır.

**Demo:** Premiere olmadan paneli görmek için:

```powershell
node demo/demo.mjs
```

http://127.0.0.1:8770 adresinde gerçek panel, kurgulanan videonun önizlemesi ve zaman çizelgesi açılır.
"Senaryoyu başlat" örnek bir istek çalıştırır. Sunucu, panel ve kurgu komutları gerçektir, Premiere taklit edilir.
Kendi videonla denemek için: `node demo/demo.mjs video.mp4 --duz`.
