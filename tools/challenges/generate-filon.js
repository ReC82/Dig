#!/usr/bin/env node
/**
 * tools/challenges/generate-filon.js — visuels de « Résonance des filons » (#159), UNE image par appel, hors ligne.
 * Autorisation : ticket #159 du propriétaire (29/12/2026, « créer les quelques illustrations nécessaires via API #154 ») et politique #154.
 * Crédits prépayés seulement, aucun nouvel essai automatique, au plus 2 essais par visuel. Clé lue par tools/icons/openai-images.js, jamais affichée.
 *
 * Usage : node tools/challenges/generate-filon.js <visuel> [--dry-run]  → art/challenges/filons/source/
 *         node tools/challenges/generate-filon.js --export [tour]      → public/assets/challenges/v1/*.webp (sans appel)
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const sharp = require('sharp');
const oa = require('../icons/openai-images');
const ROOT = path.resolve(__dirname, '..', '..'), LOTS = { filons: 159, tour: 246, amis: 247, confreries: 248, salles: 249, galeries: 251 }, KIND = ART_KIND(process.argv[2]), ART = path.join(ROOT, 'art/challenges', KIND), SRC = path.join(ART, 'source'), OUT = path.join(ROOT, ['amis', 'confreries'].includes(KIND) ? 'public/assets/social/v1' : 'public/assets/challenges/v1');
/** Lot d'un visuel : la Tour des mineurs (#246) a le sien ; `--export tour` pour ses fichiers. */
function ART_KIND(id) { const x = id === '--export' ? process.argv[3] || '' : id || ''; return /^tour/.test(x) ? 'tour' : /^amis/.test(x) ? 'amis' : /^(confrerie|chantier)/.test(x) ? 'confreries' : /^(porte|salles)/.test(x) ? 'salles' : /^galerie/.test(x) ? 'galeries' : 'filons'; }   // #247 : `--export amis`
const LOT = process.env.DIG_FILON_LEDGER || path.join(os.homedir(), '.local', 'state', 'dig-icons', `${KIND}-${LOTS[KIND]}.jsonl`), MAX_TRIES = 2;

const STYLE = 'For a cozy mobile mining game, stylized softly faceted low-poly illustration, chunky simple shapes that stay readable at 44 pixels, crisp facets, soft warm light from the upper left, centred. ' +
  'No creature, no person, no hand, no text, no letters, no numbers, no symbols, no frame. An original design, not resembling any existing game. ';
