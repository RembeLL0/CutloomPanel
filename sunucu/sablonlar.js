// Cutloom grafik şablonları: başlık, alt bant, etiket, ok, anket…
// Her şablon bir zamanda (t sn) tek kareyi SVG olarak çizer. Saf fonksiyonlar: hem sunucu (dosyaya
// döker) hem demo sayfası (canlı çizer) kullanır. Tasarımların hepsi Cutloom'a özgüdür.

const yumusak = (x) => x * x * (3 - 2 * x);
const cik = (x) => 1 - Math.pow(1 - x, 3); // ease-out
const zipla = (x) => { const c = 1.70158 + 0.6; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }; // ease-out-back
const ara = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const kac = (m) => String(m ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const YAZI = `font-family="Segoe UI, Arial, sans-serif"`;

// giriş/çıkış: 0→1 girer, sonda 1→0 çıkar
function gc(t, d, gir = 0.35, cikis = 0.3) {
  return { g: ara(t, 0, gir), c: 1 - ara(t, d - cikis, d) };
}
// yazı genişliği tahmini (kalın Segoe UI için)
const gen = (metin, boy) => String(metin || '').length * boy * 0.56;
// kalın Segoe UI için harf harf genişlik tahmini
const DAR = 'iılIİjtfr.,:;!\'|', GENIS = 'mwMWĞÖÜ@%';
const olc = (metin, boy) => { let w = 0; for (const c of String(metin || '')) w += DAR.includes(c) ? 0.3 : GENIS.includes(c) ? 0.86 : c === ' ' ? 0.28 : c === c.toLocaleUpperCase('tr') && c !== c.toLocaleLowerCase('tr') ? 0.68 : 0.56; return w * boy; };

export const SABLONLAR = {
  altyazi: {
    gizli: true,
    aciklama: 'Viral altyazı satırı (karaoke / yığın); altyazi_ekle kullanır',
    alanlar: {},
    sure: 2,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), yigin = p.stil === 'yigin';
      const ws = (p.kelimeler || []).map((w) => ({ ...w, k: yigin ? String(w.k).toLocaleUpperCase('tr') : w.k }));
      // satır bölme ve küçültme için cömert genişlik tahmini; yerleşimi SVG kendisi yapar
      const tahmin = (m, b) => String(m).length * b * (yigin ? 0.7 : 0.58);
      const sinirW = W * 0.88, gw = (l, b) => tahmin(l.map((w) => w.k).join(' '), b);
      let boy = k * (yigin ? 0.09 : 0.08), satirlar = [ws];
      if (ws.length > 1 && gw(ws, boy) > sinirW) {
        // iki satıra en dengeli bölünüş
        let en = 1, enW = Infinity;
        for (let i = 1; i < ws.length; i++) { const m = Math.max(gw(ws.slice(0, i), boy), gw(ws.slice(i), boy)); if (m < enW) { enW = m; en = i; } }
        satirlar = [ws.slice(0, en), ws.slice(en)];
      }
      const enGenis = Math.max(...satirlar.map((l) => gw(l, boy)));
      if (enGenis > sinirW) boy *= sinirW / enGenis;
      const giris = zipla(ara(t, 0, 0.18)), y0 = H * (p.y ?? 0.7) - (satirlar.length - 1) * boy * 0.62;
      let ic = '';
      satirlar.forEach((sat, si) => {
        const y = y0 + si * boy * 1.24;
        const parca = sat.map((w, i) => {
          const simdi = t >= w.bas && t < w.son + 0.02;
          const renk = simdi ? (yigin ? '#111' : p.renk) : '#fff';
          const vurgu = yigin && simdi ? `stroke="${p.renk}" stroke-width="${boy * 0.42}"` : `stroke="#000" stroke-width="${boy * 0.14}"`;
          return `<tspan fill="${renk}" ${vurgu}>${kac(w.k)}</tspan>${i < sat.length - 1 ? '<tspan> </tspan>' : ''}`;
        }).join('');
        ic += `<text x="${W / 2}" y="${y}" text-anchor="middle" ${YAZI} font-weight="900" font-size="${boy}" stroke="#000" stroke-width="${boy * 0.14}" stroke-linejoin="round" paint-order="stroke" xml:space="preserve">${parca}</text>`;
      });
      return `<g transform="translate(${W / 2} ${y0}) scale(${0.85 + 0.15 * giris}) translate(${-W / 2} ${-y0})" opacity="${Math.min(1, giris * 1.5)}">${ic}</g>`;
    },
  },
  'alt-bant': {
    aciklama: 'Alt bant: isim + unvan, soldan kayarak girer',
    alanlar: { metin: 'İsim', metin2: 'Unvan / açıklama' },
    sure: 4,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.05, boy2 = k * 0.03;
      const { g, c } = gc(t, d, 0.6, 0.4);
      const x0 = W * 0.06, y0 = H * (p.y ?? 0.7);
      const gw = Math.max(gen(p.metin, boy), gen(p.metin2, boy2)) + k * 0.06;
      const cizgi = cik(ara(g, 0, 0.5)) * c, panel = cik(ara(g, 0.25, 1)) * c;
      return `<rect x="${x0}" y="${y0 - boy * 1.1}" width="${k * 0.012}" height="${(boy + boy2) * 1.6 * cizgi}" fill="${p.renk}"/>
<g opacity="${panel}" transform="translate(${-(1 - panel) * k * 0.08} 0)">
<rect x="${x0 + k * 0.02}" y="${y0 - boy * 1.1}" width="${gw}" height="${boy * 1.35}" fill="#111" fill-opacity="0.82"/>
<text x="${x0 + k * 0.045}" y="${y0}" ${YAZI} font-weight="800" font-size="${boy}" fill="#fff">${kac(p.metin)}</text>
${p.metin2 ? `<rect x="${x0 + k * 0.02}" y="${y0 + boy * 0.25}" width="${gen(p.metin2, boy2) + k * 0.05}" height="${boy2 * 1.5}" fill="${p.renk}"/>
<text x="${x0 + k * 0.045}" y="${y0 + boy * 0.25 + boy2 * 1.08}" ${YAZI} font-weight="700" font-size="${boy2}" fill="#111">${kac(p.metin2)}</text>` : ''}
</g>`;
    },
  },
  baslik: {
    aciklama: 'Büyük orta başlık, büyüyerek gelir, altı çizilir',
    alanlar: { metin: 'Başlık', metin2: 'Alt başlık (isteğe bağlı)' },
    sure: 3,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.1, { g, c } = gc(t, d, 0.5, 0.35);
      const s = 0.6 + 0.4 * zipla(g), cx = W / 2, cy = H * (p.y ?? 0.45), gw = gen(p.metin, boy);
      return `<g opacity="${Math.min(1, g * 2) * c}" transform="translate(${cx} ${cy}) scale(${s})">
<text x="0" y="0" text-anchor="middle" ${YAZI} font-weight="900" font-size="${boy}" fill="#fff" stroke="#000" stroke-opacity="0.35" stroke-width="${boy * 0.06}" paint-order="stroke">${kac(p.metin)}</text>
<rect x="${-gw / 2 * cik(ara(t, 0.3, 0.9))}" y="${boy * 0.25}" width="${gw * cik(ara(t, 0.3, 0.9))}" height="${boy * 0.09}" fill="${p.renk}"/>
${p.metin2 ? `<text x="0" y="${boy * 0.85}" text-anchor="middle" ${YAZI} font-weight="600" font-size="${boy * 0.38}" fill="#fff" opacity="${ara(t, 0.4, 0.8)}">${kac(p.metin2)}</text>` : ''}
</g>`;
    },
  },
  vurgu: {
    aciklama: 'Konuşmadaki anahtar kelimeyi ekrana zıplatır (büyük, konturlu)',
    alanlar: { metin: 'Kelime' },
    sure: 1.2,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.13, { g, c } = gc(t, d, 0.25, 0.15);
      const s = (0.3 + 0.7 * zipla(g)) * (1 + 0.04 * Math.sin(t * 9)), a = -4 + 4 * cik(g);
      return `<g opacity="${c}" transform="translate(${W * (p.x ?? 0.5)} ${H * (p.y ?? 0.35)}) rotate(${a}) scale(${s})">
<text x="0" y="0" text-anchor="middle" ${YAZI} font-weight="900" font-size="${boy}" fill="${p.renk}" stroke="#000" stroke-width="${boy * 0.12}" stroke-linejoin="round" paint-order="stroke">${kac(String(p.metin).toLocaleUpperCase('tr'))}</text>
</g>`;
    },
  },
  etiket: {
    aciklama: 'Hap şeklinde etiket (fiyat, bilgi), noktada belirir',
    alanlar: { metin: 'Etiket yazısı' },
    sure: 2.5,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.045, { g, c } = gc(t, d, 0.35, 0.25);
      const gh = boy * 1.7, gw = gen(p.metin, boy) + gh * 1.6, s = zipla(g) * c;
      return `<g transform="translate(${W * (p.x ?? 0.5)} ${H * (p.y ?? 0.3)}) scale(${Math.max(0.001, s)})">
<rect x="${-gw / 2}" y="${-gh / 2}" width="${gw}" height="${gh}" rx="${gh / 2}" fill="${p.renk}"/>
<circle cx="${-gw / 2 + gh * 0.45}" cy="0" r="${gh * 0.12}" fill="#111" fill-opacity="0.5"/>
<text x="${gh * 0.3}" y="${boy * 0.35}" text-anchor="middle" ${YAZI} font-weight="800" font-size="${boy}" fill="#111">${kac(p.metin)}</text>
</g>`;
    },
  },
  ok: {
    aciklama: 'Bir noktayı gösteren, çizilerek gelen ok (yanında yazı)',
    alanlar: { metin: 'Ok yazısı (isteğe bağlı)' },
    sure: 2.5,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), x = W * (p.x ?? 0.5), y = H * (p.y ?? 0.5), { g, c } = gc(t, d, 0.5, 0.25);
      const sx = x - k * 0.28, sy = y - k * 0.22, cx = x - k * 0.05, cy = y - k * 0.3;
      const uz = 900, cz = cik(g);
      const aci = Math.atan2(y - cy, x - cx) * 180 / Math.PI;
      return `<g opacity="${c}">
<path d="M${sx} ${sy} Q${cx} ${cy} ${x - k * 0.03} ${y - k * 0.03}" fill="none" stroke="${p.renk}" stroke-width="${k * 0.014}" stroke-linecap="round" stroke-dasharray="${uz}" stroke-dashoffset="${uz * (1 - cz)}" pathLength="${uz}"/>
<g transform="translate(${x - k * 0.03} ${y - k * 0.03}) rotate(${aci}) scale(${ara(g, 0.7, 1)})"><path d="M0 0 L${-k * 0.05} ${-k * 0.03} L${-k * 0.05} ${k * 0.03} Z" fill="${p.renk}"/></g>
${p.metin ? `<text x="${sx}" y="${sy - k * 0.025}" text-anchor="middle" ${YAZI} font-weight="800" font-size="${k * 0.045}" fill="#fff" stroke="#000" stroke-opacity="0.5" stroke-width="${k * 0.006}" paint-order="stroke" opacity="${ara(g, 0, 0.4)}">${kac(p.metin)}</text>` : ''}
</g>`;
    },
  },
  daire: {
    aciklama: 'Bir noktanın etrafına el çizimi gibi daire çizer',
    alanlar: {},
    sure: 2,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), x = W * (p.x ?? 0.5), y = H * (p.y ?? 0.5), r = k * (p.boyut ?? 0.12), { g, c } = gc(t, d, 0.45, 0.25);
      const n = 48, nok = [];
      for (let i = 0; i <= n * 1.08; i++) { const a = -0.6 + (i / n) * Math.PI * 2, rr = r * (1 + 0.06 * Math.sin(i * 0.7) + i / n * 0.05); nok.push(`${(x + Math.cos(a) * rr * 1.15).toFixed(1)} ${(y + Math.sin(a) * rr * 0.9).toFixed(1)}`); }
      return `<path d="M${nok.join(' L')}" fill="none" stroke="${p.renk}" stroke-width="${k * 0.011}" stroke-linecap="round" stroke-linejoin="round" pathLength="1000" stroke-dasharray="1000" stroke-dashoffset="${1000 * (1 - cik(g))}" opacity="${c}"/>`;
    },
  },
  abone: {
    aciklama: '“Abone ol” düğmesi; imleç tıklar, düğme “Abone olundu”ya döner',
    alanlar: { metin: 'Düğme yazısı', metin2: 'Tıklandıktan sonra' },
    sure: 3.5,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.045, { g, c } = gc(t, d, 0.4, 0.3);
      const tik = t > d * 0.5, metin = tik ? (p.metin2 || 'Abone olundu') : (p.metin || 'Abone ol');
      const gw = gen(metin, boy) + boy * 3.2, gh = boy * 2, bx = W / 2, by = H * (p.y ?? 0.78);
      const bas = 1 - 0.08 * Math.max(0, 1 - Math.abs(t - d * 0.5) * 8);
      const mx = bx + gw * 0.25 + (1 - cik(ara(t, 0.6, d * 0.5))) * k * 0.3, my = by + gh * 0.1 + (1 - cik(ara(t, 0.6, d * 0.5))) * k * 0.2;
      return `<g opacity="${c}" transform="translate(${bx} ${by}) scale(${zipla(g) * bas})">
<rect x="${-gw / 2}" y="${-gh / 2}" width="${gw}" height="${gh}" rx="${gh * 0.22}" fill="${tik ? '#3f3f46' : p.renk}"/>
<g transform="translate(${-gw / 2 + boy * 1.2} 0)" fill="${tik ? '#e4e4e7' : '#111'}"><path d="M0 ${-boy * 0.5} c${boy * 0.35} 0 ${boy * 0.5} ${boy * 0.3} ${boy * 0.5} ${boy * 0.6} v${boy * 0.2} l${boy * 0.15} ${boy * 0.2} h${-boy * 1.3} l${boy * 0.15} ${-boy * 0.2} v${-boy * 0.2} c0 ${-boy * 0.3} ${boy * 0.15} ${-boy * 0.6} ${boy * 0.5} ${-boy * 0.6}z"/><circle cx="0" cy="${boy * 0.68}" r="${boy * 0.13}"/></g>
<text x="${boy * 0.6}" y="${boy * 0.36}" text-anchor="middle" ${YAZI} font-weight="800" font-size="${boy}" fill="${tik ? '#e4e4e7' : '#111'}">${kac(metin)}</text>
</g>
<g opacity="${c * ara(t, 0.5, 0.8)}" transform="translate(${mx} ${my})"><path d="M0 0 L0 ${k * 0.06} L${k * 0.016} ${k * 0.045} L${k * 0.03} ${k * 0.07} L${k * 0.04} ${k * 0.065} L${k * 0.027} ${k * 0.04} L${k * 0.045} ${k * 0.04} Z" fill="#fff" stroke="#000" stroke-width="${k * 0.003}"/></g>`;
    },
  },
  anket: {
    aciklama: 'Soru kartı ve iki seçenek; seçenek çubukları dolar',
    alanlar: { metin: 'Soru', metin2: 'Seçenekler: "A | B"' },
    sure: 4,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.042, { g, c } = gc(t, d, 0.45, 0.3);
      const sec = String(p.metin2 || 'Evet | Hayır').split('|').map((x) => x.trim()).slice(0, 3);
      const kw = Math.min(W * 0.84, Math.max(gen(p.metin, boy) + boy * 2, k * 0.7)), kh = boy * 2.6 + sec.length * boy * 2.1;
      const cx = W / 2, cy = H * (p.y ?? 0.4), oran = [0.64, 0.36, 0.2];
      return `<g opacity="${c}" transform="translate(${cx} ${cy + (1 - cik(g)) * k * 0.08})">
<rect x="${-kw / 2}" y="${-kh / 2}" width="${kw}" height="${kh}" rx="${boy * 0.6}" fill="#fff"/>
<text x="0" y="${-kh / 2 + boy * 1.6}" text-anchor="middle" ${YAZI} font-weight="800" font-size="${boy}" fill="#111">${kac(p.metin || 'Sence?')}</text>
${sec.map((s, i) => { const y = -kh / 2 + boy * 2.5 + i * boy * 2.1, w = (kw - boy * 1.6) * oran[i] * cik(ara(t, 0.8 + i * 0.15, 1.8 + i * 0.15)); return `<rect x="${-kw / 2 + boy * 0.8}" y="${y}" width="${kw - boy * 1.6}" height="${boy * 1.6}" rx="${boy * 0.4}" fill="#e4e4e7"/><rect x="${-kw / 2 + boy * 0.8}" y="${y}" width="${w}" height="${boy * 1.6}" rx="${boy * 0.4}" fill="${i === 0 ? p.renk : '#a1a1aa'}"/><text x="${-kw / 2 + boy * 1.3}" y="${y + boy * 1.12}" ${YAZI} font-weight="700" font-size="${boy * 0.8}" fill="#111">${kac(s)}</text><text x="${kw / 2 - boy * 1.3}" y="${y + boy * 1.12}" text-anchor="end" ${YAZI} font-weight="700" font-size="${boy * 0.8}" fill="#111">${Math.round(oran[i] * 100 * cik(ara(t, 0.8, 1.8)))}%</text>`; }).join('')}
</g>`;
    },
  },
  sayac: {
    aciklama: 'Sayı sayarak artar (ör. 0 → 1.000.000), yanında birim',
    alanlar: { metin: 'Hedef sayı', metin2: 'Birim / açıklama' },
    sure: 2.5,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.12, { g, c } = gc(t, d, 0.3, 0.25);
      const hedef = Number(String(p.metin).replace(/[^\d.,-]/g, '').replace(/\./g, '').replace(',', '.')) || 0;
      const n = Math.round(hedef * cik(ara(t, 0.1, d * 0.7))).toLocaleString('tr-TR');
      return `<g opacity="${Math.min(1, g * 2) * c}" transform="translate(${W / 2} ${H * (p.y ?? 0.45)}) scale(${0.85 + 0.15 * zipla(g)})">
<text x="0" y="0" text-anchor="middle" ${YAZI} font-weight="900" font-size="${boy}" fill="#fff" stroke="#000" stroke-opacity="0.4" stroke-width="${boy * 0.05}" paint-order="stroke">${n}</text>
${p.metin2 ? `<text x="0" y="${boy * 0.6}" text-anchor="middle" ${YAZI} font-weight="700" font-size="${boy * 0.32}" fill="${p.renk}">${kac(p.metin2)}</text>` : ''}
</g>`;
    },
  },
  ilerleme: {
    aciklama: 'Altta süre boyunca dolan ilerleme çubuğu',
    alanlar: {},
    sure: 10,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), h = k * 0.012;
      return `<rect x="0" y="${H - h}" width="${W}" height="${h}" fill="#000" fill-opacity="0.35"/><rect x="0" y="${H - h}" width="${W * ara(t, 0, d)}" height="${h}" fill="${p.renk}"/>`;
    },
  },
  alinti: {
    aciklama: 'Alıntı kartı: büyük tırnak, söz ve söyleyen',
    alanlar: { metin: 'Söz', metin2: 'Söyleyen' },
    sure: 4,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.045, { g, c } = gc(t, d, 0.5, 0.35);
      const kelime = String(p.metin || '').split(/\s+/), satir = [];
      const max = Math.max(10, Math.floor((W * 0.7) / (boy * 0.56)));
      for (const w of kelime) { if (!satir.length || (satir.at(-1) + ' ' + w).length > max) satir.push(w); else satir[satir.length - 1] += ' ' + w; }
      const cy = H * (p.y ?? 0.45) - satir.length * boy * 0.65;
      return `<g opacity="${c * cik(g)}" transform="translate(0 ${(1 - cik(g)) * k * 0.05})">
<text x="${W * 0.13}" y="${cy}" ${YAZI} font-weight="900" font-size="${boy * 4}" fill="${p.renk}">“</text>
${satir.map((s, i) => `<text x="${W * 0.15}" y="${cy + boy * 1.4 + i * boy * 1.3}" ${YAZI} font-weight="700" font-size="${boy}" fill="#fff" stroke="#000" stroke-opacity="0.35" stroke-width="${boy * 0.05}" paint-order="stroke" opacity="${ara(t, 0.2 + i * 0.12, 0.6 + i * 0.12)}">${kac(s)}</text>`).join('')}
${p.metin2 ? `<text x="${W * 0.15}" y="${cy + boy * 1.6 + satir.length * boy * 1.3}" ${YAZI} font-weight="600" font-size="${boy * 0.7}" fill="${p.renk}">— ${kac(p.metin2)}</text>` : ''}
</g>`;
    },
  },
  sosyal: {
    aciklama: 'Kullanıcı adı rozeti (@hesap), köşeden kayar',
    alanlar: { metin: '@kullaniciadi' },
    sure: 3,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.038, { g, c } = gc(t, d, 0.4, 0.3);
      const gw = gen(p.metin, boy) + boy * 3, gh = boy * 1.9, x = W * 0.06, y = H * (p.y ?? 0.1);
      return `<g opacity="${c}" transform="translate(${x - (1 - cik(g)) * (gw + x)} ${y})">
<rect x="0" y="0" width="${gw}" height="${gh}" rx="${gh / 2}" fill="#111" fill-opacity="0.8"/>
<circle cx="${gh / 2}" cy="${gh / 2}" r="${gh * 0.36}" fill="${p.renk}"/><text x="${gh / 2}" y="${gh / 2 + boy * 0.33}" text-anchor="middle" ${YAZI} font-weight="900" font-size="${boy * 0.9}" fill="#111">@</text>
<text x="${gh * 1.05}" y="${gh / 2 + boy * 0.36}" ${YAZI} font-weight="700" font-size="${boy}" fill="#fff">${kac(String(p.metin || '').replace(/^@/, ''))}</text>
</g>`;
    },
  },
  bolum: {
    aciklama: 'Bölüm kartı: “BÖLÜM 1” ve bölüm adı, şeritlerle açılır',
    alanlar: { metin: 'Bölüm adı', metin2: 'Üst satır (ör. BÖLÜM 1)' },
    sure: 3,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.075, { g, c } = gc(t, d, 0.6, 0.4), cy = H * (p.y ?? 0.45);
      const s1 = cik(ara(g, 0, 0.6)) * c, s2 = cik(ara(g, 0.2, 0.8)) * c, gw = Math.max(gen(p.metin, boy), k * 0.3) + boy * 2;
      return `<rect x="${W / 2 - gw / 2}" y="${cy - boy * 1.9}" width="${gw * s1}" height="${boy * 0.75}" fill="${p.renk}"/>
<text x="${W / 2 - gw / 2 + boy * 0.4}" y="${cy - boy * 1.33}" ${YAZI} font-weight="800" font-size="${boy * 0.45}" fill="#111" opacity="${ara(g, 0.3, 0.7) * c}">${kac(p.metin2 || 'BÖLÜM')}</text>
<rect x="${W / 2 + gw / 2 - gw * s2}" y="${cy - boy * 1.05}" width="${gw * s2}" height="${boy * 1.5}" fill="#111" fill-opacity="0.88"/>
<text x="${W / 2}" y="${cy}" text-anchor="middle" ${YAZI} font-weight="900" font-size="${boy}" fill="#fff" opacity="${ara(g, 0.5, 0.9) * c}">${kac(p.metin)}</text>`;
    },
  },
  'geri-sayim': {
    aciklama: '3-2-1 geri sayım (metin: kaçtan başlasın)',
    alanlar: { metin: 'Başlangıç sayısı (varsayılan 3)' },
    sure: 3,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), n = Math.max(1, Math.round(Number(p.metin) || 3)), adim = d / n, i = Math.min(n - 1, Math.floor(t / adim)), u = (t - i * adim) / adim;
      const r = k * 0.16, s = 0.7 + 0.3 * zipla(ara(u, 0, 0.35));
      return `<g transform="translate(${W / 2} ${H * (p.y ?? 0.45)})" opacity="${1 - ara(u, 0.85, 1) * (i === n - 1 ? 1 : 0.6)}">
<circle r="${r}" fill="#111" fill-opacity="0.6"/>
<circle r="${r}" fill="none" stroke="${p.renk}" stroke-width="${k * 0.012}" pathLength="1000" stroke-dasharray="1000" stroke-dashoffset="${1000 * u}" transform="rotate(-90)"/>
<text y="${r * 0.36}" text-anchor="middle" ${YAZI} font-weight="900" font-size="${r * 1.05}" fill="#fff" transform="scale(${s})">${n - i}</text></g>`;
    },
  },
  konum: {
    aciklama: 'Konum iğnesi ve yer adı (şehir, mekân)',
    alanlar: { metin: 'Yer adı', metin2: 'Alt satır (isteğe bağlı)' },
    sure: 3,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.045, { g, c } = gc(t, d, 0.5, 0.3), x = W * (p.x ?? 0.08), y = H * (p.y ?? 0.15);
      const dus = (1 - zipla(ara(g, 0, 0.6))) * k * 0.08, pr = boy * 0.75;
      return `<g opacity="${c}">
<g transform="translate(${x + pr} ${y - dus})"><path d="M0 ${pr * 1.4} C${-pr * 0.4} ${pr * 0.6} ${-pr} ${pr * 0.2} ${-pr} ${-pr * 0.3} A${pr} ${pr} 0 1 1 ${pr} ${-pr * 0.3} C${pr} ${pr * 0.2} ${pr * 0.4} ${pr * 0.6} 0 ${pr * 1.4}Z" fill="${p.renk}"/><circle cy="${-pr * 0.3}" r="${pr * 0.38}" fill="#111"/></g>
<g opacity="${ara(g, 0.4, 1)}" transform="translate(${(1 - cik(ara(g, 0.4, 1))) * -k * 0.03} 0)">
<text x="${x + pr * 2.6}" y="${y + boy * 0.2}" ${YAZI} font-weight="800" font-size="${boy}" fill="#fff" stroke="#000" stroke-opacity="0.45" stroke-width="${boy * 0.08}" paint-order="stroke">${kac(p.metin)}</text>
${p.metin2 ? `<text x="${x + pr * 2.6}" y="${y + boy * 1.15}" ${YAZI} font-weight="600" font-size="${boy * 0.6}" fill="#fff" stroke="#000" stroke-opacity="0.45" stroke-width="${boy * 0.05}" paint-order="stroke">${kac(p.metin2)}</text>` : ''}</g></g>`;
    },
  },
  uyari: {
    aciklama: 'Ekranın üstünde uyarı şeridi (ör. “DİKKAT”, “SON DAKİKA”)',
    alanlar: { metin: 'Uyarı yazısı', metin2: 'Sol etiket (varsayılan DİKKAT)' },
    sure: 3,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.04, { g, c } = gc(t, d, 0.4, 0.3), y = H * (p.y ?? 0.08), hh = boy * 1.8;
      const et = p.metin2 || 'DİKKAT', ew = gen(et, boy) * 1.25 + boy * 1.4, sw = cik(g) * c;
      return `<g transform="translate(0 ${y})">
<rect x="0" y="0" width="${W * sw}" height="${hh}" fill="#111" fill-opacity="0.85"/>
<rect x="0" y="0" width="${ew * sw}" height="${hh}" fill="${p.renk}"/>
<text x="${boy * 0.7}" y="${hh / 2 + boy * 0.36}" ${YAZI} font-weight="900" font-size="${boy}" fill="#111" opacity="${sw}">${kac(et)}</text>
<text x="${ew + boy * 0.7}" y="${hh / 2 + boy * 0.36}" ${YAZI} font-weight="700" font-size="${boy}" fill="#fff" opacity="${ara(g, 0.5, 1) * c}">${kac(p.metin)}</text></g>`;
    },
  },
  liste: {
    aciklama: 'Madde listesi, maddeler sırayla belirir (metin: "a | b | c")',
    alanlar: { metin: 'Maddeler: "bir | iki | üç"', metin2: 'Başlık (isteğe bağlı)' },
    sure: 4,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.045, { c } = gc(t, d, 0.3, 0.3), m = String(p.metin || '').split('|').map((x) => x.trim()).filter(Boolean);
      const x = W * (p.x ?? 0.1), y0 = H * (p.y ?? 0.35);
      return `<g opacity="${c}">${p.metin2 ? `<text x="${x}" y="${y0 - boy * 1.4}" ${YAZI} font-weight="900" font-size="${boy * 1.2}" fill="${p.renk}" stroke="#000" stroke-opacity="0.4" stroke-width="${boy * 0.06}" paint-order="stroke">${kac(p.metin2)}</text>` : ''}
${m.map((s, i) => { const u = cik(ara(t, 0.25 + i * 0.35, 0.6 + i * 0.35)), y = y0 + i * boy * 1.8; return `<g opacity="${u}" transform="translate(${(1 - u) * -k * 0.05} 0)"><rect x="${x}" y="${y - boy * 0.95}" width="${boy * 1.3}" height="${boy * 1.3}" rx="${boy * 0.25}" fill="${p.renk}"/><text x="${x + boy * 0.65}" y="${y - boy * 0.02}" text-anchor="middle" ${YAZI} font-weight="900" font-size="${boy * 0.8}" fill="#111">${i + 1}</text><text x="${x + boy * 1.8}" y="${y}" ${YAZI} font-weight="700" font-size="${boy}" fill="#fff" stroke="#000" stroke-opacity="0.45" stroke-width="${boy * 0.07}" paint-order="stroke">${kac(s)}</text></g>`; }).join('')}</g>`;
    },
  },
  isaret: {
    aciklama: 'Büyük tik (doğru) ya da çarpı (yanlış) işareti çizilir',
    alanlar: { metin: '"dogru" ya da "yanlis"' },
    sure: 1.8,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), r = k * (p.boyut ?? 0.13), { g, c } = gc(t, d, 0.5, 0.3), yanlis = /yanl|x|hay|cross/i.test(p.metin || '');
      const renk = p.renkVerildi ? p.renk : yanlis ? '#ef4444' : '#22c55e', cz = cik(ara(g, 0.2, 1));
      const yol = yanlis ? `M${-r * 0.4} ${-r * 0.4} L${r * 0.4} ${r * 0.4} M${r * 0.4} ${-r * 0.4} L${-r * 0.4} ${r * 0.4}` : `M${-r * 0.45} 0 L${-r * 0.1} ${r * 0.35} L${r * 0.5} ${-r * 0.35}`;
      return `<g opacity="${c}" transform="translate(${W * (p.x ?? 0.5)} ${H * (p.y ?? 0.45)}) scale(${0.5 + 0.5 * zipla(ara(g, 0, 0.5))})"><circle r="${r}" fill="${renk}"/><path d="${yol}" fill="none" stroke="#fff" stroke-width="${r * 0.18}" stroke-linecap="round" stroke-linejoin="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${100 * (1 - cz)}"/></g>`;
    },
  },
  puan: {
    aciklama: 'Yıldızlı puan (ör. 4.5 / 5), yıldızlar sırayla dolar',
    alanlar: { metin: 'Puan (0-5)', metin2: 'Açıklama (isteğe bağlı)' },
    sure: 2.5,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), r = k * 0.045, { g, c } = gc(t, d, 0.3, 0.3), puan = Math.min(5, Math.max(0, Number(String(p.metin).replace(',', '.')) || 0));
      const yildiz = (x, dolu, kimlik) => { const n = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; n.push(`${(x + Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`); } return `<clipPath id="y${kimlik}"><rect x="${x - r}" y="${-r}" width="${2 * r * dolu}" height="${2 * r}"/></clipPath><polygon points="${n.join(' ')}" fill="#3f3f46"/><polygon points="${n.join(' ')}" fill="${p.renk}" clip-path="url(#y${kimlik})"/>`; };
      let ic = '';
      for (let i = 0; i < 5; i++) ic += yildiz((i - 2) * r * 2.3, Math.min(1, Math.max(0, puan - i)) * cik(ara(t, 0.3 + i * 0.15, 0.6 + i * 0.15)), i);
      return `<g opacity="${c}" transform="translate(${W / 2} ${H * (p.y ?? 0.45)}) scale(${0.8 + 0.2 * zipla(g)})"><rect x="${-r * 6.6}" y="${-r * 1.6}" width="${r * 13.2}" height="${p.metin2 ? r * 4.6 : r * 3.2}" rx="${r * 0.6}" fill="#111" fill-opacity="0.75"/>${ic}
${p.metin2 ? `<text y="${r * 2.3}" text-anchor="middle" ${YAZI} font-weight="700" font-size="${r * 0.85}" fill="#fff">${kac(p.metin2)}</text>` : ''}</g>`;
    },
  },
  balon: {
    aciklama: 'Konuşma balonu (x, y: balonun gösterdiği nokta)',
    alanlar: { metin: 'Balondaki yazı' },
    sure: 2.5,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.042, { g, c } = gc(t, d, 0.35, 0.25), x = W * (p.x ?? 0.5), y = H * (p.y ?? 0.4);
      const gw = gen(p.metin, boy) + boy * 1.6, gh = boy * 2, bx = Math.min(W - gw - k * 0.03, Math.max(k * 0.03, x - gw * 0.3)), by = y - k * 0.06 - gh;
      return `<g opacity="${c}" transform="translate(${x} ${y}) scale(${Math.max(0.001, zipla(g))}) translate(${-x} ${-y})">
<path d="M${x - boy * 0.5} ${by + gh - 1} L${x} ${y} L${x + boy * 0.5} ${by + gh - 1}Z" fill="#fff"/>
<rect x="${bx}" y="${by}" width="${gw}" height="${gh}" rx="${gh / 2}" fill="#fff"/>
<text x="${bx + gw / 2}" y="${by + gh / 2 + boy * 0.36}" text-anchor="middle" ${YAZI} font-weight="700" font-size="${boy}" fill="#111">${kac(p.metin)}</text></g>`;
    },
  },
  'kayan-yazi': {
    aciklama: 'Altta sağdan sola kayan haber şeridi',
    alanlar: { metin: 'Kayan yazı', metin2: 'Sol etiket (varsayılan GÜNDEM)' },
    sure: 8,
    ciz({ W, H, t, d, p }) {
      const k = Math.min(W, H), boy = k * 0.035, hh = boy * 1.9, y = H * (p.y ?? 0.9), { g, c } = gc(t, d, 0.4, 0.4);
      const et = p.metin2 || 'GÜNDEM', ew = gen(et, boy) * 1.25 + boy * 1.4, tw = gen(p.metin, boy) + W * 0.2, kay = W - ((t * k * 0.25) % (tw + W));
      return `<g opacity="${Math.min(g * 2, 1) * c}"><clipPath id="ks"><rect x="${ew}" y="${y}" width="${W - ew}" height="${hh}"/></clipPath>
<rect x="0" y="${y}" width="${W}" height="${hh}" fill="#111" fill-opacity="0.88"/>
<text x="${kay}" y="${y + hh / 2 + boy * 0.36}" ${YAZI} font-weight="600" font-size="${boy}" fill="#fff" clip-path="url(#ks)">${kac(p.metin)}</text>
<rect x="0" y="${y}" width="${ew}" height="${hh}" fill="${p.renk}"/><text x="${boy * 0.7}" y="${y + hh / 2 + boy * 0.36}" ${YAZI} font-weight="900" font-size="${boy}" fill="#111">${kac(et)}</text></g>`;
    },
  },
};

