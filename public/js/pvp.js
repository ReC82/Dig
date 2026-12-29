/**
 * pvp.js — Duels PvP quotidiens 1/2/3 minutes, ASYNCHRONES (#126, cadrage du propriétaire du 09/12/2026).
 *
 * Invisible tant que le serveur ne l'ouvre pas à ce compte (GET /api/pvp/state → 404 quand le drapeau est OFF,
 * ou pour un compte non pilote) : aucun bouton, aucune popup, aucune requête répétée.
 *
 * Déroulé : chaque joueur joue SA manche quand il veut. Le créateur lance un défi et joue tout de suite ; il peut
 * ensuite quitter le jeu. Un autre joueur qui n'a pas encore joué cette durée aujourd'hui relève le défi plus tard et joue la même arène. Le
 * réseau n'est nécessaire que pour recevoir la configuration et envoyer le résultat, jamais pendant la manche.
 *
 * Arène : vrai minage visuel des blocs du jeu (mêmes icônes), suite de blocs et PV fixés par le serveur, pioche
 * standard (1 dégât par tap), sans bonus, critique, Auto-Dig ni réserve de pioche, et sans aucun gain ordinaire
 * (pièces, XP, profondeur, objets). Un tap manuel (pointerdown / touche non répétée, événement de confiance)
 * = un point ; deux taps à moins de `minIntervalMs` = un seul (comme le serveur). Chronomètre local monotone
 * (performance.now) ; le temps écoulé est mémorisé : un rechargement, une pause ou un changement d'horloge ne
 * rendent jamais de temps. Journal persistant (IndexedDB, à défaut localStorage), envoyé une fois à la fin,
 * renvoyé à l'identique après une coupure (idempotent côté serveur). Seul le serveur décide du résultat.
 */
