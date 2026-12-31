/**
 * #292 — Grimoire des voiles : type Esprit neutre, cinq morceaux (chance, garantie, voie de secours, plafond du jour), page, incantation, œuf unique par
 * compte (rejeu, éclosion, remise à zéro), vraies actions de jeu, réglages, ouverture unique, essai isolé (base ENTIÈRE comparée), langues, images, secret.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-grimoire-292-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';
const S = m => require(`../server/${m}`), db = S('db'), previews = S('previews'), monuments = S('monuments'), creatures = S('creatures'), explore = S('creatureExplore'), village = S('village'), crops = S('crops'), G = S('grimoire'), T = S('grimoireTrial'), D = S('spiritSpecies292');
const UI = require('../public/js/grimoire'), PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex'), GO = { mode: 'public', go: 'GO', note: 'test #292' }, DAY = 86_400_000;
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const realNow = Date.now; let clock = Date.parse('2027-02-01T10:00:00Z'), seq = 0, season;
const user = (name = `g292_${++seq}`) => {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 1, coinsCents: 100, coinSub: 0, walletV: 2, gems: 5, stats: {} }));
  c().prepare('INSERT INTO season_rankings (user_id, season_id, max_depth, manual_blocks, effective_manual_blocks) VALUES (?, ?, 100, 0, 0)').run(id, season); return id;
};
const hand = new Map();
/** `n` blocs validés puis une sauvegarde ; `auto` : finis par l'Auto-Dig. */
function mine(u, n = 1, { auto = false } = {}) {
  c().prepare('UPDATE season_rankings SET max_depth = max_depth + ?, manual_blocks = manual_blocks + ?, effective_manual_blocks = effective_manual_blocks + ? WHERE user_id = ? AND season_id = ?').run(n, n, n, u, season);
  if (!auto) hand.set(u, (hand.get(u) ?? 0) + n);
  return G.onSave(u, { seasonStats: { handFinalByType: { terre: hand.get(u) ?? 0 } } });
}
const have = u => c().prepare('SELECT piece FROM grimoire_pieces WHERE user_id = ? ORDER BY piece').all(u).map(r => r.piece);
const count = (u, s) => c().prepare("SELECT n FROM grimoire_counts WHERE user_id = ? AND page_id = 'voiles' AND source = ?").get(u, s)?.n ?? 0;
const eggs = u => c().prepare('SELECT * FROM creature_eggs WHERE owner_id = ? AND edition_id = ?').all(u, D.EDITION_ID);
const page = u => G.view(u).pages[0], fill = u => { for (const p of G.PAGES[0].pieces) c().prepare("INSERT INTO grimoire_pieces (user_id, page_id, piece, source, via, tries, found_ms) VALUES (?, 'voiles', ?, ?, 'sure', 1, ?)").run(u, p.id, p.source, clock); };
const STEPS = [1, 2, 3, 4, 5], cast = u => G.ritual(u, { page: 'voiles', steps: STEPS });
function fingerprint(skip = () => false) {
  const out = {};
  for (const { name } of c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    if (skip(name)) continue;
    out[name] = crypto.createHash('sha256').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"${name === 'preview_sandbox_state' ? " WHERE feature_key <> 'grimoire_trial'" : ''}`).all())).digest('hex');
  }
  return out;
}

test.before(() => {
  Date.now = () => clock; G._setNow(() => clock); T.trial._setNow(() => clock); G._setRand(() => 0.9999);
  db.initDb(); for (const m of ['blockCatalog', 'badges', 'previews', 'monuments', 'gemLedger', 'companies', 'village', 'crops', 'iconStudio', 'seals', 'creatures', 'creatureExplore', 'training', 'adventures', 'brotherhoods', 'filons', 'survival', 'tower', 'grimoire', 'grimoire']) S(m).init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  season = c().prepare("SELECT id FROM seasons WHERE status = 'active' LIMIT 1").get()?.id ?? Number(c().prepare("INSERT INTO seasons (name, start_date, end_date, status) VALUES ('T292', '2027-01-01', '2027-03-31', 'active')").run().lastInsertRowid);
  assert.strictEqual(user('lody'), 1);
  for (const k of ['inventory', 'village', 'crops', 'creatures']) previews.updateSettings(k, GO);
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'diets170'));
});
test.after(() => { Date.now = realNow; });

