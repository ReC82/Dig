'use strict';
/**
 * ragePotionTest.js — TEST GRATUIT des potions de Rage (#166, décision du propriétaire du 26/12/2026, mode `test` de #139).
 *
 * Une petite mine d'essai par compte, séparée du vrai minage : ses blocs, sa pioche, ses potions et sa minuterie n'existent qu'ici.
 *   - Stockage UNIQUE : la ligne `preview_sandbox_state` (fonctionnalité `rage_potions`, compte). Ce module n'écrit dans aucune autre table
 *     et ne lit jamais la sauvegarde ni le stock réel de potions (test/rage-potions-test-166.test.js compare toute la base avant / après).
 *   - Mêmes règles que la vraie Rage : durées et maintien du barème (rage.settings), horodatage serveur, un bloc par maintien, durée
 *     non cumulable, coffres compris. Blocs tirés du catalogue publié avec les probabilités et la résistance de leur profondeur.
 *   - Potions d'essai : une de chaque par compte, recharge gratuite et illimitée. Aucun gain : rien n'est crédité, un coffre est vide.
 * Ouvert seulement quand `rage_potions` est en mode `test` et la Rage ouverte au compte (rage.potionTestAccess).
 */

const crypto   = require('crypto');
const db       = require('./db');
const previews = require('./previews');
const rage     = require('./rage');

const KEY = rage.POTIONS_KEY;
const START_DEPTH = 100;      // profondeur du premier palier de potion
const HIT_DAMAGE = 10;        // pioche d'essai, identique pour tous
const CHEST_EVERY = 4;        // un coffre tous les 4 blocs : la Rage les détruit aussi
const HOLD_TOLERANCE_MS = 80; // même marge que la vraie Rage
const REQ_RE = /^[A-Za-z0-9_-]{8,64}$/;
const { RageError } = rage;

const _req = (id) => { const r = String(id ?? ''); if (!REQ_RE.test(r)) throw new RageError(400, 'Clé de requête invalide.', 'bad_request_id'); return r; };
const _fullStock = () => Object.fromEntries(rage.POTIONS.map(p => [p.id, 1]));

/** Bloc d'essai : nature et résistance tirées séparément, comme dans le jeu (#32). */
function _spawn(seq) {
  const catalog = require('./blockCatalog');
  const types = catalog.getPublished().types.filter(t => !t.festive), depth = START_DEPTH + seq - 1;
  const chest = seq % CHEST_EVERY === 0;
  const pick = (list) => {
    const odds = catalog.odds(list, depth);
    let r = crypto.randomInt(1_000_000) / 1_000_000;
    for (const o of odds) { r -= o.p; if (r <= 0) return list.find(t => t.id === o.id); }
    return list.find(t => t.id === odds[odds.length - 1]?.id) ?? null;
  };
  const type = pick(types.filter(t => (t.category === 'coffre') === chest)) ?? pick(types);
  const hp = Math.ceil(pick(types).hpBase * (1 + (depth - 1) * 0.12));
  return { seq, depth, id: type.id, hp, chest: type.category === 'coffre' };
}

function _load(uid) {
  const s = previews.getState(KEY, uid);
  if (s && s.v === 1) return s;
  return { v: 1, block: _spawn(1), stock: _fullStock(), session: null, hold: null, broken: 0, lastBreak: null };
}
const _active = (s, nowMs) => (s.session && s.session.endsMs > nowMs ? s.session : null);

function _view(s, nowMs) {
  const cfg = rage.settings(), a = _active(s, nowMs);
  return {
    mode: 'test', serverNow: nowMs, holdMs: cfg.holdMs, hitDamage: HIT_DAMAGE, block: s.block, broken: s.broken,
    active: a ? { item: a.item, startedMs: a.startedMs, endsMs: a.endsMs } : null,
    session: s.session ? { item: s.session.item, broken: s.session.broken } : null,
    potions: rage.POTIONS.map(p => ({ item: p.id, tier: p.tier, names: p.names, secs: cfg[`potion${p.tier}Secs`], owned: s.stock[p.id] ?? 0 })),
  };
}

