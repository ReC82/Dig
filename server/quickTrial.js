'use strict';
/**
 * quickTrial.js — socle des ESSAIS RAPIDES (#219, premier usage #180) : rejouer un cycle long en une minute, sur un état isolé.
 *
 * Tout l'état d'un compte tient dans `preview_sandbox_state` (drapeau en mode TEST) : aucune table, aucun débit, gain, chantier ni notification
 * réels. L'essai apporte ses règles (`actions`), lues dans le vrai moteur ; le socle fournit accès, transaction, clé de requête, remise à zéro
 * et ouverture unique. Une attente réelle devient `trialMs(durée)` : même échéance serveur, plus courte.
 */
const db       = require('./db');
const previews = require('./previews');
const Grid     = require('../public/js/villageGrid');
const { VillageError } = require('./village');

const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const MAX_REQS = 20;
/** Un jour réel = 2 minutes ; jamais moins de 3 s (l'étape reste visible) ni plus de 30 s (l'essai reste court même si un barème change). */
const SPEED = 720;
const trialMs = sec => Math.min(30_000, Math.max(3_000, Math.round(sec * 1000 / SPEED)));

// ── Gestes communs sur l'état d'un essai ({ stock: { coins, gems, fragments, materials }, job }) ──
const stale = () => new VillageError(409, 'Étape déjà faite : vue actualisée.', 'stale');
/** Paie avec le stock d'essai, même contrôle des coûts que le village. */
function pay(s, recipe) {
  const cost = { coins: 0, gems: 0, fragments: 0, materials: {}, ...recipe }, cmp = Grid.compare(cost, s.stock);
  if (!cmp.ok) throw new VillageError(409, 'Ressources insuffisantes.', 'missing');
  for (const k of ['coins', 'gems', 'fragments']) s.stock[k] -= cost[k];
  for (const [k, q] of Object.entries(cost.materials)) s.stock.materials[k] -= q;
}
const add = (s, loot) => { for (const [k, q] of Object.entries(loot)) s.stock.materials[k] = (s.stock.materials[k] ?? 0) + q; };
/** Stock de départ : exactement ces recettes. */
function kit(...recipes) {
  const stock = { coins: 0, gems: 0, fragments: 0, materials: {} };
  for (const r of recipes) { for (const k of ['coins', 'gems', 'fragments']) stock[k] += r[k] ?? 0; add({ stock }, r.materials ?? {}); }
  return stock;
}
/** Une attente à la fois : `sec` = durée réelle ; `extra` = ce qui est figé au lancement. */
function begin(s, kind, sec, now, extra = {}) { s.job = { kind, startedAt: now, endsAt: now + trialMs(sec), ...extra }; }
const free = s => { if (s.job) throw new VillageError(409, 'Un travail est déjà en cours.', 'busy'); };
/** Fin volontaire d'une attente : ce travail précis, et seulement à l'échéance. Rend le travail conclu. */
function finish(s, kind, now) {
  if (s.job?.kind !== kind) throw stale();
  if (now < s.job.endsAt) throw new VillageError(409, 'Pas encore terminé.', 'wait');
  const j = s.job; s.job = null; return j;
}
/** Coût et durée d'une étape pour l'écran. */
const stepView = (recipe, sec) => ({ recipe: { coins: 0, gems: 0, fragments: 0, materials: {}, ...recipe }, durationSec: sec, trialMs: trialMs(sec) });

/** @param {{ key: string, fresh: () => object, settle?: (state: object, now: number) => void, actions: Object<string, (state: object, now: number, body: object) => object|void> }} def */
function create({ key, fresh, settle = () => {}, actions }) {
  let clock = () => Date.now();
  const allowed = userId => { const a = previews.access(key, userId); return a.allowed && a.sandbox; };
  const must = userId => { if (!allowed(userId)) throw new VillageError(404, 'Fonctionnalité indisponible.', 'preview_off'); return Number(userId); };
  /** Échéances passées → conclues. Déterministe : la lecture ne l'écrit pas, la prochaine action l'enregistre. */
  const load = uid => { const s = previews.getState(key, uid) ?? { ...fresh(), reqs: [] }; settle(s, clock()); return s; };
  const read = userId => load(must(userId));

  function run(kind, userId, body = {}) {
    const uid = must(userId), req = String(body.requestId ?? '');
    if (!REQ_RE.test(req)) throw new VillageError(400, 'Clé de requête invalide.', 'bad_request_id');
    return db.runTransaction(() => {
      let s = load(uid);
      const done = s.reqs.find(r => r.id === req);
      if (done) {
        if (done.kind !== kind) throw new VillageError(409, 'Clé de requête déjà utilisée.', 'request_reused');
        return { duplicate: true, result: done.result };
      }
      let result = {};
      if (kind === 'reset') s = { ...fresh(), reqs: s.reqs };   // les clés restent : un vieux renvoi ne rejoue rien
      else result = actions[kind](s, clock(), body) ?? {};
      s.reqs = [...s.reqs, { id: req, kind, result }].slice(-MAX_REQS);
      previews.setState(key, uid, s);
      return { result };
    });
  }

  /** Ouvre l'essai à tous une seule fois, et seulement si le drapeau n'a jamais été touché (un OFF du panel est respecté). */
  function applyOpening({ id, note }) {
    const c = db.getDb();
    try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
    try {
      const done = db.runTransaction(() => {
        if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(id)) return null;
        const actor = `décision ${id}`, s = previews.settings(key), open = s.mode === 'off' && s.updatedAt == null;
        if (open) previews.updateSettings(key, { mode: 'test', note }, { actor });
        const out = { [key]: open ? 'test' : `inchangé (${s.mode})` };
        c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)').run(id, `previews_${key}`, JSON.stringify({ [key]: s.mode }), JSON.stringify(out), open ? 'applied' : 'skipped');
        return out;
      });
      if (done) console.log(`[essai rapide] Décision ${id} : ${JSON.stringify(done)}`);
      return done && { id, done };
    } catch (err) {
      console.warn(`[essai rapide] Décision ${id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
      return { id, error: err.message };
    }
  }

  return { key, allowed, read, run, applyOpening, kinds: [...Object.keys(actions), 'reset'], now: () => clock(), mode: uid => previews.playerMode(key, uid), _setNow: fn => { clock = fn || (() => Date.now()); } };
}

/** Routes d'un essai : GET <base> et POST <base>/<action>. 401 invité, 404 fermé ; chaque réponse contient la vue à jour `trial`. */
function register(app, base, trial, view, { read, write }) {
  const route = (method, path, limiter, fn) => app[method](path, limiter, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const uid = req.session.userId;
    if (!uid) return res.status(401).json({ error: 'Non connecté.', code: 'no_session' });
    try { return res.json(fn(uid, req.body ?? {})); } catch (err) {
      if (!(err instanceof VillageError)) { console.error(`[${method.toUpperCase()} ${path}]`, err); return res.status(500).json({ error: 'Erreur serveur.' }); }
      let v = null;
      if (err.status === 409) { try { v = view(uid); } catch (_) { v = null; } }
      return res.status(err.status).json({ error: err.message, code: err.code, ...(v ? { trial: v } : {}) });
    }
  });
  route('get', base, read, uid => view(uid));
  for (const k of trial.kinds) route('post', `${base}/${k}`, write, (uid, b) => ({ ok: true, ...trial.run(k, uid, b), trial: view(uid) }));
}

module.exports = { create, register, trialMs, SPEED, pay, add, kit, begin, free, finish, stale, stepView };
