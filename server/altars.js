'use strict';
/**
 * altars.js — Autels des artisans (#295, GO du propriétaire du 01/01/2027) : payer cher, en pièces seulement, pour raccourcir une fabrication déjà payée et en cours.
 *
 *   - BÂTIMENT (type « altar », 1×1, un par métier) : placement et coût du moteur commun, sans niveau. Demande l'atelier de son métier ; l'atelier, lui, ne demande jamais l'autel.
 *   - ACCÉLÉRER : « half » retire la moitié du temps restant, « finish » tout. Prix = forfait + prix par minute réellement retirée, arrondie au-dessus (formule unique :
 *     public/js/altar.js). Même prix pour tous, jamais selon le solde. Le forfait est dû à chaque fois : plusieurs petites accélérations coûtent toujours plus qu'une seule.
 *   - SÛRETÉ : tout se décide dans la transaction du village, à l'heure du serveur. Le joueur envoie ce qu'il a vu (lot, échéance, barème, prix) ; il ne paie jamais plus, et
 *     rien si le lot est fini, pris, déjà raccourci ou si le barème a changé. Recette, quantité, ingrédients et récupération : intacts.
 *   - LIMITES : seulement les métiers de TRADES. Jamais incubation, sorties, entraînement, événement ni délai de jeu. Un lot accéléré ne compte pas dans les quêtes de la semaine.
 *   - HISTORIQUE : journal du village (`village_ops`, ajout seul), opération `altar_boost` : recette, temps gagné, prix, barème.
 *   - AJOUTER un autel = une entrée dans ALTARS, TRADES et DEFAULTS, son bâtiment au catalogue (village.js) et son image.
 */
const db       = require('./db');
const previews = require('./previews');
const charcoal = require('./charcoal');
const sawmill  = require('./sawmill');
const village  = require('./village');
const { DigAltar } = require('../public/js/altar');

const conn = () => db.getDb();
const KEY = 'altars', KIND = 'altar', OP = 'altar_boost';
const { VillageError } = village;
const _json = (s, d) => { try { return s ? JSON.parse(s) ?? d : d; } catch (_) { return d; } };

