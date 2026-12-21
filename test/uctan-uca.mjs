// Uçtan uca test: gerçek MCP sunucusu + gerçek panel protokolü + sahte Premiere.
// Kullanım: node test/uctan-uca.mjs [konuşmalı-video]
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';
import WebSocket from 'ws';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { sahteOrtam } from './sahte-premiere.mjs';

const KOK = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = '47199';
const kaynak = process.argv[2] || 'C:/AI/denemeler/test/konusma.mp4';

// konuşma + 1.5 sn sessizlik + konuşma
const ornek = path.join(os.tmpdir(), 'cutloom-test.wav');
const f = spawnSync(ffmpeg, ['-y', '-v', 'error', '-i', kaynak, '-filter_complex', '[0:a]apad=pad_dur=1.5[a];[a][0:a]concat=n=2:v=0:a=1[o]', '-map', '[o]', '-ac', '1', '-ar', '48000', ornek]);
assert.equal(f.status, 0, String(f.stderr));
const sure = Number(spawnSync(ffmpeg, ['-i', ornek, '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/time=(\d+):(\d+):([\d.]+)/g).pop().replace('time=', '').split(':').reduce((t, x) => t * 60 + Number(x), 0));
const sureKare = Math.floor(sure * 25) / 25;

const P = sahteOrtam({ dosya: ornek, sure: sureKare });
const s = () => P.proje.aktif;

let gecen = 0;
const r3 = (x) => Math.round(x * 1000) / 1000;
const adim = (ad) => { gecen++; console.log(`✓ ${ad}`); };

// sunucuyu Claude gibi başlat
const istemci = new Client({ name: 'test', version: '1' });
await istemci.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(KOK, 'sunucu/index.js')], env: { ...process.env, CUTLOOM_PORT: PORT }, stderr: 'pipe' }));
const cagir = async (ad, arg = {}) => {
  const r = await istemci.callTool({ name: ad, arguments: arg });
  const t = r.content[0].text;
  if (r.isError) throw new Error(`${ad}: ${t}`);
  try { return JSON.parse(t); } catch { return t; }
};

// panel yokken anlaşılır hata
const yok = await istemci.callTool({ name: 'premiere_durum', arguments: {} });
assert.ok(yok.isError && /panel/i.test(yok.content[0].text));
adim('panel bağlı değilken anlaşılır hata');

// paneli bağla (panel.js ile aynı protokol)
const kayitlar = [];
const ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); });
ws.send(JSON.stringify({ tip: 'merhaba', bilgi: P.surum() }));
ws.on('message', (v) => {
  const g = JSON.parse(v);
  if (g.tip === 'kayit') { kayitlar.push(g); return; }
  const o = JSON.parse(P.calistir(JSON.stringify({ islem: g.islem, arg: g.arg })));
  o.id = g.id;
  ws.send(JSON.stringify(o));
});

// tarayıcıdaki bir sitenin bağlanamaması
const kotu = new WebSocket(`ws://127.0.0.1:${PORT}`, { origin: 'https://kotu-site.example' });
await new Promise((ok) => { kotu.on('error', ok); kotu.on('unexpected-response', ok); kotu.on('open', () => { throw new Error('site bağlanabildi'); }); });
adim('tarayıcıdaki sitelerin bağlanması engelli');

const araclar = (await istemci.listTools()).tools.map((t) => t.name);
for (const a of ['premiere_durum', 'sessizlikleri_bul', 'yaziya_dok', 'araliklari_sil', 'zoom', 'gecis', 'altyazi_ekle', 'stil_getir', 'yedege_don']) assert.ok(araclar.includes(a), a);
adim(`${araclar.length} araç tanımlı`);

const d0 = await cagir('premiere_durum');
assert.equal(d0.sekans, 'Röportaj');
assert.equal(d0.izler.find((i) => i.iz === 'V1').klipler.length, 1);
adim('sekans okundu');

// sessizlik
const ss = await cagir('sessizlikleri_bul', { min_sure: 0.6 });
const buyuk = ss.araliklar.find((a) => a.son - a.bas > 1);
assert.ok(buyuk, 'eklenen 1.5 sn sessizlik bulunamadı: ' + JSON.stringify(ss.araliklar));
adim(`sessizlik bulundu: ${buyuk.bas}–${buyuk.son} sn (${ss.araliklar.length} aralık)`);

