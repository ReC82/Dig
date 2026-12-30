/**
 * bags.js — Sacoches des Diglings (#256).
 * `DigBags.panel` : les deux emplacements d'un Digling (fiche → Équipement) et le choix d'une sacoche, durée avant / après et non-cumul dits AVANT de confirmer.
 * `DigBags.lines` : ce que les sacoches font ou ont fait pour une sortie. Affichage seul : effets, charges et durées (`byLoad`) viennent du serveur.
 * `DigBagsTrial` : essai rapide, mêmes composants (Paramètres → Bêta).
 */
const DigBags = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { slot: 'Emplacement {n}', none: 'Vide', pick: 'Choisir', change: 'Changer', off: 'Retirer', put: 'Mettre', no: 'Annuler', load: '+{n}\u00a0% de durée', trip: 'Expédition : {t}', was: 'au lieu de {t}', heavy: 'charge +{n}\u00a0%', which: 'Emplacement {n} : quelle sacoche ?', same: 'Ces deux sacoches visent la même ressource : seule la meilleure compte.', cap: 'Charge totale limitée à +{n} %.',
      empty: 'Aucune autre sacoche rangée.', make: 'Fabriquer une sacoche', away: 'Attends son retour pour changer de sacoche.', nil: 'sans effet cette fois', over: 'non cumulée : la meilleure compte', help: 'Règles',
      h1: 'Une sacoche ajoute son bonus à une ressource vraiment trouvée pendant une expédition ordinaire. Rien trouvé : rien en plus.', h2: 'Deux sacoches n\'améliorent jamais la même ressource. Les chances de trouver quelque chose ne changent pas.', h3: 'Chaque sacoche allonge un peu l\'expédition. Aventures, combats, entraînement et lieux spéciaux ne changent pas.', free: 'rangées : {n}', worn_n: 'Portées' },
    en: { slot: 'Slot {n}', none: 'Empty', pick: 'Choose', change: 'Change', off: 'Take off', put: 'Put on', no: 'Cancel', load: '+{n}% duration', trip: 'Expedition: {t}', was: 'instead of {t}', heavy: 'load +{n}%', which: 'Slot {n}: which satchel?', same: 'These two satchels target the same resource: only the best one counts.', cap: 'Total load is limited to +{n}%.',
      empty: 'No other satchel in store.', make: 'Craft a satchel', away: 'Wait for its return to change satchels.', nil: 'no effect this time', over: 'does not add up: the best one counts', help: 'Rules',
      h1: 'A satchel adds its bonus to a resource actually found during an ordinary expedition. Nothing found: nothing extra.', h2: 'Two satchels never improve the same resource. The chances of finding something don\'t change.', h3: 'Each satchel makes the expedition a little longer. Adventures, fights, training and special places don\'t change.', free: 'in store: {n}', worn_n: 'Worn' },
    nl: { slot: 'Plaats {n}', none: 'Leeg', pick: 'Kiezen', change: 'Wisselen', off: 'Afdoen', put: 'Omdoen', no: 'Annuleren', load: '+{n}% duur', trip: 'Expeditie: {t}', was: 'in plaats van {t}', heavy: 'last +{n}%', which: 'Plaats {n}: welke tas?', same: 'Deze twee tassen mikken op dezelfde grondstof: alleen de beste telt.', cap: 'Totale last beperkt tot +{n}%.',
      empty: 'Geen andere tas opgeborgen.', make: 'Een tas maken', away: 'Wacht tot hij terug is om van tas te wisselen.', nil: 'deze keer geen effect', over: 'telt niet op: de beste telt', help: 'Regels',
      h1: 'Een tas voegt haar bonus toe aan een grondstof die echt gevonden is tijdens een gewone expeditie. Niets gevonden: niets extra.', h2: 'Twee tassen verbeteren nooit dezelfde grondstof. De kans om iets te vinden verandert niet.', h3: 'Elke tas maakt de expeditie iets langer. Avonturen, gevechten, training en speciale plekken veranderen niet.', free: 'opgeborgen: {n}', worn_n: 'Gedragen' },
    es: { slot: 'Espacio {n}', none: 'Vacío', pick: 'Elegir', change: 'Cambiar', off: 'Quitar', put: 'Poner', no: 'Cancelar', load: '+{n}\u00a0% de duración', trip: 'Expedición: {t}', was: 'en vez de {t}', heavy: 'carga +{n}\u00a0%', which: 'Espacio {n}: ¿qué zurrón?', same: 'Los dos buscan el mismo recurso: solo cuenta el mejor.', cap: 'Carga total limitada a +{n} %.',
      empty: 'No hay otro zurrón guardado.', make: 'Fabricar un zurrón', away: 'Espera a que vuelva para cambiar de zurrón.', nil: 'sin efecto esta vez', over: 'no se suma: cuenta el mejor', help: 'Reglas',
      h1: 'Un zurrón añade su bonus a un recurso realmente encontrado en una expedición normal. Si no hay nada, no añade nada.', h2: 'Dos zurrones nunca mejoran el mismo recurso. La probabilidad de encontrar algo no cambia.', h3: 'Cada zurrón alarga un poco la expedición. Aventuras, combates, entrenamiento y lugares especiales no cambian.', free: 'guardados: {n}', worn_n: 'Puestos' },
    it: { slot: 'Posto {n}', none: 'Vuoto', pick: 'Scegli', change: 'Cambia', off: 'Togli', put: 'Metti', no: 'Annulla', load: '+{n}% di durata', trip: 'Spedizione: {t}', was: 'invece di {t}', heavy: 'carico +{n}%', which: 'Posto {n}: quale borsa?', same: 'Queste due borse puntano alla stessa risorsa: conta solo la migliore.', cap: 'Carico totale limitato a +{n}%.',
      empty: 'Nessun\'altra borsa riposta.', make: 'Crea una borsa', away: 'Aspetta il suo ritorno per cambiare borsa.', nil: 'nessun effetto questa volta', over: 'non si somma: conta la migliore', help: 'Regole',
      h1: 'Una borsa aggiunge il suo bonus a una risorsa davvero trovata in una spedizione ordinaria. Nulla trovato: nulla in più.', h2: 'Due borse non migliorano mai la stessa risorsa. Le probabilità di trovare qualcosa non cambiano.', h3: 'Ogni borsa allunga un po\' la spedizione. Avventure, combattimenti, allenamento e luoghi speciali non cambiano.', free: 'riposte: {n}', worn_n: 'Indossate' },
  };
  const tr = Q.translator(TXT), { el } = Q;
  const _l = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const loc = o => (o && (o[_l()] || o.en || o.fr)) || '', num = n => Number(n || 0).toLocaleString(_l());
  const exact = ms => DigStats.exact(ms);
  const pic = (it, cls = 'bg-pic') => { const s = el('span', cls); s.setAttribute('aria-hidden', 'true'); if (it) { const i = el('img'); i.alt = ''; i.decoding = 'async'; i.src = it.image.replace('-256.', '-128.'); s.appendChild(i); } return s; };
  const find = (view, id) => (view && view.items.find(i => i.id === id)) || null;
  const sub = it => `${loc(it.effect)} · ${tr('load', { n: num(it.load) })}`;
  const two = (a, b, small) => { const t = el('span', 'bg-txt'); t.append(el('b', null, a), el('small', small || null, b)); return t; };
  const clash = (a, b) => !!a && !!b && a.items.some(x => b.items.includes(x));

  /** « Filet d'insectes : +1 insectes » ; en route, l'effet visé ; au retour, « sans effet cette fois ». `nameOf` : nom d'une ressource. */
  function lines(gear, view, nameOf, done = false) {
    return (gear || []).map(g => {
      const it = find(view, g.item), p = el('p', 'cr-line crx-gear'), got = Object.entries(g.bonus || {}).filter(([, q]) => q > 0).map(([k, q]) => `+${num(q)}\u00a0${nameOf(k).toLowerCase()}`).join(' · ');
      if (it) p.appendChild(pic(it, 'bg-mini'));
      p.appendChild(el('span', got || g.wait ? null : 'bg-nil', `${it ? `${loc(it.names)} : ` : ''}${got || (g.wait && it ? loc(it.effect) : tr(done && !(it && it.target === 'wood') ? 'nil' : 'over'))}`)); return p;
    });
  }

  const open = new Map();   // Digling → { slot, item } : choix en cours, garde les redessins de la fiche
  /** @param {{ key: string, view: object, worn: { slots: (string|null)[] }, byLoad: number[], away?: boolean, busy?: boolean, act: (slot: number, item: string|null) => void, make?: () => void }} o */
  function panel(o) {
    const box = el('div', 'bg-panel'), slots = o.worn.slots, items = slots.map(id => find(o.view, id)), total = l => Math.min(o.view.maxLoad, l.reduce((a, x) => a + (x ? x.load : 0), 0));
    const B = (cls, label, fn, k, aria) => { const b = Q.btn(`btn ${cls} cr-gear-btn`, label, fn, k); if (aria) b.setAttribute('aria-label', aria); return b; };
    const time = l => { const n = total(l), base = o.byLoad && o.byLoad[0]; if (!base) return null; const p = el('p', 'bg-time'); p.append(el('b', null, `⏱ ${tr('trip', { t: exact(o.byLoad[n]) })}`)); if (n) p.appendChild(el('small', null, `${tr('was', { t: exact(base) })} · ${tr('heavy', { n: num(n) })}`)); return p; };
    function paint(focus) {
      box.replaceChildren(); const at = open.get(o.key) || null, now = time(items); if (now) box.appendChild(now);
      items.forEach((it, i) => {
        const row = el('div', `bg-slot${it ? '' : ' is-empty'}${at && at.slot === i + 1 ? ' is-on' : ''}`), n = i + 1; row.dataset.slot = n;
        row.append(pic(it), it ? two(loc(it.names), sub(it)) : two(tr('slot', { n }), tr('none')));
        if (!o.away) {
          const acts = el('span', 'bg-acts'), go = B(it ? 'btn-outline' : 'btn-primary', tr(it ? 'change' : 'pick'), () => { open.set(o.key, { slot: n, item: null }); paint('list'); }, `slot-${n}`, `${tr(it ? 'change' : 'pick')} — ${tr('slot', { n })}`); go.disabled = !!o.busy || !o.view.open; go.setAttribute('aria-expanded', String(!!at && at.slot === n)); acts.appendChild(go);
          if (it) { const x = B('btn-outline', tr('off'), () => { open.delete(o.key); o.act(n, null); }, `off-${n}`, `${tr('off')} — ${loc(it.names)}`); x.disabled = !!o.busy; acts.appendChild(x); }
          row.appendChild(acts);
        }
        box.appendChild(row);
      });
      if (clash(items[0], items[1])) box.appendChild(el('p', 'bg-warn', `ⓘ ${tr('same')}`));
      if (o.away) box.appendChild(el('p', 'cr-line muted', tr('away')));
      else if (at) box.appendChild(choice(at, focus));
      if (o.make && (o.view.open || !o.view.built) && !at) box.appendChild(B('btn-outline bg-make', tr('make'), o.make, 'make'));
      const h = el('details', 'bg-help'); h.append(el('summary', null, `ⓘ ${tr('help')}`), ...['h1', 'h2', 'h3'].map(k => el('p', null, tr(k)))); box.appendChild(h);
    }
    function choice(at, focus) {
      const c = el('div', 'bg-choice'), other = items[at.slot === 1 ? 1 : 0], list = o.view.items.filter(i => i.free > 0 && !slots.includes(i.id)); c.setAttribute('role', 'group'); c.setAttribute('aria-label', tr('which', { n: at.slot }));
      c.appendChild(el('b', 'bg-h', tr('which', { n: at.slot }))); if (!list.length) c.appendChild(el('p', 'cr-line muted', tr('empty')));
      const no = B('btn-outline', tr('no'), () => { open.delete(o.key); paint(); const b = box.querySelector(`[data-k="slot-${at.slot}"]`); if (b) b.focus({ preventScroll: true }); }, 'no'); let sel = null;
      for (const it of list) {
        const on = at.item === it.id, b = Q.btn(`bg-row${on ? ' is-on' : ''}`, null, () => { open.set(o.key, { slot: at.slot, item: on ? null : it.id }); paint(`bag-${it.id}`); }, `bag-${it.id}`); b.setAttribute('aria-pressed', String(on));
        b.append(pic(it), two(loc(it.names), sub(it)), el('span', 'bg-n', `×${num(it.free)}`)); b.lastChild.setAttribute('aria-label', tr('free', { n: num(it.free) })); c.appendChild(b);
        if (on) {   // conséquences dites avant le geste
          sel = el('div', 'bg-sure'); const t = time([it, other]); if (t) sel.appendChild(t);
          if (clash(it, other)) sel.appendChild(el('p', 'bg-warn', `ⓘ ${tr('same')}`));
          if (it.load + (other ? other.load : 0) > o.view.maxLoad) sel.appendChild(el('p', 'cr-line muted', tr('cap', { n: num(o.view.maxLoad) })));
          const go = B('btn-primary bg-go', `${tr('put')} · ${loc(it.names)}`, () => { open.delete(o.key); o.act(at.slot, it.id); }, 'put'); go.disabled = !!o.busy; sel.appendChild(go); c.appendChild(sel);
        }
      }
      c.appendChild(no);
      if (focus) setTimeout(() => { const f = focus === 'list' ? c.querySelector('.bg-row') || no : c.querySelector(`[data-k="${focus}"]`); if (f) { f.focus({ preventScroll: true }); (sel || c).scrollIntoView({ block: 'nearest' }); } }, 0);
      return c;
    }
    paint(); return box;
  }
  return { panel, lines, find, pic, loc, sub, tr, two, _txt: TXT };
})();

