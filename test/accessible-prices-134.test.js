/**
 * Barème accessible matériaux + runes + bombes (#134, GO du propriétaire du 26/12/2026 : 1A, 2A, 3B, 4 oui).
 *
 * Décision appliquée une fois et en bloc (ou pas du tout), stocks / plafond / activations intacts, retour arrière exact ;
 * bombe refusée si elle ne détruit pas AUSSI le matériau d'origine d'un bloc transformé (serveur et bouton), avertissement
 * légendaire #179 conservé ; aucune combinaison rune × bombe rentable, aucune boucle achat / revente.
 * Lancer : npm test
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');

const ROOT = path.join(__dirname, '..');
process.env.DB_FILE = path.join(makeTmpDir('dig-accessible-134-'), 'unit.sqlite');
const db        = require('../server/db');
const previews  = require('../server/previews');
const monuments = require('../server/monuments');
const sale      = require('../server/materialSale');
const shop      = require('../server/materialShop');
const runes     = require('../server/runes');
const bombs     = require('../server/bombs');
const A         = require('../server/accessiblePrices134');
const sim       = require('../tools/balance/accessible-prices-134-sim');

const conn = () => db.getDb();
const rid = () => crypto.randomBytes(8).toString('hex');
let n = 0;
const newUser = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`acc134_${++n}`, 'x').lastInsertRowid;
const code = (fn, c) => { let ex = null; assert.throws(fn, e => { ex = e; return e.code === c; }, c); return ex; };
const compat = () => Object.fromEntries(bombs.catalog().map(b => [b.item, b.compat]));

test.before(() => {
  db.initDb(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init();
  sale.init(); shop.init(); require('../server/pvpDuels').init(); runes.init(); bombs.init();
  // Comme en production : toutes les décisions de prix précédentes d'abord
  runes.applyOwnerDecisions(); bombs.applyOwnerDecisions(); sale.applyPriceDecisions();
  previews.updateSettings('bombs', { mode: 'public', go: 'GO', note: 'test #134' });
});

test('table : barèmes choisis par le propriétaire, progression stricte, planchers et plafond respectés', () => {
  const { accessible, prudent } = sim.PROPOSALS;
  assert.deepStrictEqual(A.TABLE.materials, accessible.materials);
  assert.deepStrictEqual(A.TABLE.bombs, prudent.bombs);
  assert.deepStrictEqual(A.TABLE.runes, { ...accessible.runes, terre_meuble: 4000, argile: 8000 });
  assert.deepStrictEqual(sim.guard(A.TABLE, compat(), 50_000), []);
  const r = sim.ORDER.filter(id => A.TABLE.runes[id]).map(id => A.TABLE.runes[id]);
  assert.strictEqual(r.length, 17);
  for (let i = 1; i < r.length; i++) assert.ok(r[i] > r[i - 1], 'runes strictement croissantes, terre et argile comprises');
  for (const [id, p] of Object.entries(A.TABLE.runes)) assert.ok(p > 10 * A.TABLE.materials[id][0], `${id} : plus cher que 10 matériaux en boutique`);
});

test('décision : exacte, une seule fois ; plafond, stocks et activations intacts ; panel libre ensuite ; retour arrière exact', () => {
  const u = newUser();
  conn().prepare("INSERT INTO rune_stock (scope, user_id, item, qty) VALUES ('real', ?, 'pierre', 13)").run(u);
  conn().prepare("INSERT INTO bomb_stock (scope, user_id, item, qty) VALUES ('real', ?, 'petard_terre', 9)").run(u);
  monuments.adjustStock('real', u, 'pierre', 5, { kind: 'mined' });
  const keep = () => JSON.stringify([sale.settings().dailyCapCents, ...['rune_stock', 'bomb_stock', 'inventory_stock', 'material_pool'].map(t => conn().prepare(`SELECT * FROM ${t}`).all()),
    Object.values(runes.priceTable()).map(r => r.enabled), bombs.catalog().map(b => [b.enabled, b.compat])]);
  const k0 = keep(), before = A.current();
  assert.deepStrictEqual([before.materials.pierre, before.runes.pierre, before.bombs.petard_terre], [[1000, 400], 100000, 5000]);
  const r = A.applyDecision();
  assert.ok(r && !r.error, r && r.error);
  const now = A.current();
  assert.deepStrictEqual([now.materials, now.bombs], [A.TABLE.materials, A.TABLE.bombs]);
  for (const [id, p] of Object.entries(A.TABLE.runes)) assert.strictEqual(now.runes[id], p, id);
  assert.strictEqual(keep(), k0, 'plafond, stocks, activations et compatibilités inchangés');
  assert.strictEqual(sale.settings().dailyCapCents, 5_000_000);
  for (const id of ['fer_meteorique', 'cristal_ancien']) assert.ok(sale.priceTable()[id].unitCents <= sale.settings().dailyCapCents, `${id} vendable`);
  runes.updateSettings({ prices: { pierre: { priceCents: 1_500_000 } } });
  assert.strictEqual(A.applyDecision(), null, 'jamais rejouée');
  assert.strictEqual(A.current().runes.pierre, 15000, 'choix du panel gardé');
  // Retour arrière documenté : la même fonction avec les prix d'avant, conservés dans la décision
  const old = JSON.parse(conn().prepare('SELECT old_value FROM admin_config_decisions WHERE id = ?').get(A.DECISION.id).old_value);
  assert.ok(!A.applyDecision({ id: `back-${rid()}`, table: old }).error);
  assert.deepStrictEqual(A.current(), before);
  assert.ok(!A.applyDecision({ ...A.DECISION, id: `again-${rid()}` }).error);
});

test('décision impossible à appliquer exactement : tout est annulé', () => {
  const before = A.current();
  const t = structuredClone(A.TABLE); t.materials.pierre = [500, 250]; t.bombs.charge_gemmes = 20000;   // sous la revente du diamant
  assert.match(A.applyDecision({ id: `bad-${rid()}`, table: t }).error, /revente/);
  const t2 = structuredClone(A.TABLE); t2.materials.pierre = [300, 300];   // achat = revente : relevé par le plancher
  assert.ok(A.applyDecision({ id: `bad-${rid()}`, table: t2 }).error);
  assert.deepStrictEqual(A.current(), before);
});

const SEED = 24681357;
function player(block) {
  const u = newUser();
  db.upsertUserSave(u, JSON.stringify({ coins: 1000, coinsCents: 100000, coinSub: 0, walletV: 2, depth: 300, blockSeed: SEED, blockSeq: 40,
    block: { hp: 500, maxHp: 900, reward: 10, depth: 300, seq: 40, ...block }, stats: {} }));
  for (const b of bombs.BOMBS) conn().prepare("INSERT INTO bomb_stock (scope, user_id, item, qty) VALUES ('real', ?, ?, 1)").run(u, b.id);
  return u;
}
const use = (u, item, o = {}) => bombs.use(u, { item, seq: 40, depth: 300, requestId: rid(), ...o });

test('serveur : toutes les paires apparence × origine × bombe — acceptée si et seulement si la bombe détruit les deux', () => {
  const mats = [...monuments.materials().keys()], C = compat();
  let ok = 0, refused = 0;
  for (const shown of mats) for (const origin of mats) for (const b of bombs.catalog()) {
    const save = { block: { name: `block.${shown}`, hp: 5, depth: 3, seq: 4, ...(shown === origin ? {} : { nature: `block.${origin}`, runeId: 7 }) }, blockSeed: SEED };
    const got = bombs.canDestroy(b, bombs.currentBlock(save)), want = C[b.item].includes(shown) && C[b.item].includes(origin);
    assert.strictEqual(got, want, `${b.item} sur ${shown} (origine ${origin})`);
    got ? ok++ : refused++;
  }
  assert.ok(ok > 0 && refused > 0);
});

test('serveur : diamant sous rune de terre — pétard refusé sans débit, charge à gemmes après avertissement ; marque altérée refusée', () => {
  const u = player({ name: 'block.terre_meuble', nature: 'block.diamant', runeId: 7 });
  const s0 = JSON.stringify([bombs.stockOf('real', u), db.getUserSave(u)]);
  const e = code(() => use(u, 'petard_terre'), 'incompatible_origin');
  assert.deepStrictEqual([e.status, e.extra.blockId, e.extra.originId], [409, 'terre_meuble', 'diamant']);
  code(() => use(u, 'charge_minerai'), 'incompatible_origin');
  const ack = code(() => use(u, 'charge_gemmes'), 'legendary_confirm').extra;   // #179 : l'origine légendaire suffit
  assert.strictEqual(ack.egg ?? null, null, 'aucun œuf annoncé sur un bloc transformé');
  assert.strictEqual(JSON.stringify([bombs.stockOf('real', u), db.getUserSave(u)]), s0, 'aucun refus ne débite');
  const r = use(u, 'charge_gemmes', { legendaryAck: ack.ackToken });
  assert.deepStrictEqual([r.use.blockId, r.owned], ['terre_meuble', 0]);
  // L'inverse : terre sous rune de diamant → le pétard ne détruit toujours pas un diamant affiché
  code(() => use(player({ name: 'block.diamant', nature: 'block.terre_meuble', runeId: 7 }), 'petard_terre'), 'incompatible');
  // Marque de rune incomplète ou illisible : origine inconnue, refus
  for (const bad of [{ runeId: 7 }, { nature: 'block.diamant' }, { nature: 'block.<x>', runeId: 7 }, { nature: 'block.diamant', runeId: 0 }]) {
    code(() => use(player({ name: 'block.terre_meuble', ...bad }), 'petard_terre'), 'incompatible_origin');
  }
  assert.strictEqual(use(player({ name: 'block.terre_meuble' }), 'petard_terre').owned, 0, 'bloc naturel : inchangé');
});

test('client : même règle que le serveur, bonne bombe proposée, textes FR/EN/NL/ES', async () => {
  const T = id => ({ id, name: `block.${id}` });
  global.Blocks = { idOf: t => t.id, byId: T, displayName: t => t.id };
  const ui = require('../public/js/bombs.js');
  const items = bombs.catalog().map(b => ({ ...b, owned: b.item === 'petard_terre' || b.item === 'charge_gemmes' ? 1 : 0 }));
  ui.setDeps({ api: async () => ({ ok: true, status: 200, data: { items, prefs: {}, pending: null } }) });
  await ui.load();
  const block = (type, nature) => ({ type: T(type), ...(nature ? { nature: T(nature), runeId: 7 } : {}), seq: 1, depth: 300, hp: 5 });
  assert.strictEqual(ui.pick(block('terre_meuble')).item, 'petard_terre');
  assert.strictEqual(ui.pick(block('terre_meuble', 'diamant')).item, 'charge_gemmes', 'jamais le pétard sur un ancien diamant');
  assert.strictEqual(ui.shopTarget(block('terre_meuble', 'quartz')).item, 'charge_minerai');
  assert.strictEqual(ui.shopTarget(block('terre_meuble', 'fer_meteorique')), null);
  for (const it of items) for (const [a, o] of [['terre_meuble', 'pierre'], ['diamant', 'argile'], ['gres', 'granite']]) {
    assert.strictEqual(ui.compatible(it, block(a, o)), it.compat.includes(a) && it.compat.includes(o));
  }
  for (const l of ['fr', 'en', 'nl', 'es']) {
    for (const k of ['origin_m', 'origin_flash', 'e_incompatible_origin']) assert.ok(ui._txt[l][k], `${l}.${k}`);
    assert.match(ui._txt[l].origin_flash, /\{o\}/);
  }
  delete global.Blocks;
});

test('économie : aucune rune ne rend une bombe plus rentable, même en revendant tout sans plafond ; l\'ancienne règle l\'aurait permis', () => {
  const C = compat(), sell = id => A.TABLE.materials[id]?.[1] ?? 0;
  // Blocs variés (origine, pièces, temps de minage) : de 1 s à 10 min, tous matériaux
  let worstOld = 0;
  for (const slow of [1, 20, 120, 600]) {
    const mats = Object.keys(A.TABLE.materials);
    const cells = mats.map((id, i) => ({ id, p: 1 / mats.length, v: 500 * (i + 1) * Math.sqrt(slow), t: 0.35 + slow * (1 + (i % 5)) }));
    for (const s of [null, sell]) {
      const alone = sim.runeBombIncome(cells, null, 0, A.TABLE.bombs, C, { sell: s }).income;
      for (const [r, rp] of Object.entries(A.TABLE.runes)) {
        assert.ok(sim.runeBombIncome(cells, r, rp, A.TABLE.bombs, C, { sell: s }).income <= alone * (1 + 1e-9), `rune ${r}, ${slow} s`);
        worstOld = Math.max(worstOld, sim.runeBombIncome(cells, r, rp, A.TABLE.bombs, C, { sell: s, strict: false }).income / alone - 1);
      }
    }
  }
  assert.ok(worstOld > 0.2, `le correctif est nécessaire à ces prix (${worstOld})`);
});

test('changelog joueur', () => {
  const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/content/changelog/2026-12-26-prix-accessibles.json'), 'utf8'));
  assert.strictEqual(c.kind, 'feature');
  for (const l of ['fr', 'en', 'nl', 'es']) assert.match(c.summaries[l], /600[^0-9].*12[ .,\u202f]000.*3[ .,\u202f]500/, l);
});
