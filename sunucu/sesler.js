// Cutloom ses efektleri (SFX) ve ses analizleri. Sesler kayıt değil, ffmpeg ile matematikten üretilir.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import ffmpeg from 'ffmpeg-static';

const KLASOR = path.join(os.homedir(), '.cutloom', 'sesler');
const gurultu = '(random(0)*2-1)';

// ifade: aevalsrc formülü (t saniye), sure: sn, filtre: ek ffmpeg süzgeçleri, ofset: tepe noktası (geçiş anına hizalanır)
export const SFX = {
  whoosh:      { aciklama: 'Hava savrulması; hareketli geçişler için', sure: 0.7, ofset: 0.38, ifade: `${gurultu}*pow(sin(PI*t/0.7),3)`, filtre: 'highpass=f=300,lowpass=f=2400,volume=2.2' },
  'whoosh-kisa': { aciklama: 'Kısa, sert savrulma; whip için', sure: 0.35, ofset: 0.2, ifade: `${gurultu}*pow(sin(PI*t/0.35),2)`, filtre: 'highpass=f=600,lowpass=f=4200,volume=2' },
  impact:      { aciklama: 'Pes, tok vuruş (impact); sarsıntı ve vurgu için', sure: 1.3, ofset: 0, ifade: `0.95*sin(2*PI*(52*t+4*(1-exp(-25*t))))*exp(-3.5*t)+0.6*${gurultu}*exp(-30*t)`, filtre: 'lowpass=f=2600' },
  riser:       { aciklama: 'Yükselen gerilim (riser); geçişten önce gelir', sure: 2, ofset: 2, ifade: `(0.35*sin(2*PI*(140*t+220*t*t))+0.3*${gurultu})*pow(t/2,2.2)`, filtre: 'highpass=f=180' },
  pop:         { aciklama: 'Kısa “pop”; grafik, etiket, balon belirirken', sure: 0.15, ofset: 0, ifade: '0.85*sin(2*PI*(950*t-2600*t*t))*exp(-32*t)', filtre: '' },
  tik:         { aciklama: 'Fare tıkı; abone düğmesi, liste maddesi', sure: 0.05, ofset: 0, ifade: '0.8*sin(2*PI*2600*t)*exp(-220*t)', filtre: '' },
  ding:        { aciklama: 'Zil; doğru işareti, bildirim', sure: 1.5, ofset: 0, ifade: '0.45*sin(2*PI*1568*t)*exp(-3.2*t)+0.22*sin(2*PI*3136*t)*exp(-5*t)+0.1*sin(2*PI*4704*t)*exp(-8*t)', filtre: '' },
  glitch:      { aciklama: 'Dijital cızırtı; glitch geçişi için', sure: 0.4, ofset: 0.2, ifade: `0.5*sgn(sin(2*PI*(180+400*floor(mod(t*37,3)))*t))*lt(mod(t*23,1),0.6)+0.2*${gurultu}`, filtre: 'lowpass=f=5000,volume=0.8' },
  flas:        { aciklama: 'Flaş çakma sesi; flaş geçişi için', sure: 0.6, ofset: 0.05, ifade: `0.7*${gurultu}*exp(-40*t)+0.4*sin(2*PI*3800*t)*exp(-12*t)`, filtre: 'highpass=f=1500' },
  sus:         { aciklama: 'Ani sessizlik vurgusu öncesi kısa nefes (swell)', sure: 0.9, ofset: 0.9, ifade: `0.5*${gurultu}*pow(t/0.9,3)`, filtre: 'bandpass=f=900:width_type=o:w=2,volume=4' },
};

export function sfxListesi() {
  return Object.entries(SFX).map(([ad, s]) => ({ ad, aciklama: s.aciklama, sure: s.sure }));
}

// Geçiş türüne yakışan ses
export function gecisSesi(tur) {
  if (/glitch/.test(tur)) return 'glitch';
  if (/flas/.test(tur)) return 'flas';
  if (/whip|kayma/.test(tur)) return 'whoosh-kisa';
  if (/sarsinti|vurus|geri-tep|nabiz/.test(tur)) return 'impact';
  if (/isik|film|sekil/.test(tur)) return 'whoosh';
  return 'whoosh';
}