/** Métier : atelier demandé, lot en cours { id, item, qty, startedAt, endsAt } (celui demandé : un paiement n'accélère qu'un poste, #297) et avance de son échéance (dans la transaction de l'appelant). */
const TRADES = {
  sawmill:  { workshop: sawmill.TYPE, open: sawmill.open, job: sawmill.jobOf, hasten: sawmill.hasten },
  charcoal: { workshop: sawmill.TYPE, open: charcoal.open, job: charcoal.jobOf, hasten: charcoal.hasten },   // #296 : four de la Scierie, file à part
};
/** `trade` : métier supposé quand la demande n'en nomme pas ; `trades` : tous ceux de cet autel. */
const ALTARS = [{ id: 'autel_bois', trade: 'sawmill', trades: ['sawmill', 'charcoal'] }];
const BY_ID = new Map(ALTARS.map(a => [a.id, a]));
/** Barème du propriétaire (#295). `items` : fabrications que l'autel peut raccourcir. */
const DEFAULTS = { autel_bois: { flat: 100_000, perMinute: 5_000, items: { planche_bois: true, carriole: true, charbon: true } } };
const LIMITS = { flat: [1_000, 100_000_000], perMinute: [100, 10_000_000] };   // jamais gratuit

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS altar_settings (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT    NOT NULL,
      version    INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_by TEXT
    );
  `);
  village.registerKindGate(KIND, uid => (uid ? open(uid) : isPublic()));
  village.registerBuildNeed(KIND, type => TRADES[BY_ID.get(type)?.trade]?.workshop ?? null);
}

const isPublic = () => { try { return previews.settings(KEY).mode === 'public'; } catch (_) { return false; } };
function open(userId) { try { return previews.access(KEY, userId).allowed === true && village.access(userId)?.scope === 'real'; } catch (_) { return false; } }

function settings() {
  let r = null;
  try { r = conn().prepare('SELECT * FROM altar_settings WHERE id = 1').get(); } catch (_) { r = null; }
  const d = _json(r?.data, {});
  return { altars: Object.fromEntries(ALTARS.map(({ id }) => { const def = DEFAULTS[id], own = d[id] ?? {}; return [id, { ...def, ...own, items: { ...def.items, ...(own.items ?? {}) } }]; })),
    version: r?.version ?? 0, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null };
}
const _audit = (action, details, actor) => conn().prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run(action, JSON.stringify(details), actor);

/** { altars: { <id>: { flat?, perMinute?, items?: { <recette>: bool } } } } : tout ou rien, nouvelle version, journalisé. */
function updateSettings(input = {}, { actor = 'admin' } = {}) {
  const bad = (m, code = 'bad_setting') => { throw new VillageError(400, m, code); };
  if (!input || typeof input !== 'object' || Array.isArray(input)) bad('Réglages invalides.');
  const before = settings().altars, next = structuredClone(before), changes = {};
  for (const [id, x] of Object.entries(input.altars ?? {})) {
    const cur = Object.hasOwn(next, id) ? next[id] : bad(`Autel inconnu : ${String(id).slice(0, 40)}.`, 'bad_item');
    for (const k of Object.keys(LIMITS)) if (x?.[k] !== undefined) {
      const [lo, hi] = LIMITS[k], v = x[k];
      if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < lo || v > hi) bad(`${k === 'flat' ? 'Forfait' : 'Prix par minute'} : entier entre ${lo} et ${hi}.`);
      cur[k] = v;
    }
    for (const [i, v] of Object.entries(x?.items ?? {})) { if (!Object.hasOwn(cur.items, i)) bad(`Fabrication inconnue : ${String(i).slice(0, 40)}.`, 'bad_recipe'); if (typeof v !== 'boolean') bad('Ouverte = vrai ou faux.'); cur.items[i] = v; }
    if (JSON.stringify(cur) !== JSON.stringify(before[id])) changes[id] = { from: before[id], to: cur };
  }
  if (!Object.keys(changes).length) return { changed: false, changes };
  return db.runTransaction(() => {
    conn().prepare(`INSERT INTO altar_settings (id, data, version, updated_by) VALUES (1, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET data = excluded.data, version = version + 1, updated_by = excluded.updated_by, updated_at = datetime('now')`).run(JSON.stringify(next), actor);
    _audit('altar_settings', changes, actor);
    return { changed: true, changes };
  });
}

/**
 * Raccourcit le lot en cours. `craftId`, `endsAt`, `version` et `max` : lot, échéance, barème et prix vus par le joueur. Le temps passé pendant la confirmation
 * fait seulement baisser le prix ; tout autre écart est refusé sans débit.
 */
function boost(userId, body = {}, opts = {}) {
  const a = BY_ID.get(String(body.altar ?? '')), mode = body.mode, trade = body.trade ?? a?.trade, t = a && a.trades.includes(trade) ? TRADES[trade] : null;
  if (!a) throw new VillageError(400, 'Autel inconnu.', 'bad_item');
  if (!t) throw new VillageError(400, 'Cet autel ne sert pas ce métier.', 'bad_trade');
  if (!DigAltar.MODES.includes(mode)) throw new VillageError(400, 'Accélération inconnue.', 'bad_mode');
  for (const k of ['craftId', 'endsAt', 'version', 'max']) if (!Number.isSafeInteger(body[k])) throw new VillageError(400, 'Demande incomplète.', 'bad_request');
  if (!open(userId) || !t.open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'altar_off');
  return village.operate(userId, OP, body, opts, ({ scope, stockKey, req, state, now }) => {
    const no = (m, code) => { throw new VillageError(409, m, code); };
    if (scope !== 'real') throw new VillageError(404, 'Fonctionnalité indisponible.', 'altar_off');
    if (!state.buildings.some(b => b.type === a.id)) no('Construis d\'abord cet autel.', 'altar_required');
    const job = t.job(userId, body.craftId), s = settings(), x = s.altars[a.id];
    if (!job || job.id !== body.craftId) no('Cette fabrication n\'est plus en cours.', 'altar_done');
    if (job.endsAt <= now) no('C\'est déjà prêt.', 'altar_done');
    if (!x.items[job.item]) no('Cet autel n\'accélère pas cette fabrication.', 'altar_item');
    if (job.endsAt !== body.endsAt || s.version !== body.version) no('Le temps restant ou le prix vient de changer.', 'altar_changed');
    const q = DigAltar.quote(x, job.endsAt - now, mode);
    if (!q) no('Il reste trop peu de temps.', 'altar_short');
    if (q.price > body.max) no('Le temps restant ou le prix vient de changer.', 'altar_changed');
    const endsAt = Math.max(job.startedAt + 1, job.endsAt - q.savedMs), cost = { coins: q.price, gems: 0, fragments: 0, materials: {} };
    const paid = village.pay(scope, userId, stockKey, cost, req);
    if (!t.hasten(userId, job.id, job.endsAt, endsAt)) throw new Error(`lot ${trade}:${job.id} modifié pendant l'accélération`);   // annule aussi le débit
    const result = { altar: a.id, trade, craftId: job.id, item: job.item, qty: job.qty, mode, savedMs: q.savedMs, price: q.price, endsAt };
    return { payload: { ...result, fromMs: job.endsAt, version: s.version }, cost, result, paid };
  });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