// ---------- katman geçişleri ----------
// Kesimin üstüne ayrı bir katman olarak oturur (ışık, film, şekil, flaş, glitch). Ortası (t = d/2) kesim anıdır;
// kesim anında ekranı örter, böylece alttaki iki klibe dokunulmaz.
const rnd = (i) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
const tepe = (u) => Math.sin(Math.PI * Math.min(1, Math.max(0, u))); // 0→1→0

export const KATMAN_GECISLERI = {
  'isik-sizintisi': {
    kategori: 'ışık', aciklama: 'Sıcak ışık sızıntısı yandan akar, kesimde ekranı aydınlatır',
    ciz({ W, H, t, d, p }) {
      const u = t / d, g = p.guc ?? 1, a = tepe(u), k = Math.max(W, H), x = W * (-0.3 + 1.6 * u);
      return `<defs><radialGradient id="l1"><stop offset="0" stop-color="#fff6e0" stop-opacity="${Math.min(1, 0.95 * a * g)}"/><stop offset="0.35" stop-color="${p.renk}" stop-opacity="${Math.min(1, 0.8 * a * g)}"/><stop offset="1" stop-color="${p.renk}" stop-opacity="0"/></radialGradient>
<radialGradient id="l2"><stop offset="0" stop-color="#ff4d2e" stop-opacity="${0.55 * a * g}"/><stop offset="1" stop-color="#ff4d2e" stop-opacity="0"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="#fff3dc" opacity="${Math.pow(a, 3) * 0.75 * Math.min(1, g)}"/>
<ellipse cx="${x}" cy="${H * 0.45}" rx="${k * 0.7 * (0.6 + 0.4 * g)}" ry="${k * 0.55}" fill="url(#l1)"/>
<ellipse cx="${x - W * 0.35}" cy="${H * 0.7}" rx="${k * 0.45}" ry="${k * 0.35}" fill="url(#l2)"/>`;
    },
  },
  'isik-huzmesi': {
    kategori: 'ışık', aciklama: 'Parlak çapraz ışık hüzmesi ekranı süpürür',
    ciz({ W, H, t, d, p }) {
      const u = t / d, g = p.guc ?? 1, a = tepe(u), k = Math.hypot(W, H), x = -k * 0.6 + u * k * 1.6, gen = k * 0.22 * (0.6 + 0.6 * g) * (0.4 + a);
      return `<defs><linearGradient id="h" x1="0" x2="1"><stop offset="0" stop-color="${p.renk}" stop-opacity="0"/><stop offset="0.45" stop-color="${p.renk}" stop-opacity="${0.8 * g}"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="1"/><stop offset="0.55" stop-color="${p.renk}" stop-opacity="${0.8 * g}"/><stop offset="1" stop-color="${p.renk}" stop-opacity="0"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="#ffffff" opacity="${Math.pow(a, 6) * Math.min(1, g)}"/>
<g transform="rotate(-25 ${W / 2} ${H / 2})"><rect x="${x - gen / 2}" y="${-k}" width="${gen}" height="${k * 3}" fill="url(#h)"/></g>`;
    },
  },
  'film-yanigi': {
    kategori: 'film', aciklama: 'Eski film yanığı: kenarlardan turuncu yanık büyür, kesimde ekranı kaplar',
    ciz({ W, H, t, d, p }) {
      const u = t / d, g = p.guc ?? 1, a = tepe(u), k = Math.max(W, H);
      let lekeler = '';
      for (let i = 0; i < 6; i++) {
        const kx = rnd(i + 1) < 0.5 ? -0.1 : 1.1, ky = rnd(i + 7);
        const r = k * (0.15 + 0.6 * a * g) * (0.6 + 0.5 * rnd(i + 3));
        lekeler += `<circle cx="${W * kx}" cy="${H * ky}" r="${r}" fill="url(#f)"/>`;
      }
      return `<defs><radialGradient id="f"><stop offset="0" stop-color="#fffbe8"/><stop offset="0.3" stop-color="#ffc24a"/><stop offset="0.65" stop-color="#ff5a1f" stop-opacity="0.85"/><stop offset="1" stop-color="#a01800" stop-opacity="0"/></radialGradient></defs>
<g opacity="${Math.min(1, a * 1.4)}">${lekeler}</g><rect width="${W}" height="${H}" fill="#ffe3b0" opacity="${Math.pow(a, 4) * Math.min(1, g)}"/>`;
    },
  },
  'flas-beyaz': {
    kategori: 'flaş', aciklama: 'Beyaz patlama flaşı',
    ciz({ W, H, t, d, p }) {
      const u = t / d, a = u < 0.5 ? Math.pow(u * 2, 3) : Math.pow((1 - u) * 2, 1.5);
      return `<rect width="${W}" height="${H}" fill="${p.renkVerildi ? p.renk : '#ffffff'}" opacity="${Math.min(1, a * (p.guc ?? 1))}"/>`;
    },
  },
  'flas-cift': {
    kategori: 'flaş', aciklama: 'İki kez çakan fotoğraf makinesi flaşı',
    ciz({ W, H, t, d, p }) {
      const u = t / d, a = Math.max(Math.exp(-Math.pow((u - 0.3) / 0.06, 2)), Math.exp(-Math.pow((u - 0.5) / 0.08, 2)));
      return `<rect width="${W}" height="${H}" fill="${p.renkVerildi ? p.renk : '#ffffff'}" opacity="${Math.min(1, a * (p.guc ?? 1))}"/>`;
    },
  },
  'sekil-daire': {
    kategori: 'şekil', aciklama: 'Ortadan büyüyen daire ekranı kapatır, sonra içinden açılır',
    ciz({ W, H, t, d, p }) {
      const u = t / d, R = Math.hypot(W, H) / 2 * 1.05, cx = W / 2, cy = H / 2;
      if (u < 0.5) return `<circle cx="${cx}" cy="${cy}" r="${R * yumusak(u * 2)}" fill="${p.renk}"/>`;
      const r = R * yumusak((u - 0.5) * 2);
      return `<path fill-rule="evenodd" fill="${p.renk}" d="M0 0H${W}V${H}H0Z M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0Z"/>`;
    },
  },
  'sekil-serit': {
    kategori: 'şekil', aciklama: 'Çapraz renkli şeritler kayarak geçer',
    ciz({ W, H, t, d, p }) {
      const u = t / d, k = Math.hypot(W, H), n = 5, sw = k / n * 1.02;
      let ic = '';
      for (let i = 0; i < n; i++) {
        const gec = i * 0.06, giris = yumusak(ara(u, gec, 0.5)), cikis = yumusak(ara(u, 0.5 + gec, 1));
        const x = -k + (giris - cikis) * 0 + k * (giris * 1 + cikis * 1) - k * 0;
        ic += `<rect x="${-k * 1.2 + k * 1.2 * giris + k * 1.2 * cikis}" y="${-k / 2 + i * sw}" width="${k * 1.2}" height="${sw}" fill="${i % 2 ? '#111' : p.renk}"/>`;
      }
      return `<g transform="rotate(-20 ${W / 2} ${H / 2}) translate(${W / 2 - k / 2} ${H / 2 - k / 2 + k / 2})">${ic}</g>`;
    },
  },
  'sekil-perde': {
    kategori: 'şekil', aciklama: 'Üstten ve alttan iki panel kapanıp açılır',
    ciz({ W, H, t, d, p }) {
      const u = t / d, h = (H / 2 + 2) * (u < 0.5 ? cik(u * 2) : 1 - yumusak((u - 0.5) * 2));
      return `<rect x="0" y="0" width="${W}" height="${h}" fill="${p.renk}"/><rect x="0" y="${H - h}" width="${W}" height="${h}" fill="${p.renk}"/>
<rect x="0" y="${h - H * 0.006}" width="${W}" height="${H * 0.006}" fill="#111" opacity="${h > 2 ? 0.5 : 0}"/><rect x="0" y="${H - h}" width="${W}" height="${H * 0.006}" fill="#111" opacity="${h > 2 ? 0.5 : 0}"/>`;
    },
  },
  'glitch-bant': {
    kategori: 'glitch', aciklama: 'Dijital bozulma: renkli kayan bantlar ve bloklar',
    ciz({ W, H, t, d, p }) {
      const u = t / d, a = tepe(u), kare = Math.floor(t * 30), g = p.guc ?? 1;
      let ic = '';
      const n = Math.round(4 + 14 * a * g);
      for (let i = 0; i < n; i++) {
        const r = rnd(kare * 31 + i), y = rnd(kare * 17 + i * 3) * H, h = H * (0.005 + 0.06 * rnd(kare + i * 7)), x = (rnd(kare * 5 + i) - 0.5) * W * 0.3;
        const renk = ['#ff0050', '#00e5ff', '#ffffff', p.renk, '#111111'][Math.floor(r * 5)];
        ic += `<rect x="${x}" y="${y}" width="${W}" height="${h}" fill="${renk}" opacity="${0.35 + 0.6 * a}"/>`;
      }
      if (a > 0.85) ic += `<rect width="${W}" height="${H}" fill="${rnd(kare) < 0.5 ? '#111' : p.renk}" opacity="0.9"/>`;
      return ic;
    },
  },
};

