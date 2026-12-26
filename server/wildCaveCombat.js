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
 * combat. La vitesse décide qui agit en premier (égalité : le joueur). Aucune affinité de type dans ce lot : `typeMultiplier`
 * vaut toujours 1 et reste le seul endroit à compléter quand la matrice existera.
 */

const ACTIONS = ['attack', 'guard', 'skill'];
const INTENTS = ['strike', 'gather', 'smash', 'shell'];
const RULES = { version: 1, scale: 2, defenseBase: 40, skillMult: 1.9, skillCooldown: 3, skillFirst: 2, guardTaken: 0.3, guardRecharge: 1, smashMult: 2.6, shellTaken: 0.35, maxTurns: 60 };

const typeMultiplier = () => 1;
const damage = (atk, def, mult, r = RULES) => Math.max(1, Math.round(atk * r.scale * mult * r.defenseBase / (r.defenseBase + def)));

/** État initial. `me` et `foe` : { hp, atk, def, shield, speed, typeId } ; `foe.pattern` : suite d'annonces, répétée. */
function begin(me, foe, r = RULES) {
  return { turn: 1, hp: me.hp, shield: me.shield, foeHp: foe.hp, foeShield: foe.shield, cooldown: r.skillFirst, outcome: null };
}
const intentOf = (foe, turn) => foe.pattern[(turn - 1) % foe.pattern.length];

/** Dégâts annoncés pour ce tour (avant bouclier) : ce que ferait chaque action, et ce que prépare l'adversaire. */
function forecast(st, me, foe, r = RULES) {
  const intent = intentOf(foe, st.turn), taken = intent === 'shell' ? r.shellTaken : 1, tm = typeMultiplier(me.typeId, foe.typeId);
  const mult = intent === 'strike' ? 1 : intent === 'smash' ? r.smashMult : 0, fm = typeMultiplier(foe.typeId, me.typeId);
  return { intent, attack: damage(me.atk, foe.def, taken * tm, r), skill: damage(me.atk, foe.def, r.skillMult * taken * tm, r),
    incoming: mult ? damage(foe.atk, me.def, mult * fm, r) : 0, guarded: mult ? damage(foe.atk, me.def, mult * fm * r.guardTaken, r) : 0 };
}

/** Joue un tour. Renvoie { state, events } sans modifier `st` ; `events` sert à l'animation et au journal. */
function play(st, action, me, foe, r = RULES) {
  if (!ACTIONS.includes(action)) throw new Error('action inconnue');
  if (st.outcome) throw new Error('combat terminé');
  if (action === 'skill' && st.cooldown > 0) throw new Error('compétence en recharge');
  const f = forecast(st, me, foe, r), s = { ...st }, events = [];
  const hit = (who, dmg, hpKey, shKey) => {
    const absorbed = Math.min(s[shKey], dmg);
    s[shKey] -= absorbed; s[hpKey] = Math.max(0, s[hpKey] - (dmg - absorbed));
    return { damage: dmg - absorbed, absorbed, left: s[hpKey] };
  };
  const mine = () => {
    if (action === 'guard') events.push({ who: 'me', act: 'guard' });
    else events.push({ who: 'me', act: action, ...hit('me', f[action], 'foeHp', 'foeShield') });
  };
  const theirs = () => {
    if (f.intent === 'gather' || f.intent === 'shell') events.push({ who: 'foe', act: f.intent });
    else events.push({ who: 'foe', act: f.intent, ...hit('foe', action === 'guard' ? f.guarded : f.incoming, 'hp', 'shield') });
  };
  const order = me.speed >= foe.speed ? [mine, theirs] : [theirs, mine];
  for (const act of order) {
    act();
    if (s.foeHp <= 0) { s.outcome = 'won'; break; }
    if (s.hp <= 0) { s.outcome = 'lost'; break; }
  }
  s.cooldown = action === 'skill' ? r.skillCooldown : Math.max(0, st.cooldown - 1 - (action === 'guard' ? r.guardRecharge : 0));
  if (!s.outcome && st.turn >= r.maxTurns) s.outcome = 'lost';
  if (!s.outcome) s.turn = st.turn + 1;
  return { state: s, events };
}

module.exports = { ACTIONS, INTENTS, RULES, damage, typeMultiplier, begin, intentOf, forecast, play };