test('ouverture : seulement quand l\'œuf peut apparaître, une fois ; un OFF du panel n\'est jamais rejoué', () => {
  const u = user(); assert.strictEqual(G.view(u), null); assert.strictEqual(G.act(u, 'challenge'), null); assert.deepStrictEqual(G.news(u), []); err(() => cast(u), 'preview_off');
  assert.match(G.applyOpening().error, /édition/); assert.strictEqual(previews.settings('grimoire').mode, 'off');
  const d = creatures.OWNER_DECISIONS.filter(x => x.kind === 'spirit292'); assert.strictEqual(creatures.applyOwnerDecisions(d)[0].done.edition, 'active'); assert.deepStrictEqual(creatures.applyOwnerDecisions(d), []);
  assert.strictEqual(G.applyOpening().done.grimoire, 'public'); assert.strictEqual(G.applyOpening(), null); assert.strictEqual(T.applyOpening().done.grimoire_trial, 'test');
  const boot = fs.readFileSync(path.join(__dirname, '../server/index.js'), 'utf8'); assert.ok(boot.indexOf("require('./grimoire').applyOpening()") > boot.indexOf('creatures.applyOwnerDecisions('), 'ouverte dès le premier démarrage');
  previews.updateSettings('grimoire', { mode: 'off' }); assert.strictEqual(G.applyOpening(), null); assert.strictEqual(G.open(u), false); previews.updateSettings('grimoire', GO);
  err(() => previews.updateSettings('grimoire_trial', GO), 'public_locked');
});

test('type Esprit : au catalogue, neutre au combat et au climat, vitesse moyenne, sceaux universels ; les neuf autres intacts', () => {
  const types = creatures.types(), t = types.find(x => x.id === 'esprit'); assert.strictEqual(types.length, 10); assert.ok(t.icon && ['fr', 'en', 'nl', 'es'].every(l => t.names[l])); assert.strictEqual(D.TYPE_292.names.it, 'Spirito');
  const st = S('diglingStats'), base = st.DEFAULTS.trip.base, others = Object.entries(base).filter(([k]) => k !== 'esprit').map(([, v]) => v);
  assert.ok(base.esprit >= Math.min(...others) && base.esprit <= Math.max(...others)); assert.deepStrictEqual([...st.TYPES].sort(), types.map(x => x.id).sort());
  const climate = S('climate'); assert.ok(!JSON.stringify(climate.CLIMATES).includes('esprit'), 'jamais fragile ni favorisé');
  const seals = S('sealData'), list = seals.SEALS || Object.values(seals).find(Array.isArray); for (const k of new Set(list.map(s => s.slot || s.kind))) assert.ok(list.some(s => (s.slot || s.kind) === k && !s.types), `sceau universel ${k}`);
  const sp = creatures.species().find(s => s.typeId === 'esprit'), sum = Object.values(sp.stats).reduce((a, b) => a + b, 0); assert.ok(sp.catalogStatus === 'published' && sp.image && sp.eggImage && sp.rarity === 'epique');
  const epics = creatures.species().filter(s => s.rarity === 'epique' && s.id !== sp.id && s.catalogStatus === 'published').map(s => Object.values(s.stats).reduce((a, b) => a + b, 0)); assert.ok(!epics.length || sum <= Math.max(...epics), `${sum}`); assert.ok(sum >= 145 && sum <= 175);
  assert.ok(!/o$/i.test(sp.names.fr) && new Set(['fr', 'en', 'nl', 'es'].map(l => sp.names[l])).size === 1);
  const v = creatures.coverage(); assert.strictEqual(v.total, 50); assert.strictEqual(v.cells.filter(x => x.typeId === 'esprit' && x.covered).length, 1);
});

