/**
 * #139 — Politique bêta : inventaire des drapeaux et listes restreintes (scripts/beta-flags-audit.js).
 *  - base ouverte en lecture seule (aucune écriture possible) ;
 *  - classement public / off / restreint, détection « lody seul », exceptions documentées, « à examiner » ;
 *  - code de sortie --strict ;
 *  - la règle permanente est inscrite dans CLAUDE.md.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const { execFileSync } = require('child_process');
const Database = require('better-sqlite3');
const { makeTmpDir } = require('./helpers/tmp-dir');
const audit = require('../scripts/beta-flags-audit');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-flags-139-');
const NOW = Date.parse('2026-12-18T12:00:00Z');

const FEATURES = {
  inventory: { ticket: 132 }, village: { ticket: 136 }, creatures: { ticket: 135 }, vip_pass: { ticket: 130 },
  newthing: { ticket: 999 }, souvenir_trades: { ticket: 93 },
};

function makeDb(file, { newthing = ['private', '[1]'] } = {}) {
  const c = new Database(file);
  c.exec(`
    CREATE TABLE preview_features (feature_key TEXT PRIMARY KEY, mode TEXT, private_ids TEXT DEFAULT '[]', pilot_ids TEXT DEFAULT '[]');
    CREATE TABLE admin_config (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE mission_live_settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE pickaxe_charge_settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE monthly_events (id TEXT PRIMARY KEY, status TEXT, audience TEXT, testers TEXT, ends_at TEXT);
    CREATE TABLE creature_settings (id INTEGER PRIMARY KEY, data TEXT);
    CREATE TABLE souvenir_settings (key TEXT PRIMARY KEY, value TEXT);
  `);
  const pf = c.prepare('INSERT INTO preview_features (feature_key, mode, private_ids, pilot_ids) VALUES (?,?,?,?)');
  pf.run('inventory', 'public', '[]', '[]');
  pf.run('village', 'pilot', '[1]', '[7]');
  pf.run('creatures', 'private', '[1]', '[]');
  pf.run('newthing', newthing[0], newthing[1], '[]');
  c.prepare('INSERT INTO admin_config VALUES (?,?)').run('pvp_mode', 'pilot');
  c.prepare('INSERT INTO admin_config VALUES (?,?)').run('pvp_pilots', '[1]');
  c.prepare('INSERT INTO admin_config VALUES (?,?)').run('companies_mode', 'on');
  c.prepare('INSERT INTO mission_live_settings VALUES (?,?)').run('mode', 'on');
  c.prepare('INSERT INTO mission_live_settings VALUES (?,?)').run('pilots', '[2]');
  c.prepare('INSERT INTO pickaxe_charge_settings VALUES (?,?)').run('config', JSON.stringify({ mode: 'testers', testers: [1, 2] }));
  const ev = c.prepare('INSERT INTO monthly_events VALUES (?,?,?,?,?)');
  ev.run('old_test', 'scheduled', 'test', '[{"id":2,"username":"t"}]', '2026-11-05T11:49:00Z');
  ev.run('live_test', 'scheduled', 'test', '[{"id":1,"username":"lody"}]', '2026-12-31T00:00:00Z');
  ev.run('draft_test', 'draft', 'test', '[]', '2026-12-31T00:00:00Z');
  ev.run('pub', 'scheduled', 'public', '[]', '2026-12-31T00:00:00Z');
  c.prepare('INSERT INTO creature_settings VALUES (1, ?)').run(JSON.stringify({ drop: { enabled: false } }));
  c.prepare('INSERT INTO souvenir_settings VALUES (?,?)').run('trades_enabled', '1');
  c.close();
}

test('inventaire : classement, lody seul, exceptions et lignes à examiner', () => {
  const file = path.join(dir, 'a.sqlite');
  makeDb(file);
  const conn = new Database(file, { readonly: true, fileMustExist: true });
  const rows = audit.inventory(conn, { features: FEATURES, nowMs: NOW });
  const by = Object.fromEntries(rows.map(r => [r.id, r]));
  conn.close();

  assert.strictEqual(by['preview:inventory'].state, 'public');
  assert.strictEqual(by['preview:vip_pass'].state, 'off', 'fonctionnalité déclarée sans ligne = off');
  assert.ok(by['preview:vip_pass'].exception, 'VIP = exception monétisation');

  // Pilote : liste privée + pilotes, pas « lody seul ».
  assert.deepStrictEqual(by['preview:village'].ids, [1, 7]);
  assert.strictEqual(by['preview:village'].lodyOnly, false);
  assert.strictEqual(by['preview:village'].review, true);

  // Créatures : lody seul mais exception documentée (incubation non arbitrée).
  assert.strictEqual(by['preview:creatures'].lodyOnly, true);
  assert.strictEqual(by['preview:creatures'].review, false);

  // Nouvelle fonctionnalité lody seul sans exception → à examiner.
  assert.strictEqual(by['preview:newthing'].lodyOnly, true);
  assert.strictEqual(by['preview:newthing'].review, true);

  assert.strictEqual(by.pvp.state, 'restreint');
  assert.strictEqual(by.pvp.lodyOnly, true);
  assert.strictEqual(by.companies.state, 'public');
  assert.strictEqual(by.missions_live.state, 'public', 'mode on : les pilotes résiduels ne restreignent rien');
  assert.deepStrictEqual(by.pickaxe_charges.ids, [1, 2]);
  assert.strictEqual(by.souvenir_trades.state, 'public');

  // Événements : seul l'événement de test en cours est listé.
  assert.ok(by['event:live_test'] && by['event:live_test'].lodyOnly);
  assert.ok(!by['event:old_test'] && !by['event:draft_test'] && !by['event:pub']);

  assert.strictEqual(by['creatures:drop'].state, 'off');
  assert.ok(by['creatures:drop'].exception);

  const text = audit.format(rows);
  assert.match(text, /lody seul/);
  assert.match(text, /à examiner/);
});

test('lecture seule : la base n\'est jamais modifiable par l\'audit', () => {
  const file = path.join(dir, 'b.sqlite');
  makeDb(file);
  const conn = new Database(file, { readonly: true, fileMustExist: true });
  audit.inventory(conn, { features: FEATURES, nowMs: NOW });
  assert.throws(() => conn.prepare("UPDATE preview_features SET mode = 'off'").run(), /readonly/i);
  conn.close();
});

test('script : --strict échoue seulement s\'il reste une restriction non documentée', () => {
  const bad = path.join(dir, 'c.sqlite');
  makeDb(bad);
  const run = (file, extra = []) => {
    try { return { code: 0, out: execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'beta-flags-audit.js'), '--db', file, ...extra], { encoding: 'utf8' }) }; }
    catch (e) { return { code: e.status, out: String(e.stdout) }; }
  };
  assert.strictEqual(run(bad).code, 0, 'sans --strict : simple inventaire');
  assert.strictEqual(run(bad, ['--strict']).code, 1);

  // Base « saine » : seules les restrictions documentées (creatures) subsistent.
  const ok = path.join(dir, 'd.sqlite');
  const c = new Database(ok);
  c.exec(`CREATE TABLE preview_features (feature_key TEXT PRIMARY KEY, mode TEXT, private_ids TEXT, pilot_ids TEXT);
          INSERT INTO preview_features VALUES ('creatures', 'private', '[1]', '[]'), ('inventory', 'public', '[]', '[]');`);
  c.close();
  const r = run(ok, ['--strict', '--json']);
  assert.strictEqual(r.code, 0, r.out);
  assert.ok(Array.isArray(JSON.parse(r.out)));
  assert.strictEqual(run(path.join(dir, 'absente.sqlite')).code, 2, 'base absente : erreur, jamais créée');
  assert.ok(!fs.existsSync(path.join(dir, 'absente.sqlite')));
});

test('CLAUDE.md porte la règle permanente de la politique bêta (#139)', () => {
  const md = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
  assert.match(md, /## Politique bêta.*#139/);
  assert.match(md, /sans seconde validation/);
  assert.match(md, /beta-flags-audit\.js/);
  for (const ex of ['PvP', 'VIP', 'monétisation', 'migrations destructives', 'lody']) assert.ok(md.includes(ex), ex);
  // Règle permanente du 21/12 : livré ACTIF, pas de GO redondant sur les barèmes raisonnables et réversibles.
  assert.match(md, /Livré ACTIF, sans GO redondant \(règle permanente du 21\/12\/2026\)/);
  assert.match(md, /barèmes raisonnables et réversibles/);
  for (const ex of ['éclosion des créatures', 'dépenses hors crédits']) assert.ok(md.includes(ex), ex);
  assert.ok(!md.includes('barèmes et économie non arbitrés'), 'ancienne exception « barèmes non arbitrés » retirée');
});
