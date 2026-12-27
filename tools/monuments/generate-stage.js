#!/usr/bin/env node
/**
 * tools/monuments/generate-stage.js — génération HORS LIGNE d'UNE illustration de stade de monument (#132), une image
 * par commande.
 *
 * Autorisation : GO du propriétaire du 19/12/2026 13:23 (#132) + politique API IA #154 (usage autorisé dans les crédits
 * disponibles, une image par appel, journal coûts/modèle/appels, retries bornés). Lot : les 3 Pères Noël de décembre
 * (pierre, fer, or) × stades 0/25/50/75/100. Procédure : d'abord la CIBLE FINALE (100, sans référence), vérifiée ;
 * puis les stades 0/25/50/75 en ÉDITION avec la cible finale du même monument comme référence (même caméra, cadrage,
 * piédestal, fond, lumière, style). Un futur monument = une entrée de plus dans MONUMENTS.
 *
 * Réutilise le client existant (tools/icons/openai-images.js) : la clé est lue sur place, jamais affichée ni
 * journalisée. Chaque appel (réussi ou non) est journalisé dans un journal DÉDIÉ au lot
 * (~/.local/state/dig-icons/monuments-132.jsonl) ET dans le journal commun des images (source « monuments-132 »).
 * Aucun nouvel essai automatique : un essai coûte ; on relance à la main après contrôle (au plus 2 essais par image).
 * Plafond : celui de la configuration locale (DIG_IMAGE_BUDGET_USD), appliqué au seul journal du lot.
 *
 * Usage : node tools/monuments/generate-stage.js <slug> <stade> [--dry-run]
 *   Sortie : art/monuments/v1/source/<slug>-<stade>-<horodatage>.png
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const oa = require('../icons/openai-images');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.join(ROOT, 'art', 'monuments', 'v1', 'source');
const LOT_LEDGER = process.env.DIG_MONUMENTS_LEDGER || path.join(os.homedir(), '.local', 'state', 'dig-icons', 'monuments-132.jsonl');
const STAGES = [0, 25, 50, 75, 100];

/** Cadre COMMUN à tous les monuments et tous les stades (caméra, cadrage, fond, lumière, style constants). */
const SCENE =
  'Original illustration for a cozy mobile mining game, stylized low-poly / softly faceted 3D style with clean shapes ' +
  'and gentle painterly shading. Fixed camera: straight front view at the statue\'s mid height, very slight three-quarter ' +
  'turn, square framing. The monument stands centered on a wide round pedestal of dark cut stone; the pedestal base sits ' +
  'at about 88 % of the image height and the finished statue would reach about 12 % from the top, with margins on both ' +
  'sides. Background: a calm underground mine cavern at night, dark blue-grey rock walls, a few small warm lanterns on ' +
  'the walls, light snow falling softly, a thin layer of snow on the cavern floor. Lighting: warm lantern light from the ' +
  'left, cold soft blue ambient fill from the right. No text, no letters, no numbers, no watermark, no border, no frame, ' +
  'no user interface, no people other than the statue.';

/** #210 : même cadre, sans neige (monument hors saison). */
const SCENE_PLAIN = SCENE.replace('light snow falling softly, a thin layer of snow on the cavern floor', 'a few dust motes in the air, a bare stone cavern floor')
  .replace('no people other than the statue', 'no living people');

