/**
 * #184 — Grottes sauvages : combat sans hasard et gagnable par toutes les espèces ; TEST gratuit ouvert à tous et isolé (base ENTIÈRE comparée avant /
 * après un parcours complet, compte standard et lody) ; 1 h entre deux étapes, minuit sans effet, ancien verrou levé ; défaite, abandon, tour unique ;
 * œuf d'essai unique, éclosion sur place, niveau suivant ; espèce sans autre source, réglages, remise à zéro, verrou réel, langues et visuels.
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
const audit     = require('../scripts/beta-flags-audit');
const Combat    = require('../server/wildCaveCombat');
const D         = require('../server/wildCaveData');
const Sim       = require('../tools/balance/wild-cave-184-sim');
const PUB = path.join(__dirname, '..', 'public');
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, STAGES = D.CAVES[0].stages.map(s => s.id);
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.now(), lody, other, novice, opal, wild;

function hatched(uid, { test: isTest = true, speciesId = 'opalisse', stats = { hp: 98, atk: 9, def: 16, shield: 14, speed: 8 } } = {}) {
  const egg = crypto.randomUUID(), uuid = crypto.randomUUID(), n = c().prepare('SELECT COUNT(*) n FROM creature_eggs').get().n + 1;
  c().prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', ?, 'recette', ?, ?, 'admin', ?, ?, 'hatched', ?, ?)").run(egg, isTest ? 1 : 0, speciesId, n, uid, uid, uuid, isTest ? 1 : 0);
  c().prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test) VALUES (?, 'real', ?, ?, 'recette', ?, ?, ?, ?, 'f', 'rare', 'normal', ?, '{\"active\":[\"boule_opale\"],\"passive\":[]}', 100, 100, ?)")
    .run(uuid, isTest ? 1 : 0, egg, speciesId, n, uid, uid, JSON.stringify(stats), isTest ? 1 : 0);
  return uuid;
}
const newUser = name => Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid);
const cave = uid => caves.playerView(uid).caves[0];
const copy = u => `essai:${u}`, fighterOf = (uid, who = copy(opal)) => caves.playerView(uid).fighters.find(f => f.uuid === who);
const tire = (uid, stamina, who = copy(opal)) => c().prepare('INSERT INTO wild_cave_trial_fighters VALUES (?, ?, ?, ?) ON CONFLICT(user_id, fighter_id) DO UPDATE SET stamina = excluded.stamina, stamina_ms = excluded.stamina_ms').run(uid, who, stamina, clock);
const rest = (uid, who) => tire(uid, 100, who);
const reset = uid => previews.resetSandbox('wild_caves', uid, { confirm: 'wild_caves' });
const start = (uid, stageId, creatureUuid = copy(opal), requestId = rid()) => caves.start(uid, { caveId: 'calcaire', stageId, creatureUuid, requestId });
/** Joue le combat en cours jusqu'au bout avec une façon de jouer du simulateur. */
function finish(uid, stageId, how = 'lire') {
  for (;;) {
    const b = caves.playerView(uid).battle, foe = { pattern: caves.settings().stages.calcaire[stageId].pattern };
    const r = caves.turn(uid, { battleUuid: b.uuid, turn: b.turn, action: how === 'garde' ? 'guard' : Sim.POLICIES[how]({ turn: b.turn, cooldown: b.cooldown }, null, foe) });
    if (r.outcome) return r.outcome;
  }
}
const fight = (uid, stageId, how, who) => { start(uid, stageId, who); return finish(uid, stageId, how); };
/** Empreinte de chaque table de la base, sauf celles de l'essai. */
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT IN ('wild_cave_progress', 'wild_cave_battles', 'wild_cave_trial_fighters')").all()) {
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); require('../server/village').init(); creatures.init(); explore.init(); caves.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  caves._setNow(() => clock);
  // Midi à Bruxelles : loin de minuit, quelle que soit l'heure du test
  clock = explore.brusselsDay(Date.now()).startMs + 12 * 3_600_000;
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 184' });
  lody = newUser('lody'); other = newUser('voisin'); novice = newUser('novice'); opal = hatched(lody); wild = hatched(lody, { test: false, speciesId: 'mousselin' }); hatched(other, { test: false });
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

