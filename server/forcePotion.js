'use strict';
/**
 * forcePotion.js — Potion de Force (#242, GO du propriétaire du 29/12/2026) : +X dégâts FIXES à chaque coup manuel à pleine charge pendant 30 s.
 *
 *   - EFFET : X s'ajoute au résultat du calcul des dégâts manuels (pioche, reliques, souvenirs, Forge), jamais multiplié. Rien pour la pioche émoussée
 *     (toujours 1 dégât), l'Auto-Dig, les bombes, les clés, les runes ni les destructions de Rage. Charges, cadence, contrôle des frappes, classement,
 *     récompenses et œufs : inchangés, chaque bloc reste cassé par de vrais coups.
 *   - ACTIVATION volontaire, durée mesurée par le serveur, X et durée figés au lancement (`potion_effects`, ajout seul). Un consommable = un effet : ni
 *     cumul, ni prolongation, ni renouvellement. Refusée SANS consommation si une Rage ou une Force est active, pendant un duel ou une vérification.
 *   - Dans l'autre sens, rage.activate refuse de lancer une Rage pendant une Force : jauge et potion gardées.
 *   - FABRICATION, stock et limites : ceux des potions de Rage (ragePotionCraft.js, stock de rage.js) ; X, durée et profondeur requise s'y règlent aussi.
 *   - ANTI-BOT : le budget de dégâts (seasons.validateDepth) admet X de plus par coup seulement si un effet a couvert la période contrôlée.
 *   - Drapeau `force_potion`, en plus de ceux des potions de Rage. OFF : ni préparation ni activation, potions et lot en cours gardés.
 */
const db       = require('./db');
const previews = require('./previews');
const rage     = require('./rage');

const conn = () => db.getDb();
const KEY = 'force_potion';
const POTION = { id: 'force', icon: '💪', names: { fr: 'Potion de Force', en: 'Strength Potion', nl: 'Krachtdrank', es: 'Poción de Fuerza' } };
const IMAGE = '/assets/rage/force-128.webp';
/** Coups portés pendant l'effet mais envoyés un peu après (sauvegarde différée, gigue réseau). */
const LATE_MS = 120_000;
const { RageError } = rage;

function init() {
  conn().exec(`
    CREATE TABLE IF NOT EXISTS potion_effects (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL,
      item       TEXT    NOT NULL,
      value      REAL    NOT NULL CHECK (value > 0),
      started_ms INTEGER NOT NULL,
      ends_ms    INTEGER NOT NULL CHECK (ends_ms > started_ms),
      request_id TEXT    NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_potion_effects_req ON potion_effects (user_id, request_id);
    CREATE INDEX IF NOT EXISTS idx_potion_effects_user ON potion_effects (user_id, ends_ms);
    CREATE TRIGGER IF NOT EXISTS trg_potion_effects_no_update BEFORE UPDATE ON potion_effects
      BEGIN SELECT RAISE(ABORT, 'potion_effects est en ajout seul (#242)'); END;
    CREATE TRIGGER IF NOT EXISTS trg_potion_effects_no_delete BEFORE DELETE ON potion_effects
      BEGIN SELECT RAISE(ABORT, 'potion_effects est en ajout seul (#242)'); END;
  `);
}

const open = userId => { try { return rage.potionAccess(userId) && previews.access(KEY, userId).allowed === true; } catch (_) { return false; } };
/** Effet en cours : fini à l'instant exact `ends_ms`. */
function active(userId, nowMs = Date.now()) {
  try { return conn().prepare('SELECT * FROM potion_effects WHERE user_id = ? AND started_ms <= ? AND ends_ms > ? ORDER BY id DESC LIMIT 1').get(userId, nowMs, nowMs) ?? null; }
  catch (_) { return null; }   // table absente (bases de test partielles)
}
const effectView = r => (r ? { damage: r.value, startedMs: r.started_ms, endsMs: r.ends_ms } : null);

