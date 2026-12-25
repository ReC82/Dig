'use strict';
/**
 * #190 (retour du propriétaire du 25/12/2026) — aucune suite ni simulation n'envoie de vrai e-mail.
 *
 * Cause démontrée : le 25/12/2026 à 17:39:23 UTC, `run-tests.js --test-reporter=…` (options sans fichier)
 * a laissé `node --test` appliquer son motif par défaut `**\/*-test.js`, qui a exécuté
 * scripts/account-mail-test.js avec le vrai HOME → un « DIG! — E-mail de test » réel (17:39:24 UTC).
 * Régressions : garde-fou SMTP sous test (server/testMailGuard.js), `--send` obligatoire, inventaire
 * des fichiers hors test/ captés par le motif par défaut, lanceur qui passe toujours ses fichiers.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const guard = require('../server/testMailGuard');
const { createMailer } = require('../server/mailer');

/** Serveur TCP qui compte les connexions (aucune ne doit arriver) et répond comme un SMTP minimal. */
function listener() {
  let connections = 0;
  const server = net.createServer((s) => { connections++; s.end('421 test\r\n'); });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({
    port: server.address().port, count: () => connections, close: () => new Promise((r) => server.close(r)),
  })));
}

function run(args, env) {
  return new Promise((resolve) => {
    const c = spawn(process.execPath, args, { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { out += d; });
    const t = setTimeout(() => c.kill('SIGKILL'), 20000);
    c.on('close', (status) => { clearTimeout(t); resolve({ status, out }); });
  });
}

test('#190 garde-fou : ce processus est reconnu comme test ; hôte local seul admis', () => {
  assert.strictEqual(guard.underTest(process.env), true, 'NODE_TEST_CONTEXT ou DIG_TEST_RUN_DIR attendu sous node --test');
  assert.strictEqual(guard.underTest({}), false, 'hors test : aucun effet (production, commande manuelle)');
  for (const h of ['127.0.0.1', '127.1.2.3', 'localhost', '::1', '[::1]']) assert.strictEqual(guard.isLoopbackHost(h), true, h);
  for (const h of ['smtp.one.com', '192.0.2.1', '', '127.0.0.1.example.com']) assert.strictEqual(guard.isLoopbackHost(h), false, h);
  assert.throws(() => guard.assertRealMailAllowed('smtp.one.com', { NODE_TEST_CONTEXT: 'child' }), { code: 'ETESTGUARD' });
  assert.throws(() => guard.assertRealMailAllowed('smtp.one.com', { DIG_TEST_RUN_DIR: 'dig-test-run-x' }), { code: 'ETESTGUARD' });
  assert.doesNotThrow(() => guard.assertRealMailAllowed('127.0.0.1', { NODE_TEST_CONTEXT: 'child' }));
  assert.doesNotThrow(() => guard.assertRealMailAllowed('smtp.one.com', {}));
});

test('#190 mailer SMTP dédié et SMTP partagé : refus avant toute connexion vers un hôte réel', async () => {
  const smtp = createMailer({ ...process.env, SMTP_HOST: '192.0.2.1', SMTP_PORT: '465', MAIL_FROM: 'DIG! <dig@example.test>', SMTP_USER: 'u', SMTP_PASS: 'p' });
  assert.strictEqual(smtp.mode, 'smtp');
  const t0 = Date.now();
  await assert.rejects(smtp.send({ to: 'x@example.test', subject: 's', text: 't' }), { code: 'ETESTGUARD' });
  assert.deepStrictEqual(await smtp.verify(), { ok: false, error: 'ETESTGUARD' });
  assert.ok(Date.now() - t0 < 2000, 'refus immédiat, sans tentative de connexion');

  const dir = makeTmpDir('dig-nomail-190-');
  const f = path.join(dir, 'smtp.env');
  fs.writeFileSync(f, 'PLUGADMIN_SMTP_HOST=smtp.example.test\nPLUGADMIN_SMTP_PORT=465\nPLUGADMIN_SMTP_USERNAME=u\nPLUGADMIN_SMTP_PASSWORD=p\nPLUGADMIN_SMTP_FROM=dig@example.test\nPLUGADMIN_SMTP_TO=owner@example.test\n', { mode: 0o600 });
  const shared = createMailer({ ...process.env, MAIL_TRANSPORT: 'shared', SHARED_SMTP_ENV: f });
  assert.strictEqual(shared.mode, 'shared');
  await assert.rejects(shared.send(shared.compose('test', { to: 'owner@example.test', username: 'DIG!', lang: 'fr', arg: 'x' })), { code: 'ETESTGUARD' });
  assert.deepStrictEqual(await shared.verify(), { ok: false, error: 'ETESTGUARD' });

  // E-mails de saison (#94) : même règle pour le fichier SMTP administrateur.
  const sm = require('../server/seasonMail');
  const tr = sm.resolveTransport({ ...process.env, SEASON_MAIL_TRANSPORT: 'smtp-env', SEASON_MAIL_SMTP_ENV: f });
  assert.strictEqual(tr.available, true);
  await assert.rejects(tr.send({ subject: 's', text: 't' }), { code: 'ETESTGUARD' });
});

test('#190 scripts/account-mail-test.js : rien sans --send, refus sous un exécuteur de tests, aucune connexion', async () => {
  const srv = await listener();
  try {
    const home = makeTmpDir('dig-nomail-home-190-');
    fs.mkdirSync(path.join(home, '.config', 'plugadmin'), { recursive: true });
    fs.writeFileSync(path.join(home, '.config', 'plugadmin', 'smtp.env'),
      `PLUGADMIN_SMTP_HOST=127.0.0.1\nPLUGADMIN_SMTP_PORT=${srv.port}\nPLUGADMIN_SMTP_USERNAME=u\nPLUGADMIN_SMTP_PASSWORD=p\nPLUGADMIN_SMTP_FROM=dig@example.test\nPLUGADMIN_SMTP_TO=owner@example.test\n`, { mode: 0o600 });
    const base = { PATH: process.env.PATH, HOME: home };   // exactement l'appel du 25/12 : script lancé sans argument
    const bare = await run(['scripts/account-mail-test.js'], base);
    assert.strictEqual(bare.status, 2, bare.out);
    assert.match(bare.out, /Rien envoyé/);
    const underRunner = await run(['scripts/account-mail-test.js', '--send'], { ...base, NODE_TEST_CONTEXT: 'child-v8' });
    assert.strictEqual(underRunner.status, 2, underRunner.out);
    assert.match(underRunner.out, /Refusé/);
    assert.strictEqual(srv.count(), 0, 'aucune connexion SMTP');
  } finally { await srv.close(); }
});

test('#190 inventaire : fichiers hors test/ captés par le motif par défaut de node --test', () => {
  // Motifs par défaut de node --test (Node 22) : *.test.js, *-test.js, *_test.js, test-*.js, test.js, test/**.
  const re = /(^|\/)([^/]*[.\-_]test|test-[^/]*|test)\.(c|m)?js$/;
  const found = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n')
    .filter((f) => f && !f.startsWith('test/') && !f.startsWith('node_modules/') && re.test(f)).sort();
  // Chaque fichier ajouté ici doit être inoffensif lancé SANS argument (aucun envoi réel, aucune base réelle).
  const ALLOWED = {
    'scripts/account-mail-test.js': '--send obligatoire + refus sous test (#190)',
    'scripts/season-mail-test.js': 'chemin absolu de copie obligatoire, --send obligatoire (#94)',
    'scripts/test-plan.js': 'lecture seule (plan)',
    'scripts/test-proof.js': 'lecture seule (preuves)',
    'scripts/test-timing-reporter.js': 'reporter, aucun effet',
    'server/seed-test.js': 'DB_FILE obligatoire, jamais dig.sqlite (testDbGuard)',
    'server/test-season.js': 'base isolée créée et supprimée',
  };
  assert.deepStrictEqual(found, Object.keys(ALLOWED).sort(),
    'nouveau fichier capté par node --test hors test/ : le rendre inoffensif sans argument puis l\'ajouter à ALLOWED');
  assert.match(fs.readFileSync(path.join(ROOT, 'scripts/account-mail-test.js'), 'utf8'), /includes\('--send'\)/);
  assert.match(fs.readFileSync(path.join(ROOT, 'scripts/season-mail-test.js'), 'utf8'), /includes\('--send'\)/);
});

test('#190 lanceur : des options seules n\'annulent jamais la liste explicite des fichiers de test', () => {
  const src = fs.readFileSync(path.join(ROOT, 'scripts/run-tests.js'), 'utf8');
  assert.match(src, /const fileArgs = argv\.filter\(\(a\) => !a\.startsWith\('--'\)\)/);
  assert.match(src, /const files = fileArgs\.length \? fileArgs : defaultTestFiles\(\)/);
  const { defaultTestFiles } = require('../scripts/run-tests');
  const files = defaultTestFiles();
  assert.ok(files.length > 100 && files.every((f) => /^test\/[^/]+\.test\.js$/.test(f)), 'uniquement test/*.test.js');
});
