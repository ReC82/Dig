'use strict';
/**
 * #138 — Hygiène du stockage : on ne supprime que ce dont la propriété Dig ET l'inutilité sont
 * établies ; simulation par défaut ; idempotent ; jamais de lien suivi ; jamais d'autre projet,
 * de verrou, de worktree non propre ; étape de fin de ticket limitée au ticket.
 *
 * Tout se passe dans un « /tmp » simulé, de fausses transcriptions Claude et un faux dépôt git.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { makeTmpDir } = require('./helpers/tmp-dir');
const H = require('../scripts/storage-hygiene');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'storage-hygiene.js');
const DAY = 86400 * 1000;
const NOW = Date.now();

function touchOld(p, ageMs) {
  const t = new Date(NOW - ageMs);
  // Le contenu d'abord (la date d'un dossier change quand on y écrit).
  if (fs.lstatSync(p).isDirectory()) for (const n of fs.readdirSync(p)) touchOld(path.join(p, n), ageMs);
  fs.utimesSync(p, t, t);
}

function toolUse(ts, command) {
  return JSON.stringify({ timestamp: new Date(ts).toISOString(), message: { content: [{ type: 'tool_use', name: 'Bash', input: { command } }] } });
}
function toolResult(ts, text) {
  return JSON.stringify({ timestamp: new Date(ts).toISOString(), message: { content: [{ type: 'tool_result', content: text }] } });
}

/** Monde simulé : tmp, transcriptions, dépôt (vide), worktrees. */
function world() {
  const base = makeTmpDir('dig-hyg138-');
  const w = {
    base,
    tmp: path.join(base, 'tmp'),
    projects: path.join(base, 'projects'),
    repo: path.join(base, 'repo'),
    worktrees: path.join(base, 'wt'),
    outside: path.join(base, 'outside'),
  };
  for (const d of [w.tmp, w.projects, w.repo, w.worktrees, w.outside]) fs.mkdirSync(d, { recursive: true });
  fs.mkdirSync(path.join(w.projects, '-home-ubuntu-Dig'));
  fs.mkdirSync(path.join(w.projects, '-home-ubuntu-otherproj'));
  return w;
}
function args(w, extra = []) {
  return ['--tmp-root', w.tmp, '--projects-dir', w.projects, '--repo', w.repo, '--worktrees', w.worktrees,
    '--backups', path.join(w.base, 'nobackups'), '--ignore-session', 'current-session', ...extra];
}
function run(w, cmd, extra = []) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, [SCRIPT, cmd, ...args(w, extra)], { encoding: 'utf8', env, timeout: 60000 });
}
function opts(w, extra = {}) {
  return { ...H.DEFAULTS, tmpRoot: w.tmp, projectsDir: w.projects, repo: w.repo, worktrees: w.worktrees,
    backups: path.join(w.base, 'nobackups'), ignoreSession: 'current-session', ...extra };
}
const exists = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };

