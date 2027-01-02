/**
 * #160 — Niveau du joueur et compétences : courbe exacte, crédit du passé, sources admises et exclues, plus haut compte payé, rejeu, multi-niveaux, points, rangs, effets aux rangs 1/2/5,
 * verrous (saison, magie, pause), commandes en cours intactes, aucune recharge offerte, drapeau, remboursement, réglages, remise à zéro de recette, textes et images.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-player-xp-160-'), 'unit.sqlite');
const db = require('../server/db');
const previews = require('../server/previews');
const monuments = require('../server/monuments');
const village = require('../server/village');
const sawmill = require('../server/sawmill');
const mechanics = require('../server/mechanics');
const magic = require('../server/magic');
const pick = require('../server/pickaxeCharges');
const X = require('../server/playerXp');
const { PlayerLevel: L } = require('../public/js/playerLevel');
const { DigSkills } = require('../public/js/playerSkills');

const MIN = 60_000, PUB = path.join(__dirname, '..', 'public'), CURVE = { base: 50, step: 25 };
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code || assert.fail(`${e.code} (${e.message}) au lieu de ${code}`), code);
let clock = Date.parse('2027-01-02T12:00:00Z'), seq = 0, S_OLD, S_PAST, S_NOW;
const season = (name, start, end, status) => db.createSeason(name, start, end, status).id;
function player({ mats = {}, types = [] } = {}) {
  const u = Number(c().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(`x160_user_${++seq}`, 'x', '2026-01-01 00:00:00').lastInsertRowid);
  db.upsertUserSave(u, JSON.stringify({ coins: 5_000_000, coinsCents: 500_000_000, coinSub: 0, walletV: 2, gems: 5, relicFragments: 5, depth: 1 }));
  for (const [i, q] of Object.entries(mats)) monuments.adjustStock('real', u, i, q, { kind: 'exploration', ref: rid() });
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u);
  const b = c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, ?, ?, 12, 2, 1)"); ['maison', ...types].forEach((t, i) => b.run(u, t, 12 + 4 * i));
  return u;
}
/** Blocs manuels validés au classement : ce que le serveur écrit après une sauvegarde. */
function blocks(u, n, sid = S_NOW, reported = n) {
  c().prepare(`INSERT INTO season_rankings (season_id, user_id, max_depth, manual_blocks, effective_manual_blocks, auto_blocks, is_active) VALUES (?, ?, 1, ?, ?, 9999, 1)
    ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`).run(sid, u, reported, n);
}
const give = (u, points) => { X.sync(u); c().prepare('UPDATE player_xp SET points = points + ? WHERE user_id = ?').run(points, u); c().prepare("INSERT INTO player_skill_log (user_id, kind, value, delta, points_after, at_ms) VALUES (?, 'level', 0, ?, (SELECT points FROM player_xp WHERE user_id = ?), 1)").run(u, points, u); };
const learn = (u, skill, to) => { for (let r = (X.playerView(u).skills.find(s => s.id === skill).rank) + 1; r <= to; r++) X.learn(u, { skill, rank: r, requestId: rid() }); };
const skill = (u, id) => X.playerView(u).skills.find(s => s.id === id);
const sound = () => assert.deepStrictEqual(X.adminView().broken, [], 'XP et points égaux à leur historique');
const pub = k => previews.updateSettings(k, { mode: 'public', go: 'GO', note: 'test #160' });
const fresh = () => c().prepare("UPDATE seasons SET start_at = '2026-12-28 00:00:00' WHERE id = ?").run(S_NOW);
const nextSeason = () => c().prepare("UPDATE seasons SET start_at = '2027-01-04 00:00:00' WHERE id = ?").run(S_NOW);

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); village.init(); require('../server/chestKeys').init(); require('../server/smelting').init();
  magic.init(); pick.init(); sawmill.init(); mechanics.init(); X.init(); X.init();
  c().exec("UPDATE seasons SET status = 'closed'"); S_OLD = season('ancienne', '2026-10-12 00:00:00', '2026-10-18 23:59:59', 'closed'); S_PAST = season('passée', '2026-12-21 00:00:00', '2026-12-27 23:59:59', 'closed'); S_NOW = season('en cours', '2026-12-28 00:00:00', '2027-01-03 23:59:59', 'active');
  for (const k of ['inventory', 'village', 'smelting', 'chest_keys', 'sawmill', 'mechanics']) pub(k);
  village._setNow(() => clock); X._setNow(() => clock);
});
test.after(() => { village._setNow(null); X._setNow(null); });