/** Lit l'état d'essai, applique `fn`, enregistre : une transaction, une seule ligne écrite. */
function _run(userId, nowMs, fn) {
  if (!rage.potionTestAccess(userId)) throw new RageError(404, 'Fonctionnalité indisponible.', 'preview_off');
  return db.runTransaction(() => {
    const s = _load(userId);
    const extra = fn(s) ?? {};
    previews.setState(KEY, userId, s);
    return { ..._view(s, nowMs), ...extra };
  });
}
function _mustBlock(s, seq) {
  if (Number(seq) !== s.block.seq) throw new RageError(409, 'Le bloc a changé : maintiens à nouveau.', 'block_mismatch');
}
function _destroyed(s, by, req = null) {
  const b = s.block;
  s.lastBreak = { req, by, seq: b.seq, id: b.id, chest: b.chest };
  s.broken += 1; s.hold = null; s.block = _spawn(b.seq + 1);
  return { broke: s.lastBreak };
}

const view = (userId, { nowMs = Date.now() } = {}) => _run(userId, nowMs, () => null);

/** Boit une potion d'essai. Relance de la même requête : même réponse, rien de plus consommé. */
function drink(userId, { item, requestId } = {}, { nowMs = Date.now() } = {}) {
  const req = _req(requestId), p = rage.POTIONS.find(x => x.id === item);
  if (!p) throw new RageError(400, 'Potion inconnue.', 'not_potion');
  return _run(userId, nowMs, (s) => {
    if (s.session?.req === req) return null;
    if (_active(s, nowMs)) throw new RageError(409, 'Une Rage est déjà active : rien n\'a été consommé.', 'already_active');
    if (!(s.stock[p.id] > 0)) throw new RageError(409, 'Tu n\'as pas cette potion.', 'no_potion');
    s.stock[p.id] -= 1; s.hold = null;
    s.session = { req, item: p.id, startedMs: nowMs, endsMs: nowMs + rage.settings()[`potion${p.tier}Secs`] * 1000, broken: 0 };
  });
}

/** Potions d'essai rendues : gratuit, illimité, jamais pendant une Rage. */
function refill(userId, _body = {}, { nowMs = Date.now() } = {}) {
  return _run(userId, nowMs, (s) => {
    if (_active(s, nowMs)) throw new RageError(409, 'Une Rage est déjà active : rien n\'a été consommé.', 'already_active');
    s.stock = _fullStock();
  });
}

function hold(userId, { seq } = {}, { nowMs = Date.now() } = {}) {
  return _run(userId, nowMs, (s) => {
    if (!_active(s, nowMs)) throw new RageError(409, 'La Rage n\'est pas active.', 'expired');
    _mustBlock(s, seq);
    s.hold = { seq: s.block.seq, startedMs: nowMs, req: s.session.req };
  });
}
const holdCancel = (userId, _body = {}, { nowMs = Date.now() } = {}) => _run(userId, nowMs, (s) => { s.hold = null; });

function breakBlock(userId, { seq, requestId } = {}, { nowMs = Date.now() } = {}) {
  const req = _req(requestId);
  return _run(userId, nowMs, (s) => {
    if (s.lastBreak?.req === req) return { broke: s.lastBreak };
    if (!_active(s, nowMs)) throw new RageError(409, 'La Rage est terminée : rien n\'a été détruit.', 'expired');
    _mustBlock(s, seq);
    if (!s.hold || s.hold.seq !== s.block.seq || s.hold.req !== s.session.req) throw new RageError(409, 'Maintiens le bloc pendant toute la durée.', 'no_hold');
    if (nowMs - s.hold.startedMs < rage.settings().holdMs - HOLD_TOLERANCE_MS) throw new RageError(409, 'Maintien trop court.', 'hold_short');
    s.session.broken += 1;
    return _destroyed(s, 'rage', req);
  });
}

/** Bloc d'essai achevé à la pioche d'essai (coups comptés par l'écran : sans enjeu, seul le total est vérifié). */
function mine(userId, { seq, hits } = {}, { nowMs = Date.now() } = {}) {
  return _run(userId, nowMs, (s) => {
    _mustBlock(s, seq);
    if (!Number.isSafeInteger(hits) || hits * HIT_DAMAGE < s.block.hp) throw new RageError(409, 'Le bloc tient encore.', 'not_broken');
    return _destroyed(s, 'pickaxe');
  });
}

module.exports = { START_DEPTH, HIT_DAMAGE, CHEST_EVERY, view, drink, refill, hold, holdCancel, breakBlock, mine };
