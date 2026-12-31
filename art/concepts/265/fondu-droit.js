/** #282 : moitié droite du décor B avec son fondu déjà dans l'image (aucun masque calculé par le navigateur). node art/concepts/265/fondu-droit.js */
const sharp = require('sharp'), path = require('path');
(async () => {
  const src = path.join(__dirname, 'camp.webp'), out = path.join(__dirname, '../../../public/assets/decor/v1/galerie-droite.webp');
  const { width: w, height: h } = await sharp(src).metadata(), x0 = Math.round(w * 0.55), cw = w - x0;
  const { data } = await sharp(src).extract({ left: x0, top: 0, width: cw, height: h }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let y = 0; y < h; y++) for (let x = 0; x < cw; x++) { const t = Math.min(1, x / (w * 0.17)); data[(y * cw + x) * 4 + 3] = Math.round(255 * t * t * (3 - 2 * t)); }
  console.log(w, h, await sharp(data, { raw: { width: cw, height: h, channels: 4 } }).webp({ quality: 80, alphaQuality: 80 }).toFile(out));
})();