const MONUMENTS = {
  'noel-2026-pere-noel-pierre': {
    material: 'grey stone',
    final: 'A finished monumental statue of a jolly Father Christmas (generic folklore character, original design: long ' +
      'coat, round belly, full beard, pointed hat with pompom, carrying a big sack over the shoulder), carved entirely in ' +
      'rough grey stone with a few warm sandstone accents (belt, sack) and small black coal buttons. Proud, finished, ' +
      'polished, a few festive warm highlights; no scaffolding, no tools.',
  },
  'noel-2026-pere-noel-fer': {
    material: 'dark forged iron',
    final: 'A finished monumental statue of a jolly Father Christmas (generic folklore character, original design: long ' +
      'coat, round belly, full beard, pointed hat with pompom, carrying a big sack over the shoulder), forged entirely in ' +
      'dark iron with visible rivets and hammered plates, a speckled granite belt and coal-black boots. Sturdy, finished, ' +
      'a few warm metallic highlights; no scaffolding, no tools.',
  },
  'noel-2026-pere-noel-or': {
    material: 'polished gold',
    final: 'A finished monumental statue of a jolly Father Christmas (generic folklore character, original design: long ' +
      'coat, round belly, full beard, pointed hat with pompom, carrying a big sack over the shoulder), cast entirely in ' +
      'polished gold, adorned with a few red rubies (buttons, hat pompom, belt buckle), the pedestal trimmed with grey stone. ' +
      'Radiant, finished, a few sparkles; no scaffolding, no tools.',
  },
  // #210 — premier monument « à participations » ; `sprite` = version détourée pour la carte du village et la bulle Monuments.
  'premier-mineur': {
    material: 'grey stone',
    scene: SCENE_PLAIN,
    final: 'A finished monumental statue of a sturdy legendary miner (generic original character: rounded friendly proportions, short ' +
      'beard, simple round mining helmet with a small lamp, thick apron and boots), standing proudly and holding a big pickaxe upright, ' +
      'its head resting near the shoulder, carved entirely in grey stone with a few warm sandstone accents (belt, pickaxe handle) and ' +
      'small black coal details, the helmet lamp glowing with a small warm amber light. Finished, polished; no scaffolding, no tools around.',
    parts: { 25: ['only the boots and the bottom of the apron are carved', 'everything above is missing'],
      50: ['carved from the boots up to the belt', 'the chest, arms, pickaxe, beard and head are still missing'],
      75: ['boots, apron, belt, chest, arms and pickaxe are carved', 'the head, beard and helmet are still only a rough unfinished block'] },
    sprite: 'Isolate the statue of the reference image together with its round stone pedestal as a single game building sprite: exactly the ' +
      'same statue design, material and low-poly style, seen from a high camera tilted down about 40 degrees, soft daylight from the top-left, ' +
      'centered, filling the square with a small margin, crisp clean silhouette readable at 40 pixels wide. Fully transparent background: no ' +
      'cavern, no ground, no cast shadow, no lanterns, no text, no letters, no border, no frame.',
  },
};

function stagePrompt(slug, stage) {
  const m = MONUMENTS[slug], scene = m.scene || SCENE;
  if (stage === 'sprite') return m.sprite;
  if (stage === 100) return `${m.final} ${scene}`;
  const keep = 'Using the reference image as the exact base: keep EXACTLY the same camera, framing, pedestal, cavern ' +
    'background, lanterns, snow, lighting and art style, and the same statue design and material where it exists. ';
  const p = m.parts && m.parts[stage];
  const body = p ? `Show the same statue unfinished, ${stage} percent built: ${p[0]} in ${m.material}; ${p[1]} (empty air inside a wooden ` +
    `scaffolding frame). A few raw blocks of ${m.material} and simple tools lie on the pedestal.` : {
    0: `Remove the statue completely: the pedestal is an empty construction site, with a simple wooden scaffolding frame ` +
      `standing where the statue will be, a few rough raw blocks of ${m.material} stacked on the pedestal and a couple of ` +
      `simple tools. No statue and no part of the character yet.`,
    25: `Show the same statue about one quarter built: only the boots and the bottom hem of the coat are carved in ` +
      `${m.material}; everything above is missing (empty air inside a wooden scaffolding frame). A few raw blocks of ` +
      `${m.material} and simple tools lie on the pedestal.`,
    50: `Show the same statue half built: carved in ${m.material} from the boots up to the belt, with the bottom of the ` +
      `sack; the chest, arms, beard and head are still missing (empty air inside a wooden scaffolding frame). A few raw ` +
      `blocks and tools lie on the pedestal.`,
    75: `Show the same statue three quarters built: body, belt, arms and sack are carved in ${m.material}, but the head, ` +
      `beard and hat are still only a rough unfinished block of ${m.material}. Part of the wooden scaffolding remains ` +
      `around the top, a few tools on the pedestal.`,
  }[stage];
  return `${keep}${body} ${scene}`;
}

