#!/usr/bin/env node
'use strict';
/**
 * Validation proportionnée au risque (#190) — point d'entrée unique des sessions et de la release.
 *
 *   node scripts/validate.js                 plan auto (diff vs origin/develop) → tests du profil
 *   node scripts/validate.js --full          suite complète (profil CRITIQUE imposé)
 *   node scripts/validate.js --profile P     profil minimal imposé (RAPIDE|STANDARD|CRITIQUE)
 *   node scripts/validate.js --base <ref>    référence du diff (défaut origin/develop)
 *   node scripts/validate.js --plan          affiche le plan et la preuve réutilisable, ne lance rien
 *   node scripts/validate.js --no-reuse      ignore les preuves existantes
 *   node scripts/validate.js --status        état des validations en cours sur la machine (phase, ETA)
 *
 * Étapes :
 *   1. plan (scripts/test-plan.js) : profil + fichiers de test ;
 *   2. preuve (scripts/test-proof.js) : si le MÊME contenu (arbre Git, lockfile, Node) a déjà une preuve
 *      verte d'un profil suffisant, elle est citée et rien n'est relancé ;
 *   3. sinon `scripts/run-tests.js` (nettoyage #128) avec HOME isolé (aucune clé IA : une seule exécution
 *      couvre « sans fichier de clé », comme le runner GitHub) ; avancement lisible toutes les 60 s
 *      (phase, fichiers faits/total, temps passé, ETA mesurée) et alerte si la phase dépasse le seuil
 *      (15 min hors suite complète, 30 min suite complète) ;
 *   4. preuve enregistrée seulement si tout est vert. Un échec n'est jamais transformé en réussite :
 *      aucune relance automatique, code retour du test conservé.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { plan } = require('./test-plan');
const proof = require('./test-proof');

const ROOT = path.join(__dirname, '..');
const RANK = { RAPIDE: 0, STANDARD: 1, CRITIQUE: 2 };
const ALERT_MS = { partial: 15 * 60 * 1000, full: 30 * 60 * 1000 };

const fmt = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`; };
const log = (msg) => process.stdout.write(`[validate ${new Date().toISOString().slice(11, 19)}] ${msg}\n`);

function runningDir() { return path.join(proof.stateDir(), 'running'); }

function headSha() {
  try { return require('child_process').execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return ''; }
}

function status() {
  let files = [];
  try { files = fs.readdirSync(runningDir()).filter((f) => f.endsWith('.json')); } catch { files = []; }
  let any = false;
  for (const f of files) {
    let s; try { s = JSON.parse(fs.readFileSync(path.join(runningDir(), f), 'utf8')); } catch { continue; }
    let alive = false; try { process.kill(s.pid, 0); alive = true; } catch { alive = false; }
    if (!alive) continue;
    any = true;
    let p = {}; try { p = JSON.parse(fs.readFileSync(s.progressFile, 'utf8')); } catch { p = {}; }
    const elapsed = Date.now() - Date.parse(s.startedAt);
    process.stdout.write(`${s.worktree} · ${s.profile} · ${p.filesDone ?? 0}/${s.files} fichiers · ${fmt(elapsed)} écoulées · ETA ${p.etaMs != null ? fmt(p.etaMs) : '?'} · en cours : ${p.current || '—'}${p.failures ? ` · ${p.failures} échec(s)` : ''}\n`);
  }
  if (!any) process.stdout.write('aucune validation en cours\n');
}

/**
 * Serveurs de test orphelins (`server/index.js` dont le dossier d'exécution dig-testrun a disparu) : ils gardent
 * leur port fixe et font échouer à tort la suite suivante. Signalés (jamais tués : ils peuvent appartenir à une
 * autre session) avec PID et commande d'arrêt.
 */
