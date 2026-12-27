/**
 * bombs.js — Bombes spécialisées (#146, GO du propriétaire du 17/12/2026).
 *
 * Rayon « 💣 Bombes » de la Boutique (acheter : quantité, total, CONFIRMATION) et icône ronde à côté du bloc (utiliser :
 * MAINTIEN de 2 secondes (#151, GO du 19/12 ; 3 s le 17/12 23:38) avec progression sur le bloc ; grisée sans stock compatible → Boutique). Une bombe détruit d'un coup le bloc affiché s'il est compatible (liste de matériaux par bombe, réglée
 * par le serveur) : le joueur reçoit le matériau du bloc et descend d'un mètre, SANS pièces ; le bloc n'est jamais
 * compté comme manuel. C'est le SERVEUR qui vérifie et débite ; ce module affiche et transmet. Pas de revente ni
 * d'échange de bombes.
 * #179 : sur un bloc légendaire, fenêtre de confirmation OBLIGATOIRE à la fin du maintien (le serveur l'exige avant tout débit).
 */
const DigBombs = (() => {
  'use strict';
  const TXT = {
    fr: {
      hold_aria: '{b} ×{n} : maintiens 2 secondes pour faire exploser {m}', hold_hint: 'Maintiens 2 s', hold_cancel: 'Explosion annulée : rien n\'a été débité.',
      off_aria: 'Aucune bombe en stock pour {m} : ouvrir la boutique des bombes', off_none: 'Les bombes ne servent pas sur ce bloc : ouvrir la boutique des bombes',
      title: 'Bombes', intro: 'Une bombe détruit d\'un coup le bloc affiché, quels que soient ses PV, s\'il fait partie de ses matériaux. Tu reçois le matériau du bloc et tu descends d\'un mètre, sans pièces. Le bloc ne compte pas comme cassé à la main. Pas de revente ni d\'échange. Bloc sous une rune : la bombe doit aussi détruire son matériau d\'origine.',
      origin_m: '{m} (à l\'origine : {o})', origin_flash: 'Rune active : à l\'origine, ce bloc est « {o} ». Il faut une bombe qui détruit aussi ce matériau.',
      e_incompatible_origin: 'Cette bombe ne détruit pas le matériau d\'origine de ce bloc transformé : rien n\'a été débité.',
      intro_short: 'Une bombe détruit d\'un coup le bloc qui te résiste, s\'il fait partie de ses matériaux.',
      test: 'Bombes de TEST : aucune pièce débitée, le bloc n\'est pas vraiment détruit.', price: 'Prix', owned: 'Tu en as {n}', destroys: 'Détruit : {list}',
      buy: 'Acheter', qty: 'Quantité', total: 'Total', after: 'Après l\'achat : {c} pièces, et {s} bombe(s).', confirm: 'Confirmer l\'achat', cancel: 'Annuler',
      sending: 'Envoi…', coins: 'pièces', ok: 'Acheté : {q} × {b} pour {c} pièces.', ok_test: 'Achat de TEST : {q} × {b} (aurait coûté {c} pièces).',
      poor: 'Pièces insuffisantes pour cette quantité.', history: 'Mes derniers achats', empty: 'Aucune bombe disponible pour l\'instant.', loading: 'Chargement…',
      load_err: 'Impossible de charger les bombes.',
      used: 'BOUM ! {m} détruit par {b}.', used_test: 'Explosion de TEST : {m} aurait été détruit (bloc conservé).',
      resumed: 'Explosion reprise : {m} détruit par ta bombe.',
      err: 'L\'action a échoué.', e_net: 'Réseau indisponible : réessaie, rien ne sera débité deux fois.', e_price_changed: 'Le prix vient de changer : vérifie-le et confirme à nouveau.',
      e_insufficient_coins: 'Pièces insuffisantes.', e_item_disabled: 'Cette bombe est suspendue.', e_no_bomb: 'Tu n\'as pas cette bombe.',
      e_no_save: 'Joue d\'abord quelques blocs pour avoir une sauvegarde.', e_incompatible: 'Cette bombe ne peut pas détruire ce bloc : rien n\'a été débité.',
      e_not_material: 'Les bombes ne servent pas sur ce bloc (coffre, bloc festif…) : rien n\'a été débité.', e_block_mismatch: 'Le bloc a changé : réessaie sur le bloc affiché.',
      e_already_bombed: 'Une bombe a déjà détruit ce bloc.', e_pvp_busy: 'Duel en cours : les bombes attendent la fin de ta manche.',
      e_antibot_hold: 'Vérification en cours : les bombes attendent.', e_busy: 'Attends la fin de l\'action en cours.',
      lg_title: 'Bloc légendaire', lg_text: 'Es-tu sûr de vouloir utiliser une bombe sur ce bloc légendaire ? Le détruire avec une bombe t\'empêche de trouver un œuf.',
      lg_egg: 'Miné à la main, ce bloc aurait {p} % de chance de te donner un œuf fossile.', lg_keep: 'Continuer à miner', lg_use: 'Utiliser la bombe',
      lg_what: '{b} sur {m}', lg_cancelled: 'Bombe rangée : rien n\'a été débité.', lg_changed: 'Le bloc a changé : bombe rangée, rien n\'a été débité.',
      e_legendary_ack_expired: 'Confirmation expirée : le bloc est intact et rien n\'a été débité. Maintiens de nouveau la bombe.',
      e_legendary_ack_invalid: 'Cette confirmation ne vaut pas pour ce bloc : rien n\'a été débité.',
    },
    en: {
      hold_aria: '{b} ×{n}: hold 2 seconds to blow up {m}', hold_hint: 'Hold 2 s', hold_cancel: 'Blast cancelled: nothing was charged.',
      off_aria: 'No bomb in stock for {m}: open the bomb shop', off_none: 'Bombs don\'t work on this block: open the bomb shop',
      title: 'Bombs', intro: 'A bomb destroys the block on screen in one go, whatever its HP, if it is one of its materials. You get the block\'s material and go one metre down, without coins. The block doesn\'t count as broken by hand. Bombs can\'t be resold or traded. Block under a rune: the bomb must also destroy its original material.',
      origin_m: '{m} (originally: {o})', origin_flash: 'Rune active: this block was originally “{o}”. You need a bomb that also destroys that material.',
      e_incompatible_origin: 'This bomb can\'t destroy the original material of this transformed block: nothing was charged.',
      intro_short: 'A bomb blows up the block that resists you in one go, if it is one of its materials.',
      test: 'TEST bombs: no coins taken, the block isn\'t really destroyed.', price: 'Price', owned: 'You have {n}', destroys: 'Destroys: {list}',
      buy: 'Buy', qty: 'Quantity', total: 'Total', after: 'After buying: {c} coins, and {s} bomb(s).', confirm: 'Confirm purchase', cancel: 'Cancel',
      sending: 'Sending…', coins: 'coins', ok: 'Bought: {q} × {b} for {c} coins.', ok_test: 'TEST purchase: {q} × {b} (would have cost {c} coins).',
      poor: 'Not enough coins for this quantity.', history: 'My latest purchases', empty: 'No bombs available right now.', loading: 'Loading…',
      load_err: 'Couldn\'t load the bombs.',
      used: 'BOOM! {m} destroyed by {b}.', used_test: 'TEST blast: {m} would have been destroyed (block kept).',
      resumed: 'Blast resumed: {m} destroyed by your bomb.',
      err: 'The action failed.', e_net: 'Network unavailable: try again, nothing will be charged twice.', e_price_changed: 'The price just changed: check it and confirm again.',
      e_insufficient_coins: 'Not enough coins.', e_item_disabled: 'This bomb is paused.', e_no_bomb: 'You don\'t have this bomb.',
      e_no_save: 'Mine a few blocks first so you have a save.', e_incompatible: 'This bomb can\'t destroy this block: nothing was charged.',
      e_not_material: 'Bombs don\'t work on this block (chest, festive block…): nothing was charged.', e_block_mismatch: 'The block changed: try again on the block on screen.',
      e_already_bombed: 'A bomb already destroyed this block.', e_pvp_busy: 'Duel in progress: bombs wait until your round is over.',
      e_antibot_hold: 'Check in progress: bombs are on hold.', e_busy: 'Wait for the current action to finish.',
      lg_title: 'Legendary block', lg_text: 'Are you sure you want to use a bomb on this legendary block? Destroying it with a bomb stops you from finding an egg.',
      lg_egg: 'Mined by hand, this block would have a {p}% chance of giving you a fossil egg.', lg_keep: 'Keep mining', lg_use: 'Use the bomb',
      lg_what: '{b} on {m}', lg_cancelled: 'Bomb put away: nothing was charged.', lg_changed: 'The block changed: bomb put away, nothing was charged.',
      e_legendary_ack_expired: 'Confirmation expired: the block is intact and nothing was charged. Hold the bomb again.',
      e_legendary_ack_invalid: 'This confirmation isn\'t valid for this block: nothing was charged.',
    },
    nl: {
      hold_aria: '{b} ×{n}: houd 2 seconden ingedrukt om {m} op te blazen', hold_hint: 'Houd 2 s', hold_cancel: 'Ontploffing geannuleerd: er is niets afgeschreven.',
      off_aria: 'Geen bom op voorraad voor {m}: open de bommenwinkel', off_none: 'Bommen werken niet op dit blok: open de bommenwinkel',
      title: 'Bommen', intro: 'Een bom vernietigt het getoonde blok in één keer, hoeveel HP het ook heeft, als het bij zijn materialen hoort. Je krijgt het materiaal van het blok en zakt één meter, zonder munten. Het blok telt niet als met de hand gebroken. Bommen kun je niet verkopen of ruilen. Blok onder een rune: de bom moet ook het oorspronkelijke materiaal vernietigen.',
      origin_m: '{m} (oorspronkelijk: {o})', origin_flash: 'Rune actief: dit blok was oorspronkelijk ‘{o}’. Je hebt een bom nodig die ook dat materiaal vernietigt.',
      e_incompatible_origin: 'Deze bom kan het oorspronkelijke materiaal van dit veranderde blok niet vernietigen: er is niets afgeschreven.',
      intro_short: 'Een bom blaast het blok dat je tegenhoudt in één keer op, als het bij zijn materialen hoort.',
      test: 'TEST-bommen: er worden geen munten afgeschreven, het blok wordt niet echt vernietigd.', price: 'Prijs', owned: 'Je hebt er {n}', destroys: 'Vernietigt: {list}',
      buy: 'Kopen', qty: 'Aantal', total: 'Totaal', after: 'Na de aankoop: {c} munten, en {s} bom(men).', confirm: 'Aankoop bevestigen', cancel: 'Annuleren',
      sending: 'Verzenden…', coins: 'munten', ok: 'Gekocht: {q} × {b} voor {c} munten.', ok_test: 'TEST-aankoop: {q} × {b} (zou {c} munten kosten).',
      poor: 'Niet genoeg munten voor dit aantal.', history: 'Mijn laatste aankopen', empty: 'Momenteel geen bommen beschikbaar.', loading: 'Laden…',
      load_err: 'Bommen konden niet geladen worden.',
      used: 'BOEM! {m} vernietigd door {b}.', used_test: 'TEST-ontploffing: {m} zou vernietigd zijn (blok blijft).',
      resumed: 'Ontploffing hervat: {m} vernietigd door je bom.',
      err: 'De actie is mislukt.', e_net: 'Netwerk niet beschikbaar: probeer opnieuw, niets wordt dubbel afgeschreven.', e_price_changed: 'De prijs is net veranderd: controleer en bevestig opnieuw.',
      e_insufficient_coins: 'Niet genoeg munten.', e_item_disabled: 'Deze bom is gepauzeerd.', e_no_bomb: 'Je hebt deze bom niet.',
      e_no_save: 'Hak eerst een paar blokken zodat je een opslag hebt.', e_incompatible: 'Deze bom kan dit blok niet vernietigen: er is niets afgeschreven.',
      e_not_material: 'Bommen werken niet op dit blok (kist, feestblok…): er is niets afgeschreven.', e_block_mismatch: 'Het blok is veranderd: probeer opnieuw op het getoonde blok.',
      e_already_bombed: 'Dit blok is al door een bom vernietigd.', e_pvp_busy: 'Duel bezig: bommen wachten tot je ronde voorbij is.',
      e_antibot_hold: 'Controle bezig: bommen wachten.', e_busy: 'Wacht tot de huidige actie klaar is.',
      lg_title: 'Legendarisch blok', lg_text: 'Weet je zeker dat je een bom wilt gebruiken op dit legendarische blok? Als je het met een bom vernietigt, kun je geen ei vinden.',
      lg_egg: 'Met de hand gehakt zou dit blok {p} % kans geven op een fossiel ei.', lg_keep: 'Verder hakken', lg_use: 'Bom gebruiken',
      lg_what: '{b} op {m}', lg_cancelled: 'Bom opgeborgen: er is niets afgeschreven.', lg_changed: 'Het blok is veranderd: bom opgeborgen, er is niets afgeschreven.',
      e_legendary_ack_expired: 'Bevestiging verlopen: het blok is intact en er is niets afgeschreven. Houd de bom opnieuw ingedrukt.',
      e_legendary_ack_invalid: 'Deze bevestiging geldt niet voor dit blok: er is niets afgeschreven.',
    },
    es: {
      hold_aria: '{b} ×{n}: mantén 2 segundos para hacer explotar {m}', hold_hint: 'Mantén 2 s', hold_cancel: 'Explosión cancelada: no se ha cobrado nada.',
      off_aria: 'No tienes bombas para {m}: abrir la tienda de bombas', off_none: 'Las bombas no sirven en este bloque: abrir la tienda de bombas',
      title: 'Bombas', intro: 'Una bomba destruye de golpe el bloque en pantalla, tenga los PV que tenga, si es uno de sus materiales. Recibes el material del bloque y bajas un metro, sin monedas. El bloque no cuenta como roto a mano. Las bombas no se revenden ni se intercambian. Bloque bajo una runa: la bomba también debe destruir su material original.',
      origin_m: '{m} (original: {o})', origin_flash: 'Runa activa: en origen, este bloque es «{o}». Necesitas una bomba que también destruya ese material.',
      e_incompatible_origin: 'Esta bomba no puede destruir el material original de este bloque transformado: no se ha cobrado nada.',
      intro_short: 'Una bomba hace saltar de golpe el bloque que se te resiste, si es uno de sus materiales.',
      test: 'Bombas de PRUEBA: no se cobra ninguna moneda, el bloque no se destruye de verdad.', price: 'Precio', owned: 'Tienes {n}', destroys: 'Destruye: {list}',
      buy: 'Comprar', qty: 'Cantidad', total: 'Total', after: 'Tras la compra: {c} monedas, y {s} bomba(s).', confirm: 'Confirmar la compra', cancel: 'Cancelar',
      sending: 'Enviando…', coins: 'monedas', ok: 'Comprado: {q} × {b} por {c} monedas.', ok_test: 'Compra de PRUEBA: {q} × {b} (habría costado {c} monedas).',
      poor: 'Monedas insuficientes para esta cantidad.', history: 'Mis últimas compras', empty: 'No hay bombas disponibles por ahora.', loading: 'Cargando…',
      load_err: 'No se pudieron cargar las bombas.',
      used: '¡BUM! {m} destruido por {b}.', used_test: 'Explosión de PRUEBA: {m} habría sido destruido (bloque conservado).',
      resumed: 'Explosión retomada: {m} destruido por tu bomba.',
      err: 'La acción ha fallado.', e_net: 'Red no disponible: vuelve a intentarlo, nada se cobrará dos veces.', e_price_changed: 'El precio acaba de cambiar: revísalo y confirma de nuevo.',
      e_insufficient_coins: 'Monedas insuficientes.', e_item_disabled: 'Esta bomba está en pausa.', e_no_bomb: 'No tienes esta bomba.',
      e_no_save: 'Pica primero unos bloques para tener una partida guardada.', e_incompatible: 'Esta bomba no puede destruir este bloque: no se ha cobrado nada.',
      e_not_material: 'Las bombas no sirven en este bloque (cofre, bloque festivo…): no se ha cobrado nada.', e_block_mismatch: 'El bloque ha cambiado: vuelve a intentarlo en el bloque en pantalla.',
      e_already_bombed: 'Una bomba ya destruyó este bloque.', e_pvp_busy: 'Duelo en curso: las bombas esperan al final de tu ronda.',
      e_antibot_hold: 'Comprobación en curso: las bombas esperan.', e_busy: 'Espera a que termine la acción en curso.',
      lg_title: 'Bloque legendario', lg_text: '¿Seguro que quieres usar una bomba en este bloque legendario? Destruirlo con una bomba te impide encontrar un huevo.',
      lg_egg: 'Picado a mano, este bloque tendría un {p} % de probabilidad de darte un huevo fósil.', lg_keep: 'Seguir picando', lg_use: 'Usar la bomba',
      lg_what: '{b} en {m}', lg_cancelled: 'Bomba guardada: no se ha cobrado nada.', lg_changed: 'El bloque ha cambiado: bomba guardada, no se ha cobrado nada.',
      e_legendary_ack_expired: 'Confirmación caducada: el bloque está intacto y no se ha cobrado nada. Vuelve a mantener la bomba.',
      e_legendary_ack_invalid: 'Esta confirmación no vale para este bloque: no se ha cobrado nada.',
    },
  };
  const _lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(key, vars = {}) {
    const d = TXT[_lang()] || TXT.en;
    const s = d[key] ?? TXT.fr[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  }
  const num = n => Number(n || 0).toLocaleString(_lang());
  const coinsTxt = c => { try { if (typeof NumFmt !== 'undefined') return NumFmt.coinsExact(c, _lang()); } catch (_) {} return (Math.trunc(c) / 100).toFixed(2); };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function _type(id) { try { return typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; } catch (_) { return null; } }
  function matName(id) { const t = _type(id); try { if (t) return Blocks.displayName(t); } catch (_) {} return id; }
  function _blockId(block) { if (!block || !block.type) return ''; try { return Blocks.idOf(block.type); } catch (_) { return block.type.id || ''; } }
  function _reqId() {
    try { if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch (_) {}
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }

  let api = null, buyer = null, user = null, coinsNow = () => null, notify = null, onChange = null, openShop = null;
  let data = null, host = null, pending = null, flash = null, allowed = null, loadedAt = 0;

  function setDeps(d) {
    api = d.api || api; buyer = d.buyer || buyer; user = d.user || user;
    if (typeof d.coins === 'function') coinsNow = d.coins;
    if (typeof d.notify === 'function') notify = d.notify;
    if (typeof d.onChange === 'function') onChange = d.onChange;
    if (typeof d.openShop === 'function') openShop = d.openShop;
  }
  const _changed = () => { if (onChange) try { onChange(); } catch (_) {} };

  async function load() {
    if (!api) return null;
    let r = null;
    try { r = await api('GET', '/api/bombs'); } catch (_) { r = null; }
    if (r && r.ok && r.data) { data = r.data; allowed = true; loadedAt = Date.now(); _changed(); return data; }
    if (r && (r.status === 404 || r.status === 401)) { allowed = false; data = null; _changed(); return null; }
    data = null; return null;
  }
  async function access(apiFn) { if (apiFn) api = apiFn; if (allowed === null) await load(); return allowed === true; }

  const name = b => (b && b.names && (b.names[_lang()] || b.names.fr)) || (b && b.item) || '';
  const byId = id => (data && data.items ? data.items.find(b => b.item === id) : null);
  const ownedTotal = () => (data && data.items ? data.items.reduce((n, b) => n + (b.owned || 0), 0) : 0);
  /** Matériau d'origine d'un bloc transformé par une rune (#144) ; celui affiché sinon. */
  const _originId = block => (block && block.nature ? _blockId({ type: block.nature }) : _blockId(block));
  /** Bombe compatible avec le bloc ? Matériau affiché ET d'origine (#134, GO du 26/12). Affichage ; le serveur décide. */
  function compatible(b, block) {
    const id = _blockId(block);
    return !!b && !!id && !block.festiveId && Array.isArray(b.compat) && b.compat.includes(id) && b.compat.includes(_originId(block));
  }
  /** Rune : une bombe suffirait pour l'apparence du bloc mais pas pour son origine → explication en Boutique. */
  const _originBlocks = block => !!(data && block && block.nature) && data.items.some(b => compatible(b, { type: block.type }) && !compatible(b, block));
  /** Utilisation réelle déjà payée pour ce bloc (reprise après coupure) : { item, seq, depth } ou null. */
  const pendingUse = () => (data && data.pending ? data.pending : null);
  function clearPending() { if (data) data.pending = null; }
  /** Après une utilisation acceptée : stock local mis à jour. */
  function noteUsed(item, owned) {
    const b = byId(item);
    if (b && Number.isSafeInteger(owned)) b.owned = owned;
    _changed();
  }

  // ── Icône à côté du bloc : maintien de 2 secondes (#151, GO du propriétaire du 19/12 ; 3 s depuis le 17/12 23:38) ──
  // Toujours visible (bombes ouvertes à ce compte) : icône et quantité de la bombe choisie AUTOMATIQUEMENT, la moins
  // puissante compatible en stock (premier rang du barème). Grisée sans stock compatible : un toucher ouvre la Boutique
  // sur la bombe compatible la moins puissante. Avec stock : explosion seulement après un MAINTIEN continu de 2 s
  // (souris, toucher, Espace/Entrée). Progression affichée SUR LE BLOC (#151 : le pouce masque l'icône sur téléphone) —
  // remplissage vertical semi-transparent de bas en haut, synchronisé au maintien réel, sans masquer l'illustration ni
  // les PV (sous le bloc) — et, en secondaire, l'anneau de l'icône ; relâcher avant, sortir de l'icône, changement de
  // bloc ou perte du focus annulent sans rien débiter. Une seule explosion par maintien, aucune répétition, aucun menu
  // ni confirmation. Le serveur vérifie toujours le bloc, la compatibilité et débite de façon atomique et idempotente.
  const HOLD_MS = 2000;
  const RING_C = 2 * Math.PI * 27;
  let quick = null, lastBlock = null, quickBtn = null, parts = null, fillEl = null, hold = null, keyHeld = false, holdEndAt = 0, hintTimer = 0, globalWired = false;
  /** Bombes en stock compatibles avec ce bloc, dans l'ordre du barème (la moins puissante d'abord). */
  function usable(block) {
    if (allowed !== true || !data || !block) return [];
    return data.items.filter(b => b.owned > 0 && compatible(b, block));
  }
  /** Bombe utilisée par le maintien : la moins puissante compatible en stock (choix automatique documenté). */
  const pick = block => usable(block)[0] || null;
  /** Bombe à proposer en Boutique : la moins puissante compatible en vente (null : aucune bombe pour ce bloc). */
  function shopTarget(block) {
    if (!data || !block) return null;
    return data.items.find(b => b.enabled && compatible(b, block)) || data.items.find(b => compatible(b, block)) || null;
  }
  const _busy = () => !!(quick && quick.busy);

  function _wire() {
    if (parts && parts.btn === quickBtn) return;
    const b = quickBtn;
    b.textContent = '';
    b.removeAttribute('aria-expanded'); b.removeAttribute('aria-controls');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'bomb-quick-ring'); svg.setAttribute('viewBox', '0 0 58 58'); svg.setAttribute('aria-hidden', 'true');
    const track = document.createElementNS(ns, 'circle'); track.setAttribute('class', 'bomb-ring-track');
    const arc = document.createElementNS(ns, 'circle'); arc.setAttribute('class', 'bomb-ring-arc');
    for (const c of [track, arc]) { c.setAttribute('cx', '29'); c.setAttribute('cy', '29'); c.setAttribute('r', '27'); }
    arc.style.strokeDasharray = String(RING_C); arc.style.strokeDashoffset = String(RING_C);
    svg.append(track, arc);
    const ico = el('span', 'bomb-quick-ico', '💣'); ico.setAttribute('aria-hidden', 'true');
    const qty = el('span', 'bomb-quick-n', ''); qty.setAttribute('aria-hidden', 'true');
    const hint = el('span', 'bomb-quick-hint', ''); hint.setAttribute('role', 'status'); hint.setAttribute('aria-live', 'polite'); hint.hidden = true;
    b.append(svg, ico, qty, hint);
    parts = { btn: b, arc, ico, qty, hint };
    b.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (hold || !_canHold()) return;                 // grisée : le « click » ouvre la Boutique
      e.preventDefault();
      try { b.setPointerCapture(e.pointerId); } catch (_) {}
      _startHold('pointer', e.pointerId);
    });
    b.addEventListener('pointermove', e => { if (hold && hold.pointerId === e.pointerId && !_inside(e)) _cancelHold(true); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, e => { if (hold && hold.pointerId === e.pointerId) _cancelHold(true); });
    b.addEventListener('contextmenu', e => e.preventDefault());   // appui long mobile : pas de menu du navigateur
    b.addEventListener('keydown', e => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();                                // pas de « clic » clavier : seul le maintien compte
      if (e.repeat || keyHeld) return;
      keyHeld = true;
      if (_canHold()) _startHold('key', null);
      else if (!_busy()) _openShopFor();
    });
    b.addEventListener('keyup', e => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      keyHeld = false;
      if (hold && hold.kind === 'key') _cancelHold(true);
    });
    b.addEventListener('blur', () => { keyHeld = false; _cancelHold(false); });
    b.addEventListener('click', e => {
      e.preventDefault();
      if (_busy()) return;
      if (b.classList.contains('is-off')) { _openShopFor(); return; }
      if (!hold && Date.now() - holdEndAt > 700) _showHint(tr('hold_hint'));   // clic court (lecteur d'écran…) : rappel
    });
    if (!globalWired && typeof window !== 'undefined') {
      globalWired = true;
      window.addEventListener('blur', () => _cancelHold(false));
      document.addEventListener('visibilitychange', () => { if (document.hidden) _cancelHold(false); });
    }
  }
  function _inside(e) {
    const r = quickBtn.getBoundingClientRect(), m = 10;
    return e.clientX >= r.left - m && e.clientX <= r.right + m && e.clientY >= r.top - m && e.clientY <= r.bottom + m;
  }
  function _canHold() {
    const block = lastBlock;
    return !!quickBtn && !quickBtn.hidden && !_busy() && !lg && !!block && Number(block.hp) > 0 && !!pick(block);
  }
  /** Calque de progression posé sur le bloc (#151) : créé une fois dans #block, sans capter les clics de minage. */
  function _blockFill() {
    if (fillEl && fillEl.isConnected) return fillEl;
    if (typeof document === 'undefined') return null;
    const blockEl = document.getElementById('block');
    if (!blockEl) return null;
    fillEl = blockEl.querySelector('.bomb-hold-fill');
    if (!fillEl) {
      fillEl = el('span', 'bomb-hold-fill');
      fillEl.setAttribute('aria-hidden', 'true');
      fillEl.appendChild(el('span', 'bomb-hold-level'));
      blockEl.appendChild(fillEl);
    }
    return fillEl;
  }
  function _setRing(p) {
    if (!parts) return;
    parts.arc.style.strokeDashoffset = String(RING_C * (1 - p));
    quickBtn.style.setProperty('--hold', String(p));
    const f = _blockFill();
    if (f) {
      f.style.setProperty('--hold', String(p));
      f.classList.toggle('is-on', !!hold);
      const blk = f.parentElement;
      if (blk) { blk.classList.toggle('bomb-holding', !!hold); blk.style.setProperty('--bomb-hold', String(p)); }
    }
  }
  function _startHold(kind, pointerId) {
    const b = pick(lastBlock);
    if (!b) return;
    _hideHint();
    hold = { kind, pointerId, seq: lastBlock.seq, depth: lastBlock.depth, item: b.item, t0: Date.now(), timer: 0, raf: 0 };
    quickBtn.classList.add('is-holding');
    hold.timer = setTimeout(_holdDone, HOLD_MS);
    const tick = () => {
      if (!hold) return;
      const p = Math.min(1, (Date.now() - hold.t0) / HOLD_MS);
      _setRing(p);
      if (p < 1 && typeof requestAnimationFrame === 'function') hold.raf = requestAnimationFrame(tick);
    };
    tick();
  }
  function _clearHold() {
    if (!hold) return null;
    const h = hold;
    hold = null;
    clearTimeout(h.timer);
    if (h.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(h.raf);
    holdEndAt = Date.now();
    if (quickBtn) quickBtn.classList.remove('is-holding');
    _setRing(0);
    return h;
  }
  /** Maintien interrompu avant 2 s : rien n'est envoyé, rien n'est débité. */
  function _cancelHold(visible) {
    const h = _clearHold();
    if (!h || !visible) return;
    _showHint(Date.now() - h.t0 < 600 ? tr('hold_hint') : tr('hold_cancel'));
  }
  /** 2 s atteintes : UNE explosion, si le bloc, la bombe et le stock n'ont pas changé pendant le maintien. */
  function _holdDone() {
    const h = _clearHold();
    if (!h) return;
    const block = lastBlock, b = byId(h.item);
    if (!block || block.seq !== h.seq || block.depth !== h.depth || !(Number(block.hp) > 0) || !b || !(b.owned > 0) || !compatible(b, block)) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    _fire(b);
  }
  function _showHint(text) {
    if (!parts) return;
    clearTimeout(hintTimer);
    parts.hint.textContent = text;
    parts.hint.hidden = false;
    hintTimer = setTimeout(_hideHint, 2200);
  }
  function _hideHint() { clearTimeout(hintTimer); if (parts) { parts.hint.hidden = true; parts.hint.textContent = ''; } }
  /** Icône grisée : Boutique → Bombes, formulaire d'achat ouvert sur la bombe compatible la moins puissante (si elle existe). */
  function _openShopFor() {
    const t = shopTarget(lastBlock);
    const why = _originBlocks(lastBlock) ? tr('origin_flash', { o: matName(_originId(lastBlock)) }) : null;   // #134
    pending = t && t.enabled ? { item: t.item, qty: 1, why } : null;
    flash = pending ? null : why;
    if (openShop) openShop(t ? t.item : null);
  }

  function renderQuick(btn, block) {
    if (btn) quickBtn = btn;
    lastBlock = block || null;
    if (!quickBtn) return;
    _wire();
    if (hold && (!block || block.seq !== hold.seq || block.depth !== hold.depth)) _cancelHold(false);   // autre bloc : annulé sans débit
    if (lg && !lg.busy && (!block || block.seq !== lg.seq || block.depth !== lg.depth)) {   // #179 : Auto-Dig, autre appareil… → rangée
      _closeLegendary(); if (quick && !quick.busy) quick = null; _showHint(tr('lg_changed'));
    }
    if (quick && !quick.busy && (!block || quick.seq !== block.seq)) quick = null;
    if (allowed !== true || !data || !block) { _cancelHold(false); quickBtn.hidden = true; return; }
    const busy = _busy();
    const b = busy ? (byId(quick.item) || pick(block)) : pick(block);
    if (hold && (!b || b.item !== hold.item)) _cancelHold(false);
    const shown = matName(_blockId(block)), origin = matName(_originId(block));
    const mName = origin === shown ? shown : tr('origin_m', { m: shown, o: origin });
    quickBtn.hidden = false;
    _blockFill();                                         // calque de progression prêt sur le bloc (#151)
    quickBtn.classList.toggle('is-off', !b);
    quickBtn.classList.toggle('is-busy', busy);
    quickBtn.setAttribute('aria-disabled', String(busy));
    parts.ico.textContent = (b && b.icon) || '💣';
    parts.qty.hidden = !b;
    parts.qty.textContent = b ? num(b.owned) : '';
    const label = b ? tr('hold_aria', { b: name(b), n: num(b.owned), m: mName })
      : (shopTarget(block) ? tr('off_aria', { m: mName }) : tr('off_none'));
    quickBtn.setAttribute('aria-label', label);
    quickBtn.title = label;
    quickBtn.dataset.item = b ? b.item : '';
  }

  /** `ack` (#179) : jeton de confirmation « bloc légendaire » remis par le serveur, présenté une seule fois. */
  async function _fire(b, ack = null) {
    const block = lastBlock;
    if (!user || !block || _busy()) return;
    if (!quick || quick.seq !== block.seq || quick.item !== b.item) quick = { seq: block.seq, depth: block.depth, item: b.item };
    if (!quick.requestId) quick.requestId = _reqId();    // réseau coupé : même clé à la tentative suivante (jamais deux débits)
    quick.busy = true; _changed();
    let r = { ok: false, status: 0, data: null };
    try { r = await user({ item: b.item, requestId: quick.requestId, seq: quick.seq, depth: quick.depth, ...(ack ? { legendaryAck: ack } : {}) }); } catch (_) {}
    _closeLegendary();
    if (r && r.ok) {
      quick = null;
      noteUsed(b.item, r.data && r.data.owned);
      load().catch(() => {});
      return;
    }
    if (r && r.handled) { quick = null; _changed(); return; }
    if (!quick) return;
    quick.busy = false;
    const code = r && r.data && r.data.code;
    if (!ack && r && r.status === 409 && code === 'legendary_confirm' && r.data.ackToken) {   // #179 : rien débité, choix du joueur
      _openLegendary(b, r.data);
      _changed();
      return;
    }
    if (r && r.status) quick.requestId = null;           // refus définitif : nouvelle clé à la prochaine tentative
    if (notify) notify('💣', _errMsg(r), 'warning');
    if (r && r.status === 409) await load();
    _changed();
  }

  // ── #179 : avertissement obligatoire avant une bombe sur un bloc légendaire (GO du propriétaire du 25/12) ──
  // Le serveur a refusé la première demande (rien débité, bloc intact) et remis un jeton à usage unique. Vraie fenêtre
  // modale : le fond capte les touchers (un tap de minage ne la ferme pas et ne valide rien), « Continuer à miner » est
  // l'action par défaut (focus, Échap), « Utiliser la bombe » est séparée. Rangée sans débit si le bloc change (Auto-Dig,
  // autre appareil), à l'expiration du jeton ou à la déconnexion. Jamais mémorisée (« ne plus demander » impossible).
  let lg = null;   // { el, token, seq, depth, item, timer, busy }
  const lgOpen = () => !!lg;
  function _closeLegendary() {
    if (!lg) return;
    const box = lg;
    lg = null;
    clearTimeout(box.timer);
    if (box.el && box.el.parentNode) box.el.parentNode.removeChild(box.el);
    if (box.prevFocus && typeof box.prevFocus.focus === 'function' && box.prevFocus.isConnected) { try { box.prevFocus.focus({ preventScroll: true }); } catch (_) {} }
  }
  function _cancelLegendary(msgKey = 'lg_cancelled') {
    if (!lg || lg.busy) return;
    _closeLegendary();
    if (quick && !quick.busy) quick = null;              // rien n'a été débité : prochaine tentative = nouvelle demande
    _showHint(tr(msgKey));
    _changed();
  }
  function _openLegendary(b, d) {
    const block = lastBlock;
    if (typeof document === 'undefined' || !document.body || !block || block.seq !== d.seq || block.depth !== d.depth) return;
    _closeLegendary();
    const mName = matName(d.blockId || _blockId(block));
    const wrap = el('div', 'bomb-legend-modal');
    wrap.id = 'bomb-legend-modal';
    wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'bomb-legend-title'); wrap.setAttribute('aria-describedby', 'bomb-legend-text');
    const sheet = el('div', 'bomb-legend-sheet');
    const art = el('div', 'bomb-legend-art'); art.setAttribute('aria-hidden', 'true');
    const blk = el('span', 'bomb-legend-block');
    try { if (typeof IconLibrary !== 'undefined' && block.type) IconLibrary.render(blk, block.type); else blk.textContent = (block.type && block.type.icon) || '💎'; }
    catch (_) { blk.textContent = (block.type && block.type.icon) || '💎'; }
    const egg = el('span', 'bomb-legend-egg');
    const img = el('img'); img.src = 'assets/creatures/v1/oeuf-fossile-256.webp'; img.alt = ''; img.width = 64; img.height = 64; img.decoding = 'async';
    img.addEventListener('error', () => { img.remove(); egg.textContent = '🥚'; });
    egg.append(img, el('span', 'bomb-legend-no'));
    art.append(blk, el('span', 'bomb-legend-bomb', b.icon || '💣'), egg);
    const h = el('h2', 'bomb-legend-title', tr('lg_title')); h.id = 'bomb-legend-title';
    const p = el('p', 'bomb-legend-text', tr('lg_text')); p.id = 'bomb-legend-text';
    sheet.append(art, h, p);
    if (d.egg && Number(d.egg.chancePct) > 0) sheet.appendChild(el('p', 'bomb-legend-chance', tr('lg_egg', { p: Number(d.egg.chancePct).toLocaleString(_lang()) })));
    sheet.appendChild(el('p', 'bomb-legend-what', tr('lg_what', { b: `${b.icon || '💣'} ${name(b)}`, m: mName })));
    const keep = el('button', 'btn btn-primary bomb-legend-keep', tr('lg_keep')); keep.type = 'button';
    const use = el('button', 'btn bomb-legend-use', tr('lg_use')); use.type = 'button';
    keep.addEventListener('click', e => { e.stopPropagation(); _cancelLegendary(); });
    use.addEventListener('click', e => {
      e.stopPropagation();
      if (!lg || lg.busy) return;                                    // double clic : une seule demande
      const cur = lastBlock, bb = byId(lg.item);
      if (!cur || cur.seq !== lg.seq || cur.depth !== lg.depth || !(Number(cur.hp) > 0)) { _cancelLegendary('lg_changed'); return; }
      if (!bb || !(bb.owned > 0)) { _cancelLegendary(); return; }
      lg.busy = true; keep.disabled = true; use.disabled = true; use.textContent = tr('sending');
      _fire(bb, lg.token);
    });
    const btns = el('div', 'bomb-legend-actions'); btns.append(keep, use);
    sheet.appendChild(btns);
    wrap.appendChild(sheet);
    // Le fond capte tout : aucun tap ne traverse vers le bloc, aucun tap hors fenêtre ne la ferme ni ne valide
    for (const ev of ['pointerdown', 'pointerup', 'click', 'touchstart', 'mousedown']) wrap.addEventListener(ev, e => { e.stopPropagation(); }, { passive: ev === 'touchstart' });
    wrap.addEventListener('contextmenu', e => e.preventDefault());
    wrap.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); _cancelLegendary(); return; }
      if (e.key === 'Tab') {                                           // focus piégé dans la fenêtre
        const f = [keep, use].filter(x => !x.disabled);
        if (!f.length) { e.preventDefault(); return; }
        const i = f.indexOf(document.activeElement);
        e.preventDefault();
        f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
      }
    });
    const ttl = Math.max(5_000, Number(d.ttlMs) || 60_000);
    lg = { el: wrap, token: d.ackToken, seq: d.seq, depth: d.depth, item: d.item || b.item, busy: false,
      prevFocus: typeof document !== 'undefined' ? document.activeElement : null,
      timer: setTimeout(() => { if (lg && !lg.busy) _cancelLegendary('e_legendary_ack_expired'); }, Math.max(1_000, ttl - 2_000)) };
    document.body.appendChild(wrap);
    try { keep.focus({ preventScroll: true }); } catch (_) {}
  }

  function _errMsg(r) {
    const code = r && r.data && r.data.code;
    return !r || !r.status ? tr('e_net') : (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : (r.data && r.data.error) || tr('err'));
  }

  // ── Rayon de la Boutique ───────────────────────────────────────────────────────
  function _coins() { const c = coinsNow(); return Number.isSafeInteger(c) ? c : (data && Number.isSafeInteger(data.coinsCents) ? data.coinsCents : null); }

  async function render(container, deps = {}) {
    setDeps(deps);
    host = container;
    if (!host) return;
    if (allowed === false) { host.hidden = true; host.textContent = ''; return; }
    if (data && Date.now() - loadedAt > 20_000) data = null;
    if (!data) { host.hidden = false; host.textContent = ''; host.appendChild(el('p', 'mon-note muted', tr('loading'))); await load(); }
    if (host !== container) return;
    if (!data) { if (allowed === false) { host.hidden = true; host.textContent = ''; } else { host.textContent = ''; host.appendChild(el('p', 'mon-note muted', tr('load_err'))); } return; }
    _draw();
  }

  function _draw() {
    if (!host || !data) return;
    host.hidden = false;
    host.textContent = '';
    const box = el('div', 'matshop bombshop');
    if (data.sandbox) box.appendChild(el('p', 'previews-badge', tr('test')));
    box.appendChild(el('p', 'mon-note muted', tr('intro_short')));
    if (flash) box.appendChild(el('p', 'mon-msg matshop-flash', flash));
    if (!data.items.length) { box.appendChild(el('p', 'mon-note muted', tr('empty'))); host.appendChild(box); return; }
    const ul = el('ul', 'inv-list matshop-list');
    ul.setAttribute('aria-label', tr('title'));
    for (const it of data.items) {
      const li = el('li', `inv-row matshop-row bomb-shop-row${pending && pending.item === it.item ? ' is-target' : ''}`);
      li.dataset.item = it.item;
      const ico = el('span', 'mon-ico bomb-ico', it.icon || '💣');
      ico.setAttribute('aria-hidden', 'true');
      const info = el('span', 'matshop-info');
      const list = (it.compat || []).map(matName).join(', ');
      info.append(el('span', 'inv-name', name(it)),
        el('span', 'matshop-meta', `${tr('price')} ${coinsTxt(it.priceCents)}${it.owned ? ` · ${tr('owned', { n: num(it.owned) })}` : ''}`),
        el('span', 'matshop-meta bomb-compat', tr('destroys', { list })));
      li.append(ico, info);
      if (it.enabled) {
        const open = !!(pending && pending.item === it.item);
        const b = el('button', 'inv-sell matshop-buy', tr('buy')); b.type = 'button';
        b.setAttribute('aria-expanded', String(open));
        b.setAttribute('aria-label', `${tr('buy')} — ${name(it)}`);
        b.addEventListener('click', () => { pending = open ? null : { item: it.item, qty: 1 }; flash = null; _draw(); });
        li.appendChild(b);
      }
      ul.appendChild(li);
      if (pending && pending.item === it.item) { const f = el('li', 'inv-sell-li'); if (pending.why) f.appendChild(el('p', 'mon-note bomb-origin', pending.why)); f.appendChild(_buyForm(it)); ul.appendChild(f); }
    }
    box.appendChild(ul);
    box.appendChild(el('p', 'mon-note muted', tr('intro')));
    if (data.recent && data.recent.length) {
      const d = el('details', 'mon-hist');
      d.appendChild(el('summary', null, tr('history')));
      const hl = el('ul', 'mon-hist-list');
      for (const r of data.recent) hl.appendChild(el('li', null, `${num(r.qty)} × ${name(byId(r.item) || { item: r.item })} — ${coinsTxt(r.totalCents)} ${tr('coins')}`));
      d.appendChild(hl);
      box.appendChild(d);
    }
    host.appendChild(box);
    const f = host.querySelector('.matshop-form');
    if (f && pending && pending.scroll !== false) { pending.scroll = false; try { f.scrollIntoView({ block: 'nearest' }); } catch (_) {} }
  }

  function _buyForm(it) {
    const f = el('div', 'mon-form matshop-form');
    f.setAttribute('role', 'group'); f.setAttribute('aria-label', `${tr('buy')} — ${name(it)}`);
    if (data.sandbox) f.appendChild(el('p', 'mon-note muted', tr('test')));
    const coins = _coins();
    const affordable = data.sandbox || coins == null ? 100 : Math.floor(coins / it.priceCents);
    const max = Math.max(0, Math.min(100, affordable));
    const lab = el('label', 'mon-qty-lab', `${tr('qty')} `);
    const input = el('input', 'mon-qty-input'); input.type = 'number'; input.min = '1'; input.max = String(Math.max(1, max)); input.step = '1'; input.inputMode = 'numeric';
    input.value = String(Math.max(1, Math.min(pending.qty || 1, Math.max(1, max))));
    lab.appendChild(input);
    const quick = el('div', 'mon-quick');
    const total = el('p', 'mon-note inv-sell-total');
    const after = el('p', 'mon-note');
    const ok = el('button', 'btn btn-primary matshop-confirm', tr('confirm')); ok.type = 'button';
    const sync = () => {
      const q = Math.floor(Number(input.value) || 0);
      pending.qty = q;
      const cost = it.priceCents * q;
      total.textContent = q > 0 ? `${tr('total')} : ${coinsTxt(cost)} ${tr('coins')}` : '';
      const poor = !data.sandbox && coins != null && cost > coins;
      after.textContent = q > 0 ? (poor ? tr('poor') : tr('after', { c: data.sandbox || coins == null ? '—' : coinsTxt(coins - cost), s: num(it.owned + q) })) : '';
      after.classList.toggle('mon-msg', poor);
      ok.disabled = !(q >= 1 && q <= 100) || poor || !!pending.busy;
    };
    for (const q of [1, 5, 10]) {
      if (q > max) continue;
      const b = el('button', 'mon-chip', String(q)); b.type = 'button';
      b.addEventListener('click', () => { input.value = String(q); sync(); });
      quick.appendChild(b);
    }
    const no = el('button', 'btn mon-cancel', tr('cancel')); no.type = 'button'; no.dataset.navBack = '';
    no.addEventListener('click', () => { pending = null; _draw(); });
    ok.addEventListener('click', () => _sendBuy(it));
    input.addEventListener('input', sync);
    const btns = el('div', 'mon-actions'); btns.append(ok, no);
    f.append(lab, quick, total, after, btns);
    if (pending.msg) f.appendChild(el('p', 'mon-msg', pending.msg));
    sync();
    return f;
  }

  async function _sendBuy(it) {
    if (!pending || pending.busy) return;
    const q = Math.floor(Number(pending.qty) || 0);
    if (!(q >= 1 && q <= 100)) return;
    if (!pending.requestId || pending.sentQty !== q) { pending.requestId = _reqId(); pending.sentQty = q; }
    pending.busy = true; pending.msg = tr('sending'); _draw();
    const body = { item: it.item, qty: q, unitCents: it.priceCents, requestId: pending.requestId };
    let r = { ok: false, status: 0, data: null };
    try { r = buyer ? await buyer(body) : await api('POST', '/api/bombs/buy', body); } catch (_) {}
    if (r && r.ok) {
      const c = coinsTxt(r.data && Number.isSafeInteger(r.data.totalCents) ? r.data.totalCents : it.priceCents * q);
      flash = tr(r.data && r.data.sandbox ? 'ok_test' : 'ok', { q: num(q), b: name(it), c });
      pending = null;
      await load(); _draw();
      return;
    }
    if (r && r.handled) { pending = null; return; }
    if (!pending) return;
    pending.busy = false;
    pending.msg = _errMsg(r);
    if (r && r.status) pending.requestId = null;
    if (r && r.status === 409) { const keep = pending; await load(); pending = keep; }
    _draw();
  }

  /** Déconnexion / changement de compte : tout est oublié (rechargé au prochain compte). */
  function reset() { _clearHold(); _closeLegendary(); allowed = null; data = null; pending = null; flash = null; quick = null; _changed(); }
  const isOpen = () => allowed === true;
  const isSandbox = () => !!(data && data.sandbox);

  return { setDeps, access, load, reset, render, renderQuick, usable, pick, shopTarget, HOLD_MS, compatible, pendingUse, clearPending, noteUsed,
    isOpen, isSandbox, byId, name, matName, tr, lgOpen, _txt: TXT };
})();
if (typeof module !== 'undefined') module.exports = DigBombs;
