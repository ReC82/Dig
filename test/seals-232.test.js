/**
 * #232 — sceaux de maîtrise : effets du moteur (talent natal inchangé), un tirage par bloc ordinaire fini à la main, premier sceau une fois par compte
 * (rétroactif), apprentissage et choix refusés sans débit, revente atomique, combat figé au départ, coupure, réglages, ouverture unique, langues et images ;
 * essai rapide isolé (base ENTIÈRE comparée avant / après, compte standard et lody).
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-seals-232-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');
const caves     = require('../server/wildCave');
const seals     = require('../server/seals');
const ST        = require('../server/sealTrial');
const Combat    = require('../server/wildCaveCombat');
const { SEALS, RARITIES, DEFAULTS, LIMITS } = require('../server/sealData');
const audit     = require('../scripts/beta-flags-audit');
const UI        = require('../public/js/seals');
const Arena     = fs.readFileSync(path.join(__dirname, '../public/js/combatArena.js'), 'utf8');
const PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-29T12:00:00Z'), seq = 0, lody, other;

function newUser(name = `s232_${++seq}`) {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 100, coinsCents: 10_000, coinSub: 0, walletV: 2, gems: 5, stats: {} }));
  return id;
}
const STATS = { hp: 80, atk: 11, def: 10, shield: 8, speed: 12 };
function digling(uid, speciesId = 'mousselin', level = 1) {
  const egg = crypto.randomUUID(), uuid = crypto.randomUUID(), n = c().prepare('SELECT COUNT(*) n FROM creature_eggs').get().n + 1;
  c().prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', ?, ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, speciesId, n, uid, uid, uuid);
  c().prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level) VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'commun', 'normal', ?, '{\"active\":[],\"passive\":[]}', 100, 100, 0, ?)")
    .run(uuid, egg, speciesId, n, uid, uid, JSON.stringify(STATS), level);
  return uuid;
}
const season = () => c().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get().id;
/** Joueur simulé : `mine(n, …)` ajoute n blocs manuels validés et finis à la main, puis sauvegarde. */
function miner(depth = 0) {
  const u = newUser(), st = { u, manual: 0, depth, hand: { terre: 0 }, stats: null };
  st.sync = () => c().prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(season_id, user_id) DO UPDATE SET max_depth = excluded.max_depth, manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`).run(season(), u, st.depth, st.manual, st.manual);
  st.save = (rand = () => 0.999999) => { st.sync(); return seals.onSave(u, { seasonStats: { handFinalByType: st.hand }, rand }); };
  st.mine = (n, { rand, type = 'terre', manual = n, hand = n } = {}) => { st.manual += manual; st.hand[type] = (st.hand[type] || 0) + hand; st.depth += n; return st.save(rand); };
  return st;
}
const give = (u, id, n = 1) => { for (let i = 0; i < n; i++) db.runTransaction(() => seals.grant(u, id, 'survival', rid())); };
const learn = (u, creatureUuid, sealId, requestId = rid()) => seals.learn(u, { creatureUuid, sealId, requestId });
const equip = (u, creatureUuid, sealId, requestId = rid()) => seals.equip(u, { creatureUuid, sealId, requestId });
const cents = u => JSON.parse(db.getUserSave(u).data).coinsCents;
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    const where = name === 'preview_sandbox_state' ? " WHERE feature_key <> 'seals_trial'" : '';
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${where}`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); require('../server/village').init(); creatures.init(); explore.init(); require('../server/iconStudio').init(); seals.init(); caves.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  if (!c().prepare("SELECT 1 FROM seasons WHERE status = 'active'").get()) c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run();
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 232' });
  seals._setNow(() => clock); lody = newUser('lody'); other = newUser('voisin');
});
test.after(() => { seals._setNow(null); caves._setNow(null); });

