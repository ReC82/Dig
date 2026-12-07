/**
 * news.js — Centre d'actualités (#50) : cloche à gauche du logo, panneau « À venir » /
 * « Dernières actualités ».
 *
 * - Annonces publiques servies par GET /api/news (mêmes pour tous) ; distinct de l'historique
 *   personnel des notifications (#26, Paramètres).
 * - Pastille = annonces publiées depuis la dernière ouverture du panneau : par compte (serveur)
 *   pour un joueur connecté, dans le navigateur pour un invité.
 * - Le panneau s'ouvre par-dessus le jeu sans l'interrompre (le minage automatique continue) ;
 *   fermeture : ✕, Échap ou clic à côté.
 * - Textes affichés dans la langue du joueur (français à défaut), dates dans son fuseau horaire.
 *   Tout passe par textContent : aucun HTML venant du serveur n'est interprété.
 * - Lien Discord seulement s'il est configuré dans le panel (jamais d'adresse inventée), en tête du
 *   panneau, ouvert dans un nouvel onglet : le jeu (et le minage) reste dans le sien. Jamais obligatoire.
 * - Mentions publiques : case visible seulement si l'admin a activé les faits joueurs ; décochée
 *   par défaut (accord explicite), retirable à tout moment.
 * - « Quoi de neuf ? » (#102) : le changelog joueur (✨ nouveautés / 🛠️ corrections) a sa section
 *   dans le panneau, avec un onglet par type. Au retour d'un joueur inscrit, UN seul récapitulatif
 *   presque plein écran (jamais une fenêtre par annonce) s'ouvre si le serveur le juge utile
 *   (nouveauté importante ou longue absence), seulement quand aucune autre fenêtre n'est ouverte et
 *   que le joueur ne clique pas, au plus une fois par onglet. « Lire plus tard » / ✕ / Échap ne
 *   lisent rien ; seul « Tout marquer comme lu » accuse la lecture (état serveur par compte).
 * - « Bientôt » (#121) : troisième onglet de la même section, fonctionnalités à venir annoncées par le
 *   propriétaire, dans son ordre. Jamais de date, jamais de pastille ni de fenêtre (pas intrusif).
 */
