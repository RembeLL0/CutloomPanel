// Cutloom renk filtreleri. Her filtrenin üç biçimi var:
//  - lumetri: Premiere'in Lumetri Renk efektine yazılan ayarlar (panel klibe uygular, sonradan elle değişir)
//  - lut:     aynı görünümün .cube dosyası (Lumetri > Yaratıcı > Görünüm'e elle de yüklenebilir)
//  - css:     demo sayfasındaki yaklaşık önizleme
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const sinir = (x) => Math.min(1, Math.max(0, x));
const parlaklik = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const doygunluk = ([r, g, b], k) => { const l = parlaklik(r, g, b); return [l + (r - l) * k, l + (g - l) * k, l + (b - l) * k]; };
const kontrast = ([r, g, b], k, orta = 0.5) => [orta + (r - orta) * k, orta + (g - orta) * k, orta + (b - orta) * k];
const egri = (x, k) => { const s = 1 / (1 + Math.exp(-k * (x - 0.5))); const a = 1 / (1 + Math.exp(k * 0.5)); return (s - a) / (1 - 2 * a); }; // S eğrisi
const solgun = ([r, g, b], siyah, beyaz = 1) => [siyah + r * (beyaz - siyah), siyah + g * (beyaz - siyah), siyah + b * (beyaz - siyah)];
const karis = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);

export const FILTRELER = {
  sinematik: {
    aciklama: 'Gölgeler camgöbeği, ten tonları turuncu; yumuşak kontrast',
    lumetri: { Contrast: 18, Highlights: -12, Shadows: 8, Saturation: 108, Temperature: 4, Vibrance: 12 },
    css: 'contrast(1.12) saturate(1.1) sepia(0.12) hue-rotate(-8deg)',
    lut([r, g, b]) {
      const l = parlaklik(r, g, b), golge = 1 - sinir(l * 1.8), isik = sinir((l - 0.45) * 1.8);
      let c = [egri(r, 5), egri(g, 5), egri(b, 5)];
      c = karis(c, [c[0] * 0.85, c[1] * 1.02, c[2] * 1.12], golge * 0.5);
      c = karis(c, [c[0] * 1.1, c[1] * 1.0, c[2] * 0.86], isik * 0.5);
      return doygunluk(c, 1.08);
    },
  },
  sicak: {
    aciklama: 'Sıcak, güneşli ton',
    lumetri: { Temperature: 22, Tint: 4, Saturation: 106, Vibrance: 8 },
    css: 'sepia(0.25) saturate(1.15) brightness(1.03)',
    lut: ([r, g, b]) => doygunluk([r * 1.08 + 0.02, g * 1.02 + 0.01, b * 0.88], 1.06),
  },
  soguk: {
    aciklama: 'Soğuk, mavimsi ton',
    lumetri: { Temperature: -24, Tint: -3, Saturation: 96 },
    css: 'saturate(0.95) hue-rotate(12deg) brightness(1.02) contrast(1.04)',
    lut: ([r, g, b]) => doygunluk([r * 0.9, g * 1.0 + 0.01, b * 1.1 + 0.03], 0.96),
  },
  canli: {
    aciklama: 'Renkler canlı, kontrast yüksek (vlog, ürün)',
    lumetri: { Contrast: 22, Saturation: 125, Vibrance: 25, Whites: 8, Blacks: -6 },
    css: 'saturate(1.35) contrast(1.15)',
    lut: ([r, g, b]) => doygunluk([egri(r, 6), egri(g, 6), egri(b, 6)], 1.28),
  },
  soluk: {
    aciklama: 'Soluk film: siyahlar griye çekilir, renk az',
    lumetri: { 'Faded Film': 35, Contrast: -12, Saturation: 82 },
    css: 'contrast(0.85) saturate(0.75) brightness(1.06)',
    lut: ([r, g, b]) => solgun(doygunluk([r, g, b], 0.78), 0.1, 0.95),
  },
  'siyah-beyaz': {
    aciklama: 'Kontrastlı siyah-beyaz',
    lumetri: { Saturation: 0, Contrast: 25, Whites: 6, Blacks: -8 },
    css: 'grayscale(1) contrast(1.2)',
    lut: ([r, g, b]) => { const l = egri(parlaklik(r, g, b), 6); return [l, l, l]; },
  },
  gece: {
    aciklama: 'Karanlık, mavi gece havası',
    lumetri: { Exposure: -0.6, Temperature: -30, Saturation: 80, Contrast: 10 },
    css: 'brightness(0.78) saturate(0.8) hue-rotate(15deg) contrast(1.08)',
    lut: ([r, g, b]) => doygunluk([r * 0.72, g * 0.8, b * 0.95 + 0.02], 0.8),
  },
  retro: {
    aciklama: 'Sarımsı, soluk eski fotoğraf',
    lumetri: { Temperature: 18, Tint: 8, 'Faded Film': 25, Saturation: 85, Contrast: -6 },
    css: 'sepia(0.45) contrast(0.92) saturate(0.9)',
    lut: ([r, g, b]) => solgun(doygunluk([r * 1.05 + 0.03, g * 1.0 + 0.02, b * 0.82], 0.8), 0.07, 0.96),
  },
  pastel: {
    aciklama: 'Açık, yumuşak pastel tonlar',
    lumetri: { Exposure: 0.3, Contrast: -18, Highlights: -10, Saturation: 90, Vibrance: 10 },
    css: 'brightness(1.1) contrast(0.85) saturate(0.9)',
    lut: ([r, g, b]) => solgun(doygunluk([r, g, b], 0.88), 0.06, 1),
  },
  dram: {
    aciklama: 'Sert, karanlık ve az renkli (dram, gerilim)',
    lumetri: { Contrast: 35, Exposure: -0.3, Saturation: 70, Shadows: -15, Blacks: -12 },
    css: 'contrast(1.3) saturate(0.7) brightness(0.9)',
    lut: ([r, g, b]) => doygunluk([egri(r, 8) * 0.95, egri(g, 8) * 0.95, egri(b, 8)], 0.7),
  },
};