test('ouverture : fermé par défaut, recette puis TEST pour tous une seule fois, OFF du panel respecté, réel verrouillé', () => {
  err(() => caves.playerView(lody), 'preview_off'); assert.strictEqual(caves.summary(lody), null); err(() => start(lody, 'entree'), 'preview_off');
  assert.strictEqual(creatures.playerView(lody).caves, null);
  assert.strictEqual(caves.applyOwnerDecisions().length, 1); err(() => caves.playerView(other), 'preview_off');
  assert.deepStrictEqual(caves.applyTrialOpening().done, { wild_caves: 'test' }); assert.strictEqual(caves.applyTrialOpening(), null);
  assert.deepStrictEqual([previews.settings('wild_caves').mode, previews.settings('wild_caves').privateIds], ['test', [lody]]);
  previews.updateSettings('wild_caves', { mode: 'off' }); assert.strictEqual(caves.applyTrialOpening(), null);
  assert.strictEqual(caves.applyTrialOpening({ ...caves.TRIAL_OPENING, id: 'essai-off' }).done.wild_caves, 'inchangé (off)'); err(() => caves.playerView(other), 'preview_off');
  previews.updateSettings('wild_caves', { mode: 'test', note: 'test 184' });
  err(() => previews.updateSettings('wild_caves', { mode: 'public', go: 'GO', note: 'essai' }), 'public_locked');
  for (const guest of [0, null, undefined]) err(() => caves.playerView(guest), 'preview_off');
  for (const u of [lody, other, novice]) assert.deepStrictEqual([caves.playerView(u).mode, caves.summary(u).mode, creatures.playerView(u).caves.test], ['test', 'test', true]);
  assert.ok(!audit.FOLLOWUPS['preview:wild_caves']); assert.strictEqual(audit.inventory(c()).find(x => x.id === 'preview:wild_caves').status, 'EN LIGNE — TEST GRATUIT (tous)');
});

test('entrée : copies de ses Diglings ou Digling prêté, jamais ceux d\'un autre ; ordre des étapes ; une seule dépense par demande', () => {
  assert.deepStrictEqual(caves.playerView(lody).fighters.map(f => f.uuid).sort(), [opal, wild].map(copy).sort());
  const [loan] = caves.playerView(novice).fighters;
  assert.deepStrictEqual([loan.uuid, loan.loan, loan.names.fr, loan.stamina, loan.state], ['essai:pret', true, 'Mousselin', 100, 'ready']); assert.ok(loan.skill && loan.stats.hp > 1);
  err(() => start(lody, 'entree', 'essai:pret'), 'not_found'); err(() => start(other, 'entree', copy(opal)), 'not_found'); err(() => start(lody, 'entree', opal), 'not_found');
  err(() => start(lody, 'galerie'), 'stage_locked'); err(() => start(lody, 'nulle'), 'bad_stage'); err(() => start(lody, 'entree', copy(opal), 'x'), 'bad_request_id');
  tire(lody, 14); err(() => start(lody, 'entree'), 'tired'); assert.strictEqual(fighterOf(lody).readyInMs, MIN);
  clock += MIN; assert.deepStrictEqual([fighterOf(lody).stamina, fighterOf(lody).state], [15, 'ready'], 'une énergie d\'essai par minute'); rest(lody);
  const key = rid(), a = start(lody, 'entree', copy(opal), key), b = start(lody, 'entree', copy(opal), key);
  assert.deepStrictEqual([b.duplicate, b.battle, fighterOf(lody).stamina], [true, a.battle, 85]);
  { const v = caves.playerView(lody), me = v.battle.me; assert.deepStrictEqual([me.facing, me.skillId, !!v.caves[0].colony.poses.shell, v.caves[0].colony.facing], ['left', 'boule_opale', true, 'left'], '#198 : rendu du combat'); }
  err(() => start(lody, 'entree'), 'battle_active');
});

