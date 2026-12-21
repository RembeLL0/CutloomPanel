// Testler için Premiere Pro'nun ExtendScript nesnelerini taklit eder (yalnızca Cutloom'un kullandığı kısım).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import ffmpeg from 'ffmpeg-static';

const TICK = 254016000000;

export class Time {
  constructor(s = 0) { this._s = s; }
  get seconds() { return this._s; }
  set seconds(v) { this._s = Number(v); }
  get ticks() { return String(Math.round(this._s * TICK)); }
  getFormatted(fr) { return `${Math.round(this._s / fr.seconds)}f`; }
}

class Ozellik {
  constructor(ad, deger) { this.displayName = ad; this.deger = deger; this.anahtarlar = new Map(); this.tv = false; this.interp = new Map(); }
  isTimeVarying() { return this.tv; }
  setTimeVarying(b) { this.tv = b; if (!b) this.anahtarlar.clear(); }
  addKey(t) { if (!this.tv) throw new Error('setTimeVarying gerekli'); if (!this.anahtarlar.has(r(t.seconds))) this.anahtarlar.set(r(t.seconds), this.deger); }
  setValueAtKey(t, v) { if (!this.anahtarlar.has(r(t.seconds))) throw new Error('anahtar yok: ' + t.seconds); this.anahtarlar.set(r(t.seconds), v); }
  setInterpolationTypeAtKey(t, tip) { this.interp.set(r(t.seconds), tip); }
  setValue(v) { if (this.tv) throw new Error('zamanla değişen özelliğe setValue'); this.deger = v; }
  getValueAtKey(t) { return this.anahtarlar.get(r(t.seconds)); }
  getValue() { return this.deger; }
  kopya() { const o = new Ozellik(this.displayName, structuredClone(this.deger)); o.tv = this.tv; o.anahtarlar = new Map(this.anahtarlar); o.interp = new Map(this.interp); return o; }
}
const r = (x) => Math.round(x * 1000) / 1000;

function dizi(l, sayac = 'numItems') { const a = [...l]; a[sayac] = l.length; return a; }

function bilesenler(video, W, H) {
  if (!video) return [{ displayName: 'Volume', matchName: 'AE.ADBE Volume', properties: dizi([new Ozellik('Level', 0)]) }];
  return [
    { displayName: 'Opacity', matchName: 'AE.ADBE Opacity', properties: dizi([new Ozellik('Opacity', 100)]) },
    { displayName: 'Motion', matchName: 'AE.ADBE Motion', properties: dizi([
      new Ozellik('Position', [W / 2, H / 2]), new Ozellik('Scale', 100), new Ozellik('Scale Width', 100),
      new Ozellik('Uniform Scale', true), new Ozellik('Rotation', 0), new Ozellik('Anchor Point', [W / 2, H / 2]), new Ozellik('Anti-flicker', 0),
    ]) },
  ];
}

class Klip {
  constructor(iz, { ad, bas, son, kaynakBas, dosya }) {
    this.iz = iz; this.name = ad; this.start = new Time(bas); this.end = new Time(son);
    this.inPoint = new Time(kaynakBas); this.outPoint = new Time(kaynakBas + son - bas);
    this.dosya = dosya; this.projectItem = { getMediaPath: () => dosya };
    this.bilesen = bilesenler(iz.video, iz.sekans.W, iz.sekans.H);
    this.gecisler = [];
  }
  get components() { return dizi(this.bilesen); }
  remove() { this.iz.ogeler = this.iz.ogeler.filter((k) => k !== this); }
  move(t) { this.start.seconds = r(this.start.seconds + t.seconds); this.end.seconds = r(this.end.seconds + t.seconds); this.iz.sirala(); }
  bol(x) {
    const b = new Klip(this.iz, { ad: this.name, bas: x, son: this.end.seconds, kaynakBas: this.inPoint.seconds + (x - this.start.seconds), dosya: this.dosya });
    b.bilesen = this.bilesen.map((c) => ({ ...c, properties: dizi(c.properties.map((p) => p.kopya())) }));
    this.end.seconds = x; this.outPoint.seconds = this.inPoint.seconds + (x - this.start.seconds);
    this.iz.ogeler.push(b); this.iz.sirala();
  }
}

