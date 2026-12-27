/**
 * Défis PvP ouverts jusqu'à la fin de la saison (#201, décision du propriétaire du 27/12/2026) :
 * - un défi sans adversaire reste ouvert après 24 h, jusqu'à la fin réelle de SA saison (date modifiable, clôture anticipée) ;
 * - à la rotation : fermé, 0 fragment, conservé dans l'historique, jamais réactivé ; acceptation refusée dès la borne ;
 * - manche commencée avant la rotation : envoi traité dans sa fenêtre de 2 h (créateur : jamais publié ; adversaire : résultat unique) ;
 * - un seul défi en attente par créateur et par durée, même après minuit ; quotas quotidiens inchangés ;
 * - migration : défis encore valides prolongés, défis déjà expirés fermés comme avant, historique intact, idempotente.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

process.env.DB_FILE = path.join(makeTmpDir('dig-pvp-201-'), 'unit.sqlite');
const db      = require('../server/db');
const pvp     = require('../server/pvpDuels');
const seasons = require('../server/seasons');
db.initDb(); pvp.init();
const conn = () => db.getDb();
const H = 3_600_000, DAY = 24 * H;
const at = iso => Date.parse(iso);
const code = c => err => err instanceof pvp.PvpError && err.code === c;
let seq = 0;
const newUser = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`s201_${++seq}`, 'x').lastInsertRowid;
const match = id => conn().prepare('SELECT * FROM pvp_matches WHERE id = ?').get(id);
const rounds = id => conn().prepare('SELECT * FROM pvp_rounds WHERE match_id = ? ORDER BY role').all(id);

/** Une seule saison active, du lundi 07/12 au dimanche 13/12/2026 23:59:59 UTC. */
const MON = at('2026-12-07T09:00:00Z'), END = at('2026-12-13T23:59:59Z');
function reset() {
  conn().exec("DELETE FROM pvp_matches; DELETE FROM pvp_rounds; DELETE FROM pvp_quota; DELETE FROM season_rankings; DELETE FROM seasons;");
  return db.createSeason('Saison 50-2026', '2026-12-07 00:00:00', '2026-12-13 23:59:59');
}
function play(uid, m, n, nowMs) {
  const taps = []; let x = uid + 3; const step = (m.duration_s * 1000 - 200) / n;
  for (let i = 0; i < n; i++) { x = (x * 9301 + 49297) % 233280; taps.push(Math.round(100 + i * step + (x / 233280) * step * 0.6)); }
  return pvp.submit(uid, m.id, { taps, ...pvp.replay(JSON.parse(m.arena), n) }, { nowMs });
}
/** Défi publié à `t` (durée 60 s) par `uid`. */
function publish(uid, t, tier = 0) {
  const m = pvp.createChallenge(uid, { nowMs: t, tier });
  return play(uid, m, m.duration_s * 1.2, t + m.duration_s * 1000 + 1000);
}
pvp.updateSettings({ mode: 'on', go: 'GO', note: 'test #201', minManualBlocks: 0 });

test('un défi reste ouvert et acceptable bien après 24 h, jusqu\'à la fin de sa saison', () => {
  const s = reset(), a = newUser(), b = newUser();
  const m = publish(a, MON);
  assert.deepStrictEqual([m.status, m.season_id, m.open_until], ['open', s.id, '2026-12-13T23:59:59.000Z']);
  const late = MON + 5 * DAY;
  assert.strictEqual(pvp.stateFor(a, { nowMs: late }).waiting[0].openUntil, '2026-12-13T23:59:59.000Z');
  assert.ok(pvp.stateFor(b, { nowMs: late }).open.some(o => o.id === m.id));
  const acc = pvp.acceptChallenge(b, m.id, { nowMs: late });
  assert.strictEqual(play(b, acc, 61, late + 62_000).status, 'finished');
  assert.deepStrictEqual(rounds(m.id).map(r => [r.day, r.outcome, r.fragments]), [['2026-12-07', 'win', 1], ['2026-12-12', 'loss', 0]],
    'gain compté sur le jour de la manche du créateur');
  assert.strictEqual(pvp.stateFor(a, { nowMs: late + 63_000 }).history[0].id, m.id);
});

