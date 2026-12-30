'use strict';
/**
 * skillTrial.js — essai rapide des compétences par emplacement (#255, règle #219) : un Digling prêté dont on choisit l'affinité connaît toutes les compétences
 * compatibles ; on équipe attaque, protection et talent, puis on combat un adversaire plus rapide que lui, protégé par un bouclier. Effets réglés au panel, moteur
 * du vrai jeu (wildCaveCombat.js). Tout l'état est dans `preview_sandbox_state` : aucune autre table n'est écrite.
 */
const Quick     = require('./quickTrial');
const Combat    = require('./wildCaveCombat');
const Stats     = require('./diglingStats');
const creatures = require('./creatures');
const seals     = require('./seals');
const { SEALS } = require('./sealData');
const { CAVES, TRIAL, posesOf } = require('./wildCaveData');
const { VillageError } = require('./village');

const CAVE = CAVES[0], STAGE = CAVE.stages[0], LEVEL = 5, PET = 'essai', KEEP = 3;
const FOE = { hp: 120, atk: 13, def: 10, shield: 12, pattern: ['strike', 'gather', 'smash', 'shell'] };   // un de chaque geste : chaque condition se voit
const must = ok => { if (!ok) throw Quick.stale(); };
const loan = () => { const sp = creatures.speciesView(TRIAL.loanSpeciesId, false); return { ...sp, stats: Stats.effective({ birth: sp.stats, level: LEVEL, sp }) }; };
const types = () => creatures.types().map(t => t.id);
const live = () => { const s = seals.settings(); return SEALS.filter(x => s.seals[x.id].enabled).map(x => seals.itemView(x.id, s)); };
const fits = (x, typeId) => !x.types || x.types.includes(typeId);
const START = { attack: 'frappe_fissurante', guard: 'garde_profonde', talent: null };
/** Choix encore valables pour cette affinité : le reste redevient une action de base. */
const kept = s => { const list = live(); return Object.fromEntries(seals.SLOTS.map(k => { const x = list.find(q => q.id === s.slots[k]); return [k, x && fits(x, s.typeId) ? x.id : null]; })); };

const trial = Quick.create({
  key: 'skills_trial',
  fresh: () => ({ stock: Quick.kit(), job: null, typeId: loan().typeId, slots: { ...START }, fights: [], battle: null, n: 0 }),
  actions: {
    type(s, now, body) { must(!s.battle); if (!types().includes(body.typeId)) throw new VillageError(400, 'Affinité inconnue.', 'bad_type'); s.typeId = body.typeId; s.slots = kept(s); },
    equip(s, now, body) {
      must(!s.battle);
      const id = body.sealId ?? null, x = id && live().find(q => q.id === id);
      if (!seals.SLOTS.includes(body.slot) || (id && (!x || !x.slots.includes(body.slot)))) throw new VillageError(400, 'Cette compétence ne va pas à cet emplacement.', 'bad_slot');
      if (x && !fits(x, s.typeId)) throw new VillageError(409, 'Ce Digling ne peut pas apprendre cette compétence.', 'type');
      for (const k of seals.SLOTS) if (id && s.slots[k] === id) s.slots[k] = null;
      s.slots[body.slot] = id;
    },
    fight(s) {
      must(!s.battle); s.slots = kept(s);
      const sp = loan(), list = live(), of = k => { const x = list.find(q => q.id === s.slots[k]); return x && { id: x.id, ...x.effect }; };
      const me = { ...sp.stats, typeId: s.typeId, ...seals.fightOf({ ability: of('talent'), strike: of('attack'), cover: of('guard') }) }, foe = { ...FOE, speed: me.speed + 3 };
      s.n += 1; s.battle = { n: s.n, slots: { ...s.slots }, me, foe, state: Combat.begin(me, foe) };
    },
    turn(s, now, body) {
      const b = s.battle; must(b && body.n === b.n && body.turn === b.state.turn);
      if (!Combat.ACTIONS.includes(body.action)) throw new VillageError(400, 'Action inconnue.', 'bad_action');
      if (body.action === 'skill' && !Combat.ready(b.state, b.me)) throw new VillageError(409, 'Compétence en recharge.', 'cooldown');
      const r = Combat.play(b.state, body.action, b.me, b.foe), out = r.state.outcome;
      b.state = r.state;
      if (out) { s.fights = [{ n: b.n, won: out === 'won', turns: r.state.turn, hp: r.state.hp, max: b.me.hp, slots: b.slots }, ...s.fights].slice(0, KEEP); s.battle = null; }
      return { events: r.events, outcome: out };
    },
    leave(s) { must(s.battle); s.battle = null; },
  },
});

function view(userId) {
  const s = trial.read(userId), sp = loan(), b = s.battle, foe = creatures.speciesView(CAVE.speciesId, true), native = sp.skills.active[0] ?? null, list = live(), slots = kept(s), looks = b && seals.looksOf(b.me);
  return { mode: trial.mode(userId), now: trial.now(), stock: s.stock, job: null, step: b ? 'fight' : 'home', typeId: s.typeId, fights: s.fights,
    seals: { list: list.map(x => ({ ...x, qty: 0 })), types: creatures.types().map(t => ({ id: t.id, icon: t.icon, names: t.names })),
      creatures: { [PET]: { names: sp.names, image: sp.image, icon: sp.icon, level: LEVEL, typeId: s.typeId, native: native?.names ?? null, learned: list.filter(x => fits(x, s.typeId)).map(x => x.id), active: slots.talent, slots, busy: null,
        unfit: Object.fromEntries(list.filter(x => !fits(x, s.typeId)).map(x => [x.id, 'type'])) } } },
    cave: { id: CAVE.id, images: { arena: CAVE.images.arena }, colony: { names: foe.names, image: foe.image, icon: foe.icon, color: foe.color, facing: foe.facing, poses: posesOf(foe.image) }, stages: [{ id: STAGE.id, level: STAGE.level, guardian: false }] },
    battle: b && { uuid: `essai:${b.n}`, n: b.n, stageId: STAGE.id, turn: b.state.turn, cooldown: b.state.cooldown, cds: b.state.cds ?? null, status: Combat.statusOf(b.state),
      me: { ...b.me, ...looks, left: b.state.hp, shieldLeft: b.state.shield, names: sp.names, image: sp.image, icon: sp.icon, color: sp.color, facing: sp.facing, skill: looks.ability?.names ?? native?.names ?? null, skillId: looks.ability?.id ?? native?.id ?? null },
      foe: { ...b.foe, pattern: undefined, left: b.state.foeHp, shieldLeft: b.state.foeShield }, forecast: Combat.forecast(b.state, b.me, b.foe) } };
}

const OPENING = { id: 'issue255-skills-free-test-2026-12-30', note: 'GO écrit du propriétaire du 29/12/2026 (#255) : essai isolé accéléré de 1 à 3 minutes avec sceaux de test et combat, TEST gratuit pour tous les inscrits' };
const applyOpening = () => trial.applyOpening(OPENING);
const register = (app, { limit }) => Quick.register(app, '/api/quick-trial/skills', trial, view, { read: limit.profile, write: limit.yieldTest });

module.exports = { trial, view, FOE, PET, OPENING, applyOpening, register };