class Iz {
  constructor(sekans, video) { this.sekans = sekans; this.video = video; this.ogeler = []; this.kilit = false; }
  overwriteClip(oge, t) {
    const sure = oge.sure ?? 5;
    for (const k of [...this.ogeler]) if (k.start.seconds < t.seconds + sure && k.end.seconds > t.seconds) throw new Error('sahte: üst üste yazma denenmedi');
    const k = this.ekle({ ad: oge.name, bas: r(t.seconds), son: r(t.seconds + sure), kaynakBas: 0, dosya: oge.yol }); k.grafik = true; return true;
  }
  get clips() { return dizi(this.ogeler); }
  isLocked() { return this.kilit; }
  sirala() { this.ogeler.sort((a, b) => a.start.seconds - b.start.seconds); }
  ekle(o) { const k = new Klip(this, o); this.ogeler.push(k); this.sirala(); return k; }
  bol(x) {
    for (const k of [...this.ogeler]) if (k.start.seconds + 1e-6 < x && x < k.end.seconds - 1e-6) k.bol(r(x));
  }
}

let kimlik = 1;
class Sekans {
  constructor(ad, { fps = 25, W = 1920, H = 1080, v = 2, a = 2 } = {}) {
    this.name = ad; this.sequenceID = String(kimlik++); this.fps = fps; this.W = W; this.H = H;
    this.v = Array.from({ length: v }, () => new Iz(this, true));
    this.a = Array.from({ length: a }, () => new Iz(this, false));
    this.oynatma = 0; this.isaretListe = []; this.altyazilar = [];
    const s = this;
    this.markers = {
      createMarker(x) { const m = { start: new Time(x), end: new Time(x), name: '', comments: '', renk: 0, setColorByIndex(i) { this.renk = i; } }; s.isaretListe.push(m); return m; },
      getFirstMarker() { return s.isaretListe[0] || null; },
      getNextMarker(m) { return s.isaretListe[s.isaretListe.indexOf(m) + 1] || null; },
    };
  }
  get videoTracks() { const d = [...this.v]; d.numTracks = this.v.length; return d; }
  get audioTracks() { const d = [...this.a]; d.numTracks = this.a.length; return d; }
  get end() { return new Time(Math.max(0, ...[...this.v, ...this.a].flatMap((i) => i.ogeler.map((k) => k.end.seconds)))); }
  getSettings() { return { videoFrameRate: new Time(1 / this.fps), videoDisplayFormat: 101, videoFrameWidth: this.W, videoFrameHeight: this.H }; }
  setSettings(st) { this.W = st.videoFrameWidth; this.H = st.videoFrameHeight; }
  getPlayerPosition() { return new Time(this.oynatma); }
  setPlayerPosition(ticks) { this.oynatma = Number(ticks) / TICK; }
  clone() {
    const c = new Sekans(this.name + ' Copy', { fps: this.fps, W: this.W, H: this.H, v: 0, a: 0 });
    const kopyaIz = (iz) => { const n = new Iz(c, iz.video); for (const k of iz.ogeler) n.ekle({ ad: k.name, bas: k.start.seconds, son: k.end.seconds, kaynakBas: k.inPoint.seconds, dosya: k.dosya }); return n; };
    c.v = this.v.map(kopyaIz); c.a = this.a.map(kopyaIz);
    this.proje.sekanslar.push(c); c.proje = this.proje;
    return true;
  }
  createCaptionTrack(oge, bas, bicim) { this.altyazilar.push({ oge: oge.name, bas, bicim }); return true; }
}

const GECISLER = ['Cross Dissolve', 'Dip to Black', 'Dip to White', 'Film Dissolve', 'Push'];

// QE ile eklenebilen efektler (Premiere'deki adları ve özellik sıraları)
const EFEKTLER = {
  'Gaussian Blur': (W, H) => ({ displayName: 'Gaussian Blur', matchName: 'AE.ADBE Gaussian Blur 2', properties: dizi([new Ozellik('Blurriness', 0), new Ozellik('Blur Dimensions', 1), new Ozellik('Repeat Edge Pixels', false)]) }),
  'Transform': (W, H) => ({ displayName: 'Transform', matchName: 'AE.ADBE Geometry2', properties: dizi([
    new Ozellik('Anchor Point', [W / 2, H / 2]), new Ozellik('Position', [W / 2, H / 2]), new Ozellik('Uniform Scale', true), new Ozellik('Scale', 100),
    new Ozellik('Scale Width', 100), new Ozellik('Skew', 0), new Ozellik('Skew Axis', 0), new Ozellik('Rotation', 0), new Ozellik('Opacity', 100),
    new Ozellik("Use Composition's Shutter Angle", true), new Ozellik('Shutter Angle', 0), new Ozellik('Sampling', 1)]) }),
  'Lumetri Color': () => ({ displayName: 'Lumetri Color', matchName: 'AE.ADBE Lumetri', properties: dizi(['Temperature', 'Tint', 'Exposure', 'Contrast', 'Highlights', 'Shadows', 'Whites', 'Blacks', 'Saturation', 'Faded Film', 'Sharpen', 'Vibrance']
    .map((a) => new Ozellik(a, a === 'Saturation' ? 100 : 0))) }),
};

