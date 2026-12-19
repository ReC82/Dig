/**
 * Tests des e-mails automatiques de début/fin de saison (#94) :
 * - mise en service : aucune saison antérieure n'envoie d'e-mail (pas de rattrapage) ;
 * - fin : uniquement après la clôture réelle et le snapshot, classement INTÉGRAL (0, 1, 3, 120 joueurs),
 *   égalités et départage, exclus, Auto-Dig seul, comptes sans participation sans rang, promotions,
 *   indépendant des valeurs en direct après clôture, une seule fois par saison ;
 * - début : nouvelle saison activée par la rotation, une seule fois, images manquantes ;
 * - file : envoi, échec + réessai différé, abandon, réessai manuel, double passe concurrente, reprise
 *   d'une réservation orpheline ;
 * - transport : jamais d'envoi réel hors production ou sur une base de test, fichier SMTP lu sans
 *   rien exposer, échappement HTML.
 * Aucun réseau, aucun e-mail réel. Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const dir = makeTmpDir('dig-94-test-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');
process.env.DIG_WEEKLY_AUTO = '0';

const cal     = require('../server/seasonCalendar');
const db      = require('../server/db');
const seasons = require('../server/seasons');
const sm      = require('../server/seasonMail');

db.initDb();
db.getDb().prepare("UPDATE admin_config SET value = 'promotion' WHERE key = 'league_mode'").run();   // #152 : ce test vérifie les promotions (#19), pas la ligue unique
// Scénario figé sur la semaine W49 (T0 ci-dessous) : depuis le 07/12/2026, initDb crée la saison de la semaine
// RÉELLE (W50), qui empêchait la clôture attendue. Saison auto ramenée en W49 (correctif de test daté, #119).
db.getDb().prepare(`UPDATE seasons SET name = 'Saison 49-2026', start_at = '2026-11-30 00:00:00', end_at = '2026-12-06 23:59:59'
  WHERE start_at > '2026-12-06 23:59:59'`).run();
for (const m of ['iconStudio', 'collectionCatalog', 'seasonThemes']) { try { require(`../server/${m}`).init(); } catch (_) { /* facultatif */ } }
sm.init();
const conn = () => db.getDb();
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const quiet = fn => { const l = console.log; console.log = () => {}; try { return fn(); } finally { console.log = l; } };

/** Transport de test : messages capturés ; `fail` = nombre d'échecs à simuler. */
function fakeTransport({ fail = 0, delay = 0 } = {}) {
  const sent = [];
  let failures = fail;
  return {
    sent, mode: 'fake', available: true, reason: null, recipient: 'o***@e***.test',
    send: async msg => {
      if (delay) await new Promise(r => setTimeout(r, delay));
      if (failures > 0) { failures--; throw Object.assign(new Error('Invalid login: secret-user'), { code: 'EAUTH', responseCode: 535 }); }
      sent.push(msg);
      return { response: '250 2.0.0 OK queued', messageId: `<m${sent.length}@test>`, accepted: 1 };
    },
  };
}

