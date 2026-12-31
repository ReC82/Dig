'use strict';
/**
 * well.js — Puits manuel du village : descendre un seau, attendre, le remonter (#172, demande du propriétaire du 25/12/2026).
 *
 * Même drapeau, même portée et même stock que les cultures (`crops`, #171) : la boucle graines-eau-cultures s'ouvre d'un bloc (crops.applyOpening,
 * GO du 26/12/2026). Fermé, le bâtiment n'apparaît dans aucun catalogue de joueur.
 *   - BÂTIMENT `puits` (type « well ») du catalogue du village #136, niveau 1 : placement, collisions et déplacement communs ;
 *     coût réglable au panel, débité en public, seulement AFFICHÉ en recette (village.registerTestKind). Marqué « test » en recette : la
 *     réinitialisation du bac à sable `crops` le retire, sans toucher un vrai bâtiment.
 *   - CYCLE volontaire : vide → `lower` (seau descendu, durée serveur) → prêt → `raise` (eau créditée UNE fois) → vide. Aucune
 *     production passive ni relance automatique. Un seul seau par puits (index unique en base). Un seau prêt attend sans limite.
 *   - NIVEAUX (#236) : un seul cycle à la fois, mais 1 à 5 seaux par cycle selon le niveau ACQUIS du bâtiment (table commune `village_levels`, effet
 *     `buckets`). Le puits reste utilisable pendant ses travaux ; un cycle déjà lancé garde sa quantité, même si le niveau monte avant la remontée.
 *   - Durée et quantité FIGÉES à la descente ; durée ÷ accélération de recette des cultures (`speed`).
 *   - L'eau est l'objet `seau_eau` (inventaire réel, ou stock de test en recette), débité par l'arrosage de crops.js (contrat #171) : aucun second moteur.
 * Chaque action passe par village.operate : transaction, clé de requête, main de jeu, révision (deux appareils), journal.
 * Puits en pause (réglage) : plus de nouvelle descente, mais un seau déjà descendu se remonte toujours.
 */
const db       = require('./db');
const previews = require('./previews');
const village  = require('./village');
const crops    = require('./crops');
const weather  = require('./climateEffects');   // #283
const Grid     = require('../public/js/villageGrid');

