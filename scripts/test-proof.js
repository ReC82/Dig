#!/usr/bin/env node
'use strict';
/**
 * Preuves de tests réutilisables (#190) — « une même preuve ne se rejoue pas sur branche, develop et release ».
 *
 * Une preuve est enregistrée UNIQUEMENT après une exécution verte (code 0, 0 échec) et décrit exactement
 * ce qui a été testé : arbre Git du contenu (copie de travail comprise), empreinte de package-lock.json,
 * version de Node, plateforme, profil (RAPIDE/STANDARD/CRITIQUE), liste des fichiers de test et
 * environnement (HOME isolé, sans clé IA). Elle n'est réutilisée que si TOUT correspond :
 *   - même arbre, ou arbre ne différant que par des fichiers inertes (rapports/documentation .md) ;
 *   - même lockfile, même Node (majeur.mineur), même plateforme ;
 *   - profil au moins égal à celui exigé (une suite complète couvre tout ; un ciblé ne couvre pas un complet) ;
 *   - preuve de moins de 7 jours.
 * Jamais de réutilisation d'un résultat rouge, annulé ou d'un autre contenu : il n'en est pas enregistré.
 *
 * Stockage : $DIG_TEST_STATE_DIR ou ~/.local/state/dig-tests/proofs/<arbre>.json (quelques Ko, 300 derniers
 * conservés). CLI :
 *   node scripts/test-proof.js tree                 arbre du contenu courant
 *   node scripts/test-proof.js find [--profile P]   preuve réutilisable pour le contenu courant (code 0) ou non (1)
 *   node scripts/test-proof.js list                 dernières preuves
 */
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { INERT } = require('./test-plan');

const ROOT = path.join(__dirname, '..');
const RANK = { RAPIDE: 0, STANDARD: 1, CRITIQUE: 2 };
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;
const KEEP = 300;

function stateDir() {
  const base = process.env.DIG_TEST_STATE_DIR || path.join(process.env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state'), 'dig-tests');
  return base;
}
function proofDir() { return path.join(stateDir(), 'proofs'); }

function git(args, opts = {}) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], ...opts }).trim();
}

/**
 * Arbre Git du contenu RÉEL de la copie de travail (fichiers suivis + non suivis non ignorés), calculé
 * avec un index temporaire : l'index du dépôt n'est pas touché.
 */
function contentTree() {
  const tmpIndex = path.join(os.tmpdir(), `dig-proof-index-${process.pid}-${crypto.randomBytes(4).toString('hex')}`);
  const env = { ...process.env, GIT_INDEX_FILE: tmpIndex };
  try {
    try { fs.copyFileSync(path.join(git(['rev-parse', '--absolute-git-dir']), 'index'), tmpIndex); } catch { /* index absent */ }
    execFileSync('git', ['add', '-A', '.'], { cwd: ROOT, env, stdio: 'ignore' });
    return execFileSync('git', ['write-tree'], { cwd: ROOT, env, encoding: 'utf8' }).trim();
  } finally {
    try { fs.unlinkSync(tmpIndex); } catch { /* */ }
  }
}

function lockHash() {
  try { return crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'package-lock.json'))).digest('hex'); } catch { return 'absent'; }
}

function nodeMinor(v = process.version) { return v.replace(/^v/, '').split('.').slice(0, 2).join('.'); }

function environment() {
  return { lock: lockHash(), node: nodeMinor(), platform: `${process.platform}-${process.arch}` };
}

