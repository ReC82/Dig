'use strict';
/**
 * charcoal.js — Four à charbon de la Scierie (#296, GO du propriétaire du 02/01/2027) : du bois seul → le MÊME matériau « charbon » que la mine.
 *
 *   - PLACE : une page de la Scierie, sans bâtiment, terrain, lingot ni charbon demandé. File à lui : il cuit pendant que la Scierie fait des planches ou une carriole.
 *   - LOT : `qty` unités, tout le bois débité au lancement, sorties une par une (`unit_ms`). Échéances comptées depuis la fin : l'unité n° i est prête à
 *     `ready_ms - (qty - i) × unit_ms`. Avancer `ready_ms` (Autel du bois #295) avance donc toutes les unités restantes, sans jamais en créer.
 *   - RÉCUPÉRER : tout ce qui est prêt, à tout moment ; `taken` ne fait que monter, dans la transaction du village. Coût et durée figés au lancement.
 *   - CHARBON : rangé par `inventory_ledger` (« crafted », réf. `charcoal:<lot>:<unités sorties>`). Jamais un bloc miné : ni profondeur, ni classement, ni collection,
 *     ni mission de minage. Un lot accéléré en pièces ne compte pas dans la quête hebdomadaire « fabrications », comme les autres lots de la Scierie.
 *   - Drapeau `charcoal` OFF : plus de nouveau lot ; un lot payé se termine et se récupère toujours.
 */
const db       = require('./db');
const monuments = require('./monuments');
const origins  = require('./resourceOrigins');
const previews = require('./previews');
const sawmill  = require('./sawmill');
const village  = require('./village');
const { DigCharcoal } = require('../public/js/charcoal');

const conn = () => db.getDb();
const KEY = 'charcoal', ITEM = 'charbon', WOOD = 'bois';
const { VillageError } = village;
const _json = (s, d) => { try { return s ? JSON.parse(s) ?? d : d; } catch (_) { return d; } };

