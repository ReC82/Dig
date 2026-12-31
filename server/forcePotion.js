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
/** Effet en cours de cette potion (Force, ou Dextérité #275 dans la même table) : fini à l'instant exact `ends_ms`. */
function effectOf(userId, item, nowMs = Date.now()) {
  try { return conn().prepare('SELECT * FROM potion_effects WHERE user_id = ? AND item = ? AND started_ms <= ? AND ends_ms > ? ORDER BY id DESC LIMIT 1').get(userId, item, nowMs, nowMs) ?? null; }
  catch (_) { return null; }   // table absente (bases de test partielles)
}
const active = (userId, nowMs = Date.now()) => effectOf(userId, POTION.id, nowMs);
const effectView = r => (r ? { damage: r.value, startedMs: r.started_ms, endsMs: r.ends_ms } : null);

/** Règle commune aux potions à durée et à leurs essais rapides : jamais deux effets à la fois ; null = la potion peut être bue. */
function refusal({ force, dexterity, rage: raging }) {
  if (force) return { code: 'force_active', message: 'Ta Potion de Force agit encore : rien n\'a été consommé.' };
  if (dexterity) return { code: 'dex_active', message: 'Ta Potion de Dextérité agit encore : rien n\'a été consommé.' };
  if (raging) return { code: 'rage_active', message: 'Une Rage est active : rien n\'a été consommé.' };
  return null;
}

/** Effets en cours d'un joueur, pour `refusal`. */
const running = (userId, nowMs = Date.now()) => ({ force: active(userId, nowMs), dexterity: effectOf(userId, 'dexterity', nowMs), rage: rage.activeSession(userId, nowMs) });

/** Boit une potion à durée : débit et effet dans la même transaction, idempotent par `requestId`. `def` décrit la potion (Force, Dextérité). */
function drinkTimed(userId, { requestId } = {}, { mayWrite = () => true, nowMs = Date.now() } = {}, def) {
  if (!def.open(userId)) throw new RageError(404, 'Fonctionnalité indisponible.', 'preview_off');
  const req = rage.checkRequest(requestId), id = def.potion.id;
  return db.runTransaction(() => {
    if (!mayWrite()) throw new RageError(409, 'Partie ouverte sur un autre appareil.', 'not_controller');
    const owned = () => rage.stockOf(userId)[id] ?? 0;
    const dup = conn().prepare('SELECT * FROM potion_effects WHERE user_id = ? AND request_id = ?').get(userId, req);
    if (dup && dup.item !== id) throw new RageError(409, 'Clé de requête déjà utilisée.', 'request_reused');
    if (dup) return { duplicate: true, active: def.view(dup), owned: owned() };
    const no = def.refuse(running(userId, nowMs), nowMs);
    if (no) throw new RageError(409, no.message, no.code);
    rage.playGuards(userId, nowMs);
    const secs = def.secs(), value = def.value();
    rage.consume(userId, id, `use:${req}`);
    conn().prepare('INSERT INTO potion_effects (user_id, item, value, started_ms, ends_ms, request_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(userId, id, value, nowMs, nowMs + secs * 1000, req);
    db.logUserEvent(userId, `${id}_potion`, { value, secs });
    return { duplicate: false, active: def.view(effectOf(userId, id, nowMs)), owned: owned() };
  });
}
const effectSettings = () => require('./ragePotionCraft').settings().force;
const drink = (userId, body, opts) => drinkTimed(userId, body, opts, { potion: POTION, open, view: effectView, refuse: refusal, value: () => effectSettings().damage, secs: () => effectSettings().secs });

/** Bloc `force` de GET /api/rage ; null = fermée (un effet déjà lancé va jusqu'à son terme). */
function view(userId, nowMs = Date.now()) {
  const on = open(userId), eff = active(userId, nowMs);
  if (!on && !eff) return null;
  const { secs, damage } = effectSettings();
  return { item: POTION.id, names: POTION.names, icon: POTION.icon, open: on, owned: on ? rage.stockOf(userId)[POTION.id] ?? 0 : 0, secs, damage, active: effectView(eff) };
}

/** Dégâts admis en plus par coup pour des frappes reçues entre `sinceMs` et `nowMs` ; 0 sans effet récent. */
function extraDamage(userId, sinceMs, nowMs = Date.now()) {
  try { return conn().prepare('SELECT MAX(value) v FROM potion_effects WHERE user_id = ? AND item = ? AND ends_ms > ? AND started_ms <= ?').get(userId, POTION.id, sinceMs - LATE_MS, nowMs).v ?? 0; }
  catch (_) { return 0; }
}

/** GO écrit du propriétaire (#242) : ouverte à tous une seule fois ; un choix fait au panel est respecté. */
const OPENING = { id: 'issue242-force-potion-public-2026-12-31',
  note: 'GO du propriétaire du 29/12/2026 (#242) : Potion de Force ouverte à tous les inscrits en bêta réelle ; dégâts fixes 30 s, fabriquée à l\'Atelier d\'alchimie, jamais achetable' };
/** Ouvre un drapeau à tous une seule fois, et seulement s'il n'a jamais été réglé. */
function openOnce(key, d) {
  const c = conn();
  try { c.prepare('SELECT 1 FROM admin_config_decisions LIMIT 1').get(); } catch (_) { return null; }
  try {
    const done = db.runTransaction(() => {
      if (c.prepare('SELECT 1 FROM admin_config_decisions WHERE id = ?').get(d.id)) return null;
      const actor = `décision ${d.id}`, s = previews.settings(key), fresh = s.mode === 'off' && s.updatedAt == null;
      if (fresh) previews.updateSettings(key, { mode: 'public', go: 'GO', note: d.note }, { actor });
      const out = { [key]: fresh ? 'public' : `inchangé (${s.mode})` };
      c.prepare('INSERT INTO admin_config_decisions (id, config_key, old_value, new_value, outcome) VALUES (?,?,?,?,?)')
        .run(d.id, `previews_${key}`, JSON.stringify({ [key]: s.mode }), JSON.stringify(out), fresh ? 'applied' : 'skipped');
      return out;
    });
    if (done) console.log(`[potions] Décision ${d.id} : ${JSON.stringify(done)}`);
    return done && { id: d.id, done };
  } catch (err) {
    console.warn(`[potions] Décision ${d.id} non appliquée (retentée au prochain démarrage) : ${err.message}`);
    return { id: d.id, error: err.message };
  }
}
const applyOpening = (d = OPENING) => openOnce(KEY, d);

module.exports = { KEY, POTION, IMAGE, LATE_MS, OPENING, init, open, active, effectOf, refusal, drink, drinkTimed, openOnce, view, extraDamage, applyOpening };