let userSeq = 0;
function newUser(name = `joueur_${++userSeq}`, createdAt = '2020-01-01 00:00:00') {
  return conn().prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)').run(name, 'x', createdAt).lastInsertRowid;
}
function putRanking(seasonId, userId, { depth = 10, blocks, effective = blocks, auto = 0, reachedAt = null, leagueId = null, active = 1 }) {
  conn().prepare(`INSERT INTO season_rankings (season_id, user_id, league_id, max_depth, reported_max_depth, manual_blocks,
    effective_manual_blocks, auto_blocks, is_active, max_depth_reached_at, manual_blocks_reached_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(seasonId, userId, leagueId, depth, depth, blocks, effective, auto, active, reachedAt, reachedAt);
}
const rows = () => conn().prepare('SELECT * FROM season_mail_outbox ORDER BY id').all();
const endOf = s => new Date(cal.parseUtc(s.end_at).getTime() + 30_000);

// Saison active de départ (semaine de référence fixe)
const T0 = new Date('2026-11-30T10:00:00Z');
quiet(() => seasons.checkAndRotateSeason(T0));

test('mise en service : saison ouverte avant → ni début ni fin ; clôture après → fin intégrale une seule fois', async () => {
  const first = db.getActiveSeason();
  // Mise en service pendant la saison (comme en production le 05/12 pour S49)
  quiet(() => sm.enqueueDue(new Date('2026-12-05T16:00:00Z')));
  assert.strictEqual(rows().length, 0, 'aucun e-mail de début pour la saison déjà commencée');

  // 120 joueurs classés + égalités + exclu + Auto-Dig seul + inactif + compte créé après la saison
  const ids = [];
  for (let i = 0; i < 120; i++) ids.push(newUser(`mineur_${String(i).padStart(3, '0')}`));
  ids.forEach((id, i) => putRanking(first.id, id, { blocks: 1000 - i, depth: i, reachedAt: `2026-12-0${1 + (i % 5)} 10:00:00.000` }));
  const tieA = newUser('egal_a'), tieB = newUser('egal_b');
  putRanking(first.id, tieA, { blocks: 5000, reachedAt: '2026-12-02 12:00:00.000', depth: 1 });
  putRanking(first.id, tieB, { blocks: 5000, reachedAt: '2026-12-02 09:00:00.000', depth: 999 });
  const refused = newUser('refuse'); putRanking(first.id, refused, { blocks: 30, effective: 0 });
  const autoOnly = newUser('autodig'); putRanking(first.id, autoOnly, { blocks: 0, auto: 900 });
  newUser('absent');
  newUser('<script>x</script>');
  newUser('tardif', '2027-01-01 00:00:00');

  // Avant la fin : rien
  quiet(() => sm.enqueueDue(new Date(cal.parseUtc(first.end_at).getTime() - 60_000)));
  assert.strictEqual(rows().length, 0, 'pas d\'e-mail avant la clôture réelle');

  const now = endOf(first);
  quiet(() => seasons.checkAndRotateSeason(now));
  const second = db.getActiveSeason();
  assert.notStrictEqual(second.id, first.id);
  // Valeurs « en direct » modifiées après la clôture : sans effet sur le snapshot ni l'e-mail
  conn().prepare('UPDATE season_rankings SET effective_manual_blocks = 999999, manual_blocks = 999999 WHERE season_id = ? AND user_id = ?').run(first.id, ids[119]);

  quiet(() => { sm.enqueueDue(now); sm.enqueueDue(now); sm.enqueueDue(new Date(now.getTime() + 60_000)); });
  const r = rows();
  assert.deepStrictEqual(r.map(x => x.dedupe_key), [`end:${first.id}`, `start:${second.id}`], 'fin puis début, une seule fois chacun');
  const end = r[0];
  assert.match(end.subject, /Fin de saison/);
  assert.match(end.subject, /122 joueurs classés/);
  assert.ok(end.snapshot_hash, 'lien vers le snapshot');
  // Intégralité : chaque joueur classé apparaît dans le texte, le HTML et le CSV
  for (let i = 0; i < 120; i++) {
    const n = `mineur_${String(i).padStart(3, '0')}`;
    assert.ok(end.body_text.includes(n) && end.body_html.includes(n) && end.attachment.includes(n), `${n} présent partout`);
  }
  assert.match(end.body_text, /\n {3}1\. egal_b — 5 000 bloc\(s\)/, 'départage : premier arrivé devant');
  assert.match(end.body_text, /\n {3}2\. egal_a — 5 000 bloc\(s\).*départage/);
  assert.match(end.body_text, /122\. mineur_119 — 881 bloc/, 'valeur figée, pas la valeur en direct');
  assert.ok(!end.body_text.includes('999 999') && !end.body_text.includes('999999'));
  assert.match(end.body_text, /PARTICIPANTS NON CLASSÉS \(1, sans rang\)\n {2}- refuse/);
  assert.match(end.body_text, /autodig — Auto-Dig seulement \(exclu du classement\)/);
  assert.match(end.body_text, /absent — aucune activité/);
  assert.ok(!end.body_text.includes('tardif'), 'compte créé après la saison non listé');
  assert.ok(end.body_html.includes('&lt;script&gt;x&lt;/script&gt;') && !end.body_html.includes('<script>x'), 'pseudo échappé en HTML');
  assert.strictEqual(end.players_included, 122 + 1 + 3, "122 classés + 1 non classé + 3 sans participation");
  const csvLines = end.attachment.trim().split('\r\n');
  assert.strictEqual(csvLines.length, 1 + 122 + 1 + 3, 'CSV : en-tête + toutes les lignes');
  assert.ok(!/@/.test(end.body_text.replace(/#\d+/g, '')), 'aucune adresse e-mail');
  assert.match(end.body_text, /Auto-Dig exclu/);

  const start = r[1];
  assert.match(start.subject, /Début de saison/);
  assert.match(start.body_text, /\/admin\/#icons/);

  // Envoi : une passe = deux e-mails, fin d'abord ; une seconde passe n'envoie rien
  const fake = fakeTransport(); sm._setTransport(fake);
  await quiet(() => sm.flush(now)); await sm.flush(now);
  assert.strictEqual(fake.sent.length, 2);
  assert.match(fake.sent[0].subject, /Fin de saison/);
  assert.strictEqual(fake.sent[0].attachments[0].contentType, 'text/csv; charset=utf-8');
  assert.ok(rows().every(x => x.status === 'sent' && x.smtp_response === '250 2.0.0 OK queued'));
  quiet(() => sm.tick(new Date(now.getTime() + 120_000)));
  await sm.flush(now);
  assert.strictEqual(fake.sent.length, 2, 'aucun double envoi');
});

test('saison sans participant, un seul joueur, promotions de ligue', async () => {
  const fake = fakeTransport(); sm._setTransport(fake);
  const s2 = db.getActiveSeason();
  let now = endOf(s2);
  quiet(() => seasons.checkAndRotateSeason(now));
  quiet(() => sm.enqueueDue(now));
  const zero = rows().find(x => x.dedupe_key === `end:${s2.id}`);
  assert.match(zero.subject, /\(0 joueur classé\)/);
  assert.match(zero.body_text, /aucun joueur classé/);

  const s3 = db.getActiveSeason();
  const solo = newUser('solo');
  const league = db.getAllLeagues().sort((a, b) => a.level - b.level)[0];
  putRanking(s3.id, solo, { blocks: 3, leagueId: league.id });
  now = endOf(s3);
  quiet(() => seasons.checkAndRotateSeason(now));
  quiet(() => sm.enqueueDue(now));
  const one = rows().find(x => x.dedupe_key === `end:${s3.id}`);
  assert.match(one.subject, /\(1 joueur classé\)/);
  assert.match(one.body_text, /1\. solo — 3 bloc\(s\) — .*#1/);
  assert.match(one.body_text, /PROMOTIONS DE LIGUE/);
  await quiet(() => sm.flush(now));
});

test('file : échec → réessai différé, abandon, réessai manuel ; double passe concurrente → un seul envoi', async () => {
  const fake = fakeTransport({ fail: 2, delay: 20 }); sm._setTransport(fake);
  const now = new Date();
  const key = quiet(() => sm.enqueueTest(now, { force: true }));
  const row = () => conn().prepare('SELECT * FROM season_mail_outbox WHERE dedupe_key = ?').get(key);
  assert.match(row().subject, /^\[TEST - pas la clôture\]/);
  assert.match(row().body_text, /APERÇU DE L'E-MAIL DE DÉBUT/);

  const errLog = console.error; console.error = () => {};
  try {
    await Promise.all([sm.flush(now), sm.flush(now)]);
    assert.strictEqual(row().status, 'pending');
    assert.strictEqual(row().attempts, 1);
    assert.strictEqual(row().last_error, 'EAUTH 535', 'erreur réduite à son code, sans identifiant');
    assert.ok(cal.parseUtc(row().next_try_at) > new Date(), 'réessai différé');
    await sm.flush(now);
    assert.strictEqual(row().attempts, 1, 'pas de nouvel essai avant le délai');
    // Délai écoulé : 2e échec, puis succès
    conn().prepare('UPDATE season_mail_outbox SET next_try_at = ? WHERE dedupe_key = ?').run('2000-01-01 00:00:00', key);
    await sm.flush(now);
    conn().prepare('UPDATE season_mail_outbox SET next_try_at = ? WHERE dedupe_key = ?').run('2000-01-01 00:00:00', key);
    await Promise.all([sm.flush(now), sm.flush(now), sm.flush(now)]);
  } finally { console.error = errLog; }
  assert.strictEqual(row().status, 'sent');
  assert.strictEqual(row().attempts, 3);
  assert.strictEqual(fake.sent.filter(m => /TEST/.test(m.subject)).length, 1, 'un seul envoi malgré les passes concurrentes');
  assert.throws(() => sm.retry(row().id), /déjà envoyé/);

  // Abandon après MAX_ATTEMPTS puis réessai manuel
  const bad = fakeTransport({ fail: 1000 }); sm._setTransport(bad);
  const k2 = quiet(() => sm.enqueueTest(new Date(), { force: true }));
  conn().prepare('UPDATE season_mail_outbox SET attempts = ? WHERE dedupe_key = ?').run(sm.MAX_ATTEMPTS - 1, k2);
  console.error = () => {};
  try { await sm.flush(new Date()); } finally { console.error = errLog; }
  const r2 = () => conn().prepare('SELECT * FROM season_mail_outbox WHERE dedupe_key = ?').get(k2);
  assert.strictEqual(r2().status, 'failed');
  sm._setTransport(fakeTransport());
  quiet(() => sm.retry(r2().id));
  await sm.flush(new Date());
  assert.strictEqual(r2().status, 'sent');

  // Réservation orpheline (arrêt pendant l'envoi) : reprise après 10 min
  const k3 = quiet(() => sm.enqueueTest(new Date(), { force: true }));
  conn().prepare("UPDATE season_mail_outbox SET status = 'sending', claimed_at = '2000-01-01 00:00:00' WHERE dedupe_key = ?").run(k3);
  await quiet(() => sm.flush(new Date()));
  assert.strictEqual(conn().prepare('SELECT status FROM season_mail_outbox WHERE dedupe_key = ?').get(k3).status, 'sent');

  // Limite des tests admin
  assert.throws(() => sm.enqueueTest(new Date()), /moins de 5 minutes/);
  const view = sm.adminView();
  assert.ok(view.mails.length >= 3 && view.since);
  assert.ok(!JSON.stringify(view).includes('secret-user'));
});

test('transport : jamais d\'envoi réel hors production ni sur une base de test ; fichier SMTP non exposé', () => {
  assert.strictEqual(sm.resolveTransport({ NODE_ENV: 'test' }).available, false);
  assert.strictEqual(sm.resolveTransport({ NODE_ENV: 'production', DB_FILE: 'prodcopy.sqlite' }).available, false);
  assert.strictEqual(sm.resolveTransport({ NODE_ENV: 'production', DIG_SEASON_MAIL: '0' }).available, false);
  assert.strictEqual(sm.resolveTransport({ NODE_ENV: 'production', SEASON_MAIL_TRANSPORT: 'file', SEASON_MAIL_OUTBOX_DIR: dir }).available, false);
  const missing = sm.resolveTransport({ NODE_ENV: 'production', SEASON_MAIL_SMTP_ENV: path.join(dir, 'absent.env') });
  assert.strictEqual(missing.available, false);
  assert.match(missing.reason, /absent/);

  const f = path.join(dir, 'smtp.env');
  fs.writeFileSync(f, "PLUGADMIN_SMTP_HOST=smtp.example.test\nPLUGADMIN_SMTP_PORT=465\nPLUGADMIN_SMTP_USERNAME=u\nPLUGADMIN_SMTP_PASSWORD='p@ss=word'\nPLUGADMIN_SMTP_FROM=dig@example.test\nPLUGADMIN_SMTP_TO=owner@example.test\n", { mode: 0o600 });
  assert.strictEqual(sm.readSmtpEnv(f).PASSWORD, 'p@ss=word');
  const t = sm.resolveTransport({ NODE_ENV: 'production', SEASON_MAIL_SMTP_ENV: f });
  assert.strictEqual(t.available, true);
  assert.strictEqual(t.recipient, 'o***@e***.test');
  assert.ok(!JSON.stringify(t).includes('p@ss'));
  fs.writeFileSync(f, 'PLUGADMIN_SMTP_HOST=x\n');
  assert.match(sm.resolveTransport({ NODE_ENV: 'production', SEASON_MAIL_SMTP_ENV: f }).reason, /incomplète/);

  const file = sm.resolveTransport({ NODE_ENV: 'test', SEASON_MAIL_TRANSPORT: 'file', SEASON_MAIL_OUTBOX_DIR: path.join(dir, 'out') });
  assert.strictEqual(file.available, true);
});
