/**
 * #184 — Grottes sauvages : combat sans hasard et gagnable par toutes les espèces, accès, une victoire par jour de Bruxelles, étapes acquises,
 * échec, abandon, tour unique, créature unique (expédition ou combat), œuf garanti réclamé une fois, incubation et éclosion, espèce sans autre
 * source, réglages, remise à zéro, verrou public, langues et visuels.
 * Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-caves-184-'), 'unit.sqlite');

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');
const caves     = require('../server/wildCave');
const Combat    = require('../server/wildCaveCombat');
const D         = require('../server/wildCaveData');
const Sim       = require('../tools/balance/wild-cave-184-sim');
const PUB = path.join(__dirname, '..', 'public');
const DAY = 24 * 3_600_000, STAGES = D.CAVES[0].stages.map(s => s.id);
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.now(), lody, other, opal, wild;

function hatched(uid, { test: isTest = true, speciesId = 'opalisse', stats = { hp: 98, atk: 9, def: 16, shield: 14, speed: 8 } } = {}) {
  const egg = crypto.randomUUID(), uuid = crypto.randomUUID(), n = c().prepare('SELECT COUNT(*) n FROM creature_eggs').get().n + 1;
  c().prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', ?, 'recette', ?, ?, 'admin', ?, ?, 'hatched', ?, ?)").run(egg, isTest ? 1 : 0, speciesId, n, uid, uid, uuid, isTest ? 1 : 0);
  c().prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test) VALUES (?, 'real', ?, ?, 'recette', ?, ?, ?, ?, 'f', 'rare', 'normal', ?, '{\"active\":[\"boule_opale\"],\"passive\":[]}', 100, 100, ?)")
    .run(uuid, isTest ? 1 : 0, egg, speciesId, n, uid, uid, JSON.stringify(stats), isTest ? 1 : 0);
  return uuid;
}
const newUser = name => Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid);
const cave = uid => caves.playerView(uid).caves[0];
const rest = u => c().prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE uuid = ?').run(u);
const stamina = u => c().prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(u).stamina;
const start = (uid, stageId, creatureUuid = opal, requestId = rid()) => caves.start(uid, { caveId: 'calcaire', stageId, creatureUuid, requestId });
/** Joue jusqu'au bout avec une façon de jouer du simulateur. */
function fight(uid, stageId, how = 'lire', who = opal) {
  start(uid, stageId, who);
  for (;;) {
    const b = caves.playerView(uid).battle, st = { turn: b.turn, cooldown: b.cooldown };
    const foe = { pattern: caves.settings().stages.calcaire[stageId].pattern };
    const r = caves.turn(uid, { battleUuid: b.uuid, turn: b.turn, action: how === 'garde' ? 'guard' : Sim.POLICIES[how](st, null, foe) });
    if (r.outcome) return r.outcome;
  }
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); require('../server/village').init(); creatures.init(); explore.init(); caves.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  caves._setNow(() => clock);
  // Midi à Bruxelles : loin de minuit, quelle que soit l'heure du test
  clock = explore.brusselsDay(Date.now()).startMs + 12 * 3_600_000;
  lody = newUser('lody'); other = newUser('voisin'); opal = hatched(lody); wild = hatched(lody, { test: false, speciesId: 'mousselin' }); hatched(other);
});
test.after(() => caves._setNow(null));

test('combat : sans hasard, forces figées, toutes les espèces peuvent gagner chaque étape, marteler ne suffit pas aux communes', () => {
  const me = { hp: 98, atk: 9, def: 16, shield: 14, speed: 8 }, foe = D.CAVES[0].stages[0], s0 = Combat.begin(me, foe);
  assert.deepStrictEqual(Combat.play(s0, 'attack', me, foe), Combat.play(s0, 'attack', me, foe));
  assert.deepStrictEqual(s0, Combat.begin(me, foe), 'état d\'entrée intact');
  const f = Combat.forecast(s0, me, foe), r = Combat.play(s0, 'attack', me, foe);
  assert.strictEqual(r.events.find(e => e.who === 'me').damage, f.attack, 'le dégât annoncé est le dégât infligé');
  const sm = { ...s0, turn: foe.pattern.indexOf('smash') + 1 };
  assert.ok(Combat.forecast(sm, me, foe).guarded * 3 < Combat.forecast(sm, me, foe).incoming, 'se protéger change vraiment le coup puissant');
  assert.throws(() => Combat.play(s0, 'skill', me, foe), /recharge/);
  let g = s0; while (!g.outcome) g = Combat.play(g, 'guard', me, foe).state;
  assert.strictEqual(g.outcome, 'lost', 'se protéger sans fin ne gagne jamais');
  const rows = Sim.table(creatures.DEFAULT_SPECIES.filter(s => s.id !== 'ambrelin'));
  for (const x of rows) for (const s of x.stages) assert.ok(s.best >= 0, `${x.id} ×${x.k} ${s.id} gagnable`);
  for (const x of rows.filter(y => y.k === 1)) assert.ok(x.stages.every(s => s.lire.won), `${x.id} : lire les annonces suffit`);
  assert.ok(!rows.find(y => y.id === 'mousselin' && y.k === 1).stages.at(-1).marteler.won);
});

