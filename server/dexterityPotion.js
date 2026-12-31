'use strict';
/**
 * dexterityPotion.js — Potion de Dextérité (#275, GO du propriétaire du 30/12/2026) : pendant 30 s, les coups de pioche n'usent plus la réserve de frappes.
 *
 *   - EFFET : un coup manuel à pleine puissance consomme 0 charge. Dégâts, cadence, contrôle des frappes, classement, récompenses et œufs inchangés.
 *     La potion ne recharge rien : la recharge naturelle continue seule. Règle de Rage inchangée (#166) : un coup sans charge ne remplit pas la jauge.
 *   - ACTIVATION : même table, même transaction et mêmes gardes que la Potion de Force (forcePotion.drinkTimed). Refusée SANS consommation si une Force,
 *     une Dextérité ou une Rage est active, ou si la réserve est vide (pioche émoussée). Dans l'autre sens, Force et Rage sont refusées pendant l'effet.
 *   - CONTRÔLE : la réserve vit dans la sauvegarde ; `pickaxe.freeHits` (cumul) déclare les coups gratuits et pickaxeCharges.observeSave n'en admet que ce
 *     que les vraies fenêtres de `potion_effects` permettent à la cadence maximale. Le surplus compte comme des coups normaux et est signalé.
 *   - Fabrication, stock et limites : ceux des potions de Rage (ragePotionCraft.js). Drapeau `dexterity_potion` ; OFF : potions et lot en cours gardés.
 */
const db       = require('./db');
const previews = require('./previews');
const rage     = require('./rage');
const force    = require('./forcePotion');

const KEY = 'dexterity_potion';
const POTION = { id: 'dexterity', icon: '🪶', names: { fr: 'Potion de Dextérité', en: 'Dexterity Potion', nl: 'Behendigheidsdrank', es: 'Poción de Destreza' } };
const IMAGE = '/assets/rage/dexterity-128.webp';
/** Un coup peut avoir été porté juste avant l'observation précédente mais envoyé après (requête retardée). */
const LAG_MS = 15_000;

const open = userId => { try { return rage.potionAccess(userId) && previews.access(KEY, userId).allowed === true; } catch (_) { return false; } };
const active = (userId, nowMs = Date.now()) => force.effectOf(userId, POTION.id, nowMs);
const secs = () => require('./ragePotionCraft').settings().dexterity.secs;
const effectView = r => (r ? { startedMs: r.started_ms, endsMs: r.ends_ms } : null);

/** Règle commune au vrai jeu et à l'essai rapide ; null = la potion peut être bue. */
function refusal({ empty, ...running }) {
  const no = force.refusal(running);
  if (no) return no;
  return empty ? { code: 'blunt', message: 'Ta réserve est vide : recharge ta pioche d\'abord. Rien n\'a été consommé.' } : null;
}

/** Boit une potion : débit et effet dans la même transaction, idempotent par `requestId`. */
function drink(userId, body = {}, opts = {}) {
  return force.drinkTimed(userId, body, opts, { potion: POTION, open, view: effectView, value: () => 1, secs,
    refuse: (running, nowMs) => {
      const r = require('./pickaxeCharges').reserveOf(userId, nowMs);
      if (!r) return { code: 'no_reserve', message: 'Ta pioche ne s\'use pas en ce moment : rien n\'a été consommé.' };
      return refusal({ ...running, empty: r.empty });
    } });
}

/** Bloc `dexterity` de GET /api/rage ; null = fermée (un effet déjà lancé va jusqu'à son terme). */
function view(userId, nowMs = Date.now()) {
  const on = open(userId), eff = active(userId, nowMs);
  if (!on && !eff) return null;
  return { item: POTION.id, names: POTION.names, icon: POTION.icon, open: on, owned: on ? rage.stockOf(userId)[POTION.id] ?? 0 : 0, secs: secs(), active: effectView(eff) };
}

/** Coups gratuits possibles entre deux sauvegardes observées : temps réellement couvert par un effet × cadence maximale, plus une seconde de rafale. */
function freeHitsMax(userId, sinceMs, nowMs, maxCps) {
  let ms = 0;
  try {
    for (const r of db.getDb().prepare('SELECT started_ms s, ends_ms e FROM potion_effects WHERE user_id = ? AND item = ? AND ends_ms > ? AND started_ms < ?').all(userId, POTION.id, sinceMs - LAG_MS, nowMs)) {
      ms += Math.max(0, Math.min(r.e, nowMs) - Math.max(r.s, sinceMs - LAG_MS));
    }
  } catch (_) { return 0; }   // table absente (bases de test partielles)
  return ms > 0 ? Math.ceil((ms / 1000 + 1) * maxCps) : 0;
}

/** GO écrit du propriétaire (#275) : ouverte à tous une seule fois ; un choix fait au panel est respecté. */
const OPENING = { id: 'issue275-dexterity-potion-public-2026-12-31',
  note: 'GO du propriétaire du 30/12/2026 (#275) : Potion de Dextérité ouverte à tous les inscrits en bêta réelle ; 30 s sans user la réserve de pioche, fabriquée à l\'Atelier d\'alchimie, jamais achetable' };
const applyOpening = (d = OPENING) => force.openOnce(KEY, d);

module.exports = { KEY, POTION, IMAGE, LAG_MS, OPENING, open, active, refusal, drink, view, freeHitsMax, applyOpening };
