#!/usr/bin/env node
/**
 * draw-cave-placeholders.js — visuels PROVISOIRES de la grotte des Karstos (#184), dessinés en vectoriel : aucun appel IA.
 * Écrit les SVG dans art/creatures/caves/source/ et les WebP dans public/assets/creatures/caves/v1/. Tirage figé : même sortie à chaque fois.
 * Usage : node tools/creatures/draw-cave-placeholders.js
 */
'use strict';
const fs = require('fs'), path = require('path'), sharp = require('sharp');
const ROOT = path.join(__dirname, '..', '..'), SRC = path.join(ROOT, 'art/creatures/caves/source'), OUT = path.join(ROOT, 'public/assets/creatures/caves/v1');

let seed = 184;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const between = (a, b) => a + rnd() * (b - a);
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const poly = (pts, fill, extra = '') => `<polygon points="${pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}" fill="${fill}" stroke="${fill}" stroke-width="0.8" stroke-linejoin="round" ${extra}/>`;

/** Paroi facettée : grille de triangles, éclairée par une ou plusieurs lumières [x, y, rayon, couleur, force]. */
function wall(w, h, step, dark, light, lights) {
  const cols = Math.ceil(w / step) + 2, rows = Math.ceil(h / step) + 2, P = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) P.push([(x - 0.5) * step + between(-0.32, 0.32) * step, (y - 0.5) * step + between(-0.32, 0.32) * step]);
  let s = '';
  for (let y = 0; y < rows - 1; y++) for (let x = 0; x < cols - 1; x++) {
    const a = P[y * cols + x], b = P[y * cols + x + 1], c = P[(y + 1) * cols + x], d = P[(y + 1) * cols + x + 1];
    for (const t of [[a, b, c], [b, d, c]]) {
      const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
      let f = mix(dark, light, between(0.05, 0.4));
      for (const [lx, ly, r, col, k] of lights) f = mix(f, col, Math.max(0, 1 - Math.hypot(cx - lx, cy - ly) / r) * k);
      s += poly(t, f);
    }
  }
  return s;
}
/** Stalactite (dir 1) ou stalagmite (dir −1) à trois facettes, pointe luisante. */
function spike(x, y, w, h, dir, c, tip) {
  const k = [x + between(-0.1, 0.1) * w, y + dir * h];
  return poly([[x - w / 2, y], [x - w * 0.1, y], k], mix(c, '#ffffff', 0.16)) + poly([[x - w * 0.1, y], [x + w * 0.25, y], k], c) + poly([[x + w * 0.25, y], [x + w / 2, y], k], mix(c, '#000000', 0.3))
    + (tip ? poly([[k[0] - w * 0.07, k[1] - dir * h * 0.16], [k[0] + w * 0.09, k[1] - dir * h * 0.16], k], tip) : '');
}
const glow = (id, c, o = 0.8) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const TEAL = '#5fe0cf', LIME = '#cdbb92';
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${defs}</defs>${body}</svg>\n`;

/** Karsto : dos de stalagmites, museau clair, mousse luisante. Origine 256 × 256, regard vers la gauche. */
function karsto() {
  let s = '<ellipse cx="130" cy="222" rx="88" ry="11" fill="#000" opacity="0.18"/>';
  const back = [[60, 128, 26, 40, -26], [82, 100, 30, 54, -17], [110, 84, 32, 62, -7], [140, 80, 33, 66, 4], [170, 90, 32, 60, 15], [196, 112, 30, 52, 27], [213, 142, 26, 42, 42]];
  for (const [x, y, w, h, a] of back) s += `<g transform="rotate(${a} ${x} ${y})">${spike(x, y + 22, w, h + 16, -1, LIME, TEAL)}</g>`;
  s += '<path d="M52 176 C46 118 92 88 140 90 C192 92 226 128 222 178 C220 206 188 214 140 214 C92 214 56 208 52 176Z" fill="#b89c6c"/>';
  s += '<path d="M66 150 C82 112 118 98 150 101 C190 106 212 134 213 166 C188 142 156 134 122 138 C98 140 80 146 66 150Z" fill="#d8c79f"/>';
  for (const [x, y, w, h, a] of [[104, 134, 25, 36, -13], [134, 126, 27, 42, -2], [164, 130, 26, 38, 11], [190, 146, 23, 32, 24]]) s += `<g transform="rotate(${a} ${x} ${y})">${spike(x, y + 10, w, h, -1, '#d9caa4', TEAL)}</g>`;
  for (const [x, y, r] of [[176, 178, 13], [192, 188, 9], [160, 190, 8]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${mix(TEAL, '#2b7f78', 0.35)}"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.45}" fill="${TEAL}"/>`;
  for (const x of [92, 122, 168, 198]) s += `<path d="M${x - 13} 200 h26 v14 q0 9 -13 9 q-13 0 -13 -9Z" fill="#7d6242"/><path d="M${x - 13} 216 q13 10 26 0 v3 q-13 9 -26 0Z" fill="#5d472e"/>`;
  // Tête
  s += '<circle cx="104" cy="126" r="14" fill="#9c7d52"/><circle cx="103" cy="127" r="8" fill="#e6b9a0"/>';
  s += '<path d="M112 134 C132 150 130 192 104 202 C78 208 52 202 34 190 C22 182 22 174 32 169 C44 162 50 138 74 130 C88 126 102 127 112 134Z" fill="#ecdab6"/>';
  s += '<path d="M34 190 C52 202 78 208 104 202 C116 198 122 188 124 176 C100 190 62 192 30 182Z" fill="#d3bb8f"/>';
  s += '<ellipse cx="28" cy="175" rx="9" ry="7.5" fill="#4a3728"/><ellipse cx="25.500" cy="172.500" rx="3" ry="2" fill="#a58b78"/>';
  s += '<ellipse cx="78" cy="160" rx="13" ry="15" fill="#123f42"/><ellipse cx="78" cy="164" rx="9" ry="9" fill="#2a8f8a"/><circle cx="73.500" cy="154" r="5" fill="#fff"/><circle cx="83" cy="167" r="2.400" fill="#d6fff8"/>';
  s += '<path d="M42 189 q10 7 21 2" fill="none" stroke="#6b5138" stroke-width="3" stroke-linecap="round"/><ellipse cx="98" cy="182" rx="9" ry="5" fill="#eaa98c" opacity="0.6"/>';
  return s;
}
function egg() {
  let s = '<ellipse cx="128" cy="232" rx="62" ry="10" fill="#000" opacity="0.18"/>';
  const E = 'M128 26 C176 26 206 108 206 156 C206 204 172 234 128 234 C84 234 50 204 50 156 C50 108 80 26 128 26Z';
  s += `<clipPath id="e"><path d="${E}"/></clipPath><path d="${E}" fill="#dccba4"/><g clip-path="url(#e)">`;
  ['#efe2c2', '#d2be93', '#e4d4ae', '#c5ae80', '#dbc99f', '#b59c6e'].forEach((c, i) => { const y = 40 + i * 34; s += `<path d="M30 ${y + 16} C80 ${y - 6} 120 ${y + 26} 226 ${y} V${y + 36} C130 ${y + 60} 90 ${y + 28} 30 ${y + 52}Z" fill="${c}"/>`; });
  s += '<path d="M150 20 C230 60 230 230 130 240 L240 250 V20Z" fill="#6d5636" opacity="0.28"/>';
  for (const d of ['M92 78 L104 104 L94 128 L112 152', 'M152 96 L142 122 L158 146 L148 172', 'M104 152 L118 176']) s += `<path d="${d}" fill="none" stroke="${TEAL}" stroke-width="9" opacity="0.3" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#a5fff2" stroke-width="3.200" stroke-linejoin="round" stroke-linecap="round"/>`;
  s += '<ellipse cx="98" cy="76" rx="14" ry="25" fill="#fff" opacity="0.38" transform="rotate(20 98 76)"/></g>';
  for (const [x, w, h] of [[70, 30, 54], [104, 26, 38], [152, 28, 44], [186, 30, 58]]) s += spike(x, 238, w, h, -1, LIME, TEAL);
  return s;
}
/** Sol : paroi facettée claire, découpée sous la ligne donnée, avec une arête éclairée. */
let clip = 0;
function ground(w, h, line, light) {
  const id = `g${++clip}`, pts = line.map(p => p.join(',')).join(' ');
  return `<clipPath id="${id}"><polygon points="${pts} ${w + 10},${h} -10,${h}"/></clipPath><g clip-path="url(#${id})">${wall(w, h, 70, '#5a5145', mix('#8a7c64', light, 0.35), [[w * 0.5, line[0][1], w * 0.6, light, 0.35]])}</g>`
    + `<polyline points="${pts}" fill="none" stroke="${light}" stroke-width="5" stroke-linejoin="round" opacity="0.75"/>`;
}
const beads = (n, x0, x1, y0, y1) => Array.from({ length: n }, () => { const r = between(2, 5), x = between(x0, x1), y = between(y0, y1); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 3.5).toFixed(1)}" fill="url(#t)"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#b9fff4"/>`; }).join('');
function nestShape(x, y, k) {
  let s = `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="0" cy="10" rx="190" ry="120" fill="url(#t)"/>`;
  for (let i = -6; i <= 6; i++) s += spike(i * 19, 36, 34, 58 - Math.abs(i) * 2 + between(-6, 10), -1, mix(LIME, '#8d7a55', 0.25), TEAL);
  s += '<ellipse cx="0" cy="34" rx="126" ry="28" fill="#7b6a4b"/><ellipse cx="0" cy="30" rx="108" ry="19" fill="#3d3427"/><g transform="translate(-52 -84) scale(0.41)">' + egg().replace(/id="e"/, 'id="e2"').replace('url(#e)', 'url(#e2)') + '</g>';
  for (let i = -5; i <= 5; i++) s += spike(i * 23, 66 - Math.abs(i) * 2, 36, 32 + between(-4, 8), -1, LIME, null);
  return s + '</g>';
}
function scene() {   // 960 × 640 : entrée éclairée à gauche, sentier jusqu'au nid en haut à droite
  const w = 960, h = 640;
  let s = wall(w, h, 62, '#262b3a', '#454a5c', [[40, 330, 420, '#f2c98a', 0.75], [860, 200, 330, '#3fa79c', 0.62], [470, 380, 260, '#3a6f78', 0.35]]);
  s += '<path d="M0 210 C70 190 130 260 132 350 C134 420 90 470 0 480Z" fill="#ffe7b8"/><path d="M0 240 C50 226 96 280 98 350 C100 404 60 440 0 446Z" fill="#fff6dd"/>';
  for (const [x, ww, hh] of [[190, 60, 150], [250, 38, 90], [350, 70, 190], [420, 40, 100], [540, 66, 150], [600, 36, 84], [700, 58, 120], [930, 70, 120]]) s += spike(x, -4, ww, hh, 1, '#8b8478', TEAL);
  s += ground(w, h, [[-10, 478], [120, 450], [230, 380], [330, 372], [430, 440], [520, 380], [600, 318], [700, 372], [780, 330], [830, 250], [970, 236]], '#d9c6a0');
  s += '<path d="M-10 545 C60 540 100 540 134 530 C200 505 230 440 288 434 C360 430 380 500 446 506 C520 508 540 400 600 386 C660 376 690 440 756 436 C820 430 830 340 862 290" fill="none" stroke="#f3e6c4" stroke-width="26" stroke-linecap="round" stroke-dasharray="2 44" opacity="0.75"/>';
  for (const [x, y, ww, hh] of [[215, 480, 44, 80], [365, 560, 60, 104], [520, 520, 44, 84], [660, 500, 50, 92], [830, 500, 62, 120], [940, 420, 54, 110], [40, 640, 70, 84], [600, 640, 74, 86]]) s += spike(x, y, ww, hh, -1, '#a99a7c', TEAL);
  s += nestShape(862, 214, 0.62) + beads(26, 160, 950, 60, 600);
  return svg(w, h, s, glow('t', TEAL, 0.5));
}
function arena() {   // 960 × 540 : salle de combat, sol dégagé
  const w = 960, h = 540;
  let s = wall(w, h, 64, '#232838', '#434a5e', [[480, 200, 420, '#3d8f8a', 0.55], [90, 120, 260, '#c99a62', 0.4]]);
  for (const [x, ww, hh] of [[60, 74, 180], [150, 44, 96], [300, 60, 120], [430, 34, 66], [560, 50, 90], [690, 66, 150], [820, 46, 100], [910, 80, 190]]) s += spike(x, -4, ww, hh, 1, '#878073', TEAL);
  for (const [x, ww, hh] of [[40, 70, 130], [120, 44, 74], [850, 56, 92], [925, 76, 150]]) s += spike(x, 350, ww, hh, -1, '#9b8d71', TEAL);
  s += ground(w, h, [[-10, 350], [140, 330], [320, 322], [480, 318], [640, 322], [820, 332], [970, 350]], '#d9c6a0');
  s += '<ellipse cx="250" cy="446" rx="170" ry="34" fill="#efe0bb" opacity="0.4"/><ellipse cx="714" cy="400" rx="160" ry="31" fill="#efe0bb" opacity="0.4"/>' + beads(20, 20, 940, 30, 320);
  return svg(w, h, s, glow('t', TEAL, 0.5));
}
function nest() {   // 640 × 427
  const w = 640, h = 427;
  let s = wall(w, h, 54, '#222839', '#40475a', [[320, 220, 330, '#47b5a8', 0.7]]);
  for (const [x, ww, hh] of [[50, 60, 130], [120, 36, 70], [230, 50, 84], [410, 46, 90], [520, 40, 74], [596, 64, 140]]) s += spike(x, -4, ww, hh, 1, '#878073', TEAL);
  s += ground(w, h, [[-10, 330], [160, 318], [320, 312], [480, 318], [650, 330]], '#d9c6a0');
  return svg(w, h, s + nestShape(320, 268, 1.25) + beads(16, 20, 620, 30, 380), glow('t', TEAL, 0.55));
}

(async () => {
  fs.mkdirSync(SRC, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
  const files = { karsto: svg(256, 256, karsto()), 'karsto-oeuf': svg(256, 256, egg()), calcaire: scene(), arene: arena(), nid: nest() };
  for (const [n, s] of Object.entries(files)) {
    fs.writeFileSync(path.join(SRC, `${n}.svg`), s);
    const info = await sharp(Buffer.from(s)).webp({ quality: 82 }).toFile(path.join(OUT, `${n}.webp`));
    console.log(`${n}.webp ${info.width}×${info.height} ${Math.round(info.size / 1024)} Ko`);
  }
})();
