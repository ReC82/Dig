'use strict';
/**
 * #205 — expéditions de récolte de 30 min : décision unique (état de production avant : 120 min, ⚡40, 3 trouvailles, graine 25 %), bois garanti dans
 * tous les lieux et pour tous les régimes, Niviko compris, au plus UN matériau de construction de la liste fermée, sorties de 2 h déjà parties
 * intactes, recette isolée inchangée, réglages du panel bornés, contrat de rendement.
 */
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-exp-205-'), 'unit.sqlite');
const db = require('../server/db');
const monuments = require('../server/monuments');
const creatures = require('../server/creatures');
const explore = require('../server/creatureExplore');
const forage = require('../server/creatureForage');

const MIN = 60_000;
const rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now;
let offset = 0;
const travel = ms => { offset += ms; Date.now = () => realNow() + offset; };
const DEC = explore.OWNER_DECISIONS.filter(d => d.kind === 'harvest205');
const BUILD = ['pierre', 'gres', 'argile', 'granite'];
const SPECIES = { mousselin: 'herbivore', lithor: 'omnivore', taupyre: 'carnivore/insectivore' };
const newUser = n => Number(db.getDb().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(n, 'x', '2026-01-01 00:00:00').lastInsertRowid);
function newCreature(u, species, isTest = false) {
  const cu = crypto.randomUUID();
  db.getDb().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
    VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, crypto.randomUUID(), species, u, u, isTest ? 1 : 0);
  return cu;
}
const state = (u, cu) => explore.creatureState({ uuid: cu }, u);
const rest = cu => db.getDb().prepare('UPDATE creatures SET stamina = 100, stamina_ms = NULL WHERE uuid = ?').run(cu);
const stock = u => Object.fromEntries(db.getDb().prepare('SELECT item, qty FROM inventory_stock WHERE user_id = ?').all(u).map(r => [r.item, r.qty]));
const go = (u, cu, zoneId, opt) => explore.depart(u, { creatureUuid: cu, zoneId, requestId: rid() }, opt);
const claim = (u, cu, k = rid()) => explore.claim(u, { creatureUuid: cu, requestId: k });

let u, moss, old, oldCr, niv, nivCr, rec, recCr;
test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/previews').init(); monuments.init(); creatures.init(); explore.init();
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'diets170'));
  // État de production avant #205
  explore.updateSettings({ test: { enabled: true }, normal: { enabled: true, durationMinutes: 120, staminaCost: 40, staminaRegenPerHour: 20 }, givre: { enabled: true }, forage: { enabled: true },
    zones: [{ ...explore.DEFAULT_ZONES[0], rewards: [{ item: 'bois', min: 4, max: 8 }] }], go: 'GO', note: 'test #205' });
  const d = JSON.parse(db.getDb().prepare('SELECT data FROM creature_explore_settings').get().data);
  d.forage.public.enabled = true; d.forage.public.openedAt = '2026-12-26T14:40:31.667Z'; delete d.forage.public.findsMin; delete d.harvest;
  db.getDb().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  u = newUser('u205'); moss = newCreature(u, 'mousselin');
  old = newUser('old205'); oldCr = newCreature(old, 'mousselin');
  niv = newUser('niv205'); nivCr = newCreature(niv, 'givrelutin');
  rec = newUser('rec205'); recCr = newCreature(rec, 'opalisse', true);
});
test.after(() => { Date.now = realNow; });

