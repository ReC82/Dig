'use strict';
/**
 * #128 — Les tests Dig ne doivent laisser AUCUN dossier dans /tmp (succès, échec, interruption,
 * sessions concurrentes), et le nettoyage ne touche jamais les dossiers d'autrui.
 *
 * Chaque scénario lance scripts/run-tests.js avec un TMPDIR « parent » neuf (ce qui joue le rôle
 * de /tmp) et vérifie ce qu'il contient après coup.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const RUNNER = path.join(ROOT, 'scripts', 'run-tests.js');
const FIX = path.join('test', 'fixtures', 'tmp-128');
const { makeTmpDir } = require('./helpers/tmp-dir');
const { RUN_PREFIX, removeRunDir, defaultTestFiles } = require('../scripts/run-tests');

// Les fichiers de test tournent avec NODE_TEST_CONTEXT=child : un `node --test` imbriqué doit
// en être débarrassé, sinon il se comporte en sous-processus muet (code 0, sortie absorbée).
const BASE_ENV = { ...process.env };
delete BASE_ENV.NODE_TEST_CONTEXT;

function freshParent() {
  // Le « /tmp » simulé de chaque scénario ; supprimé par le helper à la sortie.
  return makeTmpDir('dig-hyg128-parent-');
}
function runSync(parent, files, extraEnv = {}) {
  return spawnSync(process.execPath, [RUNNER, ...files], {
    cwd: ROOT, encoding: 'utf8', timeout: 60000,
    env: { ...BASE_ENV, TMPDIR: parent, TMP: parent, TEMP: parent, DIG_TEST_KEEP_TMP: '', ...extraEnv },
  });
}

test('#128 succès : le dossier privé et tout ce que les tests y ont écrit disparaissent', () => {
  const parent = freshParent();
  const r = runSync(parent, [path.join(FIX, 'leaky-pass.js')]);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.deepStrictEqual(fs.readdirSync(parent), []);
});

test('#128 échec : code de sortie non nul conservé ET aucun résidu', () => {
  const parent = freshParent();
  const r = runSync(parent, [path.join(FIX, 'leaky-fail.js')]);
  assert.notStrictEqual(r.status, 0, 'un test en échec doit faire échouer npm test');
  assert.deepStrictEqual(fs.readdirSync(parent), []);
});

test('#128 interruption (SIGTERM) : processus de test arrêté puis dossier supprimé', async () => {
  const parent = freshParent();
  const child = spawn(process.execPath, [RUNNER, path.join(FIX, 'leaky-hang.js')], {
    cwd: ROOT, env: { ...BASE_ENV, TMPDIR: parent, TMP: parent, TEMP: parent, DIG_TEST_KEEP_TMP: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('fixture jamais prête')), 30000);
    child.stdout.on('data', (b) => { if (String(b).includes('READY-128')) { clearTimeout(t); resolve(); } });
  });
  assert.strictEqual(fs.readdirSync(parent).length, 1, 'un seul dossier dig-testrun-* pendant l\'exécution');
  child.kill('SIGTERM');
  const code = await new Promise((resolve) => child.on('exit', (c) => resolve(c)));
  assert.notStrictEqual(code, 0);
  assert.deepStrictEqual(fs.readdirSync(parent), []);
});

test('#128 sessions concurrentes : dossiers distincts, ceux d\'autrui jamais touchés', async () => {
  const parent = freshParent();
  // Dossier d'une autre session active (même préfixe) + un résidu étranger : doivent rester.
  const other = fs.mkdtempSync(path.join(parent, RUN_PREFIX));
  fs.writeFileSync(path.join(other, 'unit.sqlite'), 'autre session');
  fs.mkdirSync(path.join(parent, 'dig-autre-projet'));
  const env = { ...BASE_ENV, TMPDIR: parent, TMP: parent, TEMP: parent, DIG_TEST_KEEP_TMP: '' };
  const one = () => new Promise((resolve) => {
    const c = spawn(process.execPath, [RUNNER, path.join(FIX, 'leaky-pass.js')], { cwd: ROOT, env, stdio: 'ignore' });
    c.on('exit', resolve);
  });
  const codes = await Promise.all([one(), one(), one()]);
  assert.deepStrictEqual(codes, [0, 0, 0]);
  assert.deepStrictEqual(fs.readdirSync(parent).sort(), [path.basename(other), 'dig-autre-projet'].sort());
  assert.strictEqual(fs.readFileSync(path.join(other, 'unit.sqlite'), 'utf8'), 'autre session');
});

test('#128 DIG_TEST_KEEP_TMP=1 conserve le dossier pour diagnostic', () => {
  const parent = freshParent();
  const r = runSync(parent, [path.join(FIX, 'leaky-pass.js')], { DIG_TEST_KEEP_TMP: '1' });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  const left = fs.readdirSync(parent);
  assert.strictEqual(left.length, 1);
  assert.ok(left[0].startsWith(RUN_PREFIX));
  assert.match(r.stderr, /conservé/);
});

test('#128 removeRunDir refuse tout chemin qui n\'est pas un dossier d\'exécution', () => {
  const parent = freshParent();
  const foreign = path.join(parent, 'dig-pas-a-moi');
  fs.mkdirSync(foreign);
  assert.strictEqual(removeRunDir(foreign), false);
  assert.ok(fs.existsSync(foreign));
  assert.strictEqual(removeRunDir(''), false);
});

test('#128 helper makeTmpDir : dossier supprimé à la sortie, même quand le test échoue', () => {
  for (const fail of ['0', '1']) {
    const parent = freshParent();
    const out = path.join(parent, 'out.txt');
    const r = spawnSync(process.execPath, ['--test', path.join(FIX, 'helper-fail.js')], {
      cwd: ROOT, encoding: 'utf8', timeout: 60000,
      env: { ...BASE_ENV, TMPDIR: parent, OUT_128: out, FAIL_128: fail },
    });
    assert.strictEqual(r.status === 0, fail === '0', r.stdout + r.stderr);
    const created = fs.readFileSync(out, 'utf8');
    assert.ok(created.startsWith(parent), created);
    assert.strictEqual(fs.existsSync(created), false, `résidu ${created} (FAIL_128=${fail})`);
  }
});

test('#128 npm test passe par le lanceur et couvre tous les test/*.test.js', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.strictEqual(pkg.scripts.test, 'node scripts/run-tests.js');
  const files = defaultTestFiles();
  assert.ok(files.includes(path.join('test', 'test-tmp-hygiene-128.test.js')));
  assert.ok(files.every((f) => f.endsWith('.test.js')));
  assert.ok(!files.some((f) => f.includes('fixtures')));
});

test('#128 aucun test n\'écrit en dur dans /tmp (tout passe par os.tmpdir())', () => {
  const offenders = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).filter((f) => {
    const src = fs.readFileSync(path.join(__dirname, f), 'utf8');
    return /(['"`])\/tmp\//.test(src.replace(/resolveTestDbPath\(\{ DB_FILE: '\/tmp\/x\.sqlite' \}[^\n]*/g, ''));
  });
  assert.deepStrictEqual(offenders, []);
});

test('#128 os.tmpdir() sous npm test = dossier privé de l\'exécution', { skip: !process.env.DIG_TEST_RUN_DIR }, () => {
  assert.strictEqual(os.tmpdir(), process.env.DIG_TEST_RUN_DIR);
  assert.ok(path.basename(os.tmpdir()).startsWith(RUN_PREFIX));
});

test('#128 garde-fou : les tests créent leurs dossiers temporaires via makeTmpDir', () => {
  const offenders = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).filter((f) =>
    /mkdtempSync\(\s*path\.join\(\s*os\.tmpdir\(\)/.test(fs.readFileSync(path.join(__dirname, f), 'utf8')));
  assert.deepStrictEqual(offenders, [], 'utiliser makeTmpDir() de test/helpers/tmp-dir.js (supprimé à la sortie)');
});