export function sfxUret(ad) {
  const s = SFX[ad];
  if (!s) throw new Error(`Ses efekti yok: ${ad}. Şunlar var: ${Object.keys(SFX).join(', ')}`);
  fs.mkdirSync(KLASOR, { recursive: true });
  const dosya = path.join(KLASOR, `cutloom-${ad}.wav`);
  if (!fs.existsSync(dosya)) {
    const sz = [`aevalsrc='${s.ifade}':s=48000:d=${s.sure}`, s.filtre, 'afade=t=out:st=' + Math.max(0, s.sure - 0.03) + ':d=0.03', 'alimiter=limit=0.9'].filter(Boolean).join(',');
    const r = spawnSync(ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', sz, '-ac', '2', '-ar', '48000', dosya], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error('ses üretilemedi: ' + r.stderr);
  }
  return { dosya, sure: s.sure, ofset: s.ofset };
}

function ffCalis(arg) {
  return new Promise((ok, red) => {
    const f = spawn(ffmpeg, arg, { stdio: ['ignore', 'pipe', 'pipe'] });
    const out = [], err = [];
    f.stdout.on('data', (d) => out.push(d));
    f.stderr.on('data', (d) => err.push(d));
    f.on('close', (c) => (c === 0 ? ok({ out: Buffer.concat(out), err: Buffer.concat(err).toString() }) : red(new Error(Buffer.concat(err).toString().slice(-300)))));
  });
}

// kaynak dosyanın bir aralığının ses yüksekliği (entegre LUFS)
export async function yukseklik(dosya, bas, son) {
  const r = await ffCalis(['-hide_banner', '-ss', String(bas), '-to', String(son), '-i', dosya, '-vn', '-af', 'ebur128=framelog=quiet', '-f', 'null', '-']);
  const m = [...r.err.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop();
  return m ? Number(m[1]) : null;
}

// müzikteki vuruşlar (enerji artışı tepe noktaları), kaynak saniyesi
export async function vuruslar(dosya, bas, son, { enAz = 0.25 } = {}) {
  const SR = 11025, P = 256;
  const r = await ffCalis(['-v', 'error', '-ss', String(bas), '-to', String(son), '-i', dosya, '-vn', '-ac', '1', '-ar', String(SR), '-af', 'highpass=f=40,lowpass=f=4000', '-f', 'f32le', '-']);
  const x = new Float32Array(r.out.buffer, r.out.byteOffset, Math.floor(r.out.length / 4));
  const e = [];
  for (let i = 0; i + P <= x.length; i += P) { let t = 0; for (let j = 0; j < P; j++) t += x[i + j] * x[i + j]; e.push(Math.log(1e-9 + t)); }
  const aki = e.map((v, i) => (i ? Math.max(0, v - e[i - 1]) : 0));
  const ort = (i, w) => { let t = 0, n = 0; for (let j = Math.max(0, i - w); j < Math.min(aki.length, i + w); j++) { t += aki[j]; n++; } return t / n; };
  const sonuc = [];
  const adim = P / SR, ara = Math.round(enAz / adim);
  for (let i = 1; i < aki.length - 1; i++) {
    if (aki[i] > aki[i - 1] && aki[i] >= aki[i + 1] && aki[i] > ort(i, 20) * 1.8 + 0.3) {
      const t = i * adim;
      if (sonuc.length && i - sonuc.at(-1).i < ara) { if (aki[i] > sonuc.at(-1).g) sonuc[sonuc.length - 1] = { i, t, g: aki[i] }; continue; }
      sonuc.push({ i, t, g: aki[i] });
    }
  }
  return sonuc.map((v) => Math.round((bas + v.t) * 1000) / 1000);
}

// kaynakta sahne (çekim) değişimleri, kaynak saniyesi
export async function sahneler(dosya, bas, son, esik = 0.35) {
  const r = await ffCalis(['-hide_banner', '-ss', String(bas), '-to', String(son), '-i', dosya, '-an', '-vf', `scale=320:-2,select='gt(scene,${esik})',showinfo`, '-f', 'null', '-']);
  return [...r.err.matchAll(/pts_time:([\d.]+)/g)].map((m) => Math.round((bas + Number(m[1])) * 1000) / 1000);
}
