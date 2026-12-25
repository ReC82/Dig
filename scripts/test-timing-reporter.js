'use strict';
/**
 * Rapporteur `node --test` (#190) : durée murale par fichier de test + état d'avancement lisible.
 *
 * Utilisé par scripts/validate.js (`--test-reporter=./scripts/test-timing-reporter.js`), en plus du
 * rapporteur habituel. N'influence aucun résultat : il observe les événements et écrit
 *   - DIG_TEST_TIMINGS_OUT   : { files: { "test/x.test.js": ms } } à la fin ;
 *   - DIG_TEST_PROGRESS_FILE : { phase, startedAt, elapsedMs, filesDone, filesTotal, current, etaMs,
 *                                failures, updatedAt } à chaque changement de fichier.
 * ETA = somme des durées connues (test/.timings.json, inconnues = médiane) des fichiers restants.
 */
const fs = require('fs');
const path = require('path');

function rel(file) {
  if (!file) return null;
  const r = path.relative(process.cwd(), file).split(path.sep).join('/');
  return r.startsWith('test/') ? r : null;
}

function writeJson(file, obj) {
  if (!file) return;
  try { fs.writeFileSync(`${file}.tmp`, JSON.stringify(obj, null, 1)); fs.renameSync(`${file}.tmp`, file); } catch { /* observation seulement */ }
}

module.exports = async function* timingReporter(source) {
  const start = Date.now();
  const order = (process.env.DIG_TEST_FILES || '').split('\n').filter(Boolean);
  const total = order.length || Number(process.env.DIG_TEST_FILE_COUNT || 0);
  let known = {};
  try { known = JSON.parse(fs.readFileSync(process.env.DIG_TEST_ETA_SOURCE || '', 'utf8')).files || {}; } catch { known = {}; }
  const vals = Object.values(known).filter((x) => typeof x === 'number').sort((a, b) => a - b);
  const median = vals.length ? vals[Math.floor(vals.length / 2)] : 3000;
  const timings = {};
  const seen = new Set();
  let current = null; let currentStart = start; let failures = 0;

  const progress = (phase) => {
    const remaining = order.filter((f) => !seen.has(f) || f === current);
    const etaMs = remaining.reduce((s, f) => s + (typeof known[f] === 'number' ? known[f] : median), 0) - (current ? Math.min(Date.now() - currentStart, known[current] || median) : 0);
    writeJson(process.env.DIG_TEST_PROGRESS_FILE, {
      phase, startedAt: new Date(start).toISOString(), elapsedMs: Date.now() - start,
      filesDone: Math.max(0, seen.size - (current ? 1 : 0)), filesTotal: total, current,
      etaMs: Math.max(0, etaMs), failures, updatedAt: new Date().toISOString(),
    });
  };

  for await (const ev of source) {
    const d = ev.data || {};
    const f = rel(d.file);
    // Événement « fichier » : son nom est le chemin du fichier lui-même (isolation par processus de node --test).
    const fileLevel = f && d.name && path.resolve(String(d.name)) === path.resolve(d.file);
    if (ev.type === 'test:fail' && !fileLevel && d.nesting === 0) failures += 1;
    if (fileLevel && ev.type === 'test:dequeue') {
      current = f; currentStart = Date.now(); seen.add(f);
      progress('running');
    } else if (fileLevel && ev.type === 'test:complete') {
      timings[f] = (timings[f] || 0) + (Date.now() - (current === f ? currentStart : Date.now()));
      if (current === f) current = null;
    }
  }
  writeJson(process.env.DIG_TEST_TIMINGS_OUT, { generatedAt: new Date().toISOString(), node: process.version, files: timings });
  current = null;
  progress('done');
};
