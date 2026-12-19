/**
 * Ligue unique de la bêta et suspension des promotions (ticket #152, GO du propriétaire du 19/12/2026).
 *
 * Base temporaire (hors server/data/), horloge simulée, effectifs proches de la production du 19/12 :
 *   - décision unique `issue152-single-league-2026-12-19` : league_mode promotion → single, jamais rejouée,
 *     jamais par-dessus un réglage modifié dans le panel ;
 *   - S51 (14/12 → 20/12) : 6 joueurs Mimosa + 2 Bronze. Sa clôture (21/12 01:00 Bruxelles) fige le classement
 *     AVEC les ligues de S51 (rang dans la ligue conservé), attribue les points, ne promeut personne et regroupe
 *     TOUS les comptes en Mimosa pour S52 — atomiquement (crash au milieu → rien n'a bougé), sans double
 *     attribution à la reprise ;
 *   - S52 : nouveaux inscrits en Mimosa, un seul classement (ligue = général) ; sa clôture ne déplace personne ;
 *   - réactivation admin (league_mode = promotion) : la clôture suivante promeut de nouveau (#19).
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const path   = require('path');

const dir = makeTmpDir('dig-single-152-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
delete process.env.CONTEST_REAL_PRIZES;

const db         = require('../server/db');
const seasons    = require('../server/seasons');
const standings  = require('../server/standings');
const points     = require('../server/rewardPoints');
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
    .run(`single_user_${++userSeq}`, 'x', leagueId).lastInsertRowid;
  conn().prepare('INSERT INTO user_saves (user_id, data) VALUES (?, ?)').run(id, JSON.stringify({ gems: id, coins: 1000 * id }));
  return id;
}

/** Ligne de classement comme l'écrirait une sauvegarde (ligue = ligue actuelle du compte). */
function play(seasonId, userId, depth, blocks) {
  const leagueId = conn().prepare('SELECT league_id FROM users WHERE id = ?').get(userId).league_id;
  conn().prepare(`
    INSERT INTO season_rankings (season_id, user_id, league_id, max_depth, reported_max_depth, manual_blocks,
                                 effective_manual_blocks, manual_clicks, is_active, manual_blocks_reached_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, '2026-12-15 10:00:00.000')`)
    .run(seasonId, userId, leagueId, depth, depth, blocks, blocks, blocks * 3);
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
const cfgValue = k => conn().prepare('SELECT value FROM admin_config WHERE key = ?').get(k)?.value ?? null;

test('mode de ligue : lecture et validation du réglage league_mode', () => {
  assert.strictEqual(seasons.leagueMode({ league_mode: 'single' }), 'single');
  for (const v of [undefined, '', 'promotion', 'SINGLE', 'x']) assert.strictEqual(seasons.leagueMode({ league_mode: v }), 'promotion', String(v));
  assert.deepStrictEqual(seasons.validateLeagueConfigValue('league_mode', ' single '), { value: 'single' });
  assert.deepStrictEqual(seasons.validateLeagueConfigValue('league_mode', 'promotion'), { value: 'promotion' });
  assert.ok(seasons.validateLeagueConfigValue('league_mode', 'off').error);
});

test('S51 → S52 (ligue unique) → S53 (réactivation) : regroupement atomique, historique intact', (t) => {
  const T0 = at('2026-12-16T10:00:00Z');   // mercredi de la semaine 51
  t.mock.timers.enable({ apis: ['Date'], now: T0.getTime() });
  quiet(() => db.initDb());
  quiet(() => seasonMail.init());

  // ── Décision unique du propriétaire : appliquée une fois, jamais rejouée
  assert.strictEqual(cfgValue('league_mode'), 'single', 'GO #152 : ligue unique activée au démarrage');
  const dec = conn().prepare("SELECT * FROM admin_config_decisions WHERE id = 'issue152-single-league-2026-12-19'").get();
  assert.ok(dec && dec.outcome === 'applied' && dec.new_value === 'single');
  conn().prepare("UPDATE admin_config SET value = 'promotion' WHERE key = 'league_mode'").run();   // OFF dans le panel
  quiet(() => db.initDb());
  assert.strictEqual(cfgValue('league_mode'), 'promotion', 'un OFF du panel n\'est jamais écrasé');
  conn().prepare("UPDATE admin_config SET value = 'single' WHERE key = 'league_mode'").run();
  conn().prepare("INSERT OR REPLACE INTO admin_config (key, value) VALUES ('min_active_players_per_league', '3')").run();

  const s51 = schedulerTick(T0);
  assert.strictEqual(s51.end_at, '2026-12-20 23:59:59', 'fin S51 = 21/12 00:59:59 Bruxelles');
  const mimosa = db.getLeagueByLevel(0);
  const bronze = db.createLeague('Bronze', '🥉', 1, 1, null, 1);
  const mim = Array.from({ length: 6 }, () => newUser(mimosa.id));
  const bro = Array.from({ length: 2 }, () => newUser(bronze.id));
  const idle = newUser(null);                       // compte sans ligue (ancien compte) : rejoint aussi Mimosa
  mim.forEach((u, i) => play(s51.id, u, 200, 100 + i * 10));   // Mimosa : 100..150 blocs
  bro.forEach((u, i) => play(s51.id, u, 300, 500 - i));        // Bronze : 500, 499 (en tête du général)
  const rankings51 = conn().prepare('SELECT * FROM season_rankings WHERE season_id = ? ORDER BY user_id').all(s51.id);
  const acc0 = accounts();

  // Classement de S51 inchangé tant que la saison court (le regroupement attend la clôture)
  assert.strictEqual(db.countLeaguePlayers(s51.id, mimosa.id), 6);
  assert.strictEqual(db.countLeaguePlayers(s51.id, bronze.id), 2);
  assert.strictEqual(leaguesOfUsers()[bro[0]], bronze.id);

  // ── Crash au milieu de la clôture (ouverture de S52 impossible) → rien n'a bougé
  const before = leaguesOfUsers();
  conn().exec("CREATE TEMP TRIGGER crash152 BEFORE INSERT ON seasons BEGIN SELECT RAISE(ABORT, 'crash simulé'); END;");
  let now = at('2026-12-21T00:00:20Z');            // lundi 21/12 01:00:20 Bruxelles
  t.mock.timers.setTime(now.getTime());
  quiet(() => seasons.checkAndRotateSeason(now));
  assert.strictEqual(db.getSeasonById(s51.id).status, 'active', 'crash : S51 toujours active');
  assert.deepStrictEqual(leaguesOfUsers(), before, 'crash : aucune ligue modifiée');
  assert.strictEqual(standings.getSnapshot(s51.id), null);
  conn().exec('DROP TRIGGER crash152');

  // ── Reprise (deux passes du planificateur : idempotent)
  const s52 = schedulerTick(now);
  schedulerTick(now);
  const c51 = db.getSeasonById(s51.id);
  const cfg51 = JSON.parse(c51.config);
  assert.strictEqual(c51.status, 'closed');
  assert.strictEqual(cfg51.promotionApplied, false);
  assert.strictEqual(cfg51.leagueMode, 'single');
  assert.deepStrictEqual(cfg51.report.map(r => [r.leagueName, r.activePlayers, r.promoted, r.reason]),
    [['Mimosa', 6, 0, 'single_league'], ['Bronze', 2, 0, 'single_league']]);
  assert.strictEqual(cfg51.singleLeague.baseLeagueId, mimosa.id);
  assert.deepStrictEqual(cfg51.singleLeague.moved.map(m => [m.userId, m.fromLeagueId]).sort((a, b) => a[0] - b[0]),
    [[bro[0], bronze.id], [bro[1], bronze.id], [idle, null]]);

  // Tous les comptes en Mimosa ; aucune ligue supprimée ; comptes et sauvegardes intacts
  assert.ok(Object.values(leaguesOfUsers()).every(l => l === mimosa.id), 'tout le monde en Mimosa');
  assert.ok(db.getLeagueById(bronze.id), 'la ligue Bronze existe toujours (historique)');
  assert.deepStrictEqual(accounts(), acc0, 'comptes et sauvegardes jamais réécrits');

  // Historique S51 : lignes de classement intactes, classement figé avec les ligues de S51
  assert.deepStrictEqual(conn().prepare('SELECT * FROM season_rankings WHERE season_id = ? ORDER BY user_id').all(s51.id), rankings51);
  const frozen = conn().prepare('SELECT * FROM season_standings WHERE season_id = ? ORDER BY position').all(s51.id);
  assert.strictEqual(frozen.length, 8);
  const fr = Object.fromEntries(frozen.map(r => [r.user_id, r]));
  assert.strictEqual(fr[bro[0]].league_id, bronze.id);
  assert.strictEqual(fr[bro[0]].rank, 1);
  assert.strictEqual(fr[bro[0]].rank_in_league, 1);
  assert.strictEqual(fr[mim[5]].rank, 3);
  assert.strictEqual(fr[mim[5]].rank_in_league, 1, 'rang dans la ligue de S51 conservé');

  // Points de récompense : une seule attribution par joueur (pas de doublon après reprise)
  const awards = conn().prepare("SELECT user_id, COUNT(*) AS n FROM reward_point_awards WHERE season_id = ? AND mode = 'live' GROUP BY user_id").all(s51.id);
  assert.ok(awards.every(a => a.n === 1));
  const ledger = conn().prepare('SELECT user_id, COUNT(*) AS n FROM reward_point_ledger GROUP BY user_id HAVING n > 1').all();
  assert.deepStrictEqual(ledger, [], 'aucune double attribution de points');

  // E-mail de fin : mention de la ligue unique et des comptes regroupés
  const mail = seasonMail.buildEndMail(s51.id);
  assert.match(mail.text, /ligue unique de la bêta, promotions suspendues \(#152\)/);
  assert.match(mail.text, /3 compte\(s\) regroupé\(s\)/);

  // ── S52 : une seule ligue, nouveaux inscrits en Mimosa
  assert.strictEqual(s52.start_at, '2026-12-21 00:00:00', 'S52 commence le 21/12 01:00 Bruxelles');
  const fresh = db.createUser('single_newbie', null, 'x');
  assert.strictEqual(fresh.league_id, mimosa.id, 'nouvel inscrit dans la ligue unique');
  [...mim, ...bro, fresh.id].forEach((u, i) => play(s52.id, u, 50, 10 + i));
  assert.strictEqual(db.countLeaguePlayers(s52.id, mimosa.id), 9);
  assert.strictEqual(db.countLeaguePlayers(s52.id, bronze.id), 0);
  assert.strictEqual(db.countSeasonActivePlayers(s52.id), 9, 'classement unique = classement général');
  const lb = seasons.buildLeagueLeaderboard(s52.id, mimosa.id, 1);
  const gl = seasons.buildGlobalLeaderboard(s52.id, 1);
  assert.deepStrictEqual(lb.leaderboard.map(r => r.username), gl.leaderboard.map(r => r.username));
  const cur = seasons.buildCurrentSeasonResponse(bro[0]);
  assert.strictEqual(cur.config.leagueMode, 'single');
  assert.strictEqual(cur.player.league.id, mimosa.id);
  assert.strictEqual(cur.player.rankInLeague, cur.player.rankGlobal);

  // Clôture de S52 toujours en ligue unique : personne à déplacer, aucune promotion
  now = at('2026-12-28T00:00:20Z');
  t.mock.timers.setTime(now.getTime());
  const s53 = schedulerTick(now);
  const cfg52 = JSON.parse(db.getSeasonById(s52.id).config);
  assert.strictEqual(cfg52.promotionApplied, false);
  assert.deepStrictEqual(cfg52.singleLeague.moved, []);
  assert.ok(Object.values(leaguesOfUsers()).every(l => l === mimosa.id));

  // ── Réactivation par l'admin : la clôture suivante promeut de nouveau (#19)
  conn().prepare("UPDATE admin_config SET value = 'promotion' WHERE key = 'league_mode'").run();
  [...mim, ...bro, fresh.id].forEach((u, i) => play(s53.id, u, 50, 10 + i));
  now = at('2027-01-04T00:00:20Z');
  t.mock.timers.setTime(now.getTime());
  schedulerTick(now);
  const cfg53 = JSON.parse(db.getSeasonById(s53.id).config);
  assert.strictEqual(cfg53.promotionApplied, true);
  assert.strictEqual(cfg53.singleLeague, undefined);
  assert.strictEqual(cfg53.report[0].promoted, 4, '9 joueurs × 50 % → 4 promus');
  assert.strictEqual(Object.values(leaguesOfUsers()).filter(l => l === bronze.id).length, 4);
  assert.throws(() => quiet(() => seasons.closeActiveSeason(s51.id)), /déjà/, 'double clôture refusée');
});
