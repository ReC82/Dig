/**
 * #253 — expéditions par destination : le lieu décide (une seule table affichée, simulée, tirée), régime utile à la nourriture et à la chasse seulement,
 * chance de graine par lieu, vraies chances affichées, envoi de plusieurs Diglings sans double débit, « Tout récupérer » d'un lieu, anciens départs figés,
 * monde de Niviko inchangé, ouverture unique, panel, écran.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-destinations-253-'), 'unit.sqlite');
const db = require('../server/db'), previews = require('../server/previews'), monuments = require('../server/monuments'), creatures = require('../server/creatures'), explore = require('../server/creatureExplore'), forage = require('../server/creatureForage');
const training = require('../server/training'), leather = require('../server/leather'), village = require('../server/village'), crops = require('../server/crops'), adv = require('../server/adventures'), { PLACES } = require('../server/adventureData');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), rid = () => crypto.randomBytes(8).toString('hex'), c = () => db.getDb(), MIN = 60_000;
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now; let clock = realNow(), n = 0; Date.now = () => clock; test.after(() => { Date.now = realNow; });
const DEC = () => explore.OWNER_DECISIONS.filter(d => d.kind === 'seeds253');

const user = name => { const id = Number(c().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, 'x').lastInsertRowid); db.upsertUserSave(id, JSON.stringify({ coins: 1e6, coinsCents: 1e8, coinSub: 0, walletV: 2, gems: 5, stats: {} })); return id; };
function hatched(uid, sp = 'mousselin', level = 1) {
  const uuid = crypto.randomUUID();
  c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test, level, xp)
    VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'commun', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, 0, ?, ?)`).run(uuid, crypto.randomUUID(), sp, ++n, uid, uid, level, training.xpFor(level, training.settings().curve));
  return uuid;
}
const discover = (u, ...ids) => { for (const id of ids) c().prepare("INSERT INTO adventure_places (scope, user_id, place_id, discovered_ms, seen_ms, run_uuid) VALUES ('real', ?, ?, ?, ?, 'test')").run(u, id, clock, clock); };
const row = u => c().prepare("SELECT * FROM creature_explorations WHERE creature_uuid = ? ORDER BY id DESC").get(u), stamina = id => explore.restOf(id, 0, clock).stamina;
const stock = u => Object.fromEntries(c().prepare("SELECT item, SUM(qty) q FROM inventory_stock WHERE user_id = ? GROUP BY item").all(u).map(r => [r.item, r.q]));
const rng = seed => { let s = seed; return k => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * k); }; };
const pub = () => forage.publicCfg(explore.settings().forage);

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); leather.init(); training.init(); creatures.init(); explore.init(); adv.init(); crops.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  for (const k of ['inventory', 'village', 'creatures', 'adventures', 'crops', 'training', 'leather']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test 253' });
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => ['diets170', 'progress224'].includes(d.kind)));
  explore.updateSettings({ normal: { enabled: true }, givre: { enabled: true }, go: 'GO', note: 'test 253' });
  const d = JSON.parse(c().prepare('SELECT data FROM creature_explore_settings').get().data);
  d.forage.public.enabled = true; d.forage.public.openedAt = '2026-12-26T14:40:31.667Z'; c().prepare('UPDATE creature_explore_settings SET data = ?').run(JSON.stringify(d));
  const r = explore.applyOwnerDecisions(explore.OWNER_DECISIONS.filter(x => x.kind === 'harvest205')); assert.ok(r.length === 1 && !r[0].error);
});

test('ouverture : une fois, seulement sur le taux d\'origine ; sorties déjà parties intactes ; graine rare gardée', () => {
  const u = user('ancien'), a = hatched(u); explore.depart(u, { creatureUuid: a, zoneId: 'lisiere', requestId: rid() }); const old = row(a), before = JSON.stringify(old);
  assert.deepStrictEqual([pub().seedZones, forage.seedPct(pub(), 'rives_lac')], [{}, 6.25]);
  // Taux réglé dans le panel : la décision le respecte
  c().exec('SAVEPOINT s'); explore.updateSettings({ forage: { public: { seedChancePct: 9 } } }); assert.match(JSON.stringify(explore.applyOwnerDecisions(DEC())[0].done), /gardé/); assert.deepStrictEqual(pub().seedZones, {}); c().exec('ROLLBACK TO s; RELEASE s');
  assert.deepStrictEqual(explore.applyOwnerDecisions(DEC())[0].done.seedZones, forage.SEED_ZONES); assert.deepStrictEqual(explore.applyOwnerDecisions(DEC()), [], 'jamais rejouée');
  assert.deepStrictEqual([forage.seedPct(pub(), 'rives_lac'), forage.preview(pub(), 'rives_lac', 'herbivore').seeds.map(s => [s.item, s.pct])], [12.5, [['graine_lampiole', 3.13], ['graine_ble', 9.38]]], 'lampiole : 3,125 % comme avant');
  assert.strictEqual(JSON.stringify(row(a)), before, 'lieu, fin, butin et règles du départ figés');
  clock += 31 * MIN; assert.deepStrictEqual(explore.claim(u, { creatureUuid: a, requestId: rid() }).result.loot, JSON.parse(old.loot));
});

test('une seule table par lieu : affichée, simulée et tirée ; chance affichée = fréquence réelle, pour chaque lieu et chaque régime', () => {
  const cfg = pub(), T = 3000, rand = rng(253);
  for (const zone of Object.keys(cfg.tables)) {
    const place = forage.place(cfg, zone), items = new Set(cfg.tables[zone].map(e => e.item));
    assert.deepStrictEqual(new Set([...place.items, ...place.seeds].map(e => e.item)), items, `${zone} : liste complète, rien d'autre`);
    for (const key of forage.DIET_KEYS) {
      const pv = forage.preview(cfg, zone, key), want = new Map([...pv.items, ...pv.seeds].map(e => [e.item, e])), got = {};
      for (let i = 0; i < T; i++) { const l = forage.roll(cfg, zone, key, rand); for (const [k, q] of Object.entries(l)) { const e = want.get(k); assert.ok(e && q >= 1 && q <= e.max, `${zone}/${key} ${k} ×${q}`); got[k] = (got[k] || 0) + 1; } assert.ok(Object.keys(l).filter(k => k.startsWith('graine_')).length <= 1); }
      for (const [k, e] of want) { const p = e.pct / 100, tol = 100 * (5 * Math.sqrt(Math.max(p * (1 - p), 0.001) / T)); assert.ok(Math.abs(100 * (got[k] || 0) / T - e.pct) <= tol, `${zone}/${key} ${k} : ${(100 * (got[k] || 0) / T).toFixed(1)} % tiré, ${e.pct} % affiché`); }
      for (const e of place.items) { const x = pv.items.find(i => i.item === e.item); assert.strictEqual(!!x, !e.diets || e.diets.includes(key), `${zone}/${key} ${e.item}`); if (x) assert.ok(x.pct >= e.pctMin && x.pct <= e.pctMax); }
    }
  }
});

test('régimes : même graine pour tous, roseaux et plantes d\'artisanat pour tous, chasse réservée, nombre de trouvailles inchangé', () => {
  const cfg = pub();
  for (const zone of Object.keys(cfg.tables)) {
    const all = forage.DIET_KEYS.map(k => forage.preview(cfg, zone, k)); for (const p of all) assert.deepStrictEqual([p.seeds, p.seedChancePct, p.findsMin, p.finds], [all[0].seeds, all[0].seedChancePct, 1, 2], zone);
    for (const e of cfg.tables[zone]) { const who = forage.DIET_KEYS.filter((k, i) => all[i].items.some(x => x.item === e.item)); if (forage.CARRIED.has(e.item)) assert.strictEqual(who.length, forage.DIET_KEYS.length, e.item); else if (!e.item.startsWith('graine_')) assert.ok(who.every(k => forage.diet(k).eats.includes(forage.resource(e.item).food)), e.item); }
  }
  // Aucun nerf : herbivores et omnivores mangent déjà ces plantes, leur tirage est celui d'avant dans tous les lieux
  for (const zone of Object.keys(cfg.tables)) for (const k of ['herbivore', 'omnivore']) { const p = forage.compatible(cfg, zone, k); assert.strictEqual(p.blank, 0); assert.ok(p.finds.every(x => forage.diet(k).eats.includes(forage.resource(x.item).food)), `${zone}/${k}`); }
  assert.ok(!cfg.tables.rives_lac.some(e => e.item === 'cuir')); assert.ok(forage.DIET_KEYS.every(k => !forage.preview(cfg, 'rives_lac', k).items.some(x => x.item === 'cuir')), 'pas de cuir au lac');
  // Lieu sans graine : aucune, ni affichée ni tirée ; rien pour ce régime : le roseau n'y devient pas certain
  const bare = { ...cfg, tables: { x: [{ item: 'roseau', min: 1, max: 1 }] } }, p = forage.preview(bare, 'x', 'carnivore'); assert.deepStrictEqual([p.seeds, p.seedChancePct], [[], 0]); assert.ok(p.items[0].pct > 20 && p.items[0].pct < 60, String(p.items[0].pct));
  const rand = rng(7); for (let i = 0; i < 300; i++) assert.ok(!Object.keys(forage.roll(bare, 'x', 'carnivore', rand)).some(k => k.startsWith('graine_')));
});

/** #254 : durée propre à l'espèce et au niveau. */
const tripOf = (id, level) => { const S = require('../server/diglingStats'), ms = S.tripMs(30 * MIN, S.speedAt(require('../server/creatures').speciesView(id, true), level)); assert.ok(ms < 30 * MIN && ms >= 25 * MIN); return ms; };
test('niveau et sacoche : +0,25 point par niveau sur la chance du lieu, bonus de bois montré et réellement rapporté', () => {
  const u = user('niveaux'), one = hatched(u), ten = hatched(u, 'sleeto', 10), z = id => explore.creatureState({ uuid: id }, u).zones.find(x => x.id === 'lisiere').forage;
  assert.deepStrictEqual([z(one).seedChancePct, z(ten).seedChancePct, z(ten).seedBonus], [12.5, 14.75, 2.25]);
  const f = explore.tripFacts(ten), s = explore.settings(); assert.deepStrictEqual([f.ms, f.bonus], [tripOf('sleeto', 10), training.yieldFor(10)?.bonus ?? f.bonus]); assert.ok(f.bonus.bois > 0); assert.deepStrictEqual(explore.tripFacts(one).bonus, {});
  explore.depart(u, { creatureUuid: ten, zoneId: 'lisiere', requestId: rid() }, { rand: () => 0 }); const l = JSON.parse(row(ten).loot), w = explore.placeTable({ id: 'lisiere', rewards: [] }).rewards[0]; assert.strictEqual(l.bois, w.min + f.bonus.bois); assert.strictEqual(row(ten).ends_ms - row(ten).started_ms, f.ms);
});

