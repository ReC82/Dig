#!/usr/bin/env node
/**
 * tools/village/fill-last-row.js — complète DÉTERMINISTEMENT le sillon de devant laissé vide par une image de culture (#240), sans appel réseau.
 * Le troisième sillon (plantes comprises) est recopié sur le quatrième, bords fondus ; le reste de l'image est inchangé. Écrit une nouvelle source horodatée
 * <id>-<date>.rang4.png, classée après l'originale : process-assets.js prend la dernière.
 * Usage : node tools/village/fill-last-row.js <id> [<id>…]     (ex. crop-cendrelle-ripe)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const SRC = path.resolve(__dirname, '..', '..', 'art', 'village', 'v1', 'source');
// Repères du carré de terre commun (crop-sown, 1024 px) : bande du 3e sillon, pas entre deux sillons, fondu
const BAND = { top: 500, bottom: 668, left: 100, right: 924 }, STEP = 187, FADE = 14;

async function fill(id) {
  const f = fs.readdirSync(SRC).filter(n => n.startsWith(`${id}-`) && n.endsWith('.png') && !n.includes('.rang4')).sort().pop();
  if (!f) throw new Error(`source absente : ${id}`);
  const { data, info } = await sharp(path.join(SRC, f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width;
  if (W !== 1024 || info.height !== 1024) throw new Error(`${id} : 1024 × 1024 attendu`);
  const out = Buffer.from(data), ramp = d => Math.max(0, Math.min(1, d / FADE));
  for (let y = BAND.top; y < BAND.bottom; y++) for (let x = BAND.left; x < BAND.right; x++) {
    const k = ramp(y - BAND.top) * ramp(BAND.bottom - 1 - y) * ramp(x - BAND.left) * ramp(BAND.right - 1 - x), s = (y * W + x) * 4, t = ((y + STEP) * W + x) * 4;
    if (data[s + 3] > 200 && data[t + 3] > 200) for (let c = 0; c < 3; c++) out[t + c] = Math.round(data[s + c] * k + data[t + c] * (1 - k));
  }
  const file = path.join(SRC, `${f.slice(0, -4)}.rang4.png`);
  await sharp(out, { raw: { width: W, height: W, channels: 4 } }).png({ compressionLevel: 9 }).toFile(file);
  return path.basename(file);
}
module.exports = { fill };
if (require.main === module) Promise.all(process.argv.slice(2).map(fill)).then(l => console.log(l.join('\n'))).catch(e => { console.error(e.message); process.exit(1); });
