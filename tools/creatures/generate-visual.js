#!/usr/bin/env node
/**
 * tools/creatures/generate-visual.js — génération HORS LIGNE d'UN visuel de créature ou d'œuf (#157), une image par commande.
 *
 * Autorisation : GO du propriétaire du 21/12/2026 (#157) et politique #154 (API IA autorisée dans les crédits disponibles,
 * une image par appel, créature puis œuf cohérent, coût journalisé). Même pipeline que l'atelier d'icônes du panel
 * (server/iconStudio.js : prompt objet v1.1, référence « pierre » pour la créature, créature validée comme référence de
 * l'œuf, contrôles tools/icons/process.js, WebP 256) — exécuté sur une base de TRAVAIL (jamais la production), puis
 * exporté dans art/creatures/<espèce>/ avec sa provenance. Le serveur importe ensuite ces fichiers (décision #157).
 *
 * Usage : DB_FILE=/chemin/absolu/base-de-travail.sqlite node tools/creatures/generate-visual.js <espèce> <creature|egg>
 *   (la base de travail doit avoir été initialisée par un démarrage du serveur de ce worktree).
 * Aucun nouvel essai automatique : relancer à la main (au plus 2 essais par visuel, politique #154).
 */
'use strict';

const fs = require('fs');
const path = require('path');

async function main() {
  const [id, which] = process.argv.slice(2);
  if (!process.env.DB_FILE || !path.isAbsolute(process.env.DB_FILE) || /\/home\/ubuntu\/Dig\//.test(process.env.DB_FILE)) {
    console.error('DB_FILE absolu d\'une base de TRAVAIL obligatoire (jamais la production).'); process.exit(2);
  }
  if (!/^[a-z][a-z0-9_]{1,31}$/.test(id || '') || !['creature', 'egg'].includes(which)) {
    console.error('usage : generate-visual.js <espèce> <creature|egg>'); process.exit(2);
  }
  require('../../server/db').initDb();
  const studio = require('../../server/iconStudio');
  const creatures = require('../../server/creatures');
  creatures.init();
  // #243 : le nom est validé AVANT toute image payée (docs/DIGLING-NAMES.md)
  const names = require('../../server/diglingNames'), sp = creatures.species().find(s => s.id === id);
  const seed = creatures.DEFAULT_SPECIES.find(s => s.id === id), rv = sp && creatures.nameReview(id, sp.names);
  if (rv && !names.LEGACY_IDS.has(id) && (rv.exact.length || rv.form.length || (rv.close.length && !seed?.nameException))) {
    console.error(`Nom à revoir avant de générer un visuel :\n  ${rv.messages.join('\n  ')}`); process.exit(2);
  }
  const key = which === 'egg' ? `creature:${id}/oeuf` : `creature:${id}`;
  studio.generate(key);
  const job = await studio.waitJob();
  if (job.status !== 'done') { console.error(`[creatures] ÉCHEC ${key} : ${job.error}`); process.exit(1); }
  const sha = job.result.sha;
  studio.mark(key, sha, 'validated');
  const db = require('../../server/db').getDb();
  const row = db.prepare('SELECT bytes, meta FROM icon_studio_assets WHERE sha = ? AND target = ?').get(sha, key);
  const call = db.prepare('SELECT model, cost_usd, cost_basis, duration_ms, usage FROM icon_studio_calls WHERE target = ? AND ok = 1 ORDER BY id DESC LIMIT 1').get(key);
  const dir = path.join(__dirname, '..', '..', 'art', 'creatures', id);
  fs.mkdirSync(dir, { recursive: true });
  const file = `${which === 'egg' ? 'oeuf' : 'creature'}-${sha}.webp`;
  fs.writeFileSync(path.join(dir, file), row.bytes);
  const provFile = path.join(dir, 'provenance.json');
  let prov = {};
  try { prov = JSON.parse(fs.readFileSync(provFile, 'utf8')); } catch (_) { prov = {}; }
  // Ticket demandeur (#163 : CREATURE_TICKET=163) ; défaut historique #157
  const ticket = Number(process.env.CREATURE_TICKET || 157);
  prov.ticket = ticket;
  prov.authorization = ticket === 157
    ? 'GO du propriétaire du 21/12/2026 (#157) + politique #154 : API images dans les crédits disponibles, une image par appel, créature puis œuf'
    : `Demande du propriétaire (#${ticket}) + politique #154 (autorisation générale images du 21/12/2026) : API images dans les crédits disponibles, une image par appel, créature puis œuf`;
  prov.pipeline = 'server/iconStudio.js (_generateOne) sur base de travail, contrôles tools/icons/process.js, WebP 256 ; œuf avec la créature validée comme référence';
  prov.assets = prov.assets || {};
  prov.assets[which] = { target: key, sha, file, meta: JSON.parse(row.meta) };
  prov.calls = (prov.calls || []).filter(c => c.target !== key);
  prov.calls.push({ target: key, model: call.model, cost_usd: call.cost_usd, cost_basis: call.cost_basis, duration_ms: call.duration_ms, usage: call.usage ? JSON.parse(call.usage) : null });
  fs.writeFileSync(provFile, JSON.stringify(prov, null, 1) + '\n');
  console.log(`[creatures] OK ${key} → art/creatures/${id}/${file} — ${call.cost_usd} USD (${call.cost_basis})`);
}

main().catch(err => { console.error(err.message); process.exit(1); });
