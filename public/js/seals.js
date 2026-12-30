/**
 * seals.js — Sceaux de maîtrise (#232) et compétences par emplacement (#255). Trois entrées, une seule fenêtre :
 *   étagère (sceaux trouvés, à trouver, revente) · fiche d'un sceau (à qui l'enseigner) · compétences d'un Digling (attaque, protection, talent ; apprendre).
 * Tout vient de GET /api/seals ; apprendre, choisir et revendre sont décidés par le serveur. Fenêtre, clés de requête et focus : quickTrial.js.
 * `slotCards` : les trois emplacements, partagés avec l'essai des compétences (`DigSkillTrial`, Paramètres → Bêta).
 * `DigSealTrial` : essai d'une minute, combat rejoué par la scène des grottes (DigWildCave.fight).
 */
const DigSeals = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { title: 'Sceaux de maîtrise', skill: 'Compétence', count: '{a} / {b}', stock: '×{n}', to_find: 'À trouver', where: 'Casse des blocs ordinaires à la main : un sceau peut s\'y cacher. Le premier t\'attend à {d} m.', where2: 'Casse des blocs ordinaires à la main : un sceau peut s\'y cacher.',
      native: 'Talent natal', active: 'Active', choose: 'Utiliser', choose_l: 'Capacité en combat', learn_l: 'À apprendre', teach: 'Enseigner', teach_to: 'Enseigner à', sure: 'Enseigner {s} à {d} ? 1 sceau utilisé, compétence acquise pour toujours.', yes: 'Confirmer', no: 'Annuler',
      sell: 'Revendre', sell_sure: 'Revendre {n} × {s} pour {c} pièces ?', all: 'Tout ({n})', one: '1 sceau', back: 'Retour', none: 'Aucun sceau en réserve.', no_pet: 'Fais éclore un {DIGLING} pour lui enseigner ce sceau.', learned: 'Compétence apprise', sold: '+{c} pièces', change: 'Changer', teach_n: 'Apprendre',
      known: 'Déjà apprise', type: 'Type incompatible', level: 'Niveau {n} requis', camp: 'Au camp', fight: 'En combat', away: 'En expédition', paused: 'En pause', all_types: 'Tous les types', lvl: 'Niveau {n}', from: 'dès le niveau {n}', found: '{n} trouvé(s)',
      f_mult: 'Coup ×{n}', f_pierce: 'traverse la carapace', f_heal: '+{n} % de PV', f_ward: 'dégâts reçus −{n} %', f_thorns: 'rend les coups', f_turns: '{n} tours', f_turn: '1 tour', f_uses: '1 fois par combat', f_first: 'dès le tour {n}', f_every: 'tous les {n} tours',
      disc: 'Nouveau sceau !', disc_note: 'Enseigne-le à un {DIGLING} : il gagnera cette compétence de combat.', disc_egg: 'Pas encore de {DIGLING} ? Prochain œuf à {d} m.', disc_go: 'Mes {DIGLINGS}', disc_go2: 'Voir le sceau', disc_ok: 'Continuer', got: 'Sceau trouvé : {s}', got_n: 'Sceau trouvé : {s} (×{n})',
      trial: 'Sceaux : essai rapide', try_it: 'Essayer un sceau (1 min)', t_mine: '1. La mine', t_break: 'Casser le bloc', t_found: '2. Le sceau', t_ready: '3. Le combat', t_fight: 'Combattre', t_done: 'Compare les deux combats', t_won: 'Gagné en {n} tours', t_lost: 'Perdu', t_hp: '{a} / {b} PV restants', t_wait: 'À essayer', t_again: 'Rejouer', t_hint: 'Joue les deux : ce {DIGLING} prêté connaît maintenant deux capacités.',
      e_known: 'Il connaît déjà cette compétence.', e_type: 'Ce {DIGLING} ne peut pas l\'apprendre.', e_level: 'Son niveau est trop bas.', e_busy_camp: 'Il s\'entraîne au camp.', e_busy_fight: 'Termine d\'abord son combat.', e_busy_away: 'Il est en expédition.', e_no_stock: 'Tu n\'as plus ce sceau.', e_seal_off: 'Ce sceau est en pause.', e_price_changed: 'Le prix a changé : vérifie-le.', e_stale: 'Déjà fait.',
      skills: 'Compétences', k_attack: 'Attaque', k_guard: 'Protection', k_talent: 'Talent', k_support: 'Soutien', b_attack: 'Attaque normale', b_guard: 'Garde normale', b_sub: 'Toujours disponible', other: 'Changer ({n})', in_attack: 'En attaque', in_guard: 'En protection', in_talent: 'En talent', move: 'Déplacer', not_for: 'Pas pour lui ({n})', left: 'À trouver : {n}', shelf_hint: 'Attaque et protection remplacent le geste normal quand elles sont prêtes.', f_guard: 'Garde', f_windup: '×{n} s\'il prend son élan', f_low: '×{n} sous la moitié des PV', f_finish: '×{n} s\'il est presque vaincu', f_breach: 'ignore le bouclier', f_shield: 'bouclier +{n} % des PV', f_focus: 'prochain coup ×{n}', f_swift: 'agit en premier', f_recharge: 'autres recharges −{t}', f_uses_n: '{n} fois par combat', k_try: 'Essayer les compétences de combat', k_title: 'Compétences : essai rapide', k_type: 'Affinité du {DIGLING} prêté', k_go: 'Combattre', k_last: 'Tes derniers combats' },
    en: { title: 'Mastery seals', skill: 'Skill', count: '{a} / {b}', stock: '×{n}', to_find: 'To find', where: 'Break ordinary blocks by hand: a seal may be hidden inside. The first one awaits you at {d} m.', where2: 'Break ordinary blocks by hand: a seal may be hidden inside.',
      native: 'Native talent', active: 'Active', choose: 'Use', choose_l: 'Combat ability', learn_l: 'To learn', teach: 'Teach', teach_to: 'Teach to', sure: 'Teach {s} to {d}? Uses 1 seal, and the skill is learned forever.', yes: 'Confirm', no: 'Cancel',
      sell: 'Sell', sell_sure: 'Sell {n} × {s} for {c} coins?', all: 'All ({n})', one: '1 seal', back: 'Back', none: 'No seal in stock.', no_pet: 'Hatch a {DIGLING} to teach it this seal.', learned: 'Skill learned', sold: '+{c} coins', change: 'Change', teach_n: 'Learn',
      known: 'Already learned', type: 'Wrong type', level: 'Level {n} needed', camp: 'At the camp', fight: 'In a fight', away: 'On an expedition', paused: 'Paused', all_types: 'All types', lvl: 'Level {n}', from: 'from level {n}', found: '{n} found',
      f_mult: 'Blow ×{n}', f_pierce: 'goes through shells', f_heal: '+{n}% health', f_ward: 'damage taken −{n}%', f_thorns: 'strikes back', f_turns: '{n} turns', f_turn: '1 turn', f_uses: 'once per fight', f_first: 'from turn {n}', f_every: 'every {n} turns',
      disc: 'New seal!', disc_note: 'Teach it to a {DIGLING}: it will gain this combat skill.', disc_egg: 'No {DIGLING} yet? Next egg at {d} m.', disc_go: 'My {DIGLINGS}', disc_go2: 'See the seal', disc_ok: 'Continue', got: 'Seal found: {s}', got_n: 'Seal found: {s} (×{n})',
      trial: 'Seals: quick trial', try_it: 'Try a seal (1 min)', t_mine: '1. The mine', t_break: 'Break the block', t_found: '2. The seal', t_ready: '3. The fight', t_fight: 'Fight', t_done: 'Compare both fights', t_won: 'Won in {n} turns', t_lost: 'Lost', t_hp: '{a} / {b} HP left', t_wait: 'To try', t_again: 'Play again', t_hint: 'Play both: this {DIGLING} on loan now knows two abilities.',
      e_known: 'It already knows this skill.', e_type: 'This {DIGLING} can\'t learn it.', e_level: 'Its level is too low.', e_busy_camp: 'It is training at the camp.', e_busy_fight: 'Finish its fight first.', e_busy_away: 'It is on an expedition.', e_no_stock: 'You have none left.', e_seal_off: 'This seal is paused.', e_price_changed: 'The price changed: check it.', e_stale: 'Already done.',
      skills: 'Skills', k_attack: 'Attack', k_guard: 'Guard', k_talent: 'Talent', k_support: 'Support', b_attack: 'Normal attack', b_guard: 'Normal guard', b_sub: 'Always available', other: 'Change ({n})', in_attack: 'In attack', in_guard: 'In guard', in_talent: 'In talent', move: 'Move', not_for: 'Not for this one ({n})', left: 'To find: {n}', shelf_hint: 'Attack and guard skills replace the normal move whenever they are ready.', f_guard: 'Guard', f_windup: '×{n} if it winds up', f_low: '×{n} below half health', f_finish: '×{n} if it is almost beaten', f_breach: 'ignores shields', f_shield: 'shield +{n}% of health', f_focus: 'next blow ×{n}', f_swift: 'acts first', f_recharge: 'other recharges −{t}', f_uses_n: '{n} times per fight', k_try: 'Try the combat skills', k_title: 'Skills: quick trial', k_type: 'Affinity of the {DIGLING} on loan', k_go: 'Fight', k_last: 'Your latest fights' },
    nl: { title: 'Meesterzegels', skill: 'Vaardigheid', count: '{a} / {b}', stock: '×{n}', to_find: 'Nog te vinden', where: 'Breek gewone blokken met de hand: er kan een zegel in zitten. Het eerste wacht op {d} m.', where2: 'Breek gewone blokken met de hand: er kan een zegel in zitten.',
      native: 'Aangeboren talent', active: 'Actief', choose: 'Gebruiken', choose_l: 'Kracht in gevecht', learn_l: 'Te leren', teach: 'Aanleren', teach_to: 'Aanleren aan', sure: '{s} aanleren aan {d}? Kost 1 zegel, de vaardigheid blijft voorgoed.', yes: 'Bevestigen', no: 'Annuleren',
      sell: 'Verkopen', sell_sure: '{n} × {s} verkopen voor {c} munten?', all: 'Alles ({n})', one: '1 zegel', back: 'Terug', none: 'Geen zegels op voorraad.', no_pet: 'Broed een {DIGLING} uit om dit zegel aan te leren.', learned: 'Vaardigheid geleerd', sold: '+{c} munten', change: 'Wijzigen', teach_n: 'Leren',
      known: 'Al geleerd', type: 'Verkeerd type', level: 'Niveau {n} nodig', camp: 'In het kamp', fight: 'In gevecht', away: 'Op expeditie', paused: 'Gepauzeerd', all_types: 'Alle types', lvl: 'Niveau {n}', from: 'vanaf niveau {n}', found: '{n} gevonden',
      f_mult: 'Klap ×{n}', f_pierce: 'gaat door het pantser', f_heal: '+{n} % LP', f_ward: 'schade −{n} %', f_thorns: 'slaat terug', f_turns: '{n} beurten', f_turn: '1 beurt', f_uses: '1 keer per gevecht', f_first: 'vanaf beurt {n}', f_every: 'om de {n} beurten',
      disc: 'Nieuw zegel!', disc_note: 'Leer het aan een {DIGLING}: die krijgt deze gevechtsvaardigheid.', disc_egg: 'Nog geen {DIGLING}? Volgend ei op {d} m.', disc_go: 'Mijn {DIGLINGS}', disc_go2: 'Zegel bekijken', disc_ok: 'Doorgaan', got: 'Zegel gevonden: {s}', got_n: 'Zegel gevonden: {s} (×{n})',
      trial: 'Zegels: snel uitproberen', try_it: 'Probeer een zegel (1 min)', t_mine: '1. De mijn', t_break: 'Breek het blok', t_found: '2. Het zegel', t_ready: '3. Het gevecht', t_fight: 'Vechten', t_done: 'Vergelijk de twee gevechten', t_won: 'Gewonnen in {n} beurten', t_lost: 'Verloren', t_hp: '{a} / {b} LP over', t_wait: 'Nog te proberen', t_again: 'Opnieuw', t_hint: 'Speel ze allebei: deze geleende {DIGLING} kent nu twee krachten.',
      e_known: 'Hij kent deze vaardigheid al.', e_type: 'Deze {DIGLING} kan dit niet leren.', e_level: 'Zijn niveau is te laag.', e_busy_camp: 'Hij traint in het kamp.', e_busy_fight: 'Maak eerst zijn gevecht af.', e_busy_away: 'Hij is op expeditie.', e_no_stock: 'Je hebt dit zegel niet meer.', e_seal_off: 'Dit zegel is gepauzeerd.', e_price_changed: 'De prijs is veranderd: kijk hem na.', e_stale: 'Al gedaan.',
      skills: 'Vaardigheden', k_attack: 'Aanval', k_guard: 'Dekking', k_talent: 'Talent', k_support: 'Steun', b_attack: 'Gewone aanval', b_guard: 'Gewone dekking', b_sub: 'Altijd beschikbaar', other: 'Wijzigen ({n})', in_attack: 'In aanval', in_guard: 'In dekking', in_talent: 'In talent', move: 'Verplaatsen', not_for: 'Niet voor hem ({n})', left: 'Nog te vinden: {n}', shelf_hint: 'Aanval en dekking vervangen de gewone zet zodra ze klaar zijn.', f_guard: 'Dekking', f_windup: '×{n} bij een aanloop', f_low: '×{n} onder de helft van de LP', f_finish: '×{n} als hij bijna verslagen is', f_breach: 'negeert het schild', f_shield: 'schild +{n} % van de LP', f_focus: 'volgende klap ×{n}', f_swift: 'handelt eerst', f_recharge: 'ander herladen −{t}', f_uses_n: '{n} keer per gevecht', k_try: 'Probeer de gevechtsvaardigheden', k_title: 'Vaardigheden: snel uitproberen', k_type: 'Affiniteit van de geleende {DIGLING}', k_go: 'Vechten', k_last: 'Je laatste gevechten' },
    es: { title: 'Sellos de maestría', skill: 'Habilidad', count: '{a} / {b}', stock: '×{n}', to_find: 'Por encontrar', where: 'Rompe bloques normales a mano: puede haber un sello dentro. El primero te espera a {d} m.', where2: 'Rompe bloques normales a mano: puede haber un sello dentro.',
      native: 'Talento natural', active: 'Activa', choose: 'Usar', choose_l: 'Capacidad en combate', learn_l: 'Por aprender', teach: 'Enseñar', teach_to: 'Enseñar a', sure: '¿Enseñar {s} a {d}? Gasta 1 sello y la habilidad queda para siempre.', yes: 'Confirmar', no: 'Cancelar',
      sell: 'Vender', sell_sure: '¿Vender {n} × {s} por {c} monedas?', all: 'Todo ({n})', one: '1 sello', back: 'Volver', none: 'No tienes sellos.', no_pet: 'Haz nacer un {DIGLING} para enseñarle este sello.', learned: 'Habilidad aprendida', sold: '+{c} monedas', change: 'Cambiar', teach_n: 'Aprender',
      known: 'Ya aprendida', type: 'Tipo incompatible', level: 'Requiere nivel {n}', camp: 'En el campamento', fight: 'En combate', away: 'De expedición', paused: 'En pausa', all_types: 'Todos los tipos', lvl: 'Nivel {n}', from: 'desde el nivel {n}', found: '{n} encontrados',
      f_mult: 'Golpe ×{n}', f_pierce: 'atraviesa el caparazón', f_heal: '+{n} % de PV', f_ward: 'daño recibido −{n} %', f_thorns: 'devuelve los golpes', f_turns: '{n} turnos', f_turn: '1 turno', f_uses: '1 vez por combate', f_first: 'desde el turno {n}', f_every: 'cada {n} turnos',
      disc: '¡Nuevo sello!', disc_note: 'Enséñaselo a un {DIGLING}: ganará esta habilidad de combate.', disc_egg: '¿Aún sin {DIGLING}? Próximo huevo a {d} m.', disc_go: 'Mis {DIGLINGS}', disc_go2: 'Ver el sello', disc_ok: 'Continuar', got: 'Sello encontrado: {s}', got_n: 'Sello encontrado: {s} (×{n})',
      trial: 'Sellos: prueba rápida', try_it: 'Probar un sello (1 min)', t_mine: '1. La mina', t_break: 'Romper el bloque', t_found: '2. El sello', t_ready: '3. El combate', t_fight: 'Combatir', t_done: 'Compara los dos combates', t_won: 'Ganado en {n} turnos', t_lost: 'Perdido', t_hp: 'Quedan {a} / {b} PV', t_wait: 'Por probar', t_again: 'Repetir', t_hint: 'Juega los dos: este {DIGLING} prestado conoce ahora dos capacidades.',
      e_known: 'Ya conoce esta habilidad.', e_type: 'Este {DIGLING} no puede aprenderla.', e_level: 'Su nivel es demasiado bajo.', e_busy_camp: 'Está entrenando en el campamento.', e_busy_fight: 'Termina antes su combate.', e_busy_away: 'Está de expedición.', e_no_stock: 'Ya no tienes este sello.', e_seal_off: 'Este sello está en pausa.', e_price_changed: 'El precio ha cambiado: compruébalo.', e_stale: 'Ya está hecho.',
      skills: 'Habilidades', k_attack: 'Ataque', k_guard: 'Protección', k_talent: 'Talento', k_support: 'Apoyo', b_attack: 'Ataque normal', b_guard: 'Guardia normal', b_sub: 'Siempre disponible', other: 'Cambiar ({n})', in_attack: 'En ataque', in_guard: 'En protección', in_talent: 'En talento', move: 'Mover', not_for: 'No para él ({n})', left: 'Por encontrar: {n}', shelf_hint: 'Ataque y protección sustituyen al gesto normal cuando están listos.', f_guard: 'Guardia', f_windup: '×{n} si toma impulso', f_low: '×{n} con menos de la mitad de PV', f_finish: '×{n} si está casi vencido', f_breach: 'ignora el escudo', f_shield: 'escudo +{n} % de los PV', f_focus: 'próximo golpe ×{n}', f_swift: 'actúa primero', f_recharge: 'otras recargas −{t}', f_uses_n: '{n} veces por combate', k_try: 'Probar las habilidades de combate', k_title: 'Habilidades: prueba rápida', k_type: 'Afinidad del {DIGLING} prestado', k_go: 'Combatir', k_last: 'Tus últimos combates' },
  };
  const raw = Q.translator(TXT), named = s => { try { return DigNaming.apply(s, lang()); } catch (_) { return s.replace(/\{DIGLINGS\}/g, 'Diglings').replace(/\{DIGLING\}/g, 'Digling'); } };
  const tr = (k, v) => named(raw(k, { DIGLING: '{DIGLING}', DIGLINGS: '{DIGLINGS}', ...v }));   // noms du jeu : remplis par DigNaming
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const loc = o => (o && (o[lang()] || o.en || o.fr)) || '';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn, k) => { const b = el('button', cls, text); b.type = 'button'; if (k) b.dataset.k = k; b.addEventListener('click', fn); return b; };
  /** Famille puis effet, sans répéter le mot quand l'effet commence par lui. */
  const kindText = s => { const k = tr(`k_${s.kind}`), e = effectText(s.effect, s.kind); return e.startsWith(`${k} ·`) ? e : `${k} · ${e}`; };
  const num = n => { try { return n.toLocaleString(lang()); } catch (_) { return String(n); } };
  const rar = r => { try { return I18n.t(`rarity.${r.replace('-', '_')}`); } catch (_) { return r; } };
  const BASE_IMG = { attack: '/assets/creatures/combat/v1/attack.webp', guard: '/assets/creatures/combat/v1/guard.webp', talent: '/assets/creatures/combat/v1/skill.webp' }, SLOTS = ['attack', 'guard', 'talent'];
  const NATIVE_IMG = '/assets/creatures/combat/v1/skill.webp';
  const pic = (src, cls = 'sl-pic') => { const i = el('img', cls); i.alt = ''; i.src = src || NATIVE_IMG; i.decoding = 'async'; return i; };

  /** Effet réglé au panel, en quelques mots : ce qu'il fait, puis quand il revient. */
  function effectText(e, kind) {
    const out = kind === 'guard' ? [tr('f_guard')] : [], t = n => (n > 1 ? tr('f_turns', { n }) : tr('f_turn'));
    if (e.mult) out.push(tr('f_mult', { n: num(e.mult) }));
    for (const k of ['windup', 'low', 'finish']) if (e[k]) out.push(tr(`f_${k}`, { n: num(e[k]) }));
    if (e.breach) out.push(tr('f_breach'));
    if (e.pierce) out.push(tr('f_pierce'));
    if (e.heal) out.push(tr('f_heal', { n: e.heal }));
    if (e.ward) out.push(`${tr('f_ward', { n: Math.round(100 - e.ward * 100) })} (${t(e.wardTurns || 1)})`);
    if (e.thorns) out.push(`${tr('f_thorns')} (${t(e.thornsTurns || 1)})`);
    if (e.shield) out.push(tr('f_shield', { n: e.shield }));
    if (e.focus) out.push(tr('f_focus', { n: num(e.focus) }));
    if (e.swift) out.push(e.swift > 1 ? `${tr('f_swift')} (${t(e.swift)})` : tr('f_swift'));
    if (e.recharge) out.push(tr('f_recharge', { t: t(e.recharge) }));
    out.push(e.uses === 1 ? tr('f_uses') : e.uses ? tr('f_uses_n', { n: e.uses }) : tr('f_every', { n: e.cooldown }));
    return out.join(' · ');
  }

  let deps = { sell: null }, at = {}, ask = null, note = null, changed = false;   // at : { uuid } | { seal } | {} ; ask : confirmation en cours
  const win = Q.create({ id: 'seals-modal', api: '/api/seals', title: () => tr(at.uuid ? 'skills' : 'title'), draw, read: d => d.seals, back,
    send: (kind, body) => (kind === 'sell' && deps.sell ? deps.sell(body) : _apiFetch('POST', `/api/seals/${kind}`, body)),
    errorText: code => (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : null) });

  /** @param {{ uuid?: string, seal?: string, done?: () => void }} o */
  function open(o = {}) {
    at = { uuid: o.uuid || null, seal: o.seal || null, root: !o.uuid && !o.seal }; ask = null; note = null; changed = false;
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('cre:seals');   // #164
    win.open(() => { if (changed && o.done) o.done(); });
  }
  /** Un niveau de retour : confirmation, puis fiche du sceau, puis fermeture. */
  function back() {
    if (ask) { ask = null; win.redraw(); return true; }
    if (at.seal && at.root) { at.seal = null; note = null; win.redraw(); return true; }
    return false;
  }
  async function act(ui, kind, body, said) {
    note = null;
    const r = await ui.act(kind, body);
    if (!r || !r.ok) { ask = null; ui.redraw(); return; }
    changed = true; ask = null; note = typeof said === 'function' ? said(r.data) : said; ui.redraw();
  }
  function draw(ui) {
    const v = ui.data;
    if (note) { const p = el('p', 'fyd-done', note); p.setAttribute('role', 'status'); ui.body.appendChild(p); }
    if (ask) { ui.body.appendChild(confirm(ui)); return; }
    if (at.uuid) drawPet(ui, v); else if (at.seal) drawSeal(ui, v); else drawShelf(ui, v);
  }
  function confirm(ui) {
    const card = el('section', 'wc-card sl-ask'); card.append(pic(ask.image, 'sl-big'), el('p', null, ask.text));
    const row = el('div', 'fyd-row'); row.append(btn('btn btn-secondary', tr('no'), () => { ask = null; ui.redraw(); }, 'no'), btn('btn btn-primary', tr('yes'), ask.go, 'main'));
    card.appendChild(row); return card;
  }
  const why = (v, s, pet) => { const w = pet.unfit[s.id]; return w ? tr(w, { n: s.minLevel }) : !s.enabled ? tr('paused') : pet.busy ? tr(pet.busy) : null; };
  function askTeach(ui, s, uuid, pet) {
    ask = { image: s.image, text: tr('sure', { s: loc(s.names), d: loc(pet.names) }), go: () => act(ui, 'learn', { creatureUuid: uuid, sealId: s.id }, tr('learned')) };
    ui.redraw();
  }

  // ── Capacité d'un Digling ──
  function drawPet(ui, v) {
    const pet = v.creatures[at.uuid]; if (!pet) { ui.body.appendChild(el('p', 'wc-note', tr('none'))); return; }
    const head = el('div', 'sl-head'); head.append(pic(pet.image, 'sl-pet'), named2(loc(pet.names), tr('lvl', { n: pet.level }))); ui.body.appendChild(head);
    if (pet.busy) ui.body.appendChild(el('p', 'wc-note', tr(pet.busy)));
    ui.body.append(...slotCards(v, pet, (slot, id) => act(ui, 'equip', { creatureUuid: at.uuid, slot, sealId: id })));
    const can = v.list.filter(s => s.qty > 0 && !pet.learned.includes(s.id)), row = s => {
      const w = why(v, s, pet), r = el('div', `sl-row rar-${s.rarity}${w ? ' is-off' : ''}`); r.append(pic(s.image), named2(`${loc(s.names)} ${tr('stock', { n: num(s.qty) })}`, kindText(s)));
      r.appendChild(w ? el('span', 'sl-tag is-why', w) : btn('btn btn-primary sl-btn', tr('teach_n'), () => askTeach(ui, s, at.uuid, pet), `le:${s.id}`)); return r;
    };
    if (can.length) {
      const c = el('section', 'wc-card'), never = can.filter(s => pet.unfit[s.id] === 'type'), now = can.filter(s => !never.includes(s)); c.appendChild(el('h3', 'sl-h', tr('learn_l')));
      c.append(...now.map(row)); if (never.length) c.appendChild(fold(tr('not_for', { n: never.length }), never.map(row))); ui.body.appendChild(c);
    }
    if (!can.length && v.list.length < v.total) ui.body.appendChild(el('p', 'wc-note', where(v)));
    trialLink(ui, v);
  }
  function fold(label, nodes, open = false) { const d = el('details', 'sl-fold'); d.open = open; d.append(el('summary', null, label), ...nodes); return d; }
  /** Les trois emplacements : le choix en cours, puis les autres dans un volet. `pick(emplacement, sceau | null)` ; null = geste normal ou talent natal. */
  function slotCards(v, pet, pick) {
    return SLOTS.map(slot => {
      const on = pet.slots[slot], card = el('section', 'wc-card sl-slot'), of = id => v.list.find(x => x.id === id), base = slot === 'talent' ? loc(pet.native) || tr('native') : tr(`b_${slot}`);
      card.dataset.slot = slot; card.appendChild(el('h3', 'sl-h', tr(`k_${slot}`)));
      const line = id => {
        const s = id && of(id), cur = on === id, b = btn(`sl-row${cur ? ' is-on' : ''}`, null, () => { if (!cur) pick(slot, id); }, cur ? `on:${slot}` : `eq:${slot}:${id || 'base'}`), at2 = !cur && id && SLOTS.find(k => pet.slots[k] === id);
        b.setAttribute('aria-pressed', String(cur)); b.disabled = !cur && !!pet.busy;
        b.append(pic(s ? s.image : BASE_IMG[slot]), named2(s ? loc(s.names) : base, s ? `${at2 ? `${tr(`in_${at2}`)} · ` : ''}${effectText(s.effect, slot === 'guard' ? 'guard' : null)}` : tr(slot === 'talent' ? 'native' : 'b_sub')), el('span', 'sl-tag', cur ? `✓ ${tr('active')}` : tr(at2 ? 'move' : 'choose'))); return b;
      };
      const rest = [null, ...pet.learned.filter(id => { const s = of(id); return s && s.enabled && s.slots.includes(slot); }).sort((a, b) => (of(a).kind !== 'support') - (of(b).kind !== 'support'))].filter(id => id !== on);
      card.appendChild(line(on)); if (rest.length) card.appendChild(fold(tr('other', { n: rest.length }), rest.map(line), !on && rest.length < 3));
      return card;
    });
  }
  const named2 = (a, b) => { const t = el('span', 'sl-txt'); t.append(el('b', null, a), el('small', null, b)); return t; };
  const where = v => (v.introDepth && !v.found ? tr('where', { d: num(v.introDepth) }) : tr('where2'));
  function trialLink(ui, v) { if (v.trial && !at.uuid) ui.body.appendChild(btn('btn btn-secondary fyd-wide', tr('try_it'), () => DigSealTrial.open(), 'try')); }

  // ── Étagère et fiche d'un sceau ──
  function drawShelf(ui, v) {
    if (v.unknown.length) {   // rareté seulement : la surprise reste entière
      const p = el('p', 'sl-left', `${tr('left', { n: v.unknown.length })} `), n = {}; for (const u of v.unknown) n[u.rarity] = (n[u.rarity] || 0) + 1;
      for (const [r2, q] of Object.entries(n)) p.appendChild(el('span', `sl-chip rar-${r2}`, `${rar(r2)} ${q}`)); ui.body.appendChild(p);
    }
    let i = 0;
    for (const kind of ['attack', 'guard', 'support']) {
      const list = v.list.filter(s => s.kind === kind); if (!list.length) continue;
      const grid = el('div', 'sl-grid'); ui.body.append(el('h3', 'sl-h', `${tr(`k_${kind}`)} (${list.length})`), grid);
      for (const s of list) { const b = btn(`sl-tile rar-${s.rarity}${s.qty ? '' : ' is-none'}`, null, () => { at.seal = s.id; note = null; ui.redraw(); }, i++ ? `s:${s.id}` : 'main'); b.append(pic(s.image, 'sl-big'), el('b', null, loc(s.names)), el('small', null, `${rar(s.rarity)} · ${tr('stock', { n: num(s.qty) })}`)); grid.appendChild(b); }
    }
    ui.body.appendChild(el('p', 'wc-note', v.unknown.length ? where(v) : tr('shelf_hint')));
    trialLink(ui, v);
  }
  function drawSeal(ui, v) {
    const s = v.list.find(x => x.id === at.seal); if (!s) { at.seal = null; drawShelf(ui, v); return; }
    if (at.root) { const b = btn('sl-back', `‹ ${tr('back')}`, () => { at.seal = null; note = null; ui.redraw(); }, 'back'); b.dataset.navBack = ''; ui.body.appendChild(b); }
    const card = el('section', `wc-card sl-sheet rar-${s.rarity}`), top = el('div', 'sl-head');
    top.append(pic(s.image, 'sl-big'), named2(loc(s.names), `${tr(`k_${s.kind}`)} · ${rar(s.rarity)} · ${tr('stock', { n: num(s.qty) })}`)); card.append(top, el('p', null, loc(s.texts)), el('p', 'sl-effect', effectText(s.effect, s.kind)));
    const types = s.types ? s.types.map(id => { const t = v.types.find(x => x.id === id); return t ? `${t.icon || ''} ${loc(t.names)}` : id; }).join(' · ') : tr('all_types');
    card.appendChild(el('p', 'fyd-note', s.minLevel > 1 ? `${types} · ${tr('from', { n: s.minLevel })}` : types)); ui.body.appendChild(card);
    const pets = Object.entries(v.creatures);
    if (!pets.length) ui.body.appendChild(el('p', 'wc-note', `${tr('no_pet')}${v.nextEggDepth ? ` ${tr('disc_egg', { d: num(v.nextEggDepth) })}` : ''}`));
    else if (s.qty > 0) {
      const c = el('section', 'wc-card'); c.appendChild(el('h3', 'sl-h', tr('teach_to'))); let first = true;
      const order = pets.map(([uuid, pet]) => ({ uuid, pet, w: why(v, s, pet) })).sort((a, b) => !!a.w - !!b.w);
      for (const { uuid, pet, w } of order) {
        const r = el('div', `sl-row${w ? ' is-off' : ''}`); r.append(pic(pet.image), named2(loc(pet.names), tr('lvl', { n: pet.level })));
        const b = w ? el('span', 'sl-tag is-why', w) : btn('btn btn-primary sl-btn', tr('teach'), () => askTeach(ui, s, uuid, pet), first ? 'main' : `te:${uuid}`); if (!w) { first = false; b.setAttribute('aria-label', `${tr('teach')} — ${loc(pet.names)}`); }
        r.appendChild(b); c.appendChild(r);
      }
      ui.body.appendChild(c);
    }
    if (s.qty > 0 && s.price > 0) {
      const row = el('div', 'fyd-row'), sell = (n, label) => row.appendChild(btn('btn btn-secondary', `${tr('sell')} : ${label} · ${num(s.price * n)} 🪙`, () => {
        ask = { image: s.image, text: tr('sell_sure', { n: num(n), s: loc(s.names), c: num(s.price * n) }), go: () => act(ui, 'sell', { sealId: s.id, qty: n, unitCoins: s.price }, d => tr('sold', { c: num(d.result.coins) })) }; ui.redraw();
      }, `sell${n}`));
      sell(1, tr('one')); if (s.qty > 1) sell(Math.min(1000, s.qty), tr('all', { n: num(s.qty) })); row.classList.toggle('is-one', s.qty === 1); ui.body.appendChild(row);
    }
  }

  // ── Entrées depuis le reste du jeu ──
  /** Ligne « Compétence » de la fiche d'un Digling. `v` : vue des sceaux ; null si fermés. */
  function row(v, uuid, done) {
    const pet = v && v.creatures[uuid]; if (!pet) return null;
    const own = SLOTS.map(k => v.list.find(x => x.id === pet.slots[k])), r = el('div', 'cr-gear sl-line'), slot = el('span', 'cr-gear-slot'), t = el('span', 'cr-gear-txt');
    slot.setAttribute('aria-hidden', 'true'); slot.appendChild(pic((own[2] || own[0] || own[1] || {}).image, 'sl-mini'));
    t.append(el('b', null, tr('skills')), el('span', 'muted', own.map((s, i) => (s ? loc(s.names) : i === 2 ? loc(pet.native) || tr('native') : null)).filter(Boolean).join(' · ')));
    const can = v.list.some(x => x.qty > 0 && !pet.unfit[x.id] && x.enabled), b = btn(`btn ${can ? 'btn-primary' : 'btn-outline'} cr-gear-btn`, tr(can ? 'teach_n' : 'change'), () => open({ uuid, done }));
    b.setAttribute('aria-label', `${tr(can ? 'teach_n' : 'change')} — ${tr('skills')}, ${loc(pet.names)}`); r.append(slot, t, b); return r;
  }
  /** Tuile d'entrée (page des Diglings, Objets spéciaux). */
  function tile(v, done, node) {
    if (!v) return null;
    const held = v.list.reduce((n, s) => n + s.qty, 0), b = btn('wc-tile sl-entry', null, () => open({ done })), t = el('span', 'wc-tile-txt'); if (node) b.dataset.discNode = 'cre:seals';
    t.append(el('b', null, tr('title')), el('small', null, `${tr('count', { a: v.found, b: v.total })}${held ? ` · ${tr('stock', { n: num(held) })}` : ''}`));
    b.append(pic((v.list[0] || {}).image || '/assets/creatures/seals/v1/frappe_fissurante.webp', 'sl-big'), t, el('span', 'wc-tile-chev', '›'));
    if (node && typeof DigDiscover !== 'undefined') setTimeout(() => DigDiscover.render(), 0);
    return b;
  }
  /** Fenêtre de première découverte (main.js) : contenu pour un sceau trouvé et la vue du joueur. */
  function sheet(id, v) {
    const s = v && v.list.find(x => x.id === id); if (!s) return null;
    const pets = Object.keys(v.creatures).length > 0;
    return { kind: 'seal', sealId: id, image: s.image, title: loc(s.names), rarity: s.rarity, kicker: tr('disc'), context: kindText(s), story: loc(s.texts), note: pets || !v.nextEggDepth ? tr('disc_note') : `${tr('disc_note')} ${tr('disc_egg', { d: num(v.nextEggDepth) })}`,
      ok: tr('disc_ok'), go: tr(pets ? 'disc_go' : 'disc_go2'), pets };
  }
  /** Avant un combat : les trois gestes du Digling. `f` : { strike, cover, ability, skill } ; null si rien à montrer. */
  function trio(f, native) {
    const w = el('span', 'sl-trio'), t = el('b', null, [f.strike, f.cover].filter(Boolean).map(s => loc(s.names)).concat(loc(f.ability ? f.ability.names : native) || tr('native')).join(' · ')), p = el('span', 'sl-trio-p');
    p.setAttribute('aria-hidden', 'true'); p.append(pic(f.strike ? f.strike.image : BASE_IMG.attack, 'sl-mini'), pic(f.cover ? f.cover.image : BASE_IMG.guard, 'sl-mini'), pic(f.ability ? f.ability.image : BASE_IMG.talent, 'sl-mini')); w.append(p, t); return w;
  }
  const setDeps = d => { deps = { ...deps, ...d }; };
  return { open, row, tile, sheet, trio, slotCards, fold, setDeps, effectText, tr, loc, pic, named2, _txt: TXT };
})();