const GEM = STYLE + 'True transparent alpha background, no floor, no cast shadow. ONE single squat crystal cluster seen from the front, a wide central hexagonal crystal with two short side crystals, growing from a small dark slate base, filling about 90 percent of the frame. ';
const ART_LIST = {
  dormant: { size: 160, prompt: GEM + 'The crystal is asleep: dull opaque blue-grey stone, matte, no light at all inside.' },
  lueur: { size: 160, prompt: GEM + 'The crystal is half awake: translucent teal, with a small soft glow only in its heart, the tips still dark teal.' },
  eclat: { size: 160, prompt: GEM + 'The crystal is fully awake: brilliant golden amber, lit from inside up to the tips, with four short chunky light shards around it.' },
  filons: { size: 480, wide: true, prompt: STYLE + 'An ancient underground chamber wall seen from the front: a carved stone panel holding nine round sockets in three rows, each with a crystal, some dull grey, some glowing teal, some brilliant amber, linked by thin glowing mineral veins running through the rock. Dark slate cave around, calm and mysterious, full bleed scene.' },
};
Object.assign(ART_LIST, {
  tour: { size: 480, wide: true, prompt: STYLE + 'A tall ancient miners\' training tower built inside a huge underground cavern, seen from the front at a slight low angle: six stacked round stone storeys joined by wooden ladders and scaffolding, each storey a little narrower, a small warm lantern on every storey, the top storey crowned by a glowing amber crystal. Dark blue-violet cavern around it. The tower stands right of centre, the left third is calm dark rock.' },
  'tour-cible': { size: 420, prompt: STYLE + 'True transparent alpha background, no floor, no cast shadow. ONE single miner training target seen exactly from the front: a thick round slab of layered stone set in a heavy riveted wooden and iron hoop, with three concentric carved rings of grey stone, teal stone and a brilliant amber crystal bull\'s-eye in the centre, a few small chips on the rim. Filling about 94 percent of the frame.' },
  'tour-maitre': { size: 160, prompt: STYLE + 'True transparent alpha background, no floor, no cast shadow. ONE single honour medallion seen from the front: a chunky round bronze and gold medallion showing in relief a small six-storey stone tower with an amber crystal at its top, two short crossed pickaxes behind the medallion. Filling about 92 percent of the frame.' },
});
Object.assign(ART_LIST, {   // #247 : Amis (bulle du village, ligne du Profil, annonce)
  amis: { size: 256, prompt: STYLE + 'True transparent alpha background, no floor, no cast shadow. Two empty miner hard hats leaning against each other like good friends, seen from the front: the left one warm yellow, the right one teal, each with a round lit headlamp, and one small glowing amber lantern standing in front between them. Big simple shapes, filling about 90 percent of the square.' },
});
const CAMP = STYLE + 'True transparent alpha background, no cast shadow outside the base. A small round island of dark slate rock seen from the front at a slight high angle, filling about 92 percent of the square. ';
Object.assign(ART_LIST, {   // #248 : Confréries (entrée) et les trois étapes du chantier « Lanterne de la confrérie », même îlot
  confrerie: { size: 256, prompt: STYLE + 'True transparent alpha background, no floor, no cast shadow. ONE single big sturdy miner\'s lantern of riveted bronze with a brilliant amber crystal glowing inside, seen from the front, with three short crossed pickaxes of different coloured handles (red, teal, yellow) fanned behind it. Big simple shapes, filling about 90 percent of the square.' },
  'chantier-1': { size: 320, prompt: CAMP + 'On it, only a first step of a building site: two short wooden posts each carrying a small lit amber lantern, a neat little pile of cut stones and a few wooden planks lying in the middle. The rest of the rock is empty.' },
  'chantier-2': { size: 320, prompt: CAMP + 'On it, a cozy small miners\' camp around a half-finished stone pedestal: one teal canvas tent on the left, a small campfire, a wooden scaffold around a waist-high round stone pedestal in the centre, two posts with small lit amber lanterns, a crate.' },
  'chantier-3': { size: 320, prompt: CAMP + 'On it, the finished monument: a tall giant bronze and stone lantern on a round carved stone pedestal in the centre, with a huge brilliant amber crystal shining warmly inside, a teal canvas tent on the left, two posts with small lit amber lanterns joined to it by a string of little triangular red and yellow pennants.' },
});
const DOOR = STYLE + 'True transparent alpha background, no cast shadow outside the rock. An ancient forgotten miners\' doorway in a chunk of dark slate cave rock, seen exactly from the front, filling about 94 percent of the square: a massive round-topped stone arch, two thick closed door leaves of old teal bronze with big rivets, one round amber crystal set in the keystone. ';
Object.assign(ART_LIST, {   // #249 : porte enfouie, trois états ; les deux derniers partent de la première image pour garder la même porte
  'porte-1': { size: 420, prompt: DOOR + 'The door is half buried: big chunky fallen boulders and packed earth cover the lower two thirds, only the top of the arch and the dull unlit crystal are visible above the rubble.' },
  'porte-2': { size: 420, from: 'porte-1', prompt: 'Same doorway, same framing, same style and colours, transparent background. Most of the fallen boulders are gone: the two closed bronze door leaves are now visible down to the knee, only a few small rocks and a little earth remain at the very bottom, and the amber crystal in the keystone glows softly. No text, no person.' },
  'porte-3': { size: 420, from: 'porte-1', prompt: 'Same doorway, same framing, same style and colours, transparent background. All the rubble is gone and the two bronze door leaves stand wide open inward, showing a deep passage with a warm golden light coming from inside and a few stone steps; the amber crystal in the keystone shines brightly. No text, no person.' },
});
const TILE = 'For a cozy mobile mining game, stylized softly faceted low-poly illustration, chunky simple shapes that stay readable at 44 pixels, crisp facets, soft warm light from the upper left, centred. No text, no letters, no numbers, no symbols, no frame. An original design, not resembling any existing game. True transparent alpha background, no floor, no cast shadow. ';
Object.assign(ART_LIST, {   // #251 : Les Galeries oubliées. Les balises reprennent les cristaux de Résonance (endormi, éveillé).
  galeries: { size: 480, wide: true, prompt: STYLE + 'A cutaway view of forgotten mine galleries carved in dark slate rock: a winding glowing golden trail runs through connected square chambers, passing two brilliant amber crystals and a small wooden footbridge, from a dark timbered tunnel mouth on the left to a bright daylight exit on the right. A few big boulders close other passages. Calm and mysterious, full bleed scene.' },
  'galerie-mineur': { size: 160, prompt: TILE + 'ONE single tiny cheerful cartoon miner seen from the front, full body, big round yellow helmet with a bright lit headlamp, teal overalls, brown boots, a small backpack, very simple friendly face, chunky toy proportions. Filling about 90 percent of the frame.' },
  'galerie-roche': { size: 160, prompt: TILE + 'ONE single big chunky dark slate boulder made of three fused angular rocks, cold blue-grey, matte, heavy and impassable, no crystal, no plant. Filling about 90 percent of the frame.' },
  'galerie-entree': { size: 160, prompt: TILE + 'ONE single small mine tunnel mouth seen exactly from the front: thick brown timber frame of two posts and one beam, pitch dark inside, a small unlit lantern hanging from the beam. Filling about 90 percent of the frame.' },
  'galerie-sortie': { size: 160, prompt: TILE + 'ONE single small mine exit seen exactly from the front: a rounded arch of pale stone blocks, wide open, brilliant warm golden daylight and a bit of blue sky and green grass visible through it. Filling about 90 percent of the frame.' },
  'galerie-passerelle': { size: 160, prompt: TILE + 'ONE single short straight wooden rope footbridge in three-quarter view from slightly above, crossing a dark chasm between two small rock ledges: six thick light brown planks side by side with clear gaps, two rope handrails held by four chunky wooden posts. Filling about 90 percent of the frame.' },
});
const latest = id => fs.readdirSync(SRC).filter(f => f.startsWith(`${id}-2`)).sort().pop();

