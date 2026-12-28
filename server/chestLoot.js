'use strict';
/**
 * chestLoot.js — Consommables rares dans les coffres (#147, GO du propriétaire du 19/12/2026 : « tables §7.1
 * actualisées après ×10 #146, boutique puis mine avec réclamation serveur, rune matériau découvert aléatoire,
 * plafond 10 consommables/saison »).
 *
 * Coffres de la BOUTIQUE (tirés par le serveur, chestShop.rollChest) et de la MINE (tirage rejoué par mineLoot.js). Une ligne de table peut valoir
 *   - `bomb { item, qty }` : bombe #146 du catalogue (activée dans le panel) ;
 *   - `rune { tier, qty }` : rune #144 d'un matériau de rareté `tier` DÉJÀ DÉCOUVERT par le joueur, tiré au hasard
 *     (sinon un palier de rareté en dessous, sinon rien).
 * Si la ligne ne peut pas être versée (bombes/runes non publiques, objet suspendu, aucun matériau découvert, plafond
 * de la saison atteint), le coffre rend la ligne « pièces » principale à la place : le joueur n'est jamais lésé et le
 * reste de la table (fragments, boosts, objets, gros lots) garde exactement sa probabilité.
 *
 * Règles :
 *   - Réel seulement (bombes ET runes publiques) : aucun stock de TEST n'est crédité par un coffre.
 *   - Plafond : au plus SEASON_CAP consommables venant des coffres par compte et par saison (toutes sources).
 *   - Crédit atomique dans la transaction de l'ouverture : stock (bomb_stock / rune_stock), journal du stock
 *     (kind « admin » = hors achat, ref « chest147:<clé> ») et journal dédié chest_loot_grants (ajout seul).
 *   - Jamais d'œuf (#135), d'objet d'événement ou de souvenir (#56/#93) : ce module ne sait verser que des bombes et
 *     des runes. Pas de revente ni d'échange (règles #144/#146 inchangées).
 */

const crypto = require('crypto');
const db     = require('./db');