test('tour : joué une fois (double clic, second appareil), compétence en recharge, refus sans effet', () => {
  const b = caves.playerView(lody).battle, body = { battleUuid: b.uuid, turn: b.turn, action: 'attack' };
  err(() => caves.turn(lody, { ...body, action: 'skill' }), 'cooldown'); err(() => caves.turn(lody, { ...body, action: 'tricher' }), 'bad_action');
  caves.turn(lody, body); const after = caves.playerView(lody).battle;
  err(() => caves.turn(lody, body), 'stale_turn');
  assert.deepStrictEqual(caves.playerView(lody).battle, after); assert.strictEqual(after.turn, 2);
  err(() => caves.turn(other, body), 'no_battle'); assert.strictEqual(caves.leave(other, { battleUuid: b.uuid }).left, false, 'combat d\'un autre joueur');
  // Forces figées : un réglage en cours de combat ne change rien à celui-ci
  caves.updateSettings({ stages: { calcaire: { entree: { hp: 999 } } } }); assert.strictEqual(caves.playerView(lody).battle.foe.hp, 52); caves.updateSettings({ stages: { calcaire: { entree: { hp: 52 } } } });
});

test('la vraie créature n\'est jamais immobilisée : elle part en expédition pendant que sa copie combat', () => {
  explore.updateSettings({ test: { enabled: true }, go: 'GO', note: 'test 184' });
  assert.strictEqual(caves.isFighting(opal), false);
  explore.depart(lody, { creatureUuid: opal, zoneId: 'lisiere', requestId: rid() });
  assert.strictEqual(fighterOf(lody).state, 'ready');
  const id = caves.playerView(lody).battle.uuid;
  assert.strictEqual(caves.leave(lody, { battleUuid: id }).left, true); assert.strictEqual(caves.leave(lody, { battleUuid: id }).left, false);
  assert.strictEqual(cave(lody).won, 0); start(lody, 'entree'); caves.leave(lody, { battleUuid: caves.playerView(lody).battle.uuid });
  explore.resetTest({ confirm: 'RESET' }); rest(lody);
});

test('isolation : un parcours complet ne change AUCUNE autre table, pour lody, un inscrit et un joueur sans Digling', () => {
  const before = fingerprint();
  for (const u of [lody, other, novice]) {
    const who = caves.playerView(u).fighters[0].uuid;
    assert.strictEqual(fight(u, 'entree', 'garde', who), 'lost');
    for (const id of STAGES) { rest(u, who); assert.strictEqual(fight(u, id, 'lire', who), 'won', `${u} ${id}`); clock += HOUR; }
    const a = caves.claim(u, { caveId: 'calcaire' }), b = caves.claim(u, { caveId: 'calcaire' });
    assert.deepStrictEqual([a.duplicate, b.duplicate, b.eggUuid], [false, true, a.eggUuid], 'un seul œuf d\'essai');
    assert.deepStrictEqual([caves.hatch(u, { caveId: 'calcaire' }).duplicate, caves.hatch(u, { caveId: 'calcaire' }).duplicate], [false, true]);
    assert.deepStrictEqual(cave(u).nest, { open: true, claimed: true, hatched: true });
    err(() => start(u, 'entree', who), 'stage_won');
  }
  assert.deepStrictEqual(fingerprint(), before);
  assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE channel = 'cave'").get().n, 0);
  for (const u of [lody, other, novice]) reset(u);
});