// içe alınan videonun süresi
const sureOku = (f) => {
  const m = spawnSync(ffmpeg, ['-i', f], { encoding: 'utf8' }).stderr.match(/Duration: (\d+):(\d+):([\d.]+)/);
  return m ? m.slice(1).reduce((t, x) => t * 60 + Number(x), 0) : undefined;
};

export function sahteOrtam({ dosya, sure, fps = 25, W = 1920, H = 1080 }) {
  const proje = { sekanslar: [], aktif: null, kok: [] };
  const s = new Sekans('Röportaj', { fps, W, H });
  s.proje = proje; proje.sekanslar.push(s); proje.aktif = s;
  s.v[0].ekle({ ad: path.basename(dosya), bas: 0, son: sure, kaynakBas: 0, dosya });
  s.a[0].ekle({ ad: path.basename(dosya), bas: 0, son: sure, kaynakBas: 0, dosya });

  const app = {
    version: '25.0.0 (sahte)',
    project: {
      name: 'Deneme.prproj',
      get activeSequence() { return proje.aktif; },
      get sequences() { const d = [...proje.sekanslar]; d.numSequences = d.length; return d; },
      openSequence(id) { proje.aktif = proje.sekanslar.find((q) => q.sequenceID === id) || proje.aktif; return true; },
      rootItem: { get children() { return dizi(proje.kok); } },
      importFiles(l) { for (const f of l) proje.kok.push({ name: path.basename(f), yol: f, sure: sureOku(f) }); return true; },
    },
    enableQE() { baglam.qe = qe; },
  };

  const qeIz = (iz) => ({
    razor(tc) { const m = String(tc).match(/^(-?\d+)f$/); if (!m) throw new Error('zaman kodu: ' + tc); iz.bol(r(Number(m[1]) / iz.sekans.fps)); },
    get numItems() { return iz.ogeler.length; },
    getItemAt(i) {
      const k = iz.ogeler[i];
      return k && { type: 'Clip', start: k.start, end: k.end, addTransition(t, basta, sure) { k.gecisler.push({ ad: t.name, basta, sure }); },
        addVideoEffect(ef) { if (!ef || !EFEKTLER[ef.name]) throw new Error('efekt yok'); k.bilesen.push(EFEKTLER[ef.name](iz.sekans.W, iz.sekans.H)); },
        setSpeed(oran, _, ters, kaydir) {
          const eski = k.end.seconds - k.start.seconds, yeni = r(eski / oran), fark = yeni - eski;
          k.hiz = oran; k.ters = ters; k.end.seconds = r(k.start.seconds + yeni);
          if (kaydir) for (const o of iz.ogeler) if (o !== k && o.start.seconds >= k.start.seconds + eski - 1e-6) { o.start.seconds = r(o.start.seconds + fark); o.end.seconds = r(o.end.seconds + fark); }
        } };
    },
  });
  const qe = {
    project: {
      getActiveSequence: () => ({ CTI: { get timecode() { return Math.round(proje.aktif.oynatma * proje.aktif.fps) + 'f'; } }, exportFramePNG() { /* sahte ortam kare çizemez */ }, addTracks(nv, vi, na = 0) { for (let i = 0; i < nv; i++) proje.aktif.v.push(new Iz(proje.aktif, true)); for (let i = 0; i < na; i++) proje.aktif.a.push(new Iz(proje.aktif, false)); }, getVideoTrackAt: (i) => proje.aktif.v[i] && qeIz(proje.aktif.v[i]), getAudioTrackAt: (i) => proje.aktif.a[i] && qeIz(proje.aktif.a[i]) }),
      getVideoTransitionByName: (ad) => (GECISLER.includes(ad) ? { name: ad } : null),
      getVideoTransitionList: () => GECISLER,
      getVideoEffectByName: (ad) => (EFEKTLER[ad] ? { name: ad } : null),
    },
  };

  class File {
    constructor(p) { this.fsName = path.resolve(p); this.name = path.basename(p); }
    get exists() { return fs.existsSync(this.fsName); }
  }

  const baglam = vm.createContext({ app, Time, File, Sequence: { CAPTION_FORMAT_SUBTITLE: 'Subtitle' }, Math, Date, Number, String, Error, isFinite });
  const jsx = fs.readFileSync(new URL('../panel/jsx/cutloom.jsx', import.meta.url), 'utf8');
  vm.runInContext(jsx, baglam, { filename: 'cutloom.jsx' });

  return {
    proje,
    calistir: (istek) => vm.runInContext(`cutloomCalistir(${JSON.stringify(istek)})`, baglam),
    surum: () => vm.runInContext('cutloomSurum()', baglam),
    kod: (k) => vm.runInContext(k, baglam),
  };
}
