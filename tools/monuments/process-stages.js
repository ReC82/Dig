#!/usr/bin/env node
/**
 * tools/monuments/process-stages.js — post-traitement DÉTERMINISTE des illustrations de stades (#132), sans appel réseau.
 *
 * Pour chaque monument × stade de generate-stage.js : dernière source PNG (art/monuments/v1/source/) → WebP opaques
 * 640 px (fiche détail) et 320 px (vignette de galerie) dans public/assets/monuments/v1/<slug>-<stade>-<taille>.webp.
 * Le serveur découvre seul ces fichiers (monuments.stageAssets) ; l'URL porte une empreinte du contenu (cache immuable).
 * Contrôle : planche contact (une ligne par monument, stades 0 → 100) si --checks <dossier>.
 *
 * Usage : node tools/monuments/process-stages.js [--checks <dossier>] [--only <slug>]
 */
'use strict';

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { MONUMENTS, STAGES } = require('./generate-stage');

const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(ROOT, 'art', 'monuments', 'v1', 'source');
const OUT = path.join(ROOT, 'public', 'assets', 'monuments', 'v1');
const SIZES = [640, 320];

function latest(slug, stage) {
  if (!fs.existsSync(SRC)) return null;
  const f = fs.readdirSync(SRC).filter(n => n.startsWith(`${slug}-${stage}-`) && n.endsWith('.png')).sort().pop();
  return f ? path.join(SRC, f) : null;
}

async function main() {
  const ci = process.argv.indexOf('--checks');
  const checks = ci > 0 ? process.argv[ci + 1] : null;
  const oi = process.argv.indexOf('--only');
  const only = oi > 0 ? process.argv[oi + 1] : null;
  fs.mkdirSync(OUT, { recursive: true });
  const report = {};
  const rows = [];
  for (const slug of Object.keys(MONUMENTS)) {
    if (only && slug !== only) continue;
    const row = [];
    for (const stage of STAGES) {
      const src = latest(slug, stage);
      if (!src) { report[`${slug}-${stage}`] = 'source absente'; row.push(null); continue; }
      const bytes = {};
      for (const size of SIZES) {
        const file = path.join(OUT, `${slug}-${stage}-${size}.webp`);
        await sharp(src).removeAlpha().resize(size, size, { fit: 'cover', kernel: 'lanczos3' }).webp({ quality: size >= 640 ? 80 : 76, effort: 6 }).toFile(file);
        bytes[size] = fs.statSync(file).size;
      }
      report[`${slug}-${stage}`] = { source: path.relative(ROOT, src), bytes };
      row.push(path.join(OUT, `${slug}-${stage}-320.webp`));
    }
    if (MONUMENTS[slug].sprite && latest(slug, 'sprite')) {   // #210 : version détourée, posée en bas du cadre comme un bâtiment
      const { data, info } = await sharp(latest(slug, 'sprite')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      for (let k = 3; k < data.length; k += 4) if (data[k] <= 3) data[k - 3] = data[k - 2] = data[k - 1] = data[k] = 0;
      if (data[3] || data[(info.width - 1) * 4 + 3]) throw new Error(`${slug}-sprite : fond non transparent`);
      const cut = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).trim({ threshold: 16 }).png().toBuffer({ resolveWithObject: true });
      const { width: w, height: h } = cut.info, side = Math.max(w, h);
      const square = await sharp({ create: { width: side, height: side, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([{ input: cut.data, left: Math.round((side - w) / 2), top: side - h }]).png().toBuffer();
      for (const size of SIZES) await sharp(square).resize(size, size).webp({ quality: 86, alphaQuality: 100, effort: 6 }).toFile(path.join(OUT, `${slug}-sprite-${size}.webp`));
    }
    rows.push(row);
  }
  if (checks && rows.length) {
    fs.mkdirSync(checks, { recursive: true });
    const S = 320, comp = [];
    rows.forEach((row, y) => row.forEach((f, x) => { if (f) comp.push({ input: f, left: x * S, top: y * S }); }));
    await sharp({ create: { width: S * STAGES.length, height: S * rows.length, channels: 3, background: '#000' } })
      .composite(comp).png().toFile(path.join(checks, 'monument-stages.png'));
  }
  console.log(JSON.stringify(report, null, 2));
}

if (require.main === module) main().catch(err => { console.error(err); process.exit(1); });
