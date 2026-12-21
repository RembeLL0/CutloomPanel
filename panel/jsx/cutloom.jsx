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
  if (yumusak) { try { ozellik.setInterpolationTypeAtKey(t, 5, true); } catch (e) {} }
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
    if (!ilk) anahtar(sc, k, kb, deger(kb), true);
    for (var n = 0; n < noktalar.length; n++) {
      var x = noktalar[n][0];
      if (x >= kb - 1e-6 && x <= ke + 1e-6) anahtar(sc, k, x, noktalar[n][1], true);
    }
    if (!son_) anahtar(sc, k, ke, deger(ke), true);
  }
  return { tur: 'yumusak', klipSayisi: L.length, olcek: olcek };
};

// kesim noktasında geçiş. Kendi geçişlerimiz anahtar kareyle yapılır;
// diğer adlar Premiere'in hazır geçişlerinden aranır.
var OZEL = { zoom: 1, whip: 1, spin: 1, kayma: 1 };

function komsular(s, x, izNo) {
  var ks = klipler(s.videoTracks[izNo || 0]), y = kare(s) / 2, A = null, B = null;
  for (var j = 0; j < ks.length; j++) {
    if (Math.abs(sn(ks[j].end) - x) < y) A = ks[j];
    if (Math.abs(sn(ks[j].start) - x) < y) B = ks[j];
  }
  return { A: A, B: B };
}

K.gecis = function (a) {
  var s = sekans(), x = oturt(s, a.zaman), izNo = a.iz || 0, d = a.sure || 0.4, tur = a.tur || 'zoom';
  var n = komsular(s, x, izNo);
  if (!n.A || !n.B) {
    bolIz(s, x, izNo);
    n = komsular(s, x, izNo);
  }
  if (!n.A || !n.B) throw new Error(x + '. saniyede iki klibin birleştiği bir kesim yok.');
  var A = n.A, B = n.B, st = s.getSettings(), W = st.videoFrameWidth, H = st.videoFrameHeight;
  var dA = Math.min(d, sn(A.end) - sn(A.start)), dB = Math.min(d, sn(B.end) - sn(B.start));
  var g = a.guc || 1;
  if (OZEL[tur]) {
    if (tur === 'zoom') {
      var z = 100 + 60 * g;
      anahtar(hareket(A, 1), A, x - dA, 100, true); anahtar(hareket(A, 1), A, x - kare(s), z, true);
      anahtar(hareket(B, 1), B, x, z, true); anahtar(hareket(B, 1), B, x + dB, 100, true);
    } else if (tur === 'whip' || tur === 'kayma') {
      var yon = a.yon === 'sag' ? 1 : -1, m = W * (tur === 'whip' ? 1 : 1) * yon;
      var c = [W / 2, H / 2];
      anahtar(hareket(A, 0), A, x - dA, [c[0], c[1]], true); anahtar(hareket(A, 0), A, x - kare(s), [c[0] + m, c[1]], true);
      anahtar(hareket(B, 0), B, x, [c[0] - m, c[1]], true); anahtar(hareket(B, 0), B, x + dB, [c[0], c[1]], true);
      if (tur === 'whip') {
        anahtar(hareket(A, 1), A, x - dA, 100, true); anahtar(hareket(A, 1), A, x - kare(s), 115, true);
        anahtar(hareket(B, 1), B, x, 115, true); anahtar(hareket(B, 1), B, x + dB, 100, true);
      }
    } else if (tur === 'spin') {
      var aci = 180 * g * (a.yon === 'sol' ? -1 : 1);
      anahtar(hareket(A, 4), A, x - dA, 0, true); anahtar(hareket(A, 4), A, x - kare(s), aci, true);
      anahtar(hareket(A, 1), A, x - dA, 100, true); anahtar(hareket(A, 1), A, x - kare(s), 130, true);
      anahtar(hareket(B, 4), B, x, -aci, true); anahtar(hareket(B, 4), B, x + dB, 0, true);
      anahtar(hareket(B, 1), B, x, 130, true); anahtar(hareket(B, 1), B, x + dB, 100, true);
    }
    return { tur: tur, zaman: x, sure: d, klipler: [A.name, B.name] };
  }
  // Premiere'in hazır geçişi
  var q = qeSekans(), qiz = q.getVideoTrackAt(izNo), hedef = null;
  for (var i = 0; i < qiz.numItems; i++) {
    var it = qiz.getItemAt(i);
    if (it && it.type !== 'Empty' && Math.abs(sn(it.start) - x) < kare(s)) { hedef = it; break; }
  }
  var tr = hazirGecis(tur);
  if (!tr) throw new Error('Geçiş bulunamadı: ' + tur + '. gecisListesi komutuyla adları gör.');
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
  'flas': ['Dip to White', 'Beyaza Geçiş', 'Beyaza Erime']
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
  return { ozel: ['zoom', 'whip', 'spin', 'kayma'], hazir: out };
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