const once = s().end.seconds;
const sil = await cagir('sessizlikleri_bul', { min_sure: 0.6, sil: true });
assert.ok(sil.silindi.kisalanSure > 1);
assert.ok(P.proje.sekanslar.some((q) => q.name.includes('· yedek')), 'yedek alınmadı');
const sinir = (iz) => iz.ogeler.map((k) => [k.start.seconds, k.end.seconds, k.inPoint.seconds].map((x) => x.toFixed(3)).join('/')).join(' ');
assert.equal(sinir(s().v[0]), sinir(s().a[0]), 'görüntü ve ses kaydı');
assert.ok(Math.abs(once - s().end.seconds - sil.silindi.kisalanSure) < 0.05);
for (let i = 1; i < s().v[0].ogeler.length; i++) assert.ok(Math.abs(s().v[0].ogeler[i].start.seconds - s().v[0].ogeler[i - 1].end.seconds) < 0.001, 'boşluk kaldı');
adim(`sessizlik silindi: ${once.toFixed(2)} → ${s().end.seconds.toFixed(2)} sn, ses-görüntü senkron, önce yedek alındı`);

// yazıya dökme (silme sonrası sekans zamanıyla)
const y = await cagir('yaziya_dok');
assert.ok(y.kelimeler.length > 5, 'kelime yok');
const tum = (await import('../sunucu/ses.js')).yaziyaDok(ornek);
assert.equal(y.kelimeler.length, (await tum).kelimeler.length, 'silme sonrası kelime kayboldu');
assert.ok(y.kelimeler.every((w, i) => i === 0 || w.bas >= y.kelimeler[i - 1].bas));
assert.ok(y.kelimeler.at(-1).son <= s().end.seconds + 0.1, 'kelime sekans dışında');
adim(`yazıya döküldü: ${y.kelimeler.length} kelime — “${y.metin.slice(0, 60)}…”`);

// zoomlar
const z1 = await cagir('zoom', { bas: 1, son: 3, olcek: 118, tur: 'ani' });
const kz = s().v[0].ogeler.find((k) => Math.abs(k.start.seconds - 1) < 0.02);
assert.ok(kz, 'ani zoom için kesim yok');
assert.equal(kz.bilesen[1].properties[1].deger, 118);
assert.equal(s().v[0].ogeler.find((k) => Math.abs(k.end.seconds - 1) < 0.02).bilesen[1].properties[1].deger, 100);
adim(`ani zoom: 1–3 sn ölçek ${z1.olcek}, öncesi 100`);

await cagir('zoom', { bas: 4, son: 9, olcek: 125, tur: 'yumusak', gecis: 0.5 });
const parcalar = s().v[0].ogeler.filter((k) => k.end.seconds > 4.01 && k.start.seconds < 8.99);
assert.ok(parcalar.length > 1, 'aralık tek klipte kaldı, çok parçalı test edilemedi');
const egri = parcalar.flatMap((k) => [...k.bilesen[1].properties[1].anahtarlar].map(([t, v]) => [r3(k.start.seconds + t - k.inPoint.seconds), v]));
assert.deepEqual(egri[0], [4, 100]);
assert.deepEqual(egri.at(-1), [9, 100]);
assert.ok(egri.some(([t, v]) => Math.abs(t - 4.5) < 0.01 && v === 125) && egri.some(([t, v]) => Math.abs(t - 8.5) < 0.01 && v === 125));
assert.ok(egri.every(([, v]) => v >= 100 && v <= 125));
adim(`yumuşak zoom 4–9 sn: ${parcalar.length} parçaya yayıldı, eğri 100→125→125→100 kesintisiz`);

