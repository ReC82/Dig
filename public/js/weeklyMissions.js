/**
 * weeklyMissions.js — Quotidien → Semaine : missions de la semaine (#217).
 * Dépend de : I18n, UiIcons, DailyMissions (textes et nombres), hooks de main.js (init).
 *
 * - Tout vient du serveur (GET /api/me/missions/week) : missions, progression, récompenses, fin de semaine. Rien n'est estimé ici.
 * - Réclamation : la partie est d'abord sauvegardée, puis UNE requête ; le serveur vérifie, crédite et refuse tout double gain.
 * - Même carte que les missions du jour (hook `card`). Invité : une phrase et le bouton d'inscription.
 */
const DigWeekly = (() => {
  const TXT = {
    fr: { rune: 'Rune : {m}', goalsDone: 'Accomplis ({n})', day: 'Jour', week: 'Semaine', goals: 'Objectifs', left: 'Encore {t}', next: 'Nouvelles dans {t}', d: 'j', all: 'Toutes réclamées', got: 'Reçu',
      last: 'Semaine dernière', history: 'Semaines passées', of: 'Semaine du {d}', loading: 'Chargement…', offline: 'Connexion impossible pour le moment.', retry: 'Réessayer',
      none: 'Les prochaines missions arrivent bientôt.', guest: 'Avec un compte, tu reçois aussi des missions pour toute la semaine.', join: 'Créer un compte', coins: 'Pièces', gems: 'Gemme', fragments: 'Fragment', won: 'Récompense reçue : {r}', failed: 'Réclamation impossible, réessaie.', login: 'Connexion', hist: 'Historique' },
    en: { rune: 'Rune: {m}', goalsDone: 'Achieved ({n})', day: 'Day', week: 'Week', goals: 'Goals', left: '{t} left', next: 'New ones in {t}', d: 'd', all: 'All claimed', got: 'Received',
      last: 'Last week', history: 'Past weeks', of: 'Week of {d}', loading: 'Loading…', offline: 'Can’t connect right now.', retry: 'Try again',
      none: 'The next missions are coming soon.', guest: 'With an account, you also get missions for the whole week.', join: 'Create an account', coins: 'Coins', gems: 'Gem', fragments: 'Fragment', won: 'Reward received: {r}', failed: 'Could not claim, try again.', login: 'Login', hist: 'History' },
    nl: { rune: 'Rune: {m}', goalsDone: 'Voltooid ({n})', day: 'Dag', week: 'Week', goals: 'Doelen', left: 'Nog {t}', next: 'Nieuwe over {t}', d: 'd', all: 'Alles opgehaald', got: 'Ontvangen',
      last: 'Vorige week', history: 'Vorige weken', of: 'Week van {d}', loading: 'Laden…', offline: 'Geen verbinding op dit moment.', retry: 'Opnieuw',
      none: 'De volgende missies komen binnenkort.', guest: 'Met een account krijg je ook missies voor de hele week.', join: 'Account aanmaken', coins: 'Munten', gems: 'Edelsteen', fragments: 'Fragment', won: 'Beloning ontvangen: {r}', failed: 'Ophalen mislukt, probeer opnieuw.', login: 'Aanmelding', hist: 'Geschiedenis' },
    es: { rune: 'Runa: {m}', goalsDone: 'Cumplidas ({n})', day: 'Día', week: 'Semana', goals: 'Metas', left: 'Quedan {t}', next: 'Nuevas en {t}', d: 'd', all: 'Todo reclamado', got: 'Recibido',
      last: 'Semana pasada', history: 'Semanas anteriores', of: 'Semana del {d}', loading: 'Cargando…', offline: 'Sin conexión por ahora.', retry: 'Reintentar',
      none: 'Las próximas misiones llegan pronto.', guest: 'Con una cuenta, también recibes misiones para toda la semana.', join: 'Crear una cuenta', coins: 'Monedas', gems: 'Gema', fragments: 'Fragmento', won: 'Recompensa recibida: {r}', failed: 'No se pudo reclamar, inténtalo de nuevo.', login: 'Conexión', hist: 'Historial' },
    it: { rune: 'Runa: {m}', goalsDone: 'Raggiunti ({n})', day: 'Giorno', week: 'Settimana', goals: 'Obiettivi', left: 'Ancora {t}', next: 'Nuove tra {t}', d: 'g', all: 'Tutte riscosse', got: 'Ricevuto',
      last: 'Settimana scorsa', history: 'Settimane passate', of: 'Settimana del {d}', loading: 'Caricamento…', offline: 'Connessione non riuscita.', retry: 'Riprova',
      none: 'Le prossime missioni arrivano presto.', guest: 'Con un account ricevi anche missioni per tutta la settimana.', join: 'Crea un account', coins: 'Monete', gems: 'Gemma', fragments: 'Frammento', won: 'Ricompensa ricevuta: {r}', failed: 'Riscossione non riuscita, riprova.', login: 'Accesso', hist: 'Cronologia' },
  };
  const COMMON = { coins: ['pieces', '💰'], gems: ['gemmes', '💎'], fragments: ['fragments', '🔮'] };
  const STALE_MS = 30_000;
  // api, account(), card(m) → élément, sync() → bool, credit(data), changed(), toast(icône, texte), register(), duration(ms)
  let _h = null, _view = null, _at = 0, _seq = 0, _failed = false, _busy = false;
  const _open = new Set();   // blocs dépliés, gardés pendant la visite

  const _lang = () => (typeof I18n !== 'undefined' ? I18n.getCurrent() : 'fr');
  const _esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  function tx(k, vars = {}) {
    let s = (TXT[_lang()] || TXT.fr)[k] ?? TXT.fr[k];
    for (const [n, v] of Object.entries(vars)) s = s.replace(`{${n}}`, v);
    return s;
  }
  const _fmt = n => DailyMissions.fmt(n);

  // ── Récompenses ─────────────────────────────────────────────────────────────

  const _block = id => { try { return id ? Blocks.byId(id) : null; } catch (_) { return null; } };
  /** Blocs d'origine : nom et image du jeu (le serveur n'a pas de nom pour eux), comme dans l'inventaire. */
  function _name(r) {
    if (COMMON[r.kind]) return tx(r.kind);
    const b = r.kind === 'bomb' ? null : _block(r.item), n = b ? Blocks.displayName(b) : r.names?.[_lang()] || r.names?.fr || r.item;
    return r.kind === 'rune' ? tx('rune', { m: n }) : n;
  }
  /** « ×3 » + image, nom dessous : quoi et combien, sans ouvrir de fiche. */
  function rewardHtml(list) {
    return list.map(r => {
      const [id, emoji] = COMMON[r.kind] ?? [null, r.icon ?? '🎁'];
      const pic = r.kind !== 'bomb' && _block(r.item) ? `<span class="wk-pic${r.kind === 'rune' ? ' wk-pic-rune' : ''}" data-block="${_esc(r.item)}" aria-hidden="true"></span>` : r.image ? `<img class="ui-ico" src="${_esc(r.image)}" alt="" aria-hidden="true" draggable="false">` : id ? UiIcons.html(id, emoji) : _esc(emoji);
      return `<span class="wk-gain"><span class="wk-gain-q">${pic}×${_fmt(r.qty)}</span><small>${_esc(_name(r))}</small></span>`;
    }).join('');
  }
  /** Images de blocs posées après insertion (bibliothèque d'icônes du jeu). */
  function _pics(root) {
    for (const s of root.querySelectorAll('.wk-pic')) {
      const b = _block(s.dataset.block);
      if (typeof IconLibrary !== 'undefined') IconLibrary.render(s, b); else s.textContent = b.icon;
    }
  }
  const rewardText = list => list.map(r => `${_name(r)} ×${_fmt(r.qty)}`).join(', ');

  // ── Données ─────────────────────────────────────────────────────────────────

  /** Vue du serveur, au plus toutes les 30 s sauf `force` ou fin de semaine passée ; `push` : envoie d'abord la partie, pour une progression à jour. */
  async function load(force = false, push = false) {
    if (!_h) return;
    if (!_h.account()) { _view = null; _at = 0; return; }
    if (!force && Date.now() - _at < STALE_MS && !(_view?.endsAt && _view.endsAt <= Date.now())) return;
    const seq = ++_seq;
    _at = Date.now();
    let r = null;
    if (push) { try { await _h.sync(); } catch (_) { /* hors ligne */ } }
    try { r = await _h.api('GET', '/api/me/missions/week'); } catch (_) { /* hors ligne */ }
    if (seq !== _seq) return;
    _failed = !r?.ok;
    if (r?.ok) _view = r.data;
    _h.changed();
  }
  /** Connexion, déconnexion : jamais la semaine du compte précédent. */
  function onAccount() { _seq++; _view = null; _at = 0; _failed = false; _open.clear(); return load(true); }

  const _ready = list => (list ?? []).some(m => !m.claimed && m.progress >= m.target);
  const claimable = () => !!_view?.live && (_ready(_view.missions) || _ready(_view.previous?.missions));
  /** Onglet affiché : invité (découverte), chargement, ou missions ouvertes à ce compte. */
  const visible = () => !_h?.account() || !_view || _view.live;
  const count = () => (_view?.live && _view.completion ? `${_view.completion.claimed}/${_view.completion.total}` : '');

  async function _claim(seasonId, m, btn) {
    if (_busy) return;
    _busy = true;
    if (btn) btn.disabled = true;
    try {
      if (!(await _h.sync())) return;   // partie reprise ailleurs : rien n'est réclamé
      const { ok, status, data } = await _h.api('POST', '/api/me/missions/week/claim', { slot: m.slot, seasonId });
      if (ok) {
        _h.credit(data);
        if (!data.replayed) _h.toast('🎯', tx('won', { r: rewardText([...data.reward, ...data.bonus].map(r => _described(r, m))) }));
      } else if (!(status === 409 && data?.notController)) _h.toast('❌', data?.error ?? tx('failed'));
    } catch (_) { _h.toast('❌', tx('failed')); }
    finally { _busy = false; await load(true); }
  }
  /** Nom affichable d'une récompense payée : la mission et la récompense finale les portent déjà. */
  function _described(r, m) {
    const known = [...m.reward, ...(_view?.completion?.reward ?? []), ...(_view?.previous?.completion?.reward ?? [])].find(x => x.kind === r.kind && x.item === r.item);
    return known ? { ...known, qty: r.qty } : r;
  }

  // ── Rendu ───────────────────────────────────────────────────────────────────

  function _left(ms) {
    if (ms < 86_400_000) return _h.duration(ms);
    const h = Math.floor(ms / 3_600_000);
    return `${Math.floor(h / 24)}\u202f${tx('d')}\u202f${h % 24}\u202fh`;
  }
  const _el = (tag, cls, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
  function _fold(key, summary, cls = 'mission-history') {
    const d = _el('details', cls, `<summary>${_esc(summary)}</summary>`);
    d.open = _open.has(key);
    d.addEventListener('toggle', () => { if (d.open) _open.add(key); else _open.delete(key); });
    return d;
  }
  const _icon = m => (m.image ? `<img class="ui-ico" src="${_esc(m.image)}" alt="" aria-hidden="true" draggable="false">`
    : m.type === 'active_days' ? UiIcons.html('quotidien', m.icon) : UiIcons.html(`mission_${m.id}`, m.icon));
  const _card = (seasonId, m) => _h.card({ icon: _icon(m), name: DailyMissions._text(m.names, m.target), desc: DailyMissions._text(m.descs, m.target), progress: m.progress, target: m.target,
    rewardHtml: rewardHtml(m.reward), rewardLabel: rewardText(m.reward), onClaim: btn => _claim(seasonId, m, btn) });

  function render(host) {
    if (!host || !_h) return;
    host.textContent = '';
    _fill(host);
    _pics(host);
  }
  function _fill(host) {
    if (!_h.account()) {
      const box = _el('div', 'wk-note', `<p>${_esc(tx('guest'))}</p><button type="button" class="wk-btn">${_esc(tx('join'))}</button>`);
      box.querySelector('button').addEventListener('click', _h.register);
      host.appendChild(box);
      return;
    }
    if (!_view) {
      const box = _el('div', 'wk-note', `<p>${_esc(tx(_failed ? 'offline' : 'loading'))}</p>${_failed ? `<button type="button" class="wk-btn">${_esc(tx('retry'))}</button>` : ''}`);
      box.querySelector('button')?.addEventListener('click', () => { _failed = false; render(host); load(true); });
      host.appendChild(box);
      return;
    }
    if (!_view.live) return;   // fermé à ce compte ou partie pas encore sauvegardée : onglet absent
    const { previous, completion: c, missions, seasonId, endsAt } = _view;
    if (previous) {
      host.appendChild(_el('div', 'wk-sub', _esc(tx('last'))));
      previous.missions.forEach(m => host.appendChild(_card(previous.seasonId, m)));
    }
    if (!missions.length) { host.appendChild(_el('div', 'wk-note', `<p>${_esc(tx('none'))}</p>`)); return; }
    if (previous) host.appendChild(_el('div', 'wk-sub', _esc(tx('week'))));
    // En-tête : x/N, barre, temps restant, puis la récompense de fin de semaine
    host.appendChild(_el('div', 'missions-head', `<span class="missions-head-count">${c.claimed}\u202f/\u202f${c.total}</span>`
      + `<span class="missions-head-bar" aria-hidden="true"><span style="width:${Math.round(c.claimed / c.total * 100)}%"></span></span>`
      + `<span class="missions-head-next">${_esc(tx(c.claimed === c.total ? 'next' : 'left', { t: _left(endsAt - Date.now()) }))}</span>`));
    if (c.reward.length) {
      host.appendChild(_el('div', `wk-final${c.earned ? ' wk-final-done' : ''}`, `<span class="wk-final-t">🎁 ${_esc(tx('all'))}</span>${c.earned ? `<span class="wk-final-ok">✓ ${_esc(tx('got'))}</span>` : ''}${rewardHtml(c.reward)}`));
    }
    missions.filter(m => !m.claimed).sort((a, b) => (b.progress >= b.target) - (a.progress >= a.target)).forEach(m => host.appendChild(_card(seasonId, m)));
    const done = missions.filter(m => m.claimed);
    if (done.length) {
      const box = _fold('done', t('ui.missions_history', { n: done.length }));
      box.appendChild(_el('ul', 'mission-lines', done.map(m => `<li class="mission-line"><span class="mission-line-check" aria-hidden="true">✓</span><span class="mission-icon">${_icon(m)}</span>`
        + `<span class="mission-line-text">${_esc(DailyMissions._text(m.descs, m.target))}</span><span class="mission-line-reward">${rewardHtml(m.reward)}</span></li>`).join('')));
      host.appendChild(box);
    }
    if (_view.history?.length) {
      const box = _fold('past', tx('history'), 'mission-history wk-past');
      const day = ms => new Date(ms).toLocaleDateString(typeof I18n.intl === 'function' ? I18n.intl() : _lang(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
      box.appendChild(_el('ul', 'mission-lines', _view.history.map(w => `<li class="mission-line"><span class="mission-line-text">${_esc(tx('of', { d: day(w.startMs) }))}</span><span class="mission-line-reward">${w.claimed}\u202f/\u202f${w.total}</span></li>`).join('')));
      host.appendChild(box);
    }
  }

  return { init: h => { _h = h; }, onAccount, load, render, visible, claimable, count, tx, rewardText, TXT };
})();
if (typeof window !== 'undefined') window.DigWeekly = DigWeekly;
if (typeof module !== 'undefined') module.exports = DigWeekly;
