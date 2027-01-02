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
  return { ok: !why.length, text: `${users} ${secs} | ${r.api.p95} | ${r.api.p99} | ${r.http5xx} | ${r.api.n} | ${s.cpuPct}/${s.cpuPeakPct} | ${s.memMaxMb} | ${steal} | ${r.check.ok ? 'intacte' : 'ANOMALIE'} | ${why.length ? `DÉPASSÉ (${why.join(', ')})` : 'tenu'}` };
}
module.exports = { line, LIMITS };
if (require.main === module) {
  const [f, users, secs, steal, ran] = process.argv.slice(2), l = line(JSON.parse(require('fs').readFileSync(f, 'utf8')), users, secs, steal, ran === '0');
  console.log(l.text); process.exitCode = l.ok ? 0 : 1;
}
