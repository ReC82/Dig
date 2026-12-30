'use strict';
/**
 * mineLots.js — lot de matériaux communs des coffres trouvés en minant (#274, GO du propriétaire du 30/12/2026).
 *
 *   - TABLES : `materials` des tables de récompenses publiées (rewardTables.js), réglables, versionnées et suspendues (lots vides) dans le panel.
 *   - EN PLUS de la récompense habituelle : tirage séparé (chestLots.js), aucune autre chance ne change. Coffres de la mine seulement.
 *   - Le navigateur note { numéro du bloc, profondeur, rareté } dans `lotClaims` de la sauvegarde. Le serveur rejoue le tirage et crédite
 *     l'inventaire permanent ; aucun matériau ni quantité du client n'est lu.
 *   - UNE FOIS par bloc : index unique (compte, graine, numéro), dans la transaction du crédit. De plus, jamais plus de lots que de coffres
 *     validés par le serveur (compteurs de blocs des badges #38) : `nth` = rang du coffre validé auquel ce lot correspond.
 *   - Crédit direct : ni Rendement de la Forge, ni monument, ni Trésors ne multiplie un lot.
 *   - Toutes les ouvertures passent par le même chemin : main, Auto-Dig connecté, clé (#182), Rage (#166). Hors ligne, l'Auto-Dig n'ouvre
 *     aucun coffre : aucun lot. Sans compte, pas d'inventaire : aucun lot.
 */
const db       = require('./db');
const treasure = require('./treasure');
const Lots     = require('../public/js/chestLots');
const { MINED_CHEST_BLOCKS } = require('./chestVisuals');

