#!/usr/bin/env node
// Claude açık olmasa da panel düğmeleri çalışsın diye panelin başlattığı Cutloom servisi.
import { merkezKur } from './merkez.js';

const kayit = (m) => process.stderr.write(`[cutloom servis] ${m}\n`);
const m = merkezKur({ kayit });
try {
  await m.hazir;
  kayit('Hazır');
} catch (e) {
  if (e.code === 'EADDRINUSE') { kayit('Zaten çalışıyor.'); process.exit(0); }
  throw e;
}
