/**
 * #215 — Résonances : particularité rare et cosmétique tirée une seule fois à l'éclosion.
 *
 * Bornes et répartition du tirage (injecté), provenances autorisées et interdites (dont les six œufs de progression), éclosion idempotente et
 * multiappareil, permanence, aucun indice avant l'éclosion, Diglings antérieurs non réécrits, réglages du panel (somme exacte, journal),
 * décision unique, aucun effet de jeu, rendu commun au jeu et au panel. Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
process.env.DB_FILE = path.join(makeTmpDir('dig-resonance-215-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const village      = require('../server/village');
const gemLedger    = require('../server/gemLedger');
const iconStudio   = require('../server/iconStudio');
const creatures    = require('../server/creatures');
const explore      = require('../server/creatureExplore');
const R            = require('../server/resonance');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const rid = () => crypto.randomBytes(8).toString('hex');
const c = () => db.getDb();
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
const DECISION = creatures.OWNER_DECISIONS.filter(d => d.kind === 'resonance215');
const ED = 'progression_test215';
let seq = 0;

function player() {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`s215_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: 50_000_000, coinsCents: 5_000_000_000, coinSub: 0, walletV: 2, gems: 10, relicFragments: 10 }));
  for (const it of ['pierre', 'gres', 'charbon', 'granite', 'minerai_fer', 'minerai_or', 'quartz', 'obsidienne']) monuments.adjustStock('real', u, it, 1000, { kind: 'mined' });
  village.buyLand(u, { requestId: rid() });
  village.build(u, { type: 'maison', x: 12, y: 12, requestId: rid() });
  village.buyParcel(u, { px: 4, py: 3, requestId: rid() });
  village.build(u, { type: 'incubateur', x: 16, y: 12, requestId: rid() });
  return u;
}
/** Œuf émis par le serveur, couvé jusqu'à « prêt ». */
function ready(u, channel, provenance, { editionId = ED, ...opts } = {}) {
  const e = creatures.mintEgg({ scope: 'real', userId: u, editionId, channel, provenance, mintKey: `t:${rid()}`, ...opts }).uuid;
  creatures.incubate(u, { eggUuid: e, requestId: rid() });
  c().prepare("UPDATE creature_incubations SET progress_ms = json_extract(params, '$.durationMs') WHERE egg_uuid = ?").run(e);
  return e;
}
const MINED = { source: 'mining' };
const hatch = (u, e, roll, requestId = rid()) => creatures.hatch(u, { eggUuid: e, requestId }, { roll });
const born = (u, channel, prov, roll, o) => hatch(u, ready(u, channel, prov, o), roll).result.creature.resonance;
const never = () => assert.fail('aucun tirage pour cet œuf');

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); gemLedger.init(); village.init(); iconStudio.init(); creatures.init(); explore.init();
  for (const k of ['inventory', 'village', 'creatures']) previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #215' });
  creatures.applyIncubator157();
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'progress206'));
  // Édition ordinaire de test ouverte à tous les canaux : seule la provenance change d'un œuf à l'autre
  c().prepare("INSERT INTO creature_editions (id, species_id, cap, status, names) VALUES (?, 'pebbo', 100000, 'active', '{\"fr\":\"Test\"}')").run(ED);
  for (const ch of creatures.CHANNELS) c().prepare('INSERT INTO creature_edition_channels (edition_id, channel, quota) VALUES (?, ?, 5000)').run(ED, ch);
});

test('tirage : bornes exactes, répartition exacte sur les 1 000 000 de cas, hasard réel dans les ordres de grandeur', () => {
  const o = R.DEFAULT_ODDS;
  for (const [n, l] of [[0, 'legendaire'], [999, 'legendaire'], [1_000, 'epique'], [9_999, 'epique'], [10_000, 'rare'], [49_999, 'rare'], [50_000, 'normal'], [999_999, 'normal']]) assert.strictEqual(R.levelOf(n, o), l, String(n));
  const count = Object.fromEntries(R.LEVELS.map(l => [l, 0]));
  for (let n = 0; n < R.TOTAL; n++) count[R.levelOf(n, o)]++;
  assert.deepStrictEqual(count, { ...o });
  assert.strictEqual(R.levelOf(0, { normal: R.TOTAL, rare: 0, epique: 0, legendaire: 0 }), 'normal', 'une part nulle ne sort jamais');
  const egg = { scope: 'real', channel: 'mining', provenance: MINED }, real = { normal: 0, rare: 0, epique: 0, legendaire: 0 };
  for (let i = 0; i < 100_000; i++) real[R.draw(egg, { category: 'ordinary' }, { enabled: true, odds: o }).level]++;
  assert.ok(real.rare > 3500 && real.rare < 4500 && real.epique > 700 && real.epique < 1100 && real.legendaire > 40 && real.legendaire < 180, JSON.stringify(real));
});