test('minage : point de départ sans rétro-tirage, garantie exacte, Auto-Dig et blocs trop hauts exclus, une seule fois', () => {
  const u = user(); assert.strictEqual(mine(u, 60), null); assert.strictEqual(count(u, 'mine'), 0, 'blocs d\'avant : jamais comptés');
  mine(u, 10, { auto: true }); assert.strictEqual(count(u, 'mine'), 0);
  for (let i = 0; i < 119; i++) assert.strictEqual(mine(u), null); assert.strictEqual(count(u, 'mine'), 119);
  assert.deepStrictEqual(mine(u), { page: 'voiles', piece: 'p1', source: 'mine', via: 'sure' }); assert.deepStrictEqual(have(u), ['p1']);
  const row = c().prepare('SELECT * FROM grimoire_pieces WHERE user_id = ?').get(u); assert.ok(row.depth >= 40 && row.tries === 120);
  const high = user(); c().prepare('UPDATE season_rankings SET max_depth = 0 WHERE user_id = ?').run(high); mine(high, 1); for (let i = 0; i < 30; i++) mine(high); assert.strictEqual(count(high, 'mine'), 0, 'sous 40 m seulement');
  const lucky = user(); mine(lucky); G._setRand(() => 0); assert.strictEqual(mine(lucky).via, 'luck'); G._setRand(() => 0.9999);
});

