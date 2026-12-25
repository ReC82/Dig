#!/usr/bin/env node
'use strict';
/**
 * Chronologie d'une session DIGORCH (#190) — lecture seule d'un journal `stream-json` de Claude Code.
 *
 * Répond, preuves à l'appui, à « où est passé le temps de cette session ? » : chaque commande Bash est
 * classée par phase (suite complète, tests ciblés, e2e, attente CI, déploiement, npm ci, syntaxe…) et sa
 * durée réelle est mesurée entre l'appel et son résultat (ou sa notification de fin si elle tournait en
 * arrière-plan). Le reste du temps est le travail de l'agent (lecture, réflexion, édition).
 *
 * Usage :
 *   node scripts/session-timeline.js <journal.jsonl> [--json] [--now]
 *     --json : sortie machine (phases, appels, totaux)
 *     --now  : session en cours — affiche la phase en cours et depuis quand (lecture seule)
 *
 * Aucune écriture, aucun réseau : le journal est seulement lu.
 */
const fs = require('fs');

/** Classement conservateur d'une commande Bash en phase. Le premier motif qui correspond gagne. */
const PHASES = [
  ['deploy', /scripts\/deploy\.sh|storage-hygiene\.js end-ticket/],
  ['ci-wait', /ci-status\.js|gh run (watch|view|list)/],
  ['sleep', /(^|[;&|]\s*)sleep \d{2,}/],
  ['prodcopy', /prodcopy|PORT=3122/],
  ['validate', /scripts\/validate\.js(?![^;&|]*--(status|plan))/],
  ['e2e', /test\/e2e\/|\.e2e\.js/],
  ['test-full', /(npm (run )?test|run-tests\.js)(?![^;&|]*test\/[\w./-]+\.test\.js)/],
  ['test-targeted', /(npm (run )?test|run-tests\.js|node --test)[^;&|]*test\/[\w./-]+\.test\.js/],
  ['test-plan', /test-plan\.js/],
  ['check', /npm run check|node --check/],
  ['install', /npm ci|npm install/],
  ['git', /^\s*(cd [^;&]+&&\s*)?git /],
];

function classify(cmd) {
  for (const [phase, re] of PHASES) if (re.test(cmd)) return phase;
  return 'other';
}

function parse(lines) {
  const calls = new Map(); // tool_use_id -> { cmd, start, end, background, phase }
  const bgTask = new Map(); // tool_use_id -> true
  let first = null; let last = null; let pendingNotif = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    let d; try { d = JSON.parse(line); } catch { continue; }
    const ts = d.timestamp ? Date.parse(d.timestamp) : null;
    if (ts) {
      if (first == null) first = ts;
      last = ts;
      for (const id of pendingNotif) { const c = calls.get(id); if (c && c.end == null) c.end = ts; }
      pendingNotif = [];
    }
    if (d.type === 'assistant' && d.message && Array.isArray(d.message.content)) {
      for (const part of d.message.content) {
        if (part.type === 'tool_use' && part.name === 'Bash' && part.input && part.input.command) {
          const cmd = String(part.input.command);
          calls.set(part.id, { cmd, start: ts, end: null, background: !!part.input.run_in_background, phase: classify(cmd) });
        }
      }
    }
    if (d.type === 'user' && d.message && Array.isArray(d.message.content)) {
      for (const part of d.message.content) {
        if (part.type !== 'tool_result') continue;
        const c = calls.get(part.tool_use_id);
        if (c && c.end == null && !bgTask.has(part.tool_use_id) && !c.background) c.end = ts;
      }
    }
    if (d.type === 'system' && d.subtype === 'task_started' && d.tool_use_id) bgTask.set(d.tool_use_id, true);
    if (d.type === 'system' && d.subtype === 'task_notification' && d.tool_use_id) pendingNotif.push(d.tool_use_id);
  }
  return { calls: [...calls.values()], first, last };
}

function summarize({ calls, first, last }, now) {
  const end = now || last;
  const byPhase = {};
  const running = [];
  for (const c of calls) {
    const stop = c.end != null ? c.end : (now ? now : null);
    if (c.end == null && now) running.push(c);
    if (c.start == null || stop == null) continue;
    const ms = Math.max(0, stop - c.start);
    const p = (byPhase[c.phase] ||= { count: 0, ms: 0 });
    p.count += 1; p.ms += ms;
    c.ms = ms;
  }
  // Le temps « commande » d'appels en arrière-plan peut se chevaucher avec le travail de l'agent : il est
  // compté par phase, la durée murale de la session reste l'arbitre (pas de somme > durée totale annoncée).
  // Durée murale (sans double compte) pendant laquelle au moins une commande de la phase tournait.
  const wallByPhase = {};
  for (const phase of Object.keys(byPhase)) {
    const iv = calls.filter((c) => c.phase === phase && c.ms != null).map((c) => [c.start, c.start + c.ms]).sort((a, b) => a[0] - b[0]);
    let total = 0; let cur = null;
    for (const [a, b] of iv) {
      if (!cur || a > cur[1]) { if (cur) total += cur[1] - cur[0]; cur = [a, b]; } else cur[1] = Math.max(cur[1], b);
    }
    if (cur) total += cur[1] - cur[0];
    wallByPhase[phase] = total;
    byPhase[phase].wallMs = total;
  }
  return { wallMs: first && end ? end - first : 0, byPhase, running, calls };
}

const fmt = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`; };

function main(argv) {
  const file = argv.find((a) => !a.startsWith('--'));
  if (!file) { process.stderr.write('usage : node scripts/session-timeline.js <journal.jsonl> [--json] [--now]\n'); process.exit(2); }
  const now = argv.includes('--now') ? Date.now() : null;
  const res = summarize(parse(fs.readFileSync(file, 'utf8').split('\n')), now);
  if (argv.includes('--json')) {
    const out = { wallMs: res.wallMs, byPhase: res.byPhase, running: res.running.map((c) => ({ phase: c.phase, since: new Date(c.start).toISOString(), cmd: c.cmd.slice(0, 200) })),
      slowest: res.calls.filter((c) => c.ms != null).sort((a, b) => b.ms - a.ms).slice(0, 15).map((c) => ({ phase: c.phase, ms: c.ms, cmd: c.cmd.slice(0, 160) })) };
    process.stdout.write(JSON.stringify(out, null, 2) + '\n');
    return;
  }
  process.stdout.write(`Durée murale de la session : ${fmt(res.wallMs)}\n`);
  for (const [phase, p] of Object.entries(res.byPhase).sort((a, b) => b[1].wallMs - a[1].wallMs)) {
    process.stdout.write(`  ${phase.padEnd(14)} ${String(p.count).padStart(3)} appel(s)  ${fmt(p.wallMs)} (mural)\n`);
  }
  for (const c of res.running) process.stdout.write(`EN COURS : ${c.phase} depuis ${fmt(now - c.start)} — ${c.cmd.slice(0, 120)}\n`);
}

module.exports = { classify, parse, summarize, PHASES };
if (require.main === module) { process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); throw e; }); main(process.argv.slice(2)); }
