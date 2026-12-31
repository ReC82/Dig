/**
 * rage.js — Mode Rage manuel et potions Rage I/II/III (#166, GO du propriétaire du 24/12/2026), Potions de Force (#242) et de Dextérité (#275), même panneau.
 *
 * Jauge sous le bloc avec son texte dedans (#195 ; frappes manuelles à pleine charge, plafonnée) ; la toucher ouvre
 * l'explication ; « Activer » quand elle est pleine ; potions dans un petit sélecteur (l'ouvrir ne consomme rien) ;
 * pendant la Rage, MAINTENIR 3 s sur le bloc le détruit (coffres compris) avec des fissures incandescentes puis un éclat. C'est le SERVEUR qui horodate le maintien, vérifie le bloc, la durée et
 * l'expiration ; ce module affiche et transmet. Un toucher court reste un coup normal. Relâcher, quitter le bloc,
 * changer de bloc, passer en arrière-plan ou l'expiration annulent le maintien sans rien consommer.
 */
const DigRage = (() => {
  'use strict';
  const TXT = {
    fr: { rage: 'Rage', ready: 'Prête !', activate: 'Activer la rage', active: 'RAGE {s} s', hold: 'Maintiens 3 s sur le bloc',
      potions: 'Potions',
      f_line: '{d} dégâts par coup (+{x}) · {s} s', f_blunt: 'Pioche émoussée : pas de bonus · {s} s', f_drink: 'Boire (+{x},\u00a0{s}\u00a0s)', f_started: '+{x} dégâts par coup pendant {s} s !', f_ended: 'La Potion de Force ne fait plus effet.', f_name: 'Potion de Force',
      info_force: 'Force : +{x} dégâts à chaque coup de pioche pendant {s} s. Pas pendant une Rage, et sans effet si ta pioche est émoussée.',
      d_line: 'Réserve de pioche protégée · {s} s', d_started: 'Tes coups n\'usent plus la réserve pendant {s} s !', d_ended: 'La Potion de Dextérité ne fait plus effet.', d_name: 'Potion de Dextérité', d_short: '0 charge par coup',
      info_dexterity: 'Dextérité : {s} s de coups sans user la réserve de ta pioche. Dégâts normaux. Elle ne recharge rien et la jauge de Rage ne monte pas. Pas avec une autre potion ni une Rage.', e_dex_active: 'Ta Potion de Dextérité agit encore : rien n\'a été consommé.', e_no_reserve: 'Ta pioche ne s\'use pas en ce moment : rien n\'a été consommé.',
      e_force_active: 'Ta Potion de Force agit encore : rien n\'a été consommé.', e_rage_active: 'Une Rage est active : rien n\'a été consommé.', e_blunt: 'Ta pioche est émoussée : la potion serait perdue. Recharge-la d\'abord.', drink: 'Boire ({s} s)', none: 'Aucune potion. Prépares-en dans l\'Atelier d\'alchimie de ton village, ou descends à 100, 250 et 500 m.',
      info: 'Chaque coup de pioche à pleine charge remplit la jauge. Pleine, active la Rage : pendant {s} s, maintiens 3 s sur le bloc pour le détruire d\'un coup (coffres compris). Chaque bloc détruit compte au classement.',
      info_potions: 'Les potions de Rage lancent la même Rage sans vider la jauge. Leurs blocs comptent au classement, mais ne donnent jamais d\'œuf fossile.',
      ranked: 'Chaque bloc compte au classement.', ranked_potion: 'Classement : oui. Œuf fossile : non.', unranked: 'Blocs hors classement.',
      grant: 'Palier {m} m atteint : {p} reçue !', started: 'Rage activée : {s} s !', ended: 'La Rage est terminée.',
      e_already_active: 'Une Rage est déjà active : rien n\'a été consommé.', e_gauge_not_full: 'La jauge n\'est pas encore pleine.',
      e_no_potion: 'Tu n\'as pas cette potion.', e_expired: 'La Rage était terminée : bloc non détruit.', e_hold_short: 'Maintien trop court.',
      e_block_mismatch: 'Le bloc a changé : maintiens à nouveau.', e_already_broken: 'Ce bloc a déjà été détruit.', e_not_allowed: 'La Rage ne sert pas sur ce bloc.',
      e_pvp_busy: 'Duel en cours : la Rage attend.', e_antibot_hold: 'Vérification en cours : la Rage attend.', e_net: 'Réseau indisponible : réessaie.', err: 'L\'action a échoué.',
      close: 'Fermer', how: 'Comment ça marche ?', gauge_aria: 'Jauge de Rage : {p} %' },
    en: { rage: 'Rage', ready: 'Ready!', activate: 'Activate rage', active: 'RAGE {s} s', hold: 'Hold the block for 3 s',
      potions: 'Potions',
      f_line: '{d} damage per hit (+{x}) · {s} s', f_blunt: 'Blunt pickaxe: no bonus · {s} s', f_drink: 'Drink (+{x},\u00a0{s}\u00a0s)', f_started: '+{x} damage per hit for {s} s!', f_ended: 'The Strength Potion has worn off.', f_name: 'Strength Potion',
      info_force: 'Strength: +{x} damage on every pickaxe hit for {s} s. Not during a Rage, and no effect if your pickaxe is blunt.',
      d_line: 'Pickaxe reserve protected · {s} s', d_started: 'Your hits no longer use the reserve for {s} s!', d_ended: 'The Dexterity Potion has worn off.', d_name: 'Dexterity Potion', d_short: '0 charges per hit',
      info_dexterity: 'Dexterity: {s} s of hits without using your pickaxe reserve. Normal damage. It recharges nothing and the Rage gauge does not rise. Not with another potion or a Rage.', e_dex_active: 'Your Dexterity Potion is still working: nothing was used.', e_no_reserve: 'Your pickaxe does not wear out right now: nothing was used.',
      e_force_active: 'Your Strength Potion is still working: nothing was used.', e_rage_active: 'A Rage is active: nothing was used.', e_blunt: 'Your pickaxe is blunt: the potion would be wasted. Recharge it first.', drink: 'Drink ({s} s)', none: 'No potions yet. Brew some in your village\'s Alchemy workshop, or reach 100, 250 and 500 m.',
      info: 'Every full-charge pickaxe hit fills the gauge. When full, activate Rage: for {s} s, hold the block for 3 s to destroy it in one go (chests too). Every destroyed block counts for the ranking.',
      info_potions: 'Rage potions start the same Rage without emptying the gauge. Their blocks count for the ranking but never give a fossil egg.',
      ranked: 'Every block counts for the ranking.', ranked_potion: 'Ranking: yes. Fossil egg: no.', unranked: 'Blocks don\'t count for the ranking.',
      grant: '{m} m milestone reached: {p} received!', started: 'Rage on: {s} s!', ended: 'Rage is over.',
      e_already_active: 'A Rage is already active: nothing was used.', e_gauge_not_full: 'The gauge isn\'t full yet.',
      e_no_potion: 'You don\'t have this potion.', e_expired: 'Rage had ended: block not destroyed.', e_hold_short: 'Hold was too short.',
      e_block_mismatch: 'The block changed: hold again.', e_already_broken: 'This block was already destroyed.', e_not_allowed: 'Rage doesn\'t work on this block.',
      e_pvp_busy: 'Duel in progress: Rage waits.', e_antibot_hold: 'Check in progress: Rage waits.', e_net: 'Network unavailable: try again.', err: 'The action failed.',
      close: 'Close', how: 'How does it work?', gauge_aria: 'Rage gauge: {p} %' },
    nl: { rage: 'Woede', ready: 'Klaar!', activate: 'Woede activeren', active: 'WOEDE {s} s', hold: 'Houd het blok 3 s ingedrukt',
      potions: 'Dranken',
      f_line: '{d} schade per slag (+{x}) · {s} s', f_blunt: 'Bot houweel: geen bonus · {s} s', f_drink: 'Drinken (+{x},\u00a0{s}\u00a0s)', f_started: '+{x} schade per slag, {s} s lang!', f_ended: 'De Krachtdrank is uitgewerkt.', f_name: 'Krachtdrank',
      info_force: 'Kracht: +{x} schade bij elke slag, {s} s lang. Niet tijdens een Woede, en zonder effect als je houweel bot is.',
      d_line: 'Houweelreserve beschermd · {s} s', d_started: 'Je slagen kosten {s} s lang geen reserve!', d_ended: 'De Behendigheidsdrank is uitgewerkt.', d_name: 'Behendigheidsdrank', d_short: '0 ladingen per slag',
      info_dexterity: 'Behendigheid: {s} s slaan zonder je houweelreserve te gebruiken. Normale schade. Ze laadt niets op en de Woedemeter stijgt niet. Niet samen met een andere drank of een Woede.', e_dex_active: 'Je Behendigheidsdrank werkt nog: niets verbruikt.', e_no_reserve: 'Je houweel slijt nu niet: niets verbruikt.',
      e_force_active: 'Je Krachtdrank werkt nog: niets verbruikt.', e_rage_active: 'Er is een Woede actief: niets verbruikt.', e_blunt: 'Je houweel is bot: de drank zou verloren gaan. Laad het eerst op.', drink: 'Drinken ({s} s)', none: 'Nog geen drankjes. Brouw ze in de Alchemistenwerkplaats van je dorp, of bereik 100, 250 en 500 m.',
      info: 'Elke slag met volle lading vult de meter. Vol? Activeer de Woede: {s} s lang houd je het blok 3 s ingedrukt om het in één keer te vernietigen (kisten ook). Elk vernietigd blok telt voor het klassement.',
      info_potions: 'Woededranken starten dezelfde Woede zonder de meter te legen. Hun blokken tellen voor het klassement, maar geven nooit een fossiel ei.',
      ranked: 'Elk blok telt voor het klassement.', ranked_potion: 'Klassement: ja. Fossiel ei: nee.', unranked: 'Blokken tellen niet voor het klassement.',
      grant: 'Mijlpaal {m} m bereikt: {p} ontvangen!', started: 'Woede actief: {s} s!', ended: 'De Woede is voorbij.',
      e_already_active: 'Er is al een Woede actief: niets verbruikt.', e_gauge_not_full: 'De meter is nog niet vol.',
      e_no_potion: 'Je hebt dit drankje niet.', e_expired: 'De Woede was voorbij: blok niet vernietigd.', e_hold_short: 'Te kort ingedrukt.',
      e_block_mismatch: 'Het blok is veranderd: houd opnieuw ingedrukt.', e_already_broken: 'Dit blok is al vernietigd.', e_not_allowed: 'Woede werkt niet op dit blok.',
      e_pvp_busy: 'Duel bezig: de Woede wacht.', e_antibot_hold: 'Controle bezig: de Woede wacht.', e_net: 'Netwerk niet beschikbaar: probeer opnieuw.', err: 'De actie is mislukt.',
      close: 'Sluiten', how: 'Hoe werkt het?', gauge_aria: 'Woedemeter: {p} %' },
    es: { rage: 'Furia', ready: '¡Lista!', activate: 'Activar la furia', active: 'FURIA {s} s', hold: 'Mantén el bloque 3 s',
      potions: 'Pociones',
      f_line: '{d} de daño por golpe (+{x}) · {s} s', f_blunt: 'Pico desafilado: sin bono · {s} s', f_drink: 'Beber (+{x},\u00a0{s}\u00a0s)', f_started: '¡+{x} de daño por golpe durante {s} s!', f_ended: 'La Poción de Fuerza ya no hace efecto.', f_name: 'Poción de Fuerza',
      info_force: 'Fuerza: +{x} de daño en cada golpe durante {s} s. No durante una Furia, y sin efecto si tu pico está desafilado.',
      d_line: 'Reserva del pico protegida · {s} s', d_started: '¡Tus golpes no gastan reserva durante {s} s!', d_ended: 'La Poción de Destreza ya no hace efecto.', d_name: 'Poción de Destreza', d_short: '0 cargas por golpe',
      info_dexterity: 'Destreza: {s} s de golpes sin gastar la reserva de tu pico. Daño normal. No recarga nada y la barra de Furia no sube. No con otra poción ni una Furia.', e_dex_active: 'Tu Poción de Destreza sigue activa: no se ha gastado nada.', e_no_reserve: 'Tu pico no se desgasta ahora: no se ha gastado nada.',
      e_force_active: 'Tu Poción de Fuerza sigue activa: no se ha gastado nada.', e_rage_active: 'Hay una Furia activa: no se ha gastado nada.', e_blunt: 'Tu pico está desafilado: la poción se perdería. Recárgalo antes.', drink: 'Beber ({s} s)', none: 'Aún no tienes pociones. Prepáralas en el Taller de alquimia de tu pueblo, o baja a 100, 250 y 500 m.',
      info: 'Cada golpe de pico con carga completa llena la barra. Llena, activa la Furia: durante {s} s, mantén el bloque 3 s para destruirlo de golpe (cofres incluidos). Cada bloque destruido cuenta para la clasificación.',
      info_potions: 'Las pociones de Furia lanzan la misma Furia sin vaciar la barra. Sus bloques cuentan para la clasificación, pero nunca dan un huevo fósil.',
      ranked: 'Cada bloque cuenta para la clasificación.', ranked_potion: 'Clasificación: sí. Huevo fósil: no.', unranked: 'Bloques fuera de la clasificación.',
      grant: 'Hito de {m} m alcanzado: ¡{p} recibida!', started: '¡Furia activada: {s} s!', ended: 'La Furia ha terminado.',
      e_already_active: 'Ya hay una Furia activa: no se ha gastado nada.', e_gauge_not_full: 'La barra aún no está llena.',
      e_no_potion: 'No tienes esta poción.', e_expired: 'La Furia había terminado: bloque no destruido.', e_hold_short: 'Mantenido demasiado poco.',
      e_block_mismatch: 'El bloque ha cambiado: mantén de nuevo.', e_already_broken: 'Este bloque ya fue destruido.', e_not_allowed: 'La Furia no sirve en este bloque.',
      e_pvp_busy: 'Duelo en curso: la Furia espera.', e_antibot_hold: 'Verificación en curso: la Furia espera.', e_net: 'Red no disponible: inténtalo de nuevo.', err: 'La acción ha fallado.',
      close: 'Cerrar', how: '¿Cómo funciona?', gauge_aria: 'Barra de Furia: {p} %' },
  };
  const _lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(key, vars = {}) {
    const d = TXT[_lang()] || TXT.en;
    const s = d[key] ?? TXT.fr[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  }
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const _reqId = () => { try { if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch (_) {} return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; };
  const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } };
  const ICON = { rage_1: '/assets/rage/rage_1-128.webp', rage_2: '/assets/rage/rage_2-128.webp', rage_3: '/assets/rage/rage_3-128.webp', force: '/assets/rage/force-128.webp', dexterity: '/assets/rage/dexterity-128.webp', emblem: '/assets/rage/rage_emblem-128.webp' };
  function potionIco(item) {
    const i = el('img', 'rage-potion-ico'); i.src = ICON[item] || ''; i.alt = ''; i.width = 28; i.height = 28; i.decoding = 'async';
    i.onerror = () => { const s = el('span', 'rage-potion-ico', '🧪'); i.replaceWith(s); };
    return i;
  }

  let deps = { api: null, notify: null, prepare: null, block: () => null, canPlay: () => true, onBreak: null, onChange: null };
  let data = null, allowed = null, clockSkew = 0, sentHits = 0, host = null, tickTimer = 0, wasActive = false;
  let hold = null, blockWired = false, wasEffect = null;
  const TAP_MS = 180;   // en dessous : toucher court, rien n'est envoyé au serveur (ni sauvegarde ni maintien)

  // ── Potion de Force (#242) : X dégâts fixes par coup à pleine charge, jusqu'à l'échéance du serveur ──
  const _force = () => (data && data.force) || null;
  const forceOn = () => { const f = _force(); return !!(f && f.active && f.active.endsMs > now()); };
  /** Dégâts ajoutés au coup manuel en cours ; 0 hors effet. Ajoutés APRÈS le calcul normal, jamais multipliés. */
  const forceBonus = () => (forceOn() ? _force().active.damage : 0);
  const forceSecs = () => (forceOn() ? Math.ceil((_force().active.endsMs - now()) / 1000) : 0);
  // ── Potion de Dextérité (#275) : les coups n'usent plus la réserve jusqu'à l'échéance du serveur ──
  const _dex = () => (data && data.dexterity) || null;
  const dexOn = () => { const d = _dex(); return !!(d && d.active && d.active.endsMs > now()); };
  /** Potions à durée, jamais deux à la fois : route, textes et pictogramme de chacune. */
  const TIMED = {
    force: { of: _force, on: forceOn, path: '/api/rage/force', icon: '💪', busyCode: 'force_active', ended: 'f_ended', name: 'f_name', started: a => tr('f_started', { x: _num(a.damage), s: _left(a) }) },
    dexterity: { of: _dex, on: dexOn, path: '/api/rage/dexterity', icon: '🪶', busyCode: 'dex_active', ended: 'd_ended', name: 'd_name', started: a => tr('d_started', { s: _left(a) }) },
  };
  const _left = a => Math.max(0, Math.ceil((a.endsMs - now()) / 1000));
  /** Potion à durée en cours : 'force', 'dexterity' ou null. */
  const effectOn = () => Object.keys(TIMED).find(k => TIMED[k].on()) || null;
  const _num = n => Number(n).toLocaleString(_lang(), { maximumFractionDigits: 2 });

  function setDeps(d) { deps = { ...deps, ...d }; }
  const _changed = () => { render(); if (deps.onChange) try { deps.onChange(); } catch (_) {} };
  const now = () => Date.now() + clockSkew;

  async function load() {
    if (!deps.api) return null;
    let r = null;
    try { r = await deps.api('GET', '/api/rage'); } catch (_) { r = null; }
    if (r && r.ok && r.data) {
      data = r.data; allowed = true;
      if (Number.isFinite(data.serverNow)) clockSkew = data.serverNow - Date.now();
      sentHits = _localHits(); synced = false;
      const fresh = (data.milestones || []).filter(m => !m.seen);
      if (fresh.length) {
        for (const m of fresh) _grantMsg(m);
        deps.api('POST', '/api/rage/seen', {}).catch(() => {});
      }
      _changed(); return data;
    }
    if (r && (r.status === 404 || r.status === 401)) { allowed = false; data = null; _cancelHold(); _changed(); }
    return null;
  }
  function reset() { data = null; allowed = null; _cancelHold(); render(); }
  const _localHits = () => { try { return GameState.stats.rageHits || 0; } catch (_) { return 0; } };
  const _potion = id => (data && data.potions ? data.potions.find(p => p.item === id) : null);
  const _pName = p => (p && p.names && (p.names[_lang()] || p.names.fr)) || (p && p.item) || '';
  function _grantMsg(m) {
    if (deps.notify) deps.notify('🧪', tr('grant', { m: Number(m.threshold).toLocaleString(_lang()), p: _pName(_potion(m.item)) }), 'success', 'milestone');   // unique par palier (#189)
  }

  function isActive() { return !!(data && data.active && data.active.endsMs > now()); }
  /** Activation en cours d'envoi (#120) : la sauvegarde qui la précède peut rapporter une découverte. */
  const isStarting = () => busy;
  /** État de la Rage connu (accès refusé compris) ; inconnu entre le chargement de la page et la première réponse. */
  const isKnown = () => allowed !== null;
  function remainingSecs() { return isActive() ? Math.ceil((data.active.endsMs - now()) / 1000) : 0; }
  /** Jauge affichée : valeur serveur + frappes locales pas encore envoyées (le serveur recale à chaque sauvegarde). */
  function gaugePct() {
    if (!data) return 0;
    const g = Math.min(data.threshold, (data.gauge || 0) + (isActive() ? 0 : Math.max(0, _localHits() - sentHits)));
    return Math.floor((g / data.threshold) * 100);
  }
  /** Coup manuel à pleine charge : compté pour la jauge (jamais pendant une Rage). */
  function noteHit(strike, suspicious) {
    if (allowed !== true || isActive() || suspicious || !strike || !strike.full || strike.saved || strike.free) return;
    const before = gaugePct();
    try { GameState.stats.rageHits = (GameState.stats.rageHits || 0) + 1; } catch (_) {}
    const pct = gaugePct();
    if (pct !== before) { render(); _pulse(pct - before); }   // un rendu par % gagné, pas par coup
  }
  /**
   * Point(s) de % réellement gagné(s) (#207) : une seule impulsion de 200 ms sur la barre existante (front de remplissage, liseré,
   * chiffre), plus vive si plusieurs points arrivent ensemble ; la suivante remplace la précédente, jamais de file d'attente.
   * Opacité et couleur seulement : rien ne bouge. Rien en mouvement réduit, page cachée ou Rage active.
   */
  const PULSE_MS = 200;
  let pulses = [], synced = false;
  function _pulse(points) {
    if (!(points > 0) || !ui || !ui.spark.animate || isActive() || document.hidden) return;
    try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (_) {}
    for (const a of pulses) a.cancel();
    const peak = Math.min(1, 0.7 + 0.1 * points), opt = { duration: PULSE_MS, easing: 'ease-out' };
    const glow = [{ opacity: 0 }, { opacity: peak, offset: 0.3 }, { opacity: 0 }];
    pulses = [ui.spark.animate(glow, opt), ui.glow.animate(glow, opt),
      ui.label.animate([{ color: '#fff' }, { color: '#fff0c4', offset: 0.3 }, { color: '#fff' }], opt)];
  }
  function snapshot() { return _localHits(); }
  function onSaveState(st, snap) {
    if (!st || !data) return;
    const before = gaugePct(), rescaled = st.threshold > 0 && st.threshold !== data.threshold, first = !synced;
    if (rescaled) data.threshold = st.threshold;
    data.gauge = st.gauge; sentHits = Number.isFinite(snap) ? snap : _localHits(); synced = true;
    if (Array.isArray(st.grants) && st.grants.length) { for (const g of st.grants) _grantMsg(g); load().catch(() => {}); }
    render();
    // Gain confirmé par le serveur et pas encore montré ici ; jamais au premier recalage après un chargement ni pour un changement de barème
    if (!first && !rescaled) _pulse(gaugePct() - before);
  }

  // ── Activation ─────────────────────────────────────────────────────────────────
  let busy = false;
  async function drinkTimed(kind) {
    if (busy || !deps.api || !deps.canPlay()) return;
    const T = TIMED[kind], run = effectOn(), no = run ? TIMED[run].busyCode : isActive() ? 'rage_active' : deps.blunt && deps.blunt() ? 'blunt' : null;
    if (no) { _err({ status: 400, data: { code: no } }); return; }
    busy = true; render();
    let r = null;
    // Même clé si la réponse se perd : la potion n'est jamais bue deux fois
    const req = drinkReq[kind] = drinkReq[kind] || _reqId();
    try {
      if (kind === 'dexterity' && deps.prepare) await deps.prepare();   // réserve à jour côté serveur
      r = await deps.api('POST', T.path, { requestId: req, controllerId: deps.controllerId && deps.controllerId() });
    } catch (_) { r = null; }
    busy = false;
    if (r && r.status) drinkReq[kind] = null;
    const f = T.of();
    if (r && r.ok && r.data && f) {
      if (Number.isFinite(r.data.serverNow)) clockSkew = r.data.serverNow - Date.now();
      f.active = r.data.active; f.owned = r.data.owned; pickOpen = false; poured = true;
      if (deps.notify && T.on()) deps.notify(T.icon, T.started(f.active), 'success');
    } else _err(r);
    _changed();
  }
  let poured = false; const drinkReq = {};   // clés en attente de réponse ; animation d'entrée, une fois
  async function activate(source, item) {
    if (busy || !deps.api || !deps.canPlay()) return;
    const run = effectOn();
    if (run) { _err({ status: 400, data: { code: TIMED[run].busyCode } }); return; }   // #242, #275 : le serveur refuse aussi, sans rien consommer
    busy = true; render();
    let r = null;
    try {
      if (deps.prepare) await deps.prepare();   // jauge à jour côté serveur (frappes non envoyées)
      r = await deps.api('POST', '/api/rage/activate', { source, ...(item ? { item } : {}), requestId: _reqId(), controllerId: deps.controllerId && deps.controllerId() });
    } catch (_) { r = null; }
    busy = false;
    if (r && r.ok && r.data) {
      if (Number.isFinite(r.data.serverNow)) clockSkew = r.data.serverNow - Date.now();
      data.active = r.data.active; data.gauge = r.data.gauge; sentHits = _localHits();
      for (const p of data.potions) p.owned = (r.data.owned && r.data.owned[p.item]) || 0;
      pickOpen = false;
      if (deps.notify) deps.notify('🔥', tr('started', { s: Math.round((data.active.endsMs - data.active.startedMs) / 1000) }), 'success');
    } else _err(r);
    _changed();
  }
  function _err(r) {
    const code = r && r.data && r.data.code;
    const msg = !r || !r.status ? tr('e_net') : (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : (r.data && r.data.error) || tr('err'));
    if (deps.notify) deps.notify('🔥', msg, 'warning');
    if (r && r.status === 409) load().catch(() => {});
  }

  // ── Maintien sur le bloc ───────────────────────────────────────────────────────
  function _blockEl() { return document.getElementById('block'); }
  function _setHold(p) {
    const b = _blockEl();
    if (!b) return;
    if (!b.querySelector('.rage-crack')) { const c = el('span', 'rage-crack'); c.setAttribute('aria-hidden', 'true'); b.appendChild(c); }
    b.style.setProperty('--rage-hold', String(p));
    b.classList.toggle('rage-holding', p > 0);
  }
  function wireBlock() {
    if (blockWired) return;
    const b = _blockEl();
    if (!b) return;
    blockWired = true;
    b.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!isActive() || hold) return;
      _startHold(e.pointerId);
    });
    b.addEventListener('pointermove', e => {
      if (!hold || hold.pointerId !== e.pointerId) return;
      const r = b.getBoundingClientRect(), m = 12;
      if (e.clientX < r.left - m || e.clientX > r.right + m || e.clientY < r.top - m || e.clientY > r.bottom + m) _cancelHold(true);
    });
    for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, e => { if (hold && hold.pointerId === e.pointerId) _cancelHold(true); });
    b.addEventListener('contextmenu', e => { if (isActive()) e.preventDefault(); });
    window.addEventListener('blur', () => _cancelHold(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) _cancelHold(true); });
  }
  async function _startHold(pointerId) {
    const blk = deps.block();
    if (!blk || !(Number(blk.hp) > 0) || blk.festiveId || !deps.canPlay()) return;
    const h = { pointerId, seq: blk.seq, depth: blk.depth, t0: Date.now(), endAt: Date.now() + TAP_MS + (data.holdMs || 3000), acked: false, raf: 0, timer: 0 };
    hold = h;
    const tick = () => {
      if (hold !== h) return;
      _setHold(Math.min(1, (Date.now() - h.t0) / Math.max(1, h.endAt - h.t0)));
      h.raf = requestAnimationFrame(tick);
    };
    tick();
    await new Promise(res => setTimeout(res, TAP_MS));
    if (hold !== h) return;
    let r = null;
    try {
      if (deps.prepare) await deps.prepare();   // le serveur vise le bloc de la dernière sauvegarde
      if (hold !== h) return;
      r = await deps.api('POST', '/api/rage/hold', { seq: h.seq, depth: h.depth, controllerId: deps.controllerId && deps.controllerId() });
    } catch (_) { r = null; }
    if (hold !== h) { if (r && r.ok) deps.api('POST', '/api/rage/hold-cancel', {}).catch(() => {}); return; }
    if (!r || !r.ok) { _cancelHold(false); _err(r); return; }
    h.acked = true;
    // Fin au plus tôt 3 s après l'accusé serveur (la durée réelle est mesurée par le serveur)
    h.endAt = Math.max(h.endAt, Date.now() + (data.holdMs || 3000) + 40);
    h.timer = setTimeout(() => _finish(h), Math.max(0, h.endAt - Date.now()));
  }
  let longHoldEndAt = 0;
  /** Souris : le « click » qui suit un long maintien n'est pas un coup de pioche (pas de double événement). */
  function swallowClick() { return !!hold || Date.now() - longHoldEndAt < 400; }
  function _clear() {
    const h = hold;
    hold = null;
    if (h) { cancelAnimationFrame(h.raf); clearTimeout(h.timer); if (Date.now() - h.t0 > 400) longHoldEndAt = Date.now(); }
    _setHold(0);
    return h;
  }
  function _cancelHold(tellServer) {
    const h = _clear();
    if (h && h.acked && tellServer && deps.api) deps.api('POST', '/api/rage/hold-cancel', {}).catch(() => {});
  }
  async function _finish(h) {
    if (hold !== h) return;
    const blk = deps.block();
    if (!blk || blk.seq !== h.seq || blk.depth !== h.depth || !isActive() || document.hidden) { _cancelHold(true); return; }
    hold = null; cancelAnimationFrame(h.raf); longHoldEndAt = Date.now() + 5000;   // jusqu'à la réponse : aucun clic compté
    let r = null;
    try { r = await deps.api('POST', '/api/rage/break', { seq: h.seq, depth: h.depth, requestId: _reqId(), controllerId: deps.controllerId && deps.controllerId() }); }
    catch (_) { r = null; }
    _setHold(0);
    longHoldEndAt = Date.now();
    if (r && r.ok && r.data && r.data.break) {
      const cur = deps.block();
      if (cur && cur.seq === h.seq && cur.depth === h.depth && deps.onBreak) deps.onBreak(r.data.break);
    } else _err(r);
  }
  /** Bloc affiché changé (Auto-Dig, autre action) : maintien annulé. */
  function onBlock(blk) {
    if (hold && (!blk || blk.seq !== hold.seq || blk.depth !== hold.depth)) _cancelHold(true);
  }

  // ── Barre sous le bloc ─────────────────────────────────────────────────────────
  // Reconstruite seulement si sa STRUCTURE change (#195) : pendant une Rage (4 rendus/s), un toucher ou le focus clavier
  // sur la jauge ou les potions ne sont jamais perdus ; entre deux, seuls la largeur et le texte bougent.
  let pickOpen = false, infoOpen = false, sig = '', ui = null;
  const isPopOpen = () => pickOpen || infoOpen;
  function closePop() { if (isPopOpen()) { pickOpen = infoOpen = false; render(); } }
  function _wirePop() {
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closePop(); });
    document.addEventListener('pointerdown', e => { if (isPopOpen() && !(e.target.closest && e.target.closest('#rage-bar'))) closePop(); }, true);
  }
  function render() {
    if (!host) { host = document.getElementById('rage-bar'); if (host) _wirePop(); }
    if (!host) return;
    if (allowed !== true || !data) { if (wasEffect) { wasEffect = null; if (deps.onEffect) deps.onEffect(null); } host.hidden = true; pickOpen = infoOpen = false; return; }
    host.hidden = false;
    const act = isActive();
    if (wasActive && !act) { _cancelHold(true); if (deps.notify) deps.notify('🔥', tr('ended'), 'info'); }
    wasActive = act;
    const fx = effectOn();
    if (wasEffect !== fx) { const was = wasEffect; wasEffect = fx; if (was && !fx && deps.notify) deps.notify(TIMED[was].icon, tr(TIMED[was].ended), 'info'); if (deps.onEffect) deps.onEffect(fx); }
    const pct = gaugePct(), full = !act && pct >= 100;
    const potionsOpen = data.potions.length > 0;   // potions réelles ouvertes à ce compte (jamais en mode TEST, #139)
    if (!potionsOpen) pickOpen = false;
    const test = !potionsOpen && !!data.potionsTest && !act && typeof DigRageTest !== 'undefined';
    const s = JSON.stringify([_lang(), act, full, busy, pickOpen, infoOpen, test, data.potions.map(p => p.owned || 0), act ? [data.active.ranked, data.active.source] : 0, fx, _force() ? _force().owned : -1, _dex() ? _dex().owned : -1]);
    if (s !== sig || !ui) { sig = s; _build({ act, full, potionsOpen, test }); }
    const rem = act ? Math.max(0, (data.active.endsMs - now()) / (data.active.endsMs - data.active.startedMs)) : pct / 100;
    ui.fill.style.width = `${Math.round(rem * 1000) / 10}%`;
    const txt = act ? tr('active', { s: remainingSecs() }) : `${tr('rage')} ${pct} %`;
    if (ui.label.textContent !== txt) ui.label.textContent = txt;
    const aria = `${act ? txt : tr('gauge_aria', { p: pct })} — ${tr('how')}`;
    if (ui.gauge.getAttribute('aria-label') !== aria) ui.gauge.setAttribute('aria-label', aria);
    clearTimeout(tickTimer);
    if (fx && ui.force) {
      const f = TIMED[fx].of().active, blunt = fx === 'force' && !!(deps.blunt && deps.blunt()), line = fx === 'dexterity' ? tr('d_line', { s: _left(f) }) : blunt ? tr('f_blunt', { s: forceSecs() }) : tr('f_line', { d: _num(deps.damage ? deps.damage() : f.damage), x: _num(f.damage), s: forceSecs() });
      if (ui.force.txt.textContent !== line) { ui.force.txt.textContent = line; ui.force.box.setAttribute('aria-label', `${tr(TIMED[fx].name)} : ${line}`); }
      ui.force.box.classList.toggle('is-blunt', blunt);
      ui.force.fill.style.width = `${Math.round(Math.max(0, (f.endsMs - now()) / (f.endsMs - f.startedMs)) * 1000) / 10}%`;
    }
    if (act || fx) tickTimer = setTimeout(render, fx ? Math.min(250, Math.max(20, TIMED[fx].of().active.endsMs - now() + 5)) : 250);   // fin de l'effet : retirée à l'instant exact
  }
  function _build({ act, full, potionsOpen, test }) {
    const f = document.activeElement, focusK = f && host.contains(f) ? f.dataset.rk : null;
    host.textContent = '';
    const row = el('div', 'rage-row');
    const btn = (k, cls, text) => { const b = el('button', cls, text); b.type = 'button'; b.dataset.rk = k; return b; };
    const gauge = btn('gauge', 'rage-gauge-btn');
    gauge.setAttribute('aria-expanded', String(infoOpen)); gauge.title = tr('how');
    const bar = el('span', `rage-gauge${act ? ' is-active' : full ? ' is-full' : ''}`);
    const fill = el('span', 'rage-fill'), label = el('span', 'rage-label'), q = el('span', 'rage-q', '?');
    q.setAttribute('aria-hidden', 'true');
    const em = el('img', `rage-emblem${act ? ' is-active' : ''}`); em.src = ICON.emblem; em.alt = ''; em.width = 22; em.height = 22; em.decoding = 'async';
    const spark = el('span', 'rage-spark'), glow = el('span', 'rage-glow');   // impulsion par % gagné (#207), invisibles au repos
    for (const x of [spark, glow]) x.setAttribute('aria-hidden', 'true');
    fill.appendChild(spark);
    bar.append(fill, glow, em, label, q);
    gauge.appendChild(bar);
    gauge.addEventListener('click', () => { infoOpen = !infoOpen; pickOpen = false; render(); });
    row.append(gauge);
    if (full) {
      const go = btn('go', 'rage-go', tr('activate')); go.disabled = busy;
      go.addEventListener('click', () => activate('gauge'));
      row.appendChild(go);
    }
    const force = _force(), fOwned = force ? force.owned || 0 : 0, dex = _dex(), dOwned = dex ? dex.owned || 0 : 0;
    const owned = data.potions.reduce((n, p) => n + (p.owned || 0), 0) + fOwned + dOwned;
    if (potionsOpen) {
      const pb = btn('potions', `rage-pbtn${owned ? '' : ' is-off'}`);
      pb.setAttribute('aria-expanded', String(pickOpen)); pb.setAttribute('aria-label', `${tr('potions')} (${owned})`); pb.title = tr('potions');
      pb.append(potionIco(owned ? (data.potions.find(p => p.owned) || { item: fOwned ? 'force' : 'dexterity' }).item : 'rage_1'), el('span', 'rage-pn', String(owned)));
      pb.addEventListener('click', () => { pickOpen = !pickOpen; infoOpen = false; render(); const pop = pickOpen && host.querySelector('.rage-pick'); if (pop && pop.scrollIntoView) pop.scrollIntoView({ block: 'nearest' }); });   // petit écran : dernière potion au-dessus du menu
      row.append(pb);
    } else if (test) {
      // #139 : essai gratuit des potions dans une mine à part (rageTest.js), jamais sur ce bloc ; caché pendant une vraie Rage
      const tb = btn('potions', 'rage-pbtn is-test'), tag = DigModeBadge.text('test', _lang()).short;
      tb.setAttribute('aria-haspopup', 'dialog'); tb.setAttribute('aria-label', DigRageTest.tr('title')); tb.title = DigRageTest.tr('title');
      tb.append(potionIco('rage_2'), el('span', 'rage-pn', tag));
      tb.addEventListener('click', () => DigRageTest.open({ api: deps.api, kept: data.keptPotions || 0 }));
      row.append(tb);
    }
    host.appendChild(row);
    if (act) host.appendChild(el('p', 'rage-sub', `${tr('hold')} · ${tr(!data.active.ranked ? 'unranked' : data.active.source === 'potion' ? 'ranked_potion' : 'ranked')}`));
    let fui = null;
    const fx = effectOn();
    if (fx) {   // #242, #275 : effet en cours et temps restant
      const box = el('div', `rage-force${fx === 'dexterity' ? ' is-dex' : ''}${poured ? ' is-new' : ''}`), fl = el('span', 'rage-force-fill'), txt = el('span', 'rage-force-txt'), ic = potionIco(fx);
      poured = false; box.setAttribute('role', 'img'); box.setAttribute('aria-label', tr(TIMED[fx].name));
      box.append(fl, ic, txt); host.appendChild(box); fui = { box, fill: fl, txt };
    }
    // Panneau par-dessus la suite de l'écran : rien ne se décale à l'ouverture
    if (infoOpen) {
      const box = el('div', 'rage-pop');
      box.appendChild(el('p', 'rage-help', tr('info', { s: data.naturalSecs })));
      host.appendChild(box);
    }
    if (pickOpen) {
      const box = el('div', 'rage-pop rage-pick');
      if (!owned) box.appendChild(el('p', 'rage-sub', tr('none')));
      for (const p of data.potions) {
        if (!p.owned) continue;
        const li = el('div', 'rage-prow');
        li.append(potionIco(p.item), el('span', 'rage-pname', `${_pName(p)} ×${p.owned}`));
        const b = btn(`drink-${p.item}`, 'rage-drink', tr('drink', { s: p.secs })); b.disabled = busy || act || !!fx;
        b.addEventListener('click', () => activate('potion', p.item));
        li.appendChild(b);
        box.appendChild(li);
      }
      if (force && fOwned) {
        const li = el('div', 'rage-prow'), b = btn('drink-force', 'rage-drink is-force', tr('f_drink', { x: _num(force.damage), s: force.secs }));
        li.append(potionIco('force'), el('span', 'rage-pname', `${tr('f_name')} ×${fOwned}`), b); b.disabled = busy || act || !!fx;
        b.addEventListener('click', () => drinkTimed('force'));
        box.appendChild(li);
      }
      if (dex && dOwned) {   // #275
        const li = el('div', 'rage-prow'), b = btn('drink-dexterity', 'rage-drink is-dex', tr('drink', { s: dex.secs }));
        li.append(potionIco('dexterity'), el('span', 'rage-pname', `${tr('d_name')} ×${dOwned}`), b); b.disabled = busy || act || !!fx;
        b.addEventListener('click', () => drinkTimed('dexterity'));
        box.appendChild(li);
      }
      // Règles repliées (#275) : avec cinq potions, seules les actions restent visibles
      const more = el('details', 'rage-more'); more.appendChild(el('summary', null, `ⓘ ${tr('how')}`));
      if (fOwned) more.appendChild(el('p', 'rage-help', tr('info_force', { x: _num(force.damage), s: force.secs })));
      if (dOwned) more.appendChild(el('p', 'rage-help', tr('info_dexterity', { s: dex.secs })));
      if (owned > fOwned + dOwned || !owned) more.appendChild(el('p', 'rage-help', tr('info_potions')));
      box.appendChild(more);
      host.appendChild(box);
    }
    ui = { gauge, fill, label, spark, glow, force: fui };
    if (focusK) host.querySelector(`[data-rk="${focusK}"]`)?.focus({ preventScroll: true });
  }

  return { tr, setDeps, forceBonus, forceSecs, dexOn, swallowClick, load, reset, isActive, isStarting, isKnown, noteHit, snapshot, onSaveState, wireBlock, onBlock, render, isPopOpen, closePop, remainingSecs, gaugePct, access: () => allowed === true };
})();
if (typeof module !== 'undefined') module.exports = DigRage;