function lotEntries() { return oa.readLedger(LOT_LEDGER); }

function latestSource(slug, stage) {
  if (!fs.existsSync(OUT_DIR)) return null;
  const f = fs.readdirSync(OUT_DIR).filter(n => n.startsWith(`${slug}-${stage}-`) && n.endsWith('.png')).sort().pop();
  return f ? path.join(OUT_DIR, f) : null;
}

async function main() {
  const slug = process.argv[2];
  const stage = process.argv[3] === 'sprite' ? 'sprite' : Number(process.argv[3]);
  const dry = process.argv.includes('--dry-run');
  if (!MONUMENTS[slug]) { console.error(`monument inconnu : ${slug} (connus : ${Object.keys(MONUMENTS).join(', ')})`); process.exit(2); }
  if (stage === 'sprite' ? !MONUMENTS[slug].sprite : !STAGES.includes(stage)) { console.error(`stade inconnu : ${process.argv[3]} (${STAGES.join(', ')})`); process.exit(2); }
  const cfg = oa.loadConfig();
  const budget = oa.checkBudget(cfg, 1, lotEntries());
  let reference = null;
  if (stage !== 100) {
    reference = latestSource(slug, 100);
    if (!reference) { console.error(`cible finale absente : générer d'abord ${slug} 100`); process.exit(2); }
  }
  const req = oa.buildRequest(cfg, { prompt: stagePrompt(slug, stage), reference });
  // Illustration opaque (le client commun force la transparence) : fond de caverne identique à tous les stades
  if (stage !== 'sprite') {
    req.params.background = 'opaque';
    if (req.json) req.body = JSON.stringify({ ...JSON.parse(req.body), background: 'opaque' });
    else req.body.set('background', 'opaque');
  }
  console.log(`[monuments-132] ${slug} ${stage} : ${req.endpoint.split('/v1/')[1]}, modèle ${req.params.model}, qualité ${req.params.quality}, ` +
    `référence ${reference ? path.basename(reference) : 'aucune'} — lot : ${budget.spent.toFixed(4)} USD / plafond ${cfg.budgetUsd} USD`);
  if (dry) { console.log('[monuments-132] --dry-run : aucun appel'); return; }
  const started = Date.now();
  const base = { at: new Date().toISOString(), source: 'monuments-132', target: `monument:${slug}:${stage}`, model: req.params.model,
    endpoint: req.endpoint.split('/v1/')[1], params: { size: req.params.size, quality: req.params.quality, background: req.params.background, reference: reference ? path.basename(reference) : null } };
  let out;
  try {
    out = await oa.callImages(cfg, req);
  } catch (err) {
    const e = { ...base, ok: false, error: err.message.slice(0, 300), cost_usd: 0, cost_basis: 'échec', duration_ms: Date.now() - started };
    oa.appendLedger(e, LOT_LEDGER); oa.appendLedger(e);
    console.error(`[monuments-132] ÉCHEC : ${err.message}`);
    process.exit(1);
  }
  const cost = oa.costFromUsage(cfg, out.usage);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '');
  const file = path.join(OUT_DIR, `${slug}-${stage}-${stamp}.png`);
  fs.writeFileSync(file, out.png);
  const e = { ...base, ok: true, file: path.relative(ROOT, file), cost_usd: cost.cost_usd, cost_basis: cost.basis, duration_ms: Date.now() - started, usage: out.usage };
  oa.appendLedger(e, LOT_LEDGER); oa.appendLedger(e);
  console.log(`[monuments-132] OK → ${path.relative(ROOT, file)} — coût ${cost.cost_usd} USD (${cost.basis}) — total du lot ${oa.spentUsd(lotEntries()).toFixed(4)} USD`);
}

if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1); });

module.exports = { MONUMENTS, STAGES, stagePrompt, LOT_LEDGER };
