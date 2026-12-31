#!/usr/bin/env node
'use strict';
/**
 * Plan de validation proportionné au risque (#190, GO du propriétaire du 25/12/2026).
 *
 * À partir du diff RÉEL (fichiers modifiés depuis la base + copie de travail), classe la livraison en
 * RAPIDE / STANDARD / CRITIQUE et liste les tests à lancer. Le classement est CONSERVATEUR : tout fichier
 * inconnu, partagé, de sécurité, d'économie, de données, de schéma ou du pipeline de tests lui-même → CRITIQUE
 * (suite complète). Un doute ne fait jamais descendre d'un profil.
 *
 *   RAPIDE    affichage pur (CSS, HTML, images), textes/traductions, documentation, contenu de données
 *             (JSON) : tests qui citent les fichiers touchés + validateurs de contenu.
 *   STANDARD  module de jeu circonscrit (server/<module>.js non critique, public/js, tools) : tests impactés
 *             (dépendances directes et inverses, mentions, numéro du ticket) + socle d'invariants critiques.
 *   CRITIQUE  auth/sessions, anti-triche/classement, monnaie/économie/inventaire, attribution d'œufs/gains,
 *             paiements/VIP, base/migrations, serveur commun, dépendances npm, CI, scripts de déploiement et
 *             de test : suite complète.
 *
 * Usage :
 *   node scripts/test-plan.js [--base <ref>] [--json] [--files a,b,c] [--shard i/n]
 *     --base   référence de comparaison (défaut : origin/develop ; merge-base avec HEAD)
 *     --files  liste explicite de fichiers modifiés (tests du plan, sans git)
 *     --shard  i/n : n'affiche que la part i (1-based) d'une répartition équilibrée de TOUS les tests
 *              (CI : jobs isolés) — durées de test/.timings.json, inconnues = médiane.
 * Sortie texte : profil, raisons, tests ; --json : objet complet. Lecture seule.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TEST_DIR = path.join(ROOT, 'test');
const RANK = { RAPIDE: 0, STANDARD: 1, CRITIQUE: 2 };

/** Fichiers sans effet sur l'exécution ni sur un test (rapports, documentation). */
const INERT = [/^docs\/claude-reports\/.*\.md$/, /^docs\/.*\.md$/, /^(?!CLAUDE\.md$)[^/]+\.md$/, /^\.claude\/skills\/.*\.md$/];

/**
 * CRITIQUE d'office. Ordre sans importance : un seul motif suffit.
 * Les modules serveur listés portent la sécurité, l'argent, le classement, l'inventaire, les gains rares
 * ou les données ; `server/index.js` et `server/db.js` sont communs à tout le serveur.
 */
const CRITICAL = [
  /^package(-lock)?\.json$/, /^\.github\//, /^\.nvmrc$/, /^scripts\/(deploy\.sh|run-tests\.js|test-plan\.js|test-proof\.js|validate\.js|backup-db\.js|restore-db\.js|storage-hygiene\.js|test-timing-reporter\.js)$/,
  /^test\/helpers\//, /^test\/fixtures\//, /^test\/\.timings\.json$/, /^deploy\//,
  /^server\/(index|db|security|validation|rateLimits|adminSession|accountRoutes|socialAuth|playSession|testDbGuard|version)\.js$/,
  /^server\/(antibot|antibotResponses|autoclickDetector|extensionSignatures|blockHp|standings|seasons|seasonEnd|seasonArchive|contest|rewardPoints|testRuns|playerAdmin|guestTransfer|adminResetLink)\.js$/,
  /^server\/(wallet|economy|economyRules|gemLedger|gemShop|shop|chestShop|chestLoot|rewardTables|materialBalance|materialSale|materialSaleRoutes|materialShop|fragmentPack|vip|vipRoutes|ads|referral|referralEgg|souvenirInventory|souvenirBonus|souvenirEffects|dailyLogin|missionsLive|weeklyTrophies|creatures|creatureRoutes|creatureExplore|pickaxeCharges|earlyAccess|previews|previewRoutes|aiSpendCap)\.js$/,
  /^server\/data\//, /^server\/seed-test\.js$/, /^server\/test-season\.js$/,
];