/** Scénario de référence : un élément par cas de figure. */
function populate(w) {
  const T = (n) => path.join(w.tmp, n);
  const dig = [];
  const oldMention = NOW - 10 * DAY;
  // 1. Résidu au nom dig… (ancien).
  fs.writeFileSync(T('dig126-test.log'), 'x'.repeat(5000)); touchOld(T('dig126-test.log'), 3 * DAY);
  // 2. Résidu attribué par une commande Dig (dossier avec contenu), modifié après la commande.
  fs.mkdirSync(T('t115')); fs.writeFileSync(path.join(T('t115'), 'comment.md'), 'hello');
  touchOld(T('t115'), 9 * DAY);
  dig.push(toolUse(oldMention, 'mkdir -p /tmp/t115 && echo hi > /tmp/t115/comment.md'));
  // 3. Cité par Dig ET par un autre projet → propriété non établie.
  fs.mkdirSync(T('shared1')); touchOld(T('shared1'), 9 * DAY);
  dig.push(toolUse(oldMention, 'ls /tmp/shared1'));
  // 4. Cité seulement dans un RÉSULTAT d'outil Dig (find /tmp) → non attribué.
  fs.writeFileSync(T('job-1.log'), 'other'); touchOld(T('job-1.log'), 9 * DAY);
  dig.push(toolResult(oldMention, 'found: /tmp/job-1.log\n/tmp/whatever'));
  // 5. Cité par une commande Dig, mais fichier antérieur à la commande (simple lecture).
  fs.writeFileSync(T('preexisting.txt'), 'x'); touchOld(T('preexisting.txt'), 30 * DAY);
  dig.push(toolUse(oldMention, 'cat /tmp/preexisting.txt'));
  // 6. Résidu Dig trop récent.
  fs.writeFileSync(T('dig-young.log'), 'x');
  // 7. Lien symbolique au nom dig… vers un dossier extérieur (cible intacte, lien intact).
  fs.writeFileSync(path.join(w.outside, 'precious.txt'), 'keep');
  fs.symlinkSync(w.outside, T('dig-link'));
  // 8. Verrou de déploiement et nom caché.
  fs.writeFileSync(T('dig-deploy.lock'), ''); touchOld(T('dig-deploy.lock'), 5 * DAY);
  fs.mkdirSync(T('.hidden-dig')); touchOld(T('.hidden-dig'), 5 * DAY);
  // 9. Outil partagé utilisé récemment par une autre session Dig (pas la session courante).
  fs.mkdirSync(path.join(T('pw121'), 'node_modules'), { recursive: true }); touchOld(T('pw121'), 9 * DAY);
  dig.push(toolUse(NOW - 20 * DAY, 'mkdir /tmp/pw121'));
  dig.push(toolUse(NOW - 1 * DAY, 'PW=/tmp/pw121/node_modules/playwright-core node test/e2e/x.e2e.js'));
  // 10. Cité seulement par la session courante, récemment → ne compte pas comme usage récent.
  fs.mkdirSync(T('t99shots')); touchOld(T('t99shots'), 9 * DAY);
  dig.push(toolUse(oldMention, 'mkdir /tmp/t99shots'));
  // 11. Inconnu total.
  fs.writeFileSync(T('random.bin'), 'x'); touchOld(T('random.bin'), 9 * DAY);

  fs.writeFileSync(path.join(w.projects, '-home-ubuntu-Dig', 'old-session.jsonl'), dig.join('\n') + '\n');
  fs.writeFileSync(path.join(w.projects, '-home-ubuntu-Dig', 'current-session.jsonl'),
    toolUse(NOW - 60000, 'ls /tmp/t99shots /tmp/t115') + '\n');
  fs.writeFileSync(path.join(w.projects, '-home-ubuntu-otherproj', 's.jsonl'), toolUse(oldMention, 'rm -rf /tmp/shared1') + '\n');
  return { residues: ['dig126-test.log', 't115', 't99shots'],
    kept: ['shared1', 'job-1.log', 'preexisting.txt', 'dig-young.log', 'dig-link', 'dig-deploy.lock', '.hidden-dig', 'pw121', 'random.bin'] };
}

test('#138 audit : classement de chaque cas (propriété, âge, lien, verrou, outil partagé)', () => {
  const w = world();
  populate(w);
  const a = H.audit(opts(w));
  const st = Object.fromEntries(a.tmp.map((e) => [e.name, e.status]));
  assert.deepStrictEqual(st, {
    'dig126-test.log': 'residue', t115: 'residue', t99shots: 'residue',
    shared1: 'unknown', 'job-1.log': 'unknown', 'preexisting.txt': 'unknown', 'random.bin': 'unknown',
    'dig-young.log': 'recent', 'dig-link': 'symlink', 'dig-deploy.lock': 'protected', '.hidden-dig': 'protected',
    pw121: 'recent-use',
  });
});

test('#138 simulation par défaut : rien n\'est supprimé, la liste est affichée', () => {
  const w = world();
  const { residues, kept } = populate(w);
  const r = run(w, 'clean');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /SIMULATION/);
  for (const n of [...residues, ...kept]) assert.ok(exists(path.join(w.tmp, n)), `${n} doit rester`);
  for (const n of residues) assert.ok(r.stdout.includes(path.join(w.tmp, n)), `${n} listé`);
});

test('#138 --apply supprime seulement les résidus établis ; lien et cible intacts ; relance idempotente', () => {
  const w = world();
  const { residues, kept } = populate(w);
  const r = run(w, 'clean', ['--apply']);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  for (const n of residues) assert.ok(!exists(path.join(w.tmp, n)), `${n} doit être supprimé`);
  for (const n of kept) assert.ok(exists(path.join(w.tmp, n)), `${n} doit rester`);
  assert.ok(fs.lstatSync(path.join(w.tmp, 'dig-link')).isSymbolicLink());
  assert.strictEqual(fs.readFileSync(path.join(w.outside, 'precious.txt'), 'utf8'), 'keep');
  assert.match(r.stdout, /Nettoyage effectué : 3 éléments/);
  assert.match(r.stdout, /Espace libre : avant .* → après/);
  const again = run(w, 'clean', ['--apply', '--json']);
  assert.strictEqual(again.status, 0, again.stderr);
  assert.strictEqual(JSON.parse(again.stdout).removed.length, 0);
});

