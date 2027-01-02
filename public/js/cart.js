/**
 * cart.js — Scierie et carriole de récolte (#281), côté Diglings.
 * `DigCart.choice` : récolte normale ou longue, avant le choix du départ. `DigCart.panel` : la carriole d'un Digling (fiche → Équipement). `DigCart.line` : ce
 * qu'elle fait ou a fait. Affichage seul : durée, énergie, nombre de récoltes et stock viennent du serveur.
 * `DigCartTrial` : essai rapide (Paramètres → Bêta).
 */
const DigCart = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { kind: 'Type de récolte', normal: 'Récolte normale', long: 'Récolte longue', long_on: 'En récolte longue', with: 'avec carriole', times: '≈ {n} récoltes', slot: 'Carriole', none: 'Aucune', put: 'Atteler', off: 'Retirer', free: 'rangées : {n}', made: 'Fabriquer une carriole', busy: 'Toutes tes carrioles sont prises : retire-en une à un autre Digling.', away: 'Attends son retour pour changer de carriole.',
      role: 'Permet la récolte longue', is_on: '{n} récoltes à la suite', got: 'grâce aux récoltes en plus : {l}', zero: 'rien de plus cette fois', once: 'Graine et trouvailles rares : une seule chance, comme une récolte normale.', need: 'Il te faut une carriole. Elle se fabrique à la Scierie du village.', auto: 'Sans carriole attelée, il prend une carriole rangée.', left: 'Carrioles libres : {n}', no_cart: 'Aucune carriole libre', bags: 'Les bonus de sacoche et de niveau comptent à chaque récolte.', to_shop: '🪚 Aller à la Scierie',
      help: 'Règles', h1: 'La récolte longue enchaîne {n} récoltes ordinaires dans le même lieu : {t}, ⚡{c}, {x} fois l\'XP d\'une récolte.', h2: 'Une graine au plus, une seule chance de trouvaille rare et un seul retour compté pour la graine garantie.', h3: 'La carriole reste à toi : elle ne s\'use pas et change de Digling quand il est rentré. Une par Digling, en plus de ses deux sacoches.', h4: 'Lieux spéciaux et découvertes : pas de récolte longue.',
      saw_off: 'La Scierie est en pause.', saw_ready_c: 'Carriole prête !', saw_go: '🔨 Fabriquer', saw_cart: 'Réutilisable, pour les récoltes longues', saw_send: '🛒 Atteler et partir en récolte longue', saw_help: 'Les planches servent aux agrandissements du village et à d\'autres fabrications. Une fabrication par poste, un poste de plus à chaque niveau : tout est débité au lancement, puis attend que tu la récupères.', saw_build: '🔨 Construire la Scierie', saw_moved: 'Les planches se fabriquent maintenant à la Scierie.', saw_gift: '🎁 Offerte : tu avais déjà l\'Atelier d\'artisanat', paused: 'Cette fabrication est en pause.',
      e_sawmill_off: 'La Scierie est en pause. Rien n\'a été débité.', e_sawmill_required: 'Construis d\'abord ta Scierie.', e_sawmill_busy: 'La Scierie est déjà occupée. Rien n\'a été débité.', e_sawmill_empty: 'Déjà récupéré.', e_sawmill_wait: 'Ce n\'est pas encore prêt.', e_plank_moved: 'Les planches se fabriquent maintenant à la Scierie. Rien n\'a été débité.',
      e_cart_none: 'Aucune carriole libre pour lui.', e_cart_off: 'Les récoltes longues sont en pause.', e_cart_zone: 'Pas de récolte longue dans ce lieu.', e_gear_same: 'Il a déjà une carriole.', e_gear_unfit: 'Ce Digling ne peut pas tirer de carriole.', e_gear_away: 'Attends qu\'il soit de nouveau disponible.' },
    en: { kind: 'Type of gathering', normal: 'Normal gathering', long: 'Long gathering', long_on: 'On a long gathering trip', with: 'with a cart', times: '≈ {n} trips', slot: 'Cart', none: 'None', put: 'Hitch', off: 'Take off', free: 'in store: {n}', made: 'Craft a cart', busy: 'All your carts are in use: take one off another Digling.', away: 'Wait for its return to change carts.',
      role: 'Allows long gathering', is_on: '{n} gathering rounds in a row', got: 'from the extra rounds: {l}', zero: 'nothing extra this time', once: 'Seed and rare finds: one chance only, as in a normal trip.', need: 'You need a cart. Craft it at the village Sawmill.', auto: 'Without a hitched cart, it takes one from your store.', left: 'Free carts: {n}', no_cart: 'No free cart', bags: 'Satchel and level bonuses count in every round.', to_shop: '🪚 Go to the Sawmill',
      help: 'Rules', h1: 'Long gathering chains {n} ordinary rounds in the same place: {t}, ⚡{c}, {x} times the XP of one trip.', h2: 'One seed at most, a single chance of a rare find, and one return counted towards the guaranteed seed.', h3: 'The cart is yours to keep: it never wears out and can move to another Digling once back. One per Digling, on top of its two satchels.', h4: 'Special places and discovery trips: no long gathering.',
      saw_off: 'The Sawmill is paused.', saw_ready_c: 'Cart ready!', saw_go: '🔨 Craft', saw_cart: 'Reusable, for long gathering trips', saw_send: '🛒 Hitch it and go gathering', saw_help: 'Planks are used to expand your village and for other crafts. One craft per station, one more station at each level: everything is charged at the start, then waits for you to collect it.', saw_build: '🔨 Build the Sawmill', saw_moved: 'Planks are now made at the Sawmill.', saw_gift: '🎁 Free: you already had the Craft workshop', paused: 'This craft is paused.',
      e_sawmill_off: 'The Sawmill is paused. Nothing was charged.', e_sawmill_required: 'Build your Sawmill first.', e_sawmill_busy: 'The Sawmill is already busy. Nothing was charged.', e_sawmill_empty: 'Already collected.', e_sawmill_wait: 'It is not ready yet.', e_plank_moved: 'Planks are now made at the Sawmill. Nothing was charged.',
      e_cart_none: 'No free cart for this one.', e_cart_off: 'Long gathering is paused.', e_cart_zone: 'No long gathering in this place.', e_gear_same: 'It already has a cart.', e_gear_unfit: 'This Digling can\'t pull a cart.', e_gear_away: 'Wait until it is available again.' },
    nl: { kind: 'Soort tocht', normal: 'Gewone tocht', long: 'Lange tocht', long_on: 'Op lange tocht', with: 'met kar', times: '≈ {n} tochten', slot: 'Kar', none: 'Geen', put: 'Aanspannen', off: 'Afspannen', free: 'opgeborgen: {n}', made: 'Een kar maken', busy: 'Al je karren zijn in gebruik: haal er een bij een andere Digling weg.', away: 'Wacht tot hij terug is om van kar te wisselen.',
      role: 'Maakt lange tochten mogelijk', is_on: '{n} verzamelrondes na elkaar', got: 'dankzij de extra rondes: {l}', zero: 'deze keer niets extra', once: 'Zaadje en zeldzame vondsten: één kans, zoals bij een gewone tocht.', need: 'Je hebt een kar nodig. Je maakt ze in de Zagerij van je dorp.', auto: 'Zonder aangespannen kar neemt hij er een uit je voorraad.', left: 'Vrije karren: {n}', no_cart: 'Geen vrije kar', bags: 'De bonussen van tassen en niveau tellen in elke ronde.', to_shop: '🪚 Naar de Zagerij',
      help: 'Regels', h1: 'Een lange tocht doet {n} gewone rondes na elkaar op dezelfde plek: {t}, ⚡{c}, {x} keer de XP van één tocht.', h2: 'Hoogstens één zaadje, één kans op een zeldzame vondst en één terugkeer voor het gegarandeerde zaadje.', h3: 'De kar blijft van jou: ze slijt niet en kan naar een andere Digling zodra hij terug is. Eén per Digling, naast zijn twee tassen.', h4: 'Speciale plekken en ontdekkingstochten: geen lange tocht.',
      saw_off: 'De Zagerij is gepauzeerd.', saw_ready_c: 'Kar klaar!', saw_go: '🔨 Maken', saw_cart: 'Herbruikbaar, voor lange tochten', saw_send: '🛒 Aanspannen en vertrekken', saw_help: 'Planken dienen om je dorp uit te breiden en om andere dingen te maken. Eén ding per werkplek, één werkplek meer per niveau: alles wordt bij de start aangerekend en wacht daarna tot je het ophaalt.', saw_build: '🔨 De Zagerij bouwen', saw_moved: 'Planken maak je nu in de Zagerij.', saw_gift: '🎁 Gratis: je had de Ambachtswerkplaats al', paused: 'Dit is gepauzeerd.',
      e_sawmill_off: 'De Zagerij is gepauzeerd. Er is niets aangerekend.', e_sawmill_required: 'Bouw eerst je Zagerij.', e_sawmill_busy: 'De Zagerij is al bezig. Er is niets aangerekend.', e_sawmill_empty: 'Al opgehaald.', e_sawmill_wait: 'Het is nog niet klaar.', e_plank_moved: 'Planken maak je nu in de Zagerij. Er is niets aangerekend.',
      e_cart_none: 'Geen vrije kar voor hem.', e_cart_off: 'Lange tochten zijn gepauzeerd.', e_cart_zone: 'Geen lange tocht op deze plek.', e_gear_same: 'Hij heeft al een kar.', e_gear_unfit: 'Deze Digling kan geen kar trekken.', e_gear_away: 'Wacht tot hij weer beschikbaar is.' },
    es: { kind: 'Tipo de recolección', normal: 'Recolección normal', long: 'Recolección larga', long_on: 'En recolección larga', with: 'con carreta', times: '≈ {n} salidas', slot: 'Carreta', none: 'Ninguna', put: 'Enganchar', off: 'Quitar', free: 'guardadas: {n}', made: 'Fabricar una carreta', busy: 'Todas tus carretas están en uso: quítasela a otro Digling.', away: 'Espera a que vuelva para cambiar de carreta.',
      role: 'Permite la recolección larga', is_on: '{n} recolecciones seguidas', got: 'gracias a las recolecciones de más: {l}', zero: 'nada más esta vez', once: 'Semilla y hallazgos raros: una sola oportunidad, como en una salida normal.', need: 'Necesitas una carreta. Se fabrica en el Aserradero de la aldea.', auto: 'Sin carreta enganchada, toma una de las guardadas.', left: 'Carretas libres: {n}', no_cart: 'Ninguna carreta libre', bags: 'Los bonus de zurrón y de nivel cuentan en cada recolección.', to_shop: '🪚 Ir al Aserradero',
      help: 'Reglas', h1: 'La recolección larga encadena {n} recolecciones normales en el mismo lugar: {t}, ⚡{c}, {x} veces la XP de una salida.', h2: 'Una semilla como máximo, una sola oportunidad de hallazgo raro y un solo regreso contado para la semilla garantizada.', h3: 'La carreta es tuya: no se gasta y puede pasar a otro Digling cuando vuelve. Una por Digling, además de sus dos zurrones.', h4: 'Lugares especiales y descubrimientos: sin recolección larga.',
      saw_off: 'El Aserradero está en pausa.', saw_ready_c: '¡Carreta lista!', saw_go: '🔨 Fabricar', saw_cart: 'Reutilizable, para recolecciones largas', saw_send: '🛒 Engancharla y salir', saw_help: 'Los tablones sirven para ampliar tu aldea y para otras fabricaciones. Una fabricación por puesto, un puesto más en cada nivel: todo se cobra al empezar y luego espera a que lo recojas.', saw_build: '🔨 Construir el Aserradero', saw_moved: 'Los tablones se fabrican ahora en el Aserradero.', saw_gift: '🎁 Gratis: ya tenías el Taller de artesanía', paused: 'Esta fabricación está en pausa.',
      e_sawmill_off: 'El Aserradero está en pausa. No se ha cobrado nada.', e_sawmill_required: 'Construye primero tu Aserradero.', e_sawmill_busy: 'El Aserradero ya está ocupado. No se ha cobrado nada.', e_sawmill_empty: 'Ya está recogido.', e_sawmill_wait: 'Todavía no está listo.', e_plank_moved: 'Los tablones se fabrican ahora en el Aserradero. No se ha cobrado nada.',
      e_cart_none: 'Ninguna carreta libre para él.', e_cart_off: 'Las recolecciones largas están en pausa.', e_cart_zone: 'No hay recolección larga en este lugar.', e_gear_same: 'Ya tiene una carreta.', e_gear_unfit: 'Este Digling no puede tirar de una carreta.', e_gear_away: 'Espera a que vuelva a estar disponible.' },
    it: { kind: 'Tipo di raccolta', normal: 'Raccolta normale', long: 'Raccolta lunga', long_on: 'In raccolta lunga', with: 'con carretto', times: '≈ {n} uscite', slot: 'Carretto', none: 'Nessuno', put: 'Attacca', off: 'Togli', free: 'riposti: {n}', made: 'Crea un carretto', busy: 'Tutti i tuoi carretti sono in uso: toglilo a un altro Digling.', away: 'Aspetta il suo ritorno per cambiare carretto.',
      role: 'Permette la raccolta lunga', is_on: '{n} raccolte di fila', got: 'grazie alle raccolte in più: {l}', zero: 'niente in più questa volta', once: 'Seme e ritrovamenti rari: una sola possibilità, come in un\'uscita normale.', need: 'Ti serve un carretto. Si crea nella Segheria del villaggio.', auto: 'Senza carretto attaccato, ne prende uno riposto.', left: 'Carretti liberi: {n}', no_cart: 'Nessun carretto libero', bags: 'I bonus di borse e livello contano a ogni raccolta.', to_shop: '🪚 Vai alla Segheria',
      help: 'Regole', h1: 'La raccolta lunga mette in fila {n} raccolte normali nello stesso luogo: {t}, ⚡{c}, {x} volte gli XP di un\'uscita.', h2: 'Al massimo un seme, una sola possibilità di ritrovamento raro e un solo ritorno contato per il seme garantito.', h3: 'Il carretto resta tuo: non si consuma e può passare a un altro Digling quando torna. Uno per Digling, oltre alle due borse.', h4: 'Luoghi speciali e scoperte: niente raccolta lunga.',
      saw_off: 'La Segheria è in pausa.', saw_ready_c: 'Carretto pronto!', saw_go: '🔨 Crea', saw_cart: 'Riutilizzabile, per le raccolte lunghe', saw_send: '🛒 Attaccalo e parti', saw_help: 'Le assi servono ad ampliare il villaggio e per altre creazioni. Una creazione per postazione, una postazione in più a ogni livello: tutto è addebitato all\'inizio, poi aspetta che tu lo ritiri.', saw_build: '🔨 Costruisci la Segheria', saw_moved: 'Le assi si creano ora nella Segheria.', saw_gift: '🎁 Gratis: avevi già il Laboratorio artigianale', paused: 'Questa creazione è in pausa.',
      e_sawmill_off: 'La Segheria è in pausa. Nulla è stato addebitato.', e_sawmill_required: 'Costruisci prima la Segheria.', e_sawmill_busy: 'La Segheria è già occupata. Nulla è stato addebitato.', e_sawmill_empty: 'Già ritirato.', e_sawmill_wait: 'Non è ancora pronto.', e_plank_moved: 'Le assi si creano ora nella Segheria. Nulla è stato addebitato.',
      e_cart_none: 'Nessun carretto libero per lui.', e_cart_off: 'Le raccolte lunghe sono in pausa.', e_cart_zone: 'Niente raccolta lunga in questo luogo.', e_gear_same: 'Ha già un carretto.', e_gear_unfit: 'Questo Digling non può tirare un carretto.', e_gear_away: 'Aspetta che sia di nuovo disponibile.' },
  };
  const tr = Q.translator(TXT), { el } = Q, B = () => (typeof DigBags !== 'undefined' ? DigBags : require('./bags').DigBags);
  const num = n => { let l = 'fr'; try { l = I18n.getCurrent(); } catch (_) { /* français */ } return Number(n || 0).toLocaleString(l); };
  const time = ms => DigStats.exact(ms);
  /** Texte d'un refus lié à la Scierie ou à la carriole ; '' = pas le nôtre. */
  const err = (code, gear = false) => (TXT.fr[`e_${code}`] && (gear || !/^gear_/.test(code)) ? tr(`e_${code}`) : '');
  const free = view => (view ? view.items.reduce((n, i) => n + i.free, 0) : 0), owned = view => (view ? view.items.reduce((n, i) => n + i.owned, 0) : 0);
  const cartOf = (view, id) => (view && (view.items.find(i => i.id === id) || view.items[0])) || null;

  /** Deux boutons, un choix : { long, normal: { ms, cost }, extra: { ms, cost, rounds }, view, set } ; `ms` peut être un texte (plusieurs durées). */
  function choice(o) {
    const g = el('div', 'ct-kind'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', tr('kind'));
    for (const [k, r, on] of [['normal', o.normal, !o.long], ['long', o.extra, !!o.long]]) {
      const b = Q.btn(`ct-opt${on ? ' is-on' : ''}`, null, () => { if (!on) o.set(k === 'long'); }, `kind-${k}`), t = el('span', 'ct-txt'); b.setAttribute('aria-pressed', String(on));
      if (k === 'long') b.appendChild(B().pic(cartOf(o.view), 'ct-pic')); else { const i = el('span', 'ct-pic', '🧺'); i.setAttribute('aria-hidden', 'true'); b.appendChild(i); }
      t.append(el('b', null, tr(k)), el('span', null, `${typeof r.ms === 'number' ? time(r.ms) : r.ms} · ⚡${num(r.cost)}`)); if (k === 'long') t.appendChild(el('small', null, tr('times', { n: num(r.rounds) })));
      b.appendChild(t); g.appendChild(b);
    }
    return g;
  }
  /** Lignes d'un butin possible pour une récolte longue : communs × récoltes, graines et raretés inchangées (même règle que le tirage du serveur). */
  function grow(lines, rounds) {
    return lines.map(x => {
      if (x.g === 'seed' || x.rarity === 'rare') return x;
      const p = v => 100 * (1 - (1 - Math.min(100, v) / 100) ** rounds);
      return { ...x, min: x.lo >= 100 ? x.min * rounds : x.min, max: x.max * rounds, lo: p(x.lo), hi: p(x.hi) };
    });
  }
  /** « Carriole : 4 récoltes à la suite » en route ; au retour, ce que les récoltes de plus ont rapporté. */
  function line(cart, view, nameOf, done = false) {
    if (!cart) return [];
    const p = el('p', 'cr-line crx-gear crx-cart'), it = cartOf(view, cart.item), got = Object.entries(cart.bonus || {}).filter(([, q]) => q > 0).map(([k, q]) => `+${num(q)}\u00a0${nameOf(k).toLowerCase()}`).join(' · ');
    if (it) p.appendChild(B().pic(it, 'bg-mini'));
    p.appendChild(el('span', null, `${tr('slot')} : ${!done ? tr('is_on', { n: num(cart.rounds) }) : got ? tr('got', { l: got }) : tr('zero')}`)); return [p];
  }
  const rules = r => { const h = el('details', 'bg-help'); h.append(el('summary', null, `ⓘ ${tr('help')}`), el('p', null, tr('h1', { n: num(r.rounds), t: time(r.ms), c: num(r.cost), x: num(r.xpTimes) })), ...['h2', 'bags', 'h3', 'h4'].map(k => el('p', null, tr(k)))); return h; };
  /** @param {{ view: object, item: string|null, long: object|null, away?: boolean, busy?: boolean, act: (item: string|null) => void, make?: () => void }} o */
  function panel(o) {
    const box = el('div', 'bg-panel ct-panel'), on = o.item && cartOf(o.view, o.item), it = on || cartOf(o.view), row = el('div', `bg-slot${on ? '' : ' is-empty'}`), n = free(o.view); row.dataset.slot = 'cart';
    row.append(B().pic(it), B().two(on ? B().loc(on.names) : tr('slot'), on ? tr('role') : tr('none')));
    const btn = (label, fn, k, cls = 'btn-outline') => { const b = Q.btn(`btn ${cls} cr-gear-btn`, label, fn, k); b.disabled = !!o.busy; return b; };
    if (!o.away && (on || n)) { const a = el('span', 'bg-acts'); a.appendChild(on ? btn(tr('off'), () => o.act(null), 'cart-off') : btn(tr('put'), () => o.act(it.id), 'cart-put', 'btn-primary')); if (!on) a.lastChild.disabled = !!o.busy || !o.view.open; a.lastChild.setAttribute('aria-label', `${a.textContent} — ${tr('slot')}`); row.appendChild(a); }
    box.appendChild(row);
    if (o.away) box.appendChild(el('p', 'cr-line muted', tr('away'))); else if (!on && !n && owned(o.view)) box.appendChild(el('p', 'cr-line muted', tr('busy')));
    if (o.make && o.view.open && !on && !n) box.appendChild(btn(tr('made'), o.make, 'cart-make'));
    if (it) box.appendChild(rules({ rounds: it.long.rounds, ms: o.long ? o.long.durationMs : it.long.durationMinutes * 60_000, cost: it.long.staminaCost, xpTimes: it.long.xpTimes }));
    return box;
  }
  return { tr, err, free, owned, cartOf, choice, grow, line, panel, rules, _txt: TXT };
})();