function orphanTestServers() {
  const out = [];
  let pids = [];
  try { pids = fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n)); } catch { return out; }
  for (const pid of pids) {
    try {
      const cmd = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0');
      if (!cmd.some((a) => /server\/index\.js$/.test(a))) continue;
      const env = fs.readFileSync(`/proc/${pid}/environ`, 'utf8').split('\0');
      const run = (env.find((e) => e.startsWith('DIG_TEST_RUN_DIR=')) || '').slice('DIG_TEST_RUN_DIR='.length);
      const port = (env.find((e) => e.startsWith('PORT=')) || '').slice(5);
      if (run && !fs.existsSync(run)) out.push({ pid: Number(pid), port, cwd: fs.readlinkSync(`/proc/${pid}/cwd`) });
    } catch { /* autre utilisateur ou processus terminé */ }
  }
  return out;
}

function parseTap(file) {
  let txt = ''; try { txt = fs.readFileSync(file, 'utf8'); } catch { txt = ''; }
  const num = (k) => { const m = txt.match(new RegExp(`^# ${k} (\\d+)$`, 'm')); return m ? Number(m[1]) : null; };
  const failed = [...txt.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1]).slice(0, 20);
  return { tests: num('tests'), pass: num('pass'), fail: num('fail'), cancelled: num('cancelled'), failed };
}