test('fermé par défaut ; recette par décision unique ; ouverture publique verrouillée', () => {
  err(() => caves.playerView(lody), 'preview_off'); assert.strictEqual(caves.summary(lody), null); err(() => start(lody, 'entree'), 'preview_off');
  assert.strictEqual(creatures.playerView(lody).caves, null);
  assert.strictEqual(caves.applyOwnerDecisions().length, 1);
  assert.deepStrictEqual([previews.settings('wild_caves').mode, previews.settings('wild_caves').privateIds], ['private', [lody]]);
  previews.updateSettings('wild_caves', { mode: 'off' }); assert.strictEqual(caves.applyOwnerDecisions().length, 0);
  assert.strictEqual(previews.settings('wild_caves').mode, 'off', 'OFF du panel respecté');
  previews.updateSettings('wild_caves', { mode: 'private' });
  err(() => caves.playerView(other), 'preview_off');
  err(() => previews.updateSettings('wild_caves', { mode: 'public', go: 'GO', note: 'essai' }), 'public_locked');
});

test('entrée : créature de recette reposée seulement, étapes dans l\'ordre, une seule dépense par demande', () => {
  assert.deepStrictEqual(caves.playerView(lody).fighters.map(f => f.uuid), [opal], 'la vraie créature n\'est pas proposée');
  err(() => start(lody, 'entree', wild), 'not_found'); err(() => start(lody, 'galerie'), 'stage_locked'); err(() => start(lody, 'nulle'), 'bad_stage'); err(() => start(lody, 'entree', opal, 'x'), 'bad_request_id');
  c().prepare('UPDATE creatures SET stamina = 14, stamina_ms = ? WHERE uuid = ?').run(clock, opal);
  err(() => start(lody, 'entree'), 'tired'); assert.strictEqual(stamina(opal), 14); rest(opal);
  const key = rid(), a = start(lody, 'entree', opal, key), b = start(lody, 'entree', opal, key);
  assert.deepStrictEqual([b.duplicate, b.battle, stamina(opal)], [true, a.battle, 85]);
  err(() => start(lody, 'entree'), 'battle_active');
});

test('tour : joué une fois (double clic, second appareil), compétence en recharge, refus sans effet', () => {
  const b = caves.playerView(lody).battle, body = { battleUuid: b.uuid, turn: b.turn, action: 'attack' };
  err(() => caves.turn(lody, { ...body, action: 'skill' }), 'cooldown'); err(() => caves.turn(lody, { ...body, action: 'tricher' }), 'bad_action');
  caves.turn(lody, body); const after = caves.playerView(lody).battle;
  err(() => caves.turn(lody, body), 'stale_turn');
  assert.deepStrictEqual(caves.playerView(lody).battle, after); assert.strictEqual(after.turn, 2);
  err(() => caves.turn(other, body), 'preview_off');
  // Forces figées : un réglage en cours de combat ne change rien à celui-ci
  caves.updateSettings({ stages: { calcaire: { entree: { hp: 999 } } } }); assert.strictEqual(caves.playerView(lody).battle.foe.hp, 52); caves.updateSettings({ stages: { calcaire: { entree: { hp: 52 } } } });
});

test('combat ou expédition, jamais les deux', () => {
  explore.updateSettings({ test: { enabled: true }, go: 'GO', note: 'test 184' });
  const go = () => explore.depart(lody, { creatureUuid: opal, zoneId: 'lisiere', requestId: rid() });
  err(go, 'in_cave');
  const id = caves.playerView(lody).battle.uuid;
  previews.updateSettings('wild_caves', { mode: 'off' }); assert.strictEqual(caves.isFighting(opal), false, 'grottes fermées : la créature n\'est pas bloquée'); previews.updateSettings('wild_caves', { mode: 'private' });
  assert.strictEqual(caves.leave(lody, { battleUuid: id }).left, true); assert.strictEqual(caves.leave(lody, { battleUuid: id }).left, false);
  assert.strictEqual(cave(lody).won, 0); rest(opal);
  go(); err(() => start(lody, 'entree'), 'already_away'); assert.strictEqual(caves.playerView(lody).fighters[0].state, 'away');
  explore.resetTest({ confirm: 'RESET' }); rest(opal);
});

