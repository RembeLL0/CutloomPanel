// Ses analizi: sessizlik bulma (ffmpeg) ve konuşmayı kelime kelime yazıya dökme (Whisper, yerel).
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ffmpeg from 'ffmpeg-static';

export const ONBELLEK = path.join(os.homedir(), '.cutloom');
fs.mkdirSync(ONBELLEK, { recursive: true });

function calistir(args, ikili = false) {
  return new Promise((coz, red) => {
    const p = spawn(ffmpeg, args, { windowsHide: true });
    const out = [], err = [];
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => err.push(d));
    p.on('error', red);
    p.on('close', (c) => {
      const e = Buffer.concat(err).toString();
      if (c !== 0 && !ikili) return red(new Error(e.split('\n').slice(-3).join(' ').trim() || 'ffmpeg hatası'));
      coz({ out: Buffer.concat(out), err: e });
    });
  });
}

function anahtar(dosya, ek) {
  const s = fs.statSync(dosya);
  return createHash('sha1').update(`${path.resolve(dosya)}|${s.size}|${s.mtimeMs}|${ek}`).digest('hex').slice(0, 16);
}

function dosyaVarMi(dosya) {
  if (!dosya || !fs.existsSync(dosya)) throw new Error(`Medya dosyası bulunamadı: ${dosya || '(boş)'}`);
}

// Kaynak dosyadaki sessiz aralıklar (kaynak zamanında, saniye)
export async function sessizlikler(dosya, { esikDb = -35, minSure = 0.4 } = {}) {
  dosyaVarMi(dosya);
  const { err } = await calistir(['-hide_banner', '-nostats', '-i', dosya, '-vn', '-af', `silencedetect=noise=${esikDb}dB:d=${minSure}`, '-f', 'null', '-']);
  const l = [];
  let bas = null;
  for (const satir of err.split('\n')) {
    const a = satir.match(/silence_start:\s*(-?[\d.]+)/);
    const b = satir.match(/silence_end:\s*([\d.]+)/);
    if (a) bas = Math.max(0, Number(a[1]));
    if (b && bas !== null) { l.push({ bas, son: Number(b[1]) }); bas = null; }
  }
  if (bas !== null) l.push({ bas, son: Infinity });
  return l;
}

export async function sesiOku(dosya) {
  dosyaVarMi(dosya);
  const { out } = await calistir(['-v', 'error', '-i', dosya, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-']);
  return new Float32Array(out.buffer, out.byteOffset, Math.floor(out.length / 4));
}

const MODEL = process.env.CUTLOOM_WHISPER || 'onnx-community/whisper-small_timestamped';
let asr = null;

async function model() {
  if (asr) return asr;
  const { pipeline, env } = await import('@huggingface/transformers');
  env.cacheDir = path.join(ONBELLEK, 'modeller');
  asr = await pipeline('automatic-speech-recognition', MODEL, { dtype: 'q8' });
  return asr;
}

// Tüm dosyanın kelime listesi (kaynak zamanında). Sonuç diske önbelleklenir.
export async function yaziyaDok(dosya, { dil = 'turkish' } = {}) {
  dosyaVarMi(dosya);
  const yol = path.join(ONBELLEK, `yazi2-${anahtar(dosya, MODEL + dil)}.json`);
  if (fs.existsSync(yol)) return JSON.parse(fs.readFileSync(yol, 'utf8'));
  const ses = await sesiOku(dosya);
  if (!ses.length) return { kelimeler: [], sure: 0 };
  const p = await model();
  const o = await p(ses, { language: dil, task: 'transcribe', chunk_length_s: 30, stride_length_s: 5, return_timestamps: 'word' });
  // Kelime parçaları Türkçe harfleri (Ş, ğ…) bazen ikiye böler; tam metin doğru çözülür.
  // Kelime sayısı tutuyorsa yazımı tam metinden al, tutmuyorsa bozuk karakterleri temizle.
  const parcalar = (o.chunks || []).filter((c) => c.text.trim() && c.timestamp[0] !== null);
  const dogru = String(o.text || '').trim().split(/\s+/).filter(Boolean);
  const ayni = dogru.length === parcalar.length;
  const temizle = (t) => t.replace(/[\ufffd\ud800-\udfff]/g, '').trim();
  const kelimeler = parcalar
    .map((c, i) => ({ k: ayni ? dogru[i] : temizle(c.text), bas: c.timestamp[0], son: c.timestamp[1] ?? c.timestamp[0] }))
    .filter((w) => w.k);
  const sonuc = { kelimeler, sure: ses.length / 16000 };
  fs.writeFileSync(yol, JSON.stringify(sonuc));
  return sonuc;
}

export function srtYaz(satirlar, ad = 'altyazi') {
  const z = (t) => {
    const ms = Math.max(0, Math.round(t * 1000));
    const p = (n, l = 2) => String(n).padStart(l, '0');
    return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
  };
  const metin = satirlar.map((s, i) => `${i + 1}\n${z(s.bas)} --> ${z(s.son)}\n${s.metin}\n`).join('\n');
  const klasor = path.join(ONBELLEK, 'altyazilar');
  fs.mkdirSync(klasor, { recursive: true });
  const yol = path.join(klasor, `${ad}-${Date.now()}.srt`);
  fs.writeFileSync(yol, '\ufeff' + metin, 'utf8');
  return yol;
}

// Kısa sesli komutu metne çevirir (asistan mikrofonu)
export async function metneDok(dosya, { dil = 'turkish' } = {}) {
  const ses = await sesiOku(dosya);
  if (ses.length < 1600) return '';
  const p = await model();
  const o = await p(ses, { language: dil, task: 'transcribe', chunk_length_s: 30 });
  return String(o.text || '').replace(/[\ufffd]/g, '').trim();
}
