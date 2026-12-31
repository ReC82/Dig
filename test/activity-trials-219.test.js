/**
 * #219 — essais rapides de la sacoche, du camp et des cultures : barèmes et moteurs du vrai jeu, cycle < 1 min, base entière inchangée,
 * échéances et refus serveur, double envoi, ouverture unique ; mêmes effets que les vraies fonctions (sacoche, niveau, pousse).
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-activity-219-'), 'unit.sqlite');

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const village   = require('../server/village');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');
const leather   = require('../server/leather');
const training  = require('../server/training');
const crops     = require('../server/crops');
const T         = require('../server/activityTrials');
const audit     = require('../scripts/beta-flags-audit');
const UI        = require('../public/js/activityTrials');
const PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const view = (k, u) => T.TRIALS[k].view(u), run = (k, a, u, requestId = rid()) => T.TRIALS[k].trial.run(a, u, { requestId });
const FLAGS = ['climate_trial', 'orchard_trial', 'compost_trial', 'well_trial', 'satchel_trial', 'camp_trial', 'crops_trial', 'farm_trial', 'hunt_trial', 'hidden_trial', 'adventure_trial', 'potion_trial', 'world_trial', 'parcels_trial', 'places_trial', 'seeds_trial'], KINDS = Object.keys(T.TRIALS);
let clock = Date.parse('2026-12-28T17:00:00Z'), lody, other, novice;

function newUser(name, full) {
  const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 1e6, coinsCents: 1e8, coinSub: 0, walletV: 2, gems: 5, relicFragments: 9, stats: {} }));
  if (!full) return id;
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(id);
  [[3, 3], [4, 3], [3, 4]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(id, x, y, i));
  for (const [t, x, y, w] of [['maison', 12, 12, 4], [leather.TYPE, 16, 12, 2], [training.TYPE, 18, 12, 2], ['puits', 16, 14, 1]]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h, built_at) VALUES ('real', ?, ?, ?, ?, ?, ?, '2026-01-01 00:00:00')").run(id, t, x, y, w, w);
  for (const [k, q] of [['bois', 9], ['roseau', 3], ['graine_ble', 2], ['seau_eau', 1]]) monuments.adjustStock('real', id, k, q, { kind: 'admin', ref: 'seed' });
  return id;
}
const digling = (u, species = 'mousselin') => { const id = crypto.randomUUID(); c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
  VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'commun', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 0)`).run(id, crypto.randomUUID(), species, u, u); return id; };
/** Empreinte de toute la base ; seules les lignes d'état de ces essais sont exclues. */
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    const where = name === 'preview_sandbox_state' ? ` WHERE feature_key NOT IN (${FLAGS.map(f => `'${f}'`)})` : '';
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${where}`).all())).digest('hex');
  }
  return out;
}
/** Attend la fin réelle de l'étape : refusée 1 ms avant, acceptée à l'échéance. */
function until(k, u, action) {
  const at = view(k, u).job.endsAt;
  clock = at - 1; if (action) err(() => run(k, action, u), 'wait');
  clock = at; if (action) run(k, action, u);
}
const CYCLE = {
  orchard(u) { run('orchard', 'prepare', u); until('orchard', u, 'plant'); run('orchard', 'water', u); clock = view('orchard', u).job.endsAt; for (let i = 0; i < 2; i++) until('orchard', u, 'harvest'); },
  climate(u) { run('climate', 'brew', u); until('climate', u, 'collect'); run('climate', 'depart', u); until('climate', u, 'claim'); run('climate', 'heal', u); run('climate', 'midnight', u); },
  compost(u) { run('compost', 'compost', u); until('compost', u, 'collect'); run('compost', 'sow', u); run('compost', 'fertilize', u); for (const field of [0, 1]) { const at = view('compost', u).fields[field].endsAt; clock = at - 1; err(() => T.TRIALS.compost.trial.run('harvest', u, { field, requestId: rid() }), 'wait'); clock = at; T.TRIALS.compost.trial.run('harvest', u, { field, requestId: rid() }); } },
  well(u) { for (let v = view('well', u); v.step !== 'done'; v = view('well', u)) { if (v.steps.up) { run('well', 'upgrade', u); until('well', u); } run('well', 'lower', u); clock = view('well', u).bucket.endsAt; run('well', 'raise', u); } },
  satchel(u) { run('satchel', 'craft', u); until('satchel', u, 'collect'); run('satchel', 'equip', u); run('satchel', 'depart', u); until('satchel', u, 'claim'); },
  camp(u) { run('camp', 'build', u); until('camp', u); run('camp', 'train', u); until('camp', u, 'collect'); run('camp', 'depart', u); until('camp', u, 'claim'); },
  crops(u) { run('crops', 'plant', u); run('crops', 'lower', u); until('crops', u, 'raise'); run('crops', 'water', u); until('crops', u, 'harvest'); },
  farm(u) { run('farm', 'build', u); run('farm', 'upgrade', u); until('farm', u); run('farm', 'plant', u); until('farm', u, 'harvest'); },
  hidden(u) { while (view('hidden', u).step === 'mine') run('hidden', 'search', u); run('hidden', 'incubate', u); until('hidden', u, 'hatch'); run('hidden', 'depart', u); until('hidden', u, 'claim'); },
  hunt(u) { run('hunt', 'incubate', u); until('hunt', u, 'hatch'); run('hunt', 'depart', u); until('hunt', u, 'claim'); },
  adventure(u) { run('adventure', 'explore', u); until('adventure', u, 'discover'); run('adventure', 'depart', u); until('adventure', u, 'claim'); run('adventure', 'craft', u); },
  world(u) { for (const a of ['depart', 'special', 'special', 'depart']) { run('world', a, u); until('world', u, 'claim'); } },
  parcels(u) { for (let v = view('parcels', u); v.step !== 'done'; v = view('parcels', u)) { if (v.steps.house && !v.house.work) run('parcels', 'house', u); if (!v.house.full && v.open.length) T.TRIALS.parcels.trial.run('prepare', u, { ...v.open[0], requestId: rid() }); else clock += 12_000; } },
  places(u) { for (const [who, place] of [[0, 'lisiere'], [1, 'lisiere'], [1, 'rives_lac']]) { T.TRIALS.places.trial.run('depart', u, { who, place, requestId: rid() }); until('places', u, 'claim'); } },
  seeds(u) { while (!view('seeds', u).given) { run('seeds', 'send', u); until('seeds', u, 'claim'); } },
  potion(u) { for (let i = 0; i < 3; i++) { run('potion', 'brew', u); until('potion', u, 'collect'); } },
};

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); leather.init(); training.init(); require('../server/orchard').init(); require('../server/climate').init(); require('../server/pharmacy').init(); require('../server/compost').init(); require('../server/alchemy').init(); require('../server/iconStudio').init(); creatures.init(); explore.init(); require('../server/adventures').init(); crops.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'creatures', 'leather', 'training', 'crops']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 219' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => ['diets170', 'progress224', 'hidden225'].includes(d.kind)));
  explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test 219' });
  const d = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data);
  d.forage.public.enabled = true; d.forage.public.openedAt = '2026-12-26T14:40:31.667Z'; c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  const r = explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205')); assert.ok(r.length === 1 && !r[0].error, 'expéditions de 30 min, comme en production');
  T._setNow(() => clock);
  lody = newUser('lody', true); other = newUser('standard', true); novice = newUser('novice', false);
});
test.after(() => T._setNow(null));

test('ouverture : fermé, puis TEST pour tous une seule fois ; OFF du panel respecté ; jamais réel ; invité refusé', () => {
  for (const k of KINDS) err(() => view(k, lody), 'preview_off');
  const open = u => require('../server/trialHub').view(u).open.filter(k => FLAGS.includes(k)).sort();
  assert.deepStrictEqual(open(lody), []);
  assert.deepStrictEqual(T.applyTrialOpenings().map(r => Object.values(r.done)[0]), KINDS.map(() => 'test')); assert.deepStrictEqual(T.applyTrialOpenings(), []);
  for (const u of [lody, other, novice]) assert.deepStrictEqual(open(u), [...FLAGS].sort());
  previews.updateSettings('camp_trial', { mode: 'off' });
  assert.deepStrictEqual(T.applyTrialOpenings(), []); assert.deepStrictEqual(open(other), FLAGS.filter(f => f !== 'camp_trial').sort()); err(() => run('camp', 'build', other), 'preview_off');
  previews.updateSettings('camp_trial', { mode: 'test', note: 'test 219' });
  for (const f of FLAGS) {
    err(() => previews.updateSettings(f, { mode: 'public', go: 'GO', note: 'essai' }), 'public_locked');
    assert.strictEqual(audit.inventory(c()).find(x => x.id === `preview:${f}`).status, 'EN LIGNE — TEST GRATUIT (tous)');
  }
  for (const k of KINDS) for (const guest of [0, null, undefined]) err(() => view(k, guest), 'preview_off');
});

test('cycles complets : moins d\'une minute chacun, stock d\'essai exact, base entière identique (lody, standard, sans village)', () => {
  const before = fingerprint();
  for (const u of [lody, other, novice]) for (const k of KINDS) {
    const at = clock; assert.strictEqual(view(k, u).step, k === 'hidden' ? 'mine' : 'start'); assert.strictEqual(view(k, u).mode, 'test');
    CYCLE[k](u); const v = view(k, u);
    assert.strictEqual(v.step, 'done', k); assert.ok(clock - at < (k === 'orchard' ? 90_000 : 60_000),   // #241 : deux récoltes, « 1 à 3 minutes » demandées
      `${k} : ${clock - at} ms`); assert.strictEqual(v.job, null);
    assert.deepStrictEqual([v.stock.coins, v.stock.gems, v.stock.fragments], [0, 0, 0], `${k} : dotation exacte`);
  }
  assert.deepStrictEqual(fingerprint(), before);
});

test('sacoche : vraie recette, même bonus et même tirage qu\'une vraie expédition', () => {
  run('satchel', 'reset', other); let v = view('satchel', other); const r = leather.settings().recipes.sacoche_recolte;
  assert.deepStrictEqual([v.steps.start.recipe.materials, v.steps.start.durationSec, v.steps.worn.durationSec], [r.materials, r.minutes * 60, 1800]);
  err(() => run('satchel', 'equip', other), 'stale'); err(() => run('satchel', 'depart', other), 'stale'); CYCLE.satchel(other); v = view('satchel', other);
  assert.deepStrictEqual(v.trip.bonus, { bois: r.qty }); assert.ok(v.trip.loot.bois >= 2 + r.qty);
  assert.deepStrictEqual([leather.sourceOf('sacoche_recolte', 0)[0].items, leather.sourceOf('sacoche_recolte', 0)[0].qty], [['bois'], r.qty]);
  // Même graine : l'essai et le vrai départ tirent exactement le même butin, au premier lieu ouvert
  const cu = digling(other), rand = () => 0, zone = explore.trialTrip('mousselin', [], rand).zone.id;
  explore.depart(other, { creatureUuid: cu, zoneId: zone, requestId: rid() }, { rand });
  const real = JSON.parse(c().prepare('SELECT loot FROM creature_explorations WHERE creature_uuid = ?').get(cu).loot);
  assert.deepStrictEqual(explore.trialTrip('mousselin', [], rand).loot, real);
  assert.deepStrictEqual(explore.trialTrip('mousselin', leather.sourceOf('sacoche_recolte', 0), rand).loot, { ...real, bois: real.bois + r.qty });
});

test('camp : coûts et séance du panel, niveau atteint par le vrai calcul, bois du niveau au retour', () => {
  run('camp', 'reset', other); let v = view('camp', other); const s = training.settings();
  assert.deepStrictEqual(v.steps.start.recipe, village.catalog().find(x => x.id === training.TYPE).recipe); assert.deepStrictEqual([v.steps.built.recipe.coins, v.steps.built.durationSec], [s.programs.court.coins, 3600]);
  assert.deepStrictEqual([v.digling.progress.level, v.digling.progress.xp, v.digling.progress.bonus], [3, 80, {}]);
  err(() => run('camp', 'train', other), 'stale'); CYCLE.camp(other); v = view('camp', other);
  assert.deepStrictEqual(v.up, { xp: 10, from: 3, level: 4 }); assert.deepStrictEqual([v.digling.progress.level, v.digling.progress.xp, v.trip.xp], [4, 95, 5]);
  assert.deepStrictEqual(v.trip.bonus, { bois: 1 }); assert.deepStrictEqual(training.sourceOf({ level: 4, xp: 90 })[0].flat, v.trip.bonus);
  // Réglage du panel : l'essai suit
  training.updateSettings({ harvest: { everyLevels: 1 }, programs: { court: { coins: 777, minutes: 1440 } } }); run('camp', 'reset', novice); v = view('camp', novice);
  assert.deepStrictEqual([v.stock.coins, v.digling.progress.level, v.steps.built.trialMs], [5777, 1, 30_000]); CYCLE.camp(novice); assert.strictEqual(view('camp', novice).up.level, 2);
});

test('cultures : une graine, un seau, pousse à l\'arrêt sans eau, récolte unique dans la fourchette ; trois seaux si le panel les demande', () => {
  run('crops', 'reset', other); err(() => run('crops', 'lower', other), 'stale'); err(() => run('crops', 'harvest', other), 'stale');
  run('crops', 'plant', other); clock += 600_000; assert.deepStrictEqual([view('crops', other).step, view('crops', other).stage], ['well', 'sown'], 'sans eau, rien ne pousse');
  err(() => run('crops', 'water', other), 'missing'); err(() => run('crops', 'raise', other), 'stale'); err(() => run('crops', 'plant', other), 'stale');
  run('crops', 'lower', other); assert.strictEqual(view('crops', other).step, 'fill'); err(() => run('crops', 'lower', other), 'stale'); until('crops', other, 'raise');
  assert.deepStrictEqual([view('crops', other).step, view('crops', other).stock.materials.seau_eau], ['water', 1]); run('crops', 'water', other); assert.strictEqual(view('crops', other).stock.materials.seau_eau, 0);
  const w = view('crops', other); assert.deepStrictEqual([w.step, w.job.endsAt - clock, w.steps.water.durationSec], ['grow', 20_000, 4 * 3600]); until('crops', other, 'harvest');
  const v = view('crops', other); assert.ok(v.qty >= 3 && v.qty <= 5); assert.strictEqual(v.stock.materials.ble, v.qty); err(() => run('crops', 'harvest', other), 'stale');
  // #227 : graine retrouvée à coup sûr dans l'essai, chance réelle affichée, et le cycle recommence
  assert.deepStrictEqual([v.seedQty, v.stock.materials.graine_ble, v.chancePct], [1, 1, 60]); run('crops', 'plant', other);
  const again = view('crops', other); assert.deepStrictEqual([again.step, again.stock.materials.graine_ble, again.qty], ['well', 0, 0]);
  // #235 : le champ reste après la récolte ; vide seulement, il redevient un terrain libre où l'on peut replanter
  assert.deepStrictEqual([v.field, again.field], [true, true]); err(() => run('crops', 'clear', other), 'stale'); run('crops', 'reset', other); err(() => run('crops', 'clear', other), 'stale');
  CYCLE.crops(other); run('crops', 'clear', other); const bare = view('crops', other); assert.deepStrictEqual([bare.step, bare.field, bare.stock.materials.graine_ble], ['start', false, 1]); run('crops', 'plant', other); assert.strictEqual(view('crops', other).field, true);
  crops.updateSettings({ plants: { ble: { water: 3 } } }); run('crops', 'reset', novice); run('crops', 'plant', novice);
  for (let i = 0; i < 3; i++) { run('crops', 'lower', novice); until('crops', novice, 'raise'); run('crops', 'water', novice); clock = view('crops', novice).job.endsAt; }
  assert.strictEqual(view('crops', novice).step, 'ripe');
});

test('aventure (#188) : durées et recette du vrai jeu, ordre imposé, lieu tu avant la découverte', () => {
  const adv = require('../server/adventures').settings(), al = require('../server/alchemy').settings().recipes.catalyst_1;
  run('adventure', 'reset', other); let v = view('adventure', other);
  assert.deepStrictEqual([v.steps.start.durationSec, v.steps.start.trialMs, v.steps.found.durationSec, v.steps.back.recipe.materials, v.minutes], [adv.adventureMinutes * 60, 10_000, 1800, al.natural.materials, al.minutes]);
  assert.strictEqual(v.place, null); for (const a of ['discover', 'depart', 'claim', 'craft']) err(() => run('adventure', a, other), 'stale');
  run('adventure', 'explore', other); assert.ok(!/verger/.test(JSON.stringify(view('adventure', other))), 'destination tue'); err(() => run('adventure', 'explore', other), 'busy');
  until('adventure', other, 'discover'); v = view('adventure', other); assert.deepStrictEqual([v.step, v.place.names.fr], ['found', 'Verger oublié']); err(() => run('adventure', 'craft', other), 'stale');
  run('adventure', 'depart', other); until('adventure', other, 'claim'); assert.ok(view('adventure', other).trip.loot.bois >= 2);
  run('adventure', 'craft', other); err(() => run('adventure', 'craft', other), 'stale'); assert.strictEqual(view('adventure', other).step, 'done');
});

test('carnivore de Glace (#224) : durée et charbon de la fiche, vrai lieu et vrai régime, sorties répétées, Digling gardé secret', () => {
  run('hunt', 'reset', other); let v = view('hunt', other);
  assert.deepStrictEqual([v.steps.start.durationSec, v.steps.start.trialMs, v.steps.start.recipe.materials, v.steps.hatched.durationSec], [3 * 3600, 15_000, { charbon: 3 }, 1800]);
  assert.deepStrictEqual([v.prey, v.diet.id, v.diet.detail], [['insectes', 'soie', 'viande', 'cuir', 'croc', 'corne'], 'carnivore', null]);
  err(() => run('hunt', 'hatch', other), 'stale'); err(() => run('hunt', 'depart', other), 'stale'); CYCLE.hunt(other); err(() => run('hunt', 'incubate', other), 'stale');
  for (let i = 1; i < 80; i++) { run('hunt', 'depart', other); until('hunt', other, 'claim'); }
  v = view('hunt', other); assert.strictEqual(v.trips, 80); assert.ok(v.bag.viande && v.bag.cuir && v.bag.bois >= 160, JSON.stringify(v.bag));
  assert.ok(!/sleeto/i.test(JSON.stringify(v)), 'ni nom ni identifiant'); assert.ok(!JSON.stringify(v).includes(creatures.speciesView('sleeto').image), 'silhouette seulement');
  // Même tirage que le vrai moteur, au même lieu
  const zero = () => 0; assert.deepStrictEqual(explore.trialTrip('sleeto', [], zero, 'lisiere').zone.id, 'lisiere');
});

test('œuf caché (#225) : vraie chance et vraie garantie, œuf au plus tard au bloc 200, puis 12 h et 12 charbons de la fiche, viande et cuir', () => {
  const tier = creatures.settings().hidden['peu-commun'];
  for (let i = 0; i < 40; i++) {
    run('hidden', 'reset', other); let v = view('hidden', other), taps = 0;
    assert.deepStrictEqual([v.step, v.blocks, v.guarantee, v.chancePct], ['mine', 0, tier.guaranteeBlocks, tier.chancePerMillion / 10_000]);
    for (const a of ['incubate', 'hatch', 'depart']) err(() => run('hidden', a, other), 'stale');
    while (view('hidden', other).step === 'mine') { run('hidden', 'search', other); taps++; }
    v = view('hidden', other); assert.ok(taps <= 4 && v.blocks <= 200 && v.blocks > (taps - 1) * 50, `${taps} / ${v.blocks}`); err(() => run('hidden', 'search', other), 'stale');
    assert.deepStrictEqual([v.steps.start.durationSec, v.steps.start.recipe.materials, v.prey], [12 * 3600, { charbon: 12 }, ['insectes', 'soie', 'viande', 'cuir', 'croc', 'corne']]);
    assert.ok(!/delvo/i.test(JSON.stringify(v)), 'Digling secret');
  }
});

test('vrais travaux en cours : ni avancés, ni conclus, ni dupliqués par les essais', () => {
  leather.start(lody, { item: 'sacoche_recolte', requestId: rid() }); training.start(lody, { creatureUuid: digling(lody), program: 'long', requestId: rid() });
  crops.plant(lody, { px: 3, py: 4, plant: 'ble', requestId: rid() });
  const before = fingerprint(); for (const k of KINDS) { run(k, 'reset', lody); }
  CYCLE.satchel(lody); CYCLE.camp(lody); assert.deepStrictEqual(fingerprint(), before);
});

test('double envoi : un seul effet ; le butin tiré n\'est pas dévoilé avant le retour ; un vieux renvoi ne rejoue rien', () => {
  run('satchel', 'reset', other); const k = rid(); run('satchel', 'craft', other, k); const job = view('satchel', other).job;
  assert.strictEqual(run('satchel', 'craft', other, k).duplicate, true); assert.deepStrictEqual(view('satchel', other).job, job); err(() => run('satchel', 'collect', other, k), 'request_reused');
  until('satchel', other, 'collect'); run('satchel', 'equip', other); run('satchel', 'depart', other); assert.deepStrictEqual(Object.keys(view('satchel', other).job), ['kind', 'startedAt', 'endsAt']);
  run('satchel', 'reset', other); assert.strictEqual(run('satchel', 'craft', other, k).duplicate, true); assert.strictEqual(view('satchel', other).step, 'start');
});

test('écran : quatre langues complètes, images présentes, module chargé (accès : test/trial-hub-269.test.js)', () => {
  const X = UI._test.TXT, keys = Object.keys(X.fr).sort(), marks = s => (s.match(/\{\w+\}/g) || []).sort();
  for (const l of ['en', 'nl', 'es']) { assert.deepStrictEqual(Object.keys(X[l]).sort(), keys, l); for (const k of keys) assert.deepStrictEqual(marks(X[l][k]), marks(X.fr[k]), `${l}.${k}`); }
  for (const k of KINDS) for (const [id, it] of Object.entries(view(k, other).items)) { assert.ok(fs.existsSync(path.join(PUB, it.image)), `${id} : ${it.image}`); for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(it.names[l], `${id}.${l}`); }
  assert.match(fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'), /js\/quickTrial\.js[^]*js\/activityTrials\.js/);
});

test('destinations (#253) : chances du vrai lieu pour deux régimes, même graine pour les deux, choix inconnu refusé, retours gardés pour comparer', () => {
  run('places', 'reset', other); const V = () => view('places', other), cfg = require('../server/creatureForage').publicCfg(explore.settings().forage), F = require('../server/creatureForage');
  const v = V(); assert.deepStrictEqual(v.places.map(p => p.id), ['lisiere', 'rives_lac']); assert.strictEqual(v.who[1].names, null, 'jamais éclos : ni nom ni identifiant'); assert.ok(!/sleeto/i.test(JSON.stringify(v)));
  ['mousselin', 'sleeto'].forEach((sp, i) => v.places.forEach(p => { const x = F.preview(cfg, p.id, F.dietKey(creatures.speciesDiet(sp))); assert.deepStrictEqual(p.loot[i].map(e => [e.item, e.pct]), [...x.items, ...x.seeds].map(e => [e.item, e.pct])); }));
  const seeds = l => l.filter(e => e.item.startsWith('graine_')); for (const p of v.places) assert.deepStrictEqual(seeds(p.loot[0]), seeds(p.loot[1]));
  for (const b of [{ who: 2, place: 'lisiere' }, { who: 0, place: 'verger_oublie' }, {}]) err(() => T.TRIALS.places.trial.run('depart', other, { ...b, requestId: rid() }), 'bad_zone');
  CYCLE.places(other); assert.deepStrictEqual(V().trips.map(t => [t.who, t.place]), [[1, 'rives_lac'], [1, 'lisiere'], [0, 'lisiere']]); for (const t of V().trips) assert.ok(t.loot.bois >= 2);
});

test('règle permanente inscrite : CLAUDE.md, critère U17, mode d\'emploi avec chaque essai', () => {
  const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8'), ops = read('docs', 'OPERATIONS.md');
  assert.match(read('CLAUDE.md'), /## Recette dans le vrai jeu d'abord, essais rapides facultatifs/); assert.match(read('docs', 'UX-MOBILE.md'), /\| U17 \|/);
  for (const f of FLAGS) assert.ok(ops.includes(`\`${f}\``), f);
});

