#!/usr/bin/env node
/**
 * tools/icons/generate-ui-icon.js — génération HORS LIGNE d'UN pictogramme d'interface du jeu (#167), une image par
 * commande, pour une cible `ui:<id>` du registre server/uiIcons.js.
 *
 * Autorisation : GO du propriétaire du 24/12/2026 (#167, rattrapage graphique progressif) + politique #154
 * (autorisation générale images du 21/12/2026) : API images dans les crédits disponibles, une image par appel, au plus
 * 2 essais par cible, coût journalisé. Même pipeline que l'atelier d'icônes du panel (server/iconStudio.js : prompt des
 * pictogrammes, contrôles tools/icons/process.js, contrôle IA du sujet, WebP 256), exécuté sur une base de TRAVAIL
 * (jamais la production), puis exporté dans art/ui-icons/ avec sa provenance. Au démarrage, le serveur range ces images
 * dans l'atelier et les applique UNE fois aux pictogrammes jamais choisis dans le panel
 * (iconStudio.importPreparedUiIcons) : un choix ou un retour à l'emoji fait dans le panel n'est jamais écrasé.
 *
 * Usage : DB_FILE=/chemin/absolu/base-de-travail.sqlite node tools/icons/generate-ui-icon.js <id> [--ack terme,…]
 * Aucun nouvel essai automatique : relancer à la main (au plus 2 essais par cible, politique #154).
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ART_DIR = path.join(__dirname, '..', '..', 'art', 'ui-icons');

async function main() {
  const args = process.argv.slice(2);
  const [id] = args;
  const ackIdx = args.indexOf('--ack');
  const acknowledge = ackIdx > 0 ? String(args[ackIdx + 1] || '').split(',').filter(Boolean) : [];
  if (!process.env.DB_FILE || !path.isAbsolute(process.env.DB_FILE) || /\/home\/ubuntu\/Dig\//.test(process.env.DB_FILE)) {
    console.error('DB_FILE absolu d\'une base de TRAVAIL obligatoire (jamais la production).'); process.exit(2);
  }
  const { UI_TARGETS } = require('../../server/uiIcons');
  const def = UI_TARGETS.find(u => u.id === id);
  if (!def || !def.deployable) { console.error('usage : generate-ui-icon.js <id d\'un pictogramme déployable de server/uiIcons.js> [--ack id,…]'); process.exit(2); }
  require('../../server/db').initDb();
  const studio = require('../../server/iconStudio');
  if (typeof studio.init === 'function') studio.init();
  const key = `ui:${id}`;
  try { studio.generate(key, { acknowledge }); } catch (err) {
    console.error(`[ui-icons] REFUS ${key} (aucune dépense) : ${err.message}`);
    if (err.details?.conflicts) console.error(JSON.stringify(err.details.conflicts));
    process.exit(3);
  }
  const job = await studio.waitJob();
  if (job.status !== 'done') { console.error(`[ui-icons] ÉCHEC ${key} : ${job.error}`); process.exit(1); }
  const sha = job.result.sha;
  studio.mark(key, sha, 'validated');
  const db = require('../../server/db').getDb();
  const row = db.prepare('SELECT bytes, meta FROM icon_studio_assets WHERE sha = ? AND target = ?').get(sha, key);
  const call = db.prepare('SELECT model, cost_usd, cost_basis, duration_ms, usage FROM icon_studio_calls WHERE target = ? AND ok = 1 ORDER BY id DESC LIMIT 1').get(key);
  fs.mkdirSync(ART_DIR, { recursive: true });
  const file = `${id}-${sha}.webp`;
  // Essai précédent de la même cible : gardé (historique), renommé « rejete- » pour ne pas être importé
  for (const f of fs.readdirSync(ART_DIR)) if (f.startsWith(`${id}-`) && f.endsWith('.webp') && f !== file) fs.renameSync(path.join(ART_DIR, f), path.join(ART_DIR, `rejete-${f}`));
  fs.writeFileSync(path.join(ART_DIR, file), row.bytes);
  const provFile = path.join(ART_DIR, 'provenance.json');
  let prov = {};
  try { prov = JSON.parse(fs.readFileSync(provFile, 'utf8')); } catch (_) { prov = {}; }
  prov.ticket = 167;
  prov.authorization = 'GO du propriétaire du 24/12/2026 (#167, rattrapage graphique) + politique #154 (autorisation générale images du 21/12/2026) : API images dans les crédits disponibles, une image par appel, au plus 2 essais par cible';
  prov.pipeline = 'server/iconStudio.js (prompt des pictogrammes d\'interface) sur base de travail, contrôles tools/icons/process.js, WebP 256';
  prov.assets = prov.assets || {};
  const previous = prov.assets[id];
  if (previous && previous.sha !== sha) (prov.rejected = prov.rejected || []).push({ ...previous, rejectedAt: new Date().toISOString() });
  prov.assets[id] = { target: key, sha, file, meta: JSON.parse(row.meta) };
  prov.calls = prov.calls || [];
  prov.calls.push({ target: key, sha, at: new Date().toISOString(), model: call.model, cost_usd: call.cost_usd, cost_basis: call.cost_basis, duration_ms: call.duration_ms, usage: call.usage ? JSON.parse(call.usage) : null });
  fs.writeFileSync(provFile, JSON.stringify(prov, null, 1) + '\n');
  console.log(`[ui-icons] OK ${key} → art/ui-icons/${file} — ${call.cost_usd} USD (${call.cost_basis}) — contrôle : ${JSON.stringify(job.result.check ?? null).slice(0, 200)}`);
}

main().catch(err => { console.error(err.message); process.exit(1); });
