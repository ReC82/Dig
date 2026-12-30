'use strict';
/**
 * survivalTrial.js — essai gratuit de l'Épreuve des profondeurs (#245, règle #219) : un Digling prêté, des vagues courtes qui durcissent vite, un choix, la
 * défaite, le record et la récompense simulée, en une à trois minutes. Mêmes règles que le vrai mode (survivalCore.js), adversaires calibrés pour l'essai.
 * Tout l'état est dans `preview_sandbox_state` : aucune autre table n'est écrite.
 */
const Quick     = require('./quickTrial');
const Combat    = require('./wildCaveCombat');
const Core      = require('./survivalCore');
const creatures = require('./creatures');
const survival  = require('./survival');
const { ARENA, FAUNA } = require('./survivalData');
const { TRIAL } = require('./wildCaveData');
const { VillageError } = require('./village');

const RULES = { ...Core.RULES, combat: Combat.RULES, choiceEvery: 2, bossEvery: 3, maxWaves: 12, foe: { hp: [22, 6], atk: [6, 1.9], def: [5, 1], shield: [0, 1], speed: [8, 0.3] } };
const WAVES = [1, 2, 3, 4, 5];   // seuils ramenés à la durée de l'essai ; lots du vrai barème
const stale = Quick.stale, must = ok => { if (!ok) throw stale(); };
const loan = () => creatures.speciesView(TRIAL.loanSpeciesId, false);
const pool = () => FAUNA.filter(id => id !== TRIAL.loanSpeciesId);
const tiers = () => survival.settings().tiers.slice(0, WAVES.length).map((t, i) => ({ ...t, wave: WAVES[i] }));

function save(s, run) {
  s.run = run;
  if (run.phase !== 'over') return;
  const items = {}, reached = tiers().filter(t => t.wave <= run.cleared && !s.paid.includes(t.wave));
  for (const t of reached) for (const [k, q] of Object.entries(t.items)) items[k] = (items[k] ?? 0) + q;
  const xp = reached.reduce((a, t) => a + t.xp, 0);
  s.last = { uuid: `essai:${s.n}`, waves: run.cleared, end: run.end, record: Math.max(s.best, run.cleared), isRecord: run.cleared > s.best, tiers: reached.map(t => t.wave), gain: xp ? { xp, from: 1, level: 1 } : null, items: Object.entries(items).map(([item, qty]) => ({ item, qty })), seals: [] };
  s.paid.push(...s.last.tiers); s.best = s.last.record; s.run = null; s.me = null;
}
const current = (s, body) => { must(s.run && body.runUuid === `essai:${s.n}` && body.wave === s.run.wave); return s.run; };

const trial = Quick.create({
  key: 'survival_trial',
  fresh: () => ({ stock: Quick.kit(), job: null, n: 0, run: null, me: null, best: 0, paid: [], last: null }),
  actions: {
    start(s) { must(!s.run); const sp = loan(); s.n += 1; s.me = Core.fighter({ stats: Object.fromEntries(Core.STATS.map(k => [k, Number(sp.stats[k]) || 0])), typeId: sp.typeId }, RULES); s.run = Core.begin(s.me, RULES, pool()); },
    turn(s, now, body) {
      const run = current(s, body); must(run.phase === 'fight' && body.turn === run.combat.turn);
      if (!Combat.ACTIONS.includes(body.action)) throw new VillageError(400, 'Action inconnue.', 'bad_action');
      if (body.action === 'skill' && !Combat.ready(run.combat, s.me)) throw new VillageError(409, 'Compétence en recharge.', 'cooldown');
      const r = Core.act(run, body.action, s.me, RULES, pool()); save(s, r.run);
      return { events: r.events, won: r.won, over: r.run.phase === 'over' };
    },
    next(s, now, body) {
      const run = current(s, body), choice = body.choice ?? null; must(run.phase === 'next' || run.phase === 'choice');
      if ((run.phase === 'choice') !== ['heal', 'shield'].includes(choice)) throw new VillageError(400, 'Choix invalide.', 'bad_choice');
      save(s, Core.next(run, choice, s.me, RULES));
    },
    end(s, now, body) { save(s, Core.stop(current(s, body))); return { over: true }; },
  },
});

function view(userId) {
  const s = trial.read(userId), sp = loan(), who = { names: sp.names, image: sp.image, icon: sp.icon, color: sp.color, facing: sp.facing, skill: sp.skills.active[0]?.names ?? null, skillId: sp.skills.active[0]?.id ?? null }, t = tiers();
  return { trial: true, mode: trial.mode(userId), now: trial.now(), stock: s.stock, job: null, staminaCost: 0, arena: ARENA.image, choiceEvery: RULES.choiceEvery, bossEvery: RULES.bossEvery, maxWaves: RULES.maxWaves,
    run: s.run ? survival.runView({ uuid: `essai:${s.n}`, run: s.run, me: s.me, rules: RULES, who }) : null, best: s.best ? { waves: s.best, level: 1, names: sp.names, image: sp.image, icon: sp.icon } : null,
    tiers: t.map(x => ({ ...x, done: s.paid.includes(x.wave) })), firsts: [], items: survival.itemsView(t), last: s.last, history: [], seals: null,
    fighters: [{ uuid: 'essai', loan: true, level: 1, names: sp.names, image: sp.image, icon: sp.icon, skill: who.skill, ability: null, state: 'ready' }] };
}

const OPENING = { id: 'issue245-survival-free-test-2026-12-29', note: 'GO écrit du propriétaire du 29/12/2026 (#245) : essai gratuit public isolé de 1 à 3 minutes de l\'Épreuve des profondeurs, TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/survival', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, RULES, OPENING, applyOpening, register };
