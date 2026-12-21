// Premiere'deki panelle konuşan yerel köprü (yalnızca bu bilgisayardan bağlanılır).
// Aynı porta: panel (Premiere komutlarını çalıştırır), Claude oturumları ve panel düğmeleri (araç çağırır) bağlanır.
import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';

export const PORT = Number(process.env.CUTLOOM_PORT || 47160);

// Tarayıcıdaki sitelerin bağlanmasını engelle: panel dosyadan açılır.
const izinli = (origin) => !origin || origin === 'null' || origin.startsWith('file:') || origin === process.env.CUTLOOM_DEMO_ORIGIN;

export function kopruKur({ kayit = () => {}, port = PORT, httpIsle = null } = {}) {
  let panel = null, sira = 0;
  const bekleyen = new Map();
  const isleyiciler = {}; // tip → (mesaj, ws) ; araç çağrıları, asistan, dinleme

  const sunucu = http.createServer((req, res) => {
    if (httpIsle && httpIsle(req, res)) return;
    res.writeHead(404); res.end();
  });
  const wss = new WebSocketServer({ server: sunucu, verifyClient: ({ origin }) => izinli(origin) });
  wss.on('error', () => {}); // port hatası aşağıda sunucudan yakalanır
  const hazir = new Promise((coz, red) => {
    sunucu.once('error', (e) => red(e.code === 'EADDRINUSE' ? Object.assign(new Error(`Port ${port} kullanımda`), { code: 'EADDRINUSE' }) : e));
    sunucu.listen(port, '127.0.0.1', () => { sunucu.on('error', (e) => kayit(e.message)); coz(); });
  });

  const yolla = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };

  wss.on('connection', (ws) => {
    ws.on('message', async (veri) => {
      let m;
      try { m = JSON.parse(veri); } catch { return; }
      if (m.tip === 'merhaba') {
        ws.bilgi = m;
        if (m.rol !== 'istemci') {
          if (panel && panel !== ws) panel.close(4000, 'Yeni panel bağlandı');
          panel = ws;
          kayit('Panel bağlandı');
          isleyiciler.panelGeldi?.(ws);
        }
        return;
      }
      if (m.tip && isleyiciler[m.tip]) {
        try {
          const sonuc = await isleyiciler[m.tip](m, ws);
          if (m.id !== undefined) yolla(ws, { tip: 'yanit', id: m.id, ok: true, sonuc });
        } catch (e) {
          if (m.id !== undefined) yolla(ws, { tip: 'yanit', id: m.id, ok: false, hata: e.message });
        }
        return;
      }
      // panelden Premiere yanıtı
      const b = bekleyen.get(m.id);
      if (!b || ws !== panel) return;
      bekleyen.delete(m.id);
      clearTimeout(b.zaman);
      m.ok ? b.coz(m.sonuc) : b.red(new Error(m.hata || 'Premiere komutu başarısız'));
    });
    ws.on('close', () => {
      if (panel !== ws) return;
      panel = null;
      for (const [id, b] of bekleyen) { clearTimeout(b.zaman); b.red(new Error('Panel bağlantısı koptu')); bekleyen.delete(id); }
    });
  });

  function gonder(islem, arg = {}, sure = 120000) {
    if (!panel || panel.readyState !== 1) {
      return Promise.reject(new Error('Premiere paneli bağlı değil. Premiere Pro’da Pencere > Uzantılar > Cutloom panelini aç.'));
    }
    const id = ++sira;
    return new Promise((coz, red) => {
      const zaman = setTimeout(() => { bekleyen.delete(id); red(new Error(`Premiere ${sure / 1000} sn içinde yanıt vermedi (${islem}).`)); }, sure);
      bekleyen.set(id, { coz, red, zaman });
      panel.send(JSON.stringify({ id, islem, arg }));
    });
  }

  // panelin kayıt satırı
  const bildir = (metin, tur = 'bilgi') => yolla(panel, { tip: 'kayit', metin, tur });
  const panele = (m) => yolla(panel, m);

  return {
    hazir, gonder, bildir, panele, isleyiciler,
    bagli: () => !!panel, panelBilgi: () => panel?.bilgi,
    kapat: () => { wss.close(); sunucu.close(); },
  };
}

// Başka bir süreç merkez olduğunda: araçları ona yaptır.
export function istemciKur({ port = PORT } = {}) {
  let ws = null, sira = 0;
  const bekleyen = new Map();
  function baglan() {
    return new Promise((coz, red) => {
      const w = new WebSocket(`ws://127.0.0.1:${port}`);
      w.once('open', () => { ws = w; w.send(JSON.stringify({ tip: 'merhaba', rol: 'istemci' })); coz(); });
      w.once('error', red);
      w.on('message', (veri) => {
        let m; try { m = JSON.parse(veri); } catch { return; }
        const b = bekleyen.get(m.id);
        if (!b) return;
        bekleyen.delete(m.id);
        m.ok ? b.coz(m.sonuc) : b.red(new Error(m.hata));
      });
      w.on('close', () => {
        if (ws === w) ws = null;
        for (const [id, b] of bekleyen) { b.red(new Error('Cutloom servisiyle bağlantı koptu')); bekleyen.delete(id); }
      });
    });
  }
  async function cagir(ad, arg) {
    if (!ws || ws.readyState !== 1) await baglan();
    const id = ++sira;
    return new Promise((coz, red) => { bekleyen.set(id, { coz, red }); ws.send(JSON.stringify({ tip: 'arac', id, ad, arg })); });
  }
  return { baglan, cagir, bagli: () => !!ws && ws.readyState === 1 };
}
