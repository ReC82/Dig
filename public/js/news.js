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
 * - « Bientôt » (#121) : fonctionnalités à venir annoncées par le propriétaire, dans son ordre. Jamais de
 *   date promise, jamais de pastille ni de fenêtre (pas intrusif).
 * - Fil magazine compact (#121, recette du 19/12) : onglets alignés ✨ Nouveautés · 🛠️ Corrections ·
 *   🔜 Bientôt (Bientôt + événements datés « À venir », plus de doublon) · 📰 Actus, onglets vides masqués ;
 *   une carte par annonce (vignette, titre, date, résumé 2 lignes), détail au toucher. Ouvrir le détail d'une
 *   nouveauté la marque lue (compte) ; « Tout lu » et le récapitulatif restent dans une barre compacte.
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
    help: 'news.wn_open_help', news: 'news.wn_open_news', village: 'news.wn_open_village', chests: 'news.wn_open_chests',
    // #164 : liens directs vers un sous-écran
    inventory: 'news.wn_open_inventory', monuments: 'news.wn_open_monuments', eggs: 'news.wn_open_eggs',
    creatures: 'news.wn_open_creatures', trades: 'news.wn_open_trades',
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

  // #191 : avis personnels (œuf prêt à éclore), un par cycle, décidés par le serveur ; une seule relecture à la fin prévue.
  let _noticeTimer = null, _soonTimer = null, _refreshedAt = 0;
  function _armNotice() {
    clearTimeout(_noticeTimer);
    const ms = _data?.noticeNextMs;
    if (typeof ms === 'number' && ms < POLL_MS) _noticeTimer = setTimeout(() => refresh(), Math.max(3000, ms + 1500));
  }
  /** Après une action sur un œuf : relecture unique, groupée (caresses et charbon répétés = un seul appel). */
  function refreshSoon() { clearTimeout(_soonTimer); _soonTimer = setTimeout(() => refresh(), 1500); }

  /** Carte d'un avis : tout le bouton mène à l'incubateur concerné. */
  function _notice(n) {
    const b = _el('button', `news-notice${n.read ? '' : ' is-new'}`);
    b.type = 'button';
    b.dataset.notice = n.id;
    if (n.brotherhood) {   // #248 : invitation dans une confrérie, lots de chantier à prendre
      const p = _el('span', 'nm-thumb has-img'), im = _el('img'), x = _el('span', 'nm-text'), B = typeof DigBrotherhood !== 'undefined' ? DigBrotherhood : null;
      p.setAttribute('aria-hidden', 'true'); im.alt = ''; im.src = '/assets/social/v1/confrerie.webp'; p.appendChild(im);
      x.append(_el('span', 'nm-title', B ? B.noticeText(n) : ''), _el('span', 'nm-meta', B ? B.tr('n_see') : ''));
      b.append(p, x); b.addEventListener('click', () => { close(); _hooks.go('brotherhood'); });
      return b;
    }
    if (n.friends) {   // #247 : demandes d'ami et coups de main reçus
      const p = _el('span', 'nm-thumb has-img'), im = _el('img'), x = _el('span', 'nm-text'), F = typeof DigFriends !== 'undefined' ? DigFriends : null;
      p.setAttribute('aria-hidden', 'true'); im.alt = ''; im.src = '/assets/social/v1/amis.webp'; p.appendChild(im);
      x.append(_el('span', 'nm-title', F ? F.noticeText(n) : ''), _el('span', 'nm-meta', F ? F.tr('n_see') : ''));
      b.append(p, x); b.addEventListener('click', () => { close(); _hooks.go('friends'); });
      return b;
    }
    const pic = _el('span', 'nm-thumb');
    pic.setAttribute('aria-hidden', 'true');
    pic.appendChild(_el('span', 'nm-emoji', '🥚'));
    const A = typeof VillageAssets !== 'undefined' ? VillageAssets : null, asset = A && A.buildingAsset({ type: n.building?.type, kind: 'incubator', level: n.building?.level });
    if (asset) {
      const img = _el('img');
      img.alt = ''; img.src = A.buildingUrl(asset.file, 256);
      pic.classList.add('has-img');
      img.addEventListener('error', () => { img.remove(); pic.classList.remove('has-img'); });
      pic.appendChild(img);
    }
    const txt = _el('span', 'nm-text');
    txt.append(_el('span', 'nm-title', t('news.egg_ready')), _el('span', 'nm-meta', _txt(n.building?.names)));
    b.append(pic, txt);
    b.appendChild(_el('span', 'news-notice-ok', '✓')).setAttribute('aria-hidden', 'true');
    b.addEventListener('click', () => { close(); _hooks.go('building', { id: n.buildingId }); });
    return b;
  }

  async function refresh() {
    if (_loading) return _loading;
    _refreshedAt = Date.now();
    _loading = (async () => {
      try {
        const r = await fetch('/api/news', { cache: 'no-store', credentials: 'same-origin' });
        if (r.ok) _data = await r.json();
      } catch { /* hors ligne : on garde la dernière liste */ }
      _renderBadge();
      _armNotice();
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

  // ── Fil magazine compact (#121, recette du propriétaire du 19/12) ─────────────────────────────
  // Une carte par annonce : vignette, titre court, date, résumé sur 2 lignes ; le détail s'ouvre au
  // toucher (texte complet, bouton vers l'écran concerné, lien). Onglets alignés, vides masqués :
  // ✨ Nouveautés · 🛠️ Corrections · 🔜 Bientôt (annonces Bientôt + événements datés à venir, un seul
  // endroit pour « ce qui arrive ») · 📰 Actus (saisons, événements passés).

  // Vignette : image de l'annonce (panel ou changelog), sinon pictogramme appliqué de l'écran concerné
  // (atelier d'icônes #67), sinon l'emoji de l'annonce sur une tuile colorée. Jamais d'image cassée.
  const IMG_RE = /^(?:https:\/\/[^\s<>"'()]{3,290}|\/[A-Za-z0-9_\-./]{1,200}\.(?:png|jpe?g|webp|gif|svg))$/;
  const APP_ICON = { dig: 'creuser', upgrades: 'ameliorations', collection: 'collection', daily: 'quotidien', shop: 'boutique',
    season: 'saison', profile: 'profil', settings: 'parametres', help: 'aide', news: 'actualites', chests: 'coffres',
    inventory: 'collection', monuments: 'collection', eggs: 'collection', creatures: 'collection', trades: 'collection' };
  const CAT_ICON = { season: 'saison', event: 'cadeau' };
  const VILLAGE_IMG = '/assets/village/v1/house-1-256.webp';
  const TAB_ICON = { feature: '✨', fix: '🛠️', soon: '🔜', news: '📰' };
  const TAB_KEY = { feature: 'news.tab_features', fix: 'news.tab_fixes', soon: 'news.tab_soon', news: 'news.tab_news' };
  const _open = new Set();   // cartes dépliées (conservées d'un rendu à l'autre tant que le panneau est ouvert)

  function _ownImage(it) { return it.imageUrl && IMG_RE.test(it.imageUrl) ? it.imageUrl : null; }
  function _thumbUrl(it, type) {
    const own = _ownImage(it);
    if (own || type === 'fix') return own;   // une correction garde sa tuile 🛠️ (on distingue d'un coup d'œil)
    if (it.appLink === 'village') return VILLAGE_IMG;
    const id = APP_ICON[it.appLink] || CAT_ICON[it.category];
    try { return (id && typeof UiIcons !== 'undefined' && UiIcons.url(id)) || null; } catch { return null; }
  }

  function _thumb(it, type, hero) {
    const box = _el('span', `nm-thumb nm-t-${type}${hero ? ' nm-thumb-hero' : ''}`);
    box.setAttribute('aria-hidden', 'true');
    const emoji = _el('span', 'nm-emoji', it.icon || TAB_ICON[type] || '📰');
    box.appendChild(emoji);
    const url = hero ? _ownImage(it) : _thumbUrl(it, type);
    if (url) {
      const img = _el('img');
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.src = url;
      box.classList.add('has-img');
      img.addEventListener('error', () => { img.remove(); box.classList.remove('has-img'); });   // repli : l'emoji
      box.appendChild(img);
    }
    return box;
  }

  const _isNewNews = it => _seenBefore !== undefined && (!_seenBefore || it.publishAt > _seenBefore);
  /** Non lu pour ce joueur : nouveauté/correction non lue (compte) ou annonce publiée depuis la dernière ouverture. */
  function _cardIsNew(it, type) {
    if (type === 'feature' || type === 'fix') return _logged() && _isUnread(it);
    if (type === 'news') return _isNewNews(it);
    return false;   // Bientôt : jamais de pastille (#121)
  }

  function _paras(text, into) {
    for (const p of String(text || '').split(/\n{2,}/)) if (p.trim()) into.appendChild(_el('p', null, p.trim()));
  }

  /** Carte du fil. `type` : feature | fix | soon | upcoming | news. `hero` : grande vignette (1re annonce importante illustrée). */
  function _card(it, type, { hero = false } = {}) {
    const key = `${type === 'upcoming' ? 'news' : type}-${it.id}`;
    const isNew = _cardIsNew(it, type);
    const major = (type === 'feature' || type === 'fix') && it.importance && it.importance !== 'minor';
    const li = _el('li', `nm-card nm-${type}${isNew ? ' is-new' : ''}${major ? ' is-major' : ''}${hero ? ' nm-hero' : ''}`);
    li.dataset.id = it.id;
    const detailId = `nm-d-${key}`;
    const open = _open.has(key);
    if (open) li.classList.add('is-open');

    const main = _el('button', 'nm-main');
    main.type = 'button';
    main.id = `nm-b-${key}`;
    main.setAttribute('aria-expanded', String(open));
    main.setAttribute('aria-controls', detailId);
    main.appendChild(_thumb(it, type === 'upcoming' ? 'soon' : type, hero));
    const txt = _el('span', 'nm-text');
    const title = _el('span', 'nm-title', _txt(it.titles));
    if (isNew) title.appendChild(_el('span', 'nm-new', t('news.new')));
    txt.appendChild(title);
    let meta = '';
    if (type === 'feature' || type === 'fix') meta = _fmtDay(it.availableAt || it.publishAt);
    else if (type === 'upcoming') meta = `📅 ${_fmtDate(it.eventAt)}`;
    else if (type === 'news') meta = _fmtDay(it.publishAt);
    if (meta || major) {
      const m = _el('span', 'nm-meta', meta);
      if (major) m.appendChild(_el('span', 'nm-flag', t('news.wn_important')));
      txt.appendChild(m);
    }
    const sum = _txt(it.summaries);
    if (sum) txt.appendChild(_el('span', 'nm-sum', sum));
    main.appendChild(txt);
    main.appendChild(_el('span', 'nm-chev', '›')).setAttribute('aria-hidden', 'true');
    li.appendChild(main);

    const det = _el('div', 'nm-detail');
    det.id = detailId;
    det.hidden = !open;
    _paras(_txt(it.bodies), det);
    const acts = _el('div', 'nm-acts');
    if (it.appLink && it.appLink !== 'news') {   // « Voir la cloche » inutile dans la cloche
      const b = _el('button', 'wn-go', `${t(OPEN_KEYS[it.appLink] || 'news.wn_open')} →`);
      b.type = 'button';
      b.addEventListener('click', () => {
        if (_logged() && _isUnread(it)) _readOne(it);
        close();
        _hooks.go(it.appLink);
      });
      acts.appendChild(b);
    }
    if (it.link?.url && /^https:\/\//.test(it.link.url)) {
      const a = _el('a', 'news-item-link', `${_txt(it.link.labels) || t('news.open_link')} ↗`);
      a.href = it.link.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      acts.appendChild(a);
    }
    if (acts.childNodes.length) det.appendChild(acts);
    li.appendChild(det);

    main.addEventListener('click', () => {
      const now = !_open.has(key);
      if (now) _open.add(key); else _open.delete(key);
      li.classList.toggle('is-open', now);
      det.hidden = !now;
      main.setAttribute('aria-expanded', String(now));
      // Détail ouvert = annonce lue (compte) : la pastille et les compteurs baissent tout de suite.
      if (now && (type === 'feature' || type === 'fix') && _logged() && _isUnread(it)) _readOne(it, main.id);
    });
    return li;
  }

  /** Lecture d'UNE nouveauté (détail ouvert ou bouton suivi) : état serveur par compte, idempotent. */
  async function _readOne(it, focusId = null) {
    it.state = 'read';
    if (_data?.changes && typeof _data.changes.unread === 'number') _data.changes.unread = Math.max(0, _data.changes.unread - 1);
    if (typeof _data?.unread === 'number') _data.unread = Math.max(0, _data.unread - 1);
    _renderBadge();
    if (!$('news-panel')?.hidden) { _renderPanel(); if (focusId) $(focusId)?.focus(); }
    try { await _post('/api/news/read', { ids: [it.id] }); } catch { /* hors ligne : relu au prochain rafraîchissement */ }
  }

  function _changeItems() {
    return [..._data.changes?.items || [], ...(_history?.feature || []), ...(_history?.fix || [])]
      .filter((it, i, a) => a.findIndex(x => x.id === it.id) === i);
  }

  /** Onglets non vides, dans l'ordre fixe, avec leur nombre de non lus. */
  function _tabs() {
    const items = _changeItems();
    const feats = items.filter(i => i.kind === 'feature');
    const fixes = items.filter(i => i.kind === 'fix');
    const soon = [...(_data.upcoming || []).map(it => ({ it, type: 'upcoming' })), ...(_data.soon || []).map(it => ({ it, type: 'soon' }))];
    const latest = _data.latest || [];
    const unreadOf = (list, type) => list.filter(it => _cardIsNew(it, type)).length;
    return [
      { k: 'feature', list: feats.map(it => ({ it, type: 'feature' })), n: unreadOf(feats, 'feature') },
      { k: 'fix', list: fixes.map(it => ({ it, type: 'fix' })), n: unreadOf(fixes, 'fix') },
      { k: 'soon', list: soon, n: 0 },
      { k: 'news', list: latest.map(it => ({ it, type: 'news' })), n: unreadOf(latest, 'news') },
    ].filter(x => x.list.length);
  }

  /** Barre compacte : non lues · Récapitulatif · Tout lu, et le lien Discord (facultatif) à droite. */
  function _topbar() {
    const bar = _el('div', 'news-topbar');
    const unread = _logged() ? (_data.changes?.unread || 0) : 0;
    if (unread > 0) {
      bar.appendChild(_el('span', 'nm-unread', t('news.unread', { n: unread })));
      const rec = _el('button', 'nm-chip', t('news.wn_recap_short'));
      rec.type = 'button';
      rec.setAttribute('aria-label', t('news.wn_recap_btn', { n: unread }));
      rec.addEventListener('click', () => openRecap());
      const all = _el('button', 'nm-chip', t('news.wn_read_all_short'));
      all.type = 'button';
      all.setAttribute('aria-label', t('news.wn_read_all'));
      all.addEventListener('click', async () => { all.disabled = true; await markAllRead(); });
      bar.append(rec, all);
    }
    // Discord (#50) : trouvable sans défiler, compact, nouvel onglet, jamais obligatoire.
    const discord = discordUrl(_data.discordUrl);
    if (discord) {
      const a = _el('a', 'news-discord is-compact', '💬 Discord ↗');   // nom de marque : identique dans toutes les langues
      a.href = discord;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = t('news.discord_hint');
      a.setAttribute('aria-label', `${t('news.discord')} — ${t('news.discord_aria')}. ${t('news.discord_hint')}`);
      bar.appendChild(a);
    }
    return bar.childNodes.length ? bar : null;
  }

  function _renderPanel() {
    const body = $('news-body');
    if (!body) return;
    body.textContent = '';
    if (!_data) {
      body.appendChild(_el('p', 'news-empty', t('news.offline')));
      return;
    }
    const top = _topbar();
    if (top) body.appendChild(top);
    for (const n of _data.notices || []) body.appendChild(_notice(n));
    const tabs = _tabs();
    if (!tabs.length) {
      body.appendChild(_el('p', 'news-empty', t('news.empty_latest')));
    } else {
      if (!tabs.some(x => x.k === _tab)) _tab = tabs[0].k;
      const bar = _el('div', 'nm-tabs');
      bar.setAttribute('role', 'tablist');
      if (bar.style) bar.style.setProperty('--nm-tabs', String(tabs.length));
      for (const x of tabs) {
        const b = _el('button', 'nm-tab');
        b.type = 'button';
        b.id = `wn-tab-${x.k}`;
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', String(_tab === x.k));
        b.setAttribute('aria-controls', 'wn-tabpanel');
        b.append(_el('span', 'nm-tab-ico', TAB_ICON[x.k]), _el('span', 'nm-tab-lbl', t(TAB_KEY[x.k])));
        if (x.n > 0) b.appendChild(_el('span', 'nm-tab-n', x.n > 9 ? '9+' : String(x.n)));
        b.setAttribute('aria-label', x.n > 0 ? `${t(TAB_KEY[x.k])} — ${t('news.unread', { n: x.n })}` : t(TAB_KEY[x.k]));
        b.addEventListener('click', () => { _tab = x.k; _renderPanel(); $(`wn-tab-${x.k}`)?.focus(); });
        bar.appendChild(b);
      }
      body.appendChild(bar);
      const cur = tabs.find(x => x.k === _tab);
      const panel = _el('div', 'wn-tabpanel');
      panel.id = 'wn-tabpanel';
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', `wn-tab-${_tab}`);
      if (_tab === 'soon') panel.appendChild(_el('p', 'news-soon-intro', t('news.soon_intro')));
      const ul = _el('ul', 'nm-list');
      cur.list.forEach(({ it, type }, i) => {
        // À la une : la 1re annonce du fil, si elle est importante (ou à venir) ET illustrée
        const hero = i === 0 && !!_ownImage(it) && (type === 'soon' || type === 'upcoming' || (it.importance && it.importance !== 'minor'));
        ul.appendChild(_card(it, type, { hero }));
      });
      panel.appendChild(ul);
      if ((_tab === 'feature' || _tab === 'fix') && _changeItems().length < (_data.changes?.total || 0)) {
        const more = _el('button', 'nm-chip nm-more', t('news.wn_load_more'));
        more.type = 'button';
        more.addEventListener('click', () => _loadMore(more));
        panel.appendChild(more);
      }
      body.appendChild(panel);
    }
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

  /** Onglet affiché à l'ouverture : le premier qui a du non lu, sinon le premier non vide. */
  function _pickTab() {
    if (!_data) return;
    const tabs = _tabs();
    _tab = (tabs.find(x => x.n > 0) || tabs[0] || { k: 'feature' }).k;
  }

  function _markSeen() {
    if (!_data) return;
    const now = _data.serverTime || new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    _ls.set(now);
    if (_logged()) {
      // Annonces vues ; les nouveautés restent non lues tant que leur détail n'est pas ouvert ou « Tout lu » (#102) :
      // la pastille garde ce nombre au lieu de disparaître puis revenir au rafraîchissement suivant.
      _data.unreadNews = 0;
      _data.unread = _data.changes?.unread || 0;
      const notices = (_data.notices || []).filter(n => !n.read).map(n => n.id);   // l'avis reste affiché jusqu'à l'éclosion
      _data.unreadNotices = 0;
      for (const n of _data.notices || []) n.read = true;
      _data.seenAt = now;
      _post('/api/news/seen', { notices }).catch(() => {});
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
    const li = _el('li', `news-item wn-item wn-${it.kind}${_isUnread(it) ? ' is-new' : ''}${it.importance !== 'minor' ? ' is-major' : ''}${inRecap ? ' has-thumb' : ''}`);
    li.dataset.id = it.id;
    // #164 : récapitulatif illustré — vignette de l'annonce (image, pictogramme de l'écran, sinon l'emoji)
    if (inRecap) li.appendChild(_thumb(it, it.kind === 'fix' ? 'fix' : 'feature'));
    else li.appendChild(_el('span', 'news-item-icon', it.icon || (it.kind === 'fix' ? '🛠️' : '✨'))).setAttribute('aria-hidden', 'true');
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

  function _fmtDay(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '';
    try { return d.toLocaleDateString(I18n.intl ? I18n.intl() : undefined, { day: 'numeric', month: 'long', year: 'numeric' }); }
    catch { return d.toLocaleDateString(); }
  }

  async function _loadMore(btn) {
    btn.disabled = true;
    if (_tab !== 'feature' && _tab !== 'fix') return;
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

  /**
   * À la une du récapitulatif (#164) : la première nouveauté importante ILLUSTRÉE (image de l'annonce), en grand, avec son
   * bouton direct vers l'écran concerné. Les autres suivent en liste compacte : une seule fenêtre, jamais une avalanche.
   */
  function _recapHero(it, go) {
    const box = _el('section', 'wn-hero');
    box.setAttribute('aria-labelledby', `wn-hero-t-${it.id}`);
    const img = _el('img', 'wn-hero-img');
    img.alt = '';
    img.decoding = 'async';
    img.src = _ownImage(it);
    img.addEventListener('error', () => img.remove());   // jamais d'image cassée : le texte reste
    box.appendChild(img);
    const body = _el('div', 'wn-hero-body');
    const h = _el('h3', 'wn-hero-title', `${it.icon ? `${it.icon} ` : ''}${_txt(it.titles)}`);
    h.id = `wn-hero-t-${it.id}`;
    body.appendChild(h);
    const sum = _txt(it.summaries);
    if (sum) body.appendChild(_el('p', 'wn-hero-sum', sum));
    if (it.appLink) {
      const b = _el('button', 'wn-go wn-primary', `${t(OPEN_KEYS[it.appLink] || 'news.wn_open')} →`);
      b.type = 'button';
      b.addEventListener('click', () => {
        if (_logged() && _isUnread(it)) _post('/api/news/viewed', { ids: [it.id] }).catch(() => {});
        go();
        _hooks.go(it.appLink);
      });
      body.appendChild(b);
    }
    box.appendChild(body);
    return box;
  }

  function _renderRecap() {
    const el = _recapEl();
    if (!_recap) return;
    const allFeats = _recap.items.filter(i => i.kind === 'feature');
    const hero = allFeats.find(i => i.importance !== 'minor' && _ownImage(i)) || null;
    const feats = hero ? allFeats.filter(i => i !== hero) : allFeats;
    const fixes = _recap.items.filter(i => i.kind === 'fix');
    $('wn-recap-title').textContent = t('news.wn_title');
    $('wn-recap-counts').textContent = [
      allFeats.length ? t('news.wn_count_features', { n: allFeats.length }) : null,
      fixes.length ? t('news.wn_count_fixes', { n: fixes.length }) : null,
    ].filter(Boolean).join(' · ');
    $('btn-wn-close').setAttribute('aria-label', t('news.wn_close'));
    $('btn-wn-close').title = t('news.wn_close');
    $('btn-wn-later').textContent = t('news.wn_later');
    $('btn-wn-read').textContent = t('news.wn_read_all');
    const body = $('wn-recap-body');
    body.textContent = '';
    const go = () => closeRecap('later');
    if (hero) body.appendChild(_recapHero(hero, go));
    if (feats.length) {
      const sec = _el('section', 'wn-block');
      sec.appendChild(_el('h3', 'wn-block-title', hero ? t('news.wn_also', { n: feats.length }) : `${t('news.wn_features')} (${feats.length})`));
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
      if (!allFeats.length) det.open = true;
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
    _open.clear();
    _pickTab();
    panel.hidden = false;
    $('btn-news')?.setAttribute('aria-expanded', 'true');
    _renderPanel();
    $('btn-news-close')?.focus();
    document.addEventListener('keydown', _onKey);
    const before = _data;
    await refresh();
    if (!before && _data) { _pickTab(); _renderPanel(); }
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
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - _refreshedAt > 120_000) refresh(); });   // #191 : reprise
  }

  return { init, refresh, refreshSoon, open, close, discordUrl, hooks, checkRecap, openRecap, closeRecap, isRecapOpen, markAllRead, reset };
})();