/** RAPIDE : rendu, textes et données de contenu (sans règle de jeu). */
const FAST = [
  /^public\/css\//, /^public\/assets\//, /^art\//, /^public\/[^/]+\.(html|webmanifest|png|svg|ico|webp)$/, /^public\/admin\/[^/]+\.(html|css)$/,
  /^CLAUDE\.md$/, /^i18n\/[^/]+\.json$/, /^public\/js\/i18n\.js$/, /^public\/js\/locales\//, /^server\/content\/[^/]+\/[^/]+\.(json|md)$/,
  /\.(png|webp|jpg|jpeg|svg|gif|mp3|ogg|wav)$/,
];

/** STANDARD : module circonscrit, réversible. */
const STANDARD = [/^server\/[A-Za-z0-9_-]+\.js$/, /^public\/js\/.+\.js$/, /^public\/admin\/.+\.js$/, /^tools\//, /^scripts\/.+\.(js|sh)$/, /^test\/[^/]+\.test\.js$/, /^test\/e2e\//, /^third_party\//];

/** Socle d'invariants critiques ajouté à tout profil STANDARD (données joueur, monnaie, classement, sécurité). */
const CORE = [
  'test/wallet-cents-113.test.js', 'test/save-revision.test.js', 'test/save-serialize.test.js', 'test/security.test.js', 'test/ranking-manual-blocks.test.js', 'test/antibot.test.js',
];

/** Au-delà de ce nombre de fichiers de code modifiés, le risque est « mélangé » → CRITIQUE. */
const MAX_STANDARD_CODE_FILES = 25;

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

/** Fichiers modifiés (ajoutés, modifiés, supprimés, renommés : les deux noms) depuis la base + copie de travail. */
function changedFiles(base) {
  const out = new Map();
  let mb = '';
  try { mb = git(['merge-base', base, 'HEAD']); } catch { mb = ''; }
  const add = (status, file) => { if (file) out.set(file, out.get(file) === 'D' ? 'D' : status); };
  const parseNameStatus = (txt) => {
    for (const line of txt.split('\n')) {
      if (!line.trim()) continue;
      const parts = line.split('\t');
      const st = parts[0][0];
      if (st === 'R' || st === 'C') { add('D', parts[1]); add('A', parts[2]); } else add(st, parts[1]);
    }
  };
  if (mb) parseNameStatus(git(['diff', '--name-status', '-M', mb, 'HEAD']));
  parseNameStatus(git(['diff', '--name-status', '-M', 'HEAD']));
  for (const f of git(['ls-files', '--others', '--exclude-standard']).split('\n')) if (f) add('A', f);
  return { mergeBase: mb, files: [...out.entries()].map(([file, status]) => ({ file, status })) };
}

function allTests() {
  return fs.readdirSync(TEST_DIR).filter((f) => f.endsWith('.test.js')).sort().map((f) => `test/${f}`);
}

/** Dépendances locales directes (`require('./…')` / `require('../…')`) d'un fichier JS. */
function localRequires(file, src) {
  const deps = [];
  const re = /require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(src))) {
    let p = path.normalize(path.join(path.dirname(file), m[1]));
    if (!p.endsWith('.js') && !p.endsWith('.json')) p += fs.existsSync(path.join(ROOT, `${p}.js`)) ? '.js' : '/index.js';
    deps.push(p.split(path.sep).join('/'));
  }
  return deps;
}

const srcCache = new Map();
function readSrc(file) {
  if (!srcCache.has(file)) {
    let s = '';
    try { s = fs.readFileSync(path.join(ROOT, file), 'utf8'); } catch { s = ''; }
    srcCache.set(file, s);
  }
  return srcCache.get(file);
}

/** Graphe des modules JS du serveur, des outils et des scripts (require relatifs). */
function moduleGraph() {
  const files = git(['ls-files', 'server/*.js', 'server/**/*.js', 'tools/**/*.js', 'scripts/*.js', 'test/helpers/*.js']).split('\n').filter(Boolean);
  const fwd = new Map(); const rev = new Map();
  for (const f of files) {
    const deps = localRequires(f, readSrc(f));
    fwd.set(f, deps);
    for (const d of deps) { if (!rev.has(d)) rev.set(d, new Set()); rev.get(d).add(f); }
  }
  return { fwd, rev };
}

/** Modules qui dépendent (transitivement) de `file`, `file` compris. */
function reverseClosure(file, rev) {
  const seen = new Set([file]); const stack = [file];
  while (stack.length) {
    const cur = stack.pop();
    for (const r of rev.get(cur) || []) if (!seen.has(r)) { seen.add(r); stack.push(r); }
  }
  return seen;
}

