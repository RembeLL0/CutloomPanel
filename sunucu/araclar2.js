// Sitedeki diğer özelliklerin karşılığı: seslendirme, ses karakteri, kapak/kare, bölümler, podcast kamera.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';
import sharp from 'sharp';
import { sesiOku } from './ses.js';
import { svgCiz } from './sablonlar.js';

const KOK = path.dirname(fileURLToPath(import.meta.url));
const ONBELLEK = path.join(os.homedir(), '.cutloom');
const kisa = (x) => crypto.createHash('sha1').update(x).digest('hex').slice(0, 12);

function ff(args) {
  return new Promise((coz, red) => {
    const p = spawn(ffmpeg, ['-y', '-v', 'error', ...args], { windowsHide: true });
    let e = '';
    p.stderr.on('data', (d) => (e += d));
    p.on('close', (k) => (k === 0 ? coz() : red(new Error('ffmpeg: ' + e.trim().split('\n').pop() + ' [' + args.join(' ') + ']'))));
  });
}

// ---------- seslendirme ----------
const PS = path.join(KOK, 'seslendir.ps1');
function ps(args) {
  const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PS, ...args], { encoding: 'utf8', windowsHide: true, timeout: 120000 });
  if (r.status !== 0) throw new Error('Seslendirme başarısız: ' + (r.stderr || r.stdout).trim().split('\n').slice(-2).join(' '));
  return r.stdout;
}
export function seslendirmeSesleri() {
  if (process.platform !== 'win32') return [];
  return ps(['-Liste']).split(/\r?\n/).filter(Boolean).map((l) => { const [ad, dil, cins] = l.split('|'); return { ad, dil, cins: cins === 'Female' ? 'kadın' : 'erkek' }; });
}
export async function seslendir(metin, { ses = '', hiz = 1 } = {}) {
  const d = path.join(ONBELLEK, 'seslendirme');
  fs.mkdirSync(d, { recursive: true });
  const yol = path.join(d, `ses-${kisa(metin + ses + hiz)}.wav`);
  if (fs.existsSync(yol)) return yol;
  const ham = yol.replace(/\.wav$/, '-ham.wav');
  ps(['-Metin', metin, '-Cikti', ham, '-Ses', ses, '-Hiz', String(hiz)]);
  await ff(['-i', ham, '-ar', '48000', '-ac', '2', yol]); // Premiere için 48 kHz stereo
  fs.rmSync(ham, { force: true });
  return yol;
}

// ---------- ses karakteri ----------
export const SES_KARAKTERI = {
  telefon: { aciklama: 'Telefon hattı', filtre: 'highpass=f=350,lowpass=f=3200,acrusher=bits=12:mix=0.25,volume=1.6' },
  telsiz: { aciklama: 'Telsiz / walkie-talkie', filtre: 'highpass=f=500,lowpass=f=2600,acrusher=bits=8:mix=0.45,acompressor=threshold=0.1:ratio=8,volume=1.8' },
  'su-alti': { aciklama: 'Su altı, boğuk', filtre: 'lowpass=f=450,aecho=0.8:0.7:60:0.45,volume=1.4' },
  megafon: { aciklama: 'Megafon / hoparlör', filtre: 'highpass=f=600,lowpass=f=4000,acrusher=bits=10:mix=0.35,aecho=0.6:0.5:25:0.3,volume=1.6' },
};
export async function sesKarakteri(dosya, bas, son, efekt) {
  const k = SES_KARAKTERI[efekt];
  if (!k) throw new Error(`Ses efekti yok: ${efekt}. Olanlar: ${Object.keys(SES_KARAKTERI).join(', ')}`);
  const d = path.join(ONBELLEK, 'ses-karakteri');
  fs.mkdirSync(d, { recursive: true });
  const yol = path.join(d, `${efekt}-${kisa(dosya + bas + son)}.wav`);
  if (!fs.existsSync(yol)) await ff(['-ss', String(bas), '-t', String(son - bas), '-i', dosya, '-vn', '-af', k.filtre + ',alimiter=limit=0.95', '-ar', '48000', '-ac', '2', yol]);
  return yol;
}

