/**
 * Badges — lot 2 (décision du propriétaire du 05/12/2026, ticket #38) : catalogue étendu publié une
 * seule fois, séries de jours consécutifs (Europe/Brussels, temps serveur, DST, minuit, multi-sauvegardes),
 * blocs manuels validés (jamais l'Auto-Dig ni les clics bruts), familles de blocs, saisons officielles
 * figées, paliers et badges épinglés. Les deux badges d'origine et leurs dates ne changent pas.
 * Base temporaire hors server/data/. Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-badges-v2-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');

let season;
let userSeq = 0;
const conn = () => db.getDb();
// 30/10/2026 12:00 UTC ; changement d'heure à Bruxelles : dimanche 25/10/2026 03:00 → 02:00
const T0 = Date.UTC(2026, 9, 30, 12, 0, 0);
const DAY = 86400e3;

function newUser() {
  return conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`v2_user_${++userSeq}`, 'x').lastInsertRowid;
}
function setAccepted(userId, depth) {
  db.upsertDepthTracking(userId, { season_id: season.id, ref_clicks: 0, ref_auto: 0, hand_tokens: 0, auto_tokens: 0,
    accepted_depth: depth, last_gap: 0, updated_ms: T0, dmg_depth: null, dmg_credit: null, dmg_ref_clicks: null, dmg_gap: 0 });
}
/** Classement de la saison : blocs manuels déclarés et validés (#73). */
function setManual(userId, manual, effective = manual, seasonId = season.id) {
  conn().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks) VALUES (?, ?, ?, ?)
      ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks`)
    .run(seasonId, userId, manual, effective);
}
let pos = 0;
function standing(seasonId, userId, rank, eligible = 1) {
  conn().prepare(`INSERT INTO season_standings (season_id, position, rank, rank_in_league, user_id, league_id, max_depth,
      effective_manual_blocks, manual_blocks, eligible) VALUES (?, ?, ?, NULL, ?, NULL, 10, 10, 10, ?)`)
    .run(seasonId, ++pos, rank, userId, eligible);
}
const save = (userId, nowMs, minedByType = {}) => {
  const r = badges.processSave(userId, { stats: { minedByType } }, { nowMs });
  badges.markNotified(userId, r.map(b => b.id));
  return r.map(b => b.id);
};
const stats = userId => Object.fromEntries(conn().prepare('SELECT stat, value FROM badge_player_stats WHERE user_id = ?').all(userId).map(r => [r.stat, r.value]));
const owned = userId => conn().prepare('SELECT badge_id FROM player_badges WHERE user_id = ? ORDER BY badge_id').all(userId).map(r => r.badge_id);
/** Brussels local time → epoch ms (offset donné explicitement pour les tests DST). */
const at = (iso) => Date.parse(iso);

test.before(() => {
  db.initDb();
  blockCatalog.init();
  badges.init();
  season = db.getActiveSeason();
  assert.ok(season);
});

test.after(() => {
  conn().close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('catalogue lot 2 : publié une fois, FR/EN/NL/ES complets, brouillons non touchés activés, blocs_1000 reste désactivé', () => {
  const list = badges.listBadges();
  assert.strictEqual(list.length, badges.SEED.length + badges.SEED_V2.length);
  const ids = new Set(list.map(b => b.id));
  assert.strictEqual(ids.size, list.length, 'identifiants uniques');
  for (const b of badges.SEED_V2) {
    assert.ok(ids.has(b.id), b.id);
    for (const l of ['fr', 'en', 'nl', 'es']) assert.ok(b.names[l] && b.descriptions[l] && !b.descriptions[l].includes('{n}'), `${b.id} ${l}`);
  }
  for (const id of badges.V2_ACTIVATE) assert.strictEqual(badges.getBadgeRow(id).status, 'active', id);
  assert.strictEqual(badges.getBadgeRow('blocs_1000').status, 'inactive', 'compte l’Auto-Dig : reste désactivé');
  assert.strictEqual(badges.getBadgeRow('profondeur_2500').status, 'inactive', 'hors de portée actuelle : brouillon');
  // Badges d'origine intacts
  assert.strictEqual(badges.getBadgeRow('pierre_100').threshold, 100);
  assert.strictEqual(badges.getBadgeRow('profondeur_100').threshold, 100);
  // Ré-init : rien de réécrit (une désactivation admin survit), journal « seed_v2 » unique
  badges.setStatus('coffres_10', 'inactive');
  badges.init(); badges.init();
  assert.strictEqual(badges.getBadgeRow('coffres_10').status, 'inactive');
  assert.strictEqual(badges.listAudit({ limit: 500 }).filter(a => a.action === 'seed_v2').length, 1);
  badges.setStatus('coffres_10', 'active');
  // Aucun badge ne donne de récompense : pas de champ économique dans le catalogue
  for (const b of list) for (const k of Object.keys(b)) assert.ok(!/coin|gem|fragment|boost|reward|point/i.test(k), `${b.id}.${k}`);
});

test('brouillon déjà modifié dans le panel : jamais activé par le lot 2', () => {
  // Base neuve simulée : un brouillon touché (audit « status ») avant le lot 2 reste tel quel
  conn().prepare("DELETE FROM badge_meta WHERE key = 'seeded_v2'").run();
  badges.setStatus('fidele_7', 'inactive');            // journal « status » → touché
  badges.init();
  assert.strictEqual(badges.getBadgeRow('fidele_7').status, 'inactive');
  badges.setStatus('fidele_7', 'active');
  assert.strictEqual(badges.listBadges().length, badges.SEED.length + badges.SEED_V2.length, 'aucun doublon');
});

test('reprise des blocs manuels persistés : référence posée sans journée ni série inventée', () => {
  const u = newUser();
  setManual(u, 150, 120, season.id);
  conn().prepare("DELETE FROM badge_meta WHERE key = 'seeded_v2'").run();
  badges.init();
  const s = stats(u);
  assert.strictEqual(s.manual_blocks, 120, 'MIN(validés, déclarés)');
  assert.strictEqual(s.manual_seen, 120);
  assert.strictEqual(s.play_days, undefined);
  assert.strictEqual(s.streak_best, undefined);
  // Prochaine sauvegarde sans nouveau bloc manuel : pas de journée active, mais manuel_100 attribué (preuve persistée)
  setAccepted(u, 5);
  const got = save(u, T0);
  assert.ok(got.includes('manuel_100'), got.join(','));
  assert.strictEqual(stats(u).play_days, undefined);
});

test('journée active = bloc manuel validé : ni Auto-Dig seul, ni connexion, ni blocs non validés', () => {
  const u = newUser();
  setAccepted(u, 40);
  save(u, T0, { pierre: 30 });                         // blocs minés (dont Auto-Dig) sans bloc manuel validé
  assert.strictEqual(stats(u).play_days, undefined);
  assert.strictEqual(stats(u).streak_current, undefined);
  setManual(u, 50, 0);                                 // déclarés mais refusés par l'anti-autoclic
  save(u, T0 + 60e3);
  assert.strictEqual(stats(u).play_days, undefined);
  setManual(u, 50, 3);                                 // 3 validés
  save(u, T0 + 120e3);
  assert.strictEqual(stats(u).play_days, 1);
  assert.strictEqual(stats(u).streak_current, 1);
  assert.strictEqual(stats(u).manual_blocks, 3);
  // Même jour, autres sauvegardes / appareils : toujours une seule journée
  setManual(u, 60, 10); save(u, T0 + 3600e3);
  setManual(u, 70, 20); save(u, T0 + 7200e3);
  assert.strictEqual(stats(u).play_days, 1);
  assert.strictEqual(stats(u).streak_current, 1);
});

test('série : jours consécutifs, 23:59 → 00:01 Bruxelles, rupture, record conservé', () => {
  const u = newUser();
  setAccepted(u, 10);
  let m = 0;
  const act = ms => { setManual(u, ++m * 5, m * 5); return save(u, ms); };
  act(at('2026-11-02T23:59:00+01:00'));               // lundi 23:59 Bruxelles
  act(at('2026-11-03T00:01:00+01:00'));               // mardi 00:01 : jour suivant
  assert.strictEqual(stats(u).streak_current, 2);
  const third = act(at('2026-11-04T20:00:00+01:00'));
  assert.ok(third.includes('serie_3'), third.join(','));
  assert.strictEqual(stats(u).streak_best, 3);
  // UTC trompeur : 23:30 UTC le 04/11 = 00:30 le 05/11 à Bruxelles → jour suivant, pas le même
  act(at('2026-11-04T23:30:00Z'));
  assert.strictEqual(stats(u).streak_current, 4);
  // Un jour manqué : la série repart à 1, le record reste 4
  act(at('2026-11-07T10:00:00+01:00'));
  assert.strictEqual(stats(u).streak_current, 1);
  assert.strictEqual(stats(u).streak_best, 4);
  assert.strictEqual(stats(u).play_days, 5);
  // Vue joueur : série en cours vivante aujourd'hui et le lendemain, rompue ensuite (affichage 0)
  const v = nowMs => badges.playerView(u, { nowMs }).streak;
  assert.deepStrictEqual([v(at('2026-11-07T22:00:00+01:00')).current, v(at('2026-11-07T22:00:00+01:00')).today], [1, true]);
  assert.deepStrictEqual([v(at('2026-11-08T12:00:00+01:00')).current, v(at('2026-11-08T12:00:00+01:00')).today], [1, false]);
  assert.strictEqual(v(at('2026-11-09T12:00:00+01:00')).current, 0);
  assert.strictEqual(v(at('2026-11-09T12:00:00+01:00')).best, 4);
  assert.ok(v(T0).since, 'suivi depuis…');
});

test('série et changement d’heure (25/10/2026, journée de 25 h) : 24/10 → 25/10 → 26/10 consécutifs', () => {
  const u = newUser();
  setAccepted(u, 10);
  let m = 0;
  const act = ms => { setManual(u, ++m, m); save(u, ms); };
  act(at('2026-10-24T23:50:00+02:00'));
  act(at('2026-10-25T00:10:00+02:00'));               // avant le recul d'heure
  act(at('2026-10-25T23:50:00+01:00'));               // même jour civil, après le recul
  act(at('2026-10-26T00:05:00+01:00'));
  assert.strictEqual(stats(u).play_days, 3);
  assert.strictEqual(stats(u).streak_current, 3);
});

test('horloge du serveur seulement : une date antérieure (rejeu) ne compte pas une journée de plus', () => {
  const u = newUser();
  setAccepted(u, 10);
  setManual(u, 1); save(u, at('2026-11-10T12:00:00+01:00'));
  setManual(u, 2); save(u, at('2026-11-09T12:00:00+01:00'));   // horloge reculée
  assert.strictEqual(stats(u).play_days, 1);
  assert.strictEqual(stats(u).streak_current, 1);
});

test('blocs manuels : somme des saisons, jamais en baisse après correction admin, badges attribués', () => {
  const u = newUser();
  setAccepted(u, 10);
  const past = conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('Saison test passée', '2026-01-01 00:00:00', '2026-01-07 23:59:59', 'closed')").run().lastInsertRowid;
  setManual(u, 60, 60, past);                         // saison passée
  setManual(u, 50, 45);                               // saison active
  save(u, T0);
  assert.strictEqual(stats(u).manual_blocks, 105);
  assert.ok(owned(u).includes('manuel_100'));
  setManual(u, 50, 10);                               // correction admin à la baisse
  save(u, T0 + 60e3);
  assert.strictEqual(stats(u).manual_blocks, 105, 'compteur honorifique jamais retiré');
  assert.ok(owned(u).includes('manuel_100'), 'badge conservé');
});

test('saisons officielles figées : participation, podium, victoire ; inéligible ignoré', () => {
  const u = newUser();
  setAccepted(u, 10);
  standing(9001, u, 1);
  standing(9002, u, 3);
  standing(9003, u, 7);
  standing(9004, u, 1, 0);                            // exclu (inéligible) : ne compte pas
  standing(9005, u, null);                            // sans rang : ne compte pas
  const got = save(u, T0);
  const s = stats(u);
  assert.deepStrictEqual([s.seasons_played, s.season_podiums, s.season_wins], [3, 2, 1]);
  for (const id of ['saisons_1', 'podium_1', 'victoire_1']) assert.ok(got.includes(id), id);
  assert.ok(!got.includes('saisons_5') && !got.includes('podium_5'));
});

test('familles de blocs : somme des types de la famille du catalogue, paliers et critère', () => {
  const u = newUser();
  setAccepted(u, 60);
  save(u, T0, { charbon: 6, minerai_fer: 5, pierre: 2 });
  const s = stats(u);
  assert.strictEqual(s['family:minerai'], undefined, 'valeur calculée, jamais stockée');
  assert.ok(owned(u).includes('famille_minerai_10'));
  assert.ok(!owned(u).includes('famille_gemme_10'));
  const view = badges.playerView(u);
  const fm = view.badges.find(b => b.id === 'famille_minerai_100');
  assert.deepStrictEqual(fm.progress, { value: 11, target: 100 });
  assert.deepStrictEqual(fm.criterion, { condition: 'blocks_of_family', blockId: 'minerai', threshold: 100 });
  assert.throws(() => badges.normalizeBadge({ id: 'x_fam', category: 'minage', icon: '⛏️', condition: 'blocks_of_family', blockId: 'coffre',
    threshold: 5, names: { fr: 'X' }, descriptions: { fr: 'Y' } }), err => err.status === 400);
  const p = badges.previewBadge({ category: 'minage', icon: '⛏️', condition: 'blocks_of_family', blockId: 'minerai', threshold: 10, names: { fr: 'P' }, descriptions: { fr: 'D' } });
  assert.ok(p.wouldEarnNow >= 1, JSON.stringify(p));
});

test('vue joueur : paliers numérotés par famille de critère, groupes, résumé', () => {
  const u = newUser();
  const view = badges.playerView(u);
  const tier = id => view.badges.find(b => b.id === id)?.tier;
  assert.deepStrictEqual(['profondeur_10', 'profondeur_50', 'profondeur_100', 'profondeur_250', 'profondeur_500', 'profondeur_1000'].map(tier), [1, 2, 3, 4, 5, 6]);
  assert.deepStrictEqual(['pierre_10', 'pierre_100', 'pierre_1000'].map(tier), [1, 2, 3]);
  assert.strictEqual(view.badges.find(b => b.id === 'serie_7').group, 'streak_best');
  assert.strictEqual(view.badges.find(b => b.id === 'profondeur_2500'), undefined, 'brouillon invisible');
  assert.deepStrictEqual(Object.keys(view.streak).sort(), ['best', 'current', 'since', 'today']);
  assert.strictEqual(view.maxPinned, 3);
});

test('badges épinglés : obtenus seulement, trois au plus, idempotent, propre au joueur', () => {
  const u = newUser(), v = newUser();
  setAccepted(u, 120);
  save(u, T0, { pierre: 100, charbon: 15 });
  const mine = owned(u);
  assert.ok(mine.length >= 4, mine.join(','));
  assert.throws(() => badges.setPinned(u, 'victoire_10', true), err => err.status === 404, 'non obtenu');
  assert.throws(() => badges.setPinned(v, mine[0], true), err => err.status === 404, 'badge d’un autre joueur');
  for (const id of mine.slice(0, 3)) assert.deepStrictEqual(badges.setPinned(u, id, true), { pinned: true });
  assert.deepStrictEqual(badges.setPinned(u, mine[0], true), { pinned: true }, 'rejoué : sans effet');
  assert.throws(() => badges.setPinned(u, mine[3], true), err => err.status === 409 && err.details.includes('pin_limit'));
  badges.setPinned(u, mine[0], false);
  assert.deepStrictEqual(badges.setPinned(u, mine[3], true), { pinned: true });
  const pinned = badges.playerView(u).badges.filter(b => b.pinned).map(b => b.id).sort();
  assert.deepStrictEqual(pinned, [mine[1], mine[2], mine[3]].sort());
});

test('événement sur une série : statistique absolue (pas de base soustraite)', () => {
  const start = new Date(T0).toISOString(), end = new Date(T0 + 10 * DAY).toISOString();
  badges.createBadge({ id: 'test_serie_evt', category: 'evenement', icon: '🎄', condition: 'streak_days', threshold: 2, status: 'active',
    startsAt: start, endsAt: end, names: { fr: 'Série de Noël' }, descriptions: { fr: '2 jours de suite' } });
  const u = newUser();
  setAccepted(u, 10);
  setManual(u, 1); save(u, T0 + 3600e3);
  setManual(u, 2); const got = save(u, T0 + DAY + 3600e3);
  assert.ok(got.includes('test_serie_evt'), got.join(','));
});

test('client et admin : Profil → Badges et succès, lien secondaire en Collection, textes 4 langues, épinglage', () => {
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const i18n = fs.readFileSync(path.join(ROOT, 'public/js/i18n.js'), 'utf8');
  const adminHtml = fs.readFileSync(path.join(ROOT, 'public/admin/index.html'), 'utf8');
  const profile = main.slice(main.indexOf('// ── Rendu profil (#63'), main.indexOf('// ── Compte Discord lié'));
  assert.match(profile, /id="badges-panel"/, 'panneau des badges dans le Profil');
  assert.match(profile, /renderBadges\(\)/);
  assert.doesNotMatch(html, /id="badges-panel"/, 'plus de panneau complet dans la Collection');
  assert.match(html, /id="btn-collection-badges"/);
  assert.match(main, /'\/api\/me\/badges\/pin'/);
  for (const k of ['streak_current', 'streak_today_todo', 'next_title', 'pinned_title', 'see_in_profile', 'pin_limit'])
    assert.strictEqual((i18n.match(new RegExp(`\\b${k}: '`, 'g')) || []).length, 4, k);
  for (const c of ['streak_days', 'manual_blocks', 'blocks_of_family', 'seasons_played', 'season_podiums', 'season_wins'])
    assert.match(adminHtml, new RegExp(`<option value="${c}"`), c);
  const fn = main.slice(main.indexOf('function _badgeCardHtml'), main.indexOf('async function renderBadges'));
  for (const field of ['name', 'desc', 'b.icon', 'b.id']) assert.ok(fn.includes(`escapeHtml(${field})`), field);
});

