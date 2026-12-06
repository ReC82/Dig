#!/usr/bin/env node
/**
 * État GitHub Actions d'un commit (#111) — à citer dans chaque rapport de livraison, À CÔTÉ des
 * tests locaux : un `npm test` local vert n'efface pas un run distant rouge.
 *
 *   node scripts/ci-status.js [sha|ref ...]      (défaut : origin/develop et origin/main)
 *   node scripts/ci-status.js --since 2026-12-05 (tous les runs non verts depuis cette date)
 *
 * Utilise `gh` (authentification déjà en place, lecture seule). Sortie : une ligne par run
 * (branche, SHA, conclusion, URL, test/étape en échec si trouvé).
 * Code retour : 0 = tous verts ; 1 = au moins un échec ; 2 = en cours / aucun run / gh indisponible.
 */
'use strict';

const { execFileSync } = require('child_process');

const REPO = process.env.DIG_GH_REPO || 'ReC82/Dig';
const gh = args => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
const git = args => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/** Premier test ou étape en échec d'un run (journal du job), pour un rapport lisible. */
function failureOf(runId) {
  try {
    const jobs = JSON.parse(gh(['api', `repos/${REPO}/actions/runs/${runId}/jobs`])).jobs || [];
    const job = jobs.find(j => j.conclusion === 'failure');
    if (!job) return '';
    const step = (job.steps || []).find(s => s.conclusion === 'failure');
    const log = gh(['api', `repos/${REPO}/actions/jobs/${job.id}/logs`]);
    const lines = log.split('\n').map(l => l.replace(/^\S+Z /, ''));
    const i = lines.findIndex(l => /^not ok \d+ - /.test(l));
    if (i < 0) return step ? `étape « ${step.name} »` : '';
    const err = lines.slice(i, i + 30).find(l => /^\s+error: /.test(l));
    return `${lines[i].replace(/^not ok \d+ - /, '')}${err ? ` — ${err.trim().slice(0, 120)}` : ''}`;
  } catch (_) { return ''; }
}

function runs(query) {
  const out = gh(['api', '-X', 'GET', `repos/${REPO}/actions/runs`, '-f', 'per_page=100', ...query.flatMap(q => ['-f', q])]);
  return JSON.parse(out).workflow_runs || [];
}

function main() {
  const argv = process.argv.slice(2);
  let list;
  const si = argv.indexOf('--since');
  if (si >= 0) {
    list = runs([`created=>=${argv[si + 1]}`]).filter(r => r.conclusion !== 'success');
  } else {
    const refs = argv.length ? argv : ['origin/develop', 'origin/main'];
    list = [];
    for (const ref of refs) {
      let sha = ref;
      try { sha = git(['rev-parse', ref]); } catch (_) { /* SHA complet attendu */ }
      const found = runs([`head_sha=${sha}`]);
      if (!found.length) console.log(`${ref} (${sha.slice(0, 7)}) : aucun run GitHub Actions trouvé`);
      list.push(...found);
    }
  }
  let code = list.length ? 0 : 2;
  for (const r of list) {
    const state = r.status !== 'completed' ? r.status : r.conclusion;
    if (state === 'failure' || state === 'timed_out') code = 1;
    else if (r.status !== 'completed' && code === 0) code = 2;
    const why = state === 'failure' ? failureOf(r.id) : '';
    console.log([r.created_at, r.head_branch, r.head_sha.slice(0, 7), r.event, state, r.html_url, why].filter(Boolean).join(' | '));
  }
  process.exit(code);
}

try { main(); } catch (err) {
  console.error(`GitHub Actions illisible (gh absent, non authentifié ou réseau) : ${String(err.message).split('\n')[0]}`);
  process.exit(2);
}
