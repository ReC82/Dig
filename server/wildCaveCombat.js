'use strict';
/**
 * wildCaveCombat.js — Règles de combat des grottes sauvages (#184). Calcul PUR : ni base, ni horloge, ni hasard.
 *
 * Tour par tour, une créature contre une autre. L'adversaire annonce son geste AVANT le choix du joueur : on gagne en lisant
 * l'annonce, pas en attendant ni en tirant aux dés. Mêmes choix = même résultat, donc rien à gagner à recharger la page.
 *
 *   Joueur      attack : coup ×1 · skill : compétence de l'espèce ×1,9 puis recharge · guard : dégâts reçus ×0,3, recharge accélérée
 *   Adversaire  strike : coup ×1 · gather : prépare un coup puissant, sans frapper · smash : coup ×2,6 · shell : carapace, dégâts subis ×0,35
 *
 * Dégâts = attaque × 2 × multiplicateur × 40 / (40 + défense), arrondis, 1 au minimum. Le bouclier absorbe les premiers dégâts du
 * combat. L'initiative (`speed`) décide qui agit en premier, une action chacun par tour ; égalité : le joueur aux tours impairs, l'adversaire aux tours pairs
 * (#254 ; règles sans `tie`, figées par un combat plus ancien : toujours le joueur). Se protéger, se carapacer et les protections d'un talent valent pour le
 * tour entier, même pour le plus lent. Un camp à zéro PV ne riposte pas. Aucune affinité de type dans ce lot : `typeMultiplier`
 * vaut toujours 1 et reste le seul endroit à compléter quand la matrice existera.
 *
 * CAPACITÉ APPRISE (#232) : `me.ability`, figée au départ, remplace la compétence de l'espèce sous la même action `skill` ; absente = règles
 * d'avant, inchangées. Effets composables, tous facultatifs :
 *   mult · coup ×mult          pierce · part de la défense ignorée, et la carapace ne protège plus      heal · % des PV rendus, jamais au-delà du maximum
 *   ward / wardTurns · dégâts reçus ×ward pendant n tours, celui-ci compris      thorns / thornsTurns · chaque coup reçu est rendu (coup ×thorns)
 *   first / cooldown · recharge au départ, puis après usage      uses · nombre d'usages par combat
 * Garde et protections ne se multiplient jamais : la plus forte compte seule.
 */

const ACTIONS = ['attack', 'guard', 'skill'];
const INTENTS = ['strike', 'gather', 'smash', 'shell'];
const RULES = { version: 2, tie: 'alternate', scale: 2, defenseBase: 40, skillMult: 1.9, skillCooldown: 3, skillFirst: 2, guardTaken: 0.3, guardRecharge: 1, smashMult: 2.6, shellTaken: 0.35, maxTurns: 60 };
/** Règles d'avant #254, pour finir une épreuve commencée sous l'ancien ordre (elle ne les figeait pas). */
const LEGACY = (({ tie, ...r }) => ({ ...r, version: 1 }))(RULES);

const typeMultiplier = () => 1;
const damage = (atk, def, mult, r = RULES) => Math.max(1, Math.round(atk * r.scale * mult * r.defenseBase / (r.defenseBase + def)));

/** État initial. `me` et `foe` : { hp, atk, def, shield, speed, typeId } ; `foe.pattern` : suite d'annonces, répétée. */
function begin(me, foe, r = RULES) {
  return { turn: 1, hp: me.hp, shield: me.shield, foeHp: foe.hp, foeShield: foe.shield, cooldown: me.ability?.first ?? r.skillFirst, outcome: null };
}
/**
 * Adversaire suivant d'une même série (#245) : PV, bouclier, recharge, usages et protections en cours sont CONSERVÉS, l'annonce repart du début.
 * `heal` : PV rendus (jamais au-delà du maximum) ; `shield` : bouclier ajouté.
 */
function follow(st, me, foe, { heal = 0, shield = 0 } = {}) {
  return { ...st, turn: 1, hp: Math.min(me.hp, st.hp + heal), shield: st.shield + shield, foeHp: foe.hp, foeShield: foe.shield, outcome: null };
}
/** Usages restants de la capacité apprise ; null = sans limite. */
const usesLeft = (st, me) => (me.ability?.uses ? Math.max(0, me.ability.uses - (st.used ?? 0)) : null);
const ready = (st, me) => st.cooldown <= 0 && usesLeft(st, me) !== 0;
const intentOf = (foe, turn) => foe.pattern[(turn - 1) % foe.pattern.length];

/** Qui agit en premier à ce tour : 'me' ou 'foe'. */
const firstOf = (turn, me, foe, r = RULES) => (me.speed !== foe.speed ? (me.speed > foe.speed ? 'me' : 'foe') : r.tie === 'alternate' && turn % 2 === 0 ? 'foe' : 'me');