test('#138 un dossier ouvert par un processus (répertoire courant) est conservé', async () => {
  const w = world();
  const d = path.join(w.tmp, 'dig-busy');
  fs.mkdirSync(d); touchOld(d, 3 * DAY);
  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { cwd: d, stdio: 'ignore' });
  try {
    await new Promise((res) => setTimeout(res, 200));
    const a = H.audit(opts(w));
    assert.strictEqual(a.tmp.find((e) => e.name === 'dig-busy').status, 'in-use');
  } finally { child.kill('SIGKILL'); }
});

test('#138 interruption (SIGTERM) à n\'importe quel moment : état cohérent, la relance termine', async () => {
  const w = world();
  for (let i = 0; i < 300; i++) { const p = path.join(w.tmp, `dig-res-${i}`); fs.mkdirSync(p); fs.writeFileSync(path.join(p, 'f'), 'x'); touchOld(p, 3 * DAY); }
  fs.writeFileSync(path.join(w.tmp, 'dig-deploy.lock'), '');
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const child = spawn(process.execPath, [SCRIPT, 'clean', '--apply', ...args(w)], { env, stdio: 'ignore' });
  const exited = new Promise((res) => child.once('exit', res)); // attaché tout de suite : il peut finir avant le signal
  await new Promise((res) => setTimeout(res, 150));
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
  await exited;
  // Aucun élément à moitié supprimé ne bloque la relance (chaque entrée est supprimée d'un bloc).
  const r = run(w, 'clean', ['--apply']);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.deepStrictEqual(fs.readdirSync(w.tmp).filter((n) => n.startsWith('dig-res-')).length, 0);
  assert.ok(exists(path.join(w.tmp, 'dig-deploy.lock')));
});

test('#138 garde-fous de chemin : racine /, HOME, lien, chevauchement du dépôt refusés', () => {
  const w = world();
  assert.throws(() => H.checkTmpRoot('/', null), /interdite/);
  assert.throws(() => H.checkTmpRoot(os.homedir(), null), /interdite/);
  assert.throws(() => H.checkTmpRoot('relative/tmp', null), /non absolue/);
  fs.symlinkSync(w.tmp, path.join(w.base, 'tmplink'));
  assert.throws(() => H.checkTmpRoot(path.join(w.base, 'tmplink'), null), /lien/);
  fs.mkdirSync(path.join(w.repo, 'server'), { recursive: true });
  assert.throws(() => H.checkTmpRoot(path.join(w.repo, 'server'), w.repo), /chevauchant/);
  assert.throws(() => H.checkTmpRoot(w.base, w.repo), /chevauchant/);
  assert.strictEqual(H.checkTmpRoot(w.tmp, w.repo), fs.realpathSync(w.tmp));
  // Options dangereuses refusées par la ligne de commande.
  assert.notStrictEqual(run(w, 'clean', ['--min-age-hours', '0']).status, 0);
  assert.notStrictEqual(run(w, 'clean', ['--force']).status, 0);
});

// ------------------------------------------------------------------------------------------
// Worktrees et fin de ticket sur un vrai (petit) dépôt git
// ------------------------------------------------------------------------------------------

const GIT_ENV = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
function g(cwd, ...a) {
  const r = spawnSync('git', a, { cwd, encoding: 'utf8', env: GIT_ENV });
  if (r.status !== 0) throw new Error(`git ${a.join(' ')} : ${r.stderr}`);
  return r.stdout.trim();
}
function gitWorld() {
  const w = world();
  const origin = path.join(w.base, 'origin.git');
  g(w.base, 'init', '-q', '--bare', '-b', 'main', origin);
  fs.rmSync(w.repo, { recursive: true });
  g(w.base, 'clone', '-q', origin, w.repo);
  fs.writeFileSync(path.join(w.repo, '.gitignore'), 'server/data/\nnode_modules/\n');
  fs.writeFileSync(path.join(w.repo, 'a.txt'), 'a');
  g(w.repo, 'add', '.'); g(w.repo, 'commit', '-qm', 'init');
  g(w.repo, 'push', '-q', 'origin', 'HEAD:main', 'HEAD:develop');
  g(w.repo, 'fetch', '-q', 'origin');
  const add = (name, branch) => { g(w.repo, 'worktree', 'add', '-q', '-b', branch, path.join(w.worktrees, name), 'origin/develop'); return path.join(w.worktrees, name); };
  // Intégré et propre (avec fichiers ignorés : base de test, node_modules).
  const merged = add('ticket-500', 'feature/500-x');
  fs.mkdirSync(path.join(merged, 'server', 'data'), { recursive: true });
  fs.writeFileSync(path.join(merged, 'server', 'data', 'test-500.sqlite'), 'db');
  // Non intégré (commit local).
  const unmerged = add('ticket-501', 'feature/501-x');
  fs.writeFileSync(path.join(unmerged, 'b.txt'), 'b'); g(unmerged, 'add', '.'); g(unmerged, 'commit', '-qm', 'wip');
  // Fichier non suivi (ex. images générées non commitées).
  const dirty = add('ticket-502', 'feature/502-x');
  fs.writeFileSync(path.join(dirty, 'candidate.png'), 'img');
  // Worktree d'intégration.
  g(w.repo, 'worktree', 'add', '-q', path.join(w.worktrees, 'develop'), '-b', 'develop-local', 'origin/develop');
  // Release détachée, intégrée dans main.
  g(w.repo, 'worktree', 'add', '-q', '--detach', path.join(w.worktrees, 'release-abc1234'), 'origin/main');
  return { w, merged, unmerged, dirty };
}

