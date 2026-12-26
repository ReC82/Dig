/**
 * #179 (GO du propriétaire du 25/12/2026) — Avertissement obligatoire avant de bombarder un bloc légendaire.
 *
 * Serveur : la première demande sur un bloc légendaire (rareté « legendaire » du catalogue + matériaux ciblés par l'œuf
 * fossile) est REFUSÉE sans débit (bloc, stock, sauvegarde intacts) et remet un jeton à usage unique, lié au compte, à
 * l'onglet de jeu, au bloc précis et à la bombe, borné dans le temps. Seule la seconde demande portant ce jeton débite.
 * Toujours exigé (préférence « ne plus confirmer » sans effet), aucun bypass (jeton absent, faux, réutilisé, autre bloc,
 * autre bombe, autre onglet, expiré), idempotence et une seule destruction ; blocs non légendaires inchangés.
 * Indication « 10 % » seulement si le minage manuel pouvait réellement donner un œuf (profondeur, rune, quota, limite).
 * Aucun œuf via la bombe. Client : textes FR/EN/NL/ES, vraie fenêtre modale, aucun « ne plus demander ».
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
const dir = makeTmpDir('dig-bombs-179-');
process.env.DB_FILE = path.join(dir, 'unit.sqlite');

const db           = require('../server/db');
const blockCatalog = require('../server/blockCatalog');
const badges       = require('../server/badges');
const previews     = require('../server/previews');
const monuments    = require('../server/monuments');
const sale         = require('../server/materialSale');
const pvp          = require('../server/pvpDuels');
const village      = require('../server/village');
const rage         = require('../server/rage');
const creatures    = require('../server/creatures');
const bombs        = require('../server/bombs');

const conn = () => db.getDb();
let n = 0, seasonId = null;
const newUser = () => conn().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`b179_${++n}`, 'x').lastInsertRowid;
const rid = () => crypto.randomBytes(8).toString('hex');
const SEED = 987654321;
const CTL = 'tab179aaaaaaaaaa';
function save(uid, { cents = 10_000_000_000, block = 'diamant', seq = 40, depth = 300, hp = 5000, extra = {} } = {}) {
  db.upsertUserSave(uid, JSON.stringify({ coins: cents / 100, coinsCents: cents, coinSub: 0, walletV: 2, gems: 3, depth, blockSeed: SEED, blockSeq: seq,
    block: { name: `block.${block}`, hp, maxHp: 9000, reward: 10, depth, seq, ...extra }, stats: { minedByType: {} } }));
}
const saveRaw = uid => db.getUserSave(uid).data;
const price = id => bombs.catalog().find(b => b.item === id).priceCents;
const stock = uid => bombs.stockOf('real', uid);
function player(opts = {}, bombsQty = 3) {
  const u = newUser(); save(u, opts);
  bombs.buy(u, { item: 'charge_gemmes', qty: bombsQty, unitCents: price('charge_gemmes'), requestId: rid() });
  bombs.buy(u, { item: 'bombe_roche', qty: 2, unitCents: price('bombe_roche'), requestId: rid() });
  return u;
}
const code = (fn, c) => { let ex = null; assert.throws(fn, e => { ex = e; return e.code === c; }, c); return ex; };
/** Première demande (fin du maintien) : refus « legendary_confirm » + jeton. */
const ask = (u, o = {}) => code(() => bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 300, requestId: rid(), controllerId: CTL, ...o }, o.opts), 'legendary_confirm').extra;

test.before(() => {
  db.initDb(); blockCatalog.init(); badges.init(); previews.init(); monuments.init(); sale.init(); pvp.init(); village.init(); rage.init();
  require('../server/collectionCatalog').init(); require('../server/iconStudio').init();
  creatures.init(); bombs.init();
  previews.updateSettings('bombs', { mode: 'public', go: 'GO', note: 'test #179' });
  seasonId = conn().prepare("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1").get()?.id
    ?? conn().prepare("INSERT INTO seasons (name, start_at, end_at, status) VALUES ('S test', datetime('now', '-1 day'), datetime('now', '+6 day'), 'active')").run().lastInsertRowid;
  // État de production : Édition fondatrice ouverte (#153), matériaux légendaires + diamant, 10 %, 250 m, 1 par joueur
  for (const d of [{ id: creatures.FOUNDING_153.id, kind: 'founding153' }, { id: creatures.LEGENDARY_153.id, kind: 'legendary153' }]) {
    const r = creatures.applyOwnerDecisions([d]);
    assert.ok(r.length === 1 && !r[0].error, JSON.stringify(r));
  }
});

