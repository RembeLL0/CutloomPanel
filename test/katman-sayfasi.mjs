// Katman geçişlerinin birkaç anını tek görselde toplar: node test/katman-sayfasi.mjs cikti.png
import sharp from 'sharp';
import { svgCiz, KATMAN_GECISLERI } from '../sunucu/sablonlar.js';
const W = 1080, H = 1920, w = 160, h = 284, anlar = [0.2, 0.4, 0.5, 0.65, 0.85], d = 0.8;
const adlar = Object.keys(KATMAN_GECISLERI), parca = [];
for (const [i, ad] of adlar.entries()) for (const [j, u] of anlar.entries()) {
  const alt = await sharp({ create: { width: W, height: H, channels: 4, background: j < 3 ? '#4a6b8a' : '#7d5a4a' } }).composite([{ input: Buffer.from(svgCiz(ad, { sure: d }, u * d, W, H)) }]).png().toBuffer();
  parca.push({ input: await sharp(alt).resize(w, h).png().toBuffer(), left: j * (w + 6), top: i * (h + 6) });
}
await sharp({ create: { width: anlar.length * (w + 6), height: adlar.length * (h + 6), channels: 4, background: '#111' } }).composite(parca).png().toFile(process.argv[2]);
