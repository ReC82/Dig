#!/usr/bin/env node
'use strict';
/**
 * Vue du propriétaire (#197) : ce qui est déjà livré → ce qui est traité maintenant → ce qui reste à essayer.
 * Fonctionne avec le superviseur installé, quel qu'il soit : lit son état (state.db) en LECTURE SEULE, sans GitHub.
 *
 *   node scripts/owner-status.js                      vue complète
 *   node scripts/owner-status.js --embed              version courte (raccord « digorch status »)
 *   node scripts/owner-status.js --brief <n> [...]    fiche du ticket, écrite par la session (jamais dans state.db) :
 *       --before "déjà livré"  --now "travail actuel"  --phase "développement"
 *       --new "nouveau depuis le dernier rapport"  --test "essai concret restant"
 *       --no-game-test "contrôle automatique restant, ou : aucun"
 *
 * Seuls les champs fournis changent. --test et --no-game-test se remplacent. Un champ vide ("") l'efface.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const STATE = process.env.DIGORCH_STATE || path.join(os.homedir(), '.local', 'state', 'dig-orch');
const VERSION_URL = process.env.DIGORCH_VERSION_URL || 'http://127.0.0.1:3000/api/version';
const REPO = path.join(__dirname, '..');
const MAX_TESTS = 5;
const FIELDS = { '--before': 'before', '--now': 'now', '--phase': 'phase', '--new': 'fresh', '--test': 'test', '--no-game-test': 'noGameTest' };

const oneLine = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const cut = (s, n) => { const t = oneLine(s); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const cleanTitle = (t) => oneLine(t).replace(/^(\[[^\]]*\]\s*)+/, '');
const sha7 = (s) => (/^[0-9a-f]{7,40}$/i.test(oneLine(s)) ? oneLine(s).slice(0, 7) : '');

function briefFile(issue, state = STATE) { return path.join(state, 'briefs', `${issue}.json`); }
function readBrief(issue, state = STATE) {
  try { const b = JSON.parse(fs.readFileSync(briefFile(issue, state), 'utf8')); return b && typeof b === 'object' ? b : {}; } catch { return {}; }
}
function writeBrief(argv, state = STATE) {
  const issue = Number(argv[argv.indexOf('--brief') + 1]);
  if (!Number.isInteger(issue) || issue <= 0) throw new Error('numéro de ticket attendu après --brief');
  const b = readBrief(issue, state);
  let changed = 0;
  for (let i = argv.indexOf('--brief') + 2; i < argv.length; i += 2) {
    const key = FIELDS[argv[i]];
    if (!key) throw new Error(`option inconnue : ${argv[i]}`);
    if (argv[i + 1] === undefined || FIELDS[argv[i + 1]]) throw new Error(`texte attendu après ${argv[i]}`);
    b[key] = cut(argv[i + 1], 300);
    if (key === 'test' && b.test) b.noGameTest = '';
    if (key === 'noGameTest' && b.noGameTest) b.test = '';
    changed++;
  }
  if (!changed) throw new Error('aucun champ à écrire');
  b.issue = issue; b.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(briefFile(issue, state)), { recursive: true });
  const tmp = `${briefFile(issue, state)}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(b, null, 1)); fs.renameSync(tmp, briefFile(issue, state));
  return b;
}

function sql(query, state = STATE) {
  const out = execFileSync('sqlite3', ['-readonly', '-json', path.join(state, 'state.db'), query], { encoding: 'utf8', timeout: 10000, maxBuffer: 32 * 1024 * 1024 });
  return out.trim() ? JSON.parse(out) : [];
}
/** true / false, ou null si le SHA est inconnu du clone (jamais deviné). */
function isServed(sha, served) {
  if (!sha || !served) return null;
  try { execFileSync('git', ['-C', REPO, 'merge-base', '--is-ancestor', sha, served], { stdio: 'ignore' }); return true; } catch (e) { return e.status === 1 ? false : null; }
}
/** Phase mesurée (#190) : une validation réellement en cours dans le worktree du ticket prime sur la phase déclarée. */
function measuredPhase(issue) {
  const dir = path.join(require('./test-proof').stateDir(), 'running');
  let files = []; try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')); } catch { return ''; }
  for (const f of files) {
    try {
      const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      if (path.basename(s.worktree) !== `ticket-${issue}`) continue;
      process.kill(s.pid, 0);
      let p = {}; try { p = JSON.parse(fs.readFileSync(s.progressFile, 'utf8')); } catch { p = {}; }
      return `tests ${s.profile} : ${p.filesDone ?? 0}/${s.files} fichiers${p.etaMs != null ? `, encore ${Math.max(1, Math.round(p.etaMs / 60000))} min environ` : ''}`;
    } catch { /* terminée ou illisible */ }
  }
  return '';
}

