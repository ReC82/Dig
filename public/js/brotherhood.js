/**
 * brotherhood.js — « Ma confrérie » (#248) : groupe, chantier de la semaine, actions du jour, lots, membres. Une seule fenêtre, ouverte depuis le Profil et la cloche.
 * Tout vient du serveur : points, paliers, droits, échéances. Le client n'envoie que des choix (participer, lancer, prendre un lot), jamais un compteur.
 * Fenêtre et boutons : wild-cave.css (.wc-*), forge-yield.css (.fyd-*), friends.css (.fr-*) ; le reste : brotherhood.css (.bh-*).
 */
const DigBrotherhood = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const API = '/api/brotherhood', DIR = '/assets/social/v1/', IMG = `${DIR}confrerie.webp`;
  const TXT = {
    fr: { title: 'Ma confrérie', back: 'Retour', close: 'Fermer', loading: 'Chargement…', net: 'Pas de réseau : réessaie.', retry: 'Réessayer', yes: 'Confirmer', no: 'Annuler', gone: 'Ancien joueur',
      state0: 'Un petit projet commun chaque semaine', state_inv: 'Invitations reçues : {n}', state_lot: 'Lots à prendre : {n}', n_invite: 'Invitation dans une confrérie', n_lot: 'Lots de chantier à prendre : {n}', n_see: 'Ouvrir Ma confrérie',
      inv_from: '{from} t\'invite · {n} membres', accept: 'Rejoindre', decline: 'Refuser', create: 'Créer une confrérie', c_ph: 'Nom de la confrérie', c_go: 'Créer', c_note: 'Gratuit. Jusqu\'à {n} membres, sur invitation.',
      site: 'La Lanterne de la confrérie', site_solo: 'Ta lanterne', left: 'Encore {n} j', left1: 'Dernier jour', intro: 'Avance ce petit ouvrage avec tes actions habituelles et gagne jusqu\'à {n} lots de matériaux par semaine.', team_pts: 'Équipe : {a} / {b}', my_pts: 'Toi : {n} / {max}', all_done: 'Ouvrage achevé !',
      solo_go: 'Avancer seul cette semaine', join: 'Je participe', unjoin: 'Me retirer', ready_n: 'Prêts : {n}', ready_goal: 'Prêts : {n} · objectif final : {g} points ensemble', launch: 'Lancer à {n}', wait_chief: 'Le chef lance le chantier.', wait_after: 'Le chef lance le chantier. Tu pourras le faire dans {t}.', need: 'Il faut au moins deux participants prêts.', out: 'Le chantier commun est lancé sans toi cette semaine. Tu peux avancer seul.', left_group: 'Tu n\'es plus sur ce chantier : tes points comptent maintenant pour toi seul.',
      short: 'Il reste {d} j, soit {n} points au plus par joueur. Pour viser les trois paliers, commence lundi.', next_team: 'Participer lundi prochain', next_solo: 'Avancer seul lundi prochain', next_on_team: '✓ Inscrit pour lundi, avec la confrérie', next_on_solo: '✓ Inscrit pour lundi, seul', next_off: 'Retirer',
      t1: 'Lanternes', t2: 'Campement', t3: 'Ouvrage achevé', t_team: '{a} points ensemble, dont {b} de toi', t_or: 'ou {n} points à toi seul', t_solo: '{n} points', take: 'Prendre un lot', pick: 'Choisis ton lot', got: 'Reçu : {x}', past: 'Lots des semaines passées',
      today: 'Aujourd\'hui : encore {n} points', today1: 'Aujourd\'hui : encore 1 point', today0: 'Points du jour obtenus. Suite dans {t}.', today_full: 'Tous tes points de la semaine sont gagnés.', a_blocks: 'Casser {n} blocs à la main', a_blocks2: 'Casser {n} blocs à la main', a_trip: 'Récupérer le butin d\'une expédition', a_harvest: 'Récolter une culture', a_challenge: 'Réussir une nouvelle épreuve', a_done: 'fait',
      members: 'Membres ({a} / {b})', chief: 'Chef', me: 'toi', m_ready: 'Prêt', m_play: '{n} points cette semaine', m_none: 'Pas sur le chantier', m_next: 'inscrit pour lundi', visit: 'Visiter', visit_of: 'Visiter le village de {name}', more: 'Options pour {name}', transfer: 'Nommer chef', exclude: 'Exclure', invite: 'Inviter un joueur', ph: 'Pseudo du joueur', go_invite: 'Inviter', sug_none: 'Aucun joueur pour « {q} »', s_member: 'déjà membre', s_taken: 'a déjà une confrérie', s_asked: 'invité', asked: 'Invitation envoyée', cancel: 'Annuler',
      trophies: 'Ouvrages achevés : {n}', log: 'Journal', log_none: 'Rien pour l\'instant.', l_create: '{who} a créé la confrérie', l_join: '{who} a rejoint la confrérie', l_leave: '{who} est parti', l_exclude: '{who} a exclu {to}', l_chief: '{to} devient chef', l_launch: 'Chantier lancé à {n}', l_rename: 'La confrérie a été renommée', l_point: '{who} : +1 point ({x})', la_blocks: 'blocs', la_blocks2: 'blocs', la_trip: 'expédition', la_harvest: 'récolte', la_challenge: 'épreuve', lots_log: 'Mes derniers lots',
      help: 'Règles', h1: 'Chaque action du jour donne 1 point, au plus {d} par jour et {w} par semaine. Les essais et l\'Auto-Dig ne comptent pas.', h2: 'Ensemble : chaque palier demande {a}, {b} puis {c} points par participant, additionnés. Il te faut au moins {x}, {y} puis {z} points à toi.', h3: 'Seul, ou si ton équipe avance peu : {a}, {b} puis {c} points à toi suffisent. Un lot par palier, jamais deux.', h4: 'Le nombre de participants est fixé au lancement. Qui part ou est exclu garde ses points et ses lots, et continue seul. La semaine va du lundi au dimanche.', h5: 'Aucun effet sur le classement, la Compagnie ou les dégâts. Les membres ne partagent ni pièces ni objets.',
      opts: 'Quitter ou dissoudre', leave: 'Quitter la confrérie', dissolve: 'Dissoudre la confrérie', ask_leave: 'Quitter {name} ? Tes points et tes lots restent à toi, et tu continues seul cette semaine.', ask_leave_chief: 'Quitter {name} ? Le plus ancien membre devient chef. Pour choisir, nomme d\'abord un autre chef. Tes points et tes lots restent à toi.', ask_dissolve: 'Dissoudre {name} pour tous ? Chacun garde ses points et ses lots, et continue seul cette semaine.', ask_exclude: 'Exclure {name} ? Ses points restent au chantier et ses lots gagnés restent à lui.', ask_transfer: 'Nommer {name} chef à ta place ?', ask_launch: 'Lancer à {n} ? Objectif final : {g} points ensemble. Ce nombre ne changera plus.', ask_solo: 'Avancer seul cette semaine ? Tu pourras rejoindre le chantier commun lundi prochain.',
      ok_create: 'Confrérie créée : invite tes amis !', ok_join: 'Bienvenue dans {name} !', ok_decline: 'Invitation refusée.', ok_asked: 'Invitation envoyée à {name}.', ok_cancel: 'Invitation annulée.', ok_leave: 'Tu as quitté la confrérie.', ok_dissolve: 'Confrérie dissoute.', ok_exclude: '{name} ne fait plus partie de la confrérie.', ok_transfer: '{name} est maintenant chef.', ok_ready: 'Tu participes !', ok_unready: 'Inscription retirée.', ok_solo: 'C\'est parti !', ok_launch: 'Chantier lancé à {n} !', ok_lot: 'Lot reçu : {x}',
      e_suspended: 'Ton compte est suspendu pour le moment.', e_no_group: 'Tu ne fais plus partie d\'une confrérie.', e_chief_only: 'Seul le chef peut faire cela pour le moment.', e_already_member: 'Tu fais déjà partie d\'une confrérie.', e_create_week: 'Tu as déjà créé plusieurs confréries cette semaine.', e_name_taken: 'Ce nom est déjà pris.', e_bad_name: 'Choisis un nom de 3 à 24 lettres ou chiffres.', e_name_reserved: 'Ce nom est réservé.', e_name_refused: 'Ce nom n\'est pas accepté.', e_unknown_user: 'Aucun joueur avec ce pseudo.', e_self: 'C\'est toi !', e_taken: 'Ce joueur a déjà une confrérie.', e_is_member: 'Ce joueur est déjà membre.', e_already_asked: 'Invitation déjà envoyée.', e_group_full: 'La confrérie est complète, invitations comprises.', e_ask_day: 'Plus d\'invitation possible aujourd\'hui.', e_unavailable: 'Impossible d\'inviter ce joueur pour le moment.', e_invite_gone: 'Cette invitation n\'est plus en attente.', e_not_member: 'Ce joueur n\'est plus membre.', e_week_chosen: 'Ton choix de la semaine est déjà fait.', e_started: 'Le chantier est déjà lancé.', e_need_two: 'Il faut au moins deux participants prêts.', e_changed: 'Le nombre de participants vient de changer : vérifie, puis relance.', e_not_due: 'Ce palier n\'est pas encore atteint.' },
    en: { title: 'My fellowship', back: 'Back', close: 'Close', loading: 'Loading…', net: 'No connection: try again.', retry: 'Try again', yes: 'Confirm', no: 'Cancel', gone: 'Former player',
      state0: 'A small shared project every week', state_inv: 'Invitations received: {n}', state_lot: 'Rewards to collect: {n}', n_invite: 'Invitation to a fellowship', n_lot: 'Project rewards to collect: {n}', n_see: 'Open My fellowship',
      inv_from: '{from} invites you · {n} members', accept: 'Join', decline: 'Decline', create: 'Create a fellowship', c_ph: 'Fellowship name', c_go: 'Create', c_note: 'Free. Up to {n} members, by invitation.',
      site: 'The fellowship\'s Lantern', site_solo: 'Your lantern', left: '{n} d left', left1: 'Last day', intro: 'Build this little work with the things you already do and earn up to {n} bundles of materials a week.', team_pts: 'Team: {a} / {b}', my_pts: 'You: {n} / {max}', all_done: 'Work completed!',
      solo_go: 'Go solo this week', join: 'I\'m in', unjoin: 'Step out', ready_n: 'Ready: {n}', ready_goal: 'Ready: {n} · final goal: {g} points together', launch: 'Start with {n}', wait_chief: 'The leader starts the project.', wait_after: 'The leader starts the project. You can do it in {t}.', need: 'At least two players must be ready.', out: 'The shared project started without you this week. You can go solo.', left_group: 'You are no longer on this project: your points now count for you alone.',
      short: '{d} d left, so {n} points at most per player. To aim for all three stages, start on Monday.', next_team: 'Take part next Monday', next_solo: 'Go solo next Monday', next_on_team: '✓ Signed up for Monday, with the fellowship', next_on_solo: '✓ Signed up for Monday, solo', next_off: 'Withdraw',
      t1: 'Lanterns', t2: 'Camp', t3: 'Work completed', t_team: '{a} points together, {b} of them yours', t_or: 'or {n} points of your own', t_solo: '{n} points', take: 'Pick a bundle', pick: 'Choose your bundle', got: 'Received: {x}', past: 'Bundles from past weeks',
      today: 'Today: {n} points to go', today1: 'Today: 1 point to go', today0: 'Today\'s points earned. More in {t}.', today_full: 'You have earned all your points for the week.', a_blocks: 'Break {n} blocks by hand', a_blocks2: 'Break {n} blocks by hand', a_trip: 'Collect the loot of an expedition', a_harvest: 'Harvest a crop', a_challenge: 'Complete a new challenge', a_done: 'done',
      members: 'Members ({a} / {b})', chief: 'Leader', me: 'you', m_ready: 'Ready', m_play: '{n} points this week', m_none: 'Not on the project', m_next: 'signed up for Monday', visit: 'Visit', visit_of: 'Visit {name}\'s village', more: 'Options for {name}', transfer: 'Make leader', exclude: 'Remove', invite: 'Invite a player', ph: 'Player name', go_invite: 'Invite', sug_none: 'No player for "{q}"', s_member: 'already a member', s_taken: 'has a fellowship', s_asked: 'invited', asked: 'Invitation sent', cancel: 'Cancel',
      trophies: 'Works completed: {n}', log: 'Log', log_none: 'Nothing yet.', l_create: '{who} created the fellowship', l_join: '{who} joined the fellowship', l_leave: '{who} left', l_exclude: '{who} removed {to}', l_chief: '{to} becomes leader', l_launch: 'Project started with {n}', l_rename: 'The fellowship was renamed', l_point: '{who}: +1 point ({x})', la_blocks: 'blocks', la_blocks2: 'blocks', la_trip: 'expedition', la_harvest: 'harvest', la_challenge: 'challenge', lots_log: 'My latest bundles',
      help: 'Rules', h1: 'Each action of the day gives 1 point, at most {d} a day and {w} a week. Trials and Auto-Dig do not count.', h2: 'Together: each stage asks for {a}, {b} then {c} points per participant, added up. You need at least {x}, {y} then {z} points of your own.', h3: 'Solo, or if your team is slow: {a}, {b} then {c} points of your own are enough. One bundle per stage, never two.', h4: 'The number of participants is fixed at the start. Anyone who leaves or is removed keeps their points and bundles and goes on solo. The week runs from Monday to Sunday.', h5: 'No effect on rankings, your Company or damage. Members share neither coins nor items.',
      opts: 'Leave or disband', leave: 'Leave the fellowship', dissolve: 'Disband the fellowship', ask_leave: 'Leave {name}? Your points and bundles stay yours, and you go on solo this week.', ask_leave_chief: 'Leave {name}? The longest-standing member becomes leader. To choose, make someone else leader first. Your points and bundles stay yours.', ask_dissolve: 'Disband {name} for everyone? Everyone keeps their points and bundles and goes on solo this week.', ask_exclude: 'Remove {name}? Their points stay on the project and the bundles they earned stay theirs.', ask_transfer: 'Make {name} leader instead of you?', ask_launch: 'Start with {n}? Final goal: {g} points together. This number will not change.', ask_solo: 'Go solo this week? You can join the shared project next Monday.',
      ok_create: 'Fellowship created: invite your friends!', ok_join: 'Welcome to {name}!', ok_decline: 'Invitation declined.', ok_asked: 'Invitation sent to {name}.', ok_cancel: 'Invitation cancelled.', ok_leave: 'You left the fellowship.', ok_dissolve: 'Fellowship disbanded.', ok_exclude: '{name} is no longer in the fellowship.', ok_transfer: '{name} is now leader.', ok_ready: 'You\'re in!', ok_unready: 'Sign-up withdrawn.', ok_solo: 'Off you go!', ok_launch: 'Project started with {n}!', ok_lot: 'Bundle received: {x}',
      e_suspended: 'Your account is suspended for now.', e_no_group: 'You are no longer in a fellowship.', e_chief_only: 'Only the leader can do this for now.', e_already_member: 'You are already in a fellowship.', e_create_week: 'You already created several fellowships this week.', e_name_taken: 'This name is taken.', e_bad_name: 'Choose a name of 3 to 24 letters or digits.', e_name_reserved: 'This name is reserved.', e_name_refused: 'This name is not accepted.', e_unknown_user: 'No player with this name.', e_self: 'That\'s you!', e_taken: 'This player already has a fellowship.', e_is_member: 'This player is already a member.', e_already_asked: 'Invitation already sent.', e_group_full: 'The fellowship is full, invitations included.', e_ask_day: 'No more invitations today.', e_unavailable: 'This player cannot be invited right now.', e_invite_gone: 'This invitation is no longer pending.', e_not_member: 'This player is no longer a member.', e_week_chosen: 'You already made your choice for this week.', e_started: 'The project has already started.', e_need_two: 'At least two players must be ready.', e_changed: 'The number of participants just changed: check, then start again.', e_not_due: 'This stage is not reached yet.' },
    nl: { title: 'Mijn genootschap', back: 'Terug', close: 'Sluiten', loading: 'Laden…', net: 'Geen verbinding: probeer opnieuw.', retry: 'Opnieuw proberen', yes: 'Bevestigen', no: 'Annuleren', gone: 'Oud-speler',
      state0: 'Elke week een klein gezamenlijk project', state_inv: 'Uitnodigingen: {n}', state_lot: 'Op te halen pakketten: {n}', n_invite: 'Uitnodiging voor een genootschap', n_lot: 'Op te halen pakketten: {n}', n_see: 'Mijn genootschap openen',
      inv_from: '{from} nodigt je uit · {n} leden', accept: 'Meedoen', decline: 'Weigeren', create: 'Genootschap oprichten', c_ph: 'Naam van het genootschap', c_go: 'Oprichten', c_note: 'Gratis. Tot {n} leden, op uitnodiging.',
      site: 'De Lantaarn van het genootschap', site_solo: 'Jouw lantaarn', left: 'Nog {n} d', left1: 'Laatste dag', intro: 'Bouw dit kleine werk met wat je al doet en verdien tot {n} pakketten materiaal per week.', team_pts: 'Team: {a} / {b}', my_pts: 'Jij: {n} / {max}', all_done: 'Werk voltooid!',
      solo_go: 'Deze week alleen', join: 'Ik doe mee', unjoin: 'Terugtrekken', ready_n: 'Klaar: {n}', ready_goal: 'Klaar: {n} · einddoel: {g} punten samen', launch: 'Starten met {n}', wait_chief: 'De leider start het project.', wait_after: 'De leider start het project. Jij kunt het over {t}.', need: 'Er moeten minstens twee spelers klaar zijn.', out: 'Het gezamenlijke project is deze week zonder jou gestart. Je kunt alleen verder.', left_group: 'Je zit niet meer in dit project: je punten tellen nu alleen voor jou.',
      short: 'Nog {d} d, dus hoogstens {n} punten per speler. Wil je alle drie de fasen, begin dan maandag.', next_team: 'Volgende maandag meedoen', next_solo: 'Volgende maandag alleen', next_on_team: '✓ Ingeschreven voor maandag, met het genootschap', next_on_solo: '✓ Ingeschreven voor maandag, alleen', next_off: 'Intrekken',
      t1: 'Lantaarns', t2: 'Kamp', t3: 'Werk voltooid', t_team: '{a} punten samen, waarvan {b} van jou', t_or: 'of {n} punten van jou alleen', t_solo: '{n} punten', take: 'Pakket kiezen', pick: 'Kies je pakket', got: 'Ontvangen: {x}', past: 'Pakketten van vorige weken',
      today: 'Vandaag: nog {n} punten', today1: 'Vandaag: nog 1 punt', today0: 'Punten van vandaag binnen. Verder over {t}.', today_full: 'Je hebt al je punten van deze week.', a_blocks: 'Hak {n} blokken met de hand', a_blocks2: 'Hak {n} blokken met de hand', a_trip: 'Haal de buit van een expeditie op', a_harvest: 'Oogst een gewas', a_challenge: 'Voltooi een nieuwe proef', a_done: 'gedaan',
      members: 'Leden ({a} / {b})', chief: 'Leider', me: 'jij', m_ready: 'Klaar', m_play: '{n} punten deze week', m_none: 'Niet in het project', m_next: 'ingeschreven voor maandag', visit: 'Bezoeken', visit_of: 'Het dorp van {name} bezoeken', more: 'Opties voor {name}', transfer: 'Leider maken', exclude: 'Verwijderen', invite: 'Speler uitnodigen', ph: 'Naam van de speler', go_invite: 'Uitnodigen', sug_none: 'Geen speler voor "{q}"', s_member: 'al lid', s_taken: 'heeft een genootschap', s_asked: 'uitgenodigd', asked: 'Uitnodiging verstuurd', cancel: 'Annuleren',
      trophies: 'Voltooide werken: {n}', log: 'Logboek', log_none: 'Nog niets.', l_create: '{who} richtte het genootschap op', l_join: '{who} werd lid', l_leave: '{who} vertrok', l_exclude: '{who} verwijderde {to}', l_chief: '{to} wordt leider', l_launch: 'Project gestart met {n}', l_rename: 'Het genootschap kreeg een nieuwe naam', l_point: '{who}: +1 punt ({x})', la_blocks: 'blokken', la_blocks2: 'blokken', la_trip: 'expeditie', la_harvest: 'oogst', la_challenge: 'proef', lots_log: 'Mijn laatste pakketten',
      help: 'Regels', h1: 'Elke actie van de dag geeft 1 punt, hoogstens {d} per dag en {w} per week. Proefversies en Auto-Dig tellen niet.', h2: 'Samen: elke fase vraagt {a}, {b} en dan {c} punten per deelnemer, opgeteld. Zelf heb je minstens {x}, {y} en dan {z} punten nodig.', h3: 'Alleen, of als je team traag is: {a}, {b} en dan {c} eigen punten volstaan. Eén pakket per fase, nooit twee.', h4: 'Het aantal deelnemers ligt vast bij de start. Wie vertrekt of verwijderd wordt, houdt punten en pakketten en gaat alleen verder. De week loopt van maandag tot zondag.', h5: 'Geen effect op klassement, Compagnie of schade. Leden delen geen munten of voorwerpen.',
      opts: 'Verlaten of opheffen', leave: 'Genootschap verlaten', dissolve: 'Genootschap opheffen', ask_leave: '{name} verlaten? Je punten en pakketten blijven van jou en je gaat deze week alleen verder.', ask_leave_chief: '{name} verlaten? Het oudste lid wordt leider. Wil je kiezen, maak dan eerst iemand anders leider. Je punten en pakketten blijven van jou.', ask_dissolve: '{name} voor iedereen opheffen? Iedereen houdt punten en pakketten en gaat deze week alleen verder.', ask_exclude: '{name} verwijderen? De punten blijven in het project en verdiende pakketten blijven van die speler.', ask_transfer: '{name} leider maken in jouw plaats?', ask_launch: 'Starten met {n}? Einddoel: {g} punten samen. Dit aantal verandert niet meer.', ask_solo: 'Deze week alleen verder? Volgende maandag kun je met het gezamenlijke project meedoen.',
      ok_create: 'Genootschap opgericht: nodig je vrienden uit!', ok_join: 'Welkom bij {name}!', ok_decline: 'Uitnodiging geweigerd.', ok_asked: 'Uitnodiging verstuurd naar {name}.', ok_cancel: 'Uitnodiging geannuleerd.', ok_leave: 'Je hebt het genootschap verlaten.', ok_dissolve: 'Genootschap opgeheven.', ok_exclude: '{name} zit niet meer in het genootschap.', ok_transfer: '{name} is nu leider.', ok_ready: 'Je doet mee!', ok_unready: 'Inschrijving ingetrokken.', ok_solo: 'Aan de slag!', ok_launch: 'Project gestart met {n}!', ok_lot: 'Pakket ontvangen: {x}',
      e_suspended: 'Je account is voorlopig geschorst.', e_no_group: 'Je zit niet meer in een genootschap.', e_chief_only: 'Dit kan voorlopig alleen de leider.', e_already_member: 'Je zit al in een genootschap.', e_create_week: 'Je hebt deze week al meerdere genootschappen opgericht.', e_name_taken: 'Deze naam is al bezet.', e_bad_name: 'Kies een naam van 3 tot 24 letters of cijfers.', e_name_reserved: 'Deze naam is voorbehouden.', e_name_refused: 'Deze naam wordt niet aanvaard.', e_unknown_user: 'Geen speler met deze naam.', e_self: 'Dat ben jij!', e_taken: 'Deze speler heeft al een genootschap.', e_is_member: 'Deze speler is al lid.', e_already_asked: 'Uitnodiging al verstuurd.', e_group_full: 'Het genootschap is vol, uitnodigingen inbegrepen.', e_ask_day: 'Vandaag geen uitnodigingen meer.', e_unavailable: 'Deze speler kan nu niet uitgenodigd worden.', e_invite_gone: 'Deze uitnodiging staat niet meer open.', e_not_member: 'Deze speler is geen lid meer.', e_week_chosen: 'Je keuze voor deze week is al gemaakt.', e_started: 'Het project is al gestart.', e_need_two: 'Er moeten minstens twee spelers klaar zijn.', e_changed: 'Het aantal deelnemers is net veranderd: controleer en start opnieuw.', e_not_due: 'Deze fase is nog niet bereikt.' },
    es: { title: 'Mi hermandad', back: 'Volver', close: 'Cerrar', loading: 'Cargando…', net: 'Sin conexión: inténtalo de nuevo.', retry: 'Reintentar', yes: 'Confirmar', no: 'Cancelar', gone: 'Antiguo jugador',
      state0: 'Un pequeño proyecto común cada semana', state_inv: 'Invitaciones recibidas: {n}', state_lot: 'Lotes por recoger: {n}', n_invite: 'Invitación a una hermandad', n_lot: 'Lotes de la obra por recoger: {n}', n_see: 'Abrir Mi hermandad',
      inv_from: '{from} te invita · {n} miembros', accept: 'Unirme', decline: 'Rechazar', create: 'Crear una hermandad', c_ph: 'Nombre de la hermandad', c_go: 'Crear', c_note: 'Gratis. Hasta {n} miembros, por invitación.',
      site: 'El Farol de la hermandad', site_solo: 'Tu farol', left: 'Quedan {n} d', left1: 'Último día', intro: 'Avanza esta pequeña obra con lo que ya haces y gana hasta {n} lotes de materiales por semana.', team_pts: 'Equipo: {a} / {b}', my_pts: 'Tú: {n} / {max}', all_done: '¡Obra terminada!',
      solo_go: 'Avanzar solo esta semana', join: 'Participo', unjoin: 'Retirarme', ready_n: 'Listos: {n}', ready_goal: 'Listos: {n} · meta final: {g} puntos juntos', launch: 'Empezar con {n}', wait_chief: 'El jefe inicia la obra.', wait_after: 'El jefe inicia la obra. Tú podrás hacerlo en {t}.', need: 'Hacen falta al menos dos participantes listos.', out: 'La obra común empezó sin ti esta semana. Puedes avanzar solo.', left_group: 'Ya no estás en esta obra: ahora tus puntos cuentan solo para ti.',
      short: 'Quedan {d} d, es decir, {n} puntos como máximo por jugador. Para las tres etapas, empieza el lunes.', next_team: 'Participar el próximo lunes', next_solo: 'Avanzar solo el próximo lunes', next_on_team: '✓ Inscrito para el lunes, con la hermandad', next_on_solo: '✓ Inscrito para el lunes, solo', next_off: 'Retirar',
      t1: 'Faroles', t2: 'Campamento', t3: 'Obra terminada', t_team: '{a} puntos juntos, {b} de ellos tuyos', t_or: 'o {n} puntos tuyos', t_solo: '{n} puntos', take: 'Elegir un lote', pick: 'Elige tu lote', got: 'Recibido: {x}', past: 'Lotes de semanas pasadas',
      today: 'Hoy: faltan {n} puntos', today1: 'Hoy: falta 1 punto', today0: 'Puntos de hoy conseguidos. Más en {t}.', today_full: 'Ya tienes todos tus puntos de la semana.', a_blocks: 'Rompe {n} bloques a mano', a_blocks2: 'Rompe {n} bloques a mano', a_trip: 'Recoge el botín de una expedición', a_harvest: 'Cosecha un cultivo', a_challenge: 'Supera un nuevo desafío', a_done: 'hecho',
      members: 'Miembros ({a} / {b})', chief: 'Jefe', me: 'tú', m_ready: 'Listo', m_play: '{n} puntos esta semana', m_none: 'Fuera de la obra', m_next: 'inscrito para el lunes', visit: 'Visitar', visit_of: 'Visitar el pueblo de {name}', more: 'Opciones para {name}', transfer: 'Nombrar jefe', exclude: 'Expulsar', invite: 'Invitar a un jugador', ph: 'Nombre del jugador', go_invite: 'Invitar', sug_none: 'Ningún jugador para «{q}»', s_member: 'ya es miembro', s_taken: 'ya tiene hermandad', s_asked: 'invitado', asked: 'Invitación enviada', cancel: 'Cancelar',
      trophies: 'Obras terminadas: {n}', log: 'Diario', log_none: 'Nada por ahora.', l_create: '{who} creó la hermandad', l_join: '{who} se unió a la hermandad', l_leave: '{who} se fue', l_exclude: '{who} expulsó a {to}', l_chief: '{to} pasa a ser jefe', l_launch: 'Obra iniciada con {n}', l_rename: 'La hermandad cambió de nombre', l_point: '{who}: +1 punto ({x})', la_blocks: 'bloques', la_blocks2: 'bloques', la_trip: 'expedición', la_harvest: 'cosecha', la_challenge: 'desafío', lots_log: 'Mis últimos lotes',
      help: 'Reglas', h1: 'Cada acción del día da 1 punto, como máximo {d} al día y {w} a la semana. Las pruebas y el Auto-Dig no cuentan.', h2: 'Juntos: cada etapa pide {a}, {b} y luego {c} puntos por participante, sumados. Necesitas al menos {x}, {y} y luego {z} puntos tuyos.', h3: 'Solo, o si tu equipo avanza poco: bastan {a}, {b} y luego {c} puntos tuyos. Un lote por etapa, nunca dos.', h4: 'El número de participantes se fija al empezar. Quien se va o es expulsado conserva sus puntos y lotes y sigue solo. La semana va de lunes a domingo.', h5: 'Sin efecto en la clasificación, la Compañía ni el daño. Los miembros no comparten monedas ni objetos.',
      opts: 'Salir o disolver', leave: 'Salir de la hermandad', dissolve: 'Disolver la hermandad', ask_leave: '¿Salir de {name}? Tus puntos y lotes siguen siendo tuyos y continúas solo esta semana.', ask_leave_chief: '¿Salir de {name}? El miembro más antiguo será el jefe. Si quieres elegir, nombra antes a otro jefe. Tus puntos y lotes siguen siendo tuyos.', ask_dissolve: '¿Disolver {name} para todos? Cada uno conserva sus puntos y lotes y sigue solo esta semana.', ask_exclude: '¿Expulsar a {name}? Sus puntos se quedan en la obra y los lotes ganados siguen siendo suyos.', ask_transfer: '¿Nombrar jefe a {name} en tu lugar?', ask_launch: '¿Empezar con {n}? Meta final: {g} puntos juntos. Este número ya no cambiará.', ask_solo: '¿Avanzar solo esta semana? Podrás unirte a la obra común el próximo lunes.',
      ok_create: 'Hermandad creada: ¡invita a tus amigos!', ok_join: '¡Bienvenido a {name}!', ok_decline: 'Invitación rechazada.', ok_asked: 'Invitación enviada a {name}.', ok_cancel: 'Invitación cancelada.', ok_leave: 'Has salido de la hermandad.', ok_dissolve: 'Hermandad disuelta.', ok_exclude: '{name} ya no está en la hermandad.', ok_transfer: '{name} es ahora jefe.', ok_ready: '¡Participas!', ok_unready: 'Inscripción retirada.', ok_solo: '¡En marcha!', ok_launch: '¡Obra iniciada con {n}!', ok_lot: 'Lote recibido: {x}',
      e_suspended: 'Tu cuenta está suspendida por ahora.', e_no_group: 'Ya no estás en una hermandad.', e_chief_only: 'Por ahora solo el jefe puede hacerlo.', e_already_member: 'Ya estás en una hermandad.', e_create_week: 'Ya has creado varias hermandades esta semana.', e_name_taken: 'Ese nombre ya está en uso.', e_bad_name: 'Elige un nombre de 3 a 24 letras o cifras.', e_name_reserved: 'Ese nombre está reservado.', e_name_refused: 'Ese nombre no se acepta.', e_unknown_user: 'Ningún jugador con ese nombre.', e_self: '¡Eres tú!', e_taken: 'Ese jugador ya tiene hermandad.', e_is_member: 'Ese jugador ya es miembro.', e_already_asked: 'Invitación ya enviada.', e_group_full: 'La hermandad está completa, invitaciones incluidas.', e_ask_day: 'No quedan invitaciones por hoy.', e_unavailable: 'No se puede invitar a ese jugador por ahora.', e_invite_gone: 'Esa invitación ya no está pendiente.', e_not_member: 'Ese jugador ya no es miembro.', e_week_chosen: 'Ya has elegido para esta semana.', e_started: 'La obra ya ha empezado.', e_need_two: 'Hacen falta al menos dos participantes listos.', e_changed: 'El número de participantes acaba de cambiar: revísalo y vuelve a empezar.', e_not_due: 'Esa etapa aún no se ha alcanzado.' },
    it: { title: 'La mia confraternita', back: 'Indietro', close: 'Chiudi', loading: 'Caricamento…', net: 'Nessuna connessione: riprova.', retry: 'Riprova', yes: 'Conferma', no: 'Annulla', gone: 'Ex giocatore',
      state0: 'Un piccolo progetto comune ogni settimana', state_inv: 'Inviti ricevuti: {n}', state_lot: 'Lotti da ritirare: {n}', n_invite: 'Invito in una confraternita', n_lot: 'Lotti del cantiere da ritirare: {n}', n_see: 'Apri La mia confraternita',
      inv_from: '{from} ti invita · {n} membri', accept: 'Unisciti', decline: 'Rifiuta', create: 'Crea una confraternita', c_ph: 'Nome della confraternita', c_go: 'Crea', c_note: 'Gratis. Fino a {n} membri, su invito.',
      site: 'La Lanterna della confraternita', site_solo: 'La tua lanterna', left: 'Ancora {n} g', left1: 'Ultimo giorno', intro: 'Fai avanzare questa piccola opera con ciò che fai già e ottieni fino a {n} lotti di materiali a settimana.', team_pts: 'Squadra: {a} / {b}', my_pts: 'Tu: {n} / {max}', all_done: 'Opera completata!',
      solo_go: 'Da solo questa settimana', join: 'Partecipo', unjoin: 'Mi ritiro', ready_n: 'Pronti: {n}', ready_goal: 'Pronti: {n} · obiettivo finale: {g} punti insieme', launch: 'Inizia in {n}', wait_chief: 'Il capo avvia il cantiere.', wait_after: 'Il capo avvia il cantiere. Tu potrai farlo tra {t}.', need: 'Servono almeno due partecipanti pronti.', out: 'Il cantiere comune è partito senza di te questa settimana. Puoi avanzare da solo.', left_group: 'Non sei più in questo cantiere: ora i tuoi punti contano solo per te.',
      short: 'Restano {d} g, quindi al massimo {n} punti a testa. Per puntare a tutte e tre le tappe, inizia lunedì.', next_team: 'Partecipa lunedì prossimo', next_solo: 'Da solo lunedì prossimo', next_on_team: '✓ Iscritto per lunedì, con la confraternita', next_on_solo: '✓ Iscritto per lunedì, da solo', next_off: 'Ritira',
      t1: 'Lanterne', t2: 'Accampamento', t3: 'Opera completata', t_team: '{a} punti insieme, di cui {b} tuoi', t_or: 'oppure {n} punti tuoi', t_solo: '{n} punti', take: 'Scegli un lotto', pick: 'Scegli il tuo lotto', got: 'Ricevuto: {x}', past: 'Lotti delle settimane passate',
      today: 'Oggi: ancora {n} punti', today1: 'Oggi: ancora 1 punto', today0: 'Punti di oggi ottenuti. Si continua tra {t}.', today_full: 'Hai ottenuto tutti i punti della settimana.', a_blocks: 'Rompi {n} blocchi a mano', a_blocks2: 'Rompi {n} blocchi a mano', a_trip: 'Ritira il bottino di una spedizione', a_harvest: 'Raccogli una coltura', a_challenge: 'Supera una nuova prova', a_done: 'fatto',
      members: 'Membri ({a} / {b})', chief: 'Capo', me: 'tu', m_ready: 'Pronto', m_play: '{n} punti questa settimana', m_none: 'Non nel cantiere', m_next: 'iscritto per lunedì', visit: 'Visita', visit_of: 'Visita il villaggio di {name}', more: 'Opzioni per {name}', transfer: 'Nomina capo', exclude: 'Escludi', invite: 'Invita un giocatore', ph: 'Nome del giocatore', go_invite: 'Invita', sug_none: 'Nessun giocatore per «{q}»', s_member: 'già membro', s_taken: 'ha già una confraternita', s_asked: 'invitato', asked: 'Invito inviato', cancel: 'Annulla',
      trophies: 'Opere completate: {n}', log: 'Diario', log_none: 'Ancora niente.', l_create: '{who} ha creato la confraternita', l_join: '{who} si è unito alla confraternita', l_leave: '{who} è uscito', l_exclude: '{who} ha escluso {to}', l_chief: '{to} diventa capo', l_launch: 'Cantiere avviato in {n}', l_rename: 'La confraternita ha cambiato nome', l_point: '{who}: +1 punto ({x})', la_blocks: 'blocchi', la_blocks2: 'blocchi', la_trip: 'spedizione', la_harvest: 'raccolto', la_challenge: 'prova', lots_log: 'I miei ultimi lotti',
      help: 'Regole', h1: 'Ogni azione del giorno dà 1 punto, al massimo {d} al giorno e {w} a settimana. Le prove gratuite e l\'Auto-Dig non contano.', h2: 'Insieme: ogni tappa richiede {a}, {b} e poi {c} punti per partecipante, sommati. Te ne servono almeno {x}, {y} e poi {z} tuoi.', h3: 'Da solo, o se la squadra avanza poco: bastano {a}, {b} e poi {c} punti tuoi. Un lotto per tappa, mai due.', h4: 'Il numero di partecipanti è fissato all\'avvio. Chi esce o viene escluso conserva punti e lotti e continua da solo. La settimana va da lunedì a domenica.', h5: 'Nessun effetto su classifica, Compagnia o danni. I membri non condividono monete né oggetti.',
      opts: 'Esci o sciogli', leave: 'Esci dalla confraternita', dissolve: 'Sciogli la confraternita', ask_leave: 'Uscire da {name}? Punti e lotti restano tuoi e continui da solo questa settimana.', ask_leave_chief: 'Uscire da {name}? Il membro più anziano diventa capo. Per scegliere, nomina prima un altro capo. Punti e lotti restano tuoi.', ask_dissolve: 'Sciogliere {name} per tutti? Ognuno conserva punti e lotti e continua da solo questa settimana.', ask_exclude: 'Escludere {name}? I suoi punti restano al cantiere e i lotti ottenuti restano suoi.', ask_transfer: 'Nominare {name} capo al posto tuo?', ask_launch: 'Iniziare in {n}? Obiettivo finale: {g} punti insieme. Questo numero non cambierà più.', ask_solo: 'Da solo questa settimana? Potrai unirti al cantiere comune lunedì prossimo.',
      ok_create: 'Confraternita creata: invita i tuoi amici!', ok_join: 'Benvenuto in {name}!', ok_decline: 'Invito rifiutato.', ok_asked: 'Invito inviato a {name}.', ok_cancel: 'Invito annullato.', ok_leave: 'Hai lasciato la confraternita.', ok_dissolve: 'Confraternita sciolta.', ok_exclude: '{name} non fa più parte della confraternita.', ok_transfer: '{name} è ora capo.', ok_ready: 'Partecipi!', ok_unready: 'Iscrizione ritirata.', ok_solo: 'Si parte!', ok_launch: 'Cantiere avviato in {n}!', ok_lot: 'Lotto ricevuto: {x}',
      e_suspended: 'Il tuo account è sospeso per ora.', e_no_group: 'Non fai più parte di una confraternita.', e_chief_only: 'Per ora può farlo solo il capo.', e_already_member: 'Fai già parte di una confraternita.', e_create_week: 'Hai già creato diverse confraternite questa settimana.', e_name_taken: 'Questo nome è già in uso.', e_bad_name: 'Scegli un nome da 3 a 24 lettere o cifre.', e_name_reserved: 'Questo nome è riservato.', e_name_refused: 'Questo nome non è accettato.', e_unknown_user: 'Nessun giocatore con questo nome.', e_self: 'Sei tu!', e_taken: 'Questo giocatore ha già una confraternita.', e_is_member: 'Questo giocatore è già membro.', e_already_asked: 'Invito già inviato.', e_group_full: 'La confraternita è al completo, inviti compresi.', e_ask_day: 'Nessun altro invito per oggi.', e_unavailable: 'Impossibile invitare questo giocatore per ora.', e_invite_gone: 'Questo invito non è più in attesa.', e_not_member: 'Questo giocatore non è più membro.', e_week_chosen: 'Hai già scelto per questa settimana.', e_started: 'Il cantiere è già avviato.', e_need_two: 'Servono almeno due partecipanti pronti.', e_changed: 'Il numero di partecipanti è appena cambiato: controlla e riprova.', e_not_due: 'Questa tappa non è ancora raggiunta.' },
  };
  const TRIAL = {
    fr: { open: 'Essayer une semaine de confrérie (1 min)', title: 'Une semaine de confrérie', sim: 'Les autres membres sont simulés. Une semaine entière en quelques appuis.', s1: 'Seul', s2: 'À 2', s4: 'À 4', day: 'Jour {a} / {b}', next: 'Jour suivant', mates: 'Points : toi {n} · {list}', act: '{x} (+1)', end: 'Semaine terminée. Points gagnés : {n}.' },
    en: { open: 'Try a fellowship week (1 min)', title: 'A fellowship week', sim: 'The other members are simulated. A whole week in a few taps.', s1: 'Solo', s2: 'With 2', s4: 'With 4', day: 'Day {a} / {b}', next: 'Next day', mates: 'Points: you {n} · {list}', act: '{x} (+1)', end: 'Week over. Points earned: {n}.' },
    nl: { open: 'Probeer een week genootschap (1 min)', title: 'Een week genootschap', sim: 'De andere leden zijn gesimuleerd. Een hele week in een paar tikken.', s1: 'Alleen', s2: 'Met 2', s4: 'Met 4', day: 'Dag {a} / {b}', next: 'Volgende dag', mates: 'Punten: jij {n} · {list}', act: '{x} (+1)', end: 'Week voorbij. Verdiende punten: {n}.' },
    es: { open: 'Probar una semana de hermandad (1 min)', title: 'Una semana de hermandad', sim: 'Los demás miembros son simulados. Una semana entera en pocos toques.', s1: 'Solo', s2: 'Con 2', s4: 'Con 4', day: 'Día {a} / {b}', next: 'Día siguiente', mates: 'Puntos: tú {n} · {list}', act: '{x} (+1)', end: 'Semana terminada. Puntos conseguidos: {n}.' },
    it: { open: 'Prova una settimana di confraternita (1 min)', title: 'Una settimana di confraternita', sim: 'Gli altri membri sono simulati. Una settimana intera in pochi tocchi.', s1: 'Da solo', s2: 'In 2', s4: 'In 4', day: 'Giorno {a} / {b}', next: 'Giorno dopo', mates: 'Punti: tu {n} · {list}', act: '{x} (+1)', end: 'Settimana finita. Punti ottenuti: {n}.' },
  };
  const tr = Q.translator(TXT), tt = Q.translator(TRIAL);
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn, k, aria) => { const b = el('button', cls, text); b.type = 'button'; if (k) b.dataset.k = k; if (aria) b.setAttribute('aria-label', aria); b.addEventListener('click', fn); return b; };
  const dur = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : m ? `${m} min` : `${s} s`; };
  const day = at => { try { return new Date(at).toLocaleDateString(lang(), { day: 'numeric', month: 'short' }); } catch (_) { return ''; } };
  const errText = r => (r && r.data && (TXT.fr[`e_${r.data.code}`] ? tr(`e_${r.data.code}`) : r.data.error)) || tr('net');

  // ── Objets : noms et images du serveur, blocs du catalogue du jeu ──
  const block = id => { try { return typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; } catch (_) { return null; } };
  const itemName = (items, id) => { const n = items && items[id] && items[id].names; if (n) return n[lang()] || n.en || n.fr; const b = block(id); return b ? Blocks.displayName(b) : id; };
  function itemIcon(items, id) {
    const s = el('span', 'fyd-ico'), it = items && items[id]; s.setAttribute('aria-hidden', 'true');
    if (it && it.image) { const i = el('img'); i.alt = ''; i.src = it.image; s.appendChild(i); } else if (it) s.textContent = it.icon || ''; else { const b = block(id); try { IconLibrary.render(s, b); } catch (_) { s.textContent = (b && b.icon) || ''; } }
    return s;
  }
  const lotText = (items, l) => `${l.qty} × ${itemName(items, l.item)}`;

  // ── Morceaux communs au vrai jeu et à l'essai ──
  function picture(stage) { const im = el('img', `bh-pic${stage ? '' : ' is-off'}`); im.alt = ''; im.src = `${DIR}chantier-${Math.max(1, stage)}.webp`; im.width = im.height = 112; im.draggable = false; return im; }
  /** Barre à trois repères. */
  function bar(points, goals) {
    const b = el('div', 'bh-bar'), f = el('span', 'bh-fill'), max = goals[2]; b.setAttribute('role', 'progressbar'); b.setAttribute('aria-valuemin', '0'); b.setAttribute('aria-valuemax', String(max)); b.setAttribute('aria-valuenow', String(Math.min(points, max)));
    f.style.width = `${Math.min(100, points / max * 100)}%`; b.appendChild(f);
    for (const g of goals.slice(0, 2)) { const t = el('i', points >= g ? 'is-on' : null); t.style.left = `${g / max * 100}%`; b.appendChild(t); }
    return b;
  }
  /** Les trois paliers ; `take(tier, item)` prend un lot. `ctx.pick` = palier dont le choix est ouvert. */
  function tierList(v, ctx) {
    const ul = el('ul', 'bh-tiers'); let main = !ctx.main;
    for (const t of v.tiers) {
      const li = el('li', `bh-tier${t.claimed ? ' is-got' : t.due ? ' is-due' : ''}`), txt = el('div', 'fr-who'); li.dataset.tier = t.tier;
      txt.append(el('b', null, `${t.tier}. ${tr(`t${t.tier}`)}`), el('small', null, t.claimed ? tr('got', { x: lotText(ctx.items, t.claimed) }) : t.need != null ? tr('t_team', { a: t.need, b: t.min }) : tr('t_solo', { n: t.solo })));
      if (!t.claimed && !t.due && t.need != null) txt.appendChild(el('small', null, tr('t_or', { n: t.solo })));
      li.appendChild(txt);
      if (t.claimed) li.appendChild(el('span', 'bh-ok', '✓'));
      else if (t.due && ctx.pick !== `${ctx.week}:${t.tier}`) { li.appendChild(btn('btn btn-primary', tr('take'), () => ctx.choose(`${ctx.week}:${t.tier}`), main ? 'main' : `take-${t.tier}`, `${tr('take')} : ${tr(`t${t.tier}`)}`)); main = false; }
      else if (t.due) li.appendChild(lots(ctx.lots, ctx.items, l => ctx.take(t.tier, l.item)));
      ul.appendChild(li);
    }
    return ul;
  }
  function lots(list, items, fn) {
    const d = el('div', 'bh-lots'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', tr('pick'));
    list.forEach((l, i) => { const b = btn('btn btn-primary bh-lot', '', () => fn(l), i ? `lot-${l.item}` : 'main', lotText(items, l)); b.append(itemIcon(items, l.item), el('b', null, String(l.qty)), el('span', null, itemName(items, l.item))); d.appendChild(b); });
    return d;
  }
  const actText = (a, r) => tr(`a_${a}`, { n: r[a] });

  // ── Fenêtre ──
  let root = null, body = null, opener = null, onClose = null, st = null, sum = null, msg = null, busy = false, ask = null, more = null, pick = null, form = false, pop = null;
  const opened = new Set();
  const api = async (m, path, b) => { try { return await _apiFetch(m, `${API}${path}`, b); } catch (_) { return null; } };
  const lotsDue = s => s.dues.length + (s.play && s.play.tiers ? s.play.tiers.filter(t => t.due && !t.claimed).length : 0);
  const setSum = s => { sum = s ? { name: s.group && s.group.name, invites: s.invites.length, lots: lotsDue(s), play: s.play } : null; };

  async function open(opts = {}) {
    if (root) return;
    opener = document.activeElement; onClose = opts.onClose || null; st = null; msg = null; ask = null; more = null; pick = null; form = false; pop = null; inv = null; opened.clear();
    root = el('div', 'wc-modal fr-modal bh-modal'); root.id = 'brotherhood-modal';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'brotherhood-title'); root.addEventListener('keydown', keys);
    body = el('div', 'wc-box fr-box bh-box'); root.appendChild(body); document.body.appendChild(root); document.addEventListener('visibilitychange', wake);
    render(); await load();
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('prof:brotherhood');
  }
  function close() {
    if (!root) return;
    document.removeEventListener('visibilitychange', wake); root.remove(); root = null; body = null; inv = null;
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    if (onClose) onClose();
  }
  const wake = () => { if (!document.hidden && root && !busy && st) load(); };
  async function load() {
    const r = await api('GET', ''); if (!root || busy) return;
    if (r && r.ok) { st = r.data; setSum(st); if (msg && msg.kind === 'err') msg = null; } else msg = { kind: 'err', text: errText(r) };
    render();
  }
  function up() { if (ask) { ask = null; render(); return; } if (form) { form = false; render(); return; } if (pick) { pick = null; render(); return; } close(); }
  function keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); up(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button:not(:disabled), summary, input')].filter(x => x.getClientRects().length), a = f[0], z = f[f.length - 1]; if (!a) return;
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  /** Une action : la réponse apporte l'état à jour ; un refus relit l'état (il a changé ailleurs). */
  async function act(path, b, okText) {
    if (busy) return false;
    busy = true; msg = null; pop = null;
    const r = await api('POST', path, b); busy = false; if (!root) return false;
    const ok = !!(r && r.ok);
    if (ok) { st = r.data.brotherhood; setSum(st); ask = null; more = null; pick = null; form = false; msg = { kind: 'ok', text: typeof okText === 'function' ? okText(r.data.result) : okText }; if (path === '/claim') pop = `${b.week}:${b.tier}`; if (path === '/launch' || path === '/solo') pop = 'site'; }
    else { msg = { kind: 'err', text: errText(r) }; if (r && r.data && r.data.code) { const m = msg; ask = null; const g = await api('GET', ''); if (!root) return false; if (g && g.ok) { st = g.data; setSum(st); } msg = m; } }
    render(); if (root) root.scrollTop = 0;
    return ok;
  }
  function render() {
    if (!root) return;
    const a = document.activeElement, kept = a && root.contains(a) ? a.dataset.k : null, scroll = root.scrollTop;
    body.textContent = '';
    const h = el('header', 'wc-head'), t = el('h2', null, st && st.group ? st.group.name : tr('title')), m = el('p', `fr-msg${msg ? ` is-${msg.kind}` : ' is-empty'}`, msg ? msg.text : ''); t.id = 'brotherhood-title'; m.setAttribute('role', 'status');
    h.append(t, btn('wc-close', '✕', close, 'close', tr('close'))); body.append(h, m);
    if (st) draw(); else body.appendChild(msg ? btn('btn btn-primary wc-go', tr('retry'), () => { msg = null; render(); load(); }, 'main') : el('p', 'wc-note', tr('loading')));
    root.scrollTop = scroll;
    const want = kept && body.querySelector(`[data-k="${CSS.escape(kept)}"]:not(:disabled)`);
    (want || body.querySelector('[data-k="main"]:not(:disabled)') || body.querySelector('[data-k="close"]')).focus({ preventScroll: true });
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
  }

  const sect = text => body.appendChild(el('h3', 'fr-h', text));
  function fold(id, label, fill) {
    const d = el('details', 'fr-fold'), s = el('summary', null, label); s.dataset.k = `f-${id}`; d.open = opened.has(id);
    d.addEventListener('toggle', () => { if (d.open) opened.add(id); else opened.delete(id); }); d.appendChild(s); fill(d); body.appendChild(d);
  }
  const para = (box, cls, text) => { const p = el('p', cls, text); box.appendChild(p); return p; };
  /** Confirmation en place : phrase, oui, non. */
  function confirmBox(box, text, yes) { const d = el('div', 'fr-opts'); d.append(el('p', 'fr-note', text), btn('btn btn-primary', tr('yes'), yes, 'yes'), btn('btn btn-secondary', tr('no'), () => { ask = null; render(); }, 'no')); box.appendChild(d); }
  const askFor = k => { ask = k; msg = null; render(); const y = body.querySelector('[data-k="yes"]'); if (y) y.focus(); };

  function draw() {
    for (const i of st.invites) {
      const c = el('section', 'fr-site is-helped'); c.append(el('b', null, i.name), el('small', 'fr-note', tr('inv_from', { from: i.from, n: i.members }))); const a = el('div', 'fr-acts');
      a.append(btn('btn btn-primary', tr('accept'), () => act('/accept', { id: i.id }, tr('ok_join', { name: i.name })), i === st.invites[0] ? 'main' : `acc-${i.id}`, `${tr('accept')} : ${i.name}`), btn('btn btn-secondary', tr('decline'), () => act('/decline', { id: i.id }, tr('ok_decline')), `dec-${i.id}`, `${tr('decline')} : ${i.name}`)); c.appendChild(a); body.appendChild(c);
    }
    if (st.dues.length) {
      sect(tr('past'));
      for (const d of st.dues) { const c = el('section', 'fr-site'), k = `${d.week}:${d.tier}`; c.appendChild(el('b', null, `${tr(`t${d.tier}`)} · ${day(`${d.week}T12:00:00Z`)}`)); c.appendChild(pick === k ? lots(d.lots, st.items, l => takeLot(d.week, d.tier, l.item)) : btn('btn btn-primary', tr('take'), () => { pick = k; render(); }, `past-${k}`)); body.appendChild(c); }
    }
    drawSite(); drawNext();
    if (st.group) drawMembers();
    fold('rules', `ⓘ ${tr('help')}`, d => { const r = st.rules; for (const p of [tr('h1', { d: r.perDay, w: r.perWeek }), tr('h2', { a: r.team[0], b: r.team[1], c: r.team[2], x: r.mins[0], y: r.mins[1], z: r.mins[2] }), tr('h3', { a: r.solo[0], b: r.solo[1], c: r.solo[2] }), tr('h4'), tr('h5')]) para(d, 'fr-note', p); });
    if (st.group || st.history.length) fold('log', tr('log'), drawLog);
    if (st.group) fold('opts', tr('opts'), d => {
      const g = st.group, box = el('div', 'fr-opts'); d.appendChild(box);
      if (ask === 'leave') confirmBox(d, tr(g.chief && g.members.length > 1 ? 'ask_leave_chief' : 'ask_leave', { name: g.name }), () => act('/leave', {}, tr('ok_leave')));
      else if (ask === 'dissolve') confirmBox(d, tr('ask_dissolve', { name: g.name }), () => act('/dissolve', {}, tr('ok_dissolve')));
      else { box.appendChild(btn('btn btn-secondary', tr('leave'), () => askFor('leave'), 'leave')); if (g.chief) box.appendChild(btn('btn btn-secondary', tr('dissolve'), () => askFor('dissolve'), 'dissolve')); }
    });
  }
  const takeLot = (week, tier, item) => act('/claim', { week, tier, item }, r => tr('ok_lot', { x: lotText(st.items, r) }));

  // ── Chantier de la semaine ──
  function drawSite() {
    const g = st.group, p = st.play, live = p && p.active, team = live && p.team, w = st.week, r = st.rules, c = el('section', `fr-site bh-site${pop === 'site' ? ' is-new' : ''}`); body.appendChild(c);
    const shown = team && p.inGroup ? team : null, top = el('div', 'bh-top'), txt = el('div', 'fr-who'), stage = shown ? shown.stage : live ? p.stage : 0; top.append(picture(stage), txt); c.appendChild(top);
    txt.append(el('b', null, tr(shown || (g && !live) ? 'site' : 'site_solo')), el('small', null, w.daysLeft > 1 ? tr('left', { n: w.daysLeft }) : tr('left1')));
    if (live) {
      if (shown) txt.appendChild(el('span', 'bh-n', tr('team_pts', { a: shown.points, b: shown.goals[Math.min(2, shown.stage)] })));
      txt.appendChild(el('span', 'bh-n', tr('my_pts', { n: p.points, max: r.perWeek }))); if (stage === 3) txt.appendChild(el('span', 'bh-done', tr('all_done')));
      c.appendChild(shown ? bar(shown.points, shown.goals) : bar(p.points, r.solo));
      if (p.mode === 'team' && !p.inGroup) para(c, 'fr-note', tr('left_group'));
      today(c); c.appendChild(tierList(p, { week: w.key, lots: r.lots, items: st.items, pick, main: !!st.invites.length, choose: k => { pick = k; render(); }, take: (t, item) => takeLot(w.key, t, item) }));
      if (pop && pop.startsWith(w.key)) { const li = c.querySelector(`[data-tier="${pop.split(':')[1]}"]`); if (li) li.classList.add('is-new'); }
      return;
    }
    if (!g) {
      para(c, 'fr-note', tr('intro', { n: r.solo.length }));
      if (form) { nameForm(c); return; }
      if (!st.suspended) { c.append(btn('btn btn-primary wc-go', tr('create'), () => { form = true; msg = null; render(); const i = body.querySelector('[data-k="name"]'); if (i) i.focus(); }, st.invites.length ? 'create' : 'main'), soloBtn()); para(c, 'fr-note', tr('c_note', { n: st.limits.max })); }
      if (ask === 'solo') confirmBox(c, tr('ask_solo'), soloGo); else shortNote(c);
      return;
    }
    if (g.site) { para(c, 'fr-note', tr('out')); c.append(bar(g.site.points, g.site.goals), soloBtn(true)); shortNote(c); return; }
    const l = g.launch, ready = !!(p && p.mode === 'team');
    para(c, 'bh-n', l.ready > 1 ? tr('ready_goal', { n: l.ready, g: l.ready * r.team[2] }) : tr('ready_n', { n: l.ready }));
    if (ask === 'launch') { confirmBox(c, tr('ask_launch', { n: l.ready, g: l.ready * r.team[2] }), () => act('/launch', { expected: l.ready }, x => tr('ok_launch', { n: x.n }))); shortNote(c); return; }
    if (ask === 'solo') { confirmBox(c, tr('ask_solo'), soloGo); return; }
    if (!ready) c.appendChild(btn('btn btn-primary wc-go', tr('join'), () => act('/ready', {}, tr('ok_ready')), 'main'));
    if (l.can) c.appendChild(btn(`btn ${ready ? 'btn-primary' : 'btn-secondary'} wc-go`, tr('launch', { n: l.ready }), () => askFor('launch'), ready ? 'main' : 'launch'));
    else if (ready) para(c, 'fr-note', l.ready < 2 ? tr('need') : l.from > st.now ? tr('wait_after', { t: dur(l.from - st.now) }) : tr('wait_chief'));
    const a = el('div', 'fr-opts'); if (ready) a.appendChild(btn('btn btn-secondary', tr('unjoin'), () => act('/unready', {}, tr('ok_unready')), 'unready')); a.appendChild(soloBtn()); c.appendChild(a); shortNote(c);
  }
  const soloGo = () => act('/solo', {}, tr('ok_solo'));
  /** Seul : confirmation seulement quand un chantier commun reste possible. */
  const soloBtn = direct => btn('btn btn-secondary', tr('solo_go'), () => (direct ? soloGo() : askFor('solo')), 'solo');
  function shortNote(c) { if (st.room < st.rules.solo[2]) para(c, 'fr-note', tr('short', { d: st.week.daysLeft, n: st.room })); }
  function nameForm(c) {
    const f = el('form', 'fr-line'), i = el('input'); i.type = 'text'; i.maxLength = 24; i.placeholder = tr('c_ph'); i.setAttribute('aria-label', tr('c_ph')); i.autocomplete = 'off'; i.dataset.k = 'name'; i.value = typeof form === 'string' ? form : '';
    i.addEventListener('input', () => { form = i.value || true; }); const go = el('button', 'btn btn-primary', tr('c_go')); go.type = 'submit'; go.dataset.k = 'name-go'; f.append(i, go);
    f.addEventListener('submit', e => { e.preventDefault(); act('/create', { name: i.value.trim() }, tr('ok_create')); });
    const no = btn('btn btn-secondary', tr('no'), () => { form = false; render(); }, 'name-no'); no.dataset.navBack = ''; c.append(f, no);
  }
  function today(c) {
    const d = st.today, r = st.rules, full = st.play.points >= r.perWeek; para(c, 'bh-today', full ? tr('today_full') : !d.left ? tr('today0', { t: dur(d.resetMs) }) : d.left === 1 ? tr('today1') : tr('today', { n: d.left }));
    if (full || !d.left) return;
    const ul = el('ul', 'bh-acts'); for (const a of d.actions) { const done = d.done.includes(a), li = el('li', done ? 'is-done' : null), mark = el('span', 'bh-mark', done ? '✓' : ''); mark.setAttribute('aria-hidden', 'true'); li.append(mark, el('span', null, actText(a, r))); if (done) li.appendChild(el('span', 'sr-only', ` (${tr('a_done')})`)); else if (r[a]) li.appendChild(el('small', null, `${Math.min(d.blocks, r[a])} / ${r[a]}`)); ul.appendChild(li); } c.appendChild(ul);
  }
  function drawNext() {
    const n = st.next, d = el('div', 'bh-next');
    if (n) d.append(el('span', null, tr(`next_on_${n.mode}`)), btn('btn btn-secondary', tr('next_off'), () => act('/unready', { when: 'next' }, tr('ok_unready')), 'next-off'));
    else if (st.suspended) return;
    else { if (st.group) d.appendChild(btn('btn btn-secondary', tr('next_team'), () => act('/ready', { when: 'next' }, tr('ok_ready')), 'next-team')); if (!st.group || (st.play && st.play.mode === 'solo')) d.appendChild(btn('btn btn-secondary', tr('next_solo'), () => act('/solo', { when: 'next' }, tr('next_on_solo')), 'next-solo')); if (!st.group && !st.play) return; }
    body.appendChild(d);
  }

  // ── Membres ──
  function drawMembers() {
    const g = st.group; sect(tr('members', { a: g.members.length, b: g.max })); if (g.trophies) para(body, 'bh-trophy', `🏮 ${tr('trophies', { n: g.trophies })}`);
    const ul = el('ul', 'fr-list'); body.appendChild(ul);
    for (const m of g.members) {
      const li = el('li', 'fr-row'), w = el('div', 'fr-who'), a = el('div', 'fr-acts'), tags = [m.chief && tr('chief'), m.me && tr('me')].filter(Boolean).join(', '); w.append(el('b', null, `${m.username}${tags ? ` (${tags})` : ''}`), el('small', null, [m.playing || m.points ? tr('m_play', { n: m.points }) : m.ready ? tr('m_ready') : tr('m_none'), m.next && tr('m_next')].filter(Boolean).join(' · ')));
      if (m.friend && typeof DigFriends !== 'undefined') a.appendChild(btn('btn btn-secondary', tr('visit'), () => { close(); DigFriends.open({ visit: m.username }); }, `vis-${m.username}`, tr('visit_of', { name: m.username })));
      if (g.chief && !m.me) { const x = btn('btn btn-secondary fr-more', '⋯', () => { more = more === m.username ? null : m.username; ask = null; render(); }, `more-${m.username}`, tr('more', { name: m.username })); x.setAttribute('aria-expanded', String(more === m.username)); a.appendChild(x); }
      li.append(w, a); ul.appendChild(li); if (more !== m.username) continue;
      const k = ask === 'transfer' || ask === 'exclude' ? ask : null;
      if (k) confirmBox(li, tr(`ask_${k}`, { name: m.username }), () => act(`/${k}`, { username: m.username }, tr(`ok_${k}`, { name: m.username }))); else { const o = el('div', 'fr-opts'); for (const q of ['transfer', 'exclude']) o.appendChild(btn('btn btn-secondary', tr(q), () => askFor(q), `o-${q}`)); li.appendChild(o); }
    }
    for (const i of g.invites) { const li = el('li', 'fr-row'), w = el('div', 'fr-who'); w.append(el('b', null, i.username), el('small', null, tr('asked'))); li.append(w, btn('btn btn-secondary', tr('cancel'), () => act('/cancel', { username: i.username }, tr('ok_cancel')), `can-${i.username}`, `${tr('cancel')} : ${i.username}`)); ul.appendChild(li); }
    if (g.chief && g.members.length + g.invites.length < g.max && !st.suspended) { sect(tr('invite')); body.appendChild(inviteField()); }
  }
  // Un seul champ gardé d'un rendu à l'autre ; choisir une suggestion le remplit, « Inviter » envoie.
  let inv = null;
  function inviteField() {
    if (!inv) {
      const box = el('div', 'fr-invite'), f = el('form', 'fr-line'), input = el('input'), list = el('div', 'bh-sugs'), note = el('p', 'fr-note'), send = el('button', 'btn btn-primary'); send.type = 'submit'; send.dataset.k = 'invite'; note.setAttribute('role', 'status');
      input.type = 'text'; input.maxLength = 40; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('autocapitalize', 'none'); input.dataset.k = 'who'; input.enterKeyHint = 'send'; inv = { box, input, list, note, send, seq: 0, timer: 0 };
      const me = inv; input.addEventListener('input', () => {
        clearTimeout(me.timer); const seq = ++me.seq, q = input.value.trim(); if (q.length < 2) { list.textContent = ''; note.textContent = ''; return; }
        me.timer = setTimeout(async () => {
          const r = await api('GET', `/search?q=${encodeURIComponent(q)}`); if (inv !== me || seq !== me.seq) return; const l = (r && r.ok && r.data.players) || []; list.textContent = ''; note.textContent = !r || !r.ok ? errText(r) : l.length ? '' : tr('sug_none', { q });
          for (const p of l) { const b = btn('btn btn-secondary', '', () => { input.value = p.username; list.textContent = ''; send.focus(); }, `sug-${p.username}`); b.appendChild(el('span', null, p.username)); if (p.status) { b.disabled = true; b.appendChild(el('small', null, tr(`s_${p.status}`))); } list.appendChild(b); }
        }, 250);
      });
      f.addEventListener('submit', async e => { e.preventDefault(); clearTimeout(me.timer); me.seq++; list.textContent = ''; note.textContent = ''; const name = input.value.trim(); if (!name) { input.focus(); return; } if (await act('/invite', { username: name }, tr('ok_asked', { name }))) input.value = ''; });
      f.append(input, send); box.append(f, list, note);
    }
    inv.input.placeholder = tr('ph'); inv.input.setAttribute('aria-label', tr('ph')); inv.send.textContent = tr('go_invite');
    return inv.box;
  }
  function drawLog(d) {
    const add = (title, small, right) => { const li = el('li'), a = el('div'); a.append(el('b', null, title), el('small', null, small)); li.appendChild(a); if (right) li.appendChild(right); return li; };
    if (st.group) { const ul = el('ul', 'fr-log'); for (const l of st.group.log) ul.appendChild(add(tr(`l_${l.kind}`, { who: l.who || tr('gone'), to: l.to || tr('gone'), n: l.n, x: l.action ? tr(`la_${l.action}`) : '' }), day(l.at))); d.appendChild(st.group.log.length ? ul : el('p', 'fr-note', tr('log_none'))); }
    if (st.history.length) { d.appendChild(el('h3', 'fr-h', tr('lots_log'))); const ul = el('ul', 'fr-log'); for (const h of st.history) ul.appendChild(add(lotText(st.items, h), `${tr(`t${h.tier}`)} · ${day(h.at)}`)); d.appendChild(ul); if (st.solos) d.appendChild(el('p', 'fr-note', tr('trophies', { n: st.solos }))); }
  }

  // ── Entrées : ligne du Profil, avis de la cloche ──
  const todo = s => s.invites + s.lots;
  const stateText = s => (s.invites ? tr('state_inv', { n: s.invites }) : s.lots ? tr('state_lot', { n: s.lots }) : s.name || tr('state0'));
  async function profileRow(box) {
    if (!box) return;
    const paint = () => {
      box.textContent = ''; if (!sum) return;
      const b = btn('prof-row', '', () => open({ onClose: () => { if (box.isConnected) paint(); } })), i = el('span', 'prof-row-ico'), im = el('img', 'ui-ico'), main = el('span', 'prof-row-main'), n = todo(sum); b.id = 'prof-row-brotherhood'; b.dataset.discNode = 'prof:brotherhood';
      im.alt = ''; im.src = IMG; i.setAttribute('aria-hidden', 'true'); i.appendChild(im); main.append(el('span', 'prof-row-title', tr('title')), el('span', 'prof-row-state', stateText(sum))); b.append(i, main);
      if (n) { const d = el('span', 'fr-count', String(n)); d.setAttribute('aria-hidden', 'true'); b.appendChild(d); }
      const c = el('span', 'prof-row-chev', '›'); c.setAttribute('aria-hidden', 'true'); b.appendChild(c); box.appendChild(b);
      if (typeof DigDiscover !== 'undefined') DigDiscover.render();
    };
    paint(); const r = await api('GET', '');
    if (r && r.ok) setSum(r.data); else if (r && r.status && r.status !== 429 && r.status < 500) sum = null;
    if (box.isConnected) paint();
  }
  const noticeText = n => tr(n.brotherhood === 'invite' ? 'n_invite' : 'n_lot', { n: n.count });

  // ── Essai gratuit (#219) : Paramètres → Bêta ──
  let tPick = null;
  const trial = Q.create({
    id: 'brotherhood-trial', api: '/api/quick-trial/brotherhood', title: () => tt('title'), taken: () => { tPick = null; },
    draw(ui) {
      const d = ui.data, b = ui.body;
      if (!d.size) {
        const e = el('div', 'fr-empty'), im = el('img'), row = el('div', 'fyd-row'); im.alt = ''; im.src = IMG; im.width = im.height = 96; e.append(im, el('p', null, tt('sim'))); d.sizes.forEach((n, i) => row.appendChild(ui.btn('btn btn-primary', tt(`s${n}`), () => ui.act('start', { size: n }), i === 1 ? 'main' : `s-${n}`))); b.append(e, row); return;
      }
      const c = el('section', 'fr-site bh-site'), top = el('div', 'bh-top'), txt = el('div', 'fr-who'), sum2 = d.team ? d.team.points : d.points; top.append(picture(d.stage), txt); c.appendChild(top); b.appendChild(c);
      txt.append(el('b', null, tt('day', { a: d.day, b: d.days })), el('span', 'bh-n', d.team ? tr('team_pts', { a: sum2, b: d.goals[Math.min(2, d.stage)] }) : tr('my_pts', { n: d.points, max: d.rules.perWeek }))); if (d.mates.length) txt.appendChild(el('small', null, tt('mates', { n: d.points, list: d.mates.map(m => `${m.name} ${m.points}`).join(' · ') })));
      c.appendChild(bar(sum2, d.goals));
      const due = d.tiers.some(t => t.due && !t.claimed);
      if (d.today.left) { const a = el('div', 'bh-try'); let first = true; for (const k of d.today.actions) { const x = ui.btn('btn btn-secondary', tt('act', { x: actText(k, d.rules) }), () => ui.act('act', { action: k }), first && !d.today.done.includes(k) ? 'main' : `a-${k}`); x.disabled = d.today.done.includes(k); if (!x.disabled) first = false; a.appendChild(x); } c.appendChild(a); }
      if (d.over && !d.today.left) para(c, 'fyd-done', tt('end', { n: d.points })); else if (!d.over) c.appendChild(ui.btn('btn btn-primary wc-go', tt('next'), () => ui.act('next'), d.today.left ? 'next' : 'main'));
      b.appendChild(tierList(d, { week: 't', lots: d.rules.lots, items: d.items, pick: tPick, main: !due || d.today.left > 0, choose: k => { tPick = k; ui.redraw(); }, take: (tier, item) => ui.act('claim', { tier, item }) }));
      b.appendChild(ui.btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'reset'));
    },
  });

  return { open, close, profileRow, tr, noticeText, noticeIcon: IMG, trialText: () => tt('open'), openTrial: () => trial.open(), _test: { TXT, TRIAL } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigBrotherhood;