test('plusieurs Diglings, un lieu : chacun son résultat, un seul débit, refus un par un, renvoi sans second départ', () => {
  const u = user('groupe'), ids = [hatched(u), hatched(u, 'sleeto'), hatched(u), hatched(u)], foreign = hatched(user('autre')), k = rid();
  explore.depart(u, { creatureUuid: ids[2], zoneId: 'lisiere', requestId: rid() }); c().prepare('UPDATE creatures SET stamina = 3, stamina_ms = ? WHERE uuid = ?').run(clock, ids[3]);
  const body = { zoneId: 'rives_lac', creatureUuids: [...ids, foreign], requestId: k }, r = explore.departMany(u, body).result;
  assert.deepStrictEqual([r.sent.map(x => x.creatureUuid), r.refused.map(x => [x.creatureUuid, x.code])], [ids.slice(0, 2), [[ids[2], 'already_away'], [ids[3], 'tired'], [foreign, r.refused[2].code]]]); assert.ok(r.refused.every(x => x.error));
  assert.deepStrictEqual(ids.map(stamina), [90, 90, 90, 3]);
  assert.deepStrictEqual(explore.departMany(u, body).result.sent.map(x => x.exploration), r.sent.map(x => x.exploration), 'renvoi : mêmes sorties'); assert.deepStrictEqual(ids.map(stamina), [90, 90, 90, 3]);
  err(() => explore.departMany(u, { ...body, requestId: rid() }), 'already_away'); err(() => explore.departMany(u, { ...body, creatureUuids: [] }), 'bad_creature'); err(() => explore.departMany(u, { ...body, requestId: '' }), 'bad_request_id');
  err(() => explore.departMany(u, { zoneId: 'carriere', creatureUuids: [ids[3]], requestId: rid() }), 'bad_zone');
  // Butins et XP propres à chacun ; « Tout récupérer » d'un lieu ne touche pas l'autre
  clock += 29 * MIN; err(() => explore.claimAll(u, { zoneId: 'rives_lac', requestId: rid() }), 'nothing_to_claim'); clock += 2 * MIN;
  const want = {}; for (const id of ids.slice(0, 2)) for (const [i, q] of Object.entries(JSON.parse(row(id).loot))) want[i] = (want[i] || 0) + q;
  const b = stock(u), k2 = rid(), g = explore.claimAll(u, { zoneId: 'rives_lac', requestId: k2 }).result; assert.deepStrictEqual([g.count, g.loot], [2, want]); err(() => explore.claimAll(u, { zoneId: 'rives_lac', requestId: k2 }), 'nothing_to_claim');
  for (const [i, q] of Object.entries(want)) assert.strictEqual(stock(u)[i], (b[i] || 0) + q, i); assert.strictEqual(row(ids[2]).status, 'away');
  for (const id of ids.slice(0, 2)) assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM creature_xp_log WHERE creature_uuid = ?').get(id).n, 1);
});

