// Cutloom merkezi: panel köprüsü + araçlar + panelin istekleri (asistan, mikrofon, önizleme dosyaları).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';
import { kopruKur, PORT } from './kopru.js';
import { araclariKur } from './araclar.js';
import { sfxUret, sfxListesi } from './sesler.js';
import { filtreListesi } from './renk.js';
import { metneDok } from './ses.js';

const KOK = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ONBELLEK = path.join(os.homedir(), '.cutloom');
const AYAR = path.join(process.env.APPDATA || os.homedir(), 'Cutloom', 'ayar.json');

const ayarOku = () => { try { return JSON.parse(fs.readFileSync(AYAR, 'utf8').replace(/^\ufeff/, '')); } catch { return {}; } };

// sablonlar.js'i panelde <script> ile yüklenebilir hale getirir
function sablonBetigi() {
  const k = fs.readFileSync(path.join(KOK, 'sunucu/sablonlar.js'), 'utf8').replace(/^export /gm, '');
  return `(function(){${k}\nwindow.CutloomSablon={SABLONLAR:SABLONLAR,KATMAN_GECISLERI:KATMAN_GECISLERI,svgCiz:svgCiz,VARSAYILAN_RENK:VARSAYILAN_RENK,PALETLER:PALETLER,ARKAPLANLAR:ARKAPLANLAR,KILAVUZ_PLATFORM:KILAVUZ_PLATFORM};})();`;
}

// kamera geçişi tarifleri komut dosyasından (önizleme aynı eğrileri çizer)
const tabloOnbellek = {};
function jsxTablosu(ad) {
  if (tabloOnbellek[ad]) return tabloOnbellek[ad];
  const k = fs.readFileSync(path.join(KOK, 'panel/jsx/cutloom.jsx'), 'utf8');
  const b = k.indexOf(`var ${ad} = {`), s = k.indexOf('\n};', b);
  const g = vm.runInNewContext('(' + k.slice(b + `var ${ad} = `.length, s + 2) + ')');
  return (tabloOnbellek[ad] = JSON.parse(JSON.stringify(g)));
}
const gecisTarifleri = () => jsxTablosu('GECIS');

// Claude masaüstü uygulamasının içindeki Claude Code (en yeni sürüm önce)
function gomuluClaude() {
  const kok = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Claude-Data');
  if (!kok || !fs.existsSync(kok)) return [];
  const l = [];
  const oku = (d) => { try { return fs.readdirSync(d); } catch { return []; } };
  for (const a of oku(kok)) for (const s of oku(path.join(kok, a, 'claude-code'))) for (const h of oku(path.join(kok, a, 'claude-code', s))) {
    const f = path.join(kok, a, 'claude-code', s, h, 'claude.exe');
    if (fs.existsSync(f)) l.push({ f, t: fs.statSync(f).mtimeMs });
  }
  return l.sort((x, y) => y.t - x.t).map((x) => x.f);
}

