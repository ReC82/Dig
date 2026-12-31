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
      vt_site: 'Chantiers', vt_mine: 'Mes monuments', tabs_aria: 'Monuments',
      p_parts: '{d} / {t} parts', p_today: 'Participation aujourd\'hui : {n}/{t}', p_tomorrow: 'Reviens demain pour la suivante.', p_recipe: 'Ta prochaine participation', p_have: '{h} / {n}',
      p_mine: 'Tes parts : {k} → {b} {m} par bloc', p_none: 'Une participation = 1 part. Ton bonus grandit avec tes parts.', p_after: 'Avec ce lot : {b} {m} par bloc', p_go: 'Participer', p_ask: 'Donner {l} ? Le lot est donné en entier et ne revient pas.', p_ok: 'Donner ce lot',
      p_thanks: 'Merci ! 1 part ajoutée au chantier.', p_done: 'Monument achevé ! Ton exemplaire t\'attend dans « Mes monuments ».', p_brought: 'Matériaux apportés', p_tiers: 'Recettes par participation', p_tier: '{n}ᵉ', p_tier1: '1ʳᵉ', p_tier_last: '{n}ᵉ et suivantes',
      p_rules: 'La recette dépend du nombre de lots que tu as déjà donnés ici, et reste la même pour tout le monde. À la fin du chantier, chaque part compte pour ton bonus de récolte, 0,01 au minimum. Pose ton monument dans ton village pour l\'activer.',
      p_rules_bonus: 'Le bonus s\'ajoute seulement quand tu casses toi-même un bloc à la pioche. Les centièmes s\'accumulent dans ton inventaire jusqu\'à former un matériau entier.', p_contrib: '{k} part(s)',
      e_daily_done: 'Tu as déjà participé aujourd\'hui : reviens demain.', e_stale_rank: 'Ta participation a changé : vérifie la recette.', p_net: 'Réseau indisponible : réessaie, ton lot ne sera pas compté deux fois.',
      my_empty: 'Participe à un chantier : une fois terminé, tu reçois ton monument ici.', my_place: 'Placer', my_see: 'Voir', my_on: 'Posé · bonus actif', my_off: 'À placer · bonus en pause', my_bonus: '{b} {m} par bloc cassé à la main', my_noroom: 'Construis d\'abord ta maison pour le placer.', per_block: '{b} / bloc',
      wanted_long: 'Recherché : il en reste peu dans le stock commun, la vente paie plus.', wanted: 'Recherché', sell_spare: 'Tes prochains chantiers en demandent {n}. Tu peux en vendre {s} sans te freiner.', sell_keep: 'Tes prochains chantiers en demandent {n} : garde ton stock.', spare: 'Surplus',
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
      inv_total: '{n} objets · {k} types', sort_label: 'Trier', s_rarity: 'Rareté', s_qty: 'Quantité', s_name: 'Nom',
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
      e_item_complete: 'Ce matériau est déjà complet.', e_completed: 'Monument déjà achevé.', e_retired: 'Ce chantier a été retiré.', e_closed: 'Monument fermé.', e_upcoming: 'Pas encore ouvert.',
      back: '← Monuments', back_gal: '← Galerie', stage: 'Stade {p} %', next_stage: 'Prochaine étape à {p} %', stage_done: 'Monument achevé : merci à tous !',
      left_days: '⏳ {n} j', left_hours: '⏳ {n} h', ends_on: 'Fin le {d}', starts_on: 'Dès le {d}', ended_short: 'Terminé', done_short: '✨ Achevé',
      open_detail: 'Ouvrir {m}', mats: 'Matériaux', line_done: 'Complet ✓', stock_short: '🎒 {n}', stock_title: 'Ton stock : {n}',
      give_title: 'Donner {m}', give_off: 'Stock vide : mine ce matériau pour pouvoir le donner.', rules: 'Règles et infos', tile_mine: 'Tu as contribué',
      e_net: 'Réseau indisponible : réessaie, ton don ne sera pas compté deux fois.', loading: 'Chargement…', load_err: 'Impossible de charger les monuments.',
    },
    en: {
      vt_site: 'Building sites', vt_mine: 'My monuments', tabs_aria: 'Monuments',
      p_parts: '{d} / {t} shares', p_today: 'Contribution today: {n}/{t}', p_tomorrow: 'Come back tomorrow for the next one.', p_recipe: 'Your next contribution', p_have: '{h} / {n}',
      p_mine: 'Your shares: {k} → {b} {m} per block', p_none: 'One contribution = 1 share. Your bonus grows with your shares.', p_after: 'With this batch: {b} {m} per block', p_go: 'Contribute', p_ask: 'Give {l}? The whole batch is given and cannot be returned.', p_ok: 'Give this batch',
      p_thanks: 'Thank you! 1 share added to the site.', p_done: 'Monument complete! Your copy is waiting in “My monuments”.', p_brought: 'Materials brought', p_tiers: 'Recipes by contribution', p_tier: 'No. {n}', p_tier1: 'No. 1', p_tier_last: 'No. {n} and later',
      p_rules: 'The recipe depends on how many batches you have already given here, and is the same for everyone. When the site is finished, every share counts towards your harvest bonus, 0.01 at least. Place your monument in your village to activate it.',
      p_rules_bonus: 'The bonus is added only when you break a block yourself with the pickaxe. Hundredths add up in your inventory until they make a whole material.', p_contrib: '{k} share(s)',
      e_daily_done: 'You already contributed today: come back tomorrow.', e_stale_rank: 'Your contribution changed: check the recipe.', p_net: 'Network unavailable: try again, your batch will not be counted twice.',
      my_empty: 'Contribute to a site: once it is finished, you receive your monument here.', my_place: 'Place', my_see: 'View', my_on: 'Placed · bonus active', my_off: 'To place · bonus paused', my_bonus: '{b} {m} per block broken by hand', my_noroom: 'Build your house first to place it.', per_block: '{b} / block',
      wanted_long: 'Wanted: few left in the shared stock, selling pays more.', wanted: 'Wanted', sell_spare: 'Your next works need {n}. You can sell {s} without slowing down.', sell_keep: 'Your next works need {n}: keep your stock.', spare: 'Surplus',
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
      inv_total: '{n} items · {k} types', sort_label: 'Sort', s_rarity: 'Rarity', s_qty: 'Quantity', s_name: 'Name',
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
      e_item_complete: 'This material is already complete.', e_completed: 'Monument already completed.', e_retired: 'This project has been removed.', e_closed: 'Monument closed.', e_upcoming: 'Not open yet.',
      back: '← Monuments', back_gal: '← Gallery', stage: 'Stage {p} %', next_stage: 'Next stage at {p} %', stage_done: 'Monument finished: thank you all!',
      left_days: '⏳ {n} d', left_hours: '⏳ {n} h', ends_on: 'Ends {d}', starts_on: 'From {d}', ended_short: 'Ended', done_short: '✨ Finished',
      open_detail: 'Open {m}', mats: 'Materials', line_done: 'Complete ✓', stock_short: '🎒 {n}', stock_title: 'Your stock: {n}',
      give_title: 'Give {m}', give_off: 'Out of stock: mine this material to be able to give it.', rules: 'Rules and info', tile_mine: 'You contributed',
      e_net: 'Network unavailable: try again, your donation won\'t be counted twice.', loading: 'Loading…', load_err: 'Couldn\'t load the monuments.',
    },
    nl: {
      vt_site: 'Bouwplaatsen', vt_mine: 'Mijn monumenten', tabs_aria: 'Monumenten',
      p_parts: '{d} / {t} delen', p_today: 'Bijdrage vandaag: {n}/{t}', p_tomorrow: 'Kom morgen terug voor de volgende.', p_recipe: 'Je volgende bijdrage', p_have: '{h} / {n}',
      p_mine: 'Jouw delen: {k} → {b} {m} per blok', p_none: 'Eén bijdrage = 1 deel. Je bonus groeit met je delen.', p_after: 'Met dit pakket: {b} {m} per blok', p_go: 'Bijdragen', p_ask: '{l} geven? Je geeft het hele pakket en krijgt het niet terug.', p_ok: 'Dit pakket geven',
      p_thanks: 'Bedankt! 1 deel toegevoegd aan de bouwplaats.', p_done: 'Monument af! Jouw exemplaar wacht in “Mijn monumenten”.', p_brought: 'Gebrachte materialen', p_tiers: 'Recepten per bijdrage', p_tier: '{n}e', p_tier1: '1e', p_tier_last: '{n}e en later',
      p_rules: 'Het recept hangt af van hoeveel pakketten je hier al hebt gegeven en is voor iedereen gelijk. Als de bouw klaar is, telt elk deel mee voor je oogstbonus, minstens 0,01. Zet je monument in je dorp om hem te activeren.',
      p_rules_bonus: 'De bonus komt er alleen bij als je zelf een blok breekt met je houweel. Honderdsten tellen op in je inventaris tot ze een heel materiaal vormen.', p_contrib: '{k} deel/delen',
      e_daily_done: 'Je hebt vandaag al bijgedragen: kom morgen terug.', e_stale_rank: 'Je bijdrage is veranderd: controleer het recept.', p_net: 'Geen netwerk: probeer opnieuw, je pakket wordt niet dubbel geteld.',
      my_empty: 'Draag bij aan een bouwplaats: als die klaar is, krijg je hier je monument.', my_place: 'Plaatsen', my_see: 'Bekijken', my_on: 'Geplaatst · bonus actief', my_off: 'Te plaatsen · bonus gepauzeerd', my_bonus: '{b} {m} per blok dat je met de hand breekt', my_noroom: 'Bouw eerst je huis om het te plaatsen.', per_block: '{b} / blok',
      wanted_long: 'Gezocht: weinig over in de gedeelde voorraad, verkopen levert meer op.', wanted: 'Gezocht', sell_spare: 'Je volgende werken vragen er {n}. Je kunt er {s} verkopen zonder te vertragen.', sell_keep: 'Je volgende werken vragen er {n}: bewaar je voorraad.', spare: 'Overschot',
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
      inv_total: '{n} voorwerpen · {k} soorten', sort_label: 'Sorteren', s_rarity: 'Zeldzaamheid', s_qty: 'Aantal', s_name: 'Naam',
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
      e_item_complete: 'Dit materiaal is al compleet.', e_completed: 'Monument al voltooid.', e_retired: 'Dit bouwproject is weggehaald.', e_closed: 'Monument gesloten.', e_upcoming: 'Nog niet open.',
      back: '← Monumenten', back_gal: '← Galerij', stage: 'Fase {p} %', next_stage: 'Volgende fase bij {p} %', stage_done: 'Monument voltooid: bedankt allemaal!',
      left_days: '⏳ {n} d', left_hours: '⏳ {n} u', ends_on: 'Eindigt {d}', starts_on: 'Vanaf {d}', ended_short: 'Afgelopen', done_short: '✨ Voltooid',
      open_detail: '{m} openen', mats: 'Materialen', line_done: 'Compleet ✓', stock_short: '🎒 {n}', stock_title: 'Jouw voorraad: {n}',
      give_title: '{m} geven', give_off: 'Geen voorraad: delf dit materiaal om het te kunnen geven.', rules: 'Regels en info', tile_mine: 'Je hebt bijgedragen',
      e_net: 'Netwerk niet beschikbaar: probeer opnieuw, je gift telt niet dubbel.', loading: 'Laden…', load_err: 'De monumenten konden niet worden geladen.',
    },
    es: {
      vt_site: 'Obras', vt_mine: 'Mis monumentos', tabs_aria: 'Monumentos',
      p_parts: '{d} / {t} partes', p_today: 'Participación de hoy: {n}/{t}', p_tomorrow: 'Vuelve mañana para la siguiente.', p_recipe: 'Tu próxima participación', p_have: '{h} / {n}',
      p_mine: 'Tus partes: {k} → {b} {m} por bloque', p_none: 'Una participación = 1 parte. Tu bono crece con tus partes.', p_after: 'Con este lote: {b} {m} por bloque', p_go: 'Participar', p_ask: '¿Dar {l}? El lote se da entero y no se devuelve.', p_ok: 'Dar este lote',
      p_thanks: '¡Gracias! 1 parte añadida a la obra.', p_done: '¡Monumento terminado! Tu ejemplar te espera en «Mis monumentos».', p_brought: 'Materiales aportados', p_tiers: 'Recetas por participación', p_tier: '{n}.ª', p_tier1: '1.ª', p_tier_last: '{n}.ª y siguientes',
      p_rules: 'La receta depende de cuántos lotes has dado ya aquí y es igual para todos. Al terminar la obra, cada parte cuenta para tu bono de cosecha, 0,01 como mínimo. Coloca tu monumento en tu aldea para activarlo.',
      p_rules_bonus: 'El bono se añade solo cuando rompes tú mismo un bloque con el pico. Las centésimas se acumulan en tu inventario hasta formar un material entero.', p_contrib: '{k} parte(s)',
      e_daily_done: 'Ya has participado hoy: vuelve mañana.', e_stale_rank: 'Tu participación ha cambiado: revisa la receta.', p_net: 'Sin red: inténtalo de nuevo, tu lote no se contará dos veces.',
      my_empty: 'Participa en una obra: cuando termine, recibirás aquí tu monumento.', my_place: 'Colocar', my_see: 'Ver', my_on: 'Colocado · bono activo', my_off: 'Por colocar · bono en pausa', my_bonus: '{b} {m} por bloque roto a mano', my_noroom: 'Construye primero tu casa para colocarlo.', per_block: '{b} / bloque',
      wanted_long: 'Buscado: quedan pocos en la reserva común, vender paga más.', wanted: 'Buscado', sell_spare: 'Tus próximas obras piden {n}. Puedes vender {s} sin frenarte.', sell_keep: 'Tus próximas obras piden {n}: guarda tu reserva.', spare: 'Excedente',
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
      inv_total: '{n} objetos · {k} tipos', sort_label: 'Ordenar', s_rarity: 'Rareza', s_qty: 'Cantidad', s_name: 'Nombre',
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
      e_item_complete: 'Este material ya está completo.', e_completed: 'Monumento ya completado.', e_retired: 'Esta obra se ha retirado.', e_closed: 'Monumento cerrado.', e_upcoming: 'Aún no está abierto.',
      back: '← Monumentos', back_gal: '← Galería', stage: 'Fase {p} %', next_stage: 'Próxima fase al {p} %', stage_done: 'Monumento terminado: ¡gracias a todos!',
      left_days: '⏳ {n} d', left_hours: '⏳ {n} h', ends_on: 'Termina el {d}', starts_on: 'Desde el {d}', ended_short: 'Terminado', done_short: '✨ Terminado',
      open_detail: 'Abrir {m}', mats: 'Materiales', line_done: 'Completo ✓', stock_short: '🎒 {n}', stock_title: 'Tu stock: {n}',
      give_title: 'Dar {m}', give_off: 'Sin stock: mina este material para poder darlo.', rules: 'Reglas e info', tile_mine: 'Has contribuido',
      e_net: 'Red no disponible: vuelve a intentarlo, tu donación no contará dos veces.', loading: 'Cargando…', load_err: 'No se pudieron cargar los monumentos.',
    },
  };
  /** Provenances de l'inventaire (#226). Cinq langues : ces libellés sont aussi traduits en italien. */
  const OTXT = {
    fr: { aria: 'Filtrer par provenance', all: 'Tout', mining: 'Minage', crafting: 'Fabrication', expedition: 'Récolte des Diglings', crops: 'Cultures', well: 'Puits', other: 'Autre',
      types: '{k} types', type: '1 type', worn: 'en usage : {n}', shared: 'Quantités totales : certains objets ont plusieurs provenances.',
      e_mining: 'Rien de miné en stock pour l\'instant.', e_crafting: 'Rien de fabriqué en stock pour l\'instant.', e_expedition: 'Rien en stock qui vienne d\'une récolte des Diglings.', e_crops: 'Aucune récolte en stock pour l\'instant.' },
    en: { aria: 'Filter by source', all: 'All', mining: 'Mining', crafting: 'Crafting', expedition: 'Digling gathering', crops: 'Crops', well: 'Well', other: 'Other',
      types: '{k} types', type: '1 type', worn: 'in use: {n}', shared: 'Total quantities: some items have several sources.',
      e_mining: 'Nothing mined in stock yet.', e_crafting: 'Nothing crafted in stock yet.', e_expedition: 'Nothing gathered by your Diglings in stock yet.', e_crops: 'No harvest in stock yet.' },
    nl: { aria: 'Filteren op herkomst', all: 'Alles', mining: 'Mijn', crafting: 'Ambacht', expedition: 'Verzameld door Diglings', crops: 'Gewassen', well: 'Put', other: 'Overig',
      types: '{k} soorten', type: '1 soort', worn: 'in gebruik: {n}', shared: 'Totale aantallen: sommige voorwerpen hebben meerdere herkomsten.',
      e_mining: 'Nog niets uit de mijn op voorraad.', e_crafting: 'Nog niets zelfgemaakts op voorraad.', e_expedition: 'Nog niets op voorraad dat je Diglings verzameld hebben.', e_crops: 'Nog geen oogst op voorraad.' },
    es: { aria: 'Filtrar por procedencia', all: 'Todo', mining: 'Minería', crafting: 'Fabricación', expedition: 'Recolección de Diglings', crops: 'Cultivos', well: 'Pozo', other: 'Otro',
      types: '{k} tipos', type: '1 tipo', worn: 'en uso: {n}', shared: 'Cantidades totales: algunos objetos tienen varias procedencias.',
      e_mining: 'Aún no tienes nada extraído de la mina.', e_crafting: 'Aún no tienes nada fabricado.', e_expedition: 'Aún no tienes nada recolectado por tus Diglings.', e_crops: 'Aún no tienes ninguna cosecha.' },
    it: { aria: 'Filtra per provenienza', all: 'Tutto', mining: 'Miniera', crafting: 'Fabbricazione', expedition: 'Raccolta dei Diglings', crops: 'Colture', well: 'Pozzo', other: 'Altro',
      types: '{k} tipi', type: '1 tipo', worn: 'in uso: {n}', shared: 'Quantità totali: alcuni oggetti hanno più provenienze.',
      e_mining: 'Ancora niente di estratto in magazzino.', e_crafting: 'Ancora niente di fabbricato in magazzino.', e_expedition: 'Ancora niente di raccolto dai Diglings in magazzino.', e_crops: 'Ancora nessun raccolto in magazzino.' },
  };
  const otr = (k, vars = {}) => (OTXT[_lang()] || OTXT.en)[k].replace(/\{(\w+)\}/g, (_, x) => (vars[x] ?? ''));
  const FILTERS = ['all', 'mining', 'crafting', 'expedition', 'crops'];
  /** Images déjà présentes dans le jeu ; l'emoji ne sert que si l'image manque. `ui` : pictogramme de l'atelier d'icônes. */
  const O_ICONS = {
    all: { ui: 'upgrade_bag', icon: '🎒' }, mining: { ui: 'creuser', icon: '⛏️' }, crafting: { image: '/assets/village/v1/crafting-1-256.webp', icon: '🛠️' },
    expedition: { image: '/assets/creatures/v1/portrait-diglings-128.webp', icon: '🧭' }, crops: { image: '/assets/creatures/resources/v1/ble-128.webp', icon: '🌾' },
    well: { image: '/assets/creatures/resources/v1/seau_eau-128.webp', icon: '🪣' }, other: { icon: '📦' },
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

  let api = null, data = null, tab = 'inv', sort = 'rarity', query = '', host = null, pending = null, origin = 'all';   // `origin` : filtre de provenance (#226), « Tout » à chaque chargement du jeu
  // Revente volontaire (#134) : barème et stock vendable du serveur (null = vente fermée pour ce compte), formulaire ouvert,
  // et fonction de vente fournie par le jeu (envoi de la sauvegarde, main de jeu, solde mis à jour)
  let sale = null, sellPending = null, seller = null;
  const coinsTxt = c => { try { if (typeof NumFmt !== 'undefined') return NumFmt.coinsExact(c, _lang()); } catch (_) {} return (Math.trunc(c) / 100).toFixed(2); };
  const _sellStock = id => (sale && sale.stock && sale.stock[id]) || 0;
  const _wanted = id => !!(sale && Array.isArray(sale.wanted) && sale.wanted.includes(id));   // #288 : stock commun bas, vente mieux payée
  let saleNext = null;   // matériau dont la vente s'ouvre au prochain chargement (bouton « Vendre » de la Boutique)
  const _price = id => (sale && sale.prices && Number.isSafeInteger(sale.prices[id]) ? sale.prices[id] : null);

  /** #168 : ressource non minière de l'inventaire (nom et visuel fournis par le serveur, ex. ressources de Niviko). */
  const _res = id => (data && Array.isArray(data.stock) ? _rows().find(r => r.item === id && r.source) : null) || null;
  /** Lignes de l'inventaire : stock commun, puis objets fabriqués rangés ailleurs (clés, sacoches), en lecture seule (#226). */
  const _rows = () => data.stock.concat(data.crafted || []);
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
  // #210 : page « Monuments » du village (vil = { place, locate, house }) ; dans Collection, seulement si le village est fermé à ce compte.
  let vil = null, _celebrate = null;
  const VTABS = ['mon', 'mine', 'gal'];
  const _villageOpen = () => { try { return typeof DigVillage !== 'undefined' && DigVillage.isAllowed(); } catch (_) { return false; } };
  /** Centièmes → « +0,08 ». */
  const cents = c => `+${(c / 100).toLocaleString(_lang(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const _cr = () => (typeof DigCreatures !== 'undefined' && DigCreatures.available() ? DigCreatures : null);
  function _tabList() {
    if (vil) return data && data.monumentsEnabled ? [['mon', tr('vt_site')], ['mine', tr('vt_mine')], ['gal', tr('tab_gal').replace(/^\P{L}+/u, '')]] : [];
    const list = [['inv', tr('tab_inv')]];
    if (data && data.monumentsEnabled && !_villageOpen()) list.push(['mon', tr('tab_mon')], ['gal', tr('tab_gal')]);
    if (_cr()) list.push(['egg', _cr().tr('tab_special')]);
    return list;
  }
  function _tabs() {
    const nav = el('div', 'mon-tabs');
    nav.setAttribute('role', 'tablist'); if (vil) nav.setAttribute('aria-label', tr('tabs_aria'));
    for (const [k, label] of _tabList()) {
      const b = el('button', 'mon-tab', label);
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(tab === k));
      if (!vil) b.dataset.discNode = `inv:${k}`;   // point « nouveau » (#164)
      if (k === 'egg') b.dataset.uiLead = 'objets_speciaux';   // œuf mystère de l'atelier (#167), repli 🥚
      b.addEventListener('click', () => { tab = k; pending = null; detail = null; _scrollMem = null; _syncBack(); if (_cr()) _cr().clearFlash(); _draw(); });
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

  const _from = s => (Array.isArray(s.origins) && s.origins.length ? s.origins : ['other']);
  const _match = (s, k) => k === 'all' || _from(s).includes(k);
  function _origIcon(k) {
    const d = O_ICONS[k], s = el('span', 'inv-o-ico', d.icon); s.setAttribute('aria-hidden', 'true');
    if (d.image) {
      const img = document.createElement('img'); img.alt = ''; img.draggable = false; img.src = d.image;
      img.onerror = () => { s.textContent = d.icon; };
      s.replaceChildren(img);
    } else if (d.ui && typeof UiIcons !== 'undefined') { s.dataset.uiIcon = d.ui; }
    return s;
  }
  /** Provenances possibles d'une ligne : pictogramme et libellé (jamais la couleur seule). */
  function _origLine(s) {
    const line = el('span', 'inv-from');
    for (const k of _from(s)) { const o = el('span', 'inv-o'); o.append(_origIcon(k), el('span', null, otr(k))); line.appendChild(o); }
    if (s.worn > 0) line.appendChild(el('span', 'inv-o', otr('worn', { n: num(s.worn) })));
    return line;
  }
  /** Filtre de provenance : icônes sur une rangée ; le libellé choisi est repris juste dessous. */
  function _origFilter() {
    const nav = el('div', 'inv-filter');
    nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', otr('aria'));
    for (const k of FILTERS) {
      const b = el('button', 'inv-f'); b.type = 'button'; b.dataset.origin = k; b.title = otr(k);
      b.setAttribute('aria-label', otr(k)); b.setAttribute('aria-pressed', String(origin === k));
      b.append(_origIcon(k));
      b.addEventListener('click', () => {
        if (origin === k) return;
        origin = k; sellPending = null;
        for (const x of nav.children) x.setAttribute('aria-pressed', String(x.dataset.origin === k));
        _drawList();
      });
      nav.appendChild(b);
    }
    return nav;
  }

  /** Inventaire : liste compacte (image officielle, nom, provenance, rareté, quantité), sans grandes cartes. */
  function _inventory() {
    const box = el('div', 'mon-pane');
    if (!_rows().length) {
      _drawList = () => {};
      box.appendChild(el('p', 'mon-note', tr('inv_intro')));
      if (data.collectingSince) box.appendChild(el('p', 'mon-note muted', tr('inv_since', { d: day(data.collectingSince) })));
      box.appendChild(el('p', 'mon-note muted', tr('inv_empty')));
      return box;
    }
    const top = el('div', 'inv-top');
    const total = el('span', 'inv-total'); total.setAttribute('role', 'status');
    top.appendChild(total);
    const sorts = el('div', 'inv-sorts');
    sorts.setAttribute('role', 'group'); sorts.setAttribute('aria-label', tr('sort_label'));
    for (const k of SORTS) {
      const c = el('button', 'mon-chip', tr(`s_${k}`));
      c.type = 'button'; c.dataset.sort = k; c.setAttribute('aria-pressed', String(sort === k));
      c.addEventListener('click', () => { if (sort !== k) { sort = k; _draw(); } });
      sorts.appendChild(c);
    }
    top.appendChild(sorts);
    box.append(_origFilter(), top);
    // Recherche : utile seulement au-delà d'une poignée de matériaux
    if (_rows().length > 6 || query) {
      const q = el('input', 'inv-search'); q.type = 'search'; q.placeholder = tr('search'); q.setAttribute('aria-label', tr('search'));
      q.value = query; q.autocomplete = 'off'; q.spellcheck = false;
      q.addEventListener('input', () => { query = q.value; _drawList(); });
      box.appendChild(q);
    }
    if (sale) {
      if (sale.sandbox && !data.sandbox) box.appendChild(el('p', 'previews-badge', tr('sell_test')));
      if (sale.capLeftCents != null) box.appendChild(el('p', 'mon-note muted inv-sell-intro inv-sell-cap', _capTxt()));
    }
    const cap = box.querySelector('.inv-sell-cap'), intro = sale ? el('p', 'mon-note muted inv-sell-intro', tr('sell_intro')) : null;
    const ul = el('ul', `inv-list${sale ? ' can-sell' : ''}`);
    ul.setAttribute('aria-label', tr('tab_inv'));
    box.appendChild(ul);
    const empty = el('p', 'mon-note muted inv-none'); empty.hidden = true;
    const shared = el('p', 'mon-note muted inv-shared', otr('shared')); shared.hidden = true;
    box.append(empty, shared); if (intro) box.appendChild(intro);
    const foot = el('p', 'mon-note muted inv-foot', `${tr('inv_intro')}${data.collectingSince ? ` ${tr('inv_since', { d: day(data.collectingSince) })}` : ''}`);
    _drawList = () => {
      const needle = query.trim().toLocaleLowerCase(_lang());
      const kept = _rows().filter(s => _match(s, origin));
      // Une provenance ne dit jamais combien d'unités en viennent : la quantité totale n'est annoncée que dans « Tout » (#226)
      total.textContent = `${otr(origin)} · ${origin === 'all' ? tr('inv_total', { n: num(kept.reduce((a, s) => a + s.qty, 0)), k: num(kept.length) }) : kept.length === 1 ? otr('type') : otr('types', { k: num(kept.length) })}`;
      const rows = _sorted(kept).filter(s => !needle || _matName(s.item).toLocaleLowerCase(_lang()).includes(needle) || s.item.includes(needle));
      ul.textContent = '';
      for (const s of rows) {
        const li = el('li', `inv-row has-rar rar-${RANK[s.rarity] == null ? 'commun' : s.rarity}`);
        li.append(_ico(s.item, s.icon), el('span', 'inv-name', _matName(s.item)), el('span', 'inv-rar', s.rarity || !data.crafted || !data.crafted.includes(s) ? _rarLabel(s.rarity) : ''), el('span', 'inv-qty', _qtyTxt(s)), _origLine(s));
        const hb = data.harvest && data.harvest[s.item];   // #210 : bonus de récolte actif sur ce matériau
        if (_wanted(s.item) && _sellStock(s.item) > 0) { const w = el('span', 'inv-wanted', tr('wanted')); w.title = tr('wanted_long'); li.querySelector('.inv-from').prepend(w); }   // seconde ligne : jamais coupé
        if (hb > 0) li.querySelector('.inv-name').appendChild(el('span', 'inv-harvest', tr('per_block', { b: cents(hb) })));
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
      empty.textContent = kept.length || origin === 'all' ? tr('no_match') : otr(`e_${origin}`);
      foot.hidden = origin !== 'all' && origin !== 'mining';   // cette phrase ne parle que du minage
      for (const x of [cap, intro]) if (x) x.hidden = !kept.some(s => !s.source);   // règles de vente : seulement si un objet affiché peut se vendre
      shared.hidden = origin === 'all' || !rows.some(s => _from(s).length > 1);
      if (typeof UiIcons !== 'undefined') UiIcons.decorate(box);
    };
    _drawList();
    box.appendChild(foot);
    return box;
  }
  let _drawList = () => {};
  /** Quantité ; les centièmes de bonus en attente (#210) sont montrés, jamais arrondis. */
  const _qtyTxt = s => (s.rest > 0 ? (s.qty + s.rest / 100).toLocaleString(_lang(), { maximumFractionDigits: 2 }) : num(s.qty));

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
    if (_wanted(item)) f.appendChild(el('p', 'mon-note inv-wanted-note', tr('wanted_long')));
    // #288 : ce que le prochain niveau de chaque bâtiment et la prochaine extension demanderont ; une information, jamais un blocage
    const plan = sale.planned ? Number(sale.planned[item]) || 0 : 0, spare = Math.max(0, have - plan);
    if (plan > 0) f.appendChild(el('p', 'mon-note inv-planned', tr(spare > 0 ? 'sell_spare' : 'sell_keep', { n: num(plan), s: num(spare) })));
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
    if (plan > 0 && spare > 0 && spare < max) {
      const b = el('button', 'mon-chip inv-spare', `${tr('spare')} (${num(spare)})`); b.type = 'button';
      b.addEventListener('click', () => { input.value = String(spare); sync(); });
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

  function _bar(p, label) {
    const wrap = el('div', 'mon-bar');
    wrap.setAttribute('role', 'progressbar'); wrap.setAttribute('aria-valuemin', '0'); wrap.setAttribute('aria-valuemax', '100');
    wrap.setAttribute('aria-valuenow', String(Math.floor(p.percent)));
    const fill = el('span', 'mon-bar-fill'); fill.style.width = `${Math.min(100, p.percent)}%`;
    wrap.append(fill, el('span', 'mon-bar-txt', label || tr('progress', { p: p.percent.toLocaleString(_lang()) })));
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
    if (code === 'retired') pending = null;   // #261 : retiré pendant que la page était ouverte → la galerie le dit (_draw)
    if (r.status === 409 || code === 'retired') await load(); else _draw();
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
      row.append(el('span', 'mon-tile-pct', m.parts ? `${num(m.progress.done)}/${num(m.progress.need)}` : `${Math.floor(m.progress.percent)} %`), el('span', `mon-tile-due mon-ph-${m.phase}`, _due(m)));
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
    detail = id; pending = null; _syncBack();
    _draw();
    try { host.scrollIntoView({ block: 'start' }); } catch (_) {}
    const back = host.querySelector('.mon-back'); if (back) back.focus({ preventScroll: true });
  }
  function _closeDetail() {
    const mem = _scrollMem; const id = detail;
    detail = null; pending = null; _scrollMem = null; _syncBack();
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
    if (!vil) box.appendChild(back);   // #210 : dans le village, le retour de l'en-tête remonte déjà d'un niveau
    const fig = el('figure', 'mon-fig');
    fig.appendChild(_visual(m, true));
    if (m.stage) fig.appendChild(el('figcaption', 'mon-stage-cap', m.phase === 'completed' ? tr('stage_done') : tr('stage', { p: m.stage.at })));
    box.appendChild(fig);
    const t = el('div', 'mon-dtitle');
    t.append(el('h3', 'mon-dname', loc(m.names)), el('span', `mon-phase mon-ph-${m.phase}`, `${tr(`ph_${m.phase}`)} · ${_due(m)}`));
    box.appendChild(t);
    if (_celebrate === m.id) { fig.classList.add('is-cheer'); _celebrate = null; }
    box.appendChild(_bar(m.progress, m.parts && tr('p_parts', { d: num(m.progress.done), t: num(m.progress.need) })));
    if (m.parts) { _partsDetail(box, m); return box; }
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

  const _list = recipe => Object.entries(recipe).map(([id, q]) => `${num(q)} ${_matName(id)}`).join(' + ');
  /** #210 : fiche d'un monument à participations — quota, recette du rang, effet du lot, puis confirmation. */
  function _partsDetail(box, m) {
    const p = m.parts, nx = p.next, mat = _matName(p.item);
    if (p.parts || m.phase === 'open') box.appendChild(el('p', p.parts ? 'mon-note mon-mine' : 'mon-note muted', p.parts ? tr('p_mine', { k: num(p.parts), b: cents(p.reward ? p.reward.cents : p.cents), m: mat }) : tr('p_none')));
    if (nx) {
      const card = el('section', 'mon-part'); card.setAttribute('aria-label', tr('p_recipe'));
      const today = el('p', `mon-today${nx.wait ? ' is-done' : ''}`, tr('p_today', { n: p.today, t: p.dailyMax }));
      card.appendChild(today);
      const ul = el('ul', 'mon-need-list'); ul.setAttribute('aria-label', tr('p_recipe'));
      for (const [id, q] of Object.entries(nx.recipe)) {
        const have = _stock(id), li = el('li', `mon-need-it${have >= q ? ' is-ok' : ' is-low'}`);
        li.append(_ico(id), el('span', 'mon-name', _matName(id)), el('span', 'mon-need', `${tr('p_have', { h: num(have), n: num(q) })} ${have >= q ? '✓' : '✕'}`));
        if (have < q && !nx.wait && typeof DigMatShop !== 'undefined') {
          const buy = DigMatShop.shortcut(id, q - have, 'monuments');
          if (buy) { buy.title = buy.textContent; buy.setAttribute('aria-label', buy.textContent); buy.textContent = '🛒'; buy.classList.add('mon-buy'); li.appendChild(buy); }
        }
        ul.appendChild(li);
      }
      card.appendChild(ul);
      card.appendChild(el('p', 'mon-note mon-after', tr('p_after', { b: cents(nx.cents), m: mat })));
      const asking = pending && pending.mid === m.id && pending.part;
      if (nx.wait) card.appendChild(el('p', 'mon-note muted', tr('p_tomorrow')));
      else if (asking) {
        const f = el('div', 'mon-form'); f.setAttribute('role', 'group'); f.setAttribute('aria-label', tr('p_go'));
        f.appendChild(el('p', 'mon-note', tr('p_ask', { l: _list(nx.recipe) })));
        const row = el('div', 'mon-actions'), ok = el('button', 'btn btn-primary mon-confirm', pending.busy ? tr('sending') : tr('p_ok'));
        const no = el('button', 'btn mon-cancel', tr('cancel')); no.dataset.navBack = '';
        ok.type = no.type = 'button'; ok.disabled = no.disabled = !!pending.busy;
        ok.addEventListener('click', () => _sendPart(m));
        no.addEventListener('click', () => { pending = null; _syncBack(); _draw(); });
        row.append(ok, no); f.appendChild(row); card.appendChild(f);
      } else {
        const go = el('button', 'btn btn-primary mon-part-go', tr('p_go')); go.type = 'button'; go.disabled = !nx.afford;
        go.addEventListener('click', () => { pending = { mid: m.id, part: true, requestId: _reqId(), rank: nx.rank, version: nx.version }; _syncBack(); _draw(); const b = host.querySelector('.mon-confirm'); if (b) b.focus(); });
        card.appendChild(go);
      }
      if (_partMsg) { const e = el('p', 'mon-msg is-err', _partMsg); e.setAttribute('role', 'alert'); card.appendChild(e); }
      box.appendChild(card);
    }
    if (p.reward && vil) box.appendChild(_mineCard((data.myMonuments || []).find(r => r.monumentId === m.id)));
    const acc = (title, ...nodes) => { const d = el('details', 'mon-acc'); d.append(el('summary', null, title), ...nodes); box.appendChild(d); };
    const brought = Object.entries(m.brought || {}).filter(([, q]) => q > 0);
    if (brought.length) {
      const ul = el('ul', 'mon-brought');
      for (const [id, q] of brought) { const li = el('li'); li.append(_ico(id), el('span', 'mon-name', _matName(id)), el('strong', null, num(q))); ul.appendChild(li); }
      acc(tr('p_brought'), ul);
    }
    if (m.contributors.length) {
      const ol = el('ol', 'mon-contrib');
      for (const c of m.contributors) ol.appendChild(el('li', c.me ? 'mon-me' : null, `${c.username}${c.me ? ` (${tr('you')})` : ''} · ${tr('p_contrib', { k: num(c.units) })}`));
      acc(tr('contributors', { n: m.contributorCount }), ol);
    }
    const tiers = el('ul', 'mon-tiers');
    p.tiers.forEach((t, i) => { const n = i + 1, li = el('li', nx && Math.min(nx.rank, p.tiers.length) === n ? 'mon-me' : null); li.append(el('strong', null, n === p.tiers.length ? tr('p_tier_last', { n }) : n === 1 ? tr('p_tier1') : tr('p_tier', { n })), el('span', null, _list(t))); tiers.appendChild(li); });
    acc(tr('rules'), ...(loc(m.descriptions) ? [el('p', 'mon-note', loc(m.descriptions))] : []), el('p', 'mon-note', tr('p_rules')), el('p', 'mon-note', tr('p_rules_bonus')), el('p', 'mon-note', tr('p_tiers')), tiers);
  }
  let _partMsg = null;
  async function _sendPart(m) {
    const p = pending;
    if (!p || p.busy) return;
    p.busy = true; _partMsg = null; _draw();
    let r = { ok: false, status: 0, data: null };
    try { r = await api('POST', `/api/monuments/${m.id}/participate`, { requestId: p.requestId, rank: p.rank, version: p.version }); } catch (_) {}
    if (r.ok) {
      pending = null; _partMsg = null; _celebrate = m.id; _syncBack();
      await load();
      _flash(tr(r.data && r.data.completed ? 'p_done' : 'p_thanks'));
      if (vil && vil.changed) vil.changed();
      return;
    }
    p.busy = false;
    const code = r.data && r.data.code;
    _partMsg = !r.status ? tr('p_net') : (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : tr('err'));
    if (r.status) { pending = null; _syncBack(); await load(); } else _draw();   // coupure : même clé au prochain essai
  }

  /** Monument personnel : visuel, bonus exact, état, puis Placer ou Voir. */
  function _mineCard(r) {
    const card = el('article', `mon-own${r && r.buildingId ? ' is-on' : ''}`);
    if (!r) return card;
    const v = el('div', 'mon-own-vis');
    if (r.image) { const im = el('img'); im.alt = ''; im.src = r.image.thumb; im.addEventListener('error', () => { v.textContent = r.icon; }, { once: true }); v.appendChild(im); } else v.textContent = r.icon;
    const mid = el('div', 'mon-own-mid');
    mid.append(el('strong', null, loc(r.names)), el('span', null, tr('my_bonus', { b: cents(r.cents), m: _matName(r.item) })), el('span', 'mon-own-st', tr(r.buildingId ? 'my_on' : 'my_off')));
    card.append(v, mid);
    if (vil && (r.buildingId || vil.house())) {
      const b = el('button', r.buildingId ? 'btn' : 'btn btn-primary', tr(r.buildingId ? 'my_see' : 'my_place')); b.type = 'button';
      b.addEventListener('click', () => (r.buildingId ? vil.locate(r.buildingId) : vil.place(r)));
      card.appendChild(b);
    } else mid.appendChild(el('span', 'muted', tr('my_noroom')));
    return card;
  }
  function _mineList() {
    const box = el('div', 'mon-pane'), l = data.myMonuments || [];
    if (!l.length) box.appendChild(el('p', 'mon-note muted', tr('my_empty')));
    for (const r of l) box.appendChild(_mineCard(r));
    return box;
  }
  function _syncBack() { _partMsg = null; if (vil && typeof DigBack !== 'undefined') DigBack.sync(); }
  /** Retour du téléphone dans la page du village : niveaux ouverts, puis un de moins. */
  const depth = () => (vil ? (detail != null ? 1 : 0) + (pending ? 1 : 0) : 0);
  function up() { if (pending) { if (pending.busy) return true; pending = null; _syncBack(); _draw(); return true; } if (detail != null) { _closeDetail(); return true; } return false; }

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
    if (vil && !tabs.length) { host.appendChild(el('p', 'mon-note muted', tr('mon_empty'))); return; }
    if (!tabs.some(([k]) => k === tab)) tab = tabs[0][0];
    // #261 : fiche ouverte (ou ancien lien) d'un chantier retiré → retour aux chantiers, avec une phrase
    if (detail != null && tab !== 'inv' && tab !== 'egg' && data.monumentsEnabled && !data.monuments.some(m => m.id === detail)) { detail = null; pending = null; _flashMsg = tr('e_retired'); setTimeout(() => { if (_flashMsg === tr('e_retired')) _flashMsg = null; }, 4000); }
    if (tabs.length > 1 && !(vil && detail != null)) host.appendChild(_tabs());
    if (_flashMsg) { const f = el('p', 'mon-msg', _flashMsg); f.setAttribute('role', 'status'); host.appendChild(f); }
    if (tab === 'egg') host.appendChild(_cr().paneSpecial());
    else if (tab === 'inv') host.appendChild(_inventory());
    else if (detail != null && data.monuments.some(m => m.id === detail)) host.appendChild(_detail(data.monuments.find(m => m.id === detail)));
    else if (tab === 'mine') host.appendChild(_mineList());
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
      if (!data.sandbox && !host.closest('.previews-feature') && host.getClientRects().length) { if (vil) DigDiscover.visit('vil:mon'); else DigDiscover.visit(`inv:${tab}`); }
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
    if (saleNext && sale && _sellStock(saleNext) > 0 && tab === 'inv') { sellPending = { item: saleNext, qty: 1 }; origin = 'all'; query = ''; saleNext = null; _draw(); try { host.querySelector('.inv-sell-li').scrollIntoView({ block: 'center' }); } catch (_) {} return data; }
    saleNext = null;
    _draw();
    return data;
  }

  /**
   * #226 — inventaire affiché pendant que l'Auto-Dig avance ou qu'un butin arrive : relu après une sauvegarde (20 s au moins entre deux
   * lectures) et seule la liste change (recherche, filtre et focus gardés). Rien pendant une vente ni quand l'écran est caché.
   */
  let _freshAt = 0;
  const _sig = d => JSON.stringify([d.stock.map(s => [s.item, s.qty, s.rest || 0]), (d.crafted || []).map(s => [s.item, s.qty, s.worn])]);
  const _live = () => !!(host && host.isConnected && host.getClientRects().length && data && tab === 'inv' && !sellPending && !(typeof document !== 'undefined' && document.hidden));
  async function refresh({ nowMs = Date.now() } = {}) {
    if (!api || !_live() || nowMs - _freshAt < 20_000) return false;
    _freshAt = nowMs;
    const before = data;
    let r, sr;
    try { [r, sr] = await Promise.all([api('GET', '/api/monuments'), sale ? api('GET', '/api/inventory/sale') : null]); } catch (_) { return false; }
    if (!r || !r.ok || data !== before || !_live() || _sig(r.data) === _sig(before)) return false;
    const was = _rows().length;
    data = r.data; if (sr && sr.ok && sr.data) sale = sr.data;
    if (was) _drawList(); else _draw();
    return true;
  }

  /**
   * Dessine l'inventaire et les monuments dans `holder` : onglet Collection → 🎒 Inventaire (public) ou fiche
   * « 🧪 Aperçu » (avant-première). `opts.tab` : 'inv' (défaut), 'mon' ou 'gal'.
   */
  function render(holder, apiFn, opts = {}) {
    api = apiFn || api; host = holder; pending = null; data = null; sellPending = null; detail = null; _scrollMem = null; _partMsg = null; _flashMsg = null;
    vil = opts.village || null;
    if (vil && !VTABS.includes(tab)) tab = 'mon';
    if (opts.tab && ['inv', 'mon', 'mine', 'gal', 'egg'].includes(opts.tab)) tab = opts.tab;
    if (opts.detail != null) detail = opts.detail;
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
  function detach() { if (host) host.textContent = ''; host = null; vil = null; pending = null; sellPending = null; detail = null; _scrollMem = null; }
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

  return { render, load, refresh, access, detach, depth, up, inVillage: () => !!vil, setSeller, openSale: id => { saleNext = id; }, tr, offlineReport, _txt: TXT, _sorted: rows => _sorted(rows), _setSort: k => { sort = k; }, _origins: { txt: OTXT, FILTERS, icons: O_ICONS, match: _match, set: k => { origin = k; } } };
})();
if (typeof module !== 'undefined') module.exports = DigMonuments;
