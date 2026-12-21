#!/usr/bin/env node
// Cutloom: Claude'u Premiere Pro'ya bağlayan MCP sunucusu.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { kopruKur } from './kopru.js';
import { srtYaz } from './ses.js';
import { sekansSessizlikleri, sekansYazisi, satirlaraBol } from './sekans.js';
import { grafikListesi, grafikUret } from './grafik.js';
import { filtreListesi, lumetriAyar, lutYaz, LUMETRI_AD } from './renk.js';

const GECIS_ADLARI = ['zoom', 'zoom-disi', 'whip', 'whip-dikey', 'kayma', 'kayma-dikey', 'spin', 'spin-zoom', 'yuvarlan', 'sarsinti', 'vurus', 'ziplama', 'elastik', 'glitch', 'karart', 'bulanik'];

const KOK = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const STIL = path.join(KOK, 'stiller');
const kayit = (m) => process.stderr.write(`[cutloom] ${m}\n`);
const kopru = kopruKur({ kayit });

const TALIMAT = `Cutloom, Premiere Pro'daki açık sekansı düzenler. Kullanıcı Türkçe konuşur; ona Türkçe ve kısa yanıt ver.
Çalışma sırası:
1. premiere_durum ile sekansı, izleri ve klipleri gör. Tüm zamanlar sekans saniyesidir.
2. Düzenlemeden önce yedek otomatik alınır; kullanıcı beğenmezse yedege_don.
3. Önce silme işleri (sessizlikleri_bul + araliklari_sil, yaziya_dok ile eee/tekrar temizliği), SONRA zoom, geçiş, işaret ve altyazı. Silme sonrası zamanlar kayar: yaziya_dok ve premiere_durum'u yeniden çağır (yazı önbellekte, hızlıdır).
4. Kullanıcı bir stil söylerse stil_getir ile tarifini al ve adımlarını uygula.
5. Kesimler bittikten sonra süsleme: geçiş (gecis_listesi), grafik (grafik_listesi: alt bant, başlık, vurgu kelimesi, ok, anket…), renk (renk_listesi). Abartma: kullanıcı istemedikçe birkaç saniyede bir değil, anlamlı yerlerde kullan.
6. İş bitince ne yaptığını tek kısa paragrafta söyle. Her şey Premiere'de normal klip ve anahtar kare olarak durur; kullanıcı elle düzeltebilir.`;

const server = new McpServer({ name: 'cutloom', version: '0.1.0' }, { instructions: TALIMAT });

const yaz = (v) => ({ content: [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v, null, 1) }] });
const hata = (e) => ({ content: [{ type: 'text', text: `Hata: ${e.message}` }], isError: true });

// sekans başına bir kez, ilk değişiklikten önce yedek
const yedekler = new Map();
async function yedekle() {
  const d = await kopru.gonder('durum');
  if (!d.sekans || yedekler.has(d.sekans)) return null;
  const y = await kopru.gonder('yedekAl', { not: 'Claude öncesi' });
  yedekler.set(d.sekans, y.yedek);
  kopru.bildir(`Yedek alındı: ${y.yedek}`, 'yedek');
  return y.yedek;
}

function arac(ad, baslik, aciklama, sema, is, { degistirir = false } = {}) {
  server.registerTool(ad, { title: baslik, description: aciklama, inputSchema: sema }, async (arg) => {
    try {
      const yedek = degistirir ? await yedekle() : null;
      kopru.bildir(baslik, 'adim');
      const sonuc = await is(arg);
      return yaz(yedek ? { yedek, ...sonuc } : sonuc);
    } catch (e) {
      kopru.bildir(`${baslik}: ${e.message}`, 'hata');
      return hata(e);
    }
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
    iz: z.number().int().min(0).default(0),
  },
  (a) => kopru.gonder('zoom', { ...a, geriDon: a.geri_don }), { degistirir: true });

arac('gecis', 'Geçiş',
  `Kesim noktasına geçiş ekler. Kendi geçişlerimiz (anahtar kareyle, sonradan düzenlenebilir): ${GECIS_ADLARI.join(', ')}. ` +
  'Hareketli geçişlerde gerçek hareket bulanıklığı için Dönüştür (Transform) efekti kullanılır (bulaniklik: "hareket"); "gauss" Gauss bulanıklığı, "yok" bulanıklıksız. ' +
  'Ayrıca Premiere hazır geçişleri: "cross dissolve", "dip to black", "dip to white", "film dissolve", "push", "flas" ya da gecis_listesi’ndeki bir ad. Zamanda kesim yoksa önce keser.',
  {
    zaman: sn,
    tur: z.string().default('zoom'),
    sure: z.number().min(0.05).max(5).default(0.4),
    yon: z.enum(['sol', 'sag', 'yukari', 'asagi']).default('sag'),
    guc: z.number().min(0.2).max(3).default(1),
    bulaniklik: z.enum(['hareket', 'gauss', 'yok']).default('hareket'),
    iz: z.number().int().min(0).default(0),
  },
  (a) => kopru.gonder('gecis', a), { degistirir: true });

arac('gecis_listesi', 'Geçiş listesi', 'Kendi geçişlerimizi (açıklamalarıyla) ve bu Premiere’deki hazır geçiş adlarını listeler.',
  {}, () => kopru.gonder('gecisListesi'));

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
  'Altyazı izi oluşturur. satirlar verilmezse konuşmayı yazıya döküp kendisi satırlara böler. Biçim Premiere’in altyazı stilleriyle sonradan değiştirilebilir.',
  {
    satirlar: z.array(z.object({ bas: sn, son: sn, metin: z.string() })).optional(),
    en_cok_kelime: z.number().int().min(1).max(12).default(4),
    iz: z.string().optional(),
  },
  async (a) => {
    let satirlar = a.satirlar;
    if (!satirlar?.length) {
      const y = await sekansYazisi(await kopru.gonder('durum'), { iz: a.iz });
      satirlar = satirlaraBol(y.kelimeler, { enCokKelime: a.en_cok_kelime });
    }
    if (!satirlar.length) throw new Error('Altyazı için konuşma bulunamadı.');
    await yedekle();
    const srt = srtYaz(satirlar);
    const r = await kopru.gonder('altyaziEkle', { srt });
    return { ...r, satir: satirlar.length, dosya: srt };
  });

arac('oynatma_kafasi', 'Oynatma kafasını taşı', 'Premiere’de oynatma kafasını verilen saniyeye götürür (kullanıcıya bir yeri göstermek için).',
  { zaman: sn }, (a) => kopru.gonder('oynatmaKafasi', a));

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

await server.connect(new StdioServerTransport());
kayit('Claude bağlantısı hazır; panel bekleniyor.');