test('ferme (#227) : coûts et durées du vrai barème, chance 60 → 65 → 70 %, graine assurée puis replantée, rien avant l\'échéance', () => {
  run('farm', 'reset', other); const V = () => view('farm', other), L = village.levels('ferme'), site = village.catalog().find(x => x.id === 'ferme').recipe, ble = crops.settings().plants.ble;
  assert.deepStrictEqual([V().steps.start.recipe.coins, V().steps.built.recipe.coins, V().steps.built.durationSec, V().steps.up.durationSec], [site.coins, L[1].recipe.coins, L[1].durationSec, ble.minutes * 60]);
  assert.deepStrictEqual([V().chancePct, V().basePct], [60, 60]); for (const a of ['upgrade', 'plant', 'harvest']) assert.throws(() => run('farm', a, other), e => e.code === 'stale' || e.code === 'wait', a);
  run('farm', 'build', other); assert.deepStrictEqual([V().step, V().chancePct], ['built', 65]); err(() => run('farm', 'build', other), 'stale');
  run('farm', 'upgrade', other); clock = V().job.endsAt - 1; assert.deepStrictEqual([V().step, V().chancePct], ['works', 65]); clock += 1; assert.deepStrictEqual([V().step, V().chancePct], ['up', 70]);
  run('farm', 'plant', other); until('farm', other, 'harvest'); assert.deepStrictEqual([V().step, V().frozenPct, V().seedQty, V().stock.materials.graine_ble], ['done', 70, 1, 1]);
  run('farm', 'plant', other); assert.strictEqual(V().step, 'grow'); run('farm', 'reset', other);
});

