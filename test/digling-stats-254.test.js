/**
 * #254 — statistiques des Diglings par espèce et niveau : une formule, gains stricts à chaque niveau, fiche = moteur, aucune double progression, initiative
 * (ordre annoncé = ordre joué, égalité alternée, KO sans riposte, garde utile au plus lent), combats commencés avant inchangés, durée d'expédition propre à
 * chacun et figée au départ, réglages bornés et journalisés, coupure ; essai rapide isolé (base ENTIÈRE comparée, compte standard et lody).
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-stats-254-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db        = require('../server/db');
const previews  = require('../server/previews');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');
const caves     = require('../server/wildCave');
const Core      = require('../server/survivalCore');
const Combat    = require('../server/wildCaveCombat');
const Stats     = require('../server/diglingStats');
const ST        = require('../server/statsTrial');
const { TRIAL } = require('../server/wildCaveData');
const { DigStats } = require('../public/js/diglingStats');
const PUB = path.join(__dirname, '..', 'public'), MIN = 60_000, BASE = 30 * MIN, MAX = 10;
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const BIRTH = { hp: 80, atk: 11, def: 10, shield: 8, speed: 12 };
let clock = Date.now(), seq = 0, lody, other;

function newUser(name = `s254_${++seq}`) {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 100, coinsCents: 10_000, coinSub: 0, walletV: 2, gems: 5, stats: {} })); return id;
}
function digling(uid, { speciesId = 'mousselin', level = 1, stats = BIRTH } = {}) {
  const egg = crypto.randomUUID(), uuid = crypto.randomUUID(), n = c().prepare('SELECT COUNT(*) n FROM creature_eggs').get().n + 1;
  c().prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', ?, ?, 'admin', ?, ?, 'hatched', ?, 0)").run(egg, speciesId, n, uid, uid, uuid);
  c().prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level) VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'commun', 'normal', ?, '{\"active\":[],\"passive\":[]}', 100, 100, 0, ?)")
    .run(uuid, egg, speciesId, n, uid, uid, JSON.stringify(stats), level); return uuid;
}
const sp = id => creatures.speciesView(id, true), all = () => c().prepare('SELECT id FROM creature_species').all().map(r => sp(r.id));
const sheet = (u, id) => creatures.playerView(u).creatures.find(x => x.uuid === id);
const trip = id => c().prepare('SELECT * FROM creature_explorations WHERE creature_uuid = ? ORDER BY id DESC LIMIT 1').get(id);
function fingerprint() {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all())
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${name === 'preview_sandbox_state' ? " WHERE feature_key <> 'stats_trial'" : ''}`).all())).digest('hex');
  return out;
}

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); require('../server/monuments').init(); require('../server/gemLedger').init(); require('../server/village').init(); Stats.init(); require('../server/training').init(); creatures.init(); explore.init(); require('../server/iconStudio').init(); require('../server/seals').init(); caves.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  if (!c().prepare("SELECT 1 FROM seasons WHERE status = 'active'").get()) c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run();
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 254' });
  explore.updateSettings({ normal: { enabled: true }, go: 'GO', note: 'test 254' }); assert.ok(!explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205'))[0].error);   // récoltes de 30 min, comme en ligne
  lody = newUser('lody'); other = newUser('voisin'); ST.trial._setNow(() => clock);
});
test.after(() => ST.trial._setNow(null));

test('toutes les espèces : niveau 1 = naissance, PV, attaque, défense et initiative montent à CHAQUE niveau, bouclier fixe', () => {
  for (const x of all()) for (const k of [0.9, 1, 1.1]) {
    const birth = Object.fromEntries(Object.entries(x.stats).map(([s, v]) => [s, Math.round(v * k * 10) / 10])); let was = Stats.effective({ birth, level: 1, sp: x }); assert.deepStrictEqual(was, birth, x.id);
    for (let l = 2; l <= MAX; l++) { const now = Stats.effective({ birth, level: l, sp: x }); for (const s of ['hp', 'atk', 'def', 'speed']) assert.ok(now[s] > was[s], `${x.id} ${s} ${l}`); assert.strictEqual(now.shield, was.shield); was = now; }
  }
  const p = new Set(all().map(x => Stats.profileOf(x.stats))); assert.deepStrictEqual([...p].sort(), [...Stats.PROFILES].sort(), 'les quatre profils existent');
});

test('fiche = moteur : mêmes valeurs en grotte, gains affichés exacts, naissance jamais réécrite, rien de caché révélé', () => {
  const u = newUser(), a = digling(u, { level: 4 }), v = sheet(u, a), next = Stats.effective({ birth: BIRTH, level: 5, sp: sp('mousselin') });
  assert.deepStrictEqual(caves.fighterOf(a).stats, v.stats); for (const [k, n] of Object.entries(v.growth.next)) assert.ok(Math.abs(v.stats[k] + n - next[k]) < 0.051, k);
  assert.ok(Stats.PROFILES.includes(v.growth.profile)); assert.deepStrictEqual(JSON.parse(c().prepare('SELECT birth_stats b FROM creatures WHERE uuid = ?').get(a).b), BIRTH);
  const top = sheet(u, digling(u, { level: MAX })); assert.deepStrictEqual([sheet(u, top.uuid).growth.next, top.growth.tripNext], [null, null]);
  const raw = JSON.stringify(v); for (const x of all()) if (x.id !== 'mousselin') assert.ok(!raw.includes(`"${x.id}"`), 'aucune autre espèce dans la fiche');
});

test('initiative : l\'ordre annoncé est l\'ordre joué, égalité alternée, KO sans riposte', () => {
  const foe = { hp: 300, atk: 9, def: 8, shield: 0, speed: 12, pattern: ['strike'] };
  for (const [speed, want] of [[13, ['me', 'me', 'me', 'me']], [11, ['foe', 'foe', 'foe', 'foe']], [12, ['me', 'foe', 'me', 'foe']]]) {
    const me = { ...BIRTH, hp: 300, speed }; let st = Combat.begin(me, foe); const got = [];
    for (let i = 0; i < 4; i++) { const f = Combat.forecast(st, me, foe), r = Combat.play(st, 'attack', me, foe); assert.strictEqual(r.events[0].who, f.first); assert.strictEqual(r.events.length, 2, 'une action chacun'); got.push(f.first); st = r.state; }
    assert.deepStrictEqual(got, want);
  }
  const weak = { ...foe, hp: 1 }, fast = { ...BIRTH, speed: 13 }, r = Combat.play(Combat.begin(fast, weak), 'attack', fast, weak); assert.deepStrictEqual([r.events.length, r.state.hp, r.state.outcome], [1, BIRTH.hp, 'won']);
  const slow = { ...BIRTH, hp: 1, shield: 0, speed: 1 }, r2 = Combat.play(Combat.begin(slow, foe), 'attack', slow, foe); assert.deepStrictEqual([r2.events.length, r2.state.foeHp, r2.state.outcome], [1, 300, 'lost']);
});

test('plus lent : garde, protection apprise et soin gardent toute leur valeur ; la posture se montre avant le coup', () => {
  const foe = { hp: 300, atk: 20, def: 8, shield: 0, speed: 20, pattern: ['strike'] }, lost = (speed, action, ability) => { const me = { ...BIRTH, shield: 0, speed, ...(ability && { ability }) }, st = { ...Combat.begin(me, foe), cooldown: 0 }, r = Combat.play(st, action, me, foe); return [me.hp - r.state.hp, r.events[0].who]; };
  assert.strictEqual(lost(1, 'guard')[0], lost(40, 'guard')[0]); assert.strictEqual(lost(1, 'guard')[1], 'me'); assert.ok(lost(1, 'guard')[0] < lost(1, 'attack')[0] / 2);
  const ward = { id: 't', ward: 0.4, wardTurns: 2, cooldown: 3 }; assert.strictEqual(lost(1, 'skill', ward)[0], lost(40, 'skill', ward)[0]);
  const heal = { id: 't', heal: 30, cooldown: 3 }, me = { ...BIRTH, shield: 0, speed: 1, ability: heal }, st = { ...Combat.begin(me, foe), cooldown: 0, hp: 60 }, r = Combat.play(st, 'skill', me, foe); assert.ok(r.events.find(e => e.who === 'me').heal > 0 && r.state.hp > 0);
});

test('combats commencés avant : règles figées, ancien ordre et anciens chiffres ; Survie sans double progression', () => {
  const foe = { hp: 60, atk: 9, def: 8, shield: 0, speed: 12, pattern: ['strike', 'shell'] }; let st = Combat.begin(BIRTH, foe, Combat.LEGACY);
  for (let i = 0; i < 4 && !st.outcome; i++) { const r = Combat.play(st, 'attack', BIRTH, foe, Combat.LEGACY); assert.strictEqual(r.events[0].who, 'me', 'ancienne égalité : le joueur'); st = r.state; }
  assert.strictEqual(Core.rulesOf({}), Combat.LEGACY); assert.strictEqual(Core.rulesOf({ combat: Combat.RULES }), Combat.RULES);
});

test('durée d\'expédition : une formule, à la seconde, plafonnée, plancher 25 min ; charge prévue sans effet aujourd\'hui', () => {
  assert.strictEqual(Stats.tripMs(BASE), BASE); assert.strictEqual(Stats.tripMs(BASE, 20), 25 * MIN); assert.strictEqual(Stats.tripMs(BASE, 500), 25 * MIN); assert.strictEqual(Stats.tripMs(BASE, 0, 10), 33 * MIN);
  assert.strictEqual(Stats.tripMs(BASE, 10, 10), BASE); for (const x of all()) {
    let was = Infinity; for (let l = 1; l <= MAX; l++) { const v = Stats.speedAt(x, l), ms = Stats.tripMs(BASE, v); assert.ok(v <= 20 && (l > 1 || v <= 5)); assert.ok(ms % 1000 === 0 && ms >= 25 * MIN && ms < was, x.id); was = ms; }
  }
});

test('départ réel : durée de la fiche, figée ; niveau gagné ou réglage changé en route sans effet ; énergie inchangée', () => {
  const u = newUser(), a = digling(u, { level: 6 }), ms = explore.tripFacts(a).ms; assert.strictEqual(sheet(u, a).exploration.rules.durationMs, ms); assert.strictEqual(sheet(u, a).exploration.rules.durationMinutes, 30);
  explore.depart(u, { creatureUuid: a, zoneId: 'lisiere', requestId: rid() }); const r = trip(a); assert.deepStrictEqual([r.ends_ms - r.started_ms, r.stamina_cost], [ms, explore.settings().normal.staminaCost]);
  c().prepare('UPDATE creatures SET level = 9 WHERE uuid = ?').run(a); Stats.updateSettings({ trip: { perLevel: 0 } }); assert.deepStrictEqual(trip(a), r); Stats.updateSettings(Stats.DEFAULTS); assert.ok(explore.tripFacts(a).ms < ms);
});

test('réglages : bornes, espèce imposée puis rendue, version et journal ; progression coupée = valeurs de naissance et 30 min', () => {
  for (const bad of [{ growth: { robuste: { hp: 99 } } }, { growth: { x: {} } }, { growth: { agile: { shield: 1 } } }, { initiative: -1 }, { initiative: null }, { trip: { max: 21 } }, { trip: { base: { zzz: 1 } } }, { trip: { zzz: 1 } }, { species: { zzz: {} } }, { species: { mousselin: { profile: 'x' } } }, { enabled: 1 }]) err(() => Stats.updateSettings(bad), 'bad_setting');
  const v = Stats.settings().version; assert.strictEqual(Stats.updateSettings({ initiative: Stats.settings().initiative }).changed, false);
  assert.strictEqual(Stats.updateSettings({ species: { mousselin: { profile: 'offensif', trip: 5 } } }, { actor: 'admin (t)' }).changed, true); assert.strictEqual(Stats.settings().version, v + 1); assert.strictEqual(Stats.speedAt(sp('mousselin'), 1), 5);
  const d = Stats.adminView(), row = d.species.find(x => x.id === 'mousselin'); assert.deepStrictEqual([row.profile, d.levels, d.recent[0].actor], ['offensif', [1, 5, 10], 'admin (t)']); assert.ok(row.at[2].tripMs < row.at[0].tripMs);
  Stats.updateSettings({ species: { mousselin: null } }); assert.deepStrictEqual(Stats.settings().species, {});
  Stats.updateSettings({ enabled: false }); const u = newUser(), a = digling(u, { level: 8 }); assert.deepStrictEqual(caves.fighterOf(a).stats, BIRTH); assert.strictEqual(explore.tripFacts(a).ms, BASE); assert.strictEqual(sheet(u, a).growth, null); Stats.updateSettings({ enabled: true });
});

test('200 Diglings : vue complète rapide', () => { const u = newUser(); for (let i = 0; i < 200; i++) digling(u, { level: 1 + i % MAX }); creatures.playerView(u); const t = Date.now(); creatures.playerView(u); assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`); });

test('essai rapide : ouverture unique, niveau, trois combats, course ; valeurs du vrai jeu ; base entière inchangée (compte standard et lody)', () => {
  const run = (k, u, body = {}) => ST.trial.run(k, u, { requestId: rid(), ...body }); err(() => ST.view(other), 'preview_off'); assert.ok(ST.applyOpening()); assert.ok(!ST.applyOpening()); assert.strictEqual(previews.settings('stats_trial').mode, 'test');
  assert.throws(() => previews.updateSettings('stats_trial', { mode: 'public', go: 'GO', note: 'essai' }));
  for (const u of [other, lody]) {
    run('reset', u); const before = fingerprint(), loan = sp(TRIAL.loanSpeciesId);
    for (const l of [1, 5, 10]) { run('level', u, { level: l }); const v = ST.view(u); assert.deepStrictEqual(v.digling.stats, Stats.effective({ birth: loan.stats, level: l, sp: loan })); assert.strictEqual(v.tripMs, Stats.tripMs(BASE, Stats.speedAt(loan, l))); }
    err(() => run('level', u, { level: 3 }), 'bad_level'); err(() => run('fight', u, { rival: 'x' }), 'bad_rival'); err(() => run('leave', u), 'stale');
    for (const [rival, first] of [['slow', 'me'], ['fast', 'foe'], ['tie', 'me']]) {
      run('fight', u, { rival }); err(() => run('race', u), 'stale'); let n = 0;
      for (let v = ST.view(u); v.battle; v = ST.view(u)) {
        const b = v.battle, f = b.forecast; if (rival !== 'tie' || b.turn % 2) assert.strictEqual(f.first, first); else assert.strictEqual(f.first, 'foe');
        run('turn', u, { n: b.n, turn: b.turn, action: f.intent === 'smash' ? 'guard' : b.cooldown <= 0 ? 'skill' : 'attack' }); assert.ok(++n < 40);
      }
      assert.ok(ST.view(u).fights[rival].won, rival);
    }
    run('race', u); const j = ST.view(u).job; assert.ok(j.runs[1].endsAt < j.runs[0].endsAt && j.endsAt - j.startedAt <= 30_000); clock = j.endsAt - 1; assert.ok(ST.view(u).job, '1 ms avant'); clock = j.endsAt; assert.deepStrictEqual(ST.view(u).race.map(r => r.level), [1, 10]);
    run('reset', u); assert.deepStrictEqual(ST.view(u).fights, {}); assert.deepStrictEqual(fingerprint(), before);
  }
});

test('écrans : cinq langues alignées, aucun mot de bêta, durées à la seconde, essai seulement dans Paramètres → Bêta', () => {
  const T = DigStats._txt, keys = Object.keys(T.fr);
  for (const l of Object.keys(T)) { assert.deepStrictEqual(Object.keys(T[l]).sort(), [...keys].sort(), l); for (const k of keys) { assert.ok(!/b[êe]ta|pilote|recette/i.test(T[l][k]), k); assert.deepStrictEqual((T[l][k].match(/\{\w+\}/g) || []).sort(), (T.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`); } }
  assert.deepStrictEqual([BASE, 1714e3, 3661e3, 0].map(x => DigStats.exact(x).replace(/\u00a0/g, ' ')), ['30 min', '28 min 34 s', '1 h 1 min 1 s', '0 s']);
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); assert.ok(html.indexOf('js/diglingStats.js') > html.indexOf('js/quickTrial.js'));
  const index = fs.readFileSync(path.join(__dirname, '../server/index.js'), 'utf8'), last = index.indexOf('Route inconnue'); for (const m of ['diglingStats', 'statsTrial']) assert.ok(index.indexOf(`require('./${m}').register`) < last, `${m} : routes avant le refus final`);
  const users = fs.readdirSync(path.join(PUB, 'js')).filter(f => f.endsWith('.js') && fs.readFileSync(path.join(PUB, 'js', f), 'utf8').includes('DigStatsTrial.open')); assert.deepStrictEqual(users, ['trialHub.js']);
});