/** Essai rapide (#281) : fabriquer une carriole, envoyer un Digling prêté en récolte normale puis longue, comparer. */
const DigCartTrial = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { title: 'Carriole : essai rapide', s_make: '1. Fabriquer la carriole', make: 'Fabriquer', making: 'Fabrication : {t}', take: 'Récupérer la carriole', s_go: '2. Choisir le départ', go: 'Partir · {p}', away: 'Retour dans {t}', loot: 'Voir le butin', real: 'En vrai : {t} · ⚡{c}', cart: 'dont {n} grâce aux récoltes en plus', compare: 'Essaie les deux pour comparer.' },
    en: { title: 'Cart: quick trial', s_make: '1. Craft the cart', make: 'Craft', making: 'Crafting: {t}', take: 'Collect the cart', s_go: '2. Choose the trip', go: 'Go · {p}', away: 'Back in {t}', loot: 'See the loot', real: 'For real: {t} · ⚡{c}', cart: '{n} of it from the extra rounds', compare: 'Try both to compare.' },
    nl: { title: 'Kar: snelle proef', s_make: '1. De kar maken', make: 'Maken', making: 'Aan het maken: {t}', take: 'Kar ophalen', s_go: '2. De tocht kiezen', go: 'Vertrek · {p}', away: 'Terug over {t}', loot: 'Buit bekijken', real: 'In het echt: {t} · ⚡{c}', cart: 'waarvan {n} dankzij de extra rondes', compare: 'Probeer beide om te vergelijken.' },
    es: { title: 'Carreta: prueba rápida', s_make: '1. Fabricar la carreta', make: 'Fabricar', making: 'Fabricando: {t}', take: 'Recoger la carreta', s_go: '2. Elegir la salida', go: 'Salir · {p}', away: 'Vuelve en {t}', loot: 'Ver el botín', real: 'De verdad: {t} · ⚡{c}', cart: '{n} gracias a las recolecciones de más', compare: 'Prueba las dos para comparar.' },
    it: { title: 'Carretto: prova rapida', s_make: '1. Crea il carretto', make: 'Crea', making: 'In lavorazione: {t}', take: 'Ritira il carretto', s_go: '2. Scegli l\'uscita', go: 'Parti · {p}', away: 'Torna tra {t}', loot: 'Vedi il bottino', real: 'Per davvero: {t} · ⚡{c}', cart: 'di cui {n} grazie alle raccolte in più', compare: 'Prova entrambe per confrontare.' },
  };
  const tr = Q.translator(TXT);
  let place = null, long = true;
  function draw(ui) {
    const { el, btn } = ui, d = ui.data, card = k => { const c = el('section', 'fyd-card'); if (k) c.appendChild(el('b', null, tr(k))); ui.body.appendChild(c); return c; }, at = id => d.places.find(p => p.id === id) || d.places[0], view = { items: [d.cart] };
    const real = m => tr('real', { t: DigStats.exact(m.ms), c: ui.num(m.cost) }), mode = l => d.modes[l ? 'long' : 'normal'];
    if (d.step === 'start' || d.step === 'craft') {
      const c = card('s_make'), head = el('div', 'bg-slot'); head.append(DigBags.pic(d.cart), DigBags.two(ui.pick(d.cart.names), DigCart.tr('role'))); c.appendChild(head);
      if (d.job && ui.left() > 0) { c.appendChild(ui.progress(t => tr('making', { t }))); return; }
      if (!d.job) { const v = d.steps.start; c.append(ui.cost(v.recipe), el('p', 'fyd-note', `⏱ ${ui.tr('times', { real: ui.dur(v.durationSec * 1000), here: ui.dur(v.trialMs) })}`)); }
      c.appendChild(btn('btn btn-primary wc-go', tr(d.job ? 'take' : 'make'), () => ui.act(d.job ? 'collect' : 'craft'), 'main')); return;
    }
    if (d.step === 'trip') {
      const c = card(); c.append(el('b', null, `${d.away.long ? '🛒' : '🧺'} ${DigCart.tr(d.away.long ? 'long' : 'normal')} · ${ui.pick(at(d.away.place).names)}`), el('p', 'fyd-note', real(mode(d.away.long))));
      c.appendChild(ui.left() > 0 ? ui.progress(t => tr('away', { t })) : btn('btn btn-primary wc-go', tr('loot'), () => ui.act('claim'), 'main')); return;
    }
    for (const t of d.trips) {
      const c = card(), h = el('b', 'fyd-done', `${t.long ? '🛒' : '🧺'} ${DigCart.tr(t.long ? 'long' : 'normal')} · ${ui.pick(at(t.place).names)}`), ul = el('ul', 'fyd-cost fyd-loot'), more = Object.values(t.extra || {}).reduce((a, q) => a + q, 0); if (t === d.trips[0]) h.setAttribute('role', 'status');
      for (const [k, q] of Object.entries(t.loot)) { const li = el('li'); li.append(ui.icon(k), el('span', null, ui.name(k)), el('b', null, `+${ui.num(q)}`)); ul.appendChild(li); }
      c.append(h, ul); if (more) c.appendChild(el('p', 'fyd-note', `🛒 ${tr('cart', { n: ui.num(more) })}`));
    }
    const c = card('s_go'), row = el('div', 'fyd-choice'), spot = at(place);
    c.appendChild(DigCart.choice({ long, view, normal: d.modes.normal, extra: d.modes.long, set: v => { long = v; ui.redraw(); } }));
    for (const p of d.places) { const on = p === spot, b = btn(`fyd-opt${on ? ' is-on' : ''}`, null, () => { place = p.id; ui.redraw(); }, `place-${p.id}`), im = el('img', 'is-wide'); im.src = p.image; im.alt = ''; b.append(im, el('span', null, ui.pick(p.names))); b.setAttribute('aria-pressed', String(on)); row.appendChild(b); }
    c.append(row, btn('btn btn-primary wc-go', tr('go', { p: ui.pick(spot.names) }), () => ui.act('depart', { place: spot.id, long }), 'main'), el('p', 'fyd-note', tr('compare')));
    if (d.trips.length) c.appendChild(btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'reset'));
  }
  const win = Q.create({ id: 'cart-trial-modal', api: '/api/quick-trial/cart', title: () => tr('title'), draw });
  return { open: win.open, close: win.close, isOpen: win.isOpen, tr, _txt: TXT };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { DigCart, DigCartTrial };