test('Digling événementiel (#229) : vraies durées et vrai barème d\'XP, niveau dès la première sortie, troisième sortie spéciale refusée, ordinaire toujours possible, espèce tue tant qu\'elle n\'est pas éclose', () => {
  run('world', 'reset', other); const V = () => view('world', other), go = a => { run('world', a, other); until('world', other, 'claim'); }, x = training.settings().xp, start = V();
  assert.deepStrictEqual([start.steps.start.durationSec, start.steps.special.durationSec, start.used, start.max, start.digling.progress.level], [1800, 900, 0, 2, 1]);
  assert.ok(!/niviko|givrelutin/i.test(JSON.stringify(start)), 'ni nom ni identifiant'); err(() => run('world', 'claim', other), 'stale');
  go('depart'); assert.deepStrictEqual([V().trip.xp, V().trip.level, V().digling.progress.level], [x.expedition, 2, 2]); assert.ok(V().trip.loot.bois >= 2);
  run('world', 'special', other); err(() => run('world', 'depart', other), 'busy'); until('world', other, 'claim'); assert.deepStrictEqual([V().trip.loot.glace_antique, V().trip.xp, V().used], [1, x.event, 1]);
  go('special'); assert.deepStrictEqual([V().trip.loot.eclat_etoile_noel, V().used, V().step], [1, 2, 'start']); err(() => run('world', 'special', other), 'daily_limit');
  go('depart'); assert.strictEqual(V().step, 'done'); assert.ok(V().trip.xp > 0); go('depart');
  digling(other, 'givrelutin'); assert.strictEqual(V().digling.names.fr, 'Niviko');
});