test('courbe : 50, 75, 100… et niveau exact à l\'XP près, sans plafond', () => {
  assert.deepStrictEqual([1, 2, 3, 4].map(n => L.need(n, CURVE)), [50, 75, 100, 125]);
  let sum = 0; for (let n = 1; n <= 400; n++) { assert.strictEqual(L.total(n, CURVE), sum); assert.strictEqual(L.levelFor(sum, CURVE), n); if (n > 1) assert.strictEqual(L.levelFor(sum - 1, CURVE), n - 1); sum += L.need(n, CURVE); }
  for (const flat of [{ base: 10, step: 0 }, { base: 10, step: 10_000 }]) for (const n of [1, 2, 7, 500]) { assert.strictEqual(L.levelFor(L.total(n, flat), flat), n); if (n > 1) assert.strictEqual(L.levelFor(L.total(n, flat) - 1, flat), n - 1); }
  assert.deepStrictEqual(L.progress(60, 2, CURVE), { into: 10, need: 75 }); assert.deepStrictEqual(L.progress(0, 9, CURVE), { into: 0, need: 250 }, 'barre jamais négative'); assert.ok(L.levelFor(1e12, CURVE) > 100_000);
});

test('ouverture : fermée avant la décision, ouverte une fois, passé crédité une fois et expliqué ; un OFF du panel est respecté', () => {
  const u = player(), v = player(); blocks(u, 270, S_OLD); blocks(u, 300, S_PAST); blocks(u, 90); blocks(v, 10);
  assert.strictEqual(X.sync(u), null); assert.strictEqual(X.levelOf(u), 1); err(() => X.playerView(u), 'preview_off'); assert.strictEqual(X.effectOf(u, 'main_experte'), 0);
  const r = X.applyOpening(); assert.ok(r && !r.error, JSON.stringify(r)); assert.strictEqual(X.applyOpening(), null); assert.ok(X.isPublic());
  const p = X.playerView(u); assert.deepStrictEqual([p.xp, p.level, p.points], [390, 5, 4], 'saison d\'avant la validation des blocs non reprise'); assert.deepStrictEqual(p.history, [{ day: '', source: 'blocks', n: 390, xp: 390 }]);
  assert.strictEqual(X.levelOf(u), 5, 'niveau lu par les autres modules (#300)'); assert.strictEqual(X.playerView(v).xp, 10); assert.deepStrictEqual(p.skills.map(s => s.rank), [0, 0, 0], 'aucun point dépensé à sa place');
  blocks(u, 100); previews.updateSettings(X.KEY, { mode: 'off' }); assert.strictEqual(X.applyOpening(), null); assert.ok(!X.isPublic()); assert.strictEqual(X.onSave(u), null); pub(X.KEY);
  assert.strictEqual(X.playerView(u).xp, 400, 'gagné pendant la pause : rattrapé, rien de perdu'); sound();
});

test('blocs : +1 par bloc manuel validé, jamais deux fois ; ni Auto-Dig, ni bloc refusé', () => {
  const u = player(); X.sync(u); blocks(u, 40); assert.strictEqual(X.onSave(u), null, 'pas de message par bloc'); assert.strictEqual(X.playerView(u).xp, 40, 'les 9999 blocs d\'Auto-Dig ne comptent pas');
  X.onSave(u); X.onSave(u); assert.strictEqual(X.playerView(u).xp, 40, 'F5, second appareil, rejeu'); blocks(u, 40, S_NOW, 400); X.onSave(u); assert.strictEqual(X.playerView(u).xp, 40, 'déclarés mais refusés');
  blocks(u, 5); X.onSave(u); blocks(u, 40); X.onSave(u); assert.strictEqual(X.playerView(u).xp, 40, 'baisse puis remontée'); blocks(u, 51); assert.deepStrictEqual(X.onSave(u), { level: 2, levels: 1, points: 1 });
  blocks(u, 2000); assert.deepStrictEqual(X.onSave(u), { level: 12, levels: 10, points: 11 }, 'plusieurs niveaux d\'un coup, un seul message'); assert.strictEqual(X.onSave(u), null);
  const s2 = season('suivante', '2027-01-11 00:00:00', '2027-01-17 23:59:59', 'closed'); blocks(u, 7, s2); assert.strictEqual(X.playerView(u).xp, 2007, 'nouvelle saison : on continue'); sound();
});

