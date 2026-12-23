// Tek dosya kurulum programını derler: dist/Cutloom-Kurulum.exe
// İçinde node.exe, servis, panel ve paketler hazır gelir; kurulan bilgisayarda internet ya da Node.js gerekmez.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KOK = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(KOK, 'dist'), STAJ = path.join(DIST, 'staj');
const surum = JSON.parse(fs.readFileSync(path.join(KOK, 'package.json'), 'utf8')).version;

fs.rmSync(STAJ, { recursive: true, force: true });
fs.mkdirSync(path.join(STAJ, 'kurulum'), { recursive: true });
for (const k of ['sunucu', 'stiller', 'panel']) fs.cpSync(path.join(KOK, k), path.join(STAJ, k), { recursive: true });
for (const f of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(KOK, f), path.join(STAJ, f));
fs.copyFileSync(path.join(KOK, 'kurulum', 'kur.mjs'), path.join(STAJ, 'kurulum', 'kur.mjs'));
fs.copyFileSync(process.execPath, path.join(STAJ, 'node.exe'));

console.log('Paketler hazırlanıyor...');
execSync('npm ci --omit=dev --no-audit --no-fund --loglevel=error', { cwd: STAJ, stdio: 'inherit' });

// Windows dışı ikili dosyaları at (kurulum küçülsün)
const ort = path.join(STAJ, 'node_modules', 'onnxruntime-node', 'bin');
if (fs.existsSync(ort)) for (const napi of fs.readdirSync(ort))
  for (const p of fs.readdirSync(path.join(ort, napi))) if (p !== 'win32') fs.rmSync(path.join(ort, napi, p), { recursive: true, force: true });

const makensis = [
  process.env.MAKENSIS,
  ...(() => { try { const c = path.join(os.homedir(), 'AppData/Local/electron-builder/Cache/nsis-3.0.4.1');
    return fs.readdirSync(c).map((d) => path.join(c, d, 'makensis.exe')); } catch { return []; } })(),
  'C:/Program Files (x86)/NSIS/makensis.exe',
].find((m) => m && fs.existsSync(m));
if (!makensis) throw new Error('makensis bulunamadı (NSIS kur ya da MAKENSIS ortam değişkenini ver).');

const cikti = path.join(DIST, 'Cutloom-Kurulum.exe');
console.log('Kurulum programı derleniyor...');
execFileSync(makensis, ['-V2', `-DSTAJ=${STAJ}`, `-DCIKTI=${cikti}`, `-DSURUM=${surum}`, path.join(KOK, 'kurulum', 'cutloom.nsi')], { stdio: 'inherit' });
console.log(`${cikti} (${(fs.statSync(cikti).size / 1048576).toFixed(0)} MB)`);