test('conquête sur plusieurs jours : une victoire par jour, défaites sans perte, absence sans perte', () => {
  assert.strictEqual(fight(lody, 'entree', 'garde'), 'lost'); assert.strictEqual(cave(lody).pct, 0); assert.ok(cave(lody).quota.open, 'une défaite ne consomme pas la victoire du jour');
  rest(opal); assert.strictEqual(fight(lody, 'entree'), 'won');
  assert.deepStrictEqual([cave(lody).pct, cave(lody).quota.open], [20, false]);
  rest(opal); err(() => start(lody, 'galerie'), 'daily_limit'); err(() => start(lody, 'entree'), 'stage_won');
  const second = hatched(lody); err(() => start(lody, 'galerie', second), 'daily_limit'); c().prepare("UPDATE creatures SET retired_at = datetime('now') WHERE uuid = ?").run(second);
  err(() => caves.claim(lody, { caveId: 'calcaire' }), 'nest_guarded');
  // Minuit à Bruxelles, à la milliseconde
  const { resetMs } = explore.brusselsDay(clock); clock = resetMs - 1; err(() => start(lody, 'galerie'), 'daily_limit');
  clock = resetMs; assert.strictEqual(fight(lody, 'galerie'), 'won');
  // Combat commencé avant minuit et gagné après : compte pour le jour de la victoire
  clock = explore.brusselsDay(clock).resetMs; rest(opal); start(lody, 'salle'); clock = explore.brusselsDay(clock).resetMs + 1000;
  for (let out = null; !out;) { const b = caves.playerView(lody).battle; out = caves.turn(lody, { battleUuid: b.uuid, turn: b.turn, action: Sim.POLICIES.lire(b, null, { pattern: caves.settings().stages.calcaire.salle.pattern }) }).outcome; }
  assert.strictEqual(cave(lody).won, 3); rest(opal); err(() => start(lody, 'veilleur'), 'daily_limit');
  clock += 40 * DAY; assert.strictEqual(cave(lody).pct, 60, 'quarante jours d\'absence : rien de perdu');
  assert.strictEqual(fight(lody, 'veilleur'), 'won');
  // « Jour suivant » du panel : recette seulement
  caves.skipDay(lody); err(() => caves.skipDay(other), 'not_sandbox'); assert.ok(cave(lody).quota.open);
  clock += 1000; rest(opal); assert.strictEqual(fight(lody, 'gardienne'), 'won'); assert.deepStrictEqual([cave(lody).pct, cave(lody).nest], [100, { open: true, claimed: false }]);
});

test('nid : un œuf garanti, réclamé une fois, de test, sans quota ni vraie ressource ; incubation et éclosion', () => {
  const real = () => JSON.stringify(['inventory_stock', 'creature_public_counter', 'season_rankings', 'user_saves'].map(t => c().prepare(`SELECT * FROM ${t}`).all()));
  const before = real();
  const a = caves.claim(lody, { caveId: 'calcaire' }), b = caves.claim(lody, { caveId: 'calcaire' });
  assert.deepStrictEqual([a.duplicate, b.duplicate, b.eggUuid], [false, true, a.eggUuid]);
  const e = creatures.playerView(lody).eggs.find(x => x.uuid === a.eggUuid);
  assert.deepStrictEqual([e.channel, e.test, e.seen, e.canIncubate, e.species.hidden, e.eggImage], ['cave', true, false, true, true, D.PROVISIONAL.egg]);
  assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE channel = 'cave'").get().n, 1);
  assert.strictEqual(c().prepare("SELECT issued FROM creature_edition_channels WHERE edition_id = 'cavernicole' AND channel = 'cave'").get().issued, 0);
  // La recette #157 (Opalisse) ignore l'œuf de grotte
  assert.strictEqual(creatures.ownerTestView().active?.uuid === a.eggUuid, false);
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'incubateur', 1, 1, 2, 2)").run(lody);
  creatures.incubate(lody, { eggUuid: a.eggUuid, requestId: rid() });
  const inc = c().prepare('SELECT * FROM creature_incubations WHERE egg_uuid = ?').get(a.eggUuid), p = JSON.parse(inc.params);
  assert.deepStrictEqual([inc.fuel_milli, inc.fuel_loaded], [p.reserveMax * 1000, 0], 'réserve offerte');
  // Prêt : progression amenée au terme, puis éclosion par la même voie que les autres
  c().prepare('UPDATE creature_incubations SET progress_ms = ? WHERE id = ?').run(p.durationMs, inc.id);
  const cr = creatures.hatch(lody, { eggUuid: a.eggUuid, requestId: rid() }).result.creature;
  assert.deepStrictEqual([cr.speciesId, cr.test, cr.publicNo], ['karsto', true, null]);
  const seen = creatures.playerView(lody).creatures.find(x => x.uuid === cr.uuid); assert.strictEqual(seen.species.image, D.PROVISIONAL.creature);
  assert.ok(!creatures.playerView(lody).bestiary.species.some(s => s.id === 'karsto'), 'espèce de recette absente du bestiaire');
  assert.strictEqual(real(), before, 'ni stock, ni compteur, ni classement, ni sauvegarde');
});

