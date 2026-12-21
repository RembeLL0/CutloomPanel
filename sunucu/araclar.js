// Cutloom araçları: hem Claude (MCP) hem panel düğmeleri aynı araçları kullanır.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { srtYaz } from './ses.js';
import { sekansSessizlikleri, sekansYazisi, satirlaraBol } from './sekans.js';
import { grafikListesi, grafikUret, katmanGecisListesi } from './grafik.js';
import { KATMAN_GECISLERI } from './sablonlar.js';
import { sfxListesi, sfxUret, gecisSesi, yukseklik, vuruslar, sahneler } from './sesler.js';
import { filtreListesi, lumetriAyar, lutYaz, LUMETRI_AD } from './renk.js';
import { PALETLER, ARKAPLANLAR, KILAVUZ_PLATFORM } from './sablonlar.js';
import { seslendir, seslendirmeSesleri, SES_KARAKTERI, sesKarakteri, ciktiKlasoru, kaynaktanKare, kapakYap, zamanDamgalari, konusanaGore, wavSure, kucukKare, noktaTakip } from './araclar2.js';

const GECIS_ADLARI = ['zoom', 'zoom-disi', 'whip', 'whip-dikey', 'kayma', 'kayma-dikey', 'spin', 'spin-zoom', 'yuvarlan', 'sarsinti', 'vurus', 'ziplama', 'elastik', 'glitch', 'karart', 'bulanik', 'kayma-capraz', 'whip-zoom', 'dusme', 'yukselme', 'sallanma', 'firlat', 'nabiz', 'titreme', 'flas-zoom', 'dondur-kucult', 'zoom-bulanik', 'egim', 'geri-tep'];
export { GECIS_ADLARI };

export const TALIMAT = `Cutloom, Premiere Pro'daki açık sekansı düzenler. Kullanıcı Türkçe konuşur; ona Türkçe ve kısa yanıt ver.
Çalışma sırası:
1. premiere_durum ile sekansı, izleri ve klipleri gör. Tüm zamanlar sekans saniyesidir.
2. Düzenlemeden önce yedek otomatik alınır; kullanıcı beğenmezse yedege_don.
3. Önce silme işleri (sessizlikleri_bul + araliklari_sil, yaziya_dok ile eee/tekrar temizliği), SONRA zoom, geçiş, işaret ve altyazı. Silme sonrası zamanlar kayar: yaziya_dok ve premiere_durum'u yeniden çağır (yazı önbellekte, hızlıdır).
4. Kullanıcı bir stil söylerse stil_getir ile tarifini al ve adımlarını uygula.
5. Kesimler bittikten sonra süsleme: geçiş (gecis_listesi), grafik (grafik_listesi: alt bant, başlık, vurgu kelimesi, ok, anket…), renk (renk_listesi), yazı/grafik animasyonu (anim_listesi), hız ve hız rampası, takip, karusel, arka plan, seslendirme. Abartma: kullanıcı istemedikçe birkaç saniyede bir değil, anlamlı yerlerde kullan.
6. İş bitince ne yaptığını tek kısa paragrafta söyle. Her şey Premiere'de normal klip ve anahtar kare olarak durur; kullanıcı elle düzeltebilir.`;