test('ouverture : fermé par défaut, puis bêta réelle et essai une seule fois ; un OFF du panel n\'est jamais rejoué', () => {
  assert.strictEqual(seals.playerView(lody), null); err(() => learn(lody, 'x', 'ronce_vive'), 'preview_off');
  assert.deepStrictEqual(miner(500).save(() => 0), [], 'drapeau OFF : aucune trouvaille');
  assert.strictEqual(seals.applyOpening().done.seals, 'public'); assert.strictEqual(seals.applyOpening(), null);
  assert.ok(ST.applyOpening()); assert.ok(!ST.applyOpening());
  assert.strictEqual(previews.settings('seals').mode, 'public'); assert.strictEqual(previews.settings('seals_trial').mode, 'test');
  assert.throws(() => previews.updateSettings('seals_trial', { mode: 'public', go: 'GO', note: 'essai' }), 'un essai ne devient jamais réel');
  previews.updateSettings('seals', { mode: 'off' }); assert.strictEqual(seals.applyOpening(), null); assert.strictEqual(seals.playerView(lody), null);
  previews.updateSettings('seals', { mode: 'public', go: 'GO', note: 'test 232' });
});

test('catalogue de #232 : six compétences distinctes, cinq raretés, effets bornés, quatre langues, image et geste de combat', () => {
  const SIX = SEALS.filter(s => s.legacy); assert.strictEqual(SIX.length, 6); assert.deepStrictEqual([...new Set(SIX.map(s => s.rarity))].sort(), [...RARITIES].sort());
  assert.strictEqual(new Set(SIX.map(s => Object.keys(s.effect).filter(k => !['first', 'cooldown', 'mult'].includes(k)).join() || 'force')).size, 5, 'rempart et voile partagent la protection, pas sa durée');
  const types = creatures.types().map(t => t.id);
  for (const s of SEALS) {
    for (const l of ['fr', 'en', 'nl', 'es']) { assert.ok(s.names[l] && s.texts[l].length > 20, s.id); }
    for (const [k, v] of Object.entries(s.effect)) { const [lo, hi] = LIMITS.effect[k]; assert.ok(v >= lo && v <= hi, `${s.id}.${k}`); }
    for (const t of s.types ?? []) assert.ok(types.includes(t), `${s.id} : ${t}`);
    const f = path.join(PUB, s.image); assert.ok(fs.existsSync(f) && fs.statSync(f).size < 40_000, s.image);
    assert.ok(s.effect.heal || (s.kind === 'guard' && !s.effect.mult) || Arena.includes(s.id), `${s.id} : geste de combat`);
  }
  assert.ok(DEFAULTS.prices.commun < DEFAULTS.prices.rare && DEFAULTS.prices.rare < DEFAULTS.prices.legendaire);
});

test('moteur : sans compétence apprise rien ne change ; chaque effet est réel, borné, et l\'annonce dit vrai', () => {
  const me = { hp: 80, atk: 11, def: 10, shield: 0, speed: 12 }, foe = { hp: 400, atk: 9, def: 12, shield: 0, speed: 8, pattern: ['strike', 'shell', 'strike', 'strike'] };
  const native = Combat.begin(me, foe); assert.strictEqual(native.cooldown, Combat.RULES.skillFirst); assert.ok(!('ability' in Combat.forecast(native, me, foe)));
  const withFx = effect => { const m = { ...me, ability: { id: 't', ...effect } }; return { m, st: { ...Combat.begin(m, foe), cooldown: 0 } }; };
  let x = withFx({ heal: 35, uses: 1, cooldown: 1 }); x.st.hp = 40;
  let f = Combat.forecast(x.st, x.m, foe), r = Combat.play(x.st, 'skill', x.m, foe);
  assert.strictEqual(f.ability.heal, 28); assert.strictEqual(r.events[0].heal, 28); assert.strictEqual(Combat.usesLeft(r.state, x.m), 0); assert.ok(!Combat.ready({ ...r.state, cooldown: 0 }, x.m));
  assert.throws(() => Combat.play({ ...r.state, cooldown: 0 }, 'skill', x.m, foe), /recharge/);
  x.st.hp = 79; assert.strictEqual(Combat.play(x.st, 'skill', x.m, foe).events[0].hp, 80, 'jamais au-delà du maximum');
  x = withFx({ mult: 1.5, pierce: 0.6, cooldown: 3 }); const shell = { ...x.st, turn: 2 };
  assert.ok(Combat.forecast(shell, x.m, foe).skill > 3 * Combat.forecast(shell, x.m, foe).attack, 'traverse la carapace');
  x = withFx({ mult: 1, ward: 0.35, wardTurns: 2, cooldown: 4 }); f = Combat.forecast(x.st, x.m, foe); r = Combat.play(x.st, 'skill', x.m, foe);
  assert.ok(f.ability.incoming < f.incoming); assert.strictEqual(x.st.hp - r.state.hp, f.ability.incoming); assert.strictEqual(r.state.wardLeft, 1);
  const g = Combat.forecast({ ...r.state, turn: 3 }, x.m, foe); assert.ok(g.guarded <= g.incoming && g.guarded > 0, 'garde et protection ne se multiplient pas');
  x = withFx({ mult: 0.8, thorns: 1.2, thornsTurns: 3, cooldown: 4 }); r = Combat.play(x.st, 'skill', x.m, foe);
  const t = r.events.find(e => e.act === 'thorns'); assert.ok(t.damage > 0 && t.left === r.state.foeHp); assert.strictEqual(Combat.play({ ...r.state, turn: 2 }, 'attack', x.m, foe).events.some(e => e.act === 'thorns'), false, 'aucun coup reçu, aucun renvoi');
});