/** Mode annoncé en tête du résumé (#139), sans le répéter dans la phrase. */
function splitSummary(summary) {
  const s = oneLine(summary);
  const m = s.match(/^(EN LIGNE — (?:BÊTA RÉELLE|TEST GRATUIT)(?: \([^)]*\))?|NON EN LIGNE(?: \/ en développement)?)/i);
  if (!m) return { mode: '', text: s };
  return { mode: m[1], text: s.slice(m[1].length).replace(/^[\s,.:;—-]+/, '').replace(/^[0-9a-f]{7,40}\b[^.]{0,60}?[.:]\s+/i, '') };
}
/** Essai restant : la fiche, sinon la prochaine action déclarée. Sans essai connu : '' (rien n'est inventé). */
function remainingTest(t, b) {
  if (b.noGameTest) return '';
  if (b.test) return b.test;
  const a = oneLine(t.next_action);
  if (!/recette|essa(i|yer)|tester|test\b|vérifier|regarder/i.test(a)) return '';
  return a.replace(/^Recette( du propriétaire)?( en jeu)?\s*(\([^)]*\))?\s*[:.]\s*/i, '');
}

/**
 * Ticket remis « à faire » sur GitHub alors que le superviseur le croit encore en attente (#268) : il ne relance un ticket
 * livré ou bloqué que sur un COMMENTAIRE, jamais sur un label ou une description modifiée. Sans ce signal, il attend sans fin.
 */
function ignoredByQueue(t) {
  if (!['WAITING_OWNER', 'BLOCKED', 'FAILED'].includes(t.status)) return false; // DONE : un ticket fermé garde parfois ce vieux label
  try { return JSON.parse(t.gh_labels || '[]').includes('statut: à faire'); } catch { return false; }
}

