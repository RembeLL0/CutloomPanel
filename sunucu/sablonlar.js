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

export const SABLONLAR = {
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
};

export const VARSAYILAN_RENK = '#f5a524';

// t anındaki kare: tam SVG belgesi
export function svgCiz(ad, p, t, W, H) {
  const s = SABLONLAR[ad];
  if (!s) throw new Error(`Grafik şablonu yok: ${ad}`);
  const d = p.sure || s.sure;
  const ic = s.ciz({ W, H, t: Math.min(Math.max(t, 0), d), d, p: { renk: VARSAYILAN_RENK, ...p } });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${ic}</svg>`;
}
