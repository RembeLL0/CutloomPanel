// Cutloom paneli: Premiere Pro içinde çalışan komutlar (ExtendScript, ES3).
// Panel her komutu cutloomCalistir('{"islem":"...","arg":{...}}') ile çağırır,
// geri '{"ok":true,"sonuc":...}' ya da '{"ok":false,"hata":"..."}' döner.

// ---------- JSON (eski ExtendScript sürümlerinde yok) ----------
var CJ = (function () {
  function kac(s) {
    return '"' + String(s).replace(/[\\"\u0000-\u001f]/g, function (c) {
      var m = { '"': '\\"', '\\': '\\\\', '\n': '\\n', '\r': '\\r', '\t': '\\t' };
      return m[c] || ('\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4));
    }) + '"';
  }
  function yaz(v) {
    if (v === null || v === undefined) return 'null';
    var t = typeof v;
    if (t === 'number') return isFinite(v) ? String(Math.round(v * 1e6) / 1e6) : 'null';
    if (t === 'boolean') return v ? 'true' : 'false';
    if (t === 'string') return kac(v);
    if (v instanceof Array) {
      var a = [];
      for (var i = 0; i < v.length; i++) a.push(yaz(v[i]));
      return '[' + a.join(',') + ']';
    }
    var o = [];
    for (var k in v) if (v.hasOwnProperty(k) && typeof v[k] !== 'function') o.push(kac(k) + ':' + yaz(v[k]));
    return '{' + o.join(',') + '}';
  }
  return { yaz: yaz, oku: function (s) { return eval('(' + s + ')'); } };
})();

// ---------- yardımcılar ----------
var TICK = 254016000000;

function sn(t) { return t && t.seconds !== undefined ? t.seconds : Number(t); }

function zamanYap(s) { var t = new Time(); t.seconds = s; return t; }

function sekans() {
  var s = app.project.activeSequence;
  if (!s) throw new Error('Açık bir sekans yok. Premiere’de bir sekans aç.');
  return s;
}

function kare(s) {
  var t = s.getSettings().videoFrameRate;
  return t && t.seconds ? t.seconds : 1 / 25;
}

// saniyeyi sekansın karesine oturt
function oturt(s, x) { var f = kare(s); return Math.round(x / f) * f; }

function zamanKodu(s, x) {
  var st = s.getSettings();
  return zamanYap(x).getFormatted(st.videoFrameRate, st.videoDisplayFormat);
}

function izler(s) {
  var l = [], i;
  for (i = 0; i < s.videoTracks.numTracks; i++) l.push({ tur: 'v', no: i, iz: s.videoTracks[i] });
  for (i = 0; i < s.audioTracks.numTracks; i++) l.push({ tur: 'a', no: i, iz: s.audioTracks[i] });
  return l;
}

function kilitli(iz) { try { return iz.isLocked(); } catch (e) { return false; } }

function klipler(iz) {
  var l = [];
  for (var j = 0; j < iz.clips.numItems; j++) l.push(iz.clips[j]);
  return l;
}

// zamandaki klip (video izinde)
function klipBul(s, x, izNo) {
  var iz = s.videoTracks[izNo || 0];
  if (!iz) throw new Error('V' + ((izNo || 0) + 1) + ' izi yok.');
  var ks = klipler(iz), y = kare(s) / 2;
  for (var j = 0; j < ks.length; j++) if (sn(ks[j].start) - y <= x && x < sn(ks[j].end) - y) return ks[j];
  return null;
}

function bilesen(klip, ad) {
  var c = klip.components;
  for (var i = 0; i < c.numItems; i++) if (c[i].matchName === ad) return c[i];
  return null;
}

// Hareket (Motion) özellikleri: 0 Konum, 1 Ölçek, 4 Döndürme
function hareket(klip, no) {
  var m = bilesen(klip, 'AE.ADBE Motion');
  if (!m) throw new Error('Klipte Hareket (Motion) efekti bulunamadı: ' + klip.name);
  return m.properties[no];
}

// sekans zamanını klibin anahtar kare zamanına çevir
function kz(klip, x) { return zamanYap(sn(klip.inPoint) + (x - sn(klip.start))); }

function anahtar(ozellik, klip, x, deger, yumusak) {
  if (!ozellik.isTimeVarying()) ozellik.setTimeVarying(true);
  var t = kz(klip, x);
  ozellik.addKey(t);
  ozellik.setValueAtKey(t, deger, true);
  var ara = typeof yumusak === 'string' ? ARA[yumusak] : (yumusak ? 5 : null);
  if (ara !== null && ara !== undefined) { try { ozellik.setInterpolationTypeAtKey(t, ara, true); } catch (e) {} }
}

function qeSekans() {
  app.enableQE();
  var q = qe.project.getActiveSequence();
  if (!q) throw new Error('QE sekansı alınamadı.');
  return q;
}

// verilen zamanda tüm (kilitsiz) izleri böl
function bolHepsi(s, x) {
  var q = qeSekans(), tk = zamanKodu(s, x), sayi = 0, i, iz;
  for (i = 0; i < s.videoTracks.numTracks; i++) {
    if (kilitli(s.videoTracks[i])) continue;
    iz = q.getVideoTrackAt(i); if (iz) { iz.razor(tk); sayi++; }
  }
  for (i = 0; i < s.audioTracks.numTracks; i++) {
    if (kilitli(s.audioTracks[i])) continue;
    iz = q.getAudioTrackAt(i); if (iz) { iz.razor(tk); sayi++; }
  }
  return sayi;
}

function bolIz(s, x, izNo) {
  var q = qeSekans(), iz = q.getVideoTrackAt(izNo || 0);
  if (iz) iz.razor(zamanKodu(s, x));
}

// ---------- komutlar ----------
var K = {};

K.durum = function () {
  var s = app.project.activeSequence;
  if (!s) return { sekans: null, not: 'Açık sekans yok.' };
  var st = s.getSettings(), l = izler(s), out = [];
  for (var i = 0; i < l.length; i++) {
    var ks = klipler(l[i].iz), kl = [];
    for (var j = 0; j < ks.length; j++) {
      var yol = '';
      try { yol = ks[j].projectItem ? ks[j].projectItem.getMediaPath() : ''; } catch (e) {}
      kl.push({ ad: ks[j].name, bas: sn(ks[j].start), son: sn(ks[j].end), kaynakBas: sn(ks[j].inPoint), kaynakSon: sn(ks[j].outPoint), dosya: yol });
    }
    out.push({ iz: (l[i].tur === 'v' ? 'V' : 'A') + (l[i].no + 1), kilitli: kilitli(l[i].iz), klipler: kl });
  }
  var ism = [];
  try {
    var m = s.markers.getFirstMarker();
    while (m) { ism.push({ zaman: sn(m.start), ad: m.name, not: m.comments }); m = s.markers.getNextMarker(m); }
  } catch (e) {}
  return {
    proje: app.project.name, sekans: s.name, kareHizi: Math.round(1 / kare(s) * 1000) / 1000,
    genislik: st.videoFrameWidth, yukseklik: st.videoFrameHeight,
    sure: sn(s.end), oynatmaKafasi: sn(s.getPlayerPosition()), izler: out, isaretler: ism
  };
};

K.yedekAl = function (a) {
  var s = sekans(), ad = s.name, once = app.project.sequences.numSequences;
  s.clone();
  var yeni = null;
  for (var i = app.project.sequences.numSequences - 1; i >= once - 1 && i >= 0; i--) {
    var q = app.project.sequences[i];
    if (q.sequenceID !== s.sequenceID && q.name.indexOf(ad) === 0) { yeni = q; break; }
  }
  var d = new Date(), saat = ('0' + d.getHours()).slice(-2) + '.' + ('0' + d.getMinutes()).slice(-2);
  var yad = ad + ' · yedek ' + saat + (a && a.not ? ' · ' + a.not : '');
  if (yeni) yeni.name = yad;
  return { yedek: yad, sekans: ad };
};

K.yedegeDon = function (a) {
  var hedef = null, s = app.project.activeSequence;
  for (var i = app.project.sequences.numSequences - 1; i >= 0; i--) {
    var q = app.project.sequences[i];
    if ((a && a.yedek && q.name === a.yedek) || (!(a && a.yedek) && q.name.indexOf(' · yedek ') > 0)) { hedef = q; break; }
  }
  if (!hedef) throw new Error('Yedek sekans bulunamadı.');
  app.project.openSequence(hedef.sequenceID);
  return { acilan: hedef.name, onceki: s ? s.name : null };
};

K.kes = function (a) {
  var s = sekans(), z = a.zamanlar || [], n = 0;
  for (var i = 0; i < z.length; i++) {
    var x = oturt(s, z[i]);
    if (a.iz === undefined || a.iz === null) bolHepsi(s, x); else bolIz(s, x, a.iz);
    n++;
  }
  return { kesilen: n };
};

// aralıkları tüm izlerden silip sonrasını sola kaydırır (senkron bozulmaz)
K.araliklariSil = function (a) {
  var s = sekans(), r = (a.araliklar || []).slice(0), i, j, k, y = kare(s) / 2;
  var temiz = [];
  for (i = 0; i < r.length; i++) {
    var b = oturt(s, r[i].bas), e = oturt(s, r[i].son);
    if (e - b >= kare(s)) temiz.push({ bas: b, son: e });
  }
  temiz.sort(function (p, q) { return q.bas - p.bas; }); // sondan başa
  var toplam = 0;
  for (i = 0; i < temiz.length; i++) {
    var R = temiz[i], sure = R.son - R.bas;
    bolHepsi(s, R.bas); bolHepsi(s, R.son);
    var l = izler(s);
    for (j = 0; j < l.length; j++) {
      if (kilitli(l[j].iz)) continue;
      var ks = klipler(l[j].iz);
      for (k = ks.length - 1; k >= 0; k--) {
        var cb = sn(ks[k].start), ce = sn(ks[k].end);
        if (cb >= R.bas - y && ce <= R.son + y) ks[k].remove(false, true);
      }
    }
    for (j = 0; j < l.length; j++) {
      if (kilitli(l[j].iz)) continue;
      var ks2 = klipler(l[j].iz);
      for (k = 0; k < ks2.length; k++) if (sn(ks2[k].start) >= R.son - y) ks2[k].move(zamanYap(-sure));
    }
    toplam += sure;
  }
  return { silinenAralik: temiz.length, kisalanSure: Math.round(toplam * 100) / 100 };
};

// aralığa denk gelen video klipleri (sırayla)
function araliktakiler(s, bas, son, izNo) {
  var ks = klipler(s.videoTracks[izNo || 0]), y = kare(s) / 2, l = [];
  for (var j = 0; j < ks.length; j++) if (sn(ks[j].end) - y > bas && sn(ks[j].start) + y < son) l.push(ks[j]);
  return l;
}

// zoom: ani (kesip sabit büyütür) ya da yumuşak (anahtar kareyle yaklaşır, sonra döner).
// Aralık birden çok klibe yayılıyorsa hepsine uygulanır.
K.zoom = function (a) {
  var s = sekans(), bas = oturt(s, a.bas), son = oturt(s, a.son), olcek = a.olcek || 115, izNo = a.iz || 0;
  var tur = a.tur || 'ani', i;
  if (son <= bas) throw new Error('Zoom aralığı geçersiz.');
  if (tur === 'ani') {
    bolIz(s, bas, izNo); bolIz(s, son, izNo);
    var l = araliktakiler(s, bas, son, izNo);
    if (!l.length) throw new Error('Bu aralıkta klip yok: ' + bas + '–' + son);
    for (i = 0; i < l.length; i++) {
      var p = hareket(l[i], 1);
      if (p.isTimeVarying()) p.setTimeVarying(false);
      p.setValue(olcek, true);
      if (a.merkez) { var c = hareket(l[i], 0); if (c.isTimeVarying()) c.setTimeVarying(false); c.setValue(a.merkez, true); }
    }
    return { tur: 'ani', klipSayisi: l.length, olcek: olcek };
  }
  var L = araliktakiler(s, bas, son, izNo);
  if (!L.length) throw new Error('Bu aralıkta klip yok: ' + bas + '–' + son);
  var don = a.geriDon !== false, g = Math.min(a.gecis || 0.4, (son - bas) / (don ? 2 : 1));
  for (i = 0; i < L.length; i++) {
    var k = L[i], kb = Math.max(bas, sn(k.start)), ke = Math.min(son, sn(k.end) - kare(s)), sc = hareket(k, 1);
    var ilk = i === 0, son_ = i === L.length - 1;
    // klibin içinde kalan eğri noktaları
    var noktalar = [[bas, 100], [bas + g, olcek]];
    if (don) { noktalar.push([son - g, olcek]); noktalar.push([son, 100]); }
    var deger = function (x) { // eğri üzerindeki değer (doğrusal yaklaşık)
      for (var n = 1; n < noktalar.length; n++) {
        if (x <= noktalar[n][0]) { var p0 = noktalar[n - 1], p1 = noktalar[n], t = (x - p0[0]) / Math.max(1e-6, p1[0] - p0[0]); return p0[1] + (p1[1] - p0[1]) * Math.max(0, Math.min(1, t)); }
      }
      return noktalar[noktalar.length - 1][1];
    };
    var eg = a.egri || 'y';
    if (!ilk) anahtar(sc, k, kb, deger(kb), eg);
    for (var n = 0; n < noktalar.length; n++) {
      var x = noktalar[n][0];
      if (x >= kb - 1e-6 && x <= ke + 1e-6) anahtar(sc, k, x, noktalar[n][1], eg);
    }
    if (!son_) anahtar(sc, k, ke, deger(ke), eg);
  }
  return { tur: 'yumusak', klipSayisi: L.length, olcek: olcek };
};

// ---------- geçiş kütüphanesi ----------
// Her geçiş bir tariftir: A (giden klibin son d saniyesi) ve B (gelen klibin ilk d saniyesi) için
// özellik eğrileri. u: 0..1 arası konum; konum değerleri kare boyunun oranı; ölçek yüzde (klibin kendi
// ölçeğine göre); aci derece; opak yüzde; bulanik Gauss bulanıklığı miktarı.
// ara: y = yumuşak (bezier), d = doğrusal, s = sabit (sıçrayarak).
var GECIS = {
  'zoom':        { not: 'İçeri dalıp sonraki klipte geri açılır', A: [['olcek', 'y', [[0, 100], [1, 160]]], ['bulanik', 'y', [[0.5, 0], [1, 40]]]], B: [['olcek', 'y', [[0, 160], [1, 100]]], ['bulanik', 'y', [[0, 40], [0.5, 0]]]] },
  'zoom-disi':   { not: 'Geri çekilerek kararır, sonraki klip yakından açılır', A: [['olcek', 'y', [[0, 100], [1, 70]]], ['opak', 'y', [[0.4, 100], [1, 0]]]], B: [['olcek', 'y', [[0, 135], [1, 100]]], ['opak', 'd', [[0, 0], [0.3, 100]]]] },
  'whip':        { not: 'Hızlı yatay savrulma, hareket bulanıklığıyla', yon: true, A: [['konum', 'y', [[0, [0, 0]], [1, [1, 0]]]], ['olcek', 'y', [[0, 100], [1, 115]]], ['bulanik', 'y', [[0.3, 0], [1, 60]]]], B: [['konum', 'y', [[0, [-1, 0]], [1, [0, 0]]]], ['olcek', 'y', [[0, 115], [1, 100]]], ['bulanik', 'y', [[0, 60], [0.7, 0]]]] },
  'whip-dikey':  { not: 'Hızlı dikey savrulma', yon: true, A: [['konum', 'y', [[0, [0, 0]], [1, [0, 1]]]], ['bulanik', 'y', [[0.3, 0], [1, 60]]]], B: [['konum', 'y', [[0, [0, -1]], [1, [0, 0]]]], ['bulanik', 'y', [[0, 60], [0.7, 0]]]] },
  'kayma':       { not: 'Sade yatay kayma', yon: true, A: [['konum', 'y', [[0, [0, 0]], [1, [1, 0]]]]], B: [['konum', 'y', [[0, [-1, 0]], [1, [0, 0]]]]] },
  'kayma-dikey': { not: 'Sade dikey kayma', yon: true, A: [['konum', 'y', [[0, [0, 0]], [1, [0, 1]]]]], B: [['konum', 'y', [[0, [0, -1]], [1, [0, 0]]]]] },
  'spin':        { not: 'Dönerek geçiş', yon: true, A: [['aci', 'y', [[0, 0], [1, 180]]], ['olcek', 'y', [[0, 100], [1, 130]]], ['bulanik', 'y', [[0.4, 0], [1, 35]]]], B: [['aci', 'y', [[0, -180], [1, 0]]], ['olcek', 'y', [[0, 130], [1, 100]]], ['bulanik', 'y', [[0, 35], [0.6, 0]]]] },
  'spin-zoom':   { not: 'Tam tur dönüp içeri dalar', yon: true, A: [['aci', 'y', [[0, 0], [1, 360]]], ['olcek', 'y', [[0, 100], [1, 200]]], ['bulanik', 'y', [[0.4, 0], [1, 45]]]], B: [['aci', 'y', [[0, -360], [1, 0]]], ['olcek', 'y', [[0, 200], [1, 100]]], ['bulanik', 'y', [[0, 45], [0.6, 0]]]] },
  'yuvarlan':    { not: 'Dönerek yana yuvarlanır', yon: true, A: [['konum', 'y', [[0, [0, 0]], [1, [1.2, 0]]]], ['aci', 'y', [[0, 0], [1, 90]]]], B: [['konum', 'y', [[0, [-1.2, 0]], [1, [0, 0]]]], ['aci', 'y', [[0, -90], [1, 0]]]] },
  'sarsinti':    { not: 'Kesimden sonra kamera sarsıntısı', B: [['olcek', 'd', [[0, 108], [1, 100]]], ['konum', 'y', [[0, [0.03, -0.02]], [0.15, [-0.03, 0.02]], [0.3, [0.02, 0.025]], [0.45, [-0.02, -0.015]], [0.65, [0.01, 0.01]], [1, [0, 0]]]], ['aci', 'y', [[0, 2], [0.2, -2], [0.4, 1.2], [0.7, -0.5], [1, 0]]]] },
  'vurus':       { not: 'Sert punch-in: gelen klip yakından başlar', B: [['olcek', 'y', [[0, 125], [1, 100]]]] },
  'ziplama':     { not: 'Gelen klip zıplayarak yerine oturur', B: [['olcek', 'y', [[0, 70], [0.6, 106], [0.8, 98], [1, 100]]], ['opak', 'd', [[0, 0], [0.25, 100]]]] },
  'elastik':     { not: 'Lastik gibi esneyerek oturur', B: [['olcek', 'y', [[0, 140], [0.5, 94], [0.75, 103], [1, 100]]]] },
  'glitch':      { not: 'Dijital titreme', A: [['olcek', 's', [[0.5, 100], [0.6, 104]]], ['konum', 's', [[0.5, [0, 0]], [0.65, [0.04, 0]], [0.8, [-0.05, 0.01]], [0.92, [0.03, -0.01]]]]], B: [['olcek', 's', [[0, 104], [0.5, 100]]], ['konum', 's', [[0, [-0.04, 0.01]], [0.15, [0.05, 0]], [0.3, [-0.02, -0.01]], [0.5, [0, 0]]]]] },
  'karart':      { not: 'Siyaha kararıp açılır', A: [['opak', 'y', [[0, 100], [1, 0]]]], B: [['opak', 'y', [[0, 0], [1, 100]]]] },
  'kayma-capraz': { not: 'Çapraz (köşeden köşeye) kayma', yon: true, A: [['konum', 'y', [[0, [0, 0]], [1, [1, 1]]]], ['bulanik', 'y', [[0.4, 0], [1, 40]]]], B: [['konum', 'y', [[0, [-1, -1]], [1, [0, 0]]]], ['bulanik', 'y', [[0, 40], [0.6, 0]]]] },
  'whip-zoom':   { not: 'Yaklaşırken yana savrulur', yon: true, A: [['olcek', 'y', [[0, 100], [1, 170]]], ['konum', 'y', [[0.3, [0, 0]], [1, [0.8, 0]]]], ['bulanik', 'y', [[0.3, 0], [1, 60]]]], B: [['olcek', 'y', [[0, 170], [1, 100]]], ['konum', 'y', [[0, [-0.8, 0]], [0.7, [0, 0]]]], ['bulanik', 'y', [[0, 60], [0.7, 0]]]] },
  'dusme':       { not: 'Gelen klip yukarıdan düşüp sekerek oturur', B: [['konum', 'd', [[0, [0, -1]], [0.55, [0, 0]], [0.72, [0, -0.06]], [0.86, [0, 0]], [0.94, [0, -0.015]], [1, [0, 0]]]]] },
  'yukselme':    { not: 'Gelen klip alttan yükselir', A: [['olcek', 'y', [[0, 100], [1, 92]]], ['opak', 'y', [[0.5, 100], [1, 40]]]], B: [['konum', 'y', [[0, [0, 1]], [1, [0, 0]]]]] },
  'sallanma':    { not: 'Gelen klip sarkaç gibi sallanıp durulur', B: [['aci', 'y', [[0, 14], [0.25, -9], [0.5, 5], [0.75, -2], [1, 0]]], ['olcek', 'y', [[0, 118], [1, 100]]]] },
  'firlat':      { not: 'Giden klip dönerek yukarı fırlar, yenisi yaklaşarak gelir', yon: true, A: [['konum', 'y', [[0, [0, 0]], [1, [0.2, -1.2]]]], ['aci', 'y', [[0, 0], [1, 35]]], ['bulanik', 'y', [[0.4, 0], [1, 40]]]], B: [['olcek', 'y', [[0, 140], [1, 100]]], ['bulanik', 'y', [[0, 30], [0.6, 0]]]] },
  'nabiz':       { not: 'Gelen klip kalp atışı gibi iki kez atar', B: [['olcek', 'y', [[0, 112], [0.25, 100], [0.45, 107], [0.7, 100], [1, 100]]]] },
  'titreme':     { not: 'Kesimin iki yanında hızlı titreme', A: [['konum', 's', [[0.5, [0, 0]], [0.6, [0.02, -0.01]], [0.7, [-0.02, 0.015]], [0.8, [0.015, 0.01]], [0.9, [-0.01, -0.015]]]]], B: [['konum', 's', [[0, [0.02, 0.01]], [0.1, [-0.015, -0.01]], [0.2, [0.01, 0.015]], [0.3, [-0.01, 0]], [0.4, [0, 0]]]]] },
  'flas-zoom':   { not: 'Kamera flaşı gibi yanıp söner, hafif içeri dalar', A: [['opak', 's', [[0.6, 100], [0.75, 35], [0.85, 100], [0.95, 20]]], ['olcek', 'y', [[0, 100], [1, 112]]]], B: [['opak', 's', [[0, 30], [0.12, 100], [0.22, 55], [0.32, 100]]], ['olcek', 'y', [[0, 112], [1, 100]]]] },
  'dondur-kucult': { not: 'Giden klip dönerek küçülür, yenisi dönerek büyür', yon: true, A: [['olcek', 'y', [[0, 100], [1, 0]]], ['aci', 'y', [[0, 0], [1, 270]]]], B: [['olcek', 'y', [[0, 0], [1, 100]]], ['aci', 'y', [[0, -270], [1, 0]]]] },
  'zoom-bulanik': { not: 'Hızla uzaklaşıp bulanıklaşır, yenisi netleşerek gelir', A: [['olcek', 'y', [[0, 100], [1, 60]]], ['bulanik', 'y', [[0, 0], [1, 90]]], ['opak', 'd', [[0.6, 100], [1, 0]]]], B: [['olcek', 'y', [[0, 150], [1, 100]]], ['bulanik', 'y', [[0, 90], [1, 0]]]] },
  'egim':        { not: 'Kamera yana eğilerek geçer', yon: true, A: [['aci', 'y', [[0, 0], [1, 12]]], ['olcek', 'y', [[0, 100], [1, 125]]], ['bulanik', 'y', [[0.5, 0], [1, 30]]]], B: [['aci', 'y', [[0, -12], [1, 0]]], ['olcek', 'y', [[0, 125], [1, 100]]], ['bulanik', 'y', [[0, 30], [0.5, 0]]]] },
  'geri-tep':    { not: 'Gelen klip içe çöküp geri teper', B: [['olcek', 'y', [[0, 85], [0.4, 108], [0.7, 97], [1, 100]]]] },
  'bulanik':     { not: 'Bulanıklaşarak geçer', A: [['bulanik', 'y', [[0, 0], [1, 80]]], ['olcek', 'y', [[0, 100], [1, 108]]]], B: [['bulanik', 'y', [[0, 80], [1, 0]]], ['olcek', 'y', [[0, 108], [1, 100]]]] }
};
GECIS['zoom-ici'] = GECIS['zoom'];

var BULANIK_AD = ['Gaussian Blur', 'Gauss Bulanıklığı', 'Gaussian Bulanıklığı', 'Gauss Bulanıklaştırma'];
var BULANIK_MATCH = 'AE.ADBE Gaussian Blur 2';
var DONUSTUR_AD = ['Transform', 'Dönüştür', 'Dönüştürme'];
var DONUSTUR_MATCH = 'AE.ADBE Geometry2';
var ARA = { y: 5, d: 0, s: 4 };

function komsular(s, x, izNo) {
  var ks = klipler(s.videoTracks[izNo || 0]), y = kare(s) / 2, A = null, B = null;
  for (var j = 0; j < ks.length; j++) {
    if (Math.abs(sn(ks[j].end) - x) < y) A = ks[j];
    if (Math.abs(sn(ks[j].start) - x) < y) B = ks[j];
  }
  return { A: A, B: B };
}

function qeKlip(s, klip, izNo) {
  var q = qeSekans(), iz = q.getVideoTrackAt(izNo || 0);
  for (var i = 0; i < iz.numItems; i++) {
    var it = iz.getItemAt(i);
    if (it && it.type !== 'Empty' && Math.abs(sn(it.start) - sn(klip.start)) < kare(s) / 2) return it;
  }
  return null;
}

// klipte efekt yoksa QE ile ekler; bileşeni döner (bulunamazsa null)
function efektEkle(s, klip, izNo, matchName, adlar) {
  var c = bilesen(klip, matchName);
  if (c) return c;
  app.enableQE();
  var it = qeKlip(s, klip, izNo), ef = null;
  if (!it) return null;
  for (var i = 0; i < adlar.length && !ef; i++) { try { ef = qe.project.getVideoEffectByName(adlar[i]); } catch (e) {} }
  if (!ef) return null;
  it.addVideoEffect(ef);
  return bilesen(klip, matchName);
}

// bileşende ada göre özellik; bulunamazsa sıra numarasına düşer
function ozellikAdla(c, adlar, yedekNo) {
  var p = c.properties;
  for (var i = 0; i < p.numItems; i++) for (var j = 0; j < adlar.length; j++) if (p[i].displayName === adlar[j]) return p[i];
  return yedekNo === undefined ? null : p[yedekNo];
}

// Dönüştür efekti: gerçek hareket bulanıklığı için deklanşör açısı açılır
function donustur(s, klip, izNo) {
  var c = efektEkle(s, klip, izNo, DONUSTUR_MATCH, DONUSTUR_AD);
  if (!c) return null;
  try {
    ozellikAdla(c, ['Use Composition\'s Shutter Angle', 'Kompozisyonun Deklanşör Açısını Kullan'], 9).setValue(false, true);
    ozellikAdla(c, ['Shutter Angle', 'Deklanşör Açısı'], 10).setValue(360, true);
  } catch (e) {}
  return c;
}

function ozellikAl(s, klip, ad, izNo, tr) {
  if (tr) {
    if (ad === 'olcek') return ozellikAdla(tr, ['Scale', 'Scale Height', 'Ölçek', 'Ölçek Yüksekliği'], 3);
    if (ad === 'konum') return ozellikAdla(tr, ['Position', 'Konum'], 1);
    if (ad === 'aci') return ozellikAdla(tr, ['Rotation', 'Döndürme'], 7);
  }
  if (ad === 'olcek') return hareket(klip, 1);
  if (ad === 'konum') return hareket(klip, 0);
  if (ad === 'aci') return hareket(klip, 4);
  if (ad === 'opak') { var o = bilesen(klip, 'AE.ADBE Opacity'); return o ? o.properties[0] : null; }
  if (ad === 'bulanik') { var g = efektEkle(s, klip, izNo, BULANIK_MATCH, BULANIK_AD); return g ? g.properties[0] : null; }
  return null;
}

function hareketli(egriler) {
  for (var i = 0; i < egriler.length; i++) if (egriler[i][0] === 'konum' || egriler[i][0] === 'aci' || egriler[i][0] === 'olcek') return true;
  return false;
}

// bir klibe tarifin eğrilerini uygular. t0: u=0 anı, t1: u=1 anı (sekans zamanı)
// bulanik: 'hareket' (Dönüştür efektiyle gerçek hareket bulanıklığı), 'gauss' ya da 'yok'
function egriUygula(s, klip, egriler, t0, t1, ayna, guc, izNo, bulanik) {
  var st = s.getSettings(), W = st.videoFrameWidth, H = st.videoFrameHeight, n = 0, tr = null;
  if (bulanik === 'hareket' && hareketli(egriler)) tr = donustur(s, klip, izNo);
  for (var i = 0; i < egriler.length; i++) {
    var ad = egriler[i][0], ara = ARA[egriler[i][1]], pts = egriler[i][2];
    if (ad === 'bulanik' && (bulanik === 'yok' || tr)) continue;
    var p = ozellikAl(s, klip, ad, izNo, tr);
    if (!p) continue;
    var taban = null;
    if (!p.isTimeVarying()) taban = p.getValue();
    else { try { taban = p.getValueAtTime(kz(klip, t0)); } catch (e) { taban = null; } }
    if (ad === 'olcek' && typeof taban !== 'number') taban = 100;
    if (ad === 'konum' && !(taban && taban.length === 2)) taban = [W / 2, H / 2];
    for (var j = 0; j < pts.length; j++) {
      var u = pts[j][0], v = pts[j][1], x = t0 + (t1 - t0) * u, deger;
      if (ad === 'olcek') deger = taban * (100 + (v - 100) * guc) / 100;
      else if (ad === 'konum') { var oranli = taban[0] <= 2 && taban[1] <= 2; deger = [taban[0] + v[0] * (oranli ? 1 : W) * ayna * guc, taban[1] + v[1] * (oranli ? 1 : H) * ayna * guc]; }
      else if (ad === 'aci') deger = v * ayna * guc;
      else deger = v;
      if (!p.isTimeVarying()) p.setTimeVarying(true);
      var t = kz(klip, x);
      p.addKey(t);
      p.setValueAtKey(t, deger, true);
      try { p.setInterpolationTypeAtKey(t, ara, true); } catch (e) {}
      n++;
    }
  }
  return { anahtar: n, bulaniklik: tr ? 'hareket' : bulanik };
}

K.gecis = function (a) {
  var s = sekans(), x = oturt(s, a.zaman), izNo = a.iz || 0, d = a.sure || 0.4, tur = String(a.tur || 'zoom').toLowerCase();
  var n = komsular(s, x, izNo);
  if (!n.A || !n.B) {
    bolIz(s, x, izNo);
    n = komsular(s, x, izNo);
  }
  if (!n.A || !n.B) throw new Error(x + '. saniyede iki klibin birleştiği bir kesim yok.');
  var A = n.A, B = n.B, f = kare(s);
  var dA = Math.min(d, sn(A.end) - sn(A.start) - f), dB = Math.min(d, sn(B.end) - sn(B.start) - f);
  var tarif = GECIS[tur];
  if (tarif) {
    var ayna = tarif.yon && (a.yon === 'sol' || a.yon === 'yukari') ? -1 : 1, guc = a.guc || 1, bul = a.bulaniklik || 'hareket', k = 0, sA = null, sB = null;
    if (tarif.A) { sA = egriUygula(s, A, tarif.A, x - dA, x - f, ayna, guc, izNo, bul); k += sA.anahtar; }
    if (tarif.B) { sB = egriUygula(s, B, tarif.B, x, x + dB, ayna, guc, izNo, bul); k += sB.anahtar; }
    return { tur: tur, zaman: x, sure: d, anahtarKare: k, bulaniklik: (sA || sB).bulaniklik, klipler: [A.name, B.name] };
  }
  // Premiere'in hazır geçişi
  var hedef = qeKlip(s, B, izNo);
  var tr = hazirGecis(tur);
  if (!tr) throw new Error('Geçiş bulunamadı: ' + tur + '. gecis_listesi ile adları gör.');
  if (!hedef) throw new Error('QE klibi bulunamadı.');
  hedef.addTransition(tr, true, zamanKodu(s, d));
  return { tur: tur, zaman: x, sure: d, hazir: true };
};

var ESANLAM = {
  'cross dissolve': ['Cross Dissolve', 'Çapraz Erime', 'Çapraz Çözülme'],
  'dip to black': ['Dip to Black', 'Siyaha Geçiş', 'Siyaha Erime'],
  'dip to white': ['Dip to White', 'Beyaza Geçiş', 'Beyaza Erime'],
  'film dissolve': ['Film Dissolve', 'Film Erimesi', 'Film Çözülmesi'],
  'push': ['Push', 'İtme', 'İt'],
  'flas': ['Dip to White', 'Beyaza Geçiş', 'Beyaza Erime'],
  'flas-siyah': ['Dip to Black', 'Siyaha Geçiş', 'Siyaha Erime']
};

function hazirGecis(ad) {
  app.enableQE();
  var adaylar = ESANLAM[String(ad).toLowerCase()] || [ad];
  for (var i = 0; i < adaylar.length; i++) {
    try { var t = qe.project.getVideoTransitionByName(adaylar[i]); if (t) return t; } catch (e) {}
  }
  return null;
}

K.gecisListesi = function () {
  app.enableQE();
  var l = [];
  try { l = qe.project.getVideoTransitionList(); } catch (e) {}
  var out = []; for (var i = 0; i < l.length; i++) out.push(String(l[i]));
  var ozel = [];
  for (var ad in GECIS) if (GECIS.hasOwnProperty(ad) && ad !== 'zoom-ici') ozel.push({ ad: ad, aciklama: GECIS[ad].not, yonlu: !!GECIS[ad].yon });
  return { ozel: ozel, hazir: out };
};

K.isaret = function (a) {
  var s = sekans(), l = a.isaretler || [a], n = 0;
  for (var i = 0; i < l.length; i++) {
    var m = s.markers.createMarker(l[i].zaman);
    if (l[i].ad) m.name = l[i].ad;
    if (l[i].not) m.comments = l[i].not;
    if (l[i].son) m.end = zamanYap(l[i].son);
    if (l[i].renk !== undefined) { try { m.setColorByIndex(l[i].renk); } catch (e) {} }
    n++;
  }
  return { eklenen: n };
};

K.oynatmaKafasi = function (a) {
  var s = sekans();
  s.setPlayerPosition(zamanYap(a.zaman).ticks);
  return { zaman: a.zaman };
};

// SRT dosyasını içe alıp altyazı izi oluşturur
K.altyaziEkle = function (a) {
  var s = sekans(), dosya = new File(a.srt);
  if (!dosya.exists) throw new Error('SRT dosyası yok: ' + a.srt);
  var kok = app.project.rootItem;
  app.project.importFiles([dosya.fsName], true, kok, false);
  var oge = null;
  for (var i = kok.children.numItems - 1; i >= 0; i--) {
    if (kok.children[i].name === dosya.name) { oge = kok.children[i]; break; }
  }
  if (!oge) throw new Error('SRT projeye alınamadı.');
  var bicim = typeof Sequence !== 'undefined' && Sequence.CAPTION_FORMAT_SUBTITLE !== undefined ? Sequence.CAPTION_FORMAT_SUBTITLE : 'Subtitle';
  s.createCaptionTrack(oge, a.bas || 0, bicim);
  return { altyazi: dosya.name };
};

// dosyayı projeye alır (zaten varsa tekrar almaz), proje öğesini döner
function iceAl(yol) {
  var dosya = new File(yol);
  if (!dosya.exists) throw new Error('Dosya yok: ' + yol);
  var kok = app.project.rootItem, i;
  for (i = kok.children.numItems - 1; i >= 0; i--) if (kok.children[i].name === dosya.name) return kok.children[i];
  app.project.importFiles([dosya.fsName], true, kok, false);
  for (i = kok.children.numItems - 1; i >= 0; i--) if (kok.children[i].name === dosya.name) return kok.children[i];
  throw new Error('Dosya projeye alınamadı: ' + dosya.name);
}

// grafik (şeffaf video) üst izlere yerleşir: verilen izden başlayıp o aralıkta boş olan ilk ize
function bosIz(s, ilk, x, son) {
  var y = kare(s) / 2;
  for (var izNo = ilk; izNo < s.videoTracks.numTracks; izNo++) {
    var iz = s.videoTracks[izNo], dolu = false, ks = klipler(iz);
    if (kilitli(iz)) continue;
    for (var j = 0; j < ks.length; j++) if (sn(ks[j].end) - y > x && sn(ks[j].start) + y < son) dolu = true;
    if (!dolu) return izNo;
  }
  return -1;
}

K.grafikEkle = function (a) {
  var s = sekans(), x = oturt(s, a.zaman || 0), son = x + (a.sure || 0), oge = iceAl(a.dosya), ilk = a.iz || 1;
  var izNo = bosIz(s, ilk, x, son);
  if (izNo < 0) {
    // üstte yeni video izi aç
    try { app.enableQE(); qeSekans().addTracks(1, s.videoTracks.numTracks, 0); } catch (e) {}
    izNo = bosIz(s, ilk, x, son);
  }
  if (izNo < 0) throw new Error('Grafik için boş video izi yok (V' + (ilk + 1) + ' ve üstü dolu). Sekansa bir video izi ekleyip yeniden dene.');
  s.videoTracks[izNo].overwriteClip(oge, zamanYap(x));
  return { iz: 'V' + (izNo + 1), bas: x, son: son, dosya: oge.name };
};

var LUMETRI_AD = ['Lumetri Color', 'Lumetri Renk', 'Lumetri Rengi'];
var LUMETRI_MATCH = 'AE.ADBE Lumetri';

// aralıktaki kliplere Lumetri ekler ve ayarları yazar. a.ayar: { Saturation: 108, ... }, a.adlar: { Saturation: ['Saturation','Doygunluk'] }
K.renk = function (a) {
  var s = sekans(), izNo = a.iz || 0;
  var bas = a.bas === undefined ? 0 : a.bas, son = a.son === undefined ? sn(s.end) + 1 : a.son;
  var L = araliktakiler(s, bas, son, izNo);
  if (!L.length) throw new Error('Bu aralıkta klip yok.');
  var yazilan = {}, bulunamayan = {}, n = 0;
  for (var i = 0; i < L.length; i++) {
    var c = efektEkle(s, L[i], izNo, LUMETRI_MATCH, LUMETRI_AD);
    if (!c) throw new Error('Lumetri Renk efekti eklenemedi.');
    n++;
    for (var k in a.ayar) {
      if (!a.ayar.hasOwnProperty(k)) continue;
      var p = ozellikAdla(c, a.adlar[k] || [k]);
      if (!p) { bulunamayan[k] = 1; continue; }
      try { if (p.isTimeVarying()) p.setTimeVarying(false); p.setValue(a.ayar[k], true); yazilan[k] = a.ayar[k]; } catch (e) { bulunamayan[k] = 1; }
    }
  }
  var b = []; for (var kk in bulunamayan) if (bulunamayan.hasOwnProperty(kk)) b.push(kk);
  return { klipSayisi: n, yazilan: yazilan, bulunamayan: b };
};

function bosSesIzi(s, ilk, x, son) {
  var y = kare(s) / 2;
  for (var izNo = ilk; izNo < s.audioTracks.numTracks; izNo++) {
    var iz = s.audioTracks[izNo], dolu = false, ks = klipler(iz);
    if (kilitli(iz)) continue;
    for (var j = 0; j < ks.length; j++) if (sn(ks[j].end) - y > x && sn(ks[j].start) + y < son) dolu = true;
    if (!dolu) return izNo;
  }
  return -1;
}

// ses efekti / müzik dosyasını A2 ve üstündeki ilk boş ize koyar
K.sesEkle = function (a) {
  var s = sekans(), x = Math.max(0, oturt(s, a.zaman || 0)), son = x + (a.sure || 0), oge = iceAl(a.dosya), ilk = a.iz === undefined ? 1 : a.iz;
  var izNo = bosSesIzi(s, ilk, x, son);
  if (izNo < 0) {
    try { app.enableQE(); qeSekans().addTracks(0, 0, 1); } catch (e) {}
    izNo = bosSesIzi(s, ilk, x, son);
  }
  if (izNo < 0) throw new Error('Ses için boş ses izi yok (A' + (ilk + 1) + ' ve üstü dolu). Bir ses izi ekleyip yeniden dene.');
  s.audioTracks[izNo].overwriteClip(oge, zamanYap(x));
  return { iz: 'A' + (izNo + 1), bas: x, son: son, dosya: oge.name };
};

// Premiere'de Ses Düzeyi (Level) değeri dB değil: 0 dB = 10^(-15/20)
function dbDeger(db) { return Math.pow(10, (db - 15) / 20); }

// bir ses izindeki kliplerin düzeyine anahtar kare yazar. a.noktalar: [[saniye, dB], ...] (sekans zamanı)
// a.sabit: anahtar kare yerine tek düzey (dB), klip başına a.klipDb: [{bas, db}]
K.sesDuzeyi = function (a) {
  var s = sekans(), iz = s.audioTracks[a.iz || 0];
  if (!iz) throw new Error('Ses izi yok: A' + ((a.iz || 0) + 1));
  var ks = klipler(iz), n = 0, y = kare(s) / 2;
  for (var i = 0; i < ks.length; i++) {
    var v = bilesen(ks[i], 'AE.ADBE Volume');
    if (!v) continue;
    var p = v.properties[0], kb = sn(ks[i].start), ke = sn(ks[i].end);
    if (a.klipDb) {
      for (var j = 0; j < a.klipDb.length; j++) if (Math.abs(a.klipDb[j].bas - kb) < y) {
        if (p.isTimeVarying()) p.setTimeVarying(false);
        p.setValue(dbDeger(a.klipDb[j].db), true); n++;
      }
      continue;
    }
    var icinde = [];
    for (var k = 0; k < a.noktalar.length; k++) if (a.noktalar[k][0] >= kb - y && a.noktalar[k][0] <= ke + y) icinde.push(a.noktalar[k]);
    if (!icinde.length) continue;
    if (!p.isTimeVarying()) p.setTimeVarying(true);
    for (k = 0; k < icinde.length; k++) {
      var t = kz(ks[i], Math.min(ke, Math.max(kb, icinde[k][0])));
      p.addKey(t); p.setValueAtKey(t, dbDeger(icinde[k][1]), true); n++;
    }
  }
  return { anahtar: n };
};

// istenen anda vuruşlu kamera sarsıntısı (kesmeden, o andaki klibe anahtar kare)
K.sarsinti = function (a) {
  var s = sekans(), x = oturt(s, a.zaman || 0), d = a.sure || 0.4, izNo = a.iz || 0;
  var L = araliktakiler(s, x, x + d, izNo);
  if (!L.length) throw new Error(x + '. saniyede klip yok.');
  var n = 0;
  for (var i = 0; i < L.length; i++) {
    var b = Math.max(x, sn(L[i].start)), e = Math.min(x + d, sn(L[i].end) - kare(s));
    var u0 = (b - x) / d, u1 = (e - x) / d;
    if (e <= b) continue;
    // parçaya düşen kısmı tarifin o aralığıyla uygula
    var eg = [['konum', 'y', [[0, [0.035, -0.025]], [0.12, [-0.03, 0.02]], [0.25, [0.025, 0.02]], [0.4, [-0.018, -0.012]], [0.6, [0.008, 0.006]], [1, [0, 0]]]],
      ['aci', 'y', [[0, 2.2], [0.15, -1.8], [0.35, 1], [0.6, -0.4], [1, 0]]], ['olcek', 'y', [[0, 108], [1, 100]]]];
    var kes = [];
    for (var j = 0; j < eg.length; j++) {
      var pts = [];
      for (var q = 0; q < eg[j][2].length; q++) { var uu = eg[j][2][q][0]; if (uu >= u0 - 1e-6 && uu <= u1 + 1e-6) pts.push([(uu - u0) / Math.max(1e-6, u1 - u0), eg[j][2][q][1]]); }
      if (pts.length) kes.push([eg[j][0], eg[j][1], pts]);
    }
    n += egriUygula(s, L[i], kes, b, e, 1, a.guc || 1, izNo, 'yok').anahtar;
  }
  return { zaman: x, sure: d, anahtarKare: n };
};

// Konum değeri: yeni Premiere 0-1 oran, eskisi piksel kullanır
function konumYaz(klip, fx, fy, W, H) {
  var p = hareket(klip, 0), v = p.getValue(), oranli = v && v[0] <= 2 && v[1] <= 2;
  if (p.isTimeVarying()) p.setTimeVarying(false);
  p.setValue(oranli ? [fx, fy] : [fx * W, fy * H], true);
}
function olcekYaz(klip, o) { var p = hareket(klip, 1); if (p.isTimeVarying()) p.setTimeVarying(false); p.setValue(o, true); }

// hız: aralıktaki klipler (V ve altındaki ses) hızlandırılır/yavaşlatılır, ters çevrilebilir
K.hiz = function (a) {
  var s = sekans(), bas = oturt(s, a.bas), son = oturt(s, a.son), oran = (a.hiz || 100) / 100, izNo = a.iz || 0, n = 0;
  if (son <= bas) throw new Error('Hız aralığı geçersiz.');
  app.enableQE();
  bolHepsi(s, bas); bolHepsi(s, son);
  n = hizVer(s, izNo, bas, son, oran, !!a.ters);
  if (!n) throw new Error('Bu aralıkta klip yok.');
  return { hiz: Math.round(oran * 100), ters: !!a.ters, klip: n, yeniSure: Math.round((son - bas) / oran * 100) / 100 };
};

// çoklu ekran: V1 ve V2'deki çekimleri aynı anda gösterir
K.coklu = function (a) {
  var s = sekans(), st = s.getSettings(), W = st.videoFrameWidth, H = st.videoFrameHeight, bas = oturt(s, a.bas), son = oturt(s, a.son), duzen = a.duzen || 'yan-yana';
  var D = {
    'yan-yana': [[0.25, 0.5, 50], [0.75, 0.5, 50]],
    'ust-alt': [[0.5, 0.25, 50], [0.5, 0.75, 50]],
    'kose': [[0.5, 0.5, 100], [0.79, 0.77, 32]]
  }[duzen];
  if (!D) throw new Error('Düzen yok: ' + duzen);
  var n = 0;
  for (var izNo = 0; izNo < 2; izNo++) {
    bolIz(s, bas, izNo); bolIz(s, son, izNo);
    var L = araliktakiler(s, bas, son, izNo);
    if (!L.length) throw new Error('V' + (izNo + 1) + ' izinde ' + bas + '–' + son + ' aralığında klip yok. Çoklu ekran için iki çekimi V1 ve V2’ye üst üste koy.');
    for (var i = 0; i < L.length; i++) { konumYaz(L[i], D[izNo][0], D[izNo][1], W, H); olcekYaz(L[i], D[izNo][2]); n++; }
  }
  return { duzen: duzen, klip: n };
};

// format değiştir: sekansın kopyasını yeni boyutta açar, görüntüyü kadraja sığdırır (doldurur)
K.reframe = function (a) {
  var s = sekans(), st = s.getSettings(), W0 = st.videoFrameWidth, H0 = st.videoFrameHeight, ad = s.name, once = app.project.sequences.numSequences;
  s.clone();
  var yeni = null;
  for (var i = app.project.sequences.numSequences - 1; i >= once - 1 && i >= 0; i--) {
    var q = app.project.sequences[i];
    if (q.sequenceID !== s.sequenceID && q.name.indexOf(ad) === 0) { yeni = q; break; }
  }
  if (!yeni) throw new Error('Sekans kopyalanamadı.');
  yeni.name = ad + ' · ' + a.etiket;
  var ys = yeni.getSettings();
  ys.videoFrameWidth = a.genislik; ys.videoFrameHeight = a.yukseklik;
  yeni.setSettings(ys);
  var olcek = Math.max(a.genislik / W0, a.yukseklik / H0) * 100, n = 0;
  for (var v = 0; v < yeni.videoTracks.numTracks; v++) {
    var ks = klipler(yeni.videoTracks[v]);
    for (var j = 0; j < ks.length; j++) {
      try { konumYaz(ks[j], 0.5, 0.5, a.genislik, a.yukseklik); if (v === 0) olcekYaz(ks[j], Math.round(olcek * 10) / 10); n++; } catch (e) {}
    }
  }
  app.project.openSequence(yeni.sequenceID);
  return { sekans: yeni.name, genislik: a.genislik, yukseklik: a.yukseklik, olcek: Math.round(olcek), klip: n };
};

// oynatma kafasındaki kareyi PNG olarak dışa aktarır (efektler dahil)
K.kareDisa = function (a) {
  var s = sekans();
  s.setPlayerPosition(String(Math.round(oturt(s, a.zaman) * 254016000000)));
  app.enableQE();
  var q = qeSekans();
  q.exportFramePNG(q.CTI.timecode, a.yol);
  return { yol: a.yol };
};

// podcast: her çekim aralığında yalnızca konuşanın kamerası açık kalır
K.kameraSec = function (a) {
  var s = sekans(), izNolar = a.izler, i, j;
  for (i = 0; i < a.parcalar.length; i++) for (j = 0; j < izNolar.length; j++) { bolIz(s, a.parcalar[i].bas, izNolar[j]); }
  var n = 0, y = kare(s) / 2;
  for (j = 0; j < izNolar.length; j++) {
    var ks = klipler(s.videoTracks[izNolar[j]]);
    for (var k = 0; k < ks.length; k++) {
      var orta = (sn(ks[k].start) + sn(ks[k].end)) / 2, acik = false;
      for (i = 0; i < a.parcalar.length; i++) if (orta >= a.parcalar[i].bas - y && orta < a.parcalar[i].son + y) { acik = a.parcalar[i].video === izNolar[j]; break; }
      ks[k].disabled = !acik; n++;
    }
  }
  return { cekim: a.parcalar.length, klip: n };
};

function hizVer(s, izNo, bas, son, oran, ters) {
  var q = qeSekans(), izler2 = [q.getVideoTrackAt(izNo), q.getAudioTrackAt(izNo)], n = 0, y = kare(s) / 2;
  for (var k = 0; k < izler2.length; k++) {
    var iz = izler2[k]; if (!iz) continue;
    for (var i = iz.numItems - 1; i >= 0; i--) {
      var it = iz.getItemAt(i);
      if (!it || it.type === 'Empty') continue;
      var b = sn(it.start), e = sn(it.end);
      if (b >= bas - y && e <= son + y) { it.setSpeed(oran, '', ters, true, true); n++; }
    }
  }
  return n;
}

// hız rampası: aralık parçalara bölünür, her parçaya eğriye göre hız verilir (sondan başa, kayma bozmasın)
var RAMPA = {
  'yavasla-hizlan': function (u, a, b) { return 1 - (1 - a) * Math.sin(Math.PI * u); },
  'hizli-yavas-hizli': function (u, a, b) { return a + (b - a) * (1 - Math.sin(Math.PI * u)); },
  'yavasla': function (u, a, b) { return 1 - (1 - a) * u * u * (3 - 2 * u); },
  'hizlan': function (u, a, b) { return 1 + (b - 1) * u * u * (3 - 2 * u); }
};
K.hizRampa = function (a) {
  var s = sekans(), bas = oturt(s, a.bas), son = oturt(s, a.son), izNo = a.iz || 0, n = a.parca || 8, f = RAMPA[a.egri || 'yavasla-hizlan'];
  if (!f) throw new Error('Rampa yok: ' + a.egri);
  if (son <= bas) throw new Error('Aralık geçersiz.');
  app.enableQE();
  var sinir = [], i;
  for (i = 0; i <= n; i++) sinir.push(oturt(s, bas + (son - bas) * i / n));
  for (i = 0; i <= n; i++) bolHepsi(s, sinir[i]);
  var hizlar = [], yeni = 0, klip = 0;
  for (i = n - 1; i >= 0; i--) {
    if (sinir[i + 1] <= sinir[i]) continue;
    var o = Math.max(0.1, f((i + 0.5) / n, (a.enYavas || 30) / 100, (a.enHizli || 250) / 100));
    o = Math.round(o * 100) / 100;
    klip += hizVer(s, izNo, sinir[i], sinir[i + 1], o, false);
    hizlar.unshift(Math.round(o * 100));
    yeni += (sinir[i + 1] - sinir[i]) / o;
  }
  if (!klip) throw new Error('Bu aralıkta klip yok.');
  return { egri: a.egri || 'yavasla-hizlan', parca: hizlar.length, hizlar: hizlar, eskiSure: Math.round((son - bas) * 100) / 100, yeniSure: Math.round(yeni * 100) / 100 };
};

// klip giriş / çıkış animasyonları (u: 0 başlangıç, 1 yerine oturmuş)
var ANIM = {
  'sola-kay':  { not: 'Sağdan kayarak gelir', e: [['konum', 'y', [[0, [1, 0]], [1, [0, 0]]]], ['opak', 'd', [[0, 0], [0.3, 100]]]] },
  'saga-kay':  { not: 'Soldan kayarak gelir', e: [['konum', 'y', [[0, [-1, 0]], [1, [0, 0]]]], ['opak', 'd', [[0, 0], [0.3, 100]]]] },
  'yuksel':    { not: 'Alttan yükselir', e: [['konum', 'y', [[0, [0, 0.25]], [1, [0, 0]]]], ['opak', 'y', [[0, 0], [0.6, 100]]]] },
  'dus':       { not: 'Yukarıdan düşüp seker', e: [['konum', 'd', [[0, [0, -0.6]], [0.55, [0, 0]], [0.72, [0, -0.05]], [0.86, [0, 0]], [1, [0, 0]]]]] },
  'buyu':      { not: 'Küçükten büyüyüp oturur', e: [['olcek', 'y', [[0, 0], [0.7, 108], [1, 100]]], ['opak', 'd', [[0, 0], [0.2, 100]]]] },
  'zipla':     { not: 'Zıplayarak gelir', e: [['olcek', 'y', [[0, 60], [0.5, 112], [0.75, 96], [1, 100]]], ['opak', 'd', [[0, 0], [0.25, 100]]]] },
  'don':       { not: 'Dönerek büyür', e: [['aci', 'y', [[0, -180], [1, 0]]], ['olcek', 'y', [[0, 0], [1, 100]]]] },
  'yaklas':    { not: 'Yakından bulanık gelip netleşir', e: [['olcek', 'y', [[0, 140], [1, 100]]], ['opak', 'y', [[0, 0], [0.5, 100]]], ['bulanik', 'y', [[0, 50], [1, 0]]]] },
  'sallan':    { not: 'Sarkaç gibi sallanıp durur', e: [['aci', 'y', [[0, 14], [0.3, -8], [0.6, 4], [1, 0]]], ['opak', 'd', [[0, 0], [0.2, 100]]]] },
  'belir':     { not: 'Yavaşça belirir', e: [['opak', 'y', [[0, 0], [1, 100]]]] }
};
function tersEgri(egriler) {
  var c = [];
  for (var i = 0; i < egriler.length; i++) {
    var p = [], e = egriler[i][2];
    for (var j = e.length - 1; j >= 0; j--) p.push([1 - e[j][0], e[j][1]]);
    c.push([egriler[i][0], egriler[i][1], p]);
  }
  return c;
}
function egriliAra(egriler, ara) {
  if (!ara) return egriler;
  var c = [];
  for (var i = 0; i < egriler.length; i++) c.push([egriler[i][0], ara, egriler[i][2]]);
  return c;
}
K.anim = function (a) {
  var s = sekans(), izNo = a.iz === undefined ? 1 : a.iz, tarif = ANIM[a.tur];
  if (!tarif) throw new Error('Animasyon yok: ' + a.tur);
  var klip = klipBul(s, a.zaman, izNo);
  if (!klip) throw new Error('V' + (izNo + 1) + ' izinde ' + a.zaman + '. saniyede klip yok.');
  var kb = sn(klip.start), ke = sn(klip.end), d = Math.min(a.sure || 0.5, (ke - kb) / 2), yon = a.yon || 'giris', n = 0;
  var egr = egriliAra(tarif.e, a.egri);
  if (yon === 'giris' || yon === 'ikisi') n += egriUygula(s, klip, egr, kb, kb + d, 1, a.guc || 1, izNo, 'gauss').anahtar;
  if (yon === 'cikis' || yon === 'ikisi') n += egriUygula(s, klip, tersEgri(egr), ke - kare(s) - d, ke - kare(s), 1, a.guc || 1, izNo, 'gauss').anahtar;
  return { tur: a.tur, yon: yon, iz: 'V' + (izNo + 1), bas: kb, son: ke, anahtarKare: n };
};
K.animListesi = function () {
  var l = [];
  for (var k in ANIM) if (ANIM.hasOwnProperty(k)) l.push({ ad: k, not: ANIM[k].not });
  return l;
};

// takip: klibin konumunu noktalara göre kaydırır (noktalar: [[t, dx, dy]] kare oranı)
K.takipUygula = function (a) {
  var s = sekans(), st = s.getSettings(), W = st.videoFrameWidth, H = st.videoFrameHeight, izNo = a.iz === undefined ? 1 : a.iz;
  var klip = klipBul(s, a.bas, izNo);
  if (!klip) throw new Error('V' + (izNo + 1) + ' izinde ' + a.bas + '. saniyede takip edilecek klip yok (önce yazı ya da grafik koy).');
  var p = hareket(klip, 0), v = p.isTimeVarying() ? null : p.getValue();
  if (!v || v.length !== 2) v = [0.5, 0.5];
  var oranli = v[0] <= 2 && v[1] <= 2, n = 0, ke = sn(klip.end);
  if (p.isTimeVarying()) p.setTimeVarying(false);
  for (var i = 0; i < a.noktalar.length; i++) {
    var t = a.noktalar[i][0];
    if (t < sn(klip.start) || t > ke) continue;
    anahtar(p, klip, t, [v[0] + a.noktalar[i][1] * (oranli ? 1 : W), v[1] + a.noktalar[i][2] * (oranli ? 1 : H)], 'd');
    n++;
  }
  return { iz: 'V' + (izNo + 1), anahtarKare: n };
};

function cutloomCalistir(json) {
  try {
    var istek = CJ.oku(json), f = K[istek.islem];
    if (!f) throw new Error('Bilinmeyen komut: ' + istek.islem);
    return CJ.yaz({ ok: true, sonuc: f(istek.arg || {}) });
  } catch (e) {
    return CJ.yaz({ ok: false, hata: (e && e.message) ? e.message : String(e) });
  }
}

function cutloomSurum() {
  return CJ.yaz({ premiere: app.version, proje: app.project ? app.project.name : null });
}
