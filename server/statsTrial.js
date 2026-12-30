'use strict';
/**
 * statsTrial.js — essai rapide des statistiques par niveau (#254, règle #219) : un Digling prêté au niveau choisi, un combat contre un adversaire lent, rapide
 * ou de même initiative, et deux expéditions parties ensemble (niveau 1 et niveau maximum). Formules et moteur du vrai jeu (diglingStats.js,
 * wildCaveCombat.js) ; durées d'expédition ÷ 100, propres à l'essai. Tout l'état est dans `preview_sandbox_state` : aucune autre table n'est écrite.
 */
const Quick     = require('./quickTrial');
const Combat    = require('./wildCaveCombat');
const Stats     = require('./diglingStats');
const creatures = require('./creatures');
const training  = require('./training');
const explore   = require('./creatureExplore');
const { CAVES, TRIAL, posesOf } = require('./wildCaveData');
const { VillageError } = require('./village');

const CAVE = CAVES[0], STAGE = CAVE.stages[0], SPEEDUP = 100;
const FOE = { hp: 46, atk: 9, def: 8, shield: 0, pattern: ['strike', 'gather', 'smash'] };
/** Initiative de l'adversaire, d'après celle du Digling prêté : toujours l'ordre annoncé, quel que soit le niveau. */
const RIVALS = { slow: v => Math.max(0, v - 6), fast: v => v + 6, tie: v => v };
const must = ok => { if (!ok) throw Quick.stale(); };
const maxLevel = () => training.settings().curve.maxLevel, levels = () => [...new Set([1, Math.min(5, maxLevel()), maxLevel()])];
const loan = () => { const sp = creatures.speciesView(TRIAL.loanSpeciesId, false); return { ...sp, at: level => Stats.effective({ birth: sp.stats, level, sp }), trip: level => Stats.tripMs(explore.settings().normal.durationMinutes * 60_000, Stats.speedAt(sp, level)) }; };

const trial = Quick.create({
  key: 'stats_trial',
  fresh: () => ({ stock: Quick.kit(), job: null, level: 1, fights: {}, battle: null, race: null, n: 0 }),
  actions: {
    level(s, now, body) { must(!s.battle && !s.job); if (!levels().includes(body.level)) throw new VillageError(400, 'Niveau inconnu.', 'bad_level'); s.level = body.level; },
    fight(s, now, body) {
      must(!s.battle && !s.job); if (!Object.hasOwn(RIVALS, String(body.rival))) throw new VillageError(400, 'Adversaire inconnu.', 'bad_rival');
      const sp = loan(), me = { ...sp.at(s.level), typeId: sp.typeId }, foe = { ...FOE, speed: RIVALS[body.rival](me.speed) };
      s.n += 1; s.battle = { n: s.n, rival: body.rival, level: s.level, me, foe, state: Combat.begin(me, foe) };
    },
    turn(s, now, body) {
      const b = s.battle; must(b && body.n === b.n && body.turn === b.state.turn);
      if (!Combat.ACTIONS.includes(body.action)) throw new VillageError(400, 'Action inconnue.', 'bad_action');
      if (body.action === 'skill' && !Combat.ready(b.state, b.me)) throw new VillageError(409, 'Compétence en recharge.', 'cooldown');
      const r = Combat.play(b.state, body.action, b.me, b.foe), out = r.state.outcome;
      b.state = r.state;
      if (out) { s.fights[b.rival] = { won: out === 'won', turns: r.state.turn, hp: r.state.hp, max: b.me.hp, level: b.level }; s.battle = null; }
      return { events: r.events, outcome: out };
    },
    leave(s) { must(s.battle); s.battle = null; },
    race(s, now) {
      must(!s.battle && !s.job); const sp = loan();
      const runs = [1, maxLevel()].map(level => ({ level, realMs: sp.trip(level), endsAt: now + Math.round(sp.trip(level) / SPEEDUP) }));
      s.race = null; s.job = { kind: 'race', startedAt: now, endsAt: Math.max(...runs.map(r => r.endsAt)), runs };
    },
  },
  settle: (s, now) => { if (s.job?.kind === 'race' && now >= s.job.endsAt) { s.race = s.job.runs.map(({ level, realMs }) => ({ level, realMs })); s.job = null; } },
});

function view(userId) {
  const s = trial.read(userId), sp = loan(), b = s.battle, foe = creatures.speciesView(CAVE.speciesId, true), native = sp.skills.active[0] ?? null, max = maxLevel();
  const growth = Stats.growthView({ birth: sp.stats, level: s.level, sp, maxLevel: max });
  return { mode: trial.mode(userId), now: trial.now(), stock: s.stock, job: s.job, step: b ? 'fight' : s.job ? 'race' : 'home', level: s.level, levels: levels(), fights: s.fights, race: s.race, speedup: SPEEDUP,
    digling: { names: sp.names, image: sp.image, icon: sp.icon, level: s.level, stats: sp.at(s.level), growth }, tripMs: sp.trip(s.level), baseMs: explore.settings().normal.durationMinutes * 60_000,
    cave: { id: CAVE.id, images: { arena: CAVE.images.arena }, colony: { names: foe.names, image: foe.image, icon: foe.icon, color: foe.color, facing: foe.facing, poses: posesOf(foe.image) }, stages: [{ id: STAGE.id, level: STAGE.level, guardian: false }] },
    battle: b && { uuid: `essai:${b.n}`, n: b.n, rival: b.rival, stageId: STAGE.id, turn: b.state.turn, cooldown: b.state.cooldown, status: { ward: 0, thorns: 0 },
      me: { ...b.me, left: b.state.hp, shieldLeft: b.state.shield, names: sp.names, image: sp.image, icon: sp.icon, color: sp.color, facing: sp.facing, ability: null, skill: native?.names ?? null, skillId: native?.id ?? null },
      foe: { ...b.foe, pattern: undefined, left: b.state.foeHp, shieldLeft: b.state.foeShield }, forecast: Combat.forecast(b.state, b.me, b.foe) } };
}

const OPENING = { id: 'issue254-stats-free-test-2026-12-30', note: 'GO écrit du propriétaire du 29/12/2026 (#254) : essai isolé accéléré de 1 à 3 minutes (progression, combat, expédition), TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/stats', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, SPEEDUP, OPENING, applyOpening, register };