test('rythme : 1 h après chaque victoire à la milliseconde, rien après une défaite, minuit et absence sans effet', () => {
  assert.strictEqual(cave(lody).wait.leftMs, 0, 'premier combat immédiat');
  assert.strictEqual(fight(lody, 'entree', 'garde'), 'lost'); assert.deepStrictEqual([cave(lody).pct, cave(lody).wait.open], [0, true], 'aucun délai après une défaite');
  // Victoire à 23 h 30 : minuit n'ouvre rien, l'heure est entière
  clock = explore.brusselsDay(clock).resetMs - 30 * MIN; rest(lody); assert.strictEqual(fight(lody, 'entree'), 'won'); const won = clock; rest(lody);
  assert.deepStrictEqual([cave(lody).pct, cave(lody).wait], [20, { open: false, everyMs: HOUR, leftMs: HOUR }]); assert.deepStrictEqual([caves.summary(lody).ready, caves.summary(lody).waitMs], [false, HOUR]);
  for (const at of [0, 31 * MIN, 59 * MIN, HOUR - 1]) { clock = won + at; err(() => start(lody, 'galerie'), 'resting'); err(() => start(lody, 'galerie', copy(wild)), 'resting'); assert.strictEqual(cave(lody).wait.leftMs, HOUR - at); }
  err(() => start(lody, 'entree'), 'stage_won'); err(() => caves.claim(lody, { caveId: 'calcaire' }), 'nest_guarded'); err(() => caves.hatch(lody, { caveId: 'calcaire' }), 'no_egg');
  assert.strictEqual(cave(other).wait.leftMs, 0, 'délai propre à chaque compte');
  clock = won + HOUR; assert.strictEqual(fight(lody, 'galerie'), 'won');
  // Combat commencé puis suspendu deux heures : le délai part de la victoire
  clock += HOUR; rest(lody); start(lody, 'salle'); clock += 2 * HOUR; assert.strictEqual(finish(lody, 'salle'), 'won'); assert.strictEqual(cave(lody).wait.leftMs, HOUR);
  clock += 40 * DAY; assert.deepStrictEqual([cave(lody).pct, cave(lody).wait.open], [60, true], 'quarante jours d\'absence : rien de perdu');
  rest(lody); assert.strictEqual(fight(lody, 'veilleur'), 'won'); rest(lody);
  // Panel : attente levée pour ce compte ; horloge du serveur reculée : jamais plus d'une heure
  clock -= 3 * DAY; assert.strictEqual(cave(lody).wait.leftMs, HOUR); clock += 3 * DAY;
  err(() => caves.skipWait(999999), 'not_sandbox'); caves.skipWait(lody); assert.ok(cave(lody).wait.open);
  assert.strictEqual(fight(lody, 'gardienne'), 'won');
  assert.deepStrictEqual([cave(lody).pct, cave(lody).nest, caves.summary(lody).egg], [100, { open: true, claimed: false, hatched: false }, true]);
  assert.deepStrictEqual(caves.playerView(lody).levels.map(l => [l.level, l.state, l.everyMs / HOUR]), [[1, 'open', 1], [2, 'locked', 2], [3, 'locked', 4], [4, 'locked', 8]], 'niveau 2 fermé tant que l\'œuf attend');
  assert.strictEqual(caves.claim(lody, { caveId: 'calcaire' }).duplicate, false, 'aucun cinquième délai avant l\'œuf');
});

test('ancien verrou de minuit : étape gagnée conservée, rouverte une heure après la victoire, même sans date de fin', () => {
  const insert = (u, ended) => c().prepare(`INSERT INTO wild_cave_battles (uuid, scope, user_id, cave_id, stage_id, creature_uuid, request_id, status, state, params, stamina_cost, started_ms, ended_ms)
    VALUES (?, 'sandbox', ?, 'calcaire', 'entree', ?, ?, 'won', '{"turn":7}', '{}', 15, ?, ?)`).run(crypto.randomUUID(), u, opal, rid(), clock - 8 * HOUR, ended);
  insert(other, clock - 8 * HOUR + MIN); assert.deepStrictEqual([cave(other).pct, cave(other).wait.leftMs], [20, 0]);
  const third = newUser('sans-date'); insert(third, null); assert.deepStrictEqual([cave(third).pct, cave(third).wait.leftMs], [20, 0]);
  assert.strictEqual(fight(other, 'galerie', 'lire', caves.playerView(other).fighters[0].uuid), 'won'); assert.strictEqual(cave(other).pct, 40);
});

