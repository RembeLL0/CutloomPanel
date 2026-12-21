// Premiere olmadan paneli görmek için canlı demo.
// Gerçek sunucu + gerçek panel + gerçek komut dosyası; Premiere yerine sahte ortam, Claude yerine senaryo.
// Kullanım: node demo/demo.mjs [konuşmalı-video]  → http://127.0.0.1:8770
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { sahteOrtam } from '../test/sahte-premiere.mjs';
import { FILTRELER } from '../sunucu/renk.js';

const KOK = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const WEB = 8770, KOPRU = '47197';
const kaynak = process.argv[2] || 'C:/AI/denemeler/test/konusma.mp4';
// --duz: video olduğu gibi kullanılır (sesi yoksa sessiz ses eklenir); ilk N saniye: --sure=N
const duz = process.argv.includes('--duz');
const enCok = Number((process.argv.find((a) => a.startsWith('--sure=')) || '').slice(7)) || 0;

// demo videosu: konuşma + 1.5 sn duraklama + aynı konuşma (ikinci çekim)
const medya = path.join(os.tmpdir(), duz ? `cutloom-demo-${path.basename(kaynak, path.extname(kaynak)).replace(/\W+/g, '_')}-${enCok}.mp4` : 'cutloom-demo.mp4');
if (!fs.existsSync(medya)) {
  const sesVar = /Audio:/.test(spawnSync(ffmpeg, ['-i', kaynak], { encoding: 'utf8' }).stderr);
  const r = duz
    ? spawnSync(ffmpeg, ['-y', '-v', 'error', '-i', kaynak, ...(sesVar ? [] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']), ...(enCok ? ['-t', String(enCok)] : []),
      '-map', '0:v', '-map', sesVar ? '0:a' : '1:a', '-vf', 'fps=24', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', medya])
    : spawnSync(ffmpeg, ['-y', '-v', 'error', '-i', kaynak, '-filter_complex',
      '[0:v]tpad=stop_mode=clone:stop_duration=1.5,fps=24[v0];[0:a]aresample=48000,apad=pad_dur=1.5[a0];[0:v]fps=24[v1];[0:a]aresample=48000[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]',
      '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac', '-movflags', '+faststart', medya]);
  if (r.status !== 0) throw new Error(String(r.stderr));
}
const bilgi = spawnSync(ffmpeg, ['-i', medya], { encoding: 'utf8' }).stderr;
const [W, H] = bilgi.match(/, (\d{2,5})x(\d{2,5})/).slice(1).map(Number);
const sure = bilgi.match(/Duration: (\d+):(\d+):([\d.]+)/).slice(1).reduce((t, x) => t * 60 + Number(x), 0);
const yeniOrtam = () => sahteOrtam({ dosya: medya, sure: Math.floor(sure * 24) / 24, fps: 24, W, H });
let P = yeniOrtam();

const sohbet = [];
const grafikler = new Map(); // dosya adı → { sablon, p } (sayfa grafiği canlı çizer)
const renkler = [];
let calisiyor = false;

// ---- sekansın anlık görüntüsü (sayfa çizer) ----
function goruntu() {
  const s = P.proje.aktif;
  const anah = (k, p) => ({ deger: p.deger, anahtarlar: [...p.anahtarlar].map(([t, v]) => [k.start.seconds + t - k.inPoint.seconds, v]) });
  const bil = (k, m) => k.bilesen.find((c) => c.matchName === m);
  const klip = (k, video) => {
    if (!video) return { ad: k.name, bas: k.start.seconds, son: k.end.seconds };
    const m = bil(k, 'AE.ADBE Motion'), tr = bil(k, 'AE.ADBE Geometry2'), gb = bil(k, 'AE.ADBE Gaussian Blur 2'), op = bil(k, 'AE.ADBE Opacity');
    return {
      ad: k.name, bas: k.start.seconds, son: k.end.seconds, kaynakBas: k.inPoint.seconds, gecisler: k.gecisler,
      olcek: anah(k, m.properties[1]), konum: anah(k, m.properties[0]), aci: anah(k, m.properties[4]), opak: anah(k, op.properties[0]),
      tr: tr ? { olcek: anah(k, tr.properties[3]), konum: anah(k, tr.properties[1]), aci: anah(k, tr.properties[7]) } : null,
      bulanik: gb ? anah(k, gb.properties[0]) : null,
    };
  };
  const grafik = (k) => ({ bas: k.start.seconds, son: k.end.seconds, ...(grafikler.get(path.basename(k.dosya || '')) || {}) });
  const altyazi = [];
  for (const a of s.altyazilar) {
    const oge = P.proje.kok.find((o) => o.name === a.oge);
    if (!oge) continue;
    const metin = fs.readFileSync(oge.yol, 'utf8').replace(/^\ufeff/, '');
    const z = (x) => { const [h, m, r] = x.split(':'); return h * 3600 + m * 60 + Number(r.replace(',', '.')); };
    for (const b of metin.trim().split(/\r?\n\r?\n/)) {
      const l = b.split(/\r?\n/), m = l[1]?.match(/(\S+) --> (\S+)/);
      if (m) altyazi.push({ bas: z(m[1]) + a.bas, son: z(m[2]) + a.bas, metin: l.slice(2).join(' ') });
    }
  }
  return {
    sekans: s.name, W, H, sure: s.end.seconds, calisiyor, sohbet,
    v1: s.v[0].ogeler.map((k) => klip(k, true)), a1: s.a[0].ogeler.map((k) => klip(k)),
    ust: s.v.slice(1).map((iz) => iz.ogeler.map(grafik)), renkler,
    altyazi, isaretler: s.isaretListe.map((m) => ({ zaman: m.start.seconds, ad: m.name })),
    sekanslar: P.proje.sekanslar.map((q) => q.name),
  };
}

// ---- web sunucusu ----
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mp4': 'video/mp4' };
const SIM = `<script>window.CUTLOOM_PORT=${KOPRU};window.__adobe_cep__={evalScript:function(k,cb){fetch('/eval',{method:'POST',body:k}).then(function(r){return r.text()}).then(cb||function(){})}};</script>`;

function dosyaGonder(res, req, yol) {
  const st = fs.statSync(yol), tur = TUR[path.extname(yol)] || 'application/octet-stream';
  const aralik = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (aralik) {
    const a = Number(aralik[1] || 0), b = aralik[2] ? Number(aralik[2]) : st.size - 1;
    res.writeHead(206, { 'Content-Type': tur, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1 });
    return fs.createReadStream(yol, { start: a, end: b }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': tur, 'Content-Length': st.size, 'Accept-Ranges': 'bytes' });
  fs.createReadStream(yol).pipe(res);
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'POST' && u.pathname === '/eval') {
    let k = '';
    req.on('data', (d) => (k += d));
    req.on('end', () => { let r; try { r = String(P.kod(k)); } catch (e) { r = JSON.stringify({ ok: false, hata: e.message }); } res.end(r); });
    return;
  }
  // dışarıdan yapılan kurguyu (ör. asistan, panel) önizlemeye bildirmek için: { grafik: {dosya, sablon, p} }, { sonGrafik: {sablon, p} }, { renk: 'sinematik' }, { kafa: sn }
  if (req.method === 'POST' && u.pathname === '/not') {
    let k = '';
    req.on('data', (d) => (k += d));
    req.on('end', () => {
      try {
        const n = JSON.parse(k);
        if (n.grafik) grafikler.set(path.basename(n.grafik.dosya), { sablon: n.grafik.sablon, p: n.grafik.p });
        if (n.renk && FILTRELER[n.renk]) { renkler.length = 0; renkler.push({ bas: 0, son: 1e9, css: FILTRELER[n.renk].css }); }
        if (typeof n.kafa === 'number') P.proje.aktif.oynatma = n.kafa;
        if (n.sonGrafik) { // panelden eklenen, henüz önizleme bilgisi olmayan son grafik
          const yeni = P.proje.aktif.v.slice(1).flatMap((iz) => iz.ogeler).filter((k) => k.dosya && !grafikler.has(path.basename(k.dosya)));
          if (yeni.length) grafikler.set(path.basename(yeni.at(-1).dosya), n.sonGrafik);
        }
      } catch { /* yok say */ }
      res.end('ok');
    });
    return;
  }
  if (req.method === 'POST' && u.pathname === '/baslat') { if (!calisiyor) senaryo().catch((e) => sohbet.push({ kim: 'hata', metin: e.message })); return res.end('ok'); }
  if (u.pathname === '/durum') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(goruntu())); }
  if (u.pathname === '/medya') return dosyaGonder(res, req, medya);
  if (u.pathname === '/sablonlar.js') return dosyaGonder(res, req, path.join(KOK, 'sunucu/sablonlar.js'));
  if (u.pathname === '/panel/index.html') {
    const h = fs.readFileSync(path.join(KOK, 'panel/index.html'), 'utf8').replace('<script src="panel.js">', SIM + '<script src="panel.js">');
    res.writeHead(200, { 'Content-Type': TUR['.html'] }); return res.end(h);
  }
  const yol = u.pathname === '/' ? path.join(KOK, 'demo/index.html')
    : u.pathname.startsWith('/panel/') ? path.join(KOK, 'panel', path.normalize(u.pathname.slice(7)).replace(/^(\.\.[\\/])+/, '')) : null;
  if (!yol || !fs.existsSync(yol) || fs.statSync(yol).isDirectory()) { res.writeHead(404); return res.end(); }
  dosyaGonder(res, req, yol);
}).listen(WEB, '127.0.0.1', () => console.log(`Demo hazır: http://127.0.0.1:${WEB}`));

// ---- Claude yerine senaryo: gerçek MCP sunucusunu gerçek araçlarla kullanır ----
const istemci = new Client({ name: 'demo', version: '1' });
await istemci.connect(new StdioClientTransport({
  command: process.execPath, args: [path.join(KOK, 'sunucu/index.js')],
  env: { ...process.env, CUTLOOM_PORT: KOPRU, CUTLOOM_DEMO_ORIGIN: `http://127.0.0.1:${WEB}` }, stderr: 'pipe',
}));
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const arac = async (ad, arg = {}) => {
  sohbet.push({ kim: 'arac', metin: `${ad}(${Object.keys(arg).length ? JSON.stringify(arg).slice(0, 90) : ''})` });
  const r = await istemci.callTool({ name: ad, arguments: arg });
  const t = r.content[0].text;
  if (r.isError) throw new Error(t);
  await bekle(900);
  try { return JSON.parse(t); } catch { return t; }
};
const claude = async (metin) => { sohbet.push({ kim: 'claude', metin }); await bekle(1200); };

async function senaryo() {
  calisiyor = true;
  sohbet.length = 0;
  P = yeniOrtam(); // her başlatmada kurgulanmamış sekansla başla
  grafikler.clear(); renkler.length = 0;
  await bekle(600);
  sohbet.push({ kim: 'sen', metin: 'Bu videoyu YouTube kesiti tarzında kurgula: sessizlikleri ve tekrarı at, vurgularda zoom yap, ara yere geçiş koy, altyazı ekle.' });
  await bekle(1500);
  await claude('Önce sekansa bakıyorum.');
  const d = await arac('premiere_durum');
  await claude(`“${d.sekans}” sekansı: ${d.sure.toFixed(1)} sn, tek klip. YouTube kesiti tarifini alıyorum.`);
  await arac('stil_getir', { ad: 'youtube-kesit' });
  await claude('Sessizlikleri buluyorum ve siliyorum (önce yedek alınacak).');
  const s = await arac('sessizlikleri_bul', { esik_db: -38, min_sure: 0.35, pay: 0.1, sil: true });
  await claude(`${s.araliklar.length} sessizlik silindi, video ${s.silindi.kisalanSure} sn kısaldı. Şimdi konuşmayı yazıya döküyorum.`);
  const y = await arac('yaziya_dok');
  const yarim = y.kelimeler.length / 2;
  // aynı cümle iki kez söylenmiş: ilk söyleyişi sil, sonuncuyu bırak
  const ilkSon = y.kelimeler[Math.floor(yarim) - 1].son, ikinciBas = y.kelimeler[Math.floor(yarim)].bas;
  await claude(`Metin: “${y.kelimeler.slice(0, Math.floor(yarim)).map((w) => w.k).join(' ')}” iki kez söylenmiş. İlk söyleyişi siliyorum, sonuncusu kalıyor.`);
  await arac('araliklari_sil', { araliklar: [{ bas: 0, son: Math.min(ikinciBas, ilkSon + 0.05) }] });
  const y2 = await arac('yaziya_dok');
  const k = y2.kelimeler;
  const bul = (r) => k.find((w) => r.test(w.k));
  await claude('Renk: sinematik filtre, tüm sekansa.');
  const rk = await arac('renk_uygula', { filtre: 'sinematik' });
  renkler.push({ bas: 0, son: 1e9, css: FILTRELER.sinematik.css });
  await claude('Başa konuşmacı alt bandı.');
  const ab = await arac('grafik_ekle', { sablon: 'alt-bant', zaman: 0.2, metin: 'Cutloom', metin2: 'Konuşarak kurgu', sure: 3 });
  grafikler.set(ab.dosya, { sablon: 'alt-bant', p: { metin: 'Cutloom', metin2: 'Konuşarak kurgu', sure: 3 } });
  await claude('Cümle başlarına ani zoom, “yapay zeka” vurgusuna yumuşak zoom ve ekranda kelime.');
  if (k[2]) await arac('zoom', { bas: k[2].bas, son: (k[5] || k.at(-1)).bas, olcek: 115, tur: 'ani' });
  if (k[2]) await arac('gecis', { zaman: k[2].bas, tur: 'sarsinti', sure: 0.35 });
  const vurgu = bul(/yapay/i);
  if (vurgu) {
    await arac('zoom', { bas: Math.max(0, vurgu.bas - 0.1), son: Math.min(k.at(-1).son, vurgu.son + 1.2), olcek: 128, tur: 'yumusak', gecis: 0.35 });
    const vg = await arac('grafik_ekle', { sablon: 'vurgu', zaman: vurgu.bas, metin: 'yapay zeka', sure: 1.3, y: 0.3 });
    grafikler.set(vg.dosya, { sablon: 'vurgu', p: { metin: 'yapay zeka', sure: 1.3, y: 0.3 } });
  }
  const edit = bul(/edit/i);
  if (edit) {
    await claude('“edit” kelimesinde konu değişiyor; oraya hareket bulanıklıklı whip geçişi.');
    await arac('gecis', { zaman: edit.bas, tur: 'whip', sure: 0.3 });
  }
  await claude('Altyazıyı ekliyorum, satırda 3 kelime.');
  await arac('altyazi_ekle', { en_cok_kelime: 3 });
  await arac('isaret_ekle', { isaretler: [{ zaman: 0, ad: 'Kesit başı', renk: 1 }] });
  const son = await arac('premiere_durum');
  await claude(`Bitti. ${d.sure.toFixed(1)} sn → ${son.sure.toFixed(1)} sn: sessizlikler ve tekrar silindi, sinematik renk, alt bant, 2 zoom, sarsıntı ve whip geçişi, “yapay zeka” vurgusu, altyazı ve işaret eklendi. Hepsi sekansta normal klip ve anahtar kare olarak duruyor; beğenmediğin yeri elle düzeltebilirsin. Baştan istersen panelde “Yedeğe dön”.`);
  calisiyor = false;
}

// sayfadaki panel bağlanana kadar bekle, sonra senaryo sayfadan başlatılır