test('vue du joueur : tables complètes des lieux connus, nombre seulement pour les autres, faits propres à chaque Digling, aventures distinctes', () => {
  const u = user('vue'), a = hatched(u, 'mousselin', 4), b = hatched(u, 'sleeto'), n2 = hatched(u, 'givrelutin'); discover(u, 'verger_oublie');
  adv.depart(u, { creatureUuid: b, requestId: rid() }); const v = adv.playerView(u), raw = JSON.stringify(v), D = id => v.diglings.find(d => d.id === id);
  assert.deepStrictEqual([v.places.map(p => p.id), v.known, v.total], [['lisiere', 'rives_lac', 'verger_oublie'], 3, 2 + PLACES.length]);
  for (const p of PLACES) if (p.id !== 'verger_oublie') assert.ok(!raw.includes(p.id) && !raw.includes(p.names.fr), `${p.id} jamais révélé, même réservé`);
  for (const p of v.places) { assert.deepStrictEqual(p.table, explore.placeTable({ id: p.id, rewards: [] })); for (const e of [...p.table.forage.items, ...p.table.forage.seeds]) assert.ok(v.items[e.item].names.fr && v.items[e.item].image, e.item); }
  assert.deepStrictEqual([D(a).level, D(a).tripMs, D(a).bonus], [4, tripOf('mousselin', 4), explore.tripFacts(a).bonus]); assert.strictEqual(D(b).run.kind, 'adventure'); assert.strictEqual(D(b).run.placeId, null);
  assert.deepStrictEqual(v.finds[D(a).diet].verger_oublie.forage, explore.creatureState({ uuid: a }, u).zones.find(z => z.id === 'verger_oublie').forage, 'même butin sur la fiche et dans le lieu');
  // Monde exclusif : à part, avec sa limite du jour (2 par compte, inchangée)
  assert.deepStrictEqual([v.worlds.length, v.worlds[0].zones.length, v.worlds[0].daily.used, v.worlds[0].daily.max, D(n2).world], [1, 2, 0, 2, v.worlds[0].id]); assert.strictEqual(D(a).world ?? null, null);
  const z = v.worlds[0].zones[0].id; explore.departMany(u, { zoneId: z, creatureUuids: [n2], requestId: rid() }); err(() => explore.departMany(u, { zoneId: z, creatureUuids: [a], requestId: rid() }), 'bad_zone');
  assert.deepStrictEqual(adv.playerView(u).worlds[0].daily.used, 1);
  // Ateliers : ressources réellement trouvables par ce joueur
  const f = adv.findable(u); assert.ok(['bois', 'roseau', 'graine_ble', 'saxifrage', 'plume'].filter(i => v.places.some(p => p.table.forage.items.concat(p.table.forage.seeds, p.table.rewards).some(e => e.item === i))).every(i => f.includes(i))); assert.ok(!f.includes('luciole') || v.items.luciole);
  previews.updateSettings('adventures', { mode: 'off' }); assert.strictEqual(adv.findable(u), null); previews.updateSettings('adventures', { mode: 'public', go: 'GO', note: 'test 253' });
});