test('extensions simultanées (#233) : maison 1 → 3, autant de chantiers que son niveau ; vrais rangs, prix et durées ; N+1e, même parcelle et non voisine refusées', () => {
  village.updateSettings({ maxParcels: 13, parcelRanks: require('../server/villageParcels').RANKS_199 });   // barème en ligne
  run('parcels', 'reset', other); const V = () => view('parcels', other), st = village.settings(), prep = (px, py, requestId = rid()) => T.TRIALS.parcels.trial.run('prepare', other, { px, py, requestId }), first = () => { const { px, py } = V().open[0]; return prep(px, py); };
  const rank = n => ({ ...village.nextParcelRecipe(st, n), materials: st.parcelRanks[n - 1].materials }), up = village.levels('maison').find(l => l.level === 2), v0 = V(), slots = () => { const h = V().house; return [h.level, V().works.length, h.slots, h.full]; };
  assert.deepStrictEqual([v0.parcels.length, v0.more, v0.max, v0.steps.start.recipe, slots()], [3, 0, 6, rank(3), [1, 0, 1, false]]); assert.deepStrictEqual(v0.steps.house.recipe.coins, up?.recipe.coins ?? 0);
  assert.strictEqual(v0.items.lingot_fer.names.nl.length > 0 && fs.existsSync(path.join(PUB, v0.items.lingot_fer.image)), true);
  err(() => prep(v0.home.px + 3, v0.home.py), 'not_adjacent');
  const k = rid(), p = v0.open[0]; prep(p.px, p.py, k); assert.strictEqual(prep(p.px, p.py, k).duplicate, true); err(() => prep(p.px, p.py), 'parcel_busy');
  const w1 = V().works[0], kept = V().stock; assert.deepStrictEqual(slots(), [1, 1, 1, true]); err(first, 'parcel_works_full'); assert.deepStrictEqual(V().stock, kept);
  run('parcels', 'house', other); err(() => run('parcels', 'house', other), 'busy'); err(first, 'parcel_works_full');
  clock = w1.endsAt - 1; assert.strictEqual(V().parcels.length, 3); clock += 1; assert.deepStrictEqual([V().parcels.length, V().works.length], [4, 0]);
  clock += 12_000; assert.deepStrictEqual(slots(), [2, 0, 2, false]); assert.deepStrictEqual(V().steps.start.recipe, rank(4));
  first(); first(); err(first, 'parcel_works_full'); const last = V().works[1]; run('parcels', 'house', other);
  clock = V().house.work.endsAt - 1; assert.strictEqual(V().house.level, 2); clock += 1; assert.strictEqual(V().house.level, 3); assert.ok(V().works.some(w => w.index === last.index));
  while (V().works.length < 3) first(); err(first, 'parcel_works_full'); assert.strictEqual(V().steps.house, undefined); err(() => run('parcels', 'house', other), 'max_level');
  clock += 60_000; while (V().step !== 'done') { first(); clock += 60_000; } assert.deepStrictEqual([V().more, V().stock.coins, V().stock.fragments, Object.values(V().stock.materials).filter(q => q > 0)], [6, 0, 0, []]);
});

