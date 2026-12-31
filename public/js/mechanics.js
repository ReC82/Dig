/**
 * mechanics.js — textes de l'Atelier de mécanique et du choix du métal à la Fonderie (#287). Écrans : `_screens.mechanics` et `_smeltScreen` dans village.js ; recettes, durées
 * et stock viennent du serveur.
 */
const DigMech = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { off: 'L\'Atelier de mécanique est en pause.', paused: 'Cette fabrication est en pause.', later: 'Pour de futurs mécanismes : aucun usage pour l\'instant', ready: 'Pièces prêtes !', go: '🔨 Fabriquer ×{n}', smelt: '🔥 Fondre : {i}', rules: 'Règles',
      h1: 'Une fabrication à la fois : tout est débité au lancement, puis attend sans limite de temps que tu la récupères.', h2: 'Les pièces vont dans ton inventaire. Elles ne se vendent pas et aucune construction n\'en demande aujourd\'hui : garde tes lingots si tu en as besoin ailleurs.',
      metal: 'Choisir un métal', own: '{i}, tu en as {n}', lock: '🔒 Fonderie niveau {n}',
      e_smelt_level: 'Ce métal demande une Fonderie de niveau supérieur. Rien n\'a été débité.', e_mechanics_off: 'L\'Atelier de mécanique est en pause. Rien n\'a été débité.', e_mechanics_required: 'Construis d\'abord ton Atelier de mécanique.', e_mechanics_busy: 'L\'atelier est déjà occupé. Rien n\'a été débité.', e_mechanics_empty: 'Déjà récupéré.', e_mechanics_wait: 'Ce n\'est pas encore prêt.' },
    en: { off: 'The Mechanics workshop is paused.', paused: 'This craft is paused.', later: 'For future mechanisms: no use yet', ready: 'Parts ready!', go: '🔨 Craft ×{n}', smelt: '🔥 Smelt: {i}', rules: 'Rules',
      h1: 'One craft at a time: everything is charged at the start, then waits for you with no time limit.', h2: 'Parts go to your inventory. They can\'t be sold and no building asks for them today: keep your ingots if you need them elsewhere.',
      metal: 'Choose a metal', own: '{i}, you have {n}', lock: '🔒 Foundry level {n}',
      e_smelt_level: 'This metal needs a higher-level Foundry. Nothing was charged.', e_mechanics_off: 'The Mechanics workshop is paused. Nothing was charged.', e_mechanics_required: 'Build your Mechanics workshop first.', e_mechanics_busy: 'The workshop is already busy. Nothing was charged.', e_mechanics_empty: 'Already collected.', e_mechanics_wait: 'It is not ready yet.' },
    nl: { off: 'De Mechaniekwerkplaats is gepauzeerd.', paused: 'Dit is gepauzeerd.', later: 'Voor toekomstige mechanismen: nog geen gebruik', ready: 'Onderdelen klaar!', go: '🔨 Maken ×{n}', smelt: '🔥 Smelten: {i}', rules: 'Regels',
      h1: 'Eén ding tegelijk: alles wordt bij de start aangerekend en wacht daarna zonder tijdslimiet op je.', h2: 'Onderdelen gaan naar je inventaris. Je kunt ze niet verkopen en geen enkel gebouw vraagt ze vandaag: hou je staven als je ze elders nodig hebt.',
      metal: 'Kies een metaal', own: '{i}, je hebt er {n}', lock: '🔒 Gieterij niveau {n}',
      e_smelt_level: 'Dit metaal vraagt een Gieterij van een hoger niveau. Er is niets aangerekend.', e_mechanics_off: 'De Mechaniekwerkplaats is gepauzeerd. Er is niets aangerekend.', e_mechanics_required: 'Bouw eerst je Mechaniekwerkplaats.', e_mechanics_busy: 'De werkplaats is al bezig. Er is niets aangerekend.', e_mechanics_empty: 'Al opgehaald.', e_mechanics_wait: 'Het is nog niet klaar.' },
    es: { off: 'El Taller de mecánica está en pausa.', paused: 'Esta fabricación está en pausa.', later: 'Para futuros mecanismos: sin uso por ahora', ready: '¡Piezas listas!', go: '🔨 Fabricar ×{n}', smelt: '🔥 Fundir: {i}', rules: 'Reglas',
      h1: 'Una fabricación a la vez: todo se cobra al empezar y luego te espera sin límite de tiempo.', h2: 'Las piezas van a tu inventario. No se venden y ninguna construcción las pide hoy: guarda tus lingotes si los necesitas para otra cosa.',
      metal: 'Elegir un metal', own: '{i}, tienes {n}', lock: '🔒 Fundición nivel {n}',
      e_smelt_level: 'Este metal pide un Taller de fundición de nivel superior. No se ha cobrado nada.', e_mechanics_off: 'El Taller de mecánica está en pausa. No se ha cobrado nada.', e_mechanics_required: 'Construye primero tu Taller de mecánica.', e_mechanics_busy: 'El taller ya está ocupado. No se ha cobrado nada.', e_mechanics_empty: 'Ya está recogido.', e_mechanics_wait: 'Todavía no está listo.' },
    it: { off: 'L\'Officina meccanica è in pausa.', paused: 'Questa creazione è in pausa.', later: 'Per futuri meccanismi: nessun uso per ora', ready: 'Pezzi pronti!', go: '🔨 Crea ×{n}', smelt: '🔥 Fondi: {i}', rules: 'Regole',
      h1: 'Una creazione alla volta: tutto è addebitato all\'inizio, poi ti aspetta senza limiti di tempo.', h2: 'I pezzi vanno nel tuo inventario. Non si vendono e oggi nessuna costruzione li richiede: tieni i lingotti se ti servono altrove.',
      metal: 'Scegli un metallo', own: '{i}, ne hai {n}', lock: '🔒 Fonderia livello {n}',
      e_smelt_level: 'Questo metallo richiede una Fonderia di livello superiore. Nulla è stato addebitato.', e_mechanics_off: 'L\'Officina meccanica è in pausa. Nulla è stato addebitato.', e_mechanics_required: 'Costruisci prima l\'Officina meccanica.', e_mechanics_busy: 'L\'officina è già occupata. Nulla è stato addebitato.', e_mechanics_empty: 'Già ritirato.', e_mechanics_wait: 'Non è ancora pronto.' },
  };
  const tr = Q.translator(TXT);
  /** Texte d'un refus de l'atelier ou du niveau de la Fonderie ; '' = pas le nôtre. */
  const err = code => (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : '');
  return { TXT, tr, err };
})();
if (typeof module !== 'undefined') module.exports = { DigMech };
