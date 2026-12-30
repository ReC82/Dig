'use strict';
/**
 * mineLoot.js — Bombes et runes rares des coffres trouvés en minant (#147 phase 2, GO du propriétaire des 19/12 et 28/12/2026).
 *
 *   - TABLES : lignes `bomb` / `rune` des coffres de la mine publiées (rewardTables.js, V4_MINED), réglables dans le panel.
 *   - Le navigateur tire le coffre comme avant. S'il tombe sur une bombe ou une rune, il ne crédite rien : il note seulement
 *     { numéro du bloc, profondeur, rareté } dans `lootClaims` de la sauvegarde. Le serveur rejoue le tirage (treasure.js) et décide.
 *   - VERSEMENT : chestLoot.grant (stock réel, plafond commun de 10 par saison, matériau déjà découvert). Impossible (plafond, objet
 *     suspendu, fonction fermée, rien de découvert) → la première ligne de pièces du coffre, multipliée par Trésors comme toute ligne de
 *     pièces rendue. Une bombe ou une rune n'est jamais multipliée et ne donne aucune pièce.
 *   - UNE FOIS par bloc : index unique (compte, graine, numéro) dans la transaction du crédit ; jamais cumulé avec un bonus Trésors.
 *   - Toutes les ouvertures passent par le même tirage : main, Auto-Dig, clé (#182), Rage (#166).
 *   - Sans compte : aucun stock, la page rend la ligne de pièces.
 */
const db        = require('./db');
const Wallet    = require('./wallet');
const treasure  = require('./treasure');
const chestLoot = require('./chestLoot');
const { fallbackCoinsRow } = require('./chestShop');

const conn = () => db.getDb();
const MAX_PENDING = 100;

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS mine_chest_claims (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      season_id  INTEGER NOT NULL,
      seed       INTEGER NOT NULL,
      seq        INTEGER NOT NULL,
      depth      INTEGER NOT NULL,
      rarity     TEXT    NOT NULL,
      kind       TEXT    NOT NULL CHECK (kind IN ('bomb', 'rune', 'coins')),
      item       TEXT,
      base       INTEGER NOT NULL DEFAULT 0 CHECK (base >= 0),
      mult       INTEGER NOT NULL DEFAULT 1 CHECK (mult >= 1),
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_mine_chest_claims_block ON mine_chest_claims (user_id, seed, seq);
    CREATE TRIGGER IF NOT EXISTS trg_mine_chest_claims_no_update BEFORE UPDATE ON mine_chest_claims
      BEGIN SELECT RAISE(ABORT, 'mine_chest_claims est en ajout seul (#147)'); END;
  `);
}

/**
 * Traite les coffres notés dans `data.lootClaims` et crédite `data` ou les stocks (transaction de l'appelant).
 * @returns {{ results: {seq, reward?, code?, keep?}[], coins: number, changed: boolean }}
 *   reward : { type: 'bomb'|'rune', … } ou { type: 'coins', amount, mult } ; `keep` : à représenter plus tard.
 */
function claimInto(userId, data) {
  const list = (Array.isArray(data.lootClaims) ? data.lootClaims : []).slice(0, MAX_PENDING)
    .filter(c => c && Number.isSafeInteger(c.seq) && Number.isSafeInteger(c.depth)).sort((a, b) => a.seq - b.seq);
  const out = { results: [], coins: 0, changed: Array.isArray(data.lootClaims) && data.lootClaims.length > 0 };
  delete data.lootClaims;
  if (!list.length) return out;

  const c = conn(), season = db.getActiveSeason(), seed = data.blockSeed;
  const tables = require('./rewardTables').publicMined();
  const accepted = season ? db.getPlayerSeasonEntry(season.id, userId)?.max_depth ?? 0 : 0;
  const same = !!season && (!Number.isSafeInteger(data.seasonStats?.seasonId) || data.seasonStats.seasonId === season.id);
  const paid = c.prepare(`SELECT 1 FROM mine_chest_claims WHERE user_id = @u AND seed = @seed AND seq = @seq
    UNION ALL SELECT 1 FROM treasure_bonuses WHERE user_id = @u AND seed = @seed AND seq = @seq`);
  const lastOf = c.prepare('SELECT seq, depth, season_id FROM mine_chest_claims WHERE user_id = ? AND seed = ? ORDER BY seq DESC LIMIT 1');
  const add = c.prepare('INSERT INTO mine_chest_claims (user_id, season_id, seed, seq, depth, rarity, kind, item, base, mult) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');

  const judge = ({ seq, depth, rarity: hint }) => {
    if (!same) return { code: 'season' };
    if (!Number.isSafeInteger(seed) || seed <= 0 || seq <= 0 || depth < 1) return { code: 'bad_block' };
    if (!treasure.wasBroken(data, seq, depth)) return { code: 'not_broken' };
    if (paid.get({ u: userId, seed, seq })) return { code: 'already' };
    const last = lastOf.get(userId, seed);
    if (last && seq < last.seq) return { code: 'already' };
    // Même descente que la dernière réclamation : profondeur croissante, au plus un mètre par numéro
    if (last && last.season_id === season.id && last.depth < data.depth && (depth <= last.depth || seq - last.seq < depth - last.depth)) return { code: 'already' };
    if (depth > accepted) return { code: 'not_validated', keep: true };
    const rarity = treasure.chestRarity(data, seq, depth, hint);
    if (!rarity) return { code: 'not_chest' };
    const table = tables[rarity];
    const { row, coins: base } = treasure.rollRow(table, seed, seq, fallbackCoinsRow(table));
    if (row.type !== 'bomb' && row.type !== 'rune') return { code: 'no_loot' };
    const reward = chestLoot.grant(userId, row, { source: 'mine', chestId: rarity, ref: `mine:${seed}:${seq}` });
    if (reward) {
      add.run(userId, season.id, seed, seq, depth, rarity, reward.type, reward.item, 0, 1);
      return { reward };
    }
    const mult = treasure.multAt(userId, data, season, seq);
    add.run(userId, season.id, seed, seq, depth, rarity, 'coins', null, base ?? 0, mult);
    out.coins += (base ?? 0) * mult;
    return { reward: { type: 'coins', amount: base ?? 0, mult } };
  };

  const keep = [];
  for (const claim of list) {
    const r = judge(claim);
    if (r.keep) keep.push(claim);
    out.results.push({ seq: claim.seq, ...r });
  }
  if (keep.length) data.lootClaims = keep;
  if (out.coins > 0) {
    Wallet.credit(data, out.coins);
    data.stats = { ...(data.stats ?? {}), totalCoinsEarned: (Number(data.stats?.totalCoinsEarned) || 0) + out.coins };
  }
  const refused = out.results.filter(r => r.code && !r.keep);
  if (refused.length) db.logUserEvent(userId, 'mine_loot_refused', { refused: refused.slice(0, 10) });
  return out;
}

/** Réclamation commune : bombes et runes (#147), puis lots de matériaux (#274, `lots`), dans la même transaction. */
function claimAll(userId, data) {
  const loot = claimInto(userId, data), lots = require('./mineLots').claimInto(userId, data);
  return { ...loot, lots: lots.results, changed: loot.changed || lots.changed };
}

/** POST /api/me/chest/claim { controllerId } : coffres notés dans la sauvegarde qui vient d'être envoyée. */
function register(app, deps) {
  treasure.saveRoute(app, deps, '/api/me/chest/claim', deps.limit.chest, 'coffres de la mine', claimAll);
}

module.exports = { init, register, claimInto, claimAll };