test('trouvailles : un tirage par bloc ordinaire fini à la main ; ni clic, ni Auto-Dig, ni bombe, ni bloc légendaire ; œufs cachés inchangés', () => {
  const p = miner(1000); let calls = 0; const count = () => { calls++; return 0.999999; };
  const first = p.save(count); assert.deepStrictEqual(first.map(f => f.sealId), ['frappe_fissurante'], 'cadeau rétroactif seulement'); assert.strictEqual(calls, 0, 'aucun tirage sur les blocs passés');
  assert.deepStrictEqual(p.mine(25, { rand: count }), []); assert.strictEqual(calls, 25, 'un tirage par bloc');
  p.save(count); assert.strictEqual(calls, 25, 'une sauvegarde rejouée ne retire rien');
  p.mine(10, { rand: count, hand: 0 }); assert.strictEqual(calls, 25, 'blocs finis autrement qu\'à la main : rien');
  p.mine(10, { rand: count, manual: 0 }); assert.strictEqual(calls, 25, 'blocs non validés à la main : rien');
  const legends = creatures.dropMaterials({ materialId: 'diamant', materialRarity: 'legendaire' }); assert.ok(legends.length);
  for (const id of legends) { p.mine(4, { rand: count, type: id }); assert.strictEqual(calls, 25, `${id} : jamais un second tirage`); }
  const egg = creatures.processHidden(p.u, { seasonStats: { handFinalByType: p.hand }, rand: () => 0.999999 }); assert.strictEqual(egg, null);
  // plafond du jour, puis nouveau jour ; un double reste une vraie unité, sans nouvelle « première fois »
  const q = miner(600); q.save(); const got = q.mine(40, { rand: () => 0 });
  assert.strictEqual(got.length, DEFAULTS.drop.dailyMax); assert.ok(got.every(f => f.sealId === 'rempart_astral')); assert.deepStrictEqual(got.map(f => f.first), [true, false, false, false]); assert.strictEqual(seals.stockOf(q.u, 'rempart_astral'), 4);
  assert.strictEqual(q.mine(5, { rand: () => 0 }).length, 0); clock += 86_400_000; assert.strictEqual(q.mine(5, { rand: () => 0 }).length, 4); clock -= 86_400_000;
  const odds = seals.settings().drop, at = (u, d) => { let i = 0; return seals.roll(odds, SEALS, d, () => (i++ ? 0 : u)); };
  assert.strictEqual(at(0, 100), 'voile_mineral', 'raretés profondes fermées à 100 m'); assert.strictEqual(at(0, 19), null); assert.strictEqual(at(0.0245, 600), 'frappe_fissurante'); assert.strictEqual(at(0.025, 600), null);
});

