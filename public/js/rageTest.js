/**
 * rageTest.js — essai gratuit des potions de Rage (#166, mode TEST de #139). Fenêtre plein écran ouverte depuis le bouton 🧪 de la jauge :
 * une mine d'essai à part (blocs, pioche, potions et minuterie de test, tenus par le serveur : /api/rage/test). Rien ici ne lit ni ne
 * modifie GameState, Blocks.current ou la sauvegarde : le vrai bloc n'est jamais touché. Même geste et même animation que la vraie Rage.
 */
const DigRageTest = (() => {
  'use strict';
  const TXT = {
    fr: { title: 'Essai des potions de Rage', close: 'Fermer', mine: 'Mine d\'essai', loading: 'Chargement…', net: 'Pas de réseau : réessaie.', err: 'Action impossible pour le moment.',
      idle: 'Choisis une potion', active: 'RAGE {s} s', hold: 'Maintiens 3 s sur le bloc', secs: '{s} s', drink: 'Boire', refill: 'Reprendre des potions', block: 'Bloc d\'essai : {b}',
      count: 'Blocs d\'essai détruits : {n}', ended: 'Rage terminée : {n} bloc(s) détruit(s).', chest: 'Coffre brisé ! Dans l\'essai, il est vide.',
      kept: 'Tes vraies potions ({n}) sont gardées. Elles ne servent pas ici.', help: 'Comment ça marche ?',
      h1: 'Une potion lance la Rage, sans attendre que ta jauge soit pleine. Tant qu\'elle dure, maintiens 3 s sur un bloc ou un coffre pour le détruire. Un toucher court reste un coup normal.',
      h2: 'Les vraies potions ne sont pas encore disponibles. Ici, les blocs, les potions et la pioche sont prêtés : ta partie ne change pas.',
      e_expired: 'La Rage est terminée : bloc non détruit.', e_already_active: 'Une Rage est déjà active.', e_hold_short: 'Maintien trop court.', e_rate: 'Doucement : réessaie dans un instant.', e_preview_off: 'L\'essai est fermé pour le moment.' },
    en: { title: 'Try the Rage potions', close: 'Close', mine: 'Trial mine', loading: 'Loading…', net: 'No network: try again.', err: 'Not possible right now.',
      idle: 'Pick a potion', active: 'RAGE {s} s', hold: 'Hold the block for 3 s', secs: '{s} s', drink: 'Drink', refill: 'Get more potions', block: 'Trial block: {b}',
      count: 'Trial blocks destroyed: {n}', ended: 'Rage is over: {n} block(s) destroyed.', chest: 'Chest smashed! In the trial, it\'s empty.',
      kept: 'Your real potions ({n}) are safe. They aren\'t used here.', help: 'How does it work?',
      h1: 'A potion starts Rage without waiting for your gauge to fill. While it lasts, hold a block or chest for 3 s to destroy it. A short tap is still a normal hit.',
      h2: 'Real potions aren\'t available yet. Here the blocks, potions and pickaxe are on loan: your game doesn\'t change.',
      e_expired: 'Rage is over: block not destroyed.', e_already_active: 'A Rage is already active.', e_hold_short: 'Hold was too short.', e_rate: 'Easy: try again in a moment.', e_preview_off: 'The trial is closed for now.' },
    nl: { title: 'Probeer de Woededranken', close: 'Sluiten', mine: 'Proefmijn', loading: 'Laden…', net: 'Geen netwerk: probeer opnieuw.', err: 'Nu niet mogelijk.',
      idle: 'Kies een drankje', active: 'WOEDE {s} s', hold: 'Houd het blok 3 s ingedrukt', secs: '{s} s', drink: 'Drinken', refill: 'Nieuwe drankjes', block: 'Proefblok: {b}',
      count: 'Proefblokken vernietigd: {n}', ended: 'Woede voorbij: {n} blok(ken) vernietigd.', chest: 'Kist kapot! In de proef is hij leeg.',
      kept: 'Je echte drankjes ({n}) blijven bewaard. Ze worden hier niet gebruikt.', help: 'Hoe werkt het?',
      h1: 'Een drankje start de Woede zonder te wachten op een volle meter. Zolang ze duurt, houd je een blok of kist 3 s ingedrukt om die te vernietigen. Een korte tik blijft een gewone slag.',
      h2: 'Echte drankjes zijn nog niet beschikbaar. Hier zijn de blokken, drankjes en het houweel geleend: je spel verandert niet.',
      e_expired: 'De Woede is voorbij: blok niet vernietigd.', e_already_active: 'Er is al een Woede actief.', e_hold_short: 'Te kort ingedrukt.', e_rate: 'Rustig: probeer zo opnieuw.', e_preview_off: 'De proef is nu gesloten.' },
    es: { title: 'Prueba las pociones de Furia', close: 'Cerrar', mine: 'Mina de prueba', loading: 'Cargando…', net: 'Sin red: inténtalo de nuevo.', err: 'No es posible ahora.',
      idle: 'Elige una poción', active: 'FURIA {s} s', hold: 'Mantén el bloque 3 s', secs: '{s} s', drink: 'Beber', refill: 'Más pociones', block: 'Bloque de prueba: {b}',
      count: 'Bloques de prueba destruidos: {n}', ended: 'Furia terminada: {n} bloque(s) destruido(s).', chest: '¡Cofre roto! En la prueba está vacío.',
      kept: 'Tus pociones reales ({n}) están guardadas. Aquí no se usan.', help: '¿Cómo funciona?',
      h1: 'Una poción activa la Furia sin esperar a que se llene la barra. Mientras dure, mantén un bloque o un cofre 3 s para destruirlo. Un toque corto sigue siendo un golpe normal.',
      h2: 'Las pociones reales aún no están disponibles. Aquí los bloques, las pociones y el pico son prestados: tu partida no cambia.',
      e_expired: 'La Furia ha terminado: bloque no destruido.', e_already_active: 'Ya hay una Furia activa.', e_hold_short: 'Mantenido demasiado poco.', e_rate: 'Con calma: inténtalo en un momento.', e_preview_off: 'La prueba está cerrada por ahora.' },
  };
  const TAP_MS = 180;   // comme la vraie Rage : un toucher court n'envoie aucun maintien
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const tr = (k, v = {}) => ((TXT[lang()] || TXT.en)[k] ?? TXT.fr[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const img = (item, size) => { const i = el('img'); i.src = `/assets/rage/${item}-128.webp`; i.alt = ''; i.width = size; i.height = size; i.decoding = 'async'; return i; };
  const reqId = () => { try { return crypto.randomUUID().replace(/-/g, ''); } catch (_) { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; } };

  let root = null, ui = null, opener = null, api = null, kept = 0;
  let data = null, hp = 0, hits = 0, skew = 0, busy = false, dying = false, hold = null, timer = 0, wasActive = false;
  const now = () => Date.now() + skew;
  const active = () => !!(data && data.active && data.active.endsMs > now());

  async function open(opts) {
    if (root) return;
    api = opts.api; kept = opts.kept || 0; opener = document.activeElement;
    data = null; busy = false; dying = false; hold = null; wasActive = false;
    root = el('div', 'rt-modal'); root.id = 'rage-test-modal';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'rt-title');
    root.addEventListener('keydown', _keys);
    _build(); document.body.appendChild(root);
    ui.close.focus();
    window.addEventListener('blur', _cancel); document.addEventListener('visibilitychange', _hidden);
    const r = await _call('GET', '');
    if (r) { _take(r); _spawnAnim(); }
  }
  function close() {
    if (!root) return;
    _cancel(); clearTimeout(timer);
    window.removeEventListener('blur', _cancel); document.removeEventListener('visibilitychange', _hidden);
    root.remove(); root = null; ui = null; data = null;
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
    if (opener && document.contains(opener)) opener.focus(); else document.querySelector('#rage-bar .rage-pbtn')?.focus();
  }
  const _hidden = () => { if (document.hidden) _cancel(); };
  function _keys(e) {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button:not(:disabled), summary, [tabindex="0"]')].filter(x => x.getClientRects().length), a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }

  /** Appel serveur ; null après affichage de l'erreur. */
  async function _call(method, path, body, silent) {
    const mine = root;
    let r = null;
    try { r = await api(method, `/api/rage/test${path}`, body); } catch (_) { r = null; }
    if (!root || root !== mine) return null;
    if (r && r.ok && r.data) return r.data;
    if (!silent) {
      const code = r && r.data && r.data.code;
      _msg(!r || !r.status ? tr('net') : r.status === 429 ? tr('e_rate') : TXT.fr[`e_${code}`] ? tr(`e_${code}`) : tr('err'));
    }
    return null;
  }
  function _take(d) {
    const newBlock = !data || data.block.seq !== d.block.seq;
    data = d; skew = d.serverNow - Date.now();
    if (newBlock) { hp = d.block.hp; hits = 0; }
    _paint();
  }
  const _msg = (t) => { if (ui) ui.msg.textContent = t || ''; };

  // ── Écran ──────────────────────────────────────────────────────────────────────
  function _build() {
    ui = {};
    const box = el('div', 'rt-box'), head = el('div', 'rt-head'), h = el('h2', null, tr('title')); h.id = 'rt-title';
    ui.close = btn('rt-close', '✕', close); ui.close.setAttribute('aria-label', tr('close'));
    head.append(h, ui.close);
    const badge = typeof DigModeBadge !== 'undefined' ? DigModeBadge.node('test', lang()) : null;
    const mine = el('div', 'rt-mine');
    ui.name = el('div', 'rt-name', tr('loading'));
    ui.block = el('div', 'rt-block'); ui.block.setAttribute('role', 'button'); ui.block.tabIndex = 0;
    ui.icon = el('span', 'rt-icon'); const crack = el('span', 'rage-crack'); crack.setAttribute('aria-hidden', 'true');
    ui.block.append(ui.icon, crack);
    const bar = el('div', 'rt-hp'); ui.hp = el('div'); bar.appendChild(ui.hp);
    ui.hpText = el('div', 'rt-hptext');
    const rage = el('div', 'rage-row rt-rage'), em = img('rage_emblem', 22); em.className = 'rage-emblem'; ui.emblem = em;
    ui.gauge = el('div', 'rage-gauge'); ui.fill = el('span', 'rage-fill'); ui.gauge.appendChild(ui.fill);
    ui.label = el('span', 'rage-label', tr('idle'));
    rage.append(em, ui.gauge, ui.label);
    ui.msg = el('p', 'rt-msg'); ui.msg.setAttribute('role', 'status');
    mine.append(el('span', 'rt-tag', tr('mine')), ui.name, ui.block, bar, ui.hpText, rage, ui.msg);
    ui.potions = el('div', 'rt-potions');
    ui.count = el('span', 'rt-count');
    ui.refill = btn('rt-refill', tr('refill'), () => _act('/refill', {}));
    const foot = el('div', 'rt-foot'); foot.append(ui.count, ui.refill);
    const help = el('details', 'rt-help'); help.append(el('summary', null, `ⓘ ${tr('help')}`), el('p', null, tr('h1')), el('p', null, tr('h2')));
    if (kept) help.append(el('p', 'rt-kept', tr('kept', { n: kept })));
    box.append(head, ...(badge ? [badge] : []), mine, ui.potions, foot, help);
    root.appendChild(box);
    _wire();
  }
  function _paint() {
    if (!root || !data) return;
    const type = Blocks.byId(data.block.id) || Blocks.TYPES[0], b = ui.block;
    if (ui.shown !== data.block.seq) {
      ui.shown = data.block.seq;
      IconLibrary.render(ui.icon, type); b.style.background = type.color;
      const name = Blocks.displayName(type);
      ui.name.textContent = name; b.setAttribute('aria-label', tr('block', { b: name }));
      b.className = `rt-block rt-${type.rarityKey}`;
    }
    const ratio = Math.max(0, hp / data.block.hp);
    ui.hp.style.width = `${(ratio * 100).toFixed(1)}%`;
    ui.hpText.textContent = t('ui.hp_text', { hp: NumFmt.hp(Math.max(0, hp)), maxHp: NumFmt.hp(data.block.hp) });
    b.classList.toggle('is-worn', ratio < 0.55);
    ui.count.textContent = tr('count', { n: data.broken });
    // Cartes de potions reconstruites seulement si leur état change (le focus clavier reste en place)
    const key = JSON.stringify([data.potions, active(), busy]);
    if (ui.pkey !== key) {
      ui.pkey = key;
      const focus = [...ui.potions.querySelectorAll('button')].indexOf(document.activeElement);
      ui.potions.textContent = '';
      for (const p of data.potions) {
        const c = el('div', `rt-potion${p.owned ? '' : ' is-used'}`), name = p.names[lang()] || p.names.fr;
        const d = btn('rt-drink', tr('drink'), () => _act('/drink', { item: p.item, requestId: reqId() }));
        d.disabled = busy || active() || !p.owned; d.setAttribute('aria-label', `${tr('drink')} : ${name}, ${tr('secs', { s: p.secs })}`);
        c.append(img(p.item, 44), el('span', 'rt-pname', name), el('span', 'rt-psecs', `${tr('secs', { s: p.secs })} · ×${p.owned}`), d);
        ui.potions.appendChild(c);
      }
      if (focus >= 0) { const f = ui.potions.querySelectorAll('button')[focus]; (f && !f.disabled ? f : b).focus(); }
    }
    ui.refill.disabled = busy || active() || data.potions.every(p => p.owned > 0);
    _clock();
  }
  function _clock() {
    clearTimeout(timer);
    if (!root || !data) return;
    const a = active();
    if (wasActive && !a) { wasActive = false; _cancel(); _msg(tr('ended', { n: data.session ? data.session.broken : 0 })); _paint(); return; }
    wasActive = a;
    ui.gauge.classList.toggle('is-active', a); ui.emblem.classList.toggle('is-active', a);
    ui.fill.style.width = a ? `${(100 * (data.active.endsMs - now()) / (data.active.endsMs - data.active.startedMs)).toFixed(1)}%` : '0%';
    ui.label.textContent = a ? tr('active', { s: Math.ceil((data.active.endsMs - now()) / 1000) }) : tr('idle');
    if (a) timer = setTimeout(_clock, 250);
  }
  async function _act(path, body) {
    if (busy || dying) return;
    busy = true; _cancel(); _msg(''); _paint();
    const d = await _call('POST', path, body);
    busy = false;
    if (!root) return;
    if (d) { _take(d); if (d.active) _msg(tr('hold')); } else _paint();
  }

  // ── Coups et maintien ──────────────────────────────────────────────────────────
  const _anim = (cls, ms) => { const b = ui.block; b.classList.remove(cls); void b.offsetWidth; b.classList.add(cls); setTimeout(() => b.classList.remove(cls), ms); };
  const _spawnAnim = () => _anim('rt-spawn', 400);
  function _wire() {
    const b = ui.block;
    b.addEventListener('pointerdown', e => {
      if ((e.pointerType === 'mouse' && e.button !== 0) || hold) return;
      _hit();
      if (active() && !dying) _start(e.pointerId);
    });
    b.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
    b.addEventListener('pointermove', e => {
      if (!hold || hold.pointerId !== e.pointerId) return;
      const r = b.getBoundingClientRect(), m = 12;
      if (e.clientX < r.left - m || e.clientX > r.right + m || e.clientY < r.top - m || e.clientY > r.bottom + m) _cancel();
    });
    for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, e => { if (hold && hold.pointerId === e.pointerId) _cancel(); });
    b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) _hit(); } });
  }
  /** Coup de la pioche d'essai : résistance du bloc d'essai seulement. */
  function _hit() {
    if (!data || dying || busy) return;
    hits += 1; hp -= data.hitDamage;
    _anim('rt-hit', 220); _paint();
    try { DigAudio.hit(Blocks.byId(data.block.id), { destroyed: hp <= 0 }); } catch (_) { /* son facultatif */ }
    if (hp <= 0) _destroy('/mine', { seq: data.block.seq, hits }, 'rt-break');
  }
  function _setHold(p) { if (ui) { ui.block.style.setProperty('--rage-hold', String(p)); ui.block.classList.toggle('rage-holding', p > 0); } }
  function _cancel() {
    const h = hold;
    hold = null;
    if (!h) return;
    cancelAnimationFrame(h.raf); clearTimeout(h.timer); _setHold(0);
    if (h.sent && root) _call('POST', '/hold-cancel', {}, true);
  }
  async function _start(pointerId) {
    const h = { pointerId, seq: data.block.seq, t0: Date.now(), endAt: Date.now() + TAP_MS + data.holdMs, sent: false, raf: 0, timer: 0 };
    hold = h;
    const tick = () => { if (hold !== h) return; _setHold(Math.min(1, (Date.now() - h.t0) / Math.max(1, h.endAt - h.t0))); h.raf = requestAnimationFrame(tick); };
    tick();
    await new Promise(res => setTimeout(res, TAP_MS));
    if (hold !== h) return;
    h.sent = true;
    const d = await _call('POST', '/hold', { seq: h.seq });
    if (hold !== h) return;
    if (!d) { _cancel(); return; }
    h.endAt = Math.max(h.endAt, Date.now() + data.holdMs + 40);
    h.timer = setTimeout(() => {
      if (hold !== h) return;
      hold = null; cancelAnimationFrame(h.raf);
      _destroy('/break', { seq: h.seq, requestId: reqId() }, 'rage-burst');
    }, h.endAt - Date.now());
  }
  /** Bloc d'essai détruit : le serveur confirme, puis l'éclat et le bloc suivant. */
  async function _destroy(path, body, cls) {
    dying = true;
    if (path === '/mine') _cancel();
    const d = await _call('POST', path, body);
    if (!root) return;
    _setHold(0);
    if (!d) {   // refusé ou réseau coupé : état relu, le bloc d'essai revient entier
      dying = false; hp = data.block.hp; hits = 0; _paint();
      const v = await _call('GET', '', undefined, true); if (v) _take(v);
      return;
    }
    _anim(cls, 500);
    await new Promise(res => setTimeout(res, 380));
    if (!root) return;
    dying = false; _msg(d.broke && d.broke.chest ? tr('chest') : d.active ? tr('hold') : '');
    _take(d); _spawnAnim();
  }

  return { open, close, isOpen: () => !!root, tr, LANGS: Object.keys(TXT), KEYS: Object.keys(TXT.fr), TXT };
})();
if (typeof module !== 'undefined') module.exports = DigRageTest;