test('fin de saison : borne exacte, 0 fragment, historique, jamais réactivé ; nouveau défi dans la nouvelle saison', () => {
  const s = reset(), [a, b, c, d] = [newUser(), newUser(), newUser(), newUser()];
  const m = publish(a, MON), m2 = publish(c, MON);
  assert.strictEqual(pvp.acceptChallenge(d, m2.id, { nowMs: END - 1 }).status, 'opponent_play', 'accepté juste avant la fin');
  // À la borne, avant même que la rotation planifiée soit passée
  assert.strictEqual(db.getActiveSeason().id, s.id);
  assert.throws(() => pvp.acceptChallenge(b, m.id, { nowMs: END }), code('gone'));
  assert.deepStrictEqual([match(m.id).status, match(m.id).end_reason], ['expired', 'season_over']);
  assert.deepStrictEqual(rounds(m.id).map(r => [r.outcome, r.fragments, r.fragments_status]), [['unmatched', 0, 'none']]);
  // Nouveau défi : la rotation due est faite, il appartient à la nouvelle saison
  const next = pvp.createChallenge(a, { nowMs: END + 2000, tier: 0 });
  assert.notStrictEqual(next.season_id, s.id);
  assert.strictEqual(next.season_id, db.getActiveSeason().id);
  assert.strictEqual(db.getSeasonById(s.id).status, 'closed');
  const h = pvp.stateFor(a, { nowMs: END + 3000 }).history.find(x => x.id === m.id);
  assert.deepStrictEqual([h.outcome, h.endReason, h.fragments], ['unmatched', 'season_over', 0]);
  pvp.init(); pvp.sweepTx(END + DAY);
  assert.strictEqual(match(m.id).status, 'expired', 'jamais réactivé');
});

test('rotation et acceptation dans les deux ordres : un seul état final', () => {
  reset();
  const [a, b, c, d] = [newUser(), newUser(), newUser(), newUser()];
  const m1 = publish(a, MON), m2 = publish(c, MON);
  const acc = pvp.acceptChallenge(b, m1.id, { nowMs: END - 1000 });       // acceptation puis rotation
  seasons.checkAndRotateSeason(new Date(END + 1000));
  assert.throws(() => pvp.acceptChallenge(d, m2.id, { nowMs: END + 1000 }), code('gone'));   // rotation puis acceptation
  assert.strictEqual(pvp.usedToday(d, pvp.today(END + 1000)), 0, 'aucun quota pris par un refus');
  pvp.sweepTx(END + 2000);
  assert.strictEqual(match(m1.id).status, 'opponent_play', 'duel accepté avant la fin : intact');
  // Résultat après rotation, dans la fenêtre de 2 h ; renvoi idempotent, un seul gain
  play(b, acc, 100, END + 70_000); play(b, acc, 100, END + 80_000);
  assert.deepStrictEqual(rounds(m1.id).map(r => [r.role, r.outcome, r.fragments]), [['creator', 'loss', 0], ['opponent', 'win', 1]]);
  const save = { relicFragments: 0 };
  pvp.deliverInto(b, save, { nowMs: END + 90_000 }); pvp.deliverInto(b, save, { nowMs: END + 91_000 });
  assert.strictEqual(save.relicFragments, 1);
});

test('adversaire absent après la rotation : règle inchangée (le créateur gagne à l\'échéance des 2 h)', () => {
  reset();
  const a = newUser(), b = newUser(), m = publish(a, MON);
  pvp.acceptChallenge(b, m.id, { nowMs: END - 1000 });
  seasons.checkAndRotateSeason(new Date(END + 1000));
  pvp.sweepTx(END - 1000 + pvp.ROUND_SUBMIT_MS - 1);
  assert.strictEqual(match(m.id).status, 'opponent_play');
  pvp.sweepTx(END - 1000 + pvp.ROUND_SUBMIT_MS + 1);
  assert.deepStrictEqual(rounds(m.id).map(r => [r.outcome, r.fragments]), [['win', 1], ['absent', 0]]);
});

test('manche du créateur finie après la fin de la saison : enregistrée, jamais publiée', () => {
  reset();
  const a = newUser(), b = newUser();
  const m = pvp.createChallenge(a, { nowMs: END - 30_000, tier: 0 });
  seasons.checkAndRotateSeason(new Date(END + 1000));
  const sub = play(a, m, 80, END + 40_000);
  assert.deepStrictEqual([sub.status, sub.end_reason, sub.opened_at], ['expired', 'season_over', null]);
  assert.deepStrictEqual(rounds(m.id).map(r => [r.score, r.outcome, r.fragments]), [[80, 'unmatched', 0]]);
  assert.strictEqual(pvp.stateFor(b, { nowMs: END + 41_000 }).open.length, 0);
  assert.throws(() => pvp.createChallenge(a, { nowMs: END + 42_000, tier: 0 }), code('tier_done'), 'aucun quota recrédité par la nouvelle saison');
  assert.strictEqual(play(a, m, 80, END + 50_000).status, 'expired', 'renvoi idempotent');
});