// geçişler
const kesim = s().v[0].ogeler[1].start.seconds;
await cagir('gecis', { zaman: kesim, tur: 'zoom', sure: 0.3 });
const A = s().v[0].ogeler.find((k) => Math.abs(k.end.seconds - kesim) < 0.02), B = s().v[0].ogeler.find((k) => Math.abs(k.start.seconds - kesim) < 0.02);
const olcekTr = (k) => [...k.bilesen.find((c) => c.matchName === 'AE.ADBE Geometry2').properties[3].anahtarlar.values()];
assert.ok(olcekTr(A).includes(160) && olcekTr(A)[0] === 100);
assert.ok(olcekTr(B).includes(160) && olcekTr(B).at(-1) === 100);
adim(`zoom geçişi ${kesim.toFixed(2)}. sn: önceki klip 100→160, sonraki 160→100`);

await cagir('gecis', { zaman: 8, tur: 'whip', sure: 0.25, yon: 'sag' });
const W = s().v[0].ogeler.find((k) => Math.abs(k.end.seconds - 8) < 0.02);
const tr = W.bilesen.find((c) => c.matchName === 'AE.ADBE Geometry2');
assert.ok(tr, 'Dönüştür efekti eklenmedi');
assert.equal(JSON.stringify([...tr.properties[1].anahtarlar.values()].at(-1)), JSON.stringify([960 + 1920, 540]));
assert.equal(tr.properties[9].deger, false);
assert.equal(tr.properties[10].deger, 360);
adim('whip geçişi 8. sn: kendisi kesti, Dönüştür efektiyle hareket bulanıklığı (deklanşör 360°)');

await cagir('gecis', { zaman: 10, tur: 'spin' });
await cagir('gecis', { zaman: 12, tur: 'cross dissolve', sure: 0.5 });
const cd = s().v[0].ogeler.find((k) => Math.abs(k.start.seconds - 12) < 0.02);
assert.equal(cd.gecisler[0].ad, 'Cross Dissolve');
adim('spin ve Premiere hazır geçişi (Cross Dissolve)');

const yanlis = await istemci.callTool({ name: 'gecis', arguments: { zaman: 14, tur: 'olmayan geçiş' } });
assert.ok(yanlis.isError && /gecisListesi|bulunamadı/.test(yanlis.content[0].text));
adim('bilinmeyen geçişte anlaşılır hata');

// geçiş kütüphanesinin tamamı, ayrı bir sekansta
const liste = await cagir('gecis_listesi');
assert.ok(liste.ozel.length >= 16, 'geçiş sayısı ' + liste.ozel.length);
{
  const Q = sahteOrtam({ dosya: ornek, sure: 90, fps: 30 });
  let t = 2;
  for (const g of liste.ozel) {
    for (const bul of ['hareket', 'gauss']) {
      const o = JSON.parse(Q.calistir(JSON.stringify({ islem: 'gecis', arg: { zaman: t, tur: g.ad, sure: 0.4, bulaniklik: bul } })));
      assert.ok(o.ok, `${g.ad}: ${o.hata}`);
      assert.ok(o.sonuc.anahtarKare > 0, `${g.ad} anahtar kare koymadı`);
      t += 1;
    }
  }
  const gauss = Q.proje.aktif.v[0].ogeler.some((k) => k.bilesen.some((c) => c.matchName === 'AE.ADBE Gaussian Blur 2' && c.properties[0].anahtarlar.size));
  assert.ok(gauss, 'gauss bulanıklığı anahtar karesi yok');
}
adim(`${liste.ozel.length} kendi geçişimizin hepsi iki bulanıklık türüyle çalışıyor`);

// grafik: şablondan şeffaf video üret, V2'ye koy
const grafikler = await cagir('grafik_listesi');
assert.ok(grafikler.length >= 12);
const g1 = await cagir('grafik_ekle', { sablon: 'alt-bant', zaman: 1, metin: 'Ahmet Yılmaz', metin2: 'Konuk' });
const g2 = await cagir('grafik_ekle', { sablon: 'vurgu', zaman: 1.5, metin: 'harika' });
assert.equal(g1.iz, 'V2');
assert.equal(g2.iz, 'V3', 'üst üste gelen grafik bir üst ize gitmeli');
const gk = s().v[1].ogeler[0];
assert.ok(gk.grafik && /\.mov$/.test(gk.dosya) && Math.abs(gk.end.seconds - gk.start.seconds - 4) < 0.05);
const bilgi = spawnSync(ffmpeg, ['-i', gk.dosya], { encoding: 'utf8' }).stderr;
assert.ok(/prores.*4444/i.test(bilgi) && /yuva444p/.test(bilgi), 'grafik alfa kanallı ProRes 4444 değil');
adim(`${grafikler.length} grafik şablonu; alt bant V2'de, çakışan vurgu V3'te (alfa kanallı ProRes 4444)`);