test('matériaux protégés : légendaires du catalogue + diamant (œuf fossile) ; pierre, rubis non protégés', () => {
  const ids = bombs.legendaryIds();
  for (const id of ['diamant', 'emeraude']) assert.ok(ids.includes(id), id);
  for (const id of ['pierre', 'rubis', 'granite']) assert.ok(!ids.includes(id), id);
  const u = player();
  assert.deepStrictEqual(bombs.playerView(u).legendary, ids, 'liste transmise au client (affichage seulement)');
});

test('bloc non légendaire : flux inchangé, aucune confirmation', () => {
  const u = player({ block: 'pierre' });
  const r = bombs.use(u, { item: 'bombe_roche', seq: 40, depth: 300, requestId: rid(), controllerId: CTL });
  assert.deepStrictEqual([r.duplicate, r.owned, r.use.blockId], [false, 1, 'pierre']);
});

test('légendaire : 1re demande refusée SANS débit (stock, sauvegarde, bloc intacts), jeton lié ; confirmation = 1 seule destruction', () => {
  const u = player();
  const s0 = saveRaw(u), st0 = stock(u);
  const d = ask(u);
  assert.match(d.ackToken, /^[a-f0-9]{32}$/);
  assert.deepStrictEqual([d.blockId, d.seq, d.depth, d.item, d.ttlMs], ['diamant', 40, 300, 'charge_gemmes', bombs.LEGENDARY_ACK_TTL_MS]);
  assert.deepStrictEqual(d.egg, { chancePct: 10 }, 'diamant naturel ≥ 250 m, œuf disponible : 10 % annoncés');
  assert.deepStrictEqual([saveRaw(u), stock(u)], [s0, st0], 'annuler = rien de changé');
  assert.strictEqual(conn().prepare('SELECT COUNT(*) n FROM bomb_uses WHERE user_id = ?').get(u).n, 0);
  // Sans jeton, une 2e demande redemande une confirmation (jamais « ne plus demander »)
  const d2 = ask(u);
  assert.notStrictEqual(d2.ackToken, d.ackToken);
  code(() => bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 300, requestId: rid(), controllerId: CTL, legendaryAck: d.ackToken }), 'legendary_ack_expired');
  // Confirmation volontaire : une bombe débitée, double clic (même clé) idempotent
  const req = rid();
  const r = bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 300, requestId: req, controllerId: CTL, legendaryAck: d2.ackToken });
  assert.deepStrictEqual([r.duplicate, r.owned, r.use.blockId], [false, st0.charge_gemmes - 1, 'diamant']);
  const again = bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 300, requestId: req, controllerId: CTL, legendaryAck: d2.ackToken });
  assert.deepStrictEqual([again.duplicate, again.use.id, again.owned], [true, r.use.id, st0.charge_gemmes - 1]);
  // Jeton consommé : autre clé → refus ; bloc déjà bombardé
  code(() => bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 300, requestId: rid(), controllerId: CTL, legendaryAck: d2.ackToken }), 'already_bombed');
  assert.strictEqual(stock(u).charge_gemmes, st0.charge_gemmes - 1, 'une seule bombe débitée');
  const ev = conn().prepare("SELECT metadata AS details FROM user_events WHERE user_id = ? AND event_type = 'bomb_use'").all(u);
  assert.ok(ev.length === 1 && JSON.parse(ev[0].details).legendaryConfirmed === true, 'confirmation journalisée');
});

