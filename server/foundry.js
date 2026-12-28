'use strict';
/**
 * foundry.js — Essai gratuit, isolé et accéléré de la Fonderie (#203, demande du propriétaire du 27/12/2026). Vrai bâtiment : foundryBuilding.js.
 *
 *   - Le joueur pose une Fonderie 2×2 sur une COPIE de son terrain (village.landCopy, lecture seule), ou sur un terrain prêté s'il n'a pas de village.
 *     Village plein : une parcelle voisine est prêtée à l'essai, et l'écran dit que la vraie fonte reste dans la Forge.
 *   - Fonte : mêmes règles, recette et file unitaire que la vraie au niveau 1 (smelting.plan / settings, smeltQueue), minerais d'ESSAI, temps
 *     accéléré comme en recette (#181). UN SEUL lot à la fois : commencé « depuis la Forge », il continue tel quel une fois la Fonderie posée.
 *   - DRAPEAU `foundry` (#131, #139) : TEST pour tous. Tout l'état tient dans `preview_sandbox_state` (une ligne par compte) : aucune table ajoutée,
 *     aucun débit, gain, bâtiment, case ni statistique réels. Ce drapeau ne devient jamais public : le réel est `foundry_building`.
 */
const db       = require('./db');
const previews = require('./previews');
const village  = require('./village');
const smelting = require('./smelting');
const Queue    = require('./smeltQueue');
const Grid     = require('../public/js/villageGrid');

const KEY = 'foundry';
const SIZE = { w: 2, h: 2 }, KIND = 'foundry';
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const MAX_REQS = 20;   // clés de requête gardées : un renvoi après coupure ne rejoue rien
const { VillageError } = village;

let _now = () => Date.now();
const _setNow = fn => { _now = fn || (() => Date.now()); };

// ── Accès et état ────────────────────────────────────────────────────────────────