// katman geçişi + otomatik ses
const kg = await cagir('gecis', { zaman: 6, tur: 'isik-sizintisi', sure: 0.4, ses: 'otomatik', renk: '#ff8800' });
assert.ok(kg.katman && /^V\d$/.test(kg.iz) && Math.abs(kg.bas - 5.6) < 0.05, JSON.stringify(kg));
assert.ok(kg.ses && /^A\d$/.test(kg.ses.iz) && kg.ses.iz !== 'A1', 'geçiş sesi A2+ değil');
const gl = await cagir('gecis_listesi');
assert.ok(gl.katman.length >= 9 && gl.ozel.length >= 29);
adim(`katman geçişi (ışık sızıntısı) ${kg.iz}'de, whoosh ${kg.ses.iz}'de; ${gl.ozel.length} kamera + ${gl.katman.length} katman geçişi`);

// SFX, sarsıntı
const sfx = await cagir('sfx_listesi');
const se = await cagir('ses_efekti_ekle', { ad: 'impact', zaman: 3 });
assert.ok(sfx.length >= 10 && se.iz !== 'A1');
const sr = await cagir('sarsinti', { zaman: 2.5, sure: 0.4, ses: true });
assert.ok(sr.anahtarKare > 5 && sr.ses);
adim(`${sfx.length} ses efekti; impact ${se.iz}'de; sarsıntı ${sr.anahtarKare} anahtar kare + ses`);

