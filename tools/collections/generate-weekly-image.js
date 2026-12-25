#!/usr/bin/env node
/**
 * tools/collections/generate-weekly-image.js — génération HORS LIGNE des illustrations des objets d'une
 * collection de la semaine préparée (#48, instruction du propriétaire du 25/12/2026 : « produire/intégrer
 * automatiquement les illustrations IA nécessaires pour les objets hebdomadaires dans les crédits disponibles »).
 *
 * Politique #154 : API image dans les crédits disponibles, UNE image par appel, au plus 2 essais par objet,
 * aucun nouvel essai automatique (ni après un 4xx ni après insufficient_quota : arrêt du lot), coût journalisé.
 * Même pipeline que l'atelier d'icônes du panel (server/iconStudio.js : prompt objet, référence « pierre »,
 * contrôle du sujet, contrôles tools/icons/process.js, WebP 256), exécuté sur une base de TRAVAIL (jamais la
 * production), puis exporté dans art/collections/weekly/<semaine>/ avec sa provenance. Le serveur range ces
 * images dans l'atelier et les publie avec la série (server/weeklyCollectionsAuto.js) ; sans image, l'emoji
 * s'affiche (jamais de semaine bloquée faute d'image).
 *
 * Usage : DB_FILE=/chemin/absolu/travail.sqlite node tools/collections/generate-weekly-image.js <pack.json> [objet…] [--max 7]
 *   sans objet : tous les objets du pack encore sans image préparée (dans l'ordre), au plus --max.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const WEEKLY = path.join(ROOT, 'server', 'content', 'weekly-collections');
const ART = path.join(ROOT, 'art', 'collections', 'weekly');
const MAX_TRIES = 2;

async function main() {
  const args = process.argv.slice(2);
  const maxIdx = args.indexOf('--max');
  const max = maxIdx >= 0 ? Number(args.splice(maxIdx, 2)[1]) : 7;
  const [packFile, ...only] = args;
  if (!process.env.DB_FILE || !path.isAbsolute(process.env.DB_FILE) || /\/home\/ubuntu\/Dig\//.test(process.env.DB_FILE)) {
    console.error('DB_FILE absolu d\'une base de TRAVAIL obligatoire (jamais la production).'); process.exit(2);
  }
  if (!/^\d{4}-w\d{2}-[a-z0-9-]+\.json$/.test(packFile || '')) { console.error('usage : generate-weekly-image.js <2027-w01-sujet.json> [objet…] [--max n]'); process.exit(2); }
  const pack = JSON.parse(fs.readFileSync(path.join(WEEKLY, packFile), 'utf8'));
  const sub = pack.week.toLowerCase();
  const dir = path.join(ART, sub);
  fs.mkdirSync(dir, { recursive: true });
  const provFile = path.join(dir, 'provenance.json');
  let prov = {};
  try { prov = JSON.parse(fs.readFileSync(provFile, 'utf8')); } catch (_) { prov = {}; }
  const todo = pack.items.filter(i => (only.length ? only.includes(i.id) : !prov.assets?.[i.id])).slice(0, max);
  if (!todo.length) { console.log(`[weekly-img] ${pack.week} : rien à générer.`); return; }

  const dbm = require('../../server/db');
  dbm.initDb();
  const studio = require('../../server/iconStudio');
  const catalog = require('../../server/collectionCatalog');
  const decisions = require('../../server/collectionDecisions');
  studio.init(); catalog.init(); require('../../server/blockAi').init();   // contrôle du sujet (journal block_ai_calls)
  // Objets du pack dans le BROUILLON de la base de travail (cible de l'atelier `item:<id>`)
  const draft = catalog.getDraft() ?? catalog.getPublished();
  if (!draft.series.some(s => s.id === pack.series.id)) catalog.upsertDraftSeries({ id: pack.series.id, names: pack.series.names, icon: pack.series.icon, seasonId: null, seasonWeek: pack.week, active: true });
  for (const it of decisions.packItems(pack)) if (!draft.items.some(i => i.id === it.id)) catalog.upsertDraftItem(it);

  for (const item of todo) {
    const key = `item:${item.id}`;
    const tries = (prov.calls ?? []).filter(c => c.target === key).length + (prov.failures ?? []).filter(c => c.target === key).length;
    if (tries >= MAX_TRIES) { console.warn(`[weekly-img] ${key} : ${tries} essais déjà faits (max ${MAX_TRIES}) — emoji conservé, file graphique.`); continue; }
    try { studio.generate(key, {}); } catch (err) {
      console.error(`[weekly-img] REFUS ${key} (aucune dépense) : ${err.message}`);
      continue;
    }
    const job = await studio.waitJob();
    if (job.status !== 'done') {
      console.error(`[weekly-img] ÉCHEC ${key} : ${job.error}`);
      prov.failures = [...(prov.failures ?? []), { target: key, at: new Date().toISOString(), error: String(job.error).slice(0, 200) }];
      fs.writeFileSync(provFile, JSON.stringify(prov, null, 1) + '\n');
      if (/insufficient_quota|billing|\b40[13]\b|\b429\b/i.test(String(job.error))) { console.error('[weekly-img] arrêt du lot (crédits ou erreur 4xx : aucun nouvel essai automatique).'); process.exit(4); }
      continue;
    }
    const sha = job.result.sha;
    studio.mark(key, sha, 'validated');
    const db = dbm.getDb();
    const row = db.prepare('SELECT bytes, meta FROM icon_studio_assets WHERE sha = ? AND target = ?').get(sha, key);
    const call = db.prepare('SELECT model, cost_usd, cost_basis, duration_ms, usage FROM icon_studio_calls WHERE target = ? AND ok = 1 ORDER BY id DESC LIMIT 1').get(key);
    const file = `${item.id}-${sha}.webp`;
    for (const f of fs.readdirSync(dir)) if (f.startsWith(`${item.id}-`) && f.endsWith('.webp') && f !== file) fs.renameSync(path.join(dir, f), path.join(dir, `rejete-${f}`));
    fs.writeFileSync(path.join(dir, file), row.bytes);
    prov.ticket = 48;
    prov.week = pack.week;
    prov.seriesId = pack.series.id;
    prov.authorization = 'Instruction du propriétaire du 25/12/2026 (#48, issuecomment-8067443497) + politique #154 : illustrations IA des objets hebdomadaires dans les crédits disponibles, une image par appel, au plus 2 essais par objet';
    prov.pipeline = 'server/iconStudio.js (_generateOne) sur base de travail, contrôles tools/icons/process.js, WebP 256 ; référence de style « pierre »';
    prov.assets = prov.assets || {};
    prov.assets[item.id] = { target: key, sha, file, meta: JSON.parse(row.meta) };
    prov.calls = prov.calls || [];
    prov.calls.push({ target: key, sha, at: new Date().toISOString(), model: call.model, cost_usd: call.cost_usd, cost_basis: call.cost_basis, duration_ms: call.duration_ms, usage: call.usage ? JSON.parse(call.usage) : null });
    fs.writeFileSync(provFile, JSON.stringify(prov, null, 1) + '\n');
    console.log(`[weekly-img] OK ${key} → art/collections/weekly/${sub}/${file} — ${call.cost_usd} USD — contrôle : ${JSON.stringify(job.result.check ?? null).slice(0, 140)}`);
  }
}

main().catch(err => { console.error(err.message); process.exit(1); });
