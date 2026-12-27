#!/usr/bin/env node
/**
 * tools/creatures/generate-zone.js — génération HORS LIGNE d'UNE illustration de zone d'exploration (#158), une image par
 * commande.
 *
 * Autorisation : politique #154 (API IA autorisées par défaut pour une tâche approuvée, autorisation générale des images du
 * 21/12/2026) + ticket #158 (« animation et illustration zone », « API images autorisée globalement #154, une image par appel,
 * réutilisation et coût journalisé »). Crédits prépayés seulement ; jamais d'essai automatique (un essai coûte) ; au plus 2
 * essais par asset (contrôle qualité humain entre deux).
 *
 * Réutilise le client existant (tools/icons/openai-images.js) : la clé est lue sur place, jamais affichée ni journalisée.
 * Chaque appel est journalisé dans un journal DÉDIÉ au lot (~/.local/state/dig-icons/explore-158.jsonl) ET dans le journal
 * commun des images (source « explore-158 »).
 *
 * Usage : node tools/creatures/generate-zone.js <zoneId> [--dry-run]
 *   Sortie : art/creatures/zones/source/<zoneId>-<horodatage>.png (puis tools/creatures/process-zones.js).
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const oa = require('../icons/openai-images');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.join(ROOT, 'art', 'creatures', 'zones', 'source');
const LOT_LEDGER = process.env.DIG_EXPLORE_LEDGER || path.join(os.homedir(), '.local', 'state', 'dig-icons', 'explore-158.jsonl');

const COMMON =
  'Wide landscape illustration for a cozy mobile mining game, used as the background of a small exploration card. ' +
  'Stylized low-poly / softly faceted painterly style, the same family as a cozy low-poly village-builder game: warm ' +
  'soft daylight from the top-left, gentle colours, clean readable shapes, slight depth with a foreground, a middle ground ' +
  'and a soft background. A small empty dirt path crosses the scene from the left edge to the right edge in the lower ' +
  'third (a small creature sprite will walk along it), keep that lower third calm and uncluttered. ' +
  'No characters, no animals, no creatures, no people, no text, no letters, no logo, no watermark, no border, no frame, ' +
  'no UI. Fills the whole image edge to edge.';

const PROMPTS = {
  lisiere: 'Original scene: the edge of a peaceful forest. On the left and in the background, tall low-poly pine and oak ' +
    'trees; a few freshly cut logs and a small neat pile of firewood beside the path; some grey stones and mossy rocks; ' +
    'grass and ferns; dappled light. Palette: fresh greens, warm browns of bark and wood, soft grey stone. ' + COMMON,
  carriere: 'Original scene: an old abandoned open-air stone quarry carved into a hillside. Stepped grey and beige rock ' +
    'faces with clean faceted blocks, a small wooden mine cart with a few dark lumps of coal, scattered cut stones, a dark ' +
    'tunnel entrance framed by wooden beams in the background, a little dry grass on the ledges. Palette: warm grey and ' +
    'beige stone, dark charcoal coal, warm wood, pale blue sky. ' + COMMON,
  // #170 — destination de RECETTE (Opalisse seulement) : rives d'un lac, butins naturels selon le régime
  rives_lac: 'Original scene: the calm shore of a small forest lake. Clear turquoise water in the middle ground with gentle ' +
    'ripples and a few lily pads, tall cattail reeds and grasses along the bank, a small weathered wooden jetty on the right, ' +
    'soft green hills and a few trees in the background. Palette: turquoise and soft blue water, fresh reed greens, warm sand ' +
    'and wood. ' + COMMON,
  // #168 — expéditions hivernales de Niviko (périmètre « givre », jamais les zones normales)
  grotte_givre: 'Original scene: the entrance of a frozen ice cave in a snowy mountainside. Large translucent blue ice ' +
    'crystals and icicles framing a glowing cave mouth, a few ancient clear ice blocks with deep blue reflections beside ' +
    'the path, soft fresh snow on the rocks, a few small fir trees dusted with snow. Palette: icy blues and cyans, snow ' +
    'white, cool grey stone, a touch of warm light from inside the cave. ' + COMMON.replace('warm soft daylight', 'soft cold winter daylight'),
  clairiere_etoiles: 'Original scene: a snowy forest clearing on a calm winter evening, decorated for Christmas. Snow-covered ' +
    'fir trees with a few tiny warm golden lights, small golden star-shaped crystals glittering in the snow beside the path, ' +
    'a gentle deep blue twilight sky with a few bright stars, soft snowflakes. Palette: snow white, fir green, festive red ' +
    'accents, warm gold glows, deep twilight blue. ' + COMMON.replace('warm soft daylight from the top-left', 'soft twilight light with warm golden glows'),
  // #188 — lieux à découvrir en aventure (« carriere_verte » : la Vieille carrière #158, sans charbon ni wagonnet, reprise par la nature)
  carriere_verte: 'Original scene: a very old stone quarry completely reclaimed by nature. Stepped pale beige rock ledges covered with thick ' +
    'moss, hanging ivy and cushions of pink star-shaped flowers, a thin waterfall dropping into a small clear pool, young birch trees growing ' +
    'on the ledges. No mine cart, no coal, no ore, no tunnel, no tools. Palette: warm beige stone, lush moss greens, rose pink flowers, pale blue sky. ' + COMMON,
  prairie_vent: 'Original scene: a wide windy meadow on rolling hills. Tall golden and green grasses bending in the wind, patches of wild ' +
    'wheat, a few blue and white wildflowers, one lone leaning tree, big fluffy clouds stretched by the wind. Palette: golden wheat yellow, ' +
    'fresh green, sky blue, cream clouds. ' + COMMON,
  marais_lumineux: 'Original scene: a peaceful glowing marsh at dusk. Still dark teal water between small grassy islets, glowing lime-green ' +
    'algae under the surface, cattail reeds, gnarled mangrove-like trees with hanging moss, thin low mist. Palette: deep teal, emerald, soft ' +
    'lime glow, plum dusk sky. ' + COMMON.replace('warm soft daylight from the top-left', 'soft dusk light with gentle green glows'),
  foret_brumes: 'Original scene: an ancient forest wrapped in soft morning mist. Huge old tree trunks with wide mossy roots, clusters of ' +
    'lavender-blue mushrooms beside the path, pale sunbeams crossing the fog, blurred tree silhouettes in the background. Palette: misty ' +
    'blue-grey, lavender, deep moss green, pale gold rays. ' + COMMON.replace('warm soft daylight', 'soft misty morning light'),
  vallon_lucioles: 'Original scene: a small sheltered valley on a warm summer night. Hundreds of tiny golden glowing dots floating above the ' +
    'grass, big indigo lantern-shaped flowers glowing from inside, a tiny stream, round leafy trees, a deep blue starry sky. Palette: ' +
    'midnight blue, indigo, warm golden lights, soft dark greens. ' + COMMON.replace('warm soft daylight from the top-left', 'soft moonlight with warm golden glows'),
  verger_oublie: 'Original scene: a forgotten old orchard gone wild. Rows of crooked apple trees heavy with red-orange apples, fallen apples ' +
    'in tall grass, a broken dry-stone wall and an old wooden ladder leaning on a tree, warm late-afternoon light. Palette: warm orange, apple ' +
    'red, soft olive greens, honey light. ' + COMMON,
  ravin_racines: 'Original scene: a deep narrow earthy ravine crossed by gigantic twisted tree roots forming natural arches and bridges, some ' +
    'with golden-honey tips, ferns growing on the earth walls, light falling from the opening far above. No gold ore, no gems. Palette: rich ' +
    'brown earth, honey-golden roots, fern green, pale warm light. ' + COMMON,
  hautes_terres: 'Original scene: a cold high mountain plateau. Low red-berry bushes and hardy grasses dusted with frost, a few weathered ' +
    'standing stones, a wide view over snowy blue peaks, crisp clear sky. No cave, no ice crystals, no Christmas decoration. Palette: frosty ' +
    'pale blue, slate, scarlet berries, muted heath green. ' + COMMON.replace('warm soft daylight', 'crisp cold morning light'),
  // #188 — aventure en cours : on ne sait pas encore où (jamais un lieu précis)
  inconnu: 'Original scene: a small path leading out of a cozy valley toward unknown lands hidden in a sea of soft clouds and mist; only vague ' +
    'silhouettes of hills, forests and peaks emerge in the distance, a plain blank wooden signpost beside the path, sunrise light. Palette: ' +
    'soft peach and lilac mist, teal silhouettes, warm golden sunrise. ' + COMMON,
};

function lotEntries() { return oa.readLedger(LOT_LEDGER); }

async function main() {
  const id = process.argv[2];
  const dry = process.argv.includes('--dry-run');
  const prompt = PROMPTS[id];
  if (!prompt) { console.error(`zone inconnue : ${id} (connues : ${Object.keys(PROMPTS).join(', ')})`); process.exit(2); }
  const cfg = oa.loadConfig();
  const budget = oa.checkBudget(cfg, 1, lotEntries());
  const req = oa.buildRequest(cfg, { prompt, size: '1536x1024' });
  req.params.background = 'opaque';   // illustration pleine (le client commun force la transparence)
  if (req.json) req.body = JSON.stringify({ ...JSON.parse(req.body), background: 'opaque' });
  else req.body.set('background', 'opaque');
  console.log(`[explore-158] ${id} : modèle ${req.params.model}, qualité ${req.params.quality}, taille ${req.params.size}, ` +
    `fond opaque — lot : ${budget.spent.toFixed(4)} USD / plafond ${cfg.budgetUsd} USD`);
  if (dry) { console.log('[explore-158] --dry-run : aucun appel'); return; }
  const started = Date.now();
  const base = { at: new Date().toISOString(), source: 'explore-158', target: `creature-zone:${id}`, model: req.params.model,
    endpoint: req.endpoint.split('/v1/')[1], params: { size: req.params.size, quality: req.params.quality, background: 'opaque' } };
  let out;
  try {
    out = await oa.callImages(cfg, req);
  } catch (err) {
    const e = { ...base, ok: false, error: err.message.slice(0, 300), cost_usd: 0, cost_basis: 'échec', duration_ms: Date.now() - started };
    oa.appendLedger(e, LOT_LEDGER); oa.appendLedger(e);
    console.error(`[explore-158] ÉCHEC : ${err.message}`);
    process.exit(1);
  }
  const cost = oa.costFromUsage(cfg, out.usage);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '');
  const file = path.join(OUT_DIR, `${id}-${stamp}.png`);
  fs.writeFileSync(file, out.png);
  const e = { ...base, ok: true, file: path.relative(ROOT, file), cost_usd: cost.cost_usd, cost_basis: cost.basis, duration_ms: Date.now() - started, usage: out.usage };
  oa.appendLedger(e, LOT_LEDGER); oa.appendLedger(e);
  console.log(`[explore-158] OK → ${path.relative(ROOT, file)} — coût ${cost.cost_usd} USD (${cost.basis}) — total du lot ${oa.spentUsd(lotEntries()).toFixed(4)} USD`);
}

if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1); });

module.exports = { PROMPTS, LOT_LEDGER };