// müzik: A2'ye uzun bir müzik koy, konuşmada kıs, sesi eşitle, vuruşları işaretle
const muzik = path.join(os.tmpdir(), 'cutloom-muzik.wav');
assert.equal(spawnSync(ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', "aevalsrc='0.6*sin(2*PI*80*t)*exp(-12*mod(t,0.5))+0.15*sin(2*PI*440*t)':s=48000:d=12", '-ac', '2', muzik]).status, 0);
const A2 = s().a[1]; A2.ogeler = [];
A2.ekle({ ad: 'muzik.wav', bas: 10, son: 22, kaynakBas: 0, dosya: muzik }); // konuşma ~17. sn'de biter
const mk = await cagir('muzik_kis', { muzik_iz: 'A2' });
const seviye = [...A2.ogeler[0].bilesen[0].properties[0].anahtarlar.values()];
assert.ok(mk.anahtar >= 2 && seviye.some((v) => v < 0.03) && seviye.some((v) => v > 0.08), JSON.stringify(seviye.slice(0, 6)));
const es = await cagir('ses_esitle', { iz: 'A1' });
assert.ok(Number.isFinite(es.olculen_lufs) && Math.abs(es.olculen_lufs + es.uygulanan_db + 14) < 0.2);
const rt = await cagir('ritim_isaretle', { iz: 'A2', en_az: 0.3 });
assert.ok(rt.vurus >= 18 && rt.vurus <= 30, 'vuruş ' + rt.vurus);
const aralar = rt.zamanlar.slice(1).map((t, i) => t - rt.zamanlar[i]);
assert.ok(aralar.every((x) => Math.abs(x - 0.5) < 0.06), 'vuruş aralıkları: ' + aralar.join(','));
const faz = (t) => { const x = ((t - 10) % 0.5 + 0.5) % 0.5; return Math.min(x, 0.5 - x); };
assert.ok(rt.zamanlar.every((t) => faz(t) < 0.05), 'vuruşlar müzikle aynı fazda değil: ' + rt.zamanlar.slice(0, 4));
adim(`müzik konuşmada kısıldı (${mk.konusmaAraliklari} aralık), ses ${es.olculen_lufs} → -14 LUFS, ${rt.vurus} vuruş işaretlendi (0.5 sn arayla)`);

// sahne algılama: iki farklı renkli çekimden video
const sahneVid = path.join(os.tmpdir(), 'cutloom-sahne.mp4');
assert.equal(spawnSync(ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=320x240:d=2,format=yuv420p', '-f', 'lavfi', '-i', 'color=c=blue:s=320x240:d=2,format=yuv420p', '-filter_complex', '[0][1]concat=n=2:v=1', sahneVid]).status, 0);
{
  const V = s().v[s().v.length - 1];
  V.ekle({ ad: 'sahne.mp4', bas: 20, son: 24, kaynakBas: 0, dosya: sahneVid });
  const sb = await cagir('sahne_bul', { iz: 'V' + s().v.length });
  assert.ok(sb.sahne === 1 && Math.abs(sb.zamanlar[0] - 22) < 0.1, JSON.stringify(sb));
  V.ogeler = V.ogeler.filter((k) => k.name !== 'sahne.mp4');
}
adim('sahne değişimi bulundu (22. sn)');

// viral altyazı (karaoke)
const ka = await cagir('altyazi_ekle', { stil: 'karaoke', en_cok_kelime: 4 });
assert.ok(ka.satir >= 3 && ka.izler.length >= 1);
adim(`karaoke altyazı: ${ka.satir} satır animasyonlu grafik olarak ${ka.izler.join(', ')}'de`);

// renk filtresi: Lumetri + .cube
const filtreler = await cagir('renk_listesi');
const rk = await cagir('renk_uygula', { filtre: 'sinematik', bas: 0, son: 5 });
assert.ok(rk.klipSayisi >= 1 && rk.bulunamayan.length === 0 && rk.yazilan.Contrast === 18);
const lum = s().v[0].ogeler[0].bilesen.find((c) => c.matchName === 'AE.ADBE Lumetri');
assert.equal(lum.properties.find((x) => x.displayName === 'Saturation').deger, 108);
const cube = fs.readFileSync(rk.lut, 'utf8').trim().split('\n');
assert.ok(cube.includes('LUT_3D_SIZE 33') && cube.length === 4 + 33 ** 3);
adim(`${filtreler.length} renk filtresi; sinematik ${rk.klipSayisi} klibe Lumetri ile yazıldı, .cube üretildi`);

// işaret, altyazı, stil
const onceIsaret = s().isaretListe.length;
await cagir('isaret_ekle', { isaretler: [{ zaman: 2, ad: 'Kesit başı', renk: 1 }, { zaman: 9, ad: 'Kesit sonu' }] });
assert.equal(s().isaretListe.length, onceIsaret + 2);
const alt = await cagir('altyazi_ekle', { en_cok_kelime: 3 });
assert.ok(alt.satir > 2 && s().altyazilar.length === 1);
adim(`işaretler ve ${alt.satir} satırlık altyazı izi`);

const stiller = await cagir('stil_listesi');
assert.ok(stiller.length >= 4);
const tarif = await cagir('stil_getir', { ad: 'youtube-kesit' });
assert.ok(tarif.adimlar.length > 3);
adim(`stiller: ${stiller.map((x) => x.ad).join(', ')}`);

// seslendirme + ses karakteri (Windows sesi varsa)
if (process.platform === 'win32') {
  const sl = await cagir('seslendir', { metin: 'Deneme bir iki üç.', zaman: 30 });
  assert.ok(/^A\d/.test(sl.iz), JSON.stringify(sl));
  const sk = await cagir('ses_karakteri', { bas: 4, son: 6, efekt: 'telsiz' });
  assert.ok(sk.efekt === 'telsiz' && /^A\d/.test(sk.iz), JSON.stringify(sk));
  adim(`seslendirme ${sl.iz}, telsiz sesi ${sk.iz}`);
}

// zaman damgaları
const zd = await cagir('zaman_damgalari');
assert.ok(zd.metin.startsWith('0:00 '), zd.metin);
adim(`zaman damgaları: ${zd.bolum} bölüm`);

// kapak
const kpHata = await istemci.callTool({ name: 'kapak_yap', arguments: { zaman: 2, metin: 'x' } });
assert.ok(kpHata.isError && /görüntü alınamadı/.test(kpHata.content[0].text), kpHata.content[0].text);
s().v[0].ekle({ ad: 'sahne.mp4', bas: 500, son: 504, kaynakBas: 0, dosya: sahneVid });
const kp = await cagir('kapak_yap', { zaman: 501, metin: 'Deneme | kapak', metin2: 'TEST' });
assert.ok(fs.existsSync(kp.yol) && fs.statSync(kp.yol).size > 10000);
fs.rmSync(kp.yol, { force: true });
s().v[0].ogeler = s().v[0].ogeler.filter((k) => k.start.seconds !== 500);
adim('kapak PNG üretildi');

// hız
{
  const once = s().v[0].ogeler.length;
  const hz = await cagir('hiz', { bas: 5, son: 7, hiz: 50 });
  assert.ok(hz.hiz === 50 && hz.yeniSure === 4 && s().v[0].ogeler.length > once, JSON.stringify(hz));
}
adim('yavaş çekim %50: 2 sn → 4 sn');

// arka plan
const ap = await cagir('arkaplan_ekle', { sablon: 'arkaplan-dalga', zaman: 3, sure: 2, palet: 'okyanus' });
assert.ok(/^V\d/.test(ap.iz), JSON.stringify(ap));
adim(`arka plan ${ap.iz} izinde`);

// hız rampası
{
  const hr = await cagir('hiz_rampasi', { bas: 8, son: 10, egri: 'yavasla-hizlan', en_yavas: 40, parca: 6 });
  assert.ok(hr.parca === 6 && Math.min(...hr.hizlar) < 60 && hr.yeniSure > hr.eskiSure, JSON.stringify(hr));
  adim(`hız rampası: ${hr.hizlar.join('/')}%, ${hr.eskiSure} → ${hr.yeniSure} sn`);
}

// karusel + animasyon + takip (görüntülü klip gerekir)
{
  const V1 = s().v[0];
  V1.ekle({ ad: 'sahne.mp4', bas: 500, son: 504, kaynakBas: 0, dosya: sahneVid });
  const kr = await cagir('karusel', { zaman: 500, sure: 2, zamanlar: [500.5, 501.5, 502.5, 503.5], palet: 'yok' });
  assert.ok(kr.kare === 4 && /^V\d/.test(kr.iz), JSON.stringify(kr));
  const iz = Number(kr.iz.slice(1)) - 1;
  const an = await cagir('anim', { zaman: 500.5, tur: 'buyu', yon: 'ikisi', iz });
  assert.ok(an.anahtarKare >= 6, JSON.stringify(an));
  const tk = await cagir('takip', { x: 0.5, y: 0.5, bas: 500, son: 502, iz });
  assert.ok(tk.anahtarKare >= 20, JSON.stringify(tk));
  V1.ogeler = V1.ogeler.filter((k) => k.start.seconds !== 500);
  adim(`karusel ${kr.iz}, anim ${an.anahtarKare} anahtar, takip ${tk.anahtarKare} anahtar (güven %${tk.guven})`);
}

// gürültü azaltma
const tz = await cagir('ses_karakteri', { bas: 2, son: 3, efekt: 'temiz' });
assert.ok(tz.efekt === 'temiz');
adim('gürültü azaltma ' + tz.iz);

// format (en sonda: yeni sekans açar)
const fm = await cagir('format_degistir', { format: '9:16' });
assert.ok(fm.genislik === 1080 && fm.yukseklik === 1920 && s().W === 1080, JSON.stringify(fm));
adim(`dikey kopya: ${fm.sekans}`);

// yedeğe dönüş: düzenlenmemiş hali açılmalı
const duzenli = s().name;
await cagir('yedege_don');
assert.notEqual(s().name, duzenli);
assert.equal(s().v[0].ogeler.length, 1);
adim(`yedeğe dönüldü: “${s().name}” (tek parça, düzenlenmemiş)`);

assert.ok(kayitlar.some((k) => k.tur === 'yedek') && kayitlar.some((k) => k.tur === 'adim'));
adim(`panel etkinlik kartına ${kayitlar.length} satır gitti`);

ws.close();
await istemci.close();

console.log(`\nHepsi geçti (${gecen} kontrol).`);
process.exit(0);
