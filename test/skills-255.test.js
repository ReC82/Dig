/**
 * #255 — compétences par emplacement : moteur (geste de base en recharge, une action par tour, effets bornés, garde d'un Digling lent), catalogue des neuf
 * affinités, choix sans doublon ni perte de l'ancien talent, combats de grotte et Épreuve figés, tirage inchangé en fréquence, panel ; essai isolé.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-skills-255-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db        = require('../server/db');
const previews  = require('../server/previews');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');
const caves     = require('../server/wildCave');
const survival  = require('../server/survival');
const seals     = require('../server/seals');
const ST        = require('../server/skillTrial');
const Combat    = require('../server/wildCaveCombat');
const Core      = require('../server/survivalCore');
const { SEALS, RARITIES, DEFAULTS, LIMITS } = require('../server/sealData');
const UI        = require('../public/js/seals').DigSeals;
const PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex'), by = id => SEALS.find(s => s.id === id);
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let seq = 0, lody, other;

function newUser(name = `s255_${++seq}`) {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 100, coinsCents: 10_000, coinSub: 0, walletV: 2, gems: 5, stats: {} }));
  return id;
}
const STATS = { hp: 80, atk: 11, def: 10, shield: 8, speed: 12 };
function digling(uid, level = 5, speciesId = 'mousselin') {
  const egg = crypto.randomUUID(), uuid = crypto.randomUUID(), n = c().prepare('SELECT COUNT(*) n FROM creature_eggs').get().n + 1;
  c().prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', ?, ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, speciesId, n, uid, uid, uuid);
  c().prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level) VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'commun', 'normal', ?, '{\"active\":[],\"passive\":[]}', 100, 100, 0, ?)")
    .run(uuid, egg, speciesId, n, uid, uid, JSON.stringify(STATS), level);
  return uuid;
}
const teach = (u, a, ...ids) => { for (const id of ids) { db.runTransaction(() => seals.grant(u, id, 'survival', rid())); seals.learn(u, { creatureUuid: a, sealId: id, requestId: rid() }); } };
const equip = (u, a, slot, sealId) => seals.equip(u, { creatureUuid: a, slot, sealId, requestId: rid() });
const picks = (u, a) => seals.playerView(u).creatures[a].slots;
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${name === 'preview_sandbox_state' ? " WHERE feature_key <> 'skills_trial'" : ''}`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  db.initDb(); require('./helpers/free-plays')(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); require('../server/monuments').init(); require('../server/gemLedger').init(); require('../server/village').init(); creatures.init(); explore.init(); require('../server/iconStudio').init(); seals.init(); seals.init(); caves.init(); survival.init(); require('../server/training').init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  if (!c().prepare("SELECT 1 FROM seasons WHERE status = 'active'").get()) c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run();
  for (const k of ['inventory', 'village', 'creatures', 'training', 'seals', 'wild_caves', 'survival']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 255' });
  lody = newUser('lody'); other = newUser('voisin');
});

const ME = { hp: 100, atk: 12, def: 12, shield: 0, speed: 12 }, FOE = { hp: 500, atk: 12, def: 10, shield: 0, speed: 8, pattern: ['strike'] };
const fx = id => ({ id, ...by(id).effect });
const fight = (me, foe = FOE, over = {}) => ({ me, foe, st: { ...Combat.begin(me, foe), ...over } });

test('catalogue : 24 sceaux, une attaque et une protection au moins pour chacune des neuf affinités, effets bornés, images, quatre langues', () => {
  assert.strictEqual(SEALS.length, 24); assert.strictEqual(new Set(SEALS.map(s => s.id)).size, 24); assert.strictEqual(new Set(SEALS.map(s => s.names.fr)).size, 24);
  const types = creatures.types().map(t => t.id).filter(t => t !== 'esprit'); assert.strictEqual(types.length, 9);
  for (const kind of ['attack', 'guard', 'support']) assert.ok(SEALS.some(s => s.kind === kind && !s.types), `${kind} : universel, seul choix du type Esprit (#292)`);
  for (const t of types) for (const kind of ['attack', 'guard']) {
    assert.ok(SEALS.some(s => s.element === t && s.kind === kind) || (t === 'cristal' && kind === 'guard'), `${t} ${kind}`);   // Cristal : Voile minéral, Écran conducteur et Rempart astral
    assert.ok(SEALS.some(s => s.kind === kind && s.types?.includes(t)), `${t} : ${kind} compatible`);
  }
  for (const kind of ['attack', 'guard']) assert.ok(new Set(SEALS.filter(s => s.kind === kind).map(s => s.rarity)).size >= 4); assert.strictEqual(SEALS.filter(s => s.kind === 'support').length, 3);
  for (const s of SEALS) {
    if (s.element) assert.ok(s.types.includes(s.element), s.id);
    for (const [k, v] of Object.entries(s.effect)) { const [lo, hi] = LIMITS.effect[k]; assert.ok(v >= lo && v <= hi, `${s.id}.${k}`); }
    assert.ok(Math.max(s.effect.wardTurns ?? 0, s.effect.thornsTurns ?? 0) <= s.effect.cooldown, `${s.id} : jamais permanent`);
    if (s.effect.heal) assert.ok(s.effect.uses, `${s.id} : soin compté`);
    for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(s.names[l] && s.texts[l].length > 20, `${s.id} ${l}`);
    const f = path.join(PUB, s.image); assert.ok(fs.existsSync(f) && fs.statSync(f).size < 40_000, s.image);
    const t = UI.effectText(s.effect, s.kind); assert.ok(t.length > 8 && t.length < 90 && !/undefined|NaN|\{|f_/.test(t), t);
  }
  assert.strictEqual(new Set(SEALS.map(s => UI.effectText(s.effect, s.kind))).size, 24, 'aucun doublon d\'effet');
});

test('moteur : compétence prête à la place du geste normal, geste normal en recharge, une seule action par tour, rien d\'autre ne change', () => {
  const plain = fight(ME), base = Combat.forecast(plain.st, ME, FOE); assert.ok(!('slots' in base) && !('cds' in plain.st), 'sans compétence : état et annonce d\'avant');
  const me = { ...ME, strike: { id: 'a', mult: 2, first: 0, cooldown: 3 }, cover: { id: 'g', ward: 0.2, wardTurns: 1, first: 0, cooldown: 2 } }, x = fight(me);
  const f = Combat.forecast(x.st, me, FOE); assert.strictEqual(f.attack, f.slots.attack.damage); assert.ok(f.attack > base.attack); assert.ok(f.guarded < base.guarded);
  let r = Combat.play(x.st, 'attack', me, FOE); assert.deepStrictEqual(r.events.filter(e => e.who === 'me').map(e => [e.act, e.ability]), [['attack', 'a']], 'un geste');
  assert.deepStrictEqual(r.state.cds, { attack: 3, guard: 0 }); const g = Combat.forecast(r.state, me, FOE); assert.strictEqual(g.slots.attack, null); assert.strictEqual(g.attack, base.attack, 'coup normal en recharge');
  r = Combat.play(r.state, 'attack', me, FOE); assert.strictEqual(r.events.find(e => e.who === 'me').ability, undefined); assert.strictEqual(r.state.cds.attack, 2);
  r = Combat.play(r.state, 'guard', me, FOE); assert.deepStrictEqual(r.state.cds, { attack: 0, guard: 2 }, 'se protéger accélère les autres recharges');
  assert.strictEqual(Combat.forecast(r.state, me, FOE).guarded, base.guarded, 'garde normale en recharge');
  const legacy = { ...ME, ability: fx('rempart_astral') }, old = { ...Combat.begin(legacy, FOE), cooldown: 4, ward: 0.25, wardLeft: 2 }, o = Combat.play(old, 'attack', legacy, FOE).state;
  assert.strictEqual(o.wardLeft, 1); assert.ok(Combat.forecast(old, legacy, FOE).incoming < base.incoming, 'combat commencé avant la mise à jour : protection conservée');
});

test('moteur : garde spéciale valable même plus lent, jamais moins bonne que la garde normale ; protections sans multiplication ni prolongation', () => {
  const smash = { ...FOE, speed: 40, pattern: ['smash'] }, base = Combat.forecast(fight(ME, smash).st, ME, smash).guarded;
  for (const s of SEALS.filter(q => q.kind === 'guard')) {
    const me = { ...ME, cover: fx(s.id) }, x = fight(me, smash, { cds: { guard: 0 } }), f = Combat.forecast(x.st, me, smash), r = Combat.play(x.st, 'guard', me, smash);
    assert.ok(f.guarded <= base, s.id); assert.ok(r.state.hp >= 100 - f.guarded, `${s.id} : l'annonce dit vrai contre un plus rapide`);
  }
  const me = { ...ME, ability: { id: 't', ward: 0.3, wardTurns: 1, cooldown: 3 }, cover: { id: 'g', ward: 0.65, wardTurns: 3, first: 0, cooldown: 5 } }; let st = { ...Combat.begin(me, FOE), cooldown: 0 };
  st = Combat.play(st, 'guard', me, FOE).state; st = { ...st, cooldown: 0 }; const both = Combat.forecast(st, me, FOE); assert.strictEqual(both.ability.incoming, Combat.damage(12, 12, 0.3), 'la plus forte seule'); st = Combat.play(st, 'skill', me, FOE).state;
  assert.strictEqual(Combat.forecast(st, me, FOE).incoming, Combat.damage(12, 12, 0.65), 'la protection courte ne prête pas sa force à la longue');
});

test('moteur : chaque nouvel effet est réel, conditionnel et borné', () => {
  const dmg = (id, foe = FOE, over = {}, slot = 'strike') => { const me = { ...ME, [slot]: fx(id) }, x = fight(me, foe, { cds: { attack: 0, guard: 0 }, cooldown: 0, ...over }); return { me, x, f: Combat.forecast(x.st, me, foe), r: () => Combat.play(x.st, slot === 'strike' ? 'attack' : slot === 'cover' ? 'guard' : 'skill', me, foe) }; };
  assert.ok(dmg('heurt_argile', { ...FOE, pattern: ['gather'] }).f.attack > 1.5 * dmg('heurt_argile').f.attack); assert.ok(dmg('flamme_forge', FOE, { hp: 50 }).f.attack > 1.5 * dmg('flamme_forge', FOE, { hp: 51 }).f.attack);
  assert.ok(dmg('rayon_prismatique', FOE, { foeHp: 160 }).f.attack > 1.7 * dmg('rayon_prismatique').f.attack);
  const wall = { ...FOE, shield: 500 }; assert.ok(dmg('arc_profondeurs', wall).r().state.foeHp < 500); assert.strictEqual(dmg('eclat_schiste', wall).r().state.foeHp, 500);
  const fast = { ...FOE, speed: 40 }; assert.strictEqual(dmg('rafale_cisaillante', fast).r().events[0].who, 'me'); assert.strictEqual(dmg('eclat_schiste', fast).r().events[0].who, 'foe'); assert.strictEqual(dmg('rafale_cisaillante', fast).r().state.swiftLeft, 0, 'un seul tour');
  let t = dmg('tourbillon_garde', fast, {}, 'cover').r().state; for (const who of ['me', 'me', 'foe']) { assert.strictEqual(Combat.forecast(t, ME, fast).first, who); t = Combat.play(t, 'attack', ME, fast).state; }
  // Concentration : le prochain coup seulement, produit borné
  const con = dmg('concentration', FOE, {}, 'ability'), s1 = con.r().state; assert.strictEqual(s1.foeHp, 500); const hit = Combat.forecast(s1, con.me, FOE).attack; assert.strictEqual(hit, Combat.damage(12, 10, 2.6)); const s2 = Combat.play(s1, 'attack', con.me, FOE).state; assert.strictEqual(s2.foeHp, 500 - hit); assert.strictEqual(s2.focus, undefined); assert.ok(Combat.play(s1, 'guard', con.me, FOE).state.focus, 'conservé en gardant');
  const top = { ...ME, strike: { id: 'z', mult: 4, cooldown: 3 } }; assert.strictEqual(Combat.forecast({ ...Combat.begin(top, FOE), focus: 3 }, top, FOE).attack, Combat.damage(12, 10, Combat.RULES.multCap), 'jamais au-delà du plafond');
  // Bouclier plafonné, soin compté, recharges avancées
  assert.strictEqual(dmg('carapace_givre', FOE, {}, 'cover').f.slots.guard.shield, 14); assert.strictEqual(dmg('carapace_givre', FOE, { shield: 25 }, 'cover').f.slots.guard.shield, 5); assert.strictEqual(dmg('carapace_givre', FOE, { shield: 60 }, 'cover').r().state.shield < 60, true, 'jamais retiré, jamais ajouté au-delà');
  const bark = dmg('manteau_ecorce', FOE, { hp: 50 }, 'cover'); let b = bark.r().state; assert.deepStrictEqual(b.usedBy, { guard: 1 }); b = Combat.play({ ...b, cds: { guard: 0 } }, 'guard', bark.me, FOE).state; assert.strictEqual(Combat.ready({ ...b, cds: { guard: 0 } }, bark.me, 'guard'), false); assert.doesNotThrow(() => Combat.play({ ...b, cds: { guard: 0 } }, 'guard', bark.me, FOE), 'la garde normale reste');
  const wave = { ...ME, strike: fx('onde_cavernes'), cover: fx('garde_profonde') }; assert.deepStrictEqual(Combat.play({ ...Combat.begin(wave, FOE), cooldown: 5, cds: { attack: 0, guard: 5 } }, 'attack', wave, FOE).state.cds, { attack: 3, guard: 3 });
  assert.ok(dmg('couronne_braises', FOE, {}, 'cover').r().events.some(e => e.act === 'thorns' && e.damage > 0));
});

test('choisir : trois emplacements, refus clairs, une compétence jamais à deux places, ancien talent conservé', () => {
  const u = newUser(), a = digling(u); teach(u, a, 'frappe_fissurante', 'ronce_vive', 'garde_profonde', 'concentration', 'manteau_ecorce');
  seals.equip(u, { creatureUuid: a, sealId: 'frappe_fissurante', requestId: rid() });   // appel d'avant #255 : le talent
  assert.deepStrictEqual(picks(u, a), { attack: null, guard: null, talent: 'frappe_fissurante' });
  equip(u, a, 'attack', 'ronce_vive'); equip(u, a, 'guard', 'garde_profonde'); assert.deepStrictEqual(picks(u, a), { attack: 'ronce_vive', guard: 'garde_profonde', talent: 'frappe_fissurante' });
  equip(u, a, 'attack', 'frappe_fissurante'); assert.deepStrictEqual(picks(u, a), { attack: 'frappe_fissurante', guard: 'garde_profonde', talent: null }, 'déplacée, talent natal de retour');
  equip(u, a, 'talent', 'frappe_fissurante'); assert.deepStrictEqual(picks(u, a), { attack: null, guard: 'garde_profonde', talent: 'frappe_fissurante' });
  for (const [slot, id] of [['guard', 'ronce_vive'], ['attack', 'concentration'], ['talent', 'garde_profonde'], ['zzz', 'ronce_vive']]) err(() => equip(u, a, slot, id), 'bad_slot'); err(() => equip(u, a, 'attack', 'eclat_schiste'), 'unknown_skill');
  equip(u, a, 'talent', 'concentration'); equip(u, a, 'guard', null); assert.deepStrictEqual(picks(u, a), { attack: null, guard: null, talent: 'concentration' });
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM seal_skills WHERE creature_uuid = ?').get(a).n, 5, 'aucune compétence perdue');
  db.runTransaction(() => seals.grant(u, 'arc_profondeurs', 'survival', rid())); err(() => seals.learn(u, { creatureUuid: a, sealId: 'arc_profondeurs', requestId: rid() }), 'type'); assert.strictEqual(seals.stockOf(u, 'arc_profondeurs'), 1, 'refus sans débit');
  const req = rid(), o = { creatureUuid: a, slot: 'guard', sealId: 'manteau_ecorce', requestId: req }; seals.equip(u, o); assert.strictEqual(seals.equip(u, o).duplicate, true);
});

test('grotte et Épreuve : mêmes effets, figés au départ avec leur version ; aucun changement pendant le combat ; fermeture sans perte', () => {
  const u = newUser(), a = digling(u), b = digling(u); for (const x of [a, b]) { teach(u, x, 'frappe_fissurante', 'garde_profonde', 'concentration'); equip(u, x, 'attack', 'frappe_fissurante'); equip(u, x, 'guard', 'garde_profonde'); equip(u, x, 'talent', 'concentration'); }
  const stage = caves.playerView(u).caves[0].stages[0].id; caves.start(u, { caveId: 'calcaire', stageId: stage, creatureUuid: a, requestId: rid() }); survival.start(u, { creatureUuid: b, requestId: rid() });
  const p = JSON.parse(c().prepare('SELECT params FROM wild_cave_battles WHERE creature_uuid = ?').get(a).params), q = JSON.parse(c().prepare('SELECT params FROM survival_runs WHERE creature_uuid = ?').get(b).params);
  for (const k of ['strike', 'cover', 'ability']) assert.deepStrictEqual(p.me[k], q.me[k], k); assert.strictEqual(p.sealsVersion, seals.settings().version); assert.strictEqual(q.sealsVersion, p.sealsVersion);
  let v = caves.playerView(u).battle; assert.deepStrictEqual([v.me.strike.id, v.me.cover.id, v.me.ability.id], ['frappe_fissurante', 'garde_profonde', 'concentration']); assert.ok(v.me.strike.names.fr && v.cds); const r = survival.playerView(u).run.battle; assert.strictEqual(r.me.cover.id, 'garde_profonde'); assert.ok(r.forecast.slots.guard);
  for (const x of [a, b]) err(() => equip(u, x, 'attack', null), 'busy_fight');
  const guarded = v.forecast.guarded; seals.updateSettings({ seals: { garde_profonde: { effect: { ward: 1 } } } }); assert.strictEqual(caves.playerView(u).battle.forecast.guarded, guarded); seals.updateSettings({ seals: { garde_profonde: { effect: { ward: 0.2 } } } });
  previews.updateSettings('seals', { mode: 'off' }); assert.strictEqual(caves.playerView(u).battle.forecast.guarded, guarded); assert.deepStrictEqual(seals.loadoutOf(a), {}); previews.updateSettings('seals', { mode: 'public', go: 'GO', note: 'test 255' }); assert.ok(seals.loadoutOf(a).strike);
  for (let i = 0; i < 60 && (v = caves.playerView(u).battle); i++) caves.turn(u, { battleUuid: v.uuid, turn: v.turn, action: v.forecast.intent === 'smash' ? 'guard' : 'attack' }); assert.strictEqual(caves.playerView(u).battle, null);
  let n = 0; for (let x; n < 200 && (x = survival.playerView(u).run); n++) { if (x.phase === 'fight') survival.turn(u, { runUuid: x.uuid, wave: x.wave, turn: x.battle.turn, action: x.battle.forecast.intent === 'smash' ? 'guard' : 'attack' }); else survival.next(u, { runUuid: x.uuid, wave: x.wave, ...(x.phase === 'choice' ? { choice: 'heal' } : {}) }); } assert.ok(n < 200, 'une épreuve finit toujours');
  equip(u, a, 'attack', null);
});

test('équilibre : la meilleure panoplie aide sans rendre invincible, une légendaire n\'écrase pas une commune', () => {
  const sim = require('../tools/balance/skills-255-sim'), w = ids => sim.waves(sim.digling(1), sim.build(ids)), base = w([]), all = SEALS.map(s => [s, w([s.id])]);
  for (const [s, n] of all) assert.ok(n >= base - 2 && n <= base + 4, `${s.id} : ${n} vagues contre ${base}`);
  for (const ids of [['rayon_prismatique', 'rempart_astral', 'second_souffle'], ['arc_profondeurs', 'ecran_conducteur', 'elan_echo'], ['elan_cristallin', 'carapace_givre', 'talent:rempart_astral'], ['aiguille_polaire', 'voute_glaise', 'talent:rempart_astral']]) { const n = w(ids); assert.ok(n > base && n <= base + 6, `${ids} : ${n}`); }
  assert.ok(sim.waves(sim.digling(10), sim.build(['elan_cristallin', 'carapace_givre', 'talent:rempart_astral'])) < 40);
});

test('trouvailles : même fréquence totale, rareté tirée d\'abord ; les sceaux utiles au joueur sont favorisés, un poids nul exclut', () => {
  const run = weightOf => { let seed = 7, n = 0, fit = 0; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 60_000; i++) { const id = seals.roll(DEFAULTS.drop, SEALS, 600, r, weightOf); if (id) { n++; if (!by(id).types || by(id).types.includes('nature')) fit++; } } return { n, pct: fit / n }; };
  const a = run(), b = run(s => (!s.types || s.types.includes('nature') ? DEFAULTS.drop.fitBoost : 1)), expected = 60_000 * RARITIES.reduce((t, r) => t + DEFAULTS.drop.chances[r], 0) / 1e6;
  for (const x of [a, b]) assert.ok(Math.abs(x.n - expected) < 0.08 * expected, `${x.n} pour ${expected}`); assert.ok(b.pct > a.pct + 0.1);
  assert.deepStrictEqual(DEFAULTS.drop.chances, { commun: 12_000, 'peu-commun': 7_000, rare: 4_000, epique: 1_200, legendaire: 400 }); assert.strictEqual(DEFAULTS.drop.dailyMax, 4);
  assert.strictEqual(seals.roll(DEFAULTS.drop, SEALS.map(s => ({ ...s, weight: s.id === 'rempart_astral' ? 0 : 1 })), 600, () => 0), 'rayon_prismatique');
});

test('panel : affinités, rareté, poids, effets bornés ; aperçu sans écriture ; version et journal', () => {
  const bad = x => err(() => seals.updateSettings({ seals: { voute_glaise: x } }), 'bad_setting');
  bad({ types: ['plasma'] }); bad({ types: [] }); bad({ rarity: 'mythique' }); bad({ weight: -1 }); bad({ effect: { cooldown: 2 } }); bad({ effect: { focus: 2 } }); bad({ effect: { ward: 0.05 } }); err(() => seals.updateSettings({ drop: { fitBoost: 99 } }), 'bad_setting');
  const v0 = seals.settings().version, dry = seals.updateSettings({ seals: { voute_glaise: { effect: { ward: 0.4 } } } }, { dryRun: true }); assert.strictEqual(dry.preview.voute_glaise.length, 4); assert.strictEqual(seals.settings().version, v0);
  const logs = () => c().prepare("SELECT COUNT(*) n FROM creature_audit WHERE action = 'seal_settings'").get().n, l0 = logs();
  seals.updateSettings({ seals: { voute_glaise: { types: ['feu'], rarity: 'rare', weight: 2 } } }); assert.strictEqual(seals.settings().version, v0 + 1); assert.strictEqual(logs(), l0 + 1);
  const u = newUser(), a = digling(u); db.runTransaction(() => seals.grant(u, 'voute_glaise', 'survival', rid())); err(() => seals.learn(u, { creatureUuid: a, sealId: 'voute_glaise', requestId: rid() }), 'type'); const x = seals.playerView(u).list[0]; assert.deepStrictEqual([x.rarity, x.price, x.types], ['rare', DEFAULTS.prices.rare, ['feu']]);
  seals.updateSettings({ seals: { voute_glaise: { types: null } } }); seals.learn(u, { creatureUuid: a, sealId: 'voute_glaise', requestId: rid() }); equip(u, a, 'guard', 'voute_glaise'); seals.updateSettings({ seals: { voute_glaise: { types: ['terre', 'roche', 'feu'], rarity: 'peu-commun', weight: 1 } } });
  assert.ok(seals.loadoutOf(a).cover, 'une compétence apprise le reste');
});

test('essai rapide : affinité, trois emplacements, combat ; base entière inchangée pour un compte standard et lody', () => {
  assert.ok(ST.applyOpening()); assert.ok(!ST.applyOpening()); assert.strictEqual(previews.settings('skills_trial').mode, 'test'); assert.throws(() => previews.updateSettings('skills_trial', { mode: 'public', go: 'GO', note: 'essai' }));
  for (const u of [other, lody]) {
    const run = (k, body = {}) => ST.trial.run(k, u, { requestId: rid(), ...body }), pet = () => ST.view(u).seals.creatures.essai; run('reset'); const before = fingerprint();
    assert.deepStrictEqual(pet().slots, { attack: 'frappe_fissurante', guard: 'garde_profonde', talent: null }); err(() => run('equip', { slot: 'attack', sealId: 'arc_profondeurs' }), 'type'); err(() => run('equip', { slot: 'guard', sealId: 'ronce_vive' }), 'bad_slot'); err(() => run('type', { typeId: 'zzz' }), 'bad_type');
    run('type', { typeId: 'foudre' }); run('equip', { slot: 'attack', sealId: 'arc_profondeurs' }); run('equip', { slot: 'guard', sealId: 'ecran_conducteur' }); run('equip', { slot: 'talent', sealId: 'frappe_fissurante' }); assert.deepStrictEqual(pet().slots, { attack: 'arc_profondeurs', guard: 'ecran_conducteur', talent: 'frappe_fissurante' });
    run('fight'); assert.strictEqual(ST.view(u).battle.forecast.first, 'foe', 'adversaire plus rapide : la garde se vérifie'); let seen = new Set(), i = 0;
    for (let b; i < 40 && (b = ST.view(u).battle); i++) { const x = run('turn', { n: b.n, turn: b.turn, action: b.forecast.intent === 'smash' ? 'guard' : b.cooldown <= 0 ? 'skill' : 'attack' }); for (const e of x.result.events) if (e.ability) seen.add(e.ability); }
    assert.deepStrictEqual([...seen].sort(), ['arc_profondeurs', 'ecran_conducteur', 'frappe_fissurante']); const f = ST.view(u).fights[0]; assert.ok(f.won && f.turns <= 12, JSON.stringify(f));
    run('type', { typeId: 'nature' }); assert.deepStrictEqual(pet().slots, { attack: null, guard: null, talent: 'frappe_fissurante' }, 'incompatible : geste normal'); run('reset'); assert.deepStrictEqual(fingerprint(), before);
  }
});

test('écrans : entrée de l\'essai seulement dans Paramètres → Bêta ; compteurs et cartes branchés', () => {
  const users = fs.readdirSync(path.join(PUB, 'js')).filter(f => f.endsWith('.js') && fs.readFileSync(path.join(PUB, 'js', f), 'utf8').includes('DigSkillTrial.open')); assert.deepStrictEqual(users, ['trialHub.js']);
  const index = fs.readFileSync(path.join(__dirname, '../server/index.js'), 'utf8'); assert.ok(index.indexOf("require('./skillTrial').register") < index.indexOf('Route inconnue'));
  const T = require('../public/js/wildCave')._txt; for (const l of ['fr', 'en', 'nl', 'es']) for (const k of ['a_first', 'special', 'sh_up', 'a_focus', 'st_swift', 'st_focus']) assert.ok(T[l][k], `${l}.${k}`);
});
