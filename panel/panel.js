// Cutloom paneli: menüler + asistan. Premiere komutlarını çalıştırır, araçları Cutloom servisine yaptırır.
(function () {
  'use strict';
  var PORT = window.CUTLOOM_PORT || 47160;
  var HUB = 'http://127.0.0.1:' + PORT;
  var $ = function (id) { return document.getElementById(id); };
  var ws = null, sira = 0, bekleyen = {}, aktif = 0, merkez = {}, durum = null;
  var depo = window.localStorage;

  // ---------- yardımcılar ----------
  function el(etiket, sinif, metin) {
    var e = document.createElement(etiket);
    if (sinif) e.className = sinif;
    if (metin !== undefined) e.textContent = metin;
    return e;
  }
  function premiere(kod, cb) {
    if (window.__adobe_cep__) window.__adobe_cep__.evalScript(kod, cb || function () {});
    else if (cb) cb(JSON.stringify({ ok: false, hata: 'Panel Premiere dışında açık' }));
  }
  function komut(islem, arg) {
    return new Promise(function (coz, red) {
      var istek = JSON.stringify({ islem: islem, arg: arg || {} });
      premiere('cutloomCalistir(' + JSON.stringify(istek) + ')', function (r) {
        var o; try { o = JSON.parse(r); } catch (e) { return red(new Error('Premiere yanıtı okunamadı')); }
        o.ok ? coz(o.sonuc) : red(new Error(o.hata));
      });
    });
  }
  var bildirimZaman = null;
  function bildirim(metin, tur) {
    var b = $('bildirim');
    b.textContent = metin;
    b.className = 'goster ' + (tur || '');
    clearTimeout(bildirimZaman);
    if (tur) bildirimZaman = setTimeout(function () { b.className = ''; }, tur === 'hata' ? 6000 : 2600);
  }
  function saat() { var t = new Date(); return ('0' + t.getHours()).slice(-2) + ':' + ('0' + t.getMinutes()).slice(-2); }
  function kayitSatir(metin, tur) {
    $('son-kayit').textContent = metin;
    ['kayit', 'kayit-tam'].forEach(function (id) {
      var k = $(id), d = el('div', 'satir ' + (tur || 'bilgi'));
      d.appendChild(el('time', '', saat())); d.appendChild(el('span', '', metin));
      k.appendChild(d);
      while (k.childNodes.length > 200) k.removeChild(k.firstChild);
      k.scrollTop = k.scrollHeight;
    });
  }
  function altDurum() {
    $('alt').className = aktif > 0 ? 'calisiyor' : ws && ws.readyState === 1 ? 'acik' : '';
  }
  function zamanKodu(t, fps) {
    fps = fps || 25; t = Math.max(0, t || 0);
    var f = Math.round(t * fps), k = Math.round(fps);
    var p = function (n) { return ('0' + n).slice(-2); };
    return p(Math.floor(f / (3600 * k))) + ':' + p(Math.floor(f / (60 * k)) % 60) + ':' + p(Math.floor(f / k) % 60) + ':' + p(f % k);
  }
  // her output kendi kaydırıcısının değerini gösterir
  function ciktilar() {
    Array.prototype.forEach.call(document.querySelectorAll('output[data-icin]'), function (o) {
      var g = $(o.getAttribute('data-icin'));
      var yaz = function () { o.textContent = o.hasAttribute('data-yuzde') ? Math.round(g.value * 100) + '%' : g.value + (o.getAttribute('data-birim') || ''); };
      g.addEventListener('input', yaz); yaz();
    });
  }
  function hepsi(secici, fn) { Array.prototype.forEach.call(document.querySelectorAll(secici), fn); }

  // ---------- servis bağlantısı ----------
  function istek(tip, veri, sure) {
    return new Promise(function (coz, red) {
      if (!ws || ws.readyState !== 1) return red(new Error('Cutloom servisi bağlı değil.'));
      var id = 'p' + (++sira);
      var m = { tip: tip, id: id };
      for (var k in veri) m[k] = veri[k];
      var z = setTimeout(function () { delete bekleyen[id]; red(new Error('Yanıt gelmedi.')); }, sure || 600000);
      bekleyen[id] = { coz: coz, red: red, z: z };
      ws.send(JSON.stringify(m));
    });
  }
  function arac(ad, arg) { return istek('arac', { ad: ad, arg: arg || {} }); }

  // panelden servisi başlat (Claude açık değilken düğmeler çalışsın)
  var servisDenendi = 0;
  function servisBaslat() {
    var req = (window.cep_node && window.cep_node.require) || window.require;
    if (!req || Date.now() - servisDenendi < 30000) return;
    servisDenendi = Date.now();
    try {
      var fs = req('fs'), path = req('path'), cp = req('child_process'), surec = req('process');
      var ayar = {}, appdata = surec.env.APPDATA || '';
      try { ayar = JSON.parse(fs.readFileSync(path.join(appdata, 'Cutloom', 'ayar.json'), 'utf8').replace(/^\ufeff/, '')); } catch (e) {}
      var uzanti = '';
      try { uzanti = decodeURI(window.__adobe_cep__.getSystemPath('extension')).replace(/^file:\/\/\/?/, ''); } catch (e) {}
      var adaylar = [ayar.servis, path.join(appdata, 'Cutloom', 'premiere', 'sunucu', 'servis.js'), uzanti && path.join(uzanti, '..', 'sunucu', 'servis.js')];
      var servis = adaylar.filter(function (a) { return a && fs.existsSync(a); })[0];
      if (!servis) { kayitSatir('Cutloom servisi bulunamadı; kurulumu yeniden çalıştır.', 'hata'); return; }
      cp.spawn(ayar.node || 'node', [servis], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      kayitSatir('Cutloom servisi başlatılıyor…', 'bilgi');
    } catch (e) { kayitSatir('Servis başlatılamadı: ' + e.message, 'hata'); }
  }

  var kopma = 0;
  function baglan() {
    try { ws = new WebSocket('ws://127.0.0.1:' + PORT); } catch (e) { setTimeout(baglan, 2000); return; }
    ws.onopen = function () {
      kopma = 0;
      var w = ws;
      premiere('cutloomSurum()', function (r) { if (w.readyState === 1) w.send(JSON.stringify({ tip: 'merhaba', rol: 'panel', bilgi: r })); });
      $('son-kayit').textContent = 'Hazır';
      altDurum(); haplar(); katalogYukle();
    };
    ws.onclose = function () {
      ws = null; altDurum(); haplar();
      for (var id in bekleyen) { clearTimeout(bekleyen[id].z); bekleyen[id].red(new Error('Servis bağlantısı koptu')); delete bekleyen[id]; }
      $('son-kayit').textContent = 'Servis bekleniyor';
      if (++kopma >= 2) servisBaslat();
      setTimeout(baglan, 2000);
    };
    ws.onerror = function () {};
    ws.onmessage = function (m) {
      var g; try { g = JSON.parse(m.data); } catch (e) { return; }
      if (g.tip === 'kayit') return kayitSatir(g.metin, g.tur);
      if (g.tip === 'merkez') { merkez = g; haplar(); return; }
      if (g.tip === 'asistan') return asistanOlay(g);
      if (g.tip === 'yanit') {
        var b = bekleyen[g.id]; if (!b) return;
        delete bekleyen[g.id]; clearTimeout(b.z);
        return g.ok ? b.coz(g.sonuc) : b.red(new Error(g.hata));
      }
      if (!g.id || !g.islem) return;
      // servisten Premiere komutu
      aktif++; altDurum();
      var istek2 = JSON.stringify({ islem: g.islem, arg: g.arg || {} });
      premiere('cutloomCalistir(' + JSON.stringify(istek2) + ')', function (r) {
        var o;
        try { o = JSON.parse(r); } catch (e) { o = { ok: false, hata: 'Premiere yanıtı okunamadı: ' + r }; }
        o.id = g.id;
        if (ws && ws.readyState === 1) ws.send(JSON.stringify(o));
        if (!o.ok) kayitSatir(o.hata, 'hata');
        if (--aktif <= 0) { aktif = 0; altDurum(); durumOku(); }
      });
    };
  }

  // ---------- sekans durumu ----------
  function durumOku() {
    return komut('durum').then(function (d) {
      durum = d;
      $('sekans').textContent = d.sekans || '';
      $('zamankodu').textContent = zamanKodu(d.oynatmaKafasi, d.kareHizi);
      oranGuncelle(); miniCiz(); haplar();
      return d;
    }, function () { durum = null; haplar(); miniCiz(); return null; });
  }
  function kafa() {
    return durumOku().then(function (d) {
      if (!d || !d.sekans) throw new Error('Premiere’de açık sekans yok.');
      return d.oynatmaKafasi;
    });
  }
  function haplar() {
    var h = function (id, acik) { $(id).className = 'hap' + (acik ? ' acik' : ''); };
    h('hap-premiere', !!(durum && durum.sekans));
    h('hap-servis', !!(ws && ws.readyState === 1));
    h('hap-claude', !!merkez.claude);
    h('hap-ses', !!$('sesli').checked);
    $('baglanti-bilgi').textContent = (ws && ws.readyState === 1 ? 'Servis bağlı' : 'Servis bağlı değil') + ' · port ' + PORT +
      (durum && durum.sekans ? ' · ' + durum.sekans + ' (' + durum.genislik + '×' + durum.yukseklik + ', ' + durum.kareHizi + ' fps)' : '');
    $('asistan-bilgi').textContent = merkez.claude ? 'Asistan bu bilgisayardaki Claude Code ile çalışıyor.' : 'Asistan için Claude Code kurulu olmalı (claude.com/claude-code). Düğmeler onsuz da çalışır.';
  }

  // ---------- işlem çalıştırma ----------
  function yap(ad, arg, etiket, kart, ozet) {
    if (kart) kart.classList.add('calisiyor');
    bildirim(etiket + '…');
    var bitir = function () { if (kart) kart.classList.remove('calisiyor'); durumOku(); };
    return arac(ad, arg).then(function (r) {
      bitir(); bildirim('✓ ' + (ozet ? ozet(r) : etiket + ' tamam'), 'tamam'); return r;
    }, function (e) { bitir(); bildirim(e.message, 'hata'); });
  }
  function kafadaYap(ad, argFn, etiket, kart, ozet) {
    return kafa().then(function (t) { return yap(ad, argFn(t), etiket, kart, ozet); }, function (e) { bildirim(e.message, 'hata'); });
  }
  var sn = function (x) { return (Math.round(x * 100) / 100) + ' sn'; };

  // ---------- menü ----------
  var IKON = {
    asistan: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
    ana: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
    gecis: '<rect x="2.5" y="5" width="8" height="14" rx="1.5"/><rect x="13.5" y="5" width="8" height="14" rx="1.5"/><path d="M8 12h8M14 10l2 2-2 2"/>',
    metin: '<path d="M5 7V4.5h14V7M12 4.5v15M9 19.5h6"/>',
    ses: '<path d="M3 12h1.5M7 8.5v7M11 5v14M15 9v6M19 7v10"/>',
    renk: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/>',
    sarsinti: '<path d="M2.5 12h3l2-5.5 3 11 3-8.5 2 3h6"/>',
    arka: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 16 5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8.5" r="1.5"/>',
    yayin: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M4 14v5a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-5"/>',
    ayarlar: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'
  };
  var SAYFALAR = [['asistan', 'Asistan'], ['ana', 'Ana'], ['gecis', 'Geçiş'], ['metin', 'Metin'], ['ses', 'Sound Lab'], ['renk', 'Renk'], ['sarsinti', 'Sarsıntı'], ['arka', 'Arka plan'], ['yayin', 'Yayın'], [null], ['ayarlar', 'Ayarlar']];
  function menuKur() {
    var nav = $('menu');
    SAYFALAR.forEach(function (s) {
      if (!s[0]) { nav.appendChild(el('div', 'bosluk')); return; }
      var b = el('button');
      b.innerHTML = '<svg viewBox="0 0 24 24">' + IKON[s[0]] + '</svg>';
      b.appendChild(el('span', '', s[1]));
      b.setAttribute('data-sayfa', s[0]);
      b.onclick = function () { sayfaAc(s[0]); };
      nav.appendChild(b);
    });
  }
  var acikSayfa = null;
  function sayfaAc(ad) {
    acikSayfa = ad;
    depo.setItem('cutloom-sayfa', ad);
    hepsi('nav button', function (b) { b.classList.toggle('secili', b.getAttribute('data-sayfa') === ad); });
    hepsi('.sayfa', function (s) { s.classList.toggle('acik', s.id === 'sayfa-' + ad); });
    if (ad === 'asistan') setTimeout(miniCiz, 0);
    if (ad === 'ana') setTimeout(rampaCiz, 0);
    if (ad === 'renk' || ad === 'metin' || ad === 'sarsinti' || ad === 'yayin') durumOku().then(kareYukle);
  }

  // ---------- önizleme motoru (geçiş eğrileri komut dosyasındaki tarifin aynısı) ----------
  function yumusak(x) { return x * x * (3 - 2 * x); }
  function egriDeger(pts, interp, u) {
    if (u <= pts[0][0]) return pts[0][1];
    for (var i = 1; i < pts.length; i++) {
      if (u <= pts[i][0]) {
        var a = pts[i - 1], b = pts[i], x = (u - a[0]) / Math.max(1e-6, b[0] - a[0]);
        if (interp === 's') return a[1];
        if (interp === 'y') x = yumusak(x);
        if (a[1] instanceof Array) return [a[1][0] + (b[1][0] - a[1][0]) * x, a[1][1] + (b[1][1] - a[1][1]) * x];
        return a[1] + (b[1] - a[1]) * x;
      }
    }
    return pts[pts.length - 1][1];
  }
  function poz(egriler, u, ayna, guc) {
    var p = { olcek: 100, konum: [0, 0], aci: 0, opak: 100, bulanik: 0 };
    (egriler || []).forEach(function (e) {
      var v = egriDeger(e[2], e[1], u);
      if (e[0] === 'olcek') p.olcek = 100 + (v - 100) * guc;
      else if (e[0] === 'konum') p.konum = [v[0] * ayna * guc, v[1] * ayna * guc];
      else if (e[0] === 'aci') p.aci = v * ayna * guc;
      else if (e[0] === 'opak') p.opak = v;
      else if (e[0] === 'bulanik') p.bulanik = v * guc;
    });
    return p;
  }
  function pozUygula(div, p, w, bulaniklik) {
    div.style.transform = 'translate(' + (p.konum[0] * 100) + '%,' + (p.konum[1] * 100) + '%) scale(' + (p.olcek / 100) + ') rotate(' + p.aci + 'deg)';
    div.style.opacity = Math.max(0, Math.min(1, p.opak / 100));
    div.style.filter = bulaniklik && p.bulanik > 0.5 ? 'blur(' + (p.bulanik * w / 1100).toFixed(1) + 'px)' : '';
  }
  // üstüne gelinen tek kart oynar
  var oynayan = null, oynaBas = 0;
  function karta(kart, ciz) {
    kart.addEventListener('mouseenter', function () { oynayan = { kart: kart, ciz: ciz }; oynaBas = performance.now(); });
    kart.addEventListener('mouseleave', function () { if (oynayan && oynayan.kart === kart) oynayan = null; ciz(-1); });
    kart.ciz = ciz;
    ciz(-1);
  }
  function dongu(t) {
    if (oynayan) oynayan.ciz((t - oynaBas) / 1000);
    kureCiz(t);
    requestAnimationFrame(dongu);
  }

  var oran = 16 / 9, kareUrl = '';
  function ekranKur(kutu) { kutu.style.paddingTop = Math.min(100 / oran, 110) + '%'; }
  function oranGuncelle() {
    if (!durum || !durum.genislik) return;
    var o = durum.genislik / durum.yukseklik;
    if (Math.abs(o - oran) < 0.01) return;
    oran = o;
    hepsi('.kartlar .ekran, #altyazi-onizle', ekranKur);
  }
  function W() { return durum && durum.genislik || 1920; }
  function H() { return durum && durum.yukseklik || 1080; }
  function fotoKoy(e) { if (kareUrl) { e.style.backgroundImage = 'url(' + kareUrl + ')'; e.classList.add('foto'); } }
  function kareYukle() {
    if (!ws || ws.readyState !== 1 || !durum || !durum.sekans) return;
    var url = HUB + '/kare.jpg?zaman=' + durum.oynatmaKafasi + '&r=' + Date.now();
    var img = new Image();
    img.onload = function () { kareUrl = url; hepsi('.foto-hedef', fotoKoy); };
    img.src = url;
  }

  // ---------- GEÇİŞ ----------
  var AD = {
    'zoom': 'Zoom', 'zoom-disi': 'Zoom Dışı', 'whip': 'Whip', 'whip-dikey': 'Whip Dikey', 'kayma': 'Kayma', 'kayma-dikey': 'Kayma Dikey', 'spin': 'Spin', 'spin-zoom': 'Spin Zoom',
    'yuvarlan': 'Yuvarlan', 'sarsinti': 'Sarsıntı', 'vurus': 'Vuruş', 'ziplama': 'Zıplama', 'elastik': 'Elastik', 'glitch': 'Glitch', 'karart': 'Karart', 'bulanik': 'Bulanık',
    'kayma-capraz': 'Çapraz Kayma', 'whip-zoom': 'Whip Zoom', 'dusme': 'Düşme', 'yukselme': 'Yükselme', 'sallanma': 'Sallanma', 'firlat': 'Fırlat', 'nabiz': 'Nabız',
    'titreme': 'Titreme', 'flas-zoom': 'Flaş Zoom', 'dondur-kucult': 'Döndür Küçült', 'zoom-bulanik': 'Zoom Bulanık', 'egim': 'Eğim', 'geri-tep': 'Geri Tep',
    'isik-sizintisi': 'Işık Sızıntısı', 'isik-huzmesi': 'Işık Hüzmesi', 'film-yanigi': 'Film Yanığı', 'flas-beyaz': 'Beyaz Flaş', 'flas-cift': 'Çift Flaş',
    'sekil-daire': 'Daire', 'sekil-serit': 'Şerit', 'sekil-perde': 'Perde', 'glitch-bant': 'Glitch Bant',
    'cross dissolve': 'Çapraz Erime', 'dip to black': 'Siyaha', 'dip to white': 'Beyaza', 'film dissolve': 'Film Erimesi', 'push': 'İtme'
  };
  var HAZIR = {
    'cross dissolve': { not: 'Premiere’in klasik erimesi', A: [['opak', 'd', [[0, 100], [1, 55]]]], B: [['opak', 'd', [[0, 45], [1, 100]]]] },
    'dip to black': { not: 'Siyaha kararıp açılır', A: [['opak', 'd', [[0, 100], [1, 0]]]], B: [['opak', 'd', [[0, 0], [1, 100]]]] },
    'dip to white': { not: 'Beyaza açılıp döner', beyaz: true, A: [['opak', 'd', [[0, 100], [1, 0]]]], B: [['opak', 'd', [[0, 0], [1, 100]]]] },
    'film dissolve': { not: 'Doğrusal film erimesi', A: [['opak', 'd', [[0, 100], [1, 50]]]], B: [['opak', 'd', [[0, 50], [1, 100]]]] },
    'push': { not: 'Sonraki klip öncekini iter', A: [['konum', 'd', [[0, [0, 0]], [1, [1, 0]]]]], B: [['konum', 'd', [[0, [-1, 0]], [1, [0, 0]]]]] }
  };
  var GECIS_KATEGORI = [['kamera', 'Kamera'], ['isik', 'Işık'], ['film', 'Film'], ['sekil', 'Şekil'], ['flas', 'Flaş'], ['glitch', 'Glitch'], ['hazir', 'Premiere']];
  var KATMAN_KAT = { 'ışık': 'isik', 'film': 'film', 'şekil': 'sekil', 'flaş': 'flas', 'glitch': 'glitch' };
  var gecisler = null, gecisSekme = depo.getItem('cutloom-gecis') || 'kamera';

  function gecisKategori(ad) {
    if (ad === 'glitch' || ad === 'titreme') return 'glitch';
    if (ad === 'flas-zoom') return 'flas';
    return 'kamera';
  }
  function gecisKur() {
    if (!gecisler || !window.CutloomSablon) return;
    var liste = [];
    Object.keys(gecisler).forEach(function (ad) { liste.push({ ad: ad, kat: gecisKategori(ad), tarif: gecisler[ad], not: gecisler[ad].not }); });
    var KG = window.CutloomSablon.KATMAN_GECISLERI;
    Object.keys(KG).forEach(function (ad) { liste.push({ ad: ad, kat: KATMAN_KAT[KG[ad].kategori] || 'isik', katman: true, not: KG[ad].aciklama }); });
    Object.keys(HAZIR).forEach(function (ad) { liste.push({ ad: ad, kat: 'hazir', tarif: HAZIR[ad], hazir: true, not: HAZIR[ad].not }); });
    $('gecis-sayi').textContent = liste.length;
    var sek = $('gecis-sekme'); sek.innerHTML = '';
    GECIS_KATEGORI.forEach(function (k) {
      var n = liste.filter(function (g) { return g.kat === k[0]; }).length;
      var b = el('button', k[0] === gecisSekme ? 'secili' : '', k[1] + ' ' + n);
      b.onclick = function () { gecisSekme = k[0]; depo.setItem('cutloom-gecis', k[0]); gecisKur(); };
      sek.appendChild(b);
    });
    var kutu = $('gecis-kartlar'); kutu.innerHTML = '';
    liste.filter(function (g) { return g.kat === gecisSekme; }).forEach(function (g) { kutu.appendChild(gecisKarti(g)); });
  }
  function gecisKarti(g) {
    var kart = el('div', 'kart'), ekran = el('div', 'ekran');
    kart.title = g.not || '';
    kart.appendChild(el('b', '', AD[g.ad] || g.ad));
    ekranKur(ekran);
    if (g.tarif && g.tarif.beyaz) ekran.style.background = '#fff';
    var A = el('div', 'cerceve a', 'A'), B = el('div', 'cerceve b', 'B'), ust = el('div');
    ekran.appendChild(A); ekran.appendChild(B); ekran.appendChild(ust);
    kart.appendChild(ekran);
    kart.appendChild(el('small', '', g.not || ''));
    var ciz = function (t) {
      var w = ekran.clientWidth || 120, d = Number($('g-sure').value), guc = Number($('g-guc').value);
      var yon = $('g-yon').value, ayna = yon === 'sol' || yon === 'yukari' ? -1 : 1, bul = $('g-bulanik').checked;
      if (g.katman) {
        var top = Math.max(0.3, d * 2), x = t < 0 ? 0.3 + top * 0.42 : t % (top + 1.2), yerel = x - 0.3, ortada = yerel >= top / 2;
        A.style.display = ortada ? 'none' : ''; B.style.display = ortada ? '' : 'none';
        ust.innerHTML = yerel >= 0 && yerel <= top ? window.CutloomSablon.svgCiz(g.ad, { sure: top, guc: guc, renk: $('g-renk').value }, yerel, W(), H()) : '';
        return;
      }
      if (!g.tarif.yon) ayna = 1;
      var s = t < 0 ? 0.5 + d * 0.4 : t % (0.5 + d * 2 + 0.7);
      if (s < 0.5 + d) {
        A.style.display = ''; B.style.display = 'none';
        pozUygula(A, poz(g.tarif.A, Math.max(0, (s - 0.5) / d), ayna, guc), w, bul);
      } else {
        A.style.display = 'none'; B.style.display = '';
        pozUygula(B, poz(g.tarif.B, Math.min(1, (s - 0.5 - d) / d), ayna, guc), w, bul);
      }
    };
    karta(kart, ciz);
    kart.onclick = function () {
      var arg = function (t) {
        var a = { zaman: t, tur: g.ad, sure: Number($('g-sure').value), guc: Number($('g-guc').value), yon: $('g-yon').value, ses: g.hazir ? 'yok' : $('g-ses').value, bulaniklik: $('g-bulanik').checked ? 'hareket' : 'yok' };
        if (g.katman) a.renk = $('g-renk').value;
        return a;
      };
      kafadaYap('gecis', arg, (AD[g.ad] || g.ad) + ' geçişi ekleniyor', kart, function (r) { return (AD[g.ad] || g.ad) + ' eklendi (' + sn(r.zaman !== undefined ? r.zaman : r.bas) + ')'; });
    };
    return kart;
  }

  // ---------- METİN ----------
  var METIN_AD = {
    'alt-bant': 'Alt Bant', 'baslik': 'Başlık', 'vurgu': 'Vurgu', 'etiket': 'Etiket', 'ok': 'Ok', 'daire': 'Daire', 'abone': 'Abone Ol', 'anket': 'Anket', 'sayac': 'Sayaç',
    'ilerleme': 'İlerleme', 'alinti': 'Alıntı', 'sosyal': 'Sosyal', 'bolum': 'Bölüm', 'geri-sayim': 'Geri Sayım', 'konum': 'Konum', 'uyari': 'Uyarı', 'liste': 'Liste',
    'isaret': 'Doğru / Yanlış', 'puan': 'Puan', 'balon': 'Balon', 'kayan-yazi': 'Kayan Yazı'
  };
  var ORNEK = {
    'alt-bant': ['Ahmet Yılmaz', 'Kurgucu'], 'baslik': ['Büyük Gün', 'Bölüm 1'], 'vurgu': ['ŞOK'], 'etiket': ['Yeni'], 'ok': ['Burada'], 'abone': ['Abone Ol', 'Abone olundu'],
    'anket': ['Hangisi?', 'Bu | Şu'], 'sayac': ['1000', 'takipçi'], 'alinti': ['Az ama öz.', 'Biri'], 'sosyal': ['@cutloom'], 'bolum': ['Giriş', 'BÖLÜM 1'], 'geri-sayim': ['3'],
    'konum': ['İstanbul', 'Kadıköy'], 'uyari': ['Spoiler var'], 'liste': ['Bir | İki | Üç', 'Liste'], 'isaret': ['dogru'], 'puan': ['4', 'Çok iyi'], 'balon': ['Selam!'],
    'kayan-yazi': ['Son dakika gelişmeleri burada']
  };
  var BASLIKLAR = ['baslik', 'bolum', 'vurgu', 'alt-bant', 'alinti', 'kayan-yazi', 'uyari', 'etiket', 'liste'];
  var metinSekme = depo.getItem('cutloom-metin') || 'basliklar';
  function metinKur() {
    if (!window.CutloomSablon) return;
    var S = window.CutloomSablon.SABLONLAR, adlar = Object.keys(S).filter(function (a) { return !S[a].gizli && !S[a].grup; });
    $('metin-sayi').textContent = adlar.length;
    var sek = $('metin-sekme'); sek.innerHTML = '';
    [['basliklar', 'Başlıklar'], ['grafikler', 'Grafikler'], ['anim', 'Anim'], ['takip', 'Takip'], ['altyazi', 'Altyazı']].forEach(function (k) {
      var b = el('button', k[0] === metinSekme ? 'secili' : '', k[1]);
      b.onclick = function () { metinSekme = k[0]; depo.setItem('cutloom-metin', k[0]); metinKur(); };
      sek.appendChild(b);
    });
    var tekil = { altyazi: 1, anim: 1, takip: 1 };
    $('metin-grafik').hidden = !!tekil[metinSekme];
    $('metin-altyazi').hidden = metinSekme !== 'altyazi';
    $('metin-anim').hidden = metinSekme !== 'anim';
    $('metin-takip').hidden = metinSekme !== 'takip';
    if (metinSekme === 'altyazi') { altyaziKur(); return; }
    if (metinSekme === 'anim') { animKur(); return; }
    if (metinSekme === 'takip') { takipKur(); return; }
    var kutu = $('metin-kartlar'); kutu.innerHTML = '';
    adlar.filter(function (a) { return (BASLIKLAR.indexOf(a) >= 0) === (metinSekme === 'basliklar'); }).forEach(function (a) { kutu.appendChild(metinKarti(a, S[a])); });
  }
  function metinDegerleri(ad) {
    var o = ORNEK[ad] || [], m = $('m-metin').value.trim(), m2 = $('m-metin2').value.trim();
    return { metin: m || o[0], metin2: m ? m2 : (m2 || o[1]), renk: $('m-renk').value, sure: Number($('m-sure').value), parlama: $('m-parlama').checked ? 1 : 0 };
  }
  function metinKarti(ad, s) {
    var kart = el('div', 'kart'), ekran = el('div', 'ekran');
    kart.title = s.aciklama + (s.alanlar && s.alanlar.metin ? ' · ' + s.alanlar.metin : '');
    kart.appendChild(el('b', '', METIN_AD[ad] || ad));
    ekranKur(ekran);
    var arka = el('div', 'cerceve a foto-hedef', ''), ust = el('div');
    fotoKoy(arka);
    ekran.appendChild(arka); ekran.appendChild(ust); kart.appendChild(ekran);
    karta(kart, function (t) {
      var p = metinDegerleri(ad), d = Math.min(p.sure, 3.5);
      p.sure = d;
      var x = t < 0 ? Math.min(d * 0.5, 1.4) : t % (d + 0.5);
      try { ust.innerHTML = x <= d ? window.CutloomSablon.svgCiz(ad, p, x, W(), H()) : ''; } catch (e) { ust.innerHTML = ''; }
    });
    kart.onclick = function () {
      var zorunlu = s.alanlar && s.alanlar.metin && !/isteğe|varsayılan/.test(s.alanlar.metin);
      var m = $('m-metin').value.trim(), m2 = $('m-metin2').value.trim();
      if (zorunlu && !m) { $('m-metin').focus(); bildirim('Önce yazıyı yaz (' + s.alanlar.metin + ').', 'hata'); return; }
      kafadaYap('grafik_ekle', function (t) {
        var a = { sablon: ad, zaman: t, renk: $('m-renk').value, sure: Number($('m-sure').value) };
        if ($('m-parlama').checked) a.parlama = 1;
        if (m) a.metin = m;
        if (m2) a.metin2 = m2;
        return a;
      }, (METIN_AD[ad] || ad) + ' çiziliyor', kart, function (r) { return (METIN_AD[ad] || ad) + ' ' + r.iz + ' izine eklendi'; });
    };
    return kart;
  }

  var ORNEK_KELIME = [{ k: 'Kurgu', bas: 0, son: 0.4 }, { k: 'artık', bas: 0.4, son: 0.8 }, { k: 'çok', bas: 0.8, son: 1.2 }, { k: 'kolay', bas: 1.2, son: 1.8 }];
  function altyaziKur() {
    var kutu = $('altyazi-onizle');
    if (!kutu.firstChild) {
      var arka = el('div', 'cerceve a foto-hedef', ''), ust = el('div');
      kutu.appendChild(arka); kutu.appendChild(ust);
      karta(kutu, function (t) {
        var stil = $('a-stil').value, x = t < 0 ? 0.6 : t % 2.4;
        if (stil === 'premiere') { ust.innerHTML = '<div style="position:absolute;left:0;right:0;top:' + ($('a-y').value * 100 - 4) + '%;text-align:center;color:#fff;font-size:13px;text-shadow:0 1px 3px #000">Kurgu artık çok kolay</div>'; return; }
        ust.innerHTML = x <= 2 ? window.CutloomSablon.svgCiz('altyazi', { stil: stil, kelimeler: ORNEK_KELIME, sure: 2, renk: $('a-renk').value, y: Number($('a-y').value) }, x, W(), H()) : '';
      });
      ['a-stil', 'a-renk', 'a-y'].forEach(function (id) { $(id).addEventListener('input', function () { kutu.ciz(-1); }); });
    }
    ekranKur(kutu);
    fotoKoy(kutu.firstChild);
    kutu.ciz(-1);
  }

  // ---------- SES ----------
  var katalog = null, calan = null;
  function sesKur() {
    if (!katalog) return;
    var kutu = $('sfx-kartlar'); kutu.innerHTML = '';
    var sec = $('g-ses'); sec.length = 2;
    katalog.sfx.forEach(function (s) {
      var o = el('option', '', s.ad); o.value = s.ad; sec.appendChild(o);
      var kart = el('div', 'kart'), oy = el('button', 'oynat');
      oy.innerHTML = '<svg viewBox="0 0 10 10"><path d="M2 1l7 4-7 4z"/></svg>';
      oy.title = 'Dinle';
      oy.onclick = function (e) {
        e.stopPropagation();
        if (calan) calan.pause();
        calan = new Audio(HUB + '/sfx/' + s.ad + '.wav'); calan.play();
      };
      kart.appendChild(oy); kart.appendChild(el('b', '', s.ad));
      kart.title = s.aciklama || '';
      kart.onclick = function () { kafadaYap('ses_efekti_ekle', function (t) { return { ad: s.ad, zaman: t }; }, s.ad + ' ekleniyor', kart, function (r) { return s.ad + ' ' + r.iz + ' izine eklendi'; }); };
      kutu.appendChild(kart);
    });
  }

  // ---------- RENK ----------
  function renkKur() {
    if (!katalog) return;
    $('renk-sayi').textContent = katalog.renkler.length;
    var kutu = $('renk-kartlar'); kutu.innerHTML = '';
    katalog.renkler.forEach(function (f) {
      var kart = el('div', 'kart'), ekran = el('div', 'ekran'), img = el('div', 'cerceve a foto-hedef', '');
      fotoKoy(img);
      img.style.filter = f.css || '';
      ekranKur(ekran); ekran.appendChild(img);
      kart.appendChild(el('b', '', f.ad.replace(/-/g, ' '))); kart.appendChild(ekran); kart.appendChild(el('small', '', f.aciklama));
      kart.onclick = function () {
        kafa().then(function (t) {
          var a = { filtre: f.ad, guc: Number($('r-guc').value) };
          if ($('r-kapsam').value === 'klip') {
            var v1 = (durum.izler.filter(function (i) { return i.iz === 'V1'; })[0] || { klipler: [] }).klipler;
            var k = v1.filter(function (c) { return t >= c.bas && t < c.son; })[0];
            if (!k) throw new Error('Oynatma kafasında V1 klibi yok.');
            a.bas = k.bas; a.son = k.son;
          }
          return yap('renk_uygula', a, f.ad + ' uygulanıyor', kart, function (r) { return f.ad + ': ' + r.klipSayisi + ' klibe uygulandı'; });
        }).catch(function (e) { bildirim(e.message, 'hata'); });
      };
      kutu.appendChild(kart);
    });
  }

  // ---------- SARSINTI ----------
  var SARSINTI_EGRI = [['konum', 'y', [[0, [0.035, -0.025]], [0.12, [-0.03, 0.02]], [0.25, [0.025, 0.02]], [0.4, [-0.018, -0.012]], [0.6, [0.008, 0.006]], [1, [0, 0]]]],
    ['aci', 'y', [[0, 2.2], [0.15, -1.8], [0.35, 1], [0.6, -0.4], [1, 0]]], ['olcek', 'y', [[0, 108], [1, 100]]]];
  var SARSINTILAR = [['Hafif', 0.5, 0.3, 'Küçük bir sarsılma'], ['Orta', 1, 0.4, 'Vurgu anları için'], ['Sert', 1.6, 0.5, 'Patlama, darbe'], ['Vuruş', 1.3, 0.22, 'Kısa ve keskin'],
    ['Deprem', 2.4, 1.2, 'Uzun ve güçlü'], ['Titreşim', 0.7, 2, 'Uzun hafif titreme']];
  function sarsintiKur() {
    var kutu = $('sarsinti-kartlar'); kutu.innerHTML = '';
    SARSINTILAR.forEach(function (s) {
      var kart = el('div', 'kart'), ekran = el('div', 'ekran'), A = el('div', 'cerceve a foto-hedef', '');
      fotoKoy(A);
      ekranKur(ekran); ekran.appendChild(A);
      kart.appendChild(el('b', '', s[0])); kart.appendChild(ekran); kart.appendChild(el('small', '', s[3] + ' · ' + s[2] + ' sn'));
      karta(kart, function (t) {
        var x = t < 0 ? -1 : t % (s[2] + 0.6);
        pozUygula(A, x >= 0 && x <= s[2] ? poz(SARSINTI_EGRI, x / s[2], 1, s[1]) : poz([], 0, 1, 1), 100, false);
      });
      kart.onclick = function () {
        kafadaYap('sarsinti', function (t) { return { zaman: t, guc: s[1], sure: s[2], ses: $('s-ses').checked }; }, s[0] + ' sarsıntı ekleniyor', kart, function (r) { return s[0] + ' sarsıntı: ' + r.anahtarKare + ' anahtar kare'; });
      };
      kutu.appendChild(kart);
    });
  }

  // ---------- ANA ve SOUND LAB düğmeleri ----------
  var ISLER = {
    sessizBul: function () {
      yap('sessizlikleri_bul', { esik_db: Number($('ses-esik').value), min_sure: Number($('ses-min').value), pay: Number($('ses-pay').value) }, 'Sessizlikler aranıyor', null,
        function (r) { var top = r.araliklar.reduce(function (a, x) { return a + x.son - x.bas; }, 0); return r.araliklar.length + ' sessizlik bulundu, toplam ' + sn(top); });
    },
    sessizSil: function () {
      yap('sessizlikleri_bul', { esik_db: Number($('ses-esik').value), min_sure: Number($('ses-min').value), pay: Number($('ses-pay').value), sil: true }, 'Sessizlikler siliniyor', null,
        function (r) { return r.araliklar.length + ' sessizlik silindi'; });
    },
    dolgu: function () { yap('dolgulari_sil', {}, 'Konuşma yazıya dökülüyor', null, function (r) { return r.dolgu ? r.dolgu + ' dolgu sesi silindi' : 'Dolgu sesi bulunamadı'; }); },
    zoom: function () { kafadaYap('zoom', function (t) { return { bas: t, son: t + Number($('zoom-sure').value), olcek: Number($('zoom-olcek').value), tur: $('zoom-tur').value, egri: $('zoom-egri').value }; }, 'Zoom ekleniyor'); },
    rampa: function () { kafadaYap('hiz_rampasi', function (t) { return { bas: t, son: t + Number($('h-sure').value), egri: $('h-rampa').value, en_yavas: Math.min(95, Number($('h-hiz').value) < 100 ? Number($('h-hiz').value) : 30), en_hizli: Number($('h-hiz').value) > 100 ? Number($('h-hiz').value) : 250 }; }, 'Hız rampası', null, function (r) { return r.parca + ' parça (' + r.hizlar.join('/') + '%), ' + sn(r.eskiSure) + ' → ' + sn(r.yeniSure); }); },
    skTemiz: function () { karakter('temiz', 'Temiz'); },
    karusel: function () { kafadaYap('karusel', function (t) { return { zaman: t, adet: Number($('kr-adet').value), sure: Number($('ap-sure').value), palet: $('kr-seffaf').checked ? 'yok' : PALET_SECILI }; }, 'Karusel hazırlanıyor', null, function (r) { return r.kare + ' kareli karusel ' + r.iz + ' izinde'; }); },
    takip: function () {
      if (!takipNokta) { bildirim('Önce karede takip edilecek noktaya tıkla.', 'hata'); return; }
      kafadaYap('takip', function (t) { return { x: takipNokta[0], y: takipNokta[1], bas: t, son: t + Number($('tk-sure').value), iz: Number($('tk-iz').value) }; }, 'Takip ediliyor', null, function (r) { return r.anahtarKare + ' anahtar kare, güven %' + r.guven; });
    },
    kes: function () { kafadaYap('kes', function (t) { return { zamanlar: [t] }; }, 'Kesiliyor', null, function () { return 'Kesildi'; }); },
    isaret: function () { kafadaYap('isaret_ekle', function (t) { return { isaretler: [{ zaman: t, ad: 'Cutloom' }] }; }, 'İşaret konuyor', null, function () { return 'İşaret kondu'; }); },
    yedekAl: function () { yap('yedek_al', { not: 'elle' }, 'Yedek alınıyor', null, function (r) { return 'Yedek: ' + r.yedek; }); },
    yedegeDon: function () { yap('yedege_don', {}, 'Yedek açılıyor', null, function (r) { return 'Açıldı: ' + r.acilan; }); },
    altyazi: function () {
      var a = { stil: $('a-stil').value, en_cok_kelime: Number($('a-kelime').value) };
      if (a.stil !== 'premiere') { a.renk = $('a-renk').value; a.y = Number($('a-y').value); }
      yap('altyazi_ekle', a, 'Altyazı hazırlanıyor (ilk seferde yazıya dökme sürer)', null, function (r) { return r.satir + ' satır altyazı eklendi'; });
    },
    muzikKis: function () { yap('muzik_kis', { muzik_iz: $('mk-iz').value, kisik_db: Number($('mk-db').value), normal_db: Number($('mk-normal').value) }, 'Müzik ayarlanıyor', null, function (r) { return r.konusmaAraliklari + ' konuşma aralığında müzik kısıldı'; }); },
    esitle: function () { yap('ses_esitle', { iz: $('se-iz').value, hedef_lufs: Number($('se-hedef').value) }, 'Ses ölçülüyor', null, function (r) { return r.olculen_lufs + ' → ' + r.hedef_lufs + ' LUFS (' + (r.uygulanan_db > 0 ? '+' : '') + r.uygulanan_db + ' dB)'; }); },
    ritim: function () { yap('ritim_isaretle', { iz: $('rt-iz').value, kes: $('rt-kes').checked }, 'Vuruşlar aranıyor', null, function (r) { return r.vurus + ' vuruş işaretlendi'; }); },
    sahne: function () { yap('sahne_bul', { kes: $('rt-kes').checked }, 'Çekim değişimleri aranıyor', null, function (r) { return r.sahne + ' çekim değişimi bulundu'; }); },
    hiz: function () { hizYap(Number($('h-hiz').value)); },
    hiz50: function () { hizYap(50); },
    hiz200: function () { hizYap(200); },
    coklu: function () { kafadaYap('coklu_ekran', function (t) { return { bas: t, son: t + Number($('c-sure').value), duzen: $('c-duzen').value }; }, 'Çoklu ekran kuruluyor', null, function (r) { return r.klip + ' klip yerleşti'; }); },
    podcast: function () { yap('podcast_kamera', { kameralar: Number($('p-kamera').value), enAz: Number($('p-enaz').value) }, 'Konuşanlar ayrılıyor', null, function (r) { return r.cekim + ' çekime bölündü'; }); },
    slDinle: function () {
      var m = $('sl-metin').value.trim(); if (!m || !window.speechSynthesis) return;
      speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(m); u.lang = 'tr-TR'; u.rate = Number($('sl-hiz').value);
      var v = speechSynthesis.getVoices().filter(function (x) { return x.name.indexOf($('sl-ses').value || 'Tolga') >= 0 || /^tr/i.test(x.lang); })[0]; if (v) u.voice = v;
      speechSynthesis.speak(u);
    },
    seslendir: function () {
      var m = $('sl-metin').value.trim();
      if (!m) { $('sl-metin').focus(); bildirim('Önce okunacak metni yaz.', 'hata'); return; }
      kafadaYap('seslendir', function (t) { var a = { metin: m, zaman: t, hiz: Number($('sl-hiz').value) }; if ($('sl-ses').value) a.ses = $('sl-ses').value; return a; }, 'Seslendiriliyor', null, function (r) { return 'Seslendirme ' + (r.iz || '') + ' izine eklendi'; });
    },
    skTelefon: function () { karakter('telefon', 'Telefon'); }, skTelsiz: function () { karakter('telsiz', 'Telsiz'); },
    skSualti: function () { karakter('su-alti', 'Su altı'); }, skMegafon: function () { karakter('megafon', 'Megafon'); },
    gaTiktok: function () { kilavuz('tiktok'); }, gaReels: function () { kilavuz('reels'); }, gaShorts: function () { kilavuz('shorts'); }, gaYoutube: function () { kilavuz('youtube'); },
    kare: function () { kafadaYap('kare_disa_aktar', function (t) { return { zaman: t }; }, 'Kare kaydediliyor', null, function (r) { return 'Kaydedildi: ' + r.yol; }); },
    kapak: function () {
      var m = $('k-metin').value.trim();
      if (!m) { $('k-metin').focus(); bildirim('Önce kapak başlığını yaz.', 'hata'); return; }
      kafadaYap('kapak_yap', function (t) { var a = { zaman: t, metin: m, renk: $('k-renk').value }; if ($('k-metin2').value.trim()) a.metin2 = $('k-metin2').value.trim(); return a; }, 'Kapak hazırlanıyor', null, function (r) { return 'Kapak: ' + r.yol; });
    },
    f916: function () { formatYap('9:16'); }, f11: function () { formatYap('1:1'); }, f45: function () { formatYap('4:5'); }, f169: function () { formatYap('16:9'); },
    damga: function () { yap('zaman_damgalari', {}, 'Bölümler çıkarılıyor', null, function (r) { $('zd-metin').value = r.metin; return r.bolum + ' bölüm'; }); },
    damgaKopyala: function () { var t = $('zd-metin'); if (!t.value) return; t.select(); try { document.execCommand('copy'); bildirim('Kopyalandı', 'tamam'); } catch (e) {} }
  };
  function hizYap(h) { kafadaYap('hiz', function (t) { return { bas: t, son: t + Number($('h-sure').value), hiz: h, ters: $('h-ters').checked }; }, 'Hız ayarlanıyor', null, function (r) { return '%' + r.hiz + (r.ters ? ' geri' : '') + ', yeni süre ' + sn(r.yeniSure); }); }
  function karakter(ef, ad) { kafadaYap('ses_karakteri', function (t) { return { bas: t, son: t + Number($('sk-sure').value), efekt: ef }; }, ad + ' sesi yapılıyor', null, function () { return ad + ' sesi eklendi'; }); }
  function kilavuz(p) { kafadaYap('guvenli_alan', function () { return { platform: p, zaman: 0 }; }, 'Kılavuz çiziliyor', null, function (r) { return 'Kılavuz ' + r.iz + ' izinde'; }); }
  function formatYap(f) { yap('format_degistir', { format: f }, f + ' sekansı hazırlanıyor', null, function (r) { return 'Açıldı: ' + r.sekans; }); }

  // ---------- ANİM ----------
  var animler = null;
  var ANIM_AD = { 'sola-kay': 'Sağdan kay', 'saga-kay': 'Soldan kay', yuksel: 'Yüksel', dus: 'Düş', buyu: 'Büyü', zipla: 'Zıpla', don: 'Dön', yaklas: 'Yaklaş', sallan: 'Sallan', belir: 'Belir' };
  function animKur() {
    var kutu = $('anim-kartlar');
    if (!animler) { fetch(HUB + '/animler.json').then(function (r) { return r.json(); }).then(function (a) { animler = a; animKur(); }).catch(function () {}); return; }
    kutu.innerHTML = '';
    Object.keys(animler).forEach(function (ad) {
      var tarif = animler[ad], kart = el('div', 'kart'), ekran = el('div', 'ekran'), arka = el('div', 'cerceve a foto-hedef', ''), yazi = el('div');
      fotoKoy(arka); ekranKur(ekran); ekran.appendChild(arka); ekran.appendChild(yazi);
      kart.appendChild(el('b', '', ANIM_AD[ad] || ad)); kart.appendChild(ekran); kart.appendChild(el('small', '', tarif.not));
      var svgYaz = function () { try { yazi.innerHTML = window.CutloomSablon.svgCiz('baslik', { metin: $('m-metin').value.trim() || 'Cutloom', renk: $('m-renk').value, sure: 3 }, 1.2, W(), H()); } catch (e) {} };
      svgYaz();
      karta(kart, function (t) {
        var d = Number($('an-sure').value), yon = $('an-yon').value, eg = $('an-egri').value, egr = tarif.e.map(function (e) { return [e[0], eg || e[1], e[2]]; });
        if (t < 0) { pozUygula(yazi, poz([], 0, 1, 1), 100, true); return; }
        var dong = d * 2 + 0.6, x = t % dong, u;
        if (yon === 'cikis') u = x < 0.3 ? 1 : 1 - Math.min(1, (x - 0.3) / d);
        else if (yon === 'ikisi') u = x < d ? x / d : (x < d + 0.3 ? 1 : 1 - Math.min(1, (x - d - 0.3) / d));
        else u = Math.min(1, x / d);
        pozUygula(yazi, poz(egr, u, 1, 1), 100, true);
      });
      kart.onclick = function () {
        kafadaYap('anim', function (t) { var a = { zaman: t, tur: ad, yon: $('an-yon').value, sure: Number($('an-sure').value), iz: Number($('an-iz').value) }; if ($('an-egri').value) a.egri = $('an-egri').value; return a; },
          (ANIM_AD[ad] || ad) + ' uygulanıyor', kart, function (r) { return (ANIM_AD[ad] || ad) + ': ' + r.iz + ', ' + r.anahtarKare + ' anahtar kare'; });
      };
      kutu.appendChild(kart);
    });
  }

  // ---------- TAKİP ----------
  var takipNokta = null;
  function takipKur() {
    var kutu = $('takip-kare');
    if (!kutu.firstChild) {
      var a = el('div', 'cerceve a foto-hedef', ''), isaret = el('div', 'takip-isaret');
      fotoKoy(a); kutu.appendChild(a); kutu.appendChild(isaret);
      kutu.onclick = function (e) {
        var r = kutu.getBoundingClientRect();
        takipNokta = [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))];
        isaret.style.left = (takipNokta[0] * 100) + '%'; isaret.style.top = (takipNokta[1] * 100) + '%'; isaret.style.display = 'block';
      };
    }
    ekranKur(kutu);
    durumOku().then(kareYukle);
  }

  // ---------- HIZ RAMPASI çizimi ----------
  function rampaCiz() {
    var c = $('rampa-ciz'); if (!c) return;
    var w = c.width = c.clientWidth || 300, h = c.height, x = c.getContext('2d'), eg = $('h-rampa').value, hz = Number($('h-hiz').value);
    var a = hz < 100 ? hz / 100 : 0.3, b = hz > 100 ? hz / 100 : 2.5, maks = Math.max(1, b);
    var f = { 'yavasla-hizlan': function (u) { return 1 - (1 - a) * Math.sin(Math.PI * u); }, 'hizli-yavas-hizli': function (u) { return a + (b - a) * (1 - Math.sin(Math.PI * u)); }, 'yavasla': function (u) { return 1 - (1 - a) * u * u * (3 - 2 * u); }, 'hizlan': function (u) { return 1 + (b - 1) * u * u * (3 - 2 * u); } }[eg];
    x.clearRect(0, 0, w, h);
    x.strokeStyle = '#2a2a2f'; x.beginPath(); x.moveTo(0, h - 4 - (h - 8) / maks); x.lineTo(w, h - 4 - (h - 8) / maks); x.stroke();
    x.strokeStyle = getComputedStyle(document.body).getPropertyValue('--vurgu') || '#f5a524'; x.lineWidth = 2; x.beginPath();
    for (var i = 0; i <= 60; i++) { var u = i / 60, y = h - 4 - (h - 8) * f(u) / maks; if (i) x.lineTo(u * w, y); else x.moveTo(u * w, y); }
    x.stroke();
    x.fillStyle = '#8b8b93'; x.font = '10px Segoe UI'; x.fillText('%100', 2, h - 6 - (h - 8) / maks);
  }

  // ---------- ARKA PLAN ----------
  var PALET_SECILI = depo.getItem('cutloom-palet') || 'gece';
  var ARKA_AD = { 'arkaplan-gradyan': 'Renk bulutu', 'arkaplan-izgara': 'Retro ızgara', 'arkaplan-parcacik': 'Parçacık', 'arkaplan-dalga': 'Dalga', 'arkaplan-bokeh': 'Bokeh', 'arkaplan-serit': 'Şerit' };
  function arkaKur() {
    var CS = window.CutloomSablon; if (!CS || !CS.ARKAPLANLAR) return;
    var pk = $('ap-palet'); pk.innerHTML = '';
    Object.keys(CS.PALETLER).forEach(function (ad) {
      var c = CS.PALETLER[ad], b = el('button', ad === PALET_SECILI ? 'secili' : '');
      b.title = ad; b.style.background = 'linear-gradient(90deg,' + c[0] + ',' + c[1] + ',' + c[2] + ')';
      b.onclick = function () { PALET_SECILI = ad; depo.setItem('cutloom-palet', ad); arkaKur(); };
      pk.appendChild(b);
    });
    var kutu = $('arka-kartlar'); kutu.innerHTML = '';
    Object.keys(CS.ARKAPLANLAR).forEach(function (ad) {
      var kart = el('div', 'kart'), ekran = el('div', 'ekran'), ust = el('div');
      ekranKur(ekran); ekran.appendChild(ust);
      kart.appendChild(el('b', '', ARKA_AD[ad] || ad)); kart.appendChild(ekran); kart.appendChild(el('small', '', CS.ARKAPLANLAR[ad].aciklama));
      var ciz = function (t) { try { ust.innerHTML = CS.svgCiz(ad, { palet: PALET_SECILI }, t < 0 ? 1.3 : t, W(), H()); ust.firstChild.setAttribute('preserveAspectRatio', 'xMidYMid slice'); } catch (e) {} };
      ciz(-1); karta(kart, ciz);
      kart.onclick = function () {
        kafadaYap('arkaplan_ekle', function (t) { return { sablon: ad, zaman: t, sure: Number($('ap-sure').value), palet: PALET_SECILI }; }, (ARKA_AD[ad] || ad) + ' çiziliyor', kart, function (r) { return (ARKA_AD[ad] || ad) + ' ' + r.iz + ' izine eklendi'; });
      };
      kutu.appendChild(kart);
    });
  }

  // ---------- KAPAK önizleme ----------
  function kapakKur() {
    var kutu = $('kapak-onizle');
    if (!kutu.firstChild) { var a = el('div', 'cerceve a foto-hedef', ''); fotoKoy(a); kutu.appendChild(a); kutu.appendChild(el('div')); }
    var ciz = function () {
      var CS = window.CutloomSablon; if (!CS) return;
      try { kutu.lastChild.innerHTML = CS.svgCiz('kapak', { metin: $('k-metin').value || 'Bunu kimse | bilmiyor', metin2: $('k-metin2').value, renk: $('k-renk').value, sure: 1 }, 1, 1280, 720); } catch (e) {}
    };
    ['k-metin', 'k-metin2', 'k-renk'].forEach(function (id) { $(id).oninput = ciz; });
    ciz();
  }
  function seslendirmeSesleri() {
    arac('seslendirme_sesleri').then(function (l) {
      var s = $('sl-ses'); s.length = 1;
      (l || []).forEach(function (v) { var o = el('option', '', v.ad.replace('Microsoft ', '') + ' (' + v.dil + ')'); o.value = v.ad; s.appendChild(o); });
      var tr = (l || []).filter(function (v) { return /^tr/i.test(v.dil); })[0]; if (tr) s.value = tr.ad;
    }, function () {});
  }
  function dugmeler() {
    hepsi('[data-is]', function (b) { b.onclick = function () { ISLER[b.getAttribute('data-is')](b); }; });
  }

  // ---------- katalog (servisten) ----------
  function katalogYukle() {
    if (!window.CutloomSablon) {
      var sc = document.createElement('script');
      sc.src = HUB + '/sablonlar.js';
      sc.onload = function () { metinKur(); gecisKur(); arkaKur(); kapakKur(); };
      document.head.appendChild(sc);
    }
    fetch(HUB + '/gecisler.json').then(function (r) { return r.json(); }).then(function (g) { gecisler = g; gecisKur(); }).catch(function () {});
    fetch(HUB + '/katalog.json').then(function (r) { return r.json(); }).then(function (k) { katalog = k; sesKur(); renkKur(); }).catch(function () {});
    seslendirmeSesleri();
    durumOku().then(kareYukle);
  }

  // ---------- ASİSTAN ----------
  var asistanHal = 'hazir', sonAsistan = '', seviye = 0;
  var HAL_YAZI = { hazir: 'Hazır', dinliyor: 'Dinliyorum', anliyor: 'Anlıyorum', dusunuyor: 'Çalışıyor', konusuyor: 'Konuşuyor' };
  function hal(h) { asistanHal = h; $('kure-durum').textContent = HAL_YAZI[h] || h; }
  function mesaj(kim, metin, sinif) {
    var k = $('konusma'), o = $('oneriler');
    if (o) o.parentNode.removeChild(o);
    var m = el('div', 'mesaj ' + (sinif || kim));
    if (sinif === 'adim') m.textContent = metin;
    else { m.appendChild(el('div', 'kim', kim === 'sen' ? 'Sen' : 'Asistan')); m.appendChild(el('div', 'govde', metin)); }
    k.appendChild(m); k.scrollTop = k.scrollHeight;
  }
  function asistanGonder(metin) {
    metin = (metin || '').trim();
    if (!metin) return;
    $('komut').value = '';
    mesaj('sen', metin);
    hal('dusunuyor');
    if (window.speechSynthesis) speechSynthesis.cancel();
    istek('asistan', { metin: metin }, 30000).catch(function (e) { mesaj('asistan', e.message, 'hata'); hal('hazir'); });
  }
  function asistanOlay(g) {
    if (g.tur === 'metin') { sonAsistan = g.metin; mesaj('asistan', g.metin); }
    else if (g.tur === 'arac') mesaj('', g.metin, 'adim');
    else if (g.tur === 'bitti') {
      if (g.metin && g.metin !== sonAsistan) mesaj('asistan', g.metin);
      if (g.metin) konus(g.metin); else hal('hazir');
      sonAsistan = '';
      durumOku();
    } else if (g.tur === 'hata') { if (g.metin) mesaj('asistan', g.metin, 'hata'); hal('hazir'); }
    else if (g.tur === 'kapandi' && asistanHal === 'dusunuyor') hal('hazir');
  }
  // sesli yanıt
  function sesler() {
    var s = window.speechSynthesis ? speechSynthesis.getVoices() : [], sec = $('ses-secimi'), kayitli = depo.getItem('cutloom-ses');
    sec.innerHTML = '';
    s.slice().sort(function (a, b) { return (b.lang.indexOf('tr') === 0) - (a.lang.indexOf('tr') === 0); }).forEach(function (v) {
      var o = el('option', '', v.name.replace(/^Microsoft /, '').replace(/ - .*$/, '').replace(/ Online \(Natural\)/, '') + ' · ' + v.lang); o.value = v.name;
      if (v.name === kayitli) o.selected = true;
      sec.appendChild(o);
    });
    if (!s.length) sec.appendChild(el('option', '', 'Sistem sesi'));
  }
  function konus(metin) {
    if (!$('sesli').checked || !window.speechSynthesis) { hal('hazir'); return; }
    var u = new SpeechSynthesisUtterance(metin.replace(/[*_#`]/g, ''));
    var v = speechSynthesis.getVoices().filter(function (x) { return x.name === $('ses-secimi').value; })[0];
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'tr-TR';
    u.onstart = function () { hal('konusuyor'); };
    u.onend = u.onerror = function () { hal('hazir'); };
    speechSynthesis.speak(u);
  }
  // mikrofon: konuşma bitince kendisi durur
  var kayitci = null, akis = null, ses = null, analiz = null, konustu = false, sonSes = 0, basZaman = 0;
  function dinle() {
    if (kayitci) { kayitci.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { bildirim('Bu panelde mikrofon desteklenmiyor.', 'hata'); return; }
    if (window.speechSynthesis) speechSynthesis.cancel();
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
      akis = s;
      ses = ses || new (window.AudioContext || window.webkitAudioContext)();
      analiz = ses.createAnalyser(); analiz.fftSize = 1024;
      ses.createMediaStreamSource(s).connect(analiz);
      var parcalar = [];
      kayitci = new MediaRecorder(s);
      kayitci.ondataavailable = function (e) { if (e.data.size) parcalar.push(e.data); };
      kayitci.onstop = function () {
        akis.getTracks().forEach(function (t) { t.stop(); });
        kayitci = null; analiz = null; $('mik').classList.remove('acik');
        if (!konustu) { hal('hazir'); return; }
        hal('anliyor');
        var oku = new FileReader();
        oku.onload = function () {
          istek('dinle', { ses: String(oku.result).split(',')[1], uzanti: 'webm' }).then(function (r) {
            if (!r.metin) { hal('hazir'); bildirim('Ses anlaşılamadı.', 'hata'); return; }
            if ($('oto-gonder').checked) asistanGonder(r.metin); else { $('komut').value = r.metin; hal('hazir'); }
          }, function (e) { hal('hazir'); bildirim(e.message, 'hata'); });
        };
        oku.readAsDataURL(new Blob(parcalar, { type: 'audio/webm' }));
      };
      konustu = false; sonSes = basZaman = performance.now();
      kayitci.start(200);
      $('mik').classList.add('acik'); hal('dinliyor');
    }, function (e) { bildirim('Mikrofon açılamadı: ' + e.message, 'hata'); });
  }
  var tampon = new Uint8Array(1024);
  function mikSeviye(simdi) {
    if (!analiz) return 0;
    analiz.getByteTimeDomainData(tampon);
    var t = 0; for (var i = 0; i < tampon.length; i++) { var x = (tampon[i] - 128) / 128; t += x * x; }
    var rms = Math.sqrt(t / tampon.length);
    if (rms > 0.04) { konustu = true; sonSes = simdi; }
    if (kayitci && ((konustu && simdi - sonSes > 1400) || simdi - basZaman > 20000)) kayitci.stop();
    return Math.min(1, rms * 6);
  }
  // küre
  var kure = null, kx = null;
  function vurguRengi() { return getComputedStyle(document.documentElement).getPropertyValue('--vurgu').trim() || '#f5a524'; }
  function hexA(hex, a) {
    var h = hex.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&');
    return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + a + ')';
  }
  function kureCiz(simdi) {
    if (acikSayfa !== 'asistan') return;
    kure = kure || $('kure'); kx = kx || kure.getContext('2d');
    var w = kure.width, m = w / 2, r = w * 0.27, renk = vurguRengi(), mesgul = asistanHal === 'dusunuyor' || asistanHal === 'anliyor';
    var hedef = asistanHal === 'dinliyor' ? mikSeviye(simdi) : asistanHal === 'konusuyor' ? 0.35 + 0.35 * Math.abs(Math.sin(simdi / 90) * Math.sin(simdi / 230)) : mesgul ? 0.25 : 0.06;
    seviye += (hedef - seviye) * 0.18;
    kx.clearRect(0, 0, w, w);
    var g = kx.createRadialGradient(m, m, r * 0.2, m, m, r * 1.6);
    g.addColorStop(0, renk); g.addColorStop(0.45, hexA(renk, 0.3)); g.addColorStop(1, 'rgba(0,0,0,0)');
    kx.fillStyle = g; kx.beginPath(); kx.arc(m, m, r * (1.55 + seviye * 0.25), 0, Math.PI * 2); kx.fill();
    kx.fillStyle = '#111113'; kx.beginPath(); kx.arc(m, m, r * 0.86, 0, Math.PI * 2); kx.fill();
    var cg = kx.createRadialGradient(m - r * 0.25, m - r * 0.3, 2, m, m, r * 0.86);
    cg.addColorStop(0, hexA(renk, 0.55 + seviye * 0.4)); cg.addColorStop(1, hexA(renk, 0.05));
    kx.fillStyle = cg; kx.beginPath(); kx.arc(m, m, r * 0.86, 0, Math.PI * 2); kx.fill();
    var n = 72, don = simdi / (mesgul ? 600 : 3000);
    kx.strokeStyle = renk; kx.lineCap = 'round'; kx.lineWidth = w / 170;
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2 + don, dalga = 0.5 + 0.5 * Math.sin(i * 0.7 + simdi / 160) * Math.sin(i * 0.23 + simdi / 410);
      var boy = r * (0.06 + seviye * 0.55 * dalga);
      kx.globalAlpha = 0.35 + 0.65 * dalga;
      kx.beginPath(); kx.moveTo(m + Math.cos(a) * r * 1.02, m + Math.sin(a) * r * 1.02); kx.lineTo(m + Math.cos(a) * (r * 1.02 + boy), m + Math.sin(a) * (r * 1.02 + boy)); kx.stroke();
    }
    kx.globalAlpha = 1; kx.lineWidth = w / 220;
    for (var j = 0; j < 2; j++) {
      var bas = don * (j ? -1.3 : 1);
      kx.strokeStyle = hexA(renk, 0.5 - j * 0.2);
      kx.beginPath(); kx.arc(m, m, r * (1.42 + j * 0.14), bas, bas + Math.PI * (asistanHal === 'hazir' ? 0.4 : 1.2)); kx.stroke();
    }
  }
  // mini zaman çizelgesi
  var MINI_SOL = 44;
  function miniCiz() {
    var c = $('mini'); if (!c || acikSayfa !== 'asistan') return;
    var w = c.clientWidth * 2, h = c.height; if (!w) return;
    c.width = w;
    var x = c.getContext('2d');
    x.clearRect(0, 0, w, h);
    if (!durum || !durum.sekans) { x.fillStyle = '#6b6b73'; x.font = '20px Segoe UI'; x.fillText('Premiere’de bir sekans aç', 16, h / 2 + 6); return; }
    var izler = durum.izler.filter(function (i) { return i.klipler.length; }).slice(0, 5), sure = Math.max(durum.sure, 1), gen = w - MINI_SOL - 8;
    var sh = Math.min(20, (h - 8) / Math.max(1, izler.length));
    izler.forEach(function (iz, i) {
      var y = 4 + i * sh;
      x.fillStyle = '#6b6b73'; x.font = '16px Consolas'; x.fillText(iz.iz, 8, y + sh * 0.72);
      iz.klipler.forEach(function (k) {
        var grafik = /\.mov$/i.test(k.dosya || '') && /^V[2-9]/.test(iz.iz);
        x.fillStyle = iz.iz[0] === 'A' ? '#2f6b4f' : grafik ? '#6b4fa8' : '#3b5a8a';
        x.fillRect(MINI_SOL + k.bas / sure * gen, y + 2, Math.max(2, (k.son - k.bas) / sure * gen - 1), sh - 4);
      });
    });
    x.fillStyle = vurguRengi();
    (durum.isaretler || []).forEach(function (m) { x.fillRect(MINI_SOL + m.zaman / sure * gen - 1, 0, 2, 5); });
    x.fillRect(MINI_SOL + durum.oynatmaKafasi / sure * gen - 1, 0, 2, h);
  }
  function miniTik(e) {
    if (!durum || !durum.sekans) return;
    var r = $('mini').getBoundingClientRect(), sol = MINI_SOL / 2, gen = r.width - sol - 4;
    var t = Math.max(0, Math.min(durum.sure, (e.clientX - r.left - sol) / gen * durum.sure));
    komut('oynatmaKafasi', { zaman: t }).then(durumOku, function () {});
  }

  // ---------- AYARLAR ----------
  var TEMALAR = ['#f5a524', '#60a5fa', '#34d399', '#f472b6', '#a78bfa', '#f87171'];
  function temaUygula(r) {
    document.documentElement.style.setProperty('--vurgu', r);
    document.documentElement.style.setProperty('--vurgu-koyu', hexA(r, 0.14));
    depo.setItem('cutloom-tema', r);
    hepsi('#tema button', function (b) { b.classList.toggle('secili', b.getAttribute('data-r') === r); });
  }
  function ayarlarKur() {
    var t = $('tema');
    TEMALAR.forEach(function (r) { var b = el('button'); b.style.background = r; b.setAttribute('data-r', r); b.onclick = function () { temaUygula(r); }; t.appendChild(b); });
    temaUygula(depo.getItem('cutloom-tema') || TEMALAR[0]);
    $('sesli').checked = depo.getItem('cutloom-sesli') === '1';
    $('sesli').onchange = function () { depo.setItem('cutloom-sesli', this.checked ? '1' : '0'); haplar(); };
    $('oto-gonder').checked = depo.getItem('cutloom-oto') !== '0';
    $('oto-gonder').onchange = function () { depo.setItem('cutloom-oto', this.checked ? '1' : '0'); };
    $('ses-secimi').onchange = function () { depo.setItem('cutloom-ses', this.value); };
    if (window.speechSynthesis) { sesler(); speechSynthesis.onvoiceschanged = sesler; }
    $('sifirla').onclick = function () { istek('asistanSifirla', {}).then(function () { $('konusma').innerHTML = ''; bildirim('Konuşma sıfırlandı', 'tamam'); }, function (e) { bildirim(e.message, 'hata'); }); };
  }

  // ---------- başlat ----------
  menuKur(); ciktilar(); dugmeler(); ayarlarKur(); sarsintiKur();
  ['h-rampa', 'h-hiz'].forEach(function (id) { $(id).addEventListener('input', rampaCiz); $(id).addEventListener('change', rampaCiz); });
  ['g-guc', 'g-sure', 'g-yon', 'g-renk', 'g-bulanik'].forEach(function (id) { $(id).addEventListener('input', function () { hepsi('#gecis-kartlar .kart', function (k) { k.ciz(-1); }); }); });
  ['m-metin', 'm-metin2', 'm-renk', 'm-sure'].forEach(function (id) { $(id).addEventListener('input', function () { hepsi('#metin-kartlar .kart', function (k) { k.ciz(-1); }); }); });
  $('alt').onclick = function () { $('kayit').hidden = !$('kayit').hidden; };
  $('gonder').onclick = function () { asistanGonder($('komut').value); };
  $('komut').onkeydown = function (e) { if (e.key === 'Enter') asistanGonder(this.value); };
  $('mik').onclick = dinle;
  $('kure').onclick = function () { if (asistanHal === 'konusuyor') { speechSynthesis.cancel(); hal('hazir'); } else dinle(); };
  $('mini').onclick = miniTik;
  hepsi('#oneriler button', function (b) { b.onclick = function () { asistanGonder(b.textContent); }; });
  window.addEventListener('resize', miniCiz);
  sayfaAc(depo.getItem('cutloom-sayfa') || 'asistan');
  setInterval(function () { if (acikSayfa === 'asistan' && !aktif && document.visibilityState !== 'hidden') durumOku(); }, 2500);
  requestAnimationFrame(dongu);
  haplar();
  baglan();
})();
