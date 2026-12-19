#!/usr/bin/env node
/**
 * tools/news/generate-thumb.js — génération HORS LIGNE d'UNE vignette du fil d'actualités (#121), une image par commande.
 *
 * Autorisation : recette du propriétaire du 19/12/2026 13:25 UTC (#121) : « vignette illustrée par annonce importante
 * (réutiliser assets village/œuf/forge si disponibles, sinon API #154 autorisée, une image par appel, pas de génération
 * pour chaque microcorrectif) » + politique #154 (API autorisée dans les crédits disponibles, journal coûts/modèle).
 * Lot limité aux thèmes PRINCIPAUX sans visuel existant (THUMBS ci-dessous). Nouveau thème = nouvelle décision.
 *
 * Réutilise le client existant (tools/icons/openai-images.js) : la clé est lue sur place, jamais affichée ni
 * journalisée. Style : gabarit « objet » de la bibliothèque v1 (tools/icons/prompt-master.md) avec la référence
 * validée `pierre.png` (édition), pour rester cohérent avec les icônes du jeu. Chaque appel (réussi ou non) est
 * journalisé dans un journal DÉDIÉ (~/.local/state/dig-icons/news-121.jsonl) ET dans le journal commun
 * (source « news-121 »). Aucun nouvel essai automatique. Plafond : DIG_IMAGE_BUDGET_USD appliqué au journal du lot.
 *
 * Usage : node tools/news/generate-thumb.js <id> [--dry-run]   → art/news/v1/source/<id>-<horodatage>.png
 * Puis  : node tools/news/process-thumbs.js                    → public/assets/news/v1/<id>-256.webp
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const oa = require('../icons/openai-images');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.join(ROOT, 'art', 'news', 'v1', 'source');
const REFERENCE = path.join(ROOT, 'art', 'icons', 'v1', 'reference', 'pierre.png');
const LOT_LEDGER = process.env.DIG_NEWS_LEDGER || path.join(os.homedir(), '.local', 'state', 'dig-icons', 'news-121.jsonl');

const STYLE = 'premium stylized 3D low-poly game illustration icon. Keep the real-world silhouette so it is recognised at ' +
  'first glance. Softly illuminated by a warm golden-white key light from the upper left, delicate highlights along a ' +
  'few facet edges, darker lower faces, soft ambient occlusion. Slight three-quarter view, centered, visually ' +
  'substantial and readable at small sizes (52 px) on a dark interface. Modern polished fantasy mining game aesthetic, ' +
  'neither cartoon emoji nor flat vector art, not photorealistic. No text, no letters, no numbers, no border, no UI ' +
  'card frame, no pedestal, no scenery, no floor, no cast shadow outside the subject. True transparent alpha ' +
  'background. Square canvas, subject occupying approximately 80 percent of canvas. Match the rendering style, ' +
  'lighting direction, facet density and material finish of the provided reference icon; the subject is different, ' +
  'so keep only its visual style, never its shape.';

/** Thèmes du lot (annonces importantes sans visuel existant). */
const THUMBS = {
  runes: 'An ancient flat oval rune stone of dark slate, engraved with one glowing violet abstract sigil (a simple ' +
    'geometric glyph, not a letter), faint violet magical glow around the engraving, ' + STYLE,
  // 1re formulation (« mining bomb… lit fuse ») refusée par la modération (19/12, aucun coût) : objet de jeu vidéo classique
  bombes: 'A classic video game power-up item: a round black cast-iron sphere with a small copper cap and a short rope ' +
    'wick topped by a tiny bright golden spark, cute and harmless toy-like look, ' + STYLE,
  duels: 'Two steel mining pickaxes with wooden handles crossed in an X, like a duel emblem, one head slightly ' +
    'golden and the other steel blue, ' + STYLE,
  echanges: 'Two small antique objects being swapped: a bronze medallion and a small amber gem, with two curved ' +
    'golden arrows circling between them in opposite directions (exchange symbol), ' + STYLE,
  cartes: 'A small fanned stack of three collectible trading cards with ornate golden borders and dark blue backs, ' +
    'the front card showing only a simple faceted gem illustration (no text), ' + STYLE,
};

function lotEntries() { return oa.readLedger(LOT_LEDGER); }

async function main() {
  const id = process.argv[2];
  const dry = process.argv.includes('--dry-run');
  if (!THUMBS[id]) { console.error(`vignette inconnue : ${id} (connues : ${Object.keys(THUMBS).join(', ')})`); process.exit(2); }
  if (!fs.existsSync(REFERENCE)) { console.error(`référence absente : ${path.relative(ROOT, REFERENCE)}`); process.exit(2); }
  const cfg = oa.loadConfig();
  const budget = oa.checkBudget(cfg, 1, lotEntries());
  const req = oa.buildRequest(cfg, { prompt: THUMBS[id], reference: REFERENCE });
  console.log(`[news-121] ${id} : ${req.endpoint.split('/v1/')[1]}, modèle ${req.params.model}, qualité ${req.params.quality}, ` +
    `référence pierre.png — lot : ${budget.spent.toFixed(4)} USD / plafond ${cfg.budgetUsd} USD`);
  if (dry) { console.log('[news-121] --dry-run : aucun appel'); return; }
  const started = Date.now();
  const base = { at: new Date().toISOString(), source: 'news-121', target: `news:${id}`, model: req.params.model,
    endpoint: req.endpoint.split('/v1/')[1], params: { size: req.params.size, quality: req.params.quality, background: req.params.background, reference: 'pierre.png' } };
  let out;
  try {
    out = await oa.callImages(cfg, req);
  } catch (err) {
    const e = { ...base, ok: false, error: err.message.slice(0, 300), cost_usd: 0, cost_basis: 'échec', duration_ms: Date.now() - started };
    oa.appendLedger(e, LOT_LEDGER); oa.appendLedger(e);
    console.error(`[news-121] ÉCHEC : ${err.message}`);
    process.exit(1);
  }
  const cost = oa.costFromUsage(cfg, out.usage);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '');
  const file = path.join(OUT_DIR, `${id}-${stamp}.png`);
  fs.writeFileSync(file, out.png);
  const e = { ...base, ok: true, file: path.relative(ROOT, file), cost_usd: cost.cost_usd, cost_basis: cost.basis, duration_ms: Date.now() - started, usage: out.usage };
  oa.appendLedger(e, LOT_LEDGER); oa.appendLedger(e);
  console.log(`[news-121] OK → ${path.relative(ROOT, file)} — coût ${cost.cost_usd} USD (${cost.basis}) — total du lot ${oa.spentUsd(lotEntries()).toFixed(4)} USD`);
}

if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1); });

module.exports = { THUMBS, LOT_LEDGER };
