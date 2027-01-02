/**
 * villageLife.js — Vie du village (#290) : effets discrets des bâtiments RÉELLEMENT au travail (fumée, lueur, aura, étincelles, copeaux…).
 *
 * Décor seulement : aucune requête, aucune donnée modifiée. L'activité est lue dans la vue du serveur (GET /api/village) et comparée à l'heure du
 * serveur : l'effet s'arrête à l'échéance, même hors ligne. « Prêt », « en pause », « suspendu » et « inactif » n'ont jamais d'effet.
 *
 *   - `FX`      : effets par IMAGE de bâtiment, ancrés en fractions du visuel (0–1). Nouvelle image = nouvelle ligne ici, sinon aucun effet ;
 *   - `active`  : ce bâtiment travaille-t-il maintenant ? 'job' (Scierie : aussi 'job:oven', 'job:both') | 'works' (chantier) | null : un seul effet par bâtiment, quel que soit le nombre de lots ;
 *   - `parts`   : grains à dessiner à l'instant `t` (secondes). Calcul pur, borné, sans état ;
 *   - `draw`    : dessin des effets visibles sur le calque d'animation de la carte (villageMist : même horloge, voir village.js).
 */
const VillageLife = (() => {
  'use strict';

  const FPS = 12;                       // images par seconde du calque : assez pour une dérive douce, peu pour la batterie
  const MAX = 24;                       // bâtiments animés à la fois au plus
  const MIN_PX = 22, FULL_PX = 64;      // côté du bâtiment à l'écran : rien en dessous du premier ; entre les deux, grains un peu grossis pour rester lisibles
  const RISE = 1.1;                     // hauteur de la fumée au-dessus du bâtiment, en cases, si la place est libre

  const GREY = '236,238,240', FIRE = '255,150,46', SPARK = '255,214,120', WOOD = '236,190,112', DUST = '214,186,140';
  /** Cheminées, foyers et cristaux relevés sur les visuels `<fichier>-768.webp`. smoke/glow/aura/sparks/chips : [x, y, (rayon ou largeur), couleur]. */
  const FX = {
    'forge-1': { smoke: [0.775, 0.05, GREY], glow: [0.387, 0.765, 0.15, FIRE] },
    'foundry-1': { smoke: [0.5, 0.03, GREY], glow: [0.5, 0.72, 0.17, FIRE] },
    'alchemy-1': { smoke: [0.855, 0.04, '196,244,206'], glow: [0.395, 0.72, 0.15, '96,255,150'], sparks: [0.395, 0.68, 0.13, '176,255,196'] },
    'pharmacy-1': { smoke: [0.263, 0.03, '226,242,226'] },
    'arcane-1': { aura: [0.395, 0.12, 0.36, '186,128,255'], sparks: [0.395, 0.2, 0.2, '222,196,255'], glow: [0.8, 0.73, 0.13, '150,110,255'] },
    'sanctuary-1': { aura: [0.5, 0.13, 0.36, '90,226,255'], sparks: [0.5, 0.22, 0.2, '196,246,255'], glow: [0.5, 0.72, 0.15, '90,226,255'] },
    'crafting-1': { chips: [0.35, 0.79, 0.1, SPARK] },
    'mechanics-1': { chips: [0.34, 0.8, 0.1, SPARK] },
    'sawmill-1': { chips: [0.55, 0.79, 0.12, WOOD] },
    'leather-1': { chips: [0.47, 0.74, 0.12, '232,176,120'] },
    'training-1': { dust: [0.52, 0.7, 0.2, DUST] },
    'compost-1': { sparks: [0.3, 0.68, 0.3, '176,232,120'] },
    'well-1': { ripple: [0.46, 0.7, 0.17, '170,226,255'] },
    'incubator-1': { aura: [0.5, 0.48, 0.44, '255,206,110'] },
    'incubator-event-1': { aura: [0.5, 0.48, 0.44, '190,232,255'] },
  };
  const KILN = [0.66, 0.66, 0.34];     // #296, four à charbon posé devant la Scierie : coin et côté, en fractions de son visuel
  const OVEN = { smoke: [0.83, 0.73, GREY], glow: [0.83, 0.925, 0.07, FIRE] };
  const WORKS = { dust: [0.5, 0.9, 0.36, DUST] };   // chantier : poussière au pied du bâtiment

  /** Au moins un emplacement en marche (#297). */
  const _any = (v, now) => !!v && (v.jobs || [v.job]).some(j => _running(j, now));
  const _running = (j, now) => !!j && !j.paused && j.endsAt != null && j.endsAt > now;
  /** Production en cours dans ce bâtiment. `d` : vue du serveur ; `now` : heure du serveur ; `inc` : état regroupé de l'incubateur (VillageGrid.incGroup). */
  function _job(d, b, now, inc) {
    switch (b.kind) {
      case 'foundry': return _any(d.smelting, now);
      case 'forge': return !(d.buildings || []).some(x => x.kind === 'foundry') && _any(d.smelting, now);   // la fonte a déménagé (#203)
      case 'alchemy': return _running(d.alchemy && d.alchemy.potions && d.alchemy.potions.job, now);
      case 'arcane': return _running(d.magic && d.magic.job, now);
      case 'pharmacy': return _running(d.pharmacy && d.pharmacy.job, now);
      case 'compost': return _running(d.compost && d.compost.job, now);
      case 'crafting': return _running(d.chestKeys && d.chestKeys.job, now);
      case 'sawmill': return _any(d.sawmill, now);
      case 'mechanics': return _running(d.mechanics && d.mechanics.job, now);
      case 'leather': return _running(d.leather && d.leather.job, now);
      case 'sanctuary': return _running(d.lithomancy && d.lithomancy.job, now);
      case 'training': return _any(d.training, now);
      case 'incubator': return !!inc && inc.state === 'run';
      case 'well': { const w = d.crops && d.crops.well && (d.crops.well.buckets || []).find(x => x.buildingId === b.id); return !!w && w.readyMs > now; }
      default: return false;
    }
  }
  function active(d, b, now, inc) {
    if (!d || !b) return null;
    const job = _job(d, b, now, inc), oven = b.kind === 'sawmill' && _running(d.charcoal && d.charcoal.job, now);
    if (job || oven) return !oven ? 'job' : job ? 'job:both' : 'job:oven';   // #296 : deux files, deux effets
    return _running(b.work, now) || (b.kind === 'training' && _running(d.training && d.training.site, now)) ? 'works' : null;
  }
  /** Effet d'un bâtiment : celui de son image si elle est connue, la poussière pour un chantier, sinon rien (jamais de fumée inventée). */
  const fxOf = (mode, file) => (mode === 'works' ? WORKS : mode === 'job' ? FX[file] || null : mode === 'job:oven' ? OVEN : mode === 'job:both' ? { ...FX[file], ...OVEN } : null);

  // ── Grains ─────────────────────────────────────────────────────────────────
  const _frac = x => x - Math.floor(x), TAU = Math.PI * 2;
  /** Montée rapide puis disparition lente : 0 aux deux bouts, donc aucun saut au rebouclage. */
  const _fade = u => Math.min(1, u * 6) * Math.pow(1 - u, 0.75);
  const _breath = (t, k) => 0.5 + 0.3 * Math.sin(t * TAU / 3.7 + k) + 0.2 * Math.sin(t * TAU / 2.3 + k * 2.1);   // 0 à 1, sans flash
  /**
   * Grains d'un effet à l'instant `t` : [{ k: 'puff' | 'dot' | 'ring' | 'glow', x, y, r, a, c }], x/y/r en fractions du visuel. `seed` décale deux bâtiments
   * voisins ; `up` = place libre au-dessus du visuel (en fractions) : sans place, la fumée se couche sur son propre toit au lieu de couvrir le voisin.
   */
  function parts(fx, t, seed = 0, up = 0.5) {
    const out = [], s = (seed % 97) / 97, add = (k, x, y, r, a, c) => out.push({ k, x, y, r, a: Math.max(0, Math.min(1, a)), c });
    for (const id of ['aura', 'glow']) if (fx[id]) { const [x, y, r, c] = fx[id], b = _breath(t, s * TAU + (id === 'glow' ? 1 : 0)); add('glow', x, y, r * (0.94 + 0.12 * b), 0.35 + 0.6 * b, c); }
    if (fx.smoke) {
      const [x, y, c] = fx.smoke, n = 6, free = up > 0.12, rise = free ? up : 0, lean = free ? -0.16 : x < 0.4 ? 0.42 : -0.3, fat = free ? 1 : 0.6;   // vent vers l'ouest ; couchée, elle suit son toit
      for (let i = 0; i < n; i++) {
        const u = _frac(t / 5 + i / n + s), sway = Math.sin(u * 5 + i * 2 + s * 9) * 0.02 * u;
        add('puff', x + u * (free ? u : 1) * lean + sway, y + (free ? -u * rise * 0.8 : 0.09 + 0.07 * u), (0.07 + 0.12 * u) * fat, _fade(u), c);
      }
    }
    if (fx.sparks) {
      const [x, y, w, c] = fx.sparks, n = 6;
      for (let i = 0; i < n; i++) { const u = _frac(t / 3.6 + i / n + s), q = _frac(i * 0.618 + s); add('dot', x + (q - 0.5) * 2 * w + Math.sin(u * 4 + i) * 0.02, y - u * 0.24, 0.032 * (1 - u * 0.4), _fade(u), c); }
    }
    if (fx.chips) {
      const [x, y, w, c] = fx.chips, n = 6;
      for (let i = 0; i < n; i++) { const u = _frac(t / 1.8 + i / n + s), dir = i % 2 ? 1 : -1, q = 0.5 + 0.5 * _frac(i * 0.618 + s); add('dot', x + dir * u * w * q * 1.5, y - 0.2 * q * Math.sin(Math.PI * Math.min(1, u * 1.1)) + u * 0.05, 0.03, Math.min(1, u * 8) * (1 - u * u), c); }
    }
    if (fx.dust) {
      const [x, y, w, c] = fx.dust, n = 4;
      for (let i = 0; i < n; i++) { const u = _frac(t / 4.4 + i / n + s), q = _frac(i * 0.618 + s) - 0.5; add('puff', x + q * 2 * w, y - u * 0.1, 0.07 + 0.09 * u, 0.8 * _fade(u), c); }
    }
    if (fx.ripple) { const [x, y, w, c] = fx.ripple; for (let i = 0; i < 2; i++) { const u = _frac(t / 3.2 + i / 2 + s); add('ring', x, y, w * (0.25 + 0.75 * u), _fade(u), c); } }
    return out;
  }

  // ── Navigateur ─────────────────────────────────────────────────────────────
  const _sprites = new Map();
  /** Tache douce prête à poser, une par couleur et par sorte (aucun dégradé recalculé pendant l'animation). */
  function _sprite(kind, c) {
    const key = `${kind}|${c}`; let s = _sprites.get(key);
    if (s) return s;
    s = document.createElement('canvas'); s.width = s.height = 64;
    const g = s.getContext('2d'), blob = (x, y, r, stops) => { const d = g.createRadialGradient(x, y, 0, x, y, r); for (const [o, a] of stops) d.addColorStop(o, `rgba(${c},${a})`); g.fillStyle = d; g.fillRect(0, 0, 64, 64); };
    if (kind === 'puff') for (const [x, y, r] of [[26, 34, 24], [40, 28, 21], [36, 42, 19]]) blob(x, y, r, [[0, 0.72], [0.55, 0.46], [1, 0]]);
    else if (kind === 'dot') blob(32, 32, 32, [[0, 1], [0.35, 0.95], [0.6, 0.35], [1, 0]]);
    else blob(32, 32, 32, [[0, 0.75], [0.45, 0.42], [1, 0]]);
    _sprites.set(key, s);
    return s;
  }
  /**
   * Dessine `list` = [{ fx, x, y, side, seed, up, clip: [x, y, w, h] }] (coordonnées de la carte), puis efface les pastilles et jauges `badges`
   * ([x, y, rayon] ou [x, y, l, h]) : une commande ou un « prêt » n'est jamais recouvert, y compris chez le voisin.
   */
  function draw(g, list, badges, t, scale) {
    for (const e of list) {
      const big = Math.max(1, Math.min(1.6, FULL_PX / (e.side * scale)));
      g.save(); g.beginPath(); g.rect(...e.clip); g.clip();
      for (const p of parts(e.fx, t, e.seed, e.up)) {
        const x = e.x + p.x * e.side, y = e.y + p.y * e.side, r = p.k === 'dot' ? Math.max(p.r * e.side, 2 / scale) : p.r * e.side * (p.k === 'puff' ? big : 1);
        g.globalAlpha = p.a;
        if (p.k === 'ring') { g.strokeStyle = `rgb(${p.c})`; g.lineWidth = Math.max(1.4 / scale, e.side * 0.02); g.beginPath(); g.ellipse(x, y, r, r * 0.42, 0, 0, TAU); g.stroke(); }
        else g.drawImage(_sprite(p.k, p.c), x - r, y - r, 2 * r, 2 * r);
      }
      g.restore();
    }
    if (!badges.length || !list.length) return;
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath();
    for (const b of badges) { if (b.length === 3) { g.moveTo(b[0] + b[2], b[1]); g.arc(b[0], b[1], b[2], 0, TAU); } else g.rect(...b); }
    g.fill(); g.restore();
  }

  return { FPS, MAX, MIN_PX, FULL_PX, RISE, FX, KILN, OVEN, active, fxOf, parts, draw };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = VillageLife;