function record(proof) {
  if (!proof || proof.exitCode !== 0 || proof.fail !== 0 || !(proof.pass > 0)) throw new Error('preuve refusée : seule une exécution verte (code 0, 0 échec) est enregistrée');
  fs.mkdirSync(proofDir(), { recursive: true });
  const file = path.join(proofDir(), `${proof.tree}.json`);
  let list = [];
  try { list = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { list = []; }
  list.push(proof);
  fs.writeFileSync(file, JSON.stringify(list.slice(-10), null, 1));
  prune();
  return file;
}

function prune() {
  let files = [];
  try { files = fs.readdirSync(proofDir()).filter((f) => f.endsWith('.json')).map((f) => ({ f, t: fs.statSync(path.join(proofDir(), f)).mtimeMs })); } catch { return; }
  files.sort((a, b) => b.t - a.t);
  for (const x of files.slice(KEEP)) { try { fs.unlinkSync(path.join(proofDir(), x.f)); } catch { /* */ } }
}

/** Seuls des fichiers inertes diffèrent entre deux arbres ? */
function inertOnlyDiff(treeA, treeB) {
  if (treeA === treeB) return true;
  let names;
  try { names = git(['diff', '--name-only', treeA, treeB]).split('\n').filter(Boolean); } catch { return false; }
  return names.length > 0 && names.every((n) => INERT.some((r) => r.test(n)) && n !== 'CLAUDE.md');
}

function compatible(p, env, required, now) {
  if (p.exitCode !== 0 || p.fail !== 0) return 'résultat non vert';
  if (now - Date.parse(p.finishedAt) > MAX_AGE_MS) return 'preuve trop ancienne';
  if (p.env.lock !== env.lock) return 'package-lock.json différent';
  if (p.env.node !== env.node) return `Node différent (${p.env.node} ≠ ${env.node})`;
  if (p.env.platform !== env.platform) return 'plateforme différente';
  if (RANK[p.profile] < RANK[required]) return `profil ${p.profile} < ${required}`;
  if (!p.homeIsolated) return 'HOME non isolé';
  return '';
}

/** Preuve réutilisable pour l'arbre `tree` au profil `required`, ou { proof: null, rejected: [...] }. */
function find(tree, required = 'CRITIQUE', { now = Date.now(), env = environment() } = {}) {
  const rejected = [];
  const candidates = [];
  const direct = path.join(proofDir(), `${tree}.json`);
  const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return []; } };
  for (const p of read(direct)) candidates.push(p);
  let others = [];
  try { others = fs.readdirSync(proofDir()).filter((f) => f.endsWith('.json') && f !== `${tree}.json`); } catch { others = []; }
  others = others.map((f) => ({ f, t: fs.statSync(path.join(proofDir(), f)).mtimeMs })).sort((a, b) => b.t - a.t).slice(0, 40);
  for (const { f } of others) {
    const t = f.replace(/\.json$/, '');
    if (inertOnlyDiff(t, tree)) for (const p of read(path.join(proofDir(), f))) candidates.push({ ...p, viaInertDiff: true });
  }
  for (const p of candidates.reverse()) {
    const why = compatible(p, env, required, now);
    if (!why) return { proof: p, rejected };
    rejected.push(`${p.tree.slice(0, 10)} ${p.profile} : ${why}`);
  }
  return { proof: null, rejected };
}

function main(argv) {
  const cmd = argv[0];
  const pi = argv.indexOf('--profile');
  const required = pi >= 0 ? argv[pi + 1] : 'CRITIQUE';
  if (cmd === 'tree') { process.stdout.write(`${contentTree()}\n`); return; }
  if (cmd === 'find') {
    const tree = contentTree();
    const r = find(tree, required);
    if (r.proof) { process.stdout.write(`preuve réutilisable : ${JSON.stringify(r.proof)}\n`); return; }
    process.stdout.write(`aucune preuve réutilisable pour ${tree} (${required})${r.rejected.length ? ` — écartées : ${r.rejected.join(' ; ')}` : ''}\n`);
    process.exitCode = 1;
    return;
  }
  if (cmd === 'list') {
    let files = [];
    try { files = fs.readdirSync(proofDir()); } catch { files = []; }
    for (const f of files) for (const p of JSON.parse(fs.readFileSync(path.join(proofDir(), f), 'utf8'))) process.stdout.write(`${p.finishedAt} ${p.tree.slice(0, 12)} ${p.profile} ${p.pass}/${p.tests} ${Math.round(p.durationMs / 1000)} s ${p.head || ''}\n`);
    return;
  }
  process.stderr.write('usage : node scripts/test-proof.js tree | find [--profile P] | list\n');
  process.exitCode = 2;
}

module.exports = { contentTree, environment, record, find, inertOnlyDiff, compatible, proofDir, stateDir, nodeMinor };
if (require.main === module) { process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); throw e; }); main(process.argv.slice(2)); }