const DigPvp = (() => {
  'use strict';

  const TXT = {
    fr: {
      solo: '🗼 Défi solo, sans adversaire',
      entry: 'Duel', title: '⚔️ Duels', close: 'Fermer',
      today: 'Manches du jour : {used}/{max}', frags_today: 'Fragments gagnés aujourd\'hui : {n}/{max} 🔮',
      all_done: 'Tes 3 manches du jour sont jouées. Nouvelles manches à {when}.',
      tier: '{d} · {r} 🔮', min: '{n} min', sec: '{n} s',
      create: '⚔️ Lancer un défi de {d}', create_hint: 'Tu joues ta manche maintenant. Un autre joueur la relèvera plus tard, même si tu n\'es plus là.',
      open_title: 'Défis à relever', open_none: 'Aucun défi à relever pour l\'instant : lance le tien !', open_other: '{n} défi(s) attendent à une durée que tu as déjà jouée aujourd\'hui.',
      accept: 'Relever', playing: 'Ta manche de {d} est en cours.', resume: '▶️ Reprendre ma manche',
      waiting_title: 'Mes défis en attente', waiting_open: 'En attente d\'un adversaire · jusqu\'à la fin de la saison ({t})', waiting_play: '{name} joue sa manche…',
      my_score: 'Ton score : {n} taps · {b} blocs',
      history: 'Derniers duels', history_none: 'Aucun duel pour l\'instant.',
      win: 'Victoire', loss: 'Défaite', tie: 'Égalité', absent: 'Absent', invalid: 'Non valide', low_activity: 'Trop peu de taps',
      void: 'Sans résultat', unmatched: 'Sans adversaire', season_over: 'Expiré – saison terminée',
      already_waiting: 'Ton défi de {d} attend déjà un adversaire.', arena_closed_season: 'La saison s\'est terminée pendant ta manche : elle est enregistrée, mais ton défi n\'est pas publié. Rien de perdu.', left_dh: '{d} j {h} h', left_hm: '{h} h {m} min',
      vs: 'contre {name}', nobody: 'personne',
      collect: 'Récupérer {n} 🔮', collected: 'Duel gagné : +{n} 🔮 fragment(s) !',
      notif_result: 'Duel contre {name} : {out}', notif_win: 'Duel gagné contre {name} : +{n} 🔮 !',
      not_eligible: 'Casse d\'abord {n} blocs à la main pour débloquer les duels.', antibot: 'Vérification anti-bot en cours : les duels attendent.',
      rules_title: 'Règles',
      rules: 'Choisis ta durée : 1 min (1 🔮), 2 min (2 🔮) ou 3 min (3 🔮), chacune une fois par jour, dans l\'ordre que tu veux, jusqu\'à 6 🔮 par jour. Tu joues ta manche quand tu veux, ton adversaire joue la sienne plus tard : vous n\'avez pas besoin d\'être connectés en même temps. Les deux manches ont exactement les mêmes blocs, sans pioche, bonus ni Auto-Dig. Chaque tap fait 1 dégât ; le plus de taps gagne. Tu ne vois le score de l\'autre qu\'après ta manche. Un défi sans adversaire reste ouvert jusqu\'à la fin de la saison, puis se ferme sans perte. Un seul défi en attente par durée. L\'arène ne rapporte rien d\'autre que les fragments du gagnant. Défaite ou égalité : rien de perdu.',
      arena_tap: 'Tape le bloc !', arena_get_ready: 'Prépare-toi… {n}', arena_score: 'Taps', arena_time: 'Temps', arena_blocks: 'Blocs',
      arena_offline_ok: 'Pas besoin de réseau pendant la manche.',
      arena_sending: 'Envoi du résultat…', arena_retry: 'Hors ligne : ton résultat sera envoyé dès le retour du réseau.',
      arena_open: 'Manche enregistrée : {n} taps, {b} blocs. Ton défi est ouvert : tu verras le résultat quand un joueur l\'aura relevé.',
      arena_closed_low: 'Trop peu de taps (au moins {n}) : ton défi n\'est pas publié.', arena_closed_invalid: 'Ta manche n\'a pas été validée : ton défi n\'est pas publié.',
      arena_win: '🏆 Victoire ! {me} taps contre {other}', arena_loss: 'Défaite : {me} taps contre {other}. Rien de perdu !',
      arena_tie: 'Égalité : {me} taps partout. Manche comptée, sans récompense.', arena_invalid: 'Ta manche n\'a pas été validée : aucun point.',
      arena_low: 'Trop peu de taps pour gagner (au moins {n}).', arena_void: 'Aucun gagnant pour ce duel.',
      arena_reward: '+{n} 🔮 fragment(s)', arena_late: 'Le délai d\'envoi est dépassé.',
      intro_title: '⚔️ Les duels PvP sont arrivés !',
      intro_text: 'Défie les autres joueurs en 3 manches par jour de 1, 2 et 3 minutes et gagne jusqu\'à 6 fragments 🔮 par jour. Tu joues ta manche quand tu veux : ton adversaire jouera la sienne plus tard, sur les mêmes blocs.',
      intro_go: 'Voir les défis', intro_later: 'Plus tard',
      err: 'Action impossible : {msg}',
    },
    en: {
      solo: '🗼 Solo challenge, no opponent',
      entry: 'Duel', title: '⚔️ Duels', close: 'Close',
      today: 'Today\'s rounds: {used}/{max}', frags_today: 'Fragments won today: {n}/{max} 🔮',
      all_done: 'You\'ve played your 3 rounds for today. New rounds at {when}.',
      tier: '{d} · {r} 🔮', min: '{n} min', sec: '{n} s',
      create: '⚔️ Post a {d} challenge', create_hint: 'You play your round now. Another player will take it on later, even if you\'re gone.',
      open_title: 'Challenges to take on', open_none: 'No challenge to take on right now: post your own!', open_other: '{n} challenge(s) waiting at a length you already played today.',
      accept: 'Take it on', playing: 'Your {d} round is in progress.', resume: '▶️ Resume my round',
      waiting_title: 'My pending challenges', waiting_open: 'Waiting for an opponent · until the end of the season ({t})', waiting_play: '{name} is playing their round…',
      my_score: 'Your score: {n} taps · {b} blocks',
      history: 'Latest duels', history_none: 'No duel yet.',
      win: 'Win', loss: 'Loss', tie: 'Draw', absent: 'Absent', invalid: 'Not valid', low_activity: 'Too few taps',
      void: 'No result', unmatched: 'No opponent', season_over: 'Expired – season over',
      already_waiting: 'Your {d} challenge is already waiting for an opponent.', arena_closed_season: 'The season ended during your round: it is saved, but your challenge is not published. Nothing lost.', left_dh: '{d} d {h} h', left_hm: '{h} h {m} min',
      vs: 'vs {name}', nobody: 'nobody',
      collect: 'Collect {n} 🔮', collected: 'Duel won: +{n} 🔮 fragment(s)!',
      notif_result: 'Duel vs {name}: {out}', notif_win: 'Duel won vs {name}: +{n} 🔮!',
      not_eligible: 'Break {n} blocks by hand first to unlock duels.', antibot: 'Anti-bot check in progress: duels are on hold.',
      rules_title: 'Rules',
      rules: 'Pick your length: 1 min (1 🔮), 2 min (2 🔮) or 3 min (3 🔮), each once a day, in any order, up to 6 🔮 a day. You play your round whenever you like and your opponent plays theirs later: you don\'t need to be online at the same time. Both rounds have exactly the same blocks, with no pickaxe, bonus or Auto-Dig. Each tap deals 1 damage; most taps wins. You only see the other score after your round. A challenge with no opponent stays open until the end of the season, then closes with nothing lost. Only one pending challenge per length. The arena gives nothing but the winner\'s fragments. Loss or draw: nothing lost.',
      arena_tap: 'Tap the block!', arena_get_ready: 'Get ready… {n}', arena_score: 'Taps', arena_time: 'Time', arena_blocks: 'Blocks',
      arena_offline_ok: 'No network needed during the round.',
      arena_sending: 'Sending your result…', arena_retry: 'Offline: your result will be sent as soon as you\'re back online.',
      arena_open: 'Round saved: {n} taps, {b} blocks. Your challenge is open: you\'ll see the result once a player takes it on.',
      arena_closed_low: 'Too few taps (at least {n}): your challenge isn\'t posted.', arena_closed_invalid: 'Your round wasn\'t validated: your challenge isn\'t posted.',
      arena_win: '🏆 Victory! {me} taps to {other}', arena_loss: 'Defeat: {me} taps to {other}. Nothing lost!',
      arena_tie: 'Draw: {me} taps each. The round counts, no reward.', arena_invalid: 'Your round wasn\'t validated: no points.',
      arena_low: 'Too few taps to win (at least {n}).', arena_void: 'No winner for this duel.',
      arena_reward: '+{n} 🔮 fragment(s)', arena_late: 'The sending deadline has passed.',
      intro_title: '⚔️ PvP duels are here!',
      intro_text: 'Challenge other players in 3 rounds a day of 1, 2 and 3 minutes and win up to 6 fragments 🔮 a day. Play your round whenever you like: your opponent will play theirs later, on the same blocks.',
      intro_go: 'See challenges', intro_later: 'Later',
      err: 'Action not possible: {msg}',
    },
    nl: {
      solo: '🗼 Solo-uitdaging, zonder tegenstander',
      entry: 'Duel', title: '⚔️ Duels', close: 'Sluiten',
      today: 'Rondes vandaag: {used}/{max}', frags_today: 'Fragmenten gewonnen vandaag: {n}/{max} 🔮',
      all_done: 'Je hebt je 3 rondes van vandaag gespeeld. Nieuwe rondes om {when}.',
      tier: '{d} · {r} 🔮', min: '{n} min', sec: '{n} s',
      create: '⚔️ Plaats een uitdaging van {d}', create_hint: 'Je speelt je ronde nu. Een andere speler neemt ze later aan, ook als jij er niet meer bent.',
      open_title: 'Uitdagingen om aan te nemen', open_none: 'Nu geen uitdaging om aan te nemen: plaats je eigen!', open_other: '{n} uitdaging(en) wachten met een duur die je vandaag al speelde.',
      accept: 'Aannemen', playing: 'Je ronde van {d} loopt.', resume: '▶️ Mijn ronde hervatten',
      waiting_title: 'Mijn wachtende uitdagingen', waiting_open: 'Wachten op een tegenstander · tot het einde van het seizoen ({t})', waiting_play: '{name} speelt zijn ronde…',
      my_score: 'Jouw score: {n} tikken · {b} blokken',
      history: 'Laatste duels', history_none: 'Nog geen duel.',
      win: 'Gewonnen', loss: 'Verloren', tie: 'Gelijkspel', absent: 'Afwezig', invalid: 'Ongeldig', low_activity: 'Te weinig tikken',
      void: 'Geen resultaat', unmatched: 'Geen tegenstander', season_over: 'Verlopen – seizoen voorbij',
      already_waiting: 'Je uitdaging van {d} wacht al op een tegenstander.', arena_closed_season: 'Het seizoen eindigde tijdens je ronde: ze is bewaard, maar je uitdaging wordt niet gepubliceerd. Niets kwijt.', left_dh: '{d} d {h} u', left_hm: '{h} u {m} min',
      vs: 'tegen {name}', nobody: 'niemand',
      collect: '{n} 🔮 ophalen', collected: 'Duel gewonnen: +{n} 🔮 fragment(en)!',
      notif_result: 'Duel tegen {name}: {out}', notif_win: 'Duel gewonnen tegen {name}: +{n} 🔮!',
      not_eligible: 'Breek eerst {n} blokken met de hand om duels te ontgrendelen.', antibot: 'Anti-botcontrole bezig: de duels wachten.',
      rules_title: 'Regels',
      rules: 'Kies je duur: 1 min (1 🔮), 2 min (2 🔮) of 3 min (3 🔮), elk één keer per dag, in de volgorde die je wilt, tot 6 🔮 per dag. Je speelt je ronde wanneer je wilt en je tegenstander speelt de zijne later: jullie hoeven niet tegelijk online te zijn. Beide rondes hebben precies dezelfde blokken, zonder houweel, bonus of Auto-Dig. Elke tik doet 1 schade; de meeste tikken wint. Je ziet de andere score pas na je ronde. Een uitdaging zonder tegenstander blijft open tot het einde van het seizoen en sluit dan zonder verlies. Eén wachtende uitdaging per duur. De arena levert niets op behalve de fragmenten van de winnaar. Verloren of gelijkspel: niets kwijt.',
      arena_tap: 'Tik op het blok!', arena_get_ready: 'Maak je klaar… {n}', arena_score: 'Tikken', arena_time: 'Tijd', arena_blocks: 'Blokken',
      arena_offline_ok: 'Geen netwerk nodig tijdens de ronde.',
      arena_sending: 'Resultaat verzenden…', arena_retry: 'Offline: je resultaat wordt verzonden zodra je weer online bent.',
      arena_open: 'Ronde opgeslagen: {n} tikken, {b} blokken. Je uitdaging staat open: je ziet het resultaat zodra een speler ze aanneemt.',
      arena_closed_low: 'Te weinig tikken (minstens {n}): je uitdaging wordt niet geplaatst.', arena_closed_invalid: 'Je ronde werd niet gevalideerd: je uitdaging wordt niet geplaatst.',
      arena_win: '🏆 Gewonnen! {me} tikken tegen {other}', arena_loss: 'Verloren: {me} tikken tegen {other}. Niets kwijt!',
      arena_tie: 'Gelijkspel: {me} tikken elk. De ronde telt, zonder beloning.', arena_invalid: 'Je ronde werd niet gevalideerd: geen punten.',
      arena_low: 'Te weinig tikken om te winnen (minstens {n}).', arena_void: 'Geen winnaar voor dit duel.',
      arena_reward: '+{n} 🔮 fragment(en)', arena_late: 'De verzendtermijn is verstreken.',
      intro_title: '⚔️ De PvP-duels zijn er!',
      intro_text: 'Daag andere spelers uit in 3 rondes per dag van 1, 2 en 3 minuten en win tot 6 fragmenten 🔮 per dag. Speel je ronde wanneer je wilt: je tegenstander speelt de zijne later, op dezelfde blokken.',
      intro_go: 'Uitdagingen bekijken', intro_later: 'Later',
      err: 'Actie niet mogelijk: {msg}',
    },
    es: {
      solo: '🗼 Reto en solitario, sin rival',
      entry: 'Duelo', title: '⚔️ Duelos', close: 'Cerrar',
      today: 'Rondas de hoy: {used}/{max}', frags_today: 'Fragmentos ganados hoy: {n}/{max} 🔮',
      all_done: 'Ya jugaste tus 3 rondas de hoy. Nuevas rondas a las {when}.',
      tier: '{d} · {r} 🔮', min: '{n} min', sec: '{n} s',
      create: '⚔️ Lanzar un reto de {d}', create_hint: 'Juegas tu ronda ahora. Otro jugador la aceptará más tarde, aunque ya no estés.',
      open_title: 'Retos por aceptar', open_none: 'Ahora no hay ningún reto por aceptar: ¡lanza el tuyo!', open_other: '{n} reto(s) esperan con una duración que ya jugaste hoy.',
      accept: 'Aceptar', playing: 'Tu ronda de {d} está en curso.', resume: '▶️ Reanudar mi ronda',
      waiting_title: 'Mis retos pendientes', waiting_open: 'Esperando a un rival · hasta el final de la temporada ({t})', waiting_play: '{name} está jugando su ronda…',
      my_score: 'Tu puntuación: {n} toques · {b} bloques',
      history: 'Últimos duelos', history_none: 'Aún no hay duelos.',
      win: 'Victoria', loss: 'Derrota', tie: 'Empate', absent: 'Ausente', invalid: 'No válido', low_activity: 'Muy pocos toques',
      void: 'Sin resultado', unmatched: 'Sin rival', season_over: 'Caducado – temporada terminada',
      already_waiting: 'Tu reto de {d} ya espera a un rival.', arena_closed_season: 'La temporada terminó durante tu ronda: queda guardada, pero tu reto no se publica. No pierdes nada.', left_dh: '{d} d {h} h', left_hm: '{h} h {m} min',
      vs: 'contra {name}', nobody: 'nadie',
      collect: 'Recoger {n} 🔮', collected: '¡Duelo ganado: +{n} 🔮 fragmento(s)!',
      notif_result: 'Duelo contra {name}: {out}', notif_win: '¡Duelo ganado contra {name}: +{n} 🔮!',
      not_eligible: 'Rompe primero {n} bloques a mano para desbloquear los duelos.', antibot: 'Verificación anti-bot en curso: los duelos esperan.',
      rules_title: 'Reglas',
      rules: 'Elige tu duración: 1 min (1 🔮), 2 min (2 🔮) o 3 min (3 🔮), cada una una vez al día, en el orden que quieras, hasta 6 🔮 al día. Juegas tu ronda cuando quieras y tu rival juega la suya más tarde: no hace falta estar conectados a la vez. Las dos rondas tienen exactamente los mismos bloques, sin pico, bonus ni Auto-Dig. Cada toque hace 1 de daño; gana quien más toque. Solo ves la puntuación del otro después de tu ronda. Un reto sin rival sigue abierto hasta el final de la temporada y luego se cierra sin pérdida. Un solo reto pendiente por duración. La arena no da nada más que los fragmentos del ganador. Derrota o empate: no pierdes nada.',
      arena_tap: '¡Toca el bloque!', arena_get_ready: 'Prepárate… {n}', arena_score: 'Toques', arena_time: 'Tiempo', arena_blocks: 'Bloques',
      arena_offline_ok: 'No necesitas red durante la ronda.',
      arena_sending: 'Enviando el resultado…', arena_retry: 'Sin conexión: tu resultado se enviará en cuanto vuelva la red.',
      arena_open: 'Ronda guardada: {n} toques, {b} bloques. Tu reto está abierto: verás el resultado cuando un jugador lo acepte.',
      arena_closed_low: 'Muy pocos toques (al menos {n}): tu reto no se publica.', arena_closed_invalid: 'Tu ronda no se validó: tu reto no se publica.',
      arena_win: '🏆 ¡Victoria! {me} toques contra {other}', arena_loss: 'Derrota: {me} toques contra {other}. ¡No pierdes nada!',
      arena_tie: 'Empate: {me} toques cada uno. La ronda cuenta, sin recompensa.', arena_invalid: 'Tu ronda no se validó: ningún punto.',
      arena_low: 'Muy pocos toques para ganar (al menos {n}).', arena_void: 'No hay ganador en este duelo.',
      arena_reward: '+{n} 🔮 fragmento(s)', arena_late: 'El plazo de envío ha pasado.',
      intro_title: '⚔️ ¡Llegan los duelos PvP!',
      intro_text: 'Reta a otros jugadores en 3 rondas al día de 1, 2 y 3 minutos y gana hasta 6 fragmentos 🔮 al día. Juega tu ronda cuando quieras: tu rival jugará la suya más tarde, con los mismos bloques.',
      intro_go: 'Ver los retos', intro_later: 'Más tarde',
      err: 'Acción imposible: {msg}',
    },
  };

  const _lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(key, vars = {}) {
    const d = TXT[_lang()] || TXT.en;
    const s = d[key] ?? TXT.fr[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  }

  // ── Dépendances fournies par main.js ────────────────────────────────────────
  let deps = { api: null, toast: () => {}, collect: null, quiet: () => false };
  let account = null;       // { id, username } ou null
  let state = null;         // dernier GET /api/pvp/state
  let enabled = false;      // le serveur ouvre le PvP à ce compte
  let offset = 0;           // heure serveur − heure locale (ms), recalculée à chaque réponse
  let pollTimer = null;
  let arena = null;         // manche affichée
  let introShown = false;
  const submitting = new Set();
  let collecting = false;

  const serverNow = () => Date.now() + offset;
  const fmtDur = s => (s % 60 === 0 ? tr('min', { n: s / 60 }) : tr('sec', { n: s }));
  const fmtLeft = ms => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    if (s >= 3600) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  /** Temps restant avant la fin de la saison, arrondi comme l'écran Saison (jours + heures, puis heures + minutes). */
  const fmtSeasonLeft = ms => {
    const v = Math.max(0, ms), d = Math.floor(v / 86_400_000), h = Math.floor((v % 86_400_000) / 3_600_000);
    return d ? tr('left_dh', { d, h }) : tr('left_hm', { h, m: Math.floor((v % 3_600_000) / 60_000) });
  };

  /** Bloc n° `i` : le cycle de l'arène se répète indéfiniment (même règle que le serveur, aucun épuisement). */
  function blockAt(cfg, i) {
    const n = cfg.blocks.length;
    return n ? cfg.blocks[((i % n) + n) % n] : null;
  }

  /** Rejeu identique au serveur : `n` taps valides → blocs cassés et PV restants. */
  function replay(cfg, n) {
    const cyc = cfg.blocks.reduce((t, b) => t + b[1], 0);
    let dmg = Math.max(0, n) * cfg.damage, broken = 0;
    if (cyc > 0 && dmg >= cyc) { const k = Math.floor(dmg / cyc); broken = k * cfg.blocks.length; dmg -= k * cyc; }
    for (let i = 0; i < cfg.blocks.length; i++) {
      const hp = cfg.blocks[i][1];
      if (dmg < hp) return { broken, hpLeft: hp - dmg };
      dmg -= hp; broken++;
    }
    return { broken, hpLeft: 0 };
  }

  // ── Journal persistant (IndexedDB, à défaut localStorage) ────────────────────
  const IDB_NAME = 'dig-pvp', STORE = 'journals', LS_PREFIX = 'dig_pvp_journal_';
  let _dbp = null;
  function _db() {
    if (_dbp) return _dbp;
    _dbp = new Promise(resolve => {
      try {
        if (typeof indexedDB === 'undefined') return resolve(null);
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'id' }); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch (_) { resolve(null); }
    });
    return _dbp;
  }
  async function jPut(rec) {
    const db = await _db();
    if (!db) { try { localStorage.setItem(LS_PREFIX + rec.id, JSON.stringify(rec)); } catch (_) {} return; }
    await new Promise(res => { try { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(rec); tx.oncomplete = res; tx.onerror = res; tx.onabort = res; } catch (_) { res(); } });
  }
  async function jGet(id) {
    const db = await _db();
    if (!db) { try { return JSON.parse(localStorage.getItem(LS_PREFIX + id) || 'null'); } catch (_) { return null; } }
    return new Promise(res => { try { const r = db.transaction(STORE).objectStore(STORE).get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); } catch (_) { res(null); } });
  }
  async function jAll() {
    const db = await _db();
    if (!db) {
      const out = [];
      try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(LS_PREFIX)) out.push(JSON.parse(localStorage.getItem(k))); } } catch (_) {}
      return out;
    }
    return new Promise(res => { try { const r = db.transaction(STORE).objectStore(STORE).getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); } catch (_) { res([]); } });
  }
  async function jDel(id) {
    const db = await _db();
    if (!db) { try { localStorage.removeItem(LS_PREFIX + id); } catch (_) {} return; }
    await new Promise(res => { try { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(id); tx.oncomplete = res; tx.onerror = res; } catch (_) { res(); } });
  }

  // ── Réseau (jamais pendant la manche) ─────────────────────────────────────
  async function call(method, url, body) {
    if (!deps.api) return { ok: false, status: 0, data: {} };
    const t0 = Date.now();
    try {
      const r = await deps.api(method, url, body);
      const t1 = Date.now();
      if (r.data && r.data.serverTime) offset = Date.parse(r.data.serverTime) - (t0 + t1) / 2;
      return r;
    } catch (_) { return { ok: false, status: 0, data: {} }; }
  }

  async function refresh() {
    if (!account) { _disable(); return null; }
    if (arena && arena.phase === 'play') { _schedule(); return state; }   // aucun appel pendant la manche
    const r = await call('GET', '/api/pvp/state');
    if (!r.ok) {
      if (r.status === 404 || r.status === 401) _disable();
      else _schedule();
      return null;
    }
    enabled = true;
    state = r.data;
    _notifyResults();
    // Manche commencée sur cet appareil (journal local) : le temps court, on rouvre l'arène tout de suite
    const p = state.playing;
    if (p && p.myTurn && !arena) {
      const rec = await jGet(p.id);
      if (rec && rec.userId === account.id && !rec.done) openArena(p);
    }
    _renderEntry();
    if (_modal && !_modal.hidden && !arena) render();
    if (state.pendingFragments > 0 && !arena) collect();
    if (!state.introSeen && !introShown && !arena && !deps.quiet()) _showIntro();   // #120 : pas pendant une Rage (prochaine lecture)
    _schedule();
    return state;
  }

  /**
   * Résultat d'un de mes défis arrivé pendant mon absence (créateur) : une notification par duel, même après
   * rechargement (identifiants déjà annoncés mémorisés dans ce navigateur). L'adversaire voit son résultat
   * directement dans l'arène.
   */
  function _notifyResults() {
    const key = `dig_pvp_notified_${account.id}`;
    let seen = [];
    try { seen = JSON.parse(localStorage.getItem(key) || '[]'); } catch (_) {}
    if (!Array.isArray(seen)) seen = [];
    let changed = false;
    for (const h of state.history || []) {
      if (h.role !== 'creator' || h.status !== 'finished' || seen.includes(h.id)) continue;
      if (Date.parse(h.finishedAt) < serverNow() - 3 * 86_400_000) continue;
      if (h.outcome === 'win' && h.fragments > 0) deps.toast('⚔️', tr('notif_win', { name: h.opponent || '?', n: h.fragments }), 'success');
      else deps.toast('⚔️', tr('notif_result', { name: h.opponent || '?', out: tr(h.outcome || 'void') }), 'info');
      _dot(true);
      seen.push(h.id); changed = true;
    }
    if (changed) { try { localStorage.setItem(key, JSON.stringify(seen.slice(-50))); } catch (_) {} }
  }

  function _schedule() {
    clearTimeout(pollTimer);
    if (!enabled) return;
    const open = _modal && !_modal.hidden;
    const delay = arena && arena.phase === 'play' ? 5000 : open ? 8000 : 60_000;
    pollTimer = setTimeout(refresh, delay);
  }
  function _disable() {
    enabled = false; state = null;
    clearTimeout(pollTimer);
    if (_entry) _entry.hidden = true;
    if (_modal) _modal.hidden = true;
    if (_intro) _intro.hidden = true;
  }

  // ── Bouton d'entrée, fenêtre, popup de lancement ───────────────────────────
  let _entry = null, _modal = null, _body = null, _intro = null;
  function _ensureDom() {
    if (_entry) return;
    _entry = document.createElement('button');
    _entry.id = 'btn-pvp'; _entry.type = 'button'; _entry.hidden = true;
    _entry.dataset.discNode = 'dig:pvp';   // point « nouveau » (#164)
    _entry.setAttribute('aria-haspopup', 'dialog'); _entry.setAttribute('aria-controls', 'pvp-modal');
    _entry.innerHTML = '<span class="mine-btn-i" aria-hidden="true" data-ui-icon="duel">⚔️</span><span class="pvp-entry-label mine-btn-l"></span><span class="pvp-dot" hidden></span>';
    _entry.addEventListener('click', e => { e.stopPropagation(); openModal(); });
    const host = document.getElementById('block-container') || document.body;
    host.appendChild(_entry);
    if (typeof UiIcons !== 'undefined') UiIcons.decorate(_entry);   // deux mineurs face à face (#195), épées en repli
    _modal = document.createElement('div');
    _modal.id = 'pvp-modal'; _modal.className = 'pvp-modal'; _modal.hidden = true;
    _modal.setAttribute('role', 'dialog'); _modal.setAttribute('aria-modal', 'true'); _modal.setAttribute('aria-labelledby', 'pvp-title');
    _modal.innerHTML = '<div class="pvp-sheet"><div class="pvp-head"><h2 id="pvp-title"></h2><button type="button" class="pvp-close" aria-label="×">✕</button></div><div class="pvp-body"></div></div>';
    _body = _modal.querySelector('.pvp-body');
    _modal.querySelector('.pvp-close').addEventListener('click', closeModal);
    _modal.addEventListener('pointerdown', e => e.stopPropagation());
    _modal.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); e.stopPropagation(); });
    document.body.appendChild(_modal);
  }
  function _dot(on) { const d = _entry && _entry.querySelector('.pvp-dot'); if (d) d.hidden = !on; }
  function _renderEntry() {
    _ensureDom();
    _entry.hidden = !enabled;
    _entry.querySelector('.pvp-entry-label').textContent = tr('entry');
    _entry.setAttribute('aria-label', tr('title')); _entry.title = tr('title');
    if (state && (state.playing || state.pendingFragments > 0)) _dot(true);
  }
  function openModal() {
    _ensureDom();
    _modal.hidden = false;
    _dot(false);
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('dig:pvp');   // #164 : destination consultée
    if (arena) _renderArena(); else render();
    refresh();
    const c = _modal.querySelector('.pvp-close'); if (c) c.focus();
  }
  function closeModal() {
    if (!_modal) return;
    // Pendant la manche, fermer la fenêtre n'arrête pas le temps : la manche continue et se termine seule
    _modal.hidden = true;
    if (arena && arena.phase !== 'play') arena = null;
    const e = document.getElementById('btn-pvp'); if (e && !e.hidden) e.focus();
    _schedule();
  }

  function _showIntro() {
    introShown = true;
    if (!document.body) return;
    _intro = document.createElement('div');
    _intro.className = 'pvp-modal pvp-intro'; _intro.id = 'pvp-intro';
    _intro.setAttribute('role', 'dialog'); _intro.setAttribute('aria-modal', 'true'); _intro.setAttribute('aria-labelledby', 'pvp-intro-title');
    const sheet = el('div', 'pvp-sheet pvp-intro-sheet');
    const h = el('h2', null, tr('intro_title')); h.id = 'pvp-intro-title';
    sheet.appendChild(h);
    sheet.appendChild(el('p', 'pvp-line', tr('intro_text')));
    const row = el('div', 'pvp-active');
    const done = action => { call('POST', '/api/pvp/intro-seen', { action }); if (state) state.introSeen = true; _intro.remove(); _intro = null; };
    row.appendChild(btn(tr('intro_go'), 'pvp-btn-primary', () => { done('open'); openModal(); }));
    row.appendChild(btn(tr('intro_later'), 'pvp-btn-outline', () => done('close')));
    sheet.appendChild(row);
    _intro.appendChild(sheet);
    _intro.addEventListener('pointerdown', e => e.stopPropagation());
    _intro.addEventListener('keydown', e => { if (e.key === 'Escape') done('close'); e.stopPropagation(); });
    document.body.appendChild(_intro);
    const b = _intro.querySelector('.pvp-btn-primary'); if (b) b.focus();
  }

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const btn = (text, cls, fn) => { const b = el('button', `pvp-btn ${cls || ''}`, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const OUT_ICON = { win: '🏆', loss: '➖', tie: '🤝', absent: '⏱️', invalid: '⚠️', low_activity: '💤', void: '—', unmatched: '⌛' };

  async function act(method, url, body) {
    const r = await call(method, url, body);
    if (!r.ok) { deps.toast('⚔️', tr('err', { msg: (r.data && r.data.error) || '—' }), 'warning'); await refresh(); return r; }
    if (r.data && r.data.duel && r.data.duel.myTurn) openArena(r.data.duel);
    else await refresh();
    return r;
  }

  function render() {
    if (!_modal) return;
    _modal.querySelector('#pvp-title').textContent = tr('title');
    _modal.querySelector('.pvp-close').setAttribute('aria-label', tr('close'));
    if (arena) { _renderArena(); return; }
    _body.textContent = '';
    const s = state;
    if (!s) return;
    const sum = el('div', 'pvp-summary');
    sum.appendChild(el('p', 'pvp-line', tr('today', { used: s.used, max: s.maxPerDay })));
    sum.appendChild(el('p', 'pvp-line', tr('frags_today', { n: s.fragmentsToday, max: s.maxFragmentsPerDay })));
    const chips = el('div', 'pvp-tiers');
    for (const t of s.tiers) {
      chips.appendChild(el('span', `pvp-tier${t.done ? ' done' : ' next'}`,
        `${t.done ? '✓ ' : ''}${tr('tier', { d: fmtDur(t.durationS), r: t.reward })}`));
    }
    sum.appendChild(chips);
    if (!s.next) {
      let when = '';
      try { when = new Date(Date.parse(s.nextResetAt) - offset).toLocaleTimeString(_lang(), { hour: '2-digit', minute: '2-digit' }); } catch (_) {}
      sum.appendChild(el('p', 'pvp-line pvp-next', tr('all_done', { when })));
    }
    _body.appendChild(sum);
    if (s.pendingFragments > 0) _body.appendChild(btn(tr('collect', { n: s.pendingFragments }), 'pvp-btn-primary pvp-collect', () => collect()));

    const box = el('div', 'pvp-active');
    const p = s.playing;
    if (p && p.myTurn) {
      box.appendChild(el('p', 'pvp-line pvp-strong', tr('playing', { d: fmtDur(p.durationS) })));
      box.appendChild(btn(tr('resume'), 'pvp-btn-primary pvp-resume', () => openArena(p)));
    } else if (!s.eligible) {
      box.appendChild(el('p', 'pvp-warn', s.blockedReason === 'antibot' ? tr('antibot') : tr('not_eligible', { n: s.minManualBlocks })));
    } else if (s.next) {
      // Durée au choix : un bouton par palier pas encore joué aujourd'hui (GO du propriétaire du 09/12)
      const row = el('div', 'pvp-create-row');
      const free = s.tiers.filter(x => !x.done);
      for (const t of free.filter(x => !x.waiting)) {
        row.appendChild(btn(`${tr('create', { d: fmtDur(t.durationS) })} · ${t.reward} 🔮`, 'pvp-btn-primary pvp-create',
          () => act('POST', '/api/pvp/challenges', { tier: t.index })));
      }
      if (row.childElementCount) {
        box.appendChild(row);
        box.appendChild(el('p', 'pvp-muted', tr('create_hint')));
      }
      // Un seul défi en attente par durée (#201) : on dit pourquoi le bouton manque
      for (const t of free.filter(x => x.waiting)) box.appendChild(el('p', 'pvp-muted pvp-already', tr('already_waiting', { d: fmtDur(t.durationS) })));
    }
    // #246 : personne à défier ? La Tour des mineurs se joue seul, sans quota (aucun effet sur les duels)
    if (typeof DigChallenges !== 'undefined' && DigChallenges.has('tower') && !(p && p.myTurn)) box.appendChild(btn(tr('solo'), 'pvp-btn-outline pvp-solo', () => { closeModal(); DigChallenges.play('tower'); }));
    _body.appendChild(box);

    if (s.eligible && !p && s.next) {
      _body.appendChild(el('h3', 'pvp-h3', tr('open_title')));
      if (!s.open.length) {
        _body.appendChild(el('p', 'pvp-muted', tr('open_none')));
        const avail = s.available || [];
        const others = Object.entries(s.openByTier || {}).filter(([t]) => !avail.includes(Number(t))).reduce((a, [, n]) => a + n, 0);
        if (others) _body.appendChild(el('p', 'pvp-muted', tr('open_other', { n: others })));
      }
      const ul = el('ul', 'pvp-list');
      for (const o of s.open) {
        const li = el('li', 'pvp-item');
        li.appendChild(el('span', 'pvp-who', `${o.creator} — ${tr('tier', { d: fmtDur(o.durationS), r: o.reward })}`));
        li.appendChild(btn(tr('accept'), 'pvp-btn-primary pvp-btn-sm pvp-accept', () => act('POST', `/api/pvp/duels/${o.id}/accept`)));
        ul.appendChild(li);
      }
      _body.appendChild(ul);
    }

    if (s.waiting && s.waiting.length) {
      _body.appendChild(el('h3', 'pvp-h3', tr('waiting_title')));
      const wl = el('ul', 'pvp-list');
      for (const w of s.waiting) {
        const li = el('li', 'pvp-item pvp-waiting');
        const line = w.status === 'open' ? tr('waiting_open', { t: fmtSeasonLeft(Date.parse(w.openUntil) - serverNow()) }) : tr('waiting_play', { name: w.opponent || '?' });
        li.appendChild(el('span', 'pvp-who', `${fmtDur(w.durationS)} · ${line}`));
        if (w.myScore != null) li.appendChild(el('span', 'pvp-muted', tr('my_score', { n: w.myScore, b: w.myBroken ?? 0 })));
        wl.appendChild(li);
      }
      _body.appendChild(wl);
    }

    _body.appendChild(el('h3', 'pvp-h3', tr('history')));
    if (!s.history.length) _body.appendChild(el('p', 'pvp-muted', tr('history_none')));
    const hl = el('ul', 'pvp-list pvp-history');
    for (const h of s.history) {
      const li = el('li', 'pvp-item');
      const out = h.outcome || 'void';
      const scores = h.myScore != null ? ` · ${h.myScore}${h.otherScore != null ? ` – ${h.otherScore}` : ''}` : '';
      li.appendChild(el('span', `pvp-out pvp-out-${out}`, `${OUT_ICON[out] || '—'} ${tr(h.endReason === 'season_over' ? 'season_over' : out)}`));
      li.appendChild(el('span', 'pvp-who', `${tr('vs', { name: h.opponent || tr('nobody') })} · ${fmtDur(h.durationS)}${scores}${h.fragments ? ` · +${h.fragments} 🔮` : ''}`));
      hl.appendChild(li);
    }
    _body.appendChild(hl);
    const det = el('details', 'pvp-rules');
    det.appendChild(el('summary', null, tr('rules_title')));
    det.appendChild(el('p', null, tr('rules')));
    _body.appendChild(det);
  }

  // ── Arène : minage local hors ligne ────────────────────────────────────────
  let _raf = null, _flushT = null, _saveT = null;

  /** Temps écoulé de la manche (ms), jamais en recul : max(mémorisé, horloge locale). */
  function _elapsed() {
    if (!arena) return 0;
    const byPerf = performance.now() - arena.startPerf;
    return Math.max(byPerf, arena.rec.elapsedMax || -Infinity);
  }

  async function openArena(duel) {
    _ensureDom();
    if (arena && arena.id === duel.id) { _modal.hidden = false; _renderArena(); return; }
    if (!duel.arena) { await refresh(); return; }
    let rec = await jGet(duel.id);
    if (!rec || rec.userId !== account.id) {
      // Début de manche (ou reprise sans journal, ex. autre appareil) : le temps part de la réservation serveur
      const startEpoch = Date.now() + (Date.parse(duel.startedAt) + duel.arena.countdownMs - serverNow());
      rec = { id: duel.id, userId: account.id, role: duel.role, durationS: duel.durationS, cfg: duel.arena,
        startEpoch, elapsedMax: null, taps: [], done: false, submitted: false, opponent: duel.opponent, minWin: duel.minWinScore };
      await jPut(rec);
    }
    const elapsed = Math.max(Date.now() - rec.startEpoch, rec.elapsedMax ?? -Infinity);
    arena = { id: duel.id, rec, durMs: rec.durationS * 1000, startPerf: performance.now() - elapsed, phase: 'play', msg: '' };
    _rebuildBlocks();
    _modal.hidden = false;
    _buildArena();
    if (rec.done || elapsed >= arena.durMs) { _finishPlay(); return; }
    _tick();
  }

  /** Recalcule le bloc courant à partir du nombre de taps (même rejeu que le serveur). */
  function _rebuildBlocks() {
    const r = replay(arena.rec.cfg, arena.rec.taps.length);
    arena.broken = r.broken; arena.hp = r.hpLeft; arena.last = arena.rec.taps.length ? arena.rec.taps[arena.rec.taps.length - 1] : -Infinity;
  }

  function _blockType(i) {
    const b = blockAt(arena.rec.cfg, i);
    return b ? arena.rec.cfg.materials[b[0]] : null;
  }

  function _buildArena() {
    _body.textContent = '';
    const wrap = el('div', 'pvp-arena');
    wrap.innerHTML = '<div class="pvp-arena-top">'
      + '<div><span class="pvp-k"></span><strong class="pvp-time">0:00</strong></div>'
      + '<div><span class="pvp-k"></span><strong class="pvp-score">0</strong></div>'
      + '<div><span class="pvp-k"></span><strong class="pvp-broken">0</strong></div></div>'
      + '<p class="pvp-arena-msg" role="status" aria-live="polite"></p>'
      + '<button type="button" class="pvp-block" disabled><span class="pvp-block-icon" aria-hidden="true"></span><span class="pvp-block-name"></span>'
      + '<span class="pvp-hp"><span class="pvp-hp-fill"></span></span></button>'
      + '<p class="pvp-muted pvp-offline-ok"></p>';
    const ks = wrap.querySelectorAll('.pvp-k');
    ks[0].textContent = `${tr('arena_time')} `; ks[1].textContent = `${tr('arena_score')} `; ks[2].textContent = `${tr('arena_blocks')} `;
    wrap.querySelector('.pvp-offline-ok').textContent = tr('arena_offline_ok');
    const tap = wrap.querySelector('.pvp-block');
    tap.setAttribute('aria-label', tr('arena_tap'));
    tap.addEventListener('pointerdown', _onTap);
    tap.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); _onTap(e); } });
    tap.addEventListener('click', e => e.preventDefault());
    tap.addEventListener('contextmenu', e => e.preventDefault());
    _body.appendChild(wrap);
    arena.shown = -1;
    _renderArena();
  }

  function _renderBlock() {
    const blk = _body.querySelector('.pvp-block');
    if (!blk || !arena) return;
    const type = _blockType(arena.broken);
    if (arena.shown !== arena.broken && type) {
      arena.shown = arena.broken;
      const icon = blk.querySelector('.pvp-block-icon');
      try { if (typeof IconLibrary !== 'undefined') IconLibrary.render(icon, type); else icon.textContent = type.icon; } catch (_) { icon.textContent = type.icon; }
      if (type.color) blk.style.background = type.color;
      let name = '';
      try { name = typeof Blocks !== 'undefined' ? Blocks.displayName(type) : ''; } catch (_) {}
      blk.querySelector('.pvp-block-name').textContent = name || '';
    }
    const maxHp = (blockAt(arena.rec.cfg, arena.broken) || [0, 1])[1];
    blk.querySelector('.pvp-hp-fill').style.width = `${Math.max(0, Math.min(100, (arena.hp / maxHp) * 100))}%`;
  }

  function _onTap(e) {
    if (!arena || arena.phase !== 'play' || !e.isTrusted) return;
    if (e.type === 'pointerdown' && e.button !== undefined && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const t = Math.round(_elapsed());
    if (t < 0 || t > arena.durMs) return;
    if (t - arena.last < arena.rec.cfg.minIntervalMs) return;   // rebond : un seul tap, comme le serveur
    arena.last = t;
    arena.rec.taps.push(t);
    arena.hp -= arena.rec.cfg.damage;
    if (arena.hp <= 0) {
      arena.broken++;
      const next = blockAt(arena.rec.cfg, arena.broken);
      arena.hp = next ? next[1] : 0;
      const blk = _body.querySelector('.pvp-block');
      if (blk) { blk.classList.remove('pvp-break'); void blk.offsetWidth; blk.classList.add('pvp-break'); }
    } else {
      const blk = _body.querySelector('.pvp-block');
      if (blk) { blk.classList.remove('pvp-hit'); void blk.offsetWidth; blk.classList.add('pvp-hit'); }
    }
    _renderCounters();
    _renderBlock();
    if (!_flushT) _flushT = setTimeout(() => { _flushT = null; _save(); }, 400);
  }

  function _save() {
    if (!arena) return Promise.resolve();
    arena.rec.elapsedMax = Math.max(arena.rec.elapsedMax ?? -Infinity, Math.min(_elapsed(), arena.durMs));
    return jPut(arena.rec);
  }

  function _renderCounters() {
    const s = _body.querySelector('.pvp-score'), b = _body.querySelector('.pvp-broken');
    if (s && arena) s.textContent = String(arena.rec.taps.length);
    if (b && arena) b.textContent = String(arena.broken);
  }

  function _renderArena() {
    if (!arena || !_body.querySelector('.pvp-arena')) { if (arena) _buildArena(); return; }
    const now = _elapsed();
    const tap = _body.querySelector('.pvp-block');
    const msg = _body.querySelector('.pvp-arena-msg');
    const time = _body.querySelector('.pvp-time');
    _renderCounters();
    _renderBlock();
    if (arena.phase === 'play') {
      if (now < 0) { time.textContent = fmtLeft(arena.durMs); msg.textContent = tr('arena_get_ready', { n: Math.ceil(-now / 1000) }); tap.disabled = true; }
      else { time.textContent = fmtLeft(arena.durMs - now); msg.textContent = tr('arena_tap'); tap.disabled = false; }
    } else {
      tap.disabled = true;
      time.textContent = '0:00';
      msg.textContent = arena.msg || '';
    }
  }

  function _tick() {
    cancelAnimationFrame(_raf);
    const loop = () => {
      if (!arena || arena.phase !== 'play') return;
      if (_elapsed() >= arena.durMs) { _finishPlay(); return; }
      if (!_modal.hidden) _renderArena();
      _raf = requestAnimationFrame(loop);
    };
    _raf = requestAnimationFrame(loop);
    // Onglet en arrière-plan : requestAnimationFrame est suspendu, le minuteur garantit la fin
    clearTimeout(arena.endT);
    arena.endT = setTimeout(() => { if (arena && arena.phase === 'play') _finishPlay(); }, Math.max(0, arena.durMs - _elapsed()) + 50);
    clearInterval(_saveT);
    _saveT = setInterval(() => { if (arena && arena.phase === 'play') _save(); else clearInterval(_saveT); }, 1000);
  }

  async function _finishPlay() {
    if (!arena || arena.phase !== 'play') return;
    arena.phase = 'send'; arena.msg = tr('arena_sending');
    cancelAnimationFrame(_raf); clearTimeout(arena.endT); clearInterval(_saveT);
    if (_flushT) { clearTimeout(_flushT); _flushT = null; }
    arena.rec.done = true;
    arena.rec.elapsedMax = arena.durMs;
    await jPut(arena.rec);
    _renderArena();
    _submit(arena.id);
  }

  /** Envoi (et renvoi) de la manche, idempotent, jusqu'à la limite d'envoi du serveur. */
  async function _submit(id, attempt = 0) {
    if (submitting.has(id) && attempt === 0) return;
    submitting.add(id);
    const rec = await jGet(id);
    if (!rec || rec.submitted) { submitting.delete(id); return; }
    const r0 = replay(rec.cfg, rec.taps.length);
    const r = await call('POST', `/api/pvp/duels/${id}/submit`, { taps: rec.taps, broken: r0.broken, hpLeft: r0.hpLeft });
    const code = r.data && r.data.code;
    if (r.ok || code === 'already_submitted') {
      submitting.delete(id);
      await jDel(id);
      if (arena && arena.id === id) _afterSubmit(r.ok ? r.data.duel : null, rec);
      refresh();
      return;
    }
    if (code === 'too_late' || code === 'not_found' || code === 'invalid' || r.status === 404) {
      await jDel(id); submitting.delete(id);
      if (arena && arena.id === id) { arena.phase = 'result'; arena.msg = tr('arena_late'); _renderArena(); _closeButton(); }
      return;
    }
    // Hors ligne, erreur serveur, trop tôt (horloges) : nouvel essai
    if (arena && arena.id === id) { arena.msg = r.status === 0 ? tr('arena_retry') : tr('arena_sending'); _renderArena(); }
    const wait = code === 'too_early' ? 1500 : Math.min(30_000, 2000 * 2 ** Math.min(attempt, 4));
    setTimeout(() => _submit(id, attempt + 1), wait);
  }
  window.addEventListener('online', () => { jAll().then(list => list.filter(r => account && r.userId === account.id && r.done && !r.submitted).forEach(r => _submit(r.id))); });

  function _afterSubmit(d, rec) {
    if (!arena) return;
    arena.phase = 'result';
    const n = rec.taps.length, b = replay(rec.cfg, n).broken;
    if (!d) arena.msg = tr('arena_open', { n, b });
    else if (d.status === 'finished') {
      const me = d.myScore ?? 0, other = d.otherScore ?? 0;
      const msgs = {
        win: tr('arena_win', { me, other }), loss: tr('arena_loss', { me, other }), tie: tr('arena_tie', { me }),
        invalid: tr('arena_invalid'), low_activity: tr('arena_low', { n: d.minWinScore }), void: tr('arena_void'),
      };
      arena.msg = (msgs[d.outcome] || msgs.void) + (d.fragments > 0 ? ` — ${tr('arena_reward', { n: d.fragments })}` : '');
      if (d.fragments > 0 && d.fragmentsStatus === 'pending') collect();   // versement tout de suite (crédit unique côté serveur)
    } else if (d.status === 'expired') {
      arena.msg = d.endReason === 'season_over' ? tr('arena_closed_season') : d.endReason === 'creator_invalid' ? tr('arena_closed_invalid') : tr('arena_closed_low', { n: d.minWinScore });
    } else arena.msg = tr('arena_open', { n: d.myScore ?? n, b: d.myBroken ?? b });
    _renderArena();
    _closeButton();
  }

  function _closeButton() {
    const wrap = _body.querySelector('.pvp-arena');
    if (wrap && !wrap.querySelector('.pvp-arena-close')) {
      wrap.appendChild(btn(tr('close'), 'pvp-btn-primary pvp-arena-close', () => { arena = null; render(); refresh(); }));
    }
  }

  // ── Fragments gagnés (versés par le serveur dans la sauvegarde) ──────────────
  async function collect() {
    if (collecting || !deps.collect) return;
    collecting = true;
    try {
      const n = await deps.collect();
      if (n > 0) { deps.toast('🔮', tr('collected', { n }), 'success'); _dot(false); }
    } finally { collecting = false; }
  }

  // ── Cycle de vie ─────────────────────────────────────────────────────────────
  function init(d) { deps = { ...deps, ...d }; }

  /** Appelé à la connexion (compte) ou à la déconnexion (null). */
  async function onAccount(acc) {
    account = acc && acc.id ? { id: acc.id, username: acc.username } : null;
    if (!account) { arena = null; _disable(); return; }
    await refresh();
    if (!enabled) return;
    // Reprise après rechargement / coupure : manches terminées non envoyées de ce compte
    const list = await jAll();
    for (const r of list) if (r.userId === account.id && !r.submitted && (r.done || Date.now() - r.startEpoch >= r.durationS * 1000)) {
      if (arena && arena.id === r.id) continue;
      r.done = true; await jPut(r);
      _submit(r.id);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && arena && arena.phase === 'play') _save();
    if (!document.hidden && enabled) refresh();
  });
  window.addEventListener('pagehide', () => { if (arena && arena.phase === 'play') _save(); });
  try { I18n.onLangChange(() => { if (enabled) { _renderEntry(); render(); } }); } catch (_) {}

  return { init, onAccount, refresh, openModal, closeModal, tr, replay, _txt: TXT, get enabled() { return enabled; },
    /** Duel en cours ou fenêtre des duels ouverte (#164 : aucune fenêtre « Quoi de neuf ? » par-dessus). */
    get busy() { return !!arena || !!(_modal && !_modal.hidden); } };
})();
if (typeof module !== 'undefined') module.exports = DigPvp;