test('fermé par défaut, puis ouvert une seule fois ; un OFF du panel n\'est jamais rejoué', () => {
  assert.strictEqual(creatures.settings().resonance.enabled, false);
  const u = player();
  assert.strictEqual(born(u, 'mining', MINED, never), 'normal');
  assert.strictEqual(creatures.playerView(u).resonance, null);
  assert.strictEqual(DECISION.length, 1);
  assert.strictEqual(creatures.applyOwnerDecisions(DECISION).length, 1);
  assert.deepStrictEqual(creatures.settings().resonance, { enabled: true, odds: { ...R.DEFAULT_ODDS } });
  creatures.updateSettings({ resonance: { enabled: false } });
  assert.strictEqual(creatures.applyOwnerDecisions(DECISION).length, 0);
  assert.strictEqual(creatures.settings().resonance.enabled, false);
  creatures.updateSettings({ resonance: { enabled: true } });
});

test('provenances : minage, Rage et grotte réelle seulement ; tout le reste est Normal sans aucun tirage', () => {
  const u = player(), gold = () => 0;
  assert.strictEqual(born(u, 'mining', MINED, gold), 'legendaire');
  assert.strictEqual(born(u, 'mining', { source: 'rage' }, () => 1_000), 'epique');
  assert.strictEqual(born(u, 'cave', { source: 'wild_cave' }, () => 10_000), 'rare');
  for (const [ch, p] of [['starter', { source: 'starter' }], ['progress', { source: 'progress' }], ['event', { source: 'holiday' }], ['referral', { source: 'referral' }], ['admin', { source: 'admin_test' }],
    ['ranking', null], ['vip', { source: 'mining' }], ['mining', null], ['mining', { source: 'futur' }], ['cave', { source: 'mining' }], ['cave', null]]) assert.strictEqual(born(u, ch, p, never), 'normal', `${ch} ${JSON.stringify(p)}`);
  assert.strictEqual(born(u, 'mining', MINED, never, { test: true }), 'normal', 'œuf de recette');
  assert.strictEqual(R.eligible({ scope: 'sandbox', channel: 'mining', provenance: MINED }, { category: 'ordinary' }), false);
  assert.strictEqual(R.eligible({ scope: 'real', synthetic: true, channel: 'mining', provenance: MINED }, { category: 'ordinary' }), false);
  assert.strictEqual(R.eligible({ scope: 'real', channel: 'mining', provenance: MINED }, { category: 'event' }), false, 'édition événementielle');
  // Les valeurs écrites par le jeu sont bien celles de la liste
  assert.match(read('server/creatures.js'), /channel: 'mining',\s+provenance: \{ source: viaRage \? 'rage' : 'mining'/);
  assert.match(read('server/wildCave.js'), /channel: 'cave',.*provenance: \{ source: 'wild_cave'/);
});

test('les six œufs de progression réels éclosent Normaux', () => {
  const u = player(), sid = c().prepare("SELECT id FROM seasons WHERE status = 'active'").get()?.id
    ?? Number(c().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run().lastInsertRowid);
  c().prepare('INSERT INTO season_rankings (season_id, user_id, max_depth) VALUES (?, ?, 1000)').run(sid, u);
  creatures.processProgress(u);
  const eggs = c().prepare("SELECT uuid FROM creature_eggs WHERE owner_id = ? AND channel = 'progress'").all(u);
  assert.strictEqual(eggs.length, 6);
  for (const { uuid } of eggs) {
    creatures.incubate(u, { eggUuid: uuid, requestId: rid() });
    c().prepare("UPDATE creature_incubations SET progress_ms = json_extract(params, '$.durationMs') WHERE egg_uuid = ?").run(uuid);
    assert.strictEqual(hatch(u, uuid, never).result.creature.resonance, 'normal');
  }
});

test('une éclosion = un tirage : même requête, autre appareil et erreur ne relancent rien ; permanent ensuite', () => {
  const u = player(), e = ready(u, 'mining', MINED), key = rid();
  let rolls = 0;
  const roll = () => { rolls++; return 500; };
  assert.strictEqual(hatch(u, e, roll, key).result.creature.resonance, 'legendaire');
  const again = hatch(u, e, () => { rolls++; return 999_999; }, key);
  assert.ok(again.duplicate); assert.strictEqual(again.result.creature.resonance, 'legendaire');
  err(() => hatch(u, e, () => { rolls++; return 999_999; }), 'already_hatched');
  assert.strictEqual(rolls, 1);
  assert.strictEqual(creatures.playerView(u).creatures[0].resonance, 'legendaire');
  assert.throws(() => c().prepare("UPDATE creatures SET resonance = 'normal' WHERE egg_uuid = ?").run(e), /immuable \(#215\)/);
  // Œuf pas encore prêt : refusé avant tout tirage
  const f = creatures.mintEgg({ scope: 'real', userId: u, editionId: ED, channel: 'mining', provenance: MINED, mintKey: rid() }).uuid;
  creatures.incubate(u, { eggUuid: f, requestId: rid() });
  err(() => hatch(u, f, never), 'not_ready');
  // Tirage en panne : l'éclosion entière est annulée, l'œuf reste prêt
  const g = ready(u, 'mining', MINED);
  assert.throws(() => hatch(u, g, () => { throw new Error('panne'); }), /panne/);
  assert.strictEqual(c().prepare('SELECT status FROM creature_eggs WHERE uuid = ?').get(g).status, 'incubating');
  assert.strictEqual(hatch(u, g, () => 10_000).result.creature.resonance, 'rare');
  // Provenance du résultat : chances en vigueur gardées avec l'éclosion
  const op = JSON.parse(c().prepare("SELECT payload FROM creature_ops WHERE egg_uuid = ? AND kind = 'hatch'").get(e).payload);
  assert.deepStrictEqual(op.resonance, { level: 'legendaire', eligible: true, odds: { ...R.DEFAULT_ODDS } });
});

test('aucun indice avant l\'éclosion ; règle publique sans promettre les grottes tant qu\'elles ne donnent pas de vrais œufs', () => {
  const u = player(); ready(u, 'mining', MINED);
  const v = creatures.playerView(u);
  assert.ok(v.eggs.length && !/resonance/i.test(JSON.stringify(v.eggs)));
  assert.deepStrictEqual(v.resonance, { odds: { normal: 95, rare: 4, epique: 0.9, legendaire: 0.1 }, caves: false });
});

test('Diglings antérieurs : affichés Normaux, jamais réécrits', () => {
  const u = player(), e = ready(u, 'mining', MINED); hatch(u, e, () => 999_999);
  const row = c().prepare('SELECT * FROM creatures WHERE egg_uuid = ?').get(e), old = { ...row, uuid: crypto.randomUUID(), egg_uuid: crypto.randomUUID(), public_no: null, serial: 9999 };
  delete old.resonance;
  c().prepare(`INSERT INTO creatures (${Object.keys(old).join(', ')}) VALUES (${Object.keys(old).map(() => '?').join(', ')})`).run(...Object.values(old));
  creatures.init();
  assert.strictEqual(c().prepare('SELECT resonance FROM creatures WHERE uuid = ?').get(old.uuid).resonance, null);
  assert.strictEqual(creatures.creature(old.uuid).resonance, 'normal');
});

test('cosmétique seulement : à tirages égaux, une légendaire a exactement les mêmes valeurs qu\'une Normale', () => {
  const mk = n => { const u = player(), e = ready(u, 'mining', MINED); return creatures.hatch(u, { eggUuid: e, requestId: rid() }, { rand: () => 0.5, roll: () => n }).result.creature; };
  const pick = x => ({ stats: x.stats, skills: x.skills, level: x.level, xp: x.xp, stamina: x.stamina, staminaMax: x.staminaMax, rarity: x.rarity, variant: x.variant });
  assert.deepStrictEqual(pick(mk(0)), pick(mk(999_999)));
  const users = fs.readdirSync(path.join(ROOT, 'server')).filter(f => f.endsWith('.js') && /\bresonance\b/i.test(read(`server/${f}`)));
  assert.deepStrictEqual(users.sort(), ['adventures.js', 'creatures.js', 'resonance.js', 'tripHistory.js'], 'aucun moteur (combat, expédition, XP, économie) ne lit la Résonance');
  // #259 : l'historique la transmet seulement pour dessiner le portrait (même vue que nom, image, variante), jamais dans un calcul
  const seen = read('server/tripHistory.js').split('\n').filter(l => /\bresonance\b/i.test(l));
  assert.ok(seen.length === 2 && /^\s*if \(who\.size\) for \(const c of conn\(\)\.prepare\(`SELECT uuid, species_id sp, nickname, variant, resonance FROM creatures/.test(seen[0]) && /diglings\[c\.uuid\] = \{.*resonance: c\.resonance \?\? 'normal' \};$/.test(seen[1]), seen.join('\n'));
});

test('panel : somme exacte de 100 %, quatre niveaux ensemble, changement journalisé, statistiques', () => {
  const set = odds => creatures.updateSettings({ resonance: { odds } });
  for (const bad of [{ normal: 95, rare: 4, epique: 0.9, legendaire: 0.2 }, { normal: 101, rare: -1, epique: 0, legendaire: 0 }, { normal: 95, rare: 5 }, { normal: '95', rare: 4, epique: 0.9, legendaire: 0.1 },
    { normal: 95, rare: 4, epique: 0.99995, legendaire: 0.00005 }, { normal: NaN, rare: 4, epique: 0.9, legendaire: 0.1 }, null]) err(() => set(bad), 'bad_odds');
  const before = c().prepare('SELECT COUNT(*) n FROM creature_audit').get().n;
  set({ normal: 90, rare: 8, epique: 1.5, legendaire: 0.5 });
  assert.deepStrictEqual(creatures.settings().resonance.odds, { normal: 900_000, rare: 80_000, epique: 15_000, legendaire: 5_000 });
  const log = c().prepare("SELECT details FROM creature_audit WHERE action = 'settings' ORDER BY id DESC LIMIT 1").get();
  assert.strictEqual(c().prepare('SELECT COUNT(*) n FROM creature_audit').get().n, before + 1);
  assert.deepStrictEqual(JSON.parse(log.details)['resonance.odds'].from, { ...R.DEFAULT_ODDS });
  set(R.oddsToPct(R.DEFAULT_ODDS));
  const s = creatures.adminView().resonanceStats;
  assert.ok(s.counts.legendaire >= 1 && s.counts.legacy >= 1);
  assert.deepStrictEqual(R.normalize({ enabled: true, odds: { normal: 1 } }).odds, { ...R.DEFAULT_ODDS }, 'réglage illisible : valeurs par défaut');
});

test('rendu : module commun au jeu et au panel, quatre langues, effet fixe si les animations sont réduites, images présentes', () => {
  const DC = require('../public/js/creatures.js');
  for (const l of ['fr', 'en', 'nl', 'es']) for (const k of ['rz_rare', 'rz_epique', 'rz_legendaire', 'rz_s_rare', 'rz_s_epique', 'rz_s_legendaire', 'rz_all', 'rz_aria', 'rz_help', 'rz_help_btn', 'rz_src', 'rz_src_cave']) assert.ok(DC._txt[l][k], `${l}.${k}`);
  assert.match(DC._txt.fr.rz_rare, /^Résonance /); assert.match(DC._txt.en.rz_rare, /Resonance$/); assert.match(DC._txt.nl.rz_rare, /Resonantie$/); assert.match(DC._txt.es.rz_rare, /^Resonancia /);
  const DR = require('../public/js/resonance.js');
  assert.deepStrictEqual(DR.LEVELS, R.LEVELS.slice(1));
  const node = {}; assert.strictEqual(DR.apply(node, 'normal'), node); assert.strictEqual(DR.apply(node, undefined), node); assert.deepStrictEqual(node, {}, 'Normal : aucun badge, aucun effet');
  for (const l of DR.LEVELS) assert.ok(fs.statSync(path.join(ROOT, 'public', DR.image(l))).size < 20_000, l);
  assert.match(read('public/css/resonance.css'), /prefers-reduced-motion: reduce\) \{ \.cr-res-fx i, [^}]*animation: none/);
  for (const [f, re] of [['public/index.html', /css\/resonance\.css[\s\S]*js\/resonance\.js"[\s\S]*js\/creatures\.js"/], ['public/admin/index.html', /css\/resonance\.css[\s\S]*js\/resonance\.js"[\s\S]*creatures-admin\.js"/]]) assert.match(read(f), re);
});