test('extensions simultanées (#233) : un essai commencé avant la règle repart du début, sans erreur', () => {
  const old = previews.getState('parcels_trial', other); delete old.houseLevel; previews.setState('parcels_trial', other, { ...old, parcelWorks: [] });
  const v = view('parcels', other); assert.deepStrictEqual([v.house.level, v.parcels.length, v.step], [1, 3, 'start']);
});

test('puits évolutif (#236) : vraie table, 1 à 5 seaux, cycle figé au lancement même si les travaux finissent avant, une seule récolte', () => {
  const V = () => view('well', other), rows = village.levels('puits'); run('well', 'reset', other);
  assert.deepStrictEqual([V().level, V().max, V().qty, V().next, V().steps.start.durationSec, V().steps.up.recipe, V().steps.up.durationSec], [1, 5, 1, 2, 1800, rows[1].recipe, 1800]);
  err(() => run('well', 'raise', other), 'stale'); run('well', 'upgrade', other); err(() => run('well', 'upgrade', other), 'busy'); run('well', 'lower', other); err(() => run('well', 'lower', other), 'stale');
  clock = V().bucket.endsAt - 1; err(() => run('well', 'raise', other), 'wait'); clock += 1; assert.deepStrictEqual([V().level, V().bucket.qty], [2, 1]);
  run('well', 'raise', other); err(() => run('well', 'raise', other), 'stale'); assert.deepStrictEqual([V().got, V().water, V().qty], [1, 1, 2]);
  CYCLE.well(other); assert.deepStrictEqual([V().level, V().got, V().stock.coins, V().steps.up], [5, 5, 0, undefined]); err(() => run('well', 'upgrade', other), 'stale');
});

