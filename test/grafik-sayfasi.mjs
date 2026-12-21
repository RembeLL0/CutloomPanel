// Tüm grafik şablonlarının birer karesini tek görselde toplar: node test/grafik-sayfasi.mjs cikti.png
import sharp from 'sharp';
import { svgCiz, SABLONLAR } from '../sunucu/sablonlar.js';
const W = 1080, H = 1920, olc = 0.25, w = W * olc, h = H * olc;
const ornek = { 'alt-bant': { metin: 'Ahmet Yılmaz', metin2: 'Kurgu ve renk' }, baslik: { metin: 'BÖLÜM 2', metin2: 'Kurgu nasıl yapılır' }, vurgu: { metin: 'yapay zeka' }, etiket: { metin: '₺199', x: 0.5, y: 0.3 }, ok: { metin: 'Buraya bak', x: 0.62, y: 0.5 }, daire: { x: 0.5, y: 0.45 }, abone: {}, anket: { metin: 'Hangisi daha iyi?', metin2: 'Premiere | DaVinci' }, sayac: { metin: '1000000', metin2: 'izlenme' }, ilerleme: {}, alinti: { metin: 'Kurgu, hikâyeyi ikinci kez yazmaktır.', metin2: 'Bir kurgucu' }, sosyal: { metin: '@cutloom' }, bolum: { metin: 'Kurulum', metin2: 'BÖLÜM 1' }, 'geri-sayim': {}, konum: { metin: 'İstanbul', metin2: 'Kadıköy' }, uyari: { metin: 'Bu kısım önemli' }, liste: { metin: 'Kes | Zoom | Altyazı', metin2: '3 adım' }, isaret: { metin: 'dogru' }, puan: { metin: '4.5', metin2: 'Kurgu' }, balon: { metin: 'Merhaba!', x: 0.4, y: 0.4 }, 'kayan-yazi': { metin: 'Cutloom ile konuşarak kurgu yapılır' } };
const adlar = Object.keys(SABLONLAR), parca = [];
for (const [i, ad] of adlar.entries()) {
  const s = SABLONLAR[ad], t = Math.min(s.sure * 0.55, 1.6);
  const png = await sharp({ create: { width: W, height: H, channels: 4, background: '#5b6b7d' } }).composite([{ input: Buffer.from(svgCiz(ad, ornek[ad], t, W, H)) }]).png().toBuffer().then((b) => sharp(b).resize(Math.round(w), Math.round(h)).png().toBuffer());
  parca.push({ input: png, left: (i % 6) * Math.round(w + 10), top: Math.floor(i / 6) * Math.round(h + 10) });
}
await sharp({ create: { width: 6 * Math.round(w + 10), height: Math.ceil(adlar.length / 6) * Math.round(h + 10), channels: 4, background: '#111' } }).composite(parca).png().toFile(process.argv[2]);
