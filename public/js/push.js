/**
 * push.js — Paramètres → Notifications du téléphone (#209) : activation de CET appareil, catégories, heures calmes, appareils.
 * Dépend de : I18n (t), escapeHtml, DigInstall. Service worker : public/sw.js (celui de la PWA, aucun autre).
 *
 * - Rien sans geste : l'autorisation du navigateur n'est demandée que sur « Activer sur cet appareil », jamais au chargement ; après un
 *   refus elle n'est plus demandée, l'écran explique où la rétablir.
 * - Au chargement, seulement si ce navigateur a DÉJÀ un abonnement : le serveur dit s'il est bien celui du compte connecté, sinon il
 *   est supprimé ici. À la déconnexion, il l'est aussi.
 * - Notification touchée : `/?go=<écran>` ou message du service worker, vers un écran de la liste fermée ; sans session, accueil.
 */
const DigPush = (() => {
  const GO_RE = /^(village|creatures|news|settings)$|^building-(\d{1,12})$/;
  const LS = 'dig_push_v1';   // { on: 1 } : cet appareil a été activé (évite tout appel pour les autres joueurs)
  let _h = { api: null, account: () => null, go: () => {}, toast: () => {} };
  let _box = null, _d = null, _busy = false, _msg = '', _back = null, _pendingGo = null, _ready = false;

  const _esc = s => (typeof escapeHtml === 'function' ? escapeHtml(String(s)) : String(s));
  const _mark = on => { try { if (on) localStorage.setItem(LS, '1'); else localStorage.removeItem(LS); } catch (_) { /* stockage indisponible */ } };
  const _marked = () => { try { return localStorage.getItem(LS) === '1'; } catch (_) { return false; } };

  /** Ce que cet appareil permet réellement : ok | denied | install (iPhone hors écran d'accueil) | no. */
  function support(w = window) {
    const n = w.navigator || {};
    const has = 'serviceWorker' in n && 'PushManager' in w && 'Notification' in w && w.isSecureContext !== false;
    if (!has) return typeof DigInstall !== 'undefined' && DigInstall.platform(n) === 'ios' && !DigInstall.isStandalone(w) ? 'install' : 'no';
    return w.Notification.permission === 'denied' ? 'denied' : 'ok';
  }
  const _reg = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('sw')), 8000))]);
  async function _sub() {
    if (!['ok', 'denied'].includes(support())) return null;
    const r = await navigator.serviceWorker.getRegistration();
    return r ? r.pushManager.getSubscription() : null;
  }
  const _key = b64 => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const _sameKey = (sub, b64) => { const k = sub.options?.applicationServerKey; if (!k || !b64) return true; const a = new Uint8Array(k), b = _key(b64); return a.length === b.length && a.every((v, i) => v === b[i]); };

  // ── Écran ───────────────────────────────────────────────────────────────────

  function rowState() {
    const s = support();
    return t(s === 'ok' ? (_marked() ? 'push.row_on' : 'push.row_off') : s === 'denied' ? 'push.row_denied' : s === 'install' ? 'push.row_off' : 'push.row_no');
  }

  function _dialog() {
    if (_box) return _box;
    _box = document.createElement('div');
    _box.id = 'push-modal'; _box.hidden = true;
    _box.setAttribute('role', 'dialog'); _box.setAttribute('aria-modal', 'true'); _box.setAttribute('aria-labelledby', 'push-title');
    _box.innerHTML = '<div id="push-inner"></div>';
    document.body.appendChild(_box);
    _box.addEventListener('click', _onClick);
    _box.addEventListener('change', _onChange);
    _box.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = [..._box.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled)')].filter(x => x.getClientRects().length);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    return _box;
  }

  async function open() {
    _back = document.activeElement; _msg = ''; _d = null;
    _dialog().hidden = false; _render();
    _box.querySelector('.hud-x').focus({ preventScroll: true });
    if (_h.account()) await _load();
  }
  function close() {
    if (!_box || _box.hidden) return;
    _box.hidden = true;
    const b = _back?.isConnected ? _back : document.getElementById('push-open');
    _h.changed?.();
    (b?.isConnected ? b : document.getElementById('push-open'))?.focus({ preventScroll: true });
  }

  const _api = async (method, path, body) => { try { return await _h.api(method, path, body); } catch (_) { return { ok: false, data: {} }; } };
  async function _load() {
    const sub = await _sub().catch(() => null);
    const r = await _api('POST', '/api/push/state', { endpoint: sub?.endpoint });
    if (r.ok) { _d = r.data; _d.mine = _d.devices.some(x => x.current) && !!sub && _sameKey(sub, _d.publicKey); _mark(_d.mine); }
    else _msg = t('push.err_load');
    _render();
  }

  const _hour = h => `${String(h).padStart(2, '0')} h`;
  function _weeklyWhen() {
    const day = new Date(Date.UTC(2024, 0, _d.weekly.day)).toLocaleDateString(I18n.getCurrent(), { weekday: 'long', timeZone: 'UTC' });   // 1er janvier 2024 = lundi
    return t('push.weekly_when', { day, h: _d.weekly.hour });
  }

  function _status() {
    const s = support(), p = k => `<p class="push-note" role="status">${_esc(t(k))}</p>`;
    if (!_h.account()) return p('push.guest');
    if (s === 'install') return `${p('push.ios')}<button type="button" class="push-main" data-push="install">${_esc(t('push.ios_btn'))}</button>`;
    if (s === 'no') return p('push.unsupported');
    if (!_d) return _msg ? '' : `<p class="push-note">${_esc(t('push.loading'))}</p>`;
    if (!_d.available) return p('push.paused');
    if (s === 'denied') return p('push.denied');
    if (_d.mine) return `<p class="push-ok" role="status">✓ ${_esc(t('push.on'))}</p>`;
    return `<p class="push-note">${_esc(t('push.intro'))}</p><button type="button" class="push-main" data-push="on"${_busy ? ' disabled' : ''}>${_esc(t('push.btn_on'))}</button>`;
  }

  function _prefsHtml() {
    if (!_h.account() || !_d || !_d.devices.length) return '';   // rien à régler tant qu'aucun appareil n'est activé
    const box = (attr, on, label, sub = '', cls = '') => `<label class="push-opt${cls}"><input type="checkbox" ${attr}${on ? ' checked' : ''}><span>${_esc(label)}${sub ? `<small>${_esc(sub)}</small>` : ''}</span></label>`;
    const cat = (k, sub, cls) => (_d.off.includes(k) ? '' : box(`data-cat="${k}"`, _d.cats[k], t(`push.cat_${k}`), sub, cls));
    const hours = (k, v) => `<select data-quiet="${k}" aria-label="${_esc(t(`push.quiet_${k}`))}">${Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === v ? ' selected' : ''}>${_hour(h)}</option>`).join('')}</select>`;
    const none = _d.enabled && !Object.values(_d.cats).some(Boolean);
    return `${box('data-master', _d.enabled, t('push.master'), '', ' is-master')}
      <fieldset class="push-cats"${_d.enabled ? '' : ' disabled'}><legend>${_esc(t('push.pick'))}</legend>
        ${none ? `<p class="push-hint">${_esc(t('push.none'))}</p>` : ''}
        ${cat('incubation')}${cat('egg')}${cat('works')}${_d.cats.works ? cat('craft', '', ' is-sub') : ''}${cat('return')}${cat('weekly', _weeklyWhen())}
        <div class="push-quiet">${box('data-quiet-on', _d.quiet.on, t('push.quiet'))}
          ${_d.quiet.on ? `<div class="push-hours">${hours('from', _d.quiet.from)}<span aria-hidden="true">→</span>${hours('to', _d.quiet.to)}<small>${_esc(t('push.tz'))}</small></div>` : ''}</div>
      </fieldset>`;
  }

  function _devicesHtml() {
    if (!_h.account() || !_d?.devices.length) return '';
    const sites = new Set(_d.devices.map(x => x.site));
    return `<section class="push-devices"><h3>${_esc(t('push.devices'))}</h3><ul>${_d.devices.map(x => `<li><span>${_esc(x.label)}${x.current ? ` <b>${_esc(t('push.this'))}</b>` : ''}${sites.size > 1 ? `<small>${_esc(x.site)}</small>` : ''}</span>
      <button type="button" class="push-link" data-push="remove" data-id="${x.id}" aria-label="${_esc(t('push.remove_aria', { name: x.label }))}">${_esc(t('push.remove'))}</button></li>`).join('')}</ul>
      ${sites.size > 1 ? `<p class="push-hint">${_esc(t('push.two_sites'))}</p>` : ''}
      ${_d.mine ? `<button type="button" class="push-second" data-push="test"${_busy ? ' disabled' : ''}>${_esc(t('push.btn_test'))}</button>` : ''}</section>`;
  }

  function _render() {
    if (!_box || _box.hidden) return;
    const inner = _box.firstElementChild, top = inner.querySelector('.push-body')?.scrollTop || 0, a = _box.contains(document.activeElement) ? document.activeElement : null;
    const sel = a && ['data-cat', 'data-push', 'data-quiet', 'data-id'].filter(k => a.hasAttribute(k)).map(k => `[${k}="${a.getAttribute(k)}"]`).join('') || (a?.hasAttribute('data-master') ? '[data-master]' : a?.hasAttribute('data-quiet-on') ? '[data-quiet-on]' : null);
    inner.innerHTML = `<div class="hud-head"><h2 id="push-title" class="hud-title">${_esc(t('push.title'))}</h2>
        <button type="button" class="hud-x" data-push="close" aria-label="${_esc(t('push.close'))}">✕</button></div>
      <div class="push-body">${_status()}<p class="push-msg" role="alert">${_esc(_msg)}</p>${_prefsHtml()}${_devicesHtml()}</div>`;
    inner.querySelector('.push-body').scrollTop = top;
    if (a) (sel && inner.querySelector(sel) || inner.querySelector('.hud-x')).focus({ preventScroll: true });
  }

  // ── Actions ─────────────────────────────────────────────────────────────────

  async function _run(fn) {
    if (_busy) return;
    _busy = true; _msg = '';
    try { await fn(); } catch (_) { _msg = t('push.err'); }
    _busy = false; _render();
  }

  /** Activation : l'autorisation est demandée en PREMIER, dans le geste du joueur (exigé par Safari). */
  async function _enable() {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { if (perm !== 'denied') _msg = t('push.not_granted'); return; }
    const reg = await _reg(), key = _d.publicKey;
    let sub = await reg.pushManager.getSubscription();
    if (sub && !_sameKey(sub, key)) { await sub.unsubscribe(); sub = null; }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: _key(key) });
    const r = await _api('POST', '/api/push/subscribe', { subscription: sub.toJSON(), lang: I18n.getCurrent() });
    if (!r.ok) { await sub.unsubscribe().catch(() => {}); _msg = r.data?.error && I18n.getCurrent() === 'fr' ? r.data.error : t('push.err'); return; }
    _d = { ...r.data, mine: true }; _mark(true);
  }

  async function _remove(id) {
    const mine = _d.devices.find(x => x.id === id)?.current;
    const r = await _api('POST', '/api/push/unsubscribe', { id });
    if (!r.ok) { _msg = t('push.err'); return; }
    if (mine) { await _dropLocal(); }
    const cur = mine ? null : _d.devices.find(x => x.current)?.id;
    _d = { ...r.data, mine: !mine && _d.mine, devices: r.data.devices.map(x => ({ ...x, current: x.id === cur })) };
  }
  async function _dropLocal() { _mark(false); const s = await _sub().catch(() => null); if (s) await s.unsubscribe().catch(() => {}); }

  function _onClick(e) {
    if (e.target === _box) { close(); return; }
    const b = e.target.closest('[data-push]');
    if (!b) return;
    const act = b.dataset.push;
    if (act === 'close') close();
    else if (act === 'install') { close(); DigInstall.openManual(); }
    else if (act === 'on') _run(_enable);
    else if (act === 'remove') _run(() => _remove(Number(b.dataset.id)));
    else if (act === 'test') _run(async () => {
      const s = await _sub(), r = await _api('POST', '/api/push/test', { endpoint: s?.endpoint });
      _msg = t(r.ok ? 'push.test_sent' : r.status === 429 ? 'push.test_wait' : 'push.err');
      if (r.data?.code === 'gone') { await _dropLocal(); await _load(); }
    });
  }
  let _saving = Promise.resolve();
  function _onChange(e) {
    const x = e.target, d = x.dataset;
    let body = null;
    if (d.cat) { body = { cats: { [d.cat]: x.checked } }; _d.cats[d.cat] = x.checked; }
    else if ('master' in d) { body = { enabled: x.checked }; _d.enabled = x.checked; }
    else if ('quietOn' in d) { body = { quiet: { on: x.checked } }; _d.quiet.on = x.checked; }
    else if (d.quiet) { body = { quiet: { [d.quiet]: Number(x.value) } }; _d.quiet[d.quiet] = Number(x.value); }
    if (!body) return;
    _msg = ''; _render();
    _saving = _saving.then(async () => {   // dans l'ordre des gestes ; un refus réaffiche l'état réel du serveur
      const r = await _api('PUT', '/api/push/prefs', body);
      if (!r.ok) { await _load(); _msg = t('push.err'); _render(); }
    });
  }

  // ── Compte et liens ─────────────────────────────────────────────────────────

  /** Compte connu (chargement, connexion) : l'abonnement de ce navigateur appartient-il bien à ce compte ? */
  async function onAccount() {
    _ready = true;
    if (_pendingGo) { const g = _pendingGo; _pendingGo = null; _go(g); }
    if (!_h.account()) return;
    try {
      const sub = await _sub();
      if (!sub) { _mark(false); return; }
      const r = await _api('POST', '/api/push/check', { endpoint: sub.endpoint, lang: I18n.getCurrent() });
      if (r.ok && !r.data.known) await _dropLocal(); else if (r.ok) _mark(_sameKey(sub, r.data.publicKey));
    } catch (_) { /* jamais bloquant */ }
  }
  /** Avant la déconnexion : cet appareil ne reçoit plus rien (le serveur le retire aussi avec la session). */
  async function onLogout() { close(); await Promise.race([_dropLocal(), new Promise(r => setTimeout(r, 1500))]); }

  function _go(target) {
    const m = GO_RE.exec(target || '');
    if (!m || !_h.account()) return false;   // session expirée : accueil
    close();
    _h.go(m[2] ? 'building' : target, m[2] ? { id: Number(m[2]) } : {});
    return true;
  }
  const _goUrl = url => { try { return new URL(url, location.origin).searchParams.get('go'); } catch (_) { return null; } };

  /** Notifications déjà affichées : retirées quand le joueur est dans le jeu (elles n'ont plus rien à dire). */
  async function _clearShown() {
    if (document.visibilityState !== 'visible' || !_marked()) return;
    try { for (const n of await (await navigator.serviceWorker.getRegistration())?.getNotifications() || []) n.close(); } catch (_) { /* non pris en charge */ }
  }

  function init(h) {
    _h = { ..._h, ...h };
    const q = new URLSearchParams(location.search), g = q.get('go');
    if (g != null) {
      q.delete('go');
      history.replaceState(history.state, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
      if (GO_RE.test(g)) _pendingGo = g;
    }
    navigator.serviceWorker?.addEventListener?.('message', e => {
      if (e.data?.type !== 'dig-go') return;
      const go = _goUrl(e.data.url);
      if (_ready) _go(go); else if (GO_RE.test(go || '')) _pendingGo = go;
    });
    document.addEventListener('visibilitychange', _clearShown);
    _clearShown();
    I18n.onLangChange(() => { _render(); if (_marked()) onAccount(); });
  }

  return { init, open, close, support, rowState, onAccount, onLogout, GO_RE };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigPush;