test('décision unique : 30 min, ⚡10, 1 à 2 trouvailles, graine 6,25 % ; sortie de 2 h déjà partie intacte', () => {
  assert.strictEqual(state(old, oldCr).rules.durationMinutes, 120);
  go(old, oldCr, 'lisiere', { rand: () => 0 });
  const row = () => db.getDb().prepare('SELECT started_ms, ends_ms, stamina_cost, loot, params FROM creature_explorations WHERE user_id = ?').get(old);
  const before = row(), left = state(old, oldCr).stamina;
  const r = explore.applyOwnerDecisions(DEC);
  assert.strictEqual(r.length, 1); assert.ok(!r[0].error, r[0].error);
  const s = explore.settings();
  assert.deepStrictEqual(s.normal, { enabled: true, durationMinutes: 30, staminaCost: 10, staminaRegenPerHour: 20 });
  assert.deepStrictEqual([s.forage.public.enabled, s.forage.public.findsMin, s.forage.public.finds, s.forage.public.seedChancePct], [true, 1, 2, 6.25]);
  assert.deepStrictEqual([s.test.durationMinutes, s.givre.durationMinutes, s.givre.dailyMax, s.givre.staminaCost, s.forage.finds, s.forage.seedChancePct], [30, 15, 2, 30, 2, 5], 'recette et cycle de Niviko inchangés');
  assert.strictEqual(explore.applyOwnerDecisions(DEC).length, 0, 'jamais rejouée');
  // Ancienne sortie : même retour, même butin, aucune stamina rendue
  assert.deepStrictEqual(row(), before);
  assert.strictEqual(before.ends_ms - before.started_ms, 6_990_000, 'Mousselin niveau 1 : 2 h / 1,03 (#254)');
  assert.strictEqual(state(old, oldCr).stamina, left);
  travel(31 * MIN);
  err(() => claim(old, oldCr), 'not_back');
  travel(90 * MIN);
  assert.deepStrictEqual(claim(old, oldCr).result.loot, JSON.parse(before.loot));
  err(() => claim(old, oldCr), 'nothing_to_claim');
});

test('réglages du panel gardés : la décision n\'impose que la durée, et n\'ouvre rien', () => {
  const c = db.getDb(), saved = c.prepare('SELECT data FROM creature_explore_settings').get().data;
  const d = JSON.parse(saved);
  d.normal = { enabled: false, durationMinutes: 90, staminaCost: 25, staminaRegenPerHour: 20 }; d.harvest = undefined;
  d.forage.public = { ...d.forage.public, enabled: false, findsMin: undefined, finds: 4, seedChancePct: 12 };
  c.prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  assert.ok(!explore.applyOwnerDecisions([{ ...DEC[0], id: 'test205-panel' }])[0].error);
  const s = explore.settings();
  assert.deepStrictEqual(s.normal, { enabled: false, durationMinutes: 30, staminaCost: 25, staminaRegenPerHour: 20 });
  assert.deepStrictEqual([s.forage.public.enabled, s.forage.public.finds, s.forage.public.seedChancePct], [false, 4, 12]);
  c.prepare('UPDATE creature_explore_settings SET data = ?').run(saved);
});

test('chaque lieu et chaque régime : bois 2–4 toujours, un seul matériau de la liste fermée, 1 à 2 trouvailles, graine ≈ 6,25 %', () => {
  const T = 4000, pub = forage.publicCfg(explore.settings().forage);
  for (const [sp, key] of Object.entries(SPECIES)) {
    const cu = newCreature(u, sp), x = state(u, cu);
    assert.deepStrictEqual([x.rules.durationMinutes, x.rules.staminaCost, x.zones.map(z => z.id)], [30, 10, ['lisiere', 'rives_lac']], sp);
    for (const z of x.zones) {
      assert.deepStrictEqual(z.rewards, [{ item: 'bois', min: 2, max: 4 }], `${sp}/${z.id}`);
      assert.ok(z.build.items.length && z.build.items.every(i => BUILD.includes(i.item)));
      assert.deepStrictEqual([z.forage.findsMin, z.forage.finds], [1, 2]);
      const seen = new Set();
      for (let i = 0; i < 40; i++) {
        rest(cu); go(u, cu, z.id);
        const e = db.getDb().prepare("SELECT * FROM creature_explorations WHERE creature_uuid = ? AND status = 'away'").get(cu), loot = JSON.parse(e.loot), params = JSON.parse(e.params);
        const st = require('../server/diglingStats'); assert.strictEqual(e.ends_ms - e.started_ms, st.tripMs(30 * MIN, st.speedAt(creatures.speciesView(sp, true), 1)));   // #254
        assert.ok(loot.bois >= 2 && loot.bois <= 4, e.loot);
        const mine = Object.keys(loot).filter(i => monuments.materials().has(i));
        assert.ok(mine.length === 1 && z.build.items.some(i => i.item === mine[0]) && loot[mine[0]] >= 1 && loot[mine[0]] <= 2, e.loot);
        assert.ok(Object.keys(loot).some(i => forage.isNatural(i)), e.loot);
        assert.deepStrictEqual([params.rev, params.yield], [3, []]);
        seen.add(mine[0]);
        travel(31 * MIN); claim(u, cu);
      }
      assert.strictEqual(seen.size, z.build.items.length, 'tous les matériaux du lieu sortent');
      if (!z.forage.seeds.length) continue;
      let seeds = 0;
      for (let i = 0; i < T; i++) if (Object.keys(forage.roll(pub, z.id, key, n => crypto.randomInt(n))).some(k => k.startsWith('graine_'))) seeds++;
      assert.ok(seeds > 170 && seeds < 330, `${seeds} graines sur ${T} (≈ 250)`);
    }
  }
});