// Lumetri özellik adları (Premiere İngilizce ve Türkçe)
export const LUMETRI_AD = {
  Temperature: ['Temperature', 'Sıcaklık'],
  Tint: ['Tint', 'Renk Tonu', 'Ton'],
  Exposure: ['Exposure', 'Pozlama'],
  Contrast: ['Contrast', 'Kontrast'],
  Highlights: ['Highlights', 'Vurgular'],
  Shadows: ['Shadows', 'Gölgeler'],
  Whites: ['Whites', 'Beyazlar'],
  Blacks: ['Blacks', 'Siyahlar'],
  Saturation: ['Saturation', 'Doygunluk'],
  Vibrance: ['Vibrance', 'Canlılık'],
  'Faded Film': ['Faded Film', 'Soluk Film'],
};

export function filtreListesi() {
  return Object.entries(FILTRELER).map(([ad, f]) => ({ ad, aciklama: f.aciklama, css: f.css }));
}

// .cube dosyası üretir (33³), yolunu döner
export function lutYaz(ad, guc = 1) {
  const f = FILTRELER[ad];
  if (!f) throw new Error(`Renk filtresi yok: ${ad}. Şunlar var: ${Object.keys(FILTRELER).join(', ')}`);
  const N = 33, satir = [`TITLE "Cutloom ${ad}"`, `LUT_3D_SIZE ${N}`, 'DOMAIN_MIN 0 0 0', 'DOMAIN_MAX 1 1 1'];
  for (let bi = 0; bi < N; bi++) for (let gi = 0; gi < N; gi++) for (let ri = 0; ri < N; ri++) {
    const g0 = [ri / (N - 1), gi / (N - 1), bi / (N - 1)];
    const c = karis(g0, f.lut(g0), guc).map(sinir);
    satir.push(c.map((x) => x.toFixed(6)).join(' '));
  }
  const klasor = path.join(os.homedir(), '.cutloom', 'lut');
  fs.mkdirSync(klasor, { recursive: true });
  const dosya = path.join(klasor, `cutloom-${ad}${guc !== 1 ? '-' + Math.round(guc * 100) : ''}.cube`);
  fs.writeFileSync(dosya, satir.join('\n') + '\n');
  return dosya;
}

// Lumetri ayarlarını güce göre ölçekler (0 = etkisiz, 1 = tam)
export function lumetriAyar(ad, guc = 1) {
  const f = FILTRELER[ad];
  if (!f) throw new Error(`Renk filtresi yok: ${ad}`);
  const out = {};
  for (const [k, v] of Object.entries(f.lumetri)) out[k] = k === 'Saturation' ? 100 + (v - 100) * guc : v * guc;
  return out;
}