test('niveaux : l\'œuf ouvre le suivant ; « à venir » sans contenu, jouable dès qu\'une grotte existe, délai et étapes séparés', () => {
  const lv = u => caves.playerView(u).levels.map(l => l.state);
  assert.deepStrictEqual([lv(lody), lv(other)], [['done', 'coming', 'locked', 'locked'], ['open', 'locked', 'locked', 'locked']]);
  D.CAVES.push({ ...D.CAVES[0], id: 'essai2', level: 2 });
  try {
    const at2 = (u, stageId) => caves.start(u, { caveId: 'essai2', stageId, creatureUuid: caves.playerView(u).fighters[0].uuid, requestId: rid() }), c2 = u => caves.playerView(u).caves[1];
    assert.deepStrictEqual([lv(lody), c2(lody).unlocked, c2(lody).pct, cave(lody).pct], [['done', 'open', 'locked', 'locked'], true, 0, 100]);
    err(() => at2(other, 'entree'), 'level_locked'); err(() => at2(lody, 'galerie'), 'stage_locked');
    const who = caves.playerView(lody).fighters[0].uuid; rest(lody, who); at2(lody, 'entree'); assert.strictEqual(finish(lody, 'entree'), 'won'); rest(lody, who);
    assert.deepStrictEqual([c2(lody).wait.leftMs, c2(lody).pct, cave(lody).pct, caves.summary(lody).level], [2 * HOUR, 20, 100, 2]);
    clock += 2 * HOUR - 1; err(() => at2(lody, 'galerie'), 'resting'); clock += 1; at2(lody, 'galerie'); caves.leave(lody, { battleUuid: caves.playerView(lody).battle.uuid });
  } finally { D.CAVES.pop(); }
});

test('réel, encore verrouillé : vraie créature et vraie stamina, jamais au combat et en expédition ; rien n\'est repris de l\'essai', () => {
  const lock = previews.FEATURES.wild_caves.publicLocked; delete previews.FEATURES.wild_caves.publicLocked;
  try {
    previews.updateSettings('wild_caves', { mode: 'public', go: 'GO', note: 'test 184' });
    assert.deepStrictEqual([caves.playerView(lody).mode, cave(lody).pct, caves.playerView(lody).levels[0].state, caves.playerView(novice).fighters], ['beta', 0, 'open', []]);
    assert.deepStrictEqual(caves.playerView(lody).fighters.map(f => f.uuid), [wild], 'ni copie, ni créature de recette');
    start(lody, 'entree', wild); assert.strictEqual(c().prepare('SELECT stamina FROM creatures WHERE uuid = ?').get(wild).stamina, 85); assert.strictEqual(caves.isFighting(wild), true);
    assert.strictEqual(finish(lody, 'entree'), 'won'); assert.strictEqual(cave(lody).wait.leftMs, HOUR); err(() => caves.hatch(lody, { caveId: 'calcaire' }), 'use_incubator'); err(() => caves.skipWait(lody), 'not_sandbox');
  } finally { previews.FEATURES.wild_caves.publicLocked = lock; previews.updateSettings('wild_caves', { mode: 'test', note: 'test 184' }); }
  assert.strictEqual(cave(lody).pct, 100, 'essai retrouvé tel quel');
});

test('œuf du canal « cave » (voie réelle à venir) : incubation et éclosion comme les autres, Karsto absent du bestiaire', () => {
  const egg = creatures.mintEgg({ scope: 'real', userId: lody, editionId: 'cavernicole', channel: 'cave', synthetic: true, test: true, mintKey: 'unit184', provenance: { source: 'wild_cave', cave: 'calcaire', test: true } });
  const e = creatures.playerView(lody).eggs.find(x => x.uuid === egg.uuid);
  assert.deepStrictEqual([e.channel, e.test, e.canIncubate, e.species.hidden, e.eggImage], ['cave', true, true, true, D.VISUALS.egg]);
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'incubateur', 1, 1, 2, 2)").run(lody);
  creatures.incubate(lody, { eggUuid: egg.uuid, requestId: rid() });
  const inc = c().prepare('SELECT * FROM creature_incubations WHERE egg_uuid = ?').get(egg.uuid);
  c().prepare('UPDATE creature_incubations SET progress_ms = ? WHERE id = ?').run(JSON.parse(inc.params).durationMs, inc.id);
  const cr = creatures.hatch(lody, { eggUuid: egg.uuid, requestId: rid() }).result.creature;
  assert.deepStrictEqual([cr.speciesId, cr.test, cr.publicNo], ['karsto', true, null]);
  assert.ok(!creatures.playerView(lody).bestiary.species.some(x => x.id === 'karsto'));
  assert.strictEqual(c().prepare("SELECT issued FROM creature_edition_channels WHERE edition_id = 'cavernicole' AND channel = 'cave'").get().issued, 0);
});