/** Bloc `altars` de la vue du village : autels posés, leur barème et les dernières accélérations ; null = fermé pour ce compte. */
function villageView(userId, buildings = []) {
  if (!open(userId)) return null;
  const s = settings(), mine = ALTARS.filter(a => buildings.some(b => b.type === a.id));
  const past = mine.length ? conn().prepare("SELECT payload FROM village_ops WHERE scope = 'real' AND user_id = ? AND kind = ? ORDER BY id DESC LIMIT 5").all(userId, OP).map(r => _json(r.payload, {})) : [];
  return { version: s.version, items: mine.map(a => ({ id: a.id, trade: a.trade, trades: a.trades.filter(t => TRADES[t].open(userId)), workshop: TRADES[a.trade].workshop, open: TRADES[a.trade].open(userId), ...s.altars[a.id],
    past: past.filter(p => p.altar === a.id).map(({ item, qty, savedMs, price }) => ({ item, qty, savedMs, price })) })) };
}

function adminView() {
  const c = conn(), res = require('./monuments').resources(), names = Object.fromEntries([...sawmill.CARTS.map(i => [i.id, i.names.fr]), ...[...res].map(([k, v]) => [k, v.names?.fr ?? k])]);
  const rows = c.prepare("SELECT json_extract(payload, '$.altar') altar, COUNT(*) n, COUNT(DISTINCT user_id) players, SUM(json_extract(payload, '$.price')) coins, SUM(json_extract(payload, '$.savedMs')) ms, SUM(created_at >= datetime('now', '-7 days')) week, SUM(CASE WHEN created_at >= datetime('now', '-7 days') THEN json_extract(payload, '$.price') ELSE 0 END) weekCoins FROM village_ops WHERE scope = 'real' AND kind = ? GROUP BY 1").all(OP);
  return { feature: previews.settings(KEY).mode, settings: settings(), defaults: DEFAULTS, limits: LIMITS, names,
    altars: ALTARS.map(a => ({ id: a.id, name: village.namesOf(a.id)?.fr ?? a.id, built: c.prepare("SELECT COUNT(*) n FROM village_buildings WHERE scope = 'real' AND type = ?").get(a.id).n,
      stats: { n: 0, players: 0, coins: 0, ms: 0, week: 0, weekCoins: 0, ...rows.find(r => r.altar === a.id) } })),
    recent: c.prepare("SELECT o.created_at at, u.username player, o.payload FROM village_ops o LEFT JOIN users u ON u.id = o.user_id WHERE o.scope = 'real' AND o.kind = ? ORDER BY o.id DESC LIMIT 20").all(OP).map(r => ({ at: r.at, player: r.player, ..._json(r.payload, {}) })) };
}

/** Admin : GET et PUT /api/admin/altars. Joueur : POST /api/village/altar/boost (villageRoutes.js). */
function register(app, { requireAdmin, actorOf }) {
  const wrap = fn => (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try { res.json(fn(req)); } catch (err) {
      if (err instanceof VillageError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error('[admin/altars]', err); return res.status(500).json({ error: 'Erreur serveur.' });
    }
  };
  app.get('/api/admin/altars', requireAdmin, wrap(adminView));
  app.put('/api/admin/altars', requireAdmin, wrap(req => ({ ok: true, ...updateSettings(req.body ?? {}, { actor: actorOf(req) }), view: adminView() })));
}

// ── Décision du propriétaire (une fois) ─────────────────────────────────────────

const OWNER_DECISIONS = [
  { id: 'issue295-altars-public-2027-01-01',
    note: 'GO du propriétaire du 01/01/2027 (#295 : premier MVP jouable de l\'Autel du bois, en production après contrôles verts) + politique bêta #139 : ouvert à tous les inscrits' },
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
        const done = { [KEY]: fresh ? 'public' : `inchangé (${s.mode})` };
        _audit('owner_decision', { id: d.id, done }, actor);
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_altars', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(done), fresh ? 'applied' : 'skipped');
        return { id: d.id, done };
      });
      if (r) { console.log(`[autels] Décision ${r.id} : ${JSON.stringify(r.done)}`); out.push(r); }
    } catch (err) {
      console.warn(`[autels] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`); out.push({ id: d.id, error: err.message });
    }
  }
  return out;
}

module.exports = { KEY, KIND, OP, ALTARS, TRADES, DEFAULTS, LIMITS, OWNER_DECISIONS, init, applyOwnerDecisions, isPublic, open, settings, updateSettings, boost, villageView, adminView, register };
