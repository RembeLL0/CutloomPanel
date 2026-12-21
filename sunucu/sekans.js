// Kaynak dosya zamanı ile sekans zamanı arasındaki çeviri.
import { sessizlikler, yaziyaDok } from './ses.js';

const yuvarla = (x) => Math.round(x * 1000) / 1000;

// Analiz edilecek klipler: verilen iz (varsayılan A1), yoksa V1
export function analizKlipleri(durum, izAdi) {
  if (!durum?.sekans) throw new Error('Premiere’de açık sekans yok.');
  const bul = (ad) => durum.izler.find((i) => i.iz === ad);
  const iz = bul(izAdi || 'A1') || bul('V1');
  if (!iz) throw new Error(`${izAdi || 'A1'} izi bulunamadı.`);
  const k = iz.klipler.filter((c) => c.dosya);
  if (!k.length) throw new Error(`${iz.iz} izinde dosyası olan klip yok.`);
  return { iz: iz.iz, klipler: k };
}

// kaynak aralığını klibin görünen kısmıyla kesiştirip sekans zamanına çevirir
function cevir(klip, a, b) {
  const x = Math.max(a, klip.kaynakBas), y = Math.min(b, klip.kaynakSon);
  if (y <= x) return null;
  return { bas: klip.bas + (x - klip.kaynakBas), son: klip.bas + (y - klip.kaynakBas) };
}

export async function sekansSessizlikleri(durum, { iz, esikDb = -35, minSure = 0.4, pay = 0.12 } = {}) {
  const { iz: ad, klipler } = analizKlipleri(durum, iz);
  const sonuc = [];
  const dosyaOnbellek = new Map();
  for (const k of klipler) {
    if (!dosyaOnbellek.has(k.dosya)) dosyaOnbellek.set(k.dosya, await sessizlikler(k.dosya, { esikDb, minSure: Math.max(0.1, minSure - 2 * pay) }));
    for (const s of dosyaOnbellek.get(k.dosya)) {
      const r = cevir(k, s.bas, s.son);
      if (!r) continue;
      // klibin başı/sonu ise o taraftan pay bırakma
      const bas = r.bas <= k.bas + 1e-3 ? r.bas : r.bas + pay;
      const son = r.son >= k.son - 1e-3 ? r.son : r.son - pay;
      if (son - bas >= minSure * 0.5) sonuc.push({ bas: yuvarla(bas), son: yuvarla(son) });
    }
  }
  sonuc.sort((a, b) => a.bas - b.bas);
  return { iz: ad, araliklar: sonuc, toplam: yuvarla(sonuc.reduce((t, r) => t + r.son - r.bas, 0)) };
}

export async function sekansYazisi(durum, { iz, bosluk = 0.35 } = {}) {
  const { iz: ad, klipler } = analizKlipleri(durum, iz);
  const kelimeler = [];
  const yazilar = new Map();
  for (const k of klipler) if (!yazilar.has(k.dosya)) yazilar.set(k.dosya, await yaziyaDok(k.dosya));
  // Her kelime, kaynakta en çok örtüştüğü klibe aittir: kesim sınırında iki kez sayılmaz,
  // Whisper'ın duraklamayı da içine alan uzun kelime süreleri yüzünden de kaybolmaz.
  for (const [dosya, yazi] of yazilar) {
    const ks = klipler.filter((k) => k.dosya === dosya);
    for (const w of yazi.kelimeler) {
      const son = Math.max(w.son, w.bas + 0.01);
      let en = null, enOrt = 0;
      for (const k of ks) {
        const ort = Math.min(son, k.kaynakSon) - Math.max(w.bas, k.kaynakBas);
        if (ort > enOrt) { enOrt = ort; en = k; }
      }
      if (!en) continue;
      const r = cevir(en, w.bas, son);
      kelimeler.push({ k: w.k, bas: yuvarla(r.bas), son: yuvarla(r.son) });
    }
  }
  kelimeler.sort((a, b) => a.bas - b.bas);
  // kelimeler arası boşluklar: "eee", nefes ya da duraklama olabilir
  const bosluklar = [];
  for (let i = 1; i < kelimeler.length; i++) {
    const g = kelimeler[i].bas - kelimeler[i - 1].son;
    if (g >= bosluk) bosluklar.push({ bas: kelimeler[i - 1].son, son: kelimeler[i].bas, sure: yuvarla(g) });
  }
  return { iz: ad, metin: kelimeler.map((w) => w.k).join(' '), kelimeler, bosluklar };
}

// kelimelerden altyazı satırları (en çok n kelime / sure saniye)
export function satirlaraBol(kelimeler, { enCokKelime = 5, enCokSure = 2.5 } = {}) {
  const l = [];
  let cur = null;
  for (const w of kelimeler) {
    if (!cur || cur.k.length >= enCokKelime || w.son - cur.bas > enCokSure || w.bas - cur.son > 0.6) {
      if (cur) l.push(cur);
      cur = { bas: w.bas, son: w.son, k: [] };
    }
    cur.k.push(w.k);
    (cur.w ||= []).push(w);
    cur.son = w.son;
  }
  if (cur) l.push(cur);
  return l.map((s) => ({ bas: s.bas, son: s.son, metin: s.k.join(' '), kelimeler: s.w || [] }));
}