test('Karsto n\'a aucune autre source que le nid', () => {
  err(() => creatures.saveEdition('cavernicole', { channels: { mining: 5 } }), 'cave_exclusive');
  err(() => creatures.saveEdition('premiers_pas', { channels: { starter: 10, cave: 5 } }), 'cave_exclusive');
  assert.ok(!creatures.dropPool().includes('cavernicole'));
  const e = creatures.editions().find(x => x.id === 'cavernicole');
  assert.deepStrictEqual([e.status, Object.entries(e.channels).filter(([, v]) => v.quota > 0).map(([k]) => k)], ['draft', ['cave']]);
});

test('réglages : bornés, par niveau, appliqués aux attentes en cours, versionnés', () => {
  err(() => caves.updateSettings({ waitMinutes: { 1: -1 } }), 'bad_setting'); err(() => caves.updateSettings({ waitMinutes: { 9: 60 } }), 'bad_level'); err(() => caves.updateSettings({ staminaCost: -1 }), 'bad_setting');
  err(() => caves.updateSettings({ stages: { calcaire: { entree: { pattern: ['dormir'] } } } }), 'bad_pattern'); err(() => caves.updateSettings({ stages: { calcaire: { rien: {} } } }), 'bad_stage');
  const v = caves.settings().version; assert.strictEqual(caves.updateSettings({ staminaCost: 15, waitMinutes: { 1: 60 } }).changed, false);
  assert.strictEqual(caves.updateSettings({ staminaCost: 20, waitMinutes: { 3: 300 } }).changed, true); assert.deepStrictEqual([caves.settings().version, caves.settings().staminaCost, caves.settings().waitMinutes], [v + 1, 20, { 1: 60, 2: 120, 3: 300, 4: 480 }]);
  const a = caves.adminView(); assert.deepStrictEqual([a.feature, a.levels.length, a.accounts.some(x => x.id === other && x.sandbox)], ['test', 4, true]);
});

test('remise à zéro d\'un essai : parcours et énergie effacés pour ce compte seulement, vraies créatures intactes', () => {
  const kept = cave(other).pct, real = c().prepare("SELECT * FROM creatures WHERE species_id != 'karsto' ORDER BY uuid").all();
  reset(lody); const v = caves.playerView(lody);
  assert.deepStrictEqual([v.caves[0].won, v.caves[0].nest.claimed, v.levels[1].state, v.fighters.every(f => f.stamina === 100), cave(other).pct], [0, false, 'locked', true, kept]);
  assert.deepStrictEqual(c().prepare("SELECT * FROM creatures WHERE species_id != 'karsto' ORDER BY uuid").all(), real);
  assert.strictEqual(c().prepare("SELECT COUNT(*) n FROM creature_eggs WHERE channel = 'cave' AND test = 1 AND retired_at IS NULL").get().n, 0, 'œuf de l\'ancienne recette retiré de la vue, jamais supprimé');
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
    for (const i of [...Object.values(x.images), ...Object.values(D.VISUALS)]) assert.ok(fs.existsSync(path.join(PUB, i)), i);
  }
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); assert.ok(html.includes('js/wildCave.js') && html.includes('css/wild-cave.css'));
  for (const [k, col] of [['creature', 'image'], ['egg', 'egg_image']]) {   // dessin provisoire remplacé, image choisie dans l'atelier respectée
    const get = () => c().prepare(`SELECT ${col} v FROM creature_species WHERE id = 'karsto'`).get().v, set = v => { c().prepare(`UPDATE creature_species SET ${col} = ? WHERE id = 'karsto'`).run(v); caves.init(); return get(); };
    assert.strictEqual(set(D.PROVISIONAL[k]), D.VISUALS[k]); assert.strictEqual(set('/media/icons/x.webp'), '/media/icons/x.webp'); set(D.PROVISIONAL[k]);
  }
});
