#!/usr/bin/env node
'use strict';
/**
 * Base synthétique du test de charge (#140) : N joueurs fictifs avec partie, pièces et matériaux. Aucune donnée réelle.
 *   DB_FILE=/chemin/dev.sqlite node tools/load/seed.js --users 150 [--season-ends-in 90]
 * La base doit déjà avoir été ouverte une fois par le serveur (tables et réglages en place). Refuse dig.sqlite.
 */
require('../../server/testDbGuard').resolveTestDbPath(process.env);
const bcrypt = require('bcryptjs');
const db = require('../../server/db');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : Number(process.argv[i + 1]); };
const USERS = arg('users', 150), ENDS = arg('season-ends-in', 0);
const MATS = { pierre: 5000, gres: 3000, charbon: 3000, bois: 1000 };

db.initDb();
const g = db.getDb(), monuments = require('../../server/monuments');
const hash = bcrypt.hashSync('charge-140-motdepasse', 10);   // même coût que le jeu : la connexion pèse son vrai poids
g.transaction(() => {
  for (let i = 1; i <= USERS; i++) {
    const name = `charge_${i}`;
    if (db.getUserByUsername(name)) continue;
    const u = db.createUser(name, `${name}@example.invalid`, hash);
    const depth = 20 + (i * 37) % 900;
    db.upsertUserSave(u.id, JSON.stringify({ saveVersion: 3, lastSaveTime: Date.now(), walletV: 2, coins: 50_000, coinsCents: 5_000_000, coinSub: 0, gems: 20, relicFragments: 10, depth,
      pickaxeLevel: 5, damage: 12, upgrades: {}, collection: [], shopChestsBought: { simple: 0, rare: 0, antique: 0 }, stats: { totalBlocks: depth * 3 }, pad: 'x'.repeat(3200) }));
    for (const [item, qty] of Object.entries(MATS)) monuments.adjustStock('real', u.id, item, qty, { kind: 'exploration', ref: `charge-${i}-${item}` });
  }
  if (ENDS) g.prepare("UPDATE seasons SET end_at = ? WHERE status = 'active'").run(new Date(Date.now() + ENDS * 1000).toISOString().slice(0, 19).replace('T', ' '));
})();
console.log(JSON.stringify({ users: g.prepare("SELECT COUNT(*) c FROM users WHERE username LIKE 'charge_%'").get().c }));
g.close();