test('premières fois : une seule XP par fait, répétitions sans effet, essais et œufs d\'administration exclus', () => {
  const u = player(); X.sync(u); const xp = () => { clock += 31_000; X.onSave(u); return X.playerView(u).xp; };
  const craft = (item, done = 1) => c().prepare('INSERT INTO sawmill_crafts (user_id, item, qty, cost, version, started_ms, ready_ms, collected_ms) VALUES (?, ?, 1, ?, 1, 1, 2, ?)').run(u, item, '{}', done ? 3 : null);
  craft('planche_bois'); assert.strictEqual(xp(), 5); craft('planche_bois'); craft('planche_bois'); assert.strictEqual(xp(), 5, 'répéter une fabrication ne rapporte rien'); const id = craft('carriole_simple', 0).lastInsertRowid; assert.strictEqual(xp(), 5, 'en cours : pas encore'); c().prepare('UPDATE sawmill_crafts SET collected_ms = 3 WHERE id = ?').run(id); assert.strictEqual(xp(), 10);
  const op = (kind, type, scope = 'real') => c().prepare("INSERT INTO village_ops (scope, user_id, kind, payload, request_id) VALUES (?, ?, ?, ?, ?)").run(scope, u, kind, JSON.stringify({ type }), rid());
  op('build', 'puits'); assert.strictEqual(xp(), 20); op('build', 'puits'); op('build', 'forge', 'test'); assert.strictEqual(xp(), 20, 'second puits, bac à sable'); 
  const deco = c().prepare("SELECT id FROM village_catalog WHERE kind = 'decoration' LIMIT 1").get(); if (deco) { op('build', deco.id); assert.strictEqual(xp(), 20, 'décoration'); }
  assert.ok(X.FACTS.species[0].includes("scope = 'real'") && /synthetic = 0/.test(X.FACTS.species[0]) && /NOT IN \('admin', 'vip'\)/.test(X.FACTS.species[0])); for (const q of X.FACTS.challenge) assert.ok(!/daily|trial/.test(q));
  assert.deepStrictEqual(X.playerView(u).history.map(h => [h.day, h.source, h.xp]).sort(), [['2027-01-02', 'build', 10], ['2027-01-02', 'recipe', 10]]); sound();
});

test('chaque source citée existe dans le schéma complet du jeu', () => {
  const known = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/qa-reset-tables-270.json'), 'utf8'))); known.add('village_catalog');   // schéma complet, tenu à jour par test/qa-reset-270.test.js
  for (const [k, list] of Object.entries(X.FACTS)) for (const q of list) for (const [, t] of q.matchAll(/(?:FROM|JOIN) (\w+)/g)) assert.ok(known.has(t), `${k} : ${t}`);
});

test('points : rang r = r points, dans l\'ordre, une seule dépense par demande', () => {
  const u = player(); give(u, 15); const body = { skill: 'main_experte', rank: 1, requestId: rid() };
  assert.ok(!X.learn(u, body).duplicate); assert.ok(X.learn(u, body).duplicate, 'double tap'); assert.strictEqual(X.playerView(u).points, 14); err(() => X.learn(u, { ...body, rank: 2 }), 'request_reused');
  err(() => X.learn(u, { skill: 'main_experte', rank: 1, requestId: rid() }), 'rank_changed'); err(() => X.learn(u, { skill: 'main_experte', rank: 3, requestId: rid() }), 'rank_changed'); err(() => X.learn(u, { skill: 'vol', rank: 1, requestId: rid() }), 'bad_skill');
  for (const rank of [0, '2', 1.5, null]) err(() => X.learn(u, { skill: 'main_experte', rank, requestId: rid() }), 'bad_rank'); err(() => X.learn(u, { skill: 'main_experte', rank: 2, requestId: 'x' }), 'bad_request_id');
  learn(u, 'main_experte', 5); assert.strictEqual(X.playerView(u).points, 0, '1 + 2 + 3 + 4 + 5 = 15'); err(() => X.learn(u, { skill: 'main_experte', rank: 6, requestId: rid() }), 'max_rank');
  const v = player(); give(v, 2); learn(v, 'main_experte', 1); err(() => X.learn(v, { skill: 'main_experte', rank: 2, requestId: rid() }), 'no_points'); assert.deepStrictEqual([X.playerView(v).points, skill(v, 'main_experte').rank], [1, 1]);
  assert.throws(() => c().prepare('UPDATE player_skill_log SET delta = 99 WHERE user_id = ?').run(v), /ajout seul/); sound();
});