// ---------- kare ve kapak ----------
export function ciktiKlasoru() {
  const masa = path.join(os.homedir(), 'Desktop');
  const d = path.join(fs.existsSync(masa) ? masa : ONBELLEK, 'Cutloom');
  fs.mkdirSync(d, { recursive: true });
  return d;
}
export async function kaynaktanKare(dosya, t, cikti) {
  try { await ff(['-ss', String(Math.max(0, t)), '-i', dosya, '-frames:v', '1', cikti]); } catch (e) {
    throw new Error(`Bu anda görüntü alınamadı (${path.basename(dosya)}). Klip yalnız ses olabilir; görüntülü bir yere git.`);
  }
  return cikti;
}
export async function kapakYap(kare, { metin, metin2 = '', renk = '#f5a524', W = 1280, H = 720 }, cikti) {
  const svg = svgCiz('kapak', { metin, metin2, renk, sure: 1 }, 1, W, H);
  await sharp(kare).resize(W, H, { fit: 'cover' }).modulate({ brightness: 0.92, saturation: 1.15 })
    .composite([{ input: Buffer.from(svg) }]).png().toFile(cikti);
  return cikti;
}

// ---------- bölümler (YouTube zaman damgaları) ----------
export function zamanDamgalari(isaretler) {
  const z = (t) => { t = Math.floor(t); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
  const l = [...isaretler].sort((a, b) => a.zaman - b.zaman).filter((m) => m.ad);
  if (!l.length || l[0].zaman >= 1) l.unshift({ zaman: 0, ad: 'Giriş' });
  return l.map((m) => `${z(m.zaman)} ${m.ad}`).join('\n');
}

// ---------- podcast: kim konuşuyorsa onun kamerası ----------
// izler: [{ video: 0, klipler: [{bas, son, kaynakBas, dosya}] }]  →  [{bas, son, video}]
export async function konusanaGore(izler, { pencere = 0.25, enAz = 1.5, sure }) {
  const n = Math.ceil(sure / pencere), enerji = izler.map(() => new Float32Array(n));
  for (const [i, iz] of izler.entries()) {
    for (const k of iz.klipler) {
      const ses = await sesiOku(k.dosya), sr = 16000;
      for (let w = Math.floor(k.bas / pencere); w < Math.min(n, Math.ceil(k.son / pencere)); w++) {
        const a = Math.floor((k.kaynakBas + w * pencere - k.bas) * sr), b = a + Math.floor(pencere * sr);
        let t = 0, c = 0;
        for (let j = Math.max(0, a); j < Math.min(ses.length, b); j++) { t += ses[j] * ses[j]; c++; }
        enerji[i][w] = c ? Math.sqrt(t / c) : 0;
      }
    }
  }
  // her pencerede en yüksek ses; sessizlikte önceki kamera kalır
  let simdi = 0;
  const secim = new Array(n);
  for (let w = 0; w < n; w++) {
    let en = -1, ei = simdi;
    for (let i = 0; i < izler.length; i++) if (enerji[i][w] > en) { en = enerji[i][w]; ei = i; }
    if (en > 0.02) simdi = ei;
    secim[w] = simdi;
  }
  // kısa çekimleri birleştir
  const parca = [];
  for (let w = 0; w < n; w++) {
    const t = w * pencere;
    if (parca.length && parca.at(-1).i === secim[w]) parca.at(-1).son = Math.min(sure, t + pencere);
    else parca.push({ i: secim[w], bas: t, son: Math.min(sure, t + pencere) });
  }
  let degisti = true;
  while (degisti && parca.length > 1) {
    degisti = false;
    for (let j = 0; j < parca.length; j++) {
      if (parca[j].son - parca[j].bas >= enAz) continue;
      const hedef = j > 0 ? j - 1 : j + 1;
      parca[hedef].bas = Math.min(parca[hedef].bas, parca[j].bas); parca[hedef].son = Math.max(parca[hedef].son, parca[j].son);
      parca.splice(j, 1); degisti = true; break;
    }
    for (let j = parca.length - 1; j > 0; j--) if (parca[j].i === parca[j - 1].i) { parca[j - 1].son = parca[j].son; parca.splice(j, 1); }
  }
  return parca.map((p) => ({ bas: Math.round(p.bas * 1000) / 1000, son: Math.round(p.son * 1000) / 1000, video: izler[p.i].video }));
}

// WAV dosyasının süresi (başlıktan)
export function wavSure(dosya) {
  const b = fs.readFileSync(dosya);
  let i = 12, hiz = 0;
  while (i + 8 <= b.length) {
    const id = b.toString('ascii', i, i + 4), boy = b.readUInt32LE(i + 4);
    if (id === 'fmt ') hiz = b.readUInt32LE(i + 16); // byte/sn
    if (id === 'data') return hiz ? Math.min(boy, b.length - i - 8) / hiz : 0;
    i += 8 + boy + (boy % 2);
  }
  return 0;
}
