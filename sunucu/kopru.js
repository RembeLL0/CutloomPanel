// Premiere'deki panelle konuşan yerel köprü (yalnızca bu bilgisayardan bağlanılır).
import { WebSocketServer } from 'ws';

export const PORT = Number(process.env.CUTLOOM_PORT || 47160);

export function kopruKur({ kayit = () => {} } = {}) {
  let panel = null, sira = 0, hata = null;
  const bekleyen = new Map();
  const wss = new WebSocketServer({
    host: '127.0.0.1',
    port: PORT,
    // Tarayıcıdaki sitelerin bağlanmasını engelle: panel dosyadan açılır.
    verifyClient: ({ origin }) => !origin || origin === 'null' || origin.startsWith('file:') || origin === process.env.CUTLOOM_DEMO_ORIGIN,
  });
  wss.on('error', (e) => {
    hata = e.code === 'EADDRINUSE'
      ? `Port ${PORT} kullanımda: başka bir Claude penceresi panele zaten bağlı olabilir. Onu kapatıp yeniden dene.`
      : e.message;
    kayit(hata);
  });
  wss.on('connection', (ws) => {
    if (panel && panel !== ws) panel.close(4000, 'Yeni panel bağlandı');
    panel = ws;
    kayit('Panel bağlandı');
    ws.on('message', (veri) => {
      let m;
      try { m = JSON.parse(veri); } catch { return; }
      if (m.tip === 'merhaba') { ws.bilgi = m; return; }
      const b = bekleyen.get(m.id);
      if (!b) return;
      bekleyen.delete(m.id);
      clearTimeout(b.zaman);
      m.ok ? b.coz(m.sonuc) : b.red(new Error(m.hata || 'Premiere komutu başarısız'));
    });
    ws.on('close', () => {
      if (panel === ws) panel = null;
      for (const [id, b] of bekleyen) { clearTimeout(b.zaman); b.red(new Error('Panel bağlantısı koptu')); bekleyen.delete(id); }
    });
  });

  function gonder(islem, arg = {}, sure = 120000) {
    if (hata) return Promise.reject(new Error(hata));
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

  // panelin etkinlik kartına bilgi satırı
  function bildir(metin, tur = 'bilgi') {
    if (panel && panel.readyState === 1) panel.send(JSON.stringify({ tip: 'kayit', metin, tur }));
  }

  return { gonder, bildir, bagli: () => !!panel, panelBilgi: () => panel?.bilgi, kapat: () => wss.close() };
}