const conn = () => db.getDb();
/** Plafond par compte et par saison (décision du propriétaire du 19/12/2026). */
const SEASON_CAP = 10;
const RARITIES = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];
/** Paliers de rune autorisés dans les tables : jamais épique ni légendaire (loterie à gros lot, rapport #147 § 7.1). */
const RUNE_TIERS = ['commun', 'peu-commun', 'rare'];
const MAX_QTY = 3;

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS chest_loot_grants (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      season_id  INTEGER,
      source     TEXT    NOT NULL CHECK (source IN ('shop', 'mine')),
      chest_id   TEXT    NOT NULL,
      kind       TEXT    NOT NULL CHECK (kind IN ('bomb', 'rune')),
      item       TEXT    NOT NULL,
      qty        INTEGER NOT NULL CHECK (qty > 0),
      ref        TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_chest_loot_ref ON chest_loot_grants (user_id, ref);
    CREATE INDEX IF NOT EXISTS idx_chest_loot_season ON chest_loot_grants (user_id, season_id);
    CREATE TRIGGER IF NOT EXISTS trg_chest_loot_no_update BEFORE UPDATE ON chest_loot_grants
      BEGIN SELECT RAISE(ABORT, 'chest_loot_grants est en ajout seul (#147)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_chest_loot_no_delete BEFORE DELETE ON chest_loot_grants
      BEGIN SELECT RAISE(ABORT, 'chest_loot_grants est en ajout seul (#147)'); END;
  `);
}

function _seasonId() {
  try { return db.getActiveSeason()?.id ?? null; } catch (_) { return null; }
}

/** Consommables reçus des coffres pendant la saison `seasonId` (défaut : saison active). */
function seasonCount(userId, seasonId = _seasonId()) {
  const r = seasonId == null
    ? conn().prepare('SELECT COALESCE(SUM(qty), 0) n FROM chest_loot_grants WHERE user_id = ? AND season_id IS NULL').get(userId)
    : conn().prepare('SELECT COALESCE(SUM(qty), 0) n FROM chest_loot_grants WHERE user_id = ? AND season_id = ?').get(userId, seasonId);
  return r.n;
}

/** Rune tirée : matériau découvert et activé du palier `tier`, sinon du palier en dessous ; null sinon. */
function pickRune(userId, tier, { random = Math.random } = {}) {
  const runes = require('./runes');
  const found = runes.discovered(userId);
  const prices = runes.priceTable();
  const start = RARITIES.indexOf(tier);
  for (const t of [RARITIES[start], RARITIES[start - 1]].filter(Boolean)) {
    const pool = Object.values(prices).filter(p => p.rarity === t && p.enabled && found.has(p.item)).map(p => p.item).sort();
    if (pool.length) return pool[Math.floor(random() * pool.length)];
  }
  return null;
}

/**
 * Verse la ligne `row` (bomb | rune) au joueur, dans la transaction de l'appelant. Renvoie la récompense
 * { type, item, qty, … } ou null (l'appelant rend alors la ligne « pièces » principale à la place).
 */
function grant(userId, row, { source = 'shop', chestId = '', ref = null, random = Math.random } = {}) {
  if (!userId || !row || (row.type !== 'bomb' && row.type !== 'rune')) return null;
  const qty = Math.min(MAX_QTY, Math.max(1, Number.isInteger(row.qty) ? row.qty : 1));
  const seasonId = _seasonId();
  if (seasonCount(userId, seasonId) + qty > SEASON_CAP) return null;
  const key = ref || `${source}:${chestId}:${crypto.randomBytes(9).toString('base64url')}`;
  let reward = null;
  if (row.type === 'bomb') {
    const bombs = require('./bombs');
    if (bombs.access(userId)?.scope !== 'real') return null;
    const b = bombs.catalog().find(x => x.item === row.item);
    if (!b || !b.enabled) return null;
    const owned = bombs.grantFromChest(userId, b.item, qty, `chest147:${key}`);
    reward = { type: 'bomb', item: b.item, qty, icon: b.icon, names: b.names, owned };
  } else {
    const runes = require('./runes');
    if (runes.access(userId)?.scope !== 'real') return null;
    const item = pickRune(userId, row.tier, { random });
    if (!item) return null;
    const p = runes.priceTable()[item];
    const owned = runes.grantFromChest(userId, item, qty, `chest147:${key}`);
    let names = null;
    try { names = require('./monuments').materials().get(item)?.names ?? null; } catch (_) { names = null; }
    reward = { type: 'rune', item, qty, tier: row.tier, rarity: p?.rarity ?? row.tier, icon: p?.icon ?? null, name: p?.name ?? item, names, owned };
  }
  conn().prepare(`INSERT INTO chest_loot_grants (user_id, season_id, source, chest_id, kind, item, qty, ref)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(userId, seasonId, source, String(chestId), row.type, reward.item, qty, key);
  db.logUserEvent(userId, 'chest_loot', { source, chestId, kind: row.type, item: reward.item, qty });
  return { ...reward, seasonCount: seasonCount(userId, seasonId), seasonCap: SEASON_CAP };
}

/**
 * Valeur d'une ligne consommable au prix boutique actuel (pièces) : bombe = son prix ; rune = prix moyen des runes
 * activées du palier. Borne haute prudente pour l'équilibre des coffres (rapport #147 § 11). {} si indisponible.
 */
function values() {
  const out = { bomb: {}, rune: {} };
  try {
    for (const b of require('./bombs').catalog()) out.bomb[b.item] = Math.round(b.priceCents / 100);
  } catch (_) { /* catalogue indisponible (tests sans base) */ }
  try {
    const by = {};
    for (const p of Object.values(require('./runes').priceTable())) {
      if (!p.enabled) continue;
      (by[p.rarity] ??= []).push(p.priceCents / 100);
    }
    for (const [t, list] of Object.entries(by)) out.rune[t] = Math.round(list.reduce((s, v) => s + v, 0) / list.length);
  } catch (_) { /* idem */ }
  return out;
}

/** Valeur d'une ligne (pièces) d'après `vals` (values()). */
function rowValue(row, vals) {
  const q = Number.isInteger(row.qty) ? row.qty : 1;
  if (row.type === 'bomb') return (vals?.bomb?.[row.item] ?? 0) * q;
  if (row.type === 'rune') return (vals?.rune?.[row.tier] ?? 0) * q;
  return 0;
}

module.exports = { SEASON_CAP, RUNE_TIERS, MAX_QTY, init, grant, pickRune, seasonCount, values, rowValue };