/** Essai rapide (#256) : fabriquer, choisir deux sacoches, partir ; au retour, ce que chacune a ajouté. */
const DigBagsTrial = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { title: 'Deux sacoches : essai rapide', try_it: 'Essayer les deux sacoches (1 min)', s_make: '1. Fabriquer une sacoche', make: 'Fabriquer', making: 'Fabrication : {t}', take: 'Récupérer la sacoche', s_pet: '1. Le Digling', s_bags: '2. Ses deux sacoches', s_place: '3. Le lieu', go: 'Partir · {p}', away: 'Retour dans {t}', loot: 'Voir le butin', back: 'Retour de {p}', real: 'En vrai : {t}', mystery: 'Digling mystère', useless: 'Rien pour cette sacoche ici : {b}', sure: 'Ici, la ressource visée est toujours trouvée. En vrai, cela dépend du lieu et de la chance.' },
    en: { title: 'Two satchels: quick trial', try_it: 'Try the two satchels (1 min)', s_make: '1. Craft a satchel', make: 'Craft', making: 'Crafting: {t}', take: 'Collect the satchel', s_pet: '1. The Digling', s_bags: '2. Its two satchels', s_place: '3. The place', go: 'Go · {p}', away: 'Back in {t}', loot: 'See the loot', back: 'Back from {p}', real: 'For real: {t}', mystery: 'Mystery Digling', useless: 'Nothing for this satchel here: {b}', sure: 'Here, the targeted resource is always found. For real, it depends on the place and on luck.' },
    nl: { title: 'Twee tassen: snelle proef', try_it: 'De twee tassen uitproberen (1 min)', s_make: '1. Een tas maken', make: 'Maken', making: 'Aan het maken: {t}', take: 'Tas ophalen', s_pet: '1. De Digling', s_bags: '2. Zijn twee tassen', s_place: '3. De plek', go: 'Vertrek · {p}', away: 'Terug over {t}', loot: 'Buit bekijken', back: 'Terug van {p}', real: 'In het echt: {t}', mystery: 'Mysterieuze Digling', useless: 'Hier niets voor deze tas: {b}', sure: 'Hier wordt de gezochte grondstof altijd gevonden. In het echt hangt het af van de plek en van geluk.' },
    es: { title: 'Dos zurrones: prueba rápida', try_it: 'Probar los dos zurrones (1 min)', s_make: '1. Fabricar un zurrón', make: 'Fabricar', making: 'Fabricando: {t}', take: 'Recoger el zurrón', s_pet: '1. El Digling', s_bags: '2. Sus dos zurrones', s_place: '3. El lugar', go: 'Salir · {p}', away: 'Vuelve en {t}', loot: 'Ver el botín', back: 'De vuelta de {p}', real: 'De verdad: {t}', mystery: 'Digling misterioso', useless: 'Aquí no hay nada para este zurrón: {b}', sure: 'Aquí siempre se encuentra el recurso buscado. De verdad, depende del lugar y de la suerte.' },
    it: { title: 'Due borse: prova rapida', try_it: 'Prova le due borse (1 min)', s_make: '1. Crea una borsa', make: 'Crea', making: 'In lavorazione: {t}', take: 'Ritira la borsa', s_pet: '1. Il Digling', s_bags: '2. Le sue due borse', s_place: '3. Il luogo', go: 'Parti · {p}', away: 'Torna tra {t}', loot: 'Vedi il bottino', back: 'Ritorno da {p}', real: 'Per davvero: {t}', mystery: 'Digling misterioso', useless: 'Qui non c\'è nulla per questa borsa: {b}', sure: 'Qui la risorsa cercata si trova sempre. Per davvero dipende dal luogo e dalla fortuna.' },
  };
  const tr = Q.translator(TXT);
  let place = null;
  function draw(ui) {
    const { el, btn } = ui, d = ui.data, card = k => { const c = el('section', 'fyd-card'); if (k) c.appendChild(el('b', null, tr(k))); ui.body.appendChild(c); return c; }, at = id => d.places.find(p => p.id === id) || d.places[0];
    const petName = p => (p.names ? ui.pick(p.names) : tr('mystery'));
    if (d.step === 'start' || d.step === 'craft') {
      const c = card('s_make'), it = DigBags.find(d.bags, d.craft), head = el('div', 'bg-slot'); head.append(DigBags.pic(it), DigBags.two(ui.pick(it.names), DigBags.sub(it))); c.appendChild(head);
      if (d.job && ui.left() > 0) { c.appendChild(ui.progress(t => tr('making', { t }))); return; }
      if (!d.job) { const v = d.steps.start; c.append(ui.cost(v.recipe), el('p', 'fyd-note', `⏱ ${ui.tr('times', { real: ui.dur(v.durationSec * 1000), here: ui.dur(v.trialMs) })}`)); }
      c.appendChild(btn('btn btn-primary wc-go', tr(d.job ? 'take' : 'make'), () => ui.act(d.job ? 'collect' : 'craft'), 'main')); return;
    }
    if (d.step === 'trip') {
      const c = card(), p = at(d.away.place); c.append(el('b', null, ui.pick(p.names)), el('p', 'fyd-note', tr('real', { t: DigStats.exact(d.away.realMs) })));
      c.appendChild(ui.left() > 0 ? ui.progress(t => tr('away', { t })) : btn('btn btn-primary wc-go', tr('loot'), () => ui.act('claim'), 'main')); return;
    }
    if (d.trips.length) {
      const t = d.trips[0], c = card(), h = el('p', 'fyd-done', tr('back', { p: ui.pick(at(t.place).names) })), ul = el('ul', 'fyd-cost fyd-loot'); h.setAttribute('role', 'status');
      for (const [k, q] of Object.entries(t.loot)) { const li = el('li'); li.append(ui.icon(k), el('span', null, ui.name(k)), el('b', null, `+${ui.num(q)}`)); ul.appendChild(li); }
      c.append(h, ul, ...DigBags.lines(t.gear, d.bags, ui.name, true), el('p', 'fyd-note', tr('real', { t: DigStats.exact(t.realMs) })));
    }
    const a = card('s_pet'), pets = el('div', 'fyd-choice'), spot = at(place);
    for (const p of d.pets) { const on = p.id === d.pet, b = btn(`fyd-opt${on ? ' is-on' : ''}`, null, () => { if (!on) ui.act('pet', { pet: p.id }); }, `pet-${p.id}`), im = el('img'); im.src = p.image; im.alt = ''; b.append(im, el('span', null, petName(p)), el('small', null, p.diet ? `${p.diet.icon} ${ui.pick(p.diet.names)}` : '')); b.setAttribute('aria-pressed', String(on)); pets.appendChild(b); }
    a.appendChild(pets); card('s_bags').appendChild(DigBags.panel({ key: 'trial', view: d.bags, worn: d.worn, byLoad: d.byLoad, act: (slot, item) => ui.act('equip', { slot, item }) }));
    const c = card('s_place'), row = el('div', 'fyd-choice');
    for (const p of d.places) { const on = p === spot, b = btn(`fyd-opt${on ? ' is-on' : ''}`, null, () => { place = p.id; ui.redraw(); }, `place-${p.id}`), im = el('img', 'is-wide'); im.src = p.image; im.alt = ''; b.append(im, el('span', null, ui.pick(p.names))); b.setAttribute('aria-pressed', String(on)); row.appendChild(b); }
    c.appendChild(row);
    for (const id of d.worn.slots) if (id && !spot.useful.includes(id)) c.appendChild(el('p', 'fyd-note bg-warn', tr('useless', { b: ui.pick(DigBags.find(d.bags, id).names) })));
    c.append(btn('btn btn-primary wc-go', tr('go', { p: ui.pick(spot.names) }), () => ui.act('depart', { place: spot.id }), 'main'), el('p', 'fyd-note', tr('sure')));
    if (d.trips.length) c.appendChild(btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'reset'));
  }
  const win = Q.create({ id: 'bags-trial-modal', api: '/api/quick-trial/bags', title: () => tr('title'), draw });
  return { open: win.open, close: win.close, isOpen: win.isOpen, tr, _txt: TXT };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { DigBags, DigBagsTrial };