/** Barème du propriétaire (#296), réglable au panel. Chiffrage : tools/balance/charcoal-296-sim.js. */
const DEFAULTS = { enabled: true, minutes: 8, bois: 3, maxQty: 20 };
const LIMITS = { minutes: [1, 1440], bois: [1, 1000], maxQty: [1, 100] };

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS charcoal_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
    CREATE TABLE IF NOT EXISTS charcoal_batches (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL,
      qty          INTEGER NOT NULL CHECK (qty > 0),
      taken        INTEGER NOT NULL DEFAULT 0 CHECK (taken >= 0 AND taken <= qty),
      unit_ms      INTEGER NOT NULL CHECK (unit_ms > 0),
      cost         TEXT    NOT NULL,
      version      INTEGER NOT NULL,
      started_ms   INTEGER NOT NULL,
      ready_ms     INTEGER NOT NULL CHECK (ready_ms > started_ms),
      boosts       INTEGER NOT NULL DEFAULT 0,
      collected_ms INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_charcoal_batches_active ON charcoal_batches (user_id) WHERE collected_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_charcoal_batches_user ON charcoal_batches (user_id, id);
    CREATE TRIGGER IF NOT EXISTS trg_charcoal_batches_no_delete BEFORE DELETE ON charcoal_batches
      BEGIN SELECT RAISE(ABORT, 'Cuissons conservées (#296)'); END;
  `);
  origins.register(KEY, 'crafting', () => (isPublic() ? [ITEM] : []));   // en plus de la mine
}

// ── Accès et réglages ────────────────────────────────────────────────────────────

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
/** Nouveau lot possible pour ce compte : drapeau du four ET Scierie ouverte. */
function open(userId) { try { return previews.access(KEY, userId).allowed === true && sawmill.open(userId); } catch (_) { return false; } }

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM charcoal_settings WHERE id = 1').get(); } catch (_) { r = null; }
  return { ...DEFAULTS, ..._json(r?.data, {}), version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
const _audit = (action, details, actor) => conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor);

/** { enabled?, minutes?, bois?, maxQty? } : tout ou rien, nouvelle version, journalisé. Les lots en cours gardent leurs règles. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const bad = m => { throw new VillageError(400, m, 'bad_setting'); };
  if (!input || typeof input !== 'object' || Array.isArray(input)) bad('Réglages invalides.');
  const pick = s => Object.fromEntries(Object.keys(DEFAULTS).map(k => [k, s[k]])), before = pick(settings()), next = { ...before };
  for (const [k, v] of Object.entries(input)) {
    if (!Object.hasOwn(DEFAULTS, k)) bad(`Réglage inconnu « ${String(k).slice(0, 40)} ».`);
    if (k === 'enabled') { if (typeof v !== 'boolean') bad('Ouvert = vrai ou faux.'); } else {
      const [lo, hi] = LIMITS[k]; if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < lo || v > hi) bad(`${k} : entier entre ${lo} et ${hi}.`);
    }
    next[k] = v;
  }
  if (JSON.stringify(next) === JSON.stringify(before)) return { changed: false };
  return db.runTransaction(() => {
    conn().prepare(`INSERT INTO charcoal_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`).run(JSON.stringify(next), actor);
    _audit('charcoal_settings', { from: before, to: next }, actor);
    return { changed: true, from: before, to: next };
  });
}

// ── Cuisson ──────────────────────────────────────────────────────────────────────

const active = userId => conn().prepare('SELECT * FROM charcoal_batches WHERE user_id = ? AND collected_ms IS NULL').get(userId) ?? null;
const _job = j => j && { id: j.id, item: ITEM, qty: j.qty, taken: j.taken, unitMs: j.unit_ms, startedAt: j.started_ms, endsAt: j.ready_ms };
/** Lot en cours pour l'Autel du bois (#295) ; null = aucun. */
const jobOf = userId => _job(active(userId));
/** Avance l'échéance de CE lot, dans la transaction de l'appelant ; faux = le lot n'est plus celui qu'il a lu. */
const hasten = (userId, id, from, to) => conn().prepare('UPDATE charcoal_batches SET ready_ms = ?, boosts = boosts + 1 WHERE id = ? AND user_id = ? AND ready_ms = ? AND collected_ms IS NULL').run(to, id, userId, from).changes === 1;

function _op(userId, kind, body, opts, fn) {
  return village.operate(userId, kind, body, opts, ctx => {
    if (ctx.scope !== 'real') throw new VillageError(404, 'Fonctionnalité indisponible.', 'charcoal_off');
    return fn(ctx, active(userId));
  });
}
/** Allume un lot. `version` = barème vu par le joueur : refus sans débit s'il a changé. */
function start(userId, body = {}, opts = {}) {
  if (!open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'charcoal_off');
  return _op(userId, 'charcoal_start', body, opts, ({ scope, stockKey, req, now, state }, cur) => {
    if (!state.buildings.some(b => b.kind === sawmill.KIND)) throw new VillageError(409, 'Construis d\'abord ta Scierie.', 'sawmill_required');
    if (cur) throw new VillageError(409, 'Le four est déjà allumé.', 'charcoal_busy');
    const s = settings(), qty = body.qty ?? 1;
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > s.maxQty) throw new VillageError(400, `Quantité : entre 1 et ${s.maxQty}.`, 'bad_qty');
    if (body.version !== undefined && body.version !== s.version) throw new VillageError(409, 'La recette vient de changer : vérifie le nouveau coût.', 'recipe_changed');
    if (!s.enabled) throw new VillageError(409, 'Cette recette est en pause.', 'recipe_off');
    const cost = { coins: 0, gems: 0, fragments: 0, materials: { [WOOD]: s.bois * qty } }, unitMs = s.minutes * 60_000, readyMs = now + unitMs * qty;
    const paid = village.pay(scope, userId, stockKey, cost, req);
    const batchId = Number(conn().prepare('INSERT INTO charcoal_batches (user_id, qty, unit_ms, cost, version, started_ms, ready_ms) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(userId, qty, unitMs, JSON.stringify(cost), s.version, now, readyMs).lastInsertRowid);
    const result = { batchId, item: ITEM, qty, readyMs };
    return { payload: { ...result, version: s.version }, cost, result, paid };
  });
}
/** Range les unités prêtes. `taken` = unités déjà prises vues par le joueur : deux appareils ne peuvent pas ranger deux fois les mêmes. */
function collect(userId, body = {}, opts = {}) {
  return _op(userId, 'charcoal_collect', body, opts, ({ now }, cur) => {
    const gone = () => new VillageError(409, 'Ce charbon a déjà été récupéré.', 'charcoal_empty');
    if (!cur || (body.batchId !== undefined && body.batchId !== cur.id) || (body.taken !== undefined && body.taken !== cur.taken)) throw gone();
    const done = DigCharcoal.done(_job(cur), now), qty = done - cur.taken, over = done === cur.qty;
    if (qty < 1) throw new VillageError(409, 'Le charbon n\'est pas encore prêt.', 'charcoal_wait');
    if (conn().prepare('UPDATE charcoal_batches SET taken = ?, collected_ms = ? WHERE id = ? AND taken = ? AND collected_ms IS NULL').run(done, over ? now : null, cur.id, cur.taken).changes !== 1) throw gone();
    const owned = monuments.adjustStock('real', userId, ITEM, qty, { kind: 'crafted', ref: `charcoal:${cur.id}:${done}` });
    const out = { batchId: cur.id, item: ITEM, qty, left: cur.qty - done };
    return { payload: out, result: { ...out, owned } };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Bloc `charcoal` de la vue du village ; null = rien à montrer. Four fermé avec un lot payé : `open: false`, le lot reste récupérable. */
function villageView(userId) {
  const on = open(userId), j = active(userId);
  if (!on && !j) return null;
  const s = settings();
  const past = conn().prepare('SELECT qty, cost, collected_ms FROM charcoal_batches WHERE user_id = ? AND collected_ms IS NOT NULL ORDER BY id DESC LIMIT 5').all(userId);
  return { open: on, enabled: s.enabled, version: s.version, item: ITEM, minutes: s.minutes, maxQty: s.maxQty, materials: { [WOOD]: s.bois }, owned: monuments.stockOf('real', userId)[ITEM] ?? 0,
    job: _job(j), past: past.map(p => ({ qty: p.qty, bois: _json(p.cost, {}).materials?.[WOOD] ?? 0, at: p.collected_ms })) };
}

function adminView() {
  const one = (sql, ...a) => conn().prepare(sql).get(...a), week = Date.now() - 7 * 86_400_000;
  const made = one('SELECT COALESCE(SUM(taken), 0) n, COUNT(DISTINCT user_id) players, COALESCE(SUM(boosts > 0), 0) boosted FROM charcoal_batches');
  return { feature: previews.settings(KEY).mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS,
    stats: { running: one('SELECT COUNT(*) n FROM charcoal_batches WHERE collected_ms IS NULL').n, made: made.n, players: made.players, boosted: made.boosted,
      week: one('SELECT COALESCE(SUM(taken), 0) n FROM charcoal_batches WHERE started_ms >= ?', week).n } };
}

/** Admin : GET et PUT /api/admin/charcoal. Joueur : POST /api/village/charcoal/{start,collect} (villageRoutes.js). */
function register(app, { requireAdmin, actorOf }) {
  const wrap = fn => (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(fn(req)); } catch (err) {
      if (err instanceof VillageError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error('[admin/charcoal]', err); return res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
  app.get('/api/admin/charcoal', requireAdmin, wrap(adminView));
  app.put('/api/admin/charcoal', requireAdmin, wrap(req => ({ ok: true, ...updateSettings(req.body ?? {}, { actor: actorOf(req) }), view: adminView() })));
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue296-charcoal-public-2027-01-02',
    note: 'GO du propriétaire du 02/01/2027 (#296 : four à charbon de la Scierie, « recette ouverte au vrai jeu après CI verte ») + politique bêta #139 : ouvert à tous les inscrits' },
];
/** Ouverture publique, une seule fois, et seulement si le drapeau n'a jamais été touché : un OFF du panel est respecté. */
function applyOwnerDecisions(list = OWNER_DECISIONS) {
  const c = conn(), out = [];
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return []; }
  for (const d of list) {
    try {
      const r = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
        const s = previews.settings(KEY), fresh = s.updatedAt == null && s.mode === 'off', actor = `décision ${d.id}`;
        if (fresh) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
        const done = { [KEY]: fresh ? 'public' : `inchangé (${s.mode})`, scierie: fresh ? village.kilnText(actor) : 'inchangé' };
        _audit('owner_decision', { id: d.id, done }, actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_charcoal', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(done), fresh ? 'applied' : 'skipped');
        return { id: d.id, done };
      });
      if (r) { console.log(`[four à charbon] Décision ${r.id} : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[four à charbon] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, ITEM, WOOD, DEFAULTS, LIMITS, OWNER_DECISIONS, init, applyOwnerDecisions, isPublic, open, settings, updateSettings, start, collect, jobOf, hasten, villageView, adminView, register };
