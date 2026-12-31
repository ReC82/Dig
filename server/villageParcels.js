'use strict';
/**
 * villageParcels.js — Barème des extensions du village par RANG et recette réellement demandée (#199, demande du propriétaire du 27/12/2026).
 *
 *   - Une ligne par extension (1 = première après le terrain de départ) : matériaux, durée d'aménagement, niveau de maison. AUCUNE croissance
 *     implicite : un rang sans ligne n'est pas ouvert. Pièces et fragments : `parcelCoins`, `parcelFragments` (réglages, village.js).
 *   - RESSOURCES FABRIQUÉES : lingots (fonte de la Forge #181) et planches (Scierie #281, ou Atelier d'artisanat si elle est fermée). Elles ne sont exigées que si le joueur peut
 *     vraiment les fabriquer. Aucun bâtiment ne se démolit : un terrain plein sans Forge serait sinon bloqué pour toujours. Fabrication
 *     fermée, ou plus de place pour le bâtiment même en déplaçant tout → équivalent en matériaux bruts (`SUBSTITUTES`).
 * Aucun débit ici : village.js vérifie, paie et enregistre le chantier.
 */
const crypto = require('crypto');
const Grid = require('../public/js/villageGrid');

const H = 3600;
const row = (materials, durationSec, houseLevel = 1) => ({ materials, durationSec, houseLevel });
/** Barème de départ du propriétaire (rangs 1 à 8) ; rangs 9 à 12, déjà ouverts depuis #136 : palier du rang 8, explicite et sans croissance. */
const LAST = { pierre: 40, planche_bois: 5, lingot_fer: 3 };
const RANKS_199 = [
  row({ pierre: 20, argile: 10 }, H / 4),
  row({ pierre: 25, gres: 10 }, H / 2),
  row({ pierre: 20, lingot_fer: 1 }, H),
  row({ pierre: 20, planche_bois: 2 }, 2 * H),
  row({ pierre: 25, planche_bois: 2, lingot_fer: 1 }, 4 * H, 2),
  row({ pierre: 30, planche_bois: 3, lingot_fer: 2 }, 6 * H, 2),
  row({ pierre: 35, planche_bois: 4, lingot_fer: 2 }, 8 * H, 2),
  ...Array.from({ length: 5 }, () => row({ ...LAST }, 12 * H, 2)),
];

/**
 * Rangs 13 à 48 (#258, GO du propriétaire du 30/12/2026) : toute la carte 7 × 7. Le niveau de maison demandé par chaque rang fixe le terrain possible à ce niveau
 * (`capacity`) : 17, 21, 25, 31, 37, 41, 45 puis 49 parcelles aux niveaux 3 à 10. Pierre, grès et granite alternent : la pierre seule bloquerait tout le monde.
 */
const STEPS_258 = [   // [rangs, maison, pièces, heures, matériaux]
  [4, 3, 2_000_000, 12, { gres: 40, planche_bois: 5, lingot_fer: 3 }],
  [4, 4, 2_500_000, 12, { pierre: 40, planche_bois: 6, lingot_fer: 3 }],
  [4, 5, 3_000_000, 14, { gres: 45, planche_bois: 6, lingot_fer: 4 }],
  [6, 6, 3_500_000, 16, { pierre: 45, planche_bois: 7, lingot_fer: 4 }],
  [6, 7, 4_000_000, 18, { granite: 30, planche_bois: 7, lingot_fer: 5 }],
  [4, 8, 4_500_000, 20, { gres: 50, planche_bois: 8, lingot_fer: 5 }],
  [4, 9, 5_000_000, 22, { pierre: 50, planche_bois: 8, lingot_fer: 6 }],
  [4, 10, 6_000_000, 24, { granite: 35, planche_bois: 9, lingot_fer: 6 }],
];
const RANKS_258 = STEPS_258.flatMap(([n, house, , h, mats]) => Array.from({ length: n }, () => row({ ...mats }, h * H, house)));
const COINS_258 = STEPS_258.flatMap(([n, , coins]) => Array(n).fill(coins));

/**
 * Parcelles possibles à un niveau de maison, terrain de départ compris : rangs ouverts à ce niveau, distance permise (`maxRing`, null = libre) et maximum du village.
 * `top` = plus haut niveau existant : un rang qui en demande davantage est ramené à ce niveau (même règle que le prix du rang).
 */