test('anti-autoclick : les blocs d\'une série suspecte ne comptent pas, le reste de la quête continue', () => {
  const src = fs.readFileSync(path.join(__dirname, '../server/grimoire.js'), 'utf8'); assert.match(src, /antibotHold\(userId, now\)/); assert.match(src, /creatures\.ordinaryProgress\(/);
});

test('voie de secours : en minant seulement, la page entière se complète, jamais plus de deux morceaux par jour', () => {
  const u = user(); mine(u); let blocks = 0, days = 1;
  while (have(u).length < 5 && blocks < 3000) { const f = mine(u); blocks++; if (!f && G.view(u).today.n >= 2) { clock += DAY; days++; } }
  assert.deepStrictEqual(have(u), ['p1', 'p2', 'p3', 'p4', 'p5']); assert.ok(blocks <= 120 + 4 * 250 + 4, `${blocks}`); assert.strictEqual(days, 3);
  assert.strictEqual(page(u).state, 'complete'); const n = count(u, 'alt'); for (let i = 0; i < 260; i++) assert.strictEqual(mine(u), null); assert.strictEqual(count(u, 'alt'), n, 'page complète : plus aucun tirage');
  assert.strictEqual(G.act(u, 'trip'), null);
});

test('autres sources : garantie, plafond du jour gardé en réserve, source fermée, jamais de doublon', () => {
  const u = user(); assert.strictEqual(G.act(u, 'challenge'), null); assert.strictEqual(G.act(u, 'challenge'), null); assert.strictEqual(G.act(u, 'challenge').via, 'sure'); assert.strictEqual(G.act(u, 'challenge'), null); assert.deepStrictEqual(have(u), ['p2']);
  for (let i = 0; i < 2; i++) G.act(u, 'discovery'); assert.ok(G.act(u, 'discovery')); assert.strictEqual(page(u).found, 2);
  for (let i = 0; i < 9; i++) assert.strictEqual(G.act(u, 'harvest'), null, 'deux par jour'); assert.strictEqual(count(u, 'harvest'), 6); assert.deepStrictEqual(G.view(u).today, { n: 2, max: 2 });
  clock += DAY; assert.strictEqual(G.act(u, 'harvest').piece, 'p5', 'garantie servie dès le lendemain');
  G.updateSettings({ sources: { trip: { max: 0 } } }); for (let i = 0; i < 9; i++) assert.strictEqual(G.act(u, 'trip'), null); assert.strictEqual(page(u).pieces.find(p => p.source === 'trip').open, false); G.updateSettings({ sources: { trip: { max: 6 } } });
  assert.strictEqual(G.act(u, 'inconnue'), null);
});

test('saison, autre appareil, hors ligne : morceaux et compteurs gardés ; la fenêtre revient jusqu\'à sa fermeture', () => {
  const u = user(); for (let i = 0; i < 3; i++) G.act(u, 'challenge'); G.act(u, 'trip'); const before = [have(u), count(u, 'trip')];
  const n = G.news(u); assert.deepStrictEqual([n.length, n[0].piece, n[0].found, n[0].total], [1, 'p2', 1, 5]); assert.strictEqual(G.news(u).length, 1);
  assert.strictEqual(UI.sheet(n[0]).kind, 'page'); G.seen(u, { page: 'voiles', piece: 'p2' }); assert.deepStrictEqual(G.news(u), []);
  c().prepare('DELETE FROM season_rankings WHERE user_id = ?').run(u); clock += 30 * DAY; assert.deepStrictEqual([have(u), count(u, 'trip')], before);
});

test('incantation : refusée avant la page, œuf unique et incubable, rejeu et nouvelle saison sans second œuf, page conservée', () => {
  const u = user(); err(() => G.assemble(u, { page: 'voiles' }), 'incomplete'); err(() => cast(u), 'not_assembled'); err(() => G.assemble(u, { page: 'x' }), 'not_found');
  fill(u); err(() => cast(u), 'not_assembled'); assert.strictEqual(page(u).formula, null); G.assemble(u, { page: 'voiles' }); assert.strictEqual(G.assemble(u, { page: 'voiles' }).duplicate, true); assert.ok(page(u).formula);
  for (const steps of [undefined, [1, 2, 3], [2, 1, 3, 4, 5], ['1', '2', '3', '4', '5']]) err(() => G.ritual(u, { page: 'voiles', steps }), 'wrong_signs'); assert.strictEqual(eggs(u).length, 0);
  const coins = db.getUserSave ? JSON.stringify(db.getUserSave(u)) : '', r = cast(u); assert.strictEqual(eggs(u).length, 1); assert.strictEqual(r.egg, eggs(u)[0].uuid); for (let i = 0; i < 3; i++) assert.strictEqual(cast(u).duplicate, true); assert.strictEqual(eggs(u).length, 1);
  if (coins) assert.strictEqual(JSON.stringify(db.getUserSave(u)), coins, 'aucun coût');
  const v = page(u); assert.deepStrictEqual([v.state, v.found], ['done', 5]); assert.ok(v.egg); const pv = JSON.parse(eggs(u)[0].provenance); assert.deepStrictEqual([pv.source, pv.page], ['ritual', 'voiles']);
  const mineEgg = creatures.playerView(u).eggs.find(e => e.uuid === r.egg); assert.ok(mineEgg.ritual && mineEgg.eggImage); assert.strictEqual(mineEgg.from.kind, 'ritual'); assert.strictEqual(mineEgg.edition.type.names.fr, 'Esprit');
  const name = creatures.species().find(s => s.typeId === 'esprit').names.fr, id = 'evanyth'; for (const x of [v, mineEgg]) assert.ok(!new RegExp(`${name}|${id}`, 'i').test(JSON.stringify(x)), 'espèce secrète');
  c().prepare("UPDATE creature_eggs SET status = 'hatched' WHERE owner_id = ?").run(u); c().prepare('DELETE FROM grimoire_rites WHERE user_id = ?').run(u); G.assemble(u, { page: 'voiles' }); cast(u); assert.strictEqual(eggs(u).length, 1, 'clé d\'émission : même trace perdue');
});

test('œuf incubé bien plus tard, sans incubateur au départ : vraie éclosion en Digling Esprit, utilisable partout', () => {
  const u = user(); fill(u); G.assemble(u, { page: 'voiles' }); const uuid = cast(u).egg; clock += 40 * DAY;
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'publicIncubation157'));
  assert.throws(() => creatures.incubate(u, { eggUuid: uuid, requestId: rid() })); assert.strictEqual(eggs(u).length, 1, 'œuf gardé sans incubateur');
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u); [[3, 3], [4, 3]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  for (const [type, x] of [['maison', 12], ['incubateur', 16]]) c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, 4, 4)").run(u, type, x);
  creatures.incubate(u, { eggUuid: uuid, requestId: rid() }); assert.throws(() => creatures.hatch(u, { eggUuid: uuid, requestId: rid() }), e => e.code === 'not_ready');
  monuments.adjustStock('real', u, 'charbon', 500, { kind: 'mined' }); const back = c().prepare('UPDATE creature_incubations SET started_ms = started_ms - ?, last_tick_ms = last_tick_ms - ?, last_care_ms = last_care_ms - ? WHERE egg_uuid = ?');
  const inc = () => creatures.playerView(u).eggs.find(e => e.uuid === uuid).incubation; assert.strictEqual(inc().durationMs, 24 * 3_600_000);
  for (let i = 0; i < 30 && !inc().ready; i++) { for (const f of ['care', 'fuel']) try { creatures[f](u, { eggUuid: uuid, qty: 3, requestId: rid() }); } catch (_) { /* pas encore besoin */ } const ms = 3 * 3_600_000; back.run(ms, ms, ms, uuid); }
  const h = creatures.hatch(u, { eggUuid: uuid, requestId: rid() }).result.creature, v = creatures.playerView(u).creatures.find(x => x.uuid === h.uuid); assert.strictEqual(v.species.type?.id ?? v.species.typeId, 'esprit');
  const st = S('diglingStats').effective({ birth: h.stats, level: 10, sp: { id: 'evanyth', typeId: 'esprit', stats: {} } }); for (const [k, n] of Object.entries(st)) assert.ok(Number.isFinite(typeof n === 'object' && n ? n.value ?? 0 : n), k);
  explore.updateSettings({ normal: { enabled: true, durationMinutes: 30, staminaCost: 10, staminaRegenPerHour: 20 }, go: 'GO', note: 'test #292' }); explore.depart(u, { creatureUuid: h.uuid, zoneId: 'lisiere', requestId: rid() });
  const row = c().prepare('SELECT started_ms, ends_ms FROM creature_explorations WHERE creature_uuid = ?').get(h.uuid); assert.ok(row.ends_ms > row.started_ms); assert.strictEqual(page(u).state, 'done');
});

