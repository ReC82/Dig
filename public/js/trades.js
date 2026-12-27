/**
 * trades.js — Échanges de souvenirs mensuels entre joueurs (#93, GO du propriétaire du 17/12/2026).
 * Onglet Collection → 🔄 Échanges, affiché seulement si le serveur l'ouvre à ce compte (GET /api/souvenirs/trades/access :
 * public, ou avant-première par compte pour la recette privée). Tout vient du serveur (moteur #93) : mes doubles,
 * recherche d'un joueur, ses doubles échangeables, proposition 1 contre 1, reçues / envoyées, accepter / refuser /
 * annuler / contre-proposer, historique, notifications persistantes (confirmées vues après affichage).
 *
 * Règles (serveur) : seulement les DOUBLES de souvenirs d'événements mensuels (archives comprises), jamais le dernier
 * exemplaire, jamais de pièces, matériaux, pioche, trophée ni objet de la semaine. Chaque action porte une clé de
 * requête (double clic, réseau coupé, deux onglets : rien n'est fait deux fois) et la version de l'échange.
 */
const DigTrades = (() => {
  'use strict';

  const TXT = {
    fr: {
      intro: 'Échange tes doubles de souvenirs du mois avec d\'autres joueurs : 1 contre 1, chacun garde toujours au moins un exemplaire. Un double ne double pas le bonus ; un souvenir NOUVEAU pour toi t\'apporte son bonus.',
      pilot: 'Avant-première : échanges RÉELS, seulement entre les comptes invités à la recette.',
      t_new: 'Privé', t_in: 'Reçues', t_out: 'Envoyées', t_hist: 'Historique',
      my_doubles: 'Mes doubles', no_doubles: 'Tu n\'as aucun double pour l\'instant. Les doubles tombent en minant pendant l\'événement du mois, sur un souvenir déjà trouvé.',
      qty: '×{n}', tradeable: '{n} échangeable(s)', reserved: '{n} réservé(s)',
      search: 'Pseudo du joueur', search_hint: 'Tape au moins 2 lettres du pseudo.', no_player: 'Aucun joueur trouvé avec accès aux échanges.',
      player_doubles: '{n} double(s)', cannot_yet: 'ne peut pas encore échanger', pick_player: 'Choisir',
      their_cards: 'Doubles de {p}', no_their: '{p} n\'a aucun double à échanger pour l\'instant.', new_for_you: 'Nouveau pour toi', you_have: 'Tu en as ×{n}',
      you_give: 'Tu donnes', you_get: 'Tu reçois', choose_give: 'Choisis le double que tu donnes', choose_get: 'Choisis le souvenir que tu veux',
      summary: 'Ton double est réservé jusqu\'à la réponse de {p} ({h} h au plus).',
      send: 'Envoyer la proposition', cancel_form: 'Annuler', sending: 'Envoi…', sent: 'Proposition envoyée à {p}.',
      from_line: '{p} te propose {g} contre ton {r}.', to_line: 'Tu proposes {g} à {p} contre son {r}.',
      expires: 'Expire le {d}', accept: 'Accepter', decline: 'Refuser', counter: 'Contre-proposer', cancel: 'Annuler la proposition',
      need_double: 'Il te faut un double libre de {r} pour accepter.', counter_title: 'Contre-proposition : tu donnes {g} à {p} contre {r}.',
      counter_send: 'Envoyer la contre-proposition',
      none_in: 'Aucune proposition reçue en attente.', none_out: 'Aucune proposition envoyée en attente.', none_hist: 'Aucun échange terminé pour l\'instant.',
      st_completed: '✅ Conclu', st_declined: '❌ Refusé', st_cancelled: '↩️ Annulé', st_expired: '⌛ Expiré', st_countered: '🔁 Contre-proposition',
      st_failed: '⚠️ Annulé (double indisponible)', st_rolled_back: '↩️ Annulé par l\'équipe', st_pending: '⏳ En attente',
      hist_line: '{a} ↔ {b} : {g} contre {r}',
      limits: 'Aujourd\'hui : {d} / {m} échanges · propositions en attente : {p} / {q}.',
      not_eligible: 'Tu ne peux pas encore échanger :', r_account_too_new: 'compte de moins de {n} jours', r_not_enough_blocks: '{b} / {n} blocs validés minés',
      r_suspended: 'compte suspendu (anti-bot)',
      done_accept: 'Échange conclu ! Tu as reçu {g}.', done_decline: 'Proposition refusée.', done_cancel: 'Proposition annulée.', done_counter: 'Contre-proposition envoyée.',
      n_received: '{p} te propose un échange de souvenirs.', n_countered: '{p} t\'a fait une contre-proposition.',
      n_accepted: '{p} a accepté ton échange : tu as reçu {r}.', n_declined: '{p} a refusé ton échange.',
      n_cancelled: '{p} a annulé sa proposition d\'échange.', n_expired: 'Une proposition d\'échange a expiré.',
      n_closed: 'Une proposition d\'échange a été fermée.', n_failed: 'Un échange n\'a pas pu se faire : rien n\'a été perdu.',
      n_rolled_back: 'Un échange a été annulé par l\'équipe : chacun a récupéré son souvenir.',
      e_generic: 'L\'action a échoué.', e_net: 'Réseau indisponible : réessaie, rien ne sera fait deux fois.', loading: 'Chargement…', load_err: 'Impossible de charger les échanges.',
      e_no_free_copy: 'Plus de double libre de ce souvenir.', e_daily_limit: 'Limite d\'échanges sur 24 h atteinte.', e_too_many_pending: 'Trop de propositions en attente.',
      e_not_pending: 'Cet échange n\'est plus en attente.', e_stale: 'Cet échange vient de changer : regarde la mise à jour.',
      e_peer_not_eligible: 'Ce joueur ne peut pas encore échanger.', e_not_eligible: 'Tu ne peux pas encore échanger.', e_peer_closed: 'Ce joueur n\'a pas accès aux échanges.',
      e_duplicate_pending: 'Cette proposition attend déjà sa réponse.', e_trades_stopped: 'Les échanges sont suspendus pour le moment.', e_offer_gone: 'Le double proposé n\'est plus disponible : échange annulé, rien n\'est perdu.',
      t_offers: 'Offres', info: 'ℹ️ Règles et limites', f_all: 'Toutes ({n})', f_compatible: 'Compatibles ({n})', f_missing: 'Nouvelles pour moi ({n})', offers_none: 'Aucune offre ici pour l\'instant. Publie la tienne !', offers_publish: '＋ Publier une offre', pub_title: 'Nouvelle offre publique', pub_choose_want: 'Choisis la carte que tu cherches', pub_summary: 'Ton double est réservé jusqu\'à ce qu\'un joueur accepte ({h} h au plus).', pub_send: 'Publier l\'offre', pub_done: 'Offre publiée : tous les joueurs éligibles la voient.', offer_by: 'Offre de {p}', public_line: 'Offre publique : tu donnes {g} contre {r}.', badge_new: '✨ Nouveau pour toi', badge_ok: '✅ Tu as le double demandé', take: 'Échanger', confirm_take: 'Échange avec {p} : tu donnes {r}, tu reçois {g}. Définitif.', confirm_yes: 'Confirmer l\'échange', sug_title: 'Partenaires suggérés', sug_line: '{a} carte(s) nouvelle(s) pour toi · {b} pour l\'autre', sug_none: 'Aucun partenaire suggéré pour l\'instant.', or_search: 'Ou cherche un pseudo :', why_not_eligible: 'pas encore éligible', why_no_doubles: 'aucun double', e_self_trade: 'C\'est ta propre offre.', e_same_type: 'Choisis une carte différente.', e_no_trade: 'Offre introuvable.',
      sel_title: 'Carte choisie', sel_clear: '✕ Retirer', sel_clear_aria: 'Retirer la carte choisie', back: '‹ Collection', back_aria: 'Retour à la collection', f_sel: 'Contre ma carte ({n})', sel_none: 'Aucune offre ne demande cette carte pour l\'instant : publie la tienne ou choisis un joueur dans « Privé ».', quota: '{d}/{m} auj. · {p}/{q} en attente', quota_aria: 'Aujourd\'hui : {d} échanges sur {m} · {p} propositions en attente sur {q}', info_aria: 'Règles et limites des échanges', pick_mine: 'Touche un double pour le choisir.',
      // Parcours compact (#175)
      with_p: 'Échange avec {p}', edit: 'Modifier', edit_aria: 'Modifier : {c}', keep: 'Garder ce choix', own_show: 'Afficher les cartes que j\'ai ({n})', own_hide: 'Masquer les cartes que j\'ai ({n})', g_missing: 'Cartes qui te manquent ({n})', g_owned: 'Cartes que tu as déjà ({n})', av_yes: '✅ Double disponible', av_no: 'Pas encore de double', all_owned: 'Tu as déjà toutes les cartes parues.', none_avail: 'Aucun joueur n\'a de double de ces cartes pour l\'instant. Ton offre attendra {h} h.', want_wait: 'Aucun joueur n\'a encore ce double.', peer_none_new: '{p} n\'a aucun double qui te manque.', find: 'N°, rareté ou nom', find_none: 'Aucune carte ne correspond.', m_all: 'Tous les mois', of_month: '{c} ({m})',
    },
    en: {
      intro: 'Trade your monthly souvenir duplicates with other players: 1 for 1, everyone always keeps at least one copy. A duplicate doesn\'t double the bonus; a souvenir that\'s NEW to you brings you its bonus.',
      pilot: 'Preview: REAL trades, only between the accounts invited to the test.',
      t_new: 'Private', t_in: 'Received', t_out: 'Sent', t_hist: 'History',
      my_doubles: 'My duplicates', no_doubles: 'You have no duplicates yet. Duplicates drop while mining during the monthly event, on a souvenir you already found.',
      qty: '×{n}', tradeable: '{n} tradeable', reserved: '{n} reserved',
      search: 'Player name', search_hint: 'Type at least 2 letters of the name.', no_player: 'No player with trade access found.',
      player_doubles: '{n} duplicate(s)', cannot_yet: 'can\'t trade yet', pick_player: 'Choose',
      their_cards: '{p}\'s duplicates', no_their: '{p} has no duplicates to trade right now.', new_for_you: 'New for you', you_have: 'You have ×{n}',
      you_give: 'You give', you_get: 'You get', choose_give: 'Choose the duplicate you give', choose_get: 'Choose the souvenir you want',
      summary: 'Your duplicate is reserved until {p} answers ({h} h max).',
      send: 'Send the offer', cancel_form: 'Cancel', sending: 'Sending…', sent: 'Offer sent to {p}.',
      from_line: '{p} offers you {g} for your {r}.', to_line: 'You offer {g} to {p} for their {r}.',
      expires: 'Expires on {d}', accept: 'Accept', decline: 'Decline', counter: 'Counter-offer', cancel: 'Cancel the offer',
      need_double: 'You need a free duplicate of {r} to accept.', counter_title: 'Counter-offer: you give {g} to {p} for {r}.',
      counter_send: 'Send the counter-offer',
      none_in: 'No received offer waiting.', none_out: 'No sent offer waiting.', none_hist: 'No finished trade yet.',
      st_completed: '✅ Done', st_declined: '❌ Declined', st_cancelled: '↩️ Cancelled', st_expired: '⌛ Expired', st_countered: '🔁 Counter-offer',
      st_failed: '⚠️ Cancelled (duplicate unavailable)', st_rolled_back: '↩️ Cancelled by the team', st_pending: '⏳ Waiting',
      hist_line: '{a} ↔ {b}: {g} for {r}',
      limits: 'Today: {d} / {m} trades · offers waiting: {p} / {q}.',
      not_eligible: 'You can\'t trade yet:', r_account_too_new: 'account younger than {n} days', r_not_enough_blocks: '{b} / {n} validated blocks mined',
      r_suspended: 'account suspended (anti-bot)',
      done_accept: 'Trade done! You received {g}.', done_decline: 'Offer declined.', done_cancel: 'Offer cancelled.', done_counter: 'Counter-offer sent.',
      n_received: '{p} offers you a souvenir trade.', n_countered: '{p} made you a counter-offer.',
      n_accepted: '{p} accepted your trade: you received {r}.', n_declined: '{p} declined your trade.',
      n_cancelled: '{p} cancelled their trade offer.', n_expired: 'A trade offer expired.',
      n_closed: 'A trade offer was closed.', n_failed: 'A trade couldn\'t happen: nothing was lost.',
      n_rolled_back: 'A trade was cancelled by the team: everyone got their souvenir back.',
      e_generic: 'The action failed.', e_net: 'Network unavailable: try again, nothing will be done twice.', loading: 'Loading…', load_err: 'Couldn\'t load trades.',
      e_no_free_copy: 'No free duplicate of this souvenir anymore.', e_daily_limit: '24 h trade limit reached.', e_too_many_pending: 'Too many offers waiting.',
      e_not_pending: 'This trade is no longer waiting.', e_stale: 'This trade just changed: check the update.',
      e_peer_not_eligible: 'This player can\'t trade yet.', e_not_eligible: 'You can\'t trade yet.', e_peer_closed: 'This player has no access to trades.',
      e_duplicate_pending: 'This offer is already waiting for an answer.', e_trades_stopped: 'Trades are paused for now.', e_offer_gone: 'The offered duplicate is no longer available: trade cancelled, nothing is lost.',
      t_offers: 'Offers', info: 'ℹ️ Rules and limits', f_all: 'All ({n})', f_compatible: 'Compatible ({n})', f_missing: 'New for me ({n})', offers_none: 'No offer here yet. Post your own!', offers_publish: '＋ Post an offer', pub_title: 'New public offer', pub_choose_want: 'Choose the card you\'re looking for', pub_summary: 'Your duplicate is reserved until a player accepts ({h} h max).', pub_send: 'Post the offer', pub_done: 'Offer posted: all eligible players can see it.', offer_by: 'Offer from {p}', public_line: 'Public offer: you give {g} for {r}.', badge_new: '✨ New for you', badge_ok: '✅ You have the wanted duplicate', take: 'Trade', confirm_take: 'Trade with {p}: you give {r}, you get {g}. Final.', confirm_yes: 'Confirm the trade', sug_title: 'Suggested partners', sug_line: '{a} card(s) new for you · {b} for them', sug_none: 'No suggested partner yet.', or_search: 'Or search a name:', why_not_eligible: 'not eligible yet', why_no_doubles: 'no duplicates', e_self_trade: 'This is your own offer.', e_same_type: 'Choose a different card.', e_no_trade: 'Offer not found.',
      sel_title: 'Chosen card', sel_clear: '✕ Remove', sel_clear_aria: 'Remove the chosen card', back: '‹ Collection', back_aria: 'Back to the collection', f_sel: 'For my card ({n})', sel_none: 'No offer asks for this card yet: post your own or pick a player in "Private".', quota: '{d}/{m} today · {p}/{q} waiting', quota_aria: 'Today: {d} trades out of {m} · {p} offers waiting out of {q}', info_aria: 'Trading rules and limits', pick_mine: 'Tap a duplicate to choose it.',
      // Parcours compact (#175)
      with_p: 'Trade with {p}', edit: 'Change', edit_aria: 'Change: {c}', keep: 'Keep this choice', own_show: 'Show cards I have ({n})', own_hide: 'Hide cards I have ({n})', g_missing: 'Cards you\'re missing ({n})', g_owned: 'Cards you already have ({n})', av_yes: '✅ Duplicate available', av_no: 'No duplicate yet', all_owned: 'You already have every released card.', none_avail: 'No player has a duplicate of these cards yet. Your offer will wait {h} h.', want_wait: 'No player has this duplicate yet.', peer_none_new: '{p} has no duplicate you\'re missing.', find: 'No., rarity or name', find_none: 'No card matches.', m_all: 'All months', of_month: '{c} ({m})',
    },
    nl: {
      intro: 'Ruil je dubbele souvenirs van de maand met andere spelers: 1 tegen 1, iedereen houdt altijd minstens één exemplaar. Een dubbel verdubbelt de bonus niet; een souvenir dat NIEUW is voor jou geeft je zijn bonus.',
      pilot: 'Voorproefje: ECHTE ruilen, alleen tussen de accounts die voor de test uitgenodigd zijn.',
      t_new: 'Privé', t_in: 'Ontvangen', t_out: 'Verstuurd', t_hist: 'Geschiedenis',
      my_doubles: 'Mijn dubbels', no_doubles: 'Je hebt nog geen dubbels. Dubbels vallen tijdens het hakken in het maandevenement, op een souvenir dat je al vond.',
      qty: '×{n}', tradeable: '{n} ruilbaar', reserved: '{n} gereserveerd',
      search: 'Naam van de speler', search_hint: 'Typ minstens 2 letters van de naam.', no_player: 'Geen speler met toegang tot ruilen gevonden.',
      player_doubles: '{n} dubbel(s)', cannot_yet: 'kan nog niet ruilen', pick_player: 'Kiezen',
      their_cards: 'Dubbels van {p}', no_their: '{p} heeft nu geen dubbels om te ruilen.', new_for_you: 'Nieuw voor jou', you_have: 'Je hebt ×{n}',
      you_give: 'Jij geeft', you_get: 'Jij krijgt', choose_give: 'Kies het dubbel dat je geeft', choose_get: 'Kies het souvenir dat je wilt',
      summary: 'Je dubbel is gereserveerd tot {p} antwoordt (max. {h} u).',
      send: 'Voorstel versturen', cancel_form: 'Annuleren', sending: 'Versturen…', sent: 'Voorstel verstuurd naar {p}.',
      from_line: '{p} biedt je {g} aan voor jouw {r}.', to_line: 'Je biedt {g} aan {p} aan voor diens {r}.',
      expires: 'Verloopt op {d}', accept: 'Aanvaarden', decline: 'Weigeren', counter: 'Tegenvoorstel', cancel: 'Voorstel annuleren',
      need_double: 'Je hebt een vrij dubbel van {r} nodig om te aanvaarden.', counter_title: 'Tegenvoorstel: jij geeft {g} aan {p} voor {r}.',
      counter_send: 'Tegenvoorstel versturen',
      none_in: 'Geen ontvangen voorstel in afwachting.', none_out: 'Geen verstuurd voorstel in afwachting.', none_hist: 'Nog geen afgeronde ruil.',
      st_completed: '✅ Geruild', st_declined: '❌ Geweigerd', st_cancelled: '↩️ Geannuleerd', st_expired: '⌛ Verlopen', st_countered: '🔁 Tegenvoorstel',
      st_failed: '⚠️ Geannuleerd (dubbel niet beschikbaar)', st_rolled_back: '↩️ Geannuleerd door het team', st_pending: '⏳ In afwachting',
      hist_line: '{a} ↔ {b}: {g} voor {r}',
      limits: 'Vandaag: {d} / {m} ruilen · voorstellen in afwachting: {p} / {q}.',
      not_eligible: 'Je kunt nog niet ruilen:', r_account_too_new: 'account jonger dan {n} dagen', r_not_enough_blocks: '{b} / {n} gevalideerde blokken gehakt',
      r_suspended: 'account geschorst (anti-bot)',
      done_accept: 'Ruil gelukt! Je kreeg {g}.', done_decline: 'Voorstel geweigerd.', done_cancel: 'Voorstel geannuleerd.', done_counter: 'Tegenvoorstel verstuurd.',
      n_received: '{p} stelt je een souvenirruil voor.', n_countered: '{p} deed je een tegenvoorstel.',
      n_accepted: '{p} aanvaardde je ruil: je kreeg {r}.', n_declined: '{p} weigerde je ruil.',
      n_cancelled: '{p} annuleerde diens ruilvoorstel.', n_expired: 'Een ruilvoorstel is verlopen.',
      n_closed: 'Een ruilvoorstel werd gesloten.', n_failed: 'Een ruil kon niet doorgaan: er ging niets verloren.',
      n_rolled_back: 'Een ruil werd door het team geannuleerd: iedereen kreeg zijn souvenir terug.',
      e_generic: 'De actie is mislukt.', e_net: 'Netwerk niet beschikbaar: probeer opnieuw, niets gebeurt dubbel.', loading: 'Laden…', load_err: 'Kon de ruilen niet laden.',
      e_no_free_copy: 'Geen vrij dubbel meer van dit souvenir.', e_daily_limit: 'Ruillimiet van 24 u bereikt.', e_too_many_pending: 'Te veel voorstellen in afwachting.',
      e_not_pending: 'Deze ruil is niet meer in afwachting.', e_stale: 'Deze ruil is net veranderd: bekijk de update.',
      e_peer_not_eligible: 'Deze speler kan nog niet ruilen.', e_not_eligible: 'Je kunt nog niet ruilen.', e_peer_closed: 'Deze speler heeft geen toegang tot ruilen.',
      e_duplicate_pending: 'Dit voorstel wacht al op een antwoord.', e_trades_stopped: 'Ruilen is tijdelijk gepauzeerd.', e_offer_gone: 'Het aangeboden dubbel is niet meer beschikbaar: ruil geannuleerd, niets verloren.',
      t_offers: 'Aanbod', info: 'ℹ️ Regels en limieten', f_all: 'Alle ({n})', f_compatible: 'Passend ({n})', f_missing: 'Nieuw voor mij ({n})', offers_none: 'Hier nog geen aanbod. Plaats het jouwe!', offers_publish: '＋ Aanbod plaatsen', pub_title: 'Nieuw openbaar aanbod', pub_choose_want: 'Kies de kaart die je zoekt', pub_summary: 'Je dubbel is gereserveerd tot een speler aanvaardt (max. {h} u).', pub_send: 'Aanbod plaatsen', pub_done: 'Aanbod geplaatst: alle spelers die mogen ruilen zien het.', offer_by: 'Aanbod van {p}', public_line: 'Openbaar aanbod: jij geeft {g} voor {r}.', badge_new: '✨ Nieuw voor jou', badge_ok: '✅ Je hebt het gevraagde dubbel', take: 'Ruilen', confirm_take: 'Ruil met {p}: jij geeft {r}, jij krijgt {g}. Definitief.', confirm_yes: 'Ruil bevestigen', sug_title: 'Voorgestelde partners', sug_line: '{a} kaart(en) nieuw voor jou · {b} voor de ander', sug_none: 'Nog geen voorgestelde partner.', or_search: 'Of zoek een naam:', why_not_eligible: 'nog niet toegelaten', why_no_doubles: 'geen dubbels', e_self_trade: 'Dit is je eigen aanbod.', e_same_type: 'Kies een andere kaart.', e_no_trade: 'Aanbod niet gevonden.',
      sel_title: 'Gekozen kaart', sel_clear: '✕ Weghalen', sel_clear_aria: 'Gekozen kaart weghalen', back: '‹ Collectie', back_aria: 'Terug naar de collectie', f_sel: 'Voor mijn kaart ({n})', sel_none: 'Nog geen aanbod vraagt deze kaart: plaats het jouwe of kies een speler in "Privé".', quota: '{d}/{m} vandaag · {p}/{q} wachtend', quota_aria: 'Vandaag: {d} ruilen van {m} · {p} voorstellen wachtend van {q}', info_aria: 'Regels en limieten van het ruilen', pick_mine: 'Tik op een dubbel om het te kiezen.',
      // Parcours compact (#175)
      with_p: 'Ruil met {p}', edit: 'Wijzigen', edit_aria: 'Wijzigen: {c}', keep: 'Deze keuze houden', own_show: 'Kaarten die ik heb tonen ({n})', own_hide: 'Kaarten die ik heb verbergen ({n})', g_missing: 'Kaarten die je mist ({n})', g_owned: 'Kaarten die je al hebt ({n})', av_yes: '✅ Dubbel beschikbaar', av_no: 'Nog geen dubbel', all_owned: 'Je hebt al alle verschenen kaarten.', none_avail: 'Nog geen enkele speler heeft een dubbel van deze kaarten. Je aanbod wacht {h} u.', want_wait: 'Nog geen speler heeft dit dubbel.', peer_none_new: '{p} heeft geen dubbel dat jij mist.', find: 'Nr., zeldzaamheid of naam', find_none: 'Geen kaart gevonden.', m_all: 'Alle maanden', of_month: '{c} ({m})',
    },
    es: {
      intro: 'Intercambia tus recuerdos repetidos del mes con otros jugadores: 1 por 1, cada uno conserva siempre al menos un ejemplar. Un repetido no duplica el bonus; un recuerdo NUEVO para ti te da su bonus.',
      pilot: 'Avance: intercambios REALES, solo entre las cuentas invitadas a la prueba.',
      t_new: 'Privado', t_in: 'Recibidas', t_out: 'Enviadas', t_hist: 'Historial',
      my_doubles: 'Mis repetidos', no_doubles: 'Aún no tienes repetidos. Caen al minar durante el evento del mes, en un recuerdo que ya encontraste.',
      qty: '×{n}', tradeable: '{n} intercambiable(s)', reserved: '{n} reservado(s)',
      search: 'Nombre del jugador', search_hint: 'Escribe al menos 2 letras del nombre.', no_player: 'Ningún jugador con acceso a intercambios.',
      player_doubles: '{n} repetido(s)', cannot_yet: 'aún no puede intercambiar', pick_player: 'Elegir',
      their_cards: 'Repetidos de {p}', no_their: '{p} no tiene repetidos para intercambiar ahora.', new_for_you: 'Nuevo para ti', you_have: 'Tienes ×{n}',
      you_give: 'Das', you_get: 'Recibes', choose_give: 'Elige el repetido que das', choose_get: 'Elige el recuerdo que quieres',
      summary: 'Tu repetido queda reservado hasta que {p} responda ({h} h como máximo).',
      send: 'Enviar la propuesta', cancel_form: 'Cancelar', sending: 'Enviando…', sent: 'Propuesta enviada a {p}.',
      from_line: '{p} te propone {g} a cambio de tu {r}.', to_line: 'Propones {g} a {p} a cambio de su {r}.',
      expires: 'Caduca el {d}', accept: 'Aceptar', decline: 'Rechazar', counter: 'Contraoferta', cancel: 'Cancelar la propuesta',
      need_double: 'Necesitas un repetido libre de {r} para aceptar.', counter_title: 'Contraoferta: das {g} a {p} a cambio de {r}.',
      counter_send: 'Enviar la contraoferta',
      none_in: 'Ninguna propuesta recibida pendiente.', none_out: 'Ninguna propuesta enviada pendiente.', none_hist: 'Aún no hay intercambios terminados.',
      st_completed: '✅ Hecho', st_declined: '❌ Rechazado', st_cancelled: '↩️ Cancelado', st_expired: '⌛ Caducado', st_countered: '🔁 Contraoferta',
      st_failed: '⚠️ Cancelado (repetido no disponible)', st_rolled_back: '↩️ Cancelado por el equipo', st_pending: '⏳ Pendiente',
      hist_line: '{a} ↔ {b}: {g} por {r}',
      limits: 'Hoy: {d} / {m} intercambios · propuestas pendientes: {p} / {q}.',
      not_eligible: 'Aún no puedes intercambiar:', r_account_too_new: 'cuenta de menos de {n} días', r_not_enough_blocks: '{b} / {n} bloques validados minados',
      r_suspended: 'cuenta suspendida (anti-bot)',
      done_accept: '¡Intercambio hecho! Has recibido {g}.', done_decline: 'Propuesta rechazada.', done_cancel: 'Propuesta cancelada.', done_counter: 'Contraoferta enviada.',
      n_received: '{p} te propone un intercambio de recuerdos.', n_countered: '{p} te ha hecho una contraoferta.',
      n_accepted: '{p} aceptó tu intercambio: has recibido {r}.', n_declined: '{p} rechazó tu intercambio.',
      n_cancelled: '{p} canceló su propuesta de intercambio.', n_expired: 'Una propuesta de intercambio ha caducado.',
      n_closed: 'Se cerró una propuesta de intercambio.', n_failed: 'Un intercambio no pudo hacerse: no se ha perdido nada.',
      n_rolled_back: 'El equipo canceló un intercambio: cada uno recuperó su recuerdo.',
      e_generic: 'La acción ha fallado.', e_net: 'Red no disponible: vuelve a intentarlo, nada se hará dos veces.', loading: 'Cargando…', load_err: 'No se pudieron cargar los intercambios.',
      e_no_free_copy: 'Ya no hay repetido libre de este recuerdo.', e_daily_limit: 'Límite de intercambios en 24 h alcanzado.', e_too_many_pending: 'Demasiadas propuestas pendientes.',
      e_not_pending: 'Este intercambio ya no está pendiente.', e_stale: 'Este intercambio acaba de cambiar: mira la actualización.',
      e_peer_not_eligible: 'Este jugador aún no puede intercambiar.', e_not_eligible: 'Aún no puedes intercambiar.', e_peer_closed: 'Este jugador no tiene acceso a los intercambios.',
      e_duplicate_pending: 'Esta propuesta ya espera respuesta.', e_trades_stopped: 'Los intercambios están en pausa por ahora.', e_offer_gone: 'El repetido ofrecido ya no está disponible: intercambio cancelado, no se pierde nada.',
      t_offers: 'Ofertas', info: 'ℹ️ Reglas y límites', f_all: 'Todas ({n})', f_compatible: 'Compatibles ({n})', f_missing: 'Nuevas para mí ({n})', offers_none: 'Aún no hay ofertas aquí. ¡Publica la tuya!', offers_publish: '＋ Publicar una oferta', pub_title: 'Nueva oferta pública', pub_choose_want: 'Elige la carta que buscas', pub_summary: 'Tu repetido queda reservado hasta que un jugador acepte ({h} h como máximo).', pub_send: 'Publicar la oferta', pub_done: 'Oferta publicada: todos los jugadores que pueden intercambiar la ven.', offer_by: 'Oferta de {p}', public_line: 'Oferta pública: das {g} a cambio de {r}.', badge_new: '✨ Nuevo para ti', badge_ok: '✅ Tienes el repetido pedido', take: 'Intercambiar', confirm_take: 'Intercambio con {p}: das {r}, recibes {g}. Definitivo.', confirm_yes: 'Confirmar el intercambio', sug_title: 'Compañeros sugeridos', sug_line: '{a} carta(s) nueva(s) para ti · {b} para el otro', sug_none: 'Aún no hay compañeros sugeridos.', or_search: 'O busca un nombre:', why_not_eligible: 'aún no puede', why_no_doubles: 'sin repetidos', e_self_trade: 'Es tu propia oferta.', e_same_type: 'Elige una carta diferente.', e_no_trade: 'Oferta no encontrada.',
      sel_title: 'Carta elegida', sel_clear: '✕ Quitar', sel_clear_aria: 'Quitar la carta elegida', back: '‹ Colección', back_aria: 'Volver a la colección', f_sel: 'Por mi carta ({n})', sel_none: 'Ninguna oferta pide esta carta por ahora: publica la tuya o elige un jugador en «Privado».', quota: '{d}/{m} hoy · {p}/{q} pendientes', quota_aria: 'Hoy: {d} intercambios de {m} · {p} propuestas pendientes de {q}', info_aria: 'Reglas y límites de los intercambios', pick_mine: 'Toca un repetido para elegirlo.',
      // Parcours compact (#175)
      with_p: 'Intercambio con {p}', edit: 'Cambiar', edit_aria: 'Cambiar: {c}', keep: 'Mantener esta elección', own_show: 'Mostrar las cartas que tengo ({n})', own_hide: 'Ocultar las cartas que tengo ({n})', g_missing: 'Cartas que te faltan ({n})', g_owned: 'Cartas que ya tienes ({n})', av_yes: '✅ Repetido disponible', av_no: 'Aún sin repetido', all_owned: 'Ya tienes todas las cartas publicadas.', none_avail: 'Ningún jugador tiene aún un repetido de estas cartas. Tu oferta esperará {h} h.', want_wait: 'Ningún jugador tiene aún este repetido.', peer_none_new: '{p} no tiene ningún repetido que te falte.', find: 'N.º, rareza o nombre', find_none: 'Ninguna carta coincide.', m_all: 'Todos los meses', of_month: '{c} ({m})',
    },
  };
  const _lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(key, vars = {}) {
    const d = TXT[_lang()] || TXT.en;
    const s = d[key] ?? TXT.fr[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  }
  const loc = o => (o && (o[_lang()] || o.fr || o.en)) || '';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const when = iso => { try { return new Date(iso).toLocaleString(_lang(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (_) { return iso; } };
  const monthTxt = m => { try { return new Date(`${m}-15T12:00:00Z`).toLocaleDateString(_lang(), { month: 'long', year: 'numeric' }); } catch (_) { return m || ''; } };
  const keyOf = c => `${c.eventId}/${c.itemId}`;
  const cardName = c => loc(c && c.names) || (c && c.itemId) || '?';
  /** Nom dans une phrase : une carte jamais trouvée n'a qu'un numéro, son mois la distingue (#175). */
  const fullName = c => (c && c.masked && c.month ? tr('of_month', { c: cardName(c), m: monthTxt(c.month) }) : cardName(c));
  function _reqId() {
    try { if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch (_) {}
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }
  function _rarLabel(r) {
    const k = String(r || 'commun').replace('-', '_');
    try { if (typeof I18n !== 'undefined' && I18n.has(`rarity.${k}`, _lang())) return I18n.t(`rarity.${k}`); } catch (_) {}
    return r || '';
  }
  function _ico(c) {
    const ico = el('span', `trd-ico${c.masked ? ' is-masked' : ''}`);
    if (c.image) { const img = el('img'); img.src = c.image; img.alt = ''; img.loading = 'lazy'; img.width = 36; img.height = 36; ico.appendChild(img); }
    else ico.textContent = c.masked ? '?' : (c.icon || '🎁');
    if (c.masked) ico.setAttribute('aria-hidden', 'true');
    return ico;
  }
  /** Mini-carte d'un souvenir : image publiée (sinon emoji), nom, mois, rareté, puis `extra` (quantités…). */
  function _card(c, extra = []) {
    const box = el('div', `trd-card rar-${c.rarity || 'commun'}`);
    const ico = _ico(c);
    const txt = el('span', 'trd-txt');
    txt.appendChild(el('span', 'trd-name', cardName(c)));
    txt.appendChild(el('span', 'trd-meta', [`${c.eventIcon || ''} ${c.month ? monthTxt(c.month) : loc(c.eventNames)}`.trim(), _rarLabel(c.rarity)].filter(Boolean).join(' · ')));
    for (const x of extra) if (x) txt.appendChild(el('span', 'trd-meta', x));
    box.append(ico, txt);
    return box;
  }

  /**
   * Prévisualisation de l'échange (#137) : deux cartes Dig compactes « Tu donnes ⇄ Tu reçois », même composant que la
   * fiche d'un souvenir (cadre de rareté, nom, illustration, mois, n° inconnu ici). Affichage seul : rien n'est réservé.
   */
  function _preview(give, get, foot = {}) {
    const lang = _lang();
    const card = (c, qty) => DigCard.html({ found: !c.masked, kind: 'monthly', compact: true, lang, rarity: c.rarity, rarityLabel: _rarLabel(c.rarity),
      name: cardName(c), image: c.image, icon: c.icon, setIcon: c.eventIcon || '', setName: c.month ? monthTxt(c.month) : loc(c.eventNames), qty });
    const box = el('div', 'trd-preview');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', `${tr('you_give')} ⇄ ${tr('you_get')}`);
    const side = (label, html, extra) => { const d = el('div', 'trd-preview-side'); d.appendChild(el('p', 'trd-preview-label', label)); d.insertAdjacentHTML('beforeend', html); if (extra) d.appendChild(extra); return d; };
    box.append(side(tr('you_give'), card(give, Number.isInteger(give.qty) ? give.qty : undefined), foot.give), el('span', 'trd-preview-arrow', '⇄'), side(tr('you_get'), card(get), foot.get));
    DigCard.bindFallbacks(box);
    return box;
  }

  let api = null, host = null, data = null, tab = 'new', flash = null, busy = false;
  let firstLoad = true;           // ouverture de l'onglet : aller aux propositions reçues s'il y en a
  let onChange = null;            // appelé après un échange conclu (bonus des souvenirs, Collection)
  // Proposition en cours : joueur choisi, ses doubles, choix give/get, clé de requête
  let form = null;                // { player, cards, give, get, requestId, msg }
  let search = { q: '', results: [], seq: 0, timer: null };
  let ctr = null;                 // contre-proposition : { trade, cards, get, requestId }
  // Offres publiques (#93, retour du propriétaire du 19/12) : liste + filtres, publication, acceptation avec confirmation
  let offers = null;              // { offers, counts, wantable } (GET /api/souvenirs/trades/offers)
  let ofFilter = 'all';           // all | compatible | missing
  let pub = null;                 // publication en cours : { give, get, requestId, msg } + état du parcours (_flow)
  let confirmId = null;           // offre dont la confirmation est ouverte
  let sug = null;                 // partenaires suggérés (onglet Privé)
  // Carte choisie (#137, recette du 19/12) : présélectionnée depuis la fiche ou la grille de la Collection, conservée entre
  // les sous-onglets ; sert de « Tu donnes » par défaut (offre publique, proposition privée) — jamais envoyée sans confirmation
  let sel = null;                 // clé eventId/itemId
  let onBack = null;              // retour vers la Collection (fourni par le jeu avec une présélection)
  let infoOpen = false;           // règles et limites, ouvertes à la demande (ℹ️)

  /** Mon double choisi, s'il est encore échangeable (sinon aucune sélection). */
  const selCard = () => (sel && data ? data.myCards.find(c => keyOf(c) === sel && c.tradeable > 0) || null : null);
  function _selBar() {
    const c = (tab === 'offers' && pub) || (tab === 'new' && form) ? null : selCard();   // saisie ouverte : la carte y est déjà (#175)
    if (!c) return null;
    const bar = el('div', 'trd-chosen trd-selbar');
    bar.setAttribute('role', 'status');
    const txt = el('span', 'trd-chosen-txt');
    txt.append(el('span', 'trd-chosen-label', tr('sel_title')), el('span', 'trd-chosen-name', cardName(c)));
    const x = el('button', 'mon-chip trd-sel-clear', tr('sel_clear')); x.type = 'button'; x.setAttribute('aria-label', tr('sel_clear_aria'));
    x.addEventListener('click', () => { sel = null; if (ofFilter === 'sel') ofFilter = 'all'; _draw(); });
    bar.append(_ico(c), txt, x);
    return bar;
  }
  /** Retour vers la carte d'où l'on vient (raccourci de la grille ou de la fiche). */
  function _backBtn() {
    const b = el('button', 'mon-chip trd-back', tr('back')); b.type = 'button'; b.dataset.navBack = ''; b.setAttribute('aria-label', tr('back_aria'));
    b.addEventListener('click', () => { const f = onBack; f(); });
    return b;
  }

  async function _call(method, url, body) {
    try { return await api(method, url, body); } catch (_) { return { ok: false, status: 0, data: null }; }
  }
  const _err = r => (r && r.status === 0 ? tr('e_net') : (r && r.data && r.data.code && TXT.fr[`e_${r.data.code}`] ? tr(`e_${r.data.code}`) : ((r && r.data && r.data.error) || tr('e_generic'))));

  function _tabs() {
    const nav = el('div', 'mon-tabs trd-tabs');
    nav.setAttribute('role', 'tablist');
    const tr0 = data ? data.trades : [];
    const nIn = tr0.filter(t => t.status === 'pending' && !t.mine).length;
    const nOut = tr0.filter(t => t.status === 'pending' && t.mine).length;
    for (const [k, label, n] of [['offers', 't_offers', 0], ['new', 't_new', 0], ['in', 't_in', nIn], ['out', 't_out', nOut], ['hist', 't_hist', 0]]) {
      const b = el('button', 'mon-tab', n ? `${tr(label)} (${n})` : tr(label));
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(tab === k)); b.dataset.trdTab = k;
      b.addEventListener('click', () => { tab = k; flash = null; confirmId = null; _draw(); if (k === 'offers') _loadOffers(); if (k === 'new') _loadSug(); });
      nav.appendChild(b);
    }
    return nav;
  }

  function _eligBox() {
    const e = data.eligibility;
    if (!e || e.ok) return null;
    const box = el('div', 'trd-warn');
    box.appendChild(el('p', 'mon-note', tr('not_eligible')));
    const ul = el('ul', 'trd-reasons');
    for (const r of e.reasons || []) {
      ul.appendChild(el('li', null, r === 'account_too_new' ? tr('r_account_too_new', { n: e.minDays }) : r === 'not_enough_blocks'
        ? tr('r_not_enough_blocks', { b: Number(e.blocks || 0).toLocaleString(_lang()), n: Number(e.minBlocks || 0).toLocaleString(_lang()) }) : tr(`r_${r}`)));
    }
    box.appendChild(ul);
    return box;
  }

  function _myDoubles() {
    const box = el('section', 'trd-section');
    box.appendChild(el('h4', 'trd-h', tr('my_doubles')));
    if (!data.myCards.length) { box.appendChild(el('p', 'mon-note muted', tr('no_doubles'))); return box; }
    const meta = c => [`${tr('qty', { n: c.qty })} · ${tr('tradeable', { n: c.tradeable })}${c.reserved ? ` · ${tr('reserved', { n: c.reserved })}` : ''}`];
    if (!data.eligibility.ok) {   // pas encore éligible : liste simple
      const ul = el('div', 'trd-grid');
      for (const c of data.myCards) ul.appendChild(_card(c, meta(c)));
      box.appendChild(ul);
      return box;
    }
    // Sélection d'abord (#137, 19/12) : toucher un double le choisit (ou le retire) ; état visible (contour + coche)
    box.appendChild(el('p', 'mon-note muted', tr('pick_mine')));
    const free = data.myCards.filter(c => c.tradeable > 0);
    const locked = data.myCards.filter(c => !(c.tradeable > 0));
    box.appendChild(_picker(free, sel, c => { sel = sel === keyOf(c) ? null : keyOf(c); if (form) { form.give = selCard(); form.requestId = null; } _draw(); }, tr('my_doubles'), meta));
    if (locked.length) { const ul = el('div', 'trd-grid'); for (const c of locked) ul.appendChild(_card(c, meta(c))); box.appendChild(ul); }
    return box;
  }

  /** Liste de choix (boutons radio accessibles) parmi des cartes. */
  function _picker(cards, selectedKey, onPick, label, extraOf) {
    const g = el('div', 'trd-grid trd-pick');
    g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', label);
    for (const c of cards) {
      const b = el('button', 'trd-pick-btn'); b.type = 'button';
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(selectedKey === keyOf(c)));
      b.appendChild(_card(c, extraOf ? extraOf(c) : []));
      b.addEventListener('click', () => onPick(c));
      g.appendChild(b);
    }
    return g;
  }

  function _searchBox() {
    const box = el('section', 'trd-section');
    const q = el('input', 'inv-search trd-search'); q.type = 'search'; q.placeholder = tr('search'); q.setAttribute('aria-label', tr('search'));
    q.value = search.q; q.autocomplete = 'off'; q.spellcheck = false; q.maxLength = 24;
    const res = el('div', 'trd-results');
    res.setAttribute('aria-live', 'polite');
    const drawRes = () => {
      res.textContent = '';
      if (search.q.trim().length < 2) { res.appendChild(el('p', 'mon-note muted', tr('search_hint'))); return; }
      if (!search.results.length) { res.appendChild(el('p', 'mon-note muted', tr('no_player'))); return; }
      for (const p of search.results) {
        const row = el('div', 'trd-player');
        row.appendChild(el('span', 'trd-pname', p.username));
        // Raison concise (#93, 19/12) : bouton désactivé ET lisible comme tel, sans détail privé des conditions
        const why = !p.canTrade ? tr('why_not_eligible') : (!p.tradeable ? tr('why_no_doubles') : null);
        row.appendChild(el('span', `trd-meta${why ? ' trd-why' : ''}`, why || tr('player_doubles', { n: p.tradeable })));
        const b = el('button', 'mon-chip', tr('pick_player')); b.type = 'button';
        b.disabled = !!why;
        if (why) { b.setAttribute('aria-disabled', 'true'); b.title = why; }
        b.addEventListener('click', () => _openPlayer(p.username));
        row.appendChild(b);
        res.appendChild(row);
      }
    };
    q.addEventListener('input', () => {
      search.q = q.value;
      clearTimeout(search.timer);
      search.timer = setTimeout(async () => {
        const s = ++search.seq;
        const needle = search.q.trim();
        if (needle.length < 2) { search.results = []; drawRes(); return; }
        const r = await _call('GET', `/api/souvenirs/trades/players?q=${encodeURIComponent(needle)}`);
        if (s !== search.seq) return;
        search.results = r.ok && r.data ? r.data.players : [];
        drawRes();
      }, 300);
    });
    box.append(_sugBox(), el('p', 'mon-note muted', tr('or_search')), q, res);
    drawRes();
    return box;
  }

  /** Partenaires suggérés sans saisie (serveur : éligibles, avec au moins une carte nouvelle pour moi). */
  function _sugBox() {
    const box = el('div', 'trd-sug');
    box.appendChild(el('h4', 'trd-h', tr('sug_title')));
    if (!sug) { box.appendChild(el('p', 'mon-note muted', tr('loading'))); return box; }
    if (!sug.length) { box.appendChild(el('p', 'mon-note muted', tr('sug_none'))); return box; }
    for (const p of sug) {
      const row = el('div', 'trd-player');
      row.appendChild(el('span', 'trd-pname', p.username));
      row.appendChild(el('span', 'trd-meta', tr('sug_line', { a: p.newForMe, b: p.newForThem })));
      const b = el('button', 'mon-chip', tr('pick_player')); b.type = 'button';
      b.addEventListener('click', () => _openPlayer(p.username));
      row.appendChild(b);
      box.appendChild(row);
    }
    return box;
  }
  async function _loadSug() {
    if (!data || !data.eligibility.ok) return;
    const r = await _call('GET', '/api/souvenirs/trades/suggestions');
    sug = r.ok && r.data ? r.data.players : [];
    if (tab === 'new' && !form) _draw();
  }

  // ── Offres publiques ──────────────────────────────────────────────────────
  async function _loadOffers() {
    const r = await _call('GET', '/api/souvenirs/trades/offers');
    offers = r.ok && r.data ? r.data : { offers: [], counts: { all: 0, compatible: 0, missing: 0 }, wantable: [] };
    if (tab === 'offers') _draw();
  }

  function _offersPane() {
    const box = el('section', 'trd-section');
    if (!offers) { box.appendChild(el('p', 'mon-note', tr('loading'))); return box; }
    const canPublish = data.eligibility.ok && data.myCards.some(c => c.tradeable > 0);
    if (pub) { box.appendChild(_pubBox()); return box; }
    if (canPublish) {
      const b = el('button', 'btn btn-primary trd-publish', tr('offers_publish')); b.type = 'button';
      b.addEventListener('click', () => { pub = { give: selCard(), get: null, requestId: null, msg: null }; flash = null; _draw(); _toFlow(); });
      box.appendChild(b);
    }
    const C = offers.counts || {};
    const chips = el('div', 'mon-chips trd-filters');
    chips.setAttribute('role', 'group');
    const sc = selCard();
    if (!sc && ofFilter === 'sel') ofFilter = 'all';
    const forSel = o => !!sc && keyOf(o.want) === keyOf(sc);   // offres qui demandent MA carte choisie
    const filters = [['all', 'f_all', C.all], ['compatible', 'f_compatible', C.compatible], ['missing', 'f_missing', C.missing]];
    if (sc) filters.unshift(['sel', 'f_sel', offers.offers.filter(forSel).length]);
    for (const [k, key, n] of filters) {
      const c = el('button', 'mon-chip', tr(key, { n: n || 0 })); c.type = 'button';
      c.setAttribute('aria-pressed', String(ofFilter === k)); c.dataset.trdFilter = k;
      c.addEventListener('click', () => { ofFilter = k; confirmId = null; _draw(); });
      chips.appendChild(c);
    }
    box.appendChild(chips);
    const rows = offers.offers.filter(o => ofFilter === 'all' || (ofFilter === 'sel' ? forSel(o) : ofFilter === 'compatible' ? o.compatible : o.newForMe));
    if (!rows.length) { box.appendChild(el('p', 'mon-note muted', tr(ofFilter === 'sel' ? 'sel_none' : 'offers_none'))); return box; }
    const ul = el('ul', 'trd-list');
    for (const o of rows) ul.appendChild(_offerRow(o));
    box.appendChild(ul);
    return box;
  }

  /** Une offre d'un autre joueur, vue par moi : je reçois `offer`, je donne `want`. */
  function _offerRow(o) {
    const li = el('li', 'trd-trade trd-offer');
    li.dataset.offerId = String(o.id);
    const head = el('p', 'mon-note trd-offer-head');
    head.appendChild(el('span', 'trd-pname', tr('offer_by', { p: o.from })));
    if (o.newForMe) head.appendChild(el('span', 'trd-badge', tr('badge_new')));
    if (o.compatible) head.appendChild(el('span', 'trd-badge ok', tr('badge_ok')));
    li.appendChild(head);
    const pair = el('div', 'trd-pair');
    pair.append(_card(o.offer, [tr('you_get')]), el('span', 'trd-arrow', '⇄'), _card(o.want, [tr('you_give')]));
    li.appendChild(pair);
    const why = !data.eligibility.ok ? tr('e_not_eligible') : (!o.compatible ? tr('need_double', { r: fullName(o.want) }) : null);
    if (confirmId === o.id && !why) {
      const box = el('div', 'mon-form trd-confirm');
      if (typeof DigCard !== 'undefined' && DigCard.isEnabled()) box.appendChild(_preview(o.want, o.offer));
      box.appendChild(el('p', 'mon-note trd-summary', tr('confirm_take', { p: o.from, r: cardName(o.want), g: cardName(o.offer) })));
      const ok = el('button', 'btn btn-primary', busy ? tr('sending') : tr('confirm_yes')); ok.type = 'button'; ok.disabled = busy;
      ok.addEventListener('click', () => _take(o));
      const no = el('button', 'btn mon-cancel', tr('cancel_form')); no.type = 'button'; no.dataset.navBack = '';
      no.addEventListener('click', () => { confirmId = null; _draw(); });
      const btns = el('div', 'mon-actions'); btns.append(ok, no);
      box.appendChild(btns);
      li.appendChild(box);
    } else {
      const btns = el('div', 'mon-actions');
      const b = el('button', 'btn btn-primary', tr('take')); b.type = 'button'; b.disabled = busy || !!why;
      b.addEventListener('click', () => { confirmId = o.id; flash = null; _draw(); });
      btns.appendChild(b);
      if (why) btns.appendChild(el('span', 'trd-meta trd-why', why));
      li.appendChild(btns);
    }
    return li;
  }

  async function _take(o) {
    if (busy) return;
    busy = true; _draw();
    const r = await _call('POST', `/api/souvenirs/trades/offers/${o.id}/accept`, { version: o.version });
    busy = false; confirmId = null;
    if (r.ok) { flash = tr('done_accept', { g: cardName(o.offer) }); if (onChange) { try { onChange(); } catch (_) {} } }
    else flash = _err(r);
    await load();
    await _loadOffers();
  }

  // ── Parcours compact commun aux offres publiques, propositions privées et contre-propositions (#175) ──────────────
  // État `f` : { give, get, edit: null|'give'|'get', showOwned, q, month }. Une seule liste ouverte à la fois : une carte choisie
  // se replie en une ligne « Modifier » ; les deux choisies → aperçu « Tu donnes ⇄ Tu reçois » et confirmation, sans défiler.

  /** Remet le haut de la saisie à l'écran et y place le focus (la liste où l'on vient de toucher a disparu). */
  function _toFlow() {
    const h = host && host.querySelector('.trd-flow-title');
    if (!h) return;
    try {
      h.focus({ preventScroll: true });
      const top = document.getElementById('collection-tabs')?.getBoundingClientRect().bottom || 60;   // onglets fixes au-dessus
      const y = h.getBoundingClientRect().top, end = h.closest('.trd-flow').getBoundingClientRect().bottom;
      if (y < top || end > window.innerHeight - 70) h.scrollIntoView({ block: 'start' });
    } catch (_) {}
  }

  /** Carte choisie, repliée sur une ligne, avec « Modifier » (ou « Garder ce choix » pendant la modification). */
  function _chosenRow(f, side) {
    const c = f[side];
    const row = el('div', 'trd-chosen');
    row.dataset.trdSide = side;
    const txt = el('span', 'trd-chosen-txt');
    txt.append(el('span', 'trd-chosen-label', tr(side === 'give' ? 'you_give' : 'you_get')), el('span', 'trd-chosen-name', fullName(c)));
    row.append(_ico(c), txt);
    if (!(side === 'give' && f.lockGive)) row.appendChild(_editBtn(f, side));
    return row;
  }
  function _editBtn(f, side) {
    const open = f.edit === side;
    const b = el('button', 'mon-chip trd-edit', tr(open ? 'keep' : 'edit')); b.type = 'button'; b.dataset.trdEdit = side;
    if (!open) b.setAttribute('aria-label', tr('edit_aria', { c: `${tr(side === 'give' ? 'you_give' : 'you_get')}, ${fullName(f[side])}` }));
    b.disabled = busy;
    b.addEventListener('click', () => { f.edit = open ? null : side; _draw(); _toFlow(); });
    return b;
  }

  /**
   * Cartes que je peux recevoir : les manquantes d'abord et seules par défaut ; UNE bascule en tête affiche ou masque
   * celles que j'ai déjà (la carte choisie n'est jamais retirée). Mois et recherche seulement quand la liste est longue.
   */
  function _getPicker(f, cards, o) {
    const box = el('div', 'trd-section trd-get');
    const missing = cards.filter(c => !c.iHave), owned = cards.filter(c => c.iHave);
    const tools = el('div', 'trd-tools');
    if (owned.length) {
      const t = el('button', 'mon-chip trd-owned-toggle', tr(f.showOwned ? 'own_hide' : 'own_show', { n: owned.length })); t.type = 'button';
      t.setAttribute('aria-expanded', String(!!f.showOwned));
      t.addEventListener('click', () => { f.showOwned = !f.showOwned; _draw(); host?.querySelector('.trd-owned-toggle')?.focus(); });
      tools.appendChild(t);
    }
    const shown = f.showOwned ? cards : missing;
    const long = shown.length > 8;
    const months = [...new Set(shown.map(c => c.month).filter(Boolean))].sort().reverse();
    if (!long || !months.includes(f.month)) f.month = null;
    if (long && months.length > 1) {
      const m = el('select', 'trd-month'); m.setAttribute('aria-label', tr('m_all'));
      for (const [v, l] of [['', tr('m_all')], ...months.map(x => [x, monthTxt(x)])]) { const op = el('option', null, l); op.value = v; m.appendChild(op); }
      m.value = f.month || '';
      m.addEventListener('change', () => { f.month = m.value || null; fill(); });
      tools.appendChild(m);
    }
    if (long) {
      const q = el('input', 'inv-search trd-find'); q.type = 'search'; q.placeholder = tr('find'); q.setAttribute('aria-label', tr('find'));
      q.value = f.q || ''; q.autocomplete = 'off'; q.spellcheck = false; q.maxLength = 30;
      q.addEventListener('input', () => { f.q = q.value; fill(); });
      tools.appendChild(q);
    } else f.q = '';
    if (tools.childNodes.length) box.appendChild(tools);
    if (!missing.length) box.appendChild(el('p', 'mon-note', o.noMissing));
    else if (o.noneAvailable && !missing.some(c => c.available)) box.appendChild(el('p', 'mon-note muted', o.noneAvailable));
    const someAvailable = missing.some(c => c.available);   // aucune : dit une fois en tête, pas sur chaque carte
    const res = el('div', 'trd-section');
    const norm = v => String(v ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const match = c => {
      if (f.month && c.month !== f.month) return false;
      const words = norm(f.q).split(/\s+/).filter(Boolean);
      const hay = norm(`${cardName(c)} ${_rarLabel(c.rarity)} ${c.month ? monthTxt(c.month) : ''}`);
      return words.every(w => (/^\d+$/.test(w) && c.no ? String(c.no) === w : hay.includes(w)));
    };
    const pick = c => { f.get = c; f.edit = null; f.requestId = null; f.msg = null; _draw(); _toFlow(); };
    const fill = () => {
      res.textContent = '';
      let n = 0;
      for (const [key, list] of [['g_missing', missing], ['g_owned', f.showOwned ? owned : []]]) {
        const rows = list.filter(match);
        if (!rows.length) continue;
        n += rows.length;
        res.appendChild(el('h5', 'trd-h', tr(key, { n: rows.length })));
        res.appendChild(_picker(rows, f.get && keyOf(f.get), pick, tr(key, { n: rows.length }),
          c => [c.iHave ? tr('you_have', { n: c.iHave }) : (typeof c.available === 'boolean' ? (someAvailable ? tr(c.available ? 'av_yes' : 'av_no') : '') : `✨ ${tr('new_for_you')}`)]));
      }
      if (!n && shown.length) res.appendChild(el('p', 'mon-note muted', tr('find_none')));
    };
    fill();
    box.appendChild(res);
    return box;
  }

  /**
   * `o` : { title, cls, cards (recevables), noMissing, noneAvailable, chooseGet, sendLabel, summary(), onSend, onCancel }.
   * Rien ne part sans le bouton de confirmation, affiché seulement quand les deux cartes sont choisies.
   */
  function _flow(f, o) {
    const box = el('div', `mon-form trd-flow ${o.cls || ''}`);
    const head = el('div', 'trd-flow-head');
    const h = el('h4', 'trd-h trd-flow-title', o.title); h.tabIndex = -1;
    head.appendChild(h);
    const no = el('button', 'btn mon-cancel', tr('cancel_form')); no.type = 'button'; no.dataset.navBack = '';
    no.disabled = busy;
    no.addEventListener('click', o.onCancel);
    head.appendChild(no);
    box.appendChild(head);
    const step = f.edit || (!f.give ? 'give' : (!f.get ? 'get' : null));
    if (step) {
      for (const side of ['give', 'get']) if (f[side]) box.appendChild(_chosenRow(f, side));
      box.appendChild(el('p', 'mon-note trd-step', step === 'give' ? tr('choose_give') : o.chooseGet));
      if (step === 'give') {
        const mine = data.myCards.filter(c => c.tradeable > 0 && (!f.get || keyOf(c) !== keyOf(f.get)));
        if (!mine.length) box.appendChild(el('p', 'mon-note muted', tr('no_doubles')));
        else box.appendChild(_picker(mine, f.give && keyOf(f.give), c => { f.give = c; sel = keyOf(c); f.edit = null; f.requestId = null; f.msg = null; _draw(); _toFlow(); },
          tr('choose_give'), c => [tr('tradeable', { n: c.tradeable })]));
      } else box.appendChild(_getPicker(f, o.cards.filter(c => !f.give || keyOf(c) !== keyOf(f.give)), o));
    } else {
      if (typeof DigCard !== 'undefined' && DigCard.isEnabled()) box.appendChild(_preview(f.give, f.get, { give: f.lockGive ? null : _editBtn(f, 'give'), get: _editBtn(f, 'get') }));
      else for (const side of ['give', 'get']) box.appendChild(_chosenRow(f, side));
      if (o.summary) box.appendChild(el('p', 'mon-note trd-summary', o.summary()));
      if (f.get.available === false) box.appendChild(el('p', 'mon-note trd-why', tr('want_wait')));
      const ok = el('button', 'btn btn-primary trd-send', busy ? tr('sending') : o.sendLabel); ok.type = 'button'; ok.disabled = busy;
      ok.addEventListener('click', o.onSend);
      box.appendChild(ok);
    }
    if (f.msg) { const m = el('p', 'mon-msg', f.msg); m.setAttribute('role', 'alert'); box.appendChild(m); }
    return box;
  }

  function _pubBox() {
    return _flow(pub, { title: tr('pub_title'), cls: 'trd-pub', cards: offers.wantable || [], noMissing: tr('all_owned'),
      noneAvailable: tr('none_avail', { h: data.limits.ttlHours }), chooseGet: tr('pub_choose_want'), sendLabel: tr('pub_send'),
      summary: () => tr('pub_summary', { h: data.limits.ttlHours }),
      onSend: _publish, onCancel: () => { pub = null; _draw(); } });
  }

  async function _publish() {
    if (!pub || busy || !pub.give || !pub.get) return;
    pub.requestId = pub.requestId || _reqId();
    busy = true; _draw();
    const r = await _call('POST', '/api/souvenirs/trades/offers', { offer: { eventId: pub.give.eventId, itemId: pub.give.itemId },
      want: { eventId: pub.get.eventId, itemId: pub.get.itemId }, requestId: pub.requestId });
    busy = false;
    if (r.ok) { pub = null; flash = tr('pub_done'); tab = 'out'; await load(); return; }
    if (r.status !== 0) pub.requestId = null;
    pub.msg = _err(r); _draw();
  }

  async function _openPlayer(username) {
    const r = await _call('GET', `/api/souvenirs/trades/players/${encodeURIComponent(username)}`);
    if (!r.ok) { flash = _err(r); _draw(); return; }
    form = { player: r.data.username, canTrade: r.data.canTrade, cards: r.data.cards, give: selCard(), get: null, requestId: null, msg: null };
    _draw(); _toFlow();
  }

  function _formBox() {
    return _flow(form, { title: tr('with_p', { p: form.player }), cards: form.cards,
      noMissing: tr(form.cards.length ? 'peer_none_new' : 'no_their', { p: form.player }), chooseGet: tr('choose_get'), sendLabel: tr('send'),
      summary: () => tr('summary', { p: form.player, h: data.limits.ttlHours }),
      onSend: _send, onCancel: () => { form = null; _draw(); } });
  }

  async function _send() {
    if (!form || busy || !form.give || !form.get) return;
    form.requestId = form.requestId || _reqId();
    busy = true; _draw();
    const r = await _call('POST', '/api/souvenirs/trades', { to: form.player, offer: { eventId: form.give.eventId, itemId: form.give.itemId },
      want: { eventId: form.get.eventId, itemId: form.get.itemId }, requestId: form.requestId });
    busy = false;
    if (r.ok) { const p = form.player; form = null; flash = tr('sent', { p }); tab = 'out'; await load(); return; }
    if (r.status !== 0) form.requestId = null;   // refus du serveur : une nouvelle tentative est une nouvelle demande
    form.msg = _err(r); _draw();
  }

  async function _act(t, action) {
    if (busy) return;
    busy = true; _draw();
    const r = await _call('POST', `/api/souvenirs/trades/${t.id}/${action}`, { version: t.version });
    busy = false;
    if (r.ok) {
      flash = action === 'accept' ? tr('done_accept', { g: cardName(t.offer) }) : tr(action === 'decline' ? 'done_decline' : 'done_cancel');
      if (action === 'accept' && onChange) { try { onChange(); } catch (_) {} }
    } else flash = _err(r);
    await load();
  }

  async function _openCounter(t) {
    const r = await _call('GET', `/api/souvenirs/trades/players/${encodeURIComponent(t.from)}`);
    if (!r.ok) { flash = _err(r); _draw(); return; }
    ctr = { trade: t, cards: r.data.cards, give: t.want, lockGive: true, get: null, requestId: null, msg: null };
    _draw(); _toFlow();
  }

  function _counterBox() {
    const t = ctr.trade;
    const none = ctr.cards.some(c => keyOf(c) !== keyOf(t.want)) ? 'peer_none_new' : 'no_their';
    return _flow(ctr, { title: tr('counter'), cls: 'trd-counter', cards: ctr.cards, noMissing: tr(none, { p: t.from }), chooseGet: tr('choose_get'),
      sendLabel: tr('counter_send'), summary: () => tr('counter_title', { g: cardName(t.want), p: t.from, r: cardName(ctr.get) }),
      onSend: _sendCounter, onCancel: () => { ctr = null; _draw(); } });
  }

  async function _sendCounter() {
    if (!ctr || !ctr.get || busy) return;
    const t = ctr.trade;
    ctr.requestId = ctr.requestId || _reqId();
    busy = true; _draw();
    const r = await _call('POST', `/api/souvenirs/trades/${t.id}/counter`, { version: t.version, want: { eventId: ctr.get.eventId, itemId: ctr.get.itemId }, requestId: ctr.requestId });
    busy = false;
    if (r.ok) { ctr = null; flash = tr('done_counter'); tab = 'out'; await load(); return; }
    if (r.status !== 0) ctr.requestId = null;
    ctr.msg = _err(r); _draw();
  }

  function _tradeRow(t) {
    const li = el('li', `trd-trade st-${t.status}`);
    const pair = el('div', 'trd-pair');
    pair.append(_card(t.offer), el('span', 'trd-arrow', '⇄'), _card(t.want));
    const line = t.mine ? (t.public && !t.to ? tr('public_line', { g: cardName(t.offer), r: fullName(t.want) }) : tr('to_line', { g: cardName(t.offer), p: t.to, r: cardName(t.want) }))
      : tr('from_line', { p: t.from, g: cardName(t.offer), r: cardName(t.want) });
    li.appendChild(el('p', 'mon-note', line));
    li.appendChild(pair);
    if (t.status === 'pending') {
      li.appendChild(el('p', 'mon-note muted', tr('expires', { d: when(t.expiresAt) })));
      const btns = el('div', 'mon-actions');
      if (!t.mine) {
        const free = data.myCards.find(c => keyOf(c) === keyOf(t.want));
        const can = !!(free && free.tradeable > 0);
        const a = el('button', 'btn btn-primary', tr('accept')); a.type = 'button'; a.disabled = busy || !can;
        a.addEventListener('click', () => _act(t, 'accept'));
        const d = el('button', 'btn mon-cancel', tr('decline')); d.type = 'button'; d.disabled = busy;
        d.addEventListener('click', () => _act(t, 'decline'));
        const c = el('button', 'btn', tr('counter')); c.type = 'button'; c.disabled = busy || !can;
        c.addEventListener('click', () => _openCounter(t));
        btns.append(a, d, c);
        li.appendChild(btns);
        if (!can) li.appendChild(el('p', 'mon-note muted', tr('need_double', { r: cardName(t.want) })));
        if (ctr && ctr.trade.id === t.id) li.appendChild(_counterBox());
      } else {
        const x = el('button', 'btn mon-cancel', tr('cancel')); x.type = 'button'; x.disabled = busy;
        x.addEventListener('click', () => _act(t, 'cancel'));
        btns.appendChild(x);
        li.appendChild(btns);
      }
    } else {
      li.appendChild(el('p', 'mon-note muted', `${tr(`st_${t.status}`)} · ${when(t.updatedAt)}`));
    }
    return li;
  }

  function _list(filter, emptyKey) {
    const rows = data.trades.filter(filter);
    const box = el('section', 'trd-section');
    if (!rows.length) { box.appendChild(el('p', 'mon-note muted', tr(emptyKey))); return box; }
    const ul = el('ul', 'trd-list');
    for (const t of rows) ul.appendChild(_tradeRow(t));
    box.appendChild(ul);
    return box;
  }

  function _draw() {
    if (!host) return;
    host.textContent = '';
    if (!data) { host.appendChild(el('p', 'mon-note', tr('loading'))); return; }
    const wrap = el('div', 'mon-pane trd-pane');
    if (!data.access.public) wrap.appendChild(el('p', 'previews-badge', tr('pilot')));
    // Mobile compact (#93 + #137, 19/12) : aucun paragraphe d'introduction dans le flux ; quotas courts près des onglets,
    // règles et limites complètes derrière ℹ️ ; conditions manquantes toujours visibles ; carte choisie en tête
    const L = data.limits;
    const head = el('div', 'trd-head');
    const q = el('span', 'trd-quota', tr('quota', { d: L.done24h, m: L.dailyMax, p: L.pendingSent, q: L.maxPending }));
    q.setAttribute('aria-label', tr('quota_aria', { d: L.done24h, m: L.dailyMax, p: L.pendingSent, q: L.maxPending }));
    const ib = el('button', 'trd-info-btn', 'ℹ️'); ib.type = 'button';
    ib.setAttribute('aria-label', tr('info_aria')); ib.title = tr('info_aria');
    ib.setAttribute('aria-expanded', String(infoOpen)); ib.setAttribute('aria-controls', 'trd-rules');
    ib.addEventListener('click', () => { infoOpen = !infoOpen; _draw(); document.querySelector('.trd-info-btn')?.focus(); });
    if (onBack) head.appendChild(_backBtn());
    head.append(q, ib);
    wrap.appendChild(head);
    if (infoOpen) {
      const rules = el('div', 'trd-rules'); rules.id = 'trd-rules';
      rules.appendChild(el('p', 'mon-note muted', tr('intro')));
      rules.appendChild(el('p', 'mon-note muted', tr('limits', { d: L.done24h, m: L.dailyMax, p: L.pendingSent, q: L.maxPending })));
      wrap.appendChild(rules);
    }
    const eb = _eligBox(); if (eb) wrap.appendChild(eb);
    const sb = _selBar(); if (sb) wrap.appendChild(sb);
    wrap.appendChild(_tabs());
    if (flash) wrap.appendChild(el('p', 'mon-msg', flash));
    if (tab === 'offers') wrap.appendChild(_offersPane());
    else if (tab === 'new') {
      if (!form) wrap.appendChild(_myDoubles());   // proposition ouverte : le choix du double est dans le formulaire
      if (data.eligibility.ok && data.myCards.some(c => c.tradeable > 0)) wrap.appendChild(form ? _formBox() : _searchBox());
    } else if (tab === 'in') wrap.appendChild(_list(t => t.status === 'pending' && !t.mine, 'none_in'));
    else if (tab === 'out') wrap.appendChild(_list(t => t.status === 'pending' && t.mine, 'none_out'));
    else wrap.appendChild(_list(t => t.status !== 'pending', 'none_hist'));
    host.appendChild(wrap);
  }

  const ICONS = { received: '🔄', countered: '🔁', accepted: '✅', declined: '❌', cancelled: '↩️', expired: '⌛', closed: '↩️', failed: '⚠️', rolled_back: '↩️' };
  /** Icône d'une notification (toast + historique #26). */
  const noticeIcon = kind => ICONS[kind] || '🔄';
  /** Texte d'une notification (toast + historique #26). */
  function noticeText(n) {
    const t = n.trade || {};
    const other = t.mine ? t.to : t.from;
    return tr(`n_${n.kind}`, { p: other || '?', r: cardName(t.want), g: cardName(t.offer) });
  }

  async function load() {
    if (!api) return null;
    const r = await _call('GET', '/api/souvenirs/trades');
    if (!r.ok) { data = null; if (host) { host.textContent = ''; host.appendChild(el('p', 'mon-note', r.data && r.data.code ? _err(r) : tr('load_err'))); } return null; }
    data = r.data;
    // Onglet ouvert : les notifications sont lues (le détail est sous les yeux du joueur)
    if (host && data.notices && data.notices.length) {
      const last = data.notices[data.notices.length - 1].id;
      _call('POST', '/api/souvenirs/trades/notices/seen', { upToId: last });
      if (data.notices.some(n => n.kind === 'accepted' || n.kind === 'rolled_back') && onChange) { try { onChange(); } catch (_) {} }
    }
    // Première ouverture : une proposition reçue attend → onglet « Reçues »
    if (firstLoad && host && tab === 'offers' && !pub && !sel && data.trades.some(t => t.status === 'pending' && !t.mine)) tab = 'in';
    if (firstLoad && sel && !selCard()) sel = null;   // double plus libre (réservé, échangé) : aucune sélection fantôme
    if (firstLoad && selCard()) ofFilter = 'sel';
    firstLoad = false;
    _draw();
    return data;
  }

  /** Dessine l'onglet Échanges dans `holder`. */
  function render(holder, apiFn, opts = {}) {
    api = apiFn || api; host = holder; data = null; flash = null; form = null; ctr = null; busy = false; firstLoad = true; tab = 'offers';
    offers = null; pub = null; confirmId = null; sug = null; ofFilter = 'all'; infoOpen = false;
    const pre = opts && opts.preselect;
    sel = pre && pre.eventId && pre.itemId ? `${pre.eventId}/${pre.itemId}` : null;
    onBack = opts && typeof opts.onBack === 'function' ? opts.onBack : null;
    _draw();
    return load().then(d => { if (d) { _loadOffers(); _loadSug(); } return d; });
  }
  /** Le serveur ouvre-t-il les échanges à ce compte ? { allowed, public, unread } ; invité ou erreur : fermé. */
  async function access(apiFn) {
    const a = apiFn || api;
    if (a) api = a;
    if (!a) return { allowed: false, public: false, unread: 0 };
    try { const r = await a('GET', '/api/souvenirs/trades/access'); if (r.ok && r.data) return r.data; } catch (_) {}
    return { allowed: false, public: false, unread: 0 };
  }
  /**
   * Notifications non lues (hors onglet) : renvoyées pour un toast + l'historique, puis confirmées vues.
   * `show(text, notice)` est fourni par le jeu.
   */
  async function deliverNotices(apiFn, show) {
    const a = apiFn || api;
    if (!a) return 0;
    let r = { ok: false };
    try { r = await a('GET', '/api/souvenirs/trades'); } catch (_) {}
    if (!r.ok || !r.data || !r.data.notices || !r.data.notices.length) return 0;
    for (const n of r.data.notices) { try { show(noticeText(n), n); } catch (_) {} }
    try { await a('POST', '/api/souvenirs/trades/notices/seen', { upToId: r.data.notices[r.data.notices.length - 1].id }); } catch (_) {}
    if (r.data.notices.some(n => n.kind === 'accepted' || n.kind === 'rolled_back') && onChange) { try { onChange(); } catch (_) {} }
    return r.data.notices.length;
  }
  function detach() { if (host) host.textContent = ''; host = null; form = null; ctr = null; pub = null; confirmId = null; sel = null; onBack = null; clearTimeout(search.timer); }
  function setOnChange(fn) { onChange = typeof fn === 'function' ? fn : null; }
  const isOpen = () => !!(host && host.isConnected);

  try { I18n.onLangChange(() => { if (host && host.isConnected) _draw(); }); } catch (_) {}

  return { render, load, access, deliverNotices, detach, setOnChange, isOpen, noticeText, noticeIcon, tr, _txt: TXT };
})();
if (typeof module !== 'undefined') module.exports = DigTrades;