function capacity(st, { level, maxRing = null, top = level }) {
  let n = st.maxParcels, cells = 0;
  if (st.parcelRanks.length) for (n = 1; n <= st.parcelRanks.length && Math.min(st.parcelRanks[n - 1].houseLevel, Math.max(level, top)) <= level;) n++;
  const o = Grid.firstParcel(st.gridParcels);
  for (let y = 0; y < st.gridParcels; y++) for (let x = 0; x < st.gridParcels; x++) if (maxRing == null || Grid.ringOf(o, x, y) <= maxRing) cells++;
  return Math.min(n, st.maxParcels, cells);
}

/** Équivalent brut d'UNE unité, seulement quand elle ne peut pas être fabriquée (lingot : sa recette de fonte). */
const SUBSTITUTES = {
  lingot_fer: { minerai_fer: 3, charbon: 1 },
  planche_bois: { gres: 4, argile: 2 },
};
const CRAFTED = Object.keys(SUBSTITUTES);

// ── Place disponible ─────────────────────────────────────────────────────────────

/**
 * Ces emprises tiennent-elles sur le terrain, en déplaçant au besoin les autres bâtiments (déplacement gratuit) ? Rangement glouton, les plus
 * grands d'abord, la maison restant où elle est : une réponse « oui » est toujours réalisable. Les cultures se récoltent : elles ne comptent pas.
 */
function fits(st, state, adds) {
  const s = st.parcelSize, free = new Set();
  for (const p of state.parcels) for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) free.add(`${p.px * s + x},${p.py * s + y}`);
  const cells = (x, y, w, h) => { const o = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) o.push(`${x + i},${y + j}`); return o; };
  const spots = [...free].map(k => k.split(',').map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const place = (set, { w, h }) => {
    const at = spots.find(([x, y]) => cells(x, y, w, h).every(k => set.has(k)));
    if (!at) return false;
    for (const k of cells(at[0], at[1], w, h)) set.delete(k);
    return true;
  };
  const without = list => { const set = new Set(free); for (const b of list) for (const k of cells(b.x, b.y, b.w, b.h)) set.delete(k); return set; };
  const now = without(state.buildings);
  if (adds.every(a => place(now, a))) return true;
  const packed = without(state.buildings.filter(b => b.kind === 'house'));
  return [...state.buildings.filter(b => b.kind !== 'house'), ...adds].sort((a, b) => b.w * b.h - a.w * a.h).every(b => place(packed, b));
}

// ── Recette réellement demandée ──────────────────────────────────────────────────

/**
 * Remplace les ressources que ce joueur ne peut pas fabriquer. `ctx` = { st, state, stock, chain(item, qty) } où `chain` décrit la fabrication :
 * null = fermée, sinon { type, built, needs: [{ w, h }] } (bâtiments encore à construire). Une unité déjà en stock reste demandée telle quelle.
 * @returns {{ materials, crafted: Array<{ item, type, built }>, replaced: string[] }}
 */
function resolve(materials, { st, state, stock, chain }) {
  const out = {}, crafted = [], replaced = [], adds = new Map();
  const add = (id, q) => { out[id] = (out[id] ?? 0) + q; };
  for (const [id, q] of Object.entries(materials)) {
    if (!CRAFTED.includes(id)) { add(id, q); continue; }
    const c = chain(id, q), have = stock[id] ?? 0;
    const more = c ? c.needs.filter(n => !adds.has(n.type)) : [];
    if (have >= q || (c && (!more.length || fits(st, state, [...adds.values(), ...more])))) {
      for (const n of more) if (have < q) adds.set(n.type, n);
      add(id, q);
      if (c) crafted.push({ item: id, type: c.type, built: c.built });
    } else {
      replaced.push(id);
      for (const [m, n] of Object.entries(SUBSTITUTES[id])) add(m, n * q);
    }
  }
  return { materials: out, crafted, replaced };
}

/** Empreinte de ce que le joueur a sous les yeux : tout changement de coût, de durée ou de condition refuse le lancement, sans débit. */
const version = o => crypto.createHash('sha256').update(JSON.stringify([o.index, o.recipe, o.durationSec, o.houseLevel])).digest('hex').slice(0, 12);

module.exports = { RANKS_199, RANKS_258, COINS_258, capacity, SUBSTITUTES, CRAFTED, fits, resolve, version };