test('édition fermée : refus sans rien consommer, puis incantation possible ; panne pendant l\'écriture : tout est annulé', () => {
  const u = user(); fill(u); G.assemble(u, { page: 'voiles' }); c().prepare("UPDATE creature_editions SET status = 'closed' WHERE id = ?").run(D.EDITION_ID);
  err(() => cast(u), 'closed'); assert.strictEqual(page(u).state, 'assembled'); c().prepare("UPDATE creature_editions SET status = 'active' WHERE id = ?").run(D.EDITION_ID);
  c().exec("CREATE TRIGGER stop292 BEFORE UPDATE ON grimoire_rites BEGIN SELECT RAISE(ABORT, 'panne'); END"); assert.throws(() => cast(u), /panne/); assert.strictEqual(eggs(u).length, 0); c().exec('DROP TRIGGER stop292'); cast(u); assert.strictEqual(eggs(u).length, 1);
});

test('compte de recette : remise à zéro → page toujours accomplie, jamais un second œuf', () => {
  const qa = S('qaAccount'); assert.ok(Object.hasOwn(qa.KEEP, 'grimoire_rites')); for (const t of ['grimoire_pieces', 'grimoire_counts', 'grimoire_cursors']) assert.ok(qa.tableNames().includes(t), t);
  const u = user(); fill(u); G.assemble(u, { page: 'voiles' }); cast(u); c().transaction(() => qa.wipe(u, 1))(); assert.strictEqual(eggs(u).length, 0); assert.strictEqual(have(u).length, 0);
  const v = page(u); assert.deepStrictEqual([v.state, v.found], ['done', 5]); assert.strictEqual(cast(u).duplicate, true); assert.strictEqual(G.act(u, 'trip'), null); assert.strictEqual(eggs(u).length, 0);
});