/** Dégâts annoncés pour ce tour (avant bouclier) : ce que ferait chaque action, et ce que prépare l'adversaire. */
function forecast(st, me, foe, r = RULES) {
  const intent = intentOf(foe, st.turn), taken = intent === 'shell' ? r.shellTaken : 1, tm = typeMultiplier(me.typeId, foe.typeId), a = me.ability ?? null;
  const mult = intent === 'strike' ? 1 : intent === 'smash' ? r.smashMult : 0, fm = typeMultiplier(foe.typeId, me.typeId);
  const ward = st.wardLeft > 0 ? st.ward : 1, foeHit = k => (mult ? damage(foe.atk, me.def, mult * fm * k, r) : 0);
  const out = { intent, first: firstOf(st.turn, me, foe, r), attack: damage(me.atk, foe.def, taken * tm, r), skill: damage(me.atk, foe.def, r.skillMult * taken * tm, r),
    incoming: foeHit(ward), guarded: foeHit(Math.min(ward, r.guardTaken)) };
  if (!a) return out;
  out.skill = a.mult ? damage(me.atk, foe.def * (1 - (a.pierce ?? 0)), a.mult * (a.pierce ? 1 : taken) * tm, r) : 0;
  out.ability = { heal: a.heal ? Math.min(me.hp - st.hp, Math.round(me.hp * a.heal / 100)) : 0, incoming: foeHit(Math.min(ward, a.ward ?? 1)),
    thorns: a.thorns ? damage(me.atk, foe.def, a.thorns * tm, r) : 0, left: usesLeft(st, me) };
  return out;
}

/** Joue un tour. Renvoie { state, events } sans modifier `st` ; `events` sert à l'animation et au journal. */
function play(st, action, me, foe, r = RULES) {
  if (!ACTIONS.includes(action)) throw new Error('action inconnue');
  if (st.outcome) throw new Error('combat terminé');
  if (action === 'skill' && !ready(st, me)) throw new Error('compétence en recharge');
  const f = forecast(st, me, foe, r), s = { ...st }, events = [], a = action === 'skill' ? me.ability ?? null : null;
  // Protections et ronces couvrent le tour entier, quel que soit l'ordre des gestes (comme la garde)
  if (a?.ward) { s.ward = s.wardLeft > 0 ? Math.min(s.ward, a.ward) : a.ward; s.wardLeft = Math.max(s.wardLeft ?? 0, a.wardTurns ?? 1); }
  if (a?.thorns) { s.thorns = a.thorns; s.thornsLeft = a.thornsTurns ?? 1; }
  if (a?.uses) s.used = (s.used ?? 0) + 1;
  const hit = (who, dmg, hpKey, shKey) => {
    const absorbed = Math.min(s[shKey], dmg);
    s[shKey] -= absorbed; s[hpKey] = Math.max(0, s[hpKey] - (dmg - absorbed));
    return { damage: dmg - absorbed, absorbed, left: s[hpKey] };
  };
  const mine = () => {
    if (action === 'guard') events.push({ who: 'me', act: 'guard' });
    else if (a) {
      const e = { who: 'me', act: 'skill', ability: a.id };
      if (a.heal) { const hp = Math.min(me.hp, s.hp + Math.round(me.hp * a.heal / 100)); e.heal = hp - s.hp; e.hp = s.hp = hp; }
      events.push(a.mult ? { ...e, ...hit('me', f.skill, 'foeHp', 'foeShield') } : e);
    } else events.push({ who: 'me', act: action, ...hit('me', f[action], 'foeHp', 'foeShield') });
  };
  const theirs = () => {
    if (f.intent === 'gather' || f.intent === 'shell') events.push({ who: 'foe', act: f.intent });
    else events.push({ who: 'foe', act: f.intent, ...hit('foe', action === 'guard' ? f.guarded : a ? f.ability.incoming : f.incoming, 'hp', 'shield') });
    if (f.incoming && s.hp > 0 && s.thornsLeft > 0) events.push({ who: 'me', act: 'thorns', ...hit('me', damage(me.atk, foe.def, s.thorns * typeMultiplier(me.typeId, foe.typeId), r), 'foeHp', 'foeShield') });
  };
  // Une posture couvre tout le tour : elle se montre avant les coups, sans changer aucun chiffre
  const lead = r.tie && action === 'guard' ? 'me' : r.tie && f.intent === 'shell' ? 'foe' : f.first, order = lead === 'me' ? [mine, theirs] : [theirs, mine];
  for (const act of order) {
    act();
    if (s.foeHp <= 0) { s.outcome = 'won'; break; }
    if (s.hp <= 0) { s.outcome = 'lost'; break; }
  }
  if (s.wardLeft > 0) s.wardLeft--;
  if (s.thornsLeft > 0) s.thornsLeft--;
  s.cooldown = action === 'skill' ? a?.cooldown ?? r.skillCooldown : Math.max(0, st.cooldown - 1 - (action === 'guard' ? r.guardRecharge : 0));
  if (!s.outcome && st.turn >= r.maxTurns) s.outcome = 'lost';
  if (!s.outcome) s.turn = st.turn + 1;
  return { state: s, events };
}

module.exports = { ACTIONS, INTENTS, RULES, LEGACY, firstOf, damage, typeMultiplier, begin, follow, usesLeft, ready, intentOf, forecast, play };
