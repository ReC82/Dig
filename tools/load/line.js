#!/usr/bin/env node
'use strict';
/** Une ligne lisible par palier du banc (#140) et son verdict, selon les seuils du ticket : p95 < 300 ms, 5xx < 0,1 %, base intacte, 30 % de marge. */
const LIMITS = { p95: 300, rate5xx: 0.001, cpuPct: 70 };
function line(r, users, secs, steal, ran = true) {
  const s = r.server, why = [];
  if (!(r.api.p95 < LIMITS.p95)) why.push('lent');
  if (!(r.http5xx / Math.max(1, r.api.n) < LIMITS.rate5xx)) why.push('erreurs 5xx');
  if (!(s.cpuPct <= LIMITS.cpuPct)) why.push('processeur');
  if (!r.check.ok) why.push('base');
  if (s.sqliteBusy) why.push('SQLite occupé'); if (s.restarts) why.push('redémarrage');
  if (!ran && !why.length) why.push('joueurs en erreur');
  return { ok: !why.length, text: `${users} ${secs} | ${r.api.p95} | ${r.api.p99} | ${r.http5xx} | ${r.api.n} | ${s.cpuPct}/${s.cpuPeakPct} | ${s.memMaxMb} | ${steal} | ${r.check.ok ? 'intacte' : 'ANOMALIE'} | ${r.arrivalMs ? Math.round(r.arrivalMs.p95 / 100) / 10 : '?'} | ${why.length ? `DÉPASSÉ (${why.join(', ')})` : 'tenu'}` };
}
/** Où passe le temps : trois lignes courtes, noms de routes et de fonctions du jeu (dépôt public) seulement. */
function detail(r) {
  const p = r.sonde; if (!p?.routes) return null;
  const by = [...p.routes].sort((a, b) => b.ms - a.ms).slice(0, 4).map(x => `${x.k} ${Math.round(x.avg)} ms (${x.orders} ordres SQL, ${Math.round(x.sqlAvg)} ms)`);
  return [`    jeu : calcul ${Math.round(p.cpuUserPct)} % + noyau ${Math.round(p.cpuSystemPct)} %, SQLite ${Math.round(p.sqlPct)} %, mémoire ${Math.round(p.gcPct)} %, attente de la boucle p95 ${Math.round(p.loopDelayMs.p95)} ms (max ${Math.round(p.loopDelayMs.max)}), freiné ${r.server.throttled} fois, nginx ${r.server.nginxCpuPct} %, disque ${r.server.diskKbPerSecond} Ko/s`,
    `    routes : ${by.join(' · ')}`, `    écritures : ${p.commit.n} transactions, ${p.commit.avg || 0} ms en moyenne, max ${Math.round(p.commit.max)} ms · fonctions : ${p.functions.filter(f => !/^\(idle/.test(f.k)).slice(0, 5).map(f => `${f.k} ${Math.round(f.pct)} %`).join(', ')}`].join('\n');
}
module.exports = { line, detail, LIMITS };
if (require.main === module) {
  const [f, users, secs, steal, ran] = process.argv.slice(2), l = line(JSON.parse(require('fs').readFileSync(f, 'utf8')), users, secs, steal, ran === '0');
  console.log(l.text); const d = detail(JSON.parse(require('fs').readFileSync(f, 'utf8'))); if (d) console.log(d); process.exitCode = l.ok ? 0 : 1;
}
