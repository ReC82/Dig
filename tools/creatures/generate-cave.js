#!/usr/bin/env node
/**
 * tools/creatures/generate-cave.js — décors des grottes sauvages (#184), UNE image par commande, hors ligne.
 * Autorisation : commentaire du propriétaire du 26/12/2026 sur #184 (crédits réapprovisionnés) et politique #154. Crédits prépayés
 * seulement, aucun nouvel essai automatique, au plus 2 essais par décor. Clé lue par tools/icons/openai-images.js, jamais affichée.
 * Référence jointe : le dessin provisoire (composition : les étapes sont posées dessus par l'écran) ou, pour le nid, l'œuf définitif.
 *
 * Usage : node tools/creatures/generate-cave.js <calcaire|arene|nid|basalte|basalte-arene|basalte-nid|profondeurs> [--dry-run]   → art/creatures/caves/source/<id>-<horodatage>.png
 *         node tools/creatures/generate-cave.js --export                          → WebP dans public/assets/creatures/caves/v2/ et v3/ (niveau 2), sans appel
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const sharp = require('sharp');
const oa = require('../icons/openai-images');
const ROOT = path.resolve(__dirname, '..', '..'), SRC = path.join(ROOT, 'art/creatures/caves/source'), OUT = path.join(ROOT, 'public/assets/creatures/caves');
const LOT = process.env.DIG_CAVES_LEDGER || path.join(os.homedir(), '.local', 'state', 'dig-icons', 'caves-184.jsonl');

const STYLE = 'Stylized softly faceted low-poly painterly illustration for a cozy mobile mining game, rich but readable, gentle depth. ' +
  'Limestone cave: cream and warm beige rock, deep blue-teal shadows, glowing teal cave moss and tiny floating teal light motes. ' +
  'No animals, no creatures, no people, no text, no letters, no numbers, no logo, no border, no UI. Fills the whole image edge to edge. ';
const BASALT = 'Stylized softly faceted low-poly painterly illustration for a cozy mobile mining game, rich but readable, gentle depth. ' +
  'Old volcanic basalt cave: dark charcoal and slate hexagonal rock columns, deep plum-grey shadows, thin warm amber light glowing in the cracks and tiny floating amber embers. No lava river, no flames. ' +
  'No animals, no creatures, no people, no text, no letters, no numbers, no logo, no border, no UI. Fills the whole image edge to edge. ';
const DEPTHS = 'Stylized softly faceted low-poly painterly illustration for a cozy mobile mining game, rich but readable, gentle depth. ' +
  'Bottom of an immense natural shaft deep under the mine: dark indigo and slate-violet rock, faint golden light falling from very far above, small clusters of soft violet and pale gold crystals, a few old broken wooden mine beams at the far sides. ' +
  'No animals, no creatures, no people, no text, no letters, no numbers, no logo, no border, no UI. Fills the whole image edge to edge. ';
const SCENES = {
  profondeurs: { v: 'v4', ref: 'basalte-arene.svg', source: 'survival-245', size: [960, 640], prompt: DEPTHS + 'Background of a turn-based duel at the bottom of the shaft (#245). Keep the composition of the reference image: a wide calm flat rocky floor fills the ' +
    'lower half, with one lighter flat stone slab at the lower left and one at the middle right, at exactly the same positions, where two small creatures will stand; behind, several dark tunnel openings in the round wall of the shaft, hinting that more opponents may come. The centre stays empty and low in contrast.' },
  basalte: { v: 'v3', ref: 'basalte.svg', size: [960, 640], prompt: BASALT + 'Side cutaway view of the whole cave, used as a map. Keep exactly the composition of the reference image: a soft daylight opening at the upper left edge, ' +
    'one zigzag path of pale tan hexagonal stepping-stones that starts at the upper left and winds DOWN across giant basalt steps to the lower right corner, where a round nest of small basalt columns holds one dark hexagon-plated egg with amber seams. ' +
    'Redraw it with far richer rock shapes, light and materials than the reference. The path stays clear, continuous and uncluttered, at the same positions: game markers will be placed on it.' },
  'basalte-arene': { v: 'v3', ref: 'basalte-arene.svg', size: [960, 640], prompt: BASALT + 'Background of a turn-based duel inside the cave. Keep the composition of the reference image: a wide calm flat floor of fitted dark basalt hexagons fills the ' +
    'lower half, with one lighter flat tan stone area at the lower left and one at the middle right, at exactly the same positions, where two small creatures will stand; behind, a dark wall of tall basalt columns with faint amber cracks. The centre stays empty and low in contrast.' },
  'basalte-nid': { v: 'v3', ref: 'egg', species: 'hexlo', size: [960, 640], prompt: BASALT + 'The heart of the cave: a wide round nest made of short hexagonal basalt columns with warm amber light between them, standing on a basalt ledge in the centre. ' +
    'Exactly the egg of the reference image rests upright inside the nest, same shape, plates and glowing amber seams, softly lit from below. Tall dark basalt columns frame the sides, calm plum-grey cavern behind, a feeling of quiet reward.' },
  calcaire: { ref: 'calcaire.svg', size: [960, 640], prompt: STYLE + 'Side cutaway view of the whole cave, used as a map. Keep exactly the composition of the reference image: bright warm daylight ' +
    'entrance on the far left edge, stalactites hanging from the ceiling, one winding pale stepping-stone path that starts at the lower left, rises and dips along the rocky ground and climbs to a high ' +
    'ledge at the right edge, where a round nest of small stalagmites holds one cream limestone egg in a soft teal glow. Redraw it with far richer rock shapes, light and materials than the reference. ' +
    'The path stays clear and uncluttered: game markers will be placed on it.' },
  arene: { ref: 'arene.svg', file: 'arene-sol', size: [960, 640], prompt: STYLE + 'Background of a turn-based duel inside the cave. Keep the composition of the reference image: a wide calm flat limestone floor fills the ' +
    'lower 40 percent, with one lighter flat stone area at the lower left and one at the middle right where two small creatures will stand; behind, a deep dark blue-teal cavern wall with soft glowing moss, ' +
    'large stalactites only along the top edge, small stalagmites only at the far sides. The centre stays empty and low in contrast.' },
  nid: { ref: 'egg', size: [960, 640], prompt: STYLE + 'The heart of the cave: a wide round nest made of smooth cream stalagmites and soft glowing teal moss, standing on a limestone ledge in the centre. ' +
    'Exactly the egg of the reference image rests upright inside the nest, same shape, bands and glowing teal veins, softly lit from below. Stalactites frame the top, calm dark blue-teal cavern behind, ' +
    'a feeling of quiet reward.' },
};

const eggFile = (sp = 'karsto') => { const d = path.join(ROOT, 'art/creatures', sp); return path.join(d, fs.readdirSync(d).find(f => /^oeuf-.*\.webp$/.test(f))); };
const latest = id => fs.readdirSync(SRC).filter(f => f.startsWith(`${id}-2`) && f.endsWith('.png')).sort().pop();

async function exportAll() {
  const V2 = path.join(OUT, 'v2');
  for (const v of ['v2', 'v3', 'v4']) fs.mkdirSync(path.join(OUT, v), { recursive: true });
  for (const [id, s] of Object.entries(SCENES)) {
    const f = latest(id);
    if (!f) { console.warn(`source absente : ${id}`); continue; }
    await sharp(path.join(SRC, f)).resize(...s.size, { fit: 'cover' }).webp({ quality: 80, effort: 6 }).toFile(path.join(OUT, s.v || 'v2', `${s.file || id}.webp`));
    console.log(`${s.file || id}.webp ← ${f}`);
  }
  const d = path.join(ROOT, 'art/creatures/karsto');
  for (const [prefix, name] of [['creature-', 'karsto'], ['oeuf-', 'karsto-oeuf']]) fs.copyFileSync(path.join(d, fs.readdirSync(d).find(f => f.startsWith(prefix))), path.join(V2, `${name}.webp`));
  // Poses en boule (#198) : même échelle que l'illustration debout (1024 → 256, sans recadrage)
  for (const [sp, v] of [['karsto', 'v2'], ['hexlo', 'v3']]) {
    const pose = path.join(ROOT, 'art/creatures', sp, 'anim/source'), ball = fs.readdirSync(pose).filter(f => f.startsWith('ball-')).sort().pop();
    await sharp(path.join(pose, ball)).resize(256, 256).webp({ quality: 88, alphaQuality: 100, effort: 6 }).toFile(path.join(OUT, v, `${sp}-boule.webp`));
  }
}

async function main() {
  const id = process.argv[2];
  if (id === '--export') return exportAll();
  const s = SCENES[id];
  if (!s) throw new Error(`décor inconnu : ${id} (${Object.keys(SCENES).join(', ')})`);
  const cfg = oa.loadConfig(), budget = oa.checkBudget(cfg, 1, oa.readLedger(LOT));
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dig-cave-ref-')), `${id}-ref.png`);
  try {
    await sharp(s.ref === 'egg' ? eggFile(s.species) : path.join(SRC, s.ref)).png().toFile(tmp);
    const req = oa.buildRequest(cfg, { prompt: s.prompt, reference: tmp, size: '1536x1024', inputFidelity: null });
    req.body.set('background', 'opaque');
    console.log(`[grotte] ${id} : ${req.params.model}, ${req.params.quality} — lot ${budget.spent.toFixed(4)} USD`);
    if (process.argv.includes('--dry-run')) return;
    const t0 = Date.now(), base = { at: new Date().toISOString(), source: s.source || 'caves-184', target: `cave:${id}`, model: req.params.model, endpoint: 'images/edits', params: { size: '1536x1024', quality: req.params.quality, background: 'opaque' } };
    const log = e => { oa.appendLedger(e, LOT); oa.appendLedger(e); };
    let out;
    try { out = await oa.callImages(cfg, req); }
    catch (err) { log({ ...base, ok: false, error: err.message.slice(0, 300), cost_usd: 0, cost_basis: 'échec', duration_ms: Date.now() - t0 }); throw err; }
    const cost = oa.costFromUsage(cfg, out.usage), file = path.join(SRC, `${id}-${base.at.replace(/[-:]/g, '').replace(/\..*/, '')}.png`);
    fs.writeFileSync(file, out.png);
    log({ ...base, ok: true, file: path.relative(ROOT, file), cost_usd: cost.cost_usd, cost_basis: cost.basis, duration_ms: Date.now() - t0, usage: out.usage });
    console.log(`[grotte] OK → ${path.relative(ROOT, file)} — ${cost.cost_usd} USD`);
  } finally { fs.rmSync(path.dirname(tmp), { recursive: true, force: true }); }
}
if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1); });
module.exports = { SCENES };