async function exportAll() {
  fs.mkdirSync(OUT, { recursive: true });
  const clear = { r: 0, g: 0, b: 0, alpha: 0 };
  for (const [id, a] of Object.entries(ART_LIST).filter(([x]) => ART_KIND(x) === KIND)) {
    const f = latest(id); if (!f) { console.warn(`source absente : ${id}`); continue; }
    const src = path.join(SRC, f), to = path.join(OUT, `${id}.webp`);
    if (a.wide) await sharp(src).resize(a.size, Math.round(a.size * 0.5), { fit: 'cover' }).webp({ quality: 82, effort: 6 }).toFile(to);
    else await sharp(await sharp(src).trim({ background: clear, threshold: 40 }).toBuffer()).resize(a.size, a.size, { fit: 'contain', background: clear }).webp({ quality: 86, alphaQuality: 95, effort: 6 }).toFile(to);
    console.log(`${id}.webp ← ${f} (${fs.statSync(to).size} o)`);
  }
}

async function main() {
  const id = process.argv[2];
  if (id === '--export') return exportAll();
  const a = ART_LIST[id]; if (!a) throw new Error(`visuel inconnu : ${id} (${Object.keys(ART_LIST).join(', ')})`);
  const cfg = oa.loadConfig(), lot = oa.readLedger(LOT), target = `filon:${id}`, tries = lot.filter(e => e.target === target).length;
  if (tries >= MAX_TRIES) throw new Error(`${target} : ${MAX_TRIES} essais déjà faits (politique #154)`);
  const budget = oa.checkBudget(cfg, 1, lot), reference = a.from ? path.join(os.tmpdir(), `dig-ref-${process.pid}.png`) : null;
  if (reference) await sharp(path.join(SRC, latest(a.from))).png().toFile(reference);
  let req; try { req = oa.buildRequest(cfg, { prompt: a.prompt, reference }); } finally { if (reference) fs.rmSync(reference, { force: true }); }
  if (a.wide && req.params.background) req.params.background = 'opaque';
  console.log(`[filon] ${id} : ${req.params.model}, ${req.params.quality}, essai ${tries + 1}/${MAX_TRIES} — lot ${budget.spent.toFixed(4)} USD`);
  if (process.argv.includes('--dry-run')) return;
  const t0 = Date.now(), base = { at: new Date().toISOString(), source: `${KIND}-${LOTS[KIND]}`, target, model: req.params.model, endpoint: a.from ? 'images/edits' : 'images/generations', params: { size: req.params.size, quality: req.params.quality, background: req.params.background } };
  const log = e => { oa.appendLedger(e, LOT); oa.appendLedger(e); };
  let out;
  try { out = await oa.callImages(cfg, req); }
  catch (err) { log({ ...base, ok: false, error: err.message.slice(0, 300), cost_usd: 0, cost_basis: 'échec', duration_ms: Date.now() - t0 }); throw err; }
  const cost = oa.costFromUsage(cfg, out.usage), file = `${id}-${base.at.replace(/[-:]/g, '').replace(/\..*/, '')}.webp`;
  fs.mkdirSync(SRC, { recursive: true });
  await sharp(out.png).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(path.join(SRC, file));
  const e = { ...base, ok: true, file, cost_usd: cost.cost_usd, cost_basis: cost.basis, duration_ms: Date.now() - t0, usage: out.usage };
  log(e);
  const prov = path.join(ART, 'provenance.json');
  let p = { ticket: LOTS[KIND], authorization: `ticket #${LOTS[KIND]} du propriétaire (29/12/2026) + politique #154`, calls: [] };
  try { p = JSON.parse(fs.readFileSync(prov, 'utf8')); } catch (_) { /* premier appel */ }
  p.calls.push({ ...e, prompt: a.prompt }); fs.writeFileSync(prov, JSON.stringify(p, null, 1) + '\n');
  console.log(`[filon] OK → ${file} — ${cost.cost_usd} USD — ${e.duration_ms} ms`);
}
if (require.main === module) main().catch(err => { console.error(err.message); process.exit(1); });
module.exports = { ART_LIST };