test('stamina : dix départs d\'affilée au plus, puis 30 min de repos par sortie ; F5 sans second débit ; crédit unique', () => {
  rest(moss);
  const k = rid(), a = explore.depart(u, { creatureUuid: moss, zoneId: 'lisiere', requestId: k });
  assert.strictEqual(explore.depart(u, { creatureUuid: moss, zoneId: 'lisiere', requestId: k }).duplicate, true);
  assert.strictEqual(state(u, moss).stamina, 90);
  err(() => go(u, moss, 'rives_lac'), 'already_away');
  assert.ok(a.result.exploration);
  travel(30 * MIN + 1);   // retour hors ligne
  const before = stock(u), ck = rid(), c = claim(u, moss, ck);
  assert.deepStrictEqual([c.result.credited, c.result.test], [true, false]);
  assert.strictEqual(claim(u, moss, ck).duplicate, true);
  const after = stock(u);
  for (const i of new Set([...Object.keys(before), ...Object.keys(after)])) assert.strictEqual(after[i] ?? 0, (before[i] ?? 0) + (c.result.loot[i] ?? 0), i);
  const v = state(u, moss).last;
  assert.deepStrictEqual([v.loot, v.legacy], [c.result.loot, []], 'matériau de construction jamais marqué « ancien »');
  db.getDb().prepare('UPDATE creatures SET stamina = 0, stamina_ms = ? WHERE uuid = ?').run(Date.now(), moss);
  err(() => go(u, moss, 'lisiere'), 'tired');
  assert.ok(Math.abs(state(u, moss).staminaReadyInMs - 30 * MIN) < 2000);
  travel(30 * MIN + 1000);
  go(u, moss, 'lisiere'); travel(31 * MIN); claim(u, moss);
});

test('Niviko : même cycle, sa ressource + bois 1–2, jamais de matériau de mine ; compte comme source de bois', () => {
  // Limite par jour (minuit à Bruxelles) : l'horloge avancée par les essais précédents ne doit pas franchir minuit ici → 8 h UTC suivantes
  const day = 24 * 60 * MIN, at8 = 8 * 60 * MIN, now = Date.now();
  travel((at8 - now % day + day) % day);
  const x = state(niv, nivCr).world;
  assert.deepStrictEqual([x.id, x.rules.durationMinutes, x.rules.staminaCost, x.daily.max], ['givre', 15, 30, 2]);
  assert.deepStrictEqual(x.zones.map(z => [z.rewards.map(r => r.item), z.build]), [[['glace_antique', 'bois'], undefined], [['eclat_etoile_noel', 'bois'], undefined]]);
  for (const z of x.zones) {
    rest(nivCr); go(niv, nivCr, z.id); travel(16 * MIN);
    const l = claim(niv, nivCr).result.loot;
    assert.deepStrictEqual(Object.keys(l).sort(), [z.rewards[0].item, 'bois'].sort());
    assert.ok(l[z.rewards[0].item] === 1 && l.bois >= 1 && l.bois <= 2, JSON.stringify(l));
  }
  rest(nivCr); err(() => go(niv, nivCr, 'grotte_givre'), 'daily_limit');
  assert.deepStrictEqual([creatures.woodSource(niv).open, creatures.woodSource(niv).creature], [true, true]);
});

