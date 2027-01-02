#!/usr/bin/env node
'use strict';
/**
 * Calibrage d'une machine avant le banc de charge (#140), environ 10 s : vitesse d'un cœur, effet du voisinage, coût d'un appel système, attente du disque.
 *   node tools/load/calibrate.js <dossier sur le disque des données>      une ligne, sans adresse ni nom de serveur
 * « cœurs ensemble » proche de 100 % : vrais cœurs disponibles ; nettement moins : cœurs partagés, même si le vol CPU affiché est nul.
 */
const { Worker, isMainThread, parentPort } = require('worker_threads'), fs = require('fs'), path = require('path'), os = require('os');
const now = () => Number(process.hrtime.bigint()) / 1e6;
function work(ms) { const end = now() + ms; let n = 0, x = 1, s = ''; while (now() < end) { for (let i = 0; i < 2000; i++) { x = (x * 1103515245 + 12345) % 2147483648; s = JSON.stringify({ a: x, b: [i, x] }); JSON.parse(s); } n++; } return n; }
if (!isMainThread) { work(200); parentPort.postMessage(work(1500)); } else (async () => {
  const run = k => Promise.all(Array.from({ length: k }, () => new Promise((ok, ko) => new Worker(__filename).once('message', ok).once('error', ko)))).then(r => r.reduce((a, b) => a + b, 0) / k / 1.5);
  const one = await run(1), many = await run(os.cpus().length), dir = process.argv[2] || os.tmpdir(), f = path.join(dir, `.calibrage-${process.pid}`);
  let t = now(); for (let i = 0; i < 100_000; i++) fs.fstatSync(1); const call = (now() - t) / 100;
  const fd = fs.openSync(f, 'w'), b = Buffer.alloc(4096, 1), d = [], t1 = now();
  try { while (d.length < 300 && now() - t1 < 4000) { fs.writeSync(fd, b); t = now(); fs.fdatasyncSync(fd); d.push(now() - t); } } finally { fs.closeSync(fd); fs.unlinkSync(f); }
  d.sort((a, b2) => a - b2); const q = p => Math.round(d[Math.min(d.length - 1, Math.floor(p * d.length))] * 100) / 100;
  console.log(`machine : cœur ${Math.round(one * 10) / 10} unités, ${os.cpus().length} cœurs ensemble ${Math.round(many / one * 100)} % chacun, appel système ${Math.round(call * 100) / 100} µs, écriture forcée sur disque ${q(0.5)} ms (p95 ${q(0.95)}, max ${q(1)})`);
})();
