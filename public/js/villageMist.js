/**
 * villageMist.js — Brume autour de la forêt du village (#284) : le monde encore inexploré, à la place du fond noir.
 *
 * Décor seulement. Les nuages dérivent très lentement DANS un masque immobile (#290) : les limites ne bougent jamais. La brume dépend du terrain (VillageGrid.surroundings) : elle recule quand le village grandit et ne couvre jamais une
 * parcelle possédée, en travaux ou voisine, ni la première rangée de forêt. Même dessin pour tous et à chaque affichage (hachage des coordonnées).
 *
 *   - `mask(cells)` : opacité par morceaux de parcelle, calculée une fois par terrain ;
 *   - `draw(...)` : nuages (motif répétable) découpés par ce masque, dans un calque réduit. `target` : canevas posé sur la carte (animé) ; sans lui, dessin sur la carte.
 */
const VillageMist = (() => {
  'use strict';

  const ROWS = 3;                       // rangées de décor dessinées autour des parcelles aménageables ; la dernière est entièrement sous la brume
  const CLEAR = 1.15, FULL = 2.5;       // distance (en parcelles) où la brume commence, puis couvre tout
  const RES = 8;                        // précision du masque : points par parcelle
  const BASE = '#8a9f95';               // teinte moyenne, aussi sous les nuages
  const TILE = 512, SPAN = 8;           // motif de nuages : pixels, et parcelles couvertes
  const DRIFT = 0.055, SWELL = 19;      // dérive (parcelles par seconde) et période du voile secondaire (secondes)
  const LAYER = 160000;                 // points au plus dans le calque de brume : même coût sur téléphone et sur PC

  const _hash = (x, y) => (typeof VillageAssets !== 'undefined' ? VillageAssets : require('./villageAssets')).hash2(x, y);
  const _smooth = t => t * t * (3 - 2 * t);
  /** Bruit doux et stable, de −0,5 à 0,5 : bord de brume irrégulier, sans ligne droite. */
  function _noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = _smooth(x - ix), fy = _smooth(y - iy), v = (a, b) => _hash(a + 911, b + 577) % 1000 / 999;
    return (v(ix, iy) * (1 - fx) + v(ix + 1, iy) * fx) * (1 - fy) + (v(ix, iy + 1) * (1 - fx) + v(ix + 1, iy + 1) * fx) * fy - 0.5;
  }
  /** Opacité (0 à 1) au point (x, y), en parcelles ; `near` = parcelles à ne jamais couvrir. */
  function alphaAt(near, x, y) {
    let d2 = Infinity;
    for (const p of near) {
      const dx = Math.max(p.px - x, 0, x - p.px - 1), dy = Math.max(p.py - y, 0, y - p.py - 1), d = dx * dx + dy * dy;
      if (d < d2) { d2 = d; if (!d) return 0; }
    }
    const d = Math.sqrt(d2) + _noise(x * 1.7, y * 1.7) * 0.34 + _noise(x * 4.1, y * 4.1) * 0.14;
    return _smooth(Math.max(0, Math.min(1, (d - CLEAR) / (FULL - CLEAR))));
  }
  /** Masque du terrain : { x0, y0, w, h } en parcelles et valeurs 0–255 (ligne par ligne). Le bord extérieur est toujours opaque. */
  function mask(cells, bounds) {
    const near = [...cells.values()].filter(c => c.d === 0), b = bounds(near), x0 = b.x0 - ROWS, y0 = b.y0 - ROWS, w = b.x1 - b.x0 + 2 * ROWS, h = b.y1 - b.y0 + 2 * ROWS;
    const W = w * RES, H = h * RES, a = new Uint8ClampedArray(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const c = cells.get(`${x0 + Math.floor(i / RES)},${y0 + Math.floor(j / RES)}`);
      a[j * W + i] = !c || !i || !j || i === W - 1 || j === H - 1 ? 255 : c.d === 0 ? 0 : alphaAt(near, x0 + (i + 0.5) / RES, y0 + (j + 0.5) / RES) * 255;
    }
    return { x0, y0, w, h, W, H, a };
  }

  // ── Navigateur ─────────────────────────────────────────────────────────────
  const _canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  let _clouds = null, _layer = null;
  /** Nappe de nuages peinte (texture répétable du village), adoucie une fois pour toutes ; null tant que l'image n'est pas là : teinte unie. */
  function _pattern() {
    if (_clouds) return _clouds;
    const im = VillageAssets.image(VillageAssets.terrainUrl('mist', TILE)); if (!im) return null;
    const c = _canvas(TILE, TILE), g = c.getContext('2d');
    g.drawImage(im, 0, 0, TILE, TILE); g.globalAlpha = 0.22; g.fillStyle = BASE; g.fillRect(0, 0, TILE, TILE);
    return (_clouds = c);
  }
  /** Masque en image : seule l'opacité compte. */
  function image(m) {
    const c = _canvas(m.W, m.H), g = c.getContext('2d'), d = g.createImageData(m.W, m.H);
    for (let i = 0; i < m.a.length; i++) d.data[i * 4 + 3] = m.a[i];
    g.putImageData(d, 0, 0);
    return c;
  }
  /**
   * Pose la brume sur `ctx`. `m` : masque et son image (`m.img`) ; `P` : taille d'une parcelle dans le monde ; `cam` : { x, y, s } ;
   * `cw`, `ch` : taille de la carte à l'écran. Calque réduit : le flou de la brume ne le montre pas, et le coût reste faible.
   * `t` : temps de l'animation (s) ; 0 = brume fixe de #284. `target` : le calque lui-même, agrandi par le navigateur (rien n'est posé sur `ctx`).
   */
  function draw(ctx, m, P, cam, cw, ch, t = 0, target = null) {
    const Q = Math.min(0.5, Math.sqrt(LAYER / (cw * ch))), W = Math.max(1, Math.ceil(cw * Q)), H = Math.max(1, Math.ceil(ch * Q));
    const layer = target || _layer || (_layer = _canvas(W, H));
    if (layer.width !== W || layer.height !== H) { layer.width = W; layer.height = H; if (target) { layer.style.width = `${W / Q}px`; layer.style.height = `${H / Q}px`; } }
    const g = layer.getContext('2d'), k = cam.s * Q, tx = (cw / 2 - cam.x * cam.s) * Q, ty = (ch / 2 - cam.y * cam.s) * Q;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
    const x = tx + m.x0 * P * k, y = ty + m.y0 * P * k, w = m.w * P * k, h = m.h * P * k;
    g.imageSmoothingEnabled = true; g.drawImage(m.img, x, y, w, h);
    // tout autour du masque : brume pleine (1 px de recouvrement, aucun fil clair)
    g.fillStyle = '#000';
    if (y > -1) g.fillRect(0, 0, W, y + 1);
    if (y + h < H + 1) g.fillRect(0, y + h - 1, W, H - y - h + 2);
    if (x > -1) g.fillRect(0, 0, x + 1, H);
    if (x + w < W + 1) g.fillRect(x + w - 1, 0, W - x - w + 2, H);
    g.globalCompositeOperation = 'source-in';
    const z = P * SPAN / TILE, tile = _pattern(), pat = tile && g.createPattern(tile, 'repeat');
    // motif répétable : décalage ramené à un tour complet, donc boucle sans saut
    const sheet = (f, dx, dy) => { const q = k * z * f, ox = tx - dx * P * k, oy = ty - dy * P * k; g.setTransform(q, 0, 0, q, ox, oy); g.fillStyle = pat || BASE; g.fillRect(-ox / q, -oy / q, W / q, H / q); };
    sheet(1, (t * DRIFT) % SPAN, (t * DRIFT * 0.25) % SPAN);
    if (t && pat) {   // seconde nappe, plus large et à contre-sens, qui va et vient : les nuages changent doucement de forme
      const f = 1.5, turn = SPAN * f;
      g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.3 * (1 - Math.cos(t * Math.PI * 2 / SWELL)); sheet(f, turn - (t * DRIFT * 0.6) % turn, 0); g.globalAlpha = 1;
    }
    if (target) return;
    ctx.save(); ctx.setTransform(ctx.canvas.width / cw, 0, 0, ctx.canvas.height / ch, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(layer, 0, 0, W / Q, H / Q); ctx.restore();
  }

  return { ROWS, CLEAR, BASE, SPAN, DRIFT, SWELL, alphaAt, mask, image, draw };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = VillageMist;