test('vraies actions : butin récupéré et culture récoltée comptent une fois ; Digling de recette et déterrage, jamais', () => {
  explore.updateSettings({ test: { enabled: true }, normal: { enabled: true, durationMinutes: 30, staminaCost: 10, staminaRegenPerHour: 20 }, zones: [{ ...explore.DEFAULT_ZONES[0], rewards: [{ item: 'bois', min: 4, max: 8 }] }], go: 'GO', note: 'test #292' });
  for (const isTest of [false, true]) {
    const u = user(), cu = crypto.randomUUID();
    c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, 'real', 0, ?, 'parrains', ?, ?, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, crypto.randomUUID(), isTest ? 'opalisse' : 'evanyth', ++seq, u, u, isTest ? 1 : 0);
    explore.depart(u, { creatureUuid: cu, zoneId: 'lisiere', requestId: rid() }); assert.strictEqual(count(u, 'trip'), 0); clock += 3 * 3_600_000;
    const req = { creatureUuid: cu, requestId: rid() }; explore.claim(u, req); explore.claim(u, req); assert.strictEqual(count(u, 'trip'), isTest ? 0 : 1); assert.strictEqual(count(u, 'discovery'), 0);
  }
  const u = user(); c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u); [[3, 3], [3, 4]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(u); monuments.adjustStock('real', u, 'graine_ble', 5, { kind: 'admin', ref: 'seed' });
  const rev = () => village.playerView(u).rev, plant = () => { crops.plant(u, { requestId: rid(), expectRev: rev(), px: 3, py: 4, plant: 'ble' }); return c().prepare('SELECT id FROM village_crops WHERE user_id = ? ORDER BY id DESC').get(u).id; };
  const first = plant(); crops.uproot(u, { requestId: rid(), expectRev: rev(), cropId: first }); const id = plant(); c().prepare('UPDATE village_crops SET grown_ms = duration_ms, water_given = water_needed WHERE id = ?').run(id); assert.strictEqual(count(u, 'harvest'), 0);
  const req = { requestId: rid(), expectRev: rev(), cropId: id }; crops.harvest(u, req); crops.harvest(u, req); assert.strictEqual(count(u, 'harvest'), 1);
  const src = f => fs.readFileSync(path.join(__dirname, '../server', f), 'utf8'), n = f => (src(f).match(/require\('\.\/grimoire'\)\.act\(/g) || []).length;
  assert.deepStrictEqual(['creatureExplore.js', 'crops.js', 'orchard.js', 'logicGame.js', 'tower.js', 'survival.js'].map(n), [1, 1, 1, 1, 1, 1]);
  for (const f of ['survivalTrial.js', 'towerTrial.js', 'galleriesTrial.js', 'orchardTrial.js']) if (fs.existsSync(path.join(__dirname, '../server', f))) assert.ok(!src(f).includes('grimoire'), f);
});

test('un morceau trouvé ne touche à rien d\'autre : œufs, gemmes, graines, sceaux et butins inchangés', () => {
  const u = user(), skip = t => /^grimoire_|^user_events$|^sqlite_/.test(t), before = fingerprint(skip); for (let i = 0; i < 3; i++) G.act(u, 'challenge'); assert.strictEqual(page(u).found, 1); assert.deepStrictEqual(fingerprint(skip), before);
});