/** Règle commune au vrai jeu et à l'essai rapide : pourquoi cette potion ne peut pas être bue maintenant ; null = elle peut. */
function refusal({ force, rage: raging }) {
  if (force) return { code: 'force_active', message: 'Ta Potion de Force agit encore : rien n\'a été consommé.' };
  if (raging) return { code: 'rage_active', message: 'Une Rage est active : rien n\'a été consommé.' };
  return null;
}

/** Boit une potion : débit et effet dans la même transaction, idempotent par `requestId`. */
function drink(userId, { requestId } = {}, { mayWrite = () => true, nowMs = Date.now() } = {}) {
  if (!open(userId)) throw new RageError(404, 'Fonctionnalité indisponible.', 'preview_off');
  const req = rage.checkRequest(requestId);
  return db.runTransaction(() => {
    if (!mayWrite()) throw new RageError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const owned = () => rage.stockOf(userId)[POTION.id] ?? 0;
    const dup = conn().prepare('SELECT * FROM potion_effects WHERE user_id = ? AND request_id = ?').get(userId, req);
    if (dup) return { duplicate: true, active: effectView(dup), owned: owned() };
    const no = refusal({ force: active(userId, nowMs), rage: rage.activeSession(userId, nowMs) });
    if (no) throw new RageError(409, no.message, no.code);
    rage.playGuards(userId, nowMs);
    const { secs, damage } = require('./ragePotionCraft').settings().force;
    rage.consume(userId, POTION.id, `use:${req}`);
    conn().prepare('INSERT INTO potion_effects (user_id, item, value, started_ms, ends_ms, request_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(userId, POTION.id, damage, nowMs, nowMs + secs * 1000, req);
    db.logUserEvent(userId, 'force_potion', { damage, secs });
    return { duplicate: false, active: effectView(active(userId, nowMs)), owned: owned() };
  });
}

/** Bloc `force` de GET /api/rage ; null = fermée (un effet déjà lancé va jusqu'à son terme). */
function view(userId, nowMs = Date.now()) {
  const on = open(userId), eff = active(userId, nowMs);
  if (!on && !eff) return null;
  const { secs, damage } = require('./ragePotionCraft').settings().force;
  return { item: POTION.id, names: POTION.names, icon: POTION.icon, open: on, owned: on ? rage.stockOf(userId)[POTION.id] ?? 0 : 0, secs, damage, active: effectView(eff) };
}

/** Dégâts admis en plus par coup pour des frappes reçues entre `sinceMs` et `nowMs` ; 0 sans effet récent. */
function extraDamage(userId, sinceMs, nowMs = Date.now()) {
  try { return conn().prepare('SELECT MAX(value) v FROM potion_effects WHERE user_id = ? AND ends_ms > ? AND started_ms <= ?').get(userId, sinceMs - LATE_MS, nowMs).v ?? 0; }
  catch (_) { return 0; }
}

/** GO écrit du propriétaire (#242) : ouverte à tous une seule fois ; un choix fait au panel est respecté. */
const OPENING = { id: 'issue242-force-potion-public-2026-12-31',
  note: 'GO du propriétaire du 29/12/2026 (#242) : Potion de Force ouverte à tous les inscrits en bêta réelle ; dégâts fixes 30 s, fabriquée à l\'Atelier d\'alchimie, jamais achetable' };
function applyOpening(d = OPENING) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const actor = `décision ${d.id}`, s = previews.settings(KEY), fresh = s.mode === 'off' && s.updatedAt == null;
      if (fresh) previews.updateSettings(KEY, { mode: 'public', go: 'GO', note: d.note }, { actor });
      const out = { [KEY]: fresh ? 'public' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
        .run(d.id, `previews_${KEY}`, JSON.stringify({ [KEY]: s.mode }), JSON.stringify(out), fresh ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[force] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[force] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}

module.exports = { KEY, POTION, IMAGE, LATE_MS, OPENING, init, open, active, refusal, drink, view, extraDamage, applyOpening };