/** Tests qui citent un module : require direct/transitif, chemin ou nom de fichier dans le source. */
function testsCiting(targets, tests, graph) {
  const picked = new Set();
  for (const t of tests) {
    const src = readSrc(t);
    const closure = new Set(); const stack = localRequires(t, src);
    while (stack.length) { const d = stack.pop(); if (closure.has(d)) continue; closure.add(d); for (const x of graph.fwd.get(d) || []) stack.push(x); }
    for (const target of targets) {
      const base = path.basename(target);
      const stem = base.replace(/\.(js|json|css|html|md)$/, '');
      const cited = closure.has(target) || src.includes(target) || src.includes(`/${base}`) || src.includes(`'${base}'`) || src.includes(`"${base}"`)
        || (stem.length >= 5 && new RegExp(`['"/]${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"./]`).test(src));
      if (cited) { picked.add(t); break; }
    }
  }
  return picked;
}

function ticketNumber() {
  const env = process.env.DIG_TICKET;
  if (env && /^\d+$/.test(env)) return env;
  let br = '';
  try { br = git(['rev-parse', '--abbrev-ref', 'HEAD']); } catch { br = ''; }
  const m = br.match(/^[a-z]+\/(\d+)-/);
  return m ? m[1] : '';
}

function classifyFile(file) {
  if (INERT.some((r) => r.test(file)) && !CRITICAL.some((r) => r.test(file))) return { level: 'INERT' };
  if (CRITICAL.some((r) => r.test(file))) return { level: 'CRITIQUE', reason: `fichier critique ou commun : ${file}` };
  if (FAST.some((r) => r.test(file))) return { level: 'RAPIDE' };
  if (STANDARD.some((r) => r.test(file))) return { level: 'STANDARD' };
  return { level: 'CRITIQUE', reason: `fichier hors classement connu (prudence) : ${file}` };
}

