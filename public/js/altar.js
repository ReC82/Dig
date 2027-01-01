/**
 * altar.js — Autels des artisans (#295) : prix d'une accélération (formule UNIQUE, aussi utilisée par server/altars.js) et textes. Écrans : `_screens.altar` et
 * `_altarBox` dans village.js ; barème, lot et échéance viennent du serveur, qui refait le calcul à son heure.
 */
const DigAltar = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const MODES = ['half', 'finish'], MIN = 60_000, HALF_MIN = 2 * MIN;   // moins de 2 min restantes : seulement « finir »
  /** { savedMs, price } pour `leftMs` restantes ; null = rien à raccourcir. */
  function quote(x, leftMs, mode) {
    if (!(leftMs > 0) || (mode === 'half' && leftMs < HALF_MIN)) return null;
    const savedMs = mode === 'half' ? Math.floor(leftMs / 2) : leftMs;
    return { savedMs, price: x.flat + x.perMinute * Math.ceil(savedMs / MIN) };
  }
  const TXT = {
    fr: { title: 'Accélérer avec l\'autel', half: 'Moitié du temps', finish: 'Finir maintenant', saves: '−{t}', ask_half: 'Retirer la moitié du temps\u00a0?', ask_finish: 'Finir maintenant\u00a0?', gain: '{t} de gagnées', most: 'C\'est le prix le plus haut : il baisse si du temps passe.', lack: 'Pas assez de pièces',
      done: 'Accéléré : {t} gagnées', rule: '{a} pièces + {b} par minute gagnée', idle: 'Rien à accélérer : lance d\'abord une fabrication.', go: 'Aller à l\'atelier', off: 'L\'autel est en pause.', not: 'L\'autel n\'accélère pas cette fabrication.', past: 'Dernières accélérations', need: 'D\'abord : {b}', rules: 'Règles',
      h1: 'Facultatif : sans payer, ta fabrication se termine normalement. Les ingrédients, la quantité et la récupération ne changent pas.', h2: 'Chaque accélération paie le forfait : finir d\'un coup coûte moins cher qu\'en plusieurs fois. Le prix est le même pour tous.', h3: 'Une fabrication accélérée ne compte pas dans les quêtes de la semaine.',
      e_altar_off: 'L\'autel est en pause. Rien n\'a été débité.', e_altar_required: 'Construis d\'abord l\'autel.', e_altar_done: 'C\'est déjà terminé. Rien n\'a été débité.', e_altar_item: 'L\'autel n\'accélère pas cette fabrication. Rien n\'a été débité.', e_altar_changed: 'Le temps ou le prix vient de changer. Rien n\'a été débité : vérifie le nouveau prix.', e_altar_short: 'Il reste trop peu de temps. Rien n\'a été débité.' },
    en: { title: 'Speed up with the altar', half: 'Half the time', finish: 'Finish now', saves: '−{t}', ask_half: 'Remove half the time?', ask_finish: 'Finish now?', gain: '{t} saved', most: 'This is the highest price: it drops as time passes.', lack: 'Not enough coins',
      done: 'Sped up: {t} saved', rule: '{a} coins + {b} per minute saved', idle: 'Nothing to speed up: start a craft first.', go: 'Go to the workshop', off: 'The altar is paused.', not: 'The altar doesn\'t speed up this craft.', past: 'Latest speed-ups', need: 'First: {b}', rules: 'Rules',
      h1: 'Optional: without paying, your craft finishes normally. Ingredients, quantity and collection do not change.', h2: 'Each speed-up pays the base fee: finishing in one go costs less than in several steps. The price is the same for everyone.', h3: 'A sped-up craft does not count towards weekly quests.',
      e_altar_off: 'The altar is paused. Nothing was charged.', e_altar_required: 'Build the altar first.', e_altar_done: 'It is already finished. Nothing was charged.', e_altar_item: 'The altar doesn\'t speed up this craft. Nothing was charged.', e_altar_changed: 'The time or price has just changed. Nothing was charged: check the new price.', e_altar_short: 'Too little time is left. Nothing was charged.' },
    nl: { title: 'Versnellen met het altaar', half: 'Helft van de tijd', finish: 'Nu afronden', saves: '−{t}', ask_half: 'De helft van de tijd weghalen?', ask_finish: 'Nu afronden?', gain: '{t} gewonnen', most: 'Dit is de hoogste prijs: hij daalt als er tijd verstrijkt.', lack: 'Te weinig munten',
      done: 'Versneld: {t} gewonnen', rule: '{a} munten + {b} per gewonnen minuut', idle: 'Niets te versnellen: start eerst iets in de werkplaats.', go: 'Naar de werkplaats', off: 'Het altaar is gepauzeerd.', not: 'Het altaar versnelt dit niet.', past: 'Laatste versnellingen', need: 'Eerst: {b}', rules: 'Regels',
      h1: 'Vrijblijvend: zonder te betalen is alles gewoon op tijd klaar. Ingrediënten, aantal en ophalen veranderen niet.', h2: 'Elke versnelling betaalt het vaste bedrag: in één keer afronden kost minder dan in stappen. De prijs is voor iedereen gelijk.', h3: 'Wat je versnelt, telt niet mee voor de weekopdrachten.',
      e_altar_off: 'Het altaar is gepauzeerd. Er is niets aangerekend.', e_altar_required: 'Bouw eerst het altaar.', e_altar_done: 'Het is al klaar. Er is niets aangerekend.', e_altar_item: 'Het altaar versnelt dit niet. Er is niets aangerekend.', e_altar_changed: 'De tijd of prijs is net veranderd. Er is niets aangerekend: bekijk de nieuwe prijs.', e_altar_short: 'Er is te weinig tijd over. Er is niets aangerekend.' },
    es: { title: 'Acelerar con el altar', half: 'Mitad del tiempo', finish: 'Terminar ya', saves: '−{t}', ask_half: '¿Quitar la mitad del tiempo?', ask_finish: '¿Terminar ya?', gain: '{t} ganados', most: 'Es el precio más alto: baja si pasa el tiempo.', lack: 'Faltan monedas',
      done: 'Acelerado: {t} ganados', rule: '{a} monedas + {b} por minuto ganado', idle: 'Nada que acelerar: empieza antes una fabricación.', go: 'Ir al taller', off: 'El altar está en pausa.', not: 'El altar no acelera esta fabricación.', past: 'Últimas aceleraciones', need: 'Antes: {b}', rules: 'Reglas',
      h1: 'Opcional: sin pagar, tu fabricación termina con normalidad. Los ingredientes, la cantidad y la recogida no cambian.', h2: 'Cada aceleración paga la tarifa fija: terminar de una vez cuesta menos que en varias. El precio es igual para todos.', h3: 'Una fabricación acelerada no cuenta para las misiones de la semana.',
      e_altar_off: 'El altar está en pausa. No se ha cobrado nada.', e_altar_required: 'Construye primero el altar.', e_altar_done: 'Ya está terminado. No se ha cobrado nada.', e_altar_item: 'El altar no acelera esta fabricación. No se ha cobrado nada.', e_altar_changed: 'El tiempo o el precio acaba de cambiar. No se ha cobrado nada: mira el nuevo precio.', e_altar_short: 'Queda muy poco tiempo. No se ha cobrado nada.' },
    it: { title: 'Accelera con l\'altare', half: 'Metà del tempo', finish: 'Finisci ora', saves: '−{t}', ask_half: 'Togliere metà del tempo?', ask_finish: 'Finire ora?', gain: '{t} guadagnati', most: 'È il prezzo più alto: scende se passa del tempo.', lack: 'Monete insufficienti',
      done: 'Accelerato: {t} guadagnati', rule: '{a} monete + {b} per minuto guadagnato', idle: 'Niente da accelerare: avvia prima una creazione.', go: 'Vai al laboratorio', off: 'L\'altare è in pausa.', not: 'L\'altare non accelera questa creazione.', past: 'Ultime accelerazioni', need: 'Prima: {b}', rules: 'Regole',
      h1: 'Facoltativo: senza pagare, la creazione finisce normalmente. Ingredienti, quantità e ritiro non cambiano.', h2: 'Ogni accelerazione paga la quota fissa: finire in una volta costa meno che in più volte. Il prezzo è uguale per tutti.', h3: 'Una creazione accelerata non conta per le missioni della settimana.',
      e_altar_off: 'L\'altare è in pausa. Nulla è stato addebitato.', e_altar_required: 'Costruisci prima l\'altare.', e_altar_done: 'È già finito. Nulla è stato addebitato.', e_altar_item: 'L\'altare non accelera questa creazione. Nulla è stato addebitato.', e_altar_changed: 'Il tempo o il prezzo è appena cambiato. Nulla è stato addebitato: controlla il nuovo prezzo.', e_altar_short: 'Resta troppo poco tempo. Nulla è stato addebitato.' },
  };
  const tr = Q.translator(TXT);
  /** Texte d'un refus de l'autel ; '' = pas le nôtre. */
  const err = code => (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : '');
  return { MODES, HALF_MIN, quote, TXT, tr, err };
})();
if (typeof module !== 'undefined') module.exports = { DigAltar };
