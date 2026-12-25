'use strict';
/**
 * #190 — validation proportionnée au risque : plan conservateur, preuves réutilisables seulement si le
 * contenu et l'environnement sont identiques, syntaxe en un processus, CI répartie et preuve CI citée.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
const planMod = require('../scripts/test-plan');
const proof = require('../scripts/test-proof');
const { checkOne } = require('../scripts/check-syntax');
const { baseFor } = require('../scripts/ci-plan');
const { parseTap } = require('../scripts/validate');

test('#190 classement : critique, rapide, standard et inconnu → prudence', () => {
  const c = (f) => planMod.classifyFile(f).level;
  for (const f of ['server/wallet.js', 'server/db.js', 'server/index.js', 'server/antibot.js', 'server/creatures.js', 'server/shop.js',
    'package-lock.json', '.github/workflows/ci.yml', 'scripts/deploy.sh', 'scripts/run-tests.js', 'scripts/test-plan.js', 'test/helpers/tmp-dir.js']) {
    assert.strictEqual(c(f), 'CRITIQUE', f);
  }
  for (const f of ['public/css/village.css', 'public/index.html', 'art/village/house.png', 'public/js/i18n.js', 'server/content/changelog/x.json', 'CLAUDE.md']) {
    assert.strictEqual(c(f), 'RAPIDE', f);
  }
  for (const f of ['public/js/village.js', 'server/village.js', 'tools/icons/generate.js', 'test/village-diglings-136.test.js']) {
    assert.strictEqual(c(f), 'STANDARD', f);
  }
  assert.strictEqual(c('docs/claude-reports/2026-12-25_ticket-190-x.md'), 'INERT');
  assert.strictEqual(c('etc/inconnu.conf'), 'CRITIQUE', 'fichier inconnu → suite complète');
});

test('#190 plan : profil = maximum des fichiers, suppression de test et code commun → suite complète', () => {
  const p1 = planMod.plan({ files: ['docs/claude-reports/a.md'] });
  assert.strictEqual(p1.profile, 'RAPIDE');
  assert.deepStrictEqual(p1.tests, [], 'rapport seul : aucun test');
  const p2 = planMod.plan({ files: ['public/css/village.css', 'server/wallet.js'] });
  assert.strictEqual(p2.profile, 'CRITIQUE');
  assert.strictEqual(p2.tests.length, p2.totalTests, 'CRITIQUE = tous les fichiers de test');
  const p3 = planMod.plan({ files: ['public/js/village.js', 'public/css/village.css'] });
  assert.strictEqual(p3.profile, 'STANDARD');
  assert.ok(p3.tests.includes('test/village-diglings-136.test.js'), 'test qui cite village.js sélectionné');
  for (const t of planMod.CORE) assert.ok(p3.tests.includes(t), `socle d'invariants : ${t}`);
  assert.ok(p3.tests.length < p3.totalTests / 2, `ciblé (${p3.tests.length}/${p3.totalTests})`);
  for (const t of planMod.CORE) assert.ok(fs.existsSync(path.join(ROOT, t)), `socle présent : ${t}`);
  const many = Array.from({ length: 30 }, (_, i) => `public/js/m${i}.js`);
  assert.strictEqual(planMod.plan({ files: many }).profile, 'CRITIQUE', 'risque mélangé');
});

test('#190 répartition CI : chaque fichier de test dans exactement une part, parts équilibrées', () => {
  const tests = planMod.allTests();
  const timings = planMod.loadTimings();
  const bins = planMod.shard(tests, 4, timings);
  const all = bins.flatMap((b) => b.tests).sort();
  assert.deepStrictEqual(all, [...tests].sort());
  const ms = bins.map((b) => b.ms);
  assert.ok(Math.max(...ms) - Math.min(...ms) <= Math.max(...Object.values(timings).concat([1000])), 'écart ≤ le plus long fichier');
});

test('#190 preuves : seule une exécution verte est enregistrée ; lockfile, Node, profil ou HOME différents → refus', (t) => {
  const dir = makeTmpDir('dig-proof-190-');
  const prev = process.env.DIG_TEST_STATE_DIR;
  process.env.DIG_TEST_STATE_DIR = dir;
  t.after(() => { if (prev === undefined) delete process.env.DIG_TEST_STATE_DIR; else process.env.DIG_TEST_STATE_DIR = prev; });
  const env = { lock: 'L1', node: '22.23', platform: 'linux-x64' };
  const tree = 'a'.repeat(40);
  const base = { tree, head: 'h', profile: 'STANDARD', files: [], tests: 10, pass: 10, fail: 0, exitCode: 0, durationMs: 1000, finishedAt: new Date().toISOString(), env, homeIsolated: true };
  assert.throws(() => proof.record({ ...base, fail: 1 }), /verte/);
  assert.throws(() => proof.record({ ...base, exitCode: 1 }), /verte/);
  assert.throws(() => proof.record({ ...base, pass: 0 }), /verte/);
  proof.record(base);
  assert.ok(proof.find(tree, 'STANDARD', { env }).proof, 'même contenu, même environnement : réutilisable');
  assert.ok(proof.find(tree, 'RAPIDE', { env }).proof, 'un STANDARD couvre un RAPIDE');
  assert.strictEqual(proof.find(tree, 'CRITIQUE', { env }).proof, null, 'un ciblé ne vaut jamais suite complète');
  assert.strictEqual(proof.find(tree, 'STANDARD', { env: { ...env, lock: 'L2' } }).proof, null, 'lockfile différent');
  assert.strictEqual(proof.find(tree, 'STANDARD', { env: { ...env, node: '24.1' } }).proof, null, 'Node différent');
  assert.strictEqual(proof.find('b'.repeat(40), 'STANDARD', { env }).proof, null, 'autre contenu');
  assert.strictEqual(proof.find(tree, 'STANDARD', { env, now: Date.now() + 8 * 24 * 3600e3 }).proof, null, 'preuve périmée');
  assert.match(proof.compatible({ ...base, homeIsolated: false }, env, 'STANDARD', Date.now()), /HOME/);
});

test('#190 preuves : arbre du contenu réel (copie de travail) et diff limité aux .md inertes', () => {
  const tree = proof.contentTree();
  assert.match(tree, /^[0-9a-f]{40}$/);
  const head = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { cwd: ROOT, encoding: 'utf8' }).trim();
  assert.strictEqual(proof.inertOnlyDiff(head, head), true);
  // Deux arbres qui diffèrent par du code ne sont jamais équivalents.
  const parent = execFileSync('git', ['rev-parse', 'HEAD~1^{tree}'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const names = execFileSync('git', ['diff', '--name-only', parent, head], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  // Arbres identiques (ex. HEAD = fusion sans effet d'un develop déjà contenu) : équivalents, comme ligne 89.
  const onlyMd = names.every((n) => /\.md$/.test(n) && n !== 'CLAUDE.md');
  assert.strictEqual(proof.inertOnlyDiff(parent, head), onlyMd);
});

test('#190 syntaxe en un processus : même verdict que node --check (erreur, ESM détecté, return CommonJS)', () => {
  const dir = makeTmpDir('dig-syntax-190-');
  const w = (n, s) => { const f = path.join(dir, n); fs.writeFileSync(f, s); return f; };
  assert.ok(checkOne(w('bad.js', 'const a = ;\n')), 'erreur détectée');
  assert.strictEqual(checkOne(w('esm.js', 'export const a = 1;\n')), null, 'ESM accepté comme node --check (Node 22)');
  assert.strictEqual(checkOne(w('ret.js', '#!/usr/bin/env node\nreturn 1;\n')), null, 'shebang + return CommonJS');
  const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts/check-syntax.js')], { cwd: ROOT, encoding: 'utf8' });
  assert.match(out, /syntaxe OK : \d+ fichiers/);
  assert.match(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'), /"check": "node scripts\/check-syntax\.js"/);
});

test('#190 CI : base du diff prudente (nuit/manuel/base inconnue → complet) et workflow réparti', () => {
  assert.strictEqual(baseFor({ GITHUB_EVENT_NAME: 'schedule' }).base, null);
  assert.strictEqual(baseFor({ GITHUB_EVENT_NAME: 'workflow_dispatch' }).base, null);
  assert.strictEqual(baseFor({ GITHUB_EVENT_NAME: 'push', GITHUB_REF_NAME: 'main', CI_BEFORE: '0'.repeat(40) }).base, null);
  assert.strictEqual(baseFor({ GITHUB_EVENT_NAME: 'pull_request', GITHUB_BASE_REF: 'develop' }).base, 'origin/develop');
  const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8');
  assert.match(yml, /Suite complète \$\{\{ matrix\.shard \}\}\/4/);
  assert.match(yml, /test-plan\.js --shard/);
  assert.match(yml, /Verdict/);
  assert.match(yml, /cron: '40 2 \* \* \*'/, 'régression complète de nuit');
  assert.match(yml, /check-player-changelog\.js/);
  assert.doesNotMatch(yml, /--test-concurrency/, 'aucun parallélisme dans un même runner');
});

test('#190 résultat TAP : un échec reste un échec (pas de relance, pas de preuve)', () => {
  const dir = makeTmpDir('dig-tap-190-');
  const f = path.join(dir, 'r.tap');
  fs.writeFileSync(f, 'TAP version 13\nok 1 - a\nnot ok 2 - b\n# tests 2\n# pass 1\n# fail 1\n# cancelled 0\n');
  const r = parseTap(f);
  assert.deepStrictEqual([r.tests, r.pass, r.fail], [2, 1, 1]);
  assert.deepStrictEqual(r.failed, ['b']);
  const src = fs.readFileSync(path.join(ROOT, 'scripts/validate.js'), 'utf8');
  assert.match(src, /exitCode === 0 && res\.fail === 0 && res\.pass > 0/);
  assert.doesNotMatch(src, /retry/i, 'aucune relance automatique');
});

test('#190 lanceur : aucun serveur de test orphelin après la fin ou une interruption', async () => {
  const dir = makeTmpDir('dig-orphan-190-');
  const pidFile = path.join(dir, 'pid');
  const f = path.join(dir, 'orphan.test.js');
  fs.writeFileSync(f, `const t=require('node:test');const {spawn}=require('child_process');
t('lance un « serveur » qui ne s arrête pas', async () => {
  const c = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' });
  require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(c.pid)); c.unref();
  if (process.env.ORPHAN_WAIT) await new Promise(r => setTimeout(r, 60000));
});\n`);
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const waitDead = async (pid) => { for (let i = 0; i < 50 && alive(pid); i++) await new Promise((r) => setTimeout(r, 100)); return !alive(pid); };
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  // 1) fin normale
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/run-tests.js'), f], { cwd: ROOT, env, stdio: 'ignore' });
  assert.ok(await waitDead(Number(fs.readFileSync(pidFile, 'utf8'))), 'orphelin arrêté à la fin');
  // 2) interruption pendant le test
  fs.unlinkSync(pidFile);
  const { spawn } = require('child_process');
  const runner = spawn(process.execPath, [path.join(ROOT, 'scripts/run-tests.js'), f], { cwd: ROOT, env: { ...env, ORPHAN_WAIT: '1' }, stdio: 'ignore' });
  for (let i = 0; i < 100 && !fs.existsSync(pidFile); i++) await new Promise((r) => setTimeout(r, 100));
  const pid = Number(fs.readFileSync(pidFile, 'utf8'));
  runner.kill('SIGTERM');
  await new Promise((r) => runner.on('exit', r));
  assert.ok(await waitDead(pid), 'orphelin arrêté après SIGTERM du lanceur');
});

test('#190 release sans changement propre vs develop : le diff utile est celui avec la production (jamais « 0 test » à tort)', () => {
  const git = (a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  let main = '';
  try { main = git(['rev-parse', 'origin/main']); } catch { return; }
  const clean = git(['status', '--porcelain']) === '';
  if (!clean || git(['rev-parse', 'HEAD']) === main) return; // copie en cours d'édition ou identique à la production
  const p = planMod.plan({ base: 'HEAD' });
  assert.ok(p.reasons.some((r) => /origin\/main/.test(r)), JSON.stringify(p.reasons));
  assert.ok(p.changed.length > 0, 'diff avec la production pris en compte');
});
