/**
 * friends.js — Amis, visites de villages et coups de main (#247). Une seule fenêtre : liste → village d'un ami (lecture seule) → « Aider ».
 * Tout vient du serveur : amitiés, droits, gain annoncé, quotas, heures. Le client ne calcule que l'affichage du temps restant. Un clic « Aider » porte une
 * clé de requête, rejouée à l'identique après une coupure : jamais deux aides pour un appui. Fenêtre et boutons : wild-cave.css, forge-yield.css ; le reste : friends.css.
 */
const DigFriends = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const API = '/api/friends', IMG = '/assets/social/v1/amis.webp';
  const TXT = {
    fr: { title: 'Amis', back: 'Retour', back_home: '← Mon village', loading: 'Chargement…', net: 'Pas de réseau : réessaie.', retry: 'Réessayer', close: 'Fermer', state: '{n} amis', state1: '1 ami', state0: 'Visiter des villages et s\'entraider', state_ask: 'Demandes reçues : {n}', state_help: 'Coups de main reçus : {n}',
      empty: 'Invite un ami : visitez vos villages et accélérez vos chantiers.', friends_n: 'Mes amis ({a} / {b})', visit: 'Visiter', visit_of: 'Visiter le village de {name}', helpable: 'Tu peux aider', works: 'Chantier en cours', calm: 'Aucun chantier', c_visits_off: 'Visites en pause', c_visit_closed: 'Village fermé aux visites', c_no_village: 'Pas encore de village',
      more: 'Options pour {name}', remove: 'Retirer', block: 'Bloquer', report: 'Signaler', ask_remove: 'Retirer {name} de tes amis ? Vous ne pourrez plus vous visiter.', ask_block: 'Bloquer {name} ? L\'amitié s\'arrête et ce joueur ne pourra plus t\'inviter. Il n\'est pas prévenu.', yes: 'Confirmer', no: 'Annuler', why_report: 'Que s\'est-il passé avec {name} ?', send: 'Envoyer',
      invite: 'Inviter un joueur', ph: 'Pseudo du joueur', go_invite: 'Inviter', sug: 'Joueurs trouvés', sug_wait: 'Recherche…', sug_none: 'Aucun pseudo ne commence par « {q} ».', s_friend: 'déjà ami', s_asked: 'déjà invité', s_asks: 't\'a invité', empty_name: 'Écris un pseudo.',
      incoming: 'Demandes reçues', accept: 'Accepter', decline: 'Refuser', outgoing: 'Demandes envoyées ({n})', cancel: 'Annuler', blocked: 'Joueurs bloqués ({n})', unblock: 'Débloquer', log: 'Coups de main', log_none: 'Aucun coup de main pour l\'instant.', in: '{name} t\'a aidé', out: 'Tu as aidé {name}', gone: 'un ancien joueur',
      open_visits: 'Mes amis peuvent visiter mon village', quota: 'Aujourd\'hui : {a} / {b} donnés · {c} / {d} reçus', help: 'Règles', h1: 'Un coup de main est gratuit : il enlève {pct} % de la durée de départ du chantier, {cap} min au plus.', h2: 'Au plus {site} par chantier, {rec} reçus et {giv} donnés par jour, et un seul par jour entre deux amis.', h3: 'Il aide les constructions, les améliorations de bâtiments et les extensions de terrain. Tu ne gagnes rien en aidant, sauf un merci.', h4: 'Tes amis voient ta carte et tes bâtiments, jamais tes pièces, tes stocks ni tes messages. Remise à zéro dans {t}.',
      ok_asked: 'Demande envoyée à {name}.', ok_friends: 'Toi et {name}, vous êtes amis !', ok_decline: 'Demande refusée.', ok_cancel: 'Demande annulée.', ok_remove: '{name} n\'est plus dans tes amis.', ok_block: '{name} est bloqué.', ok_unblock: '{name} est débloqué.', ok_report: 'Merci, ton signalement est envoyé.', ok_on: 'Ton village est ouvert à tes amis.', ok_off: 'Ton village est fermé aux visites.', thanks: 'Merci à tes amis ! {t} gagnées sur tes chantiers.',
      v_title: 'Village de {name}', v_map: 'Carte du village de {name}', v_tap: 'Touche un bâtiment pour voir son nom.', lvl: 'niveau {n}', in_works: 'en travaux', sites: 'Chantiers à aider', no_sites: 'Aucun chantier en ce moment. Reviens plus tard !', k_build: 'Construction : {x}', k_upgrade: '{x} → niveau {n}', k_parcel: 'Agrandissement du terrain', left: 'Encore {t}', gain: 'Aider : −{t}', helped_n: '{a} / {b} coups de main', left_today: 'Coups de main restants aujourd\'hui : {n}', done: 'Merci ! {t} gagnées', before_after: '{a} → {b}', finished: 'Chantier terminé grâce à toi !', helping: 'Coup de main…', got: 'Coups de main reçus : −{t}',
      n_request: 'Demandes d\'ami : {n}', n_help: 'Coups de main reçus : {n}', n_see: 'Voir mes amis',
      e_suspended: 'Ton compte est suspendu pour le moment.', e_unknown_user: 'Aucun joueur avec ce pseudo.', e_self: 'C\'est toi !', e_friends_full: 'La limite d\'amis est atteinte.', e_you_blocked: 'Débloque d\'abord ce joueur.', e_already_friends: 'Vous êtes déjà amis.', e_already_asked: 'Demande déjà envoyée.', e_unavailable: 'Impossible d\'inviter ce joueur pour le moment.', e_ask_day: 'Tu as envoyé toutes tes demandes du jour.', e_ask_pending: 'Trop de demandes en attente : annules-en une.', e_request_gone: 'Cette demande n\'est plus en attente.', e_not_friends: 'Vous n\'êtes plus amis.', e_bad_reason: 'Explique en quelques mots.', e_already_reported: 'Tu as déjà signalé ce joueur aujourd\'hui.', e_reports_off: 'Les signalements sont fermés pour le moment.',
      e_visits_off: 'Les visites sont en pause.', e_visit_closed: 'Ce village est fermé aux visites.', e_no_village: 'Ce joueur n\'a pas encore de village.', e_helps_off: 'Les coups de main sont en pause.', e_beginner: 'Casse encore quelques blocs à la main avant d\'aider.', e_site_done: 'Ce chantier vient de se terminer.', e_pair_today: 'Déjà un coup de main entre vous aujourd\'hui.', e_given_max: 'Tu as donné tous tes coups de main du jour.', e_received_max: 'Ton ami a reçu tous ses coups de main du jour.', e_site_max: 'Ce chantier a reçu tous ses coups de main.' },
    en: { title: 'Friends', back: 'Back', back_home: '← My village', loading: 'Loading…', net: 'No connection: try again.', retry: 'Try again', close: 'Close', state: '{n} friends', state1: '1 friend', state0: 'Visit villages and help each other', state_ask: 'Requests received: {n}', state_help: 'Helping hands received: {n}',
      empty: 'Invite a friend: visit each other\'s villages and speed up your works.', friends_n: 'My friends ({a} / {b})', visit: 'Visit', visit_of: 'Visit {name}\'s village', helpable: 'You can help', works: 'Works in progress', calm: 'No works', c_visits_off: 'Visits paused', c_visit_closed: 'Village closed to visitors', c_no_village: 'No village yet',
      more: 'Options for {name}', remove: 'Remove', block: 'Block', report: 'Report', ask_remove: 'Remove {name} from your friends? You will no longer be able to visit each other.', ask_block: 'Block {name}? The friendship ends and this player can no longer invite you. They are not told.', yes: 'Confirm', no: 'Cancel', why_report: 'What happened with {name}?', send: 'Send',
      invite: 'Invite a player', ph: 'Player name', go_invite: 'Invite', sug: 'Players found', sug_wait: 'Searching…', sug_none: 'No name starts with "{q}".', s_friend: 'already a friend', s_asked: 'already invited', s_asks: 'invited you', empty_name: 'Type a player name.',
      incoming: 'Requests received', accept: 'Accept', decline: 'Decline', outgoing: 'Requests sent ({n})', cancel: 'Cancel', blocked: 'Blocked players ({n})', unblock: 'Unblock', log: 'Helping hands', log_none: 'No helping hand yet.', in: '{name} helped you', out: 'You helped {name}', gone: 'a former player',
      open_visits: 'My friends can visit my village', quota: 'Today: {a} / {b} given · {c} / {d} received', help: 'Rules', h1: 'A helping hand is free: it takes {pct}% of the starting duration off the works, {cap} min at most.', h2: 'At most {site} per works, {rec} received and {giv} given per day, and only one per day between two friends.', h3: 'It helps constructions, building upgrades and land extensions. You earn nothing by helping, except a thank you.', h4: 'Your friends see your map and buildings, never your coins, stock or messages. Resets in {t}.',
      ok_asked: 'Request sent to {name}.', ok_friends: 'You and {name} are now friends!', ok_decline: 'Request declined.', ok_cancel: 'Request cancelled.', ok_remove: '{name} is no longer your friend.', ok_block: '{name} is blocked.', ok_unblock: '{name} is unblocked.', ok_report: 'Thank you, your report has been sent.', ok_on: 'Your village is open to your friends.', ok_off: 'Your village is closed to visitors.', thanks: 'Thanks to your friends! {t} saved on your works.',
      v_title: '{name}\'s village', v_map: 'Map of {name}\'s village', v_tap: 'Tap a building to see its name.', lvl: 'level {n}', in_works: 'works in progress', sites: 'Works to help', no_sites: 'No works right now. Come back later!', k_build: 'Construction: {x}', k_upgrade: '{x} → level {n}', k_parcel: 'Land extension', left: '{t} left', gain: 'Help: −{t}', helped_n: '{a} / {b} helping hands', left_today: 'Helping hands left today: {n}', done: 'Thank you! {t} saved', before_after: '{a} → {b}', finished: 'Works finished thanks to you!', helping: 'Helping…', got: 'Helping hands received: −{t}',
      n_request: 'Friend requests: {n}', n_help: 'Helping hands received: {n}', n_see: 'See my friends',
      e_suspended: 'Your account is suspended for now.', e_unknown_user: 'No player with this name.', e_self: 'That\'s you!', e_friends_full: 'The friend limit is reached.', e_you_blocked: 'Unblock this player first.', e_already_friends: 'You are already friends.', e_already_asked: 'Request already sent.', e_unavailable: 'This player cannot be invited right now.', e_ask_day: 'You have sent all your requests for today.', e_ask_pending: 'Too many pending requests: cancel one.', e_request_gone: 'This request is no longer pending.', e_not_friends: 'You are no longer friends.', e_bad_reason: 'Explain in a few words.', e_already_reported: 'You already reported this player today.', e_reports_off: 'Reports are closed for now.',
      e_visits_off: 'Visits are paused.', e_visit_closed: 'This village is closed to visitors.', e_no_village: 'This player has no village yet.', e_helps_off: 'Helping hands are paused.', e_beginner: 'Break a few more blocks by hand before helping.', e_site_done: 'These works have just finished.', e_pair_today: 'Already a helping hand between you today.', e_given_max: 'You have given all your helping hands for today.', e_received_max: 'Your friend has received all helping hands for today.', e_site_max: 'These works have received all their helping hands.' },
    nl: { title: 'Vrienden', back: 'Terug', back_home: '← Mijn dorp', loading: 'Laden…', net: 'Geen verbinding: probeer opnieuw.', retry: 'Opnieuw proberen', close: 'Sluiten', state: '{n} vrienden', state1: '1 vriend', state0: 'Dorpen bezoeken en elkaar helpen', state_ask: 'Ontvangen verzoeken: {n}', state_help: '{n} keer hulp gekregen',
      empty: 'Nodig een vriend uit: bezoek elkaars dorp en versnel je werken.', friends_n: 'Mijn vrienden ({a} / {b})', visit: 'Bezoeken', visit_of: 'Het dorp van {name} bezoeken', helpable: 'Je kunt helpen', works: 'Werk bezig', calm: 'Geen werken', c_visits_off: 'Bezoeken gepauzeerd', c_visit_closed: 'Dorp gesloten voor bezoek', c_no_village: 'Nog geen dorp',
      more: 'Opties voor {name}', remove: 'Verwijderen', block: 'Blokkeren', report: 'Melden', ask_remove: '{name} uit je vrienden verwijderen? Jullie kunnen elkaar dan niet meer bezoeken.', ask_block: '{name} blokkeren? De vriendschap stopt en deze speler kan je niet meer uitnodigen. De speler krijgt geen bericht.', yes: 'Bevestigen', no: 'Annuleren', why_report: 'Wat is er gebeurd met {name}?', send: 'Verzenden',
      invite: 'Een speler uitnodigen', ph: 'Naam van de speler', go_invite: 'Uitnodigen', sug: 'Gevonden spelers', sug_wait: 'Zoeken…', sug_none: 'Geen naam begint met "{q}".', s_friend: 'al een vriend', s_asked: 'al uitgenodigd', s_asks: 'nodigde je uit', empty_name: 'Typ een spelersnaam.',
      incoming: 'Ontvangen verzoeken', accept: 'Aanvaarden', decline: 'Weigeren', outgoing: 'Verzonden verzoeken ({n})', cancel: 'Annuleren', blocked: 'Geblokkeerde spelers ({n})', unblock: 'Deblokkeren', log: 'Hulp', log_none: 'Nog geen hulp gegeven of gekregen.', in: '{name} hielp je', out: 'Je hielp {name}', gone: 'een vroegere speler',
      open_visits: 'Mijn vrienden mogen mijn dorp bezoeken', quota: 'Vandaag: {a} / {b} gegeven · {c} / {d} gekregen', help: 'Regels', h1: 'Helpen is gratis: het haalt {pct}% van de beginduur van het werk af, hoogstens {cap} min.', h2: 'Hoogstens {site} per werk, {rec} gekregen en {giv} gegeven per dag, en maar één per dag tussen twee vrienden.', h3: 'Het helpt bij bouwen, gebouwen verbeteren en grond uitbreiden. Je verdient niets met helpen, behalve een bedankje.', h4: 'Je vrienden zien je kaart en gebouwen, nooit je munten, voorraad of berichten. Opnieuw over {t}.',
      ok_asked: 'Verzoek verzonden naar {name}.', ok_friends: 'Jij en {name} zijn nu vrienden!', ok_decline: 'Verzoek geweigerd.', ok_cancel: 'Verzoek geannuleerd.', ok_remove: '{name} is geen vriend meer.', ok_block: '{name} is geblokkeerd.', ok_unblock: '{name} is gedeblokkeerd.', ok_report: 'Bedankt, je melding is verzonden.', ok_on: 'Je dorp is open voor je vrienden.', ok_off: 'Je dorp is gesloten voor bezoek.', thanks: 'Bedankt, vrienden! {t} gewonnen op je werken.',
      v_title: 'Dorp van {name}', v_map: 'Kaart van het dorp van {name}', v_tap: 'Tik op een gebouw om de naam te zien.', lvl: 'niveau {n}', in_works: 'in de steigers', sites: 'Werken om te helpen', no_sites: 'Nu geen werken. Kom later terug!', k_build: 'Bouw: {x}', k_upgrade: '{x} → niveau {n}', k_parcel: 'Uitbreiding van de grond', left: 'Nog {t}', gain: 'Helpen: −{t}', helped_n: '{a} / {b} keer geholpen', left_today: 'Je kunt vandaag nog {n} keer helpen.', done: 'Bedankt! {t} gewonnen', before_after: '{a} → {b}', finished: 'Werk klaar dankzij jou!', helping: 'Helpen…', got: 'Hulp gekregen: −{t}',
      n_request: 'Vriendschapsverzoeken: {n}', n_help: '{n} keer hulp gekregen', n_see: 'Mijn vrienden bekijken',
      e_suspended: 'Je account is voorlopig geschorst.', e_unknown_user: 'Geen speler met deze naam.', e_self: 'Dat ben jij!', e_friends_full: 'De vriendenlimiet is bereikt.', e_you_blocked: 'Deblokkeer deze speler eerst.', e_already_friends: 'Jullie zijn al vrienden.', e_already_asked: 'Verzoek al verzonden.', e_unavailable: 'Deze speler kan nu niet worden uitgenodigd.', e_ask_day: 'Je hebt al je verzoeken van vandaag verzonden.', e_ask_pending: 'Te veel open verzoeken: annuleer er een.', e_request_gone: 'Dit verzoek staat niet meer open.', e_not_friends: 'Jullie zijn geen vrienden meer.', e_bad_reason: 'Leg het in een paar woorden uit.', e_already_reported: 'Je hebt deze speler vandaag al gemeld.', e_reports_off: 'Melden kan voorlopig niet.',
      e_visits_off: 'Bezoeken zijn gepauzeerd.', e_visit_closed: 'Dit dorp is gesloten voor bezoek.', e_no_village: 'Deze speler heeft nog geen dorp.', e_helps_off: 'Helpen is gepauzeerd.', e_beginner: 'Breek nog een paar blokken met de hand voor je helpt.', e_site_done: 'Dit werk is net klaar.', e_pair_today: 'Jullie hebben elkaar vandaag al geholpen.', e_given_max: 'Je hebt vandaag al je hulp gegeven.', e_received_max: 'Je vriend heeft vandaag alle hulp gekregen.', e_site_max: 'Dit werk heeft alle hulp gekregen.' },
    es: { title: 'Amigos', back: 'Volver', back_home: '← Mi pueblo', loading: 'Cargando…', net: 'Sin conexión: inténtalo de nuevo.', retry: 'Reintentar', close: 'Cerrar', state: '{n} amigos', state1: '1 amigo', state0: 'Visitar pueblos y ayudarse', state_ask: 'Solicitudes recibidas: {n}', state_help: 'Ayudas recibidas: {n}',
      empty: 'Invita a un amigo: visitad vuestros pueblos y acelerad vuestras obras.', friends_n: 'Mis amigos ({a} / {b})', visit: 'Visitar', visit_of: 'Visitar el pueblo de {name}', helpable: 'Puedes ayudar', works: 'Obra en curso', calm: 'Ninguna obra', c_visits_off: 'Visitas en pausa', c_visit_closed: 'Pueblo cerrado a las visitas', c_no_village: 'Aún sin pueblo',
      more: 'Opciones para {name}', remove: 'Quitar', block: 'Bloquear', report: 'Denunciar', ask_remove: '¿Quitar a {name} de tus amigos? Ya no podréis visitaros.', ask_block: '¿Bloquear a {name}? La amistad termina y no podrá volver a invitarte. No recibe ningún aviso.', yes: 'Confirmar', no: 'Cancelar', why_report: '¿Qué ha pasado con {name}?', send: 'Enviar',
      invite: 'Invitar a un jugador', ph: 'Nombre del jugador', go_invite: 'Invitar', sug: 'Jugadores encontrados', sug_wait: 'Buscando…', sug_none: 'Ningún nombre empieza por «{q}».', s_friend: 'ya es amigo', s_asked: 'ya invitado', s_asks: 'te ha invitado', empty_name: 'Escribe un nombre.',
      incoming: 'Solicitudes recibidas', accept: 'Aceptar', decline: 'Rechazar', outgoing: 'Solicitudes enviadas ({n})', cancel: 'Cancelar', blocked: 'Jugadores bloqueados ({n})', unblock: 'Desbloquear', log: 'Ayudas', log_none: 'Ninguna ayuda por ahora.', in: '{name} te ha ayudado', out: 'Has ayudado a {name}', gone: 'un antiguo jugador',
      open_visits: 'Mis amigos pueden visitar mi pueblo', quota: 'Hoy: {a} / {b} dadas · {c} / {d} recibidas', help: 'Reglas', h1: 'Ayudar es gratis: quita el {pct} % de la duración inicial de la obra, {cap} min como máximo.', h2: 'Como máximo {site} por obra, {rec} recibidas y {giv} dadas al día, y solo una al día entre dos amigos.', h3: 'Ayuda en construcciones, mejoras de edificios y ampliaciones del terreno. No ganas nada por ayudar, salvo un gracias.', h4: 'Tus amigos ven tu mapa y tus edificios, nunca tus monedas, tus reservas ni tus mensajes. Se renueva en {t}.',
      ok_asked: 'Solicitud enviada a {name}.', ok_friends: '¡Tú y {name} ya sois amigos!', ok_decline: 'Solicitud rechazada.', ok_cancel: 'Solicitud cancelada.', ok_remove: '{name} ya no está entre tus amigos.', ok_block: '{name} está bloqueado.', ok_unblock: '{name} está desbloqueado.', ok_report: 'Gracias, tu denuncia se ha enviado.', ok_on: 'Tu pueblo está abierto a tus amigos.', ok_off: 'Tu pueblo está cerrado a las visitas.', thanks: '¡Gracias a tus amigos! {t} ganados en tus obras.',
      v_title: 'Pueblo de {name}', v_map: 'Mapa del pueblo de {name}', v_tap: 'Toca un edificio para ver su nombre.', lvl: 'nivel {n}', in_works: 'en obras', sites: 'Obras para ayudar', no_sites: 'Ninguna obra ahora mismo. ¡Vuelve más tarde!', k_build: 'Construcción: {x}', k_upgrade: '{x} → nivel {n}', k_parcel: 'Ampliación del terreno', left: 'Quedan {t}', gain: 'Ayudar: −{t}', helped_n: '{a} / {b} ayudas', left_today: 'Ayudas que te quedan hoy: {n}', done: '¡Gracias! {t} ganados', before_after: '{a} → {b}', finished: '¡Obra terminada gracias a ti!', helping: 'Ayudando…', got: 'Ayudas recibidas: −{t}',
      n_request: 'Solicitudes de amistad: {n}', n_help: 'Ayudas recibidas: {n}', n_see: 'Ver mis amigos',
      e_suspended: 'Tu cuenta está suspendida por ahora.', e_unknown_user: 'Ningún jugador con ese nombre.', e_self: '¡Eres tú!', e_friends_full: 'Se ha alcanzado el límite de amigos.', e_you_blocked: 'Primero desbloquea a este jugador.', e_already_friends: 'Ya sois amigos.', e_already_asked: 'Solicitud ya enviada.', e_unavailable: 'No se puede invitar a este jugador por ahora.', e_ask_day: 'Ya has enviado todas tus solicitudes de hoy.', e_ask_pending: 'Demasiadas solicitudes pendientes: cancela una.', e_request_gone: 'Esta solicitud ya no está pendiente.', e_not_friends: 'Ya no sois amigos.', e_bad_reason: 'Explícalo en unas palabras.', e_already_reported: 'Ya has denunciado a este jugador hoy.', e_reports_off: 'Las denuncias están cerradas por ahora.',
      e_visits_off: 'Las visitas están en pausa.', e_visit_closed: 'Este pueblo está cerrado a las visitas.', e_no_village: 'Este jugador aún no tiene pueblo.', e_helps_off: 'Las ayudas están en pausa.', e_beginner: 'Rompe algunos bloques más a mano antes de ayudar.', e_site_done: 'Esta obra acaba de terminar.', e_pair_today: 'Hoy ya os habéis ayudado.', e_given_max: 'Ya has dado todas tus ayudas de hoy.', e_received_max: 'Tu amigo ya ha recibido todas las ayudas de hoy.', e_site_max: 'Esta obra ya ha recibido todas sus ayudas.' },
    it: { title: 'Amici', back: 'Indietro', back_home: '← Il mio villaggio', loading: 'Caricamento…', net: 'Nessuna rete: riprova.', retry: 'Riprova', close: 'Chiudi', state: '{n} amici', state1: '1 amico', state0: 'Visitare villaggi e aiutarsi', state_ask: 'Richieste ricevute: {n}', state_help: 'Aiuti ricevuti: {n}',
      empty: 'Invita un amico: visitate i vostri villaggi e accelerate i vostri cantieri.', friends_n: 'I miei amici ({a} / {b})', visit: 'Visita', visit_of: 'Visita il villaggio di {name}', helpable: 'Puoi aiutare', works: 'Cantiere in corso', calm: 'Nessun cantiere', c_visits_off: 'Visite in pausa', c_visit_closed: 'Villaggio chiuso alle visite', c_no_village: 'Ancora nessun villaggio',
      more: 'Opzioni per {name}', remove: 'Rimuovi', block: 'Blocca', report: 'Segnala', ask_remove: 'Rimuovere {name} dai tuoi amici? Non potrete più visitarvi.', ask_block: 'Bloccare {name}? L\'amicizia finisce e non potrà più invitarti. Non riceve alcun avviso.', yes: 'Conferma', no: 'Annulla', why_report: 'Che cosa è successo con {name}?', send: 'Invia',
      invite: 'Invita un giocatore', ph: 'Nome del giocatore', go_invite: 'Invita', sug: 'Giocatori trovati', sug_wait: 'Ricerca…', sug_none: 'Nessun nome inizia con «{q}».', s_friend: 'già amico', s_asked: 'già invitato', s_asks: 'ti ha invitato', empty_name: 'Scrivi un nome.',
      incoming: 'Richieste ricevute', accept: 'Accetta', decline: 'Rifiuta', outgoing: 'Richieste inviate ({n})', cancel: 'Annulla', blocked: 'Giocatori bloccati ({n})', unblock: 'Sblocca', log: 'Aiuti', log_none: 'Ancora nessun aiuto.', in: '{name} ti ha aiutato', out: 'Hai aiutato {name}', gone: 'un ex giocatore',
      open_visits: 'I miei amici possono visitare il mio villaggio', quota: 'Oggi: {a} / {b} dati · {c} / {d} ricevuti', help: 'Regole', h1: 'Aiutare è gratis: toglie il {pct}% della durata iniziale del cantiere, {cap} min al massimo.', h2: 'Al massimo {site} per cantiere, {rec} ricevuti e {giv} dati al giorno, e uno solo al giorno tra due amici.', h3: 'Aiuta costruzioni, miglioramenti degli edifici e ampliamenti del terreno. Aiutando non guadagni nulla, tranne un grazie.', h4: 'I tuoi amici vedono la mappa e gli edifici, mai le monete, le scorte o i messaggi. Si azzera tra {t}.',
      ok_asked: 'Richiesta inviata a {name}.', ok_friends: 'Tu e {name} ora siete amici!', ok_decline: 'Richiesta rifiutata.', ok_cancel: 'Richiesta annullata.', ok_remove: '{name} non è più tra i tuoi amici.', ok_block: '{name} è bloccato.', ok_unblock: '{name} è sbloccato.', ok_report: 'Grazie, la segnalazione è stata inviata.', ok_on: 'Il tuo villaggio è aperto ai tuoi amici.', ok_off: 'Il tuo villaggio è chiuso alle visite.', thanks: 'Grazie ai tuoi amici! {t} guadagnati sui tuoi cantieri.',
      v_title: 'Villaggio di {name}', v_map: 'Mappa del villaggio di {name}', v_tap: 'Tocca un edificio per vederne il nome.', lvl: 'livello {n}', in_works: 'in lavorazione', sites: 'Cantieri da aiutare', no_sites: 'Nessun cantiere al momento. Torna più tardi!', k_build: 'Costruzione: {x}', k_upgrade: '{x} → livello {n}', k_parcel: 'Ampliamento del terreno', left: 'Ancora {t}', gain: 'Aiuta: −{t}', helped_n: '{a} / {b} aiuti', left_today: 'Aiuti rimasti oggi: {n}', done: 'Grazie! {t} guadagnati', before_after: '{a} → {b}', finished: 'Cantiere finito grazie a te!', helping: 'Aiuto in corso…', got: 'Aiuti ricevuti: −{t}',
      n_request: 'Richieste di amicizia: {n}', n_help: 'Aiuti ricevuti: {n}', n_see: 'Vedi i miei amici',
      e_suspended: 'Il tuo account è sospeso per ora.', e_unknown_user: 'Nessun giocatore con questo nome.', e_self: 'Sei tu!', e_friends_full: 'Il limite di amici è raggiunto.', e_you_blocked: 'Prima sblocca questo giocatore.', e_already_friends: 'Siete già amici.', e_already_asked: 'Richiesta già inviata.', e_unavailable: 'Non è possibile invitare questo giocatore per ora.', e_ask_day: 'Hai inviato tutte le richieste di oggi.', e_ask_pending: 'Troppe richieste in attesa: annullane una.', e_request_gone: 'Questa richiesta non è più in attesa.', e_not_friends: 'Non siete più amici.', e_bad_reason: 'Spiega in poche parole.', e_already_reported: 'Hai già segnalato questo giocatore oggi.', e_reports_off: 'Le segnalazioni sono chiuse per ora.',
      e_visits_off: 'Le visite sono in pausa.', e_visit_closed: 'Questo villaggio è chiuso alle visite.', e_no_village: 'Questo giocatore non ha ancora un villaggio.', e_helps_off: 'Gli aiuti sono in pausa.', e_beginner: 'Rompi ancora qualche blocco a mano prima di aiutare.', e_site_done: 'Questo cantiere è appena finito.', e_pair_today: 'Oggi vi siete già aiutati.', e_given_max: 'Hai dato tutti i tuoi aiuti di oggi.', e_received_max: 'Il tuo amico ha ricevuto tutti gli aiuti di oggi.', e_site_max: 'Questo cantiere ha ricevuto tutti i suoi aiuti.' },
  };
  const TRIAL = {
    fr: { title: 'Essayer les coups de main', open: 'Essayer les coups de main', sim: 'Amis simulés : aucun vrai joueur.', s1: 'Lumi agrandit son terrain. Rends-lui visite.', visit: 'Visiter Lumi', site: 'Chantier de Lumi', mine: 'Ton chantier d\'essai', left: 'Encore {t}', help: 'Aider Lumi : −{t}', saved: '{who} : −{t}', ba: '{a} → {b}', next: 'À ton tour : lancer mon chantier', s2: 'Tes amis viennent t\'aider. Touche-les un par un.', ask: '{who} : −{t}', helped: '{who} ✓', done: 'C\'est tout pour aujourd\'hui : {n} coups de main, {t} gagnées.', over: 'Chantier terminé.' },
    en: { title: 'Try helping hands', open: 'Try helping hands', sim: 'Simulated friends: no real players.', s1: 'Lumi is extending their land. Pay them a visit.', visit: 'Visit Lumi', site: 'Lumi\'s works', mine: 'Your trial works', left: '{t} left', help: 'Help Lumi: −{t}', saved: '{who}: −{t}', ba: '{a} → {b}', next: 'Your turn: start my works', s2: 'Your friends come to help. Tap them one by one.', ask: '{who}: −{t}', helped: '{who} ✓', done: 'That\'s all for today: {n} helping hands, {t} saved.', over: 'Works finished.' },
    nl: { title: 'Helpen uitproberen', open: 'Helpen uitproberen', sim: 'Gesimuleerde vrienden: geen echte spelers.', s1: 'Lumi breidt de grond uit. Ga op bezoek.', visit: 'Lumi bezoeken', site: 'Werk van Lumi', mine: 'Jouw proefwerk', left: 'Nog {t}', help: 'Lumi helpen: −{t}', saved: '{who}: −{t}', ba: '{a} → {b}', next: 'Jouw beurt: mijn werk starten', s2: 'Je vrienden komen helpen. Tik ze één voor één aan.', ask: '{who}: −{t}', helped: '{who} ✓', done: 'Dat was het voor vandaag: {n} keer hulp, {t} gewonnen.', over: 'Werk klaar.' },
    es: { title: 'Probar las ayudas', open: 'Probar las ayudas', sim: 'Amigos simulados: ningún jugador real.', s1: 'Lumi amplía su terreno. Hazle una visita.', visit: 'Visitar a Lumi', site: 'Obra de Lumi', mine: 'Tu obra de prueba', left: 'Quedan {t}', help: 'Ayudar a Lumi: −{t}', saved: '{who}: −{t}', ba: '{a} → {b}', next: 'Tu turno: empezar mi obra', s2: 'Tus amigos vienen a ayudarte. Tócalos uno a uno.', ask: '{who}: −{t}', helped: '{who} ✓', done: 'Eso es todo por hoy: {n} ayudas, {t} ganados.', over: 'Obra terminada.' },
    it: { title: 'Prova gli aiuti', open: 'Prova gli aiuti', sim: 'Amici simulati: nessun giocatore reale.', s1: 'Lumi amplia il suo terreno. Vai a trovarlo.', visit: 'Visita Lumi', site: 'Cantiere di Lumi', mine: 'Il tuo cantiere di prova', left: 'Ancora {t}', help: 'Aiuta Lumi: −{t}', saved: '{who}: −{t}', ba: '{a} → {b}', next: 'Tocca a te: avvia il mio cantiere', s2: 'I tuoi amici vengono ad aiutarti. Toccali uno alla volta.', ask: '{who}: −{t}', helped: '{who} ✓', done: 'È tutto per oggi: {n} aiuti, {t} guadagnati.', over: 'Cantiere finito.' },
  };
  const tr = Q.translator(TXT), tt = Q.translator(TRIAL), lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const loc = n => (n && (n[lang()] || n.en || n.fr)) || '';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn, k, aria) => { const b = el('button', cls, text); b.type = 'button'; if (k) b.dataset.k = k; if (aria) b.setAttribute('aria-label', aria); b.addEventListener('click', fn); return b; };
  const reqId = () => { try { return crypto.randomUUID().replace(/-/g, ''); } catch (_) { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; } };
  /** Durée lisible : « 5 h 45 », « 12 min », « 40 s », jours au-delà de 48 h. */
  const dur = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), d = Math.floor(h / 24); return h >= 48 ? `${d} ${lang() === 'fr' ? 'j' : lang() === 'it' ? 'g' : 'd'}${h % 24 ? ` ${h % 24} h` : ''}` : h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : m ? `${m} min` : `${s} s`; };
  const day = at => { try { return new Date(at).toLocaleDateString(lang(), { day: 'numeric', month: 'short' }); } catch (_) { return ''; } };
  const errText = r => (r && r.data && (TXT.fr[`e_${r.data.code}`] ? tr(`e_${r.data.code}`) : r.data.error)) || tr('net');
  const siteName = w => tr(`k_${w.kind}`, { x: loc(w.names), n: w.level });

  // ── État ──
  let root = null, body = null, opener = null, onClose = null, st = null, sum = null, msg = null, busy = false;
  let view = null, seenAt = 0, clocks = [], ask = null, more = null, pick = null, fx = null, retry = null, thanks = null;
  const opened = new Set();
  const halt = () => { clocks.forEach(clearInterval); clocks = []; };
  const api = async (m, path, b) => { try { return await _apiFetch(m, `${API}${path}`, b); } catch (_) { return null; } };
  const setSum = s => { sum = s ? { pending: s.incoming.length, helps: s.unseen, friends: s.friends.length } : null; };

  // ── Fenêtre ──
  async function open(opts = {}) {
    if (root) return;
    opener = document.activeElement; onClose = opts.onClose || null; st = null; view = null; msg = null; ask = null; more = null; fx = null; thanks = null; inv = null; opened.clear();
    root = el('div', 'wc-modal fr-modal'); root.id = 'friends-modal';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'friends-title');
    root.addEventListener('keydown', keys);
    body = el('div', 'wc-box fr-box'); root.appendChild(body); document.body.appendChild(root);
    document.addEventListener('visibilitychange', wake);
    render(); await load();
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('vil:friends');
    if (opts.visit && root && st) await visit(opts.visit);   // #248 : « Visiter » depuis Ma confrérie, mêmes droits
  }
  function close() {
    if (!root) return;
    halt(); document.removeEventListener('visibilitychange', wake);
    root.remove(); root = null; body = null; inv = null;
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    if (onClose) onClose();
  }
  function wake() { if (!document.hidden && root && !busy && (st || view)) { if (view) reloadVisit(); else load(); } }
  async function load() {
    const r = await api('GET', '');
    if (!root || busy) return;
    if (r && r.ok) {
      st = r.data; setSum(st); msg = null;
      if (st.unseen) {
        const got = st.log.filter(l => l.dir === 'in').slice(0, st.unseen);
        thanks = { n: st.unseen, ms: got.reduce((a, l) => a + l.savedMs, 0) }; opened.add('log');
        api('POST', '/seen', {}).then(x => { if (x && x.ok && sum) sum.helps = 0; });
      }
    } else msg = { kind: 'err', text: errText(r) };
    render();
  }
  /** Un niveau de retour : confirmation → liste, village → liste, liste → fermeture. */
  function up() { if (ask) { ask = null; render(); return; } if (view) { view = null; msg = null; fx = null; render(); load(); return; } close(); }
  function keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); up(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button:not(:disabled), summary, input, textarea')].filter(x => x.getClientRects().length), a = f[0], z = f[f.length - 1];
    if (!a) return;
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }

  /** Action sur une relation : la réponse apporte la nouvelle liste. */
  async function act(path, b, okText) {
    if (busy) return false;
    busy = true; msg = null; thanks = null;
    const r = await api('POST', path, b);
    busy = false; if (!root) return false;
    const ok = !!(r && r.ok);
    if (ok) { st = r.data.friends; setSum(st); ask = null; more = null; msg = { kind: 'ok', text: typeof okText === 'function' ? okText(r.data.result) : okText }; }
    else { msg = { kind: 'err', text: errText(r) }; if (r && ['request_gone', 'not_friends'].includes(r.data && r.data.code)) { ask = null; busy = false; const m = msg; await load(); msg = m; } }
    render();
    return ok;
  }

  function head(title) {
    const h = el('header', 'wc-head'), t = el('h2', null, title); t.id = 'friends-title';
    if (view) h.appendChild(btn('wc-close fr-back', '←', up, 'back', tr('back')));
    h.append(t, btn('wc-close', '✕', close, 'close', tr('close')));
    return h;
  }
  const note = () => { const m = el('p', `fr-msg${msg ? ` is-${msg.kind}` : ' is-empty'}`, msg ? msg.text : ''); m.setAttribute('role', 'status'); return m; };
  function render() {
    if (!root) return;
    const a = document.activeElement, kept = a && root.contains(a) ? a.dataset.k : null, scroll = root.scrollTop;
    halt(); body.textContent = '';
    body.append(head(view ? tr('v_title', { name: view.username }) : tr('title')), note());
    if (view) drawVisit(); else if (st) drawList();
    else body.appendChild(msg ? btn('btn btn-primary wc-go', tr('retry'), () => { msg = null; render(); load(); }, 'main') : el('p', 'wc-note', tr('loading')));
    root.scrollTop = scroll;
    const want = kept && body.querySelector(`[data-k="${CSS.escape(kept)}"]:not(:disabled)`);
    (want || body.querySelector('[data-k="main"]:not(:disabled)') || body.querySelector('[data-k="close"]')).focus({ preventScroll: true });
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
  }

  // ── Liste ──
  function fold(id, label, fill) {
    const d = el('details', 'fr-fold'), s = el('summary', null, label); s.dataset.k = `f-${id}`; d.open = opened.has(id);
    d.addEventListener('toggle', () => { if (d.open) opened.add(id); else opened.delete(id); });
    d.appendChild(s); fill(d); body.appendChild(d);
  }
  const sect = text => body.appendChild(el('h3', 'fr-h', text));
  function row(name, sub, ...btns) {
    const li = el('li', 'fr-row'), txt = el('div', 'fr-who'); txt.appendChild(el('b', null, name)); if (sub) txt.appendChild(typeof sub === 'string' ? el('small', null, sub) : sub);
    const acts = el('div', 'fr-acts'); acts.append(...btns); li.append(txt, acts); return li;
  }
  function drawList() {
    if (thanks && thanks.n) { const p = el('p', 'fr-thanks', tr('thanks', { t: dur(thanks.ms) })); body.appendChild(p); }
    if (st.incoming.length) {
      sect(tr('incoming')); const ul = el('ul', 'fr-list'); body.appendChild(ul);
      st.incoming.forEach((p, i) => ul.appendChild(row(p.username, null,
        btn('btn btn-primary', tr('accept'), () => act('/accept', { username: p.username }, tr('ok_friends', { name: p.username })), i ? `acc-${p.username}` : 'main', `${tr('accept')} : ${p.username}`),
        btn('btn btn-secondary', tr('decline'), () => act('/decline', { username: p.username }, tr('ok_decline')), `dec-${p.username}`, `${tr('decline')} : ${p.username}`))));
    }
    if (st.friends.length) {
      sect(tr('friends_n', { a: st.friends.length, b: st.quota.max })); const ul = el('ul', 'fr-list'); body.appendChild(ul);
      st.friends.forEach(f => friendRow(ul, f));
    } else if (!st.incoming.length) {
      const d = el('div', 'fr-empty'), im = el('img'); im.alt = ''; im.src = IMG; im.width = im.height = 96; d.append(im, el('p', null, tr('empty'))); body.appendChild(d);
    }
    sect(tr('invite')); body.appendChild(inviteField());
    const q = st.quota; if (st.friends.length) body.appendChild(el('p', 'fr-quota', tr('quota', { a: q.given, b: q.givenMax, c: q.received, d: q.receivedMax })));
    const lab = el('label', 'fr-switch'), box = el('input'); box.type = 'checkbox'; box.checked = st.prefs.visits; box.dataset.k = 'visits'; box.disabled = st.suspended;
    box.addEventListener('change', () => act('/prefs', { visits: box.checked }, tr(box.checked ? 'ok_on' : 'ok_off')));
    lab.append(box, el('span', null, tr('open_visits'))); body.appendChild(lab);
    if (st.outgoing.length) fold('out', tr('outgoing', { n: st.outgoing.length }), d => { const ul = el('ul', 'fr-list'); st.outgoing.forEach(p => ul.appendChild(row(p.username, day(p.at), btn('btn btn-secondary', tr('cancel'), () => act('/cancel', { username: p.username }, tr('ok_cancel')), `can-${p.username}`, `${tr('cancel')} : ${p.username}`)))); d.appendChild(ul); });
    if (st.friends.length || st.log.length) fold('log', tr('log'), d => {
      if (!st.log.length) { d.appendChild(el('p', 'fr-note', tr('log_none'))); return; }
      const ul = el('ul', 'fr-log');
      for (const l of st.log) { const li = el('li'), a = el('div'); a.append(el('b', null, tr(l.dir, { name: l.username || tr('gone') })), el('small', null, `${siteName(l)} · ${day(l.at)}`)); li.append(a, el('b', 'fr-gain', `−${dur(l.savedMs)}`)); ul.appendChild(li); }
      d.appendChild(ul);
    });
    if (st.blocked.length) fold('block', tr('blocked', { n: st.blocked.length }), d => { const ul = el('ul', 'fr-list'); st.blocked.forEach(n => ul.appendChild(row(n, null, btn('btn btn-secondary', tr('unblock'), () => act('/unblock', { username: n }, tr('ok_unblock', { name: n })), `unb-${n}`, `${tr('unblock')} : ${n}`)))); d.appendChild(ul); });
    fold('rules', `ⓘ ${tr('help')}`, d => { d.append(el('p', 'fr-note', tr('h1', { pct: q.pct, cap: q.capMin })), el('p', 'fr-note', tr('h2', { site: q.perSite, rec: q.receivedMax, giv: q.givenMax })), el('p', 'fr-note', tr('h3')), el('p', 'fr-note', tr('h4', { t: dur(q.resetMs) }))); });
  }
  function friendRow(ul, f) {
    const sub = el('small', f.helpable ? 'is-help' : null, f.closed ? tr(`c_${f.closed}`) : f.helpable ? `🔨 ${tr('helpable')}` : f.works ? `🚧 ${tr('works')}` : tr('calm'));
    const go = btn(`btn ${f.helpable ? 'btn-primary' : 'btn-secondary'}`, tr('visit'), () => visit(f.username), `vis-${f.username}`, tr('visit_of', { name: f.username })); go.disabled = !!f.closed;
    const m = btn('btn btn-secondary fr-more', '⋯', () => { more = more === f.username ? null : f.username; ask = null; render(); }, `more-${f.username}`, tr('more', { name: f.username })); m.setAttribute('aria-expanded', String(more === f.username));
    const li = row(f.username, sub, go, m); ul.appendChild(li);
    if (more !== f.username) return;
    const box = el('div', 'fr-opts'); li.appendChild(box);
    if (!ask) {
      for (const k of ['remove', 'block', ...(st.reports ? ['report'] : [])]) box.appendChild(btn('btn btn-secondary', tr(k), () => { ask = { k, text: '' }; msg = null; render(); }, `o-${k}`));
      return;
    }
    const { k } = ask, no = btn('btn btn-secondary', tr('no'), () => { ask = null; render(); }, 'no');
    if (k === 'report') {
      const lab = el('label', 'fr-why', tr('why_report', { name: f.username })), ta = el('textarea'); ta.maxLength = 500; ta.rows = 3; ta.dataset.k = 'why'; ta.value = ask.text; ta.addEventListener('input', () => { ask.text = ta.value; }); lab.appendChild(ta);
      box.append(lab, btn('btn btn-primary', tr('send'), () => act('/report', { username: f.username, reason: ask.text.trim() }, tr('ok_report')), 'yes'), no);
    } else box.append(el('p', 'fr-note', tr(`ask_${k}`, { name: f.username })), btn('btn btn-primary', tr('yes'), () => act(`/${k}`, { username: f.username }, tr(`ok_${k}`, { name: f.username })), 'yes'), no);
  }

  // ── Invitation : un seul champ gardé d'un rendu à l'autre ; choisir un pseudo le remplit, « Inviter » envoie. ──
  let inv = null;
  function inviteField() {
    if (!inv) {
      const box = el('div', 'fr-invite'), line = el('div', 'fr-line'), input = el('input'), list = el('ul', 'fr-sugs'), stt = el('p', 'fr-note');
      input.type = 'text'; input.maxLength = 40; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('autocapitalize', 'none'); input.dataset.k = 'who'; input.enterKeyHint = 'send';
      input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-controls', 'fr-sugs'); list.id = 'fr-sugs'; list.setAttribute('role', 'listbox'); stt.setAttribute('role', 'status');
      const send = btn('btn btn-primary', '', invite, 'invite');
      inv = { box, input, list, stt, send, players: [], on: -1, seq: 0, timer: 0, note: '' };
      input.addEventListener('input', type);
      input.addEventListener('keydown', e => {
        if (e.isComposing) return;
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && inv.players.length) { e.preventDefault(); const n = inv.players.length, d = e.key === 'ArrowDown' ? 1 : -1; inv.on = inv.on < 0 ? (d > 0 ? 0 : n - 1) : (inv.on + d + n) % n; sugs(); }
        else if (e.key === 'Enter') { e.preventDefault(); if (inv.on >= 0) choose(inv.on); else invite(); }
        else if (e.key === 'Escape' && (inv.players.length || inv.note)) { e.preventDefault(); e.stopPropagation(); hush(); }
      });
      line.append(input, send); box.append(line, list, stt);
    }
    inv.input.placeholder = tr('ph'); inv.input.setAttribute('aria-label', tr('ph')); inv.list.setAttribute('aria-label', tr('sug')); inv.send.textContent = tr('go_invite'); inv.input.disabled = inv.send.disabled = st.suspended;
    sugs();
    return inv.box;
  }
  function hush() { clearTimeout(inv.timer); inv.seq++; inv.players = []; inv.on = -1; inv.note = ''; sugs(); }
  function sugs() {
    inv.list.textContent = '';
    inv.players.forEach((p, i) => {
      const o = el('li', `fr-sug${i === inv.on ? ' is-on' : ''}`); o.id = `fr-sug-${i}`; o.setAttribute('role', 'option'); o.setAttribute('aria-selected', String(i === inv.on));
      o.appendChild(el('span', null, p.username)); if (p.status) o.appendChild(el('small', null, tr(`s_${p.status}`)));
      o.addEventListener('mousedown', e => e.preventDefault()); o.addEventListener('click', () => choose(i)); inv.list.appendChild(o);
    });
    inv.list.hidden = !inv.players.length; inv.stt.textContent = inv.note; inv.stt.hidden = !inv.note;
    inv.input.setAttribute('aria-expanded', String(!!inv.players.length));
    if (inv.on >= 0) inv.input.setAttribute('aria-activedescendant', `fr-sug-${inv.on}`); else inv.input.removeAttribute('aria-activedescendant');
  }
  function choose(i) { inv.input.value = inv.players[i].username; hush(); inv.input.focus({ preventScroll: true }); }
  function type() {
    clearTimeout(inv.timer);
    const me = inv, seq = ++me.seq, q = me.input.value.trim(); me.on = -1;
    if (q.length < 2) { me.players = []; me.note = ''; sugs(); return; }
    if (!me.players.length) me.note = tr('sug_wait');
    sugs();
    me.timer = setTimeout(async () => {
      const r = await api('GET', `/search?q=${encodeURIComponent(q)}`);
      if (inv !== me || seq !== me.seq) return;   // réponse d'une saisie dépassée
      me.players = (r && r.ok && r.data.players) || []; me.note = !r || !r.ok ? errText(r) : me.players.length ? '' : tr('sug_none', { q });
      sugs();
    }, 250);
  }
  async function invite() {
    const name = inv.input.value.trim(); hush();
    if (!name) { msg = { kind: 'err', text: tr('empty_name') }; render(); inv.input.focus(); return; }
    const ok = await act('/request', { username: name }, r => tr(r && r.accepted ? 'ok_friends' : 'ok_asked', { name }));
    if (ok && inv) { inv.input.value = ''; root.scrollTop = 0; } else if (root) root.scrollTop = 0;
  }

  // ── Village d'un ami ──
  async function visit(username) {
    if (busy) return;
    busy = true; msg = null; const r = await api('GET', `/visit?u=${encodeURIComponent(username)}`); busy = false;
    if (!root) return;
    if (r && r.ok) { view = r.data; seenAt = performance.now(); pick = null; fx = null; retry = null; thanks = null; render(); root.scrollTop = 0; } else { msg = { kind: 'err', text: errText(r) }; const m = msg; await load(); msg = m; render(); root.scrollTop = 0; }
  }
  async function reloadVisit() {
    const v = view; if (!v || busy) return;
    const r = await api('GET', `/visit?u=${encodeURIComponent(v.username)}`);
    if (!root || view !== v || busy) return;
    if (r && r.ok) { view = r.data; seenAt = performance.now(); } else if (r && r.data && r.data.code) { view = null; msg = { kind: 'err', text: errText(r) }; const m = msg; await load(); msg = m; }
    render();
  }
  const leftOf = w => Math.max(0, w.leftMs - (performance.now() - seenAt));
  async function help(w) {
    if (busy) return;
    if (!retry || retry.site !== w.key) retry = { site: w.key, id: reqId() };
    busy = true; msg = null; fx = null; const v = view; render();
    const r = await api('POST', '/help', { username: v.username, site: w.key, requestId: retry.id });
    busy = false; if (r && r.data) retry = null;   // sans réponse : la même clé sera renvoyée
    if (!root || view !== v) return;
    if (r && r.ok) {
      const h = r.data.helped; fx = { key: w.key, w, h }; if (r.data.visit) { view = r.data.visit; seenAt = performance.now(); }
      msg = { kind: 'ok', text: h.finished ? tr('finished') : tr('done', { t: dur(h.savedMs) }) };
      render();
    } else { msg = { kind: 'err', text: errText(r) }; if (r && r.data) await reloadVisit(); render(); }
  }
  function drawVisit() {
    body.appendChild(map());
    const list = view.works, cap = body.appendChild(el('p', 'fr-cap')); cap.setAttribute('role', 'status');
    const b = pick != null && view.buildings[pick]; cap.textContent = b ? `${loc(b.names)} · ${tr('lvl', { n: b.level })}${b.working ? ` · ${tr('in_works')}` : ''}` : tr('v_tap');
    if (fx && !list.some(w => w.key === fx.key)) body.appendChild(card(fx.w, true));   // terminé par ce coup de main
    if (list.length) { sect(tr('sites')); list.forEach((w, i) => body.appendChild(card(w, false, i))); }
    else if (!fx) body.appendChild(el('p', 'wc-note', tr('no_sites')));
    if (list.length) body.appendChild(el('p', 'fr-quota', tr('left_today', { n: Math.max(0, view.quota.givenMax - view.quota.given) })));
    body.appendChild(btn('btn btn-secondary fr-home', tr('back_home'), () => { if (typeof DigVillage !== 'undefined' && typeof switchView === 'function') { close(); switchView('village'); } else close(); }, 'home'));
  }
  function card(w, over, i) {
    const c = el('section', 'fr-site'), top = el('div', 'fr-site-top'), mine = fx && fx.key === w.key; c.dataset.site = w.key;
    top.append(el('b', null, siteName(w)), el('small', null, tr('helped_n', { a: over ? w.helped + 1 : w.helped, b: w.helpedMax }))); c.appendChild(top);
    const txt = el('span', 'fr-left'), bar = el('span', 'fyd-bar'), fill = el('span'); bar.appendChild(fill); c.append(txt, bar);
    const show = () => { const l = over ? 0 : leftOf(w); txt.textContent = over ? tr('before_after', { a: dur(fx.h.beforeMs), b: '✓' }) : tr('left', { t: dur(l) }); fill.style.width = `${Math.min(100, 100 - l / Math.max(1, w.plannedMs) * 100)}%`; return l; };
    if (!over) { const t = setInterval(() => { if (show() <= 0 && !busy) { clearInterval(t); reloadVisit(); } }, 1000); clocks.push(t); }
    show();
    if (mine) {
      c.classList.add('is-helped'); const p = el('p', 'fr-fx'); p.append(el('span', null, '🤝'), el('b', null, `−${dur(fx.h.savedMs)}`)); if (!over) p.appendChild(el('small', null, tr('before_after', { a: dur(fx.h.beforeMs), b: dur(fx.h.afterMs) }))); c.appendChild(p);
      return c;
    }
    if (w.why) c.appendChild(el('p', 'fr-note', tr(`e_${w.why}`)));
    else { const g = btn('btn btn-primary wc-go', busy ? tr('helping') : `🤝 ${tr('gain', { t: dur(w.gainMs) })}`, () => help(w), i === 0 ? 'main' : `help-${w.key}`, `${tr('gain', { t: dur(w.gainMs) })} — ${siteName(w)}`); g.disabled = busy; c.appendChild(g); }
    return c;
  }
  /** Carte simple, à l'échelle du terrain de l'ami : sol, emprises, bâtiments (boutons), extensions en chantier. */
  function map() {
    const A = VillageAssets, P = view.parcelSize, all = [...view.parcels, ...view.sites], xs = all.map(p => p.px), ys = all.map(p => p.py), x0 = Math.min(...xs), y0 = Math.min(...ys), W = (Math.max(...xs) - x0 + 1) * P, H = (Math.max(...ys) - y0 + 1) * P;
    const m = el('div', 'fr-map'), land = el('div', 'fr-land'); m.setAttribute('role', 'group'); m.setAttribute('aria-label', tr('v_map', { name: view.username }));
    land.style.aspectRatio = `${W} / ${H}`; land.style.setProperty('--ratio', W / H); m.appendChild(land);
    const at = (n, x, y, w, h) => { n.style.left = `${x / W * 100}%`; n.style.top = `${y / H * 100}%`; n.style.width = `${w / W * 100}%`; n.style.height = `${h / H * 100}%`; land.appendChild(n); return n; };
    for (const p of view.parcels) { const d = at(el('div', 'fr-ground'), (p.px - x0) * P, (p.py - y0) * P, P, P); d.style.backgroundImage = `url("${A.terrainUrl('grass', 128)}")`; d.style.backgroundSize = `${100 * A.CHUNK / P}%`; }
    for (const p of view.sites) { const d = at(el('div', 'fr-ground is-site', '🚧'), (p.px - x0) * P, (p.py - y0) * P, P, P); d.setAttribute('aria-hidden', 'true'); }
    view.buildings.forEach((b, i) => {
      const n = at(btn(`fr-bld${pick === i ? ' is-on' : ''}`, '', () => { pick = pick === i ? null : i; render(); }, `b-${i}`, `${loc(b.names)}, ${tr('lvl', { n: b.level })}${b.working ? `, ${tr('in_works')}` : ''}`), b.x - x0 * P, b.y - y0 * P, b.w, b.h);
      n.setAttribute('aria-pressed', String(pick === i));
      const a = A.buildingAsset({ type: b.type, kind: b.kind, level: b.level }), src = (b.image && (b.image.thumb || b.image)) || (a && A.buildingUrl(a.file, 256)), ic = () => { const s = el('span', 'fr-bld-i', b.icon || '🏠'); s.setAttribute('aria-hidden', 'true'); return s; };
      if (typeof src === 'string') { const im = el('img'); im.alt = ''; im.draggable = false; im.src = src; im.addEventListener('error', () => im.replaceWith(ic()), { once: true }); n.appendChild(im); } else n.appendChild(ic());
      if (b.working) { const s = el('span', 'fr-bld-w', '🚧'); s.setAttribute('aria-hidden', 'true'); n.appendChild(s); }
    });
    return m;
  }

  // ── Entrées : ligne du Profil, bulle du village, avis de la cloche ──
  const todo = s => (s ? s.pending + s.helps : 0);
  const stateText = s => (s.pending ? tr('state_ask', { n: s.pending }) : s.helps ? tr('state_help', { n: s.helps }) : s.friends == null || !s.friends ? tr('state0') : s.friends === 1 ? tr('state1') : tr('state', { n: s.friends }));
  /** Ligne « Amis » du Profil : visible seulement si le serveur l'ouvre à ce compte. */
  async function profileRow(box) {
    if (!box) return;
    const draw = () => {
      box.textContent = ''; if (!sum) return;
      const b = btn('prof-row', '', () => open({ onClose: () => { if (box.isConnected) draw(); } })), i = el('span', 'prof-row-ico'), im = el('img', 'ui-ico'), main = el('span', 'prof-row-main'), n = todo(sum); b.id = 'prof-row-friends';
      im.alt = ''; im.src = IMG; i.setAttribute('aria-hidden', 'true'); i.appendChild(im); main.append(el('span', 'prof-row-title', tr('title')), el('span', 'prof-row-state', stateText(sum))); b.append(i, main);
      if (n) { const d = el('span', 'fr-count', String(n)); d.setAttribute('aria-hidden', 'true'); b.appendChild(d); }
      const c = el('span', 'prof-row-chev', '›'); c.setAttribute('aria-hidden', 'true'); b.appendChild(c); box.appendChild(b);
    };
    draw();
    const r = await api('GET', '');
    if (r && r.ok) setSum(r.data); else if (r && r.status && r.status !== 429 && r.status < 500) sum = null;
    if (box.isConnected) draw();
  }
  const noticeText = n => tr(n.friends === 'request' ? 'n_request' : 'n_help', { n: n.count });

  // ── Essai gratuit (#219) : Paramètres → Bêta ──
  const trial = Q.create({
    id: 'friends-trial', api: '/api/quick-trial/friends', title: () => tt('title'),
    draw(ui) {
      const d = ui.data, b = ui.body, real = x => ui.left(x) * d.speed, last = d.last;
      b.appendChild(el('p', 'fr-note', `${tt('sim')} ${ui.tr('times', { real: dur(d.plannedMs), here: dur(d.plannedMs / d.speed) })}`));
      const works = (x, title) => { const c = el('section', 'fr-site'), t = el('div', 'fr-site-top'); t.append(el('b', null, title), el('small', null, tr('helped_n', { a: x.helpers.length, b: d.rules.perSite }))); c.append(t, x.leftMs > 0 ? ui.progress(() => tt('left', { t: dur(real(x)) }), { startedAt: x.endsAt - d.plannedMs / d.speed, endsAt: x.endsAt }) : el('p', 'fyd-done', tt('over'))); b.appendChild(c); return c; };
      const fxLine = c => { if (!last) return; c.classList.add('is-helped'); const p = el('p', 'fr-fx'); p.append(el('span', null, '🤝'), el('b', null, `−${dur(last.savedMs)}`), el('small', null, tt('ba', { a: dur(last.beforeMs), b: dur(last.afterMs) }))); c.appendChild(p); };
      if (!d.theirs) { const e = el('div', 'fr-empty'), im = el('img'); im.alt = ''; im.src = IMG; im.width = im.height = 96; e.append(im, el('p', null, tt('s1'))); b.append(e, ui.btn('btn btn-primary wc-go', tt('visit'), () => ui.act('visit'), 'main')); return; }
      if (!d.mine) {
        const c = works(d.theirs, tt('site')), did = d.theirs.helpers.length > 0;
        if (did) { fxLine(c); b.appendChild(ui.btn('btn btn-primary wc-go', tt('next'), () => ui.act('start'), 'main')); } else if (d.theirs.leftMs > 0) c.appendChild(ui.btn('btn btn-primary wc-go', `🤝 ${tt('help', { t: dur(d.theirs.gainMs) })}`, () => ui.act('help'), 'main'));
      } else {
        const c = works(d.mine, tt('mine')); fxLine(c);
        if (d.done) b.appendChild(el('p', 'fyd-done', tt('done', { n: d.mine.helpers.length, t: dur((d.plannedMs / d.speed - (d.mine.endsAt - d.mine.startedAt)) * d.speed) })));
        else {
          b.appendChild(el('p', 'fr-note', tt('s2'))); const r = el('div', 'fyd-row');
          let first = true;
          for (const who of d.friends) { const did = d.mine.helpers.includes(who), x = ui.btn(`btn ${did ? 'btn-secondary' : 'btn-primary'}`, did ? tt('helped', { who }) : tt('ask', { who, t: dur(d.mine.gainMs) }), () => ui.act('receive', { who }), did || !first ? `r-${who}` : 'main'); if (!did) first = false; x.disabled = did; r.appendChild(x); }
          b.appendChild(r);
        }
      }
      b.appendChild(ui.btn(`btn ${d.done ? 'btn-primary' : 'btn-secondary'} fyd-wide`, ui.tr('reset'), () => ui.act('reset'), d.done ? 'main' : 'reset'));
    },
  });
  const trialText = () => tt('open');

  return { open, close, openTrial: () => trial.open(), trialText, profileRow, noticeText, noticeIcon: IMG, todo, tr, dur, summary: () => sum, isOpen: () => !!root, _test: { TXT, TRIAL } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigFriends;
