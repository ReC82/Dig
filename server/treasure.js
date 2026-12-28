'use strict';
/**
 * treasure.js — Amélioration de la semaine « Trésors » (#147, GO du propriétaire du 28/12/2026) : multiplie les PIÈCES des coffres
 * trouvés en minant, et rien d'autre.
 *
 *   - NIVEAU acheté en pièces, débité par le serveur dans la sauvegarde ; prix, multiplicateurs et profondeurs requises viennent du
 *     barème publié des améliorations (#69, upgradeCatalog « treasure »). Journal `treasure_buys` en ajout seul, par saison : une
 *     nouvelle saison n'a aucun achat, donc ×1. Niveau retenu = min(sauvegarde, dernier achat) : une sauvegarde falsifiée ne donne rien.
 *   - COFFRE : le navigateur crédite le tirage de base comme avant et note seulement { numéro du bloc, profondeur } dans
 *     `treasureClaims` de la sauvegarde. Le serveur rejoue lui-même le tirage (graine de la sauvegarde, catalogue et tables publiés) :
 *     bloc bien coffre, ligne bien « pièces », montant exact. Il crédite base × (multiplicateur − 1). Aucun montant du client n'est lu.
 *   - UNE FOIS par bloc : index unique (compte, graine, numéro) et numéros strictement croissants, dans la même transaction que le crédit.
 *   - Multiplicateur du niveau possédé quand le bloc est apparu ou pendant qu'il était à l'écran (`at_seq`) : un achat ne vaut jamais
 *     pour un coffre déjà ouvert.
 *   - Coffres de la BOUTIQUE jamais concernés : tirés par chestShop.js, ils n'ont pas de numéro de bloc.
 *   - Reliques, boosts, fragments et probabilités inchangés ; ni Sac, ni Cœur d'or, ni boost ne s'appliquent à ces pièces.
 */
const db      = require('./db');
const Wallet  = require('./wallet');
const { MINED_CHEST_BLOCKS } = require('./chestVisuals');

const conn = () => db.getDb();
const ID = 'treasure';
const MAX_PENDING = 100;
const BOOSTED = new Set(['rare', 'epique', 'legendaire']);   // Blocks._BOOSTED_RARITIES
const CHESTS = new Map(MINED_CHEST_BLOCKS.map(b => [b.id, b.rarity]));
const _nat = v => (Number.isSafeInteger(v) && v >= 0 ? v : 0);