test('premier sceau : une fois par compte, dès 40 m, sans doublon ; un tirage suspect reste muet', () => {
  const p = miner(0); assert.deepStrictEqual(p.save(), []); p.depth = 39; assert.deepStrictEqual(p.save(), []); p.depth = 40;
  const f = p.save(); assert.strictEqual(f.length, 1); assert.ok(f[0].first && f[0].names.fr); assert.deepStrictEqual(p.save(), []); assert.strictEqual(seals.stockOf(p.u, 'frappe_fissurante'), 1);
  const held = creatures.antibotHold, q = miner(300); creatures.antibotHold = () => 'challenge';
  try { assert.deepStrictEqual(q.save(() => 0), []); assert.deepStrictEqual(q.mine(20, { rand: () => 0 }), [], 'vérification en cours : ni cadeau ni tirage'); } finally { creatures.antibotHold = held; }
  assert.strictEqual(q.save(() => 0).length, 1, 'le cadeau attend, les blocs de la vérification ne sont pas rejoués');
  const v = seals.playerView(p.u); assert.strictEqual(v.found, 1); assert.strictEqual(v.list[0].seen, false); assert.strictEqual(v.unknown.length, SEALS.length - 1); assert.ok(v.unknown.every(x => Object.keys(x).join() === 'rarity'), 'un sceau inconnu ne dit que sa rareté');
  assert.strictEqual(seals.seen(p.u, { sealIds: ['frappe_fissurante', 'nope'] }).changed, true); assert.strictEqual(seals.playerView(p.u).list[0].seen, true); assert.strictEqual(seals.seen(p.u, { sealIds: ['frappe_fissurante'] }).changed, false);
});

test('apprendre : un sceau, une compétence pour toujours ; tout refus laisse la réserve intacte ; demande renvoyée sans second débit', () => {
  const u = newUser(), a = digling(u), b = digling(u, 'mousselin', 4), stranger = digling(other);
  give(u, 'frappe_fissurante', 2); give(u, 'second_souffle'); give(u, 'elan_cristallin');
  const type = creatures.speciesView('mousselin', false).typeId, wrong = SEALS.find(s => s.legacy && s.types && !s.types.includes(type));
  give(u, wrong.id);
  err(() => learn(u, a, 'second_souffle'), 'level'); err(() => learn(u, b, wrong.id), 'type'); err(() => learn(u, a, 'rempart_astral'), 'level'); err(() => learn(u, b, 'rempart_astral'), 'no_stock'); err(() => learn(u, a, 'zzz'), 'bad_seal');
  assert.throws(() => learn(u, stranger, 'frappe_fissurante')); assert.throws(() => seals.learn(u, { creatureUuid: a, sealId: 'frappe_fissurante' }), e => e.code === 'bad_request_id');
  assert.deepStrictEqual([seals.stockOf(u, 'frappe_fissurante'), seals.stockOf(u, 'second_souffle')], [2, 1]);
  const req = rid(), r = learn(u, a, 'frappe_fissurante', req); assert.strictEqual(r.result.left, 1); assert.strictEqual(learn(u, a, 'frappe_fissurante', req).duplicate, true); assert.strictEqual(seals.stockOf(u, 'frappe_fissurante'), 1);
  err(() => learn(u, b, 'frappe_fissurante', req), 'request_reused'); err(() => learn(u, a, 'frappe_fissurante'), 'known');
  learn(u, b, 'frappe_fissurante'); assert.strictEqual(seals.stockOf(u, 'frappe_fissurante'), 0, 'un double sert à un autre Digling');
  assert.strictEqual(seals.abilityOf(a), null, 'apprendre ne change pas la capacité active');
  assert.throws(() => c().prepare('DELETE FROM seal_ledger').run(), 'registre en ajout seul'); assert.throws(() => c().prepare('DELETE FROM seal_skills').run(), 'compétence permanente');
  const sum = c().prepare('SELECT seal_id, SUM(delta) n FROM seal_ledger WHERE user_id = ? GROUP BY seal_id').all(u); for (const x of sum) assert.strictEqual(x.n, seals.stockOf(u, x.seal_id));
});