test('un seul défi en attente par durée, même après minuit ; autres durées et duels des autres selon les quotas', () => {
  reset();
  const a = newUser(), b = newUser(), c = newUser(), d2 = MON + DAY;
  const m = publish(a, MON);
  assert.strictEqual(pvp.usedToday(a, pvp.today(d2)), 0);
  assert.throws(() => pvp.createChallenge(a, { nowMs: d2, tier: 0 }), code('already_open'));
  assert.strictEqual(pvp.usedToday(a, pvp.today(d2)), 0, 'le refus ne prend pas de quota');
  assert.deepStrictEqual(pvp.stateFor(a, { nowMs: d2 }).tiers.map(t => [t.done, t.waiting]), [[false, true], [false, false], [false, false]]);
  assert.strictEqual(pvp.createChallenge(a, { nowMs: d2 }).tier, 1, 'par défaut : première durée vraiment libre');
  play(a, match(pvp.stateFor(a, { nowMs: d2 + 1 }).playing.id), 150, d2 + 125_000);
  // Il peut relever le défi d'un autre à la durée de son défi en attente, une fois ce jour-là
  const mc = publish(c, d2);
  const t = d2 + 200_000, acc = pvp.acceptChallenge(a, mc.id, { nowMs: t });
  play(a, acc, 90, t + 62_000);
  assert.strictEqual(pvp.usedToday(a, pvp.today(d2)), 2);
  // Son défi relevé : la durée se libère le lendemain
  pvp.acceptChallenge(b, m.id, { nowMs: t });
  assert.throws(() => pvp.createChallenge(a, { nowMs: t + 70_000, tier: 0 }), code('tier_done'));
  assert.strictEqual(pvp.createChallenge(a, { nowMs: d2 + DAY, tier: 0 }).status, 'creator_play');
});

test('fin de saison déplacée ou anticipée : la borne suit la saison du serveur', () => {
  const s = reset(), a = newUser(), b = newUser(), m = publish(a, MON);
  db.updateSeason(s.id, { end_at: '2026-12-15 12:00:00' });
  assert.strictEqual(pvp.stateFor(b, { nowMs: END + H }).open[0].openUntil, '2026-12-15T12:00:00.000Z');
  seasons.closeActiveSeason(s.id, new Date(MON + 2 * DAY));
  assert.throws(() => pvp.acceptChallenge(b, m.id, { nowMs: MON + 2 * DAY + 1000 }), code('gone'));
  assert.strictEqual(match(m.id).end_reason, 'season_over');
});

test('migration : valides prolongés, périmés fermés comme avant, historique intact, idempotente', () => {
  reset();
  // La migration lit l'heure réelle : saison couvrant maintenant, défis créés avant l'ajout de season_id
  const now = Date.now(), iso = ms => new Date(ms).toISOString(), sql = ms => iso(ms).slice(0, 19).replace('T', ' ');
  conn().prepare('UPDATE seasons SET start_at = ?, end_at = ?').run(sql(now - 3 * DAY), sql(now + 3 * DAY));
  const s = db.getActiveSeason();
  conn().exec('ALTER TABLE pvp_matches DROP COLUMN season_id');
  const add = (id, status, created, until, reason = null) => {
    const u = newUser();
    conn().prepare(`INSERT INTO pvp_matches (id, status, creator_id, tier, duration_s, reward, rules, arena, created_at, open_until, end_reason) VALUES (?, ?, ?, 0, 60, 1, '{}', '{}', ?, ?, ?)`)
      .run(id, status, u, iso(created), until && iso(until), reason);
    conn().prepare(`INSERT INTO pvp_rounds (match_id, user_id, role, day, started_at, deadline) VALUES (?, ?, 'creator', 'x', ?, ?)`).run(id, u, iso(created), iso(created + 2 * H));
  };
  add('valide', 'open', now - 10 * H, now + 14 * H);
  add('perime', 'open', now - 30 * H, now - 6 * H);
  add('manche', 'creator_play', now - H, null);
  add('ancien', 'expired', now - 50 * H, now - 26 * H, 'not_accepted');
  const old = (({ season_id, ...x }) => x)(match('ancien'));
  pvp.init();
  assert.deepStrictEqual([match('valide').status, match('valide').season_id, Date.parse(match('valide').open_until)], ['open', s.id, Date.parse(`${s.end_at.replace(' ', 'T')}Z`)]);
  assert.deepStrictEqual([match('perime').status, match('perime').end_reason], ['expired', 'not_accepted']);
  assert.deepStrictEqual([match('manche').status, match('manche').season_id], ['creator_play', s.id]);
  assert.deepStrictEqual(match('ancien'), { ...old, season_id: null });
  const all = () => JSON.stringify(conn().prepare('SELECT * FROM pvp_matches ORDER BY id').all());
  const before = all(); pvp.init();
  assert.strictEqual(all(), before, 'idempotente');
});

test('textes joueur et panel : fin de saison, plus de « 24 h » ni de réglage en heures', () => {
  const js = fs.readFileSync(path.join(__dirname, '../public/js/pvp.js'), 'utf8');
  for (const t of ['jusqu\\\'à la fin de la saison ({t})', 'until the end of the season ({t})', 'tot het einde van het seizoen ({t})', 'hasta el final de la temporada ({t})',
    'Expiré – saison terminée', 'Expired – season over', 'Verlopen – seizoen voorbij', 'Caducado – temporada terminada']) assert.ok(js.includes(t), t);
  assert.doesNotMatch(js, /openTtlHours|expire après|expires after|verloopt na|caduca a las/);
  for (const f of ['pvp-admin.js', 'index.html']) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../public/admin', f), 'utf8'), /openTtlHours|pvp-openttl/);
});