const DigNews = (() => {
  const SEEN_KEY = 'dig_news_seen';
  const POLL_MS  = 10 * 60_000;
  let _data = null;
  let _loading = null;
  let _lastFocus = null;
  let _seenBefore;          // date « lu jusqu'à » au moment de l'ouverture (repère « Nouveau »)
  // « Quoi de neuf ? » (#102)
  const RECAP_SESSION_KEY = 'dig_wn_auto_shown';
  const TOP_N = 5;
  let _hooks = { canShow: () => true, go: () => {} };
  let _tab = 'feature';
  let _history = null;      // pages supplémentaires de l'historique { feature: [], fix: [] }
  let _recap = null;
  let _recapTimer = null;
  let _recapFocus = null;
  let _recapMoreOpen = false;
  // Libellé du bouton « Ouvrir » par écran (clés littérales : contrôle des textes oubliés #59)
  const OPEN_KEYS = {
    dig: 'news.wn_open_dig', upgrades: 'news.wn_open_upgrades', collection: 'news.wn_open_collection', daily: 'news.wn_open_daily',
    shop: 'news.wn_open_shop', season: 'news.wn_open_season', profile: 'news.wn_open_profile', settings: 'news.wn_open_settings',
    help: 'news.wn_open_help', news: 'news.wn_open_news',
  };

  const $ = id => document.getElementById(id);
  const _ls = {
    get() { try { return localStorage.getItem(SEEN_KEY); } catch { return null; } },
    set(v) { try { localStorage.setItem(SEEN_KEY, v); } catch { /* stockage indisponible */ } },
  };

  // Même règle que le serveur (server/beta.js) : une adresse non conforme n'est jamais affichée.
  const DISCORD_RE = /^https:\/\/(?:discord\.gg|(?:www\.)?discord(?:app)?\.com\/invite)\/[A-Za-z0-9-]{2,64}$/;
  /** Invitation Discord configurée dans le panel (Actualités, sinon configuration bêta), ou null. */
  function discordUrl(v) {
    if (v === undefined) v = _data?.discordUrl ?? (typeof DigBeta !== 'undefined' ? DigBeta.discordUrl() : null);
    return typeof v === 'string' && DISCORD_RE.test(v) ? v : null;
  }

  const _txt = obj => (obj && (obj[I18n.getCurrent()] || obj.fr)) || '';
  const _logged = () => !!_data && typeof _data.unread === 'number';
  const _seenAt = () => (_logged() ? _data.seenAt : _ls.get());

  function _unread() {
    if (!_data) return 0;
    if (_logged()) return _data.unread;
    const seen = _ls.get();
    return [..._data.upcoming, ..._data.latest, ...(_data.changes?.items || [])].filter(i => !seen || i.publishAt > seen).length;
  }

  function _renderBadge() {
    const b = $('news-badge');
    const btn = $('btn-news');
    if (!b || !btn) return;
    const n = _unread();
    b.hidden = n === 0;
    b.textContent = n > 9 ? '9+' : String(n);
    const label = n ? `${t('news.title')} — ${t('news.unread', { n })}` : t('news.title');
    btn.setAttribute('aria-label', label);
    btn.title = label;
  }

  async function refresh() {
    if (_loading) return _loading;
    _loading = (async () => {
      try {
        const r = await fetch('/api/news', { cache: 'no-store', credentials: 'same-origin' });
        if (r.ok) _data = await r.json();
      } catch { /* hors ligne : on garde la dernière liste */ }
      _renderBadge();
      if (!$('news-panel')?.hidden) _renderPanel();
    })();
    try { await _loading; } finally { _loading = null; }
  }

  function _fmtDate(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '';
    const locale = I18n.intl ? I18n.intl() : undefined; // registre des langues (#59)
    try { return d.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }); }
    catch { return d.toLocaleString(); }
  }

  function _el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function _item(it, upcoming) {
    const li = _el('li', 'news-item');
    const isNew = !upcoming && _seenBefore !== undefined && (!_seenBefore || it.publishAt > _seenBefore);
    if (isNew) li.classList.add('is-new');
    li.appendChild(_el('span', 'news-item-icon', it.icon || '📰')).setAttribute('aria-hidden', 'true');
    const title = _el('div', 'news-item-title', _txt(it.titles));
    if (isNew) title.appendChild(_el('span', 'news-item-new', t('news.new')));
    li.appendChild(title);
    const meta = upcoming && it.eventAt ? `📅 ${_fmtDate(it.eventAt)}` : _fmtDate(it.publishAt);
    li.appendChild(_el('div', 'news-item-meta', meta));
    const sum = _txt(it.summaries);
    if (sum) li.appendChild(_el('p', 'news-item-sum', sum));
    const body = _txt(it.bodies);
    if (body) {
      const det = _el('details');
      det.appendChild(_el('summary', null, t('news.read_more')));
      const wrap = _el('div', 'news-item-body');
      for (const para of body.split(/\n{2,}/)) if (para.trim()) wrap.appendChild(_el('p', null, para.trim()));
      det.appendChild(wrap);
      li.appendChild(det);
    }
    if (it.link?.url && /^https:\/\//.test(it.link.url)) {
      const a = _el('a', 'news-item-link', `${_txt(it.link.labels) || t('news.open_link')} ↗`);
      a.href = it.link.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      li.appendChild(a);
    }
    return li;
  }

  function _section(titleKey, items, upcoming) {
    const frag = document.createDocumentFragment();
    frag.appendChild(_el('h3', 'news-section-title', t(titleKey)));
    if (!items.length) {
      frag.appendChild(_el('p', 'news-empty', t(upcoming ? 'news.empty_upcoming' : 'news.empty_latest')));
      return frag;
    }
    const ul = _el('ul', 'news-list');
    for (const it of items) ul.appendChild(_item(it, upcoming));
    frag.appendChild(ul);
    return frag;
  }

  function _renderPanel() {
    const body = $('news-body');
    if (!body) return;
    body.textContent = '';
    if (!_data) {
      body.appendChild(_el('p', 'news-empty', t('news.offline')));
      return;
    }
    // Discord en tête (#50, 07/11) : trouvable sans faire défiler, facultatif, nouvel onglet.
    const discord = discordUrl(_data.discordUrl);
    if (discord) {
      const box = _el('div', 'news-community');
      const a = _el('a', 'news-discord', t('news.discord'));
      a.href = discord;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.setAttribute('aria-label', `${t('news.discord')} — ${t('news.discord_aria')}`);
      box.append(a, _el('p', 'news-discord-hint', t('news.discord_hint')));
      body.appendChild(box);
    }
    if (_data.changes?.total || _data.soon?.length) body.appendChild(_changesSection());
    body.appendChild(_section('news.upcoming', _data.upcoming, true));
    body.appendChild(_section('news.latest', _data.latest, false));
    const foot = _el('div', 'news-foot');
    if (_data.mentions && _logged() && _data.prefs) {
      const label = _el('label', 'news-mentions');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = !!_data.prefs.publicMentions;
      box.addEventListener('change', async () => {
        box.disabled = true;
        try {
          const r = await fetch('/api/news/prefs', { method: 'PUT', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ publicMentions: box.checked }) });
          if (r.ok) _data.prefs = (await r.json()).prefs;
          else box.checked = !box.checked;
        } catch { box.checked = !box.checked; }
        box.disabled = false;
      });
      label.append(box, _el('span', null, t('news.mentions')));
      foot.appendChild(label);
    }
    if (foot.childNodes.length) body.appendChild(foot);
  }

  function _markSeen() {
    if (!_data) return;
    const now = _data.serverTime || new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    _ls.set(now);
    if (_logged()) {
      _data.unread = 0;
      _data.seenAt = now;
      fetch('/api/news/seen', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
    }
    _renderBadge();
  }

  function _onKey(e) { if (e.key === 'Escape' && $('whatsnew-recap')?.hidden !== false) close(); }

  // ── « Quoi de neuf ? » : section du panneau (#102) ─────────────────────────

  const _isUnread = it => it.state === 'unread' || it.state === 'viewed';
  const _post = (url, body) => fetch(url, { method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });

  /** Une entrée du changelog : icône, titre, date de disponibilité, résumé, bouton vers l'écran concerné. */
  function _change(it, { onGo, inRecap = false } = {}) {
    const li = _el('li', `news-item wn-item wn-${it.kind}${_isUnread(it) ? ' is-new' : ''}${it.importance !== 'minor' ? ' is-major' : ''}`);
    li.dataset.id = it.id;
    li.appendChild(_el('span', 'news-item-icon', it.icon || (it.kind === 'fix' ? '🛠️' : '✨'))).setAttribute('aria-hidden', 'true');
    const title = _el('div', 'news-item-title', _txt(it.titles));
    if (it.importance !== 'minor') title.appendChild(_el('span', 'wn-flag', t('news.wn_important')));
    if (_isUnread(it) && !inRecap) title.appendChild(_el('span', 'news-item-new', t('news.new')));   // tout y est nouveau
    li.appendChild(title);
    li.appendChild(_el('div', 'news-item-meta', _fmtDay(it.availableAt || it.publishAt)));
    const sum = _txt(it.summaries);
    if (sum) li.appendChild(_el('p', 'news-item-sum', sum));
    if (it.appLink && (inRecap || it.appLink !== 'news')) {   // « Voir la cloche » inutile dans la cloche
      const b = _el('button', 'wn-go', `${t(OPEN_KEYS[it.appLink] || 'news.wn_open')} →`);
      b.type = 'button';
      b.addEventListener('click', () => {
        if (_logged() && _isUnread(it)) _post('/api/news/viewed', { ids: [it.id] }).catch(() => {});
        if (onGo) onGo();
        _hooks.go(it.appLink);
      });
      li.appendChild(b);
    }
    return li;
  }

  /** Bientôt (#121) : icône, titre, phrase courte, image facultative, texte dépliable ; aucune date. */
  function _soonItem(it) {
    const li = _el('li', 'news-item news-soon');
    li.appendChild(_el('span', 'news-item-icon', it.icon || '🔜')).setAttribute('aria-hidden', 'true');
    li.appendChild(_el('div', 'news-item-title', _txt(it.titles)));
    if (it.imageUrl && /^(https:\/\/|\/[A-Za-z0-9_])/.test(it.imageUrl)) {
      const img = _el('img', 'news-soon-img');
      img.src = it.imageUrl;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', () => img.remove());
      li.appendChild(img);
    }
    const sum = _txt(it.summaries);
    if (sum) li.appendChild(_el('p', 'news-item-sum', sum));
    const body = _txt(it.bodies);
    if (body) {
      const det = _el('details');
      det.appendChild(_el('summary', null, t('news.read_more')));
      const w = _el('div', 'news-item-body');
      for (const para of body.split(/\n{2,}/)) if (para.trim()) w.appendChild(_el('p', null, para.trim()));
      det.appendChild(w);
      li.appendChild(det);
    }
    return li;
  }

  function _fmtDay(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '';
    try { return d.toLocaleDateString(I18n.intl ? I18n.intl() : undefined, { day: 'numeric', month: 'long', year: 'numeric' }); }
    catch { return d.toLocaleDateString(); }
  }

  function _changesSection() {
    const wrap = _el('section', 'wn-section');
    wrap.setAttribute('aria-labelledby', 'wn-section-title');
    const h = _el('h3', 'news-section-title', t('news.wn_section'));
    h.id = 'wn-section-title';
    wrap.appendChild(h);
    const items = [..._data.changes.items, ...(_history?.feature || []), ...(_history?.fix || [])]
      .filter((it, i, a) => a.findIndex(x => x.id === it.id) === i);
    const by = k => items.filter(i => i.kind === k);
    const count = k => (_logged() ? by(k).filter(_isUnread).length : by(k).length);
    const soon = _data.soon || [];
    const keys = soon.length ? ['feature', 'fix', 'soon'] : ['feature', 'fix'];
    if (!keys.includes(_tab) || (!_data.changes?.total && soon.length)) _tab = soon.length && !_data.changes?.total ? 'soon' : 'feature';
    const tabs = _el('div', 'wn-tabs');
    tabs.setAttribute('role', 'tablist');
    for (const k of keys) {
      const b = _el('button', 'wn-tab', k === 'soon' ? t('news.wn_tab_soon', { n: soon.length })
        : t(k === 'feature' ? 'news.wn_tab_features' : 'news.wn_tab_fixes', { n: count(k) }));
      b.type = 'button';
      b.id = `wn-tab-${k}`;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(_tab === k));
      b.setAttribute('aria-controls', 'wn-tabpanel');
      b.addEventListener('click', () => { _tab = k; _renderPanel(); $(`wn-tab-${k}`)?.focus(); });
      tabs.appendChild(b);
    }
    wrap.appendChild(tabs);
    const panel = _el('div', 'wn-tabpanel');
    panel.id = 'wn-tabpanel';
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `wn-tab-${_tab}`);
    if (_tab === 'soon') {
      panel.appendChild(_el('p', 'news-soon-intro', t('news.soon_intro')));
      const ul = _el('ul', 'news-list');
      for (const it of soon) ul.appendChild(_soonItem(it));
      panel.appendChild(ul);
      wrap.appendChild(panel);
      return wrap;
    }
    const list = by(_tab);
    const actions = _el('div', 'wn-actions');
    panel.appendChild(actions);
    if (!list.length) panel.appendChild(_el('p', 'news-empty', t(_tab === 'feature' ? 'news.wn_empty_features' : 'news.wn_empty_fixes')));
    else {
      const ul = _el('ul', 'news-list');
      for (const it of list) ul.appendChild(_change(it, { onGo: close }));
      panel.appendChild(ul);
    }
    if (items.length < _data.changes.total) {
      const more = _el('button', 'wn-secondary', t('news.wn_load_more'));
      more.type = 'button';
      more.addEventListener('click', () => _loadMore(more));
      panel.appendChild(more);   // en bas de la liste
    }
    if (_logged() && _data.changes.unread > 0) {
      const rec = _el('button', 'wn-primary', t('news.wn_recap_btn', { n: _data.changes.unread }));
      rec.type = 'button';
      rec.addEventListener('click', () => openRecap());
      actions.appendChild(rec);
      const all = _el('button', 'wn-secondary', t('news.wn_read_all'));
      all.type = 'button';
      all.addEventListener('click', async () => { all.disabled = true; await markAllRead(); });
      actions.appendChild(all);
    }
    if (!actions.childNodes.length) actions.remove();
    wrap.appendChild(panel);
    return wrap;
  }

  async function _loadMore(btn) {
    btn.disabled = true;
    _history = _history || { feature: [], fix: [] };
    const have = _history[_tab].length + (_data.changes.items.filter(i => i.kind === _tab).length);
    try {
      const r = await fetch(`/api/news/changes?kind=${_tab}&offset=${have}&limit=20`, { credentials: 'same-origin' });
      if (r.ok) _history[_tab].push(...(await r.json()).items);
    } catch { /* hors ligne */ }
    _renderPanel();
  }

  /** « Tout marquer comme lu » : action explicite, idempotente, pour toutes les entrées non lues. */
  async function markAllRead() {
    try {
      const r = await _post('/api/news/read', { ids: 'all' });
      if (!r.ok) throw new Error(String(r.status));
    } catch {
      _hooks.toast?.(t('news.offline'));
      return false;
    }
    _recap = null;
    _history = null;
    await refresh();
    return true;
  }

  // ── « Quoi de neuf depuis ta dernière visite ? » : récapitulatif unique (#102) ──

  function _recapEl() {
    let el = $('whatsnew-recap');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'whatsnew-recap';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'wn-recap-title');
    el.setAttribute('aria-describedby', 'wn-recap-counts');
    el.innerHTML = '<div id="whatsnew-inner"><div class="wn-head"><div><h2 id="wn-recap-title"></h2>'
      + '<p id="wn-recap-counts" class="wn-counts"></p></div>'
      + '<button id="btn-wn-close" class="news-close" type="button">✕</button></div>'
      + '<div id="wn-recap-body" class="wn-body"></div>'
      + '<div class="wn-foot"><button id="btn-wn-later" type="button" class="wn-secondary"></button>'
      + '<button id="btn-wn-read" type="button" class="wn-primary"></button></div></div>';
    document.body.appendChild(el);
    $('btn-wn-close').addEventListener('click', () => closeRecap('later'));
    $('btn-wn-later').addEventListener('click', () => closeRecap('later'));
    $('btn-wn-read').addEventListener('click', async () => {
      const b = $('btn-wn-read');
      b.disabled = true;
      const ok = await markAllRead();
      b.disabled = false;
      if (ok) { closeRecap('read'); _hooks.toast?.(t('news.wn_all_read')); }
    });
    el.addEventListener('click', e => { if (e.target === el) closeRecap('later'); });
    el.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRecap('later'); }
      if (e.key === 'Tab') {   // focus gardé dans la fenêtre
        const f = [...el.querySelectorAll('button:not([disabled]), summary')].filter(x => x.getClientRects().length);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    return el;
  }

  function _renderRecap() {
    const el = _recapEl();
    if (!_recap) return;
    const feats = _recap.items.filter(i => i.kind === 'feature');
    const fixes = _recap.items.filter(i => i.kind === 'fix');
    $('wn-recap-title').textContent = t('news.wn_title');
    $('wn-recap-counts').textContent = [
      feats.length ? t('news.wn_count_features', { n: feats.length }) : null,
      fixes.length ? t('news.wn_count_fixes', { n: fixes.length }) : null,
    ].filter(Boolean).join(' · ');
    $('btn-wn-close').setAttribute('aria-label', t('news.wn_close'));
    $('btn-wn-close').title = t('news.wn_close');
    $('btn-wn-later').textContent = t('news.wn_later');
    $('btn-wn-read').textContent = t('news.wn_read_all');
    const body = $('wn-recap-body');
    body.textContent = '';
    const go = () => closeRecap('later');
    if (feats.length) {
      const sec = _el('section', 'wn-block');
      sec.appendChild(_el('h3', 'wn-block-title', `${t('news.wn_features')} (${feats.length})`));
      const ul = _el('ul', 'news-list');
      feats.slice(0, TOP_N).forEach(it => ul.appendChild(_change(it, { onGo: go, inRecap: true })));
      sec.appendChild(ul);
      if (feats.length > TOP_N) {
        const rest = _el('ul', 'news-list wn-rest');
        rest.id = 'wn-rest';
        rest.hidden = !_recapMoreOpen;
        feats.slice(TOP_N).forEach(it => rest.appendChild(_change(it, { onGo: go, inRecap: true })));
        const more = _el('button', 'wn-secondary wn-more', t(_recapMoreOpen ? 'news.wn_less' : 'news.wn_more', { n: feats.length - TOP_N }));
        more.type = 'button';
        more.setAttribute('aria-expanded', String(_recapMoreOpen));
        more.setAttribute('aria-controls', 'wn-rest');
        more.addEventListener('click', () => {
          _recapMoreOpen = !_recapMoreOpen;
          rest.hidden = !_recapMoreOpen;
          more.setAttribute('aria-expanded', String(_recapMoreOpen));
          more.textContent = t(_recapMoreOpen ? 'news.wn_less' : 'news.wn_more', { n: feats.length - TOP_N });
        });
        sec.append(more, rest);
      }
      body.appendChild(sec);
    }
    if (fixes.length) {
      // Corrections visibles mais moins intrusives : repliées, avec leur nombre
      const det = _el('details', 'wn-block wn-fixes');
      if (!feats.length) det.open = true;
      det.appendChild(_el('summary', 'wn-block-title', `${t('news.wn_fixes')} (${fixes.length})`));
      const ul = _el('ul', 'news-list');
      fixes.forEach(it => ul.appendChild(_change(it, { onGo: go, inRecap: true })));
      det.appendChild(ul);
      body.appendChild(det);
    }
    el.setAttribute('aria-label', t('news.wn_title'));
  }

  /** Ouvre le récapitulatif (depuis la cloche, ou automatiquement au retour). */
  async function openRecap({ auto = false } = {}) {
    if (!_recap || !auto) {
      try {
        const r = await fetch('/api/news/recap', { credentials: 'same-origin', cache: 'no-store' });
        if (!r.ok) return false;
        _recap = await r.json();
      } catch { return false; }
    }
    if (!_recap.total) return false;
    close();
    const el = _recapEl();
    _recapMoreOpen = false;
    _renderRecap();
    _recapFocus = document.activeElement;
    el.hidden = false;
    document.body.classList.add('wn-open');
    $('btn-wn-read')?.focus();
    if (auto) {
      try { sessionStorage.setItem(RECAP_SESSION_KEY, '1'); } catch { /* stockage indisponible */ }
      _post('/api/news/recap-shown').catch(() => {});
    }
    return true;
  }

  /** Ferme sans rien lire (« Lire plus tard », ✕, Échap, clic à côté) ou après « Tout marquer comme lu ». */
  function closeRecap(how = 'later') {
    const el = $('whatsnew-recap');
    if (!el || el.hidden) return;
    el.hidden = true;
    document.body.classList.remove('wn-open');
    if (how === 'later' && _logged()) {
      _post('/api/news/later').catch(() => {});
      _hooks.toast?.(t('news.wn_later_done'));
    }
    if (_recapFocus && typeof _recapFocus.focus === 'function' && document.contains(_recapFocus)) _recapFocus.focus();
    _renderBadge();
  }

  const isRecapOpen = () => $('whatsnew-recap')?.hidden === false;

  /**
   * Retour d'un joueur inscrit (compte et sauvegarde chargés) : le serveur dit si le récapitulatif
   * mérite de s'ouvrir seul. On attend un moment calme (aucune autre fenêtre, aucun clic récent),
   * au plus 2 minutes ; sinon la pastille de la cloche suffit.
   */
  async function checkRecap() {
    clearTimeout(_recapTimer);
    if (!_logged()) return;
    try {
      const r = await fetch('/api/news/recap?check=1', { credentials: 'same-origin', cache: 'no-store' });
      if (!r.ok) return;
      _recap = await r.json();
    } catch { return; }
    let already = false;
    try { already = sessionStorage.getItem(RECAP_SESSION_KEY) === '1'; } catch { /* stockage indisponible */ }
    if (!_recap.auto || already) return;
    let tries = 0;
    const attempt = () => {
      if (!_logged() || !_recap?.auto) return;
      if (_hooks.canShow() && !isRecapOpen() && $('news-panel')?.hidden !== false) { openRecap({ auto: true }); return; }
      if (++tries < 60) _recapTimer = setTimeout(attempt, 2000);
    };
    _recapTimer = setTimeout(attempt, 2500);
  }

  function hooks(h) { _hooks = { ..._hooks, ...h }; }

  /** Déconnexion : plus de récapitulatif du compte précédent. */
  function reset() {
    clearTimeout(_recapTimer);
    _recap = null;
    _history = null;
    closeRecap('none');
    try { sessionStorage.removeItem(RECAP_SESSION_KEY); } catch { /* stockage indisponible */ }
  }

  async function open() {
    const panel = $('news-panel');
    if (!panel) return;
    _lastFocus = document.activeElement;
    _seenBefore = _seenAt();
    panel.hidden = false;
    $('btn-news')?.setAttribute('aria-expanded', 'true');
    _renderPanel();
    $('btn-news-close')?.focus();
    document.addEventListener('keydown', _onKey);
    await refresh();
    _markSeen();
  }

  function close() {
    const panel = $('news-panel');
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    $('btn-news')?.setAttribute('aria-expanded', 'false');
    document.removeEventListener('keydown', _onKey);
    _seenBefore = undefined;
    if (_lastFocus && typeof _lastFocus.focus === 'function') _lastFocus.focus();
  }

  function init() {
    $('btn-news')?.addEventListener('click', open);
    $('btn-news-close')?.addEventListener('click', close);
    $('news-panel')?.addEventListener('click', e => { if (e.target.id === 'news-panel') close(); });
    I18n.onLangChange(() => { _renderBadge(); if (!$('news-panel')?.hidden) _renderPanel(); if (isRecapOpen()) _renderRecap(); });
    refresh();
    setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, POLL_MS);
  }

  return { init, refresh, open, close, discordUrl, hooks, checkRecap, openRecap, closeRecap, isRecapOpen, markAllRead, reset };
})();
