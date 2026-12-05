/**
 * referral.js — Parrainage bêta (#99), côté navigateur.
 *
 * - Lien d'un ami `/?ref=<code>` : le code est retiré de l'adresse et gardé sur l'appareil
 *   (localStorage, 30 jours) pour survivre à F5, à la navigation, à la partie invitée (#95) et au
 *   formulaire. Dernier lien ouvert = celui qui compte (politique décidée pour #99). Il est oublié
 *   dès qu'un compte est créé (l'attribution est faite par le serveur, une seule fois, jamais réécrite).
 * - Aucune information sur le parrain n'est demandée ni affichée : seulement « lien valable ».
 * - Le code n'est envoyé qu'avec l'inscription (POST /api/register, champ `refCode`).
 */
const DigReferral = (() => {
  const KEY = 'dig_ref';
  const TTL_MS = 30 * 86400000;
  const CODE_RE = /^[a-z2-9]{10}$/;
  let _state = null;          // 'valid' | 'invalid' | null (inconnu)
  let _fresh = false;         // lien ouvert à l'instant (accueil à afficher une fois)

  const _ls = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
    del() { try { localStorage.removeItem(KEY); } catch { /* stockage indisponible */ } },
  };

  function _capture() {
    let params;
    try { params = new URLSearchParams(location.search); } catch { return; }
    const raw = params.get('ref');
    if (raw === null) return;
    params.delete('ref');
    const q = params.toString();
    try { history.replaceState(null, '', location.pathname + (q ? `?${q}` : '') + location.hash); } catch { /* ignoré */ }
    const code = String(raw).trim().toLowerCase();
    if (!CODE_RE.test(code)) return;
    _ls.set({ code, at: Date.now() });
    _fresh = true;
  }

  /** Code du lien reçu (encore valable sur l'appareil), ou null. */
  function pending() {
    const v = _ls.get();
    if (!v || typeof v.code !== 'string' || !CODE_RE.test(v.code)) return null;
    if (!Number.isFinite(v.at) || Date.now() - v.at > TTL_MS) { _ls.del(); return null; }
    if (_state === 'invalid') return null;
    return v.code;
  }

  /** Compte créé (ou lien refusé) : le lien est oublié. */
  function clear() { _ls.del(); _state = null; _fresh = false; }

  /** Vérifie le lien auprès du serveur (aucune donnée du parrain renvoyée). */
  async function check() {
    const code = pending();
    if (!code) return null;
    try {
      const r = await fetch(`/api/referral/${encodeURIComponent(code)}`, { cache: 'no-store' });
      if (r.ok) {
        const d = await r.json();
        _state = d.valid ? 'valid' : 'invalid';
        if (!d.valid) _ls.del();
      }
    } catch { /* hors ligne : le serveur tranchera à l'inscription */ }
    return _state;
  }

  /** Lien d'un ami ouvert à l'instant et valable : accueil à afficher une seule fois. */
  function takeWelcome() {
    if (!_fresh || _state !== 'valid') return false;
    _fresh = false;
    return true;
  }

  /** Message au-dessus du formulaire d'inscription (lien valable), sinon chaîne vide. */
  function noticeHtml() {
    if (!pending() || _state !== 'valid') return '';
    return `<p class="beta-invite beta-invite--ok referral-notice" role="status">${t('referral.form_notice')}</p>`;
  }

  _capture();
  return { pending, clear, check, takeWelcome, noticeHtml, CODE_RE };
})();
