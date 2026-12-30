/**
 * #158 — Décision du propriétaire du 24/12/2026 (après l'éclosion #157 validée) : ouverture UNE fois de l'exploration de
 * RECETTE (test.enabled), jamais rejouée, jamais appliquée après un réglage du panel ; barème de recette, zones et butin
 * isolé inchangés ; exploration publique toujours fermée.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const dir = makeTmpDir('dig-explore-dec-158-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db        = require('../server/db');
const monuments = require('../server/monuments');
const creatures = require('../server/creatures');
const explore   = require('../server/creatureExplore');

const ID = 'issue158-explore-test-open-2026-12-24';
const T158 = () => explore.OWNER_DECISIONS.filter(d => d.kind === 'openTest');   // #168 : la décision « givre » est testée à part
const decision = () => db.getDb().prepare('SELECT * FROM admin_config_decisions WHERE id = ?').get(ID);

test.before(() => { db.initDb(); monuments.init(); creatures.init(); explore.init(); });

test('décision #158 : recette ouverte une fois, barème inchangé, OFF du panel jamais annulé', () => {
  assert.strictEqual(explore.settings().test.enabled, false, 'fermée avant la décision');
  const r = explore.applyOwnerDecisions(T158());
  assert.deepStrictEqual(r.map(x => x.id), [ID]);
  const s = explore.settings();
  assert.deepStrictEqual([s.test.enabled, s.test.durationMinutes, s.test.staminaCost, s.test.staminaRegenPerHour], [true, 30, 30, 60]);
  assert.deepStrictEqual([s.normal.enabled, s.normal.durationMinutes, s.normal.staminaCost], [false, 120, 40], 'barème public intact (fermé : décision openTest seule)');
  assert.deepStrictEqual(s.zones.map(z => z.id), ['lisiere']);
  assert.ok(s.updatedBy.startsWith('décision '), s.updatedBy);
  assert.strictEqual(decision().outcome, 'applied');
  assert.match(decision().new_value, /false → true/);
  // Rejouée : rien
  assert.deepStrictEqual(explore.applyOwnerDecisions(T158()), []);
  // OFF du panel puis décision supprimée de la table (simulation) : jamais réouverte car le panel a touché aux réglages
  explore.updateSettings({ test: { enabled: false } }, { actor: 'admin' });
  db.getDb().prepare('DELETE FROM admin_config_decisions WHERE id = ?').run(ID);
  const again = explore.applyOwnerDecisions(T158());
  assert.match(JSON.stringify(again[0].done), /réglé dans le panel/);
  assert.strictEqual(explore.settings().test.enabled, false, 'OFF du panel respecté');
});

test('décisions #158 : recette, givre #168, sans mine, ouverture publique 2 h (GO du 25/12), butins naturels, 30 min (#205), puis croc et corne (#228), graines par lieu (#253), graine garantie (#227), nouvelles graines (#240) — dans cet ordre', () => {
  assert.deepStrictEqual(explore.OWNER_DECISIONS.map(d => [d.id, d.kind]), [[ID, 'openTest'], ['issue168-givre-expeditions-2026-12-25', 'openGivre'],
    ['issue158-no-mining-loot-2026-12-25', 'noMiningLoot'], ['issue158-public-open-2026-12-25', 'openPublic'], ['issue170-forage-test-open-2026-12-26', 'openForage'],
    ['issue205-harvest-30min-2026-12-27', 'harvest205'], ['issue228-fang-horn-loot-2026-12-29', 'loot228'],
    ['issue253-seed-by-place-2026-12-30', 'seeds253'], ['issue227-seed-guarantee-2026-12-30', 'seedSure227'], ['issue240-new-seeds-2026-12-30', 'seeds240']]);
  assert.match(explore.OWNER_DECISIONS[3].note, /8075943383/);
  assert.match(explore.OWNER_DECISIONS[0].note, /8035052225/);
  assert.match(explore.OWNER_DECISIONS[0].note, /publique non ouverte/);
});