test('choisir : seulement ce qui est appris, retour au natal, refusé en combat, en expédition ou au camp ; combat figé au départ', () => {
  const u = newUser(), a = digling(u); give(u, 'frappe_fissurante', 2); err(() => equip(u, a, 'frappe_fissurante'), 'unknown_skill'); learn(u, a, 'frappe_fissurante'); equip(u, a, 'frappe_fissurante');
  assert.strictEqual(seals.abilityOf(a).mult, 1.5);
  caves._setNow(() => clock); previews.updateSettings('wild_caves', { mode: 'public', go: 'GO', note: 'test 232' });
  assert.strictEqual(caves.playerView(u).fighters.find(f => f.uuid === a).ability.id, 'frappe_fissurante');
  const stage = caves.playerView(u).caves[0].stages[0].id; caves.start(u, { caveId: 'calcaire', stageId: stage, creatureUuid: a, requestId: rid() });
  let b = caves.playerView(u).battle; assert.strictEqual(b.me.skillId, 'frappe_fissurante'); assert.strictEqual(b.me.ability.id, 'frappe_fissurante'); const skill = b.forecast.skill;
  err(() => equip(u, a, null), 'busy_fight'); const free = digling(u); learn(u, free, 'frappe_fissurante'); assert.strictEqual(seals.stockOf(u, 'frappe_fissurante'), 0);
  seals.updateSettings({ seals: { frappe_fissurante: { effect: { mult: 4 } } } }); assert.strictEqual(caves.playerView(u).battle.forecast.skill, skill, 'réglage sans effet sur un combat en cours');
  seals.updateSettings({ seals: { frappe_fissurante: { effect: { mult: 1.5 } } } });
  previews.updateSettings('seals', { mode: 'off' }); b = caves.playerView(u).battle; assert.strictEqual(b.forecast.skill, skill, 'fermeture : le combat en cours se finit à l\'identique'); assert.strictEqual(seals.abilityOf(a), null, 'puis talent natal');
  previews.updateSettings('seals', { mode: 'public', go: 'GO', note: 'test 232' }); assert.strictEqual(seals.abilityOf(a).id, 'frappe_fissurante', 'rien de perdu');
  for (let i = 0; i < 60; i++) { b = caves.playerView(u).battle; if (!b) break; caves.turn(u, { battleUuid: b.uuid, turn: b.turn, action: b.cooldown <= 0 ? 'skill' : b.forecast.intent === 'smash' ? 'guard' : 'attack' }); }
  assert.strictEqual(caves.playerView(u).battle, null); equip(u, a, null); assert.strictEqual(seals.abilityOf(a), null);
  const training = require('../server/training');
  for (const [mod, fn, fake, code] of [[explore, 'isAway', () => true, 'busy_away'], [training, 'busyMs', () => 5, 'busy_camp']]) {
    const real = mod[fn]; assert.strictEqual(typeof real, 'function'); mod[fn] = fake; give(u, 'second_souffle');
    try { err(() => equip(u, a, 'frappe_fissurante'), code); err(() => learn(u, digling(u, 'mousselin', 4), 'second_souffle'), code); } finally { mod[fn] = real; }
  }
  equip(u, free, 'frappe_fissurante'); seals.updateSettings({ seals: { frappe_fissurante: { enabled: false } } }); assert.strictEqual(seals.abilityOf(free), null, 'sceau en pause'); err(() => equip(u, free, 'frappe_fissurante'), 'seal_off'); seals.updateSettings({ seals: { frappe_fissurante: { enabled: true } } });
});

test('revente : prix confirmé, stock et pièces dans la même écriture, une seule fois ; main du jeu exigée', () => {
  const u = newUser(); give(u, 'ronce_vive', 3); const sell = (o, mw = () => true) => seals.sell(u, { sealId: 'ronce_vive', qty: 2, unitCoins: 2500, requestId: rid(), ...o }, { mayWrite: mw });
  err(() => sell({}, () => false), 'not_controller'); err(() => sell({ unitCoins: 1 }), 'price_changed'); err(() => sell({ qty: 4 }), 'no_stock'); err(() => sell({ qty: 0 }), 'bad_qty'); err(() => sell({ qty: 1.5 }), 'bad_qty');
  assert.strictEqual(cents(u), 10_000); assert.strictEqual(seals.stockOf(u, 'ronce_vive'), 3);
  const req = rid(), r = sell({ requestId: req }); assert.strictEqual(r.result.coins, 5000); assert.strictEqual(r.newCoinsCents, 510_000); assert.strictEqual(cents(u), 510_000); assert.strictEqual(seals.stockOf(u, 'ronce_vive'), 1);
  assert.strictEqual(sell({ requestId: req }).duplicate, true); assert.strictEqual(cents(u), 510_000);
  assert.strictEqual(JSON.parse(db.getUserSave(u).data).gems, 5, 'rien d\'autre ne change');
});

