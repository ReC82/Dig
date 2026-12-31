/**
 * #267 — Quotidien : onglet Épreuves (mêmes parties, mêmes droits que l'écran Dig, prérequis Digling et vraie voie d'obtention) et rappel du village (seulement ce
 * qui est réellement terminé et ouvert à ce compte). Lecture seule : aucune table joueur n'est modifiée par une consultation.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-hub-267-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const creatures = require('../server/creatures');
const village   = require('../server/village');
const Hub       = require('../server/dailyHub');
const plays     = require('../server/challengePlays');
const mods      = Object.fromEntries(['filons', 'galleries', 'survival', 'tower'].map(k => [k, require(`../server/${k}`)]));
global.DigChallenges = { game: () => ({}) };
const UI        = require('../public/js/dailyHub');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex'), GO = { go: 'GO', note: 'test 267' };
let seq = 0;

function newUser() {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(`h267_${++seq}`).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 100, coinsCents: 10_000, coinSub: 0, walletV: 2, gems: 5, stats: {} }));
  return id;
}
function egg(uid, status = 'stored', creature = null) {
  const uuid = crypto.randomUUID(), n = c().prepare('SELECT COUNT(*) n FROM creature_eggs').get().n + 1;
  c().prepare("INSERT INTO creature_eggs (uuid, scope, synthetic, edition_id, species_id, serial, channel, owner_id, original_owner_id, status, creature_uuid, test) VALUES (?, 'real', 0, 'parrains', 'mousselin', ?, 'admin', ?, ?, ?, ?, 0)").run(uuid, n, uid, uid, status, creature);
  return { uuid, n };
}
function digling(uid, stamina = 100) {
  const uuid = crypto.randomUUID(), e = egg(uid, 'hatched', uuid);
  c().prepare("INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, stamina_ms, test) VALUES (?, 'real', 0, ?, 'parrains', 'mousselin', ?, ?, ?, 'm', 'commun', 'normal', ?, '{\"active\":[],\"passive\":[]}', ?, 100, ?, 0)")
    .run(uuid, e.uuid, e.n, uid, uid, JSON.stringify({ hp: 80, atk: 11, def: 10, shield: 8, speed: 12 }), stamina, Date.now());
  return uuid;
}
const mode = (u, id) => Hub.view(u).modes.find(m => m.id === id), todo = u => Object.fromEntries(Hub.village(u).map(x => [x.kind, x]));

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); creatures.init(); plays.init();
  for (const k of ['creatureExplore', 'training', 'adventures', 'leather', 'crops', 'orchard', 'smelting', 'chestKeys', 'compost', 'lithomancy', 'ragePotionCraft', 'seals', 'wildCave', 'tripHistory']) { try { require(`../server/${k}`).init?.(); } catch (err) { console.error(k, err.message); } }
  for (const m of Object.values(mods)) m.init();
  for (const k of ['inventory', 'village', 'creatures', 'filons', 'galleries', 'tower', 'survival', 'training', 'leather', 'crops']) previews.updateSettings(k, { mode: 'public', ...GO });
});

test('épreuves : celles du registre seulement, durée, prérequis et prochaine récompense réelle', () => {
  const u = newUser(), v = Hub.view(u);
  assert.deepStrictEqual(v.modes.map(m => m.id).sort(), ['filons', 'galleries', 'survival', 'tower']);
  const f = mode(u, 'filons'), sheet = mods.filons.playerView(u).daily;
  assert.deepStrictEqual([f.card.digling, f.card.resume, f.plays.freeLeft], [false, false, 1]);
  assert.deepStrictEqual(Object.fromEntries(f.card.prize.items.map(i => [i.id, i.qty])), sheet.reward, 'gain affiché = barème de la grille du jour');
  const t = mode(u, 'tower'); assert.strictEqual(t.card.seconds, mods.tower.settings().stages[0].seconds); assert.strictEqual(t.card.digling, false);
  const s = mode(u, 'survival'), tier = mods.survival.settings().tiers[0]; assert.strictEqual(s.card.digling, true); assert.deepStrictEqual([s.card.prize.wave, s.card.prize.xp], [tier.wave, tier.xp]);
  previews.updateSettings('tower', { mode: 'off' }); assert.strictEqual(mode(u, 'tower'), undefined, 'épreuve fermée : absente'); previews.updateSettings('tower', { mode: 'public', ...GO });
});

test('partie commencée depuis Dig : reprise ici, sans second droit gratuit ; la consultation n\'écrit rien', () => {
  const u = newUser(); mods.filons.start(u, { slot: 'n1', requestId: rid() });
  const dump = () => JSON.stringify(['challenge_plays', 'filon_drafts', 'filon_solves', 'user_saves', 'survival_runs', 'tower_attempts', 'inventory_stock'].map(t => c().prepare(`SELECT * FROM ${t} WHERE user_id = ?`).all(u))), was = dump();
  const f = mode(u, 'filons'); assert.deepStrictEqual([f.card.resume, f.plays.freeLeft, f.plays.price], [true, 0, 1]); assert.strictEqual(UI.stateOf(f), 'resume'); assert.strictEqual(UI.stateOf(mode(u, 'galleries')), 'ready', 'compteur propre à chaque épreuve');
  assert.strictEqual(dump(), was);
  assert.strictEqual(mods.filons.start(u, { slot: 'n1', requestId: rid() }).resumed, true, 'reprendre ne crée pas de partie'); assert.strictEqual(dump(), was);
});

test('sans Digling : le prérequis et la vraie voie, selon ce que le compte a déjà ; aucune espèce nommée', () => {
  const u = newUser(); let v = Hub.view(u), s = v.modes.find(m => m.id === 'survival');
  assert.strictEqual(s.card.team.state, 'none'); assert.strictEqual(UI.stateOf(s), 'need'); assert.strictEqual(v.starter.eggs, 0); assert.strictEqual(v.starter.incubation, null);
  const goal = creatures.progressGoal(u); assert.deepStrictEqual(v.starter.goal, goal && { depth: goal.depth });
  egg(u); v = Hub.view(u); assert.strictEqual(v.starter.eggs, 1); assert.ok(!/mousselin/i.test(JSON.stringify(v.starter)));
  digling(u); v = Hub.view(u); s = v.modes.find(m => m.id === 'survival'); assert.strictEqual(v.starter, null); assert.strictEqual(s.card.team.state, 'ready'); assert.strictEqual(UI.stateOf(s), 'ready');
});

test('Digling indisponible : son état et son délai réels ; un seul prêt suffit', () => {
  const u = newUser(); digling(u, 0); let s = mode(u, 'survival');
  assert.strictEqual(s.card.team.state, 'tired'); assert.ok(s.card.team.readyInMs > 0); assert.strictEqual(UI.stateOf(s), 'busy');
  digling(u); assert.strictEqual(mode(u, 'survival').card.team.state, 'ready');
});

test('états : limite du jour, reprise prioritaire, Digling manquant avant le prix', () => {
  const card = more => ({ digling: false, resume: false, ...more });
  assert.strictEqual(UI.stateOf({ card: card(), plays: { price: null } }), 'full'); assert.strictEqual(UI.stateOf({ card: card({ resume: true }), plays: { price: null } }), 'resume');
  assert.strictEqual(UI.stateOf({ card: card({ team: { state: 'none' } }), plays: { price: null } }), 'need'); assert.strictEqual(UI.stateOf({ card: card(), plays: { price: 2 } }), 'ready'); assert.strictEqual(UI.stateOf({ card: null }), 'ready');
});

test('rappel du village : vide par défaut, terminé seulement, atelier fermé ignoré', () => {
  const u = newUser(), now = Date.now(), H = 3_600_000; assert.deepStrictEqual(Hub.village(u), []);
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  const build = t => Number(c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, 12, 12, 2, 2)").run(u, t).lastInsertRowid);
  const mq = build('maroquinerie'), camp = build('camp_entrainement'), job = c().prepare("INSERT INTO leather_crafts (user_id, item, cost, version, started_ms, ready_ms) VALUES (?, 'x', '{}', 1, ?, ?)");
  job.run(u, now - H, now + H); assert.strictEqual(todo(u).craft, undefined, 'pas encore prêt');
  c().prepare('UPDATE leather_crafts SET ready_ms = ? WHERE user_id = ?').run(now - 1, u); assert.deepStrictEqual(todo(u).craft, { kind: 'craft', n: 1, buildingId: mq });
  previews.updateSettings('leather', { mode: 'off' }); assert.strictEqual(todo(u).craft, undefined); previews.updateSettings('leather', { mode: 'public', ...GO });
  c().prepare('UPDATE leather_crafts SET collected_ms = ? WHERE user_id = ?').run(now, u); assert.strictEqual(todo(u).craft, undefined, 'déjà récupéré');
  const crop = c().prepare("INSERT INTO village_crops (scope, user_id, px, py, plant, seed, harvest, yield_qty, duration_ms, water_needed, since_ms, planted_ms) VALUES ('real', ?, ?, 0, 'ble', 'graine_ble', 'ble', 2, ?, 0, ?, ?)");
  crop.run(u, 1, H, now - 2 * H, now - 2 * H); crop.run(u, 2, 9 * H, now - H, now - H); assert.deepStrictEqual(todo(u).crop, { kind: 'crop', n: 1 });
  const pet = digling(u); c().prepare("INSERT INTO training_sessions (user_id, creature_uuid, program, xp, coins, version, started_ms, ready_ms) VALUES (?, ?, 'court', 5, 1, 1, ?, ?)").run(u, pet, now - H, now - 1); assert.deepStrictEqual(todo(u).training, { kind: 'training', n: 1, buildingId: camp });
  assert.deepStrictEqual(Hub.village(newUser()), [], 'rien d\'un autre compte');
});

test('écran : même entrée que Dig, textes complets dans les cinq langues, nœud « nouveau »', () => {
  const src = read('public/js/dailyHub.js'), main = read('public/js/main.js'), keys = Object.keys(UI._txt.fr).sort();
  assert.ok(src.includes('DigChallenges.play(id') && !/'POST'/.test(src), 'aucune écriture depuis cet écran');
  for (const l of ['en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(UI._txt[l]).sort(), keys, l); for (const k of keys) assert.deepStrictEqual((UI._txt[l][k].match(/\{\w+\}/g) || []).sort(), (UI._txt.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`); }
  assert.ok(!/\bb[êe]ta\b|\btest\b|pilote/i.test(JSON.stringify(UI._txt)));
  assert.ok(main.includes("DigDiscover.visit('daily:challenges')") && read('public/js/discover.js').includes("path: ['nav:daily', 'daily:challenges']"));
  assert.ok(require('../server/discovery').KEYS.includes('daily_challenges'));
});