const conn = () => db.getDb();
const TYPE = 'puits', KIND = 'well';
const { VillageError } = village;

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS village_wells (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      scope       TEXT    NOT NULL,
      user_id     INTEGER NOT NULL,
      building_id INTEGER NOT NULL,
      qty         INTEGER NOT NULL CHECK (qty > 0),
      started_ms  INTEGER NOT NULL,
      ready_ms    INTEGER NOT NULL CHECK (ready_ms > started_ms),
      raised_ms   INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_village_wells_active ON village_wells (building_id) WHERE raised_ms IS NULL;
    CREATE INDEX IF NOT EXISTS idx_village_wells_user ON village_wells (user_id, id);
  `);
  village.registerTestKind(KIND, crops.open, () => !crops.isPublic(), () => crops.settings().speed);
  crops.registerSandboxPart({ count: uid => _sandbox(uid, 'SELECT COUNT(*) n FROM'), reset: uid => _sandbox(uid, 'DELETE FROM') });
}

/** Bac à sable `crops` : seaux et puits de TEST de ce compte (0 = tous), jamais un bâtiment payé. */
function _sandbox(uid, verb) {
  const all = uid === previews.SHARED, args = all ? [] : [uid], one = all ? '' : ' AND user_id = ?';
  let n = 0;
  for (const from of [`village_wells WHERE scope = 'sandbox'${one}`, `village_buildings WHERE type = '${TYPE}' AND state = 'test'${one}`]) {
    const st = conn().prepare(`${verb} ${from}`);
    n += verb.startsWith('SELECT') ? st.get(...args).n : st.run(...args).changes;
  }
  return n;
}

/** Seaux par cycle à ce niveau (table du panel), bornés comme elle : aucun autre multiplicateur. */
const MAX_BUCKETS = village.LEVEL_EFFECTS[KIND].buckets.max;
const bucketsAt = level => Math.min(MAX_BUCKETS, Math.max(1, village.effectsAt(TYPE, level)?.buckets ?? 1));

const active = (scope, userId) => conn().prepare('SELECT * FROM village_wells WHERE scope = ? AND user_id = ? AND raised_ms IS NULL ORDER BY id').all(scope, userId);
const _t = scope => (scope === 'sandbox' ? { test: true } : {});
const _pub = r => ({ id: r.id, buildingId: r.building_id, qty: r.qty, startedMs: r.started_ms, readyMs: r.ready_ms });

function _op(userId, kind, body, opts, fn) {
  if (!crops.open(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'crops_off');
  const bid = Number(body.buildingId);
  if (!Number.isSafeInteger(bid)) throw new VillageError(400, 'Bâtiment invalide.', 'bad_building');
  return village.operate(userId, kind, body, opts, ctx => {
    const scope = crops.scopeIn(userId, ctx.scope);
    // Puits réel (payé) et puits de recette ne se mélangent jamais
    const b = ctx.state.buildings.find(v => v.id === bid && v.kind === KIND && !!v.test === (scope === 'sandbox'));
    if (!b) throw new VillageError(409, 'Ce puits n\'est plus là : vue actualisée.', 'well_gone');
    return fn({ ...ctx, scope, level: b.level }, bid, active(scope, userId).find(r => r.building_id === bid) ?? null);
  });
}

/** Durée d'un cycle lancé maintenant (#283) ; bac à sable : jamais de climat. */
function _time(userId, scope, s, now = Date.now()) { const ms = crops.durationOf(s.well.minutes, scope, s); return scope === 'real' ? weather.timed(userId, 'well', null, ms, now) : { ms, plainMs: ms, pct: 0 }; }

/** Descend le seau : rien à payer, l'eau ne sera créditée qu'à la remontée. */
function lower(userId, body = {}, opts = {}) {
  return _op(userId, 'well_lower', body, opts, ({ scope, now, level }, bid, cur) => {
    if (cur) throw new VillageError(409, 'Un seau est déjà descendu.', 'well_busy');
    const s = crops.settings();
    if (!s.well.enabled) throw new VillageError(409, 'Le puits est en pause.', 'well_paused');
    if (scope === 'real' && weather.stale(userId, body.climate, now)) throw new VillageError(409, ...weather.STALE);
    const qty = bucketsAt(level), time = _time(userId, scope, s, now), ready = now + time.ms;   // #283 : climat du jour, figé à la descente
    const id = Number(conn().prepare('INSERT INTO village_wells (scope, user_id, building_id, qty, started_ms, ready_ms) VALUES (?, ?, ?, ?, ?, ?)')
      .run(scope, userId, bid, qty, now, ready).lastInsertRowid);
    return { payload: { buildingId: bid, wellId: id, readyMs: ready, qty, ...weather.stamp(time), ..._t(scope) }, result: { wellId: id, readyMs: ready, qty } };
  });
}

/** Remonte le seau prêt : eau ajoutée une seule fois au stock, puits de nouveau vide. */
function raise(userId, body = {}, opts = {}) {
  return _op(userId, 'well_raise', body, opts, ({ scope, now }, bid, cur) => {
    if (!cur) throw new VillageError(409, 'Aucun seau à remonter : vue actualisée.', 'well_empty');
    if (Grid.wellState(_pub(cur), now).state !== 'ready') throw new VillageError(409, 'Le seau se remplit encore.', 'well_wait');
    const u = conn().prepare('UPDATE village_wells SET raised_ms = ? WHERE id = ? AND scope = ? AND raised_ms IS NULL').run(now, cur.id, scope);
    if (u.changes !== 1) throw new VillageError(409, 'Aucun seau à remonter : vue actualisée.', 'well_empty');
    crops.move(scope, userId, crops.WATER, cur.qty, 'well', `well:${cur.id}`);
    return { payload: { buildingId: bid, wellId: cur.id, item: crops.WATER, qty: cur.qty, ..._t(scope) }, result: { item: crops.WATER, qty: cur.qty } };
  });
}

/** Bloc `crops.well` de la vue du village, dans la portée des cultures ; `qty` : seaux du prochain cycle. */
function villageView(userId, scope, buildings = []) {
  const s = crops.settings(), b = buildings.find(v => v.kind === KIND), t = _time(userId, scope, s);
  return { type: TYPE, enabled: s.well.enabled, qty: bucketsAt(b?.level ?? 1), minutes: s.well.minutes, durationMs: t.ms, ...(t.pct ? { plainMs: t.plainMs } : {}), buckets: active(scope, userId).map(_pub) };
}

function adminRecent() {
  const now = Date.now();
  return conn().prepare('SELECT * FROM village_wells ORDER BY id DESC LIMIT 30').all().map(r => ({ id: r.id, scope: r.scope, username: db.getUserById(r.user_id)?.username ?? `#${r.user_id}`,
    startedAt: new Date(r.started_ms).toISOString(), qty: r.qty, state: r.raised_ms ? 'raised' : Grid.wellState(_pub(r), now).state }));
}

module.exports = { TYPE, KIND, bucketsAt, init, lower, raise, villageView, adminRecent };
