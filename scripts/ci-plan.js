#!/usr/bin/env node
'use strict';
/**
 * Plan du workflow CI (#190) — appelé par le job `plan` de .github/workflows/ci.yml.
 *
 * Décide, pour le commit poussé :
 *   - le profil (scripts/test-plan.js sur le diff réel) : RAPIDE → contrôle rapide + tests ciblés ;
 *     STANDARD/CRITIQUE → suite complète répartie en jobs isolés (un runner GitHub chacun : ports, bases et
 *     fichiers réellement distincts) ;
 *   - la réutilisation d'une preuve : si un run CI antérieur a déjà validé, en suite COMPLÈTE réellement
 *     exécutée et verte, un arbre Git IDENTIQUE (ou ne différant que par des fichiers .md inertes), la suite
 *     n'est pas rejouée ; le job « Verdict » cite ce run (URL) dans son nom et son résumé. Jamais pour la
 *     régression de nuit, jamais à partir d'un run lui-même « réutilisé », rouge ou annulé.
 *
 * Base du diff : branche de ticket / PR → merge-base avec develop (ou la base de la PR) ; develop/main →
 * commit précédent de la branche (`before`) ; base inconnue (nouvelle branche, historique réécrit) →
 * suite complète. Nuit / lancement manuel → suite complète, sans réutilisation.
 *
 * Sortie : lignes `clé=valeur` pour $GITHUB_OUTPUT (profile, full, reuse_run, reuse_url, tests, reason).
 * Variables : GITHUB_EVENT_NAME, GITHUB_REF_NAME, GITHUB_BASE_REF, CI_BEFORE, GITHUB_REPOSITORY, GH_TOKEN.
 */
const { execFileSync } = require('child_process');
const { plan } = require('./test-plan');
const { inertOnlyDiff } = require('./test-proof');

const SHARDS = Number(process.env.CI_SHARDS || 4);
const git = (args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024 });

function exists(ref) { try { git(['cat-file', '-e', `${ref}^{commit}`]); return true; } catch { return false; } }

function baseFor(env) {
  const ev = env.GITHUB_EVENT_NAME;
  if (ev === 'schedule' || ev === 'workflow_dispatch') return { base: null, why: `${ev} : régression complète` };
  if (ev === 'pull_request') return { base: `origin/${env.GITHUB_BASE_REF || 'develop'}`, why: 'PR : diff avec la branche cible' };
  const ref = env.GITHUB_REF_NAME;
  if (ref === 'develop' || ref === 'main') {
    const before = env.CI_BEFORE || '';
    if (!before || /^0+$/.test(before) || !exists(before)) return { base: null, why: 'commit précédent inconnu : suite complète' };
    try { git(['merge-base', '--is-ancestor', before, 'HEAD']); } catch { return { base: null, why: 'historique non linéaire : suite complète' }; }
    return { base: before, why: `${ref} : diff depuis ${before.slice(0, 7)}` };
  }
  if (!exists('origin/develop')) return { base: null, why: 'origin/develop absent : suite complète' };
  return { base: 'origin/develop', why: 'branche de ticket : diff avec develop' };
}

/** Run CI antérieur réellement complet et vert sur le même contenu (arbre identique ou .md inertes). */
function findReusableRun(env, tree, needFull) {
  const repo = env.GITHUB_REPOSITORY;
  if (!repo || !env.GH_TOKEN) return null;
  let runs = [];
  try {
    runs = JSON.parse(gh(['api', '-X', 'GET', `repos/${repo}/actions/workflows/ci.yml/runs`, '-f', 'status=success', '-f', 'per_page=60'])).workflow_runs || [];
  } catch { return null; }
  for (const r of runs) {
    if (r.head_sha === env.GITHUB_SHA && String(r.id) === String(env.GITHUB_RUN_ID)) continue;
    let t;
    try { t = git(['rev-parse', `${r.head_sha}^{tree}`]); } catch { continue; }
    if (!(t === tree || inertOnlyDiff(t, tree))) continue;
    let jobs = [];
    try { jobs = JSON.parse(gh(['api', `repos/${repo}/actions/runs/${r.id}/jobs`, '-f', 'per_page=50', '-X', 'GET'])).jobs || []; } catch { continue; }
    const verdict = jobs.find((j) => /^Verdict/.test(j.name));
    if (!verdict || verdict.conclusion !== 'success' || /réutilisée/.test(verdict.name)) continue;
    const shards = jobs.filter((j) => /^Suite complète/.test(j.name));
    const fullOk = shards.length === SHARDS && shards.every((j) => j.conclusion === 'success');
    if (needFull && !fullOk) continue;
    if (!needFull && !fullOk && !/RAPIDE/.test(verdict.name)) continue;
    return { id: r.id, url: r.html_url, sha: r.head_sha, identical: t === tree };
  }
  return null;
}

function main() {
  const env = process.env;
  const tree = git(['rev-parse', 'HEAD^{tree}']);
  const { base, why } = baseFor(env);
  let profile = 'CRITIQUE'; let tests = []; const reasons = [why];
  if (base) {
    const p = plan({ base });
    profile = p.profile; tests = p.tests;
    reasons.push(...p.reasons.slice(0, 3));
  }
  const full = profile !== 'RAPIDE';
  let reuse = null;
  if (env.GITHUB_EVENT_NAME === 'push' || env.GITHUB_EVENT_NAME === 'pull_request') reuse = findReusableRun(env, tree, full);
  const out = {
    profile, full: full && !reuse ? 'true' : 'false', reuse_run: reuse ? String(reuse.id) : '', reuse_url: reuse ? reuse.url : '',
    reuse_sha: reuse ? reuse.sha.slice(0, 7) : '', tests: full ? '' : tests.join(' '), reason: reasons.join(' ; ').replace(/\n/g, ' ').slice(0, 900),
    shards: JSON.stringify(Array.from({ length: SHARDS }, (_, i) => i + 1)),
  };
  for (const [k, v] of Object.entries(out)) process.stdout.write(`${k}=${v}\n`);
}

module.exports = { baseFor, findReusableRun };
if (require.main === module) main();
