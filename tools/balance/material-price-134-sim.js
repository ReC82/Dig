#!/usr/bin/env node
/**
 * material-price-134-sim.js — Étude des barèmes d'achat ET de revente des matériaux (#134, GO d'étude du 18/12/2026).
 *
 * Lecture seule pour le jeu : l'outil copie la base donnée en argument (déjà une COPIE, jamais server/data/dig.sqlite)
 * dans un fichier temporaire, charge le VRAI code serveur dessus (catalogue publié, barèmes actuels des runes et bombes,
 * planchers anti-boucle, estimation Auto-Dig hors ligne) et supprime la copie temporaire. Rien n'est appliqué au jeu.
 *
 * Barèmes comparés (aucun n'est appliqué ; les exemples du propriétaire ne sont PAS validés) :
 *   A. actuel       : revente 2 % de la récompense de base, achat 50 %.
 *   B. exemples     : pierre 5 000 / 2 500, grès 7 500 / 3 750, diamant 600 000 / 300 000 (achat / revente) — les autres
 *                     matériaux n'ont pas d'exemple : ils sont extrapolés par une courbe passant par ces 3 points.
 *   C. ×N de base   : revente N × récompense de base (N = 20, 100), achat 2,5 × la revente.
 *   D. ancré        : revente = 40 % du plus petit de (prix d'une rune ÷ 10, prix de la bombe la moins chère qui le
 *                     détruit) ; achat = 2,5 × la revente. Laisse runes et bombes à leur prix actuel (aucun plancher
 *                     déclenché) et garde l'achat au comptoir au niveau d'une rune par matériau.
 *
 * Mesures : prix unitaires ; planchers runes/bombes déclenchés (prix de runes/bombes qui monteraient d'office) ;
 * aller-retour achat → revente ; revenu de revente d'une saison par profil (#129) comparé aux pièces gagnées ; Auto-Dig
 * hors ligne (4 h) ; report intersaison (pièces converties en matériaux en fin de saison, revendues au début) ; valeur
 * de l'inventaire réel actuel (agrégé, anonyme).
 *
 * Usage : node tools/balance/material-price-134-sim.js <copie.sqlite>
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const src = process.argv[2];
if (!src || /server\/data\/dig\.sqlite$/.test(path.resolve(src)) || !fs.existsSync(src)) {
  console.error('Usage : node tools/balance/material-price-134-sim.js <copie.sqlite>  (jamais la base de production)');
  process.exit(1);
}
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dig-matprice-134-')), 'copy.sqlite');
fs.copyFileSync(src, tmp);
for (const ext of ['-wal', '-shm']) if (fs.existsSync(src + ext)) fs.copyFileSync(src + ext, tmp + ext);
process.env.DB_FILE = tmp;
const SERVER = path.join(__dirname, '..', '..', 'server');
const _log = console.log; console.log = () => {};
const db = require(path.join(SERVER, 'db'));
db.initDb();
const sale = require(path.join(SERVER, 'materialSale'));
const runes = require(path.join(SERVER, 'runes'));
const bombs = require(path.join(SERVER, 'bombs'));
const monuments = require(path.join(SERVER, 'monuments'));
const autodig = require(path.join(SERVER, 'autodigOffline'));
const blockCatalog = require(path.join(SERVER, 'blockCatalog'));
console.log = _log;

const fmt = n => Math.round(n).toLocaleString('fr-BE');
const f2 = n => (Math.round(n * 100) / 100).toLocaleString('fr-BE', { maximumFractionDigits: 2 });
const mats = [...monuments.materials().values()].filter(m => Number(m.reward) > 0).sort((a, b) => a.minDepth - b.minDepth || a.reward - b.reward);
const runeT = runes.priceTable();
const bombC = bombs.catalog();
const runeUnit = id => (runeT[id]?.priceCents ?? 0) / 100 / 10;              // pièces par matériau transmuté (10 blocs / rune)
const cheapestBomb = id => { const b = bombC.filter(x => x.compat.includes(id)).sort((a, c) => a.priceCents - c.priceCents)[0]; return b ? b.priceCents / 100 : Infinity; };
const DEPTH = d => 1 + (d - 1) * 0.05;                                       // récompense × (1 + 5 %/m), blocks.js
const BAG12 = 4.6;                                                            // Sac 12 (#129, section 1)

// ── Barèmes ──────────────────────────────────────────────────────────────────
const OWNER = { pierre: [5000, 2500], gres: [7500, 3750], diamant: [600000, 300000] };
// Courbe passant au mieux par les 3 exemples : revente = a × base^e (moindres carrés en log)
const pts = Object.entries(OWNER).map(([id, [, s]]) => [Math.log(mats.find(m => m.id === id).reward), Math.log(s)]);
const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
const e = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
const a = Math.exp(my - e * mx);
const SCHEMES = {
  'A actuel': m => ({ sell: m.reward * 0.02, buy: m.reward * 0.5 }),
  'B exemples': m => OWNER[m.id] ? { sell: OWNER[m.id][1], buy: OWNER[m.id][0], given: true } : { sell: a * m.reward ** e, buy: 2 * a * m.reward ** e },
  'C ×20 base': m => ({ sell: m.reward * 20, buy: m.reward * 50 }),
  'C ×100 base': m => ({ sell: m.reward * 100, buy: m.reward * 250 }),
  'D ancré': m => { const s = 0.4 * Math.min(runeUnit(m.id) || Infinity, cheapestBomb(m.id)); return { sell: s, buy: 2.5 * s }; },
};
const table = {};
for (const [k, fn] of Object.entries(SCHEMES)) table[k] = Object.fromEntries(mats.map(m => [m.id, fn(m)]));

_log(`# #134 — barèmes des matériaux : simulation (${new Date().toISOString().slice(0, 10)})\n`);
_log(`Courbe B (extrapolation des 3 exemples, non validée) : revente ≈ ${f2(a)} × base^${f2(e)} ; achat = 2 × revente.\n`);
_log('## 1. Prix unitaires (pièces) et repères\n');
_log('Valeur de minage = pièces que donne CE bloc cassé à cette profondeur avec Sac 12 (récompense × (1 + 5 %/m) × 4,6). Rune/u = prix actuel d\'une rune ÷ 10 blocs.\n');
_log(`| Matériau | Rareté | Base | Minage à 300 m | Minage à 650 m | Rune/u | Bombe min. | ${Object.keys(SCHEMES).map(k => `${k} (revente / achat)`).join(' | ')} |`);
_log(`|---|---|---|---|---|---|---|${Object.keys(SCHEMES).map(() => '---|').join('')}`);
for (const m of mats) {
  const cells = Object.keys(SCHEMES).map(k => { const p = table[k][m.id]; return `${f2(p.sell)} / ${f2(p.buy)}${p.given ? ' ★' : ''}`; });
  _log(`| ${m.id} | ${m.rarity} | ${m.reward} | ${fmt(m.reward * DEPTH(Math.max(300, m.minDepth)) * BAG12)} | ${fmt(m.reward * DEPTH(Math.max(650, m.minDepth)) * BAG12)} | ${fmt(runeUnit(m.id))} | ${cheapestBomb(m.id) === Infinity ? '—' : fmt(cheapestBomb(m.id))} | ${cells.join(' | ')} |`);
}
_log('\n★ = exemple donné par le propriétaire (non validé).\n');

// ── 2. Garde-fous anti-boucle ────────────────────────────────────────────────
_log('## 2. Boucles et planchers (code actuel : rune ≥ 10 × revente + 1 ; bombe ≥ revente max. de ses matériaux + 1)\n');
_log('| Barème | Runes dont le prix monterait d\'office | Bombes dont le prix monterait d\'office | Revente > plafond de saisie actuel (100 000 / u) | Aller-retour achat → revente |');
_log('|---|---|---|---|---|');
for (const k of Object.keys(SCHEMES)) {
  const t = table[k];
  const rUp = mats.filter(m => runeT[m.id] && 10 * t[m.id].sell * 100 + 1 > runeT[m.id].priceCents).map(m => `${m.id} ${fmt(runeT[m.id].priceCents / 100)} → ${fmt(10 * t[m.id].sell)}`);
  const bUp = bombC.map(b => { const mx2 = Math.max(0, ...b.compat.map(id => t[id]?.sell ?? 0)); return mx2 * 100 + 1 > b.priceCents ? `${b.item} ${fmt(b.priceCents / 100)} → ${fmt(mx2)}` : null; }).filter(Boolean);
  const over = mats.filter(m => t[m.id].sell > 100000).map(m => m.id);
  const rt = Math.max(...mats.map(m => t[m.id].sell / t[m.id].buy));
  _log(`| ${k} | ${rUp.length ? rUp.join(' · ') : 'aucune'} | ${bUp.length ? bUp.join(' · ') : 'aucune'} | ${over.length ? over.join(', ') : 'non'} | perte ≥ ${Math.round((1 - rt) * 100)} % |`);
}

// ── 3. Revenu de revente par profil (#129) ───────────────────────────────────
const types = blockCatalog.getPublished().types ?? [];
const isMat = id => monuments.materials().has(id);
const mixAt = d => { const pool = autodig.poolAt(d, types).filter(x => isMat(x.id)); const w = pool.reduce((s, x) => s + x.w, 0); return pool.map(x => ({ id: x.id, p: x.w / w })); };
// Valeur moyenne d'un matériau tiré entre 1 m et la profondeur finale (descente régulière)
const avgSell = (k, final) => { let tot = 0, n = 0; for (let d = 1; d <= final; d += Math.max(1, Math.floor(final / 60))) { tot += mixAt(d).reduce((s, x) => s + x.p * table[k][x.id].sell, 0); n++; } return tot / n; };
const PROFILES = [   // #129, section 2 : saison de 7 jours, nouveau joueur
  ['Occasionnel', 286, 285, 1_665_409], ['Casual quotidien', 624, 623, 14_316_228], ['Régulier', 682, 629, 15_755_074],
  ['Assidu', 1_727, 1_603, 134_236_686], ['Bot nocturne', 2_668, 2_667, 251_723_343],
];
_log('\n## 3. Revente de TOUS les matériaux d\'une saison (blocs au clic seulement, #129) — part des pièces gagnées dans la saison\n');
_log(`| Profil | Profondeur | Matériaux | ${Object.keys(SCHEMES).join(' | ')} |`);
_log(`|---|---|---|${Object.keys(SCHEMES).map(() => '---|').join('')}`);
for (const [name, depth, blocks, earned] of PROFILES) {
  _log(`| ${name} | ${depth} m | ${fmt(blocks)} | ${Object.keys(SCHEMES).map(k => { const v = blocks * avgSell(k, depth); return `${fmt(v)} (${(v / earned * 100).toFixed(v / earned < 0.01 ? 2 : 0).replace(".", ",")} %)`; }).join(' | ')} |`);
}

// ── 4. Auto-Dig hors ligne ────────────────────────────────────────────────────
_log('\n## 4. Auto-Dig hors ligne : 4 h d\'absence (plafond), tirage neutre du catalogue publié — matériaux et revente\n');
_log(`| Profondeur | Dégâts Auto-Dig/s | Blocs | ${Object.keys(SCHEMES).join(' | ')} |`);
_log(`|---|---|---|${Object.keys(SCHEMES).map(() => '---|').join('')}`);
for (const depth of [100, 300, 650]) for (const dps of [6, 20]) {
  const pool = autodig.poolAt(depth, types);
  const blocks = Math.floor(4 * 3600 / autodig.secsPerBlock(pool, depth, dps));
  const mix = mixAt(depth);
  _log(`| ${depth} m | ${dps} | ${fmt(blocks)} | ${Object.keys(SCHEMES).map(k => fmt(blocks * mix.reduce((s, x) => s + x.p * table[k][x.id].sell, 0))).join(' | ')} |`);
}

// ── 5. Report intersaison ─────────────────────────────────────────────────────
_log('\n## 5. Report intersaison : pièces de fin de saison (remises à 0) converties en matériaux, revendues au début de la suivante\n');
_log('Les pièces, la profondeur et les améliorations repartent de zéro chaque saison ; l\'inventaire est permanent. Pièces reportées = pièces dépensées × (revente ÷ achat), limitées par le stock commun. Repère : Pioche 1 → 5 = 2 450 pièces.\n');
_log(`| Pièces en fin de saison | ${Object.keys(SCHEMES).map(k => `${k} (pierre)`).join(' | ')} |`);
_log(`|---|${Object.keys(SCHEMES).map(() => '---|').join('')}`);
for (const coins of [22_000, 1_000_000, 11_300_000]) {
  _log(`| ${fmt(coins)} | ${Object.keys(SCHEMES).map(k => { const p = table[k].pierre; const u = Math.floor(coins / p.buy); return `${fmt(u * p.sell)} (${fmt(u)} u.)`; }).join(' | ')} |`);
}
_log('\nSans plafond, le report ne dépend que du rapport revente/achat et du stock commun, PAS du niveau des prix : un plafond quotidien de revente (en pièces) ou une limite d\'achat sur 24 h est le vrai garde-fou.\n');

// ── 6. Inventaire réel actuel (agrégé) ────────────────────────────────────────
const inv = db.getDb().prepare('SELECT item, SUM(qty) q, COUNT(DISTINCT user_id) n FROM inventory_stock WHERE qty > 0 GROUP BY item').all();
const holders = db.getDb().prepare('SELECT COUNT(DISTINCT user_id) n FROM inventory_stock WHERE qty > 0').get().n;
_log(`## 6. Inventaire réel actuel (${holders} compte(s) détenteur(s), ${fmt(inv.reduce((s, r) => s + r.q, 0))} matériaux)\n`);
_log(`| ${Object.keys(SCHEMES).join(' | ')} |\n|${Object.keys(SCHEMES).map(() => '---|').join('')}`);
_log(`| ${Object.keys(SCHEMES).map(k => fmt(inv.reduce((s, r) => s + r.q * (table[k][r.item]?.sell ?? 0), 0))).join(' | ')} |`);

try { db.getDb().close(); } catch (_) { /* déjà fermée */ }
fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