async function main(argv) {
  if (argv.includes('--status')) { status(); return 0; }
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  const base = arg('--base') || 'origin/develop';
  const p = plan({ base });
  let required = p.profile;
  const forced = argv.includes('--full') ? 'CRITIQUE' : arg('--profile');
  if (forced && RANK[forced] === undefined) { log(`profil inconnu : ${forced}`); return 2; }
  if (forced && RANK[forced] > RANK[required]) required = forced;
  const files = RANK[required] === 2 ? require('./test-plan').allTests() : p.tests;
  const tree = proof.contentTree();
  const env = proof.environment();
  log(`profil ${required}${forced ? ` (imposé ≥ ${forced}, plan : ${p.profile})` : ''} — ${files.length}/${p.totalTests} fichiers de test — arbre ${tree.slice(0, 12)} — Node ${env.node}`);
  for (const r of p.reasons.slice(0, 5)) log(`  · ${r}`);

  if (!argv.includes('--no-reuse')) {
    const found = proof.find(tree, required);
    if (found.proof) {
      const fp = found.proof;
      log(`PREUVE RÉUTILISÉE — ${fp.profile} ${fp.pass}/${fp.tests} verts le ${fp.finishedAt} (${fmt(fp.durationMs)}) sur l'arbre ${fp.tree.slice(0, 12)}${fp.viaInertDiff ? ' (seuls des fichiers .md inertes diffèrent)' : ' (identique)'}, HEAD d'origine ${String(fp.head).slice(0, 7)} — aucun test relancé`);
      return 0;
    }
    if (found.rejected.length) log(`preuves écartées : ${found.rejected.slice(0, 3).join(' ; ')}`);
  }
  if (argv.includes('--plan')) { if (files.length && RANK[required] < 2) for (const f of files) log(`  ${f}`); return 0; }
  if (!files.length) { log('aucun test concerné (seuls des fichiers inertes ont changé) : rien à lancer'); return 0; }

  for (const o of orphanTestServers()) log(`ATTENTION : serveur de test orphelin PID ${o.pid} (port ${o.port || '?'}, ${o.cwd}) — un test sur ce port échouera à tort ; s'il vient de cette session : kill ${o.pid}`);

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'dig-validate-'));
  const home = path.join(work, 'home');
  fs.mkdirSync(home);
  const tap = path.join(work, 'result.tap');
  const progressFile = path.join(work, 'progress.json');
  const timingsOut = path.join(work, 'timings.json');
  fs.mkdirSync(runningDir(), { recursive: true });
  const marker = path.join(runningDir(), `${process.pid}.json`);
  const started = Date.now();
  fs.writeFileSync(marker, JSON.stringify({ pid: process.pid, worktree: ROOT, profile: required, files: files.length, startedAt: new Date(started).toISOString(), progressFile }));
  const timingsSrc = fs.existsSync(path.join(proof.stateDir(), 'timings.json')) ? path.join(proof.stateDir(), 'timings.json') : path.join(ROOT, 'test', '.timings.json');

  const childEnv = {
    ...process.env, HOME: home, DIG_TEST_TIMINGS_OUT: timingsOut, DIG_TEST_PROGRESS_FILE: progressFile,
    DIG_TEST_FILES: files.join('\n'), DIG_TEST_ETA_SOURCE: timingsSrc,
  };
  delete childEnv.XDG_CONFIG_HOME;
  const args = [path.join(__dirname, 'run-tests.js'),
    `--test-reporter=${path.join(__dirname, 'test-timing-reporter.js')}`, `--test-reporter-destination=${path.join(work, 'timing.out')}`,
    '--test-reporter=tap', `--test-reporter-destination=${tap}`,
    '--test-reporter=dot', '--test-reporter-destination=stdout', ...files];
  const child = spawn(process.execPath, args, { cwd: ROOT, env: childEnv, stdio: ['ignore', 'inherit', 'inherit'] });
  const alertAt = RANK[required] === 2 ? ALERT_MS.full : ALERT_MS.partial;
  let alerted = false;
  const tick = setInterval(() => {
    let pr = {}; try { pr = JSON.parse(fs.readFileSync(progressFile, 'utf8')); } catch { pr = {}; }
    const el = Date.now() - started;
    process.stdout.write('\n');
    log(`tests ${required} : ${pr.filesDone ?? 0}/${files.length} fichiers · ${fmt(el)} écoulées · ETA ${pr.etaMs != null ? fmt(pr.etaMs) : '?'} · ${pr.current || ''}${pr.failures ? ` · ${pr.failures} échec(s)` : ''}`);
    if (!alerted && el > alertAt) { alerted = true; log(`ALERTE : phase de tests anormalement longue (> ${fmt(alertAt)}) — vérifier la charge machine (uptime, free -m) avant de conclure`); }
  }, 60000);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { try { child.kill(sig); } catch { /* */ } });
  const exitCode = await new Promise((resolve) => child.on('exit', (code, sig) => resolve(sig ? 1 : (code ?? 1))));
  clearInterval(tick);
  const res = parseTap(tap);
  const durationMs = Date.now() - started;
  try { fs.unlinkSync(marker); } catch { /* */ }
  process.stdout.write('\n');
  log(`résultat : code ${exitCode} · ${res.pass ?? '?'}/${res.tests ?? '?'} verts · ${res.fail ?? '?'} échec(s) · ${fmt(durationMs)}`);
  for (const f of res.failed) log(`  ÉCHEC : ${f}`);

  // Durées mesurées : base de l'ETA et de la répartition CI (fusion, jamais de perte des autres fichiers).
  try {
    const t = JSON.parse(fs.readFileSync(timingsOut, 'utf8')).files || {};
    const dst = path.join(proof.stateDir(), 'timings.json');
    let cur = {}; try { cur = JSON.parse(fs.readFileSync(dst, 'utf8')).files || {}; } catch { cur = {}; }
    fs.writeFileSync(dst, JSON.stringify({ updatedAt: new Date().toISOString(), files: { ...cur, ...t } }, null, 1));
  } catch { /* durées facultatives */ }

  if (exitCode === 0 && res.fail === 0 && res.pass > 0 && (res.cancelled || 0) === 0) {
    const file = proof.record({
      tree, head: headSha(), profile: required, planProfile: p.profile, files, tests: res.tests, pass: res.pass, fail: 0,
      exitCode, durationMs, finishedAt: new Date().toISOString(), env, homeIsolated: true, worktree: ROOT,
    });
    log(`preuve enregistrée : ${file}`);
  } else log('aucune preuve enregistrée (résultat non vert)');
  fs.rmSync(work, { recursive: true, force: true });
  return exitCode === 0 && res.fail === 0 ? 0 : 1;
}

if (require.main === module) main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { log(`erreur : ${e.stack || e.message}`); process.exit(2); });
module.exports = { parseTap, orphanTestServers };
