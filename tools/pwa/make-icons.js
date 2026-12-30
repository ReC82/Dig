#!/usr/bin/env node
/**
 * tools/pwa/make-icons.js — icônes d'installation (Android, iOS, PC) de DIG! : emblème du logo B (#272 ; pioche dorée avant, #21).
 *
 * Source : art/logo/b-feu/source/carre-*.png (#264), aucun appel réseau. Le fond est uni et identique au `background_color` du
 * manifest : l'écran de démarrage composé par Android ne montre donc aucun carré autour de l'emblème.
 * Les fichiers servis sont en cache pour un an : un nouveau dessin = un nouveau nom de fichier, sinon les applis installées gardent l'ancien.
 * Usage : node tools/pwa/make-icons.js (sharp en devDependency). Les PNG produits sont versionnés dans public/assets/pwa/.
 */
'use strict';
const path  = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..', '..');
const OUT  = path.join(ROOT, 'public', 'assets', 'pwa');
const SRC  = path.join(ROOT, 'art', 'logo', 'b-feu', 'source', 'carre-20261230T033001.png');
const BG   = JSON.parse(require('fs').readFileSync(path.join(ROOT, 'public', 'manifest.webmanifest'), 'utf8')).background_color;

/** Plus petit cercle (centre approché) contenant tous les pixels visibles : sert à respecter la zone sûre ronde. */
async function circle(png) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pts = [];
  for (let y = 0; y < info.height; y += 2) {   // seuls les bords de chaque ligne comptent
    const xs = [];
    for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 4 + 3] > 20) xs.push(x);
    if (xs.length) pts.push([xs[0], y], [xs[xs.length - 1], y]);
  }
  let cx = info.width / 2, cy = info.height / 2, far;
  for (let step = 0.1; step > 1e-4; step *= 0.98) {   // avance vers le point le plus éloigné, de moins en moins
    far = pts.reduce((a, p) => (Math.hypot(p[0] - cx, p[1] - cy) > Math.hypot(a[0] - cx, a[1] - cy) ? p : a));
    cx += (far[0] - cx) * step; cy += (far[1] - cy) * step;
  }
  return { cx, cy, r: Math.max(...pts.map(p => Math.hypot(p[0] - cx, p[1] - cy))), w: info.width };
}

/**
 * `round` : l'emblème tient dans un cercle de diamètre `fill` × côté (zone sûre « maskable » : 0,8) ; sinon sa plus grande dimension
 * vaut `fill` × côté, centrée.
 */
async function render(file, size, fill, radius, round = false) {
  const png = await sharp(SRC).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 20 }).png().toBuffer();
  const m = await sharp(png).metadata();
  const c = round ? await circle(png) : { cx: m.width / 2, cy: m.height / 2, r: Math.max(m.width, m.height) / 2, w: m.width }, k = (size * fill / 2) / c.r;
  const logo = await sharp(png).resize({ width: Math.round(c.w * k) }).toBuffer();
  const bg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * radius}" fill="${BG}"/></svg>`;
  const i = await sharp(Buffer.from(bg)).composite([{ input: logo, left: Math.round(size / 2 - c.cx * k), top: Math.round(size / 2 - c.cy * k) }])
    .png({ compressionLevel: 9, effort: 10 }).toFile(path.join(OUT, file));
  console.log(`${file} (${size}×${size}, ${(i.size / 1024).toFixed(1)} Ko)`);
}

(async () => {
  await render('digling-192.png',          192, 0.86, 0.22);
  await render('digling-512.png',          512, 0.86, 0.22);
  await render('digling-maskable-512.png', 512, 0.79, 0, true);
  await render('apple-touch-icon.png',     180, 0.84, 0);
})().catch((err) => { console.error(err); process.exit(1); });
