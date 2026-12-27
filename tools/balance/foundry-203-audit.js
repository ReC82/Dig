#!/usr/bin/env node
/**
 * tools/balance/foundry-203-audit.js — combien de villages réels pourraient poser une Fonderie 2×2 (#203) ? LECTURE SEULE, aucun nom affiché.
 *   node tools/balance/foundry-203-audit.js --db <chemin.sqlite>
 */
'use strict';
const path = require('path');
const Database = require('better-sqlite3');
const G = require('../../public/js/villageGrid');
const { fits } = require('../../server/villageParcels');

const i = process.argv.indexOf('--db');
if (i < 0) { console.error('Usage : --db <chemin.sqlite>'); process.exit(2); }
const db = new Database(path.resolve(process.argv[i + 1]), { readonly: true, fileMustExist: true });
const s = db.prepare('SELECT * FROM village_settings WHERE id = 1').get(), st = { parcelSize: s.parcel_size, gridParcels: s.grid_parcels };
const kinds = new Map(db.prepare('SELECT id, kind FROM village_catalog').all().map(r => [r.id, r.kind]));
const out = { villages: 0, avecMaison: 0, avecForge: 0, forge: { place: 0, enDeplacant: 0, plein: 0 }, sansForge: { place2x2: 0, placeForge3x3: 0 } };
for (const { user_id: u } of db.prepare("SELECT user_id FROM village_plots WHERE scope = 'real'").all()) {
  const parcels = db.prepare("SELECT px, py, ordinal FROM village_parcels WHERE scope = 'real' AND user_id = ? ORDER BY ordinal").all(u);
  const buildings = db.prepare("SELECT id, type, x, y, w, h FROM village_buildings WHERE scope = 'real' AND user_id = ?").all(u).map(b => ({ ...b, kind: kinds.get(b.type) }));
  const state = { parcels, buildings }, free = (w, h) => !!G.firstFreeSpot(st, state, { w, h, kind: 'crafting' }, []);
  out.villages++;
  if (!buildings.some(b => b.kind === 'house')) continue;
  out.avecMaison++;
  if (buildings.some(b => b.kind === 'forge')) { out.avecForge++; out.forge[free(2, 2) ? 'place' : fits(st, state, [{ w: 2, h: 2 }]) ? 'enDeplacant' : 'plein']++; }
  else { if (fits(st, state, [{ w: 2, h: 2 }])) out.sansForge.place2x2++; if (fits(st, state, [{ w: 3, h: 3 }])) out.sansForge.placeForge3x3++; }
}
const sm = db.prepare("SELECT COUNT(*) lots, COUNT(DISTINCT user_id) joueurs, COALESCE(SUM(qty), 0) lingots, COALESCE(SUM(collected_ms IS NULL), 0) enCours FROM village_smelts WHERE scope = 'real'").get();
console.log(JSON.stringify({ ...out, fonte: sm }, null, 2));