test('recette isolée : ni bois garanti au lac, ni matériau de construction, ni crédit', () => {
  const x = state(rec, recCr);
  assert.deepStrictEqual([x.mode, x.rules.durationMinutes, x.zones.map(z => [z.id, z.rewards, z.build])],
    ['test', 30, [['lisiere', [{ item: 'bois', min: 4, max: 8 }], undefined], ['rives_lac', [], undefined]]]);
  go(rec, recCr, 'lisiere'); travel(31 * MIN);
  assert.strictEqual(claim(rec, recCr).result.credited, false);
  assert.deepStrictEqual(stock(rec), {});
});

test('liste fermée : rien d\'autre par le panel, ni par une ligne figée sans table ; bois jamais à zéro ; OFF d\'urgence', () => {
  const T = item => ({ harvest: { build: { tables: { lisiere: [{ item, min: 1, max: 1 }] } } } });
  for (const i of ['charbon', 'minerai_fer', 'minerai_or', 'diamant', 'rubis', 'lingot_fer', 'planche_bois', 'glace_antique', 'coins', 'terre_meuble']) err(() => explore.updateSettings(T(i)), 'bad_material');
  err(() => explore.updateSettings({ harvest: { wood: { min: 0, max: 2 } } }), 'bad_setting');
  err(() => explore.updateSettings({ harvest: { build: { tables: { ailleurs: [] } } } }), 'bad_zones');
  err(() => explore.updateSettings({ forage: { public: { seedChancePct: 6.255 } } }), 'bad_setting');
  err(() => explore.updateSettings({ zones: [{ id: 'lisiere', rewards: [{ item: 'pierre', min: 1, max: 1 }] }] }), 'mining_item');
  assert.ok(explore.updateSettings({ harvest: { build: { enabled: false } } }).changed);
  assert.ok(explore.settings().harvest.activeAt, 'le panel ne perd pas la mise en service');
  assert.deepStrictEqual(state(u, moss).zones.map(z => [z.rewards[0].item, z.build]), [['bois', undefined], ['bois', undefined]]);
  // Table figée falsifiée : seuls les matériaux de la liste fermée passent
  const now = Date.now(), ins = (loot, params) => db.getDb().prepare(`INSERT INTO creature_explorations (uuid, user_id, creature_uuid, test, zone_id, started_ms, ends_ms, stamina_cost, loot, params)
    VALUES (?, ?, ?, 0, 'lisiere', ?, ?, 10, ?, ?)`).run(crypto.randomUUID(), u, moss, now - 40 * MIN, now - 10 * MIN, JSON.stringify(loot), JSON.stringify(params));
  ins({ bois: 2, pierre: 1, charbon: 9 }, { mode: 'normal', rev: 2, build: { items: [{ item: 'pierre' }, { item: 'charbon' }] } });
  assert.deepStrictEqual(claim(u, moss).result.loot, { bois: 2, pierre: 1 });
  ins({ bois: 2, pierre: 1 }, { mode: 'normal' });
  assert.deepStrictEqual(claim(u, moss).result.loot, { bois: 2 });
  explore.updateSettings({ harvest: { build: { enabled: true } } });
});

test('contrat de rendement : sources additionnées, un seul arrondi tiré au sort, filtre par objet, rien par défaut', () => {
  const loot = { bois: 3, pierre: 2 };
  assert.strictEqual(explore.applyYield(loot, []), loot);
  assert.deepStrictEqual(explore.applyYield(loot, [{ id: 'niveau', pct: 100 }]), { bois: 6, pierre: 4 });
  assert.deepStrictEqual(explore.applyYield(loot, [{ id: 'niveau', pct: 10 }, { id: 'sacoche', pct: 20, items: ['bois'] }], () => 89), { bois: 4, pierre: 2 });   // 3 × 30 % = 0,9 ; 2 × 10 % = 0,2
  assert.deepStrictEqual(explore.applyYield(loot, [{ id: 'niveau', pct: 10 }, { id: 'sacoche', pct: 20, items: ['bois'] }], () => 90), loot);
  assert.throws(() => explore.applyYield(loot, [{ id: 'a', pct: 1 }, { id: 'a', pct: 1 }]), RangeError);
});
