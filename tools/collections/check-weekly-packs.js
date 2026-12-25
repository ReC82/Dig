#!/usr/bin/env node
/**
 * tools/collections/check-weekly-packs.js — contrôle HORS LIGNE des collections de la semaine préparées (#48,
 * instruction du propriétaire du 25/12/2026 : horizon glissant d'au moins 4 semaines prêtes).
 *
 * Sur une base TEMPORAIRE (jamais la production, rien écrit ailleurs) :
 *   - chaque pack de server/content/weekly-collections passe les contrôles de publication automatique
 *     (weeklyCollectionsAuto.checkPack : 7 objets, 7 jours, 4 langues, sources https, gabarit de raretés…) ;
 *   - contrôles éditoriaux en plus : longueurs (aucune troncature silencieuse), un thème de saison
 *     (server/content/seasons, preferredWeek) par semaine à venir au nom unique, aucune source, aucun objet
 *     ni aucun nom de série répété entre semaines, aucun jour déjà pris par un souvenir mensuel avec la même source ;
 *   - horizon : semaines SUIVANTES couvertes par un pack conforme.
 *
 * Usage : node tools/collections/check-weekly-packs.js [--now 2027-01-18T12:00:00Z] [--json] [--horizon]
 *   code 0 = tout conforme ; 1 = pack(s) non conforme(s) ; 3 (--horizon) = horizon sous le seuil de relance.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const now = opt('--now') ? new Date(opt('--now')) : new Date();
if (Number.isNaN(now.getTime())) { console.error('--now : date invalide'); process.exit(2); }

const ROOT = path.join(__dirname, '..', '..');
const WEEKLY = path.join(ROOT, 'server', 'content', 'weekly-collections');
const SEASONS = path.join(ROOT, 'server', 'content', 'seasons');
const EVENTS = path.join(ROOT, 'server', 'content', 'events');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dig-weekly-check-'));
process.env.DB_FILE = path.join(tmp, 'check.sqlite');
process.env.DIG_WEEKLY_PACKS_DIR = WEEKLY;
process.env.DIG_PREPARED_WEEKLY_IMAGES = '0';
const log = console.log, warn = console.warn;
let out = { problems: {}, horizon: null };
let code = 0;
try {
  console.log = () => {}; console.warn = () => {};
  const db = require('../../server/db');
  db.initDb();
  require('../../server/iconStudio').init();
  require('../../server/collectionCatalog').init();
  require('../../server/seasonThemes').init();
  const auto = require('../../server/weeklyCollectionsAuto');
  const themes = require('../../server/seasonThemes');
  console.log = log; console.warn = warn;

  const packs = auto.listPacks(WEEKLY);
  const monday = d => require('../../server/collectionCatalog').weekMonday(d);
  const thisMonday = monday(auto.weekKeyOf(now));
  const seasonPacks = fs.readdirSync(SEASONS).filter(f => f.endsWith('.json')).map(f => ({ f, p: JSON.parse(fs.readFileSync(path.join(SEASONS, f), 'utf8')) }));
  const monthly = fs.existsSync(EVENTS) ? fs.readdirSync(EVENTS).filter(f => f.endsWith('.json'))
    .flatMap(f => { try { return JSON.parse(fs.readFileSync(path.join(EVENTS, f), 'utf8')).items ?? []; } catch { return []; } }) : [];
  const urls = new Map(), names = new Map();
  for (const { file, pack } of packs) {
    if (!pack) continue;
    for (const i of pack.items ?? []) { const u = String(i.sourceUrl ?? ''); urls.set(u, [...(urls.get(u) ?? []), `${file}:${i.id}`]); }
    const n = themes.nameKey(pack.series?.names?.fr); names.set(n, [...(names.get(n) ?? []), file]);
  }
  const themeKeys = new Map();
  for (const { f, p } of seasonPacks) { const k = themes.nameKey(p.names?.fr); themeKeys.set(k, [...(themeKeys.get(k) ?? []), f]); }
  for (const { file, pack, error } of packs) {
    const m = monday(pack?.week);
    if (m && m.getTime() + 7 * 864e5 <= thisMonday.getTime() && !args.includes('--all')) continue;   // semaines passées : historique
    const p = pack ? auto.checkPack(pack, { file, others: packs }) : [error];
    if (pack) {
      for (const i of pack.items ?? []) {
        for (const l of ['fr', 'en', 'nl', 'es']) {
          if ((i.names?.[l] ?? '').length > 60) p.push(`objet « ${i.id} » : nom ${l.toUpperCase()} > 60 caractères`);
          if ((i.stories?.[l] ?? '').length > 1200) p.push(`objet « ${i.id} » : histoire ${l.toUpperCase()} > 1200 caractères`);
          if ((i.context?.[l] ?? '').length > 500) p.push(`objet « ${i.id} » : contexte ${l.toUpperCase()} > 500 caractères`);
        }
        if ((i.sourceTitle ?? '').length > 120) p.push(`objet « ${i.id} » : titre de source > 120 caractères`);
        const dup = urls.get(String(i.sourceUrl ?? '')) ?? [];
        if (dup.length > 1) p.push(`objet « ${i.id} » : même source que ${dup.filter(x => x !== `${file}:${i.id}`).join(', ')}`);
        const md = String(i.refDate ?? '').slice(5);
        const twin = monthly.find(e => String(e.refDate ?? '').slice(-5) === md && e.sourceUrl && e.sourceUrl === i.sourceUrl);
        if (twin) p.push(`objet « ${i.id} » : même source que le souvenir mensuel ${twin.id}`);
      }
      const n = themes.nameKey(pack.series?.names?.fr);
      if ((names.get(n) ?? []).length > 1) p.push(`nom de série répété : ${names.get(n).join(', ')}`);
      const sp = seasonPacks.filter(s => s.p.preferredWeek === pack.week);
      if (m && m > thisMonday) {
        if (sp.length !== 1) p.push(`${sp.length} thème(s) de saison pour ${pack.week} (server/content/seasons, preferredWeek) : 1 attendu`);
        for (const s of sp) {
          const k = themes.nameKey(s.p.names?.fr);
          if ((themeKeys.get(k) ?? []).length > 1) p.push(`thème « ${s.p.names?.fr} » : nom déjà utilisé (${themeKeys.get(k).join(', ')})`);
          for (const l of ['fr', 'en', 'nl', 'es']) {
            if (!(s.p.names?.[l] ?? '').trim() || s.p.names[l].length > 40) p.push(`thème ${s.f} : nom ${l.toUpperCase()} manquant ou > 40 caractères`);
            if (!(s.p.taglines?.[l] ?? '').trim() || s.p.taglines[l].length > 160) p.push(`thème ${s.f} : accroche ${l.toUpperCase()} manquante ou > 160 caractères`);
          }
        }
      }
    }
    if (p.length) { out.problems[file] = [...new Set(p)]; code = 1; }
  }
  const h = auto.horizon(now, { dir: WEEKLY });
  out.horizon = { now: now.toISOString(), ready: h.ready, target: h.target, refill: h.refill, ok: h.ok, refillNeeded: h.refillNeeded,
    weeks: h.weeks.map(w => ({ week: w.week, monday: w.monday, state: w.state, file: w.file })), missing: h.missing };
  if (args.includes('--horizon') && h.refillNeeded && code === 0) code = 3;
} finally {
  console.log = log; console.warn = warn;
  try { require('../../server/db').getDb().close(); } catch (_) { /* déjà fermée */ }
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (args.includes('--json')) log(JSON.stringify(out, null, 1));
else {
  for (const [f, p] of Object.entries(out.problems)) { log(`⛔ ${f}`); for (const x of p) log(`   - ${x}`); }
  if (!Object.keys(out.problems).length) log('✅ Packs à venir conformes.');
  const h = out.horizon;
  log(`Horizon au ${h.now.slice(0, 10)} : ${h.ready} semaine(s) suivante(s) prête(s) (objectif ${h.target}, relance sous ${h.refill}).`);
  for (const w of h.weeks.slice(0, 10)) log(`   ${w.week} (lundi ${w.monday}) : ${w.state}${w.file ? ` — ${w.file}` : ''}`);
}
process.exit(code);
