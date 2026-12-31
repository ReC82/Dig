/**
 * climate.js — climat du jour, maladie et soin d'un {DIGLING} (#279). Trois éléments partagés par Mes Diglings, Exploration, Quotidien, la fiche de retour et la
 * Pharmacie :
 *   - `bar(vue)` : une ligne (climat, type fragile, demain) ; toucher ouvre l'explication et le compte à rebours ;
 *   - `line(digling, vue)` : résistance d'une fiche, et risque RÉEL du jour ;
 *   - `care(maladie, …)` : nom, cause, temps avant la guérison gratuite, puis « Soigner » ou le remède à préparer.
 * Affichage seul : climat, résistance, risque et échéances viennent du serveur (server/climate.js, server/pharmacy.js).
 */
const DigClimate = (() => {
  'use strict';
  const TXT = {
    fr: { title: 'Climat du jour', weak: 'Type fragile : {t}', none: 'Aucun risque de maladie pour le moment.', tomorrow: 'Demain', change: 'Change dans {t}', what: 'Un {DIGLING} de ce type peut rentrer malade d\'une récolte ordinaire ou d\'une découverte : {p} au plus, moins s\'il est résistant. Son butin, son XP et son énergie ne changent pas.',
      cure: 'Un malade guérit tout seul en {t}, même hors ligne. Un remède de la Pharmacie le soigne tout de suite.', fresh: 'Tes {n} prochaines sorties sont sans risque.', fresh1: 'Ta prochaine sortie est sans risque.',
      sick: 'Malade', heals: 'guérit seul dans {t}', from: 'Cause : {c}', heal: 'Soigner', healing: 'Soin…', make: 'Préparer un remède', need: 'Remède : {r}', have: '{r} (tu en as {n})', cured: 'Guéri !', cured_by: 'Guéri avec un remède', over: 'Guéri depuis',
      resist: 'Résistance aux maladies', parts: 'espèce {a} · individu {b} · niveau {c}', risk: '{c} : {p} de risque par sortie', risk_no: 'Aucun risque aujourd\'hui', risk_new: 'Fragile aujourd\'hui, mais tes premières sorties sont protégées', risk_had: 'Déjà malade aujourd\'hui : plus aucun risque', later: 'Il pourra repartir une fois guéri.',
      pick: 'risque {p}', pick_1: '{c} : {p} de risque de rentrer malade', pick_n: '{c} : {n} fragile(s), {p} de risque au plus chacun', back_sick: 'Rentré malade',
      p_all: 'Aucun malade : prépare tes remèdes d\'avance.', p_sick: '{n} malade(s)', p_stock: 'En stock : {n} / {m}', p_treats: 'Soigne', p_pick: 'Quel remède préparer ?', p_go: 'Préparer', p_ask: 'Préparer {r} pour {cost} ? Durée : {t}.', p_works: 'Préparation : {t}', p_ready: 'Remède prêt !', p_take: 'Récupérer ×{n}', p_got: '+{n} {r}', p_full: 'Tu en as déjà {m}, le maximum.', p_off: 'Cette recette est en pause.', p_closed: 'La Pharmacie est fermée pour l\'instant.', p_mine: 'Voir mes {DIGLINGS}', p_help: 'Un remède à la fois. La préparation avance même hors ligne, puis t\'attend sans limite de temps. Pour soigner : ouvre la fiche du malade. Chaque remède soigne trois types.',
      e_sick: 'Ce {DIGLING} est malade : soigne-le ou laisse-le guérir.', e_train_sick: 'Ce {DIGLING} est malade : soigne-le ou laisse-le guérir. Rien n\'a été débité.', e_not_sick: 'Ce {DIGLING} est déjà en forme. Rien n\'a été débité.', e_wrong_remedy: 'Ce remède ne soigne pas cette maladie. Rien n\'a été débité.', e_no_remedy: 'Il te manque le bon remède.', e_pharmacy_required: 'Construis d\'abord ta Pharmacie.', e_pharmacy_busy: 'Un remède est déjà en préparation. Rien n\'a été débité.', e_pharmacy_full: 'Tu as déjà le maximum de ce remède. Rien n\'a été débité.', e_pharmacy_empty: 'Ce remède a déjà été récupéré.', e_pharmacy_wait: 'Le remède n\'est pas encore prêt.', e_pharmacy_off: 'La Pharmacie est fermée pour l\'instant.', e_net: 'Connexion impossible : réessaie.' },
    en: { title: 'Today\'s climate', weak: 'Fragile type: {t}', none: 'No risk of illness for now.', tomorrow: 'Tomorrow', change: 'Changes in {t}', what: 'A {DIGLING} of this type can come back sick from an ordinary gathering or discovery trip: {p} at most, less if it is resistant. Its loot, XP and energy don\'t change.',
      cure: 'A sick one recovers on its own in {t}, even offline. A remedy from the Pharmacy heals it at once.', fresh: 'Your next {n} trips are risk-free.', fresh1: 'Your next trip is risk-free.',
      sick: 'Sick', heals: 'recovers in {t}', from: 'Cause: {c}', heal: 'Heal', healing: 'Healing…', make: 'Prepare a remedy', need: 'Remedy: {r}', have: '{r} (you have {n})', cured: 'Healed!', cured_by: 'Healed with a remedy', over: 'Recovered since',
      resist: 'Illness resistance', parts: 'species {a} · individual {b} · level {c}', risk: '{c}: {p} risk per trip', risk_no: 'No risk today', risk_new: 'Fragile today, but your first trips are protected', risk_had: 'Already sick today: no more risk', later: 'It can leave again once healed.',
      pick: 'risk {p}', pick_1: '{c}: {p} risk of coming back sick', pick_n: '{c}: {n} fragile, {p} risk at most each', back_sick: 'Came back sick',
      p_all: 'Nobody is sick: prepare your remedies in advance.', p_sick: '{n} sick', p_stock: 'In stock: {n} / {m}', p_treats: 'Heals', p_pick: 'Which remedy?', p_go: 'Prepare', p_ask: 'Prepare {r} for {cost}? Time: {t}.', p_works: 'Preparing: {t}', p_ready: 'Remedy ready!', p_take: 'Collect ×{n}', p_got: '+{n} {r}', p_full: 'You already have {m}, the maximum.', p_off: 'This recipe is paused.', p_closed: 'The Pharmacy is closed for now.', p_mine: 'See my {DIGLINGS}', p_help: 'One remedy at a time. It progresses even offline, then waits for you with no time limit. To heal: open the sick one\'s sheet. Each remedy treats three types.',
      e_sick: 'This {DIGLING} is sick: heal it or let it recover.', e_train_sick: 'This {DIGLING} is sick: heal it or let it recover. Nothing was charged.', e_not_sick: 'This {DIGLING} is already fine. Nothing was charged.', e_wrong_remedy: 'This remedy doesn\'t treat this illness. Nothing was charged.', e_no_remedy: 'You don\'t have the right remedy.', e_pharmacy_required: 'Build your Pharmacy first.', e_pharmacy_busy: 'A remedy is already being prepared. Nothing was charged.', e_pharmacy_full: 'You already have the maximum of this remedy. Nothing was charged.', e_pharmacy_empty: 'This remedy was already collected.', e_pharmacy_wait: 'The remedy isn\'t ready yet.', e_pharmacy_off: 'The Pharmacy is closed for now.', e_net: 'No connection: try again.' },
    nl: { title: 'Klimaat van vandaag', weak: 'Kwetsbaar type: {t}', none: 'Voorlopig geen kans op ziekte.', tomorrow: 'Morgen', change: 'Verandert over {t}', what: 'Een {DIGLING} van dit type kan ziek terugkomen van een gewone verzamel- of ontdekkingstocht: hoogstens {p}, minder als hij weerstand heeft. Buit, XP en energie veranderen niet.',
      cure: 'Een zieke geneest vanzelf in {t}, ook offline. Een remedie van de Apotheek geneest hem meteen.', fresh: 'Je volgende {n} tochten zijn zonder risico.', fresh1: 'Je volgende tocht is zonder risico.',
      sick: 'Ziek', heals: 'geneest vanzelf over {t}', from: 'Oorzaak: {c}', heal: 'Genezen', healing: 'Bezig…', make: 'Een remedie maken', need: 'Remedie: {r}', have: '{r} (je hebt er {n})', cured: 'Genezen!', cured_by: 'Genezen met een remedie', over: 'Genezen sinds',
      resist: 'Weerstand tegen ziekte', parts: 'soort {a} · individu {b} · niveau {c}', risk: '{c}: {p} risico per tocht', risk_no: 'Vandaag geen risico', risk_new: 'Vandaag kwetsbaar, maar je eerste tochten zijn beschermd', risk_had: 'Vandaag al ziek geweest: geen risico meer', later: 'Hij kan weer op pad als hij genezen is.',
      pick: 'risico {p}', pick_1: '{c}: {p} kans om ziek terug te komen', pick_n: '{c}: {n} kwetsbaar, hoogstens {p} risico elk', back_sick: 'Ziek teruggekomen',
      p_all: 'Niemand is ziek: maak je remedies op voorhand.', p_sick: '{n} ziek', p_stock: 'In voorraad: {n} / {m}', p_treats: 'Geneest', p_pick: 'Welke remedie?', p_go: 'Maken', p_ask: '{r} maken voor {cost}? Duur: {t}.', p_works: 'In bereiding: {t}', p_ready: 'Remedie klaar!', p_take: 'Ophalen ×{n}', p_got: '+{n} {r}', p_full: 'Je hebt er al {m}, het maximum.', p_off: 'Dit recept is gepauzeerd.', p_closed: 'De Apotheek is nu gesloten.', p_mine: 'Mijn {DIGLINGS} bekijken', p_help: 'Eén remedie tegelijk. De bereiding loopt ook offline door en wacht daarna zonder tijdslimiet. Genezen: open de fiche van de zieke. Elke remedie geneest drie types.',
      e_sick: 'Deze {DIGLING} is ziek: genees hem of laat hem herstellen.', e_train_sick: 'Deze {DIGLING} is ziek: genees hem of laat hem herstellen. Er is niets aangerekend.', e_not_sick: 'Deze {DIGLING} is al gezond. Er is niets aangerekend.', e_wrong_remedy: 'Deze remedie geneest deze ziekte niet. Er is niets aangerekend.', e_no_remedy: 'Je hebt de juiste remedie niet.', e_pharmacy_required: 'Bouw eerst je Apotheek.', e_pharmacy_busy: 'Er is al een remedie in bereiding. Er is niets aangerekend.', e_pharmacy_full: 'Je hebt al het maximum van deze remedie. Er is niets aangerekend.', e_pharmacy_empty: 'Deze remedie is al opgehaald.', e_pharmacy_wait: 'De remedie is nog niet klaar.', e_pharmacy_off: 'De Apotheek is nu gesloten.', e_net: 'Geen verbinding: probeer opnieuw.' },
    es: { title: 'Clima del día', weak: 'Tipo frágil: {t}', none: 'Ningún riesgo de enfermedad por ahora.', tomorrow: 'Mañana', change: 'Cambia en {t}', what: 'Un {DIGLING} de este tipo puede volver enfermo de una recolección normal o de un descubrimiento: {p} como máximo, menos si es resistente. Su botín, su XP y su energía no cambian.',
      cure: 'Un enfermo se cura solo en {t}, incluso sin conexión. Un remedio de la Farmacia lo cura al momento.', fresh: 'Tus próximas {n} salidas no tienen riesgo.', fresh1: 'Tu próxima salida no tiene riesgo.',
      sick: 'Enfermo', heals: 'se cura solo en {t}', from: 'Causa: {c}', heal: 'Curar', healing: 'Curando…', make: 'Preparar un remedio', need: 'Remedio: {r}', have: '{r} (tienes {n})', cured: '¡Curado!', cured_by: 'Curado con un remedio', over: 'Curado desde',
      resist: 'Resistencia a enfermedades', parts: 'especie {a} · individuo {b} · nivel {c}', risk: '{c}: {p} de riesgo por salida', risk_no: 'Ningún riesgo hoy', risk_new: 'Frágil hoy, pero tus primeras salidas están protegidas', risk_had: 'Ya ha enfermado hoy: ningún riesgo más', later: 'Podrá volver a salir cuando se cure.',
      pick: 'riesgo {p}', pick_1: '{c}: {p} de riesgo de volver enfermo', pick_n: '{c}: {n} frágil(es), {p} de riesgo como máximo cada uno', back_sick: 'Ha vuelto enfermo',
      p_all: 'Nadie está enfermo: prepara tus remedios con antelación.', p_sick: '{n} enfermo(s)', p_stock: 'En reserva: {n} / {m}', p_treats: 'Cura', p_pick: '¿Qué remedio preparar?', p_go: 'Preparar', p_ask: '¿Preparar {r} por {cost}? Duración: {t}.', p_works: 'Preparando: {t}', p_ready: '¡Remedio listo!', p_take: 'Recoger ×{n}', p_got: '+{n} {r}', p_full: 'Ya tienes {m}, el máximo.', p_off: 'Esta receta está en pausa.', p_closed: 'La Farmacia está cerrada por ahora.', p_mine: 'Ver mis {DIGLINGS}', p_help: 'Un remedio a la vez. La preparación avanza incluso sin conexión y luego te espera sin límite de tiempo. Para curar: abre la ficha del enfermo. Cada remedio cura tres tipos.',
      e_sick: 'Este {DIGLING} está enfermo: cúralo o deja que se recupere.', e_train_sick: 'Este {DIGLING} está enfermo: cúralo o deja que se recupere. No se ha cobrado nada.', e_not_sick: 'Este {DIGLING} ya está bien. No se ha cobrado nada.', e_wrong_remedy: 'Este remedio no cura esta enfermedad. No se ha cobrado nada.', e_no_remedy: 'Te falta el remedio adecuado.', e_pharmacy_required: 'Construye primero tu Farmacia.', e_pharmacy_busy: 'Ya se está preparando un remedio. No se ha cobrado nada.', e_pharmacy_full: 'Ya tienes el máximo de este remedio. No se ha cobrado nada.', e_pharmacy_empty: 'Este remedio ya se ha recogido.', e_pharmacy_wait: 'El remedio aún no está listo.', e_pharmacy_off: 'La Farmacia está cerrada por ahora.', e_net: 'Sin conexión: inténtalo de nuevo.' },
    it: { title: 'Clima del giorno', weak: 'Tipo fragile: {t}', none: 'Nessun rischio di malattia per ora.', tomorrow: 'Domani', change: 'Cambia tra {t}', what: 'Un {DIGLING} di questo tipo può tornare malato da una raccolta ordinaria o da una scoperta: {p} al massimo, meno se è resistente. Bottino, XP ed energia non cambiano.',
      cure: 'Un malato guarisce da solo in {t}, anche offline. Un rimedio della Farmacia lo cura subito.', fresh: 'Le tue prossime {n} uscite sono senza rischio.', fresh1: 'La tua prossima uscita è senza rischio.',
      sick: 'Malato', heals: 'guarisce da solo tra {t}', from: 'Causa: {c}', heal: 'Cura', healing: 'Cura in corso…', make: 'Prepara un rimedio', need: 'Rimedio: {r}', have: '{r} (ne hai {n})', cured: 'Guarito!', cured_by: 'Guarito con un rimedio', over: 'Guarito dal',
      resist: 'Resistenza alle malattie', parts: 'specie {a} · individuo {b} · livello {c}', risk: '{c}: {p} di rischio per uscita', risk_no: 'Nessun rischio oggi', risk_new: 'Fragile oggi, ma le tue prime uscite sono protette', risk_had: 'Già malato oggi: nessun altro rischio', later: 'Potrà ripartire una volta guarito.',
      pick: 'rischio {p}', pick_1: '{c}: {p} di rischio di tornare malato', pick_n: '{c}: {n} fragile/i, {p} di rischio al massimo ciascuno', back_sick: 'Tornato malato',
      p_all: 'Nessun malato: prepara i rimedi in anticipo.', p_sick: '{n} malato/i', p_stock: 'In riserva: {n} / {m}', p_treats: 'Cura', p_pick: 'Quale rimedio preparare?', p_go: 'Prepara', p_ask: 'Preparare {r} per {cost}? Durata: {t}.', p_works: 'In preparazione: {t}', p_ready: 'Rimedio pronto!', p_take: 'Ritira ×{n}', p_got: '+{n} {r}', p_full: 'Ne hai già {m}, il massimo.', p_off: 'Questa ricetta è in pausa.', p_closed: 'La Farmacia è chiusa per ora.', p_mine: 'Vedi i miei {DIGLINGS}', p_help: 'Un rimedio alla volta. La preparazione avanza anche offline, poi ti aspetta senza limiti di tempo. Per curare: apri la scheda del malato. Ogni rimedio cura tre tipi.',
      e_sick: 'Questo {DIGLING} è malato: curalo o lascialo guarire.', e_train_sick: 'Questo {DIGLING} è malato: curalo o lascialo guarire. Nulla è stato addebitato.', e_not_sick: 'Questo {DIGLING} sta già bene. Nulla è stato addebitato.', e_wrong_remedy: 'Questo rimedio non cura questa malattia. Nulla è stato addebitato.', e_no_remedy: 'Ti manca il rimedio giusto.', e_pharmacy_required: 'Costruisci prima la Farmacia.', e_pharmacy_busy: 'Un rimedio è già in preparazione. Nulla è stato addebitato.', e_pharmacy_full: 'Hai già il massimo di questo rimedio. Nulla è stato addebitato.', e_pharmacy_empty: 'Questo rimedio è già stato ritirato.', e_pharmacy_wait: 'Il rimedio non è ancora pronto.', e_pharmacy_off: 'La Farmacia è chiusa per ora.', e_net: 'Connessione assente: riprova.' },
  };
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(k, v = {}) {
    let s = (TXT[lang()] || TXT.en)[k] ?? TXT.fr[k] ?? k;
    s = typeof DigNaming !== 'undefined' ? DigNaming.apply(s, lang()) : s.replace(/\{DIGLINGS\}/g, 'Diglings').replace(/\{DIGLING\}/g, 'Digling');
    return s.replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  }
  /** Message d'un refus du serveur lié aux maladies ou aux remèdes, ou null. */
  const err = code => (code && TXT.fr[`e_${code}`] ? tr(`e_${code}`) : null);
  const loc = o => (o && (o[lang()] || o.en || o.fr)) || '';
  const num = (n, d = 0) => Number(n || 0).toLocaleString(lang(), { maximumFractionDigits: d });
  const pct = p => `${num(p, 1)}${lang() === 'fr' || lang() === 'es' ? '\u00a0' : ''}%`;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const hide = n => { n.setAttribute('aria-hidden', 'true'); return n; };
  const dur = ms => DigCreatures.dur(Math.max(0, ms));
  const pic = (x, cls) => { const s = hide(el('span', cls)); if (x && x.image) { const i = el('img'); i.src = x.image; i.alt = ''; i.onerror = () => i.replaceWith(x.icon || ''); s.appendChild(i); } else s.textContent = (x && x.icon) || ''; return s; };
  const typeName = t => `${t.icon ? `${t.icon}\u00a0` : ''}${loc(t.names)}`;
  const reqId = () => { try { return crypto.randomUUID().replace(/-/g, ''); } catch (_) { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; } };

  // ── Climat du jour ──
  let _open = false;   // déplié : gardé d'un écran à l'autre
  /** Vues reçues : l'heure de réception, pour décompter sans lire l'horloge du téléphone. */
  const _seen = new WeakMap(), since = v => { if (!_seen.has(v)) _seen.set(v, performance.now()); return performance.now() - _seen.get(v); };
  const changesIn = v => Math.max(0, v.changesInMs - since(v));
  function bar(v) {
    if (!v) return null;
    const d = el('details', 'clm'), s = el('summary', 'clm-now'), t = el('span', 'clm-txt'), more = el('div', 'clm-more'), next = el('p', 'clm-next'), left = el('small'); since(v);
    d.open = _open; d.addEventListener('toggle', () => { _open = d.open; });
    t.append(el('b', null, loc(v.today.names)), el('small', null, v.risk ? tr('weak', { t: typeName(v.today.type) }) : tr('none')));
    s.append(pic(v.today, 'clm-pic'), t, hide(el('span', 'clm-i', 'ⓘ'))); s.setAttribute('aria-label', `${tr('title')} : ${loc(v.today.names)}. ${v.risk ? tr('weak', { t: loc(v.today.type.names) }) : tr('none')}`);
    const p = x => el('p', null, x);
    if (v.risk) { more.append(p(`${loc(v.today.why)} ${tr('what', { p: pct(v.maxPct) })}`), p(tr('cure', { t: dur(v.healMinutes * 60_000) }))); if (v.newcomerLeft > 0) more.appendChild(el('p', 'clm-ok', `🛡️ ${v.newcomerLeft === 1 ? tr('fresh1') : tr('fresh', { n: num(v.newcomerLeft) })}`)); }
    const w = el('span', 'clm-txt'); w.append(el('b', null, `${tr('tomorrow')} : ${loc(v.tomorrow.names)}`), el('span', null, tr('weak', { t: typeName(v.tomorrow.type) })), left); next.append(pic(v.tomorrow, 'clm-pic is-small'), w); more.appendChild(next);
    left.dataset.clm = '1'; left.textContent = tr('change', { t: dur(changesIn(v)) });
    const clock = setInterval(() => { if (!left.isConnected) { if (d.dataset.on) clearInterval(clock); return; } d.dataset.on = '1'; if (d.open) left.textContent = tr('change', { t: dur(changesIn(v)) }); }, 1000);
    d.append(s, more); return d;
  }

  // ── Fiche : résistance et risque du jour ──
  const signed = n => (n > 0 ? `+${num(n, 1)}` : num(n, 1));
  function line(health, v) {
    if (!health || !v) return null;
    const r = health.resist, p = el('p', 'clm-line'), safe = health.pct > 0 ? '' : health.safe === 'new' ? 'risk_new' : health.safe === 'had' ? 'risk_had' : 'risk_no';
    p.append(hide(el('span', null, '🩺')), el('span', null, `${tr('resist')} : `), el('b', null, num(r.value, 1)), el('small', null, tr('parts', { a: num(r.species, 1), b: signed(r.own), c: signed(r.level) })),
      el('small', health.pct > 0 ? 'is-warn' : 'is-ok', safe ? tr(safe) : tr('risk', { c: loc(v.today.names), p: pct(health.pct) })));
    return p;
  }
  /** Avant l'envoi : risque réel de la sélection, ou null. `list` : santés des Diglings choisis. */
  function pickNote(list, v) {
    const f = (list || []).filter(h => h && h.pct > 0); if (!f.length || !v) return null;
    const n = el('p', 'clm-warn'), max = Math.max(...f.map(h => h.pct));
    n.append(pic(v.today, 'clm-pic is-small'), el('span', null, list.length === 1 ? tr('pick_1', { c: loc(v.today.names), p: pct(max) }) : tr('pick_n', { c: loc(v.today.names), n: num(f.length), p: pct(max) }))); return n;
  }

  // ── Maladie et soin ──
  const _keys = new Map();   // même clé tant que la même demande n'a pas eu de réponse : jamais deux remèdes consommés
  /** Donne le remède. Rend la réponse du serveur ({ ok, data }), ou null sans réseau. */
  async function heal(uuid, remedy) {
    const k = `${uuid}:${remedy}`; if (!_keys.has(k)) _keys.set(k, reqId());
    let r = null; try { r = await _apiFetch('POST', '/api/creatures/heal?compact=1', { creatureUuid: uuid, remedy, requestId: _keys.get(k) }); } catch (_) { r = null; }
    if (r) _keys.delete(k);
    return r;
  }
  const canBuild = () => typeof DigVillage !== 'undefined' && DigVillage.goTo && DigVillage.isAllowed();
  /**
   * Maladie en cours : `s` = vue du serveur (illness), `end` = échéance en heure du téléphone. `done(r)` après la réponse du serveur ; `leave()` avant d'aller à la Pharmacie.
   */
  function care(s, uuid, { end, done, leave } = {}) {
    const box = el('section', 'clm-care'), head = el('div', 'clm-care-h'), t = el('span', 'clm-txt'), left = el('small'), until = end ?? Date.now() + s.leftMs, r = s.remedy, own = r ? r.owned || 0 : 0;
    const show = () => { left.textContent = tr('heals', { t: dur(until - Date.now()) }); }; show();
    t.append(el('b', null, `🤒 ${loc(s.names)}`), el('small', null, tr('from', { c: loc(s.cause) })), left); head.append(pic(s, 'clm-pic'), t); box.appendChild(head);
    const msg = el('p', 'clm-msg'); msg.setAttribute('role', 'status');
    if (r) {
      const row = el('div', 'clm-rem'); row.append(pic(r, 'clm-pic is-small'), el('span', null, own ? tr('have', { r: loc(r.names), n: num(own) }) : tr('need', { r: loc(r.names) }))); box.appendChild(row);
      const b = el('button', `btn ${own ? 'btn-primary' : 'btn-secondary'} clm-go`, own ? tr('heal') : tr('make')); b.type = 'button'; b.dataset.k = 'heal';
      if (own) b.addEventListener('click', async () => {
        b.disabled = true; b.textContent = tr('healing'); const x = await heal(uuid, r.id);
        if (x && x.ok) { box.classList.add('is-cured'); box.replaceChildren(el('p', 'clm-cured', `✨ ${tr('cured')}`)); box.setAttribute('role', 'status'); setTimeout(() => done && done(x), 900); return; }
        b.disabled = false; b.textContent = tr('heal'); msg.textContent = x ? err(x.data && x.data.code) || (x.data && x.data.error) || tr('e_net') : tr('e_net');
        if (x && done && ['not_sick', 'no_remedy'].includes(x.data && x.data.code)) setTimeout(() => done(x), 1500);
      }); else if (canBuild()) b.addEventListener('click', () => { if (leave) leave(); DigVillage.goTo('pharmacie'); });
      if (own || canBuild()) box.appendChild(b);
    }
    box.appendChild(msg);
    let on = false; const clock = setInterval(() => { if (!left.isConnected) { if (on) clearInterval(clock); return; } on = true; show(); }, 1000);
    return box;
  }
  /** Retour et historique : ce qui est arrivé à cette sortie, soignable sur place tant que la maladie dure. */
  function tripNote(s, uuid, opts) {
    if (s.leftMs > 0 && opts) { const b = care(s, uuid, opts); b.querySelector('.clm-txt b').textContent = `🤒 ${tr('back_sick')} : ${loc(s.names)}`; return b; }
    return el('p', 'trp-line', `🤒 ${tr('back_sick')} : ${loc(s.names)}${s.leftMs > 0 ? ` · ${tr('heals', { t: dur(s.leftMs) })}` : s.by === 'remedy' ? ` · ${tr('cured_by')}` : ''}`);
  }
  return { bar, line, care, tripNote, pickNote, heal, say: tr, err, pct, changesIn, _txt: TXT };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigClimate;