class TreasureError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS treasure_buys (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      season_id  INTEGER NOT NULL,
      level      INTEGER NOT NULL CHECK (level > 0),
      cost       INTEGER NOT NULL CHECK (cost >= 0),
      kind       TEXT    NOT NULL CHECK (kind IN ('buy', 'guest')),
      at_seq     INTEGER NOT NULL,
      depth      INTEGER NOT NULL,
      version    INTEGER NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_treasure_buys_user ON treasure_buys (user_id, season_id, id);
    CREATE TABLE IF NOT EXISTS treasure_bonuses (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      season_id  INTEGER NOT NULL,
      seed       INTEGER NOT NULL,
      seq        INTEGER NOT NULL,
      depth      INTEGER NOT NULL,
      rarity     TEXT    NOT NULL,
      base       INTEGER NOT NULL CHECK (base >= 0),
      level      INTEGER NOT NULL,
      mult       INTEGER NOT NULL CHECK (mult > 1),
      bonus      INTEGER NOT NULL CHECK (bonus >= 0),
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_treasure_bonuses_block ON treasure_bonuses (user_id, seed, seq);
    CREATE INDEX IF NOT EXISTS idx_treasure_bonuses_season ON treasure_bonuses (season_id, user_id);
    CREATE TRIGGER IF NOT EXISTS trg_treasure_buys_no_update BEFORE UPDATE ON treasure_buys
      BEGIN SELECT RAISE(ABORT, 'treasure_buys est en ajout seul (#147)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_treasure_bonuses_no_update BEFORE UPDATE ON treasure_bonuses
      BEGIN SELECT RAISE(ABORT, 'treasure_bonuses est en ajout seul (#147)'); END;
  `);
}

// ── Barème et niveau ─────────────────────────────────────────────────────────

const _catalog = () => require('./upgradeCatalog');
/** Barème en vigueur et suspensions (#69). */
function scale() {
  const c = _catalog(), pub = c.getPublished();
  const u = pub.upgrades.find(x => x.id === ID);
  const ctl = c.getControls()[ID] ?? {};
  return { ...u, version: pub.version, closed: !!(ctl.purchases || ctl.hidden), effectsOff: !!ctl.effects };
}
/** Prix réel d'un niveau : réglage global des prix d'améliorations compris (Balance.scaleUpgradeCoins). */
function costOf(u, level) {
  return Math.ceil(u.costs[level - 1] * require('./economy').getEconomy(db.getAdminConfig()).upgradeCostMultiplier);
}
const _buys = (userId, seasonId) => conn().prepare('SELECT level, at_seq FROM treasure_buys WHERE user_id = ? AND season_id = ? ORDER BY id').all(userId, seasonId);
function levelOf(data, buys) {
  return buys.length ? Math.min(_nat(data?.upgrades?.[ID]), buys[buys.length - 1].level) : 0;
}
/** Premier bloc auquel un achat s'applique : celui à l'écran, sinon (bloc détruit) le suivant. */
const _fromSeq = data => _nat(data.blockSeq) + (Number(data.block?.hp) > 0 ? 0 : 1);
const _sameSeason = (data, season) => !!season && (!Number.isSafeInteger(data?.seasonStats?.seasonId) || data.seasonStats.seasonId === season.id);
const _acceptedDepth = (userId, season) => _nat(db.getPlayerSeasonEntry(season.id, userId)?.max_depth);

/**
 * Sauvegarde d'un onglet d'avant #147 (clé absente, jamais 0) : le niveau payé cette saison est conservé. Une remise à zéro écrit
 * toujours `treasure: 0`.
 */
function mergeInto(userId, data) {
  if (!data?.upgrades || typeof data.upgrades !== 'object' || data.upgrades[ID] !== undefined) return;
  const season = db.getActiveSeason();
  if (!_sameSeason(data, season)) return;
  const buys = _buys(userId, season.id);
  if (buys.length) data.upgrades[ID] = buys[buys.length - 1].level;
}

/** Achète le niveau suivant dans la sauvegarde `data` (transaction de l'appelant). */
function buyInto(userId, data, { level, coins } = {}) {
  const season = db.getActiveSeason();
  if (!_sameSeason(data, season)) throw new TreasureError(409, 'La saison vient de changer : recharge la page.', 'season');
  const u = scale();
  const catalog = () => _catalog().publicCatalog();
  if (u.closed) throw new TreasureError(409, 'Achats suspendus pour le moment.', 'suspended', { catalog: catalog() });
  const cur = levelOf(data, _buys(userId, season.id));
  if (level !== cur + 1) throw new TreasureError(409, 'Ton niveau a changé : vérifie puis réessaie.', 'level_changed', { level: cur });
  if (level > u.maxLevel) throw new TreasureError(409, 'Niveau maximum atteint.', 'max', { level: cur });
  const cost = costOf(u, level), need = u.depths[level - 1];
  if (coins !== cost) throw new TreasureError(409, 'Le prix vient de changer : vérifie puis réessaie.', 'stale_price', { catalog: catalog() });
  const depth = Math.min(_nat(data.depth), _acceptedDepth(userId, season));
  if (depth < need) throw new TreasureError(409, `Atteins d'abord ${need} m cette saison.`, 'depth', { need });
  if (!Wallet.debit(data, cost)) throw new TreasureError(409, 'Pas assez de pièces.', 'funds');
  data.upgrades = { ...(data.upgrades ?? {}), [ID]: level };
  data.stats = { ...(data.stats ?? {}), totalUpgradesBought: _nat(data.stats?.totalUpgradesBought) + 1 };
  conn().prepare("INSERT INTO treasure_buys (user_id, season_id, level, cost, kind, at_seq, depth, version) VALUES (?, ?, ?, ?, 'buy', ?, ?, ?)")
    .run(userId, season.id, level, cost, _fromSeq(data), _nat(data.depth), u.version);
  db.logUserEvent(userId, 'treasure_buy', { level, cost, depth: data.depth });
  return { level, cost };
}

/** Partie invitée rattachée au compte (#95) : niveau conservé, dans la limite des profondeurs requises. */
function importGuest(userId, data) {
  const want = _nat(data?.upgrades?.[ID]);
  if (!want) return 0;
  const season = db.getActiveSeason(), u = scale();
  let level = Math.min(want, u.maxLevel);
  while (level > 0 && u.depths[level - 1] > _nat(data.depth)) level--;
  if (!season) level = 0;
  data.upgrades[ID] = level;
  delete data.treasureClaims;
  if (level) conn().prepare("INSERT INTO treasure_buys (user_id, season_id, level, cost, kind, at_seq, depth, version) VALUES (?, ?, ?, 0, 'guest', ?, ?, ?)")
    .run(userId, season.id, level, _fromSeq(data), _nat(data.depth), u.version);
  return level;
}

// ── Tirage rejoué (copie exacte de public/js/blocks.js et chests.js) ─────────────

/** Blocks.rng(seq, salt) : mulberry32 semé par la graine de la sauvegarde. */
function rng(seed, seq, salt) {
  let h = 2166136261 ^ seed;
  for (const ch of `${seq}:${salt}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Nature du bloc `seq` à cette profondeur : Blocks._pickType. */
function natureId(types, seed, seq, depth, luckMult) {
  const pool = types.filter(t => t.active !== false && depth >= t.minDepth)
    .map(t => ({ id: t.id, w: (t.fadeFrom != null && depth > t.fadeFrom ? t.fadeWeight : t.weight) * (BOOSTED.has(t.rarity) ? luckMult : 1) }));
  if (!pool.length) return null;
  let r = rng(seed, seq, 'type')() * pool.reduce((s, e) => s + e.w, 0);
  for (const e of pool) { r -= e.w; if (r <= 0) return e.id; }
  return pool[pool.length - 1].id;
}
/** Ligne du coffre et montant en pièces (null hors ligne « pièces ») : Chests.roll. `main` = ligne rendue à la place d'une bombe ou d'une rune. */
function rollRow(table, seed, seq, main = null) {
  const random = rng(seed, seq, 'reward:chest');
  let r = random() * table.reduce((s, e) => s + e.weight, 0);
  let row = table[table.length - 1];
  for (const e of table) { r -= e.weight; if (r <= 0) { row = e; break; } }
  const coins = row.type === 'coins' ? row : row.type === 'bomb' || row.type === 'rune' ? main : null;
  return { row, coins: coins ? coins.min + Math.floor(random() * (coins.max - coins.min + 1)) : null };
}
const rollBase = (table, seed, seq) => rollRow(table, seed, seq).coins;

/** Catalogues que la page a pu utiliser : version en vigueur, précédente, et catalogue intégré (premier bloc de la visite). */
function _catalogs() {
  const b = require('./blockCatalog'), pub = b.getPublished();
  return [pub.types, b.getVersion(pub.version - 1)?.types, b.originTypes()].filter(Array.isArray);
}
/**
 * Multiplicateurs de Chance possibles à l'apparition du bloc. Chance et Lentille fêlée ne font que monter dans la saison : le niveau
 * d'alors est au plus celui de la sauvegarde (0 = effet suspendu par le panel).
 */
function _luckMults(data) {
  const per = _catalog().getPublished().upgrades.find(x => x.id === 'luck').perLevel;
  const relic = require('./relicCatalog').getPublished().relics.filter(r => r.effect === 'luck_pct');
  let extra = [0];
  for (const r of relic) {
    const values = (r.values ?? []).slice(0, _nat(data.relics?.[r.id]));
    extra = extra.flatMap(e => [e, ...values.map(v => e + v)]);
  }
  const out = new Set();
  for (let l = Math.min(20, _nat(data.upgrades?.luck)); l >= 0; l--) for (const e of extra) out.add(1 + l * per + e);
  return [...out];
}
/**
 * Rareté du coffre au bloc `seq`, ou null si aucun tirage possible n'y donne un coffre. `hint` = coffre vu par le joueur : retenu
 * seulement s'il fait partie des tirages possibles (Chance achetée entre l'apparition du bloc et la réclamation).
 */
function chestRarity(data, seq, depth, hint = null, catalogs = _catalogs(), mults = _luckMults(data)) {
  const found = new Set();
  for (const types of catalogs) for (const m of mults) {
    const rarity = CHESTS.get(natureId(types, data.blockSeed, seq, depth, m));
    if (rarity) found.add(rarity);
  }
  return found.has(hint) ? hint : [...found][0] ?? null;
}

/**
 * Bloc réellement dépassé : chaque destruction avance d'un numéro et d'un mètre, un reroll d'un numéro seulement
 * (+ 1 : sauvegarde écrite coffre ouvert, avant l'apparition du bloc suivant).
 */
const wasBroken = (data, seq, depth) => {
  const seqNow = _nat(data.blockSeq), depthNow = _nat(data.depth);
  return seq <= seqNow && depth < depthNow && seqNow + 1 - seq >= depthNow - depth;
};
/** Multiplicateur d'un coffre payé par mineLoot.js (ligne « pièces » rendue à la place d'une bombe ou d'une rune) : 1 sans niveau. */
function multAt(userId, data, season, seq) {
  const u = scale();
  if (u.effectsOff || !_sameSeason(data, season)) return 1;
  const buys = _buys(userId, season.id), owned = buys.filter(b => b.at_seq <= seq).pop();
  const lvl = owned ? Math.min(levelOf(data, buys), owned.level) : 0;
  return lvl ? u.mults[lvl - 1] : 1;
}

// ── Bonus des coffres ouverts ────────────────────────────────────────────────────

/**
 * Traite les coffres notés dans `data.treasureClaims` et crédite leurs bonus dans `data` (transaction de l'appelant).
 * @returns {{ results: {seq, base?, mult?, bonus?, code?}[], bonus: number, level: number, changed: boolean }}
 */
function claimInto(userId, data) {
  const list = (Array.isArray(data.treasureClaims) ? data.treasureClaims : []).slice(0, MAX_PENDING)
    .filter(c => c && Number.isSafeInteger(c.seq) && Number.isSafeInteger(c.depth)).sort((a, b) => a.seq - b.seq);
  const season = db.getActiveSeason();
  const same = _sameSeason(data, season);
  const buys = season ? _buys(userId, season.id) : [];
  const level = same ? levelOf(data, buys) : 0;
  const out = { results: [], bonus: 0, level, changed: Array.isArray(data.treasureClaims) && data.treasureClaims.length > 0 };
  if (!list.length) { delete data.treasureClaims; return out; }

  const u = scale(), tables = require('./rewardTables').publicMined();
  const accepted = season ? _acceptedDepth(userId, season) : 0;
  const seed = data.blockSeed, depthNow = _nat(data.depth);
  const last = Number.isSafeInteger(seed) && season
    ? conn().prepare('SELECT seq, depth, season_id FROM treasure_bonuses WHERE user_id = ? AND seed = ? ORDER BY seq DESC LIMIT 1').get(userId, seed) : null;
  let prev = last ?? null, sameRun = !!last && last.season_id === season.id && last.depth < depthNow, catalogs = null, mults = null;
  const add = conn().prepare(`INSERT INTO treasure_bonuses (user_id, season_id, seed, seq, depth, rarity, base, level, mult, bonus)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const keep = [];

  const judge = ({ seq, depth, rarity: hint }) => {
    if (!same || !level) return { code: 'no_level' };
    if (u.effectsOff) return { code: 'suspended' };
    if (!Number.isSafeInteger(seed) || seed <= 0 || seq <= 0 || depth < 1) return { code: 'bad_block' };
    if (!wasBroken(data, seq, depth)) return { code: 'not_broken' };
    if (prev && seq <= prev.seq) return { code: 'already' };
    // Même descente que le dernier coffre payé : profondeur croissante, au plus un mètre par numéro (sauf saison ou partie repartie de 1 m)
    if (sameRun && (depth <= prev.depth || seq - prev.seq < depth - prev.depth)) return { code: 'already' };
    if (depth > accepted) return { code: 'not_validated', keep: true };
    const owned = buys.filter(b => b.at_seq <= seq).pop();
    const lvl = owned ? Math.min(level, owned.level) : 0;
    if (!lvl) return { code: 'no_level' };
    catalogs ??= _catalogs(); mults ??= _luckMults(data);
    const rarity = chestRarity(data, seq, depth, hint, catalogs, mults);
    if (!rarity) return { code: 'not_chest' };
    const base = rollBase(tables[rarity], seed, seq);
    if (base === null) return { code: 'no_coins' };
    const mult = u.mults[lvl - 1], bonus = base * (mult - 1);
    add.run(userId, season.id, seed, seq, depth, rarity, base, lvl, mult, bonus);
    prev = { seq, depth };
    sameRun = true;
    return { base, mult, bonus };
  };

  for (const c of list) {
    const r = judge(c);
    if (r.keep) { keep.push(c); }
    out.results.push({ seq: c.seq, ...r });
    out.bonus += r.bonus ?? 0;
  }
  if (keep.length) data.treasureClaims = keep; else delete data.treasureClaims;
  if (out.bonus > 0) {
    Wallet.credit(data, out.bonus);
    data.stats = { ...(data.stats ?? {}), totalCoinsEarned: (Number(data.stats?.totalCoinsEarned) || 0) + out.bonus };
  }
  const refused = out.results.filter(r => r.code && !r.keep);
  if (refused.length) db.logUserEvent(userId, 'treasure_refused', { refused: refused.slice(0, 10) });
  return out;
}

// ── Routes ───────────────────────────────────────────────────────────────────────

/** Action du joueur sur SA sauvegarde, en une transaction : appareil actif, écriture seulement si `fn` change quelque chose. */
function saveRoute(app, { playSession, notControllerBody }, path, guard, label, fn) {
  app.post(path, guard, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const userId = req.session.userId, { controllerId } = req.body ?? {};
      if (!userId) return res.status(401).json({ error: 'Non connecté.' });
      if (controllerId !== undefined && !playSession.isValidControllerId(controllerId)) return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
      const out = db.runTransaction(() => {
        if (!playSession.mayWrite(userId, controllerId)) return { notController: true };
        const row = db.getUserSave(userId);
        if (!row) throw new TreasureError(404, 'Sauvegarde introuvable : joue quelques blocs puis réessaie.', 'no_save');
        const data = JSON.parse(row.data);
        const r = fn(userId, data, req.body ?? {});
        // Réponse perdue en route : la page doit reprendre cette sauvegarde, pas la prendre pour son propre envoi et l'écraser
        // (main.js _handleSaveConflict compare lastSaveTime)
        if (r.changed !== false && Number.isSafeInteger(data.lastSaveTime)) data.lastSaveTime += 1;
        const revision = r.changed === false ? row.version : db.upsertUserSave(userId, JSON.stringify(data)).version;
        return { ok: true, ...r, revision };
      });
      if (out.notController) return res.status(409).json(notControllerBody(userId));
      res.json(out);
    } catch (err) {
      if (err instanceof TreasureError) return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}) });
      console.error(`[POST ${path}] ${label}`, err);
      res.status(500).json({ error: 'Erreur serveur.' });
    }
  });
}

/**
 * POST /api/me/treasure/buy   { level, coins, controllerId }  niveau visé et prix affiché
 * POST /api/me/treasure/claim { controllerId }                coffres notés dans la sauvegarde qui vient d'être envoyée
 */
function register(app, deps) {
  saveRoute(app, deps, '/api/me/treasure/buy', deps.limit.shop, 'achat', buyInto);
  saveRoute(app, deps, '/api/me/treasure/claim', deps.limit.chest, 'coffres', claimInto);
}

module.exports = { TreasureError, init, register, saveRoute, scale, costOf, levelOf, mergeInto, buyInto, importGuest, claimInto, chestRarity, natureId, rollBase, rollRow, rng, wasBroken, multAt };
