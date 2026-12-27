/**
 * runes.js — Runes de transmutation (#144, GO du propriétaire du 17/12/2026).
 *
 * Rayon « 🔮 Runes » de la Boutique : acheter des runes en pièces (quantité, total, CONFIRMATION), les ranger, en
 * activer une (CONFIRMATION). Une rune active transforme les 10 prochains blocs ordinaires cassés en matériau choisi :
 * c'est le SERVEUR qui décide et compte (blocs validés, inventaire #132) ; ce module n'affiche qu'une prévision
 * (compteur sous le bloc, bloc entouré), recalée sur l'état serveur après chaque sauvegarde. PV, pièces et profondeur
 * ne changent pas. Une seule rune active à la fois ; pas de revente ni d'échange.
 */
const DigRunes = (() => {
  'use strict';
  const TXT = {
    fr: {
      q_aria: 'Runes : {n} en stock — choisir et activer', q_off: 'Aucune rune en stock : ouvrir la Boutique → Runes', q_act_aria: 'Rune active : {m}, encore {r} blocs — détails',
      q_title: 'Mes runes', q_close: 'Fermer', q_shop: 'Boutique → Runes', q_confirm: '{n} prochains blocs en {m}. Activer\u00a0?', q_one: 'Une seule rune à la fois : celle-ci doit d\'abord se terminer.',
      q_none: 'Tu n\'as plus de rune en stock.', q_line: '{m} · encore {r} / {n} blocs',
      material: 'matériau', title: 'Runes', rune: 'Rune : {m}', intro: 'Une rune de transmutation fait apparaître les {n} prochains blocs ordinaires en {m} choisi : tu les casses et ils vont dans ton inventaire. PV, pièces et profondeur restent ceux du bloc d\'origine. Une seule rune active à la fois ; pas de revente ni d\'échange.',
      intro_short: 'Une rune fait apparaître les {n} prochains blocs ordinaires dans le matériau choisi.',
      test: 'Runes de TEST : aucune pièce débitée, matériaux transformés dans un stock de test.', price: 'Prix', owned: 'Tu en as {n}',
      locked: '🔒 Mine d\'abord au moins un bloc de ce matériau (dès {d} m).', buy: 'Acheter', activate: 'Activer', qty: 'Quantité', total: 'Total',
      after: 'Après l\'achat : {c} pièces, et {s} rune(s).', confirm: 'Confirmer l\'achat', cancel: 'Annuler', sending: 'Envoi…', coins: 'pièces',
      ok: 'Acheté : {q} × rune {m} pour {c} pièces.', ok_test: 'Achat de TEST : {q} × rune {m} (aurait coûté {c} pièces).', poor: 'Pièces insuffisantes pour cette quantité.',
      act_title: 'Activer la rune {m} ?', act_body: 'Les {n} prochains blocs ordinaires qui apparaissent seront en {m} et iront dans ton inventaire. Le bloc affiché maintenant aussi, s\'il n\'est pas encore entamé. Tous les minerais sont remplacés, même rares (gemmes comprises) ; un coffre peut encore apparaître, sans compter dans les {n}. Blocs festifs et trouvailles ne sont jamais remplacés.',
      act_ok: 'Rune {m} active : {n} blocs à transformer.', act_confirm: 'Activer', active: '🔮 Rune active : {m} — encore {r} / {n} blocs',
      active_note: 'Le compteur baisse à chaque bloc transformé cassé (main, Auto-Dig ou bombe), sans limite de temps.', busy: 'Une rune est déjà active : termine-la d\'abord.',
      hud: '🔮 {m} · {r}', hud_aria: 'Rune active : {m}, encore {r} blocs à transformer', done: '🔮 Rune {m} terminée : {n} blocs transformés.',
      history: 'Mes derniers achats', empty: 'Aucune rune disponible pour l\'instant.', loading: 'Chargement…', load_err: 'Impossible de charger les runes.',
      err: 'L\'action a échoué.', e_net: 'Réseau indisponible : réessaie, rien ne sera compté deux fois.', e_price_changed: 'Le prix vient de changer : vérifie-le et confirme à nouveau.',
      e_insufficient_coins: 'Pièces insuffisantes.', e_item_disabled: 'Cette rune est suspendue.', e_locked: 'Découvre d\'abord ce matériau en minant.',
      e_already_active: 'Une rune est déjà active : attends qu\'elle soit terminée.', e_no_rune: 'Tu n\'as pas cette rune.', e_no_save: 'Joue d\'abord quelques blocs pour avoir une sauvegarde.',
    },
    en: {
      q_aria: 'Runes: {n} in stock — choose and activate', q_off: 'No runes in stock: open Shop → Runes', q_act_aria: 'Active rune: {m}, {r} blocks left — details',
      q_title: 'My runes', q_close: 'Close', q_shop: 'Shop → Runes', q_confirm: 'Next {n} blocks as {m}. Activate?', q_one: 'One rune at a time: this one must finish first.',
      q_none: 'You have no runes left in stock.', q_line: '{m} · {r} / {n} blocks left',
      material: 'material', title: 'Runes', rune: 'Rune: {m}', intro: 'A transmutation rune makes the next {n} ordinary blocks appear as the {m} you chose: break them and they go to your inventory. HP, coins and depth stay those of the original block. One active rune at a time; runes can\'t be resold or traded.',
      intro_short: 'A rune makes the next {n} ordinary blocks appear as the material you choose.',
      test: 'TEST runes: no coins taken, transformed materials go to a test stock.', price: 'Price', owned: 'You have {n}',
      locked: '🔒 First mine at least one block of this material (from {d} m).', buy: 'Buy', activate: 'Activate', qty: 'Quantity', total: 'Total',
      after: 'After buying: {c} coins, and {s} rune(s).', confirm: 'Confirm purchase', cancel: 'Cancel', sending: 'Sending…', coins: 'coins',
      ok: 'Bought: {q} × {m} rune for {c} coins.', ok_test: 'TEST purchase: {q} × {m} rune (would have cost {c} coins).', poor: 'Not enough coins for this quantity.',
      act_title: 'Activate the {m} rune?', act_body: 'The next {n} ordinary blocks that appear will be {m} and go to your inventory. So does the block shown now, if you haven\'t hit it yet. Every ore is replaced, even rare ones (gems included); a chest can still appear, without counting towards the {n}. Festive blocks and finds are never replaced.',
      act_ok: '{m} rune active: {n} blocks to transform.', act_confirm: 'Activate', active: '🔮 Active rune: {m} — {r} / {n} blocks left',
      active_note: 'The counter goes down with each transformed block you break (by hand, Auto-Dig or bomb), with no time limit.', busy: 'A rune is already active: finish it first.',
      hud: '🔮 {m} · {r}', hud_aria: 'Active rune: {m}, {r} blocks left to transform', done: '🔮 {m} rune finished: {n} blocks transformed.',
      history: 'My latest purchases', empty: 'No runes available right now.', loading: 'Loading…', load_err: 'Couldn\'t load the runes.',
      err: 'The action failed.', e_net: 'Network unavailable: try again, nothing will be counted twice.', e_price_changed: 'The price just changed: check it and confirm again.',
      e_insufficient_coins: 'Not enough coins.', e_item_disabled: 'This rune is paused.', e_locked: 'Discover this material by mining first.',
      e_already_active: 'A rune is already active: wait until it\'s finished.', e_no_rune: 'You don\'t have this rune.', e_no_save: 'Mine a few blocks first so you have a save.',
    },
    nl: {
      q_aria: 'Runen: {n} in voorraad — kiezen en activeren', q_off: 'Geen runen in voorraad: open Winkel → Runen', q_act_aria: 'Actieve rune: {m}, nog {r} blokken — details',
      q_title: 'Mijn runen', q_close: 'Sluiten', q_shop: 'Winkel → Runen', q_confirm: 'Volgende {n} blokken als {m}. Activeren?', q_one: 'Eén rune tegelijk: deze moet eerst klaar zijn.',
      q_none: 'Je hebt geen runen meer in voorraad.', q_line: '{m} · nog {r} / {n} blokken',
      material: 'materiaal', title: 'Runen', rune: 'Rune: {m}', intro: 'Een transmutatierune laat de volgende {n} gewone blokken verschijnen als het gekozen {m}: breek ze en ze gaan naar je inventaris. HP, munten en diepte blijven die van het oorspronkelijke blok. Eén actieve rune tegelijk; runen kun je niet verkopen of ruilen.',
      intro_short: 'Een rune laat de volgende {n} gewone blokken verschijnen in het gekozen materiaal.',
      test: 'TEST-runen: er worden geen munten afgeschreven, omgezette materialen gaan naar een testvoorraad.', price: 'Prijs', owned: 'Je hebt er {n}',
      locked: '🔒 Hak eerst minstens één blok van dit materiaal (vanaf {d} m).', buy: 'Kopen', activate: 'Activeren', qty: 'Aantal', total: 'Totaal',
      after: 'Na de aankoop: {c} munten, en {s} rune(n).', confirm: 'Aankoop bevestigen', cancel: 'Annuleren', sending: 'Verzenden…', coins: 'munten',
      ok: 'Gekocht: {q} × rune {m} voor {c} munten.', ok_test: 'TEST-aankoop: {q} × rune {m} (zou {c} munten kosten).', poor: 'Niet genoeg munten voor dit aantal.',
      act_title: 'Rune {m} activeren?', act_body: 'De volgende {n} gewone blokken die verschijnen, zijn {m} en gaan naar je inventaris. Ook het blok dat je nu ziet, als je er nog niet op gehakt hebt. Elk erts wordt vervangen, ook zeldzame (edelstenen inbegrepen); een kist kan nog verschijnen, zonder mee te tellen voor de {n}. Feestblokken en vondsten worden nooit vervangen.',
      act_ok: 'Rune {m} actief: {n} blokken om te zetten.', act_confirm: 'Activeren', active: '🔮 Actieve rune: {m} — nog {r} / {n} blokken',
      active_note: 'De teller daalt bij elk omgezet blok dat je breekt (met de hand, Auto-Dig of bom), zonder tijdslimiet.', busy: 'Er is al een rune actief: maak die eerst af.',
      hud: '🔮 {m} · {r}', hud_aria: 'Actieve rune: {m}, nog {r} blokken om te zetten', done: '🔮 Rune {m} klaar: {n} blokken omgezet.',
      history: 'Mijn laatste aankopen', empty: 'Momenteel geen runen beschikbaar.', loading: 'Laden…', load_err: 'Runen konden niet geladen worden.',
      err: 'De actie is mislukt.', e_net: 'Netwerk niet beschikbaar: probeer opnieuw, niets telt dubbel.', e_price_changed: 'De prijs is net veranderd: controleer en bevestig opnieuw.',
      e_insufficient_coins: 'Niet genoeg munten.', e_item_disabled: 'Deze rune is gepauzeerd.', e_locked: 'Ontdek dit materiaal eerst door te hakken.',
      e_already_active: 'Er is al een rune actief: wacht tot die klaar is.', e_no_rune: 'Je hebt deze rune niet.', e_no_save: 'Hak eerst een paar blokken zodat je een opslag hebt.',
    },
    es: {
      q_aria: 'Runas: {n} en reserva — elegir y activar', q_off: 'No tienes runas: abrir Tienda → Runas', q_act_aria: 'Runa activa: {m}, quedan {r} bloques — detalles',
      q_title: 'Mis runas', q_close: 'Cerrar', q_shop: 'Tienda → Runas', q_confirm: 'Próximos {n} bloques en {m}. ¿Activar?', q_one: 'Una runa a la vez: esta debe terminar primero.',
      q_none: 'Ya no te quedan runas.', q_line: '{m} · quedan {r} / {n} bloques',
      material: 'material', title: 'Runas', rune: 'Runa: {m}', intro: 'Una runa de transmutación hace aparecer los próximos {n} bloques normales como el {m} elegido: rómpelos y van a tu inventario. PV, monedas y profundidad siguen siendo los del bloque original. Una sola runa activa a la vez; las runas no se revenden ni se intercambian.',
      intro_short: 'Una runa hace aparecer los próximos {n} bloques normales en el material que elijas.',
      test: 'Runas de PRUEBA: no se cobra ninguna moneda, los materiales convertidos van a una reserva de prueba.', price: 'Precio', owned: 'Tienes {n}',
      locked: '🔒 Pica primero al menos un bloque de este material (desde {d} m).', buy: 'Comprar', activate: 'Activar', qty: 'Cantidad', total: 'Total',
      after: 'Tras la compra: {c} monedas, y {s} runa(s).', confirm: 'Confirmar la compra', cancel: 'Cancelar', sending: 'Enviando…', coins: 'monedas',
      ok: 'Comprado: {q} × runa {m} por {c} monedas.', ok_test: 'Compra de PRUEBA: {q} × runa {m} (habría costado {c} monedas).', poor: 'Monedas insuficientes para esta cantidad.',
      act_title: '¿Activar la runa {m}?', act_body: 'Los próximos {n} bloques normales que aparezcan serán {m} e irán a tu inventario. También el bloque que ves ahora, si aún no lo has golpeado. Se sustituye todo mineral, incluso raro (gemas incluidas); aún puede aparecer un cofre, sin contar en los {n}. Los bloques festivos y los hallazgos nunca se sustituyen.',
      act_ok: 'Runa {m} activa: {n} bloques por convertir.', act_confirm: 'Activar', active: '🔮 Runa activa: {m} — quedan {r} / {n} bloques',
      active_note: 'El contador baja con cada bloque transformado que rompes (a mano, Auto-Dig o bomba), sin límite de tiempo.', busy: 'Ya hay una runa activa: termínala primero.',
      hud: '🔮 {m} · {r}', hud_aria: 'Runa activa: {m}, quedan {r} bloques por convertir', done: '🔮 Runa {m} terminada: {n} bloques convertidos.',
      history: 'Mis últimas compras', empty: 'No hay runas disponibles por ahora.', loading: 'Cargando…', load_err: 'No se pudieron cargar las runas.',
      err: 'La acción ha fallado.', e_net: 'Red no disponible: vuelve a intentarlo, nada contará dos veces.', e_price_changed: 'El precio acaba de cambiar: revísalo y confirma de nuevo.',
      e_insufficient_coins: 'Monedas insuficientes.', e_item_disabled: 'Esta runa está en pausa.', e_locked: 'Descubre primero este material picando.',
      e_already_active: 'Ya hay una runa activa: espera a que termine.', e_no_rune: 'No tienes esta runa.', e_no_save: 'Pica primero unos bloques para tener una partida guardada.',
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
  function _type(id) { try { return typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; } catch (_) { return null; } }
  function _name(id) { const t = _type(id); try { if (t) return Blocks.displayName(t); } catch (_) {} return id; }
  function _ico(id) {
    const s = el('span', 'mon-ico rune-ico');
    const t = _type(id);
    try { if (t && typeof IconLibrary !== 'undefined') IconLibrary.render(s, t); else s.textContent = (t && t.icon) || '⬜'; } catch (_) { s.textContent = '⬜'; }
    s.appendChild(el('span', 'rune-ico-mark', '🔮'));
    return s;
  }
  function _reqId() {
    try { if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch (_) {}
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }

  let api = null, buyer = null, activator = null, coinsNow = () => null, notify = null, onChange = null, onBlock = null;
  let data = null, host = null, pending = null, flash = null, allowed = null, loadedAt = 0;
  let active = null;      // effet actif selon le serveur { id, item, total, remaining, acked, ackedBy }

  function setDeps(d) {
    api = d.api || api; buyer = d.buyer || buyer; activator = d.activator || activator;
    if (typeof d.coins === 'function') coinsNow = d.coins;
    if (typeof d.notify === 'function') notify = d.notify;
    if (typeof d.onChange === 'function') onChange = d.onChange;
    if (typeof d.onBlock === 'function') onBlock = d.onBlock;
    _hook();
  }

  async function load() {
    if (!api) return null;
    let r = null;
    try { r = await api('GET', '/api/runes'); } catch (_) { r = null; }
    if (r && r.ok && r.data) { data = r.data; allowed = true; loadedAt = Date.now(); _setActive(r.data.active); return data; }
    if (r && (r.status === 404 || r.status === 401)) { allowed = false; data = null; _setActive(null); return null; }
    data = null; return null;
  }
  async function access(apiFn) { if (apiFn) api = apiFn; if (allowed === null) await load(); return allowed === true; }

  // ── Effet actif (#144, correction du 17/12) ─────────────────────────────────────
  // Les blocs ORDINAIRES qui apparaissent pendant l'effet prennent l'apparence et le matériau choisis (Blocks.spawn →
  // runeOverride). Chaque bloc transformé cassé (main, Auto-Dig, bombe) est compté UNE fois dans la sauvegarde
  // (GameState.runeUse, par nature d'origine) ; le serveur convertit exactement ces blocs dans l'inventaire et renvoie
  // son décompte (`acked`). Restant = restant serveur − blocs cassés pas encore pris en compte par le serveur.
  const _gs = () => (typeof GameState !== 'undefined' ? GameState : null);
  function _use() {
    const g = _gs(); const u = g && g.runeUse;
    return active && u && u.effectId === active.id ? u : null;
  }
  const _sum = o => Object.values(o || {}).reduce((n, v) => n + (Number.isSafeInteger(v) && v > 0 ? v : 0), 0);
  function _setActive(next) {
    const prev = active;
    active = next && next.remaining > 0 ? { id: next.id, item: next.item, total: next.total, remaining: next.remaining,
      acked: Number.isSafeInteger(next.acked) ? next.acked : 0, ackedBy: next.ackedBy && typeof next.ackedBy === 'object' ? next.ackedBy : {} } : null;
    // Décompte serveur (autre appareil, sauvegarde locale perdue) : jamais en dessous de ce que le serveur a compté
    const g = _gs();
    if (active && g && Object.keys(active.ackedBy).length) {
      if (!g.runeUse || g.runeUse.effectId !== active.id) g.runeUse = { effectId: active.id, from: {} };
      for (const [m, n] of Object.entries(active.ackedBy)) if (Number.isSafeInteger(n) && n > (g.runeUse.from[m] ?? 0)) g.runeUse.from[m] = n;
    }
    if (prev && !active && notify) notify(tr('done', { m: _name(prev.item), n: num(prev.total) }));
    if (active && applyToCurrent() && onBlock) try { onBlock(); } catch (_) {}
    if (onChange) try { onChange(); } catch (_) {}
  }
  /** Compatibilité : plus de prévision à recaler (le décompte est dans la sauvegarde). */
  const snapshot = () => 0;
  /** Réponse du serveur à la sauvegarde (`res.data.runes`, absent si fermé). */
  function onSaveState(state) {
    if (state === undefined) return;
    if (state === null) { allowed = false; _setActive(null); return; }
    _setActive(state.active);
  }
  /** Blocs encore à transformer, y compris le bloc transformé affiché (pas encore cassé). */
  const predicted = () => (active ? Math.max(0, active.remaining - Math.max(0, _sum(_use()?.from) - active.acked)) : 0);
  /**
   * Nature tirée remplaçable ? Décision du propriétaire du 17/12 23:38 : la rune garantit STRICTEMENT les 10 prochains
   * blocs ordinaires du matériau choisi — tout minerai est remplacé, même rare (gemmes, saphir, légendaires compris).
   * Jamais : coffres (ils restent possibles et ne consomment rien), blocs festifs, le matériau choisi lui-même (il ne
   * consomme rien). Même règle côté serveur (runes.eligibleNature).
   */
  function eligible(type) {
    if (!active || !type) return false;
    let id = '';
    try { id = Blocks.idOf(type); } catch (_) { id = type.id || ''; }
    return !!id && id !== active.item && !type.isChest && type.category !== 'coffre'
      && !type.festive && !String(id).startsWith('festif_');
  }
  /** Appelé par Blocks.spawn pour chaque bloc qui APPARAÎT (jamais un bloc déjà affiché ni un bloc festif imposé). */
  function runeOverride(nature) {
    if (!active || predicted() <= 0 || !eligible(nature)) return null;
    let type = null;
    try { type = Blocks.byId(active.item); } catch (_) { type = null; }
    if (!type) return null;
    const g = _gs();
    if (g && (!g.runeUse || g.runeUse.effectId !== active.id)) g.runeUse = { effectId: active.id, from: {} };
    return { type, effectId: active.id };
  }
  function _hook() { try { if (typeof Blocks !== 'undefined') Blocks.runeOverride = runeOverride; } catch (_) {} }
  /**
   * Bloc affiché à l'activation, au chargement (F5, autre appareil) ou après une sauvegarde : transformé lui aussi s'il
   * n'est pas encore entamé (PV pleins, aucun coup) — la rune vise les 10 PROCHAINS blocs, celui-ci compris (décision
   * du 17/12 23:38). Jamais un bloc entamé, festif, un coffre ni un bloc déjà transformé. Nature, PV, pièces inchangés.
   * @returns {boolean} true si le bloc affiché vient d'être transformé (l'appelant le redessine)
   */
  function applyToCurrent() {
    let cur = null;
    try { cur = typeof Blocks !== 'undefined' ? Blocks.current : null; } catch (_) { cur = null; }
    if (!cur || cur.runeId || cur.nature || cur.festiveId || cur.handHit) return false;
    if (!(cur.hp > 0) || cur.hp !== cur.maxHp) return false;
    const rune = runeOverride(cur.type);
    if (!rune || !rune.type) return false;
    cur.nature = cur.type;
    cur.type = rune.type;
    cur.runeId = rune.effectId;
    return true;
  }
  _hook();
  /** Le bloc affiché est-il transformé par la rune ? (contour) */
  function willTransform(block) { return !!block && !!block.runeId && !!block.nature; }
  /** Bloc détruit (main, Auto-Dig ou bombe) : un bloc transformé est compté UNE fois. Renvoie le matériau obtenu. */
  function noteBroken(block) {
    if (!willTransform(block)) return null;
    const g = _gs();
    if (!g) return null;
    let id = '';
    try { id = Blocks.idOf(block.nature); } catch (_) { id = ''; }
    if (!id) return null;
    if (!g.runeUse || g.runeUse.effectId !== block.runeId) {
      if (g.runeUse && active && g.runeUse.effectId === active.id) return null;   // bloc d'un effet déjà remplacé
      g.runeUse = { effectId: block.runeId, from: {} };
    }
    g.runeUse.from[id] = (g.runeUse.from[id] ?? 0) + 1;
    if (onChange) try { onChange(); } catch (_) {}
    try { return Blocks.idOf(block.type); } catch (_) { return null; }
  }

  function renderHud(node) {
    if (!node) return;
    const r = predicted();
    if (!active || r <= 0) { node.hidden = true; return; }
    node.hidden = false;
    node.textContent = tr('hud', { m: _name(active.item), r: num(r) });
    node.setAttribute('aria-label', tr('hud_aria', { m: _name(active.item), r: num(r) }));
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
    const box = el('div', 'matshop runeshop');
    if (data.sandbox) box.appendChild(el('p', 'previews-badge', tr('test')));
    box.appendChild(el('p', 'mon-note muted', tr('intro_short', { n: num(data.blocksPerRune) })));
    if (active) {
      const a = el('div', 'rune-active');
      a.appendChild(el('p', 'rune-active-line', tr('active', { m: _name(active.item), r: num(predicted()), n: num(active.total) })));
      a.appendChild(el('p', 'mon-note muted', tr('active_note')));
      box.appendChild(a);
    }
    if (flash) box.appendChild(el('p', 'mon-msg matshop-flash', flash));
    const items = data.items.slice().sort((a, b) => (b.owned > 0) - (a.owned > 0) || (b.unlocked - a.unlocked) || (a.priceCents - b.priceCents));
    if (!items.length) { box.appendChild(el('p', 'mon-note muted', tr('empty'))); host.appendChild(box); return; }
    const ul = el('ul', 'inv-list matshop-list');
    ul.setAttribute('aria-label', tr('title'));
    for (const it of items) {
      const li = el('li', `inv-row has-rar rar-${RANK[it.rarity] == null ? 'commun' : it.rarity} matshop-row${it.unlocked ? '' : ' is-out'}`);
      const info = el('span', 'matshop-info');
      info.append(el('span', 'inv-name', tr('rune', { m: _name(it.item) })),
        el('span', 'matshop-meta', it.unlocked ? `${tr('price')} ${coinsTxt(it.priceCents)}${it.owned ? ` · ${tr('owned', { n: num(it.owned) })}` : ''}` : tr('locked', { d: num(it.minDepth || 1) })));
      li.append(_ico(it.item), info);
      const btns = el('span', 'rune-btns');
      if (it.owned > 0) {
        const b = el('button', 'inv-sell rune-activate', tr('activate')); b.type = 'button';
        b.disabled = !!active;
        if (active) b.title = tr('busy');
        b.setAttribute('aria-label', `${tr('activate')} — ${tr('rune', { m: _name(it.item) })}`);
        b.addEventListener('click', () => { pending = { item: it.item, mode: 'activate' }; flash = null; _draw(); });
        btns.appendChild(b);
      }
      if (it.unlocked && it.enabled) {
        const open = !!(pending && pending.item === it.item && pending.mode === 'buy');
        const b = el('button', 'inv-sell matshop-buy', tr('buy')); b.type = 'button';
        b.setAttribute('aria-expanded', String(open));
        b.setAttribute('aria-label', `${tr('buy')} — ${tr('rune', { m: _name(it.item) })}`);
        b.addEventListener('click', () => { pending = open ? null : { item: it.item, mode: 'buy', qty: 1 }; flash = null; _draw(); });
        btns.appendChild(b);
      }
      li.appendChild(btns);
      ul.appendChild(li);
      if (pending && pending.item === it.item) { const f = el('li', 'inv-sell-li'); f.appendChild(pending.mode === 'buy' ? _buyForm(it) : _actForm(it)); ul.appendChild(f); }
    }
    box.appendChild(ul);
    box.appendChild(el('p', 'mon-note muted', tr('intro', { n: num(data.blocksPerRune), m: tr('material') })));
    if (data.recent && data.recent.length) {
      const d = el('details', 'mon-hist');
      d.appendChild(el('summary', null, tr('history')));
      const hl = el('ul', 'mon-hist-list');
      for (const r of data.recent) hl.appendChild(el('li', null, `${num(r.qty)} × ${tr('rune', { m: _name(r.item) })} — ${coinsTxt(r.totalCents)} ${tr('coins')}`));
      d.appendChild(hl);
      box.appendChild(d);
    }
    host.appendChild(box);
    const f = host.querySelector('.matshop-form');
    if (f && pending && pending.scroll !== false) { pending.scroll = false; try { f.scrollIntoView({ block: 'nearest' }); } catch (_) {} }
  }

  function _buyForm(it) {
    const f = el('div', 'mon-form matshop-form');
    f.setAttribute('role', 'group'); f.setAttribute('aria-label', `${tr('buy')} — ${tr('rune', { m: _name(it.item) })}`);
    f.appendChild(el('p', 'mon-note', tr('intro', { n: num(data.blocksPerRune), m: _name(it.item) })));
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

  function _actForm(it) {
    const f = el('div', 'mon-form matshop-form rune-act-form');
    f.setAttribute('role', 'group'); f.setAttribute('aria-label', tr('act_title', { m: _name(it.item) }));
    f.appendChild(el('p', 'mon-note rune-act-title', tr('act_title', { m: _name(it.item) })));
    f.appendChild(el('p', 'mon-note', tr('act_body', { n: num(data.blocksPerRune), m: _name(it.item) })));
    if (data.sandbox) f.appendChild(el('p', 'mon-note muted', tr('test')));
    const ok = el('button', 'btn btn-primary matshop-confirm', tr('act_confirm')); ok.type = 'button';
    ok.disabled = !!active || !!pending.busy;
    const no = el('button', 'btn mon-cancel', tr('cancel')); no.type = 'button'; no.dataset.navBack = '';
    no.addEventListener('click', () => { pending = null; _draw(); });
    ok.addEventListener('click', () => _sendActivate(it));
    const btns = el('div', 'mon-actions'); btns.append(ok, no);
    f.appendChild(btns);
    if (pending.msg) f.appendChild(el('p', 'mon-msg', pending.msg));
    return f;
  }

  function _errMsg(r) {
    const code = r && r.data && r.data.code;
    return !r || !r.status ? tr('e_net') : (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : (r.data && r.data.error) || tr('err'));
  }

  async function _sendBuy(it) {
    if (!pending || pending.busy) return;
    const q = Math.floor(Number(pending.qty) || 0);
    if (!(q >= 1 && q <= 100)) return;
    if (!pending.requestId || pending.sentQty !== q) { pending.requestId = _reqId(); pending.sentQty = q; }
    pending.busy = true; pending.msg = tr('sending'); _draw();
    const body = { item: it.item, qty: q, unitCents: it.priceCents, requestId: pending.requestId };
    let r = { ok: false, status: 0, data: null };
    try { r = buyer ? await buyer(body) : await api('POST', '/api/runes/buy', body); } catch (_) {}
    if (r && r.ok) {
      const c = coinsTxt(r.data && Number.isSafeInteger(r.data.totalCents) ? r.data.totalCents : it.priceCents * q);
      flash = tr(r.data && r.data.sandbox ? 'ok_test' : 'ok', { q: num(q), m: _name(it.item), c });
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

  async function _sendActivate(it) {
    if (!pending || pending.busy) return;
    if (!pending.requestId) pending.requestId = _reqId();
    pending.busy = true; pending.msg = tr('sending'); _draw();
    const body = { item: it.item, requestId: pending.requestId };
    let r = { ok: false, status: 0, data: null };
    try { r = activator ? await activator(body) : await api('POST', '/api/runes/activate', body); } catch (_) {}
    if (r && r.ok) {
      flash = tr('act_ok', { m: _name(it.item), n: num(r.data && r.data.effect ? r.data.effect.total : data.blocksPerRune) });
      pending = null;
      if (r.data && r.data.effect) _setActive(r.data.effect);
      if (notify) notify(flash);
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


  // ── Accès rapide depuis l'écran de minage (GO UX du propriétaire du 18/12) ─────
  // Icône ronde 🔮 à droite du bloc : stock total (ou blocs restants si une rune est active) ; un toucher ouvre UN
  // sélecteur compact des runes possédées (matériau, quantité, Activer → confirmation compacte). Sans stock ni effet :
  // icône grisée, un toucher ouvre la Boutique → Runes. Rune active : matériau et blocs restants, aucune activation
  // possible (une seule rune à la fois, rien n'est consommé par erreur). Le serveur garde le dernier mot (409).
  let qBtn = null, qPanel = null, qOpen = false, qConfirm = null, qBusy = false, qMsg = null, qShop = null;
  const _owned = () => (data && Array.isArray(data.items) ? data.items.filter(i => i.owned > 0) : []);
  const ownedTotal = () => _owned().reduce((n, i) => n + i.owned, 0);
  /** État de l'icône : 'hidden' | 'active' | 'stock' | 'off'. */
  function quickState() {
    if (allowed !== true || !data) return 'hidden';
    if (active && predicted() > 0) return 'active';
    return ownedTotal() > 0 ? 'stock' : 'off';
  }
  function _qParts() {
    if (!qBtn) return null;
    if (!qBtn.querySelector('.rune-quick-ico')) {
      qBtn.textContent = '';
      const ico = el('span', 'rune-quick-ico', '🔮'); ico.setAttribute('aria-hidden', 'true');
      ico.dataset.uiIcon = 'runes';   // image de l'atelier (#167), repli 🔮
      const n = el('span', 'rune-quick-n', ''); n.setAttribute('aria-hidden', 'true');
      qBtn.append(ico, n);
    }
    return { n: qBtn.querySelector('.rune-quick-n') };
  }
  function renderQuick(btn, panel, deps = {}) {
    if (btn) qBtn = btn;
    if (panel) qPanel = panel;
    if (typeof deps.shop === 'function') qShop = deps.shop;
    if (!qBtn) return;
    const st = quickState();
    if (st === 'hidden') { qBtn.hidden = true; closeQuick(); return; }
    const p = _qParts();
    qBtn.hidden = false;
    qBtn.classList.toggle('is-off', st === 'off');
    qBtn.classList.toggle('is-active', st === 'active');
    qBtn.setAttribute('aria-haspopup', st === 'off' ? 'false' : 'dialog');
    qBtn.setAttribute('aria-expanded', String(qOpen));
    const total = ownedTotal();
    const label = st === 'active' ? tr('q_act_aria', { m: _name(active.item), r: num(predicted()) })
      : st === 'stock' ? tr('q_aria', { n: num(total) }) : tr('q_off');
    qBtn.setAttribute('aria-label', label);
    qBtn.title = label;
    p.n.hidden = st === 'off';
    p.n.textContent = st === 'active' ? num(predicted()) : num(total);
    if (typeof UiIcons !== 'undefined') UiIcons.decorate(qBtn);   // sans effet si l'image est déjà en place
    if (qOpen) _drawQuick();
  }
  /** Toucher de l'icône : Boutique (grisée) ou sélecteur (état serveur rechargé d'abord : autre appareil, autre onglet). */
  async function onQuick() {
    if (qOpen) { closeQuick(); return; }
    if (quickState() === 'off') { if (qShop) qShop(); return; }
    qOpen = true; qConfirm = null; qMsg = null; _drawQuick();
    await load();
    if (!qOpen) return;
    if (quickState() === 'off') { closeQuick(); if (qShop) qShop(); return; }
    renderQuick();
  }
  function closeQuick() {
    const was = qOpen;
    qOpen = false; qConfirm = null; qMsg = null;
    if (qPanel) { qPanel.hidden = true; qPanel.textContent = ''; }
    if (qBtn) qBtn.setAttribute('aria-expanded', 'false');
    if (was && qBtn && qPanel && qPanel.contains(document.activeElement)) try { qBtn.focus(); } catch (_) {}
  }
  const isQuickOpen = () => qOpen;
  function _drawQuick() {
    if (!qPanel) return;
    const keepFocus = qPanel.contains(document.activeElement) ? document.activeElement.dataset.qf : null;
    qPanel.hidden = false;
    qPanel.textContent = '';
    qPanel.setAttribute('role', 'dialog');
    qPanel.setAttribute('aria-label', tr('q_title'));
    const head = el('div', 'rune-pick-head');
    head.appendChild(el('span', 'rune-pick-title', `🔮 ${tr('q_title')}`));
    const x = el('button', 'rune-pick-x', '✕'); x.type = 'button'; x.dataset.qf = 'x';
    x.setAttribute('aria-label', tr('q_close'));
    x.addEventListener('click', closeQuick);
    head.appendChild(x);
    qPanel.appendChild(head);
    if (!data) { qPanel.appendChild(el('p', 'rune-pick-note', tr('loading'))); return; }
    if (data.sandbox) qPanel.appendChild(el('p', 'rune-pick-note previews-badge', tr('test')));
    const on = !!(active && predicted() > 0);
    if (on) {
      const a = el('div', 'rune-pick-active');
      a.append(_ico(active.item), el('span', 'rune-pick-line', tr('q_line', { m: _name(active.item), r: num(predicted()), n: num(active.total) })));
      qPanel.appendChild(a);
      qPanel.appendChild(el('p', 'rune-pick-note', tr('q_one')));
    }
    const owned = _owned().sort((a, b) => (RANK[a.rarity] ?? 0) - (RANK[b.rarity] ?? 0) || a.priceCents - b.priceCents);
    if (!owned.length && !on) qPanel.appendChild(el('p', 'rune-pick-note', tr('q_none')));
    if (owned.length) {
      const ul = el('ul', 'rune-pick-list');
      for (const it of owned) {
        const li = el('li', `rune-pick-row${qConfirm === it.item ? ' is-confirm' : ''}`);
        if (qConfirm === it.item && !on) {
          li.appendChild(el('span', 'rune-pick-ask', tr('q_confirm', { n: num(data.blocksPerRune), m: _name(it.item) })));
          const btns = el('span', 'rune-pick-btns');
          const ok = el('button', 'rune-pick-ok', qBusy ? tr('sending') : tr('act_confirm')); ok.type = 'button'; ok.dataset.qf = `ok-${it.item}`;
          ok.disabled = qBusy;
          ok.addEventListener('click', () => _quickActivate(it));
          const no = el('button', 'rune-pick-no', tr('cancel')); no.type = 'button'; no.dataset.qf = `no-${it.item}`;
          no.disabled = qBusy;
          no.addEventListener('click', () => { qConfirm = null; qMsg = null; _drawQuick(); });
          btns.append(ok, no);
          li.appendChild(btns);
        } else {
          li.append(_ico(it.item), el('span', 'rune-pick-name', _name(it.item)), el('span', 'rune-pick-qty', `×${num(it.owned)}`));
          const b = el('button', 'rune-pick-go', tr('activate')); b.type = 'button'; b.dataset.qf = `go-${it.item}`;
          b.disabled = on || qBusy;
          b.setAttribute('aria-label', `${tr('activate')} — ${tr('rune', { m: _name(it.item) })} (×${num(it.owned)})`);
          if (on) b.title = tr('busy');
          b.addEventListener('click', () => { qConfirm = it.item; qMsg = null; _drawQuick(); });
          li.appendChild(b);
        }
        ul.appendChild(li);
      }
      qPanel.appendChild(ul);
    }
    if (qMsg) qPanel.appendChild(el('p', 'rune-pick-msg', qMsg));
    const shop = el('button', 'rune-pick-shop', tr('q_shop')); shop.type = 'button'; shop.dataset.qf = 'shop';
    shop.addEventListener('click', () => { closeQuick(); if (qShop) qShop(); });
    qPanel.appendChild(shop);
    const f = keepFocus && qPanel.querySelector(`[data-qf="${keepFocus}"]`) || (qConfirm && qPanel.querySelector('.rune-pick-ok'));
    if (f) try { f.focus({ preventScroll: true }); } catch (_) {}
  }
  let qReq = null;
  async function _quickActivate(it) {
    if (qBusy || !qOpen) return;
    if (!qReq || qReq.item !== it.item) qReq = { item: it.item, id: _reqId() };   // réseau coupé : même clé, jamais 2 runes
    qBusy = true; qMsg = null; _drawQuick();
    let r = { ok: false, status: 0, data: null };
    try { r = activator ? await activator({ item: it.item, requestId: qReq.id }) : await api('POST', '/api/runes/activate', { item: it.item, requestId: qReq.id }); } catch (_) {}
    qBusy = false;
    if (r && r.ok) {
      qReq = null;
      const msg = tr('act_ok', { m: _name(it.item), n: num(r.data && r.data.effect ? r.data.effect.total : data.blocksPerRune) });
      closeQuick();
      if (r.data && r.data.effect) _setActive(r.data.effect);
      if (notify) notify(msg);
      await load();
      return;
    }
    if (r && r.handled) { qReq = null; closeQuick(); return; }
    if (r && r.status) qReq = null;                     // refus définitif : nouvelle clé à la prochaine tentative
    qMsg = _errMsg(r);
    if (r && r.status === 409) { qConfirm = null; await load(); }
    if (qOpen) _drawQuick();
  }

  const isOpen = () => allowed === true;
  const getActive = () => active;

  return { setDeps, access, load, render, renderHud, onSaveState, snapshot, eligible, runeOverride, applyToCurrent, willTransform, noteBroken, predicted, isOpen, getActive, tr, _txt: TXT,
    renderQuick, onQuick, closeQuick, isQuickOpen, quickState, ownedTotal };
})();
if (typeof module !== 'undefined') module.exports = DigRunes;