test('#138 worktrees : seuls les worktrees propres et intégrés sont supprimés (sans --force)', () => {
  const { w, merged, unmerged, dirty } = gitWorld();
  const a = H.audit(opts(w));
  const by = Object.fromEntries(a.worktrees.map((x) => [path.basename(x.path), x]));
  assert.strictEqual(by['ticket-500'].removable, true);
  assert.strictEqual(by['ticket-501'].removable, false); assert.match(by['ticket-501'].reason, /non intégrés/);
  assert.strictEqual(by['ticket-502'].removable, false); assert.match(by['ticket-502'].reason, /non suivis/);
  assert.strictEqual(by.develop.removable, false);
  assert.strictEqual(by['release-abc1234'].removable, true);
  assert.strictEqual(by[path.basename(w.repo)].reason, 'production');
  const r = run(w, 'clean', ['--apply']);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.ok(!exists(merged));
  assert.ok(!exists(path.join(w.worktrees, 'release-abc1234')));
  assert.ok(exists(unmerged) && exists(dirty) && exists(path.join(w.worktrees, 'develop')));
  assert.ok(exists(path.join(dirty, 'candidate.png')));
  assert.ok(exists(path.join(w.repo, 'a.txt')));
  // Les branches ne sont jamais supprimées.
  assert.match(g(w.repo, 'branch', '--list', 'feature/500-x'), /feature\/500-x/);
});

test('#138 fin de ticket : dossiers de session du ticket, bases de test, release ; rien d\'un autre ticket', () => {
  const { w, merged } = gitWorld();
  const mine = H.scratch('500', opts(w));
  fs.writeFileSync(path.join(mine, 'shot.png'), 'png');
  const other = H.scratch('5001', opts(w));
  const other2 = H.scratch('501', opts(w));
  assert.match(path.basename(mine), /^dig-session-500-/);
  // Simulation d'abord.
  const sim = run(w, 'end-ticket', ['500']);
  assert.strictEqual(sim.status, 0, sim.stderr);
  assert.match(sim.stdout, /SIMULATION/);
  assert.ok(exists(mine));
  // Puis réel, sans --remove-worktree : le worktree reste, sa base de test part.
  const r = run(w, 'end-ticket', ['500', '--apply']);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /\*\*Nettoyage fin de ticket #500\*\*/);
  assert.ok(!exists(mine));
  assert.ok(exists(other) && exists(other2));
  assert.ok(!exists(path.join(merged, 'server', 'data', 'test-500.sqlite')));
  assert.ok(exists(merged));
  assert.ok(!exists(path.join(w.worktrees, 'release-abc1234')));
  assert.match(r.stdout, /worktree du ticket conservé/);
  // Avec --remove-worktree : supprimé car propre et intégré ; relance sans effet.
  const r2 = run(w, 'end-ticket', ['500', '--apply', '--remove-worktree']);
  assert.strictEqual(r2.status, 0, r2.stdout + r2.stderr);
  assert.ok(!exists(merged));
  const r3 = run(w, 'end-ticket', ['500', '--apply', '--remove-worktree', '--json']);
  assert.strictEqual(JSON.parse(r3.stdout).removed.length, 0);
  // Ticket non intégré : worktree conservé avec la raison.
  const r4 = run(w, 'end-ticket', ['501', '--apply', '--remove-worktree']);
  assert.match(r4.stdout, /ticket-501 — commits non intégrés/);
  assert.ok(!exists(other2));
  assert.throws(() => H.scratch('../x', opts(w)), /numéro de ticket/);
});

test('#138 consigne permanente : CLAUDE.md impose l\'étape de nettoyage de fin de ticket', () => {
  const md = fs.readFileSync(path.join(__dirname, '..', 'CLAUDE.md'), 'utf8');
  assert.match(md, /storage-hygiene\.js end-ticket/);
  assert.match(md, /#138/);
});