test('Main experte : −2 %, −4 %, −10 % sur les nouvelles commandes de planches et de pièces ; celles en cours et la carriole intactes', () => {
  const u = player({ mats: { bois: 900, planche_bois: 900, lingot_fer: 900, lingot_cuivre: 900, lingot_or: 900, lingot_argent: 900, lingot_platine: 900, lingot_etain: 900, lingot_bronze: 900 }, types: ['scierie', 'mecanique'] }); give(u, 20);
  const saw = (item, qty, extra = {}) => { const r = sawmill.start(u, { item, qty, requestId: rid(), ...extra }).result.readyMs - clock; return r; }, done = () => { clock += 30 * 86_400_000; sawmill.collect(u, { requestId: rid() }); };
  const view = () => sawmill.villageView(u), plank = view().items.find(i => i.plank), base = plank.minutes * MIN; assert.strictEqual(plank.pct, 0); assert.strictEqual(saw('planche_bois', 3), 3 * base);
  const before = view().job.endsAt; learn(u, 'main_experte', 1); assert.strictEqual(view().job.endsAt, before, 'commande en cours inchangée'); done();
  for (const [rank, pct] of [[1, 2], [2, 4], [5, 10]]) {
    learn(u, 'main_experte', rank); assert.strictEqual(view().items.find(i => i.plank).pct, pct); err(() => sawmill.start(u, { item: 'planche_bois', qty: 3, pct: pct + 2, requestId: rid() }), 'recipe_changed');
    assert.strictEqual(saw('planche_bois', 3, { pct }), Math.round(3 * base * (100 - pct) / 100), `rang ${rank}`); done();
    const mv = mechanics.villageView(u), part = mv.items.find(i => i.enabled); assert.strictEqual(mv.pct, pct);
    const r = mechanics.start(u, { item: part.id, qty: 1, pct, requestId: rid() }).result; assert.strictEqual(r.readyMs - clock, Math.round(part.minutes * MIN * (100 - pct) / 100), `pièce, rang ${rank}`); clock += 30 * 86_400_000; mechanics.collect(u, { requestId: rid() });
  }
  const cart = view().items.find(i => !i.plank && i.enabled !== false); assert.strictEqual(cart.pct, undefined); assert.strictEqual(saw(cart.id, 1), cart.minutes * MIN, 'carriole : durée normale'); done();
  assert.strictEqual(L.craftMs(61_000, 10), 60_000, 'jamais sous une minute'); assert.strictEqual(L.craftMs(30_000, 10), 30_000); previews.updateSettings(X.KEY, { mode: 'off' }); assert.strictEqual(saw('planche_bois', 1), base, 'drapeau OFF'); pub(X.KEY); assert.strictEqual(skill(u, 'main_experte').rank, 5); sound();
});

