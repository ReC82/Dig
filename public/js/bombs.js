/**
 * bombs.js — Bombes spécialisées (#146, GO du propriétaire du 17/12/2026).
 *
 * Rayon « 💣 Bombes » de la Boutique (acheter : quantité, total, CONFIRMATION) et bouton sous le bloc (utiliser :
 * CONFIRMATION). Une bombe détruit d'un coup le bloc affiché s'il est compatible (liste de matériaux par bombe, réglée
 * par le serveur) : le joueur reçoit le matériau du bloc et descend d'un mètre, SANS pièces ; le bloc n'est jamais
 * compté comme manuel. C'est le SERVEUR qui vérifie et débite ; ce module affiche et transmet. Pas de revente ni
 * d'échange de bombes.
 */
const DigBombs = (() => {
  'use strict';
  const TXT = {
    fr: {
      quick_aria: 'Bombe : {n} utilisable(s) sur {m}', choose_title: 'Quelle bombe pour {m} ?', choose_body: 'Le bloc est détruit tout de suite : tu reçois 1 {m} et tu descends d\'un mètre, sans pièces.',
      dont_ask: 'Ne plus me demander de confirmer', pref_err: 'Préférence non enregistrée : réessaie plus tard.',
      set_confirm: 'Bombes : demander une confirmation avant chaque explosion', set_confirm_hint: 'Décoche pour faire exploser d\'un seul geste avec l\'icône à côté du bloc. Réglage de ton compte.',
      title: 'Bombes', intro: 'Une bombe détruit d\'un coup le bloc affiché, quels que soient ses PV, s\'il fait partie de ses matériaux. Tu reçois le matériau du bloc et tu descends d\'un mètre, sans pièces. Le bloc ne compte pas comme cassé à la main. Pas de revente ni d\'échange.',
      intro_short: 'Une bombe détruit d\'un coup le bloc qui te résiste, s\'il fait partie de ses matériaux.',
      test: 'Bombes de TEST : aucune pièce débitée, le bloc n\'est pas vraiment détruit.', price: 'Prix', owned: 'Tu en as {n}', destroys: 'Détruit : {list}',
      buy: 'Acheter', qty: 'Quantité', total: 'Total', after: 'Après l\'achat : {c} pièces, et {s} bombe(s).', confirm: 'Confirmer l\'achat', cancel: 'Annuler',
      sending: 'Envoi…', coins: 'pièces', ok: 'Acheté : {q} × {b} pour {c} pièces.', ok_test: 'Achat de TEST : {q} × {b} (aurait coûté {c} pièces).',
      poor: 'Pièces insuffisantes pour cette quantité.', history: 'Mes derniers achats', empty: 'Aucune bombe disponible pour l\'instant.', loading: 'Chargement…',
      load_err: 'Impossible de charger les bombes.',
      use: 'Faire exploser',
      use_title: 'Faire exploser {m} avec {b} ?',
      use_body: 'Le bloc est détruit tout de suite : tu reçois 1 {m} et tu descends d\'un mètre, sans pièces. Il te restera {r} {b}.',
      used: 'BOUM ! {m} détruit par {b}.', used_test: 'Explosion de TEST : {m} aurait été détruit (bloc conservé).',
      resumed: 'Explosion reprise : {m} détruit par ta bombe.',
      err: 'L\'action a échoué.', e_net: 'Réseau indisponible : réessaie, rien ne sera débité deux fois.', e_price_changed: 'Le prix vient de changer : vérifie-le et confirme à nouveau.',
      e_insufficient_coins: 'Pièces insuffisantes.', e_item_disabled: 'Cette bombe est suspendue.', e_no_bomb: 'Tu n\'as pas cette bombe.',
      e_no_save: 'Joue d\'abord quelques blocs pour avoir une sauvegarde.', e_incompatible: 'Cette bombe ne peut pas détruire ce bloc : rien n\'a été débité.',
      e_not_material: 'Les bombes ne servent pas sur ce bloc (coffre, bloc festif…) : rien n\'a été débité.', e_block_mismatch: 'Le bloc a changé : réessaie sur le bloc affiché.',
      e_already_bombed: 'Une bombe a déjà détruit ce bloc.', e_pvp_busy: 'Duel en cours : les bombes attendent la fin de ta manche.',
      e_antibot_hold: 'Vérification en cours : les bombes attendent.', e_busy: 'Attends la fin de l\'action en cours.',
    },
    en: {
      quick_aria: 'Bomb: {n} usable on {m}', choose_title: 'Which bomb for {m}?', choose_body: 'The block is destroyed right away: you get 1 {m} and go one metre down, without coins.',
      dont_ask: 'Don\'t ask me to confirm again', pref_err: 'Preference not saved: try again later.',
      set_confirm: 'Bombs: ask for confirmation before each blast', set_confirm_hint: 'Untick to blow up in one tap with the icon next to the block. Setting saved on your account.',
      title: 'Bombs', intro: 'A bomb destroys the block on screen in one go, whatever its HP, if it is one of its materials. You get the block\'s material and go one metre down, without coins. The block doesn\'t count as broken by hand. Bombs can\'t be resold or traded.',
      intro_short: 'A bomb blows up the block that resists you in one go, if it is one of its materials.',
      test: 'TEST bombs: no coins taken, the block isn\'t really destroyed.', price: 'Price', owned: 'You have {n}', destroys: 'Destroys: {list}',
      buy: 'Buy', qty: 'Quantity', total: 'Total', after: 'After buying: {c} coins, and {s} bomb(s).', confirm: 'Confirm purchase', cancel: 'Cancel',
      sending: 'Sending…', coins: 'coins', ok: 'Bought: {q} × {b} for {c} coins.', ok_test: 'TEST purchase: {q} × {b} (would have cost {c} coins).',
      poor: 'Not enough coins for this quantity.', history: 'My latest purchases', empty: 'No bombs available right now.', loading: 'Loading…',
      load_err: 'Couldn\'t load the bombs.',
      use: 'Blow it up',
      use_title: 'Blow up {m} with {b}?',
      use_body: 'The block is destroyed right away: you get 1 {m} and go one metre down, without coins. You\'ll have {r} {b} left.',
      used: 'BOOM! {m} destroyed by {b}.', used_test: 'TEST blast: {m} would have been destroyed (block kept).',
      resumed: 'Blast resumed: {m} destroyed by your bomb.',
      err: 'The action failed.', e_net: 'Network unavailable: try again, nothing will be charged twice.', e_price_changed: 'The price just changed: check it and confirm again.',
      e_insufficient_coins: 'Not enough coins.', e_item_disabled: 'This bomb is paused.', e_no_bomb: 'You don\'t have this bomb.',
      e_no_save: 'Mine a few blocks first so you have a save.', e_incompatible: 'This bomb can\'t destroy this block: nothing was charged.',
      e_not_material: 'Bombs don\'t work on this block (chest, festive block…): nothing was charged.', e_block_mismatch: 'The block changed: try again on the block on screen.',
      e_already_bombed: 'A bomb already destroyed this block.', e_pvp_busy: 'Duel in progress: bombs wait until your round is over.',
      e_antibot_hold: 'Check in progress: bombs are on hold.', e_busy: 'Wait for the current action to finish.',
    },
    nl: {
      quick_aria: 'Bom: {n} bruikbaar op {m}', choose_title: 'Welke bom voor {m}?', choose_body: 'Het blok wordt meteen vernietigd: je krijgt 1 {m} en zakt één meter, zonder munten.',
      dont_ask: 'Niet meer om bevestiging vragen', pref_err: 'Voorkeur niet opgeslagen: probeer later opnieuw.',
      set_confirm: 'Bommen: om bevestiging vragen voor elke ontploffing', set_confirm_hint: 'Vink uit om met één tik op het icoon naast het blok op te blazen. Instelling van je account.',
      title: 'Bommen', intro: 'Een bom vernietigt het getoonde blok in één keer, hoeveel HP het ook heeft, als het bij zijn materialen hoort. Je krijgt het materiaal van het blok en zakt één meter, zonder munten. Het blok telt niet als met de hand gebroken. Bommen kun je niet verkopen of ruilen.',
      intro_short: 'Een bom blaast het blok dat je tegenhoudt in één keer op, als het bij zijn materialen hoort.',
      test: 'TEST-bommen: er worden geen munten afgeschreven, het blok wordt niet echt vernietigd.', price: 'Prijs', owned: 'Je hebt er {n}', destroys: 'Vernietigt: {list}',
      buy: 'Kopen', qty: 'Aantal', total: 'Totaal', after: 'Na de aankoop: {c} munten, en {s} bom(men).', confirm: 'Aankoop bevestigen', cancel: 'Annuleren',
      sending: 'Verzenden…', coins: 'munten', ok: 'Gekocht: {q} × {b} voor {c} munten.', ok_test: 'TEST-aankoop: {q} × {b} (zou {c} munten kosten).',
      poor: 'Niet genoeg munten voor dit aantal.', history: 'Mijn laatste aankopen', empty: 'Momenteel geen bommen beschikbaar.', loading: 'Laden…',
      load_err: 'Bommen konden niet geladen worden.',
      use: 'Opblazen',
      use_title: '{m} opblazen met {b}?',
      use_body: 'Het blok wordt meteen vernietigd: je krijgt 1 {m} en zakt één meter, zonder munten. Je houdt nog {r} {b} over.',
      used: 'BOEM! {m} vernietigd door {b}.', used_test: 'TEST-ontploffing: {m} zou vernietigd zijn (blok blijft).',
      resumed: 'Ontploffing hervat: {m} vernietigd door je bom.',
      err: 'De actie is mislukt.', e_net: 'Netwerk niet beschikbaar: probeer opnieuw, niets wordt dubbel afgeschreven.', e_price_changed: 'De prijs is net veranderd: controleer en bevestig opnieuw.',
      e_insufficient_coins: 'Niet genoeg munten.', e_item_disabled: 'Deze bom is gepauzeerd.', e_no_bomb: 'Je hebt deze bom niet.',
      e_no_save: 'Hak eerst een paar blokken zodat je een opslag hebt.', e_incompatible: 'Deze bom kan dit blok niet vernietigen: er is niets afgeschreven.',
      e_not_material: 'Bommen werken niet op dit blok (kist, feestblok…): er is niets afgeschreven.', e_block_mismatch: 'Het blok is veranderd: probeer opnieuw op het getoonde blok.',
      e_already_bombed: 'Dit blok is al door een bom vernietigd.', e_pvp_busy: 'Duel bezig: bommen wachten tot je ronde voorbij is.',
      e_antibot_hold: 'Controle bezig: bommen wachten.', e_busy: 'Wacht tot de huidige actie klaar is.',
    },
    es: {
      quick_aria: 'Bomba: {n} utilizable(s) en {m}', choose_title: '¿Qué bomba para {m}?', choose_body: 'El bloque se destruye al instante: recibes 1 {m} y bajas un metro, sin monedas.',
      dont_ask: 'No volver a pedirme confirmación', pref_err: 'Preferencia no guardada: inténtalo más tarde.',
      set_confirm: 'Bombas: pedir confirmación antes de cada explosión', set_confirm_hint: 'Desmarca para hacer explotar con un solo toque en el icono junto al bloque. Ajuste de tu cuenta.',
      title: 'Bombas', intro: 'Una bomba destruye de golpe el bloque en pantalla, tenga los PV que tenga, si es uno de sus materiales. Recibes el material del bloque y bajas un metro, sin monedas. El bloque no cuenta como roto a mano. Las bombas no se revenden ni se intercambian.',
      intro_short: 'Una bomba hace saltar de golpe el bloque que se te resiste, si es uno de sus materiales.',
      test: 'Bombas de PRUEBA: no se cobra ninguna moneda, el bloque no se destruye de verdad.', price: 'Precio', owned: 'Tienes {n}', destroys: 'Destruye: {list}',
      buy: 'Comprar', qty: 'Cantidad', total: 'Total', after: 'Tras la compra: {c} monedas, y {s} bomba(s).', confirm: 'Confirmar la compra', cancel: 'Cancelar',
      sending: 'Enviando…', coins: 'monedas', ok: 'Comprado: {q} × {b} por {c} monedas.', ok_test: 'Compra de PRUEBA: {q} × {b} (habría costado {c} monedas).',
      poor: 'Monedas insuficientes para esta cantidad.', history: 'Mis últimas compras', empty: 'No hay bombas disponibles por ahora.', loading: 'Cargando…',
      load_err: 'No se pudieron cargar las bombas.',
      use: 'Hacerlo explotar',
      use_title: '¿Hacer explotar {m} con {b}?',
      use_body: 'El bloque se destruye al instante: recibes 1 {m} y bajas un metro, sin monedas. Te quedarán {r} {b}.',
      used: '¡BUM! {m} destruido por {b}.', used_test: 'Explosión de PRUEBA: {m} habría sido destruido (bloque conservado).',
      resumed: 'Explosión retomada: {m} destruido por tu bomba.',
      err: 'La acción ha fallado.', e_net: 'Red no disponible: vuelve a intentarlo, nada se cobrará dos veces.', e_price_changed: 'El precio acaba de cambiar: revísalo y confirma de nuevo.',
      e_insufficient_coins: 'Monedas insuficientes.', e_item_disabled: 'Esta bomba está en pausa.', e_no_bomb: 'No tienes esta bomba.',
      e_no_save: 'Pica primero unos bloques para tener una partida guardada.', e_incompatible: 'Esta bomba no puede destruir este bloque: no se ha cobrado nada.',
      e_not_material: 'Las bombas no sirven en este bloque (cofre, bloque festivo…): no se ha cobrado nada.', e_block_mismatch: 'El bloque ha cambiado: vuelve a intentarlo en el bloque en pantalla.',
      e_already_bombed: 'Una bomba ya destruyó este bloque.', e_pvp_busy: 'Duelo en curso: las bombas esperan al final de tu ronda.',
      e_antibot_hold: 'Comprobación en curso: las bombas esperan.', e_busy: 'Espera a que termine la acción en curso.',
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
  /** Bombe compatible avec le bloc ? (affichage ; le serveur décide) */
  function compatible(b, block) {
    const id = _blockId(block);
    return !!b && !!id && !block.festiveId && Array.isArray(b.compat) && b.compat.includes(id);
  }
  /** Utilisation réelle déjà payée pour ce bloc (reprise après coupure) : { item, seq, depth } ou null. */
  const pendingUse = () => (data && data.pending ? data.pending : null);
  function clearPending() { if (data) data.pending = null; }
  /** Après une utilisation acceptée : stock local mis à jour. */
  function noteUsed(item, owned) {
    const b = byId(item);
    if (b && Number.isSafeInteger(owned)) b.owned = owned;
    _changed();
  }

  // ── Icône à côté du bloc : action directe (retour de recette du 17/12) ─────────
  // Visible seulement s'il existe au moins une bombe COMPATIBLE avec le bloc affiché ; affiche l'icône de la bombe et
  // la quantité compatible. Un seul type compatible + confirmation désactivée → explosion directe. Sinon : petite
  // fenêtre (confirmation avec « Ne plus me demander de confirmer », et/ou choix compact de la bombe).
  let quickOpen = false, quick = null, lastBlock = null, quickBtn = null, quickPop = null;
  const confirmOn = () => !(data && data.prefs && data.prefs.confirm === false);
  /** Bombes en stock compatibles avec ce bloc (ordre du barème : la moins chère d'abord). */
  function usable(block) {
    if (allowed !== true || !data || !block || !(Number(block.hp) > 0)) return [];
    return data.items.filter(b => b.owned > 0 && compatible(b, block));
  }
  function _closeQuick() { quickOpen = false; if (quick && !quick.busy) quick.dontAsk = false; _changed(); }

  function renderQuick(btn, pop, block) {
    if (btn) quickBtn = btn;
    if (pop) quickPop = pop;
    lastBlock = block || null;
    if (!quickBtn) return;
    if (!quickBtn._bombBound) {
      quickBtn._bombBound = true;
      quickBtn.addEventListener('click', () => _onQuick());
    }
    if (quickPop && !quickPop._bombBound) {
      quickPop._bombBound = true;
      quickPop.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); _closeQuick(); try { quickBtn.focus(); } catch (_) {} } });
    }
    const list = usable(block);
    const busy = !!(quick && quick.busy);
    if (!busy && quick && block && quick.seq !== block.seq) { quick = null; quickOpen = false; }   // autre bloc : nouvelle clé, nouvelle confirmation
    if (!list.length && !busy) { quickBtn.hidden = true; quickOpen = false; if (quickPop) { quickPop.hidden = true; quickPop.textContent = ''; } return; }
    const n = list.reduce((s, b) => s + b.owned, 0);
    const mName = matName(_blockId(block));
    quickBtn.hidden = false;
    quickBtn.disabled = busy;
    quickBtn.textContent = '';
    const ico = el('span', 'bomb-quick-ico', (list[0] && list[0].icon) || '💣'); ico.setAttribute('aria-hidden', 'true');
    const qty = el('span', 'bomb-quick-n', num(n)); qty.setAttribute('aria-hidden', 'true');
    quickBtn.append(ico, qty);
    quickBtn.classList.toggle('is-busy', busy);
    quickBtn.setAttribute('aria-label', tr('quick_aria', { n: num(n), m: mName }));
    quickBtn.title = tr('quick_aria', { n: num(n), m: mName });
    quickBtn.setAttribute('aria-expanded', String(quickOpen));
    if (quickPop) _renderPop(list, block, mName);
  }

  function _renderPop(list, block, mName) {
    const pop = quickPop;
    if (!quickOpen || !list.length) { pop.hidden = true; pop.textContent = ''; return; }
    const hadFocus = pop.contains(document.activeElement);
    pop.hidden = false;
    pop.textContent = '';
    const ask = confirmOn();
    const one = list.length === 1;
    const busy = !!(quick && quick.busy);
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', one ? tr('use_title', { m: mName, b: name(list[0]) }) : tr('choose_title', { m: mName }));
    pop.appendChild(el('p', 'bomb-pop-title', one ? tr('use_title', { m: mName, b: name(list[0]) }) : tr('choose_title', { m: mName })));
    if (data.sandbox) pop.appendChild(el('p', 'bomb-pop-note', tr('test')));
    if (ask) pop.appendChild(el('p', 'bomb-pop-note', one ? tr('use_body', { m: mName, b: name(list[0]), r: num(Math.max(0, list[0].owned - 1)) }) : tr('choose_body', { m: mName })));
    const acts = el('div', 'bomb-pop-actions');
    if (one) {
      const yes = el('button', 'btn btn-primary bomb-fire', busy ? tr('sending') : `${list[0].icon} ${tr('use')}`); yes.type = 'button';
      yes.disabled = busy;
      yes.addEventListener('click', () => _fire(list[0]));
      acts.appendChild(yes);
    } else {
      for (const b of list) {
        const c = el('button', 'btn bomb-choice', ''); c.type = 'button';
        c.append(el('span', 'bomb-choice-ico', b.icon), el('span', 'bomb-choice-name', name(b)), el('span', 'bomb-choice-n', `×${num(b.owned)}`));
        c.setAttribute('aria-label', `${tr('use')} — ${name(b)} (${tr('owned', { n: num(b.owned) })})`);
        c.disabled = busy;
        if (busy && quick.item === b.item) c.classList.add('is-busy');
        c.addEventListener('click', () => _fire(b));
        acts.appendChild(c);
      }
    }
    const no = el('button', 'btn bomb-cancel', tr('cancel')); no.type = 'button';
    no.disabled = busy;
    no.addEventListener('click', () => { _closeQuick(); try { quickBtn.focus(); } catch (_) {} });
    acts.appendChild(no);
    if (ask) {
      const lab = el('label', 'bomb-dont-ask');
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!(quick && quick.dontAsk); cb.disabled = busy;
      cb.addEventListener('change', () => { if (quick) quick.dontAsk = cb.checked; });
      lab.append(cb, el('span', null, tr('dont_ask')));
      pop.appendChild(lab);
    }
    pop.appendChild(acts);
    if (quick && quick.msg) pop.appendChild(el('p', 'mon-msg bomb-pop-msg', quick.msg));
    if (!hadFocus && quick && quick.focus) { quick.focus = false; const f = pop.querySelector('button:not([disabled])'); if (f) try { f.focus({ preventScroll: true }); } catch (_) {} }
  }

  function _onQuick() {
    const block = lastBlock;
    const list = usable(block);
    if (!list.length || (quick && quick.busy)) return;
    if (list.length === 1 && !confirmOn()) { _fire(list[0]); return; }   // action directe
    if (quickOpen) { _closeQuick(); return; }
    if (!quick || quick.seq !== block.seq) quick = { seq: block.seq, depth: block.depth };
    quick.dontAsk = false; quick.msg = null; quick.focus = true;
    quickOpen = true;
    _changed();
  }

  /** Préférence de confirmation du compte (serveur) ; locale immédiatement, rétablie si le serveur refuse. */
  async function setConfirm(on) {
    const want = !!on;
    if (!data) return false;
    const before = confirmOn();
    data.prefs = { ...(data.prefs || {}), confirm: want };
    let r = null;
    try { r = api ? await api('PUT', '/api/bombs/prefs', { confirm: want }) : null; } catch (_) { r = null; }
    if (r && r.ok && r.data && r.data.prefs) { data.prefs = r.data.prefs; _changed(); return true; }
    data.prefs = { ...(data.prefs || {}), confirm: before };
    _changed();
    return false;
  }
  const confirmEnabled = () => confirmOn();

  async function _fire(b) {
    const block = lastBlock;
    if (!user || !block || (quick && quick.busy)) return;
    if (!quick || quick.seq !== block.seq) quick = { seq: block.seq, depth: block.depth };
    if (quick.item !== b.item) { quick.item = b.item; quick.requestId = null; }
    if (!quick.requestId) quick.requestId = _reqId();
    const viaPop = quickOpen;
    if (viaPop && quick.dontAsk && confirmOn()) {
      setConfirm(false).then(ok => { if (!ok && notify) notify('⚠️', tr('pref_err'), 'warning'); });
    }
    quick.busy = true; quick.msg = null; _changed();
    let r = { ok: false, status: 0, data: null };
    try { r = await user({ item: b.item, requestId: quick.requestId, seq: quick.seq, depth: quick.depth }); } catch (_) {}
    if (r && r.ok) {
      quick = null; quickOpen = false;
      noteUsed(b.item, r.data && r.data.owned);
      load().catch(() => {});
      return;
    }
    if (r && r.handled) { quick = null; quickOpen = false; _changed(); return; }
    if (!quick) return;
    quick.busy = false;
    const msg = _errMsg(r);
    if (r && r.status) quick.requestId = null;     // refus définitif : nouvelle clé à la prochaine tentative (réseau : même clé)
    if (quickOpen) quick.msg = msg; else if (notify) notify('💣', msg, 'warning');
    if (r && r.status === 409) await load();
    _changed();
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
      const li = el('li', 'inv-row matshop-row bomb-shop-row');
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
      if (pending && pending.item === it.item) { const f = el('li', 'inv-sell-li'); f.appendChild(_buyForm(it)); ul.appendChild(f); }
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
    const no = el('button', 'btn mon-cancel', tr('cancel')); no.type = 'button';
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
  function reset() { allowed = null; data = null; pending = null; flash = null; quickOpen = false; quick = null; _changed(); }
  const isOpen = () => allowed === true;
  const isSandbox = () => !!(data && data.sandbox);

  return { setDeps, access, load, reset, render, renderQuick, usable, setConfirm, confirmEnabled, compatible, pendingUse, clearPending, noteUsed,
    isOpen, isSandbox, byId, name, matName, tr, _txt: TXT };
})();
if (typeof module !== 'undefined') module.exports = DigBombs;