test('aucun bypass : jeton faux, autre bombe, autre onglet, autre bloc, autre compte, expiré → refus sans débit', () => {
  const u = player();
  const st0 = stock(u);
  const use = (o, opts) => () => bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 300, requestId: rid(), controllerId: CTL, ...o }, opts);
  code(use({ legendaryAck: 'f'.repeat(32) }), 'legendary_ack_expired');
  code(use({ legendaryAck: 'pas-un-jeton' }), 'legendary_ack_expired');
  // Autre bombe compatible (charge à gemmes ↔ bombe de roche rendue compatible)
  bombs.updateSettings({ items: { bombe_roche: { compat: [...bombs.catalog().find(b => b.item === 'bombe_roche').compat, 'diamant'] } } });
  try {
    let d = ask(u);
    code(() => bombs.use(u, { item: 'bombe_roche', seq: 40, depth: 300, requestId: rid(), controllerId: CTL, legendaryAck: d.ackToken }), 'legendary_ack_invalid');
    code(use({ legendaryAck: d.ackToken }), 'legendary_ack_expired', 'jeton invalidé après un essai frauduleux');
    // Autre onglet (controllerId)
    d = ask(u);
    code(use({ legendaryAck: d.ackToken, controllerId: 'tab179bbbbbbbbbb' }), 'legendary_ack_invalid');
    // Autre compte
    const v = player();
    d = ask(u);
    code(() => bombs.use(v, { item: 'charge_gemmes', seq: 40, depth: 300, requestId: rid(), controllerId: CTL, legendaryAck: d.ackToken }), 'legendary_ack_expired');
    // Autre bloc légendaire (Auto-Dig a avancé, nouvelle sauvegarde) : le jeton ne suit pas
    d = ask(u);
    save(u, { block: 'emeraude', seq: 41, depth: 301 });
    code(() => bombs.use(u, { item: 'charge_gemmes', seq: 41, depth: 301, requestId: rid(), controllerId: CTL, legendaryAck: d.ackToken }), 'legendary_ack_invalid');
    // Bloc changé entre-temps (le client vise encore l'ancien) : refus « bloc changé », sans débit
    code(use({ legendaryAck: d.ackToken }), 'block_mismatch');
    // Expiré (borne temporelle)
    save(u);
    const t0 = Date.now();
    d = ask(u, { opts: { nowMs: t0 } });
    code(use({ legendaryAck: d.ackToken }, { nowMs: t0 + bombs.LEGENDARY_ACK_TTL_MS + 1 }), 'legendary_ack_expired');
    // Autre appareil (main de jeu perdue) : refus avant toute confirmation
    code(use({}, { mayWrite: () => false }), 'not_controller');
    assert.deepStrictEqual(stock(u), st0, 'rien débité');
    assert.strictEqual(conn().prepare('SELECT COUNT(*) n FROM bomb_uses WHERE user_id = ?').get(u).n, 0);
  } finally { bombs.updateSettings({ items: { bombe_roche: { compat: null } } }); }
});

test('confirmation habituelle désactivée (préférence) : l\'avertissement légendaire reste obligatoire', () => {
  const u = player();
  bombs.setPrefs(u, { confirm: false });
  assert.strictEqual(bombs.prefsOf(u).confirm, false);
  const d = ask(u);
  assert.ok(d.ackToken);
  bombs.setPrefs(u, { confirm: true });
});

test('indication « 10 % » seulement si le minage manuel pouvait donner un œuf ; jamais un tirage impossible', () => {
  // Profondeur insuffisante (< 250 m)
  let u = player({ depth: 200 });
  assert.strictEqual(ask(u, { depth: 200 }).egg, null, '200 m : aucun œuf possible');
  // Seuil inclus
  u = player({ depth: 250 });
  assert.deepStrictEqual(ask(u, { depth: 250 }).egg, { chancePct: 10 });
  // Émeraude (légendaire ciblée depuis le 24/12)
  u = player({ block: 'emeraude' });
  assert.deepStrictEqual(ask(u).egg, { chancePct: 10 });
  // Bloc transformé par une rune (affiché diamant, nature pierre) : avertissement, mais pas de promesse d'œuf
  u = player({ extra: { nature: 'block.pierre', runeId: 7 } });
  assert.strictEqual(ask(u).egg, null, 'rune : aucun tirage possible');
  // Limite par joueur atteinte (œuf fondateur déjà détenu)
  u = player();
  conn().prepare(`INSERT INTO creature_eggs (uuid, scope, owner_id, original_owner_id, edition_id, species_id, serial, channel, synthetic, mint_key)
    VALUES (?, 'real', ?, ?, 'fondatrice', 'lithor', 999, 'mining', 0, ?)`).run(crypto.randomUUID(), u, u, `t179:${u}`);
  assert.strictEqual(creatures.eggHintForBlock(u, { blockId: 'diamant', depth: 300, natural: true }), null, '1 par joueur : plus de tirage');
  assert.strictEqual(ask(u).egg, null);
  // Drop fermé dans le panel : aucune promesse
  const other = newUser();
  assert.deepStrictEqual(creatures.eggHintForBlock(other, { blockId: 'diamant', depth: 300, natural: true }), { chancePct: 10 });
  assert.strictEqual(creatures.eggHintForBlock(other, { blockId: 'pierre', depth: 300, natural: true }), null, 'matériau non ciblé');
  assert.strictEqual(creatures.eggHintForBlock(other, { blockId: 'diamant', depth: 300, natural: false }), null);
});

