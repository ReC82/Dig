/**
 * monuments.js — Inventaire permanent et monuments communautaires (#132). Public : onglet Collection → 🎒 Inventaire
 * (liste compacte triée par rareté décroissante, tri quantité/nom, recherche) ; en avant-première : fiche « 🧪 Aperçu »
 * (#131). Deux drapeaux serveur séparés (inventaire / monuments). Tout vient du serveur (GET /api/monuments) : un
 * compte sans accès ne reçoit qu'un 404 et ce module ne dessine rien.
 *
 * Règle du propriétaire (09/12/2026) : AUCUN don automatique. Le joueur choisit le monument, le matériau et la
 * quantité, voit son stock, le reste à construire et le stock restant, puis CONFIRME. Chaque don porte une clé
 * de requête unique, réutilisée si le réseau coupe : le serveur ne débite jamais deux fois.
 */
const DigMonuments = (() => {
  'use strict';

  const TXT = {
    fr: {
      sell: 'Vendre', sell_title: 'Vendre {m}', unit_price: 'Prix unitaire', sell_total: 'Total', sell_after: 'Après la vente : il te restera {s}.',
      sell_confirm: 'Confirmer la vente', sell_ok: 'Vendu : {q} × {m} pour {c} pièces.', sell_ok_test: 'Vente de TEST : {q} × {m} (aurait rapporté {c} pièces, rien n\'est crédité).',
      sell_intro: 'Tu peux vendre au jeu les matériaux dont tu n\'as pas besoin, contre des pièces. Rien n\'est vendu sans ta confirmation. Pense aux monuments avant de vendre !',
      sell_test: 'Vente de TEST : ton stock de test baisse, aucune pièce n\'est créditée.', sell_cap: 'Plafond du jour : encore {c} pièces de ventes possibles sur {t}. Remise à zéro à minuit (heure de Belgique), dans {h}.', sell_cap_max: 'Le plafond du jour permet d\'en vendre {n} au plus.', sell_cap_zero: 'Plafond du jour atteint : reviens après minuit (heure de Belgique), dans {h}.',
      e_price_changed: 'Le prix vient de changer : vérifie-le puis confirme à nouveau.', e_item_disabled: 'La vente de ce matériau est suspendue.',
      e_daily_cap: 'Plafond de ventes du jour atteint pour cette quantité.', e_not_sellable: 'Ce matériau ne se vend pas.', e_no_save: 'Joue d\'abord quelques blocs pour avoir une sauvegarde.',
      sell_err: 'La vente a échoué.', e_net_sell: 'Réseau indisponible : réessaie, ta vente ne sera pas comptée deux fois.', coins: 'pièces',
      tab_inv: '🎒 Inventaire', tab_mon: '🎅 Monuments', tab_gal: '🖼️ Galerie',
      sandbox: 'Avant-première : stock et dons de TEST, sans effet sur ta vraie partie.',
      off_title: '⛏️ Ton Auto-Dig a miné {b} blocs : +{n} matériaux', off_note: 'Déjà ajoutés à ton inventaire 🎒.', off_test: 'Stock de TEST (avant-première).',
      inv_intro: 'Chaque bloc détruit et validé (à la main, Auto-Dig ou mixte) ajoute 1 matériau. Rien ne part tout seul : c\'est toi qui choisis quoi donner.',
      inv_since: 'Collecte depuis le {d}.', inv_empty: 'Ton inventaire est vide pour l\'instant : mine des blocs, ils s\'ajoutent ici.',
      inv_total: '{n} matériaux · {k} types', sort_label: 'Trier', s_rarity: 'Rareté', s_qty: 'Quantité', s_name: 'Nom',
      search: 'Rechercher un matériau', no_match: 'Aucun matériau ne correspond.', col_name: 'Matériau', col_rarity: 'Rareté', col_qty: 'Quantité',
      mon_sandbox: 'Monuments en avant-première : dons de TEST, sans effet sur ton vrai inventaire.',
      mon_empty: 'Aucun monument en construction pour l\'instant.', gal_empty: 'Aucun monument terminé pour l\'instant.',
      ph_open: 'En construction', ph_upcoming: 'Bientôt', ph_ended: 'Terminé (incomplet)', ph_completed: 'Achevé ✨',
      until: 'Jusqu\'au {d}', from: 'À partir du {d}', progress: '{p} % construit',
      need_line: '{g} / {n}', you_have: 'Ton stock : {n}', give: 'Donner',
      form_title: 'Donner {m}', available: 'Disponible', remaining: 'Reste à construire', qty: 'Quantité', all: 'Tout',
      after: 'Après ce don : il te restera {s}, il manquera {r} au monument.', confirm: 'Confirmer le don', cancel: 'Annuler',
      sending: 'Envoi…', thanks: 'Merci ! {q} × {m} donnés.', nothing: 'Rien à donner : stock vide ou matériau déjà complet.',
      contributors: 'Contributeurs ({n})', you: 'toi', my_share: 'Ta part : {u} matériaux ({s} %), rang {r}.',
      share: '{s} %', reward: 'Récompense', history: 'Mes derniers dons', gal_you: '🏅 Tu as contribué', gal_count: '{n} contributeurs',
      err: 'Le don a échoué.', e_insufficient_stock: 'Stock insuffisant.', e_over_need: 'C\'est plus que ce qu\'il manque.',
      e_item_complete: 'Ce matériau est déjà complet.', e_completed: 'Monument déjà achevé.', e_closed: 'Monument fermé.', e_upcoming: 'Pas encore ouvert.',
      back: '← Monuments', back_gal: '← Galerie', stage: 'Stade {p} %', next_stage: 'Prochaine étape à {p} %', stage_done: 'Monument achevé : merci à tous !',
      left_days: '⏳ {n} j', left_hours: '⏳ {n} h', ends_on: 'Fin le {d}', starts_on: 'Dès le {d}', ended_short: 'Terminé', done_short: '✨ Achevé',
      open_detail: 'Ouvrir {m}', mats: 'Matériaux', line_done: 'Complet ✓', stock_short: '🎒 {n}', stock_title: 'Ton stock : {n}',
      give_title: 'Donner {m}', give_off: 'Stock vide : mine ce matériau pour pouvoir le donner.', rules: 'Règles et infos', tile_mine: 'Tu as contribué',
      e_net: 'Réseau indisponible : réessaie, ton don ne sera pas compté deux fois.', loading: 'Chargement…', load_err: 'Impossible de charger les monuments.',
    },
    en: {
      sell: 'Sell', sell_title: 'Sell {m}', unit_price: 'Unit price', sell_total: 'Total', sell_after: 'After the sale you\'ll have {s} left.',
      sell_confirm: 'Confirm sale', sell_ok: 'Sold: {q} × {m} for {c} coins.', sell_ok_test: 'TEST sale: {q} × {m} (would have earned {c} coins, nothing is credited).',
      sell_intro: 'You can sell materials you don\'t need to the game for coins. Nothing is sold without your confirmation. Think of the monuments before selling!',
      sell_test: 'TEST sale: your test stock goes down, no coins are credited.', sell_cap: 'Daily limit: you can still sell for {c} of {t} coins. Resets at midnight (Belgian time), in {h}.', sell_cap_max: 'Today\'s limit lets you sell {n} at most.', sell_cap_zero: 'Daily limit reached: come back after midnight (Belgian time), in {h}.',
      e_price_changed: 'The price just changed: check it and confirm again.', e_item_disabled: 'Selling this material is paused.',
      e_daily_cap: 'Daily sales limit reached for this quantity.', e_not_sellable: 'This material can\'t be sold.', e_no_save: 'Mine a few blocks first so you have a save.',
      sell_err: 'The sale failed.', e_net_sell: 'Network unavailable: try again, your sale won\'t be counted twice.', coins: 'coins',
      tab_inv: '🎒 Inventory', tab_mon: '🎅 Monuments', tab_gal: '🖼️ Gallery',
      sandbox: 'Preview: TEST stock and donations, with no effect on your real game.',
      off_title: '⛏️ Your Auto-Dig mined {b} blocks: +{n} materials', off_note: 'Already added to your inventory 🎒.', off_test: 'TEST stock (preview).',
      inv_intro: 'Every destroyed and validated block (by hand, Auto-Dig or mixed) adds 1 material. Nothing leaves on its own: you choose what to give.',
      inv_since: 'Collecting since {d}.', inv_empty: 'Your inventory is empty for now: mine blocks and they show up here.',
      inv_total: '{n} materials · {k} types', sort_label: 'Sort', s_rarity: 'Rarity', s_qty: 'Quantity', s_name: 'Name',
      search: 'Search a material', no_match: 'No material matches.', col_name: 'Material', col_rarity: 'Rarity', col_qty: 'Quantity',
      mon_sandbox: 'Monuments in preview: TEST donations, with no effect on your real inventory.',
      mon_empty: 'No monument under construction right now.', gal_empty: 'No finished monument yet.',
      ph_open: 'Under construction', ph_upcoming: 'Soon', ph_ended: 'Over (unfinished)', ph_completed: 'Completed ✨',
      until: 'Until {d}', from: 'From {d}', progress: '{p}% built',
      need_line: '{g} / {n}', you_have: 'Your stock: {n}', give: 'Give',
      form_title: 'Give {m}', available: 'Available', remaining: 'Still needed', qty: 'Quantity', all: 'All',
      after: 'After this donation you\'ll have {s} left and the monument will still need {r}.', confirm: 'Confirm donation', cancel: 'Cancel',
      sending: 'Sending…', thanks: 'Thank you! {q} × {m} given.', nothing: 'Nothing to give: empty stock or material already complete.',
      contributors: 'Contributors ({n})', you: 'you', my_share: 'Your share: {u} materials ({s}%), rank {r}.',
      share: '{s}%', reward: 'Reward', history: 'My latest donations', gal_you: '🏅 You contributed', gal_count: '{n} contributors',
      err: 'The donation failed.', e_insufficient_stock: 'Not enough stock.', e_over_need: 'That\'s more than what\'s missing.',
      e_item_complete: 'This material is already complete.', e_completed: 'Monument already completed.', e_closed: 'Monument closed.', e_upcoming: 'Not open yet.',
      back: '← Monuments', back_gal: '← Gallery', stage: 'Stage {p} %', next_stage: 'Next stage at {p} %', stage_done: 'Monument finished: thank you all!',
      left_days: '⏳ {n} d', left_hours: '⏳ {n} h', ends_on: 'Ends {d}', starts_on: 'From {d}', ended_short: 'Ended', done_short: '✨ Finished',
      open_detail: 'Open {m}', mats: 'Materials', line_done: 'Complete ✓', stock_short: '🎒 {n}', stock_title: 'Your stock: {n}',
      give_title: 'Give {m}', give_off: 'Out of stock: mine this material to be able to give it.', rules: 'Rules and info', tile_mine: 'You contributed',
      e_net: 'Network unavailable: try again, your donation won\'t be counted twice.', loading: 'Loading…', load_err: 'Couldn\'t load the monuments.',
    },
    nl: {
      sell: 'Verkopen', sell_title: '{m} verkopen', unit_price: 'Prijs per stuk', sell_total: 'Totaal', sell_after: 'Na de verkoop heb je nog {s}.',
      sell_confirm: 'Verkoop bevestigen', sell_ok: 'Verkocht: {q} × {m} voor {c} munten.', sell_ok_test: 'TEST-verkoop: {q} × {m} (zou {c} munten opbrengen, er wordt niets bijgeschreven).',
      sell_intro: 'Je kunt materialen die je niet nodig hebt aan het spel verkopen voor munten. Niets wordt verkocht zonder jouw bevestiging. Denk aan de monumenten voor je verkoopt!',
      sell_test: 'TEST-verkoop: je testvoorraad daalt, er worden geen munten bijgeschreven.', sell_cap: 'Daglimiet: je kunt nog voor {c} van {t} munten verkopen. Wordt om middernacht (Belgische tijd) gereset, over {h}.', sell_cap_max: 'Met de daglimiet kun je er hoogstens {n} verkopen.', sell_cap_zero: 'Daglimiet bereikt: kom terug na middernacht (Belgische tijd), over {h}.',
      e_price_changed: 'De prijs is net veranderd: controleer hem en bevestig opnieuw.', e_item_disabled: 'De verkoop van dit materiaal is gepauzeerd.',
      e_daily_cap: 'Daglimiet voor verkopen bereikt voor dit aantal.', e_not_sellable: 'Dit materiaal kan niet verkocht worden.', e_no_save: 'Hak eerst een paar blokken zodat je een opslag hebt.',
      sell_err: 'De verkoop is mislukt.', e_net_sell: 'Netwerk niet beschikbaar: probeer opnieuw, je verkoop telt niet dubbel.', coins: 'munten',
      tab_inv: '🎒 Inventaris', tab_mon: '🎅 Monumenten', tab_gal: '🖼️ Galerij',
      sandbox: 'Voorproefje: TEST-voorraad en -giften, zonder invloed op je echte spel.',
      off_title: '⛏️ Je Auto-Dig heeft {b} blokken gedolven: +{n} materialen', off_note: 'Al toegevoegd aan je inventaris 🎒.', off_test: 'TEST-voorraad (voorproef).',
      inv_intro: 'Elk vernietigd en gevalideerd blok (met de hand, Auto-Dig of gemengd) geeft 1 materiaal. Niets gaat vanzelf weg: jij kiest wat je geeft.',
      inv_since: 'Verzameld sinds {d}.', inv_empty: 'Je inventaris is nog leeg: hak blokken en ze verschijnen hier.',
      inv_total: '{n} materialen · {k} soorten', sort_label: 'Sorteren', s_rarity: 'Zeldzaamheid', s_qty: 'Aantal', s_name: 'Naam',
      search: 'Zoek een materiaal', no_match: 'Geen enkel materiaal komt overeen.', col_name: 'Materiaal', col_rarity: 'Zeldzaamheid', col_qty: 'Aantal',
      mon_sandbox: 'Monumenten als voorproefje: TEST-giften, zonder invloed op je echte inventaris.',
      mon_empty: 'Er wordt nu geen monument gebouwd.', gal_empty: 'Nog geen voltooid monument.',
      ph_open: 'In aanbouw', ph_upcoming: 'Op komst', ph_ended: 'Voorbij (onvoltooid)', ph_completed: 'Voltooid ✨',
      until: 'Tot {d}', from: 'Vanaf {d}', progress: '{p}% gebouwd',
      need_line: '{g} / {n}', you_have: 'Jouw voorraad: {n}', give: 'Geven',
      form_title: '{m} geven', available: 'Beschikbaar', remaining: 'Nog nodig', qty: 'Aantal', all: 'Alles',
      after: 'Na deze gift heb je nog {s} en heeft het monument nog {r} nodig.', confirm: 'Gift bevestigen', cancel: 'Annuleren',
      sending: 'Versturen…', thanks: 'Bedankt! {q} × {m} gegeven.', nothing: 'Niets te geven: lege voorraad of materiaal al compleet.',
      contributors: 'Bijdragers ({n})', you: 'jij', my_share: 'Jouw deel: {u} materialen ({s}%), plaats {r}.',
      share: '{s}%', reward: 'Beloning', history: 'Mijn laatste giften', gal_you: '🏅 Jij hebt bijgedragen', gal_count: '{n} bijdragers',
      err: 'De gift is mislukt.', e_insufficient_stock: 'Onvoldoende voorraad.', e_over_need: 'Dat is meer dan wat ontbreekt.',
      e_item_complete: 'Dit materiaal is al compleet.', e_completed: 'Monument al voltooid.', e_closed: 'Monument gesloten.', e_upcoming: 'Nog niet open.',
      back: '← Monumenten', back_gal: '← Galerij', stage: 'Fase {p} %', next_stage: 'Volgende fase bij {p} %', stage_done: 'Monument voltooid: bedankt allemaal!',
      left_days: '⏳ {n} d', left_hours: '⏳ {n} u', ends_on: 'Eindigt {d}', starts_on: 'Vanaf {d}', ended_short: 'Afgelopen', done_short: '✨ Voltooid',
      open_detail: '{m} openen', mats: 'Materialen', line_done: 'Compleet ✓', stock_short: '🎒 {n}', stock_title: 'Jouw voorraad: {n}',
      give_title: '{m} geven', give_off: 'Geen voorraad: delf dit materiaal om het te kunnen geven.', rules: 'Regels en info', tile_mine: 'Je hebt bijgedragen',
      e_net: 'Netwerk niet beschikbaar: probeer opnieuw, je gift telt niet dubbel.', loading: 'Laden…', load_err: 'De monumenten konden niet worden geladen.',
    },
    es: {
      sell: 'Vender', sell_title: 'Vender {m}', unit_price: 'Precio por unidad', sell_total: 'Total', sell_after: 'Tras la venta te quedarán {s}.',
      sell_confirm: 'Confirmar la venta', sell_ok: 'Vendido: {q} × {m} por {c} monedas.', sell_ok_test: 'Venta de PRUEBA: {q} × {m} (habría dado {c} monedas, no se acredita nada).',
      sell_intro: 'Puedes vender al juego los materiales que no necesitas a cambio de monedas. Nada se vende sin tu confirmación. ¡Piensa en los monumentos antes de vender!',
      sell_test: 'Venta de PRUEBA: tu reserva de prueba baja, no se acredita ninguna moneda.', sell_cap: 'Límite diario: aún puedes vender por {c} de {t} monedas. Se reinicia a medianoche (hora de Bélgica), dentro de {h}.', sell_cap_max: 'El límite diario te permite vender {n} como máximo.', sell_cap_zero: 'Límite diario alcanzado: vuelve después de medianoche (hora de Bélgica), dentro de {h}.',
      e_price_changed: 'El precio acaba de cambiar: revísalo y confirma de nuevo.', e_item_disabled: 'La venta de este material está en pausa.',
      e_daily_cap: 'Límite diario de ventas alcanzado para esta cantidad.', e_not_sellable: 'Este material no se puede vender.', e_no_save: 'Pica primero unos bloques para tener una partida guardada.',
      sell_err: 'La venta ha fallado.', e_net_sell: 'Red no disponible: vuelve a intentarlo, tu venta no contará dos veces.', coins: 'monedas',
      tab_inv: '🎒 Inventario', tab_mon: '🎅 Monumentos', tab_gal: '🖼️ Galería',
      sandbox: 'Avance: reserva y donaciones de PRUEBA, sin efecto en tu partida real.',
      off_title: '⛏️ Tu Auto-Dig ha minado {b} bloques: +{n} materiales', off_note: 'Ya añadidos a tu inventario 🎒.', off_test: 'Stock de PRUEBA (avance).',
      inv_intro: 'Cada bloque destruido y validado (a mano, Auto-Dig o mixto) añade 1 material. Nada se va solo: tú eliges qué donar.',
      inv_since: 'Recolectando desde el {d}.', inv_empty: 'Tu inventario está vacío por ahora: pica bloques y aparecerán aquí.',
      inv_total: '{n} materiales · {k} tipos', sort_label: 'Ordenar', s_rarity: 'Rareza', s_qty: 'Cantidad', s_name: 'Nombre',
      search: 'Buscar un material', no_match: 'Ningún material coincide.', col_name: 'Material', col_rarity: 'Rareza', col_qty: 'Cantidad',
      mon_sandbox: 'Monumentos en avance: donaciones de PRUEBA, sin efecto en tu inventario real.',
      mon_empty: 'Ningún monumento en construcción por ahora.', gal_empty: 'Aún no hay ningún monumento terminado.',
      ph_open: 'En construcción', ph_upcoming: 'Próximamente', ph_ended: 'Terminado (incompleto)', ph_completed: 'Completado ✨',
      until: 'Hasta el {d}', from: 'Desde el {d}', progress: '{p} % construido',
      need_line: '{g} / {n}', you_have: 'Tu reserva: {n}', give: 'Donar',
      form_title: 'Donar {m}', available: 'Disponible', remaining: 'Falta construir', qty: 'Cantidad', all: 'Todo',
      after: 'Tras esta donación te quedarán {s} y al monumento le faltarán {r}.', confirm: 'Confirmar donación', cancel: 'Cancelar',
      sending: 'Enviando…', thanks: '¡Gracias! {q} × {m} donados.', nothing: 'Nada que donar: reserva vacía o material ya completo.',
      contributors: 'Contribuyentes ({n})', you: 'tú', my_share: 'Tu parte: {u} materiales ({s} %), puesto {r}.',
      share: '{s} %', reward: 'Recompensa', history: 'Mis últimas donaciones', gal_you: '🏅 Has contribuido', gal_count: '{n} contribuyentes',
      err: 'La donación ha fallado.', e_insufficient_stock: 'Reserva insuficiente.', e_over_need: 'Es más de lo que falta.',
      e_item_complete: 'Este material ya está completo.', e_completed: 'Monumento ya completado.', e_closed: 'Monumento cerrado.', e_upcoming: 'Aún no está abierto.',
      back: '← Monumentos', back_gal: '← Galería', stage: 'Fase {p} %', next_stage: 'Próxima fase al {p} %', stage_done: 'Monumento terminado: ¡gracias a todos!',
      left_days: '⏳ {n} d', left_hours: '⏳ {n} h', ends_on: 'Termina el {d}', starts_on: 'Desde el {d}', ended_short: 'Terminado', done_short: '✨ Terminado',
      open_detail: 'Abrir {m}', mats: 'Materiales', line_done: 'Completo ✓', stock_short: '🎒 {n}', stock_title: 'Tu stock: {n}',
      give_title: 'Dar {m}', give_off: 'Sin stock: mina este material para poder darlo.', rules: 'Reglas e info', tile_mine: 'Has contribuido',
      e_net: 'Red no disponible: vuelve a intentarlo, tu donación no contará dos veces.', loading: 'Cargando…', load_err: 'No se pudieron cargar los monumentos.',
    },
  };
  const _lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(key, vars = {}) {
    const d = TXT[_lang()] || TXT.en;
    const s = d[key] ?? TXT.fr[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  }
  const loc = (o) => (o && (o[_lang()] || o.fr || o.en)) || '';
  const num = n => Number(n || 0).toLocaleString(_lang());
  const day = iso => { try { return new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`).toLocaleDateString(_lang(), { day: 'numeric', month: 'long' }); } catch (_) { return iso; } };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const SORTS = ['rarity', 'qty', 'name'];
  const RANK = { commun: 0, 'peu-commun': 1, rare: 2, epique: 3, legendaire: 4 };
  const RAR_FR = { commun: 'Commun', 'peu-commun': 'Peu commun', rare: 'Rare', epique: 'Épique', legendaire: 'Légendaire' };
  /** Libellé de rareté du jeu (clés « rarity.* » partagées avec la collection), repli français. */
  function _rarLabel(r) {
    const k = RANK[r] == null ? 'commun' : r;
    try { if (typeof I18n !== 'undefined' && I18n.has(`rarity.${k.replace('-', '_')}`, _lang())) return I18n.t(`rarity.${k.replace('-', '_')}`); } catch (_) {}
    return RAR_FR[k];
  }

  let api = null, data = null, tab = 'inv', sort = 'rarity', query = '', host = null, pending = null;
  // Revente volontaire (#134) : barème et stock vendable du serveur (null = vente fermée pour ce compte), formulaire ouvert,
  // et fonction de vente fournie par le jeu (envoi de la sauvegarde, main de jeu, solde mis à jour)
  let sale = null, sellPending = null, seller = null;
  const coinsTxt = c => { try { if (typeof NumFmt !== 'undefined') return NumFmt.coinsExact(c, _lang()); } catch (_) {} return (Math.trunc(c) / 100).toFixed(2); };
  const _sellStock = id => (sale && sale.stock && sale.stock[id]) || 0;
  const _price = id => (sale && sale.prices && Number.isSafeInteger(sale.prices[id]) ? sale.prices[id] : null);

  /** #168 : ressource non minière de l'inventaire (nom et visuel fournis par le serveur, ex. ressources de Niviko). */
  const _res = id => (data && Array.isArray(data.stock) ? data.stock.find(r => r.item === id && r.source) : null) || null;
  function _matName(id) {
    try { const t = typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; if (t) return Blocks.displayName(t); } catch (_) {}
    const r = _res(id);
    return (r && loc(r.names)) || id;
  }
  function _ico(id, fallback) {
    const s = el('span', 'mon-ico');
    const r = _res(id);
    if (r && r.image) {
      const img = document.createElement('img'); img.src = r.image; img.alt = ''; img.loading = 'lazy'; img.className = 'mon-ico-img';
      img.onerror = () => { img.remove(); s.textContent = r.icon || fallback || '⬜'; };
      s.appendChild(img);
      return s;
    }
    let t = null;
    try { t = typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; } catch (_) {}
    try { if (t && typeof IconLibrary !== 'undefined') IconLibrary.render(s, t); else s.textContent = (t && t.icon) || fallback || '⬜'; }
    catch (_) { s.textContent = fallback || '⬜'; }
    return s;
  }
  // Stock utilisable pour DONNER (portée des monuments : réel, ou stock de TEST en avant-première)
  const _stock = id => (data && data.monumentStock && data.monumentStock[id]) || 0;
  function _reqId() {
    try { if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch (_) {}
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }

  // Œufs fossilisés (#135) : un onglet de plus, seulement si le serveur l'ouvre à ce compte. Les Diglings ont leur propre
  // onglet de Collection depuis #192 (main.js → _setCollectionTab('creatures')).
  const _cr = () => (typeof DigCreatures !== 'undefined' && DigCreatures.available() ? DigCreatures : null);
  function _tabList() {
    const list = [['inv', tr('tab_inv')]];
    if (data && data.monumentsEnabled) list.push(['mon', tr('tab_mon')], ['gal', tr('tab_gal')]);
    if (_cr()) list.push(['egg', _cr().tr('tab_special')]);
    return list;
  }
  function _tabs() {
    const nav = el('div', 'mon-tabs');
    nav.setAttribute('role', 'tablist');
    for (const [k, label] of _tabList()) {
      const b = el('button', 'mon-tab', label);
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(tab === k));
      b.dataset.discNode = `inv:${k}`;   // point « nouveau » (#164)
      if (k === 'egg') b.dataset.uiLead = 'objets_speciaux';   // œuf mystère de l'atelier (#167), repli 🥚
      b.addEventListener('click', () => { tab = k; pending = null; detail = null; _scrollMem = null; if (_cr()) _cr().clearFlash(); _draw(); });
      nav.appendChild(b);
      if (tab === k && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, b.offsetLeft - nav.offsetLeft - (nav.clientWidth - b.offsetWidth) / 2); });   // #163 : onglet actif visible
    }
    if (typeof UiIcons !== 'undefined') UiIcons.decorate(nav);
    return nav;
  }

  /** Tri demandé par le propriétaire (16/12) : rareté décroissante par défaut, puis quantité ou nom. */
  function _sorted(rows) {
    const nm = r => _matName(r.item).toLocaleLowerCase(_lang());
    const byName = (a, b) => nm(a).localeCompare(nm(b), _lang());
    const byRar = (a, b) => (RANK[b.rarity] ?? -1) - (RANK[a.rarity] ?? -1);
    const cmp = sort === 'qty' ? ((a, b) => b.qty - a.qty || byRar(a, b) || byName(a, b))
      : sort === 'name' ? byName
        : ((a, b) => byRar(a, b) || b.qty - a.qty || byName(a, b));
    return rows.slice().sort(cmp);
  }

  /** Inventaire : liste compacte (image officielle, nom, rareté, quantité), sans grandes cartes. */
  function _inventory() {
    const box = el('div', 'mon-pane');
    if (!data.stock.length) {
      box.appendChild(el('p', 'mon-note', tr('inv_intro')));
      if (data.collectingSince) box.appendChild(el('p', 'mon-note muted', tr('inv_since', { d: day(data.collectingSince) })));
      box.appendChild(el('p', 'mon-note muted', tr('inv_empty')));
      return box;
    }
    const top = el('div', 'inv-top');
    top.appendChild(el('span', 'inv-total', tr('inv_total', { n: num(data.totalUnits), k: num(data.stock.length) })));
    const sorts = el('div', 'inv-sorts');
    sorts.setAttribute('role', 'group'); sorts.setAttribute('aria-label', tr('sort_label'));
    for (const k of SORTS) {
      const c = el('button', 'mon-chip', tr(`s_${k}`));
      c.type = 'button'; c.dataset.sort = k; c.setAttribute('aria-pressed', String(sort === k));
      c.addEventListener('click', () => { if (sort !== k) { sort = k; _draw(); } });
      sorts.appendChild(c);
    }
    top.appendChild(sorts);
    box.appendChild(top);
    // Recherche : utile seulement au-delà d'une poignée de matériaux
    if (data.stock.length > 6 || query) {
      const q = el('input', 'inv-search'); q.type = 'search'; q.placeholder = tr('search'); q.setAttribute('aria-label', tr('search'));
      q.value = query; q.autocomplete = 'off'; q.spellcheck = false;
      q.addEventListener('input', () => { query = q.value; _drawList(); });
      box.appendChild(q);
    }
    if (sale) {
      box.appendChild(el('p', 'mon-note muted inv-sell-intro', tr('sell_intro')));
      if (sale.sandbox && !data.sandbox) box.appendChild(el('p', 'previews-badge', tr('sell_test')));
      if (sale.capLeftCents != null) box.appendChild(el('p', 'mon-note muted inv-sell-intro inv-sell-cap', _capTxt()));
    }
    const ul = el('ul', `inv-list${sale ? ' can-sell' : ''}`);
    ul.setAttribute('aria-label', tr('tab_inv'));
    box.appendChild(ul);
    const empty = el('p', 'mon-note muted', tr('no_match')); empty.hidden = true;
    box.appendChild(empty);
    _drawList = () => {
      const needle = query.trim().toLocaleLowerCase(_lang());
      const rows = _sorted(data.stock).filter(s => !needle || _matName(s.item).toLocaleLowerCase(_lang()).includes(needle) || s.item.includes(needle));
      ul.textContent = '';
      for (const s of rows) {
        const li = el('li', `inv-row has-rar rar-${RANK[s.rarity] == null ? 'commun' : s.rarity}`);
        li.append(_ico(s.item, s.icon), el('span', 'inv-name', _matName(s.item)), el('span', 'inv-rar', _rarLabel(s.rarity)), el('span', 'inv-qty', num(s.qty)));
        // Ressource hors mine (bois #158, givre #168) : jamais vendable → pas de bouton « Vendre » grisé trompeur
        if (sale && !s.source) {
          const price = _price(s.item);
          const open = !!(sellPending && sellPending.item === s.item);
          const b = el('button', 'inv-sell', tr('sell')); b.type = 'button';
          b.disabled = price == null || _sellStock(s.item) <= 0;
          b.setAttribute('aria-expanded', String(open));
          b.setAttribute('aria-label', tr('sell_title', { m: _matName(s.item) }));
          b.addEventListener('click', () => { sellPending = open ? null : { item: s.item, qty: 1 }; _drawList(); });
          li.appendChild(b);
        }
        ul.appendChild(li);
        if (sale && sellPending && sellPending.item === s.item) { const f = el('li', 'inv-sell-li'); f.appendChild(_sellForm(s.item)); ul.appendChild(f); }
      }
      empty.hidden = rows.length > 0;
    };
    _drawList();
    box.appendChild(el('p', 'mon-note muted inv-foot', `${tr('inv_intro')}${data.collectingSince ? ` ${tr('inv_since', { d: day(data.collectingSince) })}` : ''}`));
    return box;
  }
  let _drawList = () => {};

  /** Temps restant jusqu'à la remise à zéro du plafond du jour (« 3 h 20 min » / « 12 min »). */
  function _until(iso) {
    const ms = Math.max(0, Date.parse(iso) - Date.now());
    if (!(ms >= 0) || !iso) return '';
    const m = Math.max(1, Math.ceil(ms / 60_000));
    return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
  }
  /** Plafond quotidien de revente (#134, GO du 19/12) : reste du jour, plafond total, remise à zéro explicite. */
  function _capTxt() {
    if (!sale || sale.capLeftCents == null) return '';
    if (sale.capLeftCents <= 0) return tr('sell_cap_zero', { h: _until(sale.capResetAt) });
    return tr('sell_cap', { c: coinsTxt(sale.capLeftCents), t: coinsTxt(sale.dailyCapCents), h: _until(sale.capResetAt) });
  }

  /**
   * Vente (#134) : prix unitaire, disponible, quantité (1/5/10/Tout), total, stock restant, puis CONFIRMATION.
   * Rien n'est vendu sans clic sur « Confirmer la vente ». Même clé de requête tant que la quantité ne change pas.
   */
  function _sellForm(item) {
    const have = _sellStock(item);
    const price = _price(item);
    const f = el('div', 'mon-form');
    f.setAttribute('role', 'group'); f.setAttribute('aria-label', tr('sell_title', { m: _matName(item) }));
    f.appendChild(el('p', 'mon-note', `${tr('unit_price')} : ${coinsTxt(price ?? 0)} ${tr('coins')} · ${tr('available')} : ${num(have)}`));
    if (sale.sandbox) f.appendChild(el('p', 'mon-note muted', tr('sell_test')));
    if (price == null || have <= 0) { f.appendChild(el('p', 'mon-note muted', tr('e_insufficient_stock'))); return f; }
    // Plafond du jour : on ne propose jamais plus que ce qu'il permet (le serveur refuse de toute façon au-delà)
    const capQty = sale.capLeftCents != null && price > 0 ? Math.floor(sale.capLeftCents / price) : Infinity;
    const max = Math.min(have, capQty);
    if (capQty < have) f.appendChild(el('p', 'mon-note muted inv-sell-capmax', capQty > 0 ? tr('sell_cap_max', { n: num(capQty) }) : tr('sell_cap_zero', { h: _until(sale.capResetAt) })));
    if (max <= 0) return f;
    const lab = el('label', 'mon-qty-lab', `${tr('qty')} `);
    const input = el('input', 'mon-qty-input inv-sell-qty'); input.type = 'number'; input.min = '1'; input.max = String(max); input.step = '1'; input.inputMode = 'numeric';
    input.value = String(Math.min(sellPending.qty || 1, max));
    lab.appendChild(input);
    const quick = el('div', 'mon-quick');
    const total = el('p', 'mon-note inv-sell-total');
    const after = el('p', 'mon-note');
    const ok = el('button', 'btn btn-primary inv-sell-confirm', tr('sell_confirm')); ok.type = 'button';
    const sync = () => {
      let q = Math.floor(Number(input.value) || 0);
      if (q > max) q = max;
      sellPending.qty = q;
      total.textContent = q > 0 ? `${tr('sell_total')} : ${coinsTxt(price * q)} ${tr('coins')}` : '';
      after.textContent = q > 0 ? tr('sell_after', { s: num(have - q) }) : '';
      ok.disabled = !(q >= 1 && q <= max) || !!sellPending.busy;
    };
    for (const q of [1, 5, 10]) {
      if (q > max) continue;
      const b = el('button', 'mon-chip', String(q)); b.type = 'button';
      b.addEventListener('click', () => { input.value = String(q); sync(); });
      quick.appendChild(b);
    }
    const allB = el('button', 'mon-chip', `${tr('all')} (${num(max)})`); allB.type = 'button';
    allB.addEventListener('click', () => { input.value = String(max); sync(); });
    quick.appendChild(allB);
    const no = el('button', 'btn mon-cancel', tr('cancel')); no.type = 'button'; no.dataset.navBack = '';
    no.addEventListener('click', () => { sellPending = null; _drawList(); });
    ok.addEventListener('click', () => _sellSend(item, price, max));
    input.addEventListener('input', sync);
    const btns = el('div', 'mon-actions'); btns.append(ok, no);
    f.append(lab, quick, total, after, btns);
    if (sellPending.msg) f.appendChild(el('p', 'mon-msg', sellPending.msg));
    sync();
    return f;
  }

  async function _sellSend(item, price, max) {
    if (!sellPending || sellPending.busy) return;
    const q = Math.floor(Number(sellPending.qty) || 0);
    if (!(q >= 1 && q <= max)) return;
    if (!sellPending.requestId || sellPending.sentQty !== q) { sellPending.requestId = _reqId(); sellPending.sentQty = q; }
    sellPending.busy = true; sellPending.msg = tr('sending'); _drawList();
    const body = { item, qty: q, unitCents: price, requestId: sellPending.requestId };
    let r = { ok: false, status: 0, data: null };
    try { r = seller ? await seller(body) : await api('POST', '/api/inventory/sell', body); } catch (_) {}
    if (r && r.ok) {
      const c = coinsTxt(r.data && Number.isSafeInteger(r.data.totalCents) ? r.data.totalCents : price * q);
      const msg = tr(r.data && r.data.sandbox ? 'sell_ok_test' : 'sell_ok', { q: num(q), m: _matName(item), c });
      sellPending = null;
      await load();
      _flash(msg);
      return;
    }
    if (r && r.handled) { sellPending = null; return; }   // partie reprise ailleurs : le jeu a déjà verrouillé l'écran
    if (!sellPending) return;
    sellPending.busy = false;
    const code = r && r.data && r.data.code;
    sellPending.msg = !r || !r.status ? tr('e_net_sell') : (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : (r.data && r.data.error) || tr('sell_err'));
    if (r && r.status) sellPending.requestId = null;   // refus définitif : la prochaine tentative est une nouvelle vente
    if (r && r.status === 409) { const keep = sellPending; await load(); sellPending = keep; _draw(); } else _drawList();
  }

  /** Image du monument : stade atteint (décision serveur), sinon image unique, sinon pictogramme. `big` : fiche détail. */
  function _visual(m, big) {
    const src = m.stage ? (big ? m.stage.big : m.stage.thumb) : m.image;
    const wrap = el('div', `mon-vis${big ? ' mon-vis-big' : ''}`);
    const fallback = () => { wrap.textContent = ''; wrap.classList.add('mon-vis-emoji'); wrap.appendChild(el('span', 'mon-emoji', m.icon || '🎅')); };
    if (!src) { fallback(); return wrap; }
    const img = el('img', 'mon-vis-img'); img.alt = ''; img.decoding = 'async'; img.loading = big ? 'eager' : 'lazy';
    img.width = big ? 640 : 320; img.height = img.width;
    img.addEventListener('error', fallback, { once: true });   // fichier absent ou réseau coupé : pictogramme
    img.src = src;
    wrap.appendChild(img);
    return wrap;
  }
  // Fin à minuit pile (ex. 1er janvier 00:00) : on affiche le dernier jour inclus (31 décembre)
  const _lastDay = m => { try { return new Date(Date.parse(m.endsAt) - 1).toISOString(); } catch (_) { return m.endsAt; } };
  const shortDay = iso => { try { return new Date(iso).toLocaleDateString(_lang(), { day: 'numeric', month: 'short' }); } catch (_) { return iso; } };
  /** Échéance courte : temps restant (≤ 14 j), date de fin au-delà, date d'ouverture, ou état final. */
  function _due(m, nowMs = Date.now()) {
    if (m.phase === 'completed') return tr('done_short');
    if (m.phase === 'ended') return tr('ended_short');
    if (m.phase === 'upcoming') return tr('starts_on', { d: shortDay(m.startsAt) });
    const left = Date.parse(m.endsAt) - nowMs;
    if (!(left > 0)) return '';
    if (left < 86400_000) return tr('left_hours', { n: Math.max(1, Math.ceil(left / 3600_000)) });
    if (left <= 14 * 86400_000) return tr('left_days', { n: Math.ceil(left / 86400_000) });
    return tr('ends_on', { d: shortDay(_lastDay(m)) });
  }

  function _bar(p) {
    const wrap = el('div', 'mon-bar');
    wrap.setAttribute('role', 'progressbar'); wrap.setAttribute('aria-valuemin', '0'); wrap.setAttribute('aria-valuemax', '100');
    wrap.setAttribute('aria-valuenow', String(Math.floor(p.percent)));
    const fill = el('span', 'mon-bar-fill'); fill.style.width = `${Math.min(100, p.percent)}%`;
    wrap.append(fill, el('span', 'mon-bar-txt', tr('progress', { p: p.percent.toLocaleString(_lang()) })));
    return wrap;
  }

  function _form(m, line) {
    const have = _stock(line.item);
    const max = Math.min(have, line.remaining);
    const f = el('div', 'mon-form');
    f.setAttribute('role', 'group'); f.setAttribute('aria-label', tr('form_title', { m: _matName(line.item) }));
    const facts = el('p', 'mon-note', `${tr('available')} : ${num(have)} · ${tr('remaining')} : ${num(line.remaining)}`);
    f.appendChild(facts);
    if (max <= 0) { f.appendChild(el('p', 'mon-note muted', tr('nothing'))); return f; }
    const lab = el('label', 'mon-qty-lab', `${tr('qty')} `);
    const input = el('input', 'mon-qty-input'); input.type = 'number'; input.min = '1'; input.max = String(max); input.step = '1'; input.inputMode = 'numeric';
    input.value = String(Math.min(pending.qty || 1, max));
    lab.appendChild(input);
    const quick = el('div', 'mon-quick');
    const after = el('p', 'mon-note');
    const sync = () => {
      let q = Math.floor(Number(input.value) || 0);
      if (q > max) q = max;
      pending.qty = q;
      after.textContent = q > 0 ? tr('after', { s: num(have - q), r: num(line.remaining - q) }) : '';
      ok.disabled = !(q >= 1 && q <= max) || pending.busy;
    };
    for (const q of [1, 5, 10]) {
      if (q > max) continue;
      const b = el('button', 'mon-chip', String(q)); b.type = 'button';
      b.addEventListener('click', () => { input.value = String(q); sync(); });
      quick.appendChild(b);
    }
    const allB = el('button', 'mon-chip', `${tr('all')} (${num(max)})`); allB.type = 'button';
    allB.addEventListener('click', () => { input.value = String(max); sync(); });
    quick.appendChild(allB);
    const btns = el('div', 'mon-actions');
    const ok = el('button', 'btn btn-primary mon-confirm', tr('confirm')); ok.type = 'button';
    const no = el('button', 'btn mon-cancel', tr('cancel')); no.type = 'button'; no.dataset.navBack = '';
    no.addEventListener('click', () => { pending = null; _draw(); });
    ok.addEventListener('click', () => _send(m, line, max));
    input.addEventListener('input', sync);
    btns.append(ok, no);
    f.append(lab, quick, after, btns);
    if (pending.msg) f.appendChild(el('p', 'mon-msg', pending.msg));
    sync();
    return f;
  }

  async function _send(m, line, max) {
    if (!pending || pending.busy) return;
    const q = Math.floor(Number(pending.qty) || 0);
    if (!(q >= 1 && q <= max)) return;
    // Même clé tant que la quantité n'a pas changé : un renvoi après coupure n'est jamais compté deux fois
    if (!pending.requestId || pending.sentQty !== q) { pending.requestId = _reqId(); pending.sentQty = q; }
    pending.busy = true; pending.msg = tr('sending'); _draw();
    let r = { ok: false, status: 0, data: null };
    try { r = await api('POST', `/api/monuments/${m.id}/contribute`, { item: line.item, qty: q, requestId: pending.requestId }); } catch (_) {}
    if (r.ok) {
      const msg = tr('thanks', { q: num(q), m: _matName(line.item) });
      pending = null;
      await load();
      _flash(msg);
      return;
    }
    pending.busy = false;
    const code = r.data && r.data.code;
    pending.msg = !r.status ? tr('e_net') : (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : tr('err'));
    if (r.status) pending.requestId = null;   // refus définitif : la prochaine tentative est un nouveau don
    if (r.status === 409) await load(); else _draw();
  }

  let _flashMsg = null;
  function _flash(msg) { _flashMsg = msg; _draw(); setTimeout(() => { if (_flashMsg === msg) { _flashMsg = null; } }, 4000); }

  /**
   * Galerie compacte (GO du propriétaire du 19/12) : une tuile par monument — illustration du stade atteint, nom,
   * % de construction, échéance courte. Ni liste de matériaux ni long texte : un tap ouvre la fiche détail.
   */
  function _tiles(list) {
    const ul = el('ul', 'mon-tiles');
    for (const m of list) {
      const li = el('li', 'mon-tile-li');
      const b = el('button', `mon-tile mon-${m.phase}`); b.type = 'button'; b.dataset.mid = String(m.id);
      b.setAttribute('aria-label', `${tr('open_detail', { m: loc(m.names) })} — ${tr('progress', { p: m.progress.percent.toLocaleString(_lang()) })}`);
      b.appendChild(_visual(m, false));
      const info = el('span', 'mon-tile-info');
      info.appendChild(el('strong', 'mon-tile-name', loc(m.names)));
      const row = el('span', 'mon-tile-row');
      row.append(el('span', 'mon-tile-pct', `${Math.floor(m.progress.percent)} %`), el('span', `mon-tile-due mon-ph-${m.phase}`, _due(m)));
      info.appendChild(row);
      const bar = el('span', 'mon-tile-bar'); const fill = el('span', 'mon-tile-fill'); fill.style.width = `${Math.min(100, m.progress.percent)}%`; bar.appendChild(fill);
      info.appendChild(bar);
      b.appendChild(info);
      if (m.mine) { const badge = el('span', 'mon-tile-mine', '🏅'); badge.title = tr('tile_mine'); b.appendChild(badge); }
      b.addEventListener('click', () => _openDetail(m.id));
      li.appendChild(b);
      ul.appendChild(li);
    }
    return ul;
  }

  // Fiche détail : monument ouvert + position de défilement de la galerie (rendue au retour)
  let detail = null, _scrollMem = null;
  function _scroller() {
    for (let n = host && host.parentElement; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n).overflowY;
      if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n;
    }
    return document.scrollingElement || document.documentElement;
  }
  function _openDetail(id) {
    const sc = _scroller();
    _scrollMem = { el: sc, top: sc.scrollTop, tab };
    detail = id; pending = null;
    _draw();
    try { host.scrollIntoView({ block: 'start' }); } catch (_) {}
    const back = host.querySelector('.mon-back'); if (back) back.focus({ preventScroll: true });
  }
  function _closeDetail() {
    const mem = _scrollMem; const id = detail;
    detail = null; pending = null; _scrollMem = null;
    _draw();
    if (mem && mem.el) mem.el.scrollTop = mem.top;
    const t = host && host.querySelector(`.mon-tile[data-mid="${id}"]`); if (t) t.focus({ preventScroll: true });
  }

  /** Ligne matériau compacte : icône, nom + barre, donné/objectif, stock du joueur, achat utile, bouton Donner. */
  function _line(m, line) {
    const have = _stock(line.item);
    const open = !!(pending && pending.mid === m.id && pending.item === line.item);
    const done = line.remaining <= 0;
    const li = el('li', `mon-line${done ? ' is-done' : ''}${have <= 0 && !done ? ' is-empty' : ''}`);
    const mid = el('span', 'mon-line-mid');
    mid.appendChild(el('span', 'mon-name', _matName(line.item)));
    const bar = el('span', 'mon-line-bar'); const fill = el('span', 'mon-line-fill'); fill.style.width = `${line.need ? Math.min(100, line.given / line.need * 100) : 0}%`; bar.appendChild(fill);
    mid.appendChild(bar);
    const goal = el('span', 'mon-need', done ? tr('line_done') : tr('need_line', { g: num(line.given), n: num(line.need) }));
    const st = el('span', 'mon-have', tr('stock_short', { n: num(have) })); st.title = tr('stock_title', { n: num(have) });
    li.append(_ico(line.item), mid, goal, st);
    const act = el('span', 'mon-line-act');
    if (m.phase === 'open' && !done) {
      // #134 : achat seulement s'il manque du stock pour finir CE matériau (dons réels seulement)
      if (line.remaining > have && !data.sandbox && typeof DigMatShop !== 'undefined') {
        const buy = DigMatShop.shortcut(line.item, line.remaining - have, 'monuments');
        if (buy) {
          // Compact : pictogramme seul (libellé complet au survol et pour les lecteurs d'écran) ; rupture = discrète, grisée
          const out = DigMatShop.poolOf(line.item) === 0;
          buy.textContent = '🛒'; buy.classList.add('mon-buy'); if (out) buy.classList.add('is-out');
          buy.title = `${out ? DigMatShop.tr('out') : DigMatShop.tr('buy')} — ${buy.title}`;
          act.appendChild(buy);
        }
      }
      // Vrai état désactivé (stock vide) distinct du style : bouton gris pointillé + raison au survol / lecteur d'écran
      const b = el('button', 'mon-give', tr('give')); b.type = 'button';
      b.disabled = have <= 0;
      b.setAttribute('aria-label', have > 0 ? tr('give_title', { m: _matName(line.item) }) : `${tr('give_title', { m: _matName(line.item) })} — ${tr('give_off')}`);
      if (have <= 0) b.title = tr('give_off');
      b.setAttribute('aria-expanded', String(open));
      b.addEventListener('click', () => { pending = open ? null : { mid: m.id, item: line.item, qty: 1 }; _draw(); });
      act.appendChild(b);
    }
    li.appendChild(act);
    return li;
  }

  function _detail(m) {
    const box = el('article', `mon-detail mon-${m.phase}`);
    const back = el('button', 'mon-back', tr(m.phase === 'completed' && tab === 'gal' ? 'back_gal' : 'back')); back.type = 'button'; back.dataset.navBack = '';
    back.addEventListener('click', _closeDetail);
    box.appendChild(back);
    const fig = el('figure', 'mon-fig');
    fig.appendChild(_visual(m, true));
    if (m.stage) fig.appendChild(el('figcaption', 'mon-stage-cap', m.phase === 'completed' ? tr('stage_done') : tr('stage', { p: m.stage.at })));
    box.appendChild(fig);
    const t = el('div', 'mon-dtitle');
    t.append(el('h3', 'mon-dname', loc(m.names)), el('span', `mon-phase mon-ph-${m.phase}`, `${tr(`ph_${m.phase}`)} · ${_due(m)}`));
    box.appendChild(t);
    box.appendChild(_bar(m.progress));
    if (m.nextStageAt != null && m.phase === 'open') box.appendChild(el('p', 'mon-note muted mon-next', tr('next_stage', { p: m.nextStageAt })));
    if (m.mine) box.appendChild(el('p', 'mon-note mon-mine', tr('my_share', { u: num(m.mine.units), s: m.mine.share.toLocaleString(_lang()), r: m.mine.rank })));
    const ul = el('ul', 'mon-lines'); ul.setAttribute('aria-label', tr('mats'));
    for (const line of m.progress.items) {
      ul.appendChild(_line(m, line));
      if (pending && pending.mid === m.id && pending.item === line.item) { const fli = el('li', 'mon-line-form'); fli.appendChild(_form(m, line)); ul.appendChild(fli); }
    }
    box.appendChild(ul);
    if (m.contributors.length) {
      const det = el('details', 'mon-acc');
      det.appendChild(el('summary', null, tr('contributors', { n: m.contributorCount })));
      const ol = el('ol', 'mon-contrib');
      for (const c of m.contributors) ol.appendChild(el('li', c.me ? 'mon-me' : null, `${c.username}${c.me ? ` (${tr('you')})` : ''} · ${num(c.units)} · ${tr('share', { s: c.share.toLocaleString(_lang()) })}`));
      det.appendChild(ol); box.appendChild(det);
    }
    const info = el('details', 'mon-acc');
    info.appendChild(el('summary', null, tr('rules')));
    if (loc(m.descriptions)) info.appendChild(el('p', 'mon-note', loc(m.descriptions)));
    if (loc(m.rewardNote)) info.appendChild(el('p', 'mon-note', `${tr('reward')} : ${loc(m.rewardNote)}`));
    info.appendChild(el('p', 'mon-note muted', tr('inv_intro')));
    box.appendChild(info);
    return box;
  }

  function _gallery() {
    const box = el('div', 'mon-pane');
    const done = data.monuments.filter(m => m.phase === 'completed');
    if (!done.length) { box.appendChild(el('p', 'mon-note muted', tr('gal_empty'))); return box; }
    box.appendChild(_tiles(done));
    return box;
  }

  function _draw() {
    if (!host) return;
    const keepFocus = document.activeElement && host.contains(document.activeElement) ? document.activeElement.className : null;
    host.textContent = '';
    if (!data) { host.appendChild(el('p', 'mon-note', tr('loading'))); return; }
    // Hors de la fiche « 🧪 Aperçu » (qui l'affiche déjà), rappeler que tout est en bac à sable
    if (data.sandbox && !host.closest('.previews-feature')) host.appendChild(el('p', 'previews-badge', tr('sandbox')));
    else if (!data.sandbox && data.monumentsSandbox && tab !== 'inv') host.appendChild(el('p', 'previews-badge', tr('mon_sandbox')));
    const tabs = _tabList();
    if (!tabs.some(([k]) => k === tab)) tab = 'inv';
    if (tabs.length > 1) host.appendChild(_tabs());
    if (_flashMsg) host.appendChild(el('p', 'mon-msg', _flashMsg));
    if (tab === 'egg') host.appendChild(_cr().paneSpecial());
    else if (tab === 'inv') host.appendChild(_inventory());
    else if (detail != null && data.monuments.some(m => m.id === detail)) host.appendChild(_detail(data.monuments.find(m => m.id === detail)));
    else if (tab === 'gal') host.appendChild(_gallery());
    else {
      detail = null;
      const box = el('div', 'mon-pane');
      const list = data.monuments.filter(m => m.phase === 'open' || m.phase === 'upcoming').concat(data.monuments.filter(x => x.phase === 'ended'));
      if (!list.length) box.appendChild(el('p', 'mon-note muted', tr('mon_empty')));
      else box.appendChild(_tiles(list));
      host.appendChild(box);
    }
    if (keepFocus && keepFocus.includes('mon-qty-input')) { const i = host.querySelector('.mon-qty-input'); if (i) i.focus(); }
    if (keepFocus && keepFocus.includes('inv-sell')) { const i = host.querySelector('.inv-sell-qty') || host.querySelector('.inv-sell[aria-expanded="true"]'); if (i) i.focus(); }
    // #164 : onglet réellement affiché au joueur (jamais l'aperçu admin ni le bac à sable) → consulté ; points reposés
    if (typeof DigDiscover !== 'undefined') {
      if (!data.sandbox && !host.closest('.previews-feature') && host.getClientRects().length) DigDiscover.visit(`inv:${tab}`);
      DigDiscover.render();
    }
  }

  async function load() {
    if (!api) return null;
    let r = { ok: false }, sr = { ok: false };
    try {
      [r, sr] = await Promise.all([api('GET', '/api/monuments'), api('GET', '/api/inventory/sale').catch(() => ({ ok: false })),
        typeof DigCreatures !== 'undefined' ? DigCreatures.load(api).catch(() => null) : null]);
    } catch (_) {}
    sale = sr && sr.ok && sr.data ? sr.data : null;
    if (sellPending && (!sale || _price(sellPending.item) == null)) sellPending = null;
    if (!r.ok) { data = null; if (host) { host.textContent = ''; host.appendChild(el('p', 'mon-note', tr('load_err'))); } return null; }
    data = r.data;
    _draw();
    return data;
  }

  /**
   * Dessine l'inventaire et les monuments dans `holder` : onglet Collection → 🎒 Inventaire (public) ou fiche
   * « 🧪 Aperçu » (avant-première). `opts.tab` : 'inv' (défaut), 'mon' ou 'gal'.
   */
  function render(holder, apiFn, opts = {}) {
    api = apiFn || api; host = holder; pending = null; data = null; sellPending = null; detail = null; _scrollMem = null;
    if (opts.tab && ['inv', 'mon', 'gal', 'egg'].includes(opts.tab)) tab = opts.tab;
    if (typeof DigCreatures !== 'undefined') DigCreatures.setRedraw(() => { if (host && host.isConnected) _draw(); });
    _draw();
    return load();
  }

  try { I18n.onLangChange(() => { if (host && host.isConnected) _draw(); }); } catch (_) {}

  /** Le serveur ouvre-t-il l'inventaire (et les monuments) à ce compte ? Invité ou erreur : non. */
  async function access(apiFn) {
    const a = apiFn || api;
    if (!a) return { inventory: false, monuments: false, sandbox: false, creatures: false };
    try { const r = await a('GET', '/api/monuments/access'); if (r.ok && r.data) return r.data; } catch (_) {}
    return { inventory: false, monuments: false, sandbox: false, creatures: false };
  }
  /** Onglet quitté : rien de caché ne reste dans le DOM. */
  function detach() { if (host) host.textContent = ''; host = null; pending = null; sellPending = null; detail = null; _scrollMem = null; }
  /** Le jeu fournit la vente réelle (#134) : sauvegarde envoyée d'abord, main de jeu, solde au centime mis à jour. */
  function setSeller(fn) { seller = typeof fn === 'function' ? fn : null; }

  /**
   * Rapport « Pendant ton absence » (#132) : matériaux de l'Auto-Dig DÉJÀ crédités par le serveur (rien à réclamer),
   * quantités par matériau avec leur icône officielle, total. Retourne un élément DOM (ou null si rien).
   */
  function offlineReport(rep) {
    if (!rep || !rep.items || !(rep.total > 0)) return null;
    const box = el('div', 'offline-mat');
    box.appendChild(el('div', 'offline-mat-title', tr('off_title', { b: num(rep.blocks), n: num(rep.total) })));
    const ul = el('ul', 'offline-mat-list');
    const rows = Object.entries(rep.items).filter(([, q]) => q > 0)
      .map(([id, q]) => { let r = 0; try { r = RANK[Blocks.byId(id)?.rarity] ?? 0; } catch (_) {} return { id, q, r }; })
      .sort((a, b) => b.r - a.r || b.q - a.q || a.id.localeCompare(b.id));
    for (const x of rows) {
      const li = el('li', 'offline-mat-row');
      li.append(_ico(x.id), el('span', 'offline-mat-name', _matName(x.id)), el('span', 'offline-mat-qty', `+${num(x.q)}`));
      ul.appendChild(li);
    }
    box.appendChild(ul);
    box.appendChild(el('div', 'offline-mat-note', rep.sandbox ? tr('off_test') : tr('off_note')));
    return box;
  }

  return { render, load, access, detach, setSeller, tr, offlineReport, _txt: TXT, _sorted: rows => _sorted(rows), _setSort: k => { sort = k; } };
})();
if (typeof module !== 'undefined') module.exports = DigMonuments;
