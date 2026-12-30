'use strict';
/**
 * seals.js — Sceaux de maîtrise : trouver, apprendre, choisir (#232, GO du propriétaire du 29/12/2026).
 *
 *   - DÉCOUVERTE : un seul jet de la famille par bloc ordinaire fini à la main et validé (creatures.ordinaryProgress, même preuve que les œufs cachés
 *     #225, curseur propre : aucun autre tirage n'est lu, décalé ni réduit). Jamais un bloc légendaire (déjà tiré par les fossiles #177), l'Auto-Dig,
 *     une bombe, une rune ou la Rage. Plafond par jour. Le PREMIER sceau est garanti une fois par compte à `intro.depth` m de profondeur validée,
 *     rétroactif. Aucune saison : stock et savoir sont permanents.
 *   - STOCK : vraies unités (doublons compris), mouvements en ajout seul dans `seal_ledger`, avec la provenance d'une trouvaille.
 *   - APPRENTISSAGE : confirmé par le joueur, consomme UN sceau, définitif pour ce Digling. Refus sans débit : déjà connu, incompatible, niveau
 *     trop bas, occupé, stock vide. Rien n'est retiré du talent natal, de l'XP ni du niveau.
 *   - CAPACITÉ ACTIVE : une seule, natale (null) ou apprise ; gratuite à changer, sauf en combat, en expédition ou au camp. Figée au départ du
 *     combat (wildCave.js) avec ses effets : le navigateur n'envoie jamais de valeur. `abilityOf` = même contrat pour tout futur mode PvE.
 *   - EMPLACEMENTS (#255) : attaque et protection spéciales (`seal_slots`) s'ajoutent au talent actif (`seal_active`, inchangé). Une compétence n'occupe qu'un
 *     emplacement : la choisir ailleurs la déplace. Les six sceaux de #232 restent aussi acceptés comme talent. `loadoutOf` = tout ce qu'un combat fige.
 *   - CATALOGUE réglable (#255) : effets, recharge, affinités, rareté, poids, niveau ; version et journal à chaque changement, aperçu sans enregistrer.
 *   - REVENTE : au jeu, contre des pièces, prix affiché = prix payé, sans multiplicateur. Ni gemmes, ni fragments, ni argent réel ; pas d'achat.
 *   - DRAPEAU `seals` (#131) : OFF = ni trouvaille, ni apprentissage, ni revente, et tous les combats suivants utilisent le talent natal ; stock,
 *     compétences apprises et choix sont conservés. Privé/pilote : RÉEL pour les comptes listés (comme `leather`).
 * Aucun effet sur le minage, le classement, l'XP ou le butin.
 */
const crypto    = require('crypto');
const db        = require('./db');
const previews  = require('./previews');
const creatures = require('./creatures');
const Wallet    = require('./wallet');
const Combat    = require('./wildCaveCombat');
const { SEALS, KINDS, DECIMALS, RARITIES, DEFAULTS, LIMITS } = require('./sealData');

const conn = () => db.getDb();
const KEY = 'seals', BY_ID = new Map(SEALS.map(s => [s.id, s]));
/** Emplacements d'un Digling et champ correspondant du combat (wildCaveCombat.js). */
const SLOTS = ['attack', 'guard', 'talent'], FIELD = { attack: 'strike', guard: 'cover', talent: 'ability' };
/** Emplacements permis à un sceau, le sien d'abord. */
const slotsOf = x => (x.kind === 'support' ? ['talent'] : x.legacy ? [x.kind, 'talent'] : [x.kind]);
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); };

