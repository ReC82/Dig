'use strict';
/**
 * derive-empty-field.js — champ vide (#235) : `crop-sown` sans ses graines, donc même terre, même cadrage et aucun appel d'API.
 * Chaque graine (pixels clairs) est recouverte par la terre du même sillon, prise entre deux graines, avec un bord fondu.
 * Usage : node tools/village/derive-empty-field.js
 */
const path = require('path');
const sharp = require('sharp');
const DIR = path.join(__dirname, '..', '..', 'public', 'assets', 'village', 'v1');

(async () => {
  const { data, info } = await sharp(path.join(DIR, 'crop-sown-768.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info, mask = Buffer.alloc(W * H), out = Buffer.from(data);
  const inFurrow = i => { const x = i % W, y = Math.floor(i / W); return x > 140 && x < 640 && [200, 327, 464, 603].some(r => Math.abs(y - r) < 16); };   // les graines sont là, nulle part ailleurs
  for (let i = 0; i < W * H; i++) if (inFurrow(i) && data[i * 4 + 3] > 200 && data[i * 4] > 150 && data[i * 4 + 1] > 100) mask[i] = 255;
  // Masque élargi (contour sombre et reflet de la graine compris) puis adouci
  const wide = Buffer.alloc(W * H), R = 9;
  for (let y = R; y < H - R; y++) for (let x = R; x < W - R; x++) if (mask[y * W + x]) for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R) wide[(y + dy) * W + x + dx] = 255;
  const soft = await sharp(wide, { raw: { width: W, height: H, channels: 1 } }).blur(2).extractChannel(0).raw().toBuffer();
  const SHIFT = 46;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, a = soft[i] / 255;
    if (!a) continue;
    const from = (y * W + (x < W * 0.7 ? x + SHIFT : x - SHIFT)) * 4;
    for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(data[i * 4 + k] * (1 - a) + data[from + k] * a);
  }
  for (const size of [768, 256]) await sharp(out, { raw: { width: W, height: H, channels: 4 } }).resize(size, size).webp({ quality: 88, alphaQuality: 95 }).toFile(path.join(DIR, `crop-empty-${size}.webp`));
})();