function plan({ base = 'origin/develop', files = null } = {}) {
  const tests = allTests();
  let ch = files ? { mergeBase: '', files: files.map((f) => ({ file: f, status: 'M' })) } : changedFiles(base);
  const reasons = [];
  // Copie sans changement propre par rapport à la base (worktree de release = develop, develop après merge) :
  // le diff utile est celui avec la production (`origin/main`). Sans cela, « 0 fichier modifié » ferait passer
  // une release sans aucun test ni preuve.
  if (!files && base !== 'origin/main' && ch.files.length === 0) {
    let head = '';
    try { head = git(['rev-parse', 'HEAD']); } catch { head = ''; }
    if (ch.mergeBase && ch.mergeBase === head) {
      try { git(['rev-parse', '--verify', 'origin/main']); ch = changedFiles('origin/main'); base = 'origin/main'; reasons.push('aucun changement propre vs la base : diff avec origin/main (production)'); } catch { /* pas de main */ }
    }
  }
  let profile = 'RAPIDE';
  const bump = (lvl, why) => { if (RANK[lvl] > RANK[profile]) profile = lvl; if (why) reasons.push(why); };
  const relevant = [];
  let codeCount = 0;
  for (const { file, status } of ch.files) {
    const c = classifyFile(file);
    if (c.level === 'INERT') continue;
    relevant.push(file);
    if (/\.(js|sh)$/.test(file)) codeCount += 1;
    if (status === 'D' && /^test\//.test(file)) bump('CRITIQUE', `test supprimé : ${file} (jamais réduit sans suite complète)`);
    bump(c.level, c.reason);
  }
  if (codeCount > MAX_STANDARD_CODE_FILES) bump('CRITIQUE', `${codeCount} fichiers de code modifiés (> ${MAX_STANDARD_CODE_FILES}) : risque mélangé`);

  const graph = moduleGraph();
  let selected = new Set();
  if (profile !== 'CRITIQUE') {
    const targets = new Set();
    for (const f of relevant) {
      if (/^test\/[^/]+\.test\.js$/.test(f)) { if (fs.existsSync(path.join(ROOT, f))) selected.add(f); continue; }
      if (/^server\/[^/]+\.js$|^tools\/|^scripts\//.test(f)) {
        const rc = reverseClosure(f, graph.rev);
        // Module serveur dont dépendent des modules critiques (hors index.js, qui charge tout) → code commun.
        const critDeps = [...rc].filter((m) => m !== f && m !== 'server/index.js' && CRITICAL.some((r) => r.test(m)));
        if (critDeps.length) bump('CRITIQUE', `${f} est utilisé par du code critique (${critDeps.slice(0, 3).join(', ')}${critDeps.length > 3 ? '…' : ''})`);
        for (const m of rc) if (m !== 'server/index.js') targets.add(m);
      } else targets.add(f);
    }
    if (profile !== 'CRITIQUE') {
      for (const t of testsCiting([...targets], tests, graph)) selected.add(t);
      if (relevant.some((f) => /^public\/js\/(i18n\.js|locales\/)|^i18n\//.test(f))) for (const t of tests) if (/i18n|lang|locale|translat/i.test(t)) selected.add(t);
      const n = ticketNumber();
      if (n && relevant.length) for (const t of tests) if (new RegExp(`(^|[^0-9])${n}([^0-9]|$)`).test(path.basename(t))) selected.add(t);
      if (profile === 'STANDARD') for (const t of CORE) if (fs.existsSync(path.join(ROOT, t))) selected.add(t);
      if (profile === 'STANDARD' && selected.size === 0) bump('CRITIQUE', 'aucun test ne couvre le code modifié : suite complète par prudence');
    }
  }
  if (profile === 'CRITIQUE') selected = new Set(tests);
  const e2e = profile === 'CRITIQUE' ? [] : e2eCiting(relevant);
  const validators = [];
  if (relevant.some((f) => /^server\/content\/changelog\//.test(f)) || relevant.length) validators.push('node scripts/check-player-changelog.js');
  return {
    base, mergeBase: ch.mergeBase, profile, reasons, changed: ch.files.map((x) => x.file), relevant,
    tests: [...selected].sort(), totalTests: tests.length, e2e, validators,
    full: profile === 'CRITIQUE',
  };
}

function e2eCiting(relevant) {
  const dir = path.join(TEST_DIR, 'e2e');
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.e2e.js'))) {
    const src = readSrc(`test/e2e/${f}`);
    if (relevant.some((r) => /^public\//.test(r) && (src.includes(path.basename(r)) || src.includes(r)))) out.push(`test/e2e/${f}`);
  }
  return out.sort();
}

/** Répartition équilibrée (glouton, plus longs d'abord) de tous les tests en n parts. */
function shard(tests, n, timings) {
  const known = tests.map((t) => timings[t]).filter((x) => typeof x === 'number').sort((a, b) => a - b);
  const median = known.length ? known[Math.floor(known.length / 2)] : 1000;
  const items = tests.map((t) => ({ t, ms: typeof timings[t] === 'number' ? timings[t] : median })).sort((a, b) => b.ms - a.ms || a.t.localeCompare(b.t));
  const bins = Array.from({ length: n }, () => ({ ms: 0, tests: [] }));
  for (const it of items) { const b = bins.reduce((m, x) => (x.ms < m.ms ? x : m), bins[0]); b.ms += it.ms; b.tests.push(it.t); }
  for (const b of bins) b.tests.sort();
  return bins;
}

function loadTimings() {
  try { return JSON.parse(fs.readFileSync(path.join(TEST_DIR, '.timings.json'), 'utf8')).files || {}; } catch { return {}; }
}

function main(argv) {
  const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const sh = arg('--shard');
  if (sh) {
    const [i, n] = sh.split('/').map(Number);
    if (!(n >= 1 && i >= 1 && i <= n)) { process.stderr.write('--shard i/n invalide\n'); process.exit(2); }
    const bins = shard(allTests(), n, loadTimings());
    process.stdout.write(bins[i - 1].tests.join('\n') + '\n');
    return;
  }
  const files = arg('--files');
  const p = plan({ base: arg('--base') || 'origin/develop', files: files ? files.split(',').filter(Boolean) : null });
  if (argv.includes('--json')) { process.stdout.write(JSON.stringify(p, null, 2) + '\n'); return; }
  process.stdout.write(`Profil : ${p.profile}${p.full ? ' (suite complète)' : ''} — ${p.tests.length}/${p.totalTests} fichiers de test\n`);
  for (const r of p.reasons.slice(0, 10)) process.stdout.write(`  · ${r}\n`);
  process.stdout.write(`Fichiers pris en compte : ${p.relevant.length} (sur ${p.changed.length} modifiés)\n`);
  if (!p.full) for (const t of p.tests) process.stdout.write(`  ${t}\n`);
  if (p.e2e.length) process.stdout.write(`e2e ciblés : ${p.e2e.join(' ')}\n`);
}

module.exports = { plan, classifyFile, shard, changedFiles, allTests, loadTimings, CORE, CRITICAL, FAST, INERT };
if (require.main === module) { process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); throw e; }); main(process.argv.slice(2)); }
