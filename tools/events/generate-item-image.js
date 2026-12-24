#!/usr/bin/env node
/**
 * tools/events/generate-item-image.js — génération HORS LIGNE d'UNE illustration d'objet souvenir d'un événement
 * mensuel préparé (#165), une image par commande.
 *
 * Autorisation : demande du propriétaire (#165) + politique #154 (autorisation générale images du 21/12/2026) : API
 * images dans les crédits disponibles, une image par appel, au plus 2 essais par objet, coût journalisé. Même pipeline
 * que l'atelier d'icônes du panel (server/iconStudio.js : prompt objet, référence « pierre », contrôles
 * tools/icons/process.js, WebP 256), exécuté sur une base de TRAVAIL (jamais la production), puis exporté dans
 * art/events/<événement>/ avec sa provenance. Au démarrage, le serveur range ces images dans la FICHE (brouillon) des
 * objets encore sans image (monthlyEvents.importPreparedImages) : les joueurs ne les voient qu'à la publication.
 *
 * Usage : DB_FILE=/chemin/absolu/base-de-travail.sqlite node tools/events/generate-item-image.js <événement> <objet> [--ack terme,…]
 *   (la base de travail doit avoir été initialisée par un démarrage du serveur de ce worktree).
 * Aucun nouvel essai automatique : relancer à la main (au plus 2 essais par objet, politique #154).
 */
'use strict';

const fs = require('fs');
const path = require('path');

async function main() {
  const args = process.argv.slice(2);
  const [eventId, itemId] = args;
  const ackIdx = args.indexOf('--ack');
  const acknowledge = ackIdx > 0 ? String(args[ackIdx + 1] || '').split(',').filter(Boolean) : [];
  if (!process.env.DB_FILE || !path.isAbsolute(process.env.DB_FILE) || /\/home\/ubuntu\/Dig\//.test(process.env.DB_FILE)) {
    console.error('DB_FILE absolu d\'une base de TRAVAIL obligatoire (jamais la production).'); process.exit(2);
  }
  if (!/^[a-z][a-z0-9_]{2,39}$/.test(eventId || '') || !/^[a-z][a-z0-9_]{2,39}$/.test(itemId || '')) {
    console.error('usage : generate-item-image.js <événement> <objet> [--ack id,…]'); process.exit(2);
  }
  require('../../server/db').initDb();
  const studio = require('../../server/iconStudio');
  require('../../server/monthlyEvents').init();
  const key = `event:${eventId}/${itemId}`;
  try { studio.generate(key, { acknowledge }); } catch (err) {
    console.error(`[events] REFUS ${key} (aucune dépense) : ${err.message}`);
    if (err.details?.conflicts) console.error(JSON.stringify(err.details.conflicts));
    else if (err.conflicts) console.error(JSON.stringify(err.conflicts));
    process.exit(3);
  }
  const job = await studio.waitJob();
  if (job.status !== 'done') { console.error(`[events] ÉCHEC ${key} : ${job.error}`); process.exit(1); }
  const sha = job.result.sha;
  studio.mark(key, sha, 'validated');
  const db = require('../../server/db').getDb();
  const row = db.prepare('SELECT bytes, meta FROM icon_studio_assets WHERE sha = ? AND target = ?').get(sha, key);
  const call = db.prepare('SELECT model, cost_usd, cost_basis, duration_ms, usage FROM icon_studio_calls WHERE target = ? AND ok = 1 ORDER BY id DESC LIMIT 1').get(key);
  const dir = path.join(__dirname, '..', '..', 'art', 'events', eventId);
  fs.mkdirSync(dir, { recursive: true });
  const file = `${itemId}-${sha}.webp`;
  for (const f of fs.readdirSync(dir)) if (f.startsWith(`${itemId}-`) && f.endsWith('.webp') && f !== file) fs.renameSync(path.join(dir, f), path.join(dir, `rejete-${f}`));
  fs.writeFileSync(path.join(dir, file), row.bytes);
  const provFile = path.join(dir, 'provenance.json');
  let prov = {};
  try { prov = JSON.parse(fs.readFileSync(provFile, 'utf8')); } catch (_) { prov = {}; }
  prov.ticket = Number(process.env.EVENT_TICKET || 165);
  prov.eventId = eventId;
  prov.authorization = `Demande du propriétaire (#${prov.ticket}) + politique #154 (autorisation générale images du 21/12/2026) : API images dans les crédits disponibles, une image par appel, au plus 2 essais par objet`;
  prov.pipeline = 'server/iconStudio.js (_generateOne) sur base de travail, contrôles tools/icons/process.js, WebP 256 ; référence de style « pierre »';
  prov.assets = prov.assets || {};
  prov.assets[itemId] = { target: key, sha, file, meta: JSON.parse(row.meta) };
  prov.calls = prov.calls || [];
  prov.calls.push({ target: key, sha, at: new Date().toISOString(), model: call.model, cost_usd: call.cost_usd, cost_basis: call.cost_basis, duration_ms: call.duration_ms, usage: call.usage ? JSON.parse(call.usage) : null });
  fs.writeFileSync(provFile, JSON.stringify(prov, null, 1) + '\n');
  console.log(`[events] OK ${key} → art/events/${eventId}/${file} — ${call.cost_usd} USD (${call.cost_basis}) — contrôle : ${JSON.stringify(job.result.check ?? null).slice(0, 160)}`);
}

main().catch(err => { console.error(err.message); process.exit(1); });
