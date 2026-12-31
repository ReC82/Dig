/**
 * materialShop.js — Boutique communautaire des matériaux (#134, GO du propriétaire du 17/12/2026).
 *
 * Rayon « 🧱 Matériaux » de la Boutique : stock commun (alimenté seulement par les ventes des joueurs), prix
 * d'achat, quantité (1/5/10/Max), total, solde après achat, puis CONFIRMATION. Rupture affichée clairement.
 * Rien n'est acheté sans clic sur « Confirmer l'achat ». Même clé de requête tant que la quantité ne change pas
 * (un renvoi réseau ne débite jamais deux fois). Raccourci `DigMatShop.open(item, qty, source)` depuis le village,
 * les monuments ou l'inventaire : ouvre la Boutique sur ce matériau, quantité manquante préremplie.
 */
const DigMatShop = (() => {
  'use strict';
  const TXT = {
    fr: {
      wanted: 'Recherché', sell: 'Vendre', sell_title: 'Vendre {m}',
      title: 'Matériaux', intro: 'Le stock commun vient uniquement des matériaux vendus par les joueurs. Achète ce qui te manque pour construire.',
      test: 'Achat de TEST : stock commun et inventaire de test, aucune pièce débitée.', stock: 'Stock commun', price: 'Prix', mine: 'Toi',
      out: 'Rupture', out_long: 'Rupture de stock : aucun exemplaire disponible pour l\'instant. Reviens plus tard, d\'autres joueurs en vendront peut-être.',
      buy: 'Acheter', buy_title: 'Acheter {m}', qty: 'Quantité', max: 'Max', total: 'Total', after: 'Après l\'achat : {c} pièces, et {s} dans ton inventaire.',
      confirm: 'Confirmer l\'achat', cancel: 'Annuler', sending: 'Envoi…', ok: 'Acheté : {q} × {m} pour {c} pièces.', ok_test: 'Achat de TEST : {q} × {m} (aurait coûté {c} pièces).',
      poor: 'Pièces insuffisantes pour cette quantité.', empty: 'Aucun matériau en vente pour l\'instant.', history: 'Mes derniers achats', coins: 'pièces',
      err: 'L\'achat a échoué.', e_net: 'Réseau indisponible : réessaie, ton achat ne sera pas compté deux fois.', e_out_of_stock: 'Stock commun insuffisant : un autre joueur vient peut-être d\'acheter. Quantité mise à jour.',
      e_price_changed: 'Le prix vient de changer : vérifie-le et confirme à nouveau.', e_insufficient_coins: 'Pièces insuffisantes.', e_item_disabled: 'L\'achat de ce matériau est suspendu.',
      e_no_save: 'Joue d\'abord quelques blocs pour avoir une sauvegarde.', loading: 'Chargement…', load_err: 'Impossible de charger les matériaux.',
      cap: 'Encore {n} achetable(s) sur 24 h pour ce matériau.', e_buy_cap: 'Limite d\'achat sur 24 h atteinte pour cette quantité.',
      need: 'Il te manque {n} {m}.', sell_hint: 'Revente : {c} pièce(s) l\'unité (Collection → 🎒 Inventaire).', search: 'Chercher un matériau',
    },
    en: {
      wanted: 'Wanted', sell: 'Sell', sell_title: 'Sell {m}',
      title: 'Materials', intro: 'The shared stock only comes from materials sold by players. Buy what you\'re missing to build.',
      test: 'TEST purchase: test shared stock and inventory, no coins taken.', stock: 'Shared stock', price: 'Price', mine: 'You',
      out: 'Sold out', out_long: 'Sold out: none available right now. Come back later, other players may sell some.',
      buy: 'Buy', buy_title: 'Buy {m}', qty: 'Quantity', max: 'Max', total: 'Total', after: 'After buying: {c} coins, and {s} in your inventory.',
      confirm: 'Confirm purchase', cancel: 'Cancel', sending: 'Sending…', ok: 'Bought: {q} × {m} for {c} coins.', ok_test: 'TEST purchase: {q} × {m} (would have cost {c} coins).',
      poor: 'Not enough coins for this quantity.', empty: 'No materials for sale right now.', history: 'My latest purchases', coins: 'coins',
      err: 'The purchase failed.', e_net: 'Network unavailable: try again, your purchase won\'t be counted twice.', e_out_of_stock: 'Not enough shared stock: another player may have just bought some. Quantity updated.',
      e_price_changed: 'The price just changed: check it and confirm again.', e_insufficient_coins: 'Not enough coins.', e_item_disabled: 'Buying this material is paused.',
      e_no_save: 'Mine a few blocks first so you have a save.', loading: 'Loading…', load_err: 'Couldn\'t load the materials.',
      cap: '{n} more can be bought over 24 h for this material.', e_buy_cap: '24 h purchase limit reached for this quantity.',
      need: 'You\'re missing {n} {m}.', sell_hint: 'Resale: {c} coin(s) each (Collection → 🎒 Inventory).', search: 'Search a material',
    },
    nl: {
      wanted: 'Gezocht', sell: 'Verkopen', sell_title: '{m} verkopen',
      title: 'Materialen', intro: 'De gedeelde voorraad komt alleen van materialen die spelers verkopen. Koop wat je mist om te bouwen.',
      test: 'TEST-aankoop: gedeelde testvoorraad en testinventaris, er worden geen munten afgeschreven.', stock: 'Gedeelde voorraad', price: 'Prijs', mine: 'Jij',
      out: 'Uitverkocht', out_long: 'Uitverkocht: nu niets beschikbaar. Kom later terug, andere spelers verkopen misschien.',
      buy: 'Kopen', buy_title: '{m} kopen', qty: 'Aantal', max: 'Max', total: 'Totaal', after: 'Na de aankoop: {c} munten, en {s} in je inventaris.',
      confirm: 'Aankoop bevestigen', cancel: 'Annuleren', sending: 'Verzenden…', ok: 'Gekocht: {q} × {m} voor {c} munten.', ok_test: 'TEST-aankoop: {q} × {m} (zou {c} munten kosten).',
      poor: 'Niet genoeg munten voor dit aantal.', empty: 'Momenteel geen materialen te koop.', history: 'Mijn laatste aankopen', coins: 'munten',
      err: 'De aankoop is mislukt.', e_net: 'Netwerk niet beschikbaar: probeer opnieuw, je aankoop telt niet dubbel.', e_out_of_stock: 'Te weinig gedeelde voorraad: een andere speler kocht misschien net. Aantal bijgewerkt.',
      e_price_changed: 'De prijs is net veranderd: controleer en bevestig opnieuw.', e_insufficient_coins: 'Niet genoeg munten.', e_item_disabled: 'Dit materiaal kopen is gepauzeerd.',
      e_no_save: 'Hak eerst een paar blokken zodat je een opslag hebt.', loading: 'Laden…', load_err: 'Materialen konden niet geladen worden.',
      cap: 'Nog {n} te koop binnen 24 u voor dit materiaal.', e_buy_cap: 'Aankooplimiet van 24 u bereikt voor dit aantal.',
      need: 'Je mist {n} {m}.', sell_hint: 'Verkoop: {c} munt(en) per stuk (Collectie → 🎒 Inventaris).', search: 'Zoek een materiaal',
    },
    es: {
      wanted: 'Buscado', sell: 'Vender', sell_title: 'Vender {m}',
      title: 'Materiales', intro: 'La reserva común solo viene de materiales vendidos por los jugadores. Compra lo que te falta para construir.',
      test: 'Compra de PRUEBA: reserva común e inventario de prueba, no se cobra ninguna moneda.', stock: 'Reserva común', price: 'Precio', mine: 'Tú',
      out: 'Agotado', out_long: 'Agotado: no hay ninguno disponible ahora. Vuelve más tarde, quizá otros jugadores vendan.',
      buy: 'Comprar', buy_title: 'Comprar {m}', qty: 'Cantidad', max: 'Máx', total: 'Total', after: 'Tras la compra: {c} monedas, y {s} en tu inventario.',
      confirm: 'Confirmar la compra', cancel: 'Cancelar', sending: 'Enviando…', ok: 'Comprado: {q} × {m} por {c} monedas.', ok_test: 'Compra de PRUEBA: {q} × {m} (habría costado {c} monedas).',
      poor: 'Monedas insuficientes para esta cantidad.', empty: 'Ningún material a la venta por ahora.', history: 'Mis últimas compras', coins: 'monedas',
      err: 'La compra ha fallado.', e_net: 'Red no disponible: vuelve a intentarlo, tu compra no contará dos veces.', e_out_of_stock: 'Reserva común insuficiente: quizá otro jugador acaba de comprar. Cantidad actualizada.',
      e_price_changed: 'El precio acaba de cambiar: revísalo y confirma de nuevo.', e_insufficient_coins: 'Monedas insuficientes.', e_item_disabled: 'La compra de este material está en pausa.',
      e_no_save: 'Pica primero unos bloques para tener una partida guardada.', loading: 'Cargando…', load_err: 'No se pudieron cargar los materiales.',
      cap: 'Aún puedes comprar {n} en 24 h de este material.', e_buy_cap: 'Límite de compra de 24 h alcanzado para esta cantidad.',
      need: 'Te faltan {n} {m}.', sell_hint: 'Reventa: {c} moneda(s) por unidad (Colección → 🎒 Inventario).', search: 'Buscar un material',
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
  const RANK = { commun: 0, 'peu-commun': 1, rare: 2, epique: 3, legendaire: 4 };
  function _name(id) {
    try { const t = typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; if (t) return Blocks.displayName(t); } catch (_) {}
    return id;
  }
  function _ico(id) {
    const s = el('span', 'mon-ico');
    let t = null;
    try { t = typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; } catch (_) {}
    try { if (t && typeof IconLibrary !== 'undefined') IconLibrary.render(s, t); else s.textContent = (t && t.icon) || '⬜'; } catch (_) { s.textContent = '⬜'; }
    return s;
  }
  function _reqId() {
    try { if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch (_) {}
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }

  let api = null, buyer = null, coinsNow = () => null;
  let data = null, host = null, pending = null, flash = null, focusReq = null, query = '';
  let loadedAt = 0;
  let allowed = null;   // null = inconnu, false = fermé pour ce compte

  /** Le jeu fournit : appel API, fonction d'achat (sauvegarde, main de jeu, solde), solde courant en centimes. */
  function setDeps(d) { api = d.api || api; buyer = d.buyer || buyer; if (typeof d.coins === 'function') coinsNow = d.coins; }

  async function load() {
    if (!api) return null;
    let r = null;
    try { r = await api('GET', '/api/shop/materials'); } catch (_) { r = null; }
    if (r && r.ok && r.data) { data = r.data; allowed = true; loadedAt = Date.now(); return data; }
    if (r && (r.status === 404 || r.status === 401)) { allowed = false; data = null; return null; }
    data = null; return null;
  }

  /** Accès (pour afficher le rayon ou le raccourci) : vrai seulement si le serveur ouvre la boutique à ce compte. */
  async function access(apiFn) { if (apiFn) api = apiFn; if (allowed === null) await load(); return allowed === true; }

  function _coins() { const c = coinsNow(); return Number.isSafeInteger(c) ? c : (data && Number.isSafeInteger(data.coinsCents) ? data.coinsCents : null); }

  async function render(container, deps = {}) {
    setDeps(deps);
    host = container;
    if (!host) return;
    if (allowed === false) { host.hidden = true; host.textContent = ''; return; }
    if (data && Date.now() - loadedAt > 20_000) data = null;   // stock commun partagé : relu s'il date
    if (!data) { host.hidden = false; host.textContent = ''; host.appendChild(el('p', 'mon-note muted', tr('loading'))); await load(); }
    if (host !== container) return;
    if (!data) { if (allowed === false) { host.hidden = true; host.textContent = ''; } else { host.textContent = ''; host.appendChild(el('p', 'mon-note muted', tr('load_err'))); } return; }
    if (focusReq) {
      const it = data.items.find(i => i.item === focusReq.item);
      if (it) pending = { item: it.item, qty: Math.max(1, focusReq.qty || 1), source: focusReq.source || 'shop', need: focusReq.need, onDone: focusReq.onDone, scroll: true };
      focusReq = null;
    }
    _draw();
  }

  function _draw() {
    if (!host || !data) return;
    host.hidden = false;
    host.textContent = '';
    const box = el('div', 'matshop');
    if (data.sandbox) box.appendChild(el('p', 'previews-badge', tr('test')));
    box.appendChild(el('p', 'mon-note muted', tr('intro')));
    if (flash) box.appendChild(el('p', 'mon-msg matshop-flash', flash));
    const items = data.items.slice().sort((a, b) => ((b.pool > 0) - (a.pool > 0)) || ((RANK[a.rarity] ?? 0) - (RANK[b.rarity] ?? 0)) || _name(a.item).localeCompare(_name(b.item), _lang()));
    if (!items.length) { box.appendChild(el('p', 'mon-note muted', tr('empty'))); host.appendChild(box); return; }
    if (items.length > 8) {
      const s = el('input', 'inv-search'); s.type = 'search'; s.placeholder = tr('search'); s.setAttribute('aria-label', tr('search')); s.value = query;
      s.addEventListener('input', () => { query = s.value; _drawList(ul); });
      box.appendChild(s);
    }
    const ul = el('ul', 'inv-list matshop-list');
    ul.setAttribute('aria-label', tr('title'));
    box.appendChild(ul);
    _drawList(ul, items);
    if (data.recent && data.recent.length) {
      const d = el('details', 'mon-hist');
      d.appendChild(el('summary', null, tr('history')));
      const hl = el('ul', 'mon-hist-list');
      for (const r of data.recent) hl.appendChild(el('li', null, `${num(r.qty)} × ${_name(r.item)} — ${coinsTxt(r.totalCents)} ${tr('coins')}`));
      d.appendChild(hl);
      box.appendChild(d);
    }
    host.appendChild(box);
    if (pending && pending.scroll) { pending.scroll = false; const f = host.querySelector('.matshop-form'); try { (f || host).scrollIntoView({ block: 'center' }); } catch (_) {} }
  }

  function _drawList(ul, itemsArg) {
    const items = itemsArg || (data ? data.items.slice().sort((a, b) => ((b.pool > 0) - (a.pool > 0)) || ((RANK[a.rarity] ?? 0) - (RANK[b.rarity] ?? 0))) : []);
    const needle = query.trim().toLocaleLowerCase(_lang());
    ul.textContent = '';
    for (const it of items) {
      if (needle && !_name(it.item).toLocaleLowerCase(_lang()).includes(needle) && !it.item.includes(needle) && !(pending && pending.item === it.item)) continue;
      const out = it.pool <= 0;
      const li = el('li', `inv-row has-rar rar-${RANK[it.rarity] == null ? 'commun' : it.rarity} matshop-row${out ? ' is-out' : ''}`);
      const info = el('span', 'matshop-info');
      info.append(el('span', 'inv-name', _name(it.item)),
        el('span', 'matshop-meta', `${tr('price')} ${coinsTxt(it.buyCents)} · ${out ? tr('out') : `${tr('stock')} ${num(it.pool)}`} · ${tr('mine')} ${num(it.mine)}`));
      if (it.wanted) info.append(el('span', 'matshop-wanted', it.mine > 0 ? `${tr('wanted')} · ${tr('sell')} ${coinsTxt(it.sellCents)}` : tr('wanted')));   // #288 : le stock commun ne vient que des joueurs
      li.append(_ico(it.item), info);
      const open = !!(pending && pending.item === it.item);
      if (out && !open && it.wanted && it.mine > 0) {   // rupture, et ce joueur en possède : il peut réapprovisionner (rien n'est vendu sans confirmation)
        const v = el('button', 'inv-sell matshop-buy matshop-sell', tr('sell')); v.type = 'button';
        v.setAttribute('aria-label', tr('sell_title', { m: _name(it.item) }));
        v.addEventListener('click', () => { if (typeof DigMonuments === 'undefined' || typeof _whatsNewGo !== 'function') return; DigMonuments.openSale(it.item); _whatsNewGo('inventory'); });
        li.appendChild(v); ul.appendChild(li);
        continue;
      }
      const b = el('button', 'inv-sell matshop-buy', out ? tr('out') : tr('buy')); b.type = 'button';
      b.disabled = out && !open;
      b.setAttribute('aria-expanded', String(open));
      b.setAttribute('aria-label', out ? `${_name(it.item)} — ${tr('out')}` : tr('buy_title', { m: _name(it.item) }));
      b.addEventListener('click', () => { pending = open ? null : { item: it.item, qty: 1, source: 'shop' }; flash = null; _draw(); });
      li.appendChild(b);
      ul.appendChild(li);
      if (open) { const f = el('li', 'inv-sell-li'); f.appendChild(_form(it)); ul.appendChild(f); }
    }
  }

  function _form(it) {
    const f = el('div', 'mon-form matshop-form');
    f.setAttribute('role', 'group'); f.setAttribute('aria-label', tr('buy_title', { m: _name(it.item) }));
    if (pending.need) f.appendChild(el('p', 'mon-note', tr('need', { n: num(pending.need), m: _name(it.item) })));
    f.appendChild(el('p', 'mon-note', `${tr('price')} : ${coinsTxt(it.buyCents)} ${tr('coins')} · ${tr('stock')} : ${num(it.pool)}`));
    f.appendChild(el('p', 'mon-note muted', tr('sell_hint', { c: coinsTxt(it.sellCents) })));
    if (data.sandbox) f.appendChild(el('p', 'mon-note muted', tr('test')));
    if (it.pool <= 0) {
      f.appendChild(el('p', 'mon-msg', tr('out_long')));
      const no = el('button', 'btn mon-cancel', tr('cancel')); no.type = 'button'; no.dataset.navBack = '';
      no.addEventListener('click', () => { pending = null; _draw(); });
      f.appendChild(no);
      return f;
    }
    const coins = _coins();
    const affordable = data.sandbox || coins == null ? it.pool : Math.floor(coins / it.buyCents);
    const capLeft = Number.isSafeInteger(it.capLeft) ? it.capLeft : Infinity;
    const max = Math.max(0, Math.min(it.pool, affordable, capLeft));
    if (capLeft !== Infinity) f.appendChild(el('p', 'mon-note muted', tr('cap', { n: num(capLeft) })));
    const lab = el('label', 'mon-qty-lab', `${tr('qty')} `);
    const input = el('input', 'mon-qty-input'); input.type = 'number'; input.min = '1'; input.max = String(Math.max(1, max)); input.step = '1'; input.inputMode = 'numeric';
    input.value = String(Math.max(1, Math.min(pending.qty || 1, Math.max(1, max))));
    lab.appendChild(input);
    const quick = el('div', 'mon-quick');
    const total = el('p', 'mon-note inv-sell-total');
    const after = el('p', 'mon-note');
    const ok = el('button', 'btn btn-primary matshop-confirm', tr('confirm')); ok.type = 'button';
    const sync = () => {
      let q = Math.floor(Number(input.value) || 0);
      pending.qty = q;
      const cost = it.buyCents * q;
      total.textContent = q > 0 ? `${tr('total')} : ${coinsTxt(cost)} ${tr('coins')}` : '';
      const poor = !data.sandbox && coins != null && cost > coins;
      after.textContent = q > 0 ? (poor ? tr('poor') : q > it.pool ? tr('e_out_of_stock') : tr('after', { c: data.sandbox || coins == null ? '—' : coinsTxt(coins - cost), s: num(it.mine + q) })) : '';
      after.classList.toggle('mon-msg', poor || q > it.pool);
      ok.disabled = !(q >= 1 && q <= it.pool && q <= capLeft) || poor || !!pending.busy;
    };
    for (const q of [1, 5, 10]) {
      if (q > max) continue;
      const b = el('button', 'mon-chip', String(q)); b.type = 'button';
      b.addEventListener('click', () => { input.value = String(q); sync(); });
      quick.appendChild(b);
    }
    if (max > 0) {
      const m = el('button', 'mon-chip', `${tr('max')} (${num(max)})`); m.type = 'button';
      m.addEventListener('click', () => { input.value = String(max); sync(); });
      quick.appendChild(m);
    }
    const no = el('button', 'btn mon-cancel', tr('cancel')); no.type = 'button'; no.dataset.navBack = '';
    no.addEventListener('click', () => { pending = null; _draw(); });
    ok.addEventListener('click', () => _send(it));
    input.addEventListener('input', sync);
    const btns = el('div', 'mon-actions'); btns.append(ok, no);
    f.append(lab, quick, total, after, btns);
    if (pending.msg) f.appendChild(el('p', 'mon-msg', pending.msg));
    sync();
    return f;
  }

  async function _send(it) {
    if (!pending || pending.busy) return;
    const q = Math.floor(Number(pending.qty) || 0);
    if (!(q >= 1 && q <= it.pool)) return;
    if (!pending.requestId || pending.sentQty !== q) { pending.requestId = _reqId(); pending.sentQty = q; }
    pending.busy = true; pending.msg = tr('sending'); _draw();
    const body = { item: it.item, qty: q, unitCents: it.buyCents, requestId: pending.requestId, source: pending.source || 'shop' };
    let r = { ok: false, status: 0, data: null };
    try { r = buyer ? await buyer(body) : await api('POST', '/api/shop/materials/buy', body); } catch (_) {}
    if (r && r.ok) {
      const c = coinsTxt(r.data && Number.isSafeInteger(r.data.totalCents) ? r.data.totalCents : it.buyCents * q);
      flash = tr(r.data && r.data.sandbox ? 'ok_test' : 'ok', { q: num(q), m: _name(it.item), c });
      const back = pending.onDone; pending = null;
      await load(); _draw();
      try { if (typeof back === 'function') back(); } catch (_) {}
      return;
    }
    if (r && r.handled) { pending = null; return; }
    if (!pending) return;
    pending.busy = false;
    const code = r && r.data && r.data.code;
    pending.msg = !r || !r.status ? tr('e_net') : (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : (r.data && r.data.error) || tr('err'));
    if (r && r.status) pending.requestId = null;   // refus définitif : la prochaine tentative est un nouvel achat
    if (r && r.status === 409) { const keep = pending; await load(); pending = keep; }
    _draw();
  }

  /**
   * Raccourci « acheter les manquants » : ouvre la Boutique sur `item`, quantité `qty` préremplie (jamais achetée
   * sans confirmation). `source` : 'village' | 'monuments' | 'incubator' | 'inventory'. `onDone` : rappel après achat.
   */
  function open(item, qty = 1, source = 'shop', onDone = null) {
    const n = Math.max(1, Math.floor(Number(qty) || 1));
    focusReq = { item, qty: n, need: source === 'shop' ? 0 : n, source, onDone };
    pending = null; flash = null; data = null;   // stock commun relu à l'ouverture
    // Même chemin que le bouton 🛒 de l'en-tête (retour à l'écran d'origine au second appui), rayon 🧱 Matériaux seul
    if (typeof _openShopTab === 'function') { _openShopTab('materials'); return; }
    if (typeof _toggleHeaderView === 'function' && !(typeof isViewActive === 'function' && isViewActive('shop'))) _toggleHeaderView('shop');
    else if (typeof switchView === 'function') switchView('shop');
  }

  /** Disponibilité d'un matériau dans le stock commun (pour afficher ou non le raccourci). null si inconnu/fermé. */
  function poolOf(item) { const it = data && data.items.find(i => i.item === item); return it ? it.pool : null; }
  function invalidate() { data = null; }
  /** Vrai si le serveur a ouvert la boutique à ce compte (dernier chargement). */
  const isOpen = () => allowed === true;

  /**
   * Petit bouton « 🛒 Acheter » pour une ligne de recette où il manque `missing` × `item` (village, monuments) ;
   * null si la boutique est fermée pour ce compte. N'achète rien : ouvre la Boutique (stock, prix, confirmation).
   */
  function shortcut(item, missing, source) {
    const n = Math.ceil(Number(missing) || 0);
    if (allowed !== true || !(n > 0) || !item) return null;
    const pool = poolOf(item);
    if (pool === 0) { const o = el('span', 'matshop-out', tr('out')); o.title = tr('out_long'); return o; }   // #269 : une information, pas une action
    const b = el('button', 'matshop-shortcut', `🛒 ${tr('buy')}`); b.type = 'button';
    b.title = tr('need', { n: num(n), m: _name(item) });
    b.setAttribute('aria-label', `${tr('buy_title', { m: _name(item) })} — ${tr('need', { n: num(n), m: _name(item) })}`);
    b.addEventListener('click', e => { e.stopPropagation(); open(item, n, source); });
    return b;
  }

  return { setDeps, access, load, render, open, poolOf, invalidate, isOpen, shortcut, tr, _txt: TXT };
})();
if (typeof module !== 'undefined') module.exports = DigMatShop;