test('réglages : bornes, type d\'effet fixe, aucun changement = aucune version ; vue du panel', () => {
  for (const bad of [{ drop: { dailyMax: 999 } }, { drop: { chances: { commun: -1 } } }, { prices: { rare: 1.5 } }, { seals: { ronce_vive: { effect: { heal: 20 } } } }, { seals: { zzz: {} } }, { seals: { ronce_vive: { effect: { mult: 99 } } } }]) err(() => seals.updateSettings(bad), 'bad_setting');
  assert.strictEqual(seals.updateSettings({}).changed, false); assert.strictEqual(seals.updateSettings({ intro: { depth: 45 } }).changed, true); assert.strictEqual(seals.settings().intro.depth, 45); seals.updateSettings({ intro: { depth: 40 } });
  const a = seals.adminView(); assert.strictEqual(a.seals.length, SEALS.length); assert.ok(a.recent.length && a.blocks > 0);
});

const trialRun = (a, u, body = {}) => ST.trial.run(a, u, { requestId: rid(), ...body });
function trialFight(u) {
  trialRun('fight', u); const b0 = ST.view(u).battle; let last;
  for (let i = 0; i < 40; i++) { const b = ST.view(u).battle; if (!b) return last; last = trialRun('turn', u, { n: b0.n, turn: b.turn, action: b.cooldown <= 0 ? 'skill' : b.forecast.intent === 'smash' ? 'guard' : 'attack' }); }
  assert.fail('combat trop long');
}
test('essai rapide : bloc, sceau, deux combats comparés ; base entière inchangée pour un compte standard et lody', () => {
  for (const u of [other, lody]) {
    trialRun('reset', u); const before = fingerprint();
    assert.strictEqual(ST.view(u).step, 'mine'); assert.throws(() => trialRun('fight', u)); trialRun('find', u); assert.throws(() => trialRun('find', u)); trialRun('learn', u); trialRun('pick', u, { ability: 'native' });
    trialFight(u); const v = ST.view(u); assert.ok(v.fights.native.won); assert.strictEqual(v.pick, 'learned'); trialFight(u);
    const d = ST.view(u); assert.strictEqual(d.step, 'done'); assert.ok(d.fights.learned.turns < d.fights.native.turns, 'la compétence apprise change vraiment le combat');
    trialRun('fight', u); const b = ST.view(u).battle; assert.throws(() => trialRun('turn', u, { n: b.n, turn: 9, action: 'attack' })); trialRun('reset', u); assert.strictEqual(ST.view(u).step, 'mine');
    assert.deepStrictEqual(fingerprint(), before);
  }
});

test('écrans : mêmes textes dans les quatre langues, aucun mot de bêta, effets lisibles', () => {
  const T = UI.DigSeals._txt, keys = Object.keys(T.fr);
  for (const l of ['en', 'nl', 'es']) assert.deepStrictEqual(Object.keys(T[l]), keys, l);
  for (const l of Object.keys(T)) for (const k of keys) { assert.ok(!/b[êe]ta|pilote/i.test(T[l][k]), k); assert.deepStrictEqual((T[l][k].match(/\{\w+\}/g) || []).sort(), (T.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`); }
  assert.match(UI.DigSeals.tr('disc_note'), /un Digling :/, 'nom collectif rempli'); assert.match(UI.DigSeals.tr('disc_go'), /Diglings/);
  for (const s of SEALS) { const t = UI.DigSeals.effectText(s.effect); assert.ok(t.length > 8 && t.length < 90 && !/undefined|NaN|\{/.test(t), t); }
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); assert.ok(html.indexOf('js/seals.js') > html.indexOf('js/quickTrial.js')); assert.ok(html.includes('css/seals.css'));
});