test('Karsto n\'a aucune autre source que le nid', () => {
  err(() => creatures.saveEdition('cavernicole', { channels: { mining: 5 } }), 'cave_exclusive');
  err(() => creatures.saveEdition('premiers_pas', { channels: { starter: 10, cave: 5 } }), 'cave_exclusive');
  assert.ok(!creatures.dropPool().includes('cavernicole'));
  const e = creatures.editions().find(x => x.id === 'cavernicole');
  assert.deepStrictEqual([e.status, Object.entries(e.channels).filter(([, v]) => v.quota > 0).map(([k]) => k)], ['draft', ['cave']]);
});

test('réglages : bornés, jamais finissable en un jour, versionnés', () => {
  assert.strictEqual(caves.maxWinsPerDay(), STAGES.length - 1);
  err(() => caves.updateSettings({ winsPerDay: STAGES.length }), 'bad_setting'); err(() => caves.updateSettings({ staminaCost: -1 }), 'bad_setting');
  err(() => caves.updateSettings({ stages: { calcaire: { entree: { pattern: ['dormir'] } } } }), 'bad_pattern'); err(() => caves.updateSettings({ stages: { calcaire: { rien: {} } } }), 'bad_stage');
  const v = caves.settings().version; assert.strictEqual(caves.updateSettings({ staminaCost: 15 }).changed, false);
  assert.strictEqual(caves.updateSettings({ staminaCost: 20 }).changed, true); assert.deepStrictEqual([caves.settings().version, caves.settings().staminaCost], [v + 1, 20]);
});

test('remise à zéro : parcours effacé, œuf et Karsto retirés sans suppression, Opalisse intacte, parcours rejouable', () => {
  previews.resetSandbox('wild_caves', lody, { confirm: 'wild_caves' });
  const v = caves.playerView(lody);
  assert.deepStrictEqual([v.caves[0].won, v.caves[0].nest.claimed, v.fighters.map(f => f.uuid)], [0, false, [opal]]);
  assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE channel = 'cave' AND retired_at IS NOT NULL").get().n, 1);
  for (const id of STAGES) { rest(opal); assert.strictEqual(fight(lody, id), 'won'); clock += DAY; }
  assert.strictEqual(caves.claim(lody, { caveId: 'calcaire' }).duplicate, false);
});

test('interface : quatre langues complètes, étapes placées, visuels livrés, fichiers chargés', () => {
  const W = require('../public/js/wildCave.js'), keys = Object.keys(W._txt.fr).sort();
  for (const l of ['en', 'nl', 'es']) {
    assert.deepStrictEqual(Object.keys(W._txt[l]).sort(), keys, l);
    for (const k of keys) assert.deepStrictEqual((W._txt[l][k].match(/\{\w+\}/g) || []).sort(), (W._txt.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`);
  }
  for (const x of D.CAVES) {
    assert.strictEqual(W._spots[x.id].stages.length, x.stages.length);
    for (const o of [x.names, ...x.stages.map(s => s.names)]) assert.deepStrictEqual(Object.keys(o).sort(), ['en', 'es', 'fr', 'nl']);
    for (const i of [...Object.values(x.images), ...Object.values(D.PROVISIONAL)]) assert.ok(fs.existsSync(path.join(PUB, i)), i);
  }
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); assert.ok(html.includes('js/wildCave.js') && html.includes('css/wild-cave.css'));
});
