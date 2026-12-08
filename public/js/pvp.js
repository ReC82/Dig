/**
 * pvp.js — Duels PvP quotidiens 1/2/3 minutes (#126).
 *
 * Invisible tant que le serveur ne l'ouvre pas à ce compte (GET /api/pvp/state → 404 quand le drapeau est OFF,
 * ou pour un compte non pilote) : aucun bouton, aucune requête répétée.
 *
 * Arène : un tap manuel (pointerdown/touche non répétée, événement de confiance) = un point. Aucun bonus
 * (pioche, VIP, relique, collection, Auto-Dig), aucune consommation de pioche : l'arène est hors du bloc.
 * Comptage et chronomètre LOCAUX (performance.now) : aucun appel réseau par tap. Le départ commun vient du
 * serveur (heure du serveur → horloge monotone locale) ; un rechargement, une pause ou un changement
 * d'horloge ne rendent jamais de temps (la fin reste « départ serveur + durée »).
 * Journal persistant (IndexedDB, à défaut localStorage) : instants des taps en ms depuis le départ ; envoyé UNE
 * fois à la fin, renvoyé à l'identique après une coupure (idempotent côté serveur) jusqu'à la limite d'envoi.
 * Le score affiché est local ; seul le serveur décide du résultat et verse les fragments.
 */
