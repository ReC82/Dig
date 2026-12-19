/**
 * Pause ponctuelle des promotions à la clôture de S49 (ticket #98, décision du propriétaire du 05/12/2026).
 *
 * Simulation S48 → S49 → S50 → S51 sur une base temporaire (hors server/data/), horloge simulée :
 *   - S48 : clôture ordinaire, promotions #19 appliquées (le moteur n'est pas désactivé) ;
 *   - S49 « Saison 49-2026 » (début 30/11/2026) : classement figé, points, rapport et e-mail #94
 *     normaux, mais AUCUN changement de ligue, quels que soient les effectifs (0/1/3/10/100),
 *     y compris après un crash au milieu de la clôture puis reprise ;
 *   - S50 : saison active ordinaire, sa clôture (14/12) applique de nouveau les promotions #19
 *     (seuil 3, taux décroissant, au moins un promu), égalités départagées comme avant ;
 *   - S51 ouverte ensuite. Comptes et sauvegardes jamais réécrits.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const dir = makeTmpDir('dig-pause-98-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
delete process.env.CONTEST_REAL_PRIZES;

const cal       = require('../server/seasonCalendar');
const db        = require('../server/db');
const seasons   = require('../server/seasons');
const standings = require('../server/standings');
const points    = require('../server/rewardPoints');
const seasonMail = require('../server/seasonMail');

const conn = () => db.getDb();
const at   = iso => new Date(iso);

function quiet(fn) {
  const log = console.log, warn = console.warn;
  console.log = () => {}; console.warn = () => {};
  try { return fn(); } finally { console.log = log; console.warn = warn; }
}

let userSeq = 0;
function newUser(leagueId) {
  const id = conn().prepare('INSERT INTO users (username, password_hash, league_id) VALUES (?, ?, ?)')
    .run(`pause_user_${++userSeq}`, 'x', leagueId).lastInsertRowid;
  conn().prepare('INSERT INTO user_saves (user_id, data) VALUES (?, ?)').run(id, JSON.stringify({ gems: id }));
  return id;
}

function play(seasonId, userId, depth, blocks, reachedAt = null) {
  const leagueId = conn().prepare('SELECT league_id FROM users WHERE id = ?').get(userId).league_id;
  conn().prepare(`
    INSERT INTO season_rankings (season_id, user_id, league_id, max_depth, reported_max_depth, manual_blocks,
                                 effective_manual_blocks, manual_clicks, is_active, manual_blocks_reached_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`)
    .run(seasonId, userId, leagueId, depth, depth, blocks, blocks, blocks * 3, reachedAt);
}

function schedulerTick(now) {
  let active;
  for (let i = 0; i < 2; i++) {
    active = quiet(() => seasons.checkAndRotateSeason(now));
    standings.freezeMissingSnapshots(now);
    points.awardMissingSeasons(now);
  }
  return active;
}

const leaguesOfUsers = () => Object.fromEntries(
  conn().prepare('SELECT id, league_id FROM users ORDER BY id').all().map(u => [u.id, u.league_id]));
const accounts = () => ({
  users: conn().prepare('SELECT id, username, password_hash, email, created_at FROM users ORDER BY id').all(),
  saves: conn().prepare('SELECT user_id, data, version, saved_at FROM user_saves ORDER BY user_id').all(),
});
const levelOf = uid => conn().prepare(
  'SELECT l.level FROM users u JOIN leagues l ON l.id = u.league_id WHERE u.id = ?').get(uid).level;

test('getPromotionPause : uniquement la saison id 12 « Saison 49-2026 » commençant le 30/11/2026', () => {
  const p = seasons.getPromotionPause({ id: 12, name: 'Saison 49-2026', start_at: '2026-11-30 00:00:00' });
  assert.ok(p);
  assert.strictEqual(p.ticket, 98);
  for (const s of [
    { id: 13, name: 'Saison 50-2026', start_at: '2026-12-07 00:00:00' },
    { id: 11, name: 'Saison 48-2026', start_at: '2026-11-23 00:00:00' },
    { id: 12, name: 'Saison 49-2027', start_at: '2027-12-06 00:00:00' },
    { id: 12, name: 'Saison 49-2026', start_at: '2026-12-01 00:00:00' },   // même nom, autre début
    { id: 1,  name: 'Saison 49-2026', start_at: '2026-11-30 00:00:00' },   // base de test de la même semaine
    null,
  ]) assert.strictEqual(seasons.getPromotionPause(s), null, JSON.stringify(s));
  assert.strictEqual(seasons.PROMOTION_PAUSES.length, 1, 'une seule pause, pas de bascule globale');
  assert.ok(Object.isFrozen(seasons.PROMOTION_PAUSES));
});

test('S48 → S49 (pause) → S50 → S51 : effectifs 0/1/3/10/100, crash/reprise, e-mail', (t) => {
  const T0 = at('2026-11-25T10:00:00Z');   // mercredi de la semaine 48
  t.mock.timers.enable({ apis: ['Date'], now: T0.getTime() });
  quiet(() => db.initDb());
  db.getDb().prepare("UPDATE admin_config SET value = 'promotion' WHERE key = 'league_mode'").run();   // #152 : ce test vérifie les promotions (#19), pas la ligue unique
  quiet(() => seasonMail.init());
  conn().prepare("INSERT OR REPLACE INTO admin_config (key, value) VALUES ('min_active_players_per_league', '3')").run();
  conn().prepare("INSERT OR REPLACE INTO admin_config (key, value) VALUES ('promotion_rate', '0.5')").run();
  conn().prepare("INSERT OR REPLACE INTO admin_config (key, value) VALUES ('difficulty_coefficient', '0.45')").run();

  // Mêmes identifiants qu'en production : S48 = 11, S49 = 12, S50 = 13.
  // (base de test neuve : la saison créée par initDb est renumérotée avant toute donnée)
  conn().prepare('UPDATE seasons SET id = id + 10').run();
  conn().prepare("UPDATE sqlite_sequence SET seq = (SELECT MAX(id) FROM seasons) WHERE name = 'seasons'").run();
  const s48 = schedulerTick(T0);
  assert.strictEqual(s48.name, 'Saison 48-2026');
  assert.strictEqual(s48.id, 11);

  // Ligues de niveaux 0..5 (création comme le ferait une promotion) ; effectifs S49/S50 par niveau.
  const base = db.getLeagueByLevel(0);
  const leagues = [base];
  for (let lvl = 1; lvl <= 5; lvl++) leagues.push(db.getLeagueByLevel(lvl) ?? db.createLeague(`L${lvl}`, '🏆', lvl, 1, null, lvl));
  const SIZES = { 0: 100, 1: 10, 2: 3, 3: 1, 4: 0, 5: 0 };   // niveau 5 : cible des promus du niveau 4 (vide)
  const members = {};
  for (const [lvl, n] of Object.entries(SIZES)) members[lvl] = Array.from({ length: n }, () => newUser(leagues[lvl].id));

  // ── S48 : clôture ordinaire, avec un groupe à part (4 joueurs) pour prouver que le moteur promeut.
  const s48group = Array.from({ length: 4 }, () => newUser(base.id));
  s48group.forEach((u, i) => play(s48.id, u, 10, 50 - i));
  let now = at('2026-11-30T00:00:30Z');
  t.mock.timers.setTime(now.getTime());
  const s49 = schedulerTick(now);
  const c48 = db.getSeasonById(s48.id);
  assert.strictEqual(c48.status, 'closed');
  assert.strictEqual(JSON.parse(c48.config).promotionApplied, true);
  assert.strictEqual(JSON.parse(c48.config).promotionPause, undefined);
  assert.deepStrictEqual(s48group.map(levelOf), [1, 1, 0, 0], 'S48 : 2 promus sur 4 (moteur intact)');
  // Le promu de S48 reste un « joueur déjà en ligue supérieure » : il ne doit jamais être rétrogradé.

  // ── S49 : tout le monde joue (avec égalités parfaites en tête de chaque ligue).
  assert.strictEqual(s49.name, 'Saison 49-2026');
  assert.strictEqual(s49.id, 12);
  assert.strictEqual(s49.start_at, '2026-11-30 00:00:00');
  assert.strictEqual(s49.end_at, '2026-12-06 23:59:59', 'fin S49 = 07/12 00:59:59 Bruxelles');
  for (const ids of Object.values(members)) ids.forEach((u, i) => play(s49.id, u, 100, i < 2 ? 500 : 400 - i, '2026-12-01 10:00:00.000'));
  s48group.forEach((u, i) => play(s49.id, u, 5, 30 - i));
  const before49 = leaguesOfUsers();
  const acc0 = accounts();

  // Crash au milieu de la clôture (ouverture de S50 impossible) → tout est annulé, S49 reste active.
  conn().exec("CREATE TEMP TRIGGER crash98 BEFORE INSERT ON seasons BEGIN SELECT RAISE(ABORT, 'crash simulé'); END;");
  now = at('2026-12-07T00:00:20Z');            // lundi 07/12 01:00:20 Bruxelles
  t.mock.timers.setTime(now.getTime());
  quiet(() => seasons.checkAndRotateSeason(now));
  assert.strictEqual(db.getSeasonById(s49.id).status, 'active', 'crash : S49 toujours active');
  assert.deepStrictEqual(leaguesOfUsers(), before49, 'crash : aucune ligue modifiée');
  conn().exec('DROP TRIGGER crash98');

  // Reprise : le planificateur rejoue la clôture (deux fois, idempotent).
  const s50 = schedulerTick(now);
  schedulerTick(now);
  const c49 = db.getSeasonById(s49.id);
  const cfg49 = JSON.parse(c49.config);
  assert.strictEqual(c49.status, 'closed');
  assert.strictEqual(cfg49.promotionApplied, false);
  assert.strictEqual(cfg49.promotionPause.ticket, 98);
  assert.strictEqual(cfg49.promotionPause.seasonId, s49.id);
  assert.deepStrictEqual(leaguesOfUsers(), before49, 'S49 : ZÉRO promotion, ZÉRO relégation');
  assert.strictEqual(levelOf(s48group[0]), 1, 'promu de S48 non rétrogradé');
  for (const r of cfg49.report) {
    assert.strictEqual(r.promoted, 0);
    assert.strictEqual(r.reason, 'promotion_pause');
  }
  assert.deepStrictEqual(cfg49.report.map(r => [r.leagueLevel, r.activePlayers]),
    [[0, 100 + 2], [1, 10 + 2], [2, 3], [3, 1]], 'rapport : chaque ligue non vide listée, effectifs exacts');
  // Classement figé et points normaux.
  const snap49 = standings.getSnapshot(s49.id);
  assert.ok(snap49, 'S49 : classement figé');
  assert.strictEqual(snap49.participants, 100 + 10 + 3 + 1 + 4);
  assert.ok(points.seasonAwards(s49.id).length > 0, 'S49 : points de récompense attribués normalement');
  assert.strictEqual(points.auditSeason(s49.id).ok, true, 'S49 : audit points/classement figé OK');
  // E-mail de clôture #94 : classement intégral + mention de la pause.
  const mail = seasonMail.buildEndMail(s49.id, { now });
  assert.ok(mail && mail.ranked === snap49.participants, 'e-mail S49 : classement intégral');
  assert.match(mail.text, /promotions suspendues pour cette clôture/);
  assert.doesNotMatch(mail.text, /promu\(s\)/);

  // ── S50 : saison test ordinaire.
  assert.strictEqual(s50.name, 'Saison 50-2026');
  assert.strictEqual(s50.start_at, '2026-12-07 00:00:00');
  assert.strictEqual(s50.status, 'active');
  assert.strictEqual(seasons.getPromotionPause(s50), null);
  const order = {};   // ordre attendu par ligue (blocs manuels décroissants, égalité → premier arrivé)
  for (const [lvl, ids] of Object.entries(members)) {
    ids.forEach((u, i) => play(s50.id, u, 50, i < 2 ? 900 : 800 - i, i === 0 ? '2026-12-08 09:00:00.000' : '2026-12-09 09:00:00.000'));
    order[lvl] = ids;
  }
  const before50 = leaguesOfUsers();

  now = at('2026-12-14T00:00:20Z');            // lundi 14/12 01:00:20 Bruxelles
  t.mock.timers.setTime(now.getTime());
  const s51 = schedulerTick(now);
  const c50 = db.getSeasonById(s50.id);
  const cfg50 = JSON.parse(c50.config);
  assert.strictEqual(c50.status, 'closed');
  assert.strictEqual(cfg50.promotionApplied, true, 'S50 : promotions de nouveau appliquées');
  assert.strictEqual(cfg50.promotionPause, undefined);
  const byLevel = Object.fromEntries(cfg50.report.map(r => [r.leagueLevel, r]));
  const expected = lvl => {
    const total = SIZES[lvl];
    return Math.min(total, Math.max(1, Math.floor(total * (0.5 / (1 + lvl * 0.45)))));
  };
  for (const lvl of [0, 1, 2]) {
    assert.strictEqual(byLevel[lvl].skipped, false, `niveau ${lvl} promeut`);
    assert.strictEqual(byLevel[lvl].promoted, expected(lvl), `niveau ${lvl} : formule #19`);
    assert.deepStrictEqual(byLevel[lvl].promotedUsers.map(p => p.userId), order[lvl].slice(0, expected(lvl)),
      `niveau ${lvl} : ordre du classement, égalité au premier arrivé`);
  }
  assert.strictEqual(byLevel[3].reason, 'not_enough_players', '1 joueur < seuil 3');
  assert.strictEqual(byLevel[4], undefined, 'ligue vide ignorée');
  // Effets réels : promus montés d'un niveau, les autres inchangés, personne rétrogradé.
  const after50 = leaguesOfUsers();
  for (const lvl of [0, 1, 2, 3]) {
    order[lvl].forEach((u, i) => {
      assert.strictEqual(levelOf(u), Number(lvl) + (lvl < 3 && i < expected(lvl) ? 1 : 0), `user ${u}`);
    });
  }
  for (const uid of Object.keys(before50)) assert.ok(
    db.getLeagueById(after50[uid]).level >= db.getLeagueById(before50[uid]).level, 'jamais de relégation');
  const mail50 = seasonMail.buildEndMail(s50.id, { now });
  assert.match(mail50.text, /promu\(s\)/);
  assert.doesNotMatch(mail50.text, /promotions suspendues/);

  // ── S51 ouverte, comptes/sauvegardes intacts.
  assert.strictEqual(s51.name, 'Saison 51-2026');
  assert.strictEqual(s51.status, 'active');
  assert.deepStrictEqual(accounts(), acc0, 'comptes et sauvegardes jamais réécrits');
  assert.strictEqual(conn().prepare("SELECT COUNT(*) n FROM seasons WHERE status = 'active'").get().n, 1);
});

test('S49 close : double clôture refusée (idempotence)', () => {
  const s = conn().prepare("SELECT * FROM seasons WHERE name = 'Saison 49-2026'").get();
  assert.ok(s && s.status === 'closed');
  assert.throws(() => quiet(() => seasons.closeActiveSeason(s.id)), /déjà/, 'double clôture refusée');
});
