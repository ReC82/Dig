/** #248 — vraies expéditions et vraies récoltes, jouées par leurs moteurs : un point chacune, une seule fois ; rien pour un Digling de recette. */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-brotherhoods-actions-248-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';
const db = require('../server/db'), previews = require('../server/previews'), monuments = require('../server/monuments'), creatures = require('../server/creatures'), explore = require('../server/creatureExplore'), village = require('../server/village'), crops = require('../server/crops'), B = require('../server/brotherhoods');
const rid = () => crypto.randomBytes(8).toString('hex'), c = () => db.getDb(), GO = { mode: 'public', go: 'GO', note: 'test #248' };
const user = name => Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
const done = u => B.stateFor(u).today.done;
let clock = Date.parse('2027-02-01T10:00:00Z'); const realNow = Date.now;

test.before(() => {
  Date.now = () => clock;
  db.initDb(); require('../server/blockCatalog').init(); previews.init(); monuments.init(); require('../server/companies').init(); village.init(); crops.init(); creatures.init(); explore.init(); B.init();
  creatures.applyOwnerDecisions(creatures.OWNER_DECISIONS.filter(d => d.kind === 'diets170'));
  for (const k of ['inventory', 'village', 'crops', 'brotherhoods']) previews.updateSettings(k, GO);
  explore.updateSettings({ test: { enabled: true }, normal: { enabled: true, durationMinutes: 30, staminaCost: 10, staminaRegenPerHour: 20 }, zones: [{ ...explore.DEFAULT_ZONES[0], rewards: [{ item: 'bois', min: 4, max: 8 }] }], go: 'GO', note: 'test #248' });
});
test.after(() => { Date.now = realNow; });

test('expédition : point au butin récupéré, pas au départ ; renvoi et Digling de recette sans effet', () => {
  for (const isTest of [false, true]) {
    const u = user(isTest ? 'recette' : 'vrai'), cu = crypto.randomUUID();
    c().prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, test)
      VALUES (?, 'real', 0, ?, 'parrains', ?, 1, ?, ?, 'm', 'epique', 'normal', '{}', '{"active":[],"passive":[]}', 100, 100, ?)`).run(cu, crypto.randomUUID(), isTest ? 'opalisse' : 'mousselin', u, u, isTest ? 1 : 0);
    B.solo(u); explore.depart(u, { creatureUuid: cu, zoneId: 'lisiere', requestId: rid() }); assert.deepStrictEqual(done(u), []); clock += 3 * 3_600_000;
    const req = { creatureUuid: cu, requestId: rid() }; explore.claim(u, req); explore.claim(u, req); assert.deepStrictEqual(done(u), isTest ? [] : ['trip']);
  }
});

test('culture : point à la récolte, pas à la plantation ni au déterrage', () => {
  const u = user('fermier'); db.upsertUserSave(u, JSON.stringify({ coins: 1, coinsCents: 100, coinSub: 0, walletV: 2, gems: 0, stats: {} }));
  c().prepare("INSERT INTO village_plots (scope, user_id, rev) VALUES ('real', ?, 1)").run(u); [[3, 3], [3, 4]].forEach(([x, y], i) => c().prepare("INSERT INTO village_parcels (scope, user_id, px, py, ordinal) VALUES ('real', ?, ?, ?, ?)").run(u, x, y, i));
  c().prepare("INSERT INTO village_buildings (scope, user_id, type, x, y, w, h) VALUES ('real', ?, 'maison', 12, 12, 4, 4)").run(u); monuments.adjustStock('real', u, 'graine_ble', 5, { kind: 'admin', ref: 'seed' });
  B.solo(u); const rev = () => village.playerView(u).rev, plant = () => { crops.plant(u, { requestId: rid(), expectRev: rev(), px: 3, py: 4, plant: 'ble' }); return c().prepare('SELECT id FROM village_crops WHERE user_id = ? ORDER BY id DESC').get(u).id; };
  const first = plant(); crops.uproot(u, { requestId: rid(), expectRev: rev(), cropId: first }); const id = plant(); c().prepare('UPDATE village_crops SET grown_ms = duration_ms, water_given = water_needed WHERE id = ?').run(id); assert.deepStrictEqual(done(u), []);
  const req = { requestId: rid(), expectRev: rev(), cropId: id }; crops.harvest(u, req); crops.harvest(u, req); assert.deepStrictEqual(done(u), ['harvest']); assert.strictEqual(B.stateFor(u).play.points, 1);
});