test('panel : chance bornée par lieu, retour au taux commun, lieu inconnu refusé, journal ; aperçu réel', () => {
  const set = seedZones => explore.updateSettings({ forage: { public: { seedZones } } }, { actor: 'admin' });
  err(() => set({ lisiere: 101 }), 'bad_setting'); err(() => set({ lisiere: -1 }), 'bad_setting'); err(() => set({ nulle_part: 5 }), 'bad_forage'); err(() => set([]), 'bad_forage');
  set({ lisiere: 20 }); assert.strictEqual(forage.seedPct(pub(), 'lisiere'), 20); assert.deepStrictEqual([explore.adminView().forage.places.lisiere.own, explore.adminView().forage.places.lisiere.seedChancePct], [20, 20]);
  set({ lisiere: null }); assert.strictEqual(forage.seedPct(pub(), 'lisiere'), 6.25); set({ lisiere: 0 }); assert.deepStrictEqual(forage.preview(pub(), 'lisiere', 'herbivore').seeds, []); set({ lisiere: 12.5 });
  assert.match(read('public/admin/creatures-admin.js'), /seedZones: Object\.fromEntries/); assert.match(read('public/admin/index.html'), /id="cre-fo-places"/);
});

test('écran : cinq langues, accès depuis la fiche et les ateliers, distinction d\'après le serveur, rien qui défile de côté', () => {
  const { _txt } = require('../public/js/adventures'), keys = Object.keys(_txt.fr).sort(), marks = s => (s.match(/\{\w+\}/g) || []).sort(), js = read('public/js/adventures.js'), vil = read('public/js/village.js');
  for (const l of ['en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(_txt[l]).sort(), keys, l); for (const k of keys) assert.deepStrictEqual(marks(_txt[l][k]), marks(_txt.fr[k]), `${l}.${k}`); }
  assert.ok(!/run\.durationMs (>|<|===)/.test(js) && /run\.kind === 'adventure'/.test(js)); assert.doesNotMatch(read('public/css/adventures.css'), /overflow-x|text-overflow|white-space: nowrap;[^}]*overflow: hidden/);
  assert.match(vil, /DigAdventures\.open\([^]*?\{ item: id \}\)/); assert.match(vil, /_canFind\('seeds'\)/); assert.match(read('public/js/creatures.js'), /DigAdventures\.open\(_again, c\.uuid\)/);
  assert.match(read('public/js/trialHub.js'), /'places_trial'/); assert.doesNotMatch(js, /'places_trial'|open\('places'\)/, 'essai : Paramètres → Bêta seulement');
});