function collect({ state = STATE, served = '', servedCheck = isServed, phase = measuredPhase } = {}) {
  const tasks = sql('SELECT issue,title,status,priority,commit_sha,summary,blockers,next_action,questions,last_activity,updated_at,gh_labels FROM tasks WHERE issue > 0 ORDER BY priority, issue', state);
  const live = sql('SELECT issue,pid,started_at FROM sessions WHERE ended_at IS NULL ORDER BY started_at DESC', state)
    .find((s) => { try { process.kill(s.pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } });
  const v = { served, active: null, tests: [], delivered: [], undeployed: [], unknown: [], planned: [], blocked: [], ignored: [] };
  for (const t of tasks) {
    const b = readBrief(t.issue, state);
    const row = { issue: t.issue, title: cleanTitle(t.title), sha: sha7(t.commit_sha), brief: b, at: t.last_activity || t.updated_at || '', ...splitSummary(t.summary) };
    const running = live && live.issue === t.issue;
    if (!running && ignoredByQueue(t)) v.ignored.push(row);
    if (running) {
      // La fiche d'une session précédente ne décrit pas le travail actuel : « now » et « phase » doivent dater d'elle.
      const fresh = b.updatedAt && Date.parse(b.updatedAt) >= Date.parse(live.started_at);
      v.active = { ...row, now: fresh ? b.now : '', phase: phase(t.issue) || (fresh ? b.phase : '') || '', before: b.before || (row.sha ? cut(row.text, 180) : '') };
    } else if (t.status === 'WAITING_OWNER') {
      const on = /^NON EN LIGNE/i.test(row.mode) ? false : servedCheck(row.sha, served);
      row.test = remainingTest(t, b);
      if (on === false) v.undeployed.push(row);
      else if (on === null) v.unknown.push(row);
      else if (row.test) v.tests.push(row);
      else v.delivered.push(row);
    } else if (t.status === 'BLOCKED' || t.status === 'FAILED') {
      let q = []; try { q = JSON.parse(t.questions || '[]'); } catch { q = []; }
      v.blocked.push({ ...row, why: oneLine(t.blockers) || oneLine(q[0]) || 'raison non précisée' });
    } else if (t.status === 'READY' || t.status === 'RUNNING') v.planned.push(row);
  }
  v.tests.sort((a, b) => b.at.localeCompare(a.at));
  return v;
}

function render(v, { embed = false } = {}) {
  const out = [];
  const nums = (rows) => rows.map((r) => `#${r.issue}`).join(', ');
  const a = v.active;
  if (!a) out.push('EN COURS : aucune session active.');
  else {
    out.push(`EN COURS : #${a.issue} ${cut(a.title, 110)}`);
    out.push(`  déjà livré : ${a.before || (a.sha ? `version ${a.sha}` : 'rien encore (premier passage)')}`);
    out.push(`  maintenant : ${a.now || 'non précisé par la session (voir le titre)'}`);
    if (a.phase) out.push(`  phase : ${a.phase}`);
  }
  out.push(`VERSION EN LIGNE : ${v.served || 'indisponible'}`);
  if (v.ignored.length) {
    out.push('', `REMIS « À FAIRE » MAIS IGNORÉ PAR LA FILE (${v.ignored.length}) : ${nums(v.ignored)}`);
    out.push('  pour relancer : un commentaire sur le ticket (pris en compte à la synchronisation suivante), ou « digorch add <n> --prio <10 pour P1, 20 pour P2> »');
  }
  const top = v.tests.slice(0, MAX_TESTS);
  out.push('', top.length ? `À ESSAYER EN PRIORITÉ (${top.length} plus récents sur ${v.tests.length})` : 'À ESSAYER : rien en attente.');
  top.forEach((t, i) => {
    out.push(`  ${i + 1}. #${t.issue} ${cut(t.title, 90)}`);
    out.push(`     essai : ${cut(t.test, 230)}`);
    if (!embed) {
      const fresh = t.brief.fresh || t.text;
      if (fresh) out.push(`     nouveau : ${cut(fresh, 200)}`);
      out.push(`     en ligne : ${[t.mode.replace(/^EN LIGNE — /, ''), t.sha].filter(Boolean).join(', ')}`);
    }
  });
  if (embed) return `${out.join('\n')}\n`;
  if (v.tests.length > top.length) out.push(`  Plus anciens, ouverts jusqu'à ta clôture : ${nums(v.tests.slice(MAX_TESTS))}`);
  if (v.delivered.length) {
    out.push('', `EN LIGNE, AUCUN ESSAI PRÉCISÉ (${v.delivered.length}) : ${nums(v.delivered)}`);
    for (const t of v.delivered.filter((r) => r.brief.noGameTest)) out.push(`  #${t.issue} pas de test en jeu ; contrôle automatique restant : ${t.brief.noGameTest}`);
  }
  if (v.undeployed.length) {
    out.push('', `INTÉGRÉ, PAS EN LIGNE (${v.undeployed.length})`);
    for (const t of v.undeployed) out.push(`  #${t.issue} ${cut(t.title, 90)}${t.brief.noGameTest ? ` (pas de test en jeu ; contrôle automatique restant : ${t.brief.noGameTest})` : ''}`);
  }
  if (v.unknown.length) out.push('', `VERSION NON VÉRIFIABLE (${v.unknown.length}) : ${nums(v.unknown)}`);
  if (v.blocked.length) {
    out.push('', `BLOQUÉ (${v.blocked.length})`);
    for (const t of v.blocked) out.push(`  #${t.issue} ${cut(t.title, 80)}`, `     raison : ${cut(t.why, 170)}`);
  }
  if (v.planned.length) {
    out.push('', `PRÉVU, PAS COMMENCÉ OU À REPRENDRE (${v.planned.length})`);
    for (const t of v.planned) {
      const before = t.brief.before || (t.sha ? `version ${t.sha}` : '');
      out.push(`  #${t.issue} ${cut(t.title, 100)}${before ? '' : ' (nouveau)'}`);
      if (before) out.push(`     reprise ; déjà livré : ${cut(before, 170)}`);
    }
  }
  return `${out.join('\n')}\n`;
}

async function main(argv) {
  if (argv.includes('--brief')) { const b = writeBrief(argv); process.stdout.write(`fiche #${b.issue} enregistrée\n`); return; }
  let served = '';
  try { served = String((await (await fetch(VERSION_URL, { signal: AbortSignal.timeout(3000) })).json()).version || '').split('+')[1] || ''; } catch { served = ''; }
  process.stdout.write(render(collect({ served }), { embed: argv.includes('--embed') }));
}

module.exports = { collect, render, writeBrief, readBrief, splitSummary, remainingTest };
if (require.main === module) {
  process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); throw e; });
  main(process.argv.slice(2)).catch((e) => { process.stderr.write(`owner-status : ${e.message}\n`); process.exit(1); });
}