test('réglages : bornes, garantie du minage obligatoire, journal ; panel sans secret', () => {
  for (const x of [{ dailyMax: 0 }, { altBlocks: 1 }, { mineDepth: 1.5 }, { sources: { mine: { max: 0 } } }, { sources: { x: { max: 1 } } }, { sources: { trip: { pct: 101 } } }, { sources: { trip: { pct: '5' } } }]) err(() => G.updateSettings(x), 'bad_setting');
  assert.strictEqual(G.updateSettings({}).changed, false); assert.strictEqual(G.updateSettings({ altBlocks: 200, sources: { harvest: { pct: 22.5 } } }).changed, true); assert.deepStrictEqual([G.settings().altBlocks, G.settings().sources.harvest], [200, { pct: 22.5, max: 6 }]); G.updateSettings({ altBlocks: 250, sources: { harvest: { pct: 20 } } });
  const a = G.adminView(); assert.ok(a.pages[0].done >= 1 && a.recent.length && a.found.length && a.limits.pct);
});

test('essai rapide : page, incantation, recommencer ; base entière inchangée (compte standard et lody)', () => {
  for (const u of [1, user()]) {
    const before = fingerprint(), go = (k, b = {}) => T.trial.run(k, u, { requestId: rid(), ...b }).result; assert.strictEqual(T.view(u).page.state, 'complete'); assert.strictEqual(T.view(u).page.formula, null);
    err(() => go('ritual', { steps: STEPS }), 'stale'); go('assemble'); err(() => go('ritual', { steps: [1] }), 'wrong_signs'); assert.strictEqual(go('ritual', { steps: STEPS }).cast, true); assert.strictEqual(T.view(u).page.state, 'done'); go('reset'); assert.strictEqual(T.view(u).page.state, 'complete');
    assert.deepStrictEqual(fingerprint(), before);
  }
});

test('écran : cinq langues complètes, sans mot de bêta ni nom d\'espèce ; images présentes et légères ; provenance et source publique', () => {
  const L = UI._test.TXT, keys = Object.keys(L.fr).sort(), vars = s => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const l of ['en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(L[l]).sort(), keys, l); for (const k of keys) assert.strictEqual(vars(L[l][k]), vars(L.fr[k]), `${l} ${k}`); }
  assert.ok(!/b[êe]ta\b|\btest\b|evanyth/i.test(JSON.stringify(L))); assert.strictEqual(UI._test.SIGNS.length, G.PAGES[0].signs);
  for (const f of ['page', ...STEPS.flatMap(i => [`p${i}`, `t${i}`])]) { const s = fs.statSync(path.join(PUB, `assets/grimoire/voiles/v1/${f}.webp`)).size; assert.ok(s > 1000 && s < 120_000, `${f} ${s}`); }
  assert.deepStrictEqual(G.publicSource(D.EDITION_ID), { kind: 'ritual' }); assert.strictEqual(G.publicSource('autre'), null);
  const C = fs.readFileSync(path.join(PUB, 'js/creatures.js'), 'utf8'); for (const k of ['egg_rite', 'fr_ritual', 'src_ritual', 'disc_title_rite', 'disc_story_rite']) assert.strictEqual((C.match(new RegExp(`\\b${k}: '`, 'g')) || []).length, 5, k);
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); for (const s of ['js/grimoire.js', 'css/grimoire.css', 'id="coll-tab-grimoire"', 'id="grimoire-panel"']) assert.ok(html.includes(s), s);
  assert.match(fs.readFileSync(path.join(PUB, 'js/notifLog.js'), 'utf8'), /^\s+grimoire:/m, 'type du journal');
  assert.ok(!/evanyth/i.test(html + fs.readFileSync(path.join(__dirname, '../server/content/changelog/2026-12-31-grimoire-des-voiles.json'), 'utf8')));
});
