'use strict';
/**
 * magic.js — Magie du mineur (#263, GO « prototype jouable, petit périmètre, réversible » du propriétaire du 29/12/2026).
 *
 * Parcours : un fragment de grimoire remarqué en minant (profondeur déjà validée ≥ `minDepth`, donc aussi pour qui est déjà plus bas) → Atelier des
 * arcanes au village → sort appris → mana fabriqué avec des matériaux minés et des pièces → symbole Z tracé (ou 4 points) → dégâts sur le bloc.
 *
 *   - ACCÈS : drapeau `mining_magic`. Comme `rage` à ses débuts, `private` / `pilot` = RÉEL pour les seuls comptes listés. OFF : routes 404,
 *     bâtiment, mana et lot en cours conservés, minage ordinaire inchangé.
 *   - DÉGÂTS : `hits` frappes de la pioche (dégâts de base de la sauvegarde, bornés par l'anti-triche ; ni Rage, ni potion, ni souvenir, ni Auto-Dig),
 *     au plus `capPct` % des PV max du bloc et jamais plus que ses PV restants. UN sort par bloc, puis `cooldownSec` de recharge.
 *   - UN BLOC TOUCHÉ PAR LA MAGIE N'EST PLUS UN BLOC MANUEL, même fini à la main : ni classement, ni œuf, sceau, graine ou porte, ni bonus de récolte.
 *     Il garde son matériau et ses pièces ordinaires, comme un bloc de l'Auto-Dig. Le client ne le compte pas ; le serveur le retire s'il l'était
 *     (`rankDebit`). Les coups portés restent de vrais coups.
 *   - PROTÉGÉS : coffres, blocs festifs, blocs transformés par une rune, gemmes, légendaires et blocs à œuf ; jamais pendant une Rage, un duel ou une
 *     vérification anti-bot.
 *   - Serveur seul juge du symbole (public/js/spellGesture.js, même calcul que l'écran), du bloc (dernière sauvegarde), du mana et de la recharge.
 *     Débit et sort dans une transaction, idempotents par `requestId` ; `pending` rend à la page un sort payé mais pas encore affiché (coupure, F5).
 */
const db        = require('./db');
const monuments = require('./monuments');
const previews  = require('./previews');
const village   = require('./village');
const Gesture   = require('../public/js/spellGesture');

const conn = () => db.getDb();
const KEY = 'mining_magic', TYPE = 'atelier_arcanes', KIND = 'arcane', SPELL = 'breche';
const { VillageError } = village;
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const _json = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };

const IMAGES = { mana: '/assets/village/v1/mana-256.webp', fragment: '/assets/village/v1/grimoire-fragment-256.webp' };
/** Barème du prototype (tools/balance/magic-263-sim.js), réglable au panel. */
const DEFAULTS = { minDepth: 150, capacity: 20, lot: 5, minutes: 15, coins: 500, materials: { charbon: 3, minerai_fer: 1 }, mana: 5, hits: 20, capPct: 25, cooldownSec: 45 };
const LIMITS = { minDepth: [1, 100_000], capacity: [1, 1000], lot: [1, 1000], minutes: [1, 1440], coins: [0, 10_000_000], mana: [1, 1000], hits: [1, 200], capPct: [1, 50], cooldownSec: [5, 3600] };
const LABELS = { minDepth: 'Profondeur du fragment (m)', capacity: 'Réserve de mana', lot: 'Mana par lot', minutes: 'Minutes par lot', coins: 'Pièces par lot', mana: 'Mana par sort', hits: 'Frappes par sort', capPct: 'Plafond (% des PV max)', cooldownSec: 'Recharge (s)' };

