/**
 * installPrompt.js — Proposer l'installation de Dig sur l'écran d'accueil du smartphone (#96).
 * Dépend de : I18n (t), escapeHtml. Réutilise la PWA existante (#21 : manifest + service worker).
 *
 * - Carte NON bloquante en bas de l'écran de minage (le jeu reste jouable derrière), seulement sur
 *   smartphone (iPhone/iPad, Android), après N blocs cassés (réglage admin, défaut 30), jamais si Dig
 *   tourne déjà en application (display-mode standalone / navigator.standalone) ni après `appinstalled`.
 * - Bouton « Installer Dig » UNIQUEMENT si le navigateur a fourni un vrai prompt natif
 *   (`beforeinstallprompt`, Chrome/Edge/Samsung sur Android) : prompt() sur le clic, puis userChoice.
 *   Sinon (Safari iOS, Firefox…) : courtes instructions selon le navigateur, jamais de faux bouton ni
 *   de fausse confirmation « installée ».
 * - Une seule proposition par visite ; « Plus tard », la croix ou une carte ignorée la repoussent de
 *   D jours (défaut 7) ; « Ne plus me le proposer » est définitif sur l'appareil. Entrée permanente
 *   « Installer Dig » dans l'Aide (smartphone, ou ordinateur avec prompt natif), même après un refus.
 * - Stockage local minimal (`dig_install_prompt_v1` : dates et choix), aucun identifiant, rien côté
 *   serveur. Le moment (écran de minage, pas de fenêtre, pas de tutoriel, rappel d'inscription #95
 *   prioritaire) est décidé par main.js via hooks({ canShow }).
 */
