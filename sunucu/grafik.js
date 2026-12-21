// Grafik şablonlarını şeffaf arka planlı videoya döker (ProRes 4444, Premiere alfa kanalıyla okur).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import ffmpeg from 'ffmpeg-static';
import sharp from 'sharp';
import { SABLONLAR, KATMAN_GECISLERI, svgCiz } from './sablonlar.js';

const KLASOR = path.join(os.homedir(), '.cutloom', 'grafikler');

export function katmanGecisListesi() {
  return Object.entries(KATMAN_GECISLERI).map(([ad, s]) => ({ ad, kategori: s.kategori, aciklama: s.aciklama }));
}

export function grafikListesi() {
  return Object.entries(SABLONLAR).filter(([, s]) => !s.gizli && !s.grup).map(([ad, s]) => ({ ad, aciklama: s.aciklama, alanlar: s.alanlar, varsayilanSure: s.sure }));
}

// p: { metin, metin2, renk, x, y, boyut, sure }  →  { dosya, sure }
export async function grafikUret(ad, p, { W, H, fps }) {
  const sab = SABLONLAR[ad] || KATMAN_GECISLERI[ad];
  if (!sab) throw new Error(`Grafik şablonu yok: ${ad}. Şunlar var: ${Object.keys(SABLONLAR).join(', ')}`);
  const sure = Number(p.sure) || sab.sure || 0.8;
  const kareSay = Math.max(1, Math.round(sure * fps));
  fs.mkdirSync(KLASOR, { recursive: true });
  const ozet = crypto.createHash('sha1').update(JSON.stringify([ad, p, W, H, fps])).digest('hex').slice(0, 10);
  const dosya = path.join(KLASOR, `${ad}-${ozet}.mov`);
  if (fs.existsSync(dosya)) return { dosya, sure: kareSay / fps };

  const gecici = dosya + '.yaziliyor.mov';
  const f = spawn(ffmpeg, ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-',
    '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le', '-alpha_bits', '8', gecici], { stdio: ['pipe', 'ignore', 'pipe'] });
  let hata = '';
  f.stderr.on('data', (d) => (hata += d));
  const bitti = new Promise((ok, red) => f.on('close', (c) => (c === 0 ? ok() : red(new Error('ffmpeg: ' + hata.slice(-400))))));
  f.stdin.on('error', () => {});

  // kareleri sırayla üret, 4'erli paralel çiz
  for (let i = 0; i < kareSay; i += 4) {
    const parti = [];
    for (let j = i; j < Math.min(kareSay, i + 4); j++) parti.push(sharp(Buffer.from(svgCiz(ad, p, j / fps, W, H))).ensureAlpha().raw().toBuffer());
    for (const b of await Promise.all(parti)) if (!f.stdin.write(b)) await new Promise((r) => f.stdin.once('drain', r));
  }
  f.stdin.end();
  await bitti;
  fs.renameSync(gecici, dosya);
  return { dosya, sure: kareSay / fps };
}

// tek kare PNG (önizleme / kontrol için)
export async function grafikKare(ad, p, t, W, H) {
  return sharp(Buffer.from(svgCiz(ad, p, t, W, H))).png().toBuffer();
}