// ── Schéma (ajout seul, idempotent) ─────────────────────────────────────────────

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS magic_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS magic_players (
      user_id    INTEGER PRIMARY KEY,
      found_ms   INTEGER NOT NULL,
      learned_ms INTEGER,
      mana       INTEGER NOT NULL DEFAULT 0 CHECK (mana >= 0)
    );
    CREATE TABLE IF NOT EXISTS mana_ledger (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      delta      INTEGER NOT NULL CHECK (delta <> 0),
      mana_after INTEGER NOT NULL CHECK (mana_after >= 0),
      kind       TEXT    NOT NULL CHECK (kind IN ('craft', 'cast')),
      ref        TEXT    NOT NULL,
      created_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_mana_ledger_ref ON mana_ledger (user_id, ref);
    CREATE TRIGGER IF NOT EXISTS trg_mana_ledger_no_update BEFORE UPDATE ON mana_ledger
      BEGIN SELECT RAISE(ABORT, 'mana_ledger est en ajout seul (#263)'); END;
    CREATE TABLE IF NOT EXISTS mana_batches (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL,
      qty          INTEGER NOT NULL CHECK (qty > 0),
      cost         TEXT    NOT NULL,
      version      INTEGER NOT NULL,
      started_ms   INTEGER NOT NULL,
      ready_ms     INTEGER NOT NULL CHECK (ready_ms > started_ms),
      collected_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_mana_batches_active ON mana_batches (user_id) WHERE collected_ms IS NULL;
    -- Un sort par bloc (graine + n°). applied_ms : PV et mètre crédités une fois à l'anti-triche ; rank_ms : exclusion du classement vérifiée une fois.
    CREATE TABLE IF NOT EXISTS spell_casts (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL,
      spell        TEXT    NOT NULL,
      mana         INTEGER NOT NULL,
      input        TEXT    NOT NULL CHECK (input IN ('trace', 'steps')),
      block_id     TEXT    NOT NULL,
      seed         INTEGER NOT NULL,
      seq          INTEGER NOT NULL,
      depth        INTEGER NOT NULL,
      hit_damage   REAL    NOT NULL,
      damage       REAL    NOT NULL CHECK (damage > 0),
      hp_before    REAL    NOT NULL,
      hp_after     REAL    NOT NULL CHECK (hp_after >= 0),
      max_hp       REAL    NOT NULL,
      min_credit   REAL    NOT NULL,
      exact_credit REAL    NOT NULL,
      manual_ref   INTEGER NOT NULL,
      season_id    INTEGER,
      request_id   TEXT    NOT NULL,
      cast_ms      INTEGER NOT NULL,
      applied_ms   INTEGER,
      rank_ms      INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_spell_casts_req ON spell_casts (user_id, request_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_spell_casts_block ON spell_casts (user_id, seed, seq);
    CREATE INDEX IF NOT EXISTS idx_spell_casts_open ON spell_casts (user_id, season_id) WHERE applied_ms IS NULL OR rank_ms IS NULL;
    CREATE TRIGGER IF NOT EXISTS trg_spell_casts_marks_only BEFORE UPDATE OF user_id, spell, mana, block_id, seed, seq, depth, damage, hp_before, hp_after, min_credit, exact_credit, manual_ref, season_id, request_id, cast_ms ON spell_casts
      BEGIN SELECT RAISE(ABORT, 'spell_casts est en ajout seul (#263)'); END;
  `);
  // Invisible au catalogue pour tout compte qui n'a pas le fragment ; bâtiment ordinaire, payé, pour les autres
  village.registerTestKind(KIND, uid => open(uid) && !!_player(uid), () => false);
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

function open(userId) {
  try { const a = previews.access(KEY, userId); return a.allowed === true && a.reason !== 'test'; } catch (_) { return false; }
}
const _must = userId => { if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'magic_off'); };
/** Connaît-il déjà son sort ? (#160 : condition de la Canalisation) */
const hasSpell = userId => !!_player(userId)?.learned_ms;
/** Réserve de mana du joueur : réglage + Canalisation (#160). Un mana au-dessus de la réserve n'est jamais retiré. */
const capacityOf = (userId, s) => s.capacity + require('./playerXp').effectOf(userId, 'canalisation');
const _player = userId => { try { return conn().prepare('SELECT * FROM magic_players WHERE user_id = ?').get(userId) ?? null; } catch (_) { return null; } };

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM magic_settings WHERE id = 1').get(); } catch (_) { r = null; }
  return { ...structuredClone(DEFAULTS), ..._json(r?.data, {}), version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}

function updateSettings(input = {}, { actor = 'admin' } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new VillageError(400, 'Réglages invalides.', 'bad_setting');
  const before = settings(), next = {}, changes = {};
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) {
    if (input[k] === undefined) { next[k] = before[k]; continue; }
    const n = ['', null].includes(input[k]) || typeof input[k] === 'boolean' ? NaN : Number(input[k]);
    if (!Number.isSafeInteger(n) || n < lo || n > hi) throw new VillageError(400, `${LABELS[k]} : entier entre ${lo} et ${hi}.`, 'bad_setting');
    next[k] = n;
  }
  next.materials = before.materials;
  if (input.materials !== undefined) {
    const mats = village.checkRecipe({ materials: input.materials ?? {} }, 'Mana').materials;
    const bad = Object.keys(mats).find(k => !monuments.materials().has(k));
    if (bad) throw new VillageError(400, `Mana : « ${bad} » refusé. Matériaux de la mine seulement.`, 'bad_material');
    if (!Object.keys(mats).length) throw new VillageError(400, 'Mana : il faut au moins un matériau.', 'bad_recipe');
    next.materials = mats;
  }
  if (next.lot > next.capacity || next.mana > next.capacity) throw new VillageError(400, 'La réserve doit contenir au moins un lot et un sort.', 'bad_setting');
  for (const k of [...Object.keys(LIMITS), 'materials']) if (JSON.stringify(next[k]) !== JSON.stringify(before[k])) changes[k] = { from: before[k], to: next[k] };
  if (Object.keys(changes).length) {
    db.runTransaction(() => {
      conn().prepare(`INSERT INTO magic_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`).run(JSON.stringify(next), actor);
      conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run('magic_settings', JSON.stringify(changes), actor);
    });
  }
  return { changed: Object.keys(changes).length > 0, changes };
}

// ── Découverte, apprentissage, mana ─────────────────────────────────────────────

const _reached = (userId, s) => require('./rage').provenDepth(userId) >= s.minDepth;

/** Ramasse le fragment : une fois par compte, profondeur prouvée par le serveur. */
function find(userId, nowMs = Date.now()) {
  _must(userId);
  return db.runTransaction(() => {
    if (_player(userId)) return { duplicate: true };
    const s = settings();
    if (!_reached(userId, s)) throw new VillageError(409, `Descends d'abord à ${s.minDepth} m.`, 'magic_depth');
    conn().prepare('INSERT INTO magic_players (user_id, found_ms) VALUES (?, ?)').run(userId, nowMs);
    db.logUserEvent(userId, 'magic_found', { minDepth: s.minDepth });
    return { duplicate: false };
  });
}

const _batch = userId => conn().prepare('SELECT * FROM mana_batches WHERE user_id = ? AND collected_ms IS NULL').get(userId) ?? null;

function _adjust(userId, delta, kind, ref) {
  const mana = (_player(userId)?.mana ?? 0) + delta;
  if (mana < 0) throw new VillageError(409, 'Pas assez de mana.', 'no_mana');
  conn().prepare('UPDATE magic_players SET mana = ? WHERE user_id = ?').run(mana, userId);
  conn().prepare('INSERT INTO mana_ledger (user_id, delta, mana_after, kind, ref) VALUES (?, ?, ?, ?, ?)').run(userId, delta, mana, kind, ref);
  return mana;
}

function _op(userId, kind, body, opts, fn) {
  _must(userId);
  return village.operate(userId, kind, body, opts, ctx => {
    if (ctx.scope !== 'real') throw new VillageError(404, 'Fonctionnalité indisponible.', 'magic_off');
    if (!ctx.state.buildings.some(b => b.kind === KIND)) throw new VillageError(409, 'Construis d\'abord ton Atelier des arcanes.', 'arcane_required');
    return fn(ctx, _player(userId));
  });
}

function learn(userId, body = {}, opts = {}) {
  return _op(userId, 'magic_learn', body, opts, ({ now }, p) => {
    if (!p) throw new VillageError(409, 'Il te manque le fragment de grimoire.', 'arcane_required');
    if (p.learned_ms) throw new VillageError(409, 'Tu connais déjà ce sort.', 'magic_known');
    conn().prepare('UPDATE magic_players SET learned_ms = ? WHERE user_id = ?').run(now, userId);
    return { payload: { spell: SPELL }, result: { spell: SPELL } };
  });
}

/** Lance un lot de mana. `version` = barème vu par le joueur : refus sans débit s'il a changé. */
function brew(userId, body = {}, opts = {}) {
  return _op(userId, 'mana_start', body, opts, ({ scope, stockKey, req, now }, p) => {
    const s = settings();
    if (!p?.learned_ms) throw new VillageError(409, 'Apprends d\'abord ton sort.', 'magic_unknown');
    if (_batch(userId)) throw new VillageError(409, 'Du mana se prépare déjà.', 'mana_busy');
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (p.mana + s.lot > capacityOf(userId, s)) throw new VillageError(409, 'Ta réserve de mana est pleine.', 'mana_full');
    const cost = { coins: s.coins, gems: 0, fragments: 0, materials: s.materials }, paid = village.pay(scope, userId, stockKey, cost, req), readyMs = now + s.minutes * 60_000;
    const id = Number(conn().prepare('INSERT INTO mana_batches (user_id, qty, cost, version, started_ms, ready_ms) VALUES (?, ?, ?, ?, ?, ?)')
      .run(userId, s.lot, JSON.stringify(cost), s.version, now, readyMs).lastInsertRowid);
    return { payload: { batchId: id, qty: s.lot, readyMs, version: s.version }, cost, result: { batchId: id, qty: s.lot, readyMs }, paid };
  });
}

/** Verse le lot prêt dans la réserve : une seule fois, même depuis deux appareils. Un lot lancé n'est jamais perdu, même si la réserve a été réduite. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'mana_collect', body, opts, ({ now }) => {
    const cur = _batch(userId);
    if (!cur || (body.batchId !== undefined && body.batchId !== cur.id)) throw new VillageError(409, 'Ce lot a déjà été récupéré.', 'mana_empty');
    if (now < cur.ready_ms) throw new VillageError(409, 'Le mana n\'est pas encore prêt.', 'mana_wait');
    conn().prepare('UPDATE mana_batches SET collected_ms = ? WHERE id = ?').run(now, cur.id);
    const out = { batchId: cur.id, qty: cur.qty, mana: _adjust(userId, cur.qty, 'craft', `batch:${cur.id}`) };
    return { payload: out, result: out };
  });
}

// ── Sort ─────────────────────────────────────────────────────────────────────────

/** Dégâts du sort, au centième : même formule à l'écran (SpellGesture.damage) et ici. */
const damageOf = Gesture.damage;

/** Matériaux ordinaires seulement : ni gemme, ni légendaire, ni bloc à œuf fossile. */
function protectedIds() {
  const set = new Set(require('./bombs').legendaryIds());
  for (const m of monuments.materials().values()) if (m.category === 'gemme') set.add(m.id);
  return [...set].sort();
}
/** Pourquoi ce bloc est protégé ; null = sort permis. */
function blockRefusal(cur) {
  if (!cur.natural || cur.natureId !== cur.id) return 'special';
  if (!monuments.materials().has(cur.id)) return 'special';
  return protectedIds().includes(cur.id) ? 'rare' : null;
}
const _save = userId => { const r = db.getUserSave(userId), d = _json(r?.data, null); return d && typeof d === 'object' && !Array.isArray(d) ? d : null; };
/** Dégâts d'une frappe de base : pioche et reliques de la sauvegarde, jamais plus que le maximum admis par l'anti-triche. */
const hitDamage = data => { const n = Number(data?.damage); return Math.min(require('./antibot').MAX_CLICK_DAMAGE, Number.isFinite(n) && n >= 1 ? n : 1); };
const _last = userId => conn().prepare('SELECT * FROM spell_casts WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(userId) ?? null;
const _castView = r => ({ id: r.id, seq: r.seq, depth: r.depth, blockId: r.block_id, damage: r.damage, hpAfter: r.hp_after, mana: r.mana });
/** Ce bloc a-t-il reçu un sort ? (Rage, classement) */
const touched = (userId, seed, seq) => { try { return !!conn().prepare('SELECT 1 FROM spell_casts WHERE user_id = ? AND seed = ? AND seq = ?').get(userId, seed, seq); } catch (_) { return false; } };

function cast(userId, { seq, depth, gesture, requestId } = {}, { mayWrite = () => true, nowMs = Date.now() } = {}) {
  _must(userId);
  const req = String(requestId ?? '');
  if (!REQ_RE.test(req)) throw new VillageError(400, 'Clé de requête invalide.', 'bad_request_id');
  if (!Number.isSafeInteger(seq) || seq < 1 || !Number.isSafeInteger(depth) || depth < 1) throw new VillageError(400, 'Bloc invalide.', 'bad_block');
  return db.runTransaction(() => {
    if (!mayWrite()) throw new VillageError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const dup = conn().prepare('SELECT * FROM spell_casts WHERE user_id = ? AND request_id = ?').get(userId, req);
    if (dup) {
      if (dup.seq !== seq || dup.depth !== depth) throw new VillageError(409, 'Clé de requête déjà utilisée.', 'request_reused');
      return { duplicate: true, cast: _castView(dup) };
    }
    const p = _player(userId), s = settings();
    if (!p?.learned_ms) throw new VillageError(409, 'Apprends d\'abord ton sort.', 'magic_unknown');
    const g = Gesture.accept(gesture);
    if (!g.ok) throw new VillageError(409, 'Symbole non reconnu : aucun mana dépensé.', 'bad_gesture', { reason: g.reason });
    if (p.mana < s.mana) throw new VillageError(409, 'Pas assez de mana.', 'no_mana');
    const last = _last(userId), waitMs = last ? last.cast_ms + s.cooldownSec * 1000 - nowMs : 0;
    if (waitMs > 0) throw new VillageError(409, 'Le sort se recharge encore.', 'cooldown', { waitMs });
    if (require('./rage').activeSession(userId, nowMs)) throw new VillageError(409, 'Pas de magie pendant une Rage.', 'rage_active');
    const pvp = require('./pvpDuels');
    if (pvp.antibotHold(userId, nowMs)) throw new VillageError(409, 'Vérification anti-bot en cours.', 'antibot_hold');
    if (pvp.roundInPlay(userId, nowMs)) throw new VillageError(409, 'Pas de magie pendant un duel.', 'pvp_busy');
    const data = _save(userId), bombs = require('./bombs'), cur = bombs.currentBlock(data);
    if (!cur || cur.seq !== seq || cur.depth !== depth || !(cur.maxHp >= cur.hp)) throw new VillageError(409, 'Le bloc a changé : aucun mana dépensé.', 'block_mismatch');
    const no = blockRefusal(cur);
    if (no) throw new VillageError(409, 'La magie ne sert pas sur ce bloc.', 'protected', { reason: no });
    if (touched(userId, cur.seed, cur.seq)) throw new VillageError(409, 'Ce bloc a déjà reçu un sort.', 'already_cast');
    const hit = hitDamage(data), damage = damageOf({ hitDamage: hit, hits: s.hits, capPct: s.capPct, maxHp: cur.maxHp, hp: cur.hp }), after = Math.max(0, Math.round((cur.hp - damage) * 100) / 100);
    const budget = bombs.budgetHp(cur.seed, cur.seq, cur.depth), mana = _adjust(userId, -s.mana, 'cast', `cast:${req}`);
    const id = Number(conn().prepare(`INSERT INTO spell_casts (user_id, spell, mana, input, block_id, seed, seq, depth, hit_damage, damage, hp_before, hp_after, max_hp, min_credit, exact_credit, manual_ref, season_id, request_id, cast_ms)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(userId, SPELL, s.mana, gesture.steps ? 'steps' : 'trace', cur.id, cur.seed, cur.seq, cur.depth, hit, damage, cur.hp, after, cur.maxHp, Math.min(damage, budget.min), Math.min(damage, budget.exact ?? budget.min),
        _count(data.seasonStats?.manualBlocks), db.getActiveSeason()?.id ?? null, req, nowMs).lastInsertRowid);
    db.logUserEvent(userId, 'spell_cast', { castId: id, spell: SPELL, mana: s.mana, manaAfter: mana, blockId: cur.id, seq, depth, damage, hpAfter: after });
    return { duplicate: false, cast: _castView(conn().prepare('SELECT * FROM spell_casts WHERE id = ?').get(id)) };
  });
}

// ── Anti-triche (server/seasons.js) ─────────────────────────────────────────────

const _count = v => (Number.isSafeInteger(v) && v > 0 ? v : 0);
const _openRows = (userId, seasonId, depth, col) => {
  if (!Number.isSafeInteger(seasonId) || !Number.isSafeInteger(depth)) return [];
  try { return conn().prepare(`SELECT * FROM spell_casts WHERE user_id = ? AND season_id = ? AND ${col} IS NULL AND depth < ? ORDER BY depth`).all(userId, seasonId, depth); } catch (_) { return []; }
};

/** Comme bombs.depthCredit : PV retirés par la magie, et le mètre si le sort a fini le bloc ; une seule fois, quand la sauvegarde a dépassé le bloc. */
function depthCredit(userId, seasonId, claimedDepth, nowMs = Date.now()) {
  const out = { meters: 0, minHp: 0, exactHp: 0 };
  for (const r of _openRows(userId, seasonId, claimedDepth, 'applied_ms')) {
    conn().prepare('UPDATE spell_casts SET applied_ms = ? WHERE id = ?').run(nowMs, r.id);
    // Bloc ensuite détruit par une bombe ou une Rage : ses PV entiers sont déjà crédités par elles
    if (conn().prepare("SELECT 1 FROM bomb_uses WHERE scope = 'real' AND user_id = ? AND seed = ? AND seq = ? UNION ALL SELECT 1 FROM rage_breaks WHERE user_id = ? AND seed = ? AND seq = ?").get(userId, r.seed, r.seq, userId, r.seed, r.seq)) continue;
    out.minHp += r.min_credit; out.exactHp += r.exact_credit;
    if (r.hp_after === 0) out.meters += 1;
  }
  return out;
}

/**
 * Blocs touchés par la magie que le navigateur aurait quand même comptés manuels : à retirer des blocs classés. Chaque bloc fait descendre d'un mètre,
 * donc depuis le premier sort au plus (mètres − blocs magiques) blocs manuels. Le jeu normal rend toujours 0.
 */
function rankDebit(userId, seasonId, { depth, manualBlocks }, nowMs = Date.now()) {
  const rows = _openRows(userId, seasonId, depth, 'rank_ms');
  if (!rows.length) return 0;
  for (const r of rows) conn().prepare('UPDATE spell_casts SET rank_ms = ? WHERE id = ?').run(nowMs, r.id);
  return Math.min(rows.length, Math.max(0, manualBlocks - rows[0].manual_ref - (depth - rows[0].depth - rows.length)));
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** GET /api/magic : écran Dig et fenêtre du sort. */
function playerView(userId, nowMs = Date.now()) {
  _must(userId);
  const s = settings(), p = _player(userId), data = _save(userId), last = p ? _last(userId) : null, j = p ? _batch(userId) : null;
  const cur = data ? require('./bombs').currentBlock(data) : null, on = cur && last && last.seed === cur.seed && last.seq === cur.seq ? last : null;
  return { now: nowMs, minDepth: s.minDepth, found: !!p, canFind: !p && _reached(userId, s), learned: !!p?.learned_ms, mana: p?.mana ?? 0, capacity: capacityOf(userId, s),
    spell: { id: SPELL, mana: s.mana, hits: s.hits, capPct: s.capPct, cooldownSec: s.cooldownSec, hitDamage: hitDamage(data) },
    cooldown: last && last.cast_ms + s.cooldownSec * 1000 > nowMs ? { startedAt: last.cast_ms, endsAt: last.cast_ms + s.cooldownSec * 1000 } : null,
    job: j ? { id: j.id, qty: j.qty, startedAt: j.started_ms, endsAt: j.ready_ms } : null, protected: protectedIds(), images: IMAGES,
    // Sort payé que la sauvegarde ne montre pas encore : la page l'applique, sans second débit
    pending: on && data.block.magic !== on.id ? _castView(on) : null };
}

/** Bloc `magic` de la vue du village ; null = fermé, ou fragment pas encore trouvé. */
function villageView(userId) {
  const p = open(userId) ? _player(userId) : null;
  if (!p) return null;
  const s = settings(), j = _batch(userId);
  return { type: TYPE, version: s.version, learned: !!p.learned_ms, mana: p.mana, capacity: capacityOf(userId, s), lot: s.lot, minutes: s.minutes, cost: { coins: s.coins, gems: 0, fragments: 0, materials: s.materials }, images: IMAGES,
    spell: { mana: s.mana, hits: s.hits, capPct: s.capPct, cooldownSec: s.cooldownSec, damage: Math.round(hitDamage(_save(userId)) * s.hits * 100) / 100 },
    job: j ? { id: j.id, qty: j.qty, startedAt: j.started_ms, endsAt: j.ready_ms } : null };
}

function adminView() {
  const c = conn(), one = sql => c.prepare(sql).get().n;
  return { feature: previews.settings(KEY).mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, labels: LABELS,
    stats: { found: one('SELECT COUNT(*) n FROM magic_players'), learned: one('SELECT COUNT(*) n FROM magic_players WHERE learned_ms IS NOT NULL'), mana: one('SELECT COALESCE(SUM(mana), 0) n FROM magic_players'),
      casts: one('SELECT COUNT(*) n FROM spell_casts'), kills: one('SELECT COUNT(*) n FROM spell_casts WHERE hp_after = 0') },
    recent: c.prepare('SELECT * FROM spell_casts ORDER BY id DESC LIMIT 30').all().map(r => ({ id: r.id, username: db.getUserById(r.user_id)?.username ?? `#${r.user_id}`, blockId: r.block_id, depth: r.depth, input: r.input,
      damage: r.damage, hpBefore: r.hp_before, hpAfter: r.hp_after, mana: r.mana, at: r.cast_ms })) };
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

/** Prototype réel limité au compte du propriétaire (texte du #263) ; tout choix fait au panel est ensuite respecté. */
const OPENING = { id: 'issue263-mining-magic-owner-2026-12-31', accounts: ['lody'],
  note: 'GO du propriétaire du 29/12/2026 (#263) : prototype réel ON pour le propriétaire et les testeurs autorisés, OFF pour les joueurs ordinaires, jamais d\'ouverture globale sans revue de la recette' };
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const s = previews.settings(KEY), fresh = s.mode === 'off' && s.updatedAt == null;
      if (fresh) previews.updateSettings(KEY, { mode: 'private', privateAccounts: d.accounts, note: d.note }, { actor: `décision ${d.id}` });
      const out = { [KEY]: fresh ? 'private' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, `previews_${KEY}`, JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), fresh ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[magie] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[magie] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

// ── Routes de l'écran Dig (celles de l'atelier : villageRoutes.js) ───────────────

function register(app, { limit, requireAdmin, actorOf, playSession, notControllerBody }) {
  const route = (method, path, lim, fn) => app[method](path, lim, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uid = req.session.userId, b = req.body ?? {};
    if (!uid) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    if (b.controllerId !== undefined && !playSession.isValidControllerId(b.controllerId)) return res.status(400).json({ error: 'Champ "controllerId" invalide.' });
    try { const r = fn(uid, b); return res.json({ ...r, magic: playerView(uid) }); } catch (err) {
      if (!(err instanceof VillageError)) { console.error(`[${method.toUpperCase()} ${path}]`, err); return res.status(500).json({ error: 'Erreur serveur.' }); }
      if (err.code === 'not_controller') return res.status(409).json(notControllerBody(uid));
      let v = null;
      if (err.status === 409) { try { v = playerView(uid); } catch (_) { v = null; } }
      return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}), ...(v ? { magic: v } : {}) });
    }
  });
  route('get', '/api/magic', limit.profile, () => ({}));
  route('post', '/api/magic/found', limit.rage, uid => ({ ok: true, ...find(uid) }));
  route('post', '/api/magic/cast', limit.rage, (uid, b) => ({ ok: true, ...cast(uid, b, { mayWrite: () => playSession.mayWrite(uid, b.controllerId) }) }));
  const admin = (method, fn) => app[method]('/api/admin/magic', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { return res.json({ ...fn(req), ...adminView() }); } catch (err) {
      if (err instanceof VillageError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error('[admin magie]', err); return res.status(500).json({ error: 'Erreur serveur.' });
    }
  });
  admin('get', () => ({}));
  admin('put', req => updateSettings(req.body ?? {}, { actor: actorOf(req) }));
}

module.exports = { KEY, TYPE, KIND, SPELL, IMAGES, DEFAULTS, LIMITS, OPENING, init, open, hasSpell, capacityOf, settings, updateSettings, find, learn, brew, collect, cast, touched, blockRefusal, hitDamage, depthCredit, rankDebit, playerView, villageView, adminView, applyOpening, register };
