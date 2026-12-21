// Panel: Claude tarafındaki Cutloom sunucusuna bağlanır, gelen komutları Premiere'de çalıştırır.
(function () {
  var PORT = window.CUTLOOM_PORT || 47160;
  var $ = function (id) { return document.getElementById(id); };
  var ws = null, aktif = 0;

  function premiere(kod, cb) {
    if (window.__adobe_cep__) window.__adobe_cep__.evalScript(kod, cb || function () {});
    else if (cb) cb(JSON.stringify({ ok: false, hata: 'Panel Premiere dışında açık' }));
  }

  function durum(sinif, metin) {
    $('durum').className = 'durum ' + sinif;
    $('durum').lastChild.textContent = metin;
  }

  function satir(metin, tur) {
    $('bos').hidden = true;
    var e = $('etkinlik');
    e.hidden = false;
    var d = document.createElement('div'), t = new Date();
    d.className = 'satir ' + (tur || 'bilgi');
    d.innerHTML = '<time></time><span></span>';
    d.firstChild.textContent = ('0' + t.getHours()).slice(-2) + ':' + ('0' + t.getMinutes()).slice(-2);
    d.lastChild.textContent = metin;
    e.appendChild(d);
    while (e.childNodes.length > 200) e.removeChild(e.firstChild);
    e.scrollTop = e.scrollHeight;
  }

  function sekansAdi() {
    premiere('cutloomCalistir(\'{"islem":"durum"}\')', function (r) {
      try { var o = JSON.parse(r); $('sekans').textContent = o.ok && o.sonuc.sekans ? o.sonuc.sekans : ''; } catch (e) {}
    });
  }

  function baglan() {
    try { ws = new WebSocket('ws://127.0.0.1:' + PORT); } catch (e) { setTimeout(baglan, 2000); return; }
    ws.onopen = function () {
      durum('acik', 'Claude bağlı');
      premiere('cutloomSurum()', function (r) { ws.send(JSON.stringify({ tip: 'merhaba', bilgi: r })); });
      sekansAdi();
    };
    ws.onclose = function () {
      durum('kapali', 'Claude bekleniyor');
      setTimeout(baglan, 2000);
    };
    ws.onerror = function () {};
    ws.onmessage = function (m) {
      var g;
      try { g = JSON.parse(m.data); } catch (e) { return; }
      if (g.tip === 'kayit') { satir(g.metin, g.tur); return; }
      if (!g.id) return;
      aktif++;
      durum('calisiyor', 'Çalışıyor');
      var istek = JSON.stringify({ islem: g.islem, arg: g.arg || {} });
      premiere('cutloomCalistir(' + JSON.stringify(istek) + ')', function (r) {
        var o;
        try { o = JSON.parse(r); } catch (e) { o = { ok: false, hata: 'Premiere yanıtı okunamadı: ' + r }; }
        o.id = g.id;
        if (ws && ws.readyState === 1) ws.send(JSON.stringify(o));
        if (!o.ok) satir(o.hata, 'hata');
        if (--aktif <= 0) { aktif = 0; durum('acik', 'Claude bağlı'); sekansAdi(); }
      });
    };
  }

  $('geri').onclick = function () {
    premiere('cutloomCalistir(\'{"islem":"yedegeDon"}\')', function (r) {
      var o; try { o = JSON.parse(r); } catch (e) { o = { ok: false, hata: r }; }
      satir(o.ok ? 'Yedek açıldı: ' + o.sonuc.acilan : o.hata, o.ok ? 'tamam' : 'hata');
      sekansAdi();
    });
  };

  baglan();
})();