const DigSealTrial = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial'), { tr, loc, pic, named2, effectText } = DigSeals;
  const step = (ui, k) => { const c = ui.el('section', 'wc-card'); c.appendChild(ui.el('h3', 'sl-h', tr(k))); ui.body.appendChild(c); return c; };
  const name = (d, k) => loc(k === 'learned' ? d.seal.names : d.native && d.native.names) || tr('native');
  function draw(ui) {
    const d = ui.data; ui.body.classList.toggle('is-battle', d.step === 'fight');
    if (d.step === 'fight') {
      const b = d.battle, n = DigWildCave.fight.nodes(b, d.cave, action => ui.act('turn', { n: b.n, turn: b.turn, action }));
      ui.body.append(n.arena, n.acts); return;
    }
    if (d.step === 'mine') { const c = step(ui, 't_mine'), x = ui.btn('fyd-block sl-block', null, () => ui.act('find'), 'main'); x.setAttribute('aria-label', tr('t_break')); x.appendChild(ui.icon('pierre')); c.append(x, ui.el('p', 'fyd-note', tr('t_break'))); return; }
    if (d.step === 'found') {
      const c = step(ui, 't_found'), s = ui.el('div', 'sl-head is-new'); s.append(pic(d.seal.image, 'sl-big'), named2(loc(d.seal.names), effectText(d.seal.effect)));
      const p = ui.el('div', 'sl-head'); p.append(pic(d.digling.image, 'sl-pet'), named2(loc(d.digling.names), name(d, 'native'))); c.append(s, p, ui.btn('btn btn-primary wc-go', tr('teach'), () => ui.act('learn'), 'main')); return;
    }
    const c = step(ui, d.step === 'done' ? 't_done' : 't_ready');
    if (d.step !== 'done') c.appendChild(ui.el('p', 'fyd-note', tr('t_hint')));
    for (const k of ['native', 'learned']) {
      const f = d.fights[k], on = d.pick === k, b = ui.btn(`sl-row${on ? ' is-on' : ''}`, null, () => { if (!on) ui.act('pick', { ability: k }); }, `pick:${k}`); b.setAttribute('aria-pressed', String(on));
      b.append(pic(k === 'learned' ? d.seal.image : null), named2(name(d, k), f ? `${f.won ? tr('t_won', { n: f.turns }) : tr('t_lost')} · ${tr('t_hp', { a: f.hp, b: f.max })}` : tr('t_wait'))); if (on) b.appendChild(ui.el('span', 'sl-tag', '✓')); c.appendChild(b);
    }
    c.appendChild(ui.btn(`btn ${d.step === 'done' ? 'btn-secondary' : 'btn-primary'} wc-go`, tr(d.step === 'done' ? 't_again' : 't_fight'), () => ui.act('fight'), 'main'));
    if (d.step === 'done') c.appendChild(ui.btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'reset'));
  }
  /** Le tour est rejoué dans la scène affichée avant le redessin ; les boutons restent inertes pendant ce temps. */
  async function replay(result, ui, alive) {
    if (!result.events || !ui.data.battle) return;
    const b = ui.data.battle, last = result.events.find(e => e.who === 'me' && e.act !== 'thorns');
    const did = last ? last.act : 'attack';
    for (const x of ui.body.querySelectorAll('.wc-act')) { x.disabled = true; x.classList.toggle('is-played', x.classList.contains(`is-${did}`)); }
    await DigWildCave.fight.replay(ui.body, b, result.events, did, alive);
  }
  const win = Q.create({ id: 'seal-trial-modal', api: '/api/quick-trial/seals', title: () => tr('trial'), draw, replay });
  return { open: win.open, close: win.close };
})();

