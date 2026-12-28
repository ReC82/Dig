/**
 * companies.js — Compagnies : pilote « duos de mineurs » et classement coopératif (#82, GO du propriétaire du 17/12/2026).
 *
 * Invisible tant que le serveur ne l'ouvre pas (GET /api/companies/state → 404 quand le drapeau est OFF) et pour
 * les parties invitées. Bouton 👥 au-dessus du bloc → fenêtre : résumé, onglets Mon duo / Classement, création en
 * une ligne (Créer/Rejoindre = acceptation des règles, « Règles détaillées » repliées), ma compagnie (membres, blocs, conditions du palmarès, invitations,
 * départ, exclusion, journal), invitations reçues, classement de la saison et dernier palmarès.
 *
 * Lien d'invitation `/?compagnie=<jeton>` : retiré de l'adresse, gardé sur l'appareil 3 jours ; la fenêtre
 * s'ouvre sur l'invitation dès que le joueur est connecté (un invité est invité à créer son compte d'abord).
 * Aucun montant ni récompense n'est affiché : le jeu parle de « palmarès ».
 */
const DigCompanies = (() => {
  'use strict';

  const TXT = {
    fr: {
      entry: 'Duo', title: '👥 Compagnies', close: 'Fermer',
      intro: 'Fais équipe avec un autre mineur. Vos blocs cassés à la main s\'additionnent dans un classement commun.',
      rules_link: 'Règles détaillées', consent: 'Créer ou rejoindre une compagnie, c\'est accepter ses règles.',
      tab_duo: 'Mon duo', tab_ranking: '🏆 Classement',
      rules: [
        'Une compagnie = exactement 2 mineurs : un fondateur et un partenaire.',
        'Ton classement individuel ne change pas : la compagnie est un classement à part.',
        'Score de la saison = blocs cassés à la main et validés, seulement pendant que tu es membre. Ce que tu as cassé avant d\'arriver ne compte pas.',
        'Si tu pars, tes blocs restent à ta compagnie d\'origine. Tu peux partir à tout moment, puis attendre {cd} h avant d\'en rejoindre ou d\'en créer une autre.',
        'Le fondateur peut exclure son partenaire seulement après {ex} h dans la compagnie.',
        'Au plus {rep} remplacement de partenaire par saison, et aucun remplacement ni exclusion pendant les {lock} dernières heures de la saison.',
        'Palmarès final : membres présents à la clôture, depuis au moins {sen} h, avec au moins {pct} % du score de leur compagnie. En cas d\'égalité, la compagnie qui a atteint son score en premier passe devant.',
        'Un seul compte par personne : les comptes multiples et l\'aide automatique sont exclus du palmarès.',
      ],
      none: 'Tu n\'as pas encore de compagnie.',
      create_title: 'Créer ma compagnie', name_ph: 'Nom de ta compagnie', create: 'Créer',
      invites_title: 'Invitations reçues', invite_from: '{company} — invité par {name}', join: 'Rejoindre', decline: 'Refuser',
      link_title: 'Invitation par lien', link_join: 'Rejoindre « {company} »', link_bad: 'Ce lien d\'invitation n\'est plus valable ({why}).',
      why_used: 'déjà utilisé', why_cancelled: 'annulé', why_expired: 'expiré', why_dissolved: 'compagnie dissoute', why_full: 'compagnie complète',
      guest_link: 'Crée ton compte ou connecte-toi pour rejoindre la compagnie qui t\'a invité.',
      cooldown: 'Tu as quitté une compagnie : nouvelle compagnie possible à partir du {when}.',
      my_title: 'Ma compagnie', rank: 'Rang {n}', no_rank: 'Pas encore classée', score: '{n} blocs cette saison',
      founder: 'fondateur', you: 'toi', blocks: '{n} blocs · {pct} %',
      cond_sen: 'Ancienneté {h} h', cond_sen_at: 'atteinte le {when}', cond_pct: 'Part ≥ {pct} %',
      waiting_partner: 'En attente d\'un partenaire : invite quelqu\'un pour former ton duo.',
      invite_title: 'Inviter un partenaire', invite_ph: 'Pseudo du partenaire', invite_send: 'Inviter', invite_sent: 'Invitation envoyée à {name}.',
      sug_label: 'Pseudos proposés', sug_wait: 'Recherche…', sug_none: 'Aucun pseudo ne commence par « {q} ».', sug_off: 'Suggestions indisponibles : tape le pseudo exact.',
      sug_invited: 'déjà invité', sug_in_company: 'déjà dans une compagnie',
      e_empty: 'Écris d\'abord un pseudo.', e_unknown_user: 'Aucun joueur ne s\'appelle « {q} ». Vérifie le pseudo.', e_self: 'C\'est ton pseudo : invite un autre joueur.',
      e_already_invited: 'Ce joueur est déjà invité : attends sa réponse.', e_too_many_invites: 'Trop d\'invitations en attente : annules-en une d\'abord.',
      e_full: 'Ta compagnie est déjà complète.', e_not_founder: 'Seul le fondateur peut inviter.', e_no_company: 'Tu ne fais plus partie d\'une compagnie.',
      e_network: 'Pas de réponse du jeu. Vérifie ta connexion et réessaie.', e_rate: 'Trop d\'essais d\'un coup : attends un instant.', e_server: 'Un problème est survenu. Réessaie dans un instant.',
      link_make: 'Créer un lien d\'invitation', link_copy: 'Copier le lien', link_copied: 'Lien copié !', link_valid: 'Valable jusqu\'au {when}. Un nouveau lien annule le précédent.',
      pending: 'Invitations envoyées', pending_user: '{name} · jusqu\'au {when}', pending_link: 'Lien · jusqu\'au {when}', cancel: 'Annuler',
      replacement_note: 'Prochain partenaire = remplacement ({used}/{max} cette saison).',
      leave: 'Quitter la compagnie', leave_confirm: 'Quitter « {name} » ? Tes blocs de la saison restent à la compagnie et tu devras attendre {cd} h avant d\'en rejoindre une autre.',
      leave_late: 'Attention : la saison se termine bientôt, ton départ vous retire du palmarès final.',
      exclude: 'Exclure', exclude_confirm: 'Exclure {name} de la compagnie ? Ses blocs de la saison restent à la compagnie.', exclude_at: 'exclusion possible à partir du {when}',
      former: 'Anciens membres cette saison : {list}',
      locked: '🔒 Composition verrouillée jusqu\'à la fin de la saison ({when}).', lock_at: 'Verrouillage le {when}.',
      log_title: 'Journal de la compagnie',
      log: { create: '{user} a créé la compagnie', join: '{user} a rejoint la compagnie', leave: '{user} est parti', exclude: '{user} a été exclu',
        admin_remove: '{user} a été retiré par la modération', invite: 'Invitation envoyée à {invitee}', invite_link: 'Lien d\'invitation créé',
        invite_cancel: 'Invitation annulée', invite_declined: '{user} a refusé l\'invitation', admin_rename: 'Nom changé par la modération : {to}' },
      ranking_title: 'Classement des compagnies — {season}', ranking_none: 'Aucune compagnie classée pour l\'instant.', ranking_more: '{n} compagnies classées.',
      incomplete: 'incomplète', dissolved: 'dissoute',
      last_title: 'Palmarès — {season}',
      no_season: 'Aucune saison en cours : le classement reprend à la prochaine saison.',
      err: 'Action impossible : {msg}', done: 'C\'est fait !',
    },
    en: {
      entry: 'Duo', title: '👥 Companies', close: 'Close',
      intro: 'Team up with another miner. The blocks you both break by hand add up in a shared ranking.',
      rules_link: 'Detailed rules', consent: 'Creating or joining a company means accepting its rules.',
      tab_duo: 'My duo', tab_ranking: '🏆 Ranking',
      rules: [
        'A company = exactly 2 miners: a founder and a partner.',
        'Your own ranking doesn\'t change: companies have a separate ranking.',
        'Season score = blocks broken by hand and validated, only while you are a member. What you broke before joining doesn\'t count.',
        'If you leave, your blocks stay with your original company. You can leave at any time, then wait {cd} h before joining or creating another one.',
        'The founder can remove their partner only after {ex} h in the company.',
        'At most {rep} partner replacement per season, and no replacement or removal during the last {lock} hours of the season.',
        'Final honours: members present at the close, for at least {sen} h, with at least {pct} % of their company\'s score. In a tie, the company that reached its score first ranks higher.',
        'One account per person: multiple accounts and automated help are excluded from the honours.',
      ],
      none: 'You don\'t have a company yet.',
      create_title: 'Create my company', name_ph: 'Your company name', create: 'Create',
      invites_title: 'Invitations received', invite_from: '{company} — invited by {name}', join: 'Join', decline: 'Decline',
      link_title: 'Invitation link', link_join: 'Join “{company}”', link_bad: 'This invitation link is no longer valid ({why}).',
      why_used: 'already used', why_cancelled: 'cancelled', why_expired: 'expired', why_dissolved: 'company disbanded', why_full: 'company full',
      guest_link: 'Create your account or log in to join the company that invited you.',
      cooldown: 'You left a company: you can join a new one from {when}.',
      my_title: 'My company', rank: 'Rank {n}', no_rank: 'Not ranked yet', score: '{n} blocks this season',
      founder: 'founder', you: 'you', blocks: '{n} blocks · {pct} %',
      cond_sen: '{h} h membership', cond_sen_at: 'reached on {when}', cond_pct: 'Share ≥ {pct} %',
      waiting_partner: 'Waiting for a partner: invite someone to form your duo.',
      invite_title: 'Invite a partner', invite_ph: 'Partner\'s username', invite_send: 'Invite', invite_sent: 'Invitation sent to {name}.',
      sug_label: 'Suggested usernames', sug_wait: 'Searching…', sug_none: 'No username starts with “{q}”.', sug_off: 'Suggestions unavailable: type the exact username.',
      sug_invited: 'already invited', sug_in_company: 'already in a company',
      e_empty: 'Type a username first.', e_unknown_user: 'No player is called “{q}”. Check the username.', e_self: 'That is your own username: invite another player.',
      e_already_invited: 'This player is already invited: wait for their answer.', e_too_many_invites: 'Too many pending invitations: cancel one first.',
      e_full: 'Your company is already full.', e_not_founder: 'Only the founder can invite.', e_no_company: 'You are no longer in a company.',
      e_network: 'No answer from the game. Check your connection and try again.', e_rate: 'Too many tries at once: wait a moment.', e_server: 'Something went wrong. Try again in a moment.',
      link_make: 'Create an invitation link', link_copy: 'Copy link', link_copied: 'Link copied!', link_valid: 'Valid until {when}. A new link cancels the previous one.',
      pending: 'Invitations sent', pending_user: '{name} · until {when}', pending_link: 'Link · until {when}', cancel: 'Cancel',
      replacement_note: 'Next partner = replacement ({used}/{max} this season).',
      leave: 'Leave the company', leave_confirm: 'Leave “{name}”? Your season blocks stay with the company and you\'ll have to wait {cd} h before joining another one.',
      leave_late: 'Careful: the season ends soon, leaving removes you from the final honours.',
      exclude: 'Remove', exclude_confirm: 'Remove {name} from the company? Their season blocks stay with the company.', exclude_at: 'can be removed from {when}',
      former: 'Former members this season: {list}',
      locked: '🔒 Line-up locked until the end of the season ({when}).', lock_at: 'Lock on {when}.',
      log_title: 'Company log',
      log: { create: '{user} created the company', join: '{user} joined the company', leave: '{user} left', exclude: '{user} was removed',
        admin_remove: '{user} was removed by moderation', invite: 'Invitation sent to {invitee}', invite_link: 'Invitation link created',
        invite_cancel: 'Invitation cancelled', invite_declined: '{user} declined the invitation', admin_rename: 'Name changed by moderation: {to}' },
      ranking_title: 'Company ranking — {season}', ranking_none: 'No company ranked yet.', ranking_more: '{n} companies ranked.',
      incomplete: 'incomplete', dissolved: 'disbanded',
      last_title: 'Honours — {season}',
      no_season: 'No season in progress: the ranking resumes next season.',
      err: 'Action not possible: {msg}', done: 'Done!',
    },
    nl: {
      entry: 'Duo', title: '👥 Compagnieën', close: 'Sluiten',
      intro: 'Vorm een team met een andere mijnwerker. De blokken die jullie met de hand breken, tellen samen in een gedeeld klassement.',
      rules_link: 'Uitgebreide regels', consent: 'Een compagnie oprichten of erbij komen betekent de regels aanvaarden.',
      tab_duo: 'Mijn duo', tab_ranking: '🏆 Klassement',
      rules: [
        'Een compagnie = precies 2 mijnwerkers: een oprichter en een partner.',
        'Je eigen klassement verandert niet: compagnieën hebben een apart klassement.',
        'Seizoensscore = met de hand gebroken en gevalideerde blokken, alleen zolang je lid bent. Wat je vóór je komst brak, telt niet.',
        'Vertrek je, dan blijven je blokken bij je oorspronkelijke compagnie. Je kunt altijd vertrekken en moet dan {cd} u wachten voor je een andere compagnie maakt of erbij komt.',
        'De oprichter kan zijn partner pas na {ex} u in de compagnie uitsluiten.',
        'Hoogstens {rep} vervanging van partner per seizoen, en geen vervanging of uitsluiting in de laatste {lock} uur van het seizoen.',
        'Eindklassement: leden die bij de afsluiting aanwezig zijn, al minstens {sen} u, met minstens {pct} % van de score van hun compagnie. Bij gelijke stand gaat de compagnie die haar score het eerst bereikte voor.',
        'Eén account per persoon: meerdere accounts en automatische hulp worden uit het eindklassement geweerd.',
      ],
      none: 'Je hebt nog geen compagnie.',
      create_title: 'Mijn compagnie oprichten', name_ph: 'Naam van je compagnie', create: 'Oprichten',
      invites_title: 'Ontvangen uitnodigingen', invite_from: '{company} — uitgenodigd door {name}', join: 'Aansluiten', decline: 'Weigeren',
      link_title: 'Uitnodigingslink', link_join: 'Aansluiten bij „{company}”', link_bad: 'Deze uitnodigingslink is niet meer geldig ({why}).',
      why_used: 'al gebruikt', why_cancelled: 'geannuleerd', why_expired: 'verlopen', why_dissolved: 'compagnie opgeheven', why_full: 'compagnie vol',
      guest_link: 'Maak een account aan of log in om bij de compagnie te komen die je uitnodigde.',
      cooldown: 'Je hebt een compagnie verlaten: een nieuwe kan vanaf {when}.',
      my_title: 'Mijn compagnie', rank: 'Plaats {n}', no_rank: 'Nog niet gerangschikt', score: '{n} blokken dit seizoen',
      founder: 'oprichter', you: 'jij', blocks: '{n} blokken · {pct} %',
      cond_sen: 'Lid sinds {h} u', cond_sen_at: 'bereikt op {when}', cond_pct: 'Aandeel ≥ {pct} %',
      waiting_partner: 'Wachten op een partner: nodig iemand uit om je duo te vormen.',
      invite_title: 'Een partner uitnodigen', invite_ph: 'Naam van je partner', invite_send: 'Uitnodigen', invite_sent: 'Uitnodiging verstuurd naar {name}.',
      sug_label: 'Voorgestelde namen', sug_wait: 'Zoeken…', sug_none: 'Geen naam begint met “{q}”.', sug_off: 'Geen suggesties beschikbaar: typ de exacte naam.',
      sug_invited: 'al uitgenodigd', sug_in_company: 'al in een compagnie',
      e_empty: 'Typ eerst een naam.', e_unknown_user: 'Geen enkele speler heet “{q}”. Controleer de naam.', e_self: 'Dat is je eigen naam: nodig een andere speler uit.',
      e_already_invited: 'Deze speler is al uitgenodigd: wacht op antwoord.', e_too_many_invites: 'Te veel openstaande uitnodigingen: annuleer er eerst een.',
      e_full: 'Je compagnie is al volledig.', e_not_founder: 'Alleen de oprichter kan uitnodigen.', e_no_company: 'Je zit niet meer in een compagnie.',
      e_network: 'Geen antwoord van het spel. Controleer je verbinding en probeer opnieuw.', e_rate: 'Te veel pogingen na elkaar: wacht even.', e_server: 'Er ging iets mis. Probeer het zo opnieuw.',
      link_make: 'Uitnodigingslink maken', link_copy: 'Link kopiëren', link_copied: 'Link gekopieerd!', link_valid: 'Geldig tot {when}. Een nieuwe link annuleert de vorige.',
      pending: 'Verstuurde uitnodigingen', pending_user: '{name} · tot {when}', pending_link: 'Link · tot {when}', cancel: 'Annuleren',
      replacement_note: 'Volgende partner = vervanging ({used}/{max} dit seizoen).',
      leave: 'Compagnie verlaten', leave_confirm: '„{name}” verlaten? Je blokken van dit seizoen blijven bij de compagnie en je moet {cd} u wachten voor je bij een andere komt.',
      leave_late: 'Let op: het seizoen eindigt binnenkort, vertrekken haalt je uit het eindklassement.',
      exclude: 'Uitsluiten', exclude_confirm: '{name} uit de compagnie sluiten? Zijn blokken van dit seizoen blijven bij de compagnie.', exclude_at: 'uitsluiten kan vanaf {when}',
      former: 'Oud-leden dit seizoen: {list}',
      locked: '🔒 Samenstelling vergrendeld tot het einde van het seizoen ({when}).', lock_at: 'Vergrendeling op {when}.',
      log_title: 'Logboek van de compagnie',
      log: { create: '{user} richtte de compagnie op', join: '{user} sloot zich aan', leave: '{user} vertrok', exclude: '{user} werd uitgesloten',
        admin_remove: '{user} werd door de moderatie verwijderd', invite: 'Uitnodiging verstuurd naar {invitee}', invite_link: 'Uitnodigingslink gemaakt',
        invite_cancel: 'Uitnodiging geannuleerd', invite_declined: '{user} weigerde de uitnodiging', admin_rename: 'Naam gewijzigd door de moderatie: {to}' },
      ranking_title: 'Klassement van de compagnieën — {season}', ranking_none: 'Nog geen compagnie gerangschikt.', ranking_more: '{n} compagnieën gerangschikt.',
      incomplete: 'onvolledig', dissolved: 'opgeheven',
      last_title: 'Erelijst — {season}',
      no_season: 'Geen seizoen bezig: het klassement gaat volgend seizoen verder.',
      err: 'Actie niet mogelijk: {msg}', done: 'Gelukt!',
    },
    es: {
      entry: 'Dúo', title: '👥 Compañías', close: 'Cerrar',
      intro: 'Forma equipo con otro minero. Los bloques que rompéis a mano se suman en una clasificación común.',
      rules_link: 'Reglas detalladas', consent: 'Crear o unirte a una compañía supone aceptar sus reglas.',
      tab_duo: 'Mi dúo', tab_ranking: '🏆 Clasificación',
      rules: [
        'Una compañía = exactamente 2 mineros: un fundador y un compañero.',
        'Tu clasificación individual no cambia: las compañías tienen una clasificación aparte.',
        'Puntuación de la temporada = bloques rotos a mano y validados, solo mientras eres miembro. Lo que rompiste antes de llegar no cuenta.',
        'Si te vas, tus bloques se quedan en tu compañía de origen. Puedes irte cuando quieras y luego esperar {cd} h antes de unirte a otra o crear una.',
        'El fundador solo puede expulsar a su compañero tras {ex} h en la compañía.',
        'Como máximo {rep} sustitución de compañero por temporada, y ninguna sustitución ni expulsión durante las últimas {lock} horas de la temporada.',
        'Palmarés final: miembros presentes al cierre, desde hace al menos {sen} h, con al menos el {pct} % de la puntuación de su compañía. En caso de empate, pasa delante la compañía que alcanzó su puntuación primero.',
        'Una sola cuenta por persona: las cuentas múltiples y la ayuda automática quedan fuera del palmarés.',
      ],
      none: 'Aún no tienes compañía.',
      create_title: 'Crear mi compañía', name_ph: 'Nombre de tu compañía', create: 'Crear',
      invites_title: 'Invitaciones recibidas', invite_from: '{company} — invitado por {name}', join: 'Unirme', decline: 'Rechazar',
      link_title: 'Enlace de invitación', link_join: 'Unirme a «{company}»', link_bad: 'Este enlace de invitación ya no es válido ({why}).',
      why_used: 'ya usado', why_cancelled: 'anulado', why_expired: 'caducado', why_dissolved: 'compañía disuelta', why_full: 'compañía completa',
      guest_link: 'Crea tu cuenta o inicia sesión para unirte a la compañía que te invitó.',
      cooldown: 'Dejaste una compañía: podrás unirte a otra a partir del {when}.',
      my_title: 'Mi compañía', rank: 'Puesto {n}', no_rank: 'Aún sin clasificar', score: '{n} bloques esta temporada',
      founder: 'fundador', you: 'tú', blocks: '{n} bloques · {pct} %',
      cond_sen: 'Antigüedad {h} h', cond_sen_at: 'alcanzada el {when}', cond_pct: 'Parte ≥ {pct} %',
      waiting_partner: 'Esperando un compañero: invita a alguien para formar tu dúo.',
      invite_title: 'Invitar a un compañero', invite_ph: 'Nombre de tu compañero', invite_send: 'Invitar', invite_sent: 'Invitación enviada a {name}.',
      sug_label: 'Nombres sugeridos', sug_wait: 'Buscando…', sug_none: 'Ningún nombre empieza por «{q}».', sug_off: 'Sugerencias no disponibles: escribe el nombre exacto.',
      sug_invited: 'ya invitado', sug_in_company: 'ya en una compañía',
      e_empty: 'Escribe primero un nombre.', e_unknown_user: 'Ningún jugador se llama «{q}». Comprueba el nombre.', e_self: 'Ese es tu nombre: invita a otro jugador.',
      e_already_invited: 'Este jugador ya está invitado: espera su respuesta.', e_too_many_invites: 'Demasiadas invitaciones pendientes: anula una primero.',
      e_full: 'Tu compañía ya está completa.', e_not_founder: 'Solo el fundador puede invitar.', e_no_company: 'Ya no formas parte de una compañía.',
      e_network: 'El juego no responde. Comprueba tu conexión e inténtalo de nuevo.', e_rate: 'Demasiados intentos seguidos: espera un momento.', e_server: 'Ha ocurrido un problema. Inténtalo de nuevo en un momento.',
      link_make: 'Crear un enlace de invitación', link_copy: 'Copiar el enlace', link_copied: '¡Enlace copiado!', link_valid: 'Válido hasta el {when}. Un enlace nuevo anula el anterior.',
      pending: 'Invitaciones enviadas', pending_user: '{name} · hasta el {when}', pending_link: 'Enlace · hasta el {when}', cancel: 'Anular',
      replacement_note: 'Próximo compañero = sustitución ({used}/{max} esta temporada).',
      leave: 'Dejar la compañía', leave_confirm: '¿Dejar «{name}»? Tus bloques de la temporada se quedan en la compañía y tendrás que esperar {cd} h antes de unirte a otra.',
      leave_late: 'Atención: la temporada termina pronto, irte os saca del palmarés final.',
      exclude: 'Expulsar', exclude_confirm: '¿Expulsar a {name} de la compañía? Sus bloques de la temporada se quedan en la compañía.', exclude_at: 'expulsión posible desde el {when}',
      former: 'Antiguos miembros esta temporada: {list}',
      locked: '🔒 Composición bloqueada hasta el final de la temporada ({when}).', lock_at: 'Bloqueo el {when}.',
      log_title: 'Registro de la compañía',
      log: { create: '{user} creó la compañía', join: '{user} se unió a la compañía', leave: '{user} se fue', exclude: '{user} fue expulsado',
        admin_remove: '{user} fue retirado por la moderación', invite: 'Invitación enviada a {invitee}', invite_link: 'Enlace de invitación creado',
        invite_cancel: 'Invitación anulada', invite_declined: '{user} rechazó la invitación', admin_rename: 'Nombre cambiado por la moderación: {to}' },
      ranking_title: 'Clasificación de compañías — {season}', ranking_none: 'Aún no hay compañías clasificadas.', ranking_more: '{n} compañías clasificadas.',
      incomplete: 'incompleta', dissolved: 'disuelta',
      last_title: 'Palmarés — {season}',
      no_season: 'No hay temporada en curso: la clasificación sigue la próxima temporada.',
      err: 'Acción imposible: {msg}', done: '¡Hecho!',
    },
  };

  const _lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const _dict = () => TXT[_lang()] || TXT.en;
  function tr(key, vars = {}) {
    const s = _dict()[key] ?? TXT.fr[key] ?? key;
    return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '')) : s;
  }
  const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));

  const LINK_KEY = 'dig_company_invite';
  const LINK_TTL_MS = 3 * 86_400_000;
  const TOKEN_RE = /^[A-Za-z0-9_-]{8,40}$/;

  let deps = { api: null, toast: () => {}, confirm: null, onAlert: null };
  let account = null, state = null, enabled = false, pollTimer = null, linkPreview = null, guestNoticeShown = false;
  let _entry = null, _modal = null, _body = null;
  const ui = { tab: 'duo', rulesOpen: false, name: '', invitee: '', lastLink: null, busy: false, msg: null };

  // ── Lien d'invitation reçu ────────────────────────────────────────────────
  function _captureLink() {
    let params;
    try { params = new URLSearchParams(location.search); } catch (_) { return; }
    const raw = params.get('compagnie');
    if (raw === null) return;
    params.delete('compagnie');
    const q = params.toString();
    try { history.replaceState(null, '', location.pathname + (q ? `?${q}` : '') + location.hash); } catch (_) { /* ignoré */ }
    if (!TOKEN_RE.test(raw)) return;
    try { localStorage.setItem(LINK_KEY, JSON.stringify({ token: raw, at: Date.now() })); } catch (_) { /* stockage indisponible */ }
  }
  function pendingLink() {
    try {
      const v = JSON.parse(localStorage.getItem(LINK_KEY) || 'null');
      if (!v || !TOKEN_RE.test(v.token) || !(Date.now() - v.at < LINK_TTL_MS)) { localStorage.removeItem(LINK_KEY); return null; }
      return v.token;
    } catch (_) { return null; }
  }
  function _forgetLink() { try { localStorage.removeItem(LINK_KEY); } catch (_) { /* ignoré */ } linkPreview = null; }

  // ── Réseau ─────────────────────────────────────────────────────────────────
  async function call(method, url, body) {
    if (!deps.api) return { ok: false, status: 0, data: {} };
    try { return await deps.api(method, url, body); } catch (_) { return { ok: false, status: 0, data: {} }; }
  }

  async function refresh() {
    if (!account) { _disable(); return null; }
    const r = await call('GET', '/api/companies/state');
    if (!r.ok) { if (r.status === 404 || r.status === 401) _disable(); else _schedule(); return null; }
    enabled = true;
    const same = _sig(state) === _sig(r.data);
    state = r.data;
    const tok = pendingLink();
    if (tok && !linkPreview) {
      const p = await call('GET', `/api/companies/invites/preview?token=${encodeURIComponent(tok)}`);
      if (p.ok) { linkPreview = { token: tok, ...p.data }; if (p.data.own) _forgetLink(); else { ui.tab = 'duo'; openModal(); } }
      else _forgetLink();
    }
    _renderEntry();
    // Rien de nouveau : ne pas redessiner sous les doigts du joueur (saisie, liste de pseudos, clavier du téléphone)
    if (_modal && !_modal.hidden && !same) render();
    _schedule();
    return state;
  }
  const _sig = st => (st ? JSON.stringify({ ...st, serverTime: 0 }) : '');
  function _schedule() {
    clearTimeout(pollTimer);
    if (!enabled) return;
    pollTimer = setTimeout(refresh, _modal && !_modal.hidden ? 30_000 : 120_000);
  }
  function _disable() {
    enabled = false; state = null;
    clearTimeout(pollTimer);
    if (_entry) _entry.hidden = true;
    if (_modal) _modal.hidden = true;
    if (typeof deps.onAlert === 'function') deps.onAlert(false);
  }

  // ── DOM ────────────────────────────────────────────────────────────────────
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const btn = (text, cls, fn) => { const b = el('button', `co-btn ${cls || ''}`, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const fmtDate = iso => {
    try { return new Date(iso).toLocaleString(_lang(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (_) { return iso; }
  };
  const num = n => { try { return Number(n).toLocaleString(_lang()); } catch (_) { return String(n); } };

  function _ensureDom() {
    if (_entry) return;
    _entry = document.createElement('button');
    _entry.id = 'btn-companies'; _entry.type = 'button'; _entry.hidden = true;
    _entry.dataset.discNode = 'season:duo';   // point « nouveau » (#164)
    _entry.setAttribute('aria-haspopup', 'dialog'); _entry.setAttribute('aria-controls', 'companies-modal');
    _entry.innerHTML = '<span aria-hidden="true">👥</span><span class="co-entry-label"></span><span class="co-dot" hidden></span>';
    _entry.addEventListener('click', e => { e.stopPropagation(); openModal(); });
    // #155 : le bouton vit dans l'écran Saison (mountEntry) et non plus sur l'écran de minage
    const slot = document.getElementById('season-co-slot');
    if (slot) slot.appendChild(_entry);
    _modal = document.createElement('div');
    _modal.id = 'companies-modal'; _modal.className = 'co-modal'; _modal.hidden = true;
    _modal.setAttribute('role', 'dialog'); _modal.setAttribute('aria-modal', 'true'); _modal.setAttribute('aria-labelledby', 'co-title');
    _modal.innerHTML = '<div class="co-sheet"><div class="co-head"><h2 id="co-title"></h2><button type="button" class="co-close" aria-label="×">✕</button></div><div class="co-body"></div></div>';
    _body = _modal.querySelector('.co-body');
    _modal.querySelector('.co-close').addEventListener('click', closeModal);
    _modal.addEventListener('pointerdown', e => e.stopPropagation());
    _modal.addEventListener('click', e => { if (e.target === _modal) closeModal(); });
    _modal.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); e.stopPropagation(); });
    document.body.appendChild(_modal);
  }
  function _renderEntry() {
    _ensureDom();
    _entry.hidden = !enabled;
    _entry.querySelector('.co-entry-label').textContent = tr('entry');
    _entry.setAttribute('aria-label', tr('title')); _entry.title = tr('title');
    const dot = _entry.querySelector('.co-dot');
    dot.hidden = !(state && ((state.invites || []).length || (linkPreview && linkPreview.state === 'valid' && !state.company)));
    if (typeof deps.onAlert === 'function') deps.onAlert(enabled && !dot.hidden);
  }
  /** #155 : place le bouton 👥 dans l'écran Saison (emplacement recréé à chaque rendu de la vue). */
  function mountEntry(host) {
    if (!host) return;
    _ensureDom();
    if (_entry.parentNode !== host) host.appendChild(_entry);
    _renderEntry();
  }
  function openModal() {
    if (!enabled) return;
    _ensureDom();
    if (_modal.hidden) ui.rulesOpen = false;   // « Règles détaillées » repliées à chaque ouverture
    _modal.hidden = false;
    render();
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('season:duo');   // #164 : destination consultée
    const c = _modal.querySelector('.co-close'); if (c) c.focus();
    _schedule();
  }
  function closeModal() {
    if (!_modal) return;
    _modal.hidden = true;
    ui.msg = null; _closeSug();
    const e = document.getElementById('btn-companies'); if (e && !e.hidden) e.focus();
    _schedule();
  }

  // ── Messages dans la fenêtre (retour du propriétaire du 28/12) ───────────────
  // Les messages flottants du jeu passent DERRIÈRE cette fenêtre : tout résultat s'affiche donc dedans, à côté de l'action
  // (`at` : invite = sous le pseudo, link = sous le lien, create = sous le nom, top = sous les onglets).
  function _say(at, kind, text) {
    if (!_modal || _modal.hidden) { deps.toast('👥', text, kind === 'err' ? 'warning' : 'success'); return; }
    ui.msg = { at, kind, text };
    render();
    const n = _body.querySelector('.co-msg');
    if (n && n.scrollIntoView) n.scrollIntoView({ block: 'nearest' });
  }
  function _unsay() { ui.msg = null; if (_body) _body.querySelectorAll('.co-msg').forEach(n => n.remove()); }
  function _msg(at) {
    if (!ui.msg || ui.msg.at !== at) return null;
    const n = el('p', `co-msg ${ui.msg.kind}`, `${ui.msg.kind === 'err' ? '⚠️' : '✅'} ${ui.msg.text}`);
    n.id = `co-msg-${at}`; n.setAttribute('role', ui.msg.kind === 'err' ? 'alert' : 'status');
    return n;
  }
  const _put = (box, at) => { const n = _msg(at); if (n) box.appendChild(n); };
  /** Texte d'erreur traduit : code du serveur, réseau, débit, sinon message du serveur. */
  function _errText(r, vars = {}) {
    const d = r.data || {};
    if (d.code && TXT.fr[`e_${d.code}`]) return tr(`e_${d.code}`, vars);
    if (!r.status) return tr('e_network');
    if (r.status === 429) return tr('e_rate');
    if (r.status >= 500 || !d.error) return tr('e_server');
    return tr('err', { msg: d.error });
  }

  /** Action serveur ; `ok` : texte de succès ou fonction (données) → texte. Une seule à la fois (clics répétés ignorés). */
  async function act(method, url, body, ok, at = 'top', vars = {}) {
    if (ui.busy) return null;
    ui.busy = true; _unsay();
    try {
      const r = await call(method, url, body);
      if (!r.ok) { _say(at, 'err', _errText(r, vars)); await refresh(); return null; }
      const st = r.data && r.data.state ? r.data.state : (r.data && r.data.rules ? r.data : null);
      if (st) state = st;
      const text = typeof ok === 'function' ? ok(r.data) : ok;
      _renderEntry();
      if (text) _say(at, 'ok', text); else render();
      return r.data;
    } finally { ui.busy = false; }
  }
  async function _confirm(text) {
    if (typeof deps.confirm === 'function') return deps.confirm(text);
    return window.confirm(text);
  }

  // ── Rendu ──────────────────────────────────────────────────────────────────
  // Recette du propriétaire du 19/12 : résumé de 2 phrases, onglets Mon duo / Classement en haut, création en une
  // ligne (nom + Créer), consentement compact et « Règles détaillées » repliées par défaut. Les protections
  // serveur sont inchangées (acceptRules reste exigé : le clic sur Créer/Rejoindre vaut acceptation, phrase affichée).
  function _rules() {
    const r = state.rules;
    const d = el('details', 'co-rules');
    d.open = !!ui.rulesOpen;
    d.addEventListener('toggle', () => { ui.rulesOpen = d.open; });
    d.appendChild(el('summary', null, tr('rules_link')));
    const ul = el('ul');
    for (const line of tr('rules')) ul.appendChild(el('li', null, fill(line, { cd: r.cooldownHours, ex: r.excludeAfterHours, rep: r.maxReplacements, lock: r.lockHours, sen: r.seniorityHours, pct: r.minSharePct })));
    d.appendChild(ul);
    return d;
  }
  function _consent() {
    const w = el('div', 'co-consent');
    w.appendChild(el('p', 'co-note', tr('consent')));
    w.appendChild(_rules());
    return w;
  }

  function _tabs(s) {
    const bar = el('div', 'co-tabs');
    bar.setAttribute('role', 'tablist');
    const mk = (id, label) => {
      const b = btn(label, `co-tab${ui.tab === id ? ' on' : ''}`, () => { if (ui.tab !== id) { ui.tab = id; ui.msg = null; _closeSug(); render(); } });
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(ui.tab === id)); b.dataset.tab = id;
      return b;
    };
    let duo = tr('tab_duo');
    if ((s.invites || []).length && !s.company) duo += ` (${s.invites.length})`;
    let rk = tr('tab_ranking');
    if (s.company && s.company.rank) rk += ` · ${s.company.rank}`;
    bar.appendChild(mk('duo', duo)); bar.appendChild(mk('ranking', rk));
    return bar;
  }

  function render() {
    if (!_modal || !state) return;
    const h2 = _modal.querySelector('#co-title');
    h2.textContent = tr('title');
    _modal.querySelector('.co-close').setAttribute('aria-label', tr('close'));
    // Le champ en cours de saisie garde le focus et le curseur d'un rendu à l'autre
    const act0 = document.activeElement, key = act0 && _body.contains(act0) ? act0.dataset.fk : null;
    const sel = key && act0.tagName === 'INPUT' ? [act0.selectionStart, act0.selectionEnd] : null;
    _body.textContent = '';
    const s = state;
    _body.appendChild(el('p', 'co-intro', tr('intro')));
    _body.appendChild(_tabs(s));
    _put(_body, 'top');
    if (ui.tab === 'ranking') _renderRanking(s);
    else if (s.company) _renderMine(s);
    else _renderJoin(s);
    const back = key && _body.querySelector(`[data-fk="${key}"]`);
    if (back) { back.focus({ preventScroll: true }); if (sel) back.setSelectionRange(sel[0], sel[1]); }
  }

  function _renderJoin(s) {
    if (s.cooldownUntil) _body.appendChild(el('p', 'co-note co-warn', tr('cooldown', { when: fmtDate(s.cooldownUntil) })));
    const canAct = !s.cooldownUntil;
    // Lien reçu
    if (linkPreview) {
      const box = el('div', 'co-box co-invite-in');
      if (linkPreview.state === 'valid') {
        box.appendChild(el('p', 'co-line', tr('invite_from', { company: linkPreview.company.name, name: linkPreview.inviter || '?' })));
        const b = btn(tr('link_join', { company: linkPreview.company.name }), 'co-btn-primary', async () => {
          const out = await act('POST', '/api/companies/join', { token: linkPreview.token, acceptRules: true }, tr('done'));
          if (out) _forgetLink();
        });
        b.disabled = !canAct;
        box.appendChild(b);
      } else {
        box.appendChild(el('p', 'co-note co-warn', tr('link_bad', { why: tr(`why_${linkPreview.state}`) })));
      }
      _body.appendChild(box);
    }
    // Invitations nominatives
    if ((s.invites || []).length) {
      const box = el('div', 'co-box co-invite-in');
      box.appendChild(el('h3', null, tr('invites_title')));
      for (const inv of s.invites) {
        const row = el('div', 'co-row');
        row.appendChild(el('span', 'co-grow', tr('invite_from', { company: inv.company, name: inv.inviter })));
        const j = btn(tr('join'), 'co-btn-primary co-btn-sm', () => act('POST', '/api/companies/join', { inviteId: inv.id, acceptRules: true }, tr('done')));
        j.disabled = !canAct;
        row.appendChild(j);
        row.appendChild(btn(tr('decline'), 'co-btn-sm', () => act('POST', `/api/companies/invites/${inv.id}/decline`, {})));
        box.appendChild(row);
      }
      _body.appendChild(box);
    }
    // Création : un champ, un bouton
    const form = document.createElement('form');
    form.className = 'co-create co-row';
    form.noValidate = true;
    const input = document.createElement('input');
    input.type = 'text'; input.maxLength = 24; input.minLength = 3; input.placeholder = tr('name_ph'); input.className = 'co-input co-grow'; input.value = ui.name;
    input.setAttribute('aria-label', tr('name_ph')); input.autocomplete = 'off'; input.dataset.fk = 'name';
    if (ui.msg && ui.msg.at === 'create' && ui.msg.kind === 'err') { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'co-msg-create'); }
    const cbtn = el('button', 'co-btn co-btn-primary', tr('create')); cbtn.type = 'submit';
    const sync = () => { cbtn.disabled = !canAct || ui.name.trim().length < 3; };
    input.addEventListener('input', () => { ui.name = input.value; input.removeAttribute('aria-invalid'); _unsay(); sync(); });
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (cbtn.disabled) return;
      act('POST', '/api/companies', { name: ui.name, acceptRules: true }, () => { ui.name = ''; return tr('done'); }, 'create');
    });
    sync();
    form.appendChild(input); form.appendChild(cbtn);
    _body.appendChild(form);
    _put(_body, 'create');
    _body.appendChild(_consent());
  }

  function _renderMine(s) {
    const c = s.company, r = s.rules;
    const box = el('div', 'co-box co-mine');
    const head = el('div', 'co-mine-head');
    head.appendChild(el('h3', null, c.name));
    head.appendChild(el('span', 'co-score', `${c.rank ? tr('rank', { n: c.rank }) : tr('no_rank')} · ${tr('score', { n: num(c.score) })}`));
    box.appendChild(head);
    // Duo incomplet : l'invitation passe en premier
    if (!c.complete) {
      box.appendChild(el('p', 'co-note co-warn', tr('waiting_partner')));
      if (c.iAmFounder) box.appendChild(_inviteBox(c));
      if (c.nextIsReplacement) box.appendChild(el('p', 'co-note', tr('replacement_note', { used: c.replacementsUsed, max: r.maxReplacements })));
    }
    for (const m of c.members) {
      const row = el('div', 'co-member');
      const who = el('div', 'co-grow');
      who.appendChild(el('strong', null, m.username));
      const tags = [m.founder ? tr('founder') : null, m.me ? tr('you') : null].filter(Boolean);
      if (tags.length) who.appendChild(el('span', 'co-tag', ` (${tags.join(', ')})`));
      who.appendChild(el('div', 'co-sub', tr('blocks', { n: num(m.blocks), pct: m.sharePct })));
      const conds = el('div', 'co-conds');
      // ✓ atteint · … en bonne voie (atteint avant la clôture) · ✗ pas avant la clôture
      const sen = m.seniorityReached ? '✓' : m.seniorityOk ? '…' : '✗';
      conds.appendChild(el('span', `co-cond ${m.seniorityReached ? 'ok' : m.seniorityOk ? 'wait' : 'ko'}`,
        `${sen} ${tr('cond_sen', { h: r.seniorityHours })}${m.seniorityReached ? '' : ` — ${tr('cond_sen_at', { when: fmtDate(m.seniorityAt) })}`}`));
      conds.appendChild(el('span', `co-cond ${m.shareOk ? 'ok' : 'wait'}`, `${m.shareOk ? '✓' : '…'} ${tr('cond_pct', { pct: r.minSharePct })}`));
      who.appendChild(conds);
      row.appendChild(who);
      if (c.iAmFounder && !m.me) {
        const x = btn(tr('exclude'), 'co-btn-sm co-btn-danger', async () => {
          if (await _confirm(tr('exclude_confirm', { name: m.username }))) act('POST', '/api/companies/exclude', { memberId: m.userId }, tr('done'));
        });
        x.disabled = !m.canExclude;
        if (!m.canExclude && !(s.season && s.season.locked)) x.title = tr('exclude_at', { when: fmtDate(m.excludeAt) });
        row.appendChild(x);
      }
      box.appendChild(row);
    }
    if (!s.season) box.appendChild(el('p', 'co-note', tr('no_season')));
    else if (s.season.locked) box.appendChild(el('p', 'co-note co-warn', tr('locked', { when: fmtDate(s.season.endsAt) })));
    else box.appendChild(el('p', 'co-note', tr('lock_at', { when: fmtDate(s.season.lockAt) })));
    if ((c.former || []).length) box.appendChild(el('p', 'co-note', tr('former', { list: c.former.map(f => `${f.username} (${num(f.blocks)})`).join(', ') })));
    _body.appendChild(box);
    _body.appendChild(_rules());
    // Journal
    if ((c.log || []).length) {
      const d = el('details', 'co-log');
      d.appendChild(el('summary', null, tr('log_title')));
      const ul = el('ul');
      const L = _dict().log || TXT.fr.log;
      for (const l of c.log) {
        const t = L[l.action];
        if (!t) continue;
        ul.appendChild(el('li', null, `${fmtDate(l.at)} — ${fill(t, { user: l.user || '—', invitee: (l.details && l.details.invitee) || '—', to: (l.details && l.details.to) || '' })}`));
      }
      d.appendChild(ul);
      _body.appendChild(d);
    }
    // Départ (discret, en bas)
    const lv = btn(tr('leave'), 'co-btn-sm co-btn-outline co-btn-danger co-leave', async () => {
      let text = tr('leave_confirm', { name: c.name, cd: r.cooldownHours });
      if (s.season && s.season.locked) text += `\n\n${tr('leave_late')}`;
      if (await _confirm(text)) act('POST', '/api/companies/leave', { confirm: true }, tr('done'));
    });
    _body.appendChild(lv);
  }

  // ── Champ d'invitation et pseudos proposés (28/12) ───────────────────────────
  // Un seul jeu de nœuds, gardé d'un rendu à l'autre. Choisir un pseudo remplit le champ, rien n'est envoyé sans « Inviter ».
  // La liste est dans le flux (jamais coupée par la fenêtre) et ne se ferme pas à la perte du focus (aucun décalage sous le doigt).
  const SUG_MIN = 2, SUG_WAIT_MS = 250;
  let inv = null;

  function _closeSug() {
    if (!inv) return;
    clearTimeout(inv.timer); inv.seq++; inv.players = []; inv.active = -1; inv.note = ''; _drawSug();
  }
  function _drawSug() {
    const { input, list, status, players } = inv;
    list.textContent = '';
    players.forEach((p, i) => {
      const o = el('li', `co-sug${i === inv.active ? ' on' : ''}`);
      o.id = `co-sug-${i}`; o.setAttribute('role', 'option'); o.setAttribute('aria-selected', String(i === inv.active));
      if (p.status === 'invited') o.setAttribute('aria-disabled', 'true');
      o.appendChild(el('span', 'co-sug-name', p.username));
      if (p.status) o.appendChild(el('span', 'co-sub', tr(`sug_${p.status}`)));
      o.addEventListener('mousedown', e => e.preventDefault());   // le champ garde le focus
      o.addEventListener('click', () => _pickSug(i));
      list.appendChild(o);
    });
    list.hidden = !players.length;
    status.textContent = inv.note; status.hidden = !inv.note;
    input.setAttribute('aria-expanded', String(!!players.length));
    if (inv.active >= 0) input.setAttribute('aria-activedescendant', `co-sug-${inv.active}`); else input.removeAttribute('aria-activedescendant');
  }
  function _pickSug(i) {
    const p = inv.players[i];
    if (!p || p.status === 'invited') return;
    ui.invitee = p.username; inv.input.value = p.username;
    _closeSug();
    inv.input.focus({ preventScroll: true });
  }
  function _moveSug(step) {
    const n = inv.players.length;
    for (let k = 1, i = inv.active < 0 && step < 0 ? n : inv.active; k <= n; k++) {
      i = (i + step + n) % n;
      if (inv.players[i].status !== 'invited') { inv.active = i; _drawSug(); return; }
    }
  }
  function _typeSug() {
    clearTimeout(inv.timer);
    const seq = ++inv.seq, q = ui.invitee.trim();
    inv.active = -1;
    if (q.length < SUG_MIN) { inv.players = []; inv.note = ''; _drawSug(); return; }
    if (!inv.players.length) inv.note = tr('sug_wait');
    _drawSug();
    inv.timer = setTimeout(async () => {
      const r = await call('GET', `/api/companies/invitees?q=${encodeURIComponent(q)}`);
      if (seq !== inv.seq) return;   // réponse d'une saisie dépassée
      inv.players = r.ok && r.data && Array.isArray(r.data.players) ? r.data.players : [];
      inv.note = !r.ok ? tr('sug_off') : inv.players.length ? '' : tr('sug_none', { q });
      _drawSug();
    }, SUG_WAIT_MS);
  }
  async function _sendInvite() {
    if (ui.busy) return;
    const name = ui.invitee.trim();
    _closeSug();
    if (!name) { _say('invite', 'err', tr('e_empty')); return; }
    inv.send.setAttribute('aria-busy', 'true');
    try {
      await act('POST', '/api/companies/invite', { username: name },
        d => { if (ui.invitee.trim() === name) ui.invitee = ''; return tr('invite_sent', { name: d.invitee }); }, 'invite', { q: name });
    } finally { inv.send.removeAttribute('aria-busy'); }
  }
  function _inviteField() {
    if (!inv) {
      const box = el('div', 'co-invite-field'), row = el('div', 'co-row co-inline');
      const input = document.createElement('input');
      input.type = 'text'; input.maxLength = 40; input.className = 'co-input co-grow'; input.dataset.fk = 'invitee';
      input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('autocapitalize', 'none');
      input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-controls', 'co-sug-list');
      const send = btn('', 'co-btn-primary co-btn-sm', _sendInvite); send.dataset.fk = 'invite-send';
      const list = el('ul', 'co-sugs'); list.id = 'co-sug-list'; list.setAttribute('role', 'listbox');
      const status = el('p', 'co-note co-sug-note'); status.setAttribute('role', 'status');
      inv = { box, input, send, list, status, players: [], active: -1, note: '', seq: 0, timer: null };
      input.addEventListener('input', () => { ui.invitee = input.value; input.removeAttribute('aria-invalid'); _unsay(); _typeSug(); });
      input.addEventListener('keydown', e => {
        if (e.isComposing) return;
        const open = inv.players.length > 0;
        if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); _moveSug(e.key === 'ArrowDown' ? 1 : -1); }
        else if (e.key === 'Enter') { e.preventDefault(); if (open && inv.active >= 0) _pickSug(inv.active); else _sendInvite(); }
        else if (e.key === 'Escape' && (open || inv.note)) { e.preventDefault(); e.stopPropagation(); _closeSug(); }
      });
      row.append(input, send); box.append(row, list, status);
    }
    inv.input.placeholder = tr('invite_ph'); inv.input.setAttribute('aria-label', tr('invite_ph'));
    inv.list.setAttribute('aria-label', tr('sug_label')); inv.send.textContent = tr('invite_send');
    if (inv.input.value !== ui.invitee) inv.input.value = ui.invitee;
    const bad = !!ui.msg && ui.msg.at === 'invite' && ui.msg.kind === 'err';
    if (bad) { inv.input.setAttribute('aria-invalid', 'true'); inv.input.setAttribute('aria-describedby', 'co-msg-invite'); }
    else { inv.input.removeAttribute('aria-invalid'); inv.input.removeAttribute('aria-describedby'); }
    _drawSug();
    return inv.box;
  }

  function _inviteBox(c) {
    const box = el('div', 'co-sub-box');
    box.appendChild(el('h4', null, tr('invite_title')));
    box.appendChild(_inviteField());
    _put(box, 'invite');
    const link = (c.invites || []).find(i => i.kind === 'link');
    const url = link ? `${location.origin}/?compagnie=${encodeURIComponent(link.token)}` : null;
    if (url) {
      const lr = el('div', 'co-row');
      const li = document.createElement('input'); li.type = 'text'; li.readOnly = true; li.value = url; li.className = 'co-input co-grow';
      li.setAttribute('aria-label', tr('link_title'));
      li.addEventListener('focus', () => li.select());
      lr.appendChild(li);
      lr.appendChild(btn(tr('link_copy'), 'co-btn-sm', async () => {
        try { await navigator.clipboard.writeText(url); _say('link', 'ok', tr('link_copied')); } catch (_) { li.focus(); li.select(); }
      }));
      box.appendChild(lr);
      box.appendChild(el('p', 'co-note', tr('link_valid', { when: fmtDate(link.expiresAt) })));
    }
    box.appendChild(btn(tr('link_make'), 'co-btn-outline co-btn-sm', () => act('POST', '/api/companies/invite-link', {}, null, 'link')));
    _put(box, 'link');
    const users = (c.invites || []).filter(i => i.kind === 'user');
    if (users.length || link) {
      box.appendChild(el('h4', null, tr('pending')));
      for (const i of c.invites) {
        const r = el('div', 'co-row');
        r.appendChild(el('span', 'co-grow co-sub', i.kind === 'link' ? tr('pending_link', { when: fmtDate(i.expiresAt) }) : tr('pending_user', { name: i.username, when: fmtDate(i.expiresAt) })));
        r.appendChild(btn(tr('cancel'), 'co-btn-sm', () => act('POST', `/api/companies/invites/${i.id}/cancel`, {}, null, 'link')));
        box.appendChild(r);
      }
    }
    return box;
  }

  function _renderRanking(s) {
    const box = el('div', 'co-box');
    if (!s.season) {
      box.appendChild(el('p', 'co-note', tr('no_season')));
    } else {
      box.appendChild(el('h3', null, tr('ranking_title', { season: s.season.name })));
      if (!s.ranking.length) box.appendChild(el('p', 'co-note', tr('ranking_none')));
      else {
        const ol = el('ol', 'co-ranking');
        for (const r of s.ranking) {
          const li = el('li', `co-rank-row${s.company && s.company.id === r.companyId ? ' me' : ''}`);
          li.appendChild(el('span', 'co-rank-n', `${r.rank}.`));
          const who = el('span', 'co-grow');
          who.appendChild(el('strong', null, r.name));
          const extra = r.dissolved ? tr('dissolved') : !r.complete ? tr('incomplete') : '';
          who.appendChild(el('span', 'co-sub', ` ${r.members.map(m => m.username).join(' & ')}${extra ? ` · ${extra}` : ''}`));
          li.appendChild(who);
          li.appendChild(el('span', 'co-rank-score', num(r.score)));
          ol.appendChild(li);
        }
        box.appendChild(ol);
        if (s.rankedCount > s.ranking.length) box.appendChild(el('p', 'co-note', tr('ranking_more', { n: s.rankedCount })));
      }
    }
    if (s.last && s.last.top.length) {
      box.appendChild(el('h4', null, tr('last_title', { season: s.last.seasonName || '' })));
      const ol = el('ol', 'co-ranking co-last');
      for (const r of s.last.top) {
        const li = el('li', 'co-rank-row');
        li.appendChild(el('span', 'co-rank-n', ['🥇', '🥈', '🥉'][r.rank - 1] || `${r.rank}.`));
        const who = el('span', 'co-grow'); who.appendChild(el('strong', null, r.name)); who.appendChild(el('span', 'co-sub', ` ${r.members.join(' & ')}`));
        li.appendChild(who);
        li.appendChild(el('span', 'co-rank-score', num(r.score)));
        ol.appendChild(li);
      }
      box.appendChild(ol);
    }
    _body.appendChild(box);
  }

  // ── Cycle de vie ───────────────────────────────────────────────────────────
  function init(d) { deps = { ...deps, ...d }; }

  /** Appelé à la connexion (compte) ou à la déconnexion (null). */
  async function onAccount(acc) {
    account = acc && acc.id ? { id: acc.id, username: acc.username } : null;
    if (!account) {
      _disable();
      if (pendingLink() && !guestNoticeShown) { guestNoticeShown = true; setTimeout(() => deps.toast('👥', tr('guest_link'), 'info'), 1500); }
      return;
    }
    linkPreview = null;
    ui.name = ''; ui.invitee = ''; ui.msg = null; _closeSug();
    await refresh();
  }

  if (typeof document !== 'undefined') {
    _captureLink();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && enabled) refresh(); });
  }
  try { I18n.onLangChange(() => { if (enabled) { _renderEntry(); render(); } }); } catch (_) {}

  return { init, onAccount, refresh, openModal, closeModal, mountEntry, tr, pendingLink, _txt: TXT, get enabled() { return enabled; } };
})();
if (typeof module !== 'undefined') module.exports = DigCompanies;
