/**
 * grimoire.js — Collection → Grimoire (#292) : page déchirée en cinq morceaux, assemblage, incantation. L'état vient du serveur (GET /api/grimoire), seul juge
 * des morceaux et de l'œuf ; ici, dessin et gestes. Les cinq morceaux sont cinq images au cadre entier de la page, simplement superposées.
 * La même scène sert à l'essai rapide (grimoire_trial), sans rien de réel.
 */
const DigGrimoire = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const { el, btn } = Q, IMG = '/assets/grimoire/';
  const TXT = {
    fr: { trial: 'Grimoire des voiles', piece_n: 'Morceau {n}', count: '{n} / {max} morceaux', secret: '???',
      s_mine: 'Dans la mine', s_challenge: 'Dans les Épreuves', s_trip: 'Au retour d\'une Récolte', s_discovery: 'Au retour d\'une Découverte', s_harvest: 'Dans tes cultures',
      h_mine: 'Mine à la main, à {d} m ou plus bas.', h_challenge: 'Réussis un nouveau niveau, ou une vague de Survie.', h_trip: 'Récupère le butin d\'un {DIGLING}.', h_discovery: 'Récupère la trouvaille d\'un {DIGLING}.', h_harvest: 'Récolte une culture ou un fruit.',
      intro: 'Un vieux grimoire a perdu une page. Un premier morceau t\'attend.', more: 'Les autres indices apparaîtront avec ton premier morceau.', sure: 'Trouvé au plus tard à {max}', not_ready: 'Pas encore ouvert pour toi : miner suffit aussi.',
      alt: 'Tu peux aussi tout trouver en minant : morceau suivant dans {n} blocs au plus.', tomorrow: 'C\'est tout pour aujourd\'hui. La suite se cherche demain.', found: 'Trouvé le {d}', found_at: 'Trouvé le {d}, à {m} m', kept: 'Morceau conservé',
      rules: 'Comment ça marche ?', r1: 'Chaque activité cache un seul morceau. Chaque essai a une chance, et le morceau est garanti au bout du compte.', r2: 'Au plus {n} morceaux par jour. Les essais continuent de compter.', r3: 'Rien à acheter, rien à perdre : morceaux et page sont gardés pour toujours, même en nouvelle saison.',
      r_line: '{s} : {p} % à chaque fois, garanti à {max}',
      complete: 'Tous les morceaux sont là !', place: 'Touche les morceaux pour les remettre en place.', assemble: 'Tout assembler', placed: 'Placer le morceau {n}',
      ready: 'La page est entière. Une incantation y apparaît.', speak: 'Prononcer l\'incantation', trace: 'Relie les cinq signes, dans l\'ordre de la lumière.', trace_how: 'Glisse le doigt ou touche-les un par un.', sign: 'Signe {n} sur {max}', free: 'Gratuit. La page est conservée.',
      casting: 'Le voile se lève…', done: 'Incantation accomplie', done_at: 'Le voile s\'est levé le {d}.', keep: 'La page reste dans ton Grimoire.', appears: 'Un œuf est apparu !',
      trial_end: 'Dans ta partie, un œuf mystérieux apparaît ici.', trial_real: 'Pour de vrai : Collection → Grimoire.',
      d_kick: 'Une découverte étrange', d_first: 'Un morceau de page très ancien', d_next: 'Un autre morceau de la page', d_last: 'Le dernier morceau !', d_story1: 'L\'encre brille encore un peu. Cette page vient d\'un vieux grimoire, et il en manque des morceaux.', d_story: 'Il s\'ajuste parfaitement aux autres. L\'encre brille un peu plus.', d_story5: 'La page est complète. Assemble-la pour lire ce qu\'elle cache.',
      d_note: '{n} / {max} morceaux. Conservé pour toujours.', d_ok: 'Continuer', d_go: '📖 Ouvrir le Grimoire', log: 'Morceau de page trouvé : {n} / {max}', closed: 'Le voile ne s\'ouvre pas pour le moment. Rien n\'est perdu : réessaie plus tard.', net: 'Pas de réseau : réessaie.', loading: 'Chargement…', retry: 'Réessayer', page_alt: 'Page du grimoire, {n} morceaux sur {max}' },
    en: { trial: 'Grimoire of Veils', piece_n: 'Piece {n}', count: '{n} / {max} pieces', secret: '???',
      s_mine: 'In the mine', s_challenge: 'In the Challenges', s_trip: 'Back from a Gathering', s_discovery: 'Back from a Discovery', s_harvest: 'In your crops',
      h_mine: 'Mine by hand, at {d} m or deeper.', h_challenge: 'Beat a new level, or one Survival wave.', h_trip: 'Collect the loot of a {DIGLING}.', h_discovery: 'Collect what a {DIGLING} discovered.', h_harvest: 'Harvest a crop or a fruit.',
      intro: 'An old grimoire has lost a page. A first piece is waiting for you.', more: 'The other hints will appear with your first piece.', sure: 'Found at {max} at the latest', not_ready: 'Not open to you yet: mining works too.',
      alt: 'You can also find everything by mining: next piece within {n} blocks.', tomorrow: 'That\'s all for today. The search goes on tomorrow.', found: 'Found on {d}', found_at: 'Found on {d}, at {m} m', kept: 'Piece kept',
      rules: 'How does it work?', r1: 'Each activity hides one single piece. Every try has a chance, and the piece is guaranteed in the end.', r2: 'Up to {n} pieces a day. Your tries still count.', r3: 'Nothing to buy, nothing to lose: pieces and page are kept forever, even in a new season.',
      r_line: '{s}: {p}% each time, guaranteed at {max}',
      complete: 'All the pieces are here!', place: 'Tap the pieces to put them back in place.', assemble: 'Assemble them all', placed: 'Place piece {n}',
      ready: 'The page is whole. An incantation appears on it.', speak: 'Speak the incantation', trace: 'Connect the five signs, following the light.', trace_how: 'Slide your finger or tap them one by one.', sign: 'Sign {n} of {max}', free: 'Free. You keep the page.',
      casting: 'The veil is lifting…', done: 'Incantation complete', done_at: 'The veil lifted on {d}.', keep: 'The page stays in your Grimoire.', appears: 'An egg has appeared!',
      trial_end: 'In your game, a mysterious egg appears here.', trial_real: 'For real: Collection → Grimoire.',
      d_kick: 'A strange discovery', d_first: 'A piece of a very old page', d_next: 'Another piece of the page', d_last: 'The last piece!', d_story1: 'The ink still glows a little. This page comes from an old grimoire, and some pieces are missing.', d_story: 'It fits the others perfectly. The ink glows a little brighter.', d_story5: 'The page is complete. Assemble it to read what it hides.',
      d_note: '{n} / {max} pieces. Kept forever.', d_ok: 'Continue', d_go: '📖 Open the Grimoire', log: 'Page piece found: {n} / {max}', closed: 'The veil will not open right now. Nothing is lost: try again later.', net: 'No connection: try again.', loading: 'Loading…', retry: 'Try again', page_alt: 'Grimoire page, {n} of {max} pieces' },
    nl: { trial: 'Grimoire van de Sluiers', piece_n: 'Stuk {n}', count: '{n} / {max} stukken', secret: '???',
      s_mine: 'In de mijn', s_challenge: 'In de Uitdagingen', s_trip: 'Terug van een Oogst', s_discovery: 'Terug van een Ontdekking', s_harvest: 'In je gewassen',
      h_mine: 'Graaf met de hand, op {d} m of dieper.', h_challenge: 'Haal een nieuw niveau, of één golf in Overleven.', h_trip: 'Haal de buit van een {DIGLING} op.', h_discovery: 'Haal de vondst van een {DIGLING} op.', h_harvest: 'Oogst een gewas of een vrucht.',
      intro: 'Een oud grimoire mist een bladzijde. Er wacht een eerste stuk op je.', more: 'De andere hints verschijnen bij je eerste stuk.', sure: 'Gevonden bij uiterlijk {max}', not_ready: 'Nog niet open voor jou: graven werkt ook.',
      alt: 'Je kunt ook alles vinden door te graven: volgend stuk binnen {n} blokken.', tomorrow: 'Dat is alles voor vandaag. Morgen zoek je verder.', found: 'Gevonden op {d}', found_at: 'Gevonden op {d}, op {m} m', kept: 'Stuk bewaard',
      rules: 'Hoe werkt het?', r1: 'Elke activiteit verbergt één stuk. Elke poging heeft een kans, en uiteindelijk is het stuk gegarandeerd.', r2: 'Hooguit {n} stukken per dag. Je pogingen blijven tellen.', r3: 'Niets te kopen, niets te verliezen: stukken en bladzijde blijven voor altijd van jou, ook in een nieuw seizoen.',
      r_line: '{s}: {p}% per keer, gegarandeerd bij {max}',
      complete: 'Alle stukken zijn er!', place: 'Tik op de stukken om ze terug te leggen.', assemble: 'Alles samenvoegen', placed: 'Stuk {n} neerleggen',
      ready: 'De bladzijde is heel. Er verschijnt een spreuk.', speak: 'De spreuk uitspreken', trace: 'Verbind de vijf tekens, volg het licht.', trace_how: 'Veeg met je vinger of tik ze één voor één aan.', sign: 'Teken {n} van {max}', free: 'Gratis. Je houdt de bladzijde.',
      casting: 'De sluier gaat open…', done: 'Spreuk voltooid', done_at: 'De sluier ging open op {d}.', keep: 'De bladzijde blijft in je Grimoire.', appears: 'Er is een ei verschenen!',
      trial_end: 'In je spel verschijnt hier een mysterieus ei.', trial_real: 'In het echt: Collectie → Grimoire.',
      d_kick: 'Een vreemde ontdekking', d_first: 'Een stuk van een heel oude bladzijde', d_next: 'Nog een stuk van de bladzijde', d_last: 'Het laatste stuk!', d_story1: 'De inkt gloeit nog een beetje. Deze bladzijde komt uit een oud grimoire, en er ontbreken stukken.', d_story: 'Het past precies bij de andere. De inkt gloeit iets sterker.', d_story5: 'De bladzijde is compleet. Voeg haar samen om te lezen wat ze verbergt.',
      d_note: '{n} / {max} stukken. Voor altijd bewaard.', d_ok: 'Verder', d_go: '📖 Grimoire openen', log: 'Stuk bladzijde gevonden: {n} / {max}', closed: 'De sluier gaat nu niet open. Er is niets verloren: probeer het later opnieuw.', net: 'Geen verbinding: probeer opnieuw.', loading: 'Laden…', retry: 'Opnieuw proberen', page_alt: 'Bladzijde van het grimoire, {n} van {max} stukken' },
    es: { trial: 'Grimorio de los Velos', piece_n: 'Trozo {n}', count: '{n} / {max} trozos', secret: '???',
      s_mine: 'En la mina', s_challenge: 'En los Desafíos', s_trip: 'Al volver de una Recolección', s_discovery: 'Al volver de un Descubrimiento', s_harvest: 'En tus cultivos',
      h_mine: 'Mina a mano, a {d} m o más abajo.', h_challenge: 'Supera un nivel nuevo, o una oleada de Supervivencia.', h_trip: 'Recoge el botín de un {DIGLING}.', h_discovery: 'Recoge el hallazgo de un {DIGLING}.', h_harvest: 'Cosecha un cultivo o una fruta.',
      intro: 'Un viejo grimorio ha perdido una página. Un primer trozo te espera.', more: 'Las demás pistas aparecerán con tu primer trozo.', sure: 'Aparece como tarde a los {max}', not_ready: 'Aún no está abierto para ti: minar también sirve.',
      alt: 'También puedes encontrarlo todo minando: siguiente trozo en {n} bloques como mucho.', tomorrow: 'Es todo por hoy. La búsqueda sigue mañana.', found: 'Encontrado el {d}', found_at: 'Encontrado el {d}, a {m} m', kept: 'Trozo guardado',
      rules: '¿Cómo funciona?', r1: 'Cada actividad esconde un solo trozo. Cada intento tiene una probabilidad y, al final, el trozo está garantizado.', r2: 'Como mucho {n} trozos al día. Tus intentos siguen contando.', r3: 'Nada que comprar, nada que perder: los trozos y la página se guardan para siempre, también en una nueva temporada.',
      r_line: '{s}: {p} % cada vez, garantizado a los {max}',
      complete: '¡Están todos los trozos!', place: 'Toca los trozos para ponerlos en su sitio.', assemble: 'Unirlo todo', placed: 'Colocar el trozo {n}',
      ready: 'La página está entera. Aparece un conjuro.', speak: 'Pronunciar el conjuro', trace: 'Une los cinco signos siguiendo la luz.', trace_how: 'Desliza el dedo o tócalos uno a uno.', sign: 'Signo {n} de {max}', free: 'Gratis. Conservas la página.',
      casting: 'El velo se levanta…', done: 'Conjuro cumplido', done_at: 'El velo se levantó el {d}.', keep: 'La página se queda en tu Grimorio.', appears: '¡Ha aparecido un huevo!',
      trial_end: 'En tu partida, aquí aparece un huevo misterioso.', trial_real: 'De verdad: Colección → Grimorio.',
      d_kick: 'Un hallazgo extraño', d_first: 'Un trozo de una página muy antigua', d_next: 'Otro trozo de la página', d_last: '¡El último trozo!', d_story1: 'La tinta aún brilla un poco. Esta página viene de un viejo grimorio y le faltan trozos.', d_story: 'Encaja a la perfección con los demás. La tinta brilla un poco más.', d_story5: 'La página está completa. Únela para leer lo que esconde.',
      d_note: '{n} / {max} trozos. Guardado para siempre.', d_ok: 'Continuar', d_go: '📖 Abrir el Grimorio', log: 'Trozo de página encontrado: {n} / {max}', closed: 'El velo no se abre por ahora. No se ha perdido nada: inténtalo más tarde.', net: 'Sin conexión: inténtalo de nuevo.', loading: 'Cargando…', retry: 'Reintentar', page_alt: 'Página del grimorio, {n} de {max} trozos' },
    it: { trial: 'Grimorio dei Veli', piece_n: 'Pezzo {n}', count: '{n} / {max} pezzi', secret: '???',
      s_mine: 'Nella miniera', s_challenge: 'Nelle Sfide', s_trip: 'Al ritorno da una Raccolta', s_discovery: 'Al ritorno da una Scoperta', s_harvest: 'Nelle tue colture',
      h_mine: 'Scava a mano, a {d} m o più in basso.', h_challenge: 'Supera un nuovo livello, o un\'ondata di Sopravvivenza.', h_trip: 'Ritira il bottino di un {DIGLING}.', h_discovery: 'Ritira la scoperta di un {DIGLING}.', h_harvest: 'Raccogli una coltura o un frutto.',
      intro: 'Un vecchio grimorio ha perso una pagina. Un primo pezzo ti aspetta.', more: 'Gli altri indizi appariranno con il tuo primo pezzo.', sure: 'Trovato al più tardi a {max}', not_ready: 'Non ancora aperto per te: basta anche scavare.',
      alt: 'Puoi anche trovare tutto scavando: prossimo pezzo entro {n} blocchi.', tomorrow: 'Per oggi è tutto. La ricerca continua domani.', found: 'Trovato il {d}', found_at: 'Trovato il {d}, a {m} m', kept: 'Pezzo conservato',
      rules: 'Come funziona?', r1: 'Ogni attività nasconde un solo pezzo. Ogni tentativo ha una probabilità e, alla fine, il pezzo è garantito.', r2: 'Al massimo {n} pezzi al giorno. I tentativi continuano a contare.', r3: 'Niente da comprare, niente da perdere: pezzi e pagina restano per sempre, anche in una nuova stagione.',
      r_line: '{s}: {p}% ogni volta, garantito a {max}',
      complete: 'Ci sono tutti i pezzi!', place: 'Tocca i pezzi per rimetterli a posto.', assemble: 'Ricomponi tutto', placed: 'Posiziona il pezzo {n}',
      ready: 'La pagina è intera. Appare un incantesimo.', speak: 'Pronuncia l\'incantesimo', trace: 'Collega i cinque segni seguendo la luce.', trace_how: 'Scorri il dito o toccali uno a uno.', sign: 'Segno {n} di {max}', free: 'Gratis. La pagina resta tua.',
      casting: 'Il velo si alza…', done: 'Incantesimo compiuto', done_at: 'Il velo si è alzato il {d}.', keep: 'La pagina resta nel tuo Grimorio.', appears: 'È apparso un uovo!',
      trial_end: 'Nella tua partita, qui appare un uovo misterioso.', trial_real: 'Per davvero: Collezione → Grimorio.',
      d_kick: 'Una strana scoperta', d_first: 'Un pezzo di una pagina antichissima', d_next: 'Un altro pezzo della pagina', d_last: 'L\'ultimo pezzo!', d_story1: 'L\'inchiostro brilla ancora un po\'. Questa pagina viene da un vecchio grimorio e ne mancano dei pezzi.', d_story: 'Combacia perfettamente con gli altri. L\'inchiostro brilla un po\' di più.', d_story5: 'La pagina è completa. Ricomponila per leggere cosa nasconde.',
      d_note: '{n} / {max} pezzi. Conservato per sempre.', d_ok: 'Continua', d_go: '📖 Apri il Grimorio', log: 'Pezzo di pagina trovato: {n} / {max}', closed: 'Il velo non si apre per ora. Non hai perso nulla: riprova più tardi.', net: 'Nessuna connessione: riprova.', loading: 'Caricamento…', retry: 'Riprova', page_alt: 'Pagina del grimorio, {n} pezzi su {max}' },
  };
  const raw = Q.translator(TXT);
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const tr = (k, v) => { const s = raw(k, { DIGLING: '{DIGLING}', ...v }); try { return DigNaming.apply(s, lang()); } catch (_) { return s.replace(/\{DIGLING\}/g, 'Digling'); } };
  const loc = n => (n && (n[lang()] || n.en || n.fr)) || '';
  const day = ms => { try { return new Date(ms).toLocaleDateString(lang(), { day: 'numeric', month: 'long', timeZone: 'Europe/Brussels' }); } catch (_) { return ''; } };
  const num = n => { try { return n.toLocaleString(lang()); } catch (_) { return String(n); } };
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return true; } };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const pic = (page, f, cls) => { const i = el('img', cls); i.src = `${IMG}${page}/v1/${f}.webp`; i.alt = ''; i.draggable = false; return i; };
  const nOf = p => Number(String(p.id).slice(1));

  // ── Scène : page, morceaux, signes ──
  /** Positions des signes (% du cadre), autour du cercle vide de la page. */
  const SIGNS = [[50, 21], [77, 38], [67, 64], [33, 64], [23, 38]];
  const SPREAD = [[-9, -3, -6], [10, -2, 5], [3, 1, -5], [-8, 3, 5], [9, 4, -5]];   // morceaux éparpillés avant l'assemblage

  function stage(p, cls = '') {
    const s = el('div', `gr-page ${cls}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', tr('page_alt', { n: p.found, max: p.total }));
    return s;
  }
  function pageOf(p) {
    if (p.state === 'search') { const s = stage(p); for (const x of p.pieces) s.appendChild(pic(p.id, x.id, `gr-piece${x.found ? '' : ' is-lack'}${x.isNew ? ' is-new' : ''}`)); return s; }
    const s = stage(p, 'is-whole'); s.appendChild(pic(p.id, 'page', 'gr-whole'));
    if (p.state === 'done' && p.egg) { const e = el('img', 'gr-egg'); e.src = p.egg; e.alt = ''; s.appendChild(e); }
    return s;
  }
  /** Assemblage : un appui par morceau, ou le bouton pour tout placer. `done` : appelé une fois, les cinq en place. */
  function puzzle(p, done) {
    const w = el('div', 'gr-scene'), s = el('div', 'gr-page is-puzzle'), left = new Map(), hint = el('p', 'gr-lead', tr('place')); let over = false;
    const place = id => {
      const x = left.get(id); if (!x) return;
      left.delete(id); x.img.style.transform = ''; x.img.classList.add('is-in'); const had = document.activeElement === x.b; x.b.remove();
      if (left.size) { if (had) [...left.values()][0].b.focus({ preventScroll: true }); return; }
      if (!over) { over = true; all.disabled = true; setTimeout(done, calm() ? 0 : 420); }
    };
    p.pieces.forEach((q, i) => {
      const img = pic(p.id, q.id, 'gr-piece is-loose'), [x, y, r] = SPREAD[i % SPREAD.length], b = btn('gr-hit', null, () => place(q.id));
      img.style.transform = `translate(${x}%, ${y}%) rotate(${r}deg)`; b.style.left = `${HITS[i][0]}%`; b.style.top = `${HITS[i][1]}%`; b.setAttribute('aria-label', tr('placed', { n: i + 1 })); b.dataset.k = `place:${q.id}`;
      left.set(q.id, { img, b }); s.append(img, b);
    });
    const all = btn('btn btn-primary wc-go gr-main', tr('assemble'), () => { let i = 0; for (const id of [...left.keys()]) setTimeout(() => place(id), calm() ? 0 : 130 * i++); }, 'main');
    w.append(s, hint, all); return w;
  }
  const HITS = [[22, 17], [79, 22], [50, 47], [22, 82], [78, 82]];
  /** Incantation : bouton volontaire, puis cinq signes à relier au doigt, à la souris ou au clavier. `cast(steps)` part une fois. */
  function rite(p, cast) {
    const w = el('div', 'gr-scene'), s = el('div', 'gr-page is-whole is-ready'), lead = el('p', 'gr-lead', tr('ready')), note = el('p', 'gr-note', tr('free')), f = el('p', 'gr-formula', `« ${p.formula} »`);
    f.lang = 'x-dig'; s.appendChild(pic(p.id, 'page', 'gr-whole'));
    const go = btn('btn btn-primary wc-go gr-main', tr('speak'), start, 'main');
    function start() {
      go.remove(); lead.textContent = tr('trace'); note.textContent = tr('trace_how'); s.classList.add('is-tracing');
      const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), line = document.createElementNS(NS, 'polyline'), pts = []; let next = 0, sent = false, down = false;
      svg.setAttribute('viewBox', '0 0 100 150'); svg.setAttribute('class', 'gr-trace'); svg.setAttribute('aria-hidden', 'true'); svg.appendChild(line); s.appendChild(svg);
      const signs = SIGNS.slice(0, p.signs).map(([x, y], i) => {
        const b = btn('gr-sign', null, () => light(i), `sign:${i + 1}`); b.style.left = `${x}%`; b.style.top = `${y}%`; b.setAttribute('aria-label', tr('sign', { n: i + 1, max: p.signs })); b.appendChild(el('i')); s.appendChild(b); return b;
      });
      const mark = () => signs.forEach((b, i) => { b.classList.toggle('is-lit', i < next); b.classList.toggle('is-next', i === next); b.setAttribute('aria-pressed', String(i < next)); });
      function light(i) {
        if (sent || i !== next) return;   // seul le signe éclairé répond : aucune erreur possible
        next++; pts.push(`${SIGNS[i][0]},${SIGNS[i][1] * 1.5}`); line.setAttribute('points', pts.join(' ')); mark();
        if (next < p.signs) { if (!down) signs[next].focus({ preventScroll: true }); return; }
        sent = true; pts.push(pts[0]); line.setAttribute('points', pts.join(' ')); s.classList.add('is-cast'); lead.textContent = tr('casting'); note.textContent = '';
        cast(Array.from({ length: p.signs }, (_, k) => k + 1));
      }
      const over = e => { const b = document.elementFromPoint(e.clientX, e.clientY), i = signs.indexOf(b && b.closest('.gr-sign')); if (i >= 0) light(i); };
      s.addEventListener('pointerdown', e => { down = true; try { if (e.target.hasPointerCapture && e.target.hasPointerCapture(e.pointerId)) e.target.releasePointerCapture(e.pointerId); } catch (_) { /* pas de capture */ } over(e); });
      s.addEventListener('pointermove', e => { if (down) over(e); });
      for (const k of ['pointerup', 'pointercancel', 'pointerleave']) s.addEventListener(k, () => { down = false; });
      mark(); signs[0].focus({ preventScroll: true }); s.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });   // petit écran : les cinq signes à la vue
    }
    w.append(s, f, lead, go, note); return w;
  }
  /** Lumière puis œuf, dans la page affichée ; sans mouvement, l'état final arrive tout de suite. */
  async function lift(host, egg) {
    const s = host.querySelector('.gr-page'); if (!s) return;
    const g = el('span', 'gr-glow'); s.appendChild(g);
    if (egg) { const e = el('img', 'gr-egg is-born'); e.src = egg; e.alt = ''; s.appendChild(e); }
    await wait(calm() ? 250 : 2200);
  }

  // ── Écran réel ──
  let api = null, deps = {}, data = null, host = null, busy = false, msg = '', gen = 0;
  const setDeps = d => { deps = { ...deps, ...d }; };
  /** Charge l'état ; null si le serveur ne l'ouvre pas à ce compte. `news` : morceaux dont la fenêtre n'a pas été fermée. */
  async function load(fn) {
    api = fn || api; const mine = ++gen; let r = null;
    try { r = await api('GET', '/api/grimoire'); } catch (_) { r = null; }
    if (mine !== gen || busy) return data && { view: data, news: [] };
    if (!r || !r.ok) { if (r && r.status === 404) data = null; else msg = tr('net'); if (host) draw(); return null; }
    const same = !msg && data && host && host.querySelector('.gr-card') && JSON.stringify(data) === JSON.stringify(r.data.view);   // relecture périodique : ni assemblage ni incantation interrompus
    data = r.data.view; msg = ''; if (host && !same) draw();
    return r.data;
  }
  const reset = () => { gen++; data = null; msg = ''; busy = false; };
  function mount(node, fn) { host = node; api = fn || api; msg = ''; if (data) draw(); else { host.textContent = ''; host.appendChild(el('p', 'gr-note', tr('loading'))); } load(); }
  function unmount() { if (host) { host.textContent = ''; host = null; } }

  async function send(kind, body, play) {
    if (busy) return; busy = true; msg = ''; const at = host; let r = null;
    try { r = await api('POST', `/api/grimoire/${kind}`, body); } catch (_) { r = null; }
    const v = r && r.data && r.data.view;
    if (r && r.ok && play && at && host === at) { try { await play(v); } catch (_) { /* décor seulement */ } }
    busy = false; if (v) data = v;
    if (!r || !r.ok) msg = !v ? tr('net') : r.data.code === 'closed' ? tr('closed') : '';   // autre refus : l'état à jour suffit
    if (host) { draw(); const m = host.querySelector('[data-k="main"]'); if (m) m.focus({ preventScroll: true }); }
    return r;
  }
  const bar = (n, max) => { const b = el('span', 'gr-bar'), f = el('i'); f.style.width = `${Math.min(100, n / Math.max(1, max) * 100)}%`; b.appendChild(f); b.setAttribute('aria-hidden', 'true'); return b; };
  const ICON = { mine: '⛏️', challenge: '🧩', trip: '🧺', discovery: '🧭', harvest: '🌾' };
  function row(p, x, hidden) {
    const li = el('li', `gr-row${x.found ? ' is-found' : ''}`), t = el('span', 'gr-row-t'), ico = el('span', 'gr-ico'); ico.setAttribute('aria-hidden', 'true');
    if (x.found) ico.appendChild(pic(p.id, `t${nOf(x)}`)); else ico.textContent = hidden ? '?' : ICON[x.source];
    t.appendChild(el('b', null, hidden ? tr('secret') : tr(`s_${x.source}`)));
    if (x.found) t.appendChild(el('small', null, !x.at ? tr('kept') : x.depth ? tr('found_at', { d: day(x.at), m: num(x.depth) }) : tr('found', { d: day(x.at) })));
    else if (!hidden) t.appendChild(el('small', null, x.open && x.ready ? tr(`h_${x.source}`, { d: num(data.mineDepth) }) : tr('not_ready')));
    li.append(ico, t);
    if (x.found) { const ok = el('span', 'gr-ok', '✓'); ok.setAttribute('aria-hidden', 'true'); li.appendChild(ok); }
    else if (!hidden && x.open && x.ready) { const c = el('span', 'gr-count', `${num(x.n)} / ${num(x.max)}`); c.title = tr('sure', { max: num(x.max) }); c.setAttribute('aria-label', `${num(x.n)} / ${num(x.max)}. ${c.title}`); c.appendChild(bar(x.n, x.max)); li.appendChild(c); }
    return li;
  }
  function rules(p) {
    const d = el('details', 'gr-rules'), ul = el('ul'); d.appendChild(el('summary', null, `ⓘ ${tr('rules')}`));
    d.append(el('p', null, tr('r1')));
    if (p.found) { for (const x of data.odds || []) ul.appendChild(el('li', null, tr('r_line', { s: tr(`s_${x.source}`), p: num(x.pct), max: num(x.max) }))); d.appendChild(ul); }
    d.append(el('p', null, tr('r2', { n: data.today.max })), el('p', null, tr('r3'))); return d;
  }
  function draw() {
    const kept = document.activeElement && host.contains(document.activeElement) ? document.activeElement.dataset.k : null; host.textContent = '';
    const m = el('p', 'gr-msg', msg); m.setAttribute('role', 'status'); m.hidden = !msg;
    if (!data) { host.append(m, btn('btn btn-primary wc-go', tr('retry'), () => load(), 'main')); return; }
    for (const p of data.pages) {
      const sec = el('section', `gr-card is-${p.state}`), h = el('header', 'gr-head'); h.append(el('h3', null, loc(p.names)), el('span', 'gr-n', p.state === 'done' ? '✓' : tr('count', { n: p.found, max: p.total }))); sec.append(h, m);
      if (p.state === 'search') {
        const g = el('div', 'gr-split'), side = el('div', 'gr-side'), ul = el('ul', 'gr-list'), full = data.today.n >= data.today.max;
        if (!p.found) side.appendChild(el('p', 'gr-lead', tr('intro')));
        for (const x of p.pieces) ul.appendChild(row(p, x, !p.found && x.source !== 'mine')); side.appendChild(ul);
        if (!p.found) side.appendChild(el('p', 'gr-note', tr('more')));
        else if (full) side.appendChild(el('p', 'gr-note is-day', tr('tomorrow')));
        else if (p.alt != null) side.appendChild(el('p', 'gr-note', tr('alt', { n: num(Math.max(1, data.altBlocks - p.alt)) })));
        side.appendChild(rules(p)); g.append(pageOf(p), side); sec.appendChild(g);
      } else if (p.state === 'complete') { sec.appendChild(el('p', 'gr-lead is-big', tr('complete'))); sec.appendChild(puzzle(p, () => send('assemble', { page: p.id }))); }
      else if (p.state === 'assembled') sec.appendChild(rite(p, steps => send('ritual', { page: p.id, steps }, v => lift(host, v && v.pages.find(y => y.id === p.id)?.egg)).then(r => { if (r && r.ok && deps.onEgg) deps.onEgg(); })));
      else sec.append(pageOf(p), el('p', 'gr-formula', `« ${p.formula} »`), el('p', 'gr-lead is-big', tr('done')), el('p', 'gr-note', `${tr('done_at', { d: day(p.doneAt) })} ${tr('keep')}`));
      host.appendChild(sec);
    }
    const f = kept && host.querySelector(`[data-k="${kept}"]`); if (f) f.focus({ preventScroll: true });
  }

  // ── Fenêtre de découverte et journal (main.js) ──
  function sheet(n) {
    const k = n.found >= n.total ? 'last' : n.found <= 1 ? 'first' : 'next';
    return { kind: 'page', page: n.page, piece: n.piece, image: `${IMG}${n.page}/v1/t${nOf({ id: n.piece })}.webp`, kicker: `✨ ${tr('d_kick')}`, title: tr(`d_${k}`), context: `${tr(`s_${n.source}`)}${n.depth ? ` · ${num(n.depth)} m` : ''}`,
      story: tr(k === 'last' ? 'd_story5' : k === 'first' ? 'd_story1' : 'd_story'), note: tr('d_note', { n: n.found, max: n.total }), ok: tr('d_ok'), go: tr('d_go') };
  }
  const logText = n => tr('log', { n: n.found, max: n.total });

  // ── Essai rapide (#219) ──
  const trial = Q.create({ id: 'grimoire-trial-modal', api: '/api/quick-trial/grimoire', title: () => tr('trial'), read: d => (d.trial === true ? d : d.trial), errorText: () => null,
    replay: r => (r.cast ? lift(document.getElementById('grimoire-trial-modal'), null) : null),
    draw(ui) {
      const p = ui.data.page, b = ui.body;
      if (p.state === 'complete') b.append(el('p', 'gr-lead is-big', tr('complete')), puzzle(p, () => ui.act('assemble')));
      else if (p.state === 'assembled') b.appendChild(rite(p, steps => ui.act('ritual', { steps })));
      else b.append(pageOf(p), el('p', 'gr-lead is-big', tr('trial_end')), el('p', 'gr-note', tr('trial_real')), ui.btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'main'));
    } });
  return { setDeps, load, reset, mount, unmount, sheet, logText, tr, openTrial: trial.open, isOpen: () => !!data, _test: { TXT, SIGNS, HITS } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigGrimoire;