class SealError extends Error {
  constructor(status, message, code, extra = null) { super(message); this.status = status; this.code = code; this.extra = extra; }
}

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS seal_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS seal_stock (
      user_id INTEGER NOT NULL,
      seal_id TEXT    NOT NULL,
      qty     INTEGER NOT NULL CHECK (qty >= 0),
      PRIMARY KEY (user_id, seal_id)
    );
    CREATE TABLE IF NOT EXISTS seal_ledger (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      seal_id    TEXT    NOT NULL,
      delta      INTEGER NOT NULL CHECK (delta != 0),
      kind       TEXT    NOT NULL,
      ref        TEXT    NOT NULL,
      details    TEXT,
      created_ms INTEGER NOT NULL,
      UNIQUE (kind, ref)
    );
    CREATE INDEX IF NOT EXISTS idx_seal_ledger_user ON seal_ledger (user_id, id);
    CREATE TABLE IF NOT EXISTS seal_discoveries (
      user_id  INTEGER NOT NULL,
      seal_id  TEXT    NOT NULL,
      found_ms INTEGER NOT NULL,
      seen_ms  INTEGER,
      PRIMARY KEY (user_id, seal_id)
    );
    CREATE TABLE IF NOT EXISTS seal_cursors (
      user_id       INTEGER PRIMARY KEY,
      last_manual   INTEGER NOT NULL,
      last_ordinary INTEGER,
      last_fossil   INTEGER,
      last_depth    INTEGER NOT NULL,
      season_id     INTEGER,
      blocks        INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS seal_skills (
      creature_uuid TEXT    NOT NULL,
      seal_id       TEXT    NOT NULL,
      user_id       INTEGER NOT NULL,
      learned_ms    INTEGER NOT NULL,
      PRIMARY KEY (creature_uuid, seal_id)
    );
    CREATE TABLE IF NOT EXISTS seal_active (
      creature_uuid TEXT PRIMARY KEY,
      seal_id       TEXT
    );
    CREATE TABLE IF NOT EXISTS seal_slots (
      creature_uuid TEXT NOT NULL,
      slot          TEXT NOT NULL CHECK (slot IN ('attack', 'guard')),
      seal_id       TEXT NOT NULL,
      PRIMARY KEY (creature_uuid, slot),
      UNIQUE (creature_uuid, seal_id)
    );
    CREATE TABLE IF NOT EXISTS seal_ops (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      request_id TEXT    NOT NULL,
      kind       TEXT    NOT NULL,
      payload    TEXT    NOT NULL,
      result     TEXT    NOT NULL,
      created_ms INTEGER NOT NULL,
      UNIQUE (user_id, request_id)
    );
    CREATE TRIGGER IF NOT EXISTS trg_seal_ledger_no_update BEFORE UPDATE ON seal_ledger BEGIN SELECT RAISE(ABORT, 'seal_ledger est en ajout seul (#232)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_seal_ledger_no_delete BEFORE DELETE ON seal_ledger BEGIN SELECT RAISE(ABORT, 'seal_ledger est en ajout seul (#232)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_seal_skills_no_update BEFORE UPDATE ON seal_skills BEGIN SELECT RAISE(ABORT, 'Compétence apprise définitive (#232)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_seal_skills_no_delete BEFORE DELETE ON seal_skills BEGIN SELECT RAISE(ABORT, 'Compétence apprise définitive (#232)'); END;
  `);
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** Ouvert à ce compte : drapeau ET Diglings réels. */
function open(userId) { try { return previews.access(KEY, userId).allowed === true && creatures.realAccess(userId); } catch (_) { return false; } }
function _must(userId) { if (!open(userId)) throw new SealError(404, 'Fonctionnalité indisponible.', 'preview_off'); }

function settings() { return require('./viewCache').once('seals', _settings); }   // relu à chaque vue, une seule fois par vue
function _settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM seal_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {}) || {};
  return {
    intro: { ...DEFAULTS.intro, ...d.intro },
    drop: { ...DEFAULTS.drop, ...d.drop, chances: { ...DEFAULTS.drop.chances, ...d.drop?.chances }, minDepth: { ...DEFAULTS.drop.minDepth, ...d.drop?.minDepth } },
    prices: { ...DEFAULTS.prices, ...d.prices },
    seals: Object.fromEntries(SEALS.map(s => { const x = d.seals?.[s.id] ?? {}; return [s.id, { enabled: x.enabled ?? true, minLevel: x.minLevel ?? s.minLevel, types: x.types !== undefined ? x.types : s.types, rarity: x.rarity ?? s.rarity, weight: x.weight ?? s.weight, effect: { ...s.effect, ...x.effect } }]; })),
    version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null,
  };
}
/** Sceau du catalogue avec ses réglages en vigueur. */
const _live = (id, s = settings()) => { const b = BY_ID.get(id); return b && { ...b, ...s.seals[id] }; };
const _audit = (action, details, actor) => conn().prepare('INSERT INTO creature_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor ?? null);

/** `dryRun` : contrôle et chiffre les réglages sans rien enregistrer. */
function updateSettings(input = {}, { actor = 'admin', dryRun = false } = {}) {
  const was = settings(), next = settings();
  const bad = m => { throw new SealError(400, m, 'bad_setting'); };
  const num = (v, [lo, hi], label, whole = true) => { if (typeof v !== 'number' || !Number.isFinite(v) || (whole && !Number.isInteger(v)) || v < lo || v > hi) bad(`${label} : ${whole ? 'entier' : 'nombre'} entre ${lo} et ${hi}.`); return v; };
  const flag = (v, label) => { if (typeof v !== 'boolean') bad(`${label} : oui ou non.`); return v; };
  if (input.intro?.enabled !== undefined) next.intro.enabled = flag(input.intro.enabled, 'Premier sceau');
  if (input.intro?.depth !== undefined) next.intro.depth = num(input.intro.depth, LIMITS.depth, 'Premier sceau, profondeur');
  if (input.drop?.enabled !== undefined) next.drop.enabled = flag(input.drop.enabled, 'Trouvailles');
  if (input.drop?.dailyMax !== undefined) next.drop.dailyMax = num(input.drop.dailyMax, LIMITS.dailyMax, 'Trouvailles par jour');
  if (input.drop?.fitBoost !== undefined) next.drop.fitBoost = num(input.drop.fitBoost, LIMITS.fitBoost, 'Priorité aux sceaux utiles', false);
  for (const r of RARITIES) {
    if (input.drop?.chances?.[r] !== undefined) next.drop.chances[r] = num(input.drop.chances[r], LIMITS.chance, `Chance ${r}`);
    if (input.drop?.minDepth?.[r] !== undefined) next.drop.minDepth[r] = num(input.drop.minDepth[r], LIMITS.minDepth, `Profondeur ${r}`);
    if (input.prices?.[r] !== undefined) next.prices[r] = num(input.prices[r], LIMITS.price, `Prix ${r}`);
  }
  for (const [id, x] of Object.entries(input.seals ?? {})) {
    const cur = next.seals[id], base = BY_ID.get(id);
    if (!base || !x || typeof x !== 'object') bad(`Sceau inconnu : ${id}.`);
    if (x.enabled !== undefined) cur.enabled = flag(x.enabled, id);
    if (x.minLevel !== undefined) cur.minLevel = num(x.minLevel, LIMITS.minLevel, `${id}, niveau`);
    if (x.weight !== undefined) cur.weight = num(x.weight, LIMITS.weight, `${id}, poids`, false);
    if (x.rarity !== undefined) { if (!RARITIES.includes(x.rarity)) bad(`${id} : rareté inconnue.`); cur.rarity = x.rarity; }
    if (x.types !== undefined) {
      const known = creatures.types().map(t => t.id);
      if (x.types !== null && (!Array.isArray(x.types) || !x.types.length || !x.types.every(t => known.includes(t)))) bad(`${id} : affinités inconnues (vide = toutes).`);
      cur.types = x.types && known.filter(t => x.types.includes(t));
    }
    for (const [k, v] of Object.entries(x.effect ?? {})) {
      if (!(k in base.effect)) bad(`${id} : effet inconnu « ${k} ».`);   // un réglage ajuste l'effet du sceau, il n'en change pas la nature
      cur.effect[k] = num(v, LIMITS.effect[k], `${id}, ${k}`, !DECIMALS.includes(k));
    }
    const e = cur.effect;   // jamais de protection ni de renvoi sans pause
    if (Math.max(e.wardTurns ?? 0, e.thornsTurns ?? 0) > e.cooldown) bad(`${id} : la recharge doit durer au moins autant que l'effet.`);
  }
  const data = s => JSON.stringify({ intro: s.intro, drop: s.drop, prices: s.prices, seals: s.seals });
  if (dryRun) return { changed: false, preview: previewOf(next) };
  if (data(was) === data(next)) return { changed: false };
  db.runTransaction(() => {
    conn().prepare(`INSERT INTO seal_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_at = datetime('now'), updated_by = excluded.updated_by`).run(data(next), actor);
    _audit('seal_settings', { from: _json(data(was)), to: _json(data(next)) }, actor);
  });
  return { changed: true };
}

// ── Stock ────────────────────────────────────────────────────────────────────────

const stockOf = (userId, sealId) => conn().prepare('SELECT qty FROM seal_stock WHERE user_id = ? AND seal_id = ?').get(userId, sealId)?.qty ?? 0;
/** Seule écriture du stock, dans la transaction de l'appelant. `ref` unique par nature : un mouvement rejoué échoue au lieu de doubler. */
function _move(userId, sealId, delta, kind, ref, details = null) {
  const after = stockOf(userId, sealId) + delta;
  if (after < 0) throw new SealError(409, 'Tu n\'as plus ce sceau.', 'no_stock');
  conn().prepare('INSERT INTO seal_ledger (user_id, seal_id, delta, kind, ref, details, created_ms) VALUES (?, ?, ?, ?, ?, ?, ?)').run(userId, sealId, delta, kind, ref, details ? JSON.stringify(details) : null, _now());
  conn().prepare('INSERT INTO seal_stock (user_id, seal_id, qty) VALUES (?, ?, ?) ON CONFLICT(user_id, seal_id) DO UPDATE SET qty = excluded.qty').run(userId, sealId, after);
  return after;
}
/** Donne un sceau (trouvaille, cadeau d'introduction, future récompense de survie). Renvoie { sealId, qty, first }. */
function grant(userId, sealId, kind, ref, details = null) {
  if (!BY_ID.has(sealId)) throw new SealError(400, 'Sceau inconnu.', 'bad_seal');
  const qty = _move(userId, sealId, 1, kind, ref, details);
  const first = conn().prepare('INSERT OR IGNORE INTO seal_discoveries (user_id, seal_id, found_ms) VALUES (?, ?, ?)').run(userId, sealId, _now()).changes === 1;
  try { db.logUserEvent(userId, 'seal_found', { seal: sealId, kind, qty, ...(details ?? {}) }); } catch (_) { /* journal facultatif */ }
  return { sealId, qty, first, names: BY_ID.get(sealId).names };
}

// ── Découverte ───────────────────────────────────────────────────────────────────

/** Un jet pour un bloc à `depth` m : identifiant du sceau, ou null. `drop` : settings().drop ; `list` : sceaux ouverts ; `weightOf` : part de chacun DANS sa rareté. */
function roll(drop, list, depth, rand = Math.random, weightOf = x => x.weight ?? 1) {
  const u = rand() * 1_000_000;
  let sum = 0;
  for (const r of [...RARITIES].reverse()) {
    if (depth < drop.minDepth[r]) continue;
    const pool = list.filter(s => s.rarity === r && (s.weight ?? 1) > 0);
    if (!pool.length) continue;
    sum += drop.chances[r];
    if (u >= sum) continue;
    const w = pool.map(weightOf);
    let left = rand() * w.reduce((a, n) => a + n, 0);
    for (let i = 0; i < pool.length; i++) { left -= w[i]; if (left < 0) return pool[i].id; }
    return pool[pool.length - 1].id;
  }
  return null;
}
/** Poids d'un sceau pour ce joueur : multiplié si l'un de ses Diglings a la bonne affinité et ne le connaît pas encore. Sans Digling : poids simples. */
function _weights(userId, boost) {
  let pets = null;
  return x => {
    pets ??= _pets(userId).map(p => ({ typeId: creatures.speciesView(p.species_id, false)?.typeId ?? null, learned: _learned(p.uuid) }));
    return x.weight * (pets.some(p => (!x.types || x.types.includes(p.typeId)) && !p.learned.includes(x.id)) ? boost : 1);
  };
}
const _pets = userId => conn().prepare("SELECT uuid, species_id, level, nickname FROM creatures WHERE owner_id = ? AND scope = 'real' AND test = 0 AND retired_at IS NULL ORDER BY hatched_at DESC, uuid").all(userId);
/** Jour civil de Bruxelles : plafond de trouvailles. */
const _day = ms => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Brussels' });

/** Après une sauvegarde acceptée. Renvoie les sceaux reçus : [{ sealId, qty, first }]. */
function onSave(userId, { seasonStats = null, rand = Math.random } = {}) {
  if (!open(userId)) return [];
  const s = settings(), on = SEALS.map(x => _live(x.id, s)).filter(x => x.enabled);
  return db.runTransaction(() => {
    const out = [], nowMs = _now(), hold = !!creatures.antibotHold(userId, nowMs);
    if (s.intro.enabled && !hold && s.seals[s.intro.sealId]?.enabled && !conn().prepare("SELECT 1 FROM seal_ledger WHERE kind = 'intro' AND ref = ?").get(String(userId))) {
      const record = creatures.depthRecord(userId);
      if (record >= s.intro.depth) out.push(grant(userId, s.intro.sealId, 'intro', String(userId), { depth: s.intro.depth, record }));
    }
    if (!s.drop.enabled || !creatures.ordinaryOpen()) return out;
    const cur = conn().prepare('SELECT * FROM seal_cursors WHERE user_id = ?').get(userId), minDepth = Math.min(...Object.values(s.drop.minDepth));
    const p = creatures.ordinaryProgress(userId, seasonStats, cur, minDepth);
    if (p.pending) return out;
    conn().prepare(`INSERT INTO seal_cursors (user_id, last_manual, last_ordinary, last_fossil, last_depth, season_id, blocks) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET last_manual = excluded.last_manual, last_ordinary = excluded.last_ordinary, last_fossil = excluded.last_fossil, last_depth = excluded.last_depth,
        season_id = excluded.season_id, blocks = seal_cursors.blocks + excluded.blocks`).run(userId, p.manual, p.ordinary, p.fossil, p.depth, p.season, hold ? 0 : p.blocks);
    if (hold) return out;
    const today = _day(nowMs);
    let left = s.drop.dailyMax - conn().prepare("SELECT created_ms t FROM seal_ledger WHERE user_id = ? AND kind = 'mine' AND created_ms > ?").all(userId, nowMs - 26 * 3_600_000).filter(r => _day(r.t) === today).length;
    const weightOf = _weights(userId, s.drop.fitBoost);
    for (let i = 0; i < p.blocks && left > 0; i++) {
      const depth = Math.max(1, p.depth - p.blocks + i), id = roll(s.drop, on, depth, rand, weightOf);
      if (!id) continue;
      out.push(grant(userId, id, 'mine', crypto.randomUUID(), { depth, seasonId: p.season })); left--;
    }
    return out;
  });
}

// ── Apprentissage et capacité active ─────────────────────────────────────────────

const _learned = uuid => conn().prepare('SELECT seal_id FROM seal_skills WHERE creature_uuid = ? ORDER BY learned_ms, seal_id').all(uuid).map(r => r.seal_id).filter(id => BY_ID.has(id));
const _activeId = uuid => conn().prepare('SELECT seal_id FROM seal_active WHERE creature_uuid = ?').get(uuid)?.seal_id ?? null;
/** Raison d'attente d'un Digling : 'fight' | 'away' | 'camp' | null. */
function _busy(uuid) {
  const now = _now();
  try { if (require('./creatureExplore').inCave(uuid)) return 'fight'; } catch (_) { /* combats absents */ }   // grottes et survie (#245)
  try { if (require('./creatureExplore').isAway(uuid, now)) return 'away'; } catch (_) { /* expéditions absentes */ }
  try { if (require('./training').busyMs(uuid, now) > 0) return 'camp'; } catch (_) { /* camp absent */ }
  return null;
}
/** Pourquoi ce Digling ne peut pas apprendre ce sceau : 'known' | 'type' | 'level' | null. */
function unfit(seal, s, { typeId, level, learned }) {
  if (learned.includes(seal.id)) return 'known';
  const types = s.seals[seal.id].types;
  if (types && !types.includes(typeId)) return 'type';
  return level < s.seals[seal.id].minLevel ? 'level' : null;
}
/** Choix enregistrés : { attack, guard, talent }, null = action de base ou talent natal. */
function _slots(uuid) {
  const out = { attack: null, guard: null, talent: _activeId(uuid) };
  for (const r of conn().prepare('SELECT slot, seal_id FROM seal_slots WHERE creature_uuid = ?').all(uuid)) out[r.slot] = r.seal_id;
  return out;
}
/**
 * Compétences choisies, pour un combat PvE, à figer au départ avec leurs effets : { ability?, strike?, cover?, sealsVersion } ; un emplacement absent = coup normal,
 * garde normale ou talent natal. Jamais deux fois la même.
 */
function loadoutOf(uuid) {
  const row = conn().prepare('SELECT owner_id FROM creatures WHERE uuid = ?').get(uuid);
  if (!row || !open(row.owner_id)) return {};
  const s = settings(), known = _learned(uuid), at = _slots(uuid), used = new Set(), out = {};
  for (const slot of ['talent', 'attack', 'guard']) {
    const id = at[slot], x = id && BY_ID.get(id);
    if (!x || used.has(id) || !s.seals[id].enabled || !known.includes(id) || !slotsOf(x).includes(slot)) continue;
    used.add(id); out[FIELD[slot]] = { id, ...s.seals[id].effect };
  }
  return used.size ? { ...out, sealsVersion: s.version } : {};
}
/** Talent appris choisi ; null = talent natal. */
const abilityOf = uuid => loadoutOf(uuid).ability ?? null;
/** Champs de combat d'un équipement, sans la version. */
const fightOf = ({ ability, strike, cover } = {}) => ({ ...(ability && { ability }), ...(strike && { strike }), ...(cover && { cover }) });
/** Nom, texte et image d'un sceau pour l'écran de combat. */
const info = id => { const s = BY_ID.get(id); return s ? { id: s.id, kind: s.kind, names: s.names, texts: s.texts, image: s.image, color: s.color, rarity: settings().seals[id].rarity } : null; };
/** Apparence des trois emplacements d'un combattant ({ ability, strike, cover } figés, ou identifiants). */
const looksOf = (me = {}) => Object.fromEntries(['ability', 'strike', 'cover'].map(k => [k, me[k] ? info(me[k].id) : null]));

/** Une demande = une clé : renvoyée, elle rend le même résultat sans rien rejouer. */
function _op(userId, kind, body, payload, fn) {
  _must(userId);
  const req = String(body?.requestId ?? '');
  if (!REQ_RE.test(req)) throw new SealError(400, 'Clé de requête invalide.', 'bad_request_id');
  const key = JSON.stringify(payload);
  return db.runTransaction(() => {
    const dup = conn().prepare('SELECT * FROM seal_ops WHERE user_id = ? AND request_id = ?').get(userId, req);
    if (dup) {
      if (dup.kind !== kind || dup.payload !== key) throw new SealError(409, 'Clé de requête déjà utilisée pour une autre action.', 'request_reused');
      return { duplicate: true, result: _json(dup.result, {}) };
    }
    const result = fn(req);
    conn().prepare('INSERT INTO seal_ops (user_id, request_id, kind, payload, result, created_ms) VALUES (?, ?, ?, ?, ?, ?)').run(userId, req, kind, key, JSON.stringify(result), _now());
    return { duplicate: false, result };
  });
}
function _mine(userId, uuid) {
  const c = conn().prepare("SELECT uuid, species_id, level FROM creatures WHERE uuid = ? AND owner_id = ? AND scope = 'real' AND test = 0 AND retired_at IS NULL").get(uuid, userId);
  if (!c) throw new SealError(404, 'Créature introuvable.', 'not_found');
  return { uuid: c.uuid, level: c.level, typeId: creatures.speciesView(c.species_id, false)?.typeId ?? null, learned: _learned(c.uuid) };
}
const BUSY = { fight: 'Ton Digling est au combat.', away: 'Ton Digling est en expédition.', camp: 'Ton Digling s\'entraîne au camp.' };
const _free = uuid => { const b = _busy(uuid); if (b) throw new SealError(409, BUSY[b], `busy_${b}`); };

function learn(userId, body = {}) {
  const uuid = String(body.creatureUuid ?? ''), seal = BY_ID.get(String(body.sealId ?? ''));
  if (!seal) throw new SealError(400, 'Sceau inconnu.', 'bad_seal');
  return _op(userId, 'learn', body, { uuid, seal: seal.id }, req => {
    const s = settings(), c = _mine(userId, uuid), why = unfit(seal, s, c);
    if (!s.seals[seal.id].enabled) throw new SealError(409, 'Ce sceau est en pause.', 'seal_off');
    if (why === 'known') throw new SealError(409, 'Il connaît déjà cette compétence.', 'known');
    if (why === 'type') throw new SealError(409, 'Ce Digling ne peut pas apprendre cette compétence.', 'type');
    if (why === 'level') throw new SealError(409, `Il faut un Digling de niveau ${s.seals[seal.id].minLevel}.`, 'level');
    _free(uuid);
    const left = _move(userId, seal.id, -1, 'learn', `${uuid}:${seal.id}`, { creature: uuid, req });
    conn().prepare('INSERT INTO seal_skills (creature_uuid, seal_id, user_id, learned_ms) VALUES (?, ?, ?, ?)').run(uuid, seal.id, userId, _now());
    try { db.logUserEvent(userId, 'seal_learned', { seal: seal.id, creature: uuid, left }); } catch (_) { /* journal facultatif */ }
    return { sealId: seal.id, creatureUuid: uuid, left };
  });
}

/** Choisit la compétence d'un emplacement, ou null = action de base / talent natal. Gratuit. Sans `slot` : le talent, sinon l'emplacement du sceau. */
function equip(userId, body = {}) {
  const uuid = String(body.creatureUuid ?? ''), id = body.sealId === null ? null : String(body.sealId ?? ''), seal = BY_ID.get(id);
  if (id !== null && !seal) throw new SealError(400, 'Sceau inconnu.', 'bad_seal');
  const slot = body.slot ?? (!seal || slotsOf(seal).includes('talent') ? 'talent' : seal.kind);
  if (!SLOTS.includes(slot) || (seal && !slotsOf(seal).includes(slot))) throw new SealError(400, 'Cette compétence ne va pas à cet emplacement.', 'bad_slot');
  return _op(userId, 'equip', body, { uuid, seal: id, ...(slot === 'talent' ? {} : { slot }) }, () => {
    const c = _mine(userId, uuid), db_ = conn();
    if (id !== null && !c.learned.includes(id)) throw new SealError(409, 'Ce Digling ne connaît pas cette compétence.', 'unknown_skill');
    if (id !== null && !settings().seals[id].enabled) throw new SealError(409, 'Ce sceau est en pause.', 'seal_off');
    _free(uuid);
    if (id !== null) {   // une compétence, un emplacement : elle quitte l'ancien
      db_.prepare('DELETE FROM seal_slots WHERE creature_uuid = ? AND seal_id = ?').run(uuid, id);
      if (slot !== 'talent') db_.prepare('UPDATE seal_active SET seal_id = NULL WHERE creature_uuid = ? AND seal_id = ?').run(uuid, id);
    }
    if (slot === 'talent') db_.prepare('INSERT INTO seal_active (creature_uuid, seal_id) VALUES (?, ?) ON CONFLICT(creature_uuid) DO UPDATE SET seal_id = excluded.seal_id').run(uuid, id);
    else if (id === null) db_.prepare('DELETE FROM seal_slots WHERE creature_uuid = ? AND slot = ?').run(uuid, slot);
    else db_.prepare('INSERT INTO seal_slots (creature_uuid, slot, seal_id) VALUES (?, ?, ?) ON CONFLICT(creature_uuid, slot) DO UPDATE SET seal_id = excluded.seal_id').run(uuid, slot, id);
    return { sealId: id, creatureUuid: uuid, slot };
  });
}

// ── Revente ──────────────────────────────────────────────────────────────────────

/** Revend `qty` sceaux au jeu. `unitCoins` : prix vu par le joueur, refusé s'il a changé. Stock et portefeuille : même transaction. */
function sell(userId, body = {}, { mayWrite = () => true } = {}) {
  const seal = BY_ID.get(String(body.sealId ?? '')), qty = Number(body.qty), seen = Number(body.unitCoins);
  if (!seal) throw new SealError(400, 'Sceau inconnu.', 'bad_seal');
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > 1000) throw new SealError(400, 'Quantité invalide.', 'bad_qty');
  const r = _op(userId, 'sell', body, { seal: seal.id, qty, unit: seen }, req => {
    if (!mayWrite()) throw new SealError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const unit = (x => x.prices[x.seals[seal.id].rarity])(settings());
    if (unit !== seen) throw new SealError(409, 'Le prix a changé : vérifie-le avant de confirmer.', 'price_changed', { unitCoins: unit });
    if (unit <= 0) throw new SealError(409, 'Ce sceau ne se revend pas.', 'not_sellable');
    const save = db.getUserSave(userId), data = _json(save?.data, null);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new SealError(409, 'Joue d\'abord quelques blocs.', 'no_save');
    const left = _move(userId, seal.id, -qty, 'sell', `${userId}:${req}`, { unit, total: unit * qty }), w = Wallet.read(data);
    Wallet.write(data, w.cents + unit * qty * 100, w.sub);
    db.upsertUserSave(userId, JSON.stringify(data));
    try { db.logUserEvent(userId, 'seal_sold', { seal: seal.id, qty, coins: unit * qty }); } catch (_) { /* journal facultatif */ }
    return { sealId: seal.id, qty, coins: unit * qty, left };
  });
  // Solde et révision d'aujourd'hui, même pour une demande renvoyée : le navigateur se recale dessus
  const save = db.getUserSave(userId);
  return { ...r, newCoinsCents: Wallet.read(_json(save?.data, {})).cents, revision: save?.version ?? null };
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

function seen(userId, body = {}) {
  _must(userId);
  const ids = Array.isArray(body.sealIds) ? body.sealIds.map(String).filter(id => BY_ID.has(id)) : [];
  const up = conn().prepare('UPDATE seal_discoveries SET seen_ms = ? WHERE user_id = ? AND seal_id = ? AND seen_ms IS NULL');
  return { changed: db.runTransaction(() => ids.reduce((n, id) => n + up.run(_now(), userId, id).changes, 0)) > 0 };
}
/** Fiche d'un sceau : apparence, emplacements, affinités, niveau et effet réglé. */
const itemView = (id, s = settings()) => { const x = s.seals[id]; return { ...info(id), slots: slotsOf(BY_ID.get(id)), element: BY_ID.get(id).element, types: x.types, minLevel: x.minLevel, effect: x.effect, enabled: x.enabled }; };
/** Choix en vigueur d'un Digling, pour l'écran ; `active` = talent (#232). */
const picksOf = l => ({ active: l.ability?.id ?? null, slots: { attack: l.strike?.id ?? null, guard: l.cover?.id ?? null, talent: l.ability?.id ?? null } });
/**
 * Vue du joueur ; null = fermé. Un sceau jamais trouvé ne dit que sa rareté (surprise). `creatures` : par Digling, compétences apprises, choix et,
 * pour chaque sceau connu du joueur, ce qui empêche de l'apprendre.
 */
function playerView(userId) {
  if (!open(userId)) return null;
  const s = settings(), stock = new Map(conn().prepare('SELECT seal_id, qty FROM seal_stock WHERE user_id = ?').all(userId).map(r => [r.seal_id, r.qty]));
  const disc = new Map(conn().prepare('SELECT seal_id, seen_ms FROM seal_discoveries WHERE user_id = ?').all(userId).map(r => [r.seal_id, r.seen_ms]));
  const known = SEALS.filter(x => disc.has(x.id));
  const pets = _pets(userId);
  let trial = false; try { trial = require('./sealTrial').trial.allowed(userId); } catch (_) { trial = false; }
  let next = null; try { next = creatures.progressGoal(userId); } catch (_) { next = null; }
  return {
    trial, total: SEALS.length, found: known.length, introDepth: s.intro.enabled ? s.intro.depth : null, nextEggDepth: next?.depth ?? next?.minDepth ?? null,
    list: known.map(x => ({ ...itemView(x.id, s), qty: stock.get(x.id) ?? 0, price: s.prices[s.seals[x.id].rarity], seen: disc.get(x.id) != null })),
    types: creatures.types().map(t => ({ id: t.id, icon: t.icon, names: t.names })),
    unknown: SEALS.filter(x => !disc.has(x.id)).map(x => ({ rarity: s.seals[x.id].rarity })),
    creatures: Object.fromEntries(pets.map(p => {
      const sp = creatures.speciesView(p.species_id, false), c = { typeId: sp?.typeId ?? null, level: p.level, learned: _learned(p.uuid) };
      return [p.uuid, { names: p.nickname ? { fr: p.nickname, en: p.nickname } : sp.names, image: sp.image ?? null, icon: sp.icon, level: p.level, native: sp.skills.active[0]?.names ?? null, learned: c.learned, ...picksOf(loadoutOf(p.uuid)), busy: _busy(p.uuid), unfit: Object.fromEntries(known.map(x => [x.id, unfit(x, s, c)]).filter(([, w]) => w)) }];
    })),
  };
}

/** Panel : ce que donne chaque sceau pour un Digling moyen contre un coup normal, son élan, puis son coup puissant. Même moteur que les combats. */
const SAMPLE = { me: { hp: 100, atk: 12, def: 12, shield: 0, speed: 12 }, foe: { hp: 90, atk: 12, def: 10, shield: 0, speed: 10, pattern: ['strike', 'gather', 'smash', 'shell'] } };
function previewOf(s = settings()) {
  return Object.fromEntries(SEALS.map(x => {
    const slot = slotsOf(x)[0], action = slot === 'talent' ? 'skill' : slot, me = { ...SAMPLE.me, [FIELD[slot]]: { id: x.id, ...s.seals[x.id].effect } }, st = { ...Combat.begin(me, SAMPLE.foe), cooldown: 0, cds: { attack: 0, guard: 0 }, hp: 50 };
    return [x.id, SAMPLE.foe.pattern.map((intent, i) => { const f = Combat.forecast({ ...st, turn: i + 1 }, me, SAMPLE.foe), p = action === 'skill' ? f.ability : f.slots[action]; return { intent, before: f.incoming, ...p }; })];
  }));
}

function adminView() {
  const q = sql => conn().prepare(sql).all(), by = (rows, k = 'n') => Object.fromEntries(rows.map(r => [r.seal_id, r[k]]));
  const moved = kind => by(q(`SELECT seal_id, SUM(ABS(delta)) n FROM seal_ledger WHERE kind = '${kind}' GROUP BY seal_id`));
  const intro = moved('intro'), mine = moved('mine'), learned = moved('learn'), sold = moved('sell'), stock = by(q('SELECT seal_id, SUM(qty) n FROM seal_stock GROUP BY seal_id'));
  return { feature: previews.settings(KEY).mode, settings: settings(), limits: LIMITS, rarities: RARITIES, decimals: DECIMALS, types: creatures.types().map(t => ({ id: t.id, name: t.names.fr })), preview: previewOf(),
    seals: SEALS.map(x => ({ id: x.id, name: x.names.fr, kind: x.kind, rarity: settings().seals[x.id].rarity, image: x.image, stats: { intro: intro[x.id] ?? 0, mine: mine[x.id] ?? 0, learned: learned[x.id] ?? 0, sold: sold[x.id] ?? 0, stock: stock[x.id] ?? 0 } })),
    blocks: q('SELECT COALESCE(SUM(blocks), 0) n FROM seal_cursors')[0].n,
    recent: q('SELECT * FROM seal_ledger ORDER BY id DESC LIMIT 30').map(r => ({ at: new Date(r.created_ms).toISOString(), username: db.getUserById(r.user_id)?.username ?? `#${r.user_id}`, seal: BY_ID.get(r.seal_id)?.names.fr ?? r.seal_id, delta: r.delta, kind: r.kind, details: _json(r.details, null) })) };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OPENING = { id: 'issue232-seals-beta-public-2026-12-29',
  note: 'GO écrit du propriétaire du 29/12/2026 (#232) : sceaux de maîtrise, compétences apprises et choix de la capacité en bêta réelle après contrôles, sans autre validation' };
/** Ouvre en bêta réelle une seule fois, seulement si le drapeau n'a jamais été touché (un OFF du panel est respecté). */
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = previews.settings(KEY), first = s.mode === 'off' && s.updatedAt == null, actor = `décision ${d.id}`;
      if (first) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
      const out = { [KEY]: first ? 'public' : `inchangé (${s.mode})` };
      _audit('owner_decision', { id: d.id, old: s.mode, done: out }, actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_seals', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), first ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[sceaux] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[sceaux] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

module.exports = { KEY, SLOTS, KINDS, slotsOf, loadoutOf, fightOf, looksOf, itemView, picksOf, previewOf, OPENING, SealError, init, applyOpening, isPublic, open, settings, updateSettings, stockOf, grant, roll, onSave, unfit, abilityOf, info, learn, equip, sell, seen, playerView, adminView, _setNow };