/** Essai des compétences (#255) : affinité du Digling prêté, trois emplacements, combat court contre un adversaire plus rapide. Entrée : Paramètres → Bêta. */
const DigSkillTrial = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial'), { tr, loc, named2, slotCards, fold, pic } = DigSeals;
  function draw(ui) {
    const d = ui.data, v = d.seals, pet = v.creatures.essai; ui.body.classList.toggle('is-battle', d.step === 'fight');
    if (d.step === 'fight') {
      const b = d.battle, n = DigWildCave.fight.nodes(b, d.cave, action => ui.act('turn', { n: b.n, turn: b.turn, action }));
      ui.body.append(n.arena, n.acts, ui.btn('btn btn-secondary fyd-wide', tr('back'), () => ui.act('leave'), 'leave')); return;
    }
    if (d.fights.length) {
      const c = ui.el('section', 'wc-card'); c.appendChild(ui.el('h3', 'sl-h', tr('k_last'))); c.setAttribute('role', 'status');
      for (const f of d.fights) { const names = ['attack', 'guard', 'talent'].map(k => { const s = v.list.find(x => x.id === f.slots[k]); return s ? loc(s.names) : null; }).filter(Boolean); c.appendChild(named2(f.won ? `${tr('t_won', { n: f.turns })} · ${tr('t_hp', { a: f.hp, b: f.max })}` : tr('t_lost'), names.join(' · ') || tr('b_attack'))); }
      ui.body.appendChild(c);
    }
    const c = ui.el('section', 'wc-card'), row = ui.el('div', 'sl-types'); c.appendChild(ui.el('h3', 'sl-h', tr('k_type'))); row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('k_type'));
    for (const t of v.types) { const b = ui.btn(`sl-type${t.id === d.typeId ? ' is-on' : ''}`, `${t.icon || ''} ${loc(t.names)}`, () => { if (t.id !== d.typeId) ui.act('type', { typeId: t.id }); }, `type:${t.id}`); b.setAttribute('aria-pressed', String(t.id === d.typeId)); row.appendChild(b); }
    c.append(row, ui.btn('btn btn-primary wc-go', tr('k_go'), () => ui.act('fight'), 'main')); ui.body.append(c, ...slotCards(v, pet, (slot, sealId) => ui.act('equip', { slot, sealId })));
    const no = v.list.filter(s => pet.unfit[s.id]);
    if (no.length) { const x = ui.el('section', 'wc-card'); x.appendChild(fold(tr('not_for', { n: no.length }), no.map(s => { const r = ui.el('div', 'sl-row is-off'); r.append(pic(s.image), named2(loc(s.names), tr(`k_${s.kind}`)), ui.el('span', 'sl-tag is-why', tr('type'))); return r; }))); ui.body.appendChild(x); }
  }
  async function replay(result, ui, alive) {
    if (!result.events || !ui.data.battle) return;
    const b = ui.data.battle, mine = result.events.find(e => e.who === 'me' && e.act !== 'thorns'), did = mine ? mine.act : 'attack';
    for (const x of ui.body.querySelectorAll('.wc-act')) { x.disabled = true; x.classList.toggle('is-played', x.classList.contains(`is-${did}`)); }
    await DigWildCave.fight.replay(ui.body, b, result.events, did, alive);
  }
  const win = Q.create({ id: 'skill-trial-modal', api: '/api/quick-trial/skills', title: () => tr('k_title'), draw, replay });
  return { open: win.open, close: win.close };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { DigSeals, DigSealTrial, DigSkillTrial };