function allowed(userId) { const a = previews.access(KEY, userId); return a.allowed && a.sandbox; }
function _must(userId) { if (!allowed(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off'); }

const _fresh = () => ({ spot: null, stock: { ...smelting.KIT }, job: null, out: 0, lastId: 0, reqs: [] });
const CAP = 5;   // stock de sortie du niveau 1
const _steps = unitMs => [{ at: -Infinity, cap: CAP, unitMs }];
/** État à jour : la file avance jusqu'à maintenant. Un lot d'essai d'avant la production unitaire garde ses dates (`legacy`). */
function _load(uid, now = _now()) {
  const s = previews.getState(KEY, uid) ?? _fresh();
  s.out ??= 0;
  if (!s.job) return s;
  if (s.job.made === undefined) { const { id, recipe, output, qty, startedAt, endsAt } = s.job; s.job = { id, recipe, output, qty, made: 0, unitStart: startedAt, unitMs: (endsAt - startedAt) / qty, pausedAt: null, legacy: true }; }
  const r = Queue.advance(s.job, s.out, now, _steps(s.job.unitMs));
  s.out = r.out; s.last = s.job.output;
  s.job = r.doneAt == null ? r.job : null;
  return s;
}

/** Terrain prêté à un joueur sans village : maison, Forge et une parcelle libre. */
function _loan(st) {
  const f = Grid.firstParcel(st.gridParcels), s = st.parcelSize, size = kind => { const t = village.catalog().find(c => c.kind === kind); return { type: t.id, kind, w: t.w, h: t.h, level: 1 }; };
  return { loan: true, taken: [], parcels: [[0, 0], [1, 0], [0, 1]].map(([dx, dy], ordinal) => ({ px: f.px + dx, py: f.py + dy, ordinal })),
    buildings: [{ ...size('house'), x: f.px * s, y: f.py * s }, { ...size('forge'), x: (f.px + 1) * s, y: f.py * s }] };
}
/** Terrain de l'essai : copie du vrai village à l'instant même. Plus de place → une parcelle voisine est prêtée (`lent`). */
function _land(uid, st) {
  const land = village.landCopy(uid) ?? _loan(st), cand = { ...SIZE, kind: KIND };
  let suggest = Grid.firstFreeSpot(st, land, cand, land.taken), lent = null;
  if (!suggest) {
    const p = Grid.adjacentParcels(land.parcels, st.gridParcels)[0];
    if (p) { lent = { px: p.px, py: p.py }; land.parcels.push({ ...lent, ordinal: land.parcels.length }); suggest = Grid.firstFreeSpot(st, land, cand, land.taken); }
  }
  return { ...land, lent, suggest };
}
const _fits = (st, land, at) => Grid.checkBuild(st, land, { ...SIZE, kind: KIND, x: at.x, y: at.y }, land.taken);
/** Emplacement toujours valable, ou null : le vrai village a pu changer depuis. La fonte reste alors accessible « depuis la Forge ». */
const _spot = (st, land, s) => (s.spot && _fits(st, land, s.spot).ok ? s.spot : null);

// ── Actions ──────────────────────────────────────────────────────────────────────

function _op(userId, kind, body, fn) {
  _must(userId);
  const uid = Number(userId), req = String(body.requestId ?? '');
  if (!REQ_RE.test(req)) throw new VillageError(400, 'Clé de requête invalide.', 'bad_request_id');
  return db.runTransaction(() => {
    const s = _load(uid), done = s.reqs.find(r => r.id === req);
    if (done) {
      if (done.kind !== kind) throw new VillageError(409, 'Clé de requête déjà utilisée.', 'request_reused');
      return { duplicate: true, result: done.result };
    }
    const result = fn(s, uid) ?? {};
    s.reqs = [...s.reqs, { id: req, kind, result }].slice(-MAX_REQS);
    previews.setState(KEY, uid, s);
    return { result };
  });
}
/** Pose ou déplace la Fonderie sur la copie : mêmes règles de terrain qu'une vraie construction. */
function place(userId, body = {}) {
  return _op(userId, 'place', body, (s, uid) => {
    const st = village.settings(), chk = _fits(st, _land(uid, st), { x: body.x, y: body.y });
    if (!chk.ok) throw new VillageError(409, 'Emplacement impossible.', chk.reason);
    s.spot = { x: body.x, y: body.y };
    return s.spot;
  });
}
function start(userId, body = {}) {
  return _op(userId, 'start', body, s => {
    const cfg = smelting.settings(), p = smelting.plan(cfg, { recipe: body.recipe, qty: body.qty, version: body.version, busy: !!s.job, stock: () => s.stock });
    for (const [m, q] of Object.entries(p.materials)) s.stock[m] -= q;
    const now = _now(), unitMs = smelting.unitMs(cfg, p.recipe.id, 'sandbox'), job = { id: ++s.lastId, recipe: p.recipe.id, output: p.recipe.output, qty: body.qty, made: 0, unitStart: null, unitMs, pausedAt: now, legacy: false };
    s.job = Queue.advance(job, s.out, now, _steps(unitMs)).job;
    return { smeltId: s.job.id, qty: s.job.qty };
  });
}
function collect(userId, body = {}) {
  return _op(userId, 'collect', body, s => {
    if (!s.out) throw s.job ? new VillageError(409, 'Aucun lingot prêt pour l\'instant.', 'smelt_wait') : new VillageError(409, 'Lingots déjà récupérés : vue actualisée.', 'smelt_empty');
    const item = s.job?.output ?? s.last ?? smelting.INGOT.id, qty = s.out, now = _now();
    s.stock[item] = (s.stock[item] ?? 0) + qty; s.out = 0;
    if (s.job) s.job = Queue.advance(s.job, 0, now, _steps(s.job.unitMs)).job;   // la file repart si le stock était plein
    return { item, qty };
  });
}
/** Recommence l'essai : terrain, minerais et lot d'essai remis au départ. Les clés de requête restent, un vieux renvoi ne rejoue rien. */
function reset(userId, body = {}) {
  return _op(userId, 'reset', body, s => { Object.assign(s, _fresh(), { lastId: s.lastId, reqs: s.reqs }); });
}

// ── Vues ─────────────────────────────────────────────────────────────────────────

function playerView(userId) {
  _must(userId);
  const uid = Number(userId), s = _load(uid), st = village.settings(), land = _land(uid, st), cfg = smelting.settings();
  return { mode: previews.playerMode(KEY, uid), now: _now(), size: SIZE, config: { parcelSize: st.parcelSize, gridParcels: st.gridParcels }, land, placed: _spot(st, land, s),
    version: cfg.version, maxQty: cfg.maxQty, speed: cfg.speed, recipes: smelting.recipesView(cfg, 'sandbox'),
    cap: CAP, out: s.out, job: s.job ? smelting.jobView(s.job, s.job, s.out, _steps(s.job.unitMs)) : null,
    stock: Object.fromEntries(smelting.itemIds().map(id => [id, s.stock[id] ?? 0])) };
}
/** Résumé pour la carte du catalogue et l'écran Fonte ; null = fermé. */
function summary(userId) {
  if (!allowed(userId)) return null;
  const s = _load(Number(userId));
  return { test: true, ...SIZE, started: !!(s.spot || s.job || s.lastId) };
}

// ── Ouverture de l'essai (une fois) ──────────────────────────────────────────────

/** Demande écrite du propriétaire (#203) et règle #139 : essai isolé ouvert à tous, une fois, seulement si le drapeau n'a jamais été touché. */
const TRIAL_OPENING = { id: 'issue203-foundry-free-test-2026-12-27',
  note: 'Ticket #203 du propriétaire (27/12/2026) et règle #139 : prototype de Fonderie ouvert à tous les inscrits en TEST gratuit isolé ; aucun bâtiment, débit ni gain réel avant validation du plan de transition' };
function applyTrialOpening(d = TRIAL_OPENING) {
  const c = db.getDb();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const actor = `décision ${d.id}`, s = previews.settings(KEY), open = s.mode === 'off' && s.updatedAt == null;
      if (open) previews.updateSettings(KEY, { mode: 'test', note: d.note }, { actor });
      const out = { [KEY]: open ? 'test' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO village_audit (action, details, actor) VALUES (?, ?, ?)').run('owner_decision', JSON.stringify({ id: d.id, old: s.mode, done: out }), actor);
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(d.id, 'previews_foundry', JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), open ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[fonderie] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[fonderie] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

module.exports = { KEY, SIZE, TRIAL_OPENING, allowed, place, start, collect, reset, playerView, summary, applyTrialOpening, _setNow };