test('Endurance : verrouillée sans dépense avant la saison du 04/01, puis +1, +2, +5 % de réserve ; aucune charge offerte, aucun autre réglage touché', () => {
  const u = player(); give(u, 15);
  assert.deepStrictEqual([skill(u, 'endurance').lock, skill(u, 'endurance').from], ['season', '2027-01-04']); err(() => X.learn(u, { skill: 'endurance', rank: 1, requestId: rid() }), 'locked_season'); assert.strictEqual(X.playerView(u).points, 15);
  err(() => X.updateSettings({ enduranceFrom: '2026-12-01' }), 'bad_setting'); nextSeason();
  for (const [rank, pct] of [[1, 1], [2, 2], [5, 5]]) { learn(u, 'endurance', rank); assert.strictEqual(X.effectOf(u, 'endurance'), pct); }
  assert.strictEqual(X.playerView(u).points, 0); err(() => X.updateSettings({ enduranceFrom: '2027-02-01' }), 'bad_setting'); fresh(); assert.strictEqual(X.effectOf(u, 'endurance'), 0, 'jamais dans une saison commencée avant'); nextSeason();

  // Navigateur : mêmes formules, réserve conservée au changement de capacité
  const src = fs.readFileSync(path.join(PUB, 'js', 'pickaxeCharges.js'), 'utf8'), GameState = { pickaxe: { charges: 120, at: 1_000_000, depleted: false, capLevel: 0, speedLevel: 0 } };
  const P = new Function('GameState', 'module', `${src}; return PickaxeCharges;`)(GameState, {}), cfg = { enabled: true, capacity: 500, regenSeconds: 10, resumeThreshold: 0, capacityMult: [1, 1.1], speedMult: [1, 0.9], capacityPrices: [10], speedPrices: [10] };
  P.applyConfig(cfg, 1_000_000); assert.strictEqual(P.capacity(), 500); P.applyConfig({ ...cfg, capacityPct: 5 }, 1_000_000); assert.strictEqual(P.capacity(), 525); assert.strictEqual(P.capacity(1), L.capacity(550, 5)); assert.strictEqual(GameState.pickaxe.charges, 120, 'aucune charge offerte');
  GameState.pickaxe.charges = 500; GameState.pickaxe.at = 1_000_000; P.applyConfig(cfg, 1_000_000); GameState.pickaxe.at = 1_000_000; P.applyConfig({ ...cfg, capacityPct: 5 }, 1_000_000 + 3_600_000); assert.strictEqual(Math.floor(GameState.pickaxe.charges), 500, 'pleine depuis une heure : la place en plus reste vide');
  assert.strictEqual(P.regenSeconds(), 10, 'vitesse inchangée'); fresh(); sound();
});

test('Endurance côté serveur : configuration, réserve et contrôle anti-fraude avec la même capacité', () => {
  const u = player(), s = pick.getSettings(); pick.saveSettings({ mode: 'on' }); if (!pick.publicConfig(u).enabled) assert.fail('pioche à charges fermée dans ce test');
  give(u, 15); nextSeason(); const base = pick.baseCapacityOf(u); assert.strictEqual(pick.publicConfig(u).capacityPct, undefined); learn(u, 'endurance', 5); const cfg = pick.publicConfig(u);
  assert.strictEqual(cfg.capacityPct, 5); assert.strictEqual(cfg.capacity, s.capacity, 'base inchangée'); assert.strictEqual(pick.reserveOf(u, clock).charges, L.capacity(base, 5)); assert.strictEqual(pick.publicConfig(player()).capacityPct, undefined, 'les autres joueurs : rien'); assert.strictEqual(skill(u, 'endurance').base, base); fresh();
});

test('Canalisation : verrouillée sans dépense sans magie ou sans sort ; puis +1, +2, +5 de réserve, aucun mana offert', () => {
  const u = player(); give(u, 15); assert.strictEqual(skill(u, 'canalisation').lock, 'magic'); err(() => X.learn(u, { skill: 'canalisation', rank: 1, requestId: rid() }), 'locked_magic'); assert.strictEqual(skill(u, 'canalisation').base, undefined);
  const real = previews.access; previews.access = (k, id, ...a) => (k === magic.KEY && id === u ? { allowed: true, reason: 'owner' } : real(k, id, ...a));
  try {
    assert.strictEqual(magic.open(u), true); assert.strictEqual(skill(u, 'canalisation').lock, 'spell'); err(() => X.learn(u, { skill: 'canalisation', rank: 1, requestId: rid() }), 'locked_spell'); assert.strictEqual(X.playerView(u).points, 15);
    c().prepare('INSERT INTO magic_players (user_id, mana, found_ms, learned_ms) VALUES (?, 2, 1, 1)').run(u); const s = magic.settings(), cap = s.capacity, was = magic.playerView(u);
    for (const r of [1, 2, 5]) { learn(u, 'canalisation', r); assert.strictEqual(magic.capacityOf(u, s), cap + r); const v = magic.playerView(u); assert.deepStrictEqual([v.capacity, v.mana], [cap + r, 2], 'aucun mana offert'); assert.deepStrictEqual(v.spell, was.spell, 'coût, puissance et recharge inchangés'); }
  } finally { previews.access = real; }
  assert.strictEqual(X.effectOf(u, 'canalisation'), 0, 'accès retiré : plus d\'effet, rang gardé'); assert.strictEqual(skill(u, 'canalisation').rank, 5); sound();
});

