/**
 * guestProgress.js — Partie invitée : copie de secours et grande fenêtre « Sauvegardez votre progression » (#95).
 * Dépend de : GameState, I18n (t), escapeHtml.
 *
 * 1. Copie de secours (localStorage `dig_guest_backup_v1`) : prise juste AVANT une inscription ou une
 *    connexion, quand la partie de l'invité a déjà une progression. Elle n'est effacée qu'après la
 *    confirmation du serveur (transfert écrit et journalisé) ; sinon elle reste sur l'appareil et la
 *    partie invitée est reprise à la déconnexion. `transferId` est stable : un renvoi (double envoi,
 *    F5, réseau) est reconnu par le serveur et n'écrit rien deux fois.
 * 2. Grande fenêtre de rappel : après N blocs cassés sans compte (réglage admin, défaut 20), puis tous
 *    les M blocs (défaut 60) après « Continuer sans compte ». Jamais pendant le tutoriel, une autre
 *    fenêtre ou hors de l'écran de minage ; valeurs lues dans la partie réellement sauvegardée.
 *    La même fenêtre confirme ensuite « Compte créé — progression sauvegardée » (après réponse du
 *    serveur seulement) ou explique pourquoi la partie invitée est restée sur l'appareil.
 */
const DigGuest = (() => {
  const BACKUP_KEY = 'dig_guest_backup_v1';
  const REMIND_KEY = 'dig_guest_reminder_v1';
  const DEFAULTS = { firstBlocks: 20, everyBlocks: 60 };

  let _cfg = { ...DEFAULTS };
  let _hooks = { canShow: () => true, onRegister: () => {} };
  let _open = false;
  let _lastFocus = null;

  const _get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } };
  const _set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } };
  const _del = k => { try { localStorage.removeItem(k); } catch (_) { /* stockage indisponible */ } };

  // ── Progression et copie de secours ─────────────────────────────────────────

  /** Une partie mérite d'être gardée : au moins un bloc cassé, un mètre descendu ou une ressource. */
  function hasProgress(d) {
    if (!d || typeof d !== 'object') return false;
    return (d.stats?.blocksDestroyed ?? 0) > 0 || (d.depth ?? 1) > 1 || (d.coins ?? 0) > 0
      || (d.gems ?? 0) > 0 || (d.relicFragments ?? 0) > 0;
  }

  function _newId() {
    try { if (crypto?.randomUUID) return crypto.randomUUID(); } catch (_) { /* contexte non sécurisé */ }
    return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }

  /** Copie de secours de la partie invitée (sauvegarde sérialisée) ; transferId conservé d'une fois à l'autre. */
  function snapshot(data) {
    if (!hasProgress(data)) return backup();
    const prev = backup();
    const b = { v: 1, transferId: prev?.transferId || _newId(), savedAt: Date.now(), data };
    return _set(BACKUP_KEY, b) ? b : { ...b, unsaved: true };
  }

  function backup() {
    const b = _get(BACKUP_KEY);
    return b && b.v === 1 && b.data && typeof b.transferId === 'string' ? b : null;
  }

  function clearBackup() { _del(BACKUP_KEY); }

  /** Chiffres affichés, lus dans une sauvegarde (jamais estimés). */
  function values(d) {
    return {
      coins: typeof GameState !== 'undefined' ? GameState.walletFromSave(d).cents / 100 : Math.round(Number(d?.coins ?? 0) * 100) / 100, depth: d?.depth ?? 1, pickaxeLevel: d?.pickaxeLevel ?? 1,
      gems: d?.gems ?? 0, fragments: d?.relicFragments ?? d?.fragments ?? 0, blocks: d?.stats?.blocksDestroyed ?? d?.blocks ?? 0,
    };
  }

  // ── Rappel espacé ──────────────────────────────────────────────────────────

  function configure(cfg) {
    if (!cfg || typeof cfg !== 'object') return;
    const n = (v, d, min) => (Number.isSafeInteger(v) && v >= min ? v : d);
    _cfg = { firstBlocks: n(cfg.firstBlocks, DEFAULTS.firstBlocks, 0), everyBlocks: n(cfg.everyBlocks, DEFAULTS.everyBlocks, 10) };
  }

  function hooks(h) { _hooks = { ..._hooks, ...h }; }

  /** Le rappel est-il dû pour ce nombre de blocs cassés ? (première fois, puis espacé) */
  function due(blocks, state = _get(REMIND_KEY)) {
    if (!_cfg.firstBlocks || blocks < _cfg.firstBlocks) return false;
    if (!state || !Number.isSafeInteger(state.atBlocks)) return true;
    return blocks >= state.atBlocks + _cfg.everyBlocks;
  }

  /**
   * Rappel « réglé » pour cette visite (#96) : désactivé, ou déjà montré lors d'une visite précédente
   * (avant `since`) et pas de nouveau dû. Sert à ne proposer l'installation qu'après lui.
   */
  function settled(blocks, since) {
    if (!_cfg.firstBlocks) return true;
    const s = _get(REMIND_KEY);
    if (!s || !Number.isFinite(s.at) || s.at >= since) return false;
    return !due(blocks, s);
  }

  /** Appelé après chaque bloc cassé par un invité : ouvre la fenêtre si elle est due et sans gêner. */
  function onBlock(saveData) {
    if (_open) return false;
    const blocks = saveData?.stats?.blocksDestroyed ?? 0;
    if (!due(blocks)) return false;
    if (!_hooks.canShow()) return false;   // tutoriel, autre fenêtre, autre vue : au bloc suivant
    const prev = _get(REMIND_KEY);
    _set(REMIND_KEY, { atBlocks: blocks, shown: (prev?.shown ?? 0) + 1, at: Date.now() });
    show('remind', values(saveData));
    return true;
  }

  // ── Fenêtre ─────────────────────────────────────────────────────────────────

  function _fmt(n) {
    try { return Number(n).toLocaleString(typeof I18n !== 'undefined' ? I18n.getCurrent() : undefined); } catch (_) { return String(n); }
  }

  function _cards(v) {
    const items = [
      ['🪙', t('guest.v_coins'), typeof NumFmt !== 'undefined' ? NumFmt.coinsExact(Math.round(v.coins * 100)) : _fmt(v.coins)],
      ['⛏', t('guest.v_depth'), t('stats.depth_val', { n: _fmt(v.depth) })],
      ['⚒️', t('guest.v_pickaxe'), t('guest.v_level', { n: _fmt(v.pickaxeLevel) })],
      ['🧱', t('guest.v_blocks'), _fmt(v.blocks)],
    ];
    if (v.gems > 0) items.push(['💎', t('guest.v_gems'), _fmt(v.gems)]);
    if (v.fragments > 0) items.push(['🔮', t('guest.v_fragments'), _fmt(v.fragments)]);
    return items.map(([icon, label, val]) => `<div class="guest-card"><span class="guest-card-icon" aria-hidden="true">${icon}</span>`
      + `<strong class="guest-card-value">${escapeHtml(val)}</strong><span class="guest-card-label">${escapeHtml(label)}</span></div>`).join('');
  }

  const MODES = {
    remind: { icon: '💾', title: 'guest.remind_title', text: 'guest.remind_text', lead: 'guest.remind_lead', note: 'guest.remind_note',
      primary: 'guest.btn_register', secondary: 'guest.btn_continue' },
    saved:  { icon: '✅', title: 'guest.saved_title', text: 'guest.saved_text', lead: 'guest.saved_lead', note: 'guest.saved_note', primary: 'guest.btn_play' },
    kept:   { icon: '🗂️', title: 'guest.kept_title', text: 'guest.kept_text', lead: 'guest.kept_lead', primary: 'guest.btn_ok' },
    failed: { icon: '⚠️', title: 'guest.failed_title', text: 'guest.failed_text', lead: 'guest.kept_lead', primary: 'guest.btn_ok' },
  };

  function show(mode, v) {
    const m = MODES[mode];
    const modal = document.getElementById('guest-modal');
    if (!m || !modal) return false;
    document.getElementById('guest-modal-icon').textContent = m.icon;
    document.getElementById('guest-modal-title').textContent = t(m.title);
    document.getElementById('guest-modal-text').textContent = t(m.text);
    document.getElementById('guest-modal-lead').textContent = t(m.lead);
    document.getElementById('guest-modal-cards').innerHTML = _cards(v);
    const note = document.getElementById('guest-modal-note');
    note.textContent = m.note ? t(m.note) : '';
    note.hidden = !m.note;
    const primary = document.getElementById('btn-guest-primary');
    const secondary = document.getElementById('btn-guest-secondary');
    primary.textContent = t(m.primary);
    secondary.hidden = !m.secondary;
    if (m.secondary) secondary.textContent = t(m.secondary);
    modal.dataset.mode = mode;
    _lastFocus = document.activeElement;
    modal.hidden = false;
    _open = true;
    primary.focus();
    return true;
  }

  function close() {
    const modal = document.getElementById('guest-modal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    _open = false;
    if (_lastFocus && typeof _lastFocus.focus === 'function' && _lastFocus.isConnected) _lastFocus.focus();
  }

  function isOpen() { return _open; }

  function init() {
    const modal = document.getElementById('guest-modal');
    if (!modal) return;
    document.getElementById('btn-guest-primary').addEventListener('click', () => {
      const mode = modal.dataset.mode;
      close();
      if (mode === 'remind') _hooks.onRegister();
    });
    document.getElementById('btn-guest-secondary').addEventListener('click', close);   // « Continuer sans compte »
    modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;   // focus gardé dans la fenêtre
      const f = [...modal.querySelectorAll('button:not([hidden])')];
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
  }

  return { init, configure, hooks, hasProgress, snapshot, backup, clearBackup, values, due, settled, onBlock, show, close, isOpen,
    BACKUP_KEY, REMIND_KEY };
})();

if (typeof module !== 'undefined') module.exports = DigGuest;
