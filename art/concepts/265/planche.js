/** Planches comparatives : node art/concepts/265/planche.js <captures> <sortie.jpg> <largeur de vignette> <état:taille>… (une ligne par état) */
const sharp = require('../../../node_modules/sharp'), [, , IN, OUT, W, ...ROWS] = process.argv, w = +W, G = 14, L = 40;
const NAMES = (process.env.THEMES || 'actuel,a,b,c').split(','), LAB = { actuel: 'Actuel', a: 'A · Lanterne', b: 'B · Galerie des mineurs', c: 'C · Grotte lumineuse' };
(async () => {
  const comp = []; let y = 0, W0 = NAMES.length * (w + G) + G;
  for (const r of ROWS) {
    const [st, sz] = r.split(':'); let h = 0;
    for (const [i, t] of NAMES.entries()) { const b = await sharp(`${IN}/${t}-${sz}-${st}.png`).resize({ width: w }).toBuffer({ resolveWithObject: true }); h = b.info.height; comp.push({ input: b.data, left: G + i * (w + G), top: y + L }, { input: Buffer.from(`<svg width="${w}" height="${L}"><text x="${w / 2}" y="27" font-family="DejaVu Sans, sans-serif" font-size="${Math.min(19, w / 17)}" font-weight="700" text-anchor="middle" fill="#fff">${LAB[t]}</text></svg>`), left: G + i * (w + G), top: y }); }
    y += L + h + G;
  }
  await sharp({ create: { width: W0, height: y, channels: 3, background: '#4a4a52' } }).composite(comp).jpeg({ quality: 82 }).toFile(OUT);
})();