test('réglages : bornes, version, rien de repris ; pause sans perte ; points rendus exactement', () => {
  const u = player(); blocks(u, 125); X.sync(u); assert.strictEqual(X.playerView(u).level, 3); const v0 = X.settings().version; assert.deepStrictEqual(X.updateSettings({ base: 50 }), { changed: false, changes: {} });
  for (const bad of [{ base: 0 }, { base: '50' }, { step: -1 }, { xp: { clics: 1 } }, { xp: { blocks: 1.5 } }, { skills: { vol: {} } }, { skills: { main_experte: { perRank: 50 } } }, { skills: { endurance: { enabled: 1 } } }, { enduranceFrom: '2027-02-31' }, null, []]) err(() => X.updateSettings(bad), 'bad_setting');
  X.updateSettings({ base: 500, xp: { blocks: 2 } }, { actor: 'test' }); const p = X.playerView(u); assert.deepStrictEqual([p.level, p.points, p.xp, p.into], [3, 2, 125, 0], 'niveau acquis gardé'); assert.strictEqual(X.settings().version, v0 + 1); blocks(u, 130); assert.strictEqual(X.playerView(u).xp, 135, 'nouveau barème pour la suite');
  X.updateSettings({ base: 50, xp: { blocks: 1 } }); assert.strictEqual(X.playerView(u).points, 2, 'aller-retour : aucun point en double'); learn(u, 'main_experte', 1);
  X.updateSettings({ skills: { main_experte: { enabled: false } } }); assert.deepStrictEqual([skill(u, 'main_experte').lock, X.effectOf(u, 'main_experte')], ['paused', 0]); err(() => X.learn(u, { skill: 'main_experte', rank: 2, requestId: rid() }), 'locked_paused'); X.updateSettings({ skills: { main_experte: { enabled: true } } }); assert.strictEqual(X.effectOf(u, 'main_experte'), 2);
  const r = X.refund('main_experte', { actor: 'test' }); assert.ok(r.players >= 1); assert.deepStrictEqual([X.playerView(u).points, skill(u, 'main_experte').rank], [2, 0]); assert.deepStrictEqual(X.refund('main_experte'), { players: 0, points: 0 }, 'jamais rendus deux fois'); err(() => X.refund('vol'), 'bad_skill'); assert.ok(X.adminView().audit.length >= 4); sound();
});

test('compte de recette : sa remise à zéro efface XP, points et rangs, et ne recompte aucun ancien bloc', () => {
  const tables = ['player_xp', 'player_xp_blocks', 'player_xp_days', 'player_xp_facts', 'player_skills', 'player_skill_log'], wiped = require('../server/qaAccount').tableNames(); for (const t of [...tables, 'season_rankings', 'sawmill_crafts', 'village_ops']) assert.ok(wiped.includes(t), `${t} effacée`);
});

test('écran : textes complets en cinq langues, images présentes, page et Profil raccordés', () => {
  const { TXT } = DigSkills._test, keys = Object.keys(TXT.fr).sort(); for (const l of ['en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(TXT[l]).sort(), keys, l); for (const k of keys) assert.deepStrictEqual((TXT[l][k].match(/\{\w+\}/g) || []).sort(), (TXT.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`); }
  for (const l of Object.keys(TXT)) for (const [k, v] of Object.entries(TXT[l])) assert.doesNotMatch(v, /b[êe]ta\b|\bTEST\b|\bpilote\b/i, `${l}.${k}`); for (const s of X.SOURCES) assert.ok(TXT.fr[`s_${s}`], s); for (const s of X.SKILLS) for (const k of ['n_', 'd_', 'note_']) assert.ok(TXT.fr[k + s.id]); for (const k of ['season', 'magic', 'spell', 'paused']) assert.ok(TXT.fr[`l_${k}`] && TXT.fr[`e_locked_${k}`]);
  for (const n of ['level', 'mining', 'craft', 'magic']) for (const z of [128, 256]) assert.ok(fs.statSync(path.join(PUB, 'assets/village/v1', `talent-${n}-${z}.webp`)).size > 2000); const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'), main = fs.readFileSync(path.join(PUB, 'js/main.js'), 'utf8');
  assert.ok(html.indexOf('js/playerLevel.js') > 0 && html.indexOf('js/playerLevel.js') < html.indexOf('js/playerSkills.js') && html.indexOf('js/quickTrial.js') < html.indexOf('js/playerSkills.js')); assert.match(main, /id="prof-skills"/); assert.match(main, /DigSkills\.onLevel\(res\.data\.playerLevel\)/); assert.ok(require('../server/news').APP_LINKS.includes('skills'));
});