export function araclariKur({ kopru }) {
  const KOK = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const STIL = path.join(KOK, 'stiller');



  // sekans başına bir kez, ilk değişiklikten önce yedek
    const yedekler = new Map();
    async function yedekle() {
      const d = await kopru.gonder('durum');
      if (!d.sekans || yedekler.has(d.sekans)) return null;
      const y = await kopru.gonder('yedekAl', { not: 'Cutloom öncesi' });
      yedekler.set(d.sekans, y.yedek);
      kopru.bildir(`Yedek alındı: ${y.yedek}`, 'yedek');
      return y.yedek;
    }

    const ARACLAR = new Map();
    function arac(ad, baslik, aciklama, sema, is, { degistirir = false } = {}) {
      const dogrula = z.object(sema);
      ARACLAR.set(ad, {
        ad, baslik, aciklama, sema,
        async calistir(arg = {}) {
          try {
            const a = dogrula.parse(arg);
            const yedek = degistirir ? await yedekle() : null;
            kopru.bildir(baslik, 'adim');
            const sonuc = await is(a);
            return yedek && sonuc && typeof sonuc === 'object' && !Array.isArray(sonuc) ? { yedek, ...sonuc } : sonuc;
          } catch (e) {
            const m = e?.issues ? e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') : e.message;
            kopru.bildir(`${baslik}: ${m}`, 'hata');
            throw new Error(m);
          }
        },
      });
    }

  const sn = z.number().min(0);
  const aralik = z.object({ bas: sn, son: sn });

  arac('premiere_durum', 'Sekansı oku',
    'Açık projeyi ve sekansı okur: kare hızı, boyut, süre, oynatma kafası, izler (V1, A1…) ve her klibin sekans/kaynak zamanı ile dosya yolu, işaretler.',
    {}, () => kopru.gonder('durum'));

  arac('yedek_al', 'Yedek al', 'Sekansın kopyasını “· yedek SS.DD” adıyla projeye kaydeder.',
    { not: z.string().optional() }, (a) => kopru.gonder('yedekAl', a));

  arac('yedege_don', 'Yedeğe dön', 'Yedek sekansı açar (en son yedek ya da adı verilen).',
    { yedek: z.string().optional() }, (a) => kopru.gonder('yedegeDon', a));

  arac('sessizlikleri_bul', 'Sessizlikleri bul',
    'Klip seslerini analiz edip sessiz aralıkları sekans zamanında döndürür. sil=true ise hemen siler (sonrası sola kayar).',
    {
      esik_db: z.number().max(0).default(-35).describe('Bu seviyenin altı sessiz sayılır (dB)'),
      min_sure: z.number().min(0.1).default(0.4).describe('En kısa sessizlik (sn)'),
      pay: z.number().min(0).default(0.12).describe('Konuşmanın iki yanında bırakılacak nefes payı (sn)'),
      iz: z.string().optional().describe('Analiz edilecek iz, varsayılan A1'),
      sil: z.boolean().default(false),
    },
    async (a) => {
      const d = await kopru.gonder('durum');
      const s = await sekansSessizlikleri(d, { iz: a.iz, esikDb: a.esik_db, minSure: a.min_sure, pay: a.pay });
      if (!a.sil || !s.araliklar.length) return s;
      await yedekle();
      const r = await kopru.gonder('araliklariSil', { araliklar: s.araliklar }, 600000);
      return { ...s, silindi: r };
    });

  arac('yaziya_dok', 'Konuşmayı yazıya dök',
    'Sekanstaki konuşmayı kelime kelime, sekans zamanıyla verir (yerel Whisper; ilk seferde model iner). bosluklar: kelimeler arası duraklamalar; eee, nefes ya da tekrar öncesi duraksama olabilir.',
    { iz: z.string().optional(), bosluk: z.number().default(0.35) },
    async (a) => sekansYazisi(await kopru.gonder('durum'), a));

  arac('dolgulari_sil', 'Eee’leri sil',
    'Konuşmadaki eee, ıı, hmm gibi dolgu seslerini yazıya dökümden bulup siler (sonrası sola kayar).',
    { iz: z.string().optional(), pay: z.number().min(0).max(0.3).default(0.04) },
    async (a) => {
      const y = await sekansYazisi(await kopru.gonder('durum'), { iz: a.iz });
      const dolgu = /^(e+|e+m+|ı+|ı+m+|a+m+|h+m+|hı+|ö+|ee+h+)$/;
      const bul = y.kelimeler.filter((w) => dolgu.test(String(w.k).toLocaleLowerCase('tr').replace(/[^\p{L}]/gu, '')));
      if (!bul.length) return { dolgu: 0, not: 'Dolgu sesi bulunamadı.' };
      await yedekle();
      const araliklar = bul.map((w) => ({ bas: Math.max(0, w.bas - a.pay), son: w.son + a.pay }));
      const r = await kopru.gonder('araliklariSil', { araliklar }, 600000);
      return { dolgu: bul.length, kelimeler: bul.map((w) => w.k), silindi: r };
    });

  arac('araliklari_sil', 'Aralıkları sil',
    'Verilen sekans aralıklarını tüm izlerden siler ve sonrasını sola kaydırır (ses-görüntü senkronu korunur).',
    { araliklar: z.array(aralik).min(1) },
    (a) => kopru.gonder('araliklariSil', a, 600000), { degistirir: true });

  arac('kes', 'Kes', 'Verilen zamanlarda keser (iz verilmezse tüm izler, verilirse o video izi; 0 = V1).',
    { zamanlar: z.array(sn).min(1), iz: z.number().int().min(0).optional() },
    (a) => kopru.gonder('kes', a), { degistirir: true });

  arac('zoom', 'Zoom',
    'ani: aralığı kesip ölçeği sabit büyütür (jump zoom). yumusak: anahtar karelerle yaklaşır, geri_don true ise aralık sonunda geri açılır.',
    {
      bas: sn, son: sn,
      olcek: z.number().min(50).max(400).default(115),
      tur: z.enum(['ani', 'yumusak']).default('ani'),
      gecis: z.number().min(0.05).default(0.4).describe('yumusak için yaklaşma süresi'),
      geri_don: z.boolean().default(true),
      egri: z.enum(['y', 'd', 's']).default('y').describe('yumusak için eğri: y yumuşak (bezier), d doğrusal, s sert (sıçrayarak)'),
      iz: z.number().int().min(0).default(0),
    },
    (a) => kopru.gonder('zoom', { ...a, geriDon: a.geri_don }), { degistirir: true });

  const KATMAN_ADLARI = Object.keys(KATMAN_GECISLERI);

  async function sesKoy(ad, zaman) {
    const f = sfxUret(ad);
    return kopru.gonder('sesEkle', { dosya: f.dosya, zaman: Math.max(0, zaman - f.ofset), sure: f.sure, iz: 1 });
  }

  arac('gecis', 'Geçiş',
    `Kesim noktasına geçiş ekler. Kamera geçişleri (anahtar kareyle, sonradan düzenlenebilir): ${GECIS_ADLARI.join(', ')}. ` +
    `Katman geçişleri (kesimin üstüne ayrı katman olarak oturur, kliplere dokunmaz; renk verilebilir): ${KATMAN_ADLARI.join(', ')}. ` +
    'Kamera geçişlerinde gerçek hareket bulanıklığı için Dönüştür (Transform) efekti kullanılır (bulaniklik: "hareket"); "gauss" ya da "yok" da olur. ' +
    'guc 0.5-2 (sakin-sert). ses: "otomatik" geçişe uygun ses efektini ekler, ya da bir SFX adı, "yok". ' +
    'Premiere hazır geçişleri de olur: "cross dissolve", "dip to black", "film dissolve", "push" ya da gecis_listesi’ndeki bir ad.',
    {
      zaman: sn,
      tur: z.string().default('zoom'),
      sure: z.number().min(0.05).max(5).default(0.4),
      yon: z.enum(['sol', 'sag', 'yukari', 'asagi']).default('sag'),
      guc: z.number().min(0.2).max(3).default(1),
      bulaniklik: z.enum(['hareket', 'gauss', 'yok']).default('hareket'),
      renk: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe('ışık ve şekil geçişlerinin rengi'),
      ses: z.string().default('yok'),
      iz: z.number().int().min(0).default(0),
    },
    async (a) => {
      let r;
      if (KATMAN_GECISLERI[a.tur]) {
        const d = await kopru.gonder('durum');
        const sure = Math.max(0.3, a.sure * 2);
        const g = await grafikUret(a.tur, { sure, guc: a.guc, ...(a.renk ? { renk: a.renk } : {}) }, { W: d.genislik, H: d.yukseklik, fps: d.kareHizi });
        r = { tur: a.tur, katman: true, ...(await kopru.gonder('grafikEkle', { dosya: g.dosya, zaman: Math.max(0, a.zaman - sure / 2), sure: g.sure, iz: 1 }, 60000)) };
      } else r = await kopru.gonder('gecis', a);
      if (a.ses && a.ses !== 'yok') r.ses = await sesKoy(a.ses === 'otomatik' ? gecisSesi(a.tur) : a.ses, a.zaman);
      return r;
    }, { degistirir: true });

  arac('gecis_listesi', 'Geçiş listesi', 'Kamera geçişlerini, katman geçişlerini (ışık, film, şekil, flaş, glitch) ve bu Premiere’deki hazır geçiş adlarını listeler.',
    {}, async () => ({ ...(await kopru.gonder('gecisListesi')), katman: katmanGecisListesi() }));

  arac('sfx_listesi', 'Ses efektleri', 'Ses efekti kütüphanesini listeler (whoosh, impact, riser, pop, tık, ding, glitch, flaş…).', {}, async () => sfxListesi());

  arac('ses_efekti_ekle', 'Ses efekti ekle',
    'Ses efektini A2 ve üstündeki ilk boş ses izine koyar. zaman: sesin vuruş anı (whoosh’ta ortası, riser’da bittiği an) sekans saniyesi.',
    { ad: z.string(), zaman: sn }, async (a) => sesKoy(a.ad, a.zaman), { degistirir: true });

  arac('sarsinti', 'Sarsıntı', 'Verilen anda vuruşlu kamera sarsıntısı (kesmeden, anahtar kareyle). ses: true ise impact sesi de koyar.',
    { zaman: sn, sure: z.number().min(0.1).max(3).default(0.4), guc: z.number().min(0.2).max(3).default(1), ses: z.boolean().default(false), iz: z.number().int().min(0).default(0) },
    async (a) => {
      const r = await kopru.gonder('sarsinti', a);
      if (a.ses) r.ses = await sesKoy('impact', a.zaman);
      return r;
    }, { degistirir: true });

  const izKlipleri = (d, ad) => {
    const iz = d.izler.find((i) => i.iz === ad);
    if (!iz) throw new Error(`${ad} izi yok.`);
    const k = iz.klipler.filter((c) => c.dosya);
    if (!k.length) throw new Error(`${ad} izinde dosyası olan klip yok.`);
    return k;
  };

  arac('muzik_kis', 'Konuşmada müziği kıs',
    'Konuşma olan yerlerde müzik izinin sesini kısar, susunca açar (anahtar kareyle, sonradan elle düzenlenir).',
    {
      muzik_iz: z.string().default('A2').describe('müziğin olduğu iz'),
      konusma_iz: z.string().default('A1'),
      kisik_db: z.number().min(-60).max(0).default(-18),
      normal_db: z.number().min(-30).max(6).default(-6),
      gecis: z.number().min(0.05).max(2).default(0.3),
    },
    async (a) => {
      const d = await kopru.gonder('durum');
      izKlipleri(d, a.muzik_iz);
      const s = await sekansSessizlikleri(d, { iz: a.konusma_iz, esikDb: -35, minSure: 0.6, pay: 0 });
      // konuşma = konuşma izindeki kliplerin süresi eksi sessizlikler
      const konusma = [];
      for (const c of izKlipleri(d, a.konusma_iz)) {
        let onceki = c.bas;
        const ic = s.araliklar.filter((r) => r.son > c.bas && r.bas < c.son);
        for (const r of [...ic, { bas: c.son, son: c.son }]) { const b = Math.min(r.bas, c.son); if (b - onceki > 0.05) konusma.push({ bas: onceki, son: b }); onceki = Math.max(onceki, r.son); }
      }
      konusma.sort((x, y) => x.bas - y.bas);
      const birles = [];
      for (const k of konusma) { if (birles.length && k.bas - birles.at(-1).son < a.gecis * 2 + 0.4) birles.at(-1).son = k.son; else birles.push({ ...k }); }
      const noktalar = [];
      for (const k of birles) noktalar.push([Math.max(0, k.bas - a.gecis), a.normal_db], [k.bas, a.kisik_db], [k.son, a.kisik_db], [k.son + a.gecis, a.normal_db]);
      const r = await kopru.gonder('sesDuzeyi', { iz: Number(a.muzik_iz.slice(1)) - 1, noktalar });
      return { konusmaAraliklari: birles.length, ...r };
    }, { degistirir: true });

  arac('ses_esitle', 'Sesi eşitle',
    'İzin ses yüksekliğini ölçer (LUFS) ve klip düzeyleriyle hedefe getirir. YouTube/Instagram/TikTok -14, podcast -16, TV -23.',
    { iz: z.string().default('A1'), hedef_lufs: z.number().min(-30).max(-8).default(-14) },
    async (a) => {
      const d = await kopru.gonder('durum');
      const k = izKlipleri(d, a.iz);
      let enerji = 0, toplam = 0;
      for (const c of k) {
        const l = await yukseklik(c.dosya, c.kaynakBas, c.kaynakSon);
        if (l === null || l < -70) continue;
        enerji += (c.son - c.bas) * Math.pow(10, l / 10); toplam += c.son - c.bas;
      }
      if (!toplam) throw new Error('Ölçülecek ses bulunamadı.');
      const olcum = Math.round(10 * Math.log10(enerji / toplam) * 10) / 10, kazanc = Math.round((a.hedef_lufs - olcum) * 10) / 10;
      const r = await kopru.gonder('sesDuzeyi', { iz: Number(a.iz.slice(1)) - 1, klipDb: k.map((c) => ({ bas: c.bas, db: kazanc })) });
      return { olculen_lufs: olcum, hedef_lufs: a.hedef_lufs, uygulanan_db: kazanc, ...r };
    }, { degistirir: true });

  arac('ritim_isaretle', 'Ritim işaretleri',
    'Müzik izindeki vuruşları bulup sekansa işaret (marker) koyar. kes: true ise V1’i vuruşlarda keser (vuruşa göre kurgu için).',
    { iz: z.string().default('A2'), en_az: z.number().min(0.1).max(2).default(0.3).describe('iki vuruş arası en az süre'), kes: z.boolean().default(false), en_cok: z.number().int().min(1).max(500).default(120) },
    async (a) => {
      const d = await kopru.gonder('durum');
      const zamanlar = [];
      for (const c of izKlipleri(d, a.iz)) for (const v of await vuruslar(c.dosya, c.kaynakBas, c.kaynakSon, { enAz: a.en_az })) zamanlar.push(Math.round((c.bas + v - c.kaynakBas) * 1000) / 1000);
      const z2 = zamanlar.slice(0, a.en_cok);
      if (!z2.length) throw new Error('Vuruş bulunamadı.');
      await kopru.gonder('isaret', { isaretler: z2.map((t) => ({ zaman: t, ad: 'vuruş', renk: 4 })) });
      if (a.kes) await kopru.gonder('kes', { zamanlar: z2, iz: 0 });
      return { vurus: z2.length, zamanlar: z2 };
    }, { degistirir: true });

  arac('sahne_bul', 'Sahne algıla',
    'V1’deki videolarda çekim (sahne) değişimlerini bulur; işaret koyar, kes: true ise o anlarda keser.',
    { esik: z.number().min(0.1).max(0.9).default(0.35), kes: z.boolean().default(false), iz: z.string().default('V1') },
    async (a) => {
      const d = await kopru.gonder('durum');
      const zamanlar = [];
      for (const c of izKlipleri(d, a.iz)) for (const v of await sahneler(c.dosya, c.kaynakBas, c.kaynakSon, a.esik)) {
        const t = Math.round((c.bas + v - c.kaynakBas) * 1000) / 1000;
        if (t > c.bas + 0.1 && t < c.son - 0.1) zamanlar.push(t);
      }
      if (!zamanlar.length) return { sahne: 0, not: 'Çekim değişimi bulunamadı.' };
      await kopru.gonder('isaret', { isaretler: zamanlar.map((t) => ({ zaman: t, ad: 'sahne', renk: 2 })) });
      if (a.kes) await kopru.gonder('kes', { zamanlar, iz: Number(a.iz.slice(1)) - 1 });
      return { sahne: zamanlar.length, zamanlar };
    }, { degistirir: true });

  arac('grafik_listesi', 'Grafik listesi',
    'Hazır grafik şablonlarını listeler: alt bant, başlık, vurgu kelimesi, etiket, ok, daire, abone düğmesi, anket, sayaç, ilerleme çubuğu, alıntı, sosyal hesap rozeti. Her birinin alanlarını ve varsayılan süresini verir.',
    {}, async () => grafikListesi());

  arac('grafik_ekle', 'Grafik ekle',
    'Şablondan animasyonlu grafik üretir (şeffaf arka planlı video) ve sekansta V2 ve üstündeki ilk boş ize koyar. Premiere’de normal klip olur; taşınabilir, kısaltılabilir. ' +
    'x, y: ekranda konum (0-1 oran; ok, daire, etiket, vurgu için hedef nokta). renk: vurgu rengi (#rrggbb). metin2: alt yazı / unvan / anket seçenekleri ("A | B").',
    {
      sablon: z.string(),
      zaman: sn,
      metin: z.string().optional(),
      metin2: z.string().optional(),
      renk: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      x: z.number().min(0).max(1).optional(),
      y: z.number().min(0).max(1).optional(),
      boyut: z.number().min(0.03).max(0.5).optional(),
      sure: z.number().min(0.3).max(60).optional(),
      parlama: z.number().min(0).max(3).optional().describe('ışık halesi gücü (0 yok, 1 normal)'),
      iz: z.number().int().min(1).default(1),
    },
    async (a) => {
      const d = await kopru.gonder('durum');
      if (!d.sekans) throw new Error('Açık sekans yok.');
      const { sablon, zaman, iz, ...p } = a;
      kopru.bildir(`Grafik çiziliyor: ${sablon}`, 'adim');
      const g = await grafikUret(sablon, p, { W: d.genislik, H: d.yukseklik, fps: d.kareHizi });
      return { sablon, ...(await kopru.gonder('grafikEkle', { dosya: g.dosya, zaman, sure: g.sure, iz }, 60000)) };
    }, { degistirir: true });

  arac('renk_listesi', 'Renk filtreleri', 'Hazır renk filtrelerini (görünümleri) listeler.', {}, async () => filtreListesi());

  arac('renk_uygula', 'Renk filtresi',
    'Aralıktaki kliplere (verilmezse tüm sekans) Lumetri Renk ekleyip filtrenin ayarlarını yazar; ayarlar Lumetri panelinden elle değiştirilebilir. ' +
    'guc 0-1 arası etkinin miktarı. Aynı görünümün .cube LUT dosyası da üretilir; kullanıcı isterse Lumetri > Yaratıcı > Görünüm’e yükleyebilir.',
    {
      filtre: z.string(),
      bas: sn.optional(),
      son: sn.optional(),
      guc: z.number().min(0).max(1.5).default(1),
      iz: z.number().int().min(0).default(0),
    },
    async (a) => {
      const ayar = lumetriAyar(a.filtre, a.guc);
      const r = await kopru.gonder('renk', { ayar, adlar: LUMETRI_AD, bas: a.bas, son: a.son, iz: a.iz });
      return { filtre: a.filtre, ...r, lut: lutYaz(a.filtre, a.guc) };
    }, { degistirir: true });

  arac('isaret_ekle', 'İşaret ekle', 'Sekansa işaret (marker) ekler; kesit, not ya da bölüm başı için.',
    { isaretler: z.array(z.object({ zaman: sn, son: sn.optional(), ad: z.string().optional(), not: z.string().optional(), renk: z.number().int().min(0).max(7).optional() })).min(1) },
    (a) => kopru.gonder('isaret', a), { degistirir: true });

  arac('altyazi_ekle', 'Altyazı ekle',
    'Konuşmadan altyazı. stil "premiere": Premiere altyazı izi (biçim Premiere’de değişir). ' +
    'stil "karaoke": söylenen kelime renkli yanar ve büyür; "yigin": büyük harf, o anki kelime renkli kutuda. Bu ikisi animasyonlu grafik olarak V2 ve üstüne konur. ' +
    'satirlar verilmezse konuşmayı yazıya döküp kendisi böler.',
    {
      stil: z.enum(['premiere', 'karaoke', 'yigin']).default('premiere'),
      satirlar: z.array(z.object({ bas: sn, son: sn, metin: z.string() })).optional(),
      en_cok_kelime: z.number().int().min(1).max(12).default(4),
      renk: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      y: z.number().min(0.1).max(0.95).optional().describe('dikey konum (0-1)'),
      iz: z.string().optional(),
    },
    async (a) => {
      let satirlar = a.satirlar;
      const d = await kopru.gonder('durum');
      if (!satirlar?.length) {
        const y = await sekansYazisi(d, { iz: a.iz });
        satirlar = satirlaraBol(y.kelimeler, { enCokKelime: a.en_cok_kelime });
      }
      if (!satirlar.length) throw new Error('Altyazı için konuşma bulunamadı.');
      await yedekle();
      if (a.stil === 'premiere') {
        const srt = srtYaz(satirlar);
        const r = await kopru.gonder('altyaziEkle', { srt });
        return { ...r, satir: satirlar.length, dosya: srt };
      }
      const yerler = [];
      for (const [i, s] of satirlar.entries()) {
        const son = Math.min(s.son + 0.15, satirlar[i + 1]?.bas ?? s.son + 0.15);
        const ws = (s.kelimeler?.length ? s.kelimeler : s.metin.split(/\s+/).map((k, j, l) => ({ k, bas: s.bas + (s.son - s.bas) * j / l.length, son: s.bas + (s.son - s.bas) * (j + 1) / l.length })))
          .map((w) => ({ k: w.k, bas: Math.round((w.bas - s.bas) * 1000) / 1000, son: Math.round((w.son - s.bas) * 1000) / 1000 }));
        kopru.bildir(`Altyazı satırı ${i + 1}/${satirlar.length}`, 'adim');
        const g = await grafikUret('altyazi', { stil: a.stil, kelimeler: ws, sure: Math.max(0.2, son - s.bas), ...(a.renk ? { renk: a.renk } : {}), ...(a.y ? { y: a.y } : {}) }, { W: d.genislik, H: d.yukseklik, fps: d.kareHizi });
        yerler.push(await kopru.gonder('grafikEkle', { dosya: g.dosya, zaman: s.bas, sure: g.sure, iz: 1 }, 60000));
      }
      return { stil: a.stil, satir: satirlar.length, izler: [...new Set(yerler.map((y) => y.iz))] };
    });

  arac('oynatma_kafasi', 'Oynatma kafasını taşı', 'Premiere’de oynatma kafasını verilen saniyeye götürür (kullanıcıya bir yeri göstermek için).',
    { zaman: sn }, (a) => kopru.gonder('oynatmaKafasi', a));


  // ---------- seslendirme ve ses karakteri ----------
  arac('seslendirme_sesleri', 'Seslendirme sesleri', 'Bilgisayarda kurulu seslendirme seslerini listeler (Türkçe: Tolga).', {}, async () => seslendirmeSesleri());

  arac('seslendir', 'Seslendirme',
    'Metni bilgisayarın sesiyle okur (internet gerekmez) ve A2 ve üstündeki ilk boş ses izine koyar. hiz: 0.5-2.',
    { metin: z.string().min(1).max(4000), zaman: sn, ses: z.string().optional(), hiz: z.number().min(0.5).max(2).default(1) },
    async (a) => {
      const dosya = await seslendir(a.metin, { ses: a.ses, hiz: a.hiz });
      return kopru.gonder('sesEkle', { dosya, zaman: a.zaman, sure: wavSure(dosya), iz: 1 }, 60000);
    }, { degistirir: true });

  arac('ses_karakteri', 'Ses karakteri',
    `Bir aralıktaki konuşmaya karakter verir: ${Object.entries(SES_KARAKTERI).map(([k, v]) => `${k} (${v.aciklama})`).join(', ')}. ` +
    'İşlenmiş ses boş bir ses izine konur, asıl ses o aralıkta kısılır (geri almak için ses klibini sil, anahtar kareleri kaldır).',
    { bas: sn, son: sn, efekt: z.enum(Object.keys(SES_KARAKTERI)), iz: z.number().int().min(0).default(0) },
    async (a) => {
      if (a.son <= a.bas) throw new Error('Aralık geçersiz.');
      const d = await kopru.gonder('durum');
      const k = izKlipleri(d, `A${a.iz + 1}`).find((c) => a.bas >= c.bas - 0.05 && a.bas < c.son);
      if (!k) throw new Error(`A${a.iz + 1} izinde ${a.bas}. saniyede ses klibi yok.`);
      const son = Math.min(a.son, k.son);
      const dosya = await sesKarakteri(k.dosya, k.kaynakBas + (a.bas - k.bas), k.kaynakBas + (son - k.bas), a.efekt);
      const yeni = await kopru.gonder('sesEkle', { dosya, zaman: a.bas, sure: wavSure(dosya), iz: a.iz + 1 }, 60000);
      await kopru.gonder('sesDuzeyi', { iz: a.iz, noktalar: [[Math.max(0, a.bas - 0.03), 0], [a.bas, -96], [son, -96], [son + 0.03, 0]] });
      return { efekt: a.efekt, bas: a.bas, son, ...yeni };
    }, { degistirir: true });

  // ---------- hız, çoklu ekran, format ----------
  arac('hiz', 'Hız',
    'Aralıktaki V ve A izindeki klipleri hızlandırır ya da yavaşlatır (hiz: yüzde, 100 normal; 50 yarı hız, 200 iki kat). ters: true ise geri oynatır. Sonraki klipler kayar.',
    { bas: sn, son: sn, hiz: z.number().min(10).max(1000).default(100), ters: z.boolean().default(false), iz: z.number().int().min(0).default(0) },
    async (a) => kopru.gonder('hiz', a), { degistirir: true });

  arac('coklu_ekran', 'Çoklu ekran',
    'V1 ve V2’deki iki çekimi aynı anda gösterir. duzen: yan-yana, ust-alt, kose (V2 küçük pencere). İki çekim aralıkta üst üste olmalı.',
    { bas: sn, son: sn, duzen: z.enum(['yan-yana', 'ust-alt', 'kose']).default('yan-yana') },
    async (a) => kopru.gonder('coklu', a), { degistirir: true });

  const FORMATLAR = { '9:16': [9, 16], '1:1': [1, 1], '4:5': [4, 5], '16:9': [16, 9] };
  arac('format_degistir', 'Format değiştir',
    'Sekansın kopyasını dikey (9:16), kare (1:1), 4:5 ya da yatay (16:9) olarak açar; görüntü ortalanıp kadrajı doldurur. Asıl sekans değişmez.',
    { format: z.enum(Object.keys(FORMATLAR)) },
    async (a) => {
      const d = await kopru.gonder('durum');
      if (!d.sekans) throw new Error('Açık sekans yok.');
      const [x, y] = FORMATLAR[a.format], kisa = Math.min(d.genislik, d.yukseklik);
      const genislik = x <= y ? kisa : Math.round(kisa * x / y / 2) * 2, yukseklik = x <= y ? Math.round(kisa * y / x / 2) * 2 : kisa;
      return kopru.gonder('reframe', { genislik, yukseklik, etiket: a.format });
    });

  // ---------- kare, kapak, bölümler ----------
  async function kaynakKaresi(zaman) {
    const d = await kopru.gonder('durum');
    const v = d.izler.filter((i) => /^V/.test(i.iz)).flatMap((i) => i.klipler).filter((c) => c.dosya && !/\.(mov|png)$/i.test(c.dosya));
    const k = v.find((c) => zaman >= c.bas && zaman < c.son) || v[0];
    if (!k) throw new Error('Sekansta görüntü yok.');
    return { d, k, t: Math.max(0, k.kaynakBas + (Math.min(Math.max(zaman, k.bas), k.son) - k.bas)) };
  }
  const damga = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);

  arac('kare_disa_aktar', 'Kareyi dışa aktar',
    'Verilen andaki kareyi PNG olarak masaüstündeki Cutloom klasörüne kaydeder (zaman verilmezse oynatma kafası).',
    { zaman: sn.optional() },
    async (a) => {
      const d = await kopru.gonder('durum');
      const zaman = a.zaman ?? d.oynatmaKafasi, yol = path.join(ciktiKlasoru(), `kare-${damga()}.png`);
      try { await kopru.gonder('kareDisa', { zaman, yol }, 30000); } catch { /* QE yoksa kaynaktan al */ }
      await new Promise((r) => setTimeout(r, 600));
      if (!fs.existsSync(yol)) { const { k, t } = await kaynakKaresi(zaman); await kaynaktanKare(k.dosya, t, yol); }
      return { yol, zaman };
    });

  arac('kapak_yap', 'Kapak yap',
    'Videodan bir kareyle YouTube kapağı (1280x720 PNG) yapar: büyük başlık, isteğe bağlı alt etiket. Satır bölmek için metinde "|". Masaüstü/Cutloom klasörüne kaydeder.',
    { zaman: sn.optional(), metin: z.string().min(1), metin2: z.string().optional(), renk: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() },
    async (a) => {
      const d0 = await kopru.gonder('durum');
      const { k, t } = await kaynakKaresi(a.zaman ?? d0.oynatmaKafasi);
      const kare = path.join(ciktiKlasoru(), `.kare-${damga()}.png`), yol = path.join(ciktiKlasoru(), `kapak-${damga()}.png`);
      await kaynaktanKare(k.dosya, t, kare);
      await kapakYap(kare, { metin: a.metin, metin2: a.metin2, renk: a.renk || '#f5a524' }, yol);
      fs.rmSync(kare, { force: true });
      return { yol };
    });

  arac('zaman_damgalari', 'Zaman damgaları',
    'Sekanstaki adlı işaretlerden YouTube açıklaması için bölüm listesi çıkarır ("0:00 Giriş" biçiminde). Önce isaret_ekle ile bölüm başlarına adlı işaret koy.',
    {}, async () => {
      const d = await kopru.gonder('durum');
      const metin = zamanDamgalari(d.isaretler || []);
      return { metin, bolum: metin.split('\n').length };
    });

  // ---------- podcast ----------
  arac('podcast_kamera', 'Podcast kamerası',
    'Çok kameralı podcast: her kişinin kamerası ayrı video izinde (V1, V2, V3…) ve mikrofonu aynı numaralı ses izinde (A1, A2…) olmalı. Kim konuşuyorsa onun kamerası açık kalır, diğerleri o aralıkta kapatılır (klipler silinmez). enAz: bir çekimin en kısa süresi.',
    { kameralar: z.number().int().min(2).max(6).default(2), enAz: z.number().min(0.5).max(10).default(2) },
    async (a) => {
      const d = await kopru.gonder('durum');
      const izler = [];
      for (let i = 0; i < a.kameralar; i++) izler.push({ video: i, klipler: izKlipleri(d, `A${i + 1}`) });
      kopru.bildir('Konuşanlar ayrılıyor…', 'adim');
      const parcalar = await konusanaGore(izler, { enAz: a.enAz, sure: d.sure });
      const r = await kopru.gonder('kameraSec', { izler: izler.map((x) => x.video), parcalar }, 120000);
      return { ...r, ozet: parcalar.slice(0, 12).map((p) => `${p.bas.toFixed(1)}-${p.son.toFixed(1)} V${p.video + 1}`) };
    }, { degistirir: true });

  // ---------- arka plan ve kılavuz ----------
  arac('arkaplan_ekle', 'Arka plan ekle',
    `Hareketli arka plan videosu üretip koyar: ${Object.entries(ARKAPLANLAR).map(([k, v]) => `${k} (${v.aciklama})`).join(', ')}. palet: ${Object.keys(PALETLER).join(', ')}. iz: 0 ise V1'den başlayarak ilk boş ize konur.`,
    { sablon: z.enum(Object.keys(ARKAPLANLAR)), zaman: sn, sure: z.number().min(1).max(120).default(6), palet: z.enum(Object.keys(PALETLER)).default('gece'), iz: z.number().int().min(0).default(0) },
    async (a) => {
      const d = await kopru.gonder('durum');
      if (!d.sekans) throw new Error('Açık sekans yok.');
      kopru.bildir(`Arka plan çiziliyor: ${a.sablon}`, 'adim');
      const g = await grafikUret(a.sablon, { palet: a.palet, sure: a.sure }, { W: d.genislik, H: d.yukseklik, fps: d.kareHizi });
      return { sablon: a.sablon, ...(await kopru.gonder('grafikEkle', { dosya: g.dosya, zaman: a.zaman, sure: g.sure, iz: a.iz }, 120000)) };
    }, { degistirir: true });

  arac('guvenli_alan', 'Güvenli alan',
    `Platform arayüzünün (yazılar, düğmeler) kapladığı yerleri gösteren kılavuzu en üst ize koyar: ${Object.keys(KILAVUZ_PLATFORM).join(', ')}. Dışa aktarmadan önce silinmeli.`,
    { platform: z.enum(Object.keys(KILAVUZ_PLATFORM)).default('tiktok'), zaman: sn.default(0), sure: z.number().min(1).max(600).optional() },
    async (a) => {
      const d = await kopru.gonder('durum');
      const sure = a.sure ?? Math.max(1, Math.min(600, d.sure - a.zaman));
      const g = await grafikUret('kilavuz', { platform: a.platform, sure: Math.min(sure, 60) }, { W: d.genislik, H: d.yukseklik, fps: 1 });
      return kopru.gonder('grafikEkle', { dosya: g.dosya, zaman: a.zaman, sure: g.sure, iz: Math.max(1, d.izler.filter((i) => /^V/.test(i.iz)).length) }, 60000);
    });

  // ---------- hız rampası, animasyon, karusel, takip ----------
  arac('hiz_rampasi', 'Hız rampası',
    'Aralıkta hızı eğriyle değiştirir (parçalara bölüp her parçaya ayrı hız verir). egri: yavasla-hizlan (normal→yavaş→normal), hizli-yavas-hizli (hızlı→normal→hızlı), yavasla, hizlan. en_yavas / en_hizli: yüzde.',
    { bas: sn, son: sn, egri: z.enum(['yavasla-hizlan', 'hizli-yavas-hizli', 'yavasla', 'hizlan']).default('yavasla-hizlan'), en_yavas: z.number().min(10).max(95).default(30), en_hizli: z.number().min(105).max(800).default(250), parca: z.number().int().min(3).max(16).default(8), iz: z.number().int().min(0).default(0) },
    async (a) => kopru.gonder('hizRampa', { bas: a.bas, son: a.son, egri: a.egri, enYavas: a.en_yavas, enHizli: a.en_hizli, parca: a.parca, iz: a.iz }), { degistirir: true });

  arac('anim_listesi', 'Animasyonlar', 'Yazı ve grafik klipleri için giriş/çıkış animasyonlarını listeler.', {}, async () => kopru.gonder('animListesi'));

  arac('anim', 'Animasyon',
    'Bir klibe (genelde V2 ve üstündeki yazı, grafik, logo) giriş ve/veya çıkış animasyonu verir; anahtar kareyle, sonradan düzenlenebilir. tur için anim_listesi. yon: giris, cikis, ikisi. egri: y yumuşak, d doğrusal, s sert.',
    { zaman: sn, tur: z.string(), yon: z.enum(['giris', 'cikis', 'ikisi']).default('giris'), sure: z.number().min(0.1).max(3).default(0.5), guc: z.number().min(0.2).max(3).default(1), egri: z.enum(['y', 'd', 's']).optional(), iz: z.number().int().min(0).default(1) },
    async (a) => kopru.gonder('anim', a), { degistirir: true });

  arac('karusel', '3D karusel',
    'Videodan kareler alıp dönen 3D karusel grafiği yapar ve koyar. zamanlar verilmezse sekanstan eşit aralıklı "adet" kare alınır. palet verilirse arkası dolu olur, "yok" ise şeffaf.',
    { zaman: sn, sure: z.number().min(2).max(20).default(5), adet: z.number().int().min(3).max(10).default(6), zamanlar: z.array(sn).optional(), palet: z.enum([...Object.keys(PALETLER), 'yok']).default('gece'), iz: z.number().int().min(1).default(1) },
    async (a) => {
      const d = await kopru.gonder('durum');
      const v = d.izler.filter((i) => /^V/.test(i.iz)).flatMap((i) => i.klipler).filter((c) => c.dosya && !/\.(mov|png|wav|mp3)$/i.test(c.dosya));
      if (!v.length) throw new Error('Sekansta görüntülü klip yok.');
      const zl = a.zamanlar?.length ? a.zamanlar : Array.from({ length: a.adet }, (_, i) => d.sure * (i + 0.5) / a.adet);
      kopru.bildir('Kareler alınıyor…', 'adim');
      const resimler = [];
      for (const t of zl) {
        const k = v.find((c) => t >= c.bas && t < c.son) || v[0];
        try { resimler.push(await kucukKare(k.dosya, Math.max(0, k.kaynakBas + (Math.min(Math.max(t, k.bas), k.son) - k.bas)))); } catch { /* geç */ }
      }
      if (resimler.length < 3) throw new Error('Karusel için en az 3 kare gerekli; görüntü alınamadı.');
      kopru.bildir('Karusel çiziliyor…', 'adim');
      const p = { resimler, sure: a.sure, oran: d.yukseklik / d.genislik };
      if (a.palet !== 'yok') p.palet = a.palet;
      const g = await grafikUret('karusel', p, { W: d.genislik, H: d.yukseklik, fps: d.kareHizi });
      return { kare: resimler.length, ...(await kopru.gonder('grafikEkle', { dosya: g.dosya, zaman: a.zaman, sure: g.sure, iz: a.iz }, 180000)) };
    }, { degistirir: true });

  arac('takip', 'Takip',
    'V1’deki görüntüde bir noktayı (x, y: 0-1) bas’tan son’a kadar takip eder ve hedef izdeki klibi (yazı, ok, grafik) o noktayla birlikte hareket ettirir. Hedef klibin konum anahtar kareleri yenilenir.',
    { x: z.number().min(0).max(1), y: z.number().min(0).max(1), bas: sn, son: sn, iz: z.number().int().min(1).default(1) },
    async (a) => {
      if (a.son <= a.bas) throw new Error('Aralık geçersiz.');
      const d = await kopru.gonder('durum');
      const k = izKlipleri(d, 'V1').find((c) => a.bas >= c.bas - 0.05 && a.bas < c.son);
      if (!k) throw new Error(`V1’de ${a.bas}. saniyede klip yok.`);
      const son = Math.min(a.son, k.son);
      kopru.bildir('Nokta takip ediliyor…', 'adim');
      const r = await noktaTakip(k.dosya, k.kaynakBas + (a.bas - k.bas), son - a.bas, a.bas, a.x, a.y, { oran: d.genislik / d.yukseklik });
      const [, x0, y0] = r.noktalar[0];
      const sonuc = await kopru.gonder('takipUygula', { iz: a.iz, bas: a.bas, noktalar: r.noktalar.map(([t, x, y]) => [t, x - x0, y - y0]) });
      return { ...sonuc, guven: r.guven, sure: Math.round((son - a.bas) * 100) / 100 };
    }, { degistirir: true });

  arac('stil_listesi', 'Stiller', 'Hazır kurgu stillerini listeler.', {}, async () =>
    fs.readdirSync(STIL).filter((f) => f.endsWith('.json')).map((f) => {
      const s = JSON.parse(fs.readFileSync(path.join(STIL, f), 'utf8'));
      return { ad: s.ad, baslik: s.baslik, aciklama: s.aciklama };
    }));

  arac('stil_getir', 'Stil tarifi', 'Bir stilin adım adım tarifini verir; adımları sırayla uygula.',
    { ad: z.string() }, async ({ ad }) => {
      const f = path.join(STIL, `${path.basename(ad)}.json`);
      if (!fs.existsSync(f)) throw new Error(`Stil yok: ${ad}`);
      return JSON.parse(fs.readFileSync(f, 'utf8'));
    });

  return ARACLAR;
}
