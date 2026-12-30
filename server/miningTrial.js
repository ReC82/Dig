'use strict';
/**
 * miningTrial.js — essai comparatif du minage profond (#266, règle #219) : la même suite de blocs avec les PV actuels puis proposés, 40 s de chaque côté.
 * Tirage du vrai jeu (blockHp.js, catalogue publié, Chance 12) et pioche prêtée ; courbe proposée dans miningCurve.js, non branchée sur la mine.
 * Tout l'état est dans `preview_sandbox_state` : aucun bloc, matériau, œuf, statistique ni classement réels.
 */
const Quick   = require('./quickTrial');
const blockHp = require('./blockHp');
const catalog = require('./blockCatalog');
const C       = require('./miningCurve');
const { VillageError } = require('./village');

const DEPTHS = [250, 530, 900], SIDES = ['now', 'next'], ROUND_MS = 40_000, GRACE_MS = 5_000, MAX_BLOCKS = 80, MAX_CPS = 20, LUCK = 2.2;
/** Pioches prêtées : niveau 15 sans relique, puis un joueur de plusieurs saisons (relique de dégâts, bonus permanents). */
const GEARS = { fresh: { damage: 15, auto: 6 }, veteran: { damage: 23.5, auto: 8 } };
const BOOSTED = new Set(['rare', 'epique', 'legendaire']);
const must = ok => { if (!ok) throw Quick.stale(); };
const bad = msg => { throw new VillageError(400, msg, 'bad_choice'); };

/** Blocs possibles à cette profondeur, dans l'ordre du catalogue (même tirage que Blocks._pickType). */
function poolAt(depth, luck = 1) {
  const l = catalog.getPublished().types.filter(t => t.active !== false && depth >= t.minDepth)
    .map(t => ({ id: t.id, hpBase: t.hpBase, rarity: t.rarity, w: (t.fadeFrom != null && depth > t.fadeFrom ? t.fadeWeight : t.weight) * (BOOSTED.has(t.rarity) ? luck : 1) }));
  const total = l.reduce((s, e) => s + e.w, 0);
  return l.map(e => ({ ...e, p: e.w / total }));
}
function pick(pool, r) { const total = pool.reduce((s, e) => s + e.w, 0); let x = r * total; for (const e of pool) { x -= e.w; if (x <= 0) return e; } return pool[pool.length - 1]; }
/** Suite de blocs : nature et résistance tirées séparément (#32), identiques des deux côtés ; seuls les PV et le rendement changent. */
function blocksOf(seed, depth, side, n = MAX_BLOCKS) {
  const kinds = poolAt(depth, LUCK), neutral = poolAt(depth);
  return Array.from({ length: n }, (_, i) => {
    const kind = pick(kinds, blockHp.firstRandom(seed, i + 1, 'type')), res = pick(neutral, blockHp.firstRandom(seed, i + 1, 'hp'));
    return { id: kind.id, hp: side === 'now' ? C.hpNow(res.hpBase, depth) : C.hpProposed(neutral, res.hpBase, depth), qty: C.YIELD_IDS.includes(kind.id) ? (side === 'now' ? 1 : C.yieldOf(kind.id, depth)) : 0 };
  });
}
/** Plus petit et plus grand PV d'une Pierre à cette profondeur : le tirage ne regarde pas le matériau. */
function rangeOf(depth, side) {
  const pool = poolAt(depth), hp = pool.map(e => (side === 'now' ? C.hpNow(e.hpBase, depth) : C.hpProposed(pool, e.hpBase, depth)));
  return [Math.min(...hp), Math.max(...hp)];
}

const seedOf = () => 1 + Math.floor(Math.random() * 0xfffffffe);
const trial = Quick.create({
  key: 'mining_trial',
  fresh: () => ({ stock: Quick.kit(), job: null, depth: 530, gear: 'veteran', seed: seedOf(), round: null, results: {} }),
  // Manche abandonnée (fenêtre fermée) : effacée, elle se relance
  settle: (s, now) => { if (s.round && now > s.round.endsAt + GRACE_MS) s.round = null; },
  actions: {
    setup(s, now, body) {
      must(!s.round); const depth = body.depth ?? s.depth, gear = body.gear ?? s.gear;
      if (!DEPTHS.includes(depth) || !Object.hasOwn(GEARS, String(gear))) bad('Choix inconnu.');
      Object.assign(s, { depth, gear, seed: seedOf(), results: {} });
    },
    start(s, now, body) {
      must(!s.round); if (!SIDES.includes(body.side)) bad('Choix inconnu.');
      s.round = { side: body.side, startedAt: now, endsAt: now + ROUND_MS };
    },
    /** `hits` : coups donnés sur chaque bloc cassé. Un résultat impossible (trop de coups, dégâts insuffisants) est refusé. */
    finish(s, now, body) {
      const r = s.round, g = GEARS[s.gear], hits = body.hits; must(r);
      const sec = (Math.min(now, r.endsAt) - r.startedAt) / 1000 + 1;
      if (!Array.isArray(hits) || hits.length > MAX_BLOCKS || hits.some(h => !Number.isSafeInteger(h) || h < 0)) bad('Résultat illisible.');
      const list = blocksOf(s.seed, s.depth, r.side, hits.length), total = hits.reduce((a, b) => a + b, 0);
      const need = list.reduce((a, b) => a + b.hp, 0);
      if (total > sec * MAX_CPS || need > total * g.damage + sec * g.auto) bad('Résultat impossible.');
      s.results[r.side] = { sec: Math.max(1, Math.round((Math.min(now, r.endsAt) - r.startedAt) / 1000)), blocks: list.map((b, i) => ({ id: b.id, hp: b.hp, hits: hits[i] })), materials: list.reduce((a, b) => a + b.qty, 0) };
      s.round = null;
    },
  },
});

function view(userId) {
  const s = trial.read(userId), r = s.round, legend = poolAt(s.depth, LUCK).reduce((a, e) => a + (e.rarity === 'legendaire' ? e.p : 0), 0);
  return { live: require('./miningRules').active() > 0, mode: trial.mode(userId), now: trial.now(), stock: s.stock, job: null, depth: s.depth, depths: DEPTHS, gear: s.gear, gears: GEARS, roundMs: ROUND_MS, results: s.results,
    ranges: { now: rangeOf(s.depth, 'now'), next: rangeOf(s.depth, 'next') }, legendOneIn: Math.round(1 / legend),
    round: r && { side: r.side, startedAt: r.startedAt, endsAt: r.endsAt, blocks: blocksOf(s.seed, s.depth, r.side) } };
}

const OPENING = { id: 'issue266-mining-free-test-2026-12-30', note: 'GO écrit du propriétaire du 29/12/2026 (#266) : essai isolé « actuel / proposé » du minage profond, 1 à 3 minutes, sans gain ; aucun changement de la vraie mine' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/mining', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, blocksOf, rangeOf, poolAt, DEPTHS, GEARS, ROUND_MS, MAX_BLOCKS, OPENING, applyOpening, register };
