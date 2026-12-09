/**
 * Missions graduées et « 🎁 Bonus du jour », ticket #68 (demande du propriétaire du 06/12/2026) :
 * - validation : paliers de difficulté (5 à 7 missions selon la profondeur, Facile → Défi), bonus du jour borné
 *   (1–25 %, 1–48 h) ; les versions publiées avant ce réglage = aucun bonus ;
 * - rotation graduée : débutant / régulier / avancé (439 m, niv. 15) : nombre de missions, paliers triés, missions
 *   distinctes, au plus 2 missions « blocs », pas de gemme avant leur profondeur, améliorations seulement en
 *   Facile/Intermédiaire, objectifs croissants avec le palier, pièces indexées sur la profondeur, reproductible ;
 * - moteur serveur : compteurs serveur (blocs manuels validés #73, minerais crédités #38), palier enregistré,
 *   bonus verrouillé jusqu'à la DERNIÈRE réclamation, attribué une seule fois (rejeu, F5, double clic), prolongé
 *   sans cumul de pourcentage (#47, plafond 2 × durée), conservé après retour OFF, arrêt par publication ;
 *   changement de jour (minuit Bruxelles), missions attribuées avant la publication inchangées ;
 * - jeu : multiplicateur borné, expiré = 1, décomposition « 🎁 » des pièces du bloc, ligne de la fiche Pièces.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');
const vm     = require('vm');

const dir = makeTmpDir('dig-missions-graded-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db      = require('../server/db');
const blocks  = require('../server/blockCatalog');
const catalog = require('../server/missionCatalog');
const live    = require('../server/missionsLive');

db.initDb();
blocks.init();
catalog.init();
live.init();
require('../server/badges').init();   // statistiques serveur (minerais crédités, #38)
const SEASON = (db.getActiveSeason() ?? db.createSeason('Test #68 missions', '2026-12-01 00:00:00', '2026-12-31 23:59:59', 'active')).id;

const H = 3_600_000;
const T0 = Date.parse('2026-12-07T09:00:00Z');   // lundi 10:00 à Bruxelles
const conn = () => db.getDb();
const clone = x => JSON.parse(JSON.stringify(x));
const errStatus = fn => { try { fn(); return 0; } catch (e) { if (!(e instanceof catalog.CatalogError)) throw e; return e.status; } };
const save = (userId, data) => db.upsertUserSave(userId, JSON.stringify(data));
const load = userId => JSON.parse(db.getUserSave(userId).data);
let n = 0;
const newUser = () => { n++; return db.createUser(`grad${n}`, `grad${n}@example.invalid`, 'x').id; };
const UP = { pickaxe: 15, luck: 12, bag: 12, autodig: 4, fragment_shop: 0 };
const profileAt = (depth, upgrades = UP, accountDays = 60) => ({ depth, accountDays, upgrades });
const PROP_ROT = clone(catalog.PROPOSAL.rotation);
const propMissions = () => [...catalog.getPublished().missions.map(m => ({ ...m, ...clone(catalog.PROPOSAL.missions[m.id] ?? {}) })), ...clone(catalog.PROPOSAL.newMissions)];

test('validation : paliers de difficulté et bonus du jour bornés ; versions anciennes = aucun bonus', () => {
  assert.deepStrictEqual(catalog.getPublished().dayBoost, { enabled: false, coinsPct: 0, hours: 0 });
  assert.deepStrictEqual(catalog.normalizeDayBoost({}), { enabled: false, coinsPct: 0, hours: 0 });
  assert.deepStrictEqual(catalog.normalizeDayBoost({ enabled: true, coinsPct: 10, hours: 24 }), { enabled: true, coinsPct: 10, hours: 24 });
  for (const bad of [{ enabled: true, coinsPct: 0, hours: 24 }, { enabled: true, coinsPct: 26, hours: 24 }, { enabled: true, coinsPct: 10, hours: 49 },
    { enabled: true, coinsPct: 10.25, hours: 24 }, { enabled: false, coinsPct: 10, hours: 0 }]) {
    assert.strictEqual(errStatus(() => catalog.normalizeDayBoost(bad)), 400, JSON.stringify(bad));
  }
  const g = catalog.normalizeGraded({ rewardShare: 0.05, bands: [{ fromDepth: 1, tiers: ['challenge', 'easy', 'mid'] }] });
  assert.deepStrictEqual(g.bands[0].tiers, ['easy', 'mid', 'challenge'], 'paliers triés du plus facile au Défi');
  for (const bad of [{ bands: [] }, { bands: [{ fromDepth: 5, tiers: ['easy'] }] }, { bands: [{ fromDepth: 1, tiers: Array(8).fill('easy') }] },
    { bands: [{ fromDepth: 1, tiers: ['facile'] }] }, { bands: [{ fromDepth: 1, tiers: ['easy'] }, { fromDepth: 1, tiers: ['easy'] }] },
    { rewardShare: 0.9, bands: [{ fromDepth: 1, tiers: ['easy'] }] }]) {
    assert.strictEqual(errStatus(() => catalog.normalizeGraded(bad)), 400, JSON.stringify(bad));
  }
  assert.strictEqual(errStatus(() => catalog.normalizeRotation({ ...PROP_ROT, mode: 'origin' })), 400, 'paliers ⇒ adaptative');
  assert.strictEqual(errStatus(() => catalog.normalizeRotation({ ...PROP_ROT, dayBlocks: 0 })), 400, 'paliers ⇒ journée de référence');
  const v = catalog.validateCatalog(propMissions(), PROP_ROT, { dayBoost: catalog.PROPOSAL.dayBoost });
  assert.deepStrictEqual(v.errors, []);
  assert.ok(v.warnings.some(w => /Bonus du jour activé/.test(w)));
});

test('rotation graduée : 5 à 7 missions selon la profondeur, paliers, diversité, objectifs adaptés et reproductibles', () => {
  const cat = { missions: catalog.validateCatalog(propMissions(), PROP_ROT).missions, rotation: catalog.normalizeRotation(PROP_ROT) };
  const cases = [
    { p: profileAt(5, { pickaxe: 1, luck: 0, bag: 0, autodig: 0, fragment_shop: 0 }, 0), n: 5 },
    { p: profileAt(20, { pickaxe: 2, luck: 0, bag: 1, autodig: 0, fragment_shop: 0 }, 1), n: 5 },
    { p: profileAt(100, { pickaxe: 8, luck: 4, bag: 5, autodig: 2, fragment_shop: 2 }, 14), n: 6 },
    { p: profileAt(439), n: 7 },   // joueur avancé arrivé tard (niv. 15, 438 m)
  ];
  const ranks = catalog.TIERS;
  for (const { p, n: want } of cases) {
    for (let k = 0; k < 14; k++) {
      const date = new Date(T0 + k * 864e5).toISOString().slice(0, 10);
      const { missions } = catalog.planDay(cat, { date, profile: p, playerKey: 'x', history: [] });
      // Autant de missions que de paliers ; une de moins au plus quand les types faisables manquent (jamais moins de 5)
      const tiers = catalog.tiersFor(cat.rotation, p.depth);
      assert.strictEqual(tiers.length, want);
      assert.ok(missions.length >= Math.max(5, want - 1) && missions.length <= want, `${p.depth} m, ${date} : ${missions.length} missions`);
      assert.strictEqual(new Set(missions.map(m => m.id)).size, missions.length, 'missions distinctes');
      assert.strictEqual(missions.at(-1).tier, 'challenge', 'toujours un Défi');
      for (let i = 1; i < missions.length; i++) assert.ok(ranks[missions[i].tier].rank >= ranks[missions[i - 1].tier].rank);
      // Au plus 2 missions « blocs » ; à 5 m (trop peu de types faisables), une 3e plutôt qu'un emplacement vide
      assert.ok(missions.filter(m => ['break_blocks', 'break_manual', 'depth_gain'].includes(m.type)).length <= (p.depth >= 20 ? 2 : 3), 'missions « blocs »');
      if (p.depth < 35) assert.ok(!missions.some(m => m.type === 'find_gems'), 'aucune gemme avant 35 m');
      for (const m of missions) {
        if (m.type === 'buy_upgrades') assert.ok(['easy', 'mid'].includes(m.tier) && m.target <= 2, 'améliorations : Facile ou Intermédiaire');
        assert.ok(m.target >= 1 && m.reward.coins >= 10);
        assert.ok(m.reward.gems <= 1);
      }
      // Reproductible : même date, même joueur, même profil → mêmes missions
      assert.deepStrictEqual(catalog.planDay(cat, { date, profile: p, playerKey: 'x', history: [] }).missions, missions);
    }
  }
  // Objectifs croissants avec le palier ; pièces indexées sur la profondeur (jamais un objectif trivial en profondeur)
  const exp = t => catalog.expectedPerDay(profileAt(439), Math.round((catalog.gradedBand(PROP_ROT, 439).dayBlocks ?? PROP_ROT.dayBlocks) * catalog.TIERS[t].share));
  const blocksT = ['easy', 'mid', 'hard', 'challenge'].map(t => catalog.gradedTarget('break_blocks', t, profileAt(439), exp(t)));
  assert.deepStrictEqual(blocksT, [...blocksT].sort((a, b) => a - b));
  assert.ok(blocksT[3] <= PROP_ROT.dayBlocks, 'Défi ≤ journée de référence (pas des heures de jeu)');
  const coins20 = catalog.gradedTarget('earn_coins', 'mid', profileAt(20), catalog.expectedPerDay(profileAt(20), 42));
  const coins439 = catalog.gradedTarget('earn_coins', 'mid', profileAt(439), exp('mid'));
  assert.ok(coins439 > coins20 * 10, `pièces : ${coins20} à 20 m, ${coins439} à 439 m`);
  assert.strictEqual(catalog.gradedTarget('buy_upgrades', 'hard', profileAt(100, { pickaxe: 1, luck: 0, bag: 0, autodig: 0, fragment_shop: 0 }), exp('hard')), null);
  assert.strictEqual(catalog.gradedTarget('buy_upgrades', 'easy', profileAt(439, { pickaxe: 15, luck: 12, bag: 12, autodig: 6, fragment_shop: 10 }), exp('easy')), null, 'tout au maximum');
});

test('simulateur : proposition graduée chiffrée (missions, chance de tout réussir, valeur du bonus du jour), aucune écriture', () => {
  const sim = catalog.simulate({ source: 'proposal', days: 7, start: '2026-12-07', profiles: [{ id: 'debutant' }, { id: 'regulier' }, { id: 'avance' }] });
  assert.strictEqual(catalog.getDraft(), null);
  for (const p of sim.profiles) {
    assert.ok(p.plan.every(d => d.missions.length >= 5 && d.missions.length <= 7));
    assert.ok(p.plan.every(d => d.missions.every(m => m.tier && m.chance >= 0 && m.chance <= 1)));
    const b = p.stats.dayBoost;
    assert.deepStrictEqual([b.enabled, b.coinsPct, b.hours], [true, 10, 24]);
    assert.ok(b.avgChanceAllDone >= 0 && b.avgChanceAllDone <= 1);
    assert.ok(b.coinsVsMining <= 0.1 + 1e-9, 'au plus +10 % des pièces du minage');
  }
});

// ── Moteur serveur ────────────────────────────────────────────────────────────

function publishGraded(dayBoost = catalog.PROPOSAL.dayBoost) {
  catalog.loadProposalIntoDraft();
  catalog.setDraftDayBoost(dayBoost);
  return catalog.getDraft() ? catalog.publishDraft({ note: 'test #68 06/12' }) : null;   // déjà en vigueur : rien à publier
}
const baseSave = extra => ({ coins: 100, gems: 2, depth: 120, pickaxeLevel: 8, upgrades: { luck: 4, bag: 5, autodig: 2, fragment_shop: 2 },
  stats: { blocksDestroyed: 500, totalCoinsEarned: 9000, gemsFound: 3, chestsFound: 4, totalUpgradesBought: 6 }, ...extra });
/** Tous les compteurs (sauvegarde ET serveur) bien au-delà de n'importe quel objectif. */
function progressAll(userId, d, k = 1) {
  const season = SEASON;
  conn().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (?, ?, ?, ?)
      ON CONFLICT DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`)
    .run(season, userId, 5000 * k, 5000 * k);
  conn().prepare(`INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, 'blocks:charbon', ?)
      ON CONFLICT(user_id, stat) DO UPDATE SET value = excluded.value`).run(userId, 3000 * k);
  const next = { ...d, depth: d.depth + 500 * k, stats: { ...d.stats, blocksDestroyed: d.stats.blocksDestroyed + 5000 * k,
    totalCoinsEarned: d.stats.totalCoinsEarned + 1e9 * k, gemsFound: d.stats.gemsFound + 100 * k, chestsFound: d.stats.chestsFound + 100 * k,
    totalUpgradesBought: d.stats.totalUpgradesBought + 20 * k } };
  save(userId, next);
  return next;
}

test('moteur serveur : missions graduées, compteurs serveur, bonus du jour attribué UNE fois à la dernière réclamation', () => {
  const u = newUser();
  save(u, baseSave());
  // Rangée de classement existante (les compteurs serveur partent de cette valeur au début de la journée)
  conn().prepare('INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (?, ?, 10, 10)').run(SEASON, u);
  publishGraded();
  live.setSettings({ mode: 'pilot', pilots: [db.getUserById(u).username] });
  let view = live.playerView(u, { nowMs: T0 });
  assert.strictEqual(view.live, true);
  assert.ok([5, 6].includes(view.missions.length), '120 m → 6 paliers');
  assert.ok(view.missions.every(m => catalog.TIERS[m.tier]), 'palier enregistré avec chaque mission');
  assert.deepStrictEqual({ ...view.dayBonus }, { enabled: true, coinsPct: 10, hours: 24, total: view.missions.length, claimed: 0, earned: false });
  assert.ok(view.nextDayAt > T0 && live.today(view.nextDayAt) !== live.today(T0) && live.today(view.nextDayAt - 1) === live.today(T0), 'minuit de Bruxelles');
  assert.strictEqual(view.boost, undefined);

  progressAll(u, load(u));
  live.observeSave(u, load(u), { nowMs: T0 + 60_000 });
  const day = live.ensureDay(u, { nowMs: T0 });
  assert.ok(day.counters.break_manual.gained >= 4990, 'blocs manuels validés : compteur serveur');
  assert.ok(day.counters.mine_ores.gained >= 3000, 'minerais crédités : compteur serveur');

  const slots = view.missions.map(m => m.slot);
  for (const s of slots.slice(0, -1)) {
    const r = live.claim(u, { slot: s, nowMs: T0 + H });
    assert.strictEqual(r.bonusGranted, false, 'pas avant la dernière mission');
  }
  assert.strictEqual(live.activeBoost(u, { nowMs: T0 + H }), null);
  const last = live.claim(u, { slot: slots.at(-1), nowMs: T0 + 2 * H });
  assert.strictEqual(last.bonusGranted, true);
  assert.deepStrictEqual({ pct: last.boost.pct, endsAt: last.boost.endsAt }, { pct: 10, endsAt: T0 + 26 * H });
  // Rejeu (double clic, F5, autre appareil) : même résultat, aucun second bonus
  const again = live.claim(u, { slot: slots.at(-1), nowMs: T0 + 2 * H + 5 });
  assert.deepStrictEqual([again.replayed, again.bonusGranted], [true, false]);
  live.playerView(u, { nowMs: T0 + 3 * H });
  assert.strictEqual(conn().prepare('SELECT COUNT(*) AS c FROM daily_mission_bonus WHERE user_id = ?').get(u).c, 1);
  assert.throws(() => conn().prepare('UPDATE daily_mission_bonus SET coins_pct = 50').run(), /ajout seul/);
  view = live.playerView(u, { nowMs: T0 + 3 * H });
  assert.strictEqual(view.dayBonus.earned, true);
  assert.strictEqual(view.dayBonus.claimed, view.missions.length);
  assert.strictEqual(view.boost.pct, 10);
  // Aucun effet sur les gemmes, pièces de la sauvegarde ou classement : seul le jeu applique le pourcentage
  const ev = conn().prepare("SELECT metadata FROM user_events WHERE user_id = ? AND event_type = 'daily_mission_bonus'").all(u);
  assert.strictEqual(ev.length, 1);

  // Lendemain (après minuit Bruxelles) : nouvelles missions, bonus verrouillé, boost de la veille toujours actif
  const T1 = T0 + 15 * H;   // mardi 01:00 à Bruxelles
  assert.notStrictEqual(live.today(T1), live.today(T0));
  const v1 = live.playerView(u, { nowMs: T1 });
  assert.strictEqual(v1.dayBonus.earned, false);
  assert.strictEqual(v1.boost.endsAt, T0 + 26 * H, 'boost de la veille conservé');
  progressAll(u, load(u), 2);
  live.observeSave(u, load(u), { nowMs: T1 + 60_000 });
  let r;
  for (const m of v1.missions) r = live.claim(u, { slot: m.slot, nowMs: T1 + H });
  assert.strictEqual(r.bonusGranted, true);
  // #47 : durée AJOUTÉE au temps restant (11 h restantes + 24 h), plafond 2 × 24 h ; pourcentage jamais additionné
  assert.deepStrictEqual({ pct: r.boost.pct, endsAt: r.boost.endsAt }, { pct: 10, endsAt: T0 + 50 * H });
  assert.ok(r.boost.endsAt - (T1 + H) <= 48 * H);
  const det = JSON.parse(conn().prepare('SELECT details FROM daily_mission_bonus WHERE user_id = ? AND day = ?').get(u, live.today(T1)).details);
  assert.strictEqual(det.extended.from, T0 + 26 * H);

  // Retour OFF : le boost acquis reste appliqué jusqu'à son terme, aucune nouvelle attribution
  live.setSettings({ mode: 'off' });
  const off = live.playerView(u, { nowMs: T1 + 2 * H });
  assert.strictEqual(off.live, false);
  assert.strictEqual(off.boost.pct, 10);
  assert.strictEqual(live.activeBoost(u, { nowMs: T0 + 50 * H + 1 }), null, 'expiré = plus rien');
});

test('arrêt du bonus : une publication qui le désactive bloque les nouvelles attributions (missions du jour inchangées)', () => {
  const u = newUser();
  save(u, baseSave());
  publishGraded();
  live.setSettings({ mode: 'pilot', pilots: [db.getUserById(u).username] });
  const T = T0 + 3 * 864e5;
  const before = live.playerView(u, { nowMs: T });
  // Publication d'une version sans bonus le même jour : missions déjà attribuées inchangées, bonus coupé
  catalog.setDraftDayBoost({ enabled: false, coinsPct: 10, hours: 24 });
  catalog.publishDraft({ note: 'arrêt test' });
  const after = live.playerView(u, { nowMs: T + 60_000 });
  assert.deepStrictEqual(after.missions.map(m => `${m.id}:${m.target}:${m.tier}`), before.missions.map(m => `${m.id}:${m.target}:${m.tier}`));
  assert.strictEqual(after.dayBonus.enabled, false);
  progressAll(u, load(u));
  live.observeSave(u, load(u), { nowMs: T + 120_000 });
  let r;
  for (const m of after.missions) r = live.claim(u, { slot: m.slot, nowMs: T + H });
  assert.strictEqual(r.bonusGranted, false);
  assert.strictEqual(live.activeBoost(u, { nowMs: T + H }), null);
  live.setSettings({ mode: 'off' });
});

// ── Jeu (navigateur) ──────────────────────────────────────────────────────────

function client() {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const ctx = { console, Intl, Math, Date, JSON, location: { search: '' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { documentElement: {}, querySelectorAll: () => [], head: { appendChild() {} }, createElement: () => ({}), getElementById: () => null } };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(`${read('public/js/i18n.js')}\n;this.I18n = I18n; this.t = t;`, ctx);
  for (const f of ['escapeHtml.js', 'balance.js', 'gameState.js', 'numFmt.js', 'microBonus.js', 'upgrades.js', 'relics.js', 'pickaxeCharges.js', 'blockTrace.js', 'hudSheets.js']) {
    vm.runInContext(read(`public/js/${f}`), ctx, { filename: f });
  }
  vm.runInContext('this.Blocks = { current: null, displayName: t => t.name }; this.GS = GameState; this.H = HudSheets; this.U = Upgrades;', ctx);
  return ctx;
}

test('jeu : multiplicateur du bonus du jour borné, expiré = 1, visible dans la décomposition et la fiche Pièces', () => {
  const c = client();
  const now = Date.now();
  assert.strictEqual(c.GS.getDayBoostMultiplier(now), 1);
  c.GS.setDayBoost({ pct: 10, endsAt: now + 5 * H }, now);
  assert.ok(Math.abs(c.GS.getDayBoostMultiplier(now) - 1.1) < 1e-12);
  assert.strictEqual(c.GS.getDayBoostMultiplier(now + 6 * H), 1, 'expiré');
  for (const bad of [{ pct: 80, endsAt: now + H }, { pct: 10, endsAt: now - 1 }, { pct: 10, endsAt: now + 72 * H }, null]) {
    c.GS.setDayBoost(bad, now);
    assert.strictEqual(c.GS.getDayBoostMultiplier(now), 1, JSON.stringify(bad));
  }
  c.GS.setDayBoost({ pct: 10, endsAt: now + 5 * H }, now);
  const b = c.U.getRewardBreakdown(100, 1, c.GS.getDayBoostMultiplier());
  assert.ok(b.factors.some(f => f.key === 'day'));
  assert.strictEqual(b.total, Math.ceil(100 * c.U.getRewardMultiplier() * 1.1));
  c.Blocks.current = { type: { name: 'Pierre', category: 'pierre', isChest: false }, reward: 100 };
  const m = c.H.coinsModel(now);
  assert.strictEqual(m.dayActive, true);
  assert.ok(Math.abs(m.mult - c.U.getRewardMultiplier() * 1.1) < 1e-9);
  assert.match(c.H.coinsHtml(m), /🎁/);
  // Coffre ×2 (#47) et bonus du jour : deux facteurs distincts, multipliés
  c.GS.setCoinBoost(2, H, now);
  assert.strictEqual(c.U.getRewardBreakdown(100, c.GS.getCoinBoostMultiplier(), c.GS.getDayBoostMultiplier()).total, Math.ceil(100 * c.U.getRewardMultiplier() * 2 * 1.1));
});