const conn = () => db.getDb();
const MAX_PENDING = 100, HISTORY = 10;

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS mine_chest_lots (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      season_id  INTEGER NOT NULL,
      seed       INTEGER NOT NULL,
      seq        INTEGER NOT NULL,
      depth      INTEGER NOT NULL,
      rarity     TEXT    NOT NULL,
      items      TEXT    NOT NULL,
      nth        INTEGER NOT NULL,
      version    INTEGER NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_mine_chest_lots_block ON mine_chest_lots (user_id, seed, seq);
    CREATE TRIGGER IF NOT EXISTS trg_mine_chest_lots_no_update BEFORE UPDATE ON mine_chest_lots
      BEGIN SELECT RAISE(ABORT, 'mine_chest_lots est en ajout seul (#274)'); END;
  `);
  require('./resourceOrigins').register('mine_chests', 'mining', () => Object.values(require('./rewardTables').publicMaterials()).flat().flatMap(l => l.items.map(i => i.item)));   // #226
}

/** Contenu du lot du bloc `seq` (tables données), comme dans le jeu. */
const rollLot = (lots, seed, seq) => Lots.roll(lots, treasure.rng(seed, seq, `reward:${Lots.SALT}`));
/** Coffres de la mine cassés et validés par le serveur, toutes saisons. */
const _validated = userId => conn().prepare(`SELECT COALESCE(SUM(value), 0) n FROM badge_player_stats WHERE user_id = ? AND stat IN (${MINED_CHEST_BLOCKS.map(() => '?').join(', ')})`)
  .get(userId, ...MINED_CHEST_BLOCKS.map(b => `blocks:${b.id}`)).n;

/**
 * Traite les coffres notés dans `data.lotClaims` et crédite l'inventaire (transaction de l'appelant).
 * @returns {{ results: {seq, items?, code?, keep?}[], changed: boolean }} `keep` : pas encore validé, à représenter plus tard.
 */
function claimInto(userId, data) {
  const list = (Array.isArray(data.lotClaims) ? data.lotClaims : []).slice(0, MAX_PENDING)
    .filter(c => c && Number.isSafeInteger(c.seq) && Number.isSafeInteger(c.depth)).sort((a, b) => a.seq - b.seq);
  const out = { results: [], changed: Array.isArray(data.lotClaims) && data.lotClaims.length > 0 };
  delete data.lotClaims;
  if (!list.length) return out;

  const c = conn(), season = db.getActiveSeason(), seed = data.blockSeed, monuments = require('./monuments');
  const { version, tables } = require('./rewardTables').getPublished(), lots = tables.materials ?? {};
  const inv = require('./previews').access(monuments.INV_KEY, userId), open = inv.allowed && !inv.sandbox;
  const accepted = season ? db.getPlayerSeasonEntry(season.id, userId)?.max_depth ?? 0 : 0;
  const same = !!season && (!Number.isSafeInteger(data.seasonStats?.seasonId) || data.seasonStats.seasonId === season.id);
  const done = c.prepare('SELECT 1 FROM mine_chest_lots WHERE user_id = ? AND seed = ? AND seq = ?');
  let last = c.prepare('SELECT seq, depth, season_id, seed FROM mine_chest_lots WHERE user_id = ? AND seed = ? ORDER BY seq DESC LIMIT 1').get(userId, Number.isSafeInteger(seed) ? seed : 0);
  // Rang : à la suite du dernier lot versé ; premier lot, ou compteurs remis à zéro (#75) → les coffres de cet envoi seulement
  const valid = _validated(userId), prev = c.prepare('SELECT nth FROM mine_chest_lots WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(userId)?.nth;
  let nth = prev === undefined || prev > valid ? Math.max(0, valid - list.length) : prev;
  const add = c.prepare('INSERT INTO mine_chest_lots (user_id, season_id, seed, seq, depth, rarity, items, nth, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');

  const judge = ({ seq, depth, rarity: hint }) => {
    if (!open) return { code: 'closed' };
    if (!same) return { code: 'season' };
    if (!Number.isSafeInteger(seed) || seed <= 0 || seq <= 0 || depth < 1) return { code: 'bad_block' };
    if (!treasure.wasBroken(data, seq, depth)) return { code: 'not_broken' };
    if (done.get(userId, seed, seq) || (last && seq < last.seq)) return { code: 'already' };
    // Même descente que le dernier lot : profondeur croissante, au plus un mètre par numéro
    if (last && last.season_id === season.id && last.depth < data.depth && (depth <= last.depth || seq - last.seq < depth - last.depth)) return { code: 'already' };
    if (depth > accepted || nth >= valid) return { code: 'not_validated', keep: true };
    const rarity = treasure.chestRarity(data, seq, depth, hint);
    if (!rarity) return { code: 'not_chest' };
    const items = rollLot(lots[rarity], seed, seq);
    if (!items.length) return { code: 'no_lot' };
    add.run(userId, season.id, seed, seq, depth, rarity, JSON.stringify(items), ++nth, version);
    for (const i of items) monuments.adjustStock('real', userId, i.item, i.qty, { kind: 'mined_chest', ref: `chest:${seed}:${seq}` });
    last = { seq, depth, season_id: season.id };
    return { items };
  };

  const keep = [];
  for (const claim of list) {
    // Un coffre pas encore validé garde sa place : les suivants attendent aussi, sinon il passerait pour déjà payé
    const r = keep.length ? { code: 'not_validated', keep: true } : judge(claim);
    if (r.keep) keep.push(claim);
    out.results.push({ seq: claim.seq, ...r });
  }
  if (keep.length) data.lotClaims = keep;
  const refused = out.results.filter(r => r.code && !r.keep && r.code !== 'no_lot');
  if (refused.length) db.logUserEvent(userId, 'mine_lot_refused', { refused: refused.slice(0, 10) });
  return out;
}

/** Derniers coffres de la mine et leur lot, du plus récent au plus ancien. */
const history = userId => conn().prepare('SELECT rarity, depth, items, created_at at FROM mine_chest_lots WHERE user_id = ? ORDER BY id DESC LIMIT ?').all(userId, HISTORY)
  .map(r => ({ ...r, at: `${r.at.replace(' ', 'T')}Z`, items: JSON.parse(r.items) }));

/** GET /api/me/chest/lots ; la réclamation passe par POST /api/me/chest/claim (mineLoot.js). */
function register(app, { limit }) {
  app.get('/api/me/chest/lots', limit.profile, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!req.session.userId) return res.status(401).json({ error: 'Non connecté.' });
    try { return res.json({ lots: history(req.session.userId) }); } catch (err) { console.error('[GET /api/me/chest/lots]', err); return res.status(500).json({ error: 'Erreur serveur.' }); }
  });
}

module.exports = { init, register, claimInto, rollLot, history };