test('reprise massive : un seul message groupé côté client, toutes les notifications renvoyées en une fois', () => {
  const u = newUser();
  setAccepted(u, 300);
  const ids = badges.processSave(u, { stats: { minedByType: { pierre: 100, charbon: 50, minerai_fer: 60, terre_meuble: 20, coffre_bois: 15 } } }, { nowMs: T0 }).map(b => b.id);
  assert.ok(ids.length > 3, ids.join(','));
  assert.strictEqual(badges.pendingNotifications(u).length, ids.length, 'aucune notification laissée pour plus tard');
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  const fn = main.slice(main.indexOf('function _onBadgesEarned'), main.indexOf('// ── Événements mensuels'));
  assert.match(fn, /fresh\.length > 3[\s\S]*badges\.toast_many/);
});

test('« aujourd’hui compté » : jamais pour l’ancien jour de minage sans série', () => {
  const u = newUser();
  conn().prepare("INSERT INTO badge_tracking (user_id, season_id, ref_depth, ref_counts, last_day) VALUES (?, NULL, 0, '{}', ?)")
    .run(u, new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(T0)));
  assert.deepStrictEqual(badges.playerView(u, { nowMs: T0 }).streak.today, false);
  assert.strictEqual(badges.playerView(u, { nowMs: T0 }).streak.current, 0);
});