const DigInstall = (() => {
  const KEY = 'dig_install_prompt_v1';
  const DAY = 86_400_000;
  const DEFAULTS = { firstBlocks: 30, snoozeDays: 7 };
  const MIN_SESSION_BLOCKS = 3;   // jamais dès le chargement de la page : quelques blocs cassés d'abord

  let _cfg = { ...DEFAULTS };
  let _hooks = { canShow: () => true, toast: () => {} };
  let _deferred = null;        // événement beforeinstallprompt mis de côté (prompt natif disponible)
  let _shownThisVisit = false;
  let _sessionBlocks = 0;
  let _mode = null;            // 'auto' (invitation) | 'manual' (depuis l'Aide)
  let _expanded = false;       // instructions dépliées (invitation compacte par défaut : le bloc reste visible)
  let _lastFocus = null;

  const _get = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
  const _set = patch => { try { localStorage.setItem(KEY, JSON.stringify({ ..._get(), ...patch })); } catch (_) { /* stockage indisponible */ } };
  const _esc = s => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s));
  const $ = id => document.getElementById(id);

  // ── Environnement ─────────────────────────────────────────────────────────

  /** Plateforme pour les instructions : ios | android | samsung | inapp | desktop. */
  function platform(nav = (typeof navigator !== 'undefined' ? navigator : {})) {
    const ua = String(nav.userAgent || '');
    const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (nav.maxTouchPoints || 0) > 1);
    const android = /Android/i.test(ua);
    if ((ios || android) && /FBAN|FBAV|FB_IAB|Instagram|Line\/|LinkedInApp|Snapchat|TikTok|; wv\)/i.test(ua)) return 'inapp';
    if (ios) return 'ios';
    if (android) return /SamsungBrowser/i.test(ua) ? 'samsung' : 'android';
    return 'desktop';
  }

  const isMobile = (nav) => platform(nav) !== 'desktop';

  /** Dig est-il ouvert comme application installée (écran d'accueil) ? */
  function isStandalone(win = (typeof window !== 'undefined' ? window : {})) {
    try {
      if (win.navigator?.standalone === true) return true;   // iOS Safari
      const mm = q => typeof win.matchMedia === 'function' && win.matchMedia(q).matches;
      return mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || mm('(display-mode: minimal-ui)');
    } catch (_) { return false; }
  }

  // ── Réglages et règle d'affichage ─────────────────────────────────────────

  function configure(cfg) {
    if (!cfg || typeof cfg !== 'object') return;
    const n = (v, d, min, max) => (Number.isSafeInteger(v) && v >= min && v <= max ? v : d);
    _cfg = { firstBlocks: n(cfg.firstBlocks, DEFAULTS.firstBlocks, 0, 100000), snoozeDays: n(cfg.snoozeDays, DEFAULTS.snoozeDays, 1, 365) };
  }

  function hooks(h) { _hooks = { ..._hooks, ...h }; }

  /**
   * L'invitation est-elle due ? (règle pure, testée) — smartphone, pas installé, pas refusé
   * définitivement, délai « Plus tard » écoulé, seuil de blocs atteint, une fois par visite.
   */
  function due(blocks, { state = _get(), now = Date.now(), mobile = isMobile(), standalone = isStandalone(),
    sessionBlocks = _sessionBlocks, shown = _shownThisVisit, cfg = _cfg } = {}) {
    if (shown || !mobile || standalone || !cfg.firstBlocks) return false;
    if (state.never || state.installed) return false;
    if (Number.isFinite(state.snoozeUntil) && now < state.snoozeUntil) return false;
    return blocks >= cfg.firstBlocks && sessionBlocks >= MIN_SESSION_BLOCKS;
  }

  /** Après chaque bloc cassé : ouvre l'invitation si elle est due et si le moment s'y prête. */
  function onBlock(blocks) {
    _sessionBlocks++;
    if (isOpen() || !due(blocks)) return false;
    if (!_hooks.canShow()) return false;   // autre fenêtre, tutoriel, rappel d'inscription… : bloc suivant
    _shownThisVisit = true;
    // Proposition comptée dès l'affichage : ignorée ou page rechargée = même délai que « Plus tard »
    const st = _get();
    _set({ snoozeUntil: Date.now() + _cfg.snoozeDays * DAY, shown: (st.shown || 0) + 1, lastShownAt: Date.now() });
    _open('auto');
    return true;
  }

  // ── Carte ───────────────────────────────────────────────────────────────

  function _el() {
    let el = $('install-card');
    if (el) return el;
    el = document.createElement('section');
    el.id = 'install-card';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'false');   // non bloquant : le jeu reste utilisable
    el.setAttribute('aria-labelledby', 'install-card-title');
    el.setAttribute('aria-describedby', 'install-card-text');
    el.addEventListener('click', _onClick);
    el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); _dismiss('later'); } });
    document.body.appendChild(el);
    return el;
  }

  function stepsKey(p = platform()) {
    return { ios: 'install.steps_ios', android: 'install.steps_android', samsung: 'install.steps_samsung',
      inapp: 'install.steps_inapp', desktop: 'install.steps_desktop' }[p];
  }

  function _stepsHtml() {
    const items = String(t(stepsKey())).split('|').map(s => s.trim()).filter(Boolean);
    return `<p class="install-steps-lead">${_esc(t('install.steps_lead'))}</p>`
      + `<ol class="install-steps">${items.map(s => `<li>${_esc(s)}</li>`).join('')}</ol>`;
  }

  function _render() {
    const el = _el();
    const native = !!_deferred;
    const steps = !native && (_mode === 'manual' || _expanded);
    const b = (act, label, cls) => `<button type="button" class="${cls}" data-install="${act}">${_esc(label)}</button>`;
    const main = native ? b('native', t('install.btn_install'), 'install-btn-main')
      : (steps ? '' : b('steps', t('install.btn_how'), 'install-btn-main'));
    const actions = _mode === 'auto'
      ? main
        + `<div class="install-secondary">${b('later', t('install.btn_later'), 'install-btn-link')}${b('never', t('install.btn_never'), 'install-btn-link')}</div>`
      : main + b('close', t('install.btn_close'), 'install-btn-link');
    el.dataset.expanded = steps ? '1' : '0';
    el.innerHTML = `<button type="button" class="install-close" data-install="${_mode === 'auto' ? 'later' : 'close'}" aria-label="${_esc(t('install.btn_close'))}">✕</button>`
      + `<div class="install-head"><span class="install-icon" aria-hidden="true">⛏</span>`
      + `<h2 id="install-card-title">${_esc(t('install.title'))}</h2></div>`
      + `<p id="install-card-text">${_esc(t('install.text'))}</p>`
      + (steps ? _stepsHtml() + `<p class="install-note">${_esc(t('install.note'))}</p>` : '')
      + `<div class="install-actions">${actions}</div>`;
  }

  function _open(mode) {
    _mode = mode;
    _expanded = false;
    _render();
    const el = _el();
    _lastFocus = document.activeElement;
    el.hidden = false;
    el.dataset.mode = mode;
    el.dataset.native = _deferred ? '1' : '0';
    el.dataset.platform = platform();
    // Invitation automatique : pas de vol du focus (le joueur est peut-être en train de creuser)
    if (mode === 'manual') el.querySelector('.install-btn-main, .install-btn-link')?.focus({ preventScroll: true });
  }

  /** Ouverture depuis l'Aide (chemin permanent), même après « Ne plus me le proposer ». */
  function openManual() { _open('manual'); }

  function hide() {
    const el = $('install-card');
    if (!el || el.hidden) return;
    el.hidden = true;
    _mode = null;
    if (_lastFocus && _lastFocus.isConnected && typeof _lastFocus.focus === 'function' && el.contains(document.activeElement)) {
      _lastFocus.focus({ preventScroll: true });
    }
  }

  const isOpen = () => { const el = $('install-card'); return !!el && !el.hidden; };

  function _dismiss(kind) {
    if (_mode === 'auto') {
      if (kind === 'never') _set({ never: true });
      else _set({ snoozeUntil: Date.now() + _cfg.snoozeDays * DAY });
    }
    hide();
  }

  async function _native() {
    const ev = _deferred;
    if (!ev) { _render(); return; }   // prompt plus disponible : instructions à la place, jamais un bouton inerte
    _deferred = null;                 // un événement ne peut servir qu'une fois
    hide();
    try {
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice?.outcome === 'accepted') _set({ accepted: Date.now() });   // l'installation est confirmée par appinstalled
      else _set({ snoozeUntil: Date.now() + _cfg.snoozeDays * DAY });
    } catch (_) { /* prompt refusé par le navigateur : rien n'est affirmé */ }
  }

  function _onClick(e) {
    const btn = e.target.closest?.('[data-install]');
    if (!btn) return;
    const act = btn.dataset.install;
    if (act === 'native') _native();
    else if (act === 'steps') { _expanded = true; _render(); const ol = $('install-card').querySelector('.install-steps'); if (ol) { ol.setAttribute('tabindex', '-1'); ol.focus({ preventScroll: true }); } }
    else _dismiss(act === 'never' ? 'never' : 'later');
  }

  // ── Entrée permanente dans l'Aide ─────────────────────────────────────────

  /** Disponible ? smartphone hors application installée, ou ordinateur avec prompt natif. */
  const helpAvailable = () => !isStandalone() && (isMobile() || !!_deferred);

  function helpEntryHtml() {
    if (!helpAvailable()) return '';
    return `<div class="install-help" role="group" aria-labelledby="install-help-title">`
      + `<p id="install-help-title" class="tuto-help-title"><span aria-hidden="true">📲</span> ${_esc(t('install.help_title'))}</p>`
      + `<p class="install-help-text">${_esc(t('install.help_text'))}</p>`
      + `<button type="button" class="tuto-help-btn is-main" data-install-help="1">${_esc(t('install.help_btn'))}</button></div>`;
  }

  function onHelpClick(e, closeHelp) {
    if (!e.target.closest?.('[data-install-help]')) return false;
    closeHelp?.();
    openManual();
    return true;
  }

  // ── Événements du navigateur ──────────────────────────────────────────────

  function _listen() {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();   // pas de mini-barre automatique : Dig propose au bon moment
      _deferred = e;
      if (isOpen()) { _render(); $('install-card').dataset.native = '1'; }
    });
    window.addEventListener('appinstalled', () => {
      _deferred = null;
      _set({ installed: Date.now() });
      hide();
      _hooks.toast(t('install.installed_toast'));
    });
  }

  function init() {
    if (isStandalone()) _set({ installed: _get().installed || Date.now() });   // lancé depuis l'écran d'accueil
    if (typeof I18n !== 'undefined') I18n.onLangChange(() => { if (isOpen()) _render(); });
  }

  _listen();   // dès le chargement du script : beforeinstallprompt peut arriver avant DOMContentLoaded

  return { init, configure, hooks, platform, isMobile, isStandalone, due, onBlock, openManual, hide, isOpen,
    stepsKey, helpAvailable, helpEntryHtml, onHelpClick, KEY, DEFAULTS, MIN_SESSION_BLOCKS,
    hasNativePrompt: () => !!_deferred };
})();

if (typeof module !== 'undefined') module.exports = DigInstall;
