/**
 * #81 — décision du propriétaire du 05/12/2026 (issuecomment-7445082106) : AUCUN plafond de cumul des
 * bonus de souvenirs DISTINCTS, y compris entre mois et saisons.
 *
 * Cas chiffrés demandés :
 *   - +0,5 dégât pierre (novembre) + 0,2 dégât pierre (décembre) = +0,7 contre la pierre ; rien sur la terre ;
 *   - même type ×3 : +0 de plus une fois le premier effet acquis (doubles #93) ;
 *   - deux mois + un troisième (événement terminé puis archivé) : tout reste acquis, sans plafond ;
 *   - pièces 2 % puis 5 % ; pioche économe 3 % puis 4 % (contrôle serveur compris) ;
 *   - F5 / multisession : résultat identique, fonction pure de l'inventaire ;
 *   - validation serveur : budget de dégâts anti-bot à la somme RÉELLE (un gain légitime n'est pas de la
 *     triche, un joueur sans souvenir garde la borne de base) ;
 *   - précision : 61 et 100 effets de +0,01 s'additionnent exactement (centièmes entiers, jamais d'écrêtage).
 * Les trophées hebdomadaires #100 n'existent pas encore : ils devront passer par le même moteur.
 * Lancer : npm test
 */

'use strict';

const test   = require('node:test');
const { makeTmpDir } = require('./helpers/tmp-dir'); // #128 : supprimé à la sortie
const assert = require('node:assert');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const ROOT = path.join(__dirname, '..');
const dir = makeTmpDir('dig-se-uncapped-81-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const ev           = require('../server/monthlyEvents');
const drafts       = require('../server/microBonusDrafts');
const se           = require('../server/souvenirEffects');
const pk           = require('../server/pickaxeCharges');
const antibot      = require('../server/antibot');
const MicroBonus   = require('../public/js/microBonus');

const conn = () => db.getDb();
const S = MicroBonus.SAFETY_BOUNDS;
const PIERRE = { id: 'pierre', category: 'pierre' };
const TERRE = { id: 'argile', category: 'terre' };
const NOW = Date.parse('2026-12-08T12:00:00Z');   // mardi

/** Événement public minimal + objets dont l'effet est fixé à la main (le barème réel est testé ailleurs). */
function event(id, items, status = 'active') {
  conn().prepare(`INSERT INTO monthly_events (id, status, audience, names, taglines, starts_at, ends_at)
    VALUES (?, ?, 'public', '{"fr":"x"}', '{}', '2026-11-01T00:00:00Z', '2026-11-30T23:00:00Z')`).run(id, status);
  const insI = conn().prepare(`INSERT INTO monthly_event_items (event_id, id, sort, icon, names, descs, rarity, chance_pct)
    VALUES (?, ?, ?, '🪨', '{"fr":"x"}', '{"fr":"x"}', 'rare', 0.1)`);
  const insE = conn().prepare('INSERT INTO souvenir_effects (event_id, item_id, rarity, effect, version) VALUES (?, ?, ?, ?, ?)');
  items.forEach(([itemId, effect], i) => {
    insI.run(id, itemId, i);
    insE.run(id, itemId, 'rare', JSON.stringify(MicroBonus.normalize(effect)), 'test');
  });
}
const own = (uid, eventId, itemId) => conn().prepare('INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?, ?, ?, ?)')
  .run(uid, eventId, itemId, '2026-11-10T10:00:00Z');
const user = name => conn().prepare("INSERT INTO users (username, password_hash) VALUES (?, 'x')").run(name).lastInsertRowid;
const dmg = (uid, block) => MicroBonus.clickDamage(1, se.forPlayer(uid).bonuses, { block, nowMs: NOW, cap: S.damage });
const coins = (uid, block) => MicroBonus.coinsPct(se.forPlayer(uid).bonuses, { block, nowMs: NOW, cap: S.coinsPct });

test.before(() => {
  db.initDb();
  blockCatalog.init();
  badges.init();
  ev.init();
  drafts.init();
  pk.init();
  se.init();
  se.setMode('on', { actor: 'test' });
  const pierre = v => ({ kind: 'damage_flat', value: v, target: { type: 'category', id: 'pierre' } });
  const c = v => ({ kind: 'coins_pct', value: v });
  const save = v => ({ kind: 'charge_save_pct', value: v });
  event('nov_t81', [['n_pierre', pierre(0.5)], ['n_c2', c(2)], ['n_s3', save(3)]]);
  event('dec_t81', [['d_pierre', pierre(0.2)], ['d_c3', c(3)], ['d_s1', save(1)]]);
  event('jan_t81', [['j_all', { kind: 'damage_flat', value: 0.05 }]], 'ended');
});

test.after(() => {
  db.getDb().close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('dégâts : +0,5 pierre (novembre) + 0,2 pierre (décembre) = +0,7 contre la pierre, rien sur la terre', () => {
  const u = user('u_stone');
  own(u, 'nov_t81', 'n_pierre');
  assert.strictEqual(dmg(u, PIERRE), 1.5);
  own(u, 'dec_t81', 'd_pierre');
  assert.strictEqual(dmg(u, PIERRE), 1.7);
  assert.strictEqual(dmg(u, TERRE), 1);
  // anti-bot : la borne du clic suit la somme RÉELLE (tous blocs confondus, borne haute)
  assert.strictEqual(antibot.maxClickDamageFor(u), 25.7);
  assert.strictEqual(antibot.maxClickDamageFor(user('u_none')), antibot.MAX_CLICK_DAMAGE);
});

test('doubles : même type ×3 → +0 de plus ; F5 / multisession : même résultat', () => {
  const u = user('u_dup');
  own(u, 'nov_t81', 'n_pierre');
  const ins = conn().prepare(`INSERT INTO souvenir_copies (event_id, item_id, user_id, origin, origin_key, first_owner_id, created_at, owner_since)
    VALUES ('nov_t81', 'n_pierre', ?, 'duplicate', ?, ?, '2026-11-11T10:00:00Z', '2026-11-11T10:00:00Z')`);
  for (let k = 0; k < 2; k++) ins.run(u, `u81-${u}-${k}`, u);
  assert.strictEqual(dmg(u, PIERRE), 1.5, '×3 = ×1');
  assert.strictEqual(se.forPlayer(u).bonuses.length, 1);
  assert.deepStrictEqual(se.forPlayer(u), se.forPlayer(u), 'deux sessions / F5 : identique');
  assert.strictEqual(se.playerTotals(u).damage, 0.5);
});

test('pièces 2 % puis 5 % ; pioche économe 3 % puis 4 % ; mois terminé puis archivé toujours acquis', () => {
  const u = user('u_mix');
  own(u, 'nov_t81', 'n_c2');
  assert.strictEqual(coins(u, TERRE), 2);
  own(u, 'dec_t81', 'd_c3');
  assert.strictEqual(coins(u, TERRE), 5, 'plus d\'écrêtage à 2 %');
  own(u, 'nov_t81', 'n_s3');
  assert.strictEqual(se.playerTotals(u).chargeSavePct, 3);
  own(u, 'dec_t81', 'd_s1');
  assert.strictEqual(se.playerTotals(u).chargeSavePct, 4, 'plus d\'écrêtage à 3 %');
  assert.strictEqual(MicroBonus.chargeSavePct(se.forPlayer(u).bonuses, { cap: S.chargeSavePct }), 4);
  // troisième mois : événement terminé puis archivé, l'effet reste
  own(u, 'jan_t81', 'j_all');
  assert.strictEqual(dmg(u, TERRE), 1.05);
  conn().prepare("UPDATE monthly_events SET status = 'archived' WHERE id IN ('nov_t81', 'jan_t81')").run();
  assert.strictEqual(dmg(u, TERRE), 1.05);
  assert.strictEqual(coins(u, TERRE), 5);
  assert.strictEqual(se.playerTotals(u).chargeSavePct, 4);
  conn().prepare("UPDATE monthly_events SET status = 'active' WHERE id = 'nov_t81'").run();
});

test('précision : 61 puis 100 effets de +0,01 / +0,05 % s\'additionnent exactement, jamais écrêtés', () => {
  for (const n of [2, 6, 40, 61, 100]) {
    const d = Array.from({ length: n }, () => ({ kind: 'damage_flat', value: 0.01, target: { type: 'all' }, schedule: {} }));
    const c = Array.from({ length: n }, () => ({ kind: 'coins_pct', value: 0.05, target: { type: 'all' }, schedule: {} }));
    assert.strictEqual(MicroBonus.clickDamage(1, d, { block: PIERRE, cap: S.damage }), Math.round((1 + n * 0.01) * 100) / 100, `${n} dégâts`);
    assert.strictEqual(MicroBonus.coinsPct(c, { block: PIERRE, cap: S.coinsPct }), Math.round(n * 5) / 100, `${n} pièces`);
  }
  // Brouillons admin (sans cap) : plafond des brouillons conservé, distinct des souvenirs
  const d200 = Array.from({ length: 200 }, () => ({ kind: 'damage_flat', value: 0.01, target: { type: 'all' }, schedule: {} }));
  assert.strictEqual(MicroBonus.total(d200, {}), MicroBonus.STACK_CAP);
});

test('budget de dégâts anti-bot : la somme réelle du joueur est créditée, la borne de base sinon', () => {
  const base = { fromDepth: 1, credit: 0, claimedClicks: 1000, refClicks: 0, dtSecs: 1000, target: 1e9, handRate: 12,
    reach: (from, avail) => ({ depth: from, spent: 0 }) };
  const a = antibot.applyDamageBudget(base);
  const b = antibot.applyDamageBudget({ ...base, clickDamage: 25.7 });
  assert.ok(Math.abs((b.credit - a.credit) - 1000 * 0.7) < 1e-6, `${a.credit} → ${b.credit}`);
  assert.ok(antibot.maxDamageRate(12, 25.7) > antibot.maxDamageRate(12));
  const seasons = fs.readFileSync(path.join(ROOT, 'server/seasons.js'), 'utf8');
  assert.match(seasons, /const clickDamage = antibot\.maxClickDamageFor\(userId\);/);
  assert.strictEqual((seasons.match(/handRate, (?:reach, )?clickDamage/g) || []).length, 4, 'budget simple ET PV réels (#77) reçoivent la borne du joueur (2 entrées, signature, appel)');
});

test('admin : diagnostics en lecture seule (familles, extrêmes, évolution) et effets à condition de jour', () => {
  const before = conn().prepare('SELECT COUNT(*) AS n FROM souvenir_effects').get().n;
  const g = se.diagnostics({ nowMs: NOW });
  assert.strictEqual(g.readOnly, true);
  assert.strictEqual(g.stacking, 'uncapped');
  assert.ok(g.players >= 3);
  const top = g.top.find(p => p.coinsPct === 5);
  assert.ok(top && top.chargeSavePct === 4 && top.types >= 5, JSON.stringify(g.top));
  assert.ok(g.families.some(f => f.family === 'Dégâts · Pierre · toujours' && f.total >= 0.7));
  assert.strictEqual(g.evolution.length, 8);
  assert.ok(g.evolution[g.evolution.length - 1].maxCoinsPct >= 5);
  assert.strictEqual(conn().prepare('SELECT COUNT(*) AS n FROM souvenir_effects').get().n, before, 'rien écrit');
  // condition de jour : listée, jamais modifiée
  conn().prepare(`INSERT INTO monthly_event_items (event_id, id, sort, icon, names, descs, rarity, chance_pct) VALUES ('dec_t81', 'd_lundi', 9, '🪨', '{"fr":"Lundi"}', '{"fr":"x"}', 'rare', 0.1)`).run();
  conn().prepare('INSERT INTO souvenir_effects (event_id, item_id, rarity, effect, version) VALUES (?, ?, ?, ?, ?)')
    .run('dec_t81', 'd_lundi', 'rare', JSON.stringify(MicroBonus.normalize({ kind: 'damage_flat', value: 0.02, schedule: { weekdays: [1] } })), 'test');
  const cal = se.calendarEffects();
  assert.deepStrictEqual(cal.map(c => [c.itemId, c.condition, c.daysPerWeek]), [['d_lundi', 'les lundis', 1]]);
});