const DigPvp = (() => {
  'use strict';

  const TXT = {
    fr: {
      entry: 'Duels', title: '⚔️ Duels', close: 'Fermer',
      today: 'Combats du jour : {used}/{max}', frags_today: 'Fragments gagnés aujourd\'hui : {n}/{max} 🔮',
      next: 'Prochain combat : {d} · {r} 🔮 au gagnant', all_done: 'Tes 3 combats du jour sont faits. Nouveaux combats {when}.',
      tier: '{d} · {r} 🔮', min: '{n} min', sec: '{n} s',
      create: '⚔️ Lancer un défi', open_title: 'Défis ouverts à ton palier', open_none: 'Aucun défi ouvert à ton palier pour l\'instant.',
      accept: 'Accepter', waiting_opp: 'Défi publié : en attente d\'un adversaire… (expire dans {t})', cancel: 'Annuler',
      accepted: 'Adversaire : {name}. Prêt ?', ready: '✅ Je suis prêt', decline: 'Refuser', ready_wait: 'Prêt ! En attente de {name}… ({t})',
      running: 'Duel en cours contre {name}', open_arena: 'Ouvrir l\'arène',
      history: 'Derniers combats', history_none: 'Aucun combat pour l\'instant.',
      win: 'Victoire', loss: 'Défaite', tie: 'Égalité', absent: 'Absent', invalid: 'Non valide', low_activity: 'Trop peu de taps', void: 'Sans résultat',
      pending_res: 'Résultat en attente', vs: 'contre {name}',
      collect: 'Récupérer {n} 🔮', collected: 'Duel gagné : +{n} 🔮 fragment(s) !',
      notif_accepted: '{name} a accepté ton défi ! Ouvre les duels pour te déclarer prêt.', notif_start: 'Le duel commence !',
      not_eligible: 'Casse d\'abord {n} blocs à la main pour débloquer les duels.', antibot: 'Vérification anti-bot en cours : les duels attendent.',
      rules_title: 'Règles',
      rules: 'Trois combats par jour, dans l\'ordre : 1 min (1 🔮), 2 min (2 🔮), 3 min (3 🔮), jusqu\'à 6 🔮 par jour. Tu affrontes un joueur du même palier. Chaque tap compte pour un point : ni pioche, ni bonus, ni Auto-Dig. Le plus de taps gagne. Égalité ou défaite : rien à perdre. Le combat ne compte qu\'une fois que les deux joueurs sont prêts ; les combats repartent à minuit (heure de Bruxelles). Si tu quittes l\'arène, le temps continue : reviens vite, ton résultat est envoyé dès que tu es en ligne.',
      arena_tap: 'TAPE !', arena_get_ready: 'Prépare-toi…', arena_score: 'Taps', arena_time: 'Temps',
      arena_sending: 'Envoi du résultat…', arena_retry: 'Hors ligne : ton résultat sera renvoyé automatiquement.',
      arena_wait: 'Résultat envoyé ({n} taps). En attente de {name}…', arena_win: '🏆 Victoire ! {me} contre {other}',
      arena_loss: 'Défaite : {me} contre {other}. Rien de perdu !', arena_tie: 'Égalité : {me} partout. Combat comptabilisé, sans récompense.',
      arena_absent: 'Tu n\'as pas envoyé de résultat à temps.', arena_invalid: 'Ton journal de taps n\'a pas été validé : aucun point.',
      arena_low: 'Trop peu de taps pour gagner (au moins {n}).', arena_void: 'Aucun gagnant pour ce duel.',
      arena_reward: '+{n} 🔮 fragment(s)', arena_late: 'Le délai d\'envoi est dépassé.',
      err: 'Action impossible : {msg}',
    },
    en: {
      entry: 'Duels', title: '⚔️ Duels', close: 'Close',
      today: 'Today\'s fights: {used}/{max}', frags_today: 'Fragments won today: {n}/{max} 🔮',
      next: 'Next fight: {d} · {r} 🔮 for the winner', all_done: 'You\'ve done your 3 fights for today. New fights {when}.',
      tier: '{d} · {r} 🔮', min: '{n} min', sec: '{n} s',
      create: '⚔️ Post a challenge', open_title: 'Open challenges at your level', open_none: 'No open challenge at your level right now.',
      accept: 'Accept', waiting_opp: 'Challenge posted: waiting for an opponent… (expires in {t})', cancel: 'Cancel',
      accepted: 'Opponent: {name}. Ready?', ready: '✅ I\'m ready', decline: 'Decline', ready_wait: 'Ready! Waiting for {name}… ({t})',
      running: 'Duel in progress against {name}', open_arena: 'Open the arena',
      history: 'Latest fights', history_none: 'No fight yet.',
      win: 'Win', loss: 'Loss', tie: 'Draw', absent: 'Absent', invalid: 'Not valid', low_activity: 'Too few taps', void: 'No result',
      pending_res: 'Result pending', vs: 'vs {name}',
      collect: 'Collect {n} 🔮', collected: 'Duel won: +{n} 🔮 fragment(s)!',
      notif_accepted: '{name} accepted your challenge! Open duels to get ready.', notif_start: 'The duel is starting!',
      not_eligible: 'Break {n} blocks by hand first to unlock duels.', antibot: 'Anti-bot check in progress: duels are on hold.',
      rules_title: 'Rules',
      rules: 'Three fights a day, in order: 1 min (1 🔮), 2 min (2 🔮), 3 min (3 🔮), up to 6 🔮 a day. You face a player at the same level. Each tap is one point: no pickaxe, no bonus, no Auto-Dig. Most taps wins. Draw or loss: nothing to lose. A fight only counts once both players are ready; fights reset at midnight (Brussels time). If you leave the arena, the clock keeps running: come back quickly, your result is sent as soon as you\'re online.',
      arena_tap: 'TAP!', arena_get_ready: 'Get ready…', arena_score: 'Taps', arena_time: 'Time',
      arena_sending: 'Sending your result…', arena_retry: 'Offline: your result will be sent again automatically.',
      arena_wait: 'Result sent ({n} taps). Waiting for {name}…', arena_win: '🏆 Victory! {me} to {other}',
      arena_loss: 'Defeat: {me} to {other}. Nothing lost!', arena_tie: 'Draw: {me} each. The fight counts, no reward.',
      arena_absent: 'You didn\'t send a result in time.', arena_invalid: 'Your tap log wasn\'t validated: no points.',
      arena_low: 'Too few taps to win (at least {n}).', arena_void: 'No winner for this duel.',
      arena_reward: '+{n} 🔮 fragment(s)', arena_late: 'The sending deadline has passed.',
      err: 'Action not possible: {msg}',
    },
    nl: {
      entry: 'Duels', title: '⚔️ Duels', close: 'Sluiten',
      today: 'Gevechten vandaag: {used}/{max}', frags_today: 'Fragmenten gewonnen vandaag: {n}/{max} 🔮',
      next: 'Volgend gevecht: {d} · {r} 🔮 voor de winnaar', all_done: 'Je hebt je 3 gevechten van vandaag gedaan. Nieuwe gevechten {when}.',
      tier: '{d} · {r} 🔮', min: '{n} min', sec: '{n} s',
      create: '⚔️ Daag iemand uit', open_title: 'Open uitdagingen op jouw niveau', open_none: 'Nu geen open uitdaging op jouw niveau.',
      accept: 'Aanvaarden', waiting_opp: 'Uitdaging geplaatst: wachten op een tegenstander… (verloopt over {t})', cancel: 'Annuleren',
      accepted: 'Tegenstander: {name}. Klaar?', ready: '✅ Ik ben klaar', decline: 'Weigeren', ready_wait: 'Klaar! Wachten op {name}… ({t})',
      running: 'Duel bezig tegen {name}', open_arena: 'Open de arena',
      history: 'Laatste gevechten', history_none: 'Nog geen gevecht.',
      win: 'Gewonnen', loss: 'Verloren', tie: 'Gelijkspel', absent: 'Afwezig', invalid: 'Ongeldig', low_activity: 'Te weinig tikken', void: 'Geen resultaat',
      pending_res: 'Resultaat volgt', vs: 'tegen {name}',
      collect: '{n} 🔮 ophalen', collected: 'Duel gewonnen: +{n} 🔮 fragment(en)!',
      notif_accepted: '{name} heeft je uitdaging aanvaard! Open de duels om je klaar te melden.', notif_start: 'Het duel begint!',
      not_eligible: 'Breek eerst {n} blokken met de hand om duels te ontgrendelen.', antibot: 'Anti-botcontrole bezig: de duels wachten.',
      rules_title: 'Regels',
      rules: 'Drie gevechten per dag, in volgorde: 1 min (1 🔮), 2 min (2 🔮), 3 min (3 🔮), tot 6 🔮 per dag. Je neemt het op tegen een speler van hetzelfde niveau. Elke tik is één punt: geen houweel, geen bonus, geen Auto-Dig. Wie het meest tikt, wint. Gelijkspel of verlies: niets te verliezen. Een gevecht telt pas als beide spelers klaar zijn; om middernacht (Brusselse tijd) begin je opnieuw. Verlaat je de arena, dan loopt de tijd door: kom snel terug, je resultaat wordt verstuurd zodra je online bent.',
      arena_tap: 'TIK!', arena_get_ready: 'Maak je klaar…', arena_score: 'Tikken', arena_time: 'Tijd',
      arena_sending: 'Resultaat versturen…', arena_retry: 'Offline: je resultaat wordt automatisch opnieuw verstuurd.',
      arena_wait: 'Resultaat verstuurd ({n} tikken). Wachten op {name}…', arena_win: '🏆 Gewonnen! {me} tegen {other}',
      arena_loss: 'Verloren: {me} tegen {other}. Niets kwijt!', arena_tie: 'Gelijkspel: {me} elk. Het gevecht telt, zonder beloning.',
      arena_absent: 'Je hebt niet op tijd een resultaat verstuurd.', arena_invalid: 'Je tiklog werd niet gevalideerd: geen punten.',
      arena_low: 'Te weinig tikken om te winnen (minstens {n}).', arena_void: 'Geen winnaar voor dit duel.',
      arena_reward: '+{n} 🔮 fragment(en)', arena_late: 'De verzendtermijn is verstreken.',
      err: 'Niet mogelijk: {msg}',
    },
    es: {
      entry: 'Duelos', title: '⚔️ Duelos', close: 'Cerrar',
      today: 'Combates de hoy: {used}/{max}', frags_today: 'Fragmentos ganados hoy: {n}/{max} 🔮',
      next: 'Próximo combate: {d} · {r} 🔮 para el ganador', all_done: 'Ya hiciste tus 3 combates de hoy. Nuevos combates {when}.',
      tier: '{d} · {r} 🔮', min: '{n} min', sec: '{n} s',
      create: '⚔️ Lanzar un desafío', open_title: 'Desafíos abiertos de tu nivel', open_none: 'Ahora no hay desafíos abiertos de tu nivel.',
      accept: 'Aceptar', waiting_opp: 'Desafío publicado: esperando a un rival… (caduca en {t})', cancel: 'Cancelar',
      accepted: 'Rival: {name}. ¿Listo?', ready: '✅ Estoy listo', decline: 'Rechazar', ready_wait: '¡Listo! Esperando a {name}… ({t})',
      running: 'Duelo en curso contra {name}', open_arena: 'Abrir la arena',
      history: 'Últimos combates', history_none: 'Todavía ningún combate.',
      win: 'Victoria', loss: 'Derrota', tie: 'Empate', absent: 'Ausente', invalid: 'No válido', low_activity: 'Muy pocos toques', void: 'Sin resultado',
      pending_res: 'Resultado pendiente', vs: 'contra {name}',
      collect: 'Recoger {n} 🔮', collected: '¡Duelo ganado: +{n} 🔮 fragmento(s)!',
      notif_accepted: '¡{name} aceptó tu desafío! Abre los duelos para decir que estás listo.', notif_start: '¡Empieza el duelo!',
      not_eligible: 'Rompe primero {n} bloques a mano para desbloquear los duelos.', antibot: 'Verificación anti-bot en curso: los duelos esperan.',
      rules_title: 'Reglas',
      rules: 'Tres combates al día, en orden: 1 min (1 🔮), 2 min (2 🔮), 3 min (3 🔮), hasta 6 🔮 al día. Te enfrentas a un jugador de tu mismo nivel. Cada toque vale un punto: sin pico, sin bonus, sin Auto-Dig. Gana quien más toca. Empate o derrota: no pierdes nada. El combate solo cuenta cuando los dos jugadores están listos; los combates se reinician a medianoche (hora de Bruselas). Si sales de la arena, el tiempo sigue: vuelve rápido, tu resultado se envía en cuanto estés en línea.',
      arena_tap: '¡TOCA!', arena_get_ready: 'Prepárate…', arena_score: 'Toques', arena_time: 'Tiempo',
      arena_sending: 'Enviando el resultado…', arena_retry: 'Sin conexión: tu resultado se volverá a enviar automáticamente.',
      arena_wait: 'Resultado enviado ({n} toques). Esperando a {name}…', arena_win: '🏆 ¡Victoria! {me} a {other}',
      arena_loss: 'Derrota: {me} a {other}. ¡No pierdes nada!', arena_tie: 'Empate: {me} cada uno. El combate cuenta, sin recompensa.',
      arena_absent: 'No enviaste un resultado a tiempo.', arena_invalid: 'Tu registro de toques no se validó: ningún punto.',
      arena_low: 'Muy pocos toques para ganar (al menos {n}).', arena_void: 'No hay ganador en este duelo.',
      arena_reward: '+{n} 🔮 fragmento(s)', arena_late: 'Se ha superado el plazo de envío.',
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
  let deps = { api: null, toast: () => {}, collect: null };
  let account = null;       // { id, username } ou null
  let state = null;         // dernier GET /api/pvp/state
  let enabled = false;      // le serveur ouvre le PvP à ce compte
  let offset = 0;           // heure serveur − heure locale (ms), recalculée à chaque état
  let pollTimer = null;
  let lastActiveStatus = null;
  let arena = null;         // { id, startPerf, durMs, taps, done, rec, opponent }
  let submitting = new Set();
  let collecting = false;

  const serverNow = () => Date.now() + offset;
  const fmtDur = s => (s % 60 === 0 ? tr('min', { n: s / 60 }) : tr('sec', { n: s }));
  const fmtLeft = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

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

  // ── Réseau ─────────────────────────────────────────────────────────────────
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
    const r = await call('GET', '/api/pvp/state');
    if (!r.ok) {
      if (r.status === 404 || r.status === 401) _disable();
      return null;
    }
    enabled = true;
    const prev = lastActiveStatus;
    state = r.data;
    const act = state.active;
    lastActiveStatus = act ? `${act.id}:${act.status}` : null;
    if (act && act.status === 'accepted' && act.role === 'creator' && prev !== lastActiveStatus && prev && prev.startsWith(act.id)) {
      deps.toast('⚔️', tr('notif_accepted', { name: act.opponent || '?' }), 'info');
      _dot(true);
    }
    if (act && act.status === 'running' && !act.meSubmitted && (!arena || arena.id !== act.id)) {
      const end = Date.parse(act.endAt);
      if (serverNow() < end) { deps.toast('⚔️', tr('notif_start'), 'info'); openArena(act); }
      else _resumeSubmit(act.id);
    }
    _renderEntry();
    if (_modal && !_modal.hidden) render();
    if (state.pendingFragments > 0 && !arena) collect();
    _schedule();
    return state;
  }

  function _schedule() {
    clearTimeout(pollTimer);
    if (!enabled) return;
    const act = state && state.active;
    const open = _modal && !_modal.hidden;
    const delay = arena ? 4000 : act ? (open ? 2000 : 5000) : open ? 6000 : 60_000;
    pollTimer = setTimeout(refresh, delay);
  }

  function _disable() {
    enabled = false; state = null;
    clearTimeout(pollTimer);
    if (_entry) _entry.hidden = true;
    if (_modal) _modal.hidden = true;
  }

  async function act(method, url, body) {
    const r = await call(method, url, body);
    if (!r.ok) deps.toast('⚔️', tr('err', { msg: (r.data && r.data.error) || '—' }), 'warning');
    await refresh();
    return r;
  }

  // ── Bouton d'entrée et fenêtre ───────────────────────────────────────────────
  let _entry = null, _modal = null, _body = null;

  function _ensureDom() {
    if (_entry) return;
    _entry = document.createElement('button');
    _entry.id = 'btn-pvp'; _entry.type = 'button'; _entry.hidden = true;
    _entry.setAttribute('aria-haspopup', 'dialog'); _entry.setAttribute('aria-controls', 'pvp-modal');
    _entry.innerHTML = '<span aria-hidden="true">⚔️</span><span class="pvp-entry-label"></span><span class="pvp-dot" hidden></span>';
    _entry.addEventListener('click', e => { e.stopPropagation(); openModal(); });
    const host = document.getElementById('block-container') || document.body;
    host.appendChild(_entry);

    _modal = document.createElement('div');
    _modal.id = 'pvp-modal'; _modal.className = 'pvp-modal'; _modal.hidden = true;
    _modal.setAttribute('role', 'dialog'); _modal.setAttribute('aria-modal', 'true'); _modal.setAttribute('aria-labelledby', 'pvp-title');
    _modal.innerHTML = '<div class="pvp-sheet"><div class="pvp-head"><h2 id="pvp-title"></h2><button type="button" class="pvp-close" aria-label="×">✕</button></div><div class="pvp-body"></div></div>';
    _body = _modal.querySelector('.pvp-body');
    _modal.querySelector('.pvp-close').addEventListener('click', closeModal);
    _modal.addEventListener('pointerdown', e => e.stopPropagation());
    _modal.addEventListener('keydown', e => { if (e.key === 'Escape' && !arena) closeModal(); e.stopPropagation(); });
    document.body.appendChild(_modal);
  }

  function _dot(on) { const d = _entry && _entry.querySelector('.pvp-dot'); if (d) d.hidden = !on; }
  function _renderEntry() {
    _ensureDom();
    _entry.hidden = !enabled;
    _entry.querySelector('.pvp-entry-label').textContent = tr('entry');
    _entry.setAttribute('aria-label', tr('title')); _entry.title = tr('title');
    const a = state && state.active;
    if (a && (a.status === 'accepted' || a.status === 'running')) _dot(true);
    else if (!(state && state.pendingFragments > 0)) _dot(false);
  }

  function openModal() {
    _ensureDom();
    _modal.hidden = false;
    _dot(false);
    render();
    refresh();
    const c = _modal.querySelector('.pvp-close'); if (c) c.focus();
  }
  function closeModal() {
    if (!_modal) return;
    _modal.hidden = true;
    const e = document.getElementById('btn-pvp'); if (e && !e.hidden) e.focus();
    _schedule();
  }

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const btn = (text, cls, fn) => { const b = el('button', `pvp-btn ${cls || ''}`, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const OUT_ICON = { win: '🏆', loss: '➖', tie: '🤝', absent: '⏱️', invalid: '⚠️', low_activity: '💤', void: '—' };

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
      const c = el('span', `pvp-tier${t.done ? ' done' : ''}${s.next && s.next.index === t.index ? ' next' : ''}`, `${t.done ? '✓ ' : ''}${tr('tier', { d: fmtDur(t.durationS), r: t.reward })}`);
      chips.appendChild(c);
    }
    sum.appendChild(chips);
    if (s.next) sum.appendChild(el('p', 'pvp-line pvp-next', tr('next', { d: fmtDur(s.next.durationS), r: s.next.reward })));
    else {
      let when = '';
      try { when = new Date(Date.parse(s.nextResetAt) - offset).toLocaleTimeString(_lang(), { hour: '2-digit', minute: '2-digit' }); } catch (_) {}
      sum.appendChild(el('p', 'pvp-line pvp-next', tr('all_done', { when })));
    }
    _body.appendChild(sum);

    if (s.pendingFragments > 0) _body.appendChild(btn(tr('collect', { n: s.pendingFragments }), 'pvp-btn-primary pvp-collect', () => collect()));

    const a = s.active;
    const box = el('div', 'pvp-active');
    if (!s.eligible) {
      box.appendChild(el('p', 'pvp-warn', s.blockedReason === 'antibot' ? tr('antibot') : tr('not_eligible', { n: s.minManualBlocks })));
    } else if (a && a.status === 'open') {
      box.appendChild(el('p', 'pvp-line', tr('waiting_opp', { t: fmtLeft(Date.parse(a.expiresAt) - serverNow()) })));
      box.appendChild(btn(tr('cancel'), 'pvp-btn-outline', () => act('POST', `/api/pvp/duels/${a.id}/cancel`)));
    } else if (a && a.status === 'accepted') {
      const left = fmtLeft(Date.parse(a.readyDeadline) - serverNow());
      if (a.meReady) box.appendChild(el('p', 'pvp-line', tr('ready_wait', { name: a.opponent, t: left })));
      else {
        box.appendChild(el('p', 'pvp-line pvp-strong', `${tr('accepted', { name: a.opponent })} (${left})`));
        box.appendChild(el('p', 'pvp-line', tr('tier', { d: fmtDur(a.durationS), r: a.reward })));
        box.appendChild(btn(tr('ready'), 'pvp-btn-primary', () => act('POST', `/api/pvp/duels/${a.id}/ready`)));
      }
      box.appendChild(btn(tr('decline'), 'pvp-btn-outline', () => act('POST', `/api/pvp/duels/${a.id}/cancel`)));
    } else if (a && a.status === 'running') {
      box.appendChild(el('p', 'pvp-line pvp-strong', tr('running', { name: a.opponent })));
      box.appendChild(btn(tr('open_arena'), 'pvp-btn-primary', () => openArena(a)));
    } else if (s.next) {
      box.appendChild(btn(tr('create'), 'pvp-btn-primary pvp-create', () => act('POST', '/api/pvp/challenges')));
    }
    _body.appendChild(box);

    if (s.eligible && !a && s.next) {
      _body.appendChild(el('h3', 'pvp-h3', tr('open_title')));
      if (!s.open.length) _body.appendChild(el('p', 'pvp-muted', tr('open_none')));
      const ul = el('ul', 'pvp-list');
      for (const o of s.open) {
        const li = el('li', 'pvp-item');
        li.appendChild(el('span', 'pvp-who', `${o.creator} — ${tr('tier', { d: fmtDur(o.durationS), r: o.reward })}`));
        li.appendChild(btn(tr('accept'), 'pvp-btn-primary pvp-btn-sm', () => act('POST', `/api/pvp/duels/${o.id}/accept`)));
        ul.appendChild(li);
      }
      _body.appendChild(ul);
    }

    _body.appendChild(el('h3', 'pvp-h3', tr('history')));
    if (!s.history.length) _body.appendChild(el('p', 'pvp-muted', tr('history_none')));
    const hl = el('ul', 'pvp-list pvp-history');
    for (const h of s.history) {
      const li = el('li', 'pvp-item');
      const out = h.outcome || 'pending';
      const label = h.outcome ? tr(h.outcome) : tr('pending_res');
      const scores = h.myScore != null ? ` · ${h.myScore}${h.otherScore != null ? ` – ${h.otherScore}` : ''}` : '';
      li.appendChild(el('span', `pvp-out pvp-out-${out}`, `${OUT_ICON[h.outcome] || '⏳'} ${label}`));
      li.appendChild(el('span', 'pvp-who', `${tr('vs', { name: h.opponent || '?' })} · ${fmtDur(h.durationS)}${scores}${h.fragments ? ` · +${h.fragments} 🔮` : ''}`));
      hl.appendChild(li);
    }
    _body.appendChild(hl);

    const det = el('details', 'pvp-rules');
    det.appendChild(el('summary', null, tr('rules_title')));
    det.appendChild(el('p', null, tr('rules')));
    _body.appendChild(det);
  }

  // ── Arène ────────────────────────────────────────────────────────────────────
  let _raf = null, _flushT = null;

  async function openArena(duel) {
    _ensureDom();
    if (arena && arena.id === duel.id) { _modal.hidden = false; _renderArena(); return; }
    const startMs = Date.parse(duel.startAt), durMs = duel.durationS * 1000;
    let rec = await jGet(duel.id);
    if (!rec || rec.userId !== account.id) {
      rec = { id: duel.id, userId: account.id, startAt: duel.startAt, durationS: duel.durationS, taps: [], submitted: false, opponent: duel.opponent };
      await jPut(rec);
    }
    if (rec.submitted || duel.meSubmitted) { arena = { id: duel.id, rec, durMs, startPerf: 0, done: true, phase: 'wait', opponent: duel.opponent }; }
    else {
      // Départ serveur → horloge monotone locale ; recalculé à la reprise (aucun temps rendu)
      const startPerf = performance.now() + (startMs - serverNow());
      arena = { id: duel.id, rec, durMs, startPerf, done: false, phase: 'play', opponent: duel.opponent };
    }
    _modal.hidden = false;
    _buildArena();
    if (!arena.done) _tick(); else _afterSubmit();
  }

  function _buildArena() {
    _body.textContent = '';
    const wrap = el('div', 'pvp-arena');
    wrap.innerHTML = '<div class="pvp-arena-top"><div><span class="pvp-k"></span><strong class="pvp-time">0:00</strong></div>'
      + '<div><span class="pvp-k"></span><strong class="pvp-score">0</strong></div></div>'
      + '<p class="pvp-arena-msg" role="status" aria-live="polite"></p>'
      + '<button type="button" class="pvp-tap" disabled></button>';
    const ks = wrap.querySelectorAll('.pvp-k');
    ks[0].textContent = `${tr('arena_time')} `; ks[1].textContent = `${tr('arena_score')} `;
    const tap = wrap.querySelector('.pvp-tap');
    tap.textContent = tr('arena_tap');
    tap.addEventListener('pointerdown', _onTap);
    tap.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); _onTap(e); } });
    tap.addEventListener('click', e => e.preventDefault());
    tap.addEventListener('contextmenu', e => e.preventDefault());
    _body.appendChild(wrap);
    _renderArena();
  }

  function _onTap(e) {
    if (!arena || arena.done || !e.isTrusted) return;
    if (e.type === 'pointerdown' && e.button !== undefined && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const t = Math.round(performance.now() - arena.startPerf);
    if (t < 0 || t > arena.durMs) return;
    arena.rec.taps.push(t);
    _renderScore();
    if (!_flushT) _flushT = setTimeout(() => { _flushT = null; if (arena) jPut(arena.rec); }, 400);
  }

  function _renderScore() { const s = _body.querySelector('.pvp-score'); if (s && arena) s.textContent = String(arena.rec.taps.length); }

  function _renderArena() {
    if (!arena || !_body.querySelector('.pvp-arena')) { if (arena) _buildArena(); return; }
    const now = performance.now() - arena.startPerf;
    const tap = _body.querySelector('.pvp-tap');
    const msg = _body.querySelector('.pvp-arena-msg');
    const time = _body.querySelector('.pvp-time');
    _renderScore();
    if (arena.phase === 'play') {
      if (now < 0) { time.textContent = fmtLeft(arena.durMs); msg.textContent = `${tr('arena_get_ready')} ${Math.ceil(-now / 1000)}`; tap.disabled = true; }
      else { time.textContent = fmtLeft(arena.durMs - now); msg.textContent = ''; tap.disabled = false; }
    } else {
      tap.disabled = true;
      time.textContent = '0:00';
      msg.textContent = arena.msg || '';
    }
  }

  function _tick() {
    cancelAnimationFrame(_raf);
    const loop = () => {
      if (!arena || arena.done) return;
      const now = performance.now() - arena.startPerf;
      if (now >= arena.durMs) { _finishPlay(); return; }
      if (!_modal.hidden) _renderArena();
      _raf = requestAnimationFrame(loop);
    };
    _raf = requestAnimationFrame(loop);
    // Onglet en arrière-plan : requestAnimationFrame est suspendu, le minuteur garantit la fin
    clearTimeout(arena.endT);
    arena.endT = setTimeout(() => { if (arena && !arena.done) _finishPlay(); }, Math.max(0, arena.durMs - (performance.now() - arena.startPerf)) + 50);
  }

  async function _finishPlay() {
    if (!arena || arena.done) return;
    arena.done = true; arena.phase = 'send'; arena.msg = tr('arena_sending');
    cancelAnimationFrame(_raf); clearTimeout(arena.endT);
    if (_flushT) { clearTimeout(_flushT); _flushT = null; }
    await jPut(arena.rec);
    _renderArena();
    _submit(arena.id);
  }

  /** Envoi (et renvoi) du journal, idempotent, jusqu'à la limite d'envoi du serveur. */
  async function _submit(id, attempt = 0) {
    if (submitting.has(id) && attempt === 0) return;
    submitting.add(id);
    const rec = await jGet(id);
    if (!rec || rec.submitted) { submitting.delete(id); if (arena && arena.id === id) _afterSubmit(); return; }
    const r = await call('POST', `/api/pvp/duels/${id}/submit`, { taps: rec.taps });
    const code = r.data && r.data.code;
    if (r.ok || code === 'already_submitted') {
      rec.submitted = true; await jPut(rec);
      submitting.delete(id);
      if (arena && arena.id === id) _afterSubmit();
      refresh();
      return;
    }
    if (code === 'too_late' || code === 'not_found' || code === 'invalid' || r.status === 404) {
      await jDel(id); submitting.delete(id);
      if (arena && arena.id === id) { arena.phase = 'result'; arena.msg = tr('arena_late'); _renderArena(); }
      return;
    }
    // Hors ligne, erreur serveur, trop tôt (horloges) : nouvel essai
    if (arena && arena.id === id) { arena.msg = r.status === 0 ? tr('arena_retry') : tr('arena_sending'); _renderArena(); }
    const wait = code === 'too_early' ? 1500 : Math.min(30_000, 2000 * 2 ** Math.min(attempt, 4));
    setTimeout(() => _submit(id, attempt + 1), wait);
  }
  window.addEventListener('online', () => { jAll().then(list => list.filter(r => account && r.userId === account.id && !r.submitted).forEach(r => _submit(r.id))); });

  async function _resumeSubmit(id) {
    const rec = await jGet(id);
    if (rec && !rec.submitted) _submit(id);
  }

  function _afterSubmit() {
    if (!arena) return;
    arena.done = true; arena.phase = 'wait';
    arena.msg = tr('arena_wait', { n: arena.rec.taps.length, name: arena.opponent || '?' });
    _renderArena();
    _waitResult(arena.id);
  }

  async function _waitResult(id) {
    if (!arena || arena.id !== id) return;
    const r = await call('GET', `/api/pvp/duels/${id}`);
    const d = r.ok && r.data.duel;
    if (d && d.status === 'finished') { _showResult(d); return; }
    setTimeout(() => _waitResult(id), 3000);
  }

  function _showResult(d) {
    if (!arena || arena.id !== d.id) return;
    arena.phase = 'result';
    const me = d.myScore ?? 0, other = d.otherScore ?? 0;
    const minWin = d.minWinScore ?? d.durationS;
    const msgs = {
      win: tr('arena_win', { me, other }), loss: tr('arena_loss', { me, other }), tie: tr('arena_tie', { me }),
      absent: tr('arena_absent'), invalid: tr('arena_invalid'), low_activity: tr('arena_low', { n: minWin }), void: tr('arena_void'),
    };
    arena.msg = (msgs[d.outcome] || msgs.void) + (d.fragments > 0 ? ` — ${tr('arena_reward', { n: d.fragments })}` : '');
    _renderArena();
    jDel(d.id);
    const wrap = _body.querySelector('.pvp-arena');
    if (wrap && !wrap.querySelector('.pvp-arena-close')) {
      wrap.appendChild(btn(tr('close'), 'pvp-btn-primary pvp-arena-close', () => { arena = null; render(); refresh(); }));
    }
    refresh();
  }

  // ── Fragments gagnés (versés par le serveur dans la sauvegarde) ──────────────
  async function collect() {
    if (collecting || !deps.collect) return;
    collecting = true;
    try {
      const n = await deps.collect();
      if (n > 0) { deps.toast('🔮', tr('collected', { n }), 'success'); _dot(false); }
    } finally { collecting = false; }
    if (state && state.pendingFragments > 0) refresh();   // bouton « Récupérer » à jour
  }

  // ── Cycle de vie ─────────────────────────────────────────────────────────────
  function init(d) { deps = { ...deps, ...d }; }

  /** Appelé à la connexion (compte) ou à la déconnexion (null). */
  async function onAccount(acc) {
    account = acc && acc.id ? { id: acc.id, username: acc.username } : null;
    if (!account) { arena = null; _disable(); return; }
    await refresh();
    if (!enabled) return;
    // Reprise après rechargement / coupure : journaux non envoyés de ce compte
    const list = await jAll();
    for (const r of list) if (r.userId === account.id && !r.submitted) {
      const a = state && state.active;
      if (a && a.id === r.id && a.status === 'running' && serverNow() < Date.parse(a.endAt)) continue;   // reprise par refresh → arène
      _submit(r.id);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && arena && !arena.done) jPut(arena.rec);
    if (!document.hidden && enabled) refresh();
  });
  window.addEventListener('pagehide', () => { if (arena && !arena.done) jPut(arena.rec); });
  try { I18n.onLangChange(() => { if (enabled) { _renderEntry(); render(); } }); } catch (_) {}

  return { init, onAccount, refresh, openModal, closeModal, tr, _txt: TXT, get enabled() { return enabled; } };
})();
if (typeof module !== 'undefined') module.exports = DigPvp;