// ---------- arka planlar ve kapak ----------
export const PALETLER = {
  gece: ['#0b1020', '#6366f1', '#22d3ee'], gunbatimi: ['#1c0915', '#f97316', '#ec4899'], okyanus: ['#03141f', '#0ea5e9', '#14b8a6'],
  orman: ['#07130b', '#22c55e', '#a3e635'], neon: ['#0a0014', '#d946ef', '#22d3ee'], pastel: ['#f6eef6', '#f9a8d4', '#a5b4fc'],
  mono: ['#0a0a0a', '#4b4b4b', '#e5e5e5'], altin: ['#120c02', '#f5a524', '#fde68a'],
};
const palet = (p) => PALETLER[p.palet] || PALETLER.gece;
const ARKA = { grup: 'arkaplan', alanlar: { palet: 'Palet' }, sure: 6 };

export const ARKAPLANLAR = {
  'arkaplan-gradyan': { ...ARKA, aciklama: 'Yavaşça dolaşan renk bulutları', ciz({ W, H, t, p }) {
    const [z, a, b] = palet(p), k = Math.max(W, H);
    const bulut = (renk, i) => { const x = W * (0.5 + 0.35 * Math.sin(t * 0.5 + i * 2.1)), y = H * (0.5 + 0.35 * Math.cos(t * 0.4 + i * 1.7));
      return `<radialGradient id="g${i}"><stop offset="0" stop-color="${renk}" stop-opacity="0.85"/><stop offset="1" stop-color="${renk}" stop-opacity="0"/></radialGradient><circle cx="${x}" cy="${y}" r="${k * 0.55}" fill="url(#g${i})"/>`; };
    return `<rect width="${W}" height="${H}" fill="${z}"/>${bulut(a, 0)}${bulut(b, 1)}${bulut(a, 2)}`;
  } },
  'arkaplan-izgara': { ...ARKA, aciklama: 'Ufka akan ışıklı ızgara', ciz({ W, H, t, p }) {
    const [z, a, b] = palet(p), uf = H * 0.48;
    let c = `<linearGradient id="gk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${z}"/><stop offset="1" stop-color="${b}" stop-opacity="0.5"/></linearGradient><rect width="${W}" height="${H}" fill="${z}"/><rect width="${W}" height="${uf}" fill="url(#gk)"/>`;
    c += `<circle cx="${W / 2}" cy="${uf}" r="${Math.min(W, H) * 0.18}" fill="${b}" opacity="0.8"/>`;
    for (let i = -14; i <= 14; i++) c += `<line x1="${W / 2 + i * W * 0.02}" y1="${uf}" x2="${W / 2 + i * W * 0.22}" y2="${H}" stroke="${a}" stroke-width="${W / 600}" opacity="0.7"/>`;
    for (let i = 0; i < 14; i++) { const u = ((i + t * 0.8) % 14) / 14, y = uf + (H - uf) * u * u; c += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${a}" stroke-width="${W / 700 * (0.5 + u)}" opacity="${0.2 + 0.7 * u}"/>`; }
    return c + `<rect y="${uf - 1}" width="${W}" height="${H / 300}" fill="${b}"/>`;
  } },
  'arkaplan-parcacik': { ...ARKA, aciklama: 'Yükselen ışık parçacıkları', ciz({ W, H, t, p }) {
    const [z, a, b] = palet(p);
    let c = `<rect width="${W}" height="${H}" fill="${z}"/>`;
    for (let i = 0; i < 70; i++) { const r = Math.min(W, H) * (0.002 + 0.008 * rnd(i)), hiz = 0.04 + 0.08 * rnd(i + 9), y = (1.1 - ((rnd(i + 3) + t * hiz) % 1.2)) * H, x = W * (rnd(i + 5) + 0.02 * Math.sin(t + i));
      c += `<circle cx="${x}" cy="${y}" r="${r}" fill="${i % 3 ? a : b}" opacity="${0.3 + 0.6 * rnd(i + 1)}"/>`; }
    return c;
  } },
  'arkaplan-dalga': { ...ARKA, aciklama: 'Katman katman akan dalgalar', ciz({ W, H, t, p }) {
    const [z, a, b] = palet(p);
    let c = `<rect width="${W}" height="${H}" fill="${z}"/>`;
    for (let j = 0; j < 4; j++) {
      let d = `M0 ${H}`;
      for (let x = 0; x <= 40; x++) { const u = x / 40; d += ` L${u * W} ${H * (0.5 + j * 0.1) + Math.sin(u * 6 + t * (0.8 + j * 0.3) + j) * H * 0.05}`; }
      c += `<path d="${d} L${W} ${H} Z" fill="${j % 2 ? a : b}" opacity="${0.25 + j * 0.12}"/>`;
    }
    return c;
  } },
  'arkaplan-bokeh': { ...ARKA, aciklama: 'Yumuşak bokeh ışıkları', ciz({ W, H, t, p }) {
    const [z, a, b] = palet(p), k = Math.min(W, H);
    let c = `<rect width="${W}" height="${H}" fill="${z}"/>`;
    for (let i = 0; i < 26; i++) { const r = k * (0.03 + 0.09 * rnd(i)), x = W * rnd(i + 2) + Math.sin(t * 0.3 + i) * k * 0.04, y = H * rnd(i + 7) + Math.cos(t * 0.25 + i) * k * 0.04;
      c += `<circle cx="${x}" cy="${y}" r="${r}" fill="${i % 2 ? a : b}" opacity="${0.12 + 0.25 * (0.5 + 0.5 * Math.sin(t + i * 1.3))}"/>`; }
    return c;
  } },
  'arkaplan-serit': { ...ARKA, aciklama: 'Çapraz kayan şeritler', ciz({ W, H, t, p }) {
    const [z, a, b] = palet(p), g = Math.max(W, H) * 0.08, kay = (t * g * 0.8) % (g * 2);
    let c = `<rect width="${W}" height="${H}" fill="${z}"/><g transform="rotate(-30 ${W / 2} ${H / 2})">`;
    for (let i = -20; i < 20; i++) c += `<rect x="${W / 2 + i * g * 2 + kay}" y="${-H}" width="${g}" height="${H * 3}" fill="${i % 2 ? a : b}" opacity="0.22"/>`;
    return c + '</g>';
  } },
};

// kapak resmi (video değil): büyük başlık, alt satır, vurgu şeridi
export const KAPAK = {
  gizli: true, aciklama: 'YouTube kapağı', alanlar: {}, sure: 1,
  ciz({ W, H, p }) {
    const k = Math.min(W, H), boy = k * 0.15, x = W * 0.06, satirlar = String(p.metin || '').toLocaleUpperCase('tr').split(/\s*\|\s*|\n/);
    const y0 = H * 0.92 - (satirlar.length - 1) * boy * 1.05 - (p.metin2 ? boy * 0.7 : 0);
    let c = `<linearGradient id="kk" x1="0" y1="0" x2="0" y2="1"><stop offset="0.35" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.75"/></linearGradient><rect width="${W}" height="${H}" fill="url(#kk)"/>`;
    satirlar.forEach((l, i) => { c += `<text x="${x}" y="${y0 + i * boy * 1.05}" ${YAZI} font-weight="900" font-size="${boy}" fill="${i === satirlar.length - 1 && satirlar.length > 1 ? p.renk : '#fff'}" stroke="#000" stroke-width="${boy * 0.08}" paint-order="stroke">${kac(l)}</text>`; });
    if (p.metin2) c += `<rect x="${x}" y="${y0 + (satirlar.length - 1) * boy * 1.05 + boy * 0.3}" width="${olc(p.metin2, boy * 0.4) + boy * 0.5}" height="${boy * 0.6}" fill="${p.renk}"/><text x="${x + boy * 0.25}" y="${y0 + (satirlar.length - 1) * boy * 1.05 + boy * 0.75}" ${YAZI} font-weight="800" font-size="${boy * 0.4}" fill="#111">${kac(p.metin2)}</text>`;
    return c;
  },
};
Object.assign(SABLONLAR, ARKAPLANLAR, { kapak: KAPAK });

// güvenli alan kılavuzu: platform arayüzünün kapladığı yerler (dışa aktarmadan önce silinir)
export const KILAVUZ_PLATFORM = {
  tiktok: { ust: 0.1, alt: 0.2, sag: 0.16, sol: 0.04 }, reels: { ust: 0.11, alt: 0.24, sag: 0.15, sol: 0.04 },
  shorts: { ust: 0.09, alt: 0.25, sag: 0.17, sol: 0.04 }, youtube: { ust: 0.05, alt: 0.12, sag: 0.05, sol: 0.05 },
};
SABLONLAR.kilavuz = {
  gizli: true, aciklama: 'Güvenli alan kılavuzu', alanlar: {}, sure: 10,
  ciz({ W, H, p }) {
    const k = KILAVUZ_PLATFORM[p.platform] || KILAVUZ_PLATFORM.tiktok, cz = Math.max(2, W / 400);
    const x0 = W * k.sol, y0 = H * k.ust, x1 = W * (1 - k.sag), y1 = H * (1 - k.alt);
    const golge = 'fill="#ff2d55" fill-opacity="0.22"';
    return `<rect width="${W}" height="${y0}" ${golge}/><rect y="${y1}" width="${W}" height="${H - y1}" ${golge}/>` +
      `<rect y="${y0}" width="${x0}" height="${y1 - y0}" ${golge}/><rect x="${x1}" y="${y0}" width="${W - x1}" height="${y1 - y0}" ${golge}/>` +
      `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="#ff2d55" stroke-width="${cz}" stroke-dasharray="${cz * 6} ${cz * 4}"/>` +
      `<text x="${W / 2}" y="${y0 + H * 0.035}" text-anchor="middle" ${YAZI} font-weight="700" font-size="${H * 0.022}" fill="#ff2d55">GÜVENLİ ALAN · ${String(p.platform || 'tiktok').toUpperCase()} · dışa aktarmadan önce sil</text>`;
  },
};

// 3D karusel: videodan alınan kareler bir halka üzerinde döner (p.resimler: data URI listesi)
SABLONLAR.karusel = {
  gizli: true, aciklama: '3D karusel', alanlar: {}, sure: 5,
  ciz({ W, H, t, d, p }) {
    const R = p.resimler || [], n = R.length || 1, { g, c } = gc(t, d, 0.5, 0.4);
    const k = Math.min(W, H), kw = k * (W > H ? 0.42 : 0.62), kh = kw * (p.oran || 9 / 16), rx = W * (W > H ? 0.33 : 0.36), cy = H * 0.5;
    const donus = (p.hiz ?? 0.35) * t * Math.PI * 2 / n * n / 2 + (1 - cik(g)) * Math.PI * 0.6;
    const ogeler = R.map((r, i) => {
      const a = (i / n) * Math.PI * 2 + donus, z = Math.cos(a);
      return { r, x: W / 2 + Math.sin(a) * rx, z, s: 0.55 + 0.45 * (z + 1) / 2, aci: -Math.sin(a) * 12 };
    }).sort((x, y) => x.z - y.z);
    let o = '';
    if (p.palet) { const [z0, a0, b0] = PALETLER[p.palet] || PALETLER.gece; o += `<radialGradient id="kz"><stop offset="0" stop-color="${a0}" stop-opacity="0.55"/><stop offset="1" stop-color="${z0}"/></radialGradient><rect width="${W}" height="${H}" fill="${z0}"/><rect width="${W}" height="${H}" fill="url(#kz)"/>`; }
    o += `<g opacity="${c * Math.min(1, g * 2)}">`;
    for (const e of ogeler) {
      const w = kw * e.s, h = kh * e.s, karart = 0.55 * (1 - (e.z + 1) / 2);
      o += `<g transform="translate(${e.x} ${cy}) skewY(${e.aci * 0.3}) scale(${Math.max(0.15, Math.abs(Math.cos(e.aci * Math.PI / 30)))} 1)">` +
        `<rect x="${-w / 2 - 3}" y="${-h / 2 - 3}" width="${w + 6}" height="${h + 6}" rx="${k * 0.012}" fill="#fff" opacity="0.9"/>` +
        `<image x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" href="${e.r}" xlink:href="${e.r}"/>` +
        `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="#000" opacity="${karart}"/>` +
        `<rect x="${-w / 2}" y="${h / 2 + h * 0.04}" width="${w}" height="${h * 0.22}" fill="#000" opacity="0.25"/></g>`;
    }
    return o + '</g>';
  },
};

export const VARSAYILAN_RENK = '#f5a524';

// t anındaki kare: tam SVG belgesi
export function svgCiz(ad, p, t, W, H) {
  const s = SABLONLAR[ad] || KATMAN_GECISLERI[ad];
  if (!s) throw new Error(`Grafik şablonu yok: ${ad}`);
  const d = p.sure || s.sure || 0.8;
  let ic = s.ciz({ W, H, t: Math.min(Math.max(t, 0), d), d, p: { renk: VARSAYILAN_RENK, ...p, renkVerildi: !!p.renk } });
  // parlama: grafiğin kendi renkleriyle yumuşak ışık halesi
  if (p.parlama && !s.grup) {
    const g = Math.min(W, H) * 0.012 * (Number(p.parlama) || 1);
    ic = `<defs><filter id="parla" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur in="SourceGraphic" stdDeviation="${g}" result="b"/>` +
      `<feComponentTransfer in="b" result="b2"><feFuncA type="linear" slope="1.6"/></feComponentTransfer><feMerge><feMergeNode in="b2"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><g filter="url(#parla)">${ic}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${ic}</svg>`;
}
