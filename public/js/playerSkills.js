/**
 * playerSkills.js — « Compétences » (#160) : niveau permanent du joueur, points et trois premières compétences. Une seule fenêtre, ouverte depuis le Profil.
 * XP, niveau, points, rangs et verrous viennent du serveur ; le client n'envoie qu'un choix (« apprendre le rang N »), jamais une XP.
 * Formules partagées : playerLevel.js. Fenêtre et replis : wild-cave.css (.wc-*), friends.css (.fr-*) ; le reste : player-skills.css (.ps-*).
 */
const DigSkills = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const DIR = '/assets/village/v1/talent-', IMG = `${DIR}level-128.webp`;
  const PIC = { mining: 'mining', craft: 'craft', magic: 'magic' };
  const TXT = {
    fr: { title: 'Compétences', close: 'Fermer', loading: 'Chargement…', retry: 'Réessayer', net: 'Pas de connexion : réessaie.', yes: 'Confirmer', no: 'Annuler',
      level: 'Niveau {n}', xp: '{a} / {b} XP', left: 'Encore {n} XP avant le niveau {l}', row: 'Niveau {n} · {a} / {b} XP', bar: 'Progression du niveau', pts0: 'Aucun point à dépenser', pts1: '1 point à dépenser', pts: '{n} points à dépenser',
      b_mining: 'Minage', b_craft: 'Artisanat', b_magic: 'Magie', n_endurance: 'Endurance du mineur', n_main_experte: 'Main experte', n_canalisation: 'Canalisation',
      d_endurance: 'Ta pioche garde plus de coups en réserve.', d_main_experte: 'Planches et pièces mécaniques se fabriquent plus vite.', d_canalisation: 'Ta réserve de mana grandit.',
      e_pct_endurance: '+{n} % de réserve', e_pct_main_experte: '−{n} % de durée', e_mana: '+{n} mana max', from_to: '{a} → {b} coups', mana_to: '{a} → {b} mana', rank: 'Rang {a} / {b}', now: 'Actif : {x}', next: 'Rang {n} : {x}', max: 'Rang maximal atteint',
      learn: 'Apprendre le rang {r} · {c}', cost1: '1 point', cost: '{n} points', ask: 'Apprendre le rang {r} de {s} pour {c} ? Ce choix est définitif.', missing1: 'Il te manque 1 point.', missing: 'Il te manque {n} points.',
      l_season: 'Disponible à partir de la saison du {d}. Garde tes points.', l_magic: 'La magie ne t\'est pas encore ouverte.', l_spell: 'Apprends d\'abord ton sort à l\'Atelier des arcanes.', l_paused: 'En pause pour le moment. Tes rangs sont gardés.',
      ok: '{s} : rang {r} appris !', note_endurance: 'Aucun coup offert : ta réserve se remplit comme d\'habitude.', note_main_experte: 'Vaut pour tes prochaines fabrications. Celles en cours ne changent pas.', note_canalisation: 'Aucun mana offert : la place en plus se remplit à l\'Atelier des arcanes.',
      from: 'D\'où vient mon XP', past: 'Avant les niveaux', none: 'Casse un bloc à la main pour gagner ta première XP.', today: 'Aujourd\'hui',
      s_blocks: 'Blocs cassés à la main : {n}', s_species: 'Nouvelles espèces : {n}', s_place: 'Lieux découverts : {n}', s_collection: 'Collections terminées : {n}', s_build: 'Bâtiments construits : {n}', s_recipe: 'Premières fabrications : {n}', s_challenge: 'Défis réussis : {n}',
      rules: 'Comment ça marche', r1: 'Chaque bloc cassé à la main donne {n} XP. L\'Auto-Dig, les bombes, la magie et les essais n\'en donnent pas.', r2: 'Chaque première fois compte aussi : espèce, lieu, collection ou bâtiment (+{a} XP), fabrication ou défi (+{b} XP).', r3a: 'Chaque niveau donne {n} points de compétence.', r3: 'Chaque niveau donne 1 point de compétence.', r3b: 'Le rang 1 coûte 1 point, le rang 2 en coûte 2, et ainsi de suite.', r4: 'Ton niveau reste à toi : rien n\'est remis à zéro en fin de saison, et rien ne s\'achète.',
      up: 'Niveau {n} atteint ! Points de compétence : {p}', hand: 'Main experte −{n} %',
      e_suspended: 'Ton compte est suspendu pour le moment.', e_no_points: 'Tu n\'as pas assez de points.', e_rank_changed: 'Ton rang vient de changer : vérifie avant de continuer.', e_max_rank: 'Rang maximal déjà atteint.', e_locked_season: 'Cette compétence s\'ouvre à la prochaine saison.', e_locked_magic: 'La magie ne t\'est pas encore ouverte.', e_locked_spell: 'Apprends d\'abord ton sort.', e_locked_paused: 'Cette compétence est en pause.', e_preview_off: 'Les compétences sont fermées pour le moment.', e_no_session: 'Connecte-toi pour continuer.' },
    en: { title: 'Skills', close: 'Close', loading: 'Loading…', retry: 'Try again', net: 'No connection: try again.', yes: 'Confirm', no: 'Cancel',
      level: 'Level {n}', xp: '{a} / {b} XP', left: '{n} XP to go until level {l}', row: 'Level {n} · {a} / {b} XP', bar: 'Level progress', pts0: 'No points to spend', pts1: '1 point to spend', pts: '{n} points to spend',
      b_mining: 'Mining', b_craft: 'Crafting', b_magic: 'Magic', n_endurance: 'Miner\'s endurance', n_main_experte: 'Expert hand', n_canalisation: 'Channelling',
      d_endurance: 'Your pickaxe holds more hits in reserve.', d_main_experte: 'Planks and mechanical parts are made faster.', d_canalisation: 'Your mana reserve grows.',
      e_pct_endurance: '+{n}% reserve', e_pct_main_experte: '−{n}% time', e_mana: '+{n} max mana', from_to: '{a} → {b} hits', mana_to: '{a} → {b} mana', rank: 'Rank {a} / {b}', now: 'Active: {x}', next: 'Rank {n}: {x}', max: 'Highest rank reached',
      learn: 'Learn rank {r} · {c}', cost1: '1 point', cost: '{n} points', ask: 'Learn rank {r} of {s} for {c}? This choice is final.', missing1: 'You need 1 more point.', missing: 'You need {n} more points.',
      l_season: 'Available from the season of {d}. Keep your points.', l_magic: 'Magic is not open to you yet.', l_spell: 'First learn your spell at the Arcane workshop.', l_paused: 'Paused for now. Your ranks are kept.',
      ok: '{s}: rank {r} learned!', note_endurance: 'No free hits: your reserve refills as usual.', note_main_experte: 'Applies to your next crafts. The ones in progress do not change.', note_canalisation: 'No free mana: the extra room is filled at the Arcane workshop.',
      from: 'Where my XP comes from', past: 'Before levels', none: 'Break a block by hand to earn your first XP.', today: 'Today',
      s_blocks: 'Blocks broken by hand: {n}', s_species: 'New species: {n}', s_place: 'Places discovered: {n}', s_collection: 'Collections completed: {n}', s_build: 'Buildings built: {n}', s_recipe: 'First crafts: {n}', s_challenge: 'Challenges won: {n}',
      rules: 'How it works', r1: 'Each block broken by hand gives {n} XP. Auto-Dig, bombs, magic and trials give none.', r2: 'Every first time counts too: species, place, collection or building (+{a} XP), craft or challenge (+{b} XP).', r3a: 'Each level gives {n} skill points.', r3: 'Each level gives 1 skill point.', r3b: 'Rank 1 costs 1 point, rank 2 costs 2, and so on.', r4: 'Your level is yours to keep: nothing resets at the end of a season, and nothing can be bought.',
      up: 'Level {n} reached! Skill points: {p}', hand: 'Expert hand −{n}%',
      e_suspended: 'Your account is suspended for now.', e_no_points: 'You do not have enough points.', e_rank_changed: 'Your rank has just changed: check before you continue.', e_max_rank: 'Highest rank already reached.', e_locked_season: 'This skill opens next season.', e_locked_magic: 'Magic is not open to you yet.', e_locked_spell: 'Learn your spell first.', e_locked_paused: 'This skill is paused.', e_preview_off: 'Skills are closed for now.', e_no_session: 'Log in to continue.' },
    nl: { title: 'Vaardigheden', close: 'Sluiten', loading: 'Laden…', retry: 'Opnieuw', net: 'Geen verbinding: probeer opnieuw.', yes: 'Bevestigen', no: 'Annuleren',
      level: 'Niveau {n}', xp: '{a} / {b} XP', left: 'Nog {n} XP tot niveau {l}', row: 'Niveau {n} · {a} / {b} XP', bar: 'Voortgang van het niveau', pts0: 'Geen punten om uit te geven', pts1: '1 punt om uit te geven', pts: '{n} punten om uit te geven',
      b_mining: 'Mijnen', b_craft: 'Ambacht', b_magic: 'Magie', n_endurance: 'Uithouding van de mijnwerker', n_main_experte: 'Vaste hand', n_canalisation: 'Kanalisatie',
      d_endurance: 'Je houweel bewaart meer slagen in reserve.', d_main_experte: 'Planken en mechanische onderdelen zijn sneller klaar.', d_canalisation: 'Je manavoorraad wordt groter.',
      e_pct_endurance: '+{n}% reserve', e_pct_main_experte: '−{n}% tijd', e_mana: '+{n} max. mana', from_to: '{a} → {b} slagen', mana_to: '{a} → {b} mana', rank: 'Rang {a} / {b}', now: 'Actief: {x}', next: 'Rang {n}: {x}', max: 'Hoogste rang bereikt',
      learn: 'Leer rang {r} · {c}', cost1: '1 punt', cost: '{n} punten', ask: 'Rang {r} van {s} leren voor {c}? Deze keuze is definitief.', missing1: 'Je komt 1 punt tekort.', missing: 'Je komt {n} punten tekort.',
      l_season: 'Beschikbaar vanaf het seizoen van {d}. Bewaar je punten.', l_magic: 'Magie is nog niet open voor jou.', l_spell: 'Leer eerst je spreuk in de Arcanewerkplaats.', l_paused: 'Even gepauzeerd. Je rangen blijven bewaard.',
      ok: '{s}: rang {r} geleerd!', note_endurance: 'Geen gratis slagen: je reserve vult zich zoals altijd.', note_main_experte: 'Geldt voor wat je hierna maakt. Wat al bezig is, verandert niet.', note_canalisation: 'Geen gratis mana: de extra ruimte vul je in de Arcanewerkplaats.',
      from: 'Waar mijn XP vandaan komt', past: 'Vóór de niveaus', none: 'Breek een blok met de hand voor je eerste XP.', today: 'Vandaag',
      s_blocks: 'Blokken met de hand gebroken: {n}', s_species: 'Nieuwe soorten: {n}', s_place: 'Plaatsen ontdekt: {n}', s_collection: 'Collecties voltooid: {n}', s_build: 'Gebouwen gebouwd: {n}', s_recipe: 'Eerste keer gemaakt: {n}', s_challenge: 'Uitdagingen gewonnen: {n}',
      rules: 'Hoe het werkt', r1: 'Elk blok dat je met de hand breekt geeft {n} XP. Auto-Dig, bommen, magie en proefspellen geven niets.', r2: 'Elke eerste keer telt ook: soort, plaats, collectie of gebouw (+{a} XP), iets maken of een uitdaging (+{b} XP).', r3a: 'Elk niveau geeft {n} vaardigheidspunten.', r3: 'Elk niveau geeft 1 vaardigheidspunt.', r3b: 'Rang 1 kost 1 punt, rang 2 kost er 2, enzovoort.', r4: 'Je niveau blijft van jou: niets begint opnieuw na een seizoen en niets is te koop.',
      up: 'Niveau {n} bereikt! Vaardigheidspunten: {p}', hand: 'Vaste hand −{n}%',
      e_suspended: 'Je account is voorlopig geschorst.', e_no_points: 'Je hebt niet genoeg punten.', e_rank_changed: 'Je rang is net veranderd: kijk even na voor je verdergaat.', e_max_rank: 'Hoogste rang al bereikt.', e_locked_season: 'Deze vaardigheid opent volgend seizoen.', e_locked_magic: 'Magie is nog niet open voor jou.', e_locked_spell: 'Leer eerst je spreuk.', e_locked_paused: 'Deze vaardigheid is gepauzeerd.', e_preview_off: 'Vaardigheden zijn voorlopig gesloten.', e_no_session: 'Log in om verder te gaan.' },
    es: { title: 'Habilidades', close: 'Cerrar', loading: 'Cargando…', retry: 'Reintentar', net: 'Sin conexión: inténtalo de nuevo.', yes: 'Confirmar', no: 'Cancelar',
      level: 'Nivel {n}', xp: '{a} / {b} XP', left: 'Faltan {n} XP para el nivel {l}', row: 'Nivel {n} · {a} / {b} XP', bar: 'Progreso del nivel', pts0: 'Ningún punto para gastar', pts1: '1 punto para gastar', pts: '{n} puntos para gastar',
      b_mining: 'Minería', b_craft: 'Artesanía', b_magic: 'Magia', n_endurance: 'Resistencia del minero', n_main_experte: 'Mano experta', n_canalisation: 'Canalización',
      d_endurance: 'Tu pico guarda más golpes en reserva.', d_main_experte: 'Las tablas y las piezas mecánicas se fabrican más rápido.', d_canalisation: 'Tu reserva de maná crece.',
      e_pct_endurance: '+{n} % de reserva', e_pct_main_experte: '−{n} % de tiempo', e_mana: '+{n} de maná máx.', from_to: '{a} → {b} golpes', mana_to: '{a} → {b} de maná', rank: 'Rango {a} / {b}', now: 'Activo: {x}', next: 'Rango {n}: {x}', max: 'Rango máximo alcanzado',
      learn: 'Aprender el rango {r} · {c}', cost1: '1 punto', cost: '{n} puntos', ask: '¿Aprender el rango {r} de {s} por {c}? Esta elección es definitiva.', missing1: 'Te falta 1 punto.', missing: 'Te faltan {n} puntos.',
      l_season: 'Disponible a partir de la temporada del {d}. Guarda tus puntos.', l_magic: 'La magia aún no está abierta para ti.', l_spell: 'Aprende antes tu hechizo en el Taller arcano.', l_paused: 'En pausa por ahora. Tus rangos se conservan.',
      ok: '{s}: ¡rango {r} aprendido!', note_endurance: 'Ningún golpe gratis: tu reserva se llena como siempre.', note_main_experte: 'Vale para tus próximas fabricaciones. Las que están en curso no cambian.', note_canalisation: 'Ningún maná gratis: el espacio extra se llena en el Taller arcano.',
      from: 'De dónde viene mi XP', past: 'Antes de los niveles', none: 'Rompe un bloque a mano para ganar tu primera XP.', today: 'Hoy',
      s_blocks: 'Bloques rotos a mano: {n}', s_species: 'Especies nuevas: {n}', s_place: 'Lugares descubiertos: {n}', s_collection: 'Colecciones completadas: {n}', s_build: 'Edificios construidos: {n}', s_recipe: 'Primeras fabricaciones: {n}', s_challenge: 'Desafíos superados: {n}',
      rules: 'Cómo funciona', r1: 'Cada bloque roto a mano da {n} XP. El Auto-Dig, las bombas, la magia y las pruebas no dan nada.', r2: 'Cada primera vez también cuenta: especie, lugar, colección o edificio (+{a} XP), fabricación o desafío (+{b} XP).', r3a: 'Cada nivel da {n} puntos de habilidad.', r3: 'Cada nivel da 1 punto de habilidad.', r3b: 'El rango 1 cuesta 1 punto, el rango 2 cuesta 2, y así sucesivamente.', r4: 'Tu nivel es tuyo: nada vuelve a cero al final de la temporada y nada se compra.',
      up: '¡Nivel {n} alcanzado! Puntos de habilidad: {p}', hand: 'Mano experta −{n} %',
      e_suspended: 'Tu cuenta está suspendida por ahora.', e_no_points: 'No tienes suficientes puntos.', e_rank_changed: 'Tu rango acaba de cambiar: compruébalo antes de seguir.', e_max_rank: 'Rango máximo ya alcanzado.', e_locked_season: 'Esta habilidad se abre la próxima temporada.', e_locked_magic: 'La magia aún no está abierta para ti.', e_locked_spell: 'Aprende antes tu hechizo.', e_locked_paused: 'Esta habilidad está en pausa.', e_preview_off: 'Las habilidades están cerradas por ahora.', e_no_session: 'Inicia sesión para continuar.' },
    it: { title: 'Abilità', close: 'Chiudi', loading: 'Caricamento…', retry: 'Riprova', net: 'Nessuna connessione: riprova.', yes: 'Conferma', no: 'Annulla',
      level: 'Livello {n}', xp: '{a} / {b} XP', left: 'Ancora {n} XP al livello {l}', row: 'Livello {n} · {a} / {b} XP', bar: 'Avanzamento del livello', pts0: 'Nessun punto da spendere', pts1: '1 punto da spendere', pts: '{n} punti da spendere',
      b_mining: 'Scavo', b_craft: 'Artigianato', b_magic: 'Magia', n_endurance: 'Resistenza del minatore', n_main_experte: 'Mano esperta', n_canalisation: 'Canalizzazione',
      d_endurance: 'Il tuo piccone tiene più colpi di riserva.', d_main_experte: 'Assi e pezzi meccanici si fabbricano più in fretta.', d_canalisation: 'La tua riserva di mana cresce.',
      e_pct_endurance: '+{n}% di riserva', e_pct_main_experte: '−{n}% di tempo', e_mana: '+{n} mana max', from_to: '{a} → {b} colpi', mana_to: '{a} → {b} mana', rank: 'Grado {a} / {b}', now: 'Attivo: {x}', next: 'Grado {n}: {x}', max: 'Grado massimo raggiunto',
      learn: 'Impara il grado {r} · {c}', cost1: '1 punto', cost: '{n} punti', ask: 'Imparare il grado {r} di {s} per {c}? Questa scelta è definitiva.', missing1: 'Ti manca 1 punto.', missing: 'Ti mancano {n} punti.',
      l_season: 'Disponibile dalla stagione del {d}. Conserva i tuoi punti.', l_magic: 'La magia non è ancora aperta per te.', l_spell: 'Impara prima il tuo incantesimo nel Laboratorio arcano.', l_paused: 'In pausa per ora. I tuoi gradi restano.',
      ok: '{s}: grado {r} imparato!', note_endurance: 'Nessun colpo in regalo: la riserva si riempie come sempre.', note_main_experte: 'Vale per le prossime fabbricazioni. Quelle in corso non cambiano.', note_canalisation: 'Nessun mana in regalo: lo spazio in più si riempie nel Laboratorio arcano.',
      from: 'Da dove viene la mia XP', past: 'Prima dei livelli', none: 'Rompi un blocco a mano per la tua prima XP.', today: 'Oggi',
      s_blocks: 'Blocchi rotti a mano: {n}', s_species: 'Nuove specie: {n}', s_place: 'Luoghi scoperti: {n}', s_collection: 'Collezioni completate: {n}', s_build: 'Edifici costruiti: {n}', s_recipe: 'Prime fabbricazioni: {n}', s_challenge: 'Sfide superate: {n}',
      rules: 'Come funziona', r1: 'Ogni blocco rotto a mano dà {n} XP. Auto-Dig, bombe, magia e prove non ne danno.', r2: 'Conta anche ogni prima volta: specie, luogo, collezione o edificio (+{a} XP), fabbricazione o sfida (+{b} XP).', r3a: 'Ogni livello dà {n} punti abilità.', r3: 'Ogni livello dà 1 punto abilità.', r3b: 'Il grado 1 costa 1 punto, il grado 2 ne costa 2, e così via.', r4: 'Il livello resta tuo: niente si azzera a fine stagione e niente si compra.',
      up: 'Livello {n} raggiunto! Punti abilità: {p}', hand: 'Mano esperta −{n}%',
      e_suspended: 'Il tuo account è sospeso per ora.', e_no_points: 'Non hai abbastanza punti.', e_rank_changed: 'Il tuo grado è appena cambiato: controlla prima di continuare.', e_max_rank: 'Grado massimo già raggiunto.', e_locked_season: 'Questa abilità si apre la prossima stagione.', e_locked_magic: 'La magia non è ancora aperta per te.', e_locked_spell: 'Impara prima il tuo incantesimo.', e_locked_paused: 'Questa abilità è in pausa.', e_preview_off: 'Le abilità sono chiuse per ora.', e_no_session: 'Accedi per continuare.' },
  };
  const tr = Q.translator(TXT), lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const num = n => Number(n).toLocaleString(lang());
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn, k, aria) => { const b = el('button', cls, text); b.type = 'button'; if (k) b.dataset.k = k; if (aria) b.setAttribute('aria-label', aria); b.addEventListener('click', fn); return b; };
  const pic = (name, size) => { const i = el('img'); i.alt = ''; i.src = `${DIR}${name}-${size > 64 ? 256 : 128}.webp`; i.width = i.height = size; i.draggable = false; return i; };
  const day = d => { const now = new Date().toISOString().slice(0, 10); if (d === now) return tr('today'); try { return new Date(`${d}T12:00:00Z`).toLocaleDateString(lang(), { day: 'numeric', month: 'long' }); } catch (_) { return d; } };
  const errText = r => (r && r.data && (TXT.fr[`e_${r.data.code}`] ? tr(`e_${r.data.code}`) : r.data.error)) || tr('net');
  const api = async (m, path, b) => { try { return await _apiFetch(m, `/api/me/skills${path}`, b); } catch (_) { return null; } };
  const points = n => (n === 1 ? tr('cost1') : tr('cost', { n: num(n) }));
  /** Effet total d'un rang, avec les valeurs réelles du joueur quand le serveur les connaît : « +2 % de réserve (500 → 510 coups) ». */
  function effect(s, rank) {
    const n = rank * s.perRank;
    if (s.unit === 'mana') return `${tr('e_mana', { n })}${s.base ? ` (${tr('mana_to', { a: num(s.base), b: num(s.base + n) })})` : ''}`;
    return `${tr(`e_pct_${s.id}`, { n })}${s.id === 'endurance' && s.base ? ` (${tr('from_to', { a: num(s.base), b: num(PlayerLevel.capacity(s.base, n)) })})` : ''}`;
  }

  let root = null, body = null, opener = null, onClose = null, st = null, msg = null, busy = false, ask = null, pop = null, reqId = null;
  const opened = new Set();
  async function open(opts = {}) {
    if (root) return;
    opener = document.activeElement; onClose = opts.onClose || null; msg = null; ask = null; pop = null; opened.clear();
    root = el('div', 'wc-modal fr-modal ps-modal'); root.id = 'skills-modal';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'skills-title'); root.addEventListener('keydown', keys);
    body = el('div', 'wc-box fr-box ps-box'); root.appendChild(body); document.body.appendChild(root); document.addEventListener('visibilitychange', wake);
    render(); await load();
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('prof:skills');
  }
  function close() {
    if (!root) return;
    document.removeEventListener('visibilitychange', wake); root.remove(); root = null; body = null;
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    if (onClose) onClose();
  }
  const wake = () => { if (!document.hidden && root && !busy && !ask) load(); };
  async function load() {
    const r = await api('GET', ''); if (!root || busy) return;
    if (r && r.ok) { st = r.data; if (msg && msg.kind === 'err') msg = null; } else msg = { kind: 'err', text: errText(r) };
    render();
  }
  function up() { if (ask) { ask = null; render(); return; } close(); }
  function keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); up(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button:not(:disabled), summary')].filter(x => x.getClientRects().length), a = f[0], z = f[f.length - 1]; if (!a) return;
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  /** Une demande garde sa clé tant que la réponse n'est pas connue : réseau coupé puis nouvel essai = une seule dépense. */
  async function learn(s) {
    if (busy) return;
    busy = true; msg = null; const rank = s.rank + 1; render();
    const r = await api('POST', '/learn', { skill: s.id, rank, requestId: reqId }); busy = false;
    const ok = !!(r && r.ok);
    if (ok) { st = r.data.skills; ask = null; pop = s.id; msg = { kind: 'ok', text: `${tr('ok', { s: tr(`n_${s.id}`), r: rank })} ${tr(`note_${s.id}`)}` }; applied(s.id); }
    else { if (r && r.data && r.data.skills) st = r.data.skills; if (r && r.status && r.status < 500) ask = null; msg = { kind: 'err', text: errText(r) }; }
    if (!root) return;
    render(); pop = null; if (!ok) root.scrollTop = 0;
  }
  /** L'écran concerné relit l'effet du serveur, sans recharger la page. */
  function applied(id) {
    try {
      if (id === 'endurance' && typeof _refreshPickaxeConfig === 'function') _refreshPickaxeConfig();
      if (id === 'canalisation' && typeof DigMagic !== 'undefined') DigMagic.load();
      if (id !== 'endurance' && typeof DigVillage !== 'undefined') DigVillage.reload().catch(() => {});
    } catch (_) { /* relu au prochain chargement */ }
  }

  function render() {
    if (!root) return;
    const a = document.activeElement, kept = a && root.contains(a) ? a.dataset.k : null, scroll = root.scrollTop;
    body.textContent = '';
    const h = el('header', 'wc-head'), t = el('h2', null, tr('title')), m = el('p', `fr-msg${msg ? ` is-${msg.kind}` : ' is-empty'}`, msg ? msg.text : ''); t.id = 'skills-title'; m.setAttribute('role', 'status');
    h.append(t, btn('wc-close', '✕', close, 'close', tr('close'))); body.append(h, m);
    if (st) draw(); else body.appendChild(msg ? btn('btn btn-primary wc-go', tr('retry'), () => { msg = null; render(); load(); }, 'main') : el('p', 'wc-note', tr('loading')));
    root.scrollTop = scroll;
    const want = kept && body.querySelector(`[data-k="${CSS.escape(kept)}"]:not(:disabled)`);
    (want || body.querySelector('[data-k="close"]')).focus({ preventScroll: true });
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
  }
  function draw() {
    const top = el('div', 'ps-top'), medal = el('div', 'ps-medal'), info = el('div', 'ps-lvl'), bar = el('div', 'ps-bar'), fill = el('span');
    medal.appendChild(pic('level', 84)); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', tr('bar')); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', String(st.need)); bar.setAttribute('aria-valuenow', String(st.into));
    bar.setAttribute('aria-valuetext', tr('xp', { a: num(st.into), b: num(st.need) })); fill.style.width = `${Math.min(100, st.into / st.need * 100)}%`; bar.appendChild(fill);
    info.append(el('b', null, tr('level', { n: num(st.level) })), bar, el('small', null, tr('xp', { a: num(st.into), b: num(st.need) })), el('small', null, tr('left', { n: num(st.need - st.into), l: num(st.level + 1) }))); top.append(medal, info);
    body.append(top, el('p', `ps-pts${st.points ? ' is-some' : ''}`, st.points ? st.points === 1 ? tr('pts1') : tr('pts', { n: num(st.points) }) : tr('pts0')));
    const ul = el('ul', 'ps-list'); for (const s of st.skills) ul.appendChild(card(s)); body.appendChild(ul);
    fold('from', tr('from'), history); fold('rules', `ⓘ ${tr('rules')}`, d => { const r = st.rates; for (const p of [tr('r1', { n: r.blocks }), tr('r2', { a: r.species, b: r.recipe }), `${tr(st.pointsPerLevel === 1 ? 'r3' : 'r3a', { n: st.pointsPerLevel })} ${tr('r3b')}`, tr('r4')]) d.appendChild(el('p', 'fr-note', p)); });
  }
  function card(s) {
    const li = el('li', `ps-card${s.lock ? ' is-locked' : ''}${pop === s.id ? ' is-new' : ''}`), x = el('div', 'ps-txt'), n = el('div', 'ps-name'), pips = el('div', 'ps-pips'), foot = el('div', 'ps-foot'), name = tr(`n_${s.id}`), full = s.rank >= s.maxRank, next = s.rank + 1, cost = PlayerLevel.rankCost(next);
    li.dataset.skill = s.id; n.append(el('b', null, name), el('small', null, tr(`b_${s.branch}`)));
    for (let i = 1; i <= s.maxRank; i++) { const d = el('i', i <= s.rank ? `is-on${i === s.rank ? ' is-last' : ''}` : null); d.setAttribute('aria-hidden', 'true'); pips.appendChild(d); } pips.appendChild(el('span', null, tr('rank', { a: s.rank, b: s.maxRank })));
    x.append(n, pips); if (!s.rank) x.appendChild(el('p', null, tr(`d_${s.id}`)));
    if (s.rank && !s.lock) x.appendChild(el('p', 'ps-now', tr('now', { x: effect(s, Math.min(s.rank, s.maxRank)) })));
    if (!full) x.appendChild(el('p', null, tr('next', { n: next, x: effect(s, next) })));
    li.append(pic(PIC[s.branch], 56), x, foot);
    if (s.lock) foot.appendChild(el('p', 'ps-lock', `🔒 ${tr(`l_${s.lock}`, { d: s.from ? day(s.from) : '' })}`));
    else if (full) foot.appendChild(el('p', 'fr-note', `✓ ${tr('max')}`));
    else if (ask === s.id) {
      const d = el('div', 'fr-opts'), yes = btn('btn btn-primary', tr('yes'), () => learn(s), 'yes'), no = btn('btn btn-secondary', tr('no'), () => { ask = null; render(); }, 'no'); yes.disabled = no.disabled = busy;
      d.append(el('p', 'fr-note', `${tr('ask', { r: next, s: name, c: points(cost) })} ${tr(`note_${s.id}`)}`), yes, no); foot.appendChild(d);
    } else if (st.points < cost) foot.appendChild(el('p', 'fr-note', `${points(cost)} · ${cost - st.points === 1 ? tr('missing1') : tr('missing', { n: cost - st.points })}`));
    else foot.appendChild(btn('btn btn-primary', tr('learn', { r: next, c: points(cost) }), () => { ask = s.id; msg = null; reqId = Q.reqId(); render(); const y = body.querySelector('[data-k="yes"]'); if (y) { y.focus({ preventScroll: true }); y.scrollIntoView({ block: 'nearest' }); } }, `learn-${s.id}`, `${name} : ${tr('learn', { r: next, c: points(cost) })}`));
    return li;
  }
  function fold(id, label, fillIn) {
    const d = el('details', 'fr-fold'), s = el('summary', null, label); s.dataset.k = `f-${id}`; d.open = opened.has(id);
    d.addEventListener('toggle', () => { if (d.open) opened.add(id); else opened.delete(id); }); d.appendChild(s); fillIn(d); body.appendChild(d);
  }
  function history(d) {
    const box = el('div', 'ps-hist'); d.appendChild(box); if (!st.history.length) { box.appendChild(el('p', 'fr-note', tr('none'))); return; }
    let cur = null, ul = null;
    for (const h of st.history) {
      if (h.day !== cur) { cur = h.day; box.appendChild(el('h4', null, cur ? day(cur) : tr('past'))); ul = el('ul', 'fr-log'); box.appendChild(ul); }
      const li = el('li'); li.append(el('span', null, tr(`s_${h.source}`, { n: num(h.n) })), el('b', 'fr-gain', `+${num(h.xp)} XP`)); ul.appendChild(li);
    }
  }

  // ── Entrées : ligne du Profil, niveau gagné, mention des ateliers ──
  async function profileRow(box) {
    if (!box) return;
    const paint = () => {
      box.textContent = ''; if (!st) return;
      const b = btn('prof-row', '', () => open({ onClose: () => { if (box.isConnected) paint(); } })), i = el('span', 'prof-row-ico'), im = el('img', 'ui-ico'), main = el('span', 'prof-row-main'); b.id = 'prof-row-skills'; b.dataset.discNode = 'prof:skills';
      im.alt = ''; im.src = IMG; i.setAttribute('aria-hidden', 'true'); i.appendChild(im); main.append(el('span', 'prof-row-title', tr('title')), el('span', 'prof-row-state', tr('row', { n: num(st.level), a: num(st.into), b: num(st.need) }))); b.append(i, main);
      if (st.points) { const d = el('span', 'fr-count', String(st.points)); d.setAttribute('role', 'img'); d.setAttribute('aria-label', st.points === 1 ? tr('pts1') : tr('pts', { n: num(st.points) })); b.appendChild(d); }
      const c = el('span', 'prof-row-chev', '›'); c.setAttribute('aria-hidden', 'true'); b.appendChild(c); box.appendChild(b);
      if (typeof DigDiscover !== 'undefined') DigDiscover.render();
    };
    paint(); const r = await api('GET', '');
    if (r && r.ok) st = r.data; else if (r && r.status && r.status !== 429 && r.status < 500) st = null;
    if (box.isConnected) paint();
  }
  /** Niveau(x) gagné(s) à cette sauvegarde : un seul message, même pour plusieurs niveaux. */
  function onLevel(x) {
    if (!x || !Number.isInteger(x.level)) return;
    showAchievement('⭐', tr('up', { n: num(x.level), p: num(x.points) }), 'success', { cat: 'mine', ev: 'milestone', key: `player-level:${x.level}` });
    if (typeof isViewActive === 'function' && isViewActive('profile')) profileRow(document.getElementById('prof-skills'));
  }
  const craftTag = pct => tr('hand', { n: pct });
  /** Changement de compte : rien de l'ancien joueur ne reste à l'écran. */
  function reset() { st = null; if (root) close(); }

  return { open, close, profileRow, onLevel, craftTag, reset, tr, _test: { TXT, effect } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { DigSkills };
