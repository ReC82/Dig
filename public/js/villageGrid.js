/**
 * villageGrid.js — Géométrie du village personnel (#136), PARTAGÉE par le serveur (require) et le navigateur.
 *
 * Une seule définition des coordonnées et des règles de placement : le navigateur s'en sert pour l'aperçu
 * (vert/rouge), le serveur pour la décision. Aucune dépendance, aucune donnée de jeu.
 *
 * Monde : parcelles de `parcelSize × parcelSize` cases. `gridParcels` ne sert plus qu'à situer la première parcelle (celle du
 * terrain acheté, (3, 3) pour 7) : la carte s'étend autour d'elle dans les quatre directions, coordonnées NÉGATIVES comprises (#284),
 * jusqu'à REACH parcelles de distance. Aucune parcelle existante ne change donc de coordonnées. Les extensions sont des parcelles adjacentes (haut/bas/gauche/droite) à une parcelle
 * possédée. Un bâtiment occupe un rectangle w × h de cases entièrement possédées, sans chevauchement ; la
 * maison principale tient entièrement dans la première parcelle.
 */
const VillageGrid = (() => {
  'use strict';

  const firstParcel = gridParcels => { const c = Math.floor(gridParcels / 2); return { px: c, py: c }; };
  /** Borne de sécurité (#284) : distance maximale à la première parcelle, par axe. Au-delà des 14 couronnes et des 225 parcelles réglables au panel. */
  const REACH = 24;
  const inWorld = (px, py, gridParcels) => { const o = firstParcel(gridParcels); return Math.abs(px - o.px) <= REACH && Math.abs(py - o.py) <= REACH; };
  const pkey = (px, py) => `${px},${py}`;
  const parcelOfTile = (x, y, size) => ({ px: Math.floor(x / size), py: Math.floor(y / size) });
  const isInt = v => Number.isSafeInteger(v);

  /** Ensemble des parcelles possédées (clés « px,py »). */
  function ownedSet(parcels) { return new Set((parcels || []).map(p => pkey(p.px, p.py))); }

  /** Parcelles achetables : adjacentes (4 voisins) à une parcelle possédée, dans les bornes de la carte, non possédées. */
  function adjacentParcels(parcels, gridParcels) {
    const own = ownedSet(parcels), out = [], seen = new Set();
    for (const p of parcels || []) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const px = p.px + dx, py = p.py + dy, k = pkey(px, py);
        if (!inWorld(px, py, gridParcels) || own.has(k) || seen.has(k)) continue;
        seen.add(k); out.push({ px, py });
      }
    }
    return out.sort((a, b) => a.py - b.py || a.px - b.px);
  }

  /**
   * Couronne d'une parcelle (#136, arbitrage du propriétaire du 19/12) : distance de Manhattan à la parcelle
   * d'ORIGINE (ordinal 0 = premier terrain acheté, ancrage stable même si la maison est déplacée).
   * Couronne 1 = les 4 voisines cardinales de l'origine ; couronne 2 = diagonales de l'origine et distance 2 en ligne.
   */
  function originOf(parcels, gridParcels) {
    const o = (parcels || []).find(p => p.ordinal === 0);
    return o ? { px: o.px, py: o.py } : firstParcel(gridParcels);
  }
  function ringOf(origin, px, py) { return Math.abs(px - origin.px) + Math.abs(py - origin.py); }

  /**
   * Parcelles voisines réparties selon la couronne maximale permise (`maxRing`, null = pas de limite) :
   * `open` achetables, `locked` voisines mais au-delà de la couronne permise (avec leur couronne).
   */
  function splitByRing(parcels, gridParcels, maxRing) {
    const origin = originOf(parcels, gridParcels);
    const open = [], locked = [];
    for (const p of adjacentParcels(parcels, gridParcels)) {
      const ring = ringOf(origin, p.px, p.py);
      if (maxRing == null || ring <= maxRing) open.push({ ...p, ring }); else locked.push({ ...p, ring });
    }
    return { origin, open, locked };
  }

  function isAdjacent(parcels, px, py, gridParcels) {
    return adjacentParcels(parcels, gridParcels).some(p => p.px === px && p.py === py);
  }

  /**
   * Paysage autour du village (#284) : terrain possédé ou en travaux et parcelles voisines (`d` = 0), puis `n` rangées de décor (`d` = 1…n, diagonales
   * comprises). Le décor précède donc toujours la prochaine parcelle aménageable. Affichage seulement : aucune de ces parcelles n'est acquise.
   */
  function surroundings(parcels, gridParcels, n) {
    const base = parcels && parcels.length ? parcels : [firstParcel(gridParcels)], cells = new Map();
    let edge = [...base, ...adjacentParcels(base, gridParcels)].map(p => ({ px: p.px, py: p.py, d: 0 }));
    for (const p of edge) cells.set(pkey(p.px, p.py), p);
    for (let d = 1; d <= n; d++) {
      const next = [];
      for (const p of edge) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const c = { px: p.px + x, py: p.py + y, d }, k = pkey(c.px, c.py);
        if (!cells.has(k)) { cells.set(k, c); next.push(c); }
      }
      edge = next;
    }
    return cells;
  }
  /** Rectangle englobant de parcelles, en parcelles ; x1 et y1 exclus. */
  function bounds(cells) {
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const p of cells) { b.x0 = Math.min(b.x0, p.px); b.y0 = Math.min(b.y0, p.py); b.x1 = Math.max(b.x1, p.px + 1); b.y1 = Math.max(b.y1, p.py + 1); }
    return b;
  }

  function overlaps(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  }

  /**
   * Un bâtiment peut-il se poser en (x, y) ? `cand` = { x, y, w, h, kind, ignoreId? }.
   * `state` = { parcels: [{px, py, ordinal}], buildings: [{id, x, y, w, h}] }.
   * @returns {{ ok: boolean, reason: string|null, blocked: Array<{x,y}> }} raison : bad_coords | out_of_world |
   *   not_owned | house_first_parcel | collision. `blocked` : cases fautives (aperçu rouge).
   */
  function checkPlacement(cfg, state, cand) {
    const { x, y, w, h } = cand;
    if (![x, y, w, h].every(isInt) || w < 1 || h < 1) return { ok: false, reason: 'bad_coords', blocked: [] };
    const a = parcelOfTile(x, y, cfg.parcelSize), z = parcelOfTile(x + w - 1, y + h - 1, cfg.parcelSize);
    if (!inWorld(a.px, a.py, cfg.gridParcels) || !inWorld(z.px, z.py, cfg.gridParcels)) return { ok: false, reason: 'out_of_world', blocked: [] };
    const own = ownedSet(state.parcels);
    const blocked = [];
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) {
        const p = parcelOfTile(tx, ty, cfg.parcelSize);
        if (!own.has(pkey(p.px, p.py))) blocked.push({ x: tx, y: ty });
      }
    }
    if (blocked.length) return { ok: false, reason: 'not_owned', blocked };
    if (cand.kind === 'house') {
      const f = (state.parcels || []).find(p => p.ordinal === 0) || firstParcel(cfg.gridParcels);
      const s = cfg.parcelSize, fx = f.px * s, fy = f.py * s;
      if (x < fx || y < fy || x + w > fx + s || y + h > fy + s) return { ok: false, reason: 'house_first_parcel', blocked: [] };
    }
    for (const b of state.buildings || []) {
      if (cand.ignoreId != null && b.id === cand.ignoreId) continue;
      if (!overlaps(cand, b)) continue;
      for (let ty = Math.max(y, b.y); ty < Math.min(y + h, b.y + b.h); ty++) {
        for (let tx = Math.max(x, b.x); tx < Math.min(x + w, b.x + b.w); tx++) blocked.push({ x: tx, y: ty });
      }
    }
    if (blocked.length) return { ok: false, reason: 'collision', blocked };
    return { ok: true, reason: null, blocked: [] };
  }

  /** Première position libre (balayage ligne par ligne) pour un aperçu initial, ou null. */
  function firstFreeSpot(cfg, state, cand, crops) {
    const s = cfg.parcelSize, xs = (state.parcels || []).map(p => p.px * s), ys = (state.parcels || []).map(p => p.py * s);
    if (!xs.length) return null;
    // Hors du rectangle englobant le terrain possédé, aucune position n'est valable
    const x0 = Math.min(...xs), x1 = Math.max(...xs) + s - cand.w, y0 = Math.min(...ys), y1 = Math.max(...ys) + s - cand.h;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (checkBuild(cfg, state, { ...cand, x, y }, crops).ok) return { x, y };
      }
    }
    return null;
  }

  /**
   * Recette mise à l'échelle pour la n-ième extension (n ≥ 1) : chaque quantité × growth^(n−1), arrondie au-dessus.
   * Recette = { coins, gems, fragments, materials: { id: qty } }.
   */
  function scaleRecipe(recipe, n, growth) {
    const f = Math.pow(growth > 0 ? growth : 1, Math.max(0, n - 1));
    const sc = v => (v > 0 ? Math.ceil(v * f - 1e-9) : 0);
    const out = { coins: sc(recipe.coins || 0), gems: sc(recipe.gems || 0), fragments: sc(recipe.fragments || 0), materials: {} };
    for (const [k, v] of Object.entries(recipe.materials || {})) if (v > 0) out.materials[k] = sc(v);
    return out;
  }

  /**
   * Compare une recette à ce que possède le joueur. `have` = { coins (pièces), gems, fragments, materials: {id: qty} }.
   * @returns {{ ok, lines: [{ res, id?, need, have, missing }], progress (0..1) }}
   */
  function compare(recipe, have) {
    const lines = [];
    const add = (res, id, need) => {
      if (!(need > 0)) return;
      const h = res === 'material' ? (have.materials?.[id] ?? 0) : (have[res] ?? 0);
      lines.push({ res, ...(id ? { id } : {}), need, have: h, missing: Math.max(0, need - h) });
    };
    add('coins', null, recipe.coins || 0);
    add('gems', null, recipe.gems || 0);
    add('fragments', null, recipe.fragments || 0);
    for (const [id, q] of Object.entries(recipe.materials || {})) add('material', id, q);
    const prog = lines.length ? lines.reduce((s, l) => s + Math.min(1, l.have / l.need), 0) / lines.length : 1;
    return { ok: lines.every(l => l.missing === 0), lines, progress: prog };
  }

  // ── Cultures (#171) : une culture = une parcelle entière ──────────────────────────────────────────
  /** Rectangle de cases d'une parcelle (occupation du sol par une culture). */
  function parcelRect(p, size) { return { id: `crop:${p.px},${p.py}`, x: p.px * size, y: p.py * size, w: size, h: size }; }
  /** Parcelle sans aucun bâtiment, même à cheval sur deux parcelles. */
  function parcelFree(cfg, buildings, p) { const r = parcelRect(p, cfg.parcelSize); return !(buildings || []).some(b => overlaps(r, b)); }
  /** Placement d'un bâtiment en tenant compte des parcelles cultivées : raison `orchard` si c'est un verger (#241), `crop` si seule une culture gêne, `field` si ce n'est qu'un champ vide (#235). */
  function checkBuild(cfg, state, cand, crops) {
    const r = checkPlacement(cfg, state, cand);
    if (!r.ok || !(crops || []).length) return r;
    const c = checkPlacement(cfg, { parcels: state.parcels, buildings: crops }, { ...cand, ignoreId: null });
    return c.ok ? r : { ...c, reason: crops.some(p => p.orchard && overlaps(cand, p)) ? 'orchard' : crops.some(p => !p.empty && overlaps(cand, p)) ? 'crop' : 'field' };
  }
  /**
   * État d'une culture à l'instant `now` (ms serveur). L'eau versée plafonne la pousse : chaque seau en couvre 1/besoin.
   * state : sown (jamais arrosée) | growing | thirsty (pause, il manque un seau) | ripe. leftMs = pousse restante ;
   * nextMs = délai avant le prochain changement d'état (soif ou maturité), null si rien ne bouge.
   * Engrais (#239, `boostPct`, total des applications) : la pousse avance plus vite, si bien que le temps restant baisse d'exactement ce pourcentage ; les seuils d'eau, eux,
   * ne bougent pas. `grownMs` compte toujours la pousse acquise ; leftMs et nextMs sont des durées réelles.
   */
  function cropState(c, now) {
    const D = c.durationMs, N = c.waterNeeded, share = 100 - (c.boostPct || 0), real = ms => Math.ceil(ms * share / 100 - 1e-6);   // 1e-6 : bruit des décimales de `boostPct`
    const cap = N > 0 ? Math.floor(D * Math.min(N, c.waterGiven) / N) : D;
    const grownMs = Math.max(c.grownMs, Math.min(cap, c.grownMs + Math.floor(Math.max(0, now - c.sinceMs) * 100 / share + 1e-6)));
    const state = grownMs >= D ? 'ripe' : grownMs < cap ? 'growing' : c.waterGiven > 0 ? 'thirsty' : 'sown';
    const progress = grownMs / D;
    return { state, grownMs, progress, leftMs: real(D - grownMs), nextMs: state === 'growing' ? real(cap - grownMs) : null,
      stage: state === 'ripe' ? 'ripe' : progress >= 0.25 ? 'grow' : 'sown' };
  }

  /**
   * Un engrais de plus à l'instant `now` (#239) : `pct` % du temps RESTANT en moins, cumulable (−20 % puis −20 % = −36 %). Même calcul pour le serveur,
   * l'écran et l'essai rapide. `next` = champs de la culture à remplacer ; `useful` = elle pousse et gagne au moins une seconde.
   */
  function fertilized(c, pct, now) {
    const st = cropState(c, now), r6 = x => Math.round(x * 1e6) / 1e6, share = Math.max(1e-6, r6((100 - (c.boostPct || 0)) * (100 - pct) / 100));
    const next = { boostPct: r6(100 - share), boostCount: (c.boostCount || 0) + 1, grownMs: st.grownMs, sinceMs: now };
    const afterMs = cropState({ ...c, ...next }, now).leftMs;
    return { state: st.state, beforeMs: st.leftMs, afterMs, next, useful: st.state === 'growing' && st.leftMs - afterMs >= 1000 };
  }

  /** Pousse initiale d'un verger (#241), vue comme une culture : mêmes règles d'eau et d'engrais. */
  const orchardYoung = o => ({ durationMs: o.growMs, waterNeeded: o.waterNeeded, waterGiven: o.waterGiven, grownMs: o.grownMs, sinceMs: o.sinceMs, boostPct: o.boostPct, boostCount: o.boostPct ? 1 : 0 });
  /**
   * État d'une parcelle de verger (#241) à l'instant `now` : preparing | ready (attend une graine) | sown, growing, thirsty (pousse) | fruiting | ripe. Un seul lot de
   * fruits à la fois : il part de la fin de la pousse, puis de la dernière récolte (`cycleMs`), et attend une fois mûr. leftMs = attente avant l'étape suivante.
   */
  function orchardState(o, now) {
    if (!o.plant) { const leftMs = Math.max(0, o.readyMs - now); return { state: leftMs ? 'preparing' : 'ready', stage: 'ready', adult: false, leftMs, nextMs: leftMs || null, progress: 1 - Math.min(1, leftMs / (o.readyMs - o.prepMs)) }; }
    const c = orchardYoung(o), young = cropState(c, now);
    if (o.cycleMs == null && young.state !== 'ripe') return { ...young, stage: 'grow', adult: false };
    const from = o.cycleMs ?? o.sinceMs + cropState(c, o.sinceMs).leftMs, leftMs = Math.max(0, from + o.fruitMs - now);
    return { state: leftMs ? 'fruiting' : 'ripe', stage: leftMs ? 'adult' : 'ripe', adult: true, leftMs, nextMs: leftMs || null, progress: 1 - Math.min(1, leftMs / o.fruitMs) };
  }

  /** État d'un seau du puits (#172) à l'instant `now` (ms serveur) : empty (pas de seau) | down (se remplit) | ready. */
  function wellState(w, now) {
    if (!w) return { state: 'empty', progress: 0, leftMs: 0 };
    const leftMs = Math.max(0, w.readyMs - now);
    return { state: leftMs ? 'down' : 'ready', progress: 1 - Math.min(1, leftMs / (w.readyMs - w.startedMs)), leftMs };
  }

  /**
   * État d'un incubateur sur la carte (#191), `elapsed` ms après la lecture du serveur : empty | run | wait (chaleur ou soin
   * manquant : le % s'arrête) | ready. Indicatif : « ready » vient UNIQUEMENT du serveur ; `due` = seuil franchi, à relire.
   */
  function incState(i, elapsed = 0) {
    if (!i) return { state: 'empty', progress: 0, due: false };
    if (i.ready) return { state: 'ready', progress: 1, due: false };
    const ms = Math.max(0, elapsed), heat = i.heatMs == null ? Infinity : i.heatMs;
    const waitAt = t => heat - t <= 0 || i.careMs - t <= 0;
    const run = i.speed > 0 ? Math.min(ms, heat, i.careMs > 0 ? i.careMs : Infinity) : 0;   // soin déjà dépassé : vitesse ralentie du serveur
    const p = i.durationMs > 0 ? (i.progressMs + run * i.speed * (i.timeScale || 1)) / i.durationMs : 0;
    const wait = p < 1 && waitAt(ms);   // fin prévue atteinte avant la pause : au chaud jusqu'à la réponse du serveur
    return { state: wait ? 'wait' : 'run', progress: Math.max(0, Math.min(0.99, p)), due: p >= 1 || wait !== waitAt(0) };
  }
  /**
   * Incubateur à plusieurs œufs (#216) : un œuf prêt prime (à faire éclore), puis un œuf qui attend un geste, sinon en cours. Jauge =
   * l'œuf le plus avancé de cet état ; `count` œufs en incubation, `ready` prêts.
   */
  function incGroup(list, elapsed = 0) {
    const all = (list || []).map(i => incState(i, elapsed)), ready = all.filter(s => s.state === 'ready').length;
    if (!all.length) return { ...incState(null), count: 0, ready };
    const state = ready ? 'ready' : all.some(s => s.state === 'wait') ? 'wait' : 'run';
    return { state, progress: Math.max(...all.filter(s => s.state === state).map(s => s.progress)), due: all.some(s => s.due), count: all.length, ready };
  }

  return { incState, incGroup, wellState, parcelRect, parcelFree, checkBuild, cropState, fertilized, orchardYoung, orchardState, firstParcel, REACH, inWorld, surroundings, bounds, pkey, parcelOfTile, ownedSet, adjacentParcels, originOf, ringOf, splitByRing, isAdjacent, overlaps, checkPlacement, firstFreeSpot, scaleRecipe, compare };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = VillageGrid;
