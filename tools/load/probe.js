'use strict';
/**
 * Sonde du banc de charge (#140), chargée par `node --require` SEULEMENT pendant une mesure : où passe le temps du serveur.
 * Par route : durée, temps passé dans SQLite et nombre d'ordres. Global : boucle d'événements, processeur utilisateur/noyau, ramasse-miettes, fonctions les plus coûteuses.
 * Mesure entre les fichiers <DIG_PROBE>/start et <DIG_PROBE>/end ; résultat : <DIG_PROBE>/probe.json. Aucune donnée de joueur ni valeur SQL.
 */
const dir = process.env.DIG_PROBE;
if (dir && require('worker_threads').isMainThread) {
  const fs = require('fs'), path = require('path'), http = require('http'), { performance, monitorEventLoopDelay, PerformanceObserver } = require('perf_hooks');
  const { AsyncLocalStorage } = require('async_hooks'), als = new AsyncLocalStorage(), now = () => performance.now();
  let on = false, routes = {}, sql = {}, depth = 0, gcMs = 0, sqlMs = 0, sqlN = 0;
  const add = (o, k, ms, more = {}) => { const e = (o[k] ||= { n: 0, ms: 0, max: 0 }); e.n++; e.ms += ms; e.max = Math.max(e.max, ms); for (const [f, v] of Object.entries(more)) e[f] = (e[f] || 0) + v; };

  // SQLite est synchrone : sa durée bloque tous les joueurs
  const Database = require(require.resolve('better-sqlite3', { paths: [process.cwd()] })), p = Object.getPrototypeOf(new Database(':memory:').prepare('SELECT 1'));
  const timed = (label, fn) => {
    if (!on || depth) return fn();
    depth++; const t = now();
    try { return fn(); } finally { depth--; const ms = now() - t, s = als.getStore(); sqlMs += ms; sqlN++; if (s) { s.ms += ms; s.n++; } add(sql, label, ms); }
  };
  for (const m of ['run', 'get', 'all']) { const f = p[m]; p[m] = function (...a) { return timed(this.source, () => f.apply(this, a)); }; }

  const emit = http.Server.prototype.emit;
  http.Server.prototype.emit = function (ev, req, res) {
    if (ev !== 'request' || !on) return emit.apply(this, arguments);
    const s = { ms: 0, n: 0 }, t = now(), key = `${req.method} ${req.url.split('?')[0].replace(/\/\d+/g, '/:id')}`;
    res.once('close', () => { if (on) add(routes, key, now() - t, { sql: s.ms, orders: s.n }); });
    return als.run(s, () => emit.apply(this, arguments));
  };
  new PerformanceObserver(l => { if (on) for (const e of l.getEntries()) gcMs += e.duration; }).observe({ entryTypes: ['gc'] });

  const inspector = new (require('inspector').Session)(), post = (m, a) => new Promise((ok, ko) => inspector.post(m, a, (e, r) => (e ? ko(e) : ok(r))));
  const round = x => Math.round(x * 100) / 100, top = (o, n) => Object.entries(o).sort((a, b) => b[1].ms - a[1].ms).slice(0, n).map(([k, e]) => ({ k: k.replace(/\s+/g, ' ').trim().slice(0, 90), n: e.n, ms: round(e.ms), avg: round(e.ms / e.n), max: round(e.max), ...(e.orders === undefined ? {} : { sqlAvg: round(e.sql / e.n), orders: Math.round(e.orders / e.n) }) }));
  const loop = monitorEventLoopDelay({ resolution: 20 }); let c0, t0, u0;
  const start = async () => { inspector.connect(); await post('Profiler.enable'); await post('Profiler.setSamplingInterval', { interval: 1000 }); await post('Profiler.start'); loop.enable(); c0 = process.cpuUsage(); u0 = performance.eventLoopUtilization(); t0 = now(); on = true; };
  const end = async () => {
    on = false; const wall = now() - t0, c = process.cpuUsage(c0), u = performance.eventLoopUtilization(u0), { profile } = await post('Profiler.stop'); inspector.disconnect(); loop.disable();
    const dt = {}, self = {}; profile.samples.forEach((id, i) => { dt[id] = (dt[id] || 0) + (profile.timeDeltas[i] || 0) / 1000; });
    for (const n of profile.nodes) if (dt[n.id]) { const f = n.callFrame; add(self, `${f.functionName || '(anonyme)'} ${f.url ? f.url.split('/').slice(-2).join('/') + ':' + (f.lineNumber + 1) : ''}`.trim(), dt[n.id]); }
    for (const e of Object.values(self)) e.n = 1;
    // Temps total de chaque fonction du serveur, appels compris (une fonction récursive ne compte qu'une fois)
    const total = {}, node = new Map(profile.nodes.map(n => [n.id, n])), walk = (n, seen) => {
      const f = n.callFrame, k = /\/server\//.test(f.url) ? `${f.functionName || '(anonyme)'} ${f.url.split('/server/')[1]}:${f.lineNumber + 1}` : null, mine = k && !seen.has(k); if (mine) seen.add(k);
      let ms = dt[n.id] || 0; for (const c of n.children || []) ms += walk(node.get(c), seen);
      if (mine) { seen.delete(k); add(total, k, ms); } return ms; };
    walk(profile.nodes[0], new Set());
    fs.writeFileSync(path.join(dir, 'probe.json'), JSON.stringify({ seconds: round(wall / 1000), cpuUserPct: round(c.user / wall / 10), cpuSystemPct: round(c.system / wall / 10), loopBusyPct: round(u.utilization * 100),
      loopDelayMs: { p50: round(loop.percentile(50) / 1e6), p95: round(loop.percentile(95) / 1e6), p99: round(loop.percentile(99) / 1e6), max: round(loop.max / 1e6) },
      gcPct: round(gcMs / wall * 100), sqlPct: round(sqlMs / wall * 100), sqlOrders: sqlN, commit: top({ COMMIT: sql.COMMIT ?? { n: 0, ms: 0, max: 0 } }, 1)[0], routes: top(routes, 20), sql: top(sql, 25), functions: top(self, 30).map(({ k, ms }) => ({ k, pct: round(ms / wall * 100) })), inclusive: top(total, 60).map(({ k, ms }) => ({ k, pct: round(ms / wall * 100) })) }, null, 1));
  };
  let state = 0;
  setInterval(() => {
    if (state === 0 && fs.existsSync(path.join(dir, 'start'))) { state = 1; start().catch(e => console.error('[sonde]', e.message)); }
    else if (state === 1 && fs.existsSync(path.join(dir, 'end'))) { state = 2; end().catch(e => console.error('[sonde]', e.message)); }
  }, 200).unref();
}