test('verger (#241) : vrai coût, une graine prêtée, même plante récoltée deux fois, échéances serveur, plante conservée', () => {
  const orchard = require('../server/orchard'), V = () => view('orchard', other), s = orchard.settings();
  run('orchard', 'reset', other); assert.deepStrictEqual(V().steps.start.recipe.materials, s.recipe.materials); assert.strictEqual(V().step, 'start');
  for (const a of ['plant', 'water', 'harvest']) err(() => run('orchard', a, other), 'stale');
  run('orchard', 'prepare', other); err(() => run('orchard', 'prepare', other), 'stale'); assert.strictEqual(V().step, 'prep'); until('orchard', other, 'plant');
  assert.strictEqual(V().step, 'water'); run('orchard', 'water', other); err(() => run('orchard', 'water', other), 'stale'); assert.strictEqual(V().step, 'grow'); err(() => run('orchard', 'harvest', other), 'wait');
  clock = V().job.endsAt; assert.strictEqual(V().step, 'fruiting'); until('orchard', other, 'harvest'); assert.deepStrictEqual([V().step, V().cycles, V().stage], ['fruiting', 1, 'adult']);
  until('orchard', other, 'harvest'); assert.deepStrictEqual([V().step, V().cycles, V().stock.materials[V().fruit]], ['done', 2, V().got]); err(() => run('orchard', 'harvest', other), 'stale');
});
test('climats (#279) : vraie recette, vrai risque affiché, maladie imposée au seul type fragile, remède ou guérison à l\'échéance, puis jour suivant', () => {
  const climate = require('../server/climate'), pharmacy = require('../server/pharmacy'), V = () => view('climate', other), s = climate.settings();
  run('climate', 'reset', other); let v = V(); const r = pharmacy.settings().recipes[v.remedy.id];
  assert.deepStrictEqual([v.steps.start.recipe.materials, v.steps.start.durationSec, v.healMs], [r.materials, r.minutes * 60, s.healMinutes * 60_000]);
  assert.deepStrictEqual([v.pair[0].pct, v.pair[1].pct], [climate.chanceBp(v.pair[0].resist) / 100, 0]); assert.strictEqual(v.pair[0].type, v.climate.type.id);
  err(() => run('climate', 'depart', other), 'stale'); err(() => run('climate', 'heal', other), 'stale');
  run('climate', 'brew', other); until('climate', other, 'collect'); run('climate', 'depart', other); until('climate', other, 'claim'); v = V();
  assert.deepStrictEqual([v.step, v.stock.materials[v.remedy.id]], ['sick', 1]); err(() => run('climate', 'midnight', other), 'stale');
  clock = v.sick.endsAt - 1; assert.strictEqual(V().step, 'sick'); clock++; assert.deepStrictEqual([V().step, V().healed], ['healed', 'self']); err(() => run('climate', 'heal', other), 'stale');
  assert.strictEqual(V().stock.materials[v.remedy.id], 1, 'guérison seule : remède gardé'); run('climate', 'midnight', other); assert.notStrictEqual(V().climate.id, v.climate.id);
});
test('composteur (#239) : vraie recette, deux champs identiques, 20 % du temps restant en moins à chaque engrais (80, 64, 51,2 %), trois au plus, sans engrais rien ne change', () => {
  const compost = require('../server/compost'), V = () => view('compost', other), s = compost.settings(), r = s.recipes.herbes, harvest = field => T.TRIALS.compost.trial.run('harvest', other, { field, requestId: rid() });
  run('compost', 'reset', other); assert.deepStrictEqual([V().steps.start.recipe.materials, V().steps.start.durationSec, V().pct], [r.materials, r.minutes * 60, s.boostPct]);
  err(() => run('compost', 'fertilize', other), 'stale'); err(() => run('compost', 'sow', other), 'stale'); run('compost', 'compost', other); err(() => run('compost', 'compost', other), 'busy'); until('compost', other, 'collect'); err(() => run('compost', 'collect', other), 'stale');
  run('compost', 'sow', other); assert.strictEqual(V().step, 'apply'); clock += 5000; const [a, b] = V().fields; assert.strictEqual(a.leftMs, b.leftMs);
  run('compost', 'fertilize', other); const w = V().fields; assert.deepStrictEqual([w[0].leftMs, w[1].leftMs, V().step], [Math.ceil(a.leftMs * (100 - s.boostPct) / 100), b.leftMs, 'apply']);
  for (const k of [2, 3]) { run('compost', 'fertilize', other); const x = V().fields; assert.ok(Math.abs(x[0].leftMs - a.leftMs * ((100 - s.boostPct) / 100) ** k) <= 2); assert.deepStrictEqual([x[1].leftMs, x[0].boostCount], [b.leftMs, k]); }
  assert.strictEqual(V().step, 'grow'); w[0] = V().fields[0]; err(() => run('compost', 'fertilize', other), 'stale');
  clock = w[0].endsAt; harvest(0); err(() => harvest(0), 'stale'); err(() => harvest(1), 'wait'); clock = w[1].endsAt; harvest(1); assert.strictEqual(V().step, 'done'); assert.strictEqual(V().fields[0].got, V().fields[1].got);
  run('compost', 'reset', other); run('compost', 'compost', other); until('compost', other, 'collect'); run('compost', 'sow', other); clock += 60_000; harvest(0); harvest(1); assert.deepStrictEqual([V().step, V().fields[0].boostPct], ['done', 0]);
});