test('aucun œuf via la bombe : le tirage ne voit aucun bloc fini à la main', () => {
  const u = player();
  const before = conn().prepare('SELECT COUNT(*) n FROM creature_eggs WHERE owner_id = ?').get(u).n;
  const d = ask(u);
  bombs.use(u, { item: 'charge_gemmes', seq: 40, depth: 300, requestId: rid(), controllerId: CTL, legendaryAck: d.ackToken });
  const setManual = (m, depth) => conn().prepare(`INSERT INTO season_rankings (season_id, user_id, manual_blocks, effective_manual_blocks, max_depth) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(season_id, user_id) DO UPDATE SET manual_blocks = excluded.manual_blocks, effective_manual_blocks = excluded.effective_manual_blocks, max_depth = excluded.max_depth`).run(seasonId, u, m, m, depth);
  setManual(100, 300);
  creatures.processSave(u, { seasonStats: { handFinalBlocks: 0, handFinalByType: { diamant: 0 } }, rand: () => 0 });   // curseur
  setManual(101, 301);   // le mètre du bloc bombardé (jamais fini à la main : compteurs client inchangés)
  assert.strictEqual(creatures.processSave(u, { seasonStats: { handFinalBlocks: 0, handFinalByType: { diamant: 0 } }, rand: () => 0 }), null);
  assert.strictEqual(conn().prepare('SELECT COUNT(*) n FROM creature_eggs WHERE owner_id = ?').get(u).n, before);
});

test('client : fenêtre modale réelle, CTA « Continuer à miner » par défaut, textes FR/EN/NL/ES, rien de mémorisé', () => {
  const ui = require('../public/js/bombs.js');
  for (const l of ['fr', 'en', 'nl', 'es']) {
    for (const k of ['lg_title', 'lg_text', 'lg_egg', 'lg_keep', 'lg_use', 'lg_cancelled', 'lg_changed', 'e_legendary_ack_expired', 'e_legendary_ack_invalid']) {
      assert.ok(ui._txt[l][k] && ui._txt[l][k].length > 3, `${l}.${k}`);
    }
    assert.match(ui._txt[l].lg_egg, /\{p\}/);
  }
  assert.match(ui._txt.fr.lg_text, /Es-tu sûr de vouloir utiliser une bombe sur ce bloc légendaire \? Le détruire avec une bombe t'empêche de trouver un œuf\./);
  assert.strictEqual(ui._txt.fr.lg_keep, 'Continuer à miner');
  assert.strictEqual(ui._txt.fr.lg_use, 'Utiliser la bombe');
  const js = fs.readFileSync(path.join(ROOT, 'public/js/bombs.js'), 'utf8');
  const fn = js.slice(js.indexOf('function _openLegendary'), js.indexOf('function _errMsg'));
  assert.ok(fn.includes("'aria-modal', 'true'") && fn.includes("'role', 'dialog'"), 'vraie fenêtre modale');
  assert.ok(/keep\.focus/.test(fn), '« Continuer à miner » a le focus (action par défaut)');
  assert.ok(/'pointerdown'/.test(fn) && /stopPropagation/.test(fn), 'le fond capte les taps de minage');
  assert.ok(!/localStorage|setPrefs|\/api\/bombs\/prefs/.test(fn), 'rien n\'est mémorisé pour cet avertissement');
  assert.ok(/lg\.busy/.test(fn), 'double clic : une seule demande');
  assert.ok(/code === 'legendary_confirm'/.test(js) && /legendaryAck: ack/.test(js));
  assert.ok(fs.existsSync(path.join(ROOT, 'public/assets/creatures/v1/oeuf-fossile-256.webp')), 'illustration réutilisée (œuf fossile)');
  const css = fs.readFileSync(path.join(ROOT, 'public/css/style.css'), 'utf8');
  assert.match(css, /\.bomb-legend-modal \{[^}]*position: fixed; inset: 0/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.bomb-legend-sheet \{ animation: none/);
});
