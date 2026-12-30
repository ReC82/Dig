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
 *
 * EMPLACEMENTS (#255) : `me.strike` remplace le coup normal et `me.cover` la garde normale, sous les MÊMES actions `attack` et `guard`, dès qu'elles sont prêtes ;
 * en recharge, l'action redevient le coup ou la garde de base. Une action par tour, chacune sa recharge (`cds`). Une protection spéciale garde toujours au
 * moins l'effet de la garde de base. Effets ajoutés : windup / low / finish · multiplicateur si l'adversaire prend son élan / si mes PV sont à la moitié ou
 * moins / si les siens sont au tiers ou moins      breach · ignore le bouclier      shield · bouclier en % des PV, total borné par `shieldCap`
 *   focus · prochain coup ×focus, sans cumul      swift · agit en premier n tours, celui-ci compris      recharge · autres capacités avancées de n tours
 * Le produit des multiplicateurs d'un coup est borné par `multCap`.
 */

const ACTIONS = ['attack', 'guard', 'skill'];
const INTENTS = ['strike', 'gather', 'smash', 'shell'];
const RULES = { version: 3, tie: 'alternate', scale: 2, defenseBase: 40, skillMult: 1.9, skillCooldown: 3, skillFirst: 2, guardTaken: 0.3, guardRecharge: 1, smashMult: 2.6, shellTaken: 0.35, maxTurns: 60, multCap: 4, shieldCap: 0.3, lowAt: 0.5, finishAt: 1 / 3 };
/** Champ de `me` joué par chaque action. */
const FIELD = { attack: 'strike', guard: 'cover', skill: 'ability' };
/** Règles d'avant #254, pour finir une épreuve commencée sous l'ancien ordre (elle ne les figeait pas). */
const LEGACY = (({ tie, ...r }) => ({ ...r, version: 1 }))(RULES);

const typeMultiplier = () => 1;
const damage = (atk, def, mult, r = RULES) => Math.max(1, Math.round(atk * r.scale * mult * r.defenseBase / (r.defenseBase + def)));

/** État initial. `me` et `foe` : { hp, atk, def, shield, speed, typeId } ; `foe.pattern` : suite d'annonces, répétée. */
function begin(me, foe, r = RULES) {
  return { turn: 1, hp: me.hp, shield: me.shield, foeHp: foe.hp, foeShield: foe.shield, cooldown: me.ability?.first ?? r.skillFirst, outcome: null,
    ...(me.strike || me.cover ? { cds: { ...(me.strike && { attack: me.strike.first ?? 0 }), ...(me.cover && { guard: me.cover.first ?? 0 }) } } : {}) };
}
/**
 * Adversaire suivant d'une même série (#245) : PV, bouclier, recharge, usages et protections en cours sont CONSERVÉS, l'annonce repart du début.
 * `heal` : PV rendus (jamais au-delà du maximum) ; `shield` : bouclier ajouté.
 */
function follow(st, me, foe, { heal = 0, shield = 0 } = {}) {
  return { ...st, turn: 1, hp: Math.min(me.hp, st.hp + heal), shield: st.shield + shield, foeHp: foe.hp, foeShield: foe.shield, outcome: null };
}
/** Usages restants d'une capacité ; null = sans limite. */
const usesLeft = (st, me, action = 'skill') => { const a = me[FIELD[action]]; return a?.uses ? Math.max(0, a.uses - ((action === 'skill' ? st.used : st.usedBy?.[action]) ?? 0)) : null; };
/** Capacité prête. Pour `attack` et `guard`, faux = coup ou garde de base, toujours jouables. */
const ready = (st, me, action = 'skill') => (action === 'skill' ? st.cooldown <= 0 : !!me[FIELD[action]] && (st.cds?.[action] ?? 0) <= 0) && usesLeft(st, me, action) !== 0;
const intentOf = (foe, turn) => foe.pattern[(turn - 1) % foe.pattern.length];

/** Qui agit en premier à ce tour : 'me' ou 'foe'. */
const firstOf = (turn, me, foe, r = RULES) => (me.speed !== foe.speed ? (me.speed > foe.speed ? 'me' : 'foe') : r.tie === 'alternate' && turn % 2 === 0 ? 'foe' : 'me');

/** Protections en cours : [{ k, n }], part des dégâts reçus et tours restants. Lit aussi l'ancien couple ward / wardLeft. */
const wardsOf = st => st.wards ?? (st.wardLeft > 0 ? [{ k: st.ward, n: st.wardLeft }] : []);
const strongest = list => list.reduce((m, w) => Math.min(m, w.k), 1);

/** Dégâts annoncés pour ce tour (avant bouclier) : ce que ferait chaque action, et ce que prépare l'adversaire. */
function forecast(st, me, foe, r = RULES) {
  const intent = intentOf(foe, st.turn), taken = intent === 'shell' ? r.shellTaken : 1, tm = typeMultiplier(me.typeId, foe.typeId), cap = r.multCap ?? RULES.multCap, focus = st.focus ?? 1;
  const mult = intent === 'strike' ? 1 : intent === 'smash' ? r.smashMult : 0, fm = typeMultiplier(foe.typeId, me.typeId), first = st.swiftLeft > 0 ? 'me' : firstOf(st.turn, me, foe, r);
  const ward = strongest(wardsOf(st)), foeHit = k => (mult ? damage(foe.atk, me.def, mult * fm * k, r) : 0), blow = (m, k, def = foe.def) => damage(me.atk, def, Math.min(cap, m * focus) * k * tm, r);
  /** Effet exact d'une capacité jouée maintenant. */
  const plan = (a, action) => {
    let m = a.mult ?? 0;
    if (m && a.windup && intent === 'gather') m = Math.max(m, a.windup);
    if (m && a.low && st.hp <= me.hp * (r.lowAt ?? RULES.lowAt)) m = Math.max(m, a.low);
    if (m && a.finish && st.foeHp <= foe.hp * (r.finishAt ?? RULES.finishAt)) m = Math.max(m, a.finish);
    return { damage: m ? blow(m, a.pierce ? 1 : taken, foe.def * (1 - (a.pierce ?? 0))) : 0, heal: a.heal ? Math.min(me.hp - st.hp, Math.round(me.hp * a.heal / 100)) : 0,
      incoming: foeHit(Math.min(ward, a.ward ?? 1, action === 'guard' ? r.guardTaken : 1)), thorns: a.thorns ? damage(me.atk, foe.def, a.thorns * tm, r) : 0, left: usesLeft(st, me, action),
      shield: a.shield ? Math.max(0, Math.min(Math.round(me.hp * a.shield / 100), Math.round(me.hp * (r.shieldCap ?? RULES.shieldCap)) - st.shield)) : 0, first: a.swift ? 'me' : first, focus: a.focus ?? 0, recharge: a.recharge ?? 0 };
  };
  const strike = ready(st, me, 'attack') ? plan(me.strike, 'attack') : null, cover = ready(st, me, 'guard') ? plan(me.cover, 'guard') : null;
  const out = { intent, first, attack: strike ? strike.damage : blow(1, taken), skill: blow(r.skillMult, taken), incoming: foeHit(ward), guarded: cover ? cover.incoming : foeHit(Math.min(ward, r.guardTaken)) };
  if (me.strike || me.cover) out.slots = { attack: strike, guard: cover };
  if (!me.ability) return out;
  out.ability = plan(me.ability, 'skill'); out.skill = out.ability.damage;
  return out;
}

/** Joue un tour. Renvoie { state, events } sans modifier `st` ; `events` sert à l'animation et au journal. */
function play(st, action, me, foe, r = RULES) {
  if (!ACTIONS.includes(action)) throw new Error('action inconnue');
  if (st.outcome) throw new Error('combat terminé');
  if (action === 'skill' && !ready(st, me)) throw new Error('compétence en recharge');
  const f = forecast(st, me, foe, r), s = { ...st }, events = [], a = action === 'skill' || ready(st, me, action) ? me[FIELD[action]] ?? null : null;
  const p = !a ? null : action === 'skill' ? f.ability : f.slots[action], dealt = p ? p.damage : action === 'guard' ? 0 : f[action];
  let wards = wardsOf(st).map(w => ({ ...w }));
  // Protections, bouclier et ronces couvrent le tour entier, quel que soit l'ordre des gestes (comme la garde)
  if (a?.ward) wards.push({ k: a.ward, n: a.wardTurns ?? 1 });
  if (a?.thorns) { s.thorns = a.thorns; s.thornsLeft = a.thornsTurns ?? 1; }
  if (a?.swift) s.swiftLeft = Math.max(s.swiftLeft ?? 0, a.swift);
  if (p?.shield) s.shield += p.shield;
  if (a?.uses) { if (action === 'skill') s.used = (s.used ?? 0) + 1; else s.usedBy = { ...s.usedBy, [action]: (s.usedBy?.[action] ?? 0) + 1 }; }
  const hit = (who, dmg, hpKey, shKey, breach = false) => {
    const absorbed = breach ? 0 : Math.min(s[shKey], dmg);
    s[shKey] -= absorbed; s[hpKey] = Math.max(0, s[hpKey] - (dmg - absorbed));
    return { damage: dmg - absorbed, absorbed, left: s[hpKey] };
  };
  const mine = () => {
    const e = { who: 'me', act: action, ...(a ? { ability: a.id } : {}) };
    if (a?.heal) { const hp = Math.min(me.hp, s.hp + Math.round(me.hp * a.heal / 100)); e.heal = hp - s.hp; e.hp = s.hp = hp; }
    if (p?.shield) e.shield = p.shield;
    if (dealt) { delete s.focus; Object.assign(e, hit('me', dealt, 'foeHp', 'foeShield', !!a?.breach)); }
    if (a?.focus) s.focus = a.focus;
    events.push(e);
  };
  const theirs = () => {
    if (f.intent === 'gather' || f.intent === 'shell') events.push({ who: 'foe', act: f.intent });
    else events.push({ who: 'foe', act: f.intent, ...hit('foe', p ? p.incoming : action === 'guard' ? f.guarded : f.incoming, 'hp', 'shield') });
    if (f.incoming && s.hp > 0 && s.thornsLeft > 0) events.push({ who: 'me', act: 'thorns', ...hit('me', damage(me.atk, foe.def, s.thorns * typeMultiplier(me.typeId, foe.typeId), r), 'foeHp', 'foeShield') });
  };
  // Une posture couvre tout le tour : elle se montre avant les coups, sans changer aucun chiffre. Une protection qui frappe suit l'initiative.
  const first = p ? p.first : f.first, lead = r.tie && action === 'guard' && !dealt ? 'me' : r.tie && f.intent === 'shell' ? 'foe' : first, order = lead === 'me' ? [mine, theirs] : [theirs, mine];
  for (const act of order) {
    act();
    if (s.foeHp <= 0) { s.outcome = 'won'; break; }
    if (s.hp <= 0) { s.outcome = 'lost'; break; }
  }
  wards = wards.map(w => ({ k: w.k, n: w.n - 1 })).filter(w => w.n > 0);
  if (wards.length || st.wards || st.wardLeft > 0 || a?.ward) { s.wards = wards; s.ward = strongest(wards); s.wardLeft = Math.max(0, ...wards.map(w => w.n)); }
  if (s.thornsLeft > 0) s.thornsLeft--;
  if (s.swiftLeft > 0) s.swiftLeft--;
  const dec = 1 + (action === 'guard' ? r.guardRecharge : 0) + (a?.recharge ?? 0);
  s.cooldown = action === 'skill' ? a?.cooldown ?? r.skillCooldown : Math.max(0, st.cooldown - dec);
  if (st.cds) s.cds = Object.fromEntries(Object.entries(st.cds).map(([k, n]) => [k, k === action && a ? a.cooldown ?? r.skillCooldown : Math.max(0, n - dec)]));
  if (!s.outcome && st.turn >= r.maxTurns) s.outcome = 'lost';
  if (!s.outcome) s.turn = st.turn + 1;
  return { state: s, events };
}
/** Effets en cours sur mon Digling, pour l'écran. */
const statusOf = st => ({ ward: st.wardLeft ?? 0, thorns: st.thornsLeft ?? 0, swift: st.swiftLeft ?? 0, focus: st.focus ?? 0 });

module.exports = { ACTIONS, INTENTS, FIELD, RULES, LEGACY, statusOf, firstOf, damage, typeMultiplier, begin, follow, usesLeft, ready, intentOf, forecast, play };
