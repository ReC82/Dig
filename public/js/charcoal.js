/**
 * charcoal.js — Four à charbon de la Scierie (#296) : unités déjà sorties du four (calcul UNIQUE, aussi utilisé par server/charcoal.js) et textes.
 * Écran : `_ovenScreen` dans village.js. Recette, lot et échéances viennent du serveur, qui refait le calcul à son heure.
 */
const DigCharcoal = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  /** Unités sorties à `now`, récupérées comprises. Comptées depuis la fin du lot : avancer `endsAt` avance toutes les unités restantes. */
  const done = (j, now) => (now >= j.endsAt ? j.qty : Math.max(0, j.qty - Math.ceil((j.endsAt - now) / j.unitMs)));
  /** Tailles de lot proposées d'un tap : 1, 5, 10 et le plus grand lot possible avec ce bois. */
  function picks(maxQty, wood, each) {
    const top = Math.max(1, Math.min(maxQty, Math.floor(wood / each)));
    return [...new Set([1, 5, 10].filter(n => n < top).concat(top))];
  }
  const TXT = {
    fr: { tab_saw: 'Atelier', tab: 'Four à charbon', tabs: 'Partie de la Scierie', running: 'en cours', ready: 'prêt', have: 'Tu as {n} de charbon', use: 'Le même charbon qu\'à la mine', go: '🔥 Allumer ×{n}', out: 'Sorti du four : {a} / {n}', next: 'prochain dans {t}', take: '🪨 Récupérer ×{n}', none: 'Premier charbon dans {t}', all: 'Charbon prêt !', pick: 'Quantité', max: 'Max', off: 'Le four est en pause.', past: 'Dernières cuissons', past_l: '{n} charbon pour {b} bois', rules: 'Règles',
      h1: 'Le four brûle seulement du bois et marche en même temps que l\'atelier.', h2: 'Le charbon sort un par un : récupère-le quand tu veux, rien ne se perd.', h3: 'Le charbon fabriqué sert partout, mais ne compte pas comme un bloc miné.',
      e_charcoal_off: 'Le four est en pause. Rien n\'a été débité.', e_charcoal_busy: 'Le four est déjà allumé. Rien n\'a été débité.', e_charcoal_empty: 'Ce charbon a déjà été récupéré.', e_charcoal_wait: 'Le charbon n\'est pas encore prêt.' },
    en: { tab_saw: 'Workshop', tab: 'Charcoal kiln', tabs: 'Sawmill section', running: 'running', ready: 'ready', have: 'You have {n} coal', use: 'The same coal as in the mine', go: '🔥 Light ×{n}', out: 'Out of the kiln: {a} / {n}', next: 'next in {t}', take: '🪨 Collect ×{n}', none: 'First coal in {t}', all: 'Coal ready!', pick: 'Quantity', max: 'Max', off: 'The kiln is paused.', past: 'Latest batches', past_l: '{n} coal for {b} wood', rules: 'Rules',
      h1: 'The kiln burns only wood and runs at the same time as the workshop.', h2: 'Coal comes out one by one: collect it whenever you like, nothing is lost.', h3: 'Crafted coal works everywhere, but does not count as a mined block.',
      e_charcoal_off: 'The kiln is paused. Nothing was charged.', e_charcoal_busy: 'The kiln is already lit. Nothing was charged.', e_charcoal_empty: 'This coal has already been collected.', e_charcoal_wait: 'The coal is not ready yet.' },
    nl: { tab_saw: 'Werkplaats', tab: 'Houtskooloven', tabs: 'Deel van de Zagerij', running: 'bezig', ready: 'klaar', have: 'Je hebt {n} steenkool', use: 'Dezelfde steenkool als in de mijn', go: '🔥 Aansteken ×{n}', out: 'Uit de oven: {a} / {n}', next: 'volgende over {t}', take: '🪨 Ophalen ×{n}', none: 'Eerste steenkool over {t}', all: 'Steenkool klaar!', pick: 'Aantal', max: 'Max', off: 'De oven is gepauzeerd.', past: 'Laatste ladingen', past_l: '{n} steenkool voor {b} hout', rules: 'Regels',
      h1: 'De oven brandt alleen op hout en werkt tegelijk met de werkplaats.', h2: 'De steenkool komt er één voor één uit: haal op wanneer je wilt, er gaat niets verloren.', h3: 'Gemaakte steenkool werkt overal, maar telt niet als gehakt blok.',
      e_charcoal_off: 'De oven is gepauzeerd. Er is niets aangerekend.', e_charcoal_busy: 'De oven brandt al. Er is niets aangerekend.', e_charcoal_empty: 'Deze steenkool is al opgehaald.', e_charcoal_wait: 'De steenkool is nog niet klaar.' },
    es: { tab_saw: 'Taller', tab: 'Horno de carbón', tabs: 'Parte del Aserradero', running: 'en marcha', ready: 'listo', have: 'Tienes {n} de carbón', use: 'El mismo carbón que en la mina', go: '🔥 Encender ×{n}', out: 'Fuera del horno: {a} / {n}', next: 'el siguiente en {t}', take: '🪨 Recoger ×{n}', none: 'Primer carbón en {t}', all: '¡Carbón listo!', pick: 'Cantidad', max: 'Máx.', off: 'El horno está en pausa.', past: 'Últimas hornadas', past_l: '{n} de carbón por {b} de madera', rules: 'Reglas',
      h1: 'El horno solo quema madera y funciona a la vez que el taller.', h2: 'El carbón sale de uno en uno: recógelo cuando quieras, no se pierde nada.', h3: 'El carbón fabricado sirve en todo, pero no cuenta como bloque picado.',
      e_charcoal_off: 'El horno está en pausa. No se ha cobrado nada.', e_charcoal_busy: 'El horno ya está encendido. No se ha cobrado nada.', e_charcoal_empty: 'Este carbón ya se ha recogido.', e_charcoal_wait: 'El carbón aún no está listo.' },
    it: { tab_saw: 'Laboratorio', tab: 'Forno a carbone', tabs: 'Parte della Segheria', running: 'in corso', ready: 'pronto', have: 'Hai {n} di carbone', use: 'Lo stesso carbone della miniera', go: '🔥 Accendi ×{n}', out: 'Uscito dal forno: {a} / {n}', next: 'il prossimo tra {t}', take: '🪨 Ritira ×{n}', none: 'Primo carbone tra {t}', all: 'Carbone pronto!', pick: 'Quantità', max: 'Max', off: 'Il forno è in pausa.', past: 'Ultime cotture', past_l: '{n} di carbone per {b} di legno', rules: 'Regole',
      h1: 'Il forno brucia solo legno e lavora insieme al laboratorio.', h2: 'Il carbone esce uno alla volta: ritiralo quando vuoi, non si perde nulla.', h3: 'Il carbone prodotto serve ovunque, ma non conta come blocco scavato.',
      e_charcoal_off: 'Il forno è in pausa. Nulla è stato addebitato.', e_charcoal_busy: 'Il forno è già acceso. Nulla è stato addebitato.', e_charcoal_empty: 'Questo carbone è già stato ritirato.', e_charcoal_wait: 'Il carbone non è ancora pronto.' },
  };
  const tr = Q.translator(TXT);
  /** Texte d'un refus du four ; '' = pas le nôtre. */
  const err = code => (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : '');
  return { IMG: '/assets/village/v1/charcoal-kiln-256.webp', done, picks, TXT, tr, err };
})();
if (typeof module !== 'undefined') module.exports = { DigCharcoal };