export function claudeBul() {
  const aday = [process.env.CUTLOOM_CLAUDE, ayarOku().claude].filter(Boolean);
  const w = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8', windowsHide: true });
  if (w.status === 0) aday.push(...w.stdout.split(/\r?\n/).filter(Boolean));
  aday.push(path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude'));
  if (process.env.APPDATA) aday.push(path.join(process.env.APPDATA, 'npm', 'claude.cmd'));
  aday.push(...gomuluClaude());
  // Windows'ta uzantısız "claude" betiği çalışmaz
  return aday.find((a) => fs.existsSync(a) && (process.platform !== 'win32' || /\.(exe|cmd|bat)$/i.test(a))) || null;
}

const ON_TALIMAT = 'Premiere içindeki Cutloom asistanından yazıyorsun. Yanıtın sesli okunabilir: kısa, Türkçe, konuşur gibi yaz; markdown, madde işareti ve emoji kullanma. ' +
  'İsteği Cutloom araçlarıyla Premiere’deki açık sekansta uygula. "burası", "şimdi" gibi yerler oynatma kafasıdır (premiere_durum → oynatmaKafasi).\n\nİstek: ';

export function merkezKur({ kayit = () => {}, port = PORT } = {}) {
  let kopru;
  const httpIsle = (req, res) => {
    const u = new URL(req.url, 'http://x');
    const gonder = (tur, veri) => { res.writeHead(200, { 'Content-Type': tur, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }); res.end(veri); };
    try {
      if (u.pathname === '/sablonlar.js') return gonder('text/javascript; charset=utf-8', sablonBetigi()), true;
      if (u.pathname === '/katalog.json') return gonder('application/json', JSON.stringify({ renkler: filtreListesi(), sfx: sfxListesi() })), true;
      if (u.pathname === '/gecisler.json') return gonder('application/json', JSON.stringify(gecisTarifleri())), true;
      if (u.pathname === '/animler.json') return gonder('application/json', JSON.stringify(jsxTablosu('ANIM'))), true;
      const sfx = u.pathname.match(/^\/sfx\/([a-z-]+)\.wav$/);
      if (sfx) return gonder('audio/wav', fs.readFileSync(sfxUret(sfx[1]).dosya)), true;
      if (u.pathname === '/kare.jpg') {
        kareAl(Number(u.searchParams.get('zaman') || 0)).then((d) => gonder('image/jpeg', d), () => { res.writeHead(404); res.end(); });
        return true;
      }
    } catch (e) { res.writeHead(500); res.end(e.message); return true; }
    return false;
  };
  kopru = kopruKur({ kayit, port, httpIsle });
  const araclar = araclariKur({ kopru });

  // oynatma kafasındaki V1 karesi (renk önizlemesi için)
  async function kareAl(zaman) {
    const d = await kopru.gonder('durum');
    const v = d.izler.filter((i) => /^V/.test(i.iz)).flatMap((i) => i.klipler).filter((c) => c.dosya && !/\.(mov|png)$/i.test(c.dosya));
    const k = v.find((c) => zaman >= c.bas && zaman < c.son) || v[0];
    if (!k) throw new Error('kare yok');
    const t = Math.max(0, k.kaynakBas + (Math.min(Math.max(zaman, k.bas), k.son) - k.bas));
    const r = spawnSync(ffmpeg, ['-v', 'error', '-ss', String(t), '-i', k.dosya, '-frames:v', '1', '-vf', 'scale=480:-2', '-f', 'image2', '-c:v', 'mjpeg', '-'], { maxBuffer: 1e8, windowsHide: true });
    if (r.status !== 0 || !r.stdout.length) throw new Error('kare alınamadı');
    return r.stdout;
  }

  kopru.isleyiciler.arac = async (m) => {
    const t = araclar.get(m.ad);
    if (!t) throw new Error(`Araç yok: ${m.ad}`);
    return t.calistir(m.arg || {});
  };

  kopru.isleyiciler.dinle = async (m) => {
    const yol = path.join(os.tmpdir(), `cutloom-mikrofon-${Date.now()}.${m.uzanti || 'webm'}`);
    fs.writeFileSync(yol, Buffer.from(m.ses, 'base64'));
    try { return { metin: await metneDok(yol) }; } finally { fs.rmSync(yol, { force: true }); }
  };

  // ---- asistan: panelden yazılan/söylenen isteği Claude Code'a yaptırır ----
  let surec = null, oturum = null;
  const asistan = (tur, metin) => kopru.panele({ tip: 'asistan', tur, metin });
  kopru.isleyiciler.panelGeldi = () => kopru.panele({ tip: 'merkez', claude: !!claudeBul(), port });
  kopru.isleyiciler.asistanSifirla = async () => { oturum = null; return { tamam: true }; };
  kopru.isleyiciler.asistanDur = async () => { if (surec) surec.kill(); return { tamam: true }; };
  kopru.isleyiciler.asistan = async (m) => {
    if (surec) throw new Error('Asistan hâlâ önceki istek üzerinde çalışıyor.');
    const exe = claudeBul();
    if (!exe) throw new Error('Claude Code bulunamadı. Asistan için Claude Code kurulu olmalı (claude.com/claude-code). Düğmeler onsuz da çalışır.');
    const ayar = path.join(os.tmpdir(), `cutloom-mcp-${port}.json`);
    fs.writeFileSync(ayar, JSON.stringify({ mcpServers: { cutloom: { command: process.execPath, args: [path.join(KOK, 'sunucu/index.js')], env: { CUTLOOM_PORT: String(port) } } } }));
    const kabuk = /\.(cmd|bat)$/i.test(exe);
    const q = (x) => (kabuk ? `"${x}"` : x);
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--mcp-config', q(ayar), '--strict-mcp-config', '--allowedTools', 'mcp__cutloom'];
    if (oturum) args.push('--resume', oturum);
    surec = kabuk ? spawn([q(exe), ...args].join(' '), { shell: true, windowsHide: true, cwd: os.homedir() }) : spawn(exe, args, { windowsHide: true, cwd: os.homedir() });
    surec.stdin.end((oturum ? '' : ON_TALIMAT) + String(m.metin || ''));
    let tampon = '', hata = '', son = '';
    surec.stdout.setEncoding('utf8');
    surec.stdout.on('data', (p) => {
      tampon += p;
      let i;
      while ((i = tampon.indexOf('\n')) >= 0) {
        const satir = tampon.slice(0, i); tampon = tampon.slice(i + 1);
        let o; try { o = JSON.parse(satir); } catch { continue; }
        if (o.session_id) oturum = o.session_id;
        if (o.type === 'assistant') for (const c of o.message?.content || []) {
          if (c.type === 'text' && c.text.trim()) asistan('metin', (son = c.text.trim()));
          if (c.type === 'tool_use') {
            const ad = String(c.name).replace(/^mcp__cutloom__/, '');
            asistan('arac', araclar.get(ad)?.baslik || ad);
          }
        }
        if (o.type === 'result') asistan(o.is_error ? 'hata' : 'bitti', String(o.result || son || '').trim());
      }
    });
    surec.stderr.setEncoding('utf8');
    surec.stderr.on('data', (p) => { hata += p; });
    surec.on('close', (kod) => {
      surec = null;
      if (kod && kod !== 0 && hata.trim()) asistan('hata', hata.trim().split('\n').slice(-3).join(' '));
      asistan('kapandi', '');
    });
    surec.on('error', (e) => { surec = null; asistan('hata', e.message); });
    return { basladi: true };
  };

  return { kopru, araclar, hazir: kopru.hazir };
}
