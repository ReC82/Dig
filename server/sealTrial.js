'use strict';
/**
 * sealTrial.js — essai rapide des sceaux (#232, règle #219) : casser un bloc, trouver un sceau, l'apprendre à un Digling prêté, puis combattre avec le
 * talent natal ET avec la compétence apprise, en une à trois minutes. Moteur et effets du vrai jeu (wildCaveCombat.js, seals.settings) ; adversaire
 * d'entraînement dont la carapace montre la différence. Tout l'état est dans `preview_sandbox_state` : aucune autre table n'est écrite.
 */
const Quick     = require('./quickTrial');
const Combat    = require('./wildCaveCombat');
const creatures = require('./creatures');
const seals     = require('./seals');
const { CAVES, TRIAL, posesOf } = require('./wildCaveData');
const { VillageError } = require('./village');

const SEAL = 'frappe_fissurante', CAVE = CAVES[0], STAGE = CAVE.stages[0];
const FOE = { hp: 58, atk: 8, def: 10, shield: 0, speed: 8, pattern: ['strike', 'gather', 'shell', 'smash'] };
const stale = Quick.stale, must = ok => { if (!ok) throw stale(); };
const loan = () => creatures.speciesView(TRIAL.loanSpeciesId, false);
const STATS = ['hp', 'atk', 'def', 'shield', 'speed'];

const trial = Quick.create({
  key: 'seals_trial',
  fresh: () => ({ stock: Quick.kit(), job: null, found: false, learned: false, pick: 'native', fights: {}, battle: null, n: 0 }),
  actions: {
    find(s) { must(!s.found); s.found = true; },
    learn(s) { must(s.found && !s.learned); s.learned = true; s.pick = 'learned'; },
    pick(s, now, body) { must(s.learned && !s.battle && ['native', 'learned'].includes(body.ability)); s.pick = body.ability; },
    fight(s) {
      must(s.learned && !s.battle);
      const sp = loan(), me = { ...Object.fromEntries(STATS.map(k => [k, Number(sp.stats[k]) || 0])), typeId: sp.typeId, ...(s.pick === 'learned' ? { ability: { id: SEAL, ...seals.settings().seals[SEAL].effect } } : {}) };
      s.n += 1; s.battle = { n: s.n, pick: s.pick, me, state: Combat.begin(me, FOE) };
    },
    turn(s, now, body) {
      const b = s.battle; must(b && body.n === b.n && body.turn === b.state.turn);
      if (!Combat.ACTIONS.includes(body.action)) throw new VillageError(400, 'Action inconnue.', 'bad_action');
      if (body.action === 'skill' && !Combat.ready(b.state, b.me)) throw new VillageError(409, 'Compétence en recharge.', 'cooldown');
      const r = Combat.play(b.state, body.action, b.me, FOE), out = r.state.outcome;
      b.state = r.state;
      if (out) {   // l'autre capacité est proposée d'office : les deux combats se comparent
        s.fights[b.pick] = { won: out === 'won', turns: r.state.turn, hp: r.state.hp, max: b.me.hp }; s.battle = null;
        const other = b.pick === 'native' ? 'learned' : 'native'; if (out === 'won' && !s.fights[other]?.won) s.pick = other;
      }
      return { events: r.events, outcome: out };
    },
  },
});

function view(userId) {
  const s = trial.read(userId), sp = loan(), foe = creatures.speciesView(CAVE.speciesId, true), b = s.battle, native = sp.skills.active[0] ?? null, learned = seals.info(SEAL);
  const done = !!s.fights.native?.won && !!s.fights.learned?.won, ability = b?.me.ability ? learned : null;
  return { mode: trial.mode(userId), now: trial.now(), stock: s.stock, job: null, step: b ? 'fight' : !s.found ? 'mine' : !s.learned ? 'found' : done ? 'done' : 'ready', pick: s.pick, fights: s.fights,
    seal: { ...learned, effect: seals.settings().seals[SEAL].effect }, native: native && { names: native.names }, digling: { names: sp.names, image: sp.image, icon: sp.icon },
    cave: { id: CAVE.id, images: { arena: CAVE.images.arena }, colony: { names: foe.names, image: foe.image, icon: foe.icon, color: foe.color, facing: foe.facing, poses: posesOf(foe.image) }, stages: [{ id: STAGE.id, level: STAGE.level, guardian: false }] },
    battle: b && { uuid: `essai:${b.n}`, n: b.n, stageId: STAGE.id, turn: b.state.turn, cooldown: b.state.cooldown, status: { ward: b.state.wardLeft ?? 0, thorns: b.state.thornsLeft ?? 0 },
      me: { ...b.me, left: b.state.hp, shieldLeft: b.state.shield, names: sp.names, image: sp.image, icon: sp.icon, color: sp.color, facing: sp.facing, ability, skill: ability?.names ?? native?.names ?? null, skillId: ability?.id ?? native?.id ?? null },
      foe: { ...FOE, pattern: undefined, left: b.state.foeHp, shieldLeft: b.state.foeShield }, forecast: Combat.forecast(b.state, b.me, FOE) } };
}

const OPENING = { id: 'issue232-seals-free-test-2026-12-29', note: 'GO écrit du propriétaire du 29/12/2026 (#232) : essai gratuit public isolé de 1 à 3 minutes des sceaux de maîtrise, TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/seals', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, SEAL, FOE, OPENING, applyOpening, register };
