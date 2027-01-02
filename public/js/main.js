/**
 * main.js
 * Point d'entrée : DOM, événements, rendu.
 * Dépend de : GameState, Blocks, Upgrades, Collection, Daily, Monetization, Save
 */

// ── Références DOM fixes ────────────────────────────────────────────────────
const elCoins        = document.getElementById('stat-coins');
const elGems         = document.getElementById('stat-gems');
const elDepth        = document.getElementById('stat-depth');
const elPickaxe      = document.getElementById('stat-pickaxe');
const elDamage       = document.getElementById('stat-damage');
const elBlock        = document.getElementById('block');
const elBlockIcon    = document.getElementById('block-icon');
const elBlockName    = document.getElementById('block-name');
const elBlockRarity  = document.getElementById('block-rarity');
const elBlockReward  = document.getElementById('block-reward');
const elFestiveHint  = document.getElementById('festive-hint');   // bloc festif (#103), sous la rangée de synthèse (#156)
const elHpBar        = document.getElementById('hp-bar');
const elHpText       = document.getElementById('hp-text');
const elUpgradesList = document.getElementById('upgrades-list');
const elSaveToast    = document.getElementById('save-toast');
const elBoostBanner  = document.getElementById('boost-banner');
const elBoostText    = document.getElementById('boost-text');
const elBoostTimer   = document.getElementById('boost-timer');
const elRelics       = document.getElementById('stat-relics');

// ── État interne ─────────────────────────────────────────────────────────────
let blockAnimating = false;
/** Filets des animations du bloc (0,35 s casse, 0,4 s apparition, style.css) — #64. */
const BLOCK_BREAK_FALLBACK_MS = 600;
const BLOCK_SPAWN_FALLBACK_MS = 700;
let toastTimer     = null;
let _collTab = 'week';         // vue affichée dans Collection (#114) : 'week' | 'events' | 'creatures' | 'inventory' | 'trades'
let _upgTab  = 'upgrades';     // vue affichée dans Amélios (#187) : 'upgrades' | 'relics'
let _villageBack   = 'dig';   // onglet à rouvrir en quittant Mon village (#136)
let _previousView  = 'dig';   // vue à restaurer quand on ferme le profil ou les paramètres
let _account              = null;    // { id, username, email, emailVerified } si connecté, null sinon
// Tutoriel de première partie (#79) : partie neuve à l'ouverture ; sauvegarde du compte reprise depuis
let _tutoFresh            = false;
let _tutoCloudAdopted     = false;
let _tutoBooted           = false;
let _antibotRecipe        = false;   // recette autoclicker (#25) : coffres récupérés seuls, ce compte seulement
let _accountTab           = 'login'; // onglet actif : login | register | forgot | reset (#28)
let _mailEnabled          = false;   // e-mails de compte disponibles côté serveur (#28)
let _resetToken           = null;    // jeton du lien « mot de passe oublié » ouvert (#28)
let _social               = null;    // connexion Google (#28) : null = désactivée côté serveur
let _socialResult         = null;    // résultat du retour Google (?social=…), lu au chargement
let _discordStatus        = null;    // compte Discord lié (#104) : { available, reason, linked, rule, bonus, pendingFragments }
let _xStatus              = null;    // compte X lié (#51) : { available, linked, reward } ou null
const SOCIAL_SEEN_KEY     = 'dig.socialLinked'; // un compte Google a été lié sur cet appareil
let _hasShownGuestWarning = false;   // avertissement affiché une seule fois par session
let _seasonCpsLimit       = 8;       // seuil CPS récupéré depuis le serveur
// Règle des blocs mixtes (#118, réglage admin manual_block_rule) : 'last_hit' (défaut) = le coup qui détruit
// décide ; 'any_hit' = un bloc touché par au moins un coup manuel non suspect compte comme manuel même si
// l'Auto-Dig le termine. Avant la réponse du serveur : règle par défaut (comportement historique).
let _manualBlockRule      = 'last_hit';
// Limiteur de frappes (#74) : au-delà d'une cadence humaine soutenue, un coup ne fait aucun dégât
let _hitRate  = 12;                   // coups/s soutenus (config serveur manual_hit_rate)
let _hitBurst = 36;                   // rafale tolérée (config serveur manual_hit_burst)
let _hitTokens = _hitBurst;
let _hitLastMs = 0;
let _hitFloatMs = 0;

// ── Version / cache busting ───────────────────────────────────────────────────
let _updateCheckLast = 0; // Timestamp du dernier check de version (ms)

async function _checkForUpdate() {
  try {
    const r = await fetch('/api/version', { cache: 'no-store' });
    if (!r.ok) return;
    const { version } = await r.json();
    if (version && version !== window.APP_VERSION) {
      const el = document.getElementById('update-banner');
      if (el) {
        const textEl = document.getElementById('update-banner-text');
        const btnEl  = document.getElementById('update-banner-btn');
        if (textEl) textEl.textContent = t('ui.update_available');
        if (btnEl)  btnEl.textContent  = t('ui.update_reload');
        el.removeAttribute('hidden');
      }
    }
  } catch (_) {}
}

/** Vérifie la version au plus toutes les 5 min (force = au chargement). */
function _maybeCheckForUpdate(force = false) {
  const now = Date.now();
  if (force || now - _updateCheckLast > 5 * 60 * 1000) {
    _updateCheckLast = now;
    _checkForUpdate();
  }
}

// Au retour sur la page (focus ordinateur, application ramenée au premier plan sur mobile)
window.addEventListener('focus', () => _maybeCheckForUpdate());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') _maybeCheckForUpdate();
});

// ── PWA : service worker (#21) ────────────────────────────────────────────────
// Met en cache les fichiers statiques versionnés (?v=) et la page d'accueil pour
// un lancement hors ligne ; l'API n'est jamais interceptée (voir public/sw.js).
function _registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
}

// ── Anti-autoclicker ──────────────────────────────────────────────────────────
const _clickLog        = [];           // Timestamps récents (fenêtre glissante 3 s) pour le CPS
const _clickTimestamps = [];           // Derniers N timestamps pour détecter la régularité
const _TS_BUF          = 25;           // Taille du buffer d'intervalles
let   _lastClickMs     = 0;            // Timestamp du dernier clic manuel

/** Enregistre le timestamp du clic courant pour le calcul de régularité. */
function _recordClickTs() {
  const now = Date.now();
  _clickTimestamps.push(now);
  if (_clickTimestamps.length > _TS_BUF) _clickTimestamps.shift();
  _lastClickMs = now;
}

/**
 * Calcule un score de régularité des intervalles entre clics (0 = humain, 1 = robotique).
 * Méthode : coefficient de variation (CV) des intervalles valides (<2 s).
 * CV faible → rythme très régulier → suspect.
 */
function _computeRegularityScore() {
  if (_clickTimestamps.length < 9) return 0;   // pas assez de données
  const intervals = [];
  for (let i = 1; i < _clickTimestamps.length; i++) {
    const gap = _clickTimestamps[i] - _clickTimestamps[i - 1];
    if (gap > 0 && gap < 2000) intervals.push(gap);   // ignorer les pauses longues
  }
  if (intervals.length < 5) return 0;
  const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  if (mean <= 0) return 0;
  const variance = intervals.reduce((s, v) => s + (v - mean) ** 2, 0) / intervals.length;
  const cv = Math.sqrt(variance) / mean;  // 0 = parfaitement régulier, >0.25 = variation humaine normale
  return Math.max(0, Math.min(1, 1 - cv / 0.25));
}

// ── Télémétrie anti-bot (#25) ─────────────────────────────────────────────────
// Résumé des clics depuis le dernier envoi cloud, joint à la sauvegarde : nombre de clics,
// histogramme des intervalles (8 classes), clics générés par script (isTrusted = false),
// type de pointeur, régularité (CV). Aucun horodatage brut ni donnée personnelle ; le serveur
// n'en tire que des indices journalisés, jamais une sanction.
const _TELE_BOUNDS = [40, 60, 80, 100, 150, 250, 500]; // ms : <40, <60, … , ≥500
const _tele = { n: 0, h: [0, 0, 0, 0, 0, 0, 0, 0], u: 0, x: 0, p: { m: 0, t: 0, k: 0, o: 0 }, s1: 0, s2: 0, c: 0, last: 0 };

/** Enregistre un coup de pioche manuel (ev : événement d'origine, absent = appel par script). */
function _teleRecord(ev) {
  const now = performance.now();
  _tele.n++;
  if (!ev || ev.isTrusted === false) _tele.u++;
  const kind = !ev ? 'o'
    : (ev.type === 'touchstart' || ev.pointerType === 'touch') ? 't'
    : ev.type === 'keydown' ? 'k'
    : ev.type === 'click' ? 'm' : 'o';
  _tele.p[kind]++;
  _fastRecord(ev, kind, now);
  _extRecordHit();
  if (_tele.last) {
    const gap = now - _tele.last;
    let i = 0;
    while (i < _TELE_BOUNDS.length && gap >= _TELE_BOUNDS[i]) i++;
    _tele.h[i]++;
    if (gap < 2000) { _tele.s1 += gap; _tele.s2 += gap * gap; _tele.c++; }
  }
  _tele.last = now;
}

// ── Détection rapide des autoclickers (#91) ───────────────────────────────────
// Par fenêtre de sauvegarde : intervalles entre coups (régularité par classes de 4 ms), plus longue
// série de coups aux mêmes coordonnées exactes (souris ou tactile ; clavier exclu), coups de souris
// sans déplacement réel du pointeur depuis le coup précédent. Indices pour le serveur, jamais une
// sanction à eux seuls (server/autoclickDetector.js).
const _FAST_BIN_MS = 4;
const _fast = { iv: [], run: 0, sp: 0, key: null, mc: 0, mm: 0, still: 0, moved: true, mx: null, my: null, last: 0 };
let _samePixelSync = 25;   // série au même pixel qui déclenche un envoi immédiat (config serveur)
let _fastSyncAt = 0;
// Horloge volontairement grossière (protection anti-empreinte) : régularité non mesurable
const _coarseTimer = (() => {
  const a = performance.now();
  let b = a;
  for (let i = 0; b === a && i < 1e6; i++) b = performance.now();
  return b - a >= 2;
})();

// Déplacement réel uniquement : le navigateur peut émettre un mousemove sans bouger (contenu animé)
window.addEventListener('mousemove', e => {
  if (_fast.mx === null || e.screenX !== _fast.mx || e.screenY !== _fast.my) _fast.moved = true;
}, { passive: true });

function _fastRecord(ev, kind, now) {
  if (_fast.last && now - _fast.last < 2000 && _fast.iv.length < 1000) _fast.iv.push(now - _fast.last);
  _fast.last = now;
  const pt = kind === 't' ? (ev.touches?.[0] ?? ev.changedTouches?.[0]) : kind === 'm' ? ev : null;
  if (!pt) { _fast.run = 0; _fast.key = null; return; }
  const key = `${pt.clientX}:${pt.clientY}`;
  _fast.run = key === _fast.key ? _fast.run + 1 : 1;
  _fast.key = key;
  if (_fast.run > _fast.sp) _fast.sp = _fast.run;
  _fast.mc++;
  if (kind === 'm') {
    _fast.mm++;
    if (!_fast.moved) _fast.still++;
    _fast.moved = false;
    _fast.mx = ev.screenX;
    _fast.my = ev.screenY;
  }
  // Seuil atteint : la sauvegarde part tout de suite (vérification en quelques secondes)
  if (_samePixelSync > 0 && _fast.run === _samePixelSync && now - _fastSyncAt > 5000) {
    _fastSyncAt = now;
    setTimeout(() => _syncToCloud(), 0);
  }
}

/**
 * Vérification ou suspension affichée : toutes les mesures repartent de zéro. La plus longue série
 * (sp) aussi : sinon l'ancienne série de l'autoclicker resurgissait dans la 1ʳᵉ fenêtre de clics
 * humains après la suspension (#91, journaux du 10/11 : 158 clics « au même pixel » à la reprise).
 */
function _fastReset() {
  _fast.run = 0;
  _fast.sp = 0;
  _fast.key = null;
  _fast.iv.length = 0;
  _fast.mc = 0;
  _fast.mm = 0;
  _fast.still = 0;
  _fast.last = 0;
}

function _fastStats() {
  const iv = _fast.iv;
  const k = iv.length;
  let t3 = null;
  let med = null;
  let mad = null;
  if (k) {
    med = [...iv].sort((a, b) => a - b)[k >> 1];
    mad = iv.map(g => Math.abs(g - med)).sort((a, b) => a - b)[k >> 1];
    const bins = new Map();
    for (const g of iv) { const b = Math.floor(g / _FAST_BIN_MS); bins.set(b, (bins.get(b) || 0) + 1); }
    const top = [...bins.values()].sort((a, b) => b - a);
    t3 = (top[0] + (top[1] || 0) + (top[2] || 0)) / k;
  }
  return {
    k, t3: t3 === null ? null : Math.round(t3 * 1000) / 1000, med: med === null ? null : Math.round(med * 10) / 10,
    mad: mad === null ? null : Math.round(mad * 10) / 10,
    coarse: _coarseTimer ? 1 : 0, sp: _fast.sp, run: _fast.run, mc: _fast.mc, mm: _fast.mm, still: _fast.still,
  };
}

function _fastConsume(f) {
  _fast.iv.splice(0, f.k);
  _fast.mc = Math.max(0, _fast.mc - f.mc);
  _fast.mm = Math.max(0, _fast.mm - f.mm);
  _fast.still = Math.max(0, _fast.still - f.still);
  _fast.sp = _fast.run;
}

// ── Signatures d'extensions d'autoclic (#92) ──────────────────────────────────
// Liste fournie par le serveur, vide par défaut (toutes les signatures sont OFF) : rien n'est vérifié.
// Sinon : trace d'installation au chargement et à chaque envoi, indicateur d'activité à chaque coup.
let _extSigs = [];
let _extKey = '';
const _extActive = {};

function _extRecordHit() {
  for (const s of _extSigs) if (s.probe?.active && window.DigExtProbe?.active(s.probe)) _extActive[s.id] = (_extActive[s.id] || 0) + 1;
}

/** { [id]: { i, a } } pour la sauvegarde (undefined si aucune signature activée). */
function _extSnapshot() {
  if (!_extSigs.length || !window.DigExtProbe) return undefined;
  const out = {};
  for (const s of _extSigs) out[s.id] = { i: DigExtProbe.installed(s.probe) ? 1 : 0, a: _extActive[s.id] || 0 };
  _extApplyBlock(out);
  return out;
}

// Règle du propriétaire du 10/11 (#92) : signature prouvée détectée (installée OU indicateur actif)
// → minage manuel bloqué tant qu'elle est présente, sans sanction ; reprise dès qu'elle disparaît.
const _EXT_BLOCK_RECHECK_MS = 2000;
const _EXT_BLOCK_REPORT_MS  = 30_000;
let _extBlockCheckedAt = 0;
let _extBlockReportedAt = 0;
const _EXT_BLOCKED_KEY = 'dig_ext_blocked';

/** Mesure les signatures bloquantes (ou réutilise `res`) et met la fenêtre de blocage à jour. */
function _extApplyBlock(res) {
  if (typeof AntibotGate === 'undefined' || !window.DigExtProbe) return [];
  const found = [];
  for (const s of _extSigs) {
    if (!s.block) continue;
    const r = res?.[s.id];
    const hit = r ? !!r.i || DigExtProbe.active(s.probe) : DigExtProbe.installed(s.probe) || DigExtProbe.active(s.probe);
    if (hit) found.push(s.name || s.id);
  }
  _extBlockCheckedAt = performance.now();
  AntibotGate.setExt(found.length ? { names: found } : null);
  // Souvenir du blocage (onglet) : le chargement suivant (après « Recharger la page ») est une reprise
  try { if (found.length) sessionStorage.setItem(_EXT_BLOCKED_KEY, '1'); } catch (_) { /* stockage indisponible */ }
  return found;
}

/** Coup sur le bloc pendant un blocage : nouvelle mesure au plus toutes les 2 s (reprise sans attendre). */
function _extBlockStillOn() {
  if (!AntibotGate.extBlocked()) return false;
  if (performance.now() - _extBlockCheckedAt >= _EXT_BLOCK_RECHECK_MS) _extApplyBlock();
  return AntibotGate.extBlocked();
}

/** Coups refusés pendant le blocage : l'activité de l'extension reste journalisée (au plus toutes les 30 s). */
function _extReportBlockedHits() {
  const now = performance.now();
  if (now - _extBlockReportedAt < _EXT_BLOCK_REPORT_MS || !_extSigs.length || !window.DigExtProbe) return;
  _extBlockReportedAt = now;
  const results = {};
  for (const s of _extSigs) results[s.id] = { i: DigExtProbe.installed(s.probe) ? 1 : 0, a: _extActive[s.id] || 0 };
  _apiFetch('POST', '/api/me/antibot/ext', { results }).then(({ ok }) => { if (ok) _extConsume(results); }).catch(() => {});
}

/** « J'ai désactivé l'extension » : nouvelle mesure, journalisée ; true si la trace est encore là. */
async function _extRecheck() {
  if (!_extSigs.length || !window.DigExtProbe) { AntibotGate.setExt(null); return false; }
  const results = {};
  for (const s of _extSigs) results[s.id] = { i: DigExtProbe.installed(s.probe) ? 1 : 0, a: 0 };
  const still = _extApplyBlock(results).length > 0;
  if (!still) try { sessionStorage.removeItem(_EXT_BLOCKED_KEY); } catch (_) { /* stockage indisponible */ }
  _apiFetch('POST', '/api/me/antibot/ext', { results, source: 'recheck' }).catch(() => {});
  return still;
}

function _extConsume(e) {
  if (!e) return;
  for (const [id, r] of Object.entries(e)) _extActive[id] = Math.max(0, (_extActive[id] || 0) - (r.a || 0));
}

/** Nouvelle liste du serveur : vérification immédiate ; un compte de test voit le résultat (message d'essai, comme le panel). */
async function _applyExtSignatures(list) {
  _extSigs = Array.isArray(list) ? list.filter(s => s && typeof s.id === 'string' && s.probe) : [];
  const key = _extSigs.map(s => `${s.id}${s.block ? ':b' : ''}`).join(',');
  if (key === _extKey) return;
  _extKey = key;
  if (!_extSigs.length || !window.DigExtProbe) { if (typeof AntibotGate !== 'undefined') AntibotGate.setExt(null); return; }   // liste non vide = compte connecté (serveur)
  const results = {};
  for (const s of _extSigs) results[s.id] = { i: DigExtProbe.installed(s.probe) ? 1 : 0, a: 0 };
  let wasBlocked = false;
  try { wasBlocked = sessionStorage.getItem(_EXT_BLOCKED_KEY) === '1'; sessionStorage.removeItem(_EXT_BLOCKED_KEY); } catch (_) { /* stockage indisponible */ }
  _extApplyBlock(results);
  try {
    const { ok, data } = await _apiFetch('POST', '/api/me/antibot/ext', { results, ...(wasBlocked ? { source: 'recheck' } : {}) });
    if (!ok || !Array.isArray(data?.test)) return;
    data.test.forEach((r, i) => setTimeout(() => showAchievement('🧪',
      `Essai anti-bot : ${r.name} — ${r.installed ? 'DÉTECTÉE (installée et active sur ce site)' : 'non détectée'}`, r.installed ? 'warning' : 'info'), i * 800));
  } catch { /* hors ligne : l'envoi suivant portera la mesure */ }
}

/** Résumé à envoyer (null si aucun clic depuis le dernier envoi réussi). */
function _teleSnapshot() {
  if (_tele.n === 0) return null;
  const mean = _tele.c ? _tele.s1 / _tele.c : 0;
  const cv   = _tele.c >= 5 && mean > 0 ? Math.sqrt(Math.max(0, _tele.s2 / _tele.c - mean * mean)) / mean : null;
  const e = _extSnapshot();
  return {
    v: 2, n: _tele.n, h: [..._tele.h], u: _tele.u, x: _tele.x, p: { ..._tele.p }, f: _fastStats(), ...(e ? { e } : {}),
    ...(cv === null ? {} : { cv: Math.round(cv * 1000) / 1000 }),
    _s: { s1: _tele.s1, s2: _tele.s2, c: _tele.c },
  };
}

/** Retire du cumul ce qui a été reçu par le serveur. */
function _teleConsume(snap) {
  if (!snap) return;
  _tele.n = Math.max(0, _tele.n - snap.n);
  _tele.u = Math.max(0, _tele.u - snap.u);
  _tele.x = Math.max(0, _tele.x - (snap.x || 0));
  snap.h.forEach((v, i) => { _tele.h[i] = Math.max(0, _tele.h[i] - v); });
  for (const k of Object.keys(_tele.p)) _tele.p[k] = Math.max(0, _tele.p[k] - snap.p[k]);
  _tele.s1 = Math.max(0, _tele.s1 - snap._s.s1);
  _tele.s2 = Math.max(0, _tele.s2 - snap._s.s2);
  _tele.c  = Math.max(0, _tele.c  - snap._s.c);
  if (snap.f) _fastConsume(snap.f);
  _extConsume(snap.e);
}

/** Corps JSON de la télémétrie (sans les cumuls internes). */
function _telePayload(snap) {
  if (!snap) return undefined;
  const { _s, ...payload } = snap;
  return payload;
}

/** Cadence de frappe maximale fournie par le serveur (#74). */
function _applyHitLimits(config) {
  const rate  = Number(config?.hitRate);
  const burst = Number(config?.hitBurst);
  if (Number.isFinite(rate) && rate > 0)   _hitRate  = rate;
  if (Number.isFinite(burst) && burst >= 1) _hitBurst = burst;
  if (config && 'samePixelClicks' in config) _samePixelSync = Number(config.samePixelClicks) > 0 ? Number(config.samePixelClicks) : 0;
  if (config && 'extSignatures' in config) _applyExtSignatures(config.extSignatures);
  _hitTokens = Math.min(_hitTokens, _hitBurst);
}

/**
 * Seau de jetons des coups manuels (#74) : rafales courtes tolérées, débit moyen borné à une
 * cadence humaine. Rythme robotique (régularité > 0,92) : recharge réduite de moitié.
 * @returns {boolean} true si le coup porte
 */
function _takeHitToken() {
  const now  = performance.now();
  const rate = GameState.seasonStats.regularityScore > 0.92 ? _hitRate / 2 : _hitRate;
  if (_hitLastMs) _hitTokens = Math.min(_hitBurst, _hitTokens + (now - _hitLastMs) / 1000 * rate);
  _hitLastMs = now;
  if (_hitTokens < 1) return false;
  _hitTokens -= 1;
  return true;
}

function _isSuspiciousCPS() {
  const now      = Date.now();
  const windowMs = 3000;
  _clickLog.push(now);
  while (_clickLog.length > 0 && _clickLog[0] < now - windowMs) _clickLog.shift();
  const recentCps = _clickLog.length / (windowMs / 1000);

  // Trop rapide → suspect
  if (recentCps > _seasonCpsLimit) return true;

  // Très régulier À vitesse modérée → possible autoclicker limité par sa config
  if (GameState.seasonStats.regularityScore > 0.92 && recentCps > _seasonCpsLimit * 0.5) return true;

  return false;
}

// ── Toast ─────────────────────────────────────────────────────────────────────

function showSaveToast() {
  // #146 : sous la ligne des compteurs (ou la bannière de boost, ou les messages du minage), jamais sur les gains en bas
  // de l'écran ; s'il n'y a pas la place au-dessus du bloc (messages déjà affichés), le ✓ est sauté cette fois.
  try {
    let top = 6;
    for (const id of ['stats', 'boost-banner', 'event-toasts']) {
      const n = document.getElementById(id);
      if (n && !n.hidden && n.offsetHeight) top = Math.max(top, Math.round(n.getBoundingClientRect().bottom + 4));
    }
    const blk = elBlock ? elBlock.getBoundingClientRect() : null;
    if (blk && blk.height && top + 24 > blk.top && blk.bottom > 0) return;
    elSaveToast.style.setProperty('--save-toast-top', `${top}px`);
  } catch (_) {}
  elSaveToast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elSaveToast.classList.remove('visible'), 2000);
}

// ── Flash écran ───────────────────────────────────────────────────────────────

function screenFlash(color) {
  const el = document.createElement('div');
  el.className        = 'screen-flash';
  el.style.background = color;
  document.body.appendChild(el);
  el.addEventListener('animationend', () => el.remove(), { once: true });
}

// ── Navigation ────────────────────────────────────────────────────────────────

let _goGiftShop = false;   // guide des boutiques (#34) : ouvrir la carte cadeaux dès qu'elle est rendue

// Vues ouvertes par-dessus un onglet (#63) et bouton de l'en-tête qui les signale. #134 : Boutique. #194 : les Paramètres
// n'ont plus leur propre bouton, ils s'ouvrent depuis le Profil (bouton « personne » montré actif)
// #231 : Saison (trophée).
const HEADER_VIEWS = { profile: 'btn-account', settings: 'btn-account', shop: 'btn-shop', season: 'btn-season' };
let _overSeason = false;   // #231 : Profil, Paramètres ou Boutique ouverts depuis la Saison → Retour y ramène
let _settingsFrom = null;   // #194 : onglet du Profil d'où les Paramètres ont été ouverts (null = lien direct)

/**
 * @param {string} viewId
 * @param {object} [opts]  Profil (#115) : `profileTab`, `profileSub`. Amélios (#187) : `upgradesTab: 'relics'`. Collection (#114) : `collectionTab` ('week' | 'events'…) ouvre cette vue,
 *   `eventId` ouvre ce mois ; `keepCollectionTab` (retour d'une vue de l'en-tête) garde l'onglet en cours.
 *   Sans option, Collection s'ouvre toujours sur « Semaine » (décision du propriétaire du 06/12).
 */
function switchView(viewId, opts = {}) {
  if (!opts || typeof opts !== 'object') opts = {};
  if (viewId === 'collection' && opts.collectionTab === 'relics') { viewId = 'upgrades'; opts = { upgradesTab: 'relics' }; }   // #187 : ancien emplacement des reliques
  if (viewId !== 'settings') _settingsFrom = null;
  else if (!isViewActive('settings')) _settingsFrom = isViewActive('profile') ? _profTab : null;
  if (viewId === 'season' || !(viewId in HEADER_VIEWS)) _overSeason = false;
  else if (isViewActive('season')) _overSeason = true;
  if (viewId !== 'collection') _leaveCollectionTab();
  if (viewId !== 'profile') _leaveProfile();   // #115 : Profil rouvert sur l'Aperçu
  if (viewId !== 'season') { _goGiftShop = false; _leaveSeason(); }   // guide des boutiques : intention abandonnée ; #117 : Classement au retour
  if (viewId !== 'dig' && typeof DigInstall !== 'undefined') DigInstall.hide();   // invitation #96 : écran de minage seulement
  // Mon village (#136) : vue plein écran ; on mémorise l'onglet d'origine pour le bouton « Retour »
  if (viewId !== 'village' && typeof DigVillage !== 'undefined') DigVillage.close();
  if (viewId === 'village') {
    if (typeof DigVillage === 'undefined' || !DigVillage.isAllowed()) viewId = 'dig';
    else { const cur = document.querySelector('.nav-btn.active'); if (cur && cur.dataset.view !== 'village') _villageBack = cur.dataset.view; }
  }
  // Les vues de l'en-tête ne touchent pas la nav : l'onglet d'origine reste actif pour le retour
  if (!(viewId in HEADER_VIEWS)) {
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === viewId);
    });
  } else _previousView = _overSeason ? 'season' : _navTab();   // #196 : même retour quel que soit l'accès (bouton, lien, fiche)
  // #134 (18/12) : vue de l'en-tête ouverte (Boutique, Profil, Paramètres) → aucun onglet du bas n'est montré comme
  // sélectionné (l'onglet d'origine reste mémorisé pour le retour, seul son surlignage est retiré)
  document.getElementById('bottom-nav')?.classList.toggle('hdr-view-open', viewId in HEADER_VIEWS);
  for (const id of new Set(Object.values(HEADER_VIEWS))) {
    const btn = document.getElementById(id);
    if (!btn) continue;
    const on = HEADER_VIEWS[viewId] === id;
    btn.classList.toggle('is-active', on);
    if (on) btn.setAttribute('aria-current', viewId === 'settings' ? 'true' : 'page'); else btn.removeAttribute('aria-current');
  }

  document.querySelectorAll('.view').forEach(v => {
    v.classList.toggle('hidden', v.id !== `view-${viewId}`);
  });

  document.documentElement.dataset.screen = viewId;   // #282 : décor de la galerie sur l'écran Dig seulement
  if (typeof DigTrips !== 'undefined') DigTrips.chip();   // #259

  // Remettre le scroll en haut à chaque changement d'onglet
  const activeView = document.getElementById(`view-${viewId}`);
  if (activeView) activeView.scrollTop = 0;

  if (viewId === 'dig') {
    renderBlock();
    renderStats();
  }
  if (viewId === 'upgrades') {
    renderUpgrades();   // #155 : uniquement la progression du minage (coffres → Boutique, objectifs → Quotidien)
    _setUpgradesTab(opts.upgradesTab || (opts.keepCollectionTab ? _upgTab : 'upgrades'));   // #187
    clearNavBadge('upgrades');
    _relicBadge();   // gardée tant qu'une relique est abordable
  }
  if (viewId === 'collection') {
    // Un seul onglet rendu à la fois (#114) : les deux autres vues sont vidées
    _setCollectionTab(opts.collectionTab || (opts.keepCollectionTab ? _collTab : 'week'), { eventId: opts.eventId || null });
    clearNavBadge('collection');
  }
  if (viewId === 'daily') {
    DigDailyHub.stale();   // #267 : relu à chaque arrivée (récolte ou épreuve faite ailleurs)
    renderDaily();
    updateDailyBadge();
  }
  if (viewId === 'shop') {
    if (opts.shopTab) _shopTabReq = opts.shopTab;   // #134 : rayon demandé (ex. promotion des gemmes)
    renderShop();
  }
  if (viewId === 'season') {
    // #117 : Classement par défaut ; `seasonTab` ('rewards' | 'history') ouvre cet onglet
    if (opts.seasonTab) { _seasView = 'official'; _seasTab = SEASON_TABS.includes(opts.seasonTab) ? opts.seasonTab : 'ranking'; _seasSub = null; }
    _openSeasonView();
  }
  if (viewId === 'settings') {
    renderSettings();
  }
  if (viewId === 'village' && typeof DigVillage !== 'undefined') { DigVillage.open(); if (typeof DigDiscover !== 'undefined') DigDiscover.visit('village'); }
  if (viewId === 'profile') {
    // #115 : Aperçu par défaut ; `profileTab` ('badges' | 'account') et `profileSub` ('discord' | 'referral')
    renderProfile({ tab: opts.profileTab || 'overview', sub: opts.profileSub || null });
  }
}

// ── Guide des trois boutiques (#34, recette UX du 03/11) ──────────────────────
// Trois offres distinctes, trois monnaies : coffres (pièces, Boutique → 📦 Coffres depuis #155), gemmes et cosmétiques
// (argent réel, onglet Boutique), cadeaux (points de saison, onglet Saison). Le même bandeau, en tête
// de chacune, dit où l'on est et mène aux deux autres ; aucun achat n'est déplacé ni fusionné.

function _shopGuideHtml(current) {
  const entries = [
    { id: 'chests', ico: 'coffres',          cur: UiIcons.lead('pieces', t('shopguide.chests_cur')), where: t('nav.shop') },
    { id: 'gems',   ico: 'gemmes',           cur: UiIcons.lead('argent_reel', t(Monetization.PAYMENTS_ENABLED ? 'shopguide.gems_cur' : 'shopguide.gems_cur_soon')), where: t('nav.shop') },
    { id: 'gifts',  ico: 'cadeaux_boutique', cur: UiIcons.lead('points_recompense', t('shopguide.gifts_cur')), where: t('season.title') },
  ];
  // Pictogrammes de tête remplaçables depuis l'atelier (#67-B) ; libellés inchangés sans image appliquée
  const inner = e => `<span class="shop-guide-name">${UiIcons.lead(e.ico, t(`shopguide.${e.id}`))}</span>
      <span class="shop-guide-cur">${e.cur}</span>
      <span class="shop-guide-where">${e.id === current ? t('shopguide.here') : `${e.where} ›`}</span>`;
  return `<nav class="shop-guide" aria-label="${t('shopguide.aria')}">
    <p class="shop-guide-title">${t('shopguide.title')}</p>
    <div class="shop-guide-row">${entries.map(e => e.id === current
      ? `<span class="shop-guide-item is-current" aria-current="page">${inner(e)}</span>`
      : `<button type="button" class="shop-guide-item" data-shop-guide="${e.id}">${inner(e)}</button>`).join('')}</div>
  </nav>`;
}

function _goToShop(id) {
  if (id === 'chests') {
    _openShopTab('chests');   // #155 : rayon 📦 Coffres de la Boutique (n'est plus sous les améliorations)
  } else if (id === 'gems') {
    _openShopTab('gems');
  } else {
    _goGiftShop = true;   // tenu jusqu'au rendu de la carte (compte et catalogue chargés en asynchrone)
    switchView('season', { seasonTab: 'rewards' });   // onglet Récompenses (#117)
    _revealGiftShop();
  }
}

function _revealGiftShop() {
  if (!_goGiftShop) return;
  // Onglet Récompenses (#117) : la boutique si elle a des articles, sinon la ligne « Cadeaux à venir »
  const sh = document.querySelector('#season-shop .shop-card') || document.querySelector('#view-season .season-gifts-soon');
  if (!sh) return;
  _goGiftShop = false;
  if (sh.tagName === 'DETAILS') sh.open = true;
  // Défilement immédiat : un défilement animé était annulé quand la vue Saison se re-rendait pendant
  // l'animation (scrollTop mémorisé à mi-course puis restauré) — carte restée hors écran sur téléphone.
  sh.scrollIntoView({ block: 'start' });
  (sh.querySelector('summary') || sh).focus({ preventScroll: true });
}

document.addEventListener('click', e => {
  const go = e.target.closest?.('[data-shop-guide]');
  if (go) _goToShop(go.dataset.shopGuide);
});

function setNavBadge(name) {
  const el = document.getElementById(`badge-${name}`);
  if (el) el.hidden = false;
}

/** Une relique peut être débloquée ou améliorée : pastille sur Amélios et point sur son onglet Reliques (#187). */
function _relicBadge() {
  const on = Relics.DEFS.some(r => Relics.canUnlock(r.id) || Relics.canUpgrade(r.id));
  if (on) setNavBadge('upgrades');
  const dot = document.getElementById('relics-dot');
  if (dot) dot.hidden = !on;
  return on;
}

function clearNavBadge(name) {
  const el = document.getElementById(`badge-${name}`);
  if (el) el.hidden = true;
}

// ── Bouton Retour du téléphone / du navigateur (#196) ─────────────────────────
// L'historique vit dans backNav.js ; ici, la liste des niveaux ouverts et la façon de remonter de chacun. Chaque retour
// réutilise la fonction de fermeture, d'annulation ou de retour déjà présente à l'écran : jamais une validation.

/** Onglet du bas en cours (inchangé tant qu'une vue de l'en-tête est ouverte par-dessus). */
function _navTab() { return document.querySelector('.nav-btn.active')?.dataset.view || 'dig'; }

/** Vues empilées sous (et avec) la vue donnée, minage exclu : Boutique ouverte depuis Collection → [collection, shop]. */
function _viewStack(view) {
  if (view === 'dig') return [];
  if (view === 'settings' && _settingsFrom) return [..._viewStack('profile'), view];   // #194
  if (view in HEADER_VIEWS) return [..._viewStack(_navTab()), ...(_overSeason && view !== 'season' ? ['season'] : []), view];
  if (view === 'village' && _villageBack !== 'village') return [..._viewStack(_villageBack), view];
  return [view];
}

/** Quitte une vue vers celle d'où elle a été ouverte (minage par défaut), onglet de Collection conservé. */
function _viewBack(view) {
  const st = _viewStack(view), from = _settingsFrom;
  switchView(st[st.length - 2] || 'dig', { keepCollectionTab: true, profileTab: view === 'settings' ? from : null });
  if (view === 'settings' && from) document.getElementById('prof-row-settings')?.focus({ preventScroll: true });
}

// Fenêtres sans retour : choix obligatoire (langue, consentement) ou partie verrouillée. Retour agit comme sans elles.
const BACK_IGNORE = ['lang-pick-screen', 'tab-inactive-modal', 'ad-consent'];
const BACK_CLOSE = {
  'hud-modal': () => HudSheets.close(),
  'news-panel': () => DigNews.close(),
  'help-panel': () => DigHelp.close(),
  'minelog-panel': () => closeMinelog(),
  // Un seul bouton : prendre connaissance d'un gain déjà acquis (le perdre serait pire que le récupérer)
  'offline-modal': () => document.getElementById('btn-collect-offline').click(),
  'chest-modal': () => document.getElementById('btn-collect-chest').click(),
  'bonus-modal': () => { const skip = document.getElementById('btn-skip-bonus'); (skip.hidden ? document.getElementById('btn-close-bonus') : skip).click(); },
};

/** Fenêtre générique : même effet qu'Échap dans CETTE fenêtre (événement non propagé, rien d'autre ne se ferme). */
function _escapeDialog(el) { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: false, cancelable: true })); }

function _backLayers() {
  const view = document.querySelector('.view:not(.hidden)')?.id.slice(5) || 'dig';
  const out = _viewStack(view).map(v => ({ id: `view:${v}`, back: () => _viewBack(v) }));
  const add = (n, id, back) => { for (let i = 0; i < n; i++) out.push({ id, back }); };
  // Paramètres ouverts depuis Profil → Compte : l'onglet Compte garde son niveau sous les Paramètres (#194)
  if (view === 'settings' && _settingsFrom && _settingsFrom !== 'overview') out.splice(-1, 0, { id: 'profile', back: _profileUp });
  if (view === 'season') add((_seasTab !== 'ranking') + !!_seasSub, 'season', _seasonUp);
  if (view === 'season' && _seasView !== 'official') add(1, 'season-view', _seasonUp);   // #250
  if (view === 'upgrades' && _upgTab === 'relics') add(1, 'relics', () => _setUpgradesTab('upgrades'));   // #187
  if (view === 'profile') add((_profTab !== 'overview') + !!_profSub, 'profile', _profileUp);
  if (view === 'collection' && _collTab === 'events' && _eventsMonth) add(1, 'month', _closeEventMonth);
  if (view === 'village') add(DigVillage.backDepth(), 'village', DigVillage.goUp);
  const shown = el => !el.hidden && el.getClientRects().length > 0;
  // Sous-écrans et confirmations en ligne : leur bouton « ← » ou « Annuler » porte data-nav-back
  if (view !== 'dig') {
    for (const b of document.querySelectorAll(`#view-${view} [data-nav-back]`)) if (shown(b)) add(1, 'inline', () => b.click());
  }
  // Petits panneaux non bloquants
  if (view === 'dig' && typeof DigRunes !== 'undefined' && DigRunes.isQuickOpen()) add(1, 'runes', DigRunes.closeQuick);
  if (view === 'dig' && typeof DigRage !== 'undefined' && DigRage.isPopOpen()) add(1, 'rage', DigRage.closePop);
  if (view === 'dig' && !document.getElementById('bonus-pop').hidden) add(1, 'bonus', () => _toggleBonusPop(false));
  const lang = document.getElementById('lang-menu');
  if (lang && shown(lang)) add(1, 'lang', () => document.getElementById('lang-current').click());
  const tip = document.getElementById('help-tip');
  if (tip && shown(tip)) add(1, 'tip', () => DigHelp.closeTip(true));
  // Fenêtres, la plus haute à l'écran en dernier
  const z = el => Number(getComputedStyle(el).zIndex) || 0;
  [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')]
    .filter(el => shown(el) && !BACK_IGNORE.includes(el.id))
    .map((el, i) => ({ el, i, z: z(el) }))
    .sort((a, b) => a.z - b.z || a.i - b.i)
    .forEach(({ el }) => add(Number(el.dataset.backDepth) || 1, el.id, BACK_CLOSE[el.id] || (() => _escapeDialog(el))));
  return out;
}

function isViewActive(viewId) {
  const v = document.getElementById(`view-${viewId}`);
  return v ? !v.classList.contains('hidden') : false;
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

// ── Rendu stats ───────────────────────────────────────────────────────────────

function renderStats() {
  // Barre du haut : format court (68K, 1,68M) ; le montant exact au centime est dans la fiche Pièces (#113)
  elCoins.textContent  = NumFmt.coinsCompact(GameState.coinsCents);
  elCoins.title        = NumFmt.coinsExact(GameState.coinsCents);
  // 🎁 Bonus du jour des missions actif (#68, 19/12) : repère visible sur le compteur de pièces (détail dans sa fiche)
  {
    const el = document.getElementById('stat-coins-day');
    if (el) {
      const on = _dayBoostMult() > 1;
      el.hidden = !on;
      if (on) {
        const label = t('ui.stat_day_bonus', { pct: Number(GameState.dayBoost.pct).toLocaleString(I18n.getCurrent(), { maximumFractionDigits: 1 }), t: _fmtDuration(GameState.dayBoost.endsAt - Date.now()) });
        el.title = label;
        el.setAttribute('aria-label', label);
        el.setAttribute('role', 'img');
      }
    }
  }
  elGems.textContent   = GameState.gems;
  elRelics.textContent = GameState.relicFragments;
  elDepth.textContent  = t('stats.depth_val', { n: GameState.depth });
  // Pioche émoussée (#71) : 1 dégât par coup tant que la réserve n'est pas revenue au seuil
  // Dégâts réels du prochain coup sur CE bloc, bonus des souvenirs compris (05/12), au plus 2 décimales ; ✨ si un souvenir y contribue
  {
    const full = _manualDamage(), usual = GameState.normAmount(full - _forceBonus());
    elDamage.textContent = PickaxeCharges.isActive() && GameState.pickaxe.depleted ? '1 🪫'
      : `${NumFmt.damage(full)}${full > usual ? '💪' : full > GameState.damage ? '✨' : ''}`;
  }

  // Pioche : indicateur visuel du skin actif
  const skin = GameState.monetization.pickaxeSkin;
  const skinIcon = skin === 'golden' ? ' ✨' : skin === 'diamond' ? ' 💠' : '';
  elPickaxe.textContent = t('stats.pickaxe_val', { n: GameState.pickaxeLevel }) + skinIcon;

  _renderEggGoal();   // #206
  updateUpgradeButtonStates();
  if (typeof HudSheets !== 'undefined') HudSheets.refresh();   // fiche ouverte (#108) : suit l'état, sans requête réseau
}

// ── Prochain œuf de progression (#206) ───────────────────────────────────────
// Pastille discrète à côté du nom du bloc : œuf, palier, fine barre. Le serveur dit quel palier reste à recevoir ; la barre suit la
// profondeur en cours. Relu au changement de compte et après un œuf reçu ; retirée après le dernier palier.
let _eggGoal = null, _eggGoalFor;
async function _loadEggGoal() {
  const who = _account ? _account.id : 0;
  _eggGoalFor = who;
  try { const r = await _apiFetch('GET', '/api/egg-goal'); if (r.ok && _eggGoalFor === who) _eggGoal = r.data.goal || null; } catch (_) { /* hors ligne : dernière valeur gardée */ }
  _renderEggGoal();
}
function _renderEggGoal() {
  const b = document.getElementById('egg-goal');
  if (!b) return;
  if (_eggGoalFor !== (_account ? _account.id : 0)) { _eggGoal = null; _loadEggGoal(); }
  const g = _eggGoal;
  b.hidden = !g;
  if (!g) return;
  const pct = Math.min(100, Math.floor(GameState.depth / g.depth * 100)), text = t(g.first ? 'ui.egg_goal_first' : 'ui.egg_goal_next', { d: g.depth });
  const key = `${g.depth}|${g.eggImage}|${pct}|${text}`;
  if (b.dataset.key === key) return;
  b.dataset.key = key;
  b.setAttribute('aria-label', `${text} (${pct} %)`); b.title = text;
  const img = document.getElementById('egg-goal-img');
  if (g.eggImage && img.getAttribute('src') !== g.eggImage) img.src = g.eggImage;
  img.hidden = !g.eggImage;
  document.getElementById('egg-goal-l').textContent = t(g.first ? 'ui.egg_goal_short_first' : 'ui.egg_goal_short_next');
  document.getElementById('egg-goal-d').textContent = t('stats.depth_val', { n: g.depth });
  document.getElementById('egg-goal-fill').style.width = `${pct}%`;
}
function _toggleEggGoal(open) {
  const b = document.getElementById('egg-goal'), pop = document.getElementById('egg-goal-pop'), g = _eggGoal;
  const on = !!g && (open === undefined ? pop.hidden : open);
  pop.hidden = !on; b.setAttribute('aria-expanded', String(on));
  if (!on) return;
  document.getElementById('egg-goal-title').textContent = t(g.first ? 'ui.egg_goal_first' : 'ui.egg_goal_next', { d: g.depth });
  document.getElementById('egg-goal-text').textContent = t(g.guest ? 'ui.egg_goal_guest' : 'ui.egg_goal_text');
}
document.getElementById('egg-goal')?.addEventListener('click', () => _toggleEggGoal());
document.addEventListener('pointerdown', e => { const pop = document.getElementById('egg-goal-pop'); if (pop && !pop.hidden && !e.target.closest('#egg-goal, #egg-goal-pop')) _toggleEggGoal(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('egg-goal-pop')?.hidden === false) { _toggleEggGoal(false); document.getElementById('egg-goal').focus(); } });

// ── Rendu boost banner ────────────────────────────────────────────────────────

function renderBoostBanner() {
  const ms = Daily.getBoostRemainingMs();
  if (ms <= 0) {
    elBoostBanner.hidden = true;
    return;
  }
  elBoostBanner.hidden = false;
  const totalSec = Math.ceil(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  elBoostText.textContent  = t('ui.boost_active',    { mult: GameState.coinBoost.multiplier });
  elBoostTimer.textContent = t('ui.boost_remaining', { min, sec: String(sec).padStart(2, '0') });
}

// ── Rendu bouton pub ──────────────────────────────────────────────────────────

const BONUS_MULT = 2, BONUS_MIN = 2;   // multiplicateur et durée réellement accordés par la pub (gestionnaire plus bas)

/**
 * Source de vérité unique pour l'état du bouton ×2 (pub récompensée, #46, compact #195) : icône ronde + badge.
 *   ready    — pub disponible → badge « ×2 »
 *   used     — regardée il y a < 30 s → badge « ✓ »
 *   cooldown — attente → badge « m:ss »
 * Le bouton reste touchable dans tous les états : il ouvre l'explication (#bonus-pop), jamais la pub directement.
 */
function updateAdButtonState() {
  const btn = document.getElementById('btn-bonus-boost');
  if (!btn) return;
  const iconEl = btn.querySelector('.bonus-btn-icon');
  const badge  = document.getElementById('bonus-timer');
  const put = (el, k, v) => { if (el && el[k] !== v) el[k] = v; };   // appelé chaque seconde : rien n'est réécrit sans changement
  btn.style.display = '';   // annule tout display:none hérité ou inline

  const remainMs = Monetization.getCooldownRemainingMs();
  const totalSec = Math.ceil(remainMs / 1000);
  const min = Math.floor(totalSec / 60), sec = String(totalSec % 60).padStart(2, '0');
  let wait = '';
  if (Monetization.canWatchAd()) {
    btn.dataset.bonusState = 'ready';
    put(badge, 'textContent', `×${BONUS_MULT}`);
  } else {
    wait = t('ui.ad_cooldown', { min, sec });
    if (remainMs > Monetization.AD_COOLDOWN_MS - 30_000) {
      btn.dataset.bonusState = 'used';
      put(badge, 'textContent', '✓');
    } else {
      btn.dataset.bonusState = 'cooldown';
      put(badge, 'textContent', `${min}:${sec}`);
    }
  }
  const ico = UiIcons.html('doubler', '📺');   // pictogramme de l'atelier (#67-B)
  if (iconEl && iconEl.dataset.src !== ico) { iconEl.dataset.src = ico; iconEl.innerHTML = ico; }
  const label = t('ui.btn_watch_ad') + (wait ? ` — ${wait}` : '');
  if (btn.getAttribute('aria-label') !== label) { btn.setAttribute('aria-label', label); btn.title = label; }
  put(document.getElementById('bonus-pop-text'), 'textContent', t('ui.bonus_explain', { mult: BONUS_MULT, min: BONUS_MIN }) + (wait ? ` ${wait}.` : ''));
  put(document.getElementById('btn-bonus-watch'), 'disabled', !!wait);
}

/** Explication du bonus ×2 : ouverte par l'icône ; Échap, Retour ou un toucher ailleurs la ferme. */
function _toggleBonusPop(open) {
  const pop = document.getElementById('bonus-pop'), btn = document.getElementById('btn-bonus-boost');
  if (!pop || pop.hidden === !open) return;
  const inside = pop.contains(document.activeElement);
  if (open) updateAdButtonState();
  pop.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  if (open) document.getElementById('btn-bonus-watch').focus({ preventScroll: true });
  else if (inside) btn.focus({ preventScroll: true });
}

// ── Rendu bloc ────────────────────────────────────────────────────────────────

function renderBlock() {
  const b = Blocks.current;
  if (!b) return;

  elBlockName.textContent  = Blocks.displayName(b.type);   // nom du catalogue (#37) ou i18n
  IconLibrary.render(elBlockIcon, b.type);   // legacy (emoji) par défaut, v1 si activé
  elBlock.style.background = b.type.color;

  const rarityLabel = t('rarity.' + b.type.rarityKey.replace('-', '_'));
  elBlockRarity.innerHTML = `<span class="rarity-badge rarity-${b.type.rarityKey}">${rarityLabel}</span>`;

  // Rareté
  elBlock.classList.remove(
    'rarity-commun','rarity-peu-commun','rarity-rare','rarity-epique','rarity-legendaire'
  );
  elBlock.classList.add(`rarity-${b.type.rarityKey}`);

  // Skin (passe après rareté → priorité CSS via !important)
  elBlock.classList.remove('skin-golden', 'skin-diamond');
  const skin = GameState.monetization.pickaxeSkin;
  if (skin) elBlock.classList.add(`skin-${skin}`);

  // Rune active (#144) : ce bloc sera transformé (prévision) + compteur sous le bloc
  _renderRuneHud();
  // Bombes (#146) : icône ronde à côté du bloc (maintien 2 s, #151 ; grisée sans bombe compatible)
  _renderBombHud();
  if (typeof DigRage !== 'undefined') DigRage.onBlock(Blocks.current);   // #166 : bloc changé → maintien annulé
  if (typeof DigRunes !== 'undefined') _placeRuneQuick();
  _renderMagicHud();   // #263

  // HP
  const ratio = Blocks.hpRatio();
  elHpBar.style.width  = `${(ratio * 100).toFixed(1)}%`;
  elHpText.textContent = t('ui.hp_text', { hp: NumFmt.hp(b.hp), maxHp: NumFmt.hp(b.maxHp) });   // PV exacts au centième, affichage arrondi (#81) ; unité traduite (#84)

  elHpBar.classList.remove('low', 'critical');
  if (ratio <= 0.25)      elHpBar.classList.add('critical');
  else if (ratio <= 0.55) elHpBar.classList.add('low');

  elBlock.classList.remove('crack-1', 'crack-2', 'crack-3');
  if (ratio < 0.25)      elBlock.classList.add('crack-3');
  else if (ratio < 0.55) elBlock.classList.add('crack-2');
  else if (ratio < 0.80) elBlock.classList.add('crack-1');

  // Pulsation critique
  elBlock.classList.toggle('hp-critical', ratio <= 0.25);

  // Synthèse compacte (#133, #195) : dégâts réels du prochain coup et pièces réelles de CE bloc ; la base, les bonus
  // et le calcul complet sont dans la fiche « Détail du bloc » (bouton « Bonus »).
  // Coffre : ses récompenses viennent de sa table de loot (aucun calcul de pièces).
  const rewardHtml = HudSheets.blockLinesHtml();
  // Réécrit seulement si le contenu change : garde le focus clavier sur une ligne et évite le clignotement
  if (rewardHtml !== _blockLinesLast) {
    _blockLinesLast = rewardHtml; elBlockReward.innerHTML = rewardHtml;
    document.getElementById('btn-block-bonus')?.classList.toggle('is-on', rewardHtml.includes(' data-fx='));   // au moins un bonus actif (#195)
  }
  // Bloc festif (#103) : indication SOUS la rangée de synthèse (#156) — elle ne décale rien d'un bloc à l'autre.
  const festiveTxt = b.festiveId ? t('festive.block_hint') + (Upgrades.getAutoDigDamage() > 0 ? ` ${t('festive.autodig_hint')}` : '') : '';
  if (elFestiveHint && elFestiveHint.textContent !== festiveTxt) { elFestiveHint.textContent = festiveTxt; elFestiveHint.hidden = !festiveTxt; }
  HudSheets.refresh();   // fiche « Détail du bloc » ouverte : suit le nouveau bloc, les PV et les bonus
  // Bloc festif (#103) : seulement s'il est relié à un bloc en attente côté serveur (jamais une promesse non payée)
  elBlock.classList.toggle('is-festive', !!b.festiveId);
}
var _blockLinesLast = '';   // var : renderBlock peut être appelé avant cette ligne au démarrage
// Lignes sous le bloc (#133) : ouvrent la fiche « Détail du bloc » sur l'onglet touché, Pioche ou Pièces (#174 ; délégation : le contenu est réécrit)
elBlockReward.addEventListener('click', e => {
  const btn = e.target.closest?.('[data-blk]');
  if (btn) HudSheets.open('block', btn, btn.dataset.blk);
});
// Accès unique « Bonus » (#195) : même fiche, onglet Pioche puis Pièces (#174)
document.getElementById('btn-block-bonus')?.addEventListener('click', e => HudSheets.open('block', e.currentTarget, 'dmg'));

// ── Rendu upgrades ────────────────────────────────────────────────────────────

// ? contextuel (#78) à côté des améliorations peu évidentes
const UPGRADE_HELP = { pickaxe: 'pickaxe', autodig: 'autodig', fragment_shop: 'fragments', treasure: 'chests' };

function renderUpgrades() {
  elUpgradesList.innerHTML = '';

  for (const def of Upgrades.DEFS) {
    if (Upgrades.isHidden(def.id)) continue;   // carte masquée par l'admin (#69) : niveau et effet conservés
    const level  = Upgrades.getLevel(def.id);
    const cost   = Upgrades.getCost(def.id);
    const maxed  = cost === null;
    const paused = !maxed && Upgrades.isPurchaseSuspended(def.id);
    const effectOff = Upgrades.isEffectSuspended(def.id);
    const locked = maxed || paused ? 0 : Upgrades.lockedUntil(def.id);   // Trésors (#147) : niveau ouvert à partir d'une profondeur
    const name = escapeHtml(Upgrades.displayName(def));

    let costHtml = '';
    if (!maxed) {
      const parts = [];
      if (cost.coins > 0) parts.push(`${UiIcons.html('pieces', '💰')}&nbsp;${def.id === 'treasure' ? cost.coins.toLocaleString(I18n.getCurrent()) : cost.coins}`);
      if (cost.gems  > 0) parts.push(`${UiIcons.html('gemmes', '💎')}&nbsp;${cost.gems}`);
      costHtml = parts.join(' + ');
    }

    // Barème D (#129) : niveau d'Auto-Dig payable en gemmes OU en pièces → deux boutons, chacun avec son prix
    const dual = !maxed && cost.coinAlt > 0;
    const canAfford = !maxed && Upgrades.canAfford(def.id, dual ? 'gems' : 'any');
    const coinAltHtml = dual ? `${UiIcons.html('pieces', '💰')}&nbsp;${NumFmt.coinsCompact((cost.coins + cost.coinAlt) * 100)}` : '';
    const card = document.createElement('div');
    card.className = `upgrade-card${paused || effectOff ? ' is-suspended' : ''}`;
    const notices = [effectOff ? t('upgrade.suspended_effects') : '', paused ? t('upgrade.suspended_purchases') : ''].filter(Boolean);
    card.innerHTML = `
      <div class="upgrade-left">
        <div class="upgrade-icon">${def.image && !UiIcons.url(`upgrade_${def.id}`) ? `<img class="ui-ico" src="${def.image}" alt="" aria-hidden="true" draggable="false">` : UiIcons.html(`upgrade_${def.id}`, def.icon)}</div>
        <div class="upgrade-info">
          <div class="upgrade-name">
            ${name}${UPGRADE_HELP[def.id] ? DigHelp.tipHtml(UPGRADE_HELP[def.id]) : ''}
            <span class="upgrade-level">${t('stats.pickaxe_val', { n: level })}${maxed ? ` <span class="maxed-tag">${t('ui.btn_max')}</span>` : ''}</span>
          </div>
          <div class="upgrade-desc${def.id === 'treasure' ? ' is-kept' : ''}">${def.describe(Upgrades.effectiveLevel(def.id))}</div>
          ${notices.map(n => `<div class="upgrade-suspended" role="note">⏸ ${n}</div>`).join('')}
          <div class="upgrade-next">${_upgradeNextHtml(def)}</div>
          ${def.preview ? `<div class="upgrade-preview" data-id="${def.id}">${def.preview(level)}</div>` : ''}
        </div>
      </div>
      <button class="upgrade-btn${maxed ? ' is-maxed' : ''}" data-id="${def.id}"${locked ? ' data-locked="1"' : ''}
        ${maxed || !canAfford ? 'disabled' : ''} aria-label="${paused ? `${name} — ${t('upgrade.suspended_purchases')}` : `${t('ui.btn_upgrade')} ${name}`}">
        ${maxed ? t('ui.btn_max') : paused ? t('ui.btn_suspended') : locked ? `${t('upgrade.from_depth', { depth: locked })}<span class="btn-cost">${costHtml}</span>` : `${t('ui.btn_upgrade')}<span class="btn-cost">${costHtml}</span>`}
      </button>`;
    if (dual && !paused) {
      // Bouton « ou 🪙 » sous le bouton gemmes : même largeur, prix compact (100K, 2M)
      const pay = document.createElement('div');
      pay.className = 'upgrade-pay';
      card.replaceChild(pay, card.querySelector('.upgrade-btn'));
      pay.innerHTML = `
        <button class="upgrade-btn" data-id="${def.id}" data-pay="gems" ${canAfford ? '' : 'disabled'}
          aria-label="${t('ui.btn_upgrade')} ${name} — ${cost.gems} 💎">${t('ui.btn_upgrade')}<span class="btn-cost">${costHtml}</span></button>
        <button class="upgrade-btn upgrade-btn--coins" data-id="${def.id}" data-pay="coins" ${Upgrades.canAfford(def.id, 'coins') ? '' : 'disabled'}
          aria-label="${t('ui.btn_upgrade')} ${name} — ${t('upgrade.pay_coins_aria', { coins: NumFmt.coinsExact((cost.coins + cost.coinAlt) * 100) })}"><span class="btn-or">${t('upgrade.pay_or')}</span><span class="btn-cost">${coinAltHtml}</span></button>`;
    }

    if (!maxed && !paused) for (const buyBtn of card.querySelectorAll('.upgrade-btn')) {
      buyBtn.addEventListener('click', async (e) => {
        const pay = e.currentTarget.dataset.pay === 'coins' ? 'coins' : 'gems';
        // Auto-Dig (#69) : prix confirmé par le serveur avant tout débit (prix périmé → refus + barème à jour)
        if (Upgrades.needsServerCheck(def.id)) {
          const btn = e.currentTarget;
          if (btn.dataset.checking) return;
          btn.dataset.checking = '1';
          btn.disabled = true;
          const check = await Upgrades.confirmPurchase(def.id, pay);
          delete btn.dataset.checking;
          if (!check.ok) {
            const msg = check.code === 'stale_price' ? (pay === 'coins' ? t('upgrade.price_updated_coins') : t('upgrade.price_updated', { gems: check.gems ?? 0 }))
              : check.code === 'suspended' ? t('upgrade.suspended_purchases') : t('upgrade.purchase_offline');
            showAchievement('⚠️', msg, 'warning');
            renderUpgrades();
            return;
          }
        }
        // Trésors (#147) : compte connecté → achat débité par le serveur ; invité → achat local, comme les autres
        if (def.id === 'treasure' && _account) { await _buyTreasure(e.currentTarget); return; }
        if (Upgrades.buy(def.id, pay)) {
          if (def.id === 'block_reroll') {
            Blocks.spawn(GameState.depth);
            renderBlock();
          }
          if (def.id === 'fragment_shop') { renderRelics(); _relicBadge(); }
          renderUpgrades();
          renderStats();
          updateDailyBadge();
          Save.save();
        }
      });
    }

    elUpgradesList.appendChild(card);
  }
}

// ── Trésors (#147) : pièces des coffres trouvés en minant ─────────────────────

/**
 * Appel Trésors dans la file des envois : partie envoyée, puis action du serveur sur CETTE sauvegarde, sans autre envoi entre les deux.
 * `apply` reçoit la réponse et n'ajoute que des écarts : ce qui a été gagné pendant l'appel reste acquis.
 */
function _treasureCall(path, body, apply) {
  const run = _cloudChain.then(async () => {
    Save.save();
    const pushed = _noteCloudResult(await _pushSave(true));
    if (pushed !== 'ok') return { ok: false, code: pushed };
    const { ok, status, data } = await _apiFetch('POST', path, { ...body(), controllerId: _tabId });
    if (!ok) return { ok: false, status, code: data?.code, data };
    apply(data);
    _setCloudMeta(data.revision);
    Save.save();
    return { ok: true, data };
  });
  _cloudChain = run.catch(() => {});
  return run.catch(() => ({ ok: false, code: 'error' }));
}

async function _buyTreasure(btn) {
  if (btn.dataset.checking) return;
  btn.dataset.checking = '1';
  btn.disabled = true;
  const cost = Upgrades.getCost('treasure').coins, level = Upgrades.getLevel('treasure') + 1;
  const r = await _treasureCall('/api/me/treasure/buy', () => ({ level, coins: cost }), data => {
    GameState.spendCoins(data.cost);
    GameState.upgrades.treasure = data.level;
    GameState.stats.totalUpgradesBought += 1;
  });
  delete btn.dataset.checking;
  if (r.ok) {
    updateDailyBadge();
  } else if (r.code !== 'adopted' && r.code !== 'locked' && !r.data?.notController) {
    if (r.data?.catalog) Upgrades.applyCatalog(r.data.catalog);
    if (Number.isInteger(r.data?.level)) GameState.upgrades.treasure = r.data.level;
    const key = { stale_price: 'upgrade.treasure.stale', suspended: 'upgrade.suspended_purchases', funds: 'upgrade.treasure.funds' }[r.code];
    showAchievement('⚠️', r.code === 'depth' ? t('upgrade.from_depth', { depth: r.data.need }) : t(key ?? 'upgrade.treasure.retry'), 'warning');
  }
  renderUpgrades();
  renderStats();
}

/** Coffre ouvert avec Trésors : libellé « 185 × 25 = 4 625 » ; bonus crédité par le serveur (compte) ou sur place (invité). */
function _treasureBonus(reward, block) {
  const mult = Upgrades.treasureMult();
  if (reward.type !== 'coins' || mult <= 1) return;
  reward.mult = mult;
  if (!_account) {
    const bonus = reward.amount * (mult - 1);
    GameState.addCoins(bonus);
    GameState.stats.totalCoinsEarned += bonus;
    return;
  }
  GameState.treasureClaims = [...GameState.treasureClaims, block].slice(-100);
  _claimTreasure();
}

let _treasureBusy = false;
async function _claimTreasure() {
  if (_treasureBusy || !_account || !_cloudReady || Save.disabled || !GameState.treasureClaims.length) return;
  _treasureBusy = true;
  const r = await _treasureCall('/api/me/treasure/claim', () => ({}), data => {
    const done = new Set(data.results.filter(x => !x.keep).map(x => x.seq));
    GameState.treasureClaims = GameState.treasureClaims.filter(c => !done.has(c.seq));
    if (data.bonus > 0) {
      GameState.addCoins(data.bonus);
      GameState.stats.totalCoinsEarned += data.bonus;
    }
    GameState.upgrades.treasure = data.level;
  });
  _treasureBusy = false;
  if (!r.ok) return;   // hors ligne, trop d'appels… : coffre gardé dans la sauvegarde, repris au prochain envoi
  if (r.data.results.some(x => x.code && !x.keep && x.code !== 'already')) showAchievement('⚠️', t('upgrade.treasure.refused'), 'warning');
  renderStats();
}

// ── Bombes et runes des coffres de la mine (#147) ──
const _lootWaiting = new Map();   // numéro du bloc → récompense affichée, complétée à la réponse du serveur

/** Coffre à bombe ou rune : noté dans la sauvegarde, versé par le serveur. */
function _mineLoot(reward, block, chestType) {
  if (!reward.pending) return;
  _lootWaiting.set(block.seq, { reward, chestType });
  GameState.lootClaims = [...GameState.lootClaims, { ...block, coins: reward.amount }].slice(-100);
  _claimLoot();
}

/**
 * Lot de matériaux du coffre (#274) : même tirage que le serveur, affiché tout de suite ; le serveur seul crédite l'inventaire. Sans compte, pas
 * d'inventaire, donc pas de lot. Appelé avant _mineLoot : une seule demande au serveur pour tout le contenu du coffre.
 */
const _lotWaiting = new Map();   // numéro du bloc → récompense affichée
function _chestLot(reward, block, chestType) {
  if (!_account) return;
  if (Chests.LOTS) {
    reward.lot = DigChestLots.roll(Chests.LOTS[block.rarity], Blocks.rewardRng(DigChestLots.SALT));
    if (!reward.lot.length) return;
  }
  _lotWaiting.set(block.seq, { reward, chestType });
  if (_lotWaiting.size > 100) _lotWaiting.delete(_lotWaiting.keys().next().value);
  GameState.lotClaims = [...GameState.lotClaims, block].slice(-100);
  if (!reward.pending) _claimLoot();
}
/** Réponse du serveur : l'écran suit ce qui a été versé (tables changées entre-temps, refus). */
function _lotReceived({ seq, items, code }) {
  const w = _lotWaiting.get(seq);
  _lotWaiting.delete(seq);
  if (code && code !== 'already' && code !== 'no_lot') showAchievement('⚠️', t('ui.chest_lot_refused'), 'warning');
  if (!w || code === 'already') return;
  const shown = Chests.lotLabel(w.reward.lot);
  w.reward.lot = items ?? [];
  if (shown === Chests.lotLabel(w.reward.lot)) return;
  if (w.reward.refreshLot) w.reward.refreshLot();
  else if (items) DigToasts.show({ icon: '📦', text: t('notif.chest_log', { name: t(w.chestType.name), reward: Chests.lotLabel(items) }), type: 'success' });
}

let _lootBusy = false;
async function _claimLoot() {
  if (_lootBusy || !_account || !_cloudReady || Save.disabled || !(GameState.lootClaims.length || GameState.lotClaims.length)) return;
  _lootBusy = true;
  const got = [], lots = [];
  const r = await _treasureCall('/api/me/chest/claim', () => ({}), data => {
    for (const x of data.results) {
      if (x.keep) continue;
      const claim = GameState.lootClaims.find(c => c.seq === x.seq);
      if (!claim) continue;
      GameState.lootClaims = GameState.lootClaims.filter(c => c !== claim);
      // Tirage non confirmé (tables changées depuis l'ouverture…) : pièces du coffre ; déjà versé : rien de plus
      const reward = x.reward ?? (x.code === 'already' ? null : { type: 'coins', amount: Number.isSafeInteger(claim.coins) ? claim.coins : 0 });
      if (reward?.type === 'coins') {
        const n = reward.amount * (reward.mult ?? 1);
        GameState.addCoins(n);
        GameState.stats.totalCoinsEarned += n;
      }
      if (reward) got.push({ seq: x.seq, rarity: claim.rarity, reward });
    }
    for (const x of data.lots ?? []) {
      if (x.keep) continue;
      GameState.lotClaims = GameState.lotClaims.filter(c => c.seq !== x.seq);
      lots.push(x);
    }
  });
  _lootBusy = false;
  if (!r.ok) return;   // hors ligne… : coffre gardé dans la sauvegarde, repris au prochain envoi
  for (const x of lots) _lotReceived(x);
  for (const g of got) _lootReceived(g);
  if (got.some(g => g.reward.type === 'bomb') && typeof DigBombs !== 'undefined') DigBombs.load().then(_renderBombHud).catch(() => {});
  if (got.some(g => g.reward.type === 'rune') && typeof DigRunes !== 'undefined') DigRunes.load().then(_renderRuneHud).catch(() => {});
  renderStats();
}

/** Contenu confirmé : fenêtre du coffre complétée si elle est encore là, sinon message court ; Journal pour une bombe ou une rune. */
function _lootReceived({ seq, rarity, reward }) {
  const w = _lootWaiting.get(seq);
  _lootWaiting.delete(seq);
  const type = w?.chestType ?? Blocks.TYPES.find(b => b.isChest && b.rarityKey === rarity);
  if (w) { delete w.reward.pending; delete w.reward.amount; Object.assign(w.reward, reward, { logged: true }); }
  const text = t('notif.chest_log', { name: type ? t(type.name) : '📦', reward: Chests.rewardLabel(reward) });
  if (Chests.isRemarkable(reward)) _logMineEvent('📦', text, 'success', 'chest_rare');
  if (w && !w.closed) { w.refresh?.(); return; }
  DigToasts.show({ icon: '📦', text, type: 'success' });
}

/** Aperçu avant/après de l'achat (#20) : « Niveau 8 → 9 · Récompenses ×3,4 → ×3,7 ». */
function _upgradeNextHtml(def) {
  const p = Upgrades.getLevelPreview(def.id);
  if (p.next === null) return t('upgrade.max_level');
  const level = `<span class="upgrade-next-level">${t('upgrade.next_level', { cur: p.cur, next: p.next })}</span>`;
  if (!p.effect) return level;
  const fmt = def.id === 'bag' || def.id === 'treasure' ? Upgrades.formatMult : Upgrades.formatAmount;   // valeurs exactes au centième (#81)
  return `${level} <span class="upgrade-next-effect">${t(`upgrade.${def.id}.effect`, { cur: fmt(p.effect.cur), next: fmt(p.effect.next) })}</span>`;
}

function updateUpgradeButtonStates() {
  for (const def of Upgrades.DEFS) {
    // Aperçu lié à la profondeur (carte Chance, #32) : suit la descente sans redessiner la carte
    const preview = def.preview && elUpgradesList.querySelector(`.upgrade-preview[data-id="${def.id}"]`);
    if (preview) preview.textContent = def.preview(Upgrades.getLevel(def.id));
    for (const btn of elUpgradesList.querySelectorAll(`.upgrade-btn[data-id="${def.id}"]`)) {
      if (btn.classList.contains('is-maxed') || btn.dataset.checking) continue;
      if (btn.dataset.locked && !Upgrades.lockedUntil(def.id)) { renderUpgrades(); return; }   // #147 : profondeur atteinte
      btn.disabled = !Upgrades.canAfford(def.id, btn.dataset.pay ?? 'any');
    }
  }
}

// ── Boutique de saison (coffres achetables) ───────────────────────────────────

function renderShopChests() {
  const container = document.getElementById('shop-chests-list');
  if (!container) return;
  container.innerHTML = '';
  const guide = document.getElementById('shop-guide-chests');
  if (guide) guide.innerHTML = _shopGuideHtml('chests');

  for (const def of Balance.SHOP_CHESTS) {
    const bought    = GameState.shopChestsBought[def.id] ?? 0;
    const maxed     = def.maxPerSeason !== null && bought >= def.maxPerSeason;
    const canAfford = !maxed && GameState.canAfford(def.cost);

    const card = document.createElement('div');
    card.className = `shop-chest-card${canAfford ? ' can-afford' : ''}${maxed ? ' maxed' : ''}`;

    const limitHtml = def.maxPerSeason !== null
      ? `<span class="shop-chest-limit">${t('ui.shop_chest_bought', { n: bought, max: def.maxPerSeason })}</span>`
      : '';

    const btnLabel = maxed
      ? t('ui.shop_chest_limit_reached')
      : `${def.icon} ${t('shop_chest.' + def.id + '.name')} — 💰 ${def.cost.toLocaleString(I18n.getCurrent())}`;

    card.innerHTML = `
      <div class="shop-chest-header">
        <span class="shop-chest-icon">${UiIcons.html(`chest_${def.id}`, def.icon)}</span>
        <div class="shop-chest-info">
          <div class="shop-chest-name">${t('shop_chest.' + def.id + '.name')}</div>
          <div class="shop-chest-desc">${t('shop_chest.' + def.id + '.desc')}</div>
        </div>
        <div class="shop-chest-right">
          ${limitHtml}
          <div class="shop-chest-cost${canAfford ? ' can-afford' : ''}">${UiIcons.html('pieces', '💰')} ${def.cost.toLocaleString(I18n.getCurrent())}</div>
        </div>
      </div>
      <button class="shop-chest-btn" ${(canAfford && !maxed) ? '' : 'disabled'}
        aria-label="${btnLabel}">
        ${maxed ? t('ui.shop_chest_limit_reached') : t('ui.btn_open_chest')}
      </button>
      <button type="button" class="shop-chest-odds-btn">${UiIcons.lead('info', t('chest_odds.btn'))}</button>`;

    // Consultable avant tout achat, même sans pièces, sans compte ou limite atteinte (#20)
    card.querySelector('.shop-chest-odds-btn').addEventListener('click', e => showChestOdds(def.id, e.currentTarget));

    if (canAfford && !maxed) {
      card.querySelector('.shop-chest-btn').addEventListener('click', () => {
        openShopChest(def.id);
      });
    }

    container.appendChild(card);
  }

  // Coffres trouvés en minant (#147) : chances consultables, rien à acheter
  const mined = document.createElement('div');
  mined.className = 'mined-chests';
  mined.innerHTML = `<h3>${escapeHtml(t('chest_odds.mined_title'))}</h3><div class="mined-chests-row"></div>`;
  for (const type of Blocks.TYPES.filter(b => b.isChest && Chests.TABLES[b.rarityKey])) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.mined = type.rarityKey;
    b.innerHTML = '<span class="mined-chest-ico" aria-hidden="true"></span><span></span>';
    IconLibrary.render(b.firstChild, type);
    b.lastChild.textContent = t(type.name);
    b.setAttribute('aria-label', t('chest_odds.title', { name: t(type.name) }));
    b.addEventListener('click', () => showChestOdds(type.rarityKey, b, { mined: true }));
    mined.lastChild.appendChild(b);
  }
  container.appendChild(mined);
}

/**
 * Ouvre un coffre achetable.
 * - Joueur connecté  → validation + tirage côté serveur (anti-triche)
 * - Joueur anonyme   → validation + tirage côté client (fallback)
 */
async function openShopChest(chestId) {
  const def = Balance.SHOP_CHESTS.find(c => c.id === chestId);
  if (!def) return;

  // Validation préventive côté client (évite un aller-retour inutile)
  if (!GameState.canAfford(def.cost)) return;
  const bought = GameState.shopChestsBought[chestId] ?? 0;
  if (def.maxPerSeason !== null && bought >= def.maxPerSeason) return;

  let reward;

  if (_account) {
    // ── Mode connecté : le serveur valide et tire la récompense ──────────────
    const btn = document.querySelector(`#shop-chests-list .shop-chest-btn[aria-label*="${t('shop_chest.' + chestId + '.name')}"]`);
    if (btn) btn.disabled = true;

    // Le serveur tire le coffre sur sa sauvegarde : on lui envoie d'abord l'état local à jour.
    // Si la sauvegarde serveur était plus récente, elle vient d'être appliquée : achat annulé.
    Save.save();
    if (await _syncToCloud() === 'adopted') { renderShopChests(); return; }

    const { ok, status, data } = await _apiFetch('POST', '/api/me/shop/chest/open', { chestId, controllerId: _tabId });

    if (!ok) {
      if (btn) btn.disabled = false;
      if (status === 409 && data?.notController) { _lockPlay(data.adminReset ? 'reset' : 'device'); return; }
      showAchievement('❌', data?.error ?? t('ui.shop_chest_error'));
      return;
    }

    // Appliquer l'état retourné par le serveur (source de vérité)
    _applyServerCoins(data);
    GameState.relicFragments = data.newRelicFragments;
    GameState.shopChestsBought[chestId] = data.boughtThisSeason;
    if (Number.isInteger(data.cost)) def.cost = data.cost;
    if (data.revision) _setCloudMeta(data.revision);
    reward = data.reward;
    // #147 : bombe ou rune rare versée dans le stock serveur → stocks et raccourcis relus
    if (reward?.type === 'bomb' && typeof DigBombs !== 'undefined') DigBombs.load().then(_renderBombHud).catch(() => {});
    if (reward?.type === 'rune' && typeof DigRunes !== 'undefined') DigRunes.load().then(_renderRuneHud).catch(() => {});

  } else {
    // ── Mode anonyme : tirage côté client, avec la table publiée par le serveur ──
    if (!def.table && !(await _loadChestCatalog())) { showAchievement('❌', t('ui.shop_chest_error')); return; }
    if (!GameState.spendCoins(def.cost)) return;
    GameState.shopChestsBought[chestId] = bought + 1;
    reward = _rollShopChestClient(chestId, def);
  }

  // Appliquer les effets qui ne sont pas dans le blob (boost, collection)
  _applyShopChestReward(reward);

  renderStats();
  renderShopChests();
  if (reward.type === 'boost') renderBoostBanner();
  if (reward.type === 'relics') _relicBadge();

  Save.save();
  _showShopChestReward(def, reward);
}

/**
 * Tirage client-side (joueurs anonymes uniquement) : table et règles de quantité reçues de
 * GET /api/shop/chests (server/chestShop.js), donc probabilités identiques au serveur (#20).
 */
function _rollShopChestClient(chestId, def) {
  const table = def.table;
  const total = table.reduce((s, r) => s + r.weight, 0);
  let r = Math.random() * total;
  let entry;
  for (const row of table) { r -= row.weight; if (r <= 0) { entry = row; break; } }
  entry = entry ?? table[table.length - 1];
  // #147 : bombes et runes réservées aux comptes inscrits → ligne « pièces » principale (même repli que le serveur)
  if (entry.type === 'bomb' || entry.type === 'rune') {
    entry = table.find(r => r.type === 'coins' && !r.jackpot) ?? table.find(r => r.type === 'coins') ?? { type: 'coins', min: 1, max: 1 };
  }

  const reward = { type: entry.type };
  if (entry.type === 'coins') {
    reward.amount = entry.min + Math.floor(Math.random() * (entry.max - entry.min + 1));
  } else if (entry.type === 'relics') {
    reward.amount = Balance.chestFragmentAmount(entry.amount, Relics.getLevel('shard_magnet'));
  } else if (entry.type === 'boost') {
    reward.mult = entry.mult; reward.minutes = entry.minutes;
  } else if (entry.type === 'collection') {
    const { itemIds, consolationFragments } = Balance.chestRules.collection;
    const missing = itemIds.filter(id => !GameState.collection.includes(id) && Collection.getById(id));
    if (missing.length > 0) {
      reward.itemId = missing[Math.floor(Math.random() * missing.length)];
    } else {
      reward.type = 'relics'; reward.amount = consolationFragments;
    }
  }
  return reward;
}

/** Charge la table publique des coffres (probabilités, coûts, règles). @returns {Promise<boolean>} */
async function _loadChestCatalog() {
  try {
    const { ok, data } = await _apiFetch('GET', '/api/shop/chests');
    if (!ok || !Balance.applyChestCatalog(data)) return false;
    Chests.applyTables(data.mined);   // coffres trouvés en minant : tables publiées dans l'admin (#37)
    Chests.applyLots(data.minedMaterials);   // et leurs lots de matériaux (#274)
    if (isViewActive('shop')) renderShopChests();   // rayon 📦 Coffres de la Boutique (#155)
    return true;
  } catch (err) {
    console.warn('[coffres] table indisponible', err);
    return false;
  }
}

/**
 * Fenêtre « Récompenses et chances » d'un coffre (#20) : toutes les récompenses possibles avec leur
 * probabilité exacte, les quantités (y compris celles que le joueur recevrait avec ses reliques),
 * la limite saisonnière et les règles de tirage. Données relues sur le serveur à chaque ouverture.
 * Aucun bouton d'achat : impossible d'acheter par erreur depuis cette fenêtre.
 * `mined` (#147) : coffre trouvé en minant (`chestId` = sa rareté), avec les pièces réellement reçues grâce à Trésors.
 */
async function showChestOdds(chestId, opener, { mined = false } = {}) {
  const modal = document.getElementById('odds-modal');
  const type  = mined ? Blocks.TYPES.find(b => b.isChest && b.rarityKey === chestId) : null;
  const def   = mined ? type && { icon: '', maxPerSeason: null } : Balance.SHOP_CHESTS.find(c => c.id === chestId);
  if (!modal || !def) return;
  const $     = id => document.getElementById(id);
  const close = $('btn-odds-modal-close');
  const lang  = I18n.getCurrent();
  const n     = v => Number(v).toLocaleString(lang);
  const name  = mined ? t(type.name) : t('shop_chest.' + chestId + '.name');

  const hide = () => { modal.hidden = true; if (opener && opener.isConnected) opener.focus(); };
  close.onclick   = hide;
  modal.onclick   = e => { if (e.target === modal) hide(); };
  modal.onkeydown = e => { if (e.key === 'Escape') hide(); };

  $('odds-modal-title').textContent = t('chest_odds.title', { name: `${def.icon} ${name}`.trim() });
  $('odds-modal-meta').textContent  = '';
  const body = $('odds-modal-body');
  body.textContent = t('chest_odds.loading');
  modal.hidden = false;
  close.focus();

  const loaded = await _loadChestCatalog();
  if (mined) {
    const rows = Chests.TABLES[chestId], total = rows.reduce((s, r) => s + r.weight, 0);
    def.table = rows.map(r => ({ ...r, chance: Math.round(r.weight / total * 1e6) / 1e4 }));
  }
  if (!loaded || !def.table) {
    body.textContent = t('chest_odds.error');
    return;
  }

  const bought = GameState.shopChestsBought[chestId] ?? 0;
  $('odds-modal-meta').textContent = mined ? t('chest_odds.mined_meta') : t('chest_odds.price', { cost: n(def.cost) }) + ' · '
    + (def.maxPerSeason !== null ? t('chest_odds.limit', { max: def.maxPerSeason, n: bought }) : t('chest_odds.unlimited'));

  const shardLevel = Relics.getLevel('shard_magnet');
  const pct = v => Number(v).toLocaleString(lang, { maximumFractionDigits: 4 }) + '\u00a0%';
  const mult = mined ? Upgrades.treasureMult() : 1;
  const rows = def.table.map(row => {
    let label;
    if (row.type === 'coins') {
      label = escapeHtml(t('chest_odds.coins', { min: n(row.min), max: n(row.max) }))
        + (row.jackpot ? `<span class="odds-tag">${escapeHtml(t('chest_odds.jackpot'))}</span>` : '')
        + (mult > 1 ? `<span class="odds-you">${escapeHtml(t('chest_odds.mined_you', { mult: n(mult), min: n(row.min * mult), max: n(row.max * mult) }))}</span>` : '');
    } else if (row.type === 'relics') {
      const you = mined ? row.amount + (GameState.relicBonuses?.relicFragmentBonus ?? 0) : Balance.chestFragmentAmount(row.amount, shardLevel);
      label = escapeHtml(t('chest_odds.relics', { n: n(row.amount), s: row.amount > 1 ? 's' : '' }))
        + (you !== row.amount ? `<span class="odds-you">${escapeHtml(t('chest_odds.relics_you', { n: n(you) }))}</span>` : '');
    } else if (row.type === 'boost') {
      label = escapeHtml(t('chest_odds.boost', { mult: row.mult, minutes: row.minutes }));
    } else if (row.type === 'collection') {
      label = escapeHtml(t('chest_odds.collection'));
    } else if (row.type === 'bomb') {
      const nm = row.names?.[lang] || row.names?.fr || row.item;
      label = escapeHtml(t('chest_odds.bomb', { icon: row.icon || '💣', name: nm, n: n(row.qty ?? 1) }));
    } else if (row.type === 'rune') {
      const tierKey = { commun: 'chest_odds.tier_commun', 'peu-commun': 'chest_odds.tier_peu-commun', rare: 'chest_odds.tier_rare' }[row.tier];
      label = escapeHtml(t('chest_odds.rune', { tier: tierKey ? t(tierKey) : row.tier, n: n(row.qty ?? 1) }));
    } else {
      label = escapeHtml(row.type);
    }
    return `<tr><td class="odds-chance">${pct(row.chance)}</td><td>${label}</td></tr>`;
  }).join('');

  // Sous le tableau : une phrase de synthèse lisible, puis le détail des règles replié par défaut
  // (retour du propriétaire du 03/11 : sur téléphone, la longue liste était illisible).
  const types = new Set(def.table.map(r => r.type));
  const { fragments, collection } = Balance.chestRules;
  const sections = [[t('chest_odds.sec_draw'), [t('chest_odds.rule_draw')]]];
  if (types.has('coins')) sections.push([t('chest_odds.sec_coins'), [t(mined ? 'chest_odds.mined_rule_coins' : 'chest_odds.rule_coins')]]);
  if (types.has('relics')) {
    sections.push([t('chest_odds.sec_fragments'), [
      t('chest_odds.rule_fragments', {
        mult: !mined && fragments.multiplier !== 1 ? t('chest_odds.rule_fragments_mult', { mult: Upgrades.formatMult(fragments.multiplier) }) : '',
      }),
      t('chest_odds.rule_fragments_you', { level: Math.min(shardLevel, fragments.shardMagnetBonus.length), max: fragments.shardMagnetBonus.length }),
    ]]);
  }
  if (types.has('boost')) sections.push([t('chest_odds.sec_boost'), [t('chest_odds.rule_boost')]]);
  if (types.has('bomb') || types.has('rune')) {
    sections.push([t('chest_odds.sec_loot'), [t('chest_odds.rule_loot', { cap: Balance.chestRules.loot?.seasonCap ?? 10 })]]);
  }
  if (types.has('collection')) {
    const missing = collection.itemIds.filter(id => !GameState.collection.includes(id)).length;
    sections.push([t('chest_odds.sec_collection'), [missing > 0
      ? t('chest_odds.rule_collection', { total: collection.itemIds.length, missing, pct: Number(100 / missing).toLocaleString(lang, { maximumFractionDigits: 1 }), n: collection.consolationFragments })
      : t('chest_odds.rule_collection_full', { total: collection.itemIds.length, n: collection.consolationFragments })]]);
  }

  const lots = mined ? DigChestLots.stats(Chests.LOTS?.[chestId]).rows : [];   // #274 : lot de matériaux, en plus
  const lotName = i => `${n(i.min)} – ${n(i.max)} ${Chests.materialName(i.item)}`;
  const lotHtml = !lots.length ? '' : `<h3 class="odds-lot-title">${escapeHtml(t('chest_odds.lot_title'))}</h3><table class="odds-table odds-lots"><tbody>${lots.map(l =>
    `<tr><td class="odds-chance">${pct(l.chance)}</td><td>${l.items.map(i => `<span class="odds-lot"><span class="chest-lot-ico" data-mat="${escapeHtml(i.item)}" aria-hidden="true"></span>${escapeHtml(lotName(i))}</span>`).join('')}</td></tr>`).join('')}</tbody></table>`;
  if (lots.length) sections.push([t('chest_odds.sec_lot'), [t('chest_odds.rule_lot')]]);
  body.innerHTML = `<table class="odds-table">
      <thead><tr><th scope="col">${escapeHtml(t('chest_odds.col_chance'))}</th><th scope="col">${escapeHtml(t('chest_odds.col_reward'))}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>${lotHtml}
    <p class="odds-summary">${escapeHtml(t(!mined ? 'chest_odds.summary' : lots.length ? 'chest_odds.mined_summary_lot' : 'chest_odds.mined_summary'))}</p>
    <details class="odds-details">
      <summary>${UiIcons.lead('info', escapeHtml(t('chest_odds.how')))}</summary>
      ${sections.map(([title, lines]) => `<section class="odds-section"><h3>${escapeHtml(title)}</h3>${lines.map(l => `<p>${escapeHtml(l)}</p>`).join('')}</section>`).join('')}
    </details>${mined && _account ? `<details class="odds-details odds-history"><summary>${escapeHtml(t('chest_odds.hist'))}</summary><ul></ul></details>` : ''}`;
  if (!mined) return;   // coffre de la Boutique : ni lot ni historique (#274)
  for (const el of body.querySelectorAll('[data-mat]')) { const b = Blocks.byId(el.dataset.mat); if (b) IconLibrary.render(el, b); }
  body.querySelector('.odds-history')?.addEventListener('toggle', e => { if (e.target.open) _loadChestHistory(e.target.querySelector('ul')); });
}

/** Derniers coffres de la mine (#274) : le Journal ne garde que le remarquable (#189), la liste complète est ici. */
async function _loadChestHistory(list) {
  const line = text => { const li = document.createElement('li'); li.textContent = text; return li; };
  list.replaceChildren(line(t('chest_odds.loading')));
  let res = null;
  try { res = await _apiFetch('GET', '/api/me/chest/lots'); } catch (_) { res = null; }
  if (!res?.ok) { list.replaceChildren(line(t('chest_odds.hist_error'))); return; }
  const when = at => new Date(at).toLocaleString(I18n.getCurrent(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const name = r => { const b = Blocks.TYPES.find(x => x.isChest && x.rarityKey === r); return b ? t(b.name) : '📦'; };
  list.replaceChildren(...(res.data.lots.length ? res.data.lots.map(l => line(`${when(l.at)} · ${name(l.rarity)} · ${l.depth} m · ${Chests.lotLabel(l.items)}`)) : [line(t('chest_odds.hist_none'))]));
}

/**
 * Applique les effets côté client d'une récompense de coffre shop
 * (les champs coins/fragments ont déjà été mis à jour par le serveur ou _rollShopChestClient).
 */
function _applyShopChestReward(reward) {
  if (reward.type === 'coins') {
    // Déjà appliqué via GameState.coins = data.newCoins (connecté)
    // ou reward.amount n'est pas ajouté ici — le serveur l'a intégré dans newCoins.
    // En mode anonyme, on l'applique ici.
    if (!_account) {
      GameState.addCoins(reward.amount);
      GameState.stats.totalCoinsEarned += reward.amount;
    }
  } else if (reward.type === 'relics') {
    if (!_account) {
      GameState.relicFragments += reward.amount;
    }
  } else if (reward.type === 'boost') {
    GameState.setCoinBoost(reward.mult, reward.minutes * 60_000);
  } else if (reward.type === 'collection' && reward.itemId) {
    if (!GameState.collection.includes(reward.itemId)) {
      Collection.add(reward.itemId);
      const find = Collection.getById(reward.itemId);
      if (find) handleFindDrop(find);
    }
  }
}

/** Affiche la récompense du coffre shop dans la popup existante. */
function _showShopChestReward(def, reward) {
  const modal    = document.getElementById('chest-modal');
  const inner    = document.getElementById('chest-modal-inner');
  const iconEl   = document.getElementById('chest-modal-icon');
  const rarityEl = document.getElementById('chest-modal-rarity');
  const titleEl  = document.getElementById('chest-modal-title');
  const rewardEl = document.getElementById('chest-modal-reward');
  const btn      = document.getElementById('btn-collect-chest');
  _renderChestLot(null);
  if (!modal) return;

  inner.style.animation = 'none'; iconEl.style.animation = 'none';
  void inner.offsetWidth;
  inner.style.animation = ''; iconEl.style.animation = '';

  // Visuel appliqué depuis l'atelier d'icônes (#66), sinon l'emoji d'origine
  iconEl.innerHTML     = UiIcons.html(`chest_${def.id}`, def.icon);
  rarityEl.innerHTML   = `<span class="rarity-badge rarity-rare">${t('shop_chest.' + def.id + '.name')}</span>`;
  titleEl.textContent  = t('ui.shop_chest_opened', { name: t('shop_chest.' + def.id + '.name') });
  rewardEl.classList.remove('is-revealed');
  rewardEl.textContent = _shopChestRewardLabel(reward);
  modal.hidden = false;
  // Historique (#189) : contenu rare seulement ; un objet de collection a déjà sa ligne (handleFindDrop)
  if (Chests.isRemarkable(reward) && reward.type !== 'collection') {
    NotifLog.add({ icon: '📦', type: 'success', ev: 'chest_rare', text: t('notif.chest_log', { name: t('shop_chest.' + def.id + '.name'), reward: _shopChestRewardLabel(reward) }) });
    _onNotifLogged();
  }

  btn.onclick = () => { modal.hidden = true; };
}

function _shopChestRewardLabel(reward) {
  if (reward.type === 'coins')
    return t('ui.chest_reward_coins', { amount: reward.amount.toLocaleString() });
  if (reward.type === 'relics')
    return t('ui.chest_reward_relics', { amount: reward.amount, s: reward.amount > 1 ? 's' : '' });
  if (reward.type === 'boost')
    return t('ui.chest_reward_boost', { mult: reward.mult, minutes: reward.minutes });
  if (reward.type === 'collection' && reward.itemId) {
    const find = Collection.getById(reward.itemId);
    return find ? `${find.icon} ${Collection.displayName(find)}` : '';
  }
  // #147 : consommable rare versé dans le stock
  if (reward.type === 'bomb') {
    const nm = reward.names?.[I18n.getCurrent()] || reward.names?.fr || reward.item;
    return t('ui.chest_reward_bomb', { icon: reward.icon || '💣', name: nm, n: reward.qty ?? 1 });
  }
  if (reward.type === 'rune') {
    let nm = reward.names?.[I18n.getCurrent()] || '';
    if (!nm && typeof DigBombs !== 'undefined') nm = DigBombs.matName(reward.item);   // nom traduit du bloc
    return t('ui.chest_reward_rune', { name: `${reward.icon ? reward.icon + ' ' : ''}${nm && nm !== reward.item ? nm : (reward.name || reward.item)}`, n: reward.qty ?? 1 });
  }
  return '';
}

// ── Badges et succès honorifiques (#38) ───────────────────────────────────────

function _badgeText(map) {
  if (!map || typeof map !== 'object') return '';
  return map[I18n.getCurrent()] || map.fr || '';
}

/** Critère d'un badge dans la langue du joueur (recette #38-C) : « Depth ≥ 100 m », « Profondeur ≥ 100 m »… */
function badgeCriterionText(c) {
  if (!c || !c.condition) return '';
  const type = c.condition === 'blocks_of_type' && c.blockId && typeof Blocks !== 'undefined' ? Blocks.byId(c.blockId) : null;
  const block = c.condition === 'blocks_of_family' ? t(`badges.family.${c.blockId}`) : (type ? Blocks.displayName(type) : (c.blockId || ''));
  const key = `badges.cond.${c.condition}`;
  return I18n.has(key) || I18n.has(key, 'fr') ? t(key, { n: Number(c.threshold).toLocaleString(I18n.intl()), block }) : '';
}

/**
 * Déblocage (recette #38-E) : toast discret « 🏅 Badge débloqué : … » qui n'interrompt pas le minage,
 * historisé dans Paramètres → Historique des notifications (#26), puis confirmé au serveur pour qu'il
 * ne soit plus renvoyé (F5, reconnexion, autre appareil). Le serveur renvoie la notification tant
 * qu'elle n'est pas confirmée : _badgeToasted évite un second toast dans la même page.
 */
const _badgeToasted = new Set();
function _onBadgesEarned(list) {
  const fresh = list.filter(b => b && typeof b.id === 'string' && !_badgeToasted.has(b.id));
  fresh.forEach(b => _badgeToasted.add(b.id));
  if (fresh.length > 3) {
    // Plusieurs badges d'un coup (paliers repris des données déjà prouvées) : un seul message, pas une rafale
    showAchievement('🏅', t('badges.toast_many', { n: fresh.length }), 'success', { cat: 'mine', ev: 'badge' });
  } else {
    fresh.forEach((b, i) => setTimeout(() => showAchievement('🏅', t('badges.toast', { name: _badgeText(b.names) || b.id }), 'success', { cat: 'mine', ev: 'badge', key: `badge:${b.id}` }), i * 600));
  }
  const ids = list.map(b => b && b.id).filter(id => typeof id === 'string');
  if (ids.length) _apiFetch('POST', '/api/me/badges/seen', { ids }).catch(() => {});   // échec : renvoyé à la prochaine sauvegarde
  if (isViewActive('profile')) renderBadges({ force: true });
  else _badgesCache = null;   // prochain affichage du Profil : badges relus
}

// ── Événements mensuels (#56) ─────────────────────────────────────────────────
// Objets tirés par le serveur sur le minage validé ; souvenirs conservés après l'événement.

function _onEventFinds(list) {
  // #56 (10/11) : chaque acquisition confirmée par le serveur ouvre la fenêtre de découverte ; repli toast sans identifiant
  list.forEach((f, i) => {
    if (Number.isSafeInteger(f && f.discoveryId)) return;
    setTimeout(() => showAchievement(f.icon || '🎁', t('events.toast', { name: _badgeText(f.names) }), 'success', { cat: 'mine', ev: 'souvenir' }), i * 600);
  });
  const shown = list.filter(f => Number.isSafeInteger(f && f.discoveryId));
  shown.forEach(f => _discSignal(f.icon));
  _queueDiscoveries(shown);
  _loadSouvenirBonuses();   // nouveau type possédé → son bonus s'applique aussitôt (#81)
  if (isViewActive('collection')) renderEvents({ force: true });
  else setNavBadge('collection');
}

// ── Fenêtre de découverte d'un souvenir (#56, décision du propriétaire du 10/11) ──
// Une fenêtre par acquisition réelle (identifiant serveur), fermée par le joueur, puis acquittée :
// non acquittée (F5, coupure, autre appareil) → présentée au chargement suivant, jamais deux fois ici.
// Pendant l'affichage, les coups manuels sont ignorés (onBlockHit) ; le minage auto et la sauvegarde continuent.
const _discQueue = [];
const DISC_KICKER = { commun: 'events.disc_commun', 'peu-commun': 'events.disc_peu_commun', rare: 'events.disc_rare',
  epique: 'events.disc_epique', legendaire: 'events.disc_legendaire' };
const _discSeen = new Set();
// Objets de collection (#120) : « Nouvel objet de collection ! » pour commun / peu commun, puis mêmes titres que les souvenirs
const COL_KICKER = { ...DISC_KICKER, commun: 'collection.disc_commun', 'peu-commun': 'collection.disc_peu_commun' };
let _discCur = null;
let _discOpener = null;

function discoveryOpen() { return !!_discCur; }

// ── Découvertes différées pendant la Rage (#120, GO du propriétaire du 28/12/2026) ──
// La découverte est acquise tout de suite ; seule sa FENÊTRE attend, dans la même file, la fin réelle de la Rage (naturelle ou
// potion), puis un écran libre (ni CAPTCHA, ni duel, ni autre fenêtre). Jamais concernés : CAPTCHA, éviction, confirmations.
const DISC_WAIT_MS = 400;
const RAGE_UNKNOWN_MAX_MS = 8000;   // après un F5, attente maximale de l'état de la Rage (serveur muet : on n'attend plus)
let _rageUnknownUntil = 0;
// CAPTCHA ; mine d'essai des potions (sa propre Rage) ; grotte sauvage : retirées du DOM à leur fermeture
const DISC_BLOCKERS = '#antibot-modal:not([hidden]), .rt-modal, .wc-modal';
let _discWaitTimer = 0;
let _discDeferred = false;          // la prochaine fenêtre a attendu : elle s'ouvre seule, sur un écran libre, armée (#163)

/** Rage en cours, en train de démarrer, ou pas encore connue juste après un chargement. */
function _rageBusy() {
  if (typeof DigRage === 'undefined') return false;
  return DigRage.isActive() || DigRage.isStarting() || (!!_account && !DigRage.isKnown() && Date.now() < _rageUnknownUntil);
}
function _otherDialogOpen() {
  return [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(d => !d.hidden && d.getClientRects().length > 0);
}
function _discHeld() {
  return _rageBusy() || document.querySelectorAll(DISC_BLOCKERS).length > 0
    || (typeof DigPvp !== 'undefined' && !!DigPvp.busy) || (_discDeferred && _otherDialogOpen());
}
/** Signal bref pendant la Rage : message de la zone d'événements, sans interaction, jamais sur le bloc ni dans l'historique. */
function _discSignal(icon) {
  if (typeof DigRage === 'undefined' || !DigRage.isActive()) return;
  DigToasts.show({ icon: String(icon || '✨').slice(0, 16), text: t('events.disc_signal'), type: 'success' });
}
/** Autre fenêtre d'information (coffre, trophée) : même file ; `open` l'affiche, la suivante attend sa fermeture. */
function _queueWindow(open) {
  _discQueue.push({ kind: 'window', open });
  _showNextDiscovery();
}

// Objets de collection pas encore vus : le serveur ne les représente pas (contrairement aux souvenirs et aux œufs), leur
// identifiant est donc gardé sur l'appareil, par compte, jusqu'à la fermeture de la fenêtre (F5, coupure pendant une Rage).
const _colPendingKey = () => `dig_disc_pending:${_account.id}`;
function _colPending() {
  try { const l = JSON.parse(localStorage.getItem(_colPendingKey())); return Array.isArray(l) ? l.filter(x => typeof x === 'string').slice(0, 50) : []; } catch (_) { return []; }
}
function _setColPending(ids) {
  try { if (ids.length) localStorage.setItem(_colPendingKey(), JSON.stringify(ids)); else localStorage.removeItem(_colPendingKey()); } catch (_) { /* stockage indisponible */ }
}
/** Au chargement du compte : fenêtres jamais fermées, seulement pour des objets réellement possédés. */
function _restoreCollectionDiscoveries() {
  if (!_account) return;
  const ids = _colPending();
  if (!ids.length) return;
  const owned = ids.filter(id => GameState.collection.includes(id));
  if (owned.length !== ids.length) _setColPending(owned);   // sauvegarde pas partie avant le F5 : l'objet retombera
  for (const id of owned) { const find = Collection.getById(id); if (find) _queueCollectionDiscovery(find); }
}

function _queueDiscoveries(list) {
  for (const d of list || []) {
    if (!d || typeof d !== 'object') continue;
    if (d.kind === 'egg') {
      // Œuf réel (#163, recette du 24/12) : vraie fenêtre volontaire, une par œuf et par page ; acquittée (seen) seulement
      // à la fermeture VOLONTAIRE → représentée au chargement suivant si la page se ferme avant (F5, reconnexion)
      const key = `egg:${d.uuid}`;
      if (typeof d.uuid !== 'string' || _discSeen.has(key)) continue;
      _discSeen.add(key);
      _discQueue.push(d);
      continue;
    }
    if (d.kind === 'seal') {   // #232 : première découverte d'un sceau ; acquittée à la fermeture, comme un œuf
      const key = `seal:${d.sealId}`;
      if (_discSeen.has(key)) continue;
      _discSeen.add(key);
      _discQueue.push(d);
      continue;
    }
    if (d.kind === 'page') {   // #292 : morceau du Grimoire, même fenêtre et même acquittement
      const key = `page:${d.page}:${d.piece}`;
      if (_discSeen.has(key)) continue;
      _discSeen.add(key);
      _discQueue.push(d);
      continue;
    }
    if (d.kind === 'orchard_seed') {   // #241 : première graine d'une espèce de verger, même fenêtre et même acquittement
      const key = `orchard:${d.seed}`;
      if (_discSeen.has(key)) continue;
      _discSeen.add(key);
      _discQueue.push(d);
      continue;
    }
    if (d.kind === 'collection') {
      // Objet de collection (#120) : acquisition déjà faite dans la sauvegarde (Collection.add / addServerFinds),
      // une fenêtre par objet et par page ; rien à acquitter côté serveur (un seul exemplaire, jamais redonné).
      const key = `col:${d.itemId}`;
      if (typeof d.itemId !== 'string' || _discSeen.has(key)) continue;
      _discSeen.add(key);
      if (_account) _setColPending([...new Set([..._colPending(), d.itemId])]);
      _discQueue.push(d);
      continue;
    }
    const id = d.discoveryId;
    if (!d.preview && (!Number.isSafeInteger(id) || _discSeen.has(id))) continue;
    if (!d.preview) {
      _discSeen.add(id);
      // Journal (#106) : noté une seule fois par découverte, même si le serveur la représente (F5)
      _logMineEvent(String(d.icon || '🎁').slice(0, 8), t('events.toast', { name: _badgeText(d.names) || d.itemId || '' }), 'success', 'souvenir', `disc:${id}`);
    }
    _discQueue.push(d);
  }
  if (_discCur) _discMoreText();   // fenêtre déjà ouverte (#120) : « Encore N découverte(s) » tenu à jour
  _showNextDiscovery();
}

function _discMoreText() {
  const more = document.getElementById('discovery-more');
  if (!more) return;
  more.hidden = !_discQueue.length;
  more.textContent = _discQueue.length ? t('events.disc_more', { n: _discQueue.length }) : '';
}

// ── Bonus des souvenirs possédés (#81, décision du propriétaire du 04/12) ──────
// Calculés par le serveur (un par TYPE possédé, mode global OFF → aucun) ; rechargés au démarrage,
// après chaque découverte et toutes les 10 minutes (autre appareil, échange #93, arrêt d'urgence).
/**
 * Œufs fossilisés (#135) : fenêtre de découverte d'un œuf RÉEL non encore vu (trouvé ici, sur un autre appareil ou avant
 * un F5). Présentée une fois, puis acquittée côté serveur. Un compte sans accès reçoit un 404 : rien ne s'affiche.
 */
let _creatureDiscBusy = false;
async function _creatureDiscoveries() {
  if (typeof DigCreatures === 'undefined' || !_account || _creatureDiscBusy) return;
  _creatureDiscBusy = true;
  try {
    const d = await DigCreatures.load(_apiFetch).catch(() => null);
    // #163 (recette du 24/12) : fenêtre de découverte VOLONTAIRE (#56) au lieu de la fiche ; plus d'acquittement à
    // l'ouverture (la fenêtre pouvait se fermer sous les taps de minage et ne plus jamais revenir)
    const eggs = d && Array.isArray(d.eggs) ? d.eggs.filter(e => e.real && !e.seen) : [];
    for (const m of DigCreatures.missedLogs(eggs)) if (NotifLog.add({ icon: '🥚', type: 'success', cat: 'mine', ev: 'egg', ...m })) _onNotifLogged();   // #244 : annonce perdue (F5, autre appareil)
    if (eggs.length) _queueDiscoveries(DigCreatures.discoveries(eggs));   // #206 : œufs de progression regroupés
    if (d && d.seals && typeof DigSeals !== 'undefined') _queueDiscoveries(d.seals.list.filter(s => !s.seen).map(s => DigSeals.sheet(s.id, d.seals)));   // #232
    if (d && d.seedNews && typeof DigVillage !== 'undefined') _queueDiscoveries(d.seedNews.map(DigVillage.seedSheet));   // #241
  } finally { _creatureDiscBusy = false; }
}

async function _loadSouvenirBonuses() {
  if (!_account) { GameState.setEventBonuses([], null); GameState.eventBonusLabels = {}; GameState.harvestCents = {}; return; }
  let res;
  try { res = await _apiFetch('GET', '/api/me/souvenir-bonuses'); } catch (_) { return; }
  if (res && res.ok && typeof GameState !== 'undefined' && typeof GameState.setDayBoost === 'function') GameState.setDayBoost(res.data.dayBoost);   // 🎁 bonus du jour (#68), même hors mode serveur
  if (res && res.ok && Array.isArray(res.data.bonuses)) {
    GameState.setEventBonuses(res.data.bonuses, res.data.caps);
    GameState.eventBonusLabels = res.data.labels && typeof res.data.labels === 'object' ? res.data.labels : {};   // #108 : noms des souvenirs possédés
    GameState.harvestCents = res.data.harvest && typeof res.data.harvest === 'object' ? res.data.harvest : {};   // #204 : affichage seulement
    try { renderStats(); } catch (_) { /* jeu pas encore affiché : l'en-tête sera rendu au démarrage */ }
  }
}
if (typeof setInterval === 'function') setInterval(() => { if (!document.hidden) _loadSouvenirBonuses(); }, 600_000);

/** 🎁 Multiplicateur du bonus du jour des missions (#68) ; 1 si absent ou expiré. */
function _dayBoostMult() {
  return typeof GameState.getDayBoostMultiplier === 'function' ? GameState.getDayBoostMultiplier() : 1;
}

/**
 * Pièces d'un bloc détruit (#133) : calcul UNIQUE partagé avec la fiche « Détail du bloc » (BlockTrace.coinsNow) —
 * principal = ⌈pièces du bloc × Sac × reliques × réglage × boost × bonus du jour⌉ (inchangé) ; part des bonus
 * « % de pièces » (souvenirs et trophées, sans plafond de cumul) calculée en UNE fois sur le montant brut, convertie
 * en millionièmes de pièce (#113) : les centimes atteints sont crédités tout de suite (10 + 1 % = 10,10), la
 * fraction plus petite que 0,01 reste dans GameState.coinSub (sauvegardée). Jamais d'arrondi vers le haut de la part.
 * @returns {{ main: number, part: number, cents: number }} pièces principales à créditer, part % calculée,
 *   centimes de la part crédités maintenant
 */
function _blockCoins(baseReward, type) {
  const ct = BlockTrace.coinsNow(baseReward, type);
  return { main: ct.main, part: ct.part, cents: ct.micro > 0 ? GameState.addMicroCoins(ct.micro) : 0 };
}

/**
 * Gain des souvenirs affiché pendant le minage : UNE seule étiquette ✨ pour la part des bonus « % de
 * pièces » (distincte du Sac et des boosts, déjà dans le « +N 💰 »). Montant réellement crédité au centime
 * (« ✨ +0,10 ») ; sous 0,01, « ✨ < 0,01 » sans jamais afficher « +0 » (#113).
 */
let _souvenirFloatMs = 0;
function _souvenirCoinFloat(sc, cx, cy) {
  if (!(sc.part > 0)) return;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!sc.cents && now - _souvenirFloatMs < 400) return;   // pression de clics : pas d'empilement d'étiquettes
  _souvenirFloatMs = now;
  const text = sc.cents > 0 ? t('notif.souvenir_coin_credit', { v: NumFmt.coinsExact(sc.cents) })
    : t('notif.souvenir_coin_acc', { v: t('notif.souvenir_lt', { v: NumFmt.exact(0.01) }) });
  spawnFloatText(text, 'coin coin-souvenir', cx - 10, cy - 52);
}

/** Solde renvoyé par le serveur (coffre acheté, mission déjà payée) : centimes exacts si fournis (#113). */
function _applyServerCoins(data) {
  if (Number.isSafeInteger(data?.newCoinsCents) && data.newCoinsCents >= 0) GameState.coinsCents = data.newCoinsCents;
  else GameState.coins = data?.newCoins ?? 0;
}

async function _loadPendingDiscoveries() {
  if (!_account) return;
  let res;
  try { res = await _apiFetch('GET', '/api/me/event-discoveries'); } catch (_) { return; }
  if (res && res.ok && Array.isArray(res.data.discoveries)) _queueDiscoveries(res.data.discoveries);
}

function _showNextDiscovery() {
  if (_discCur || !_discQueue.length) return;
  const modal = document.getElementById('discovery-modal');
  if (!modal) return;
  if (_discHeld()) {   // #120 : Rage, CAPTCHA, duel… → la file attend, l'ordre est gardé
    _discDeferred = true;
    if (!_discWaitTimer) _discWaitTimer = setTimeout(() => { _discWaitTimer = 0; _showNextDiscovery(); }, DISC_WAIT_MS);
    return;
  }
  const late = _discDeferred;
  _discDeferred = false;
  const d = _discQueue.shift();
  if (d.kind === 'window') {
    try { d.open(); } finally { if (_discQueue.length) { _discDeferred = true; _showNextDiscovery(); } }
    return;
  }
  _discCur = d;
  const $ = id => document.getElementById(id);
  if (d.kind === 'egg') { _discArm(modal); _showEggDiscovery(modal, d); return; }
  if (d.kind === 'seal' || d.kind === 'orchard_seed' || d.kind === 'page') { _discArm(modal); _showEggDiscovery(modal, d); return; }   // #232 : même fenêtre volontaire
  _discArmedAt = 0;   // souvenirs et collection (#56/#120) : comportement inchangé
  const art0 = $('discovery-art'); if (art0 && art0.classList) art0.classList.remove('disc-egg', 'disc-egg-group');
  const alt0 = $('btn-discovery-alt'); if (alt0) alt0.hidden = true;
  const rarity = Object.prototype.hasOwnProperty.call(DISC_KICKER, d.rarity) ? d.rarity : 'commun';
  const col = d.kind === 'collection';
  const name = col ? d.name : (_badgeText(d.names) || d.itemId || '');
  $('discovery-inner').className = `disc-rarity-${rarity}`;
  $('discovery-preview').hidden = !d.preview;
  $('discovery-preview').textContent = d.preview ? t('events.disc_preview') : '';
  $('discovery-kicker').textContent = `✨ ${t(col ? COL_KICKER[rarity] : DISC_KICKER[rarity])}`;
  const art = $('discovery-art');
  art.textContent = '';
  if (typeof d.image === 'string' && /^\/[^/]/.test(d.image)) {   // image publiée (chemin du site) ; sinon l'emoji
    const img = document.createElement('img');
    img.src = d.image; img.alt = '';
    img.onerror = () => { art.textContent = d.icon || '🎁'; };
    art.appendChild(img);
  } else art.textContent = d.icon || '🎁';
  const badge = document.createElement('span');
  badge.className = `rarity-badge rarity-${rarity}`;
  badge.textContent = t('rarity.' + rarity.replace('-', '_'));
  $('discovery-rarity').replaceChildren(badge);
  $('discovery-title').textContent = name;
  $('discovery-event').textContent = col ? t('collection.disc_series', { name: d.seriesLabel })
    : t('events.disc_event', { name: `${d.eventIcon || '🎉'} ${_badgeText(d.eventNames)}` });
  $('discovery-desc').textContent = col ? d.story : (_badgeText(d.descs) || '');
  // Bonus #81 débloqué (décision du propriétaire du 05/12) : effet réel envoyé par le serveur (même source que la
  // fiche Collection), condition jour/matériau, valeur et état à cet instant ; double #93 → ne multiplie pas l'effet.
  const bonusBox = $('discovery-bonus');
  bonusBox.textContent = '';
  bonusBox.hidden = true;
  const dup = d.duplicate && d.qty > 1;
  if (!col && d.bonus && typeof MicroBonus !== 'undefined') {
    const lang = I18n.getCurrent();
    let effect = '', state = null;
    try { effect = MicroBonus.describe({ ...d.bonus, extras: null }, lang); state = MicroBonus.stateAt(d.bonus, Date.now(), lang); } catch (_) { effect = ''; }
    if (effect) {
      const head = document.createElement('p');
      head.className = 'disc-bonus-head';
      head.textContent = t(dup ? 'events.disc_bonus_dup' : 'events.disc_bonus');
      const eff = document.createElement('p');
      eff.className = 'disc-bonus-effect';
      eff.textContent = effect;
      bonusBox.append(head, eff);
      if (state && state.text) {
        const st = document.createElement('p');
        st.className = `disc-bonus-state disc-bonus-${state.code}`;
        st.textContent = state.text;
        bonusBox.appendChild(st);
      }
      // Second effet v2 « pioche économe » (05/12) : sa ligne et son propre état
      for (const x of Array.isArray(d.bonus.extras) ? d.bonus.extras : []) {
        let txt = '';
        try { txt = MicroBonus.describeWithState(x, lang, Date.now()); } catch (_) { txt = ''; }
        if (!txt) continue;
        const p = document.createElement('p');
        p.className = 'disc-bonus-effect disc-bonus-extra';
        p.textContent = `+ ${txt}`;
        bonusBox.appendChild(p);
      }
      bonusBox.hidden = false;
    }
  }
  $('discovery-note').textContent = col ? t(d.total > 0 ? 'collection.disc_keep_progress' : 'collection.disc_keep', { n: d.owned, total: d.total })
    : dup ? t(bonusBox.hidden ? 'events.disc_dup' : 'events.disc_dup_short', { n: d.qty }) : t('events.disc_keep');
  _discMoreText();
  const close = $('btn-discovery-close');
  close.textContent = t('events.disc_continue');
  close.onclick = () => { if (_discArmed()) _closeDiscovery(); };
  // Fermeture manuelle seulement (bouton, Entrée/Espace dessus, Échap) : un clic à côté ne ferme pas
  modal.onclick = null;
  modal.onpointerdown = null;
  modal.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); if (_discArmed()) _closeDiscovery(); }
    else if (e.key === 'Tab') { e.preventDefault(); close.focus(); }
  };
  if (late) _discArm(modal);   // #120 : ouverte seule à la fin d'une Rage → les derniers coups ne la ferment pas
  if (!_discOpener) _discOpener = document.activeElement;
  modal.hidden = false;
  close.focus();
}

/**
 * Fenêtre « armée » après un court délai (#163) : un tap de minage déjà en cours au moment où elle s'ouvre ne la ferme
 * pas par accident (boutons inactifs 0,9 s). Le fond ne ferme jamais la fenêtre.
 */
const DISC_ARM_MS = 900;
let _discArmedAt = 0;
function _discArm(modal) {
  _discArmedAt = Date.now() + DISC_ARM_MS;
  const inner = document.getElementById('discovery-inner');
  if (inner && inner.classList) {
    inner.classList.add('disc-arming');
    setTimeout(() => { if (inner.classList) inner.classList.remove('disc-arming'); }, DISC_ARM_MS);
  }
  // Les taps/pointeurs sur le fond ne traversent jamais vers le bloc (minage suspendu pendant la fenêtre)
  modal.onpointerdown = e => { if (e.target === modal) e.preventDefault(); };
}
const _discArmed = () => Date.now() >= _discArmedAt;

/** Découverte d'un œuf réel (#163) : visuel de l'œuf, nom/édition/numéro, félicitations ; l'espèce reste secrète. */
function _showEggDiscovery(modal, d) {
  const $ = id => document.getElementById(id);
  const C = typeof DigCreatures !== 'undefined' ? DigCreatures : null;
  const tr = (k, v) => (C ? C.tr(k, v) : k);
  // #168 : œuf de Noël → habillage festif (halo or/rouge, flocons légers) ; l'espèce reste secrète
  const seal = d.kind === 'seal' || d.kind === 'orchard_seed' || d.kind === 'page';   // #232, #241, #292 : textes et boutons fournis par la découverte
  $('discovery-inner').className = seal && d.rarity ? `disc-rarity-${d.rarity}` : d.festive ? 'disc-rarity-egg disc-xmas' : 'disc-rarity-egg';
  $('discovery-preview').hidden = true;
  $('discovery-kicker').textContent = d.kicker || `🎉 ${tr('disc_congrats')}`;
  const art = $('discovery-art');
  art.textContent = '';
  art.classList.add('disc-egg');
  art.classList.toggle('disc-xmas-art', !!d.festive);
  art.classList.toggle('disc-egg-group', Array.isArray(d.group));
  if (Array.isArray(d.group)) {   // #206 : plusieurs œufs de progression d'un coup, une seule fenêtre
    for (const g of d.group) {
      const fig = document.createElement('span'); fig.className = 'disc-egg-one';
      if (g.image) { const img = document.createElement('img'); img.src = g.image; img.alt = ''; fig.appendChild(img); } else fig.append('🥚');
      for (const txt of [g.label, g.type]) { const l = document.createElement('small'); l.textContent = txt; fig.appendChild(l); }
      art.appendChild(fig);
    }
  } else if (typeof d.image === 'string' && /^\/[^/]/.test(d.image)) {
    const img = document.createElement('img');
    img.src = d.image; img.alt = '';
    img.onerror = () => { art.textContent = '🥚'; };
    art.appendChild(img);
  } else art.textContent = '🥚';
  $('discovery-rarity').replaceChildren();
  if (seal && d.rarity) {
    const b = document.createElement('span'); b.className = `rarity-badge rarity-${d.rarity}`; b.textContent = t('rarity.' + d.rarity.replace('-', '_'));
    $('discovery-rarity').appendChild(b);
  }
  $('discovery-title').textContent = d.title || '';
  $('discovery-event').textContent = d.context || '';
  $('discovery-desc').textContent = d.story || '';
  $('discovery-bonus').textContent = ''; $('discovery-bonus').hidden = true;
  $('discovery-note').textContent = seal ? d.note : d.group ? tr('disc_secret_group') : `${tr('disc_secret')} ${tr('disc_note')}`.trim();
  _discMoreText();
  const close = $('btn-discovery-close');
  close.textContent = seal ? d.ok : tr('disc_ok');
  close.onclick = () => { if (_discArmed()) _closeDiscovery(); };
  const alt = $('btn-discovery-alt');
  if (alt) {
    alt.hidden = false;
    alt.textContent = seal ? d.go : d.group ? `🎒 ${tr('pg_view')}` : tr('disc_inv');
    alt.onclick = () => { if (!_discArmed()) return; _closeDiscovery(); if (d.kind === 'orchard_seed') DigVillage.goToOrchard(); else if (d.kind === 'page') _openGrimoire(); else if (seal) _openSeal(d); else _openEggInventory(d.card); };
  }
  modal.onclick = null;
  modal.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); if (_discArmed()) _closeDiscovery(); }
    else if (e.key === 'Tab') {
      e.preventDefault();
      const f = [close, alt].filter(x => x && !x.hidden);
      const i = f.indexOf(document.activeElement);
      f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
    }
  };
  if (!_discOpener) _discOpener = document.activeElement;
  modal.hidden = false;
  close.focus();
}

/** Sceau trouvé (#232) : page des Diglings s'il y en a un à qui l'enseigner, sinon la fiche du sceau. */
function _openSeal(d) {
  try {
    if (d.pets && _invAccess.creatures) { switchView('collection'); _setCollectionTab('creatures', { focus: true }); }
    DigSeals.open({ seal: d.sealId, done: () => DigCreatures.load(_apiFetch).then(() => { if (isViewActive('collection')) _setCollectionTab(_collTab); }).catch(() => {}) });
  } catch (_) { /* navigation indisponible : le sceau est déjà en réserve */ }
}

/** « Voir mon œuf » : Collection → 🎒 Inventaire → 🥚 Objets spéciaux. */
let _invTabNext = null;
/** Amène une carte à l'écran dès que la liste est chargée (3 s au plus). */
function _showWhenReady(selector, tries = 15) {
  const e = document.querySelector(selector);
  if (e && e.getClientRects().length) return e.scrollIntoView({ block: 'center' });
  if (tries > 0) setTimeout(() => _showWhenReady(selector, tries - 1), 200);
}

function _openEggInventory(card) {
  try {
    if (!_invAccess.inventory) return;
    _invTabNext = 'egg';
    switchView('collection');
    _setCollectionTab('inventory', { focus: true });
    if (typeof card === 'string') _showWhenReady(card);
  } catch (_) { /* navigation indisponible : la fenêtre est déjà fermée, rien n'est perdu */ }
}

function _closeDiscovery() {
  const d = _discCur;
  if (!d) return;
  const modal = document.getElementById('discovery-modal');
  modal.hidden = true;
  _discCur = null;
  if (d.kind === 'collection' && _account) _setColPending(_colPending().filter(id => id !== d.itemId));   // vue : plus jamais représentée
  // Œuf (#163) : vu seulement après une fermeture volontaire ; échec réseau → représenté au prochain chargement
  if (d.kind === 'seal') _apiFetch('POST', '/api/seals/seen', { sealIds: [d.sealId] }).catch(() => {});   // #232
  else if (d.kind === 'orchard_seed') _apiFetch('POST', '/api/orchard/seen', { seeds: [d.seed] }).catch(() => {});   // #241
  else if (d.kind === 'page') _apiFetch('POST', '/api/grimoire/seen', { page: d.page, piece: d.piece }).catch(() => {});   // #292
  else if (d.kind === 'egg') _apiFetch('POST', '/api/creatures/seen', { eggUuids: d.uuids || [d.uuid] }).catch(() => {});
  else if (!d.preview && d.kind !== 'collection') _apiFetch('POST', '/api/me/event-discoveries/ack', { ids: [d.discoveryId] }).catch(() => {});   // échec : représentée au prochain chargement
  if (_discQueue.length) { setTimeout(_showNextDiscovery, 200); return; }
  const back = _discOpener;
  _discOpener = null;
  if (back && typeof back.focus === 'function' && document.contains(back)) back.focus();
  if (isViewActive('collection')) renderEvents({ force: true });
}

/**
 * Objet de collection trouvé (#120, retour du propriétaire du 07/12) → même fenêtre que les souvenirs
 * d'événement : image, nom, rareté, collection/saison, progression de la série. Appelé seulement après
 * l'ajout réel (Collection.tryDrop / addServerFinds / coffre : objet absent avant, un seul exemplaire) ;
 * données figées à cet instant (catalogue rechargé ensuite : sans effet sur la fenêtre ouverte).
 * @returns {boolean} true si la fenêtre est (ou sera) présentée
 */
function _queueCollectionDiscovery(find) {
  if (!find || typeof find.id !== 'string' || typeof document === 'undefined' || !document.getElementById('discovery-modal')) return false;
  const series = Collection.seriesOf(find);
  const season = series && series.seasonId != null ? Collection.SEASONS[series.seasonId] : null;
  const items = series ? Collection.FINDS.filter(f => (f.seriesId || 'origines') === series.id && (f.active !== false || GameState.collection.includes(f.id))) : [];
  _queueDiscoveries([{
    kind: 'collection', itemId: find.id, name: Collection.displayName(find), story: Collection.story(find) || '',
    icon: String(find.icon || '❔').slice(0, 16), image: typeof find.image === 'string' ? find.image : null,
    rarity: typeof find.rarity === 'string' ? find.rarity : 'commun',
    seriesLabel: `${(series && series.icon) || '📦'} ${Collection.seriesName(series)}${season && season.name ? ' · ' + season.name : ''}`,
    owned: items.filter(f => GameState.collection.includes(f.id)).length, total: items.length,
  }]);
  return true;
}

/** Aperçu admin (?apercu-decouverte=1#apercu=…) : objet préparé par le panel, passé dans le fragment d'URL ; rien n'est envoyé au serveur. */
function _discoveryPreviewFromAdmin() {
  if (!/[?&]apercu-decouverte=1\b/.test(location.search) || !location.hash.startsWith('#apercu=')) return;
  let d;
  try { d = JSON.parse(decodeURIComponent(location.hash.slice(8))); } catch (_) { d = null; }
  try { history.replaceState(null, '', location.pathname); } catch (_) { /* adresse laissée telle quelle */ }
  if (!d || typeof d !== 'object') return;
  _queueDiscoveries([{ preview: true, icon: String(d.icon || '🎁').slice(0, 16), image: typeof d.image === 'string' ? d.image : null, names: d.names, descs: d.descs,
    rarity: d.rarity, eventIcon: String(d.eventIcon || '🎉').slice(0, 16), eventNames: d.eventNames, duplicate: false }]);
}

let _eventsReq = 0;
let _eventsData = null;        // dernière réponse GET /api/events (vue Événements, #114)
let _eventsMonth = null;       // mois passé ouvert (id d'événement) ou null : liste des tuiles
let _eventsMonthScroll = 0;    // défilement de la vue avant l'ouverture d'un mois (restauré au retour)
let _eventsBonusOpen = false;  // page « Bonus » ouverte à la place de la grille (#176)
let _eventsBonusScroll = 0;    // défilement de la grille avant son ouverture (restauré au retour)
let _sbFilter = { block: '', day: 0 };   // #176 : filtres du détail — '' | 'c:<catégorie>' | 'b:<bloc>' ; jour 0 (tous) | 1–7 (lundi = 1)
let _eventsAt = 0;             // heure de la dernière lecture réussie
let _eventsUid = null;         // compte de cette lecture
const EVENTS_CACHE_MS = 30_000;

/** Date de fin courte et exacte (« 31/12 ») : dernier instant de l'événement, heure de Bruxelles (#114). */
function _eventDayShort(iso, lang = I18n.intl()) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  // ends_at = minuit du lendemain (ex. 01/01 00:00) : le dernier jour trouvable est la veille
  return new Date(ms - 1).toLocaleDateString(lang, { day: '2-digit', month: '2-digit', timeZone: 'Europe/Brussels' });
}
function _eventDayLong(iso, lang = I18n.intl()) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms - 1).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' });
}

/** Types distincts trouvés / total publié d'un événement (un double ne compte pas deux fois, un objet retiré non plus). */
function _eventCount(ev) {
  const counted = ev.items.filter(i => !i.retired);
  const n = counted.filter(i => i.found).length;
  const total = Number.isInteger(ev.total) && ev.total >= n ? ev.total : counted.length;
  return { n, total };
}

/** Carte d'un souvenir (case « ? » : rareté seule, décision du 05/12 ; ×N seulement pour un souvenir possédé, #93). */
function _eventCardHtml(ev, it, lang) {
  const icon = it.found ? (it.image ? `<img src="${escapeHtml(it.image)}" alt="" loading="lazy">` : escapeHtml(it.icon)) : '?';
  const name = it.found ? _badgeText(it.names) : t('collection.to_discover');
  const rarLabel = t(RarityUi.i18nKey(it.rarity));
  const card = `<button type="button" class="find-card${it.found ? ' found' : ''} find-rarity-${it.found ? escapeHtml(RarityUi.normalize(it.rarity)) : 'unknown'} ${RarityUi.cardClass(it.rarity)}"`
    + ` data-ev="${escapeHtml(ev.id)}" data-item="${escapeHtml(it.id)}" title="${escapeHtml(rarLabel)}"`
    + ` aria-label="${escapeHtml(RarityUi.cardLabel(it.found ? name : t('collection.unknown_title'), it.rarity, t))}">`
    + `<div class="find-icon">${icon}</div><div class="find-name">${escapeHtml(name)}</div>`
    + `<div class="find-rar" aria-hidden="true">${escapeHtml(rarLabel)}</div>`
    + (it.found && it.bonus ? `<span class="find-bonus" title="${escapeHtml(MicroBonus.describe(it.bonus, lang))}" aria-hidden="true">✨</span>` : '')
    // #93 + décision du 05/12 : ×1, ×2, ×3… affiché pour chaque souvenir possédé, ×1 compris (jamais en collection hebdomadaire)
    + (it.found ? `<span class="find-qty" aria-label="${escapeHtml(_ownedLabel(it.qty))}">×${Math.max(1, Number(it.qty) || 1)}</span>` : '') + '</button>';
  // #137 (19/12) : raccourci « Échanger un double » sur la grille, seulement avec un double libre et les échanges ouverts
  // (bouton voisin de la carte, jamais imbriqué ; ouvre l'onglet Échanges avec la carte présélectionnée, sans rien envoyer)
  if (!(it.found && Number(it.tradeable) > 0 && _tradesAccess.allowed)) return card;
  const label = `${t('events.trade_short_aria', { name })}`;
  return `<div class="find-cell">${card}<button type="button" class="find-trade" data-trade-ev="${escapeHtml(ev.id)}" data-trade-item="${escapeHtml(it.id)}"`
    + ` aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">🔄</button></div>`;
}

/**
 * Vue « 🎉 Événements » de Collection (#114, retour du propriétaire du 06/12) :
 *  1. mois EN COURS : un seul en-tête « 🎄 Noël sous la mine · 11/31 » + ?, pastilles de rareté et « Jusqu'au 31/12 »
 *     (touche → fiche de l'événement), puis la grille complète (×1/×2/×3 sur les cartes possédées) ;
 *  2. bouton « ✨ Bonus » dans cet en-tête : page Bonus à la place de la grille, avec retour (#176) ;
 *  3. mois passés : UNE tuile par mois « 🏛️ Novembre… · 9/30 » ; toucher ouvre la grille du mois à la place de la
 *     liste, avec retour (bouton, Échap, retour Android) et défilement restauré. Une seule grille passée dans le DOM.
 * Règles (doubles, bonus permanents, cumul) : seulement dans le ? « Souvenirs du mois » et la fiche des objets.
 */
async function renderEvents({ force = false } = {}) {
  const el = document.getElementById('events-panel');
  if (!el) return;
  if (_collTab !== 'events') { el.innerHTML = ''; return; }   // vue masquée : rien dans le DOM
  // Alterner les onglets ne relit pas le serveur pendant 30 s (limite partagée avec les actualités) ;
  // une découverte ou un double force la relecture
  const uid = typeof _account !== 'undefined' && _account ? _account.id : null;   // autre compte : relecture
  if (!force && _eventsData && _eventsUid === uid && Date.now() - _eventsAt < EVENTS_CACHE_MS) { el.hidden = false; _drawEvents(el); return; }
  const req = ++_eventsReq;
  let res;
  try { res = await _apiFetch('GET', '/api/events'); } catch (_) { res = null; }
  if (req !== _eventsReq || _collTab !== 'events') return;
  const d = res && res.ok && res.data && Array.isArray(res.data.active) ? res.data : null;
  el.hidden = false;
  if (!d) {
    _eventsData = null;
    el.innerHTML = `<p class="badges-note">${escapeHtml(t('events.load_error'))}</p>`;
    return;
  }
  _eventsData = d;
  _eventsAt = Date.now();
  _eventsUid = uid;
  if (_eventsMonth && !(d.souvenirs || []).some(ev => ev.id === _eventsMonth)) _eventsMonth = null;
  _drawEvents(el);
}

function _drawEvents(el = document.getElementById('events-panel')) {
  const d = _eventsData;
  if (!el || !d) return;
  const lang = I18n.getCurrent();
  const intl = I18n.intl();
  const help = typeof DigHelp !== 'undefined' ? DigHelp.tipHtml('monthly') : '';
  const bonusOn = !!d.souvenirBonus?.enabled;
  if (_eventsBonusOpen && bonusOn) {   // page Bonus (#176) : seule vue dans le DOM
    el.innerHTML = _souvenirBonusSummary(d, lang);
    _bindEventsPanel(el);
    _sbIcons(el);
    return;
  }
  const bonusBtn = bonusOn ? `<button type="button" class="sb-open" data-sb-open="1" aria-label="${escapeHtml(t('events.bonus_title'))}">✨ ${escapeHtml(t('blk.bonus'))} <span aria-hidden="true">›</span></button>` : '';
  let html = '';
  // 1. Mois en cours (normalement un seul événement ; le ? n'est donné qu'une fois)
  d.active.forEach((ev, i) => {
    const { n, total } = _eventCount(ev);
    const until = _eventDayShort(ev.endsAt, intl);
    html += `<section class="collection-series event-series" data-ev="${escapeHtml(ev.id)}" aria-labelledby="ev-title-${i}">`
      + `<div class="collection-week-head collection-week-bar"><h3 class="collection-week-title" id="ev-title-${i}"${i === 0 ? ' data-month-head="1"' : ''}>`
      + `${escapeHtml(ev.icon || '🎉')} ${escapeHtml(_badgeText(ev.names))} · ${n}/${total}</h3>${i === 0 ? help + bonusBtn : ''}</div>`
      + `<div class="collection-rarity">${RarityUi.summaryHtml(ev.items.filter(i => !i.retired).map(i => ({ rarity: i.rarity, found: !!i.found })), t, escapeHtml)}`
      + `<button type="button" class="collection-week-season ev-until" data-ev-sheet="${escapeHtml(ev.id)}">${escapeHtml(t('events.until', { date: until }))}`
      + `${ev.test ? ' · TEST' : ''}</button></div>`
      + `<div class="collection-series-grid">${ev.items.map(it => _eventCardHtml(ev, it, lang)).join('')}</div></section>`;
  });
  if (!d.active.length) {
    html += `<div class="collection-week-head"><h3 class="collection-week-title" data-month-head="1">${UiIcons.lead('evenements', escapeHtml(t('collection.month_title')))}</h3>${help}${bonusBtn}</div>`
      + `<p class="badges-note">${escapeHtml(t('collection.month_none'))}</p>`;
  }
  // Événement annoncé (J-7) : une ligne
  for (const ev of d.upcoming || []) html += `<p class="badges-note">${escapeHtml(ev.icon)} ${escapeHtml(t('events.upcoming', { name: _badgeText(ev.names), date: new Date(ev.startsAt).toLocaleDateString(intl, { day: 'numeric', month: 'long', timeZone: 'Europe/Brussels' }) }))}</p>`;
  // 2. Mois passés
  html += `<div id="month-archives">${_monthArchivesHtml(d, lang)}</div>`;
  el.innerHTML = html;
  _bindEventsPanel(el);
  if (_eventsFocusItem) {   // retour depuis 🔄 Échanges (#137) : la carte d'origine reprend le focus
    const f = _eventsFocusItem;
    _eventsFocusItem = null;
    const c = el.querySelector(`.find-card[data-ev="${CSS.escape(f.ev)}"][data-item="${CSS.escape(f.item)}"]`);
    if (c) { c.scrollIntoView?.({ block: 'center' }); c.focus({ preventScroll: true }); }
  }
}
let _eventsFocusItem = null;

/** Mois passés : liste de tuiles (repliée par défaut) ou grille du mois ouvert. */
function _monthArchivesHtml(d, lang) {
  const past = [...(d.souvenirs || [])].sort((a, b) => String(b.endsAt).localeCompare(String(a.endsAt)));
  if (!past.length) return '';
  const intl = I18n.intl();
  const open = _eventsMonth && past.find(ev => ev.id === _eventsMonth);
  if (open) {
    const { n, total } = _eventCount(open);
    return `<section class="month-detail" aria-labelledby="month-detail-title">`
      + `<button type="button" class="profile-link month-back" data-month-back="1">‹ ${escapeHtml(t('events.past_back'))}</button>`
      + `<div class="collection-week-head collection-week-bar"><h3 class="collection-week-title" id="month-detail-title" tabindex="-1">`
      + `${escapeHtml(open.icon || '🎉')} ${escapeHtml(_badgeText(open.names))} · ${n}/${total}</h3></div>`
      + `<div class="collection-rarity"><span class="collection-week-season">${escapeHtml(t('events.ended', { date: _eventDayShort(open.endsAt, intl) }))}</span></div>`
      + `<div class="collection-series-grid">${open.items.map(it => _eventCardHtml(open, it, lang)).join('')}</div></section>`;
  }
  // Années : un intertitre seulement quand les archives couvrent plusieurs années
  const year = ev => new Date(Date.parse(ev.startsAt || ev.endsAt) - (ev.startsAt ? 0 : 1)).toLocaleDateString('en-GB', { year: 'numeric', timeZone: 'Europe/Brussels' });
  const years = [...new Set(past.map(year))];
  let html = `<h3 class="collection-archives-title month-archives-title">${escapeHtml(t('events.past_title'))}</h3>`;
  years.forEach((y, yi) => {
    const list = past.filter(e => year(e) === y);
    // Plusieurs années : la plus récente ouverte, les précédentes repliées (« 2025 · 12 mois »)
    if (yi > 0) html += `<details class="month-year-group"><summary class="month-year">${escapeHtml(t('events.past_year', { year: y, n: list.length }))}</summary>`;
    else if (years.length > 1) html += `<h4 class="month-year">${escapeHtml(y)}</h4>`;
    html += '<div class="month-tiles">';
    for (const ev of list) {
      const { n, total } = _eventCount(ev);
      const name = _badgeText(ev.names);
      html += `<button type="button" class="month-tile" data-month="${escapeHtml(ev.id)}" aria-label="${escapeHtml(t('events.past_tile_aria', { name, n, total }))}">`
        + `<span class="month-tile-icon" aria-hidden="true">${escapeHtml(ev.icon || '🎉')}</span>`
        + `<span class="month-tile-name">${escapeHtml(name)}</span><span class="month-tile-count" aria-hidden="true">${n}/${total}</span></button>`;
    }
    html += yi > 0 ? '</div></details>' : '</div>';
  });
  return html;
}

function _bindEventsPanel(el) {
  const d = _eventsData;
  const all = [...d.active.map(ev => ({ ev, active: true })), ...(d.souvenirs || []).map(ev => ({ ev, active: false }))];
  el.onclick = e => {
    const tr = e.target.closest?.('.find-trade[data-trade-ev]');
    if (tr) { _openTradeFor(tr.dataset.tradeEv, tr.dataset.tradeItem, 'grid'); return; }
    const card = e.target.closest?.('.find-card[data-ev]');
    if (card) {
      const entry = all.find(x => x.ev.id === card.dataset.ev);
      const it = entry && entry.ev.items.find(i => i.id === card.dataset.item);
      if (it) showEventItemSheet(entry.ev, it, entry.active, card);
      return;
    }
    const sheet = e.target.closest?.('[data-ev-sheet]');
    if (sheet) { const ev = d.active.find(x => x.id === sheet.dataset.evSheet); if (ev) _showEventSheet(ev, sheet); return; }
    const tile = e.target.closest?.('.month-tile[data-month]');
    if (tile) { _openEventMonth(tile.dataset.month); return; }
    if (e.target.closest?.('[data-month-back]')) { _closeEventMonth(); return; }
    const row = e.target.closest?.('[data-sb-ev]');
    if (row) {
      const entry = all.find(x => x.ev.id === row.dataset.sbEv);
      const it = entry && entry.ev.items.find(i => i.id === row.dataset.sbItem);
      if (it) showEventItemSheet(entry.ev, it, entry.active, row);
      return;
    }
    const redraw = focus => {
      const box = document.getElementById('souvenir-bonus');
      if (box) box.outerHTML = _souvenirBonusSummary(d, I18n.getCurrent());
      _sbIcons(document.getElementById('souvenir-bonus'));
      document.querySelector(`#souvenir-bonus ${focus}`)?.focus({ preventScroll: true });
    };
    if (e.target.closest?.('[data-sb-open]')) { _openBonusPage(); return; }
    if (e.target.closest?.('[data-sb-back]')) { _closeBonusPage(); return; }
    if (e.target.closest?.('[data-sb-block]')) {
      _openBlockPicker(value => { _sbFilter.block = value; redraw('[data-sb-block]'); });
      return;
    }
    const day = e.target.closest?.('[data-sb-day]');   // #176 : retoucher le jour choisi = tous les jours
    if (day) {
      const n = Number(day.dataset.sbDay);
      _sbFilter.day = n === _sbFilter.day ? 0 : n;
      redraw(`[data-sb-day="${n}"]`);
      return;
    }
    if (e.target.closest?.('[data-sb-reset]')) { _sbFilter = { block: '', day: 0 }; redraw('[data-sb-block]'); }
  };
}

/** Page Bonus (#176) : remplace la grille ; retour par le bouton « ‹ » (data-nav-back : bouton Retour du téléphone compris). */
function _openBonusPage() {
  const sc = _viewScroller();
  _eventsBonusScroll = sc ? sc.scrollTop : 0;
  _eventsBonusOpen = true;
  _drawEvents();
  if (sc) sc.scrollTop = 0;
  document.getElementById('sb-title')?.focus({ preventScroll: true });
}
function _closeBonusPage() {
  _eventsBonusOpen = false;
  _drawEvents();
  const sc = _viewScroller();
  if (sc) sc.scrollTop = _eventsBonusScroll;
  document.querySelector('#events-panel [data-sb-open]')?.focus({ preventScroll: true });
}

function _viewScroller() { return document.getElementById('view-collection'); }

/** Ouvre la grille d'un mois passé à la place des tuiles (une seule grille passée dans le DOM). */
function _openEventMonth(id) {
  if (!_eventsData || !(_eventsData.souvenirs || []).some(ev => ev.id === id)) return;
  const sc = _viewScroller();
  _eventsMonthScroll = sc ? sc.scrollTop : 0;
  _eventsMonth = id;
  const box = document.getElementById('month-archives');
  if (!box) return;
  box.innerHTML = _monthArchivesHtml(_eventsData, I18n.getCurrent());
  const title = document.getElementById('month-detail-title');
  if (title) { title.scrollIntoView?.({ block: 'start' }); title.focus({ preventScroll: true }); }
}

/** Retour à la liste des mois : tuile du mois refocalisée, défilement d'avant restauré. */
function _closeEventMonth() {
  if (!_eventsMonth) return;
  const id = _eventsMonth;
  _eventsMonth = null;
  const box = document.getElementById('month-archives');
  if (!box || !_eventsData) return;
  box.innerHTML = _monthArchivesHtml(_eventsData, I18n.getCurrent());
  const sc = _viewScroller();
  if (sc) sc.scrollTop = _eventsMonthScroll;
  box.querySelector(`.month-tile[data-month="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}

/** Fiche de l'événement en cours (« Jusqu'au 31/12 ») : phrase d'accroche, date exacte, objets gardés à vie. */
function _showEventSheet(ev, opener) {
  const { n, total } = _eventCount(ev);
  _openItemSheet({
    found: true,
    icon: ev.icon || '🎉',
    title: _badgeText(ev.names),
    context: t('events.until', { date: _eventDayLong(ev.endsAt) }) + (ev.test ? ` · ${t('events.test')}` : ''),
    foundText: t('events.count', { n, total }),
    story: _badgeText(ev.taglines),
    extra: [{ text: t('events.keep'), note: true }],
  }, opener);
}

/**
 * Page « ✨ Bonus de tes souvenirs » (#81, #114 ; page à part ouverte depuis le haut d'Événements : #176), chiffres du vrai moteur
 * (MicroBonus, calendrier de Bruxelles, AUCUN plafond de cumul depuis le 05/12) :
 *  - en premier, les filtres par bloc / catégorie et par jour (_sbFilterBar) ; un choix affiche _sbFilteredHtml, sinon :
 *  - les bonus ACTIFS AUJOURD'HUI regroupés par effet et par cible (somme exacte en centièmes) ;
 *  - « +N bonus sous conditions » (autres jours) sans prétendre qu'ils jouent maintenant ;
 *  - les totaux par effet (dont part « certains jours »), puis les listes « Actifs aujourd'hui » et « Sous
 *    conditions » repliées ; chaque ligne ouvre la fiche du souvenir.
 * Les bonus ne changent pas : ce n'est qu'un affichage (le jeu et le serveur calculent ailleurs).
 */
function _souvenirBonusSummary(d, lang) {
  const sb = d.souvenirBonus;
  if (!sb || !sb.enabled) return '';
  const fmt = v => Number(v).toLocaleString(lang, { maximumFractionDigits: 2 });
  const now = Date.now();
  const entries = [];
  for (const ev of [...d.active, ...(d.souvenirs || [])]) {
    for (const it of ev.items) {
      if (!it.found || !it.bonus) continue;
      for (const b of [it.bonus, ...(Array.isArray(it.bonus.extras) ? it.bonus.extras : [])]) {
        if (b && MicroBonus.KINDS.includes(b.kind) && b.value > 0) entries.push({ ev, it, b: { ...b, extras: null } });
      }
    }
  }
  const head = `<div class="sb-head"><button type="button" class="profile-link sb-back" data-sb-back="1" data-nav-back="1">‹ ${escapeHtml(t('collection.tab_events'))}</button>`
    + `<h3 class="collection-week-title" id="sb-title" tabindex="-1">${escapeHtml(t('events.bonus_title'))}</h3></div>`;
  if (!entries.length) return `<section class="souvenir-bonus" id="souvenir-bonus">${head}<p class="badges-note">${escapeHtml(t('events.bonus_none'))}</p></section>`;
  const order = { damage_flat: 0, coins_pct: 1, charge_save_pct: 2 };
  const icon = { damage_flat: '⚔️', coins_pct: '💰', charge_save_pct: '🔋' };
  const targetName = tg => {
    if (!tg || tg.type === 'all') return '';
    if (tg.type === 'block' && I18n.has(`block.${tg.id}`, 'fr')) return t(`block.${tg.id}`);
    return MicroBonus.targetLabel ? MicroBonus.targetLabel(tg, lang) : tg.id;
  };
  // Familles « effet + cible » : somme exacte en centièmes (jamais dégâts et % mélangés)
  const families = list => {
    const fam = new Map();
    for (const { b } of list) {
      const tg = b.target || { type: 'all' };
      const key = `${b.kind}|${tg.type}|${tg.id || ''}`;
      const f = fam.get(key) || { kind: b.kind, target: tg, c: 0, sched: 0 };
      const c = Math.round(Number(b.value) * 100);
      f.c += c;
      if (Object.keys(b.schedule || {}).length) f.sched += c;
      fam.set(key, f);
    }
    return [...fam.values()].sort((a, b) => order[a.kind] - order[b.kind] || (a.target.type === 'all' ? -1 : b.target.type === 'all' ? 1 : 0));
  };
  const chipText = f => {
    const where = targetName(f.target);
    return `${icon[f.kind]} ${t(`events.chip_${f.kind}`, { v: fmt(f.c / 100) })}${where ? ` · ${where}` : ''}`;
  };
  // UNE ligne par effet (3 au plus) : « 💰 +2,8 % de pièces · Terre +0,6 % · Pierre +0,3 % »
  const kindLines = fams => Object.keys(order).map(kind => {
    const fs = fams.filter(f => f.kind === kind);
    if (!fs.length) return '';
    const all = fs.find(f => f.target.type === 'all');
    const parts = fs.filter(f => f !== all);
    const head = all || parts.shift();
    return [chipText(head), ...parts.map(f => t('events.chip_target', { target: targetName(f.target), v: t(`events.chip_short_${f.kind}`, { v: fmt(f.c / 100) }) }))].join(' · ');
  }).filter(Boolean);
  const active = entries.filter(e => MicroBonus.isActiveAt(e.b, now));
  const cond = entries.filter(e => !MicroBonus.isActiveAt(e.b, now));
  const chips = kindLines(families(active));
  const open = `<section class="souvenir-bonus compact" id="souvenir-bonus">${head}${_sbFilterBar(lang, now)}<div class="sb-detail" id="sb-detail">`;
  const filtered = _sbFilteredHtml(entries, { lang, now, fmt, icon, order, targetName });
  if (filtered) return `${open}${filtered}</div></section>`;
  let html = open;
  html += chips.length
    ? `<ul class="sb-chips" aria-label="${escapeHtml(t('events.bonus_today'))}">${chips.map(line => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`
    : `<p class="badges-note">${escapeHtml(t('events.bonus_none_today'))}</p>`;
  if (cond.length) html += `<p class="sb-cond">${escapeHtml(t('events.bonus_more_cond', { n: cond.length }))}</p>`;
  const row = e => `<li><button type="button" class="sb-row" data-sb-ev="${escapeHtml(e.ev.id)}" data-sb-item="${escapeHtml(e.it.id)}">`
    + `<span class="sb-row-name">${escapeHtml(e.ev.icon || '')} ${escapeHtml(_badgeText(e.it.names))}</span>`
    + `<span class="sb-row-fx">${escapeHtml(MicroBonus.describe(e.b, lang))}</span></button></li>`;
  const totals = families(entries).map(f => `<li>${escapeHtml(chipText(f))}`
    + `${f.sched ? ` <span class="souvenir-bonus-sched">${escapeHtml(t('events.bonus_part_sched', { v: fmt(f.sched / 100) }))}</span>` : ''}</li>`).join('');
  const saved = Number(GameState.pickaxe?.saved) || 0;
  html += `<p class="sb-sub">${escapeHtml(t('events.bonus_totals', { n: new Set(entries.map(e => `${e.ev.id}/${e.it.id}`)).size }))}</p><ul class="souvenir-bonus-families">${totals}</ul>`
    // Plus de « réserve » de pièces (#113) : la part des souvenirs est créditée au centime dans le solde
    + (saved > 0 ? `<p class="badges-note">${escapeHtml(t('events.bonus_saved', { n: saved }))}</p>` : '')
    + `<details class="souvenir-bonus-list"><summary>${escapeHtml(t('events.bonus_today'))} · ${active.length}</summary><ul>${active.map(row).join('')}</ul></details>`
    + (cond.length ? `<details class="souvenir-bonus-list"><summary>${escapeHtml(t('events.bonus_cond'))} · ${cond.length}</summary><ul>${cond.map(row).join('')}</ul></details>` : '');
  return `${html}</div></section>`;
}

// ── #176 : filtres « bloc » et « jour » du détail des bonus de souvenirs ────
// Consultation seulement : mêmes règles que le moteur (MicroBonus.appliesTo + isActiveAt), jamais l'horloge du jeu.

/** Catégories et blocs proposés : catalogue publié, types actifs seulement. */
function _sbCatalog() {
  const types = typeof Blocks !== 'undefined' ? Blocks.TYPES.filter(b => b.active !== false) : [];
  return MicroBonus.CATEGORIES.map(id => ({ id, types: types.filter(b => b.category === id) }));
}

const _sbCatName = id => (I18n.has(`hud.cats.${id}`, 'fr') ? t(`hud.cats.${id}`) : id);

/**
 * Bloc choisi → { label, block } au format du moteur ; null = tous les blocs. Une catégorie entière n'a pas
 * d'identifiant de bloc : un bonus limité à un bloc précis ne s'y applique donc pas.
 */
function _sbBlock(value = _sbFilter.block) {
  const [kind, id] = [value.slice(0, 2), value.slice(2)];
  if (kind === 'c:' && MicroBonus.CATEGORIES.includes(id)) return { label: _sbCatName(id), block: { id: '', category: id }, category: id };
  const type = kind === 'b:' && typeof Blocks !== 'undefined' ? Blocks.byId(id) : null;
  return type ? { label: Blocks.displayName(type), block: { id, category: type.category } } : null;
}

/** Prochaine date (aujourd'hui compris, heure de Bruxelles) tombant ce jour de la semaine (1 = lundi) : midi UTC. */
function _sbDayMs(day, now) {
  const today = MicroBonus.brusselsDay(now);
  return Date.parse(`${today.ymd}T12:00:00Z`) + ((day - today.weekday + 7) % 7) * 86_400_000;
}

/** Bonus possédés applicables au choix, rangés en permanents / liés au calendrier (/ limités à un bloc de la catégorie). */
function _sbSelect(entries, { sel = null, day = 0, now = Date.now() } = {}) {
  const at = day ? _sbDayMs(day, now) : now;
  const out = { always: [], sched: [], exact: [], at };
  for (const e of entries) {
    const permanent = !Object.keys(e.b.schedule || {}).length;
    // Un jour : actif à cette date. Tous les jours : tout sauf un calendrier définitivement terminé.
    if (day ? !MicroBonus.isActiveAt(e.b, at) : MicroBonus.stateAt(e.b, now).code === 'ended') continue;
    if (sel && !MicroBonus.appliesTo(e.b, sel.block)) {
      const only = sel.category && e.b.target?.type === 'block' && typeof Blocks !== 'undefined' ? Blocks.byId(e.b.target.id) : null;
      if (only && only.category === sel.category) out.exact.push(e);
      continue;
    }
    out[permanent ? 'always' : 'sched'].push(e);
  }
  return out;
}

/** Icônes d'un choix : un bloc = son image ; une catégorie = ses deux premiers blocs superposés (remplies par _sbIcons). */
function _sbIconHtml(value) {
  const ids = value.startsWith('c:') ? (_sbCatalog().find(c => c.id === value.slice(2))?.types || []).slice(0, 2).map(b => Blocks.idOf(b)) : value ? [value.slice(2)] : [];
  return ids.length ? `<span class="sb-ico${ids.length > 1 ? ' sb-ico-duo' : ''}" aria-hidden="true">${ids.map(id => `<span data-sb-ico="${escapeHtml(id)}"></span>`).join('')}</span>` : '';
}
function _sbIcons(root) {
  for (const el of root?.querySelectorAll?.('[data-sb-ico]') || []) {
    const type = Blocks.byId(el.dataset.sbIco);
    if (type) IconLibrary.render(el, type);
  }
}

/** Contenu du sélecteur de bloc : « Tous les blocs », capsules des catégories, puis tuiles des blocs. */
function _sbPickerHtml() {
  const cats = _sbCatalog().filter(c => c.types.length);
  const btn = (v, cls, label, aria) => `<button type="button" class="${cls}" data-sb-pick="${escapeHtml(v)}" aria-pressed="${v === _sbFilter.block}"${aria ? ` aria-label="${escapeHtml(aria)}"` : ''}>`
    + `${_sbIconHtml(v)}<span class="sb-pick-name">${escapeHtml(label)}</span></button>`;
  return `<div class="sb-picker-sheet"><div class="sb-picker-head"><h2 id="sb-picker-title">${escapeHtml(t('events.flt_block'))}</h2>`
    + `<button type="button" class="sb-picker-x" data-sb-pick-close="1" aria-label="${escapeHtml(t('collection.close'))}">✕</button></div>`
    + `<div class="sb-picker-body">${btn('', 'sb-cat sb-cat-all', t('events.flt_all_blocks'))}`
    + `<h3>${escapeHtml(t('events.flt_cats'))}</h3><div class="sb-cats">${cats.map(c => btn(`c:${c.id}`, 'sb-cat', _sbCatName(c.id), t('events.flt_cat', { cat: _sbCatName(c.id) }))).join('')}</div>`
    + `<h3>${escapeHtml(t('events.flt_blocks'))}</h3><div class="sb-tiles">${cats.flatMap(c => c.types).map(b => btn(`b:${Blocks.idOf(b)}`, 'sb-tile', Blocks.displayName(b))).join('')}</div></div></div>`;
}

let _sbPicker = null;
function _closeBlockPicker() { _sbPicker?.remove(); _sbPicker = null; }

/** Fenêtre de choix du bloc (#176) : remplace le menu natif du téléphone. Choisir applique et ferme ; ✕, fond, Échap et Retour ferment. */
function _openBlockPicker(onPick) {
  _closeBlockPicker();
  const opener = document.activeElement;
  const el = document.createElement('div');
  el.id = 'sb-picker';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'sb-picker-title');
  el.innerHTML = _sbPickerHtml();
  const cancel = () => { _closeBlockPicker(); opener?.focus?.({ preventScroll: true }); };
  el.addEventListener('click', e => {
    const pick = e.target.closest('[data-sb-pick]');
    if (pick) { _closeBlockPicker(); onPick(pick.dataset.sbPick); } else if (e.target === el || e.target.closest('[data-sb-pick-close]')) cancel();
  });
  el.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); cancel(); return; }
    const all = [...el.querySelectorAll('button')], picks = all.filter(b => b.dataset.sbPick !== undefined);
    const move = (list, step) => { e.preventDefault(); list[(list.indexOf(document.activeElement) + step + list.length) % list.length].focus(); };
    if (e.key === 'Tab') move(all, e.shiftKey ? -1 : 1);   // focus gardé dans la fenêtre
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') move(picks, 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') move(picks, -1);
  });
  document.body.appendChild(el);
  _sbPicker = el;
  _sbIcons(el);
  el.querySelector('[data-sb-pick][aria-pressed="true"]')?.focus();
}

function _sbFilterBar(lang, now) {
  const sel = _sbBlock();
  const label = sel ? sel.label : t('events.flt_all_blocks');
  const value = sel ? _sbFilter.block : '';
  const today = MicroBonus.brusselsDay(now).weekday;
  const days = [1, 2, 3, 4, 5, 6, 7].map(n => {
    const d = new Date(Date.UTC(2024, 0, n));   // 1er janvier 2024 = lundi
    const name = style => d.toLocaleDateString(lang, { weekday: style, timeZone: 'UTC' });
    const long = name('long') + (n === today ? ` (${t('events.flt_today')})` : '');
    return `<button type="button" class="sb-day${n === today ? ' today' : ''}" data-sb-day="${n}" aria-pressed="${_sbFilter.day === n}" aria-label="${escapeHtml(long)}" title="${escapeHtml(long)}">${escapeHtml(name('short').replace('.', ''))}</button>`;
  }).join('');
  return `<div class="sb-filters"><div class="sb-filter-top"><button type="button" class="sb-select${sel?.category ? ' is-cat' : ''}" data-sb-block="1" aria-haspopup="dialog" aria-label="${escapeHtml(`${t('events.flt_block')} : ${sel?.category ? t('events.flt_cat', { cat: label }) : label}`)}">`
    + `${_sbIconHtml(value)}<span class="sb-pick-name">${escapeHtml(label)}</span><span class="sb-caret" aria-hidden="true">▾</span></button>`
    + `${_sbFilter.block || _sbFilter.day ? `<button type="button" class="sb-reset" data-sb-reset="1">✕ ${escapeHtml(t('events.flt_reset'))}</button>` : ''}</div>`
    + `<div class="sb-days" role="group" aria-label="${escapeHtml(t('events.flt_day'))}">${days}</div></div>`;
}

/** Totaux et souvenirs du choix en cours ; '' sans filtre (le détail complet #114 s'affiche alors). */
function _sbFilteredHtml(entries, { lang, now, fmt, icon, order, targetName }) {
  const sel = _sbBlock();
  const day = _sbFilter.day;
  if (!sel && !day) return '';
  const r = _sbSelect(entries, { sel, day, now });
  const dayName = day ? new Date(r.at).toLocaleDateString(lang, { weekday: 'long', timeZone: 'UTC' }) : '';
  const when = day ? new Date(r.at).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) : t('events.flt_all_days');
  const isToday = day === MicroBonus.brusselsDay(now).weekday;
  let html = `<p class="sb-sub sb-choice" role="status">${escapeHtml(sel ? sel.label : t('events.flt_all_blocks'))} · ${escapeHtml(when)}${isToday ? ` (${escapeHtml(t('events.flt_today'))})` : ''}</p>`;
  if (day && !isToday) html += `<p class="sb-note">${escapeHtml(t('events.flt_preview'))}</p>`;
  if (!r.always.length && !r.sched.length && !r.exact.length) return `${html}<p class="badges-note">${escapeHtml(t('events.flt_empty'))}</p>`;
  // Une ligne par effet ; sans bloc choisi, les bonus ciblés gardent leur propre ligne (ils ne valent pas partout)
  const rows = new Map();
  for (const part of ['always', 'sched']) {
    for (const { b } of r[part]) {
      const tg = sel || !b.target ? { type: 'all' } : b.target;
      const key = `${b.kind}|${tg.type}|${tg.id || ''}`;
      const f = rows.get(key) || { kind: b.kind, target: tg, always: 0, sched: 0 };
      f[part] += Math.round(Number(b.value) * 100);
      rows.set(key, f);
    }
  }
  const val = (f, c) => (c ? escapeHtml(t(`events.chip_short_${f.kind}`, { v: fmt(c / 100) })) : '–');
  const list = [...rows.values()].sort((a, b) => order[a.kind] - order[b.kind] || (a.target.type === 'all' ? -1 : b.target.type === 'all' ? 1 : 0));
  if (list.length) {
    html += `<table class="sb-table"><thead><tr><th scope="col">${escapeHtml(t('events.flt_effect'))}</th><th scope="col">${escapeHtml(t('events.flt_always'))}</th>`
      + `<th scope="col">${escapeHtml(day ? dayName : t('events.flt_some_days'))}</th>${day ? `<th scope="col">${escapeHtml(t('events.flt_total'))}</th>` : ''}</tr></thead><tbody>`
      + list.map(f => {
        const where = targetName(f.target);
        return `<tr><th scope="row">${icon[f.kind]} ${escapeHtml(t(`events.flt_fx_${f.kind}`))}${where ? ` · ${escapeHtml(where)}` : ''}</th><td>${val(f, f.always)}</td><td>${val(f, f.sched)}</td>`
          + `${day ? `<td class="sb-total">${val(f, f.always + f.sched)}</td>` : ''}</tr>`;
      }).join('') + '</tbody></table>';
  }
  // Un souvenir = une ligne, même s'il porte deux effets ; mois de l'événement et conditions (texte du moteur)
  const month = ev => new Date(ev.startsAt ? Date.parse(ev.startsAt) : Date.parse(ev.endsAt) - 1).toLocaleDateString(lang, { month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' });
  const group = (title, part, open) => {
    if (!part.length) return '';
    const items = new Map();
    for (const e of part) {
      const k = `${e.ev.id}/${e.it.id}`;
      if (!items.has(k)) items.set(k, { ...e, fx: [] });
      items.get(k).fx.push(MicroBonus.describe(e.b, lang));
    }
    return `<details class="souvenir-bonus-list"${open ? ' open' : ''}><summary>${escapeHtml(title)} · ${items.size}</summary><ul>${[...items.values()].map(e =>
      `<li><button type="button" class="sb-row" data-sb-ev="${escapeHtml(e.ev.id)}" data-sb-item="${escapeHtml(e.it.id)}">`
      + `<span class="sb-row-name">${escapeHtml(e.ev.icon || '')} ${escapeHtml(_badgeText(e.it.names))} <span class="sb-row-month">${escapeHtml(month(e.ev))}</span></span>`
      + `<span class="sb-row-fx">${escapeHtml(e.fx.join(' + '))}</span></button></li>`).join('')}</ul></details>`;
  };
  return html + group(day ? t('events.flt_list_day', { day: dayName }) : t('events.flt_some_days'), r.sched, !!day)
    + group(t('events.flt_always'), r.always, false) + group(t('events.flt_list_exact'), r.exact, false);
}

/** « Possédé ×1 » / « Possédé ×3 · doubles disponibles ×2 » (souvenirs du mois uniquement). */
function _ownedLabel(qty) {
  const q = Math.max(1, Number(qty) || 1);
  return q > 1 ? t('events.owned', { n: q, d: q - 1 }) : t('events.owned_one');
}

// ── Cartes à collectionner Dig (#137) ───────────────────────────────────────
// Interrupteur d'affichage décidé par le serveur (avant-premières #131, clé collection_cards) : invité ou OFF → ancienne fiche.
let _cardsAccess = { enabled: false };
const _cardsOn = () => !!(_cardsAccess.enabled && typeof DigCard !== 'undefined');
async function _loadCardsAccess() {
  let a = { enabled: false };
  if (_account) { try { const r = await _apiFetch('GET', '/api/collection/cards'); if (r.ok && r.data) a = { enabled: !!r.data.enabled }; } catch (_) { /* ancienne fiche */ } }
  _cardsAccess = a;
  if (typeof DigCard !== 'undefined') DigCard.setEnabled(a.enabled);
}

/**
 * Effets EXACTS d'un souvenir pour la carte : un par effet (principal puis second effet v2), texte du moteur MicroBonus
 * (cible + conditions), état à cet instant et prochaine bascule, « permanent » si aucune date de fin.
 */
function _cardEffects(bonus, lang, now = Date.now()) {
  if (!bonus || typeof MicroBonus === 'undefined') return [];
  const list = [bonus, ...(Array.isArray(bonus.extras) ? bonus.extras : [])].filter(b => b && MicroBonus.KINDS.includes(b.kind) && b.value > 0);
  return list.map(b => {
    const e = { ...b, extras: null };
    const st = MicroBonus.stateAt(e, now, lang);
    return { text: MicroBonus.describe(e, lang), state: st.code,
      stateText: st.code === 'ended' || st.code === 'upcoming' ? st.text : (MicroBonus.describeNext ? MicroBonus.describeNext(e, now, lang) : ''),
      permanent: !(e.schedule && e.schedule.to) };
  });
}

/**
 * Fiche-carte d'un souvenir du mois (#137) : mêmes données que l'ancienne fiche, rien de plus pour un « ? ».
 * Recette mobile du 19/12 : RECTO = visuel, effets, exemplaires et disponibilité (« ⛏️ Trouvable jusqu'au… », distincte
 * de « ♾️ Effet permanent ») ; histoire, provenance et « Ce jour-là / Pourquoi ? » en sections repliées sous la carte ;
 * « Échanger un double » dans la barre d'actions fixée en bas de la fiche (visible dès l'ouverture, sans défiler).
 */
function _eventItemCard(ev, it, active, { lang, fmt, avail }) {
  const found = !!it.found;
  const qty = Math.max(1, Number(it.qty) || 1);
  const doubles = Number.isInteger(it.tradeable) ? it.tradeable : qty - 1;
  const sb = _eventsData && _eventsData.souvenirBonus;
  const total = _eventCount(ev).total;
  const extra = [];
  const story = found ? _badgeText(it.descs) : '';
  if (story) extra.push({ details: { summary: t('events.story_label'), text: story } });
  if (found && qty > 1) {   // #93 : provenance de chaque exemplaire et règle des doubles, seulement au-delà de ×1
    extra.push({ details: { summary: `🧭 ${t('events.prov_label')}`, text: [
      ...(it.discovered !== false && it.foundAt ? [t('events.prov_found', { date: fmt(it.foundAt) })] : []),
      ...(Array.isArray(it.copies) ? it.copies : []).map(c => t(c.origin === 'received' ? 'events.prov_received' : 'events.prov_mined', { date: fmt(c.at) })),
    ].join(' · ') } });
    extra.push({ text: t(_tradesAccess.allowed ? 'events.dup_note_open' : 'events.dup_note'), note: true });
  }
  // #93 : action d'échange seulement si l'onglet Échanges est ouvert à ce compte ET qu'un double est libre ;
  // la carte est présélectionnée dans l'onglet Échanges (rien n'est envoyé sans confirmation du joueur)
  if (found && doubles > 0 && _tradesAccess.allowed) {
    extra.push({ action: { bar: true, text: DigCard.tr('trade', {}, lang), onClick: () => _openTradeFor(ev.id, it.id, 'sheet') } });
  }
  return {
    found,
    title: found ? _badgeText(it.names) : t('collection.unknown_title'),
    card: {
      found, kind: 'monthly', rarity: RarityUi.normalize(it.rarity), rarityLabel: t(RarityUi.i18nKey(it.rarity)),
      name: found ? _badgeText(it.names) : t('collection.unknown_title'),
      image: it.image, icon: it.icon, setIcon: ev.icon || '🎉', setName: _badgeText(ev.names),
      no: it.no, total,
      story: found ? '' : t('events.unknown'),   // trouvé : histoire repliée sous la carte
      meta: found ? [avail, ...(it.foundAt ? [t('events.found_on', { date: fmt(it.foundAt) })] : [])] : [],
      effects: found ? _cardEffects(it.bonus, lang) : [],
      suspended: !!(sb && sb.enabled === false && it.bonus),
      qty: found ? qty : undefined, doubles,
    },
    extra,
    lore: found ? it.lore : null,
  };
}

/**
 * Raccourci d'échange (#137, recette du 19/12) : ferme la fiche si besoin et ouvre 🔄 Échanges avec CE souvenir
 * présélectionné (sélection visible, conservée entre les sous-onglets, bouton de retour vers Événements).
 * Aucune proposition n'est créée ni confirmée automatiquement.
 */
function _openTradeFor(eventId, itemId, from = 'grid') {
  const modal = document.getElementById('find-modal');
  if (modal && !modal.hidden) document.getElementById('btn-find-modal-close')?.click();
  _tradePreselect = { eventId, itemId, from };
  _setCollectionTab('trades', { focus: true });
}
let _tradePreselect = null;

/** Fiche-carte d'un objet de collection (semaine, permanente ou archivée) (#137). */
function _findCard(find, series, opts, { isFound, found }) {
  const owned = id => GameState.collection.includes(id);
  const archived = !series || Collection.isArchived(series) || COLLECTION_ARCHIVED_SERIES.has(series.id);
  const season = series && series.seasonId != null ? Collection.SEASONS[series.seasonId] : null;
  // Numéro = place dans la grille (ordre des jours si chaque objet a son jour, sinon ordre du catalogue)
  let no = null, total = null;
  if (series) {
    const items = Collection.FINDS.filter(f => (f.seriesId || 'origines') === series.id && (f.active !== false || owned(f.id)));
    const ordered = items.every(f => f.refDate) ? [...items].sort((a, b) => a.refDate.localeCompare(b.refDate)) : items;
    const k = ordered.findIndex(f => f.id === find.id);
    if (k >= 0) { no = k + 1; total = ordered.length; }
  }
  const rarity = isFound ? (find.rarity || 'commun') : (opts.publicRarity ? RarityUi.normalize(find.rarity) : null);
  return {
    found: isFound, kind: series && series.seasonId != null && !archived ? 'weekly' : 'archive',
    rarity, rarityLabel: rarity ? t(RarityUi.i18nKey(rarity)) : '',
    name: isFound ? Collection.displayName(find) : t('collection.unknown_title'),
    image: find.image, icon: find.icon,
    setIcon: series ? series.icon || '📦' : '', setName: series ? Collection.seriesName(series) : '',
    no, total,
    story: isFound ? Collection.story(find) : t(Collection.isArchived(series) ? 'collection.unknown_archived' : 'collection.unknown_story'),
    meta: isFound ? [found, ...(season ? [season.name] : [])] : [],
  };
}

/** Fiche dédiée d'un objet d'événement (#39, recette 03/11) : même fenêtre que les objets de collection. */
function showEventItemSheet(ev, it, active, opener) {
  const lang = I18n.getCurrent();
  const fmt = iso => new Date(iso).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' });
  const evName = `${ev.icon || '🎉'} ${_badgeText(ev.names)}`;
  // Fin EXCLUE (1er du mois suivant 00:00, #56) : la dernière minute couverte est la veille (#165, même règle que _eventDayLong)
  const last = new Date(Date.parse(ev.endsAt) - 1).toISOString();
  const when = active ? t('events.until', { date: fmt(last) }) : t('events.ended', { date: fmt(last) });
  // Carte (#137, 19/12) : la date est celle de la DISPONIBILITÉ au minage, jamais celle des effets (souvent permanents)
  const avail = t(active ? 'events.avail_until' : 'events.avail_ended', { date: fmt(last) });
  if (_cardsOn()) { _openItemSheet(_eventItemCard(ev, it, active, { lang, fmt, avail }), opener); return; }
  _openItemSheet({
    found: !!it.found,
    image: it.image,
    icon: it.icon,
    title: it.found ? _badgeText(it.names) : t('collection.unknown_title'),
    rarity: RarityUi.normalize(it.rarity),   // rareté publique même pour un « ? » (05/12), rien d'autre
    context: `${evName} · ${when}`,
    foundText: it.found && it.foundAt ? t('events.found_on', { date: fmt(it.foundAt) })
      + ` · ${_ownedLabel(it.qty)}` : '',   // #93 + 05/12 : exemplaires possédés, ×1 explicite
    story: it.found ? _badgeText(it.descs) : t('events.unknown'),
    lore: it.found ? it.lore : null,   // #86 : « Pourquoi cet objet ? » — reçu du serveur seulement après découverte
    // #81 (04/12) : bonus en jeu de ce souvenir, seulement s'il est possédé (jamais pour un « ? »)
    extra: [
      ...(it.found && it.bonus ? [{ label: t('events.bonus_label'),
        text: MicroBonus.describeWithState(it.bonus, lang, Date.now()) }] : []),   // état de chaque effet (second effet v2 compris)
      // #93 (04/12) : provenance de chaque exemplaire et règle des doubles, seulement au-delà de ×1
      ...(it.found && it.qty > 1 ? [
        { label: t('events.prov_label'), text: [
          ...(it.discovered !== false && it.foundAt ? [t('events.prov_found', { date: fmt(it.foundAt) })] : []),
          ...(Array.isArray(it.copies) ? it.copies : []).map(c => t(c.origin === 'received' ? 'events.prov_received' : 'events.prov_mined', { date: fmt(c.at) })),
        ].join(' · ') },
        { label: t('events.dup_label'), text: t(_tradesAccess.allowed ? 'events.dup_note_open' : 'events.dup_note') },
      ] : []),
    ],
  }, opener);
}

/**
 * #86 : bloc éducatif « Pourquoi cet objet ? » (explication, date historique, source HTTPS dans un nouvel onglet).
 * Texte seul via le DOM ; lien seulement si l'adresse est en https.
 */
function _renderLore(root, lore, { collapsible = false } = {}) {
  root.textContent = '';
  root.hidden = true;
  const text = lore && _badgeText(lore.explains);
  if (!text) return;
  const lang = I18n.intl();
  // #137 (19/12) : un fait historique DU JOUR (Noël sous la mine) n'explique pas l'objet → « Ce jour-là dans l'histoire »
  const title = t(lore.kind === 'day' ? 'events.lore_title_day' : 'events.lore_title');
  let box = root;
  if (collapsible) {   // fiche-carte : section repliée par défaut
    box = document.createElement('details');
    box.className = 'fm-acc fm-lore-acc';
    const s = document.createElement('summary');
    s.className = 'fm-lore-title';
    s.textContent = `${lore.kind === 'day' ? '📅' : '💡'} ${title}`;
    box.appendChild(s);
    root.appendChild(box);
  } else {
    const h = document.createElement('h4');
    h.className = 'fm-lore-title';
    h.textContent = title;
    box.appendChild(h);
  }
  const m = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(lore.historicDate || '');
  if (m) {
    const d = new Date(Date.UTC(m[1] ? +m[1] : 2000, +m[2] - 1, +m[3]));
    const day = d.toLocaleDateString(lang, { day: 'numeric', month: 'long', ...(m[1] ? { year: 'numeric' } : {}), timeZone: 'UTC' });
    const p = document.createElement('p');
    p.className = 'fm-lore-date';
    p.textContent = `📅 ${m[1] ? day : t('events.lore_yearly', { date: day })}`;
    box.appendChild(p);
  }
  const p = document.createElement('p');
  p.className = 'fm-lore-text';
  p.textContent = text;
  box.appendChild(p);
  if (/^https:\/\/[^\s]+$/.test(lore.sourceUrl || '')) {
    const a = document.createElement('a');
    a.className = 'fm-lore-link';
    a.href = lore.sourceUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer nofollow';
    a.textContent = `📖 ${t('events.lore_source', { title: lore.sourceTitle || new URL(lore.sourceUrl).hostname })} ↗`;
    a.setAttribute('aria-label', `${a.textContent} ${t('events.lore_new_tab')}`);
    box.appendChild(a);
  }
  root.hidden = false;
}

let _badgesReq = 0;
let _badgesCache = null;                 // { uid, at, data } — dernière vue /api/me/badges (partagée Profil)
const _badgesOpenCats = new Set();       // catégories dépliées (« autres paliers »), gardées entre deux rendus
const BADGE_CAT_ORDER = ['serie', 'fidelite', 'profondeur', 'minage', 'exploration', 'coffres', 'competition', 'evenement'];

/** Charge la vue des badges (gardée une minute sauf `force`) ; null en cas d'échec. */
let _badgesInflight = null;   // { uid, p } — lecture en cours, partagée par les rendus simultanés (#115)
async function _fetchBadges(force = false) {
  const uid = _account?.id;
  if (!force && _badgesCache?.uid === uid && Date.now() - _badgesCache.at < PROFILE_BADGES_TTL) return _badgesCache.data;
  if (!force && _badgesInflight?.uid === uid) return _badgesInflight.p;
  const p = _fetchBadgesNow(uid);
  _badgesInflight = { uid, p };
  try { return await p; } finally { if (_badgesInflight?.p === p) _badgesInflight = null; }
}
async function _fetchBadgesNow(uid) {
  let res;
  try { res = await _apiFetch('GET', '/api/me/badges'); } catch (_) { res = null; }
  if (!res?.ok || uid !== _account?.id) return null;
  _badgesCache = { uid, at: Date.now(), data: res.data };
  const list = res.data.badges || [];
  _profileBadges = { uid, at: Date.now(), earned: list.filter(b => b.earned).length, total: list.length };
  return res.data;
}

function _badgeCardHtml(b, fmtDate, fmtNum) {
  const name = b.hidden ? t('badges.hidden') : _badgeText(b.names);
  const desc = b.hidden ? t('badges.hidden_desc') : _badgeText(b.descriptions);
  const icon = b.image ? `<img src="${escapeHtml(b.image)}" alt="" width="40" height="40" loading="lazy">` : escapeHtml(b.icon);
  let foot = '';
  if (b.earned) foot = `<div class="badge-date">${escapeHtml(t('badges.earned_on', { date: fmtDate(b.earnedAt) }))}</div>`;
  else if (b.progress) {
    const pct = Math.round((b.progress.value / b.progress.target) * 100);
    foot = `<div class="badge-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${b.progress.target}" aria-valuenow="${b.progress.value}"><span style="width:${pct}%"></span></div>`
      + `<div class="badge-progress">${escapeHtml(t('badges.progress', { value: fmtNum(b.progress.value), target: fmtNum(b.progress.target) }))}</div>`;
  }
  const tags = (b.pinned ? `<span class="badge-tag badge-tag-pin">${escapeHtml(t('badges.pinned_tag'))}</span>` : '')
    + (b.event && !b.earned && b.event.endsAt ? `<span class="badge-tag">${escapeHtml(t('badges.event_until', { date: fmtDate(b.event.endsAt) }))}</span>` : '')
    + (b.archived ? `<span class="badge-tag">${escapeHtml(t('badges.archived'))}</span>` : '');
  const tier = Math.min(5, Math.max(0, Number(b.tier) || 0));
  return `<button type="button" class="badge-card${b.earned ? ' earned' : ''}${tier ? ` tier-${tier}` : ''}" data-badge="${escapeHtml(b.id)}" aria-label="${escapeHtml(t('badges.open', { name }))}">
      <div class="badge-icon" aria-hidden="true">${icon}</div>
      <div class="badge-body"><div class="badge-name">${escapeHtml(name)}</div>
        <div class="badge-desc">${escapeHtml(desc)}</div>${tags}${foot}</div></button>`;
}

/**
 * Badges et succès (#38), refonte compacte #115 (retour du propriétaire du 06/12) :
 * - Profil → Aperçu : UNE carte courte (#badges-summary) — décompte, série de minage, 3 épinglés ou le
 *   dernier badge, UN prochain objectif avec sa barre, accès « Voir mes badges » ;
 * - Profil → Badges (#badges-panel) : vue dédiée, filtres Obtenus / En cours / Tous, recherche, catégories
 *   repliées (aucune carte pré-affichée) ; dans une catégorie ouverte, seuls les paliers obtenus et le
 *   prochain palier de chaque famille, les suivants repliés. Règles d'attribution et données inchangées.
 */
const BADGE_FILTERS = ['earned', 'progress', 'all'];
let _badgesFilter = 'all';
let _badgesQuery = '';
const _badgesMoreCats = new Set();      // catégories dont les paliers suivants sont dépliés

function _badgesFmt() {
  const lang = I18n.intl();
  return { fmtDate: iso => new Date(iso).toLocaleDateString(lang), fmtNum: n => Number(n).toLocaleString(lang) };
}
const _badgeRatio = b => (b.progress ? b.progress.value / b.progress.target : 0);
/** Prochains objectifs : badges visibles non obtenus, les plus avancés d'abord. */
function _badgesNext(badges) {
  return badges.filter(b => !b.earned && !b.hidden && b.progress)
    .sort((a, b) => _badgeRatio(b) - _badgeRatio(a) || a.progress.target - b.progress.target);
}
function _badgeMiniHtml(b) {
  const name = b.hidden ? t('badges.hidden') : _badgeText(b.names);
  const icon = b.image ? `<img src="${escapeHtml(b.image)}" alt="" width="32" height="32" loading="lazy">` : escapeHtml(b.icon);
  return `<button type="button" class="badge-mini${b.earned ? ' earned' : ''}" data-badge="${escapeHtml(b.id)}" aria-label="${escapeHtml(t('badges.open', { name }))}" title="${escapeHtml(name)}"><span aria-hidden="true">${icon}</span></button>`;
}

async function renderBadges({ force = false } = {}) {
  const summary = document.getElementById('badges-summary');
  const el = document.getElementById('badges-panel');
  if (!summary && !el) return;
  if (!_account) {
    for (const box of [summary, el]) if (box) box.innerHTML = `<p class="badges-note">${escapeHtml(t('badges.login'))}</p>`;
    return;
  }
  const req = ++_badgesReq;
  for (const box of [summary, el]) if (box && !box.dataset.loaded) box.innerHTML = `<p class="badges-note">${escapeHtml(t('badges.loading'))}</p>`;
  const data = await _fetchBadges(force);
  if (req !== _badgesReq) return;
  _renderProfileManualTile(data);
  const s = document.getElementById('badges-summary');
  const p = document.getElementById('badges-panel');
  if (!data) { for (const box of [s, p]) if (box) box.innerHTML = `<p class="badges-note">${escapeHtml(t('badges.error'))}</p>`; return; }
  if (s) _renderBadgesSummary(s, data);
  if (p) _renderBadgesPanel(p, data);
  // #115 : retour sur l'Aperçu — la carte remplie rend sa hauteur à la vue, le défilement d'avant est ré-appliqué
  if (s && _profPendingScroll !== null) {
    const view = document.getElementById('view-profile');
    if (view) view.scrollTop = _profPendingScroll;
    _profPendingScroll = null;
  }
}

/** Aperçu : une seule carte courte. */
function _renderBadgesSummary(el, data) {
  el.dataset.loaded = '1';
  const { badges = [], streak = null, maxPinned = 3 } = data;
  const { fmtNum } = _badgesFmt();
  const earned = badges.filter(b => b.earned);
  const pinned = earned.filter(b => b.pinned);
  const latest = [...earned].sort((a, b) => String(b.earnedAt).localeCompare(String(a.earnedAt)))[0];
  const shown = pinned.length ? pinned : (latest ? [latest] : []);
  const next = _badgesNext(badges)[0];
  let html = `<div class="bsum-head"><span class="bsum-count">🏅 ${escapeHtml(t('badges.sum_count', { n: fmtNum(earned.length), total: fmtNum(badges.length) }))}</span>`;
  if (streak) html += `<span class="bsum-streak" title="${escapeHtml(t('badges.streak_title'))}">${streak.current > 0 ? '🔥' : '🪨'} ${escapeHtml(t('badges.sum_streak', { n: fmtNum(streak.current) }))}</span>`;
  html += '</div>';
  if (shown.length) {
    html += `<div class="bsum-row"><span class="bsum-label">${escapeHtml(pinned.length ? t('badges.sum_pinned', { n: pinned.length, max: maxPinned }) : t('badges.latest_title'))}</span>`
      + `<span class="bsum-minis">${shown.map(_badgeMiniHtml).join('')}</span></div>`;
  }
  if (next) {
    const pct = Math.round(_badgeRatio(next) * 100);
    html += `<button type="button" class="bsum-next" data-badge="${escapeHtml(next.id)}" aria-label="${escapeHtml(t('badges.open', { name: _badgeText(next.names) }))}">
      <span class="bsum-next-top"><span class="bsum-label">${escapeHtml(t('badges.sum_next'))}</span>
        <span class="bsum-next-name">${escapeHtml(next.icon || '')} ${escapeHtml(_badgeText(next.names))}</span>
        <span class="bsum-next-val">${escapeHtml(t('badges.progress', { value: fmtNum(next.progress.value), target: fmtNum(next.progress.target) }))}</span></span>
      <span class="badge-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${next.progress.target}" aria-valuenow="${next.progress.value}"><span style="width:${pct}%"></span></span>
    </button>`;
  }
  if (!badges.length) html += `<p class="badges-note">${escapeHtml(t('badges.empty'))}</p>`;
  el.innerHTML = html;
  el.querySelectorAll('[data-badge]').forEach(btn => btn.addEventListener('click', () => {
    const b = badges.find(x => x.id === btn.dataset.badge);
    if (b) showBadgeSheet(b, btn, { pinnedCount: pinned.length, maxPinned });
  }));
}

/** Vue dédiée Profil → Badges. */
function _renderBadgesPanel(el, data) {
  const first = !el.dataset.loaded;
  el.dataset.loaded = '1';
  const { badges = [], activatedAt, streak = null, activeDays = 0, maxPinned = 3 } = data;
  const { fmtDate, fmtNum } = _badgesFmt();
  const earned = badges.filter(b => b.earned);
  const pinned = earned.filter(b => b.pinned);
  const inProgress = badges.filter(b => !b.earned && !b.hidden);
  const counts = { earned: earned.length, progress: inProgress.length, all: badges.length };
  const keep = b => _badgesFilter === 'earned' ? b.earned : _badgesFilter === 'progress' ? (!b.earned && !b.hidden) : true;
  // Focus conservé d'un rendu à l'autre (catégorie dépliée, filtre, recherche)
  const active = document.activeElement;
  const focusKey = active && el.contains(active)
    ? (active.dataset.badgesCat ? `[data-badges-cat="${CSS.escape(active.dataset.badgesCat)}"]`
      : active.dataset.badgesMore ? `[data-badges-more="${CSS.escape(active.dataset.badgesMore)}"]`
      : active.dataset.badgesFilter ? `[data-badges-filter="${CSS.escape(active.dataset.badgesFilter)}"]`
      : active.id === 'badges-search' ? '#badges-search' : null) : null;

  let html = '';
  if (streak) {
    html += `<div class="bpanel-streak" role="group" aria-label="${escapeHtml(t('badges.streak_title'))}">
      <span class="bpanel-streak-main">${streak.current > 0 ? '🔥' : '🪨'} ${escapeHtml(t('badges.streak_current', { n: fmtNum(streak.current) }))}</span>
      <span class="bpanel-streak-sub">${escapeHtml(t('badges.streak_best', { n: fmtNum(streak.best) }))} · ${escapeHtml(t('badges.active_days', { n: fmtNum(activeDays) }))}</span>
      <span class="bpanel-streak-sub">${escapeHtml(streak.today ? t('badges.streak_today_ok') : t('badges.streak_today_todo'))}</span>
    </div>`;
  }
  html += `<div class="bpanel-filters" role="group" aria-label="${escapeHtml(t('badges.show_aria'))}">${BADGE_FILTERS.map(f =>
    `<button type="button" class="bpanel-filter${f === _badgesFilter ? ' is-active' : ''}" data-badges-filter="${f}" aria-pressed="${f === _badgesFilter}">${escapeHtml(t(`badges.show_${f}`, { n: fmtNum(counts[f]) }))}</button>`).join('')}</div>`;
  html += `<input type="search" class="account-input bpanel-search" id="badges-search" value="${escapeHtml(_badgesQuery)}" placeholder="${escapeHtml(t('badges.search'))}" aria-label="${escapeHtml(t('badges.search'))}" autocomplete="off" enterkeyhint="search">`;

  const q = _badgesQuery.trim().toLocaleLowerCase();
  if (q) {
    const hits = badges.filter(b => keep(b) && !b.hidden && `${_badgeText(b.names)} ${_badgeText(b.descriptions)}`.toLocaleLowerCase().includes(q));
    html += hits.length ? `<div class="badges-grid">${hits.map(b => _badgeCardHtml(b, fmtDate, fmtNum)).join('')}</div>`
      : `<p class="badges-note">${escapeHtml(t('badges.search_none'))}</p>`;
  } else {
    if (pinned.length && _badgesFilter !== 'progress') {
      html += `<div class="badges-subtitle">${escapeHtml(t('badges.pinned_title', { n: pinned.length, max: maxPinned }))}</div><div class="badges-grid">${pinned.map(b => _badgeCardHtml(b, fmtDate, fmtNum)).join('')}</div>`;
    }
    // Catégories repliées : en-tête « Profondeur · 3 / 9 », cartes seulement une fois dépliée
    const cats = [...new Set([...BADGE_CAT_ORDER, ...badges.map(b => b.category)])].filter(c => badges.some(b => b.category === c && keep(b)));
    for (const cat of cats) {
      const all = badges.filter(b => b.category === cat).sort((a, b) => (a.tier || 0) - (b.tier || 0));
      const list = all.filter(keep);
      const open = _badgesOpenCats.has(cat);
      const label = I18n.has(`badges.cat.${cat}`, 'fr') ? t(`badges.cat.${cat}`) : cat;
      const panelId = `bcat-${cat.replace(/[^a-z0-9_-]/gi, '')}`;
      html += `<div class="badges-cat"><button type="button" class="bcat-head" data-badges-cat="${escapeHtml(cat)}" aria-expanded="${open}" aria-controls="${panelId}">
          <span class="bcat-name">${escapeHtml(label)}</span><span class="bcat-count">${escapeHtml(t('badges.cat_count', { n: all.filter(b => b.earned).length, total: all.length }))}</span>
          <span class="bcat-chev" aria-hidden="true">${open ? '▾' : '▸'}</span></button>`;
      if (open) {
        const nextOf = new Map();
        for (const b of all) if (!b.earned && b.group && !nextOf.has(b.group)) nextOf.set(b.group, b.id);
        const main = list.filter(b => b.earned || !b.group || nextOf.get(b.group) === b.id);
        const rest = list.filter(b => !main.includes(b));
        const more = _badgesMoreCats.has(cat);
        html += `<div id="${panelId}"><div class="badges-grid">${(more ? list : main).map(b => _badgeCardHtml(b, fmtDate, fmtNum)).join('')}</div>`
          + (rest.length ? `<button type="button" class="profile-link badges-more" data-badges-more="${escapeHtml(cat)}" aria-expanded="${more}">${escapeHtml(more ? t('badges.less') : t('badges.more', { n: rest.length }))}</button>` : '')
          + '</div>';
      }
      html += '</div>';
    }
    if (!cats.length) html += `<p class="badges-note">${escapeHtml(t(badges.length ? 'badges.show_none' : 'badges.empty'))}</p>`;
  }
  if (activatedAt) html += `<p class="badges-note bpanel-intro">${escapeHtml(t('badges.intro', { date: fmtDate(activatedAt) }))}</p>`;
  el.innerHTML = html;

  el.querySelectorAll('.badge-card').forEach(card => card.addEventListener('click', () => {
    const b = badges.find(x => x.id === card.dataset.badge);
    if (b) showBadgeSheet(b, card, { pinnedCount: pinned.length, maxPinned });
  }));
  el.querySelectorAll('[data-badges-cat]').forEach(btn => btn.addEventListener('click', () => {
    const c = btn.dataset.badgesCat;
    if (_badgesOpenCats.has(c)) _badgesOpenCats.delete(c); else _badgesOpenCats.add(c);
    renderBadges();
  }));
  el.querySelectorAll('[data-badges-more]').forEach(btn => btn.addEventListener('click', () => {
    const c = btn.dataset.badgesMore;
    if (_badgesMoreCats.has(c)) _badgesMoreCats.delete(c); else _badgesMoreCats.add(c);
    renderBadges();
  }));
  el.querySelectorAll('[data-badges-filter]').forEach(btn => btn.addEventListener('click', () => {
    if (_badgesFilter === btn.dataset.badgesFilter) return;
    _badgesFilter = btn.dataset.badgesFilter;
    renderBadges();
  }));
  const search = el.querySelector('#badges-search');
  let timer = null;
  search?.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { _badgesQuery = search.value.slice(0, 40); renderBadges(); }, 200);
  });
  if (focusKey) {
    const target = el.querySelector(focusKey);
    if (target) {
      target.focus({ preventScroll: true });
      if (target.id === 'badges-search') { const n = target.value.length; try { target.setSelectionRange(n, n); } catch (_) {} }
    }
  } else if (first) { /* premier affichage : focus laissé sur l'onglet */ }
}

/** Épingle / désépingle un badge obtenu (3 au plus), puis relit la vue. */
async function _toggleBadgePin(b) {
  let res;
  try { res = await _apiFetch('POST', '/api/me/badges/pin', { id: b.id, pinned: !b.pinned }); } catch (_) { res = null; }
  if (!res?.ok) { showAchievement('📌', t(res?.data?.details?.includes('pin_limit') ? 'badges.pin_limit' : 'badges.error'), 'warning'); return; }
  document.getElementById('find-modal').hidden = true;
  renderBadges({ force: true });
}

/** « Libellé : valeur » en français, « Label: value » ailleurs. */
function _labelSep() { return I18n.getCurrent() === 'fr' ? '\u00a0: ' : ': '; }

/** Fiche d'un badge au clic (recette #38-E) : même fenêtre que les objets de collection (#39). */
function showBadgeSheet(b, opener, pins = null) {
  const fmtNum = n => Number(n).toLocaleString(I18n.intl());
  const fmtDay = iso => new Date(iso).toLocaleDateString(I18n.intl(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' });
  const extra = [];
  const crit = b.hidden ? '' : badgeCriterionText(b.criterion);
  if (crit) extra.push({ label: t('badges.criterion'), text: crit });
  else if (b.hidden) extra.push({ text: t('badges.hidden_crit') });   // secret : objectif jamais révélé
  if (!b.earned && b.progress) {
    extra.push({ text: t('badges.progress_label', { value: fmtNum(b.progress.value), target: fmtNum(b.progress.target) }), bar: b.progress });
  }
  if (b.event && !b.earned && b.event.endsAt) extra.push({ text: t('badges.event_until', { date: fmtDay(b.event.endsAt) }), note: true });
  if (b.archived) extra.push({ text: t('badges.archived'), note: true });
  extra.push({ text: t('badges.honorary'), note: true });
  if (b.earned && pins) {
    const full = !b.pinned && pins.pinnedCount >= pins.maxPinned;
    extra.push({ action: { text: b.pinned ? t('badges.unpin') : (full ? t('badges.pin_limit') : t('badges.pin')), disabled: full, onClick: () => _toggleBadgePin(b) } });
  }
  _openItemSheet({
    found: !b.hidden,
    image: b.image,
    icon: b.icon || '🏅',
    title: b.hidden ? t('badges.hidden') : _badgeText(b.names),
    chip: b.earned ? { text: t('badges.status_earned'), cls: 'badge-status-earned' } : { text: t('badges.status_locked'), cls: 'badge-status-locked' },
    context: I18n.has(`badges.cat.${b.category}`, 'fr') ? `${t('badges.category')}${_labelSep()}${t(`badges.cat.${b.category}`)}` : '',
    foundText: b.earned && b.earnedAt ? t('badges.earned_on', { date: fmtDay(b.earnedAt) }) : '',
    story: b.hidden ? t('badges.hidden_desc') : _badgeText(b.descriptions),
    extra,
  }, opener);
}

// ── Onglets de Collection (#114) ─────────────────────────────────────────────

const COLLECTION_TABS_ALL = ['week', 'events', 'creatures', 'inventory', 'trades', 'grimoire'];
let _invAccess = { inventory: false, monuments: false, creatures: false };   // inventaire / monuments ouverts à ce compte (#132, décision serveur)
let _tradesAccess = { allowed: false, public: false, unread: 0 };   // échanges de souvenirs ouverts à ce compte (#93, décision serveur)
/** Onglets affichés : « 🦎 Diglings » (#192), « 🎒 Inventaire » (#132) et « 🔄 Échanges » (#93) seulement si le serveur les ouvre à ce compte. */
const _collTabs = () => COLLECTION_TABS_ALL.filter(k => (k !== 'creatures' || _invAccess.creatures) && (k !== 'inventory' || _invAccess.inventory) && (k !== 'trades' || _tradesAccess.allowed) && (k !== 'grimoire' || (typeof DigGrimoire !== 'undefined' && DigGrimoire.isOpen())));

/** Touches de largeur égale, sur une ligne, selon le nombre d'onglets ouverts à ce compte. */
function _layoutCollTabs() {
  const n = _collTabs().length;
  const list = document.getElementById('collection-tabs');
  list?.classList.toggle('has-2', n === 2);
  list?.classList.toggle('has-inv', n === 4);
  list?.classList.toggle('has-5', n === 5);
}

/** Connexion, déconnexion : l'onglet Inventaire suit la décision du serveur (invité : jamais). */
/**
 * Revente volontaire d'un matériau (#134) : la sauvegarde locale part d'abord (le serveur crédite SA sauvegarde),
 * puis une seule vente avec la main de jeu (#35). Pièces au centime (#113) : gains locaux faits pendant la requête
 * conservés (on ajoute le total) ; renvoi d'une vente déjà faite : le solde du serveur fait foi.
 */
async function _sellMaterial(body) {
  if (!_account) return { ok: false, status: 401, data: null };
  Save.save();
  await _syncToCloud();
  const r = await _apiFetch('POST', '/api/inventory/sell', { ...body, controllerId: _tabId });
  if (!r.ok) {
    if (r.status === 409 && r.data?.notController) { _lockPlay(r.data.adminReset ? 'reset' : 'device'); return { ...r, handled: true }; }
    return r;
  }
  const d = r.data || {};
  if (!d.sandbox && Number.isSafeInteger(d.totalCents)) {
    if (d.duplicate) _applyServerCoins(d);
    else GameState.addCents(d.totalCents);
    if (d.revision) _setCloudMeta(d.revision);
    renderStats();
    Save.save();
  }
  return r;
}
if (typeof DigMonuments !== 'undefined' && DigMonuments.setSeller) DigMonuments.setSeller(_sellMaterial);

/** Revente de sceaux (#232) : même règle que la revente de matériaux, le serveur crédite et le navigateur suit. */
async function _sellSeals(body) {
  if (!_account) return { ok: false, status: 401, data: null };
  Save.save();
  await _syncToCloud();
  const r = await _apiFetch('POST', '/api/seals/sell', { ...body, controllerId: _tabId });
  if (!r.ok) {
    if (r.status === 409 && r.data?.notController) _lockPlay(r.data.adminReset ? 'reset' : 'device');
    return r;
  }
  const d = r.data || {};
  if (d.result && Number.isSafeInteger(d.result.coins)) {
    if (d.duplicate) _applyServerCoins(d);
    else GameState.addCents(d.result.coins * 100);
    if (d.revision) _setCloudMeta(d.revision);
    renderStats();
    Save.save();
  }
  return r;
}
if (typeof DigSeals !== 'undefined') DigSeals.setDeps({ sell: _sellSeals });

async function _loadInventoryAccess() {
  const btn = document.getElementById('coll-tab-inventory');
  let a = { inventory: false, monuments: false };
  if (_account && typeof DigMonuments !== 'undefined') a = await DigMonuments.access(_apiFetch);
  _invAccess = a;
  if (btn) btn.hidden = !a.inventory;
  // #192 : onglet Diglings, avec le nom collectif du panel (#163)
  if (a.naming && typeof DigNaming !== 'undefined') DigNaming.set(a.naming);
  const cre = document.getElementById('coll-tab-creatures');
  if (cre) { cre.hidden = !a.creatures; const s = cre.querySelector('[data-i18n]'); if (s) s.textContent = t('collection.tab_creatures'); }
  _layoutCollTabs();
  if (typeof DigVillage !== 'undefined') DigVillage.onAccess();
  if ((!a.inventory && _collTab === 'inventory') || (!a.creatures && _collTab === 'creatures')) _setCollectionTab('week');
  // #134 : boutique communautaire chargée tôt (raccourcis « 🛒 Acheter » du village et des monuments)
  if (_account && a.inventory && typeof DigMatShop !== 'undefined') DigMatShop.access(_apiFetch).catch(() => {});
  // #144 : runes — effet actif chargé tôt pour le compteur sous le bloc
  if (_account && a.inventory && typeof DigRunes !== 'undefined') {
    DigRunes.setDeps({ api: _apiFetch, buyer: _buyRune, activator: _activateRune, notify: msg => showAchievement('🔮', msg, 'success', { cat: 'mine', ev: 'rune' }), onChange: _renderRuneHud, onBlock: _runeBlockChanged });
    DigRunes.load().then(_renderRuneHud).catch(() => {});
  }
  // #146 : bombes — stock chargé tôt pour le bouton sous le bloc ; reprise d'une explosion déjà payée
  if (typeof DigBombs !== 'undefined') {
    DigBombs.setDeps({ api: _apiFetch, user: _useBomb, buyer: _buyBomb, coins: () => GameState.coinsCents, onChange: _renderBombHud, openShop: _openBombShop,
      notify: (icon, msg, type) => showAchievement(icon, msg, type || 'warning', { cat: 'mine', ev: 'bomb' }) });
    if (_account) DigBombs.load().then(() => { _renderBombHud(); _bombResume(); }).catch(() => {});
    else DigBombs.reset();
  }
  // #182 : clés de coffre — stock chargé tôt pour le bouton à côté du bloc ; reprise d'une ouverture déjà payée
  if (typeof DigKeys !== 'undefined') {
    DigKeys.setDeps({ api: _apiFetch, onChange: _renderBombHud });
    if (_account) DigKeys.load().then(_keyResume).catch(() => {});
    else DigKeys.reset();
  }
  // #166 : mode Rage — jauge sous le bloc, potions, maintien de 3 s pendant la Rage
  if (typeof DigRage !== 'undefined') {
    DigRage.setDeps({ api: _apiFetch, controllerId: () => _tabId, block: () => Blocks.current, onBreak: _rageDestroy,
      damage: _manualDamage, blunt: () => !PickaxeCharges.isFull(), onEffect: kind => { elBlock.classList.toggle('force-on', kind === 'force'); elBlock.classList.toggle('dex-on', kind === 'dexterity'); renderStats(); renderCharges(); renderBlock(); },   // #242, #275
      canPlay: () => !Save.disabled && !blockAnimating && !discoveryOpen(),
      prepare: async () => { Save.save(); await _syncToCloud(); },
      notify: (icon, msg, type, ev) => showAchievement(icon, msg, type || 'warning', { cat: 'mine', ev: ev || 'rage' }) });
    DigRage.wireBlock();
    if (_account) DigRage.load().catch(() => {});
    else DigRage.reset();
  }
  // #263 : magie du mineur — bouton à côté du bloc, reprise d'un sort déjà payé
  if (typeof DigMagic !== 'undefined') {
    DigMagic.setDeps({ api: _apiFetch, controllerId: () => _tabId, block: () => Blocks.current, cast: _castSpell, onChange: _renderMagicHud,
      canDraw: _canDrawSpell, canPlay: () => !blockAnimating && _canDrawSpell(), resume: _magicResume,   // #291 : tracé sur le bloc ; #300 : canDraw reste vrai pendant l'envoi d'un sort
      rage: () => typeof DigRage !== 'undefined' && (DigRage.isActive() || DigRage.isStarting()), transforms: b => typeof DigRunes !== 'undefined' && DigRunes.willTransform(b),
      workshop: () => { if (typeof DigVillage !== 'undefined') DigVillage.goTo('atelier_arcanes'); } });
    DigMagic.wireBlock(elBlock);
    if (_account) DigMagic.load().then(_magicResume).catch(() => {});
    else DigMagic.reset();
  }
  if (typeof DigTrips !== 'undefined') { if (_account) DigTrips.refresh(); else DigTrips.reset(); }   // #259
  if (!_account && typeof DigSkills !== 'undefined') DigSkills.reset();   // #160
  _loadTradesAccess();
  _loadGrimoire();
  _loadCardsAccess();   // #137 : fiches en cartes (décision serveur)
}

/**
 * Échanges de souvenirs (#93, 17/12) : onglet « 🔄 Échanges » selon le serveur (public ou avant-première par compte) ;
 * notifications persistantes non lues → message + historique (#26), une seule fois chacune, puis confirmées vues.
 */
async function _loadTradesAccess() {
  const btn = document.getElementById('coll-tab-trades');
  let a = { allowed: false, public: false, unread: 0 };
  if (_account && typeof DigTrades !== 'undefined') a = await DigTrades.access(_apiFetch);
  _tradesAccess = a;
  if (btn) btn.hidden = !a.allowed;
  _layoutCollTabs();
  if (!a.allowed && _collTab === 'trades') _setCollectionTab('week');
  if (a.allowed && a.unread > 0) {
    if (_collTab === 'trades' && isViewActive('collection') && DigTrades.isOpen()) { DigTrades.load(); return; }
    const shown = await DigTrades.deliverNotices(_apiFetch, (text, notice) => showAchievement(DigTrades.noticeIcon(notice.kind), text, undefined, { key: `trade-notice-${notice.id}` }));
    if (shown && _collTab === 'trades' && isViewActive('collection') && DigTrades.isOpen()) DigTrades.load();   // onglet ouvert entre-temps
    else if (shown) {
      const dot = document.getElementById('trades-dot');
      if (dot) dot.hidden = false;
      setNavBadge('collection');
    }
  }
}
/** Grimoire (#292) : onglet selon le serveur ; morceaux dont la fenêtre n'a pas été fermée (autre appareil, F5, retour de Récolte). */
async function _loadGrimoire() {
  if (typeof DigGrimoire === 'undefined') return;
  const btn = document.getElementById('coll-tab-grimoire');
  let r = null;
  if (_account) { DigGrimoire.setDeps({ onEgg: _creatureDiscoveries }); r = await DigGrimoire.load(_apiFetch); } else DigGrimoire.reset();
  if (btn) btn.hidden = !DigGrimoire.isOpen();
  _layoutCollTabs();
  if (!DigGrimoire.isOpen() && _collTab === 'grimoire') _setCollectionTab('week');
  if (r && r.news.length) _onGrimoireNews(r.news);
}
/** Morceau trouvé (#292) : une ligne au journal, puis la fenêtre volontaire ; le serveur le renvoie jusqu'à sa fermeture. */
function _onGrimoireNews(news) {
  if (typeof DigGrimoire === 'undefined') return;
  const fresh = news.filter(n => !_discSeen.has(`page:${n.page}:${n.piece}`));
  if (!fresh.length) return;
  for (const n of fresh) _logMineEvent('📖', DigGrimoire.logText(n), 'success', 'grimoire', `grimoire:${n.page}:${n.piece}`);
  setNavBadge('collection');
  _queueDiscoveries(fresh.map(DigGrimoire.sheet));
}
function _openGrimoire() {
  switchView('collection');
  _setCollectionTab('grimoire', { focus: true });
}
if (typeof DigTrades !== 'undefined') DigTrades.setOnChange(() => { _loadSouvenirBonuses(); });
if (typeof setInterval === 'function') setInterval(() => { if (!document.hidden && _account) { _loadTradesAccess(); _loadGrimoire(); } }, 120_000);

/**
 * Affiche UNE vue de Collection (Semaine | Événements | Diglings…) : onglet sélectionné (aria-selected, focus
 * itinérant), panneau visible, et les autres vidés — aucune grande grille cachée ne reste dans le DOM.
 * Pas de rechargement ni de sauvegarde : le minage continue. `eventId` : ouvre ce mois (souvenir passé) ; `creature` : fiche de ce Digling (#192).
 */
function _setCollectionTab(tab, { eventId = null, focus = false, creature = null } = {}) {
  if (tab === 'inventory' && _invTabNext === 'cre') { tab = 'creatures'; _invTabNext = null; }   // #192 : ancien chemin Inventaire → Diglings
  if (!_collTabs().includes(tab)) tab = 'week';
  if (tab !== _collTab) _leaveCollectionTab();
  _archSeries = null;   // #221 : « Semaine » montre toujours d'abord la collection en cours
  _collTab = tab;
  for (const k of COLLECTION_TABS_ALL) {
    const btn = document.getElementById(`coll-tab-${k}`);
    const panel = document.getElementById(`coll-panel-${k}`);
    const on = k === tab;
    if (btn) {
      btn.setAttribute('aria-selected', String(on));
      btn.tabIndex = on ? 0 : -1;
      btn.classList.toggle('is-active', on);
      if (on && focus) btn.focus();
    }
    if (panel) panel.hidden = !on;
  }
  const view = document.getElementById('view-collection');
  if (view) view.scrollTop = 0;
  // Vider les vues masquées
  if (tab !== 'week') { for (const id of ['collection-grid', 'collection-archives']) { const el = document.getElementById(id); if (el) el.innerHTML = ''; } }
  if (tab !== 'events') { const el = document.getElementById('events-panel'); if (el) { el.innerHTML = ''; el.onclick = null; } }
  if (tab !== 'creatures' && typeof DigCreatures !== 'undefined') DigCreatures.unmountTab();
  if (tab !== 'inventory' && typeof DigMonuments !== 'undefined') { const el = document.getElementById('inventory-panel'); if (el && el.childNodes.length) { DigMonuments.detach(); el.innerHTML = ''; } }
  if (tab !== 'trades' && typeof DigTrades !== 'undefined') { const el = document.getElementById('trades-panel'); if (el && el.childNodes.length) { DigTrades.detach(); el.innerHTML = ''; } }
  if (tab !== 'grimoire' && typeof DigGrimoire !== 'undefined') DigGrimoire.unmount();
  if (tab === 'creatures') {   // #192 : mêmes cartes, expéditions et bestiaire qu'avant, sans passer par l'inventaire
    const el = document.getElementById('creatures-panel');
    if (el && typeof DigCreatures !== 'undefined') DigCreatures.mountTab(el, { uuid: creature, apiFn: _apiFetch,
      onShown: () => { if (typeof DigDiscover !== 'undefined' && el.getClientRects().length) DigDiscover.visit('coll:creatures'); } });   // #164
  }
  else if (tab === 'inventory') { const el = document.getElementById('inventory-panel'); const sub = _invTabNext || 'inv'; _invTabNext = null; if (el && typeof DigMonuments !== 'undefined') DigMonuments.render(el, _apiFetch, { tab: sub }); }
  else if (tab === 'trades') {
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('coll:trades');   // #164 : destination consultée
    // #93 : échanges de souvenirs ; ouvrir l'onglet lit les notifications (pastille retirée)
    const el = document.getElementById('trades-panel');
    const dot = document.getElementById('trades-dot');
    if (dot) dot.hidden = true;
    // #137 (19/12) : souvenir présélectionné depuis sa fiche ou la grille, retour vers Événements sur la même carte
    const pre = _tradePreselect;
    _tradePreselect = null;
    if (el && typeof DigTrades !== 'undefined') DigTrades.render(el, _apiFetch, { preselect: pre, onBack: pre ? () => {
      _eventsFocusItem = { ev: pre.eventId, item: pre.itemId };
      const past = !!(_eventsData && (_eventsData.souvenirs || []).some(e => e.id === pre.eventId));   // mois passé : sa grille rouverte
      _setCollectionTab('events', { eventId: past ? pre.eventId : null, focus: true });
    } : null });
  }
  else if (tab === 'grimoire') {   // #292
    const el = document.getElementById('grimoire-panel');
    if (el) DigGrimoire.mount(el, _apiFetch);
    if (typeof DigDiscover !== 'undefined') DigDiscover.visit('coll:grimoire');   // #164
  }
  else if (tab === 'week') renderCollection();
  else if (tab === 'events') {
    if (eventId) { _eventsMonth = eventId; _eventsBonusOpen = false; }
    renderEvents();
  }
}

/** #192 : fiche d'un Digling dans Collection → 🦎 Diglings (repli de « Voir … » quand il n'y a pas de maison). */
function _openCreatureSheet(uuid) {
  switchView('collection');
  _setCollectionTab('creatures', { focus: true, creature: uuid });
}

/** Amélios (#187) : Améliorations | Reliques. Un seul onglet affiché ; la grille des reliques est vidée quand elle est masquée. */
const UPGRADES_TABS = ['upgrades', 'relics'];
function _setUpgradesTab(tab, { focus = false } = {}) {
  _upgTab = UPGRADES_TABS.includes(tab) ? tab : 'upgrades';
  for (const k of UPGRADES_TABS) {
    const btn = document.getElementById(`upg-tab-${k}`), panel = document.getElementById(`upg-panel-${k}`), on = k === _upgTab;
    if (btn) {
      btn.setAttribute('aria-selected', String(on));
      btn.tabIndex = on ? 0 : -1;
      btn.classList.toggle('is-active', on);
      if (on && focus) btn.focus();
    }
    if (panel) panel.hidden = !on;
    const help = document.getElementById(`upg-help-${k}`);
    if (help) help.hidden = !on;
  }
  const view = document.getElementById('view-upgrades');
  if (view) view.scrollTop = 0;
  renderRelics();
}

/** On quitte la vue Événements (autre onglet ou autre écran) : mois refermé. */
function _leaveCollectionTab() {
  if (_collTab === 'week') { _archSeries = null; _collectionArchivesOpen = false; _archFilter = { state: 'all', year: '', query: '' }; }   // #221
  if (_collTab !== 'events') return;
  _eventsReq++;   // réponse en vol ignorée
  _eventsBonusOpen = false;
  _sbFilter = { block: '', day: 0 };
  _closeBlockPicker();
  _eventsMonth = null;
}

function _initCollectionTabs() {
  const upg = document.getElementById('upgrades-tabs');
  upg?.addEventListener('click', e => {
    const btn = e.target.closest('[data-upg-tab]');
    if (btn && btn.dataset.upgTab !== _upgTab) _setUpgradesTab(btn.dataset.upgTab);
  });
  upg?.addEventListener('keydown', e => {
    const next = { ArrowRight: 1, ArrowLeft: 1, Home: 'upgrades', End: 'relics' }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    _setUpgradesTab(next === 1 ? (_upgTab === 'relics' ? 'upgrades' : 'relics') : next, { focus: true });
  });
  const list = document.getElementById('collection-tabs');
  if (!list) return;
  list.addEventListener('click', e => {
    const btn = e.target.closest('[data-coll-tab]');
    if (btn && btn.dataset.collTab !== _collTab) _setCollectionTab(btn.dataset.collTab);
  });
  // Clavier (motif « tablist » WAI-ARIA) : ← → Début Fin, activation immédiate
  list.addEventListener('keydown', e => {
    const tabs = _collTabs();
    const i = tabs.indexOf(_collTab);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    _setCollectionTab(tabs[(next + tabs.length) % tabs.length], { focus: true });
  });
}

// ── Rendu collection ──────────────────────────────────────────────────────────

// Série d'avant les collections de saison (#39-N) : ni dans la semaine ni, depuis le 28/12 (#221, décision du
// propriétaire), dans les archives affichées. Objets possédés, dates, drops, coffres et compteurs inchangés.
const COLLECTION_ARCHIVED_SERIES = new Set(['origines']);
let _collectionArchivesOpen = false;   // état du repli conservé entre deux rendus
let _archFilter = { state: 'all', year: '', query: '' };   // #221 : remis à zéro en quittant l'onglet
let _archSeries = null;                // saison passée ouverte (id de série) ou null : liste
let _archScroll = 0;
let _archEntries = [];                 // dernières archives rendues, la plus récente d'abord

/**
 * Collection (#39-N) : la série de la saison en cours (titre « Collection de la semaine » + ? d'aide),
 * les souvenirs d'événements (#events-panel, titre « Souvenirs du mois » + ?) et, repliées, les archives
 * des saisons passées (#221 : une ligne par saison) — seulement si le joueur y possède un objet ou le trophée.
 * Décision du 05/12 : plus de liens d'ancrage en tête d'onglet ; collection de la semaine = 7 objets
 * distincts, un exemplaire de chacun, et une grande case « Récompense secrète » (hors compteur) au-dessus.
 */
function renderCollection() {
  const grid   = document.getElementById('collection-grid');
  const header = document.getElementById('collection-header');
  if (!grid) return;
  if (_collTab !== 'week') return;   // #114 : vue Semaine masquée → rien à rendre

  // Objet inactif non possédé : masqué. Série désactivée : visible si le joueur en possède un objet.
  const owned = id => GameState.collection.includes(id);
  const groups = Collection.SERIES.map(series => ({
    series,
    archived: Collection.isArchived(series) || COLLECTION_ARCHIVED_SERIES.has(series.id),
    items: Collection.FINDS.filter(f => (f.seriesId || 'origines') === series.id && (f.active !== false || owned(f.id))),
  })).filter(g => g.items.length && (g.series.active !== false || g.items.some(f => owned(f.id))));
  const current = groups.filter(g => !g.archived);
  // Archives (#221) : saisons passées où le joueur possède au moins un objet ou le trophée, la plus récente d'abord
  const archives = groups.filter(g => g.archived && !COLLECTION_ARCHIVED_SERIES.has(g.series.id)
    && (g.items.some(f => owned(f.id)) || _weeklyTrophy(g.series)))
    .sort((a, b) => Collection.compareArchives(a.series, b.series));
  const curSeason = Collection.currentSeasonId();
  const week = current.filter(g => g.series.seasonId != null && g.series.seasonId === curSeason);

  // Retour du 06/12 : plus de compteur général « 6/7 trouvées » (le x/7 n'apparaît qu'une fois, dans la case secrète)
  if (header) header.textContent = '';

  const seriesSection = g => {
    const section = document.createElement('section');
    section.className = 'collection-series';
    section.dataset.series = g.series.id;
    const n = g.items.filter(f => owned(f.id)).length;
    const seasonInfo = g.series.seasonId != null ? Collection.SEASONS[g.series.seasonId] : null;
    const publicRarity = week.includes(g);
    const weekly = g.series.seasonId != null;
    // Retour du 06/12 : collection hebdomadaire = UN seul titre (nom de la série + saison discrète + ?), le x/7
    // seulement dans la case secrète ; les autres séries (archives, permanentes) gardent « nom · x/y · saison »
    if (weekly && !g.archived) {
      const head = document.createElement('div');
      head.className = 'collection-week-head collection-week-bar';
      const title = document.createElement('h3');
      title.className = 'collection-week-title';
      if (publicRarity) title.id = 'collection-week';
      title.textContent = `${g.series.icon || '📦'} ${Collection.seriesName(g.series)}`;
      head.appendChild(title);
      head.insertAdjacentHTML('beforeend', DigHelp.tipHtml('weekly'));
      section.appendChild(head);
      if (title.id) section.setAttribute('aria-labelledby', title.id);
    } else {
      const title = document.createElement('h3');
      title.className = 'collection-series-title';
      title.textContent = `${g.series.icon || '📦'} ${Collection.seriesName(g.series)} · ${n}/${g.items.length}`
        + (seasonInfo ? ' · ' + seasonInfo.name : '');
      section.appendChild(title);
    }
    // Collection de la semaine (décision du 05/12) : rareté publique sur les 7 cases, même « ? », avec pastilles
    // compactes « • trouvés/total » par rareté présente dans la vraie série publiée (RarityUi, partagé avec #56)
    if (publicRarity) {
      const sum = document.createElement('div');
      sum.className = 'collection-rarity';
      sum.innerHTML = RarityUi.summaryHtml(g.items.map(f => ({ rarity: f.rarity, found: owned(f.id) })), t, escapeHtml);
      // Saison discrète, au bout de la ligne des pastilles (place libre ; jamais une ligne de plus)
      if (seasonInfo && weekly && !g.archived) {
        const tag = document.createElement('span');
        tag.className = 'collection-week-season';
        tag.textContent = seasonInfo.name;
        sum.appendChild(tag);
      }
      section.appendChild(sum);
    }
    // Retour du 06/12 : les règles « 7 objets différents, un exemplaire de chacun » et « un objet par jour » ne
    // sont plus répétées ici : elles restent dans le ? « Collection de la semaine » (weekly) et la fiche d'objet
    // Case « Récompense secrète » au-dessus des cartes (hors compteur, pas un objet à miner)
    if (weekly && (!g.archived || n === g.items.length || _weeklyTrophy(g.series))) section.appendChild(_weeklyRewardTile(g, n));
    const list = document.createElement('div');
    list.className = 'collection-series-grid';
    // Collection de la semaine : cartes dans l'ordre des jours (lundi → dimanche) quand chaque objet a son jour
    const ordered = g.items.every(f => f.refDate) ? [...g.items].sort((a, b) => a.refDate.localeCompare(b.refDate)) : g.items;
    for (const find of ordered) {
      const isFound = owned(find.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `find-card${isFound ? ' found' : ''} find-rarity-${isFound ? find.rarity || 'commun' : 'unknown'}`
        + (publicRarity ? ' ' + RarityUi.cardClass(find.rarity) : '');
      card.dataset.item = find.id;
      const icon = document.createElement('div');
      icon.className = 'find-icon';
      if (isFound && find.image) {
        const img = document.createElement('img');
        img.src = find.image; img.alt = ''; img.loading = 'lazy';
        icon.appendChild(img);
      } else {
        icon.textContent = isFound ? find.icon : '?';
      }
      const name = document.createElement('div');
      name.className = 'find-name';
      name.textContent = isFound ? Collection.displayName(find) : t('collection.to_discover');
      card.append(icon, name);
      if (publicRarity) {   // texte en plus de la couleur (jamais la couleur seule)
        const rar = document.createElement('div');
        rar.className = 'find-rar';
        rar.setAttribute('aria-hidden', 'true');
        rar.textContent = t(RarityUi.i18nKey(find.rarity));
        card.appendChild(rar);
      }
      if (find.refDate && !g.archived) {   // jour de référence de la semaine (inspiration seulement)
        const day = document.createElement('div');
        day.className = 'find-day';
        day.textContent = _refDayShort(find.refDate);
        card.appendChild(day);
      }
      const cardName = isFound ? Collection.displayName(find) : t('collection.unknown_title');
      card.setAttribute('aria-label', publicRarity ? RarityUi.cardLabel(cardName, find.rarity, t) : cardName);
      if (publicRarity) card.title = t(RarityUi.i18nKey(find.rarity));
      card.addEventListener('click', () => showFindSheet(find, g.series, { publicRarity }));
      list.appendChild(card);
    }
    section.appendChild(list);
    return section;
  };

  // 1. Collection de la semaine (+ séries permanentes encore actives autres que les origines)
  grid.innerHTML = '';
  // Pas de série cette semaine : titre de rubrique « Collection de la semaine » + ? d'aide + « Pas de collection ».
  // Sinon, le titre principal est le nom de la série (retour du 06/12 : jamais trois titres équivalents).
  if (!week.length) {
    const weekHead = document.createElement('div');
    weekHead.className = 'collection-week-head';
    const weekTitle = document.createElement('h3');
    weekTitle.className = 'collection-week-title';
    weekTitle.id = 'collection-week';
    weekTitle.textContent = t('collection.week_title');
    weekHead.appendChild(weekTitle);
    weekHead.insertAdjacentHTML('beforeend', DigHelp.tipHtml('weekly'));
    grid.appendChild(weekHead);
    const none = document.createElement('p');
    none.className = 'badges-note collection-week-none';
    none.textContent = t('collection.week_none');
    grid.appendChild(none);
  }
  for (const g of [...week, ...current.filter(g => !week.includes(g))]) grid.appendChild(seriesSection(g));

  // 2. Archives (#221) : rien n'est affiché si le joueur n'y possède aucun objet
  _archEntries = archives.map(g => {
    const found = g.items.filter(f => owned(f.id));
    const trophy = !!_weeklyTrophy(g.series);   // le trophée du serveur fait foi (#100)
    const complete = trophy || found.length === g.items.length;
    return { series: g.series, found, trophy, complete, total: g.items.length, n: complete ? g.items.length : found.length, section: () => seriesSection(g) };
  });
  _renderArchives();
}

/** Archives des saisons (#221) : liste compacte (repliée par défaut) OU grille de la saison ouverte, jamais les deux. */
function _renderArchives() {
  const arch = document.getElementById('collection-archives');
  if (!arch) return;
  // Rendu de fond (catalogue relu, objet trouvé) : saisie, curseur et focus conservés
  const act = arch.contains(document.activeElement) ? document.activeElement : null;
  const keep = act && (act.id ? `#${act.id}` : act.dataset.arch ? `.arch-row[data-arch="${CSS.escape(act.dataset.arch)}"]`
    : act.dataset.archState ? `[data-arch-state="${act.dataset.archState}"]` : act.dataset.item ? `.find-card[data-item="${CSS.escape(act.dataset.item)}"]`
      : act.matches('summary') ? 'summary' : act.matches('[data-arch-back]') ? '[data-arch-back]' : null);
  const caret = act && act.id === 'arch-search' ? [act.selectionStart, act.selectionEnd] : null;
  arch.innerHTML = '';
  const open = _archSeries && _archEntries.find(e => e.series.id === _archSeries);
  if (!open) _archSeries = null;
  document.getElementById('coll-panel-week')?.classList.toggle('arch-open', !!open);   // saison ouverte : seule à l'écran, comme une page
  if (open) _drawArchiveDetail(arch, open);
  else if (_archEntries.length) _drawArchiveList(arch);
  if (keep) {
    const el = arch.querySelector(keep);
    el?.focus({ preventScroll: true });
    if (el && caret) { try { el.setSelectionRange(caret[0], caret[1]); } catch (_) { /* champ sans curseur */ } }
  }
}

function _drawArchiveList(arch) {
  const det = document.createElement('details');
  det.className = 'collection-archives';
  det.open = _collectionArchivesOpen;
  det.addEventListener('toggle', () => { _collectionArchivesOpen = det.open; });
  const years = [...new Set(_archEntries.map(e => Collection.seasonYear(e.series)).filter(Boolean))];
  if (_archFilter.year && !years.includes(Number(_archFilter.year))) _archFilter.year = '';
  let html = `<summary class="collection-archives-title">${escapeHtml(t('collection.archives'))} · ${_archEntries.length}</summary>`;
  if (_archEntries.length > 1) {   // une seule saison : rien à chercher ni à filtrer
    html += `<div class="arch-tools"><input type="search" class="account-input arch-search" id="arch-search" maxlength="40" value="${escapeHtml(_archFilter.query)}"`
      + ` placeholder="${escapeHtml(t('collection.arch_search'))}" aria-label="${escapeHtml(t('collection.arch_search'))}" autocomplete="off" enterkeyhint="search">`
      + (years.length > 1 ? `<select class="account-input arch-year" id="arch-year" aria-label="${escapeHtml(t('collection.arch_year'))}"><option value="">${escapeHtml(t('collection.arch_year'))}</option>`
        + years.map(y => `<option value="${y}"${String(y) === _archFilter.year ? ' selected' : ''}>${y}</option>`).join('') + '</select>' : '')
      + `<div class="arch-states" role="group" aria-label="${escapeHtml(t('collection.arch_filter'))}">`
      + ['all', 'complete', 'incomplete'].map(k => `<button type="button" data-arch-state="${k}" aria-pressed="${_archFilter.state === k}">${escapeHtml(t(`collection.arch_${k}`))}</button>`).join('')
      + '</div></div>';
  }
  html += '<div class="arch-list" id="arch-list"></div><p class="sr-only" role="status" id="arch-status"></p>';
  det.innerHTML = html;
  arch.appendChild(det);
  _drawArchiveRows();
  det.querySelector('#arch-search')?.addEventListener('input', e => { _archFilter.query = e.target.value; _drawArchiveRows(true); });
  det.querySelector('#arch-year')?.addEventListener('change', e => { _archFilter.year = e.target.value; _drawArchiveRows(true); });
  det.addEventListener('click', e => {
    const st = e.target.closest('[data-arch-state]');
    if (st) {
      _archFilter.state = st.dataset.archState;
      det.querySelectorAll('[data-arch-state]').forEach(b => b.setAttribute('aria-pressed', String(b === st)));
      _drawArchiveRows(true);
      return;
    }
    if (e.target.closest('[data-arch-reset]')) {
      _archFilter = { state: 'all', year: '', query: '' };
      _renderArchives();
      document.getElementById('arch-search')?.focus({ preventScroll: true });
      return;
    }
    const row = e.target.closest('.arch-row');
    if (row) _openArchive(row.dataset.arch);
  });
}

/** Lignes seules : le champ de recherche n'est jamais recréé pendant la saisie. `say` : nombre annoncé aux lecteurs d'écran. */
function _drawArchiveRows(say = false) {
  const list = document.getElementById('arch-list');
  if (!list) return;
  const hits = Collection.filterArchives(_archEntries, _archFilter);
  list.innerHTML = hits.map(({ entry: e, items }) => {
    const name = Collection.seriesName(e.series), season = (Collection.SEASONS[e.series.seasonId] || {}).name || '';
    const img = e.found.find(f => f.image);
    const names = items.slice(0, 3).map(f => Collection.displayName(f)).join(', ') + (items.length > 3 ? '…' : '');
    const label = [name, season, t('collection.reward_progress', { n: e.n, total: e.total }), e.trophy ? t('collection.arch_trophy') : '', names].filter(Boolean).join(' — ');
    return `<button type="button" class="month-tile arch-row" data-arch="${escapeHtml(e.series.id)}" aria-label="${escapeHtml(label)}">`
      + `<span class="month-tile-icon arch-thumb" aria-hidden="true">${img ? `<img src="${escapeHtml(img.image)}" alt="" loading="lazy">` : escapeHtml(e.series.icon || '📦')}</span>`
      + `<span class="arch-text"><span class="month-tile-name">${escapeHtml(name)}</span>${season ? `<span class="arch-season">${escapeHtml(season)}</span>` : ''}`
      + `${names ? `<span class="arch-hit">🔍 ${escapeHtml(names)}</span>` : ''}</span>`
      + `<span class="month-tile-count" aria-hidden="true">${e.trophy ? '🏆 ' : ''}${e.n}/${e.total}</span></button>`;
  }).join('') || `<p class="badges-note arch-none">${escapeHtml(t('collection.arch_none'))} <button type="button" class="profile-link" data-arch-reset="1">${escapeHtml(t('collection.arch_reset'))}</button></p>`;
  const status = document.getElementById('arch-status');
  if (say && status) status.textContent = t('collection.arch_results', { n: hits.length });
}

function _drawArchiveDetail(arch, entry) {
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'profile-link month-back';
  back.dataset.archBack = '1';
  back.dataset.navBack = '1';   // #196 : bouton Retour du téléphone
  back.textContent = `‹ ${t('collection.arch_back')}`;
  back.addEventListener('click', _closeArchive);
  const section = entry.section();
  const title = section.querySelector('.collection-series-title');
  if (title) { title.id = 'arch-detail-title'; title.tabIndex = -1; section.setAttribute('aria-labelledby', title.id); }
  // Venu d'une recherche d'objet : les cartes trouvées sont entourées
  const hit = Collection.matchArchive(entry, _archFilter.query);
  for (const f of (hit && hit.items) || []) section.querySelector(`.find-card[data-item="${CSS.escape(f.id)}"]`)?.classList.add('arch-match');
  arch.append(back, section);
}

function _openArchive(id) {
  const sc = _viewScroller();
  _archScroll = sc ? sc.scrollTop : 0;
  _archSeries = id;
  _renderArchives();
  if (sc) sc.scrollTop = 0;
  document.getElementById('arch-detail-title')?.focus({ preventScroll: true });
}

/** Retour à la liste : recherche, filtres, défilement et ligne d'origine retrouvés. */
function _closeArchive() {
  const id = _archSeries;
  _archSeries = null;
  _collectionArchivesOpen = true;
  _renderArchives();
  const sc = _viewScroller();
  if (sc) sc.scrollTop = _archScroll;
  if (id) document.querySelector(`#collection-archives .arch-row[data-arch="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}

/**
 * Grande case « 🎁 Récompense secrète » d'une collection hebdomadaire (décision du 05/12) : au-dessus des
 * 7 cartes, hors compteur x/7, jamais un 8e objet à miner. Avant 7/7 : cadenas + progression ; la fiche
 * explique la règle SANS rien dire de la nature, de l'effet ni du montant (aucune donnée de récompense n'est
 * présente côté client). À 7/7 : « Collection complète ». Le trophée lui-même (#100) arrivera par
 * GameState.weeklyTrophies[<id de série>] = { icon, names, descs, effect, at } : s'il est présent, la case
 * et la fiche montrent son vrai contenu ; sinon rien n'est inventé.
 */
function _weeklyRewardTile(g, n) {
  const total = g.items.length;
  // Trophée attribué par le serveur (#100) : seulement à un 7/7 réel ; il fait foi même si cet onglet n'a pas
  // encore reçu un objet tiré par le serveur (réinjecté à la prochaine lecture de la sauvegarde)
  const trophy = _weeklyTrophy(g.series);
  if (trophy) n = total;
  const done = total > 0 && n >= total;
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = `weekly-reward${done ? ' done' : ' locked'}${trophy ? ' unlocked' : ''}`;
  tile.dataset.series = g.series.id;
  // Retour du 06/12 : case mince — cadenas, « Récompense secrète », courte mention, barre fine et le SEUL x/7
  const art = document.createElement('div');
  art.className = 'weekly-reward-art';
  art.setAttribute('aria-hidden', 'true');
  art.textContent = trophy ? (trophy.icon || '🏆') : done ? '🎁' : '🔒';
  const body = document.createElement('div');
  body.className = 'weekly-reward-body';
  const line = document.createElement('div');
  line.className = 'weekly-reward-line';
  const title = document.createElement('span');
  title.className = 'weekly-reward-title';
  title.textContent = trophy ? _badgeText(trophy.names) || t('collection.reward_label') : t('collection.reward_label');
  const sub = document.createElement('span');
  sub.className = 'weekly-reward-sub';
  sub.textContent = t(trophy ? 'collection.reward_unlocked_short' : done ? 'collection.reward_done_short' : 'collection.reward_to_unlock');
  line.append(title, sub);
  const bar = document.createElement('div');
  bar.className = 'weekly-reward-bar';
  bar.setAttribute('aria-hidden', 'true');
  const fill = document.createElement('span');
  fill.style.width = `${total ? Math.round((Math.min(n, total) / total) * 100) : 0}%`;
  bar.appendChild(fill);
  const count = document.createElement('div');
  count.className = 'weekly-reward-count';
  count.textContent = `${Math.min(n, total)}/${total}`;
  count.setAttribute('aria-hidden', 'true');
  body.append(line, bar);
  tile.append(art, body, count);
  tile.setAttribute('aria-label', `${title.textContent} — ${sub.textContent} — ${t('collection.reward_progress', { n: Math.min(n, total), total })}`);
  tile.addEventListener('click', () => showWeeklyRewardSheet(g, n, tile));
  return tile;
}

/**
 * Pastilles de rareté compactes (retour du 06/12) : « • 3/3 » sans libellé ; au toucher / clic / Entrée,
 * une petite bulle sous la ligne donne le nom de la rareté, trouvés / total et une définition brève.
 * Une seule bulle ouverte ; fermée par un 2e appui, Échap, un appui ailleurs ou un nouveau rendu.
 * Partagé par la collection de la semaine et les souvenirs du mois (RarityUi).
 */
function _closeRarityPop(focusChip = false) {
  const pop = document.querySelector('.rar-pop');
  if (!pop) return;
  const chip = document.querySelector('.rar-chip[aria-expanded="true"]');
  pop.remove();
  if (chip) { chip.setAttribute('aria-expanded', 'false'); chip.removeAttribute('aria-controls'); if (focusChip) chip.focus(); }
}
function _initRarityChips() {
  document.addEventListener('click', e => {
    const chip = e.target.closest?.('.rar-chip[data-rarity]');
    if (!chip) { if (!e.target.closest?.('.rar-pop')) _closeRarityPop(); return; }
    const wasOpen = chip.getAttribute('aria-expanded') === 'true';
    _closeRarityPop();
    if (wasOpen) return;
    const box = chip.closest('.collection-rarity');
    if (!box) return;
    const pop = document.createElement('div');
    pop.className = 'rar-pop';
    pop.id = 'rar-pop';
    pop.setAttribute('role', 'status');   // annoncée par les lecteurs d'écran à l'ouverture
    pop.innerHTML = RarityUi.popoverHtml(chip.dataset.rarity, Number(chip.dataset.found), Number(chip.dataset.total), t, escapeHtml);
    box.appendChild(pop);
    chip.setAttribute('aria-expanded', 'true');
    chip.setAttribute('aria-controls', 'rar-pop');
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.querySelector('.rar-pop')) _closeRarityPop(true);
  }, true);   // phase de capture : passe avant les raccourcis clavier du jeu
}

/** Trophée #100 déjà attribué par le serveur pour cette série (absent tant que #100 n'est pas livré). */
function _weeklyTrophy(series) {
  const all = GameState.weeklyTrophies;
  const tr = all && typeof all === 'object' ? all[series.id] : null;
  return tr && typeof tr === 'object' ? tr : null;
}

/** Fiche de la case « Récompense secrète » : règle seule avant 7/7, contenu réel seulement une fois débloqué. */
function showWeeklyRewardSheet(g, n, opener) {
  const total = g.items.length;
  // Trophée attribué par le serveur (#100) : seulement à un 7/7 réel ; il fait foi même si cet onglet n'a pas
  // encore reçu un objet tiré par le serveur (réinjecté à la prochaine lecture de la sauvegarde)
  const trophy = _weeklyTrophy(g.series);
  if (trophy) n = total;
  const done = total > 0 && n >= total;
  const season = g.series.seasonId != null ? Collection.SEASONS[g.series.seasonId] : null;
  const lang = I18n.getCurrent();
  _openItemSheet({
    found: !!trophy || done,
    icon: trophy ? (trophy.icon || '🏆') : '🎁',
    title: trophy ? (_badgeText(trophy.names) || t('collection.reward_title')) : t('collection.reward_title'),
    context: `${g.series.icon || '📦'} ${Collection.seriesName(g.series)}${season ? ' · ' + season.name : ''}`,
    foundText: trophy && Number.isFinite(Date.parse(trophy.at))
      ? t('collection.found_on', { date: new Date(trophy.at).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }) })
      : t('collection.reward_progress', { n: Math.min(n, total), total }),
    story: trophy ? (_badgeText(trophy.descs) || t('collection.reward_unlocked'))
      : t(done ? 'collection.reward_complete_story' : 'collection.reward_story', { total }),
    extra: trophy ? _weeklyTrophyLines(trophy, lang) : [{ text: t('collection.reward_note'), note: true }],
  }, opener);
}

/** Lignes de la fiche d'un trophée obtenu (#100) : bonus réel (permanent, cumulable), fragment(s), règle. */
function _weeklyTrophyLines(trophy, lang = I18n.getCurrent()) {
  const lines = [];
  const e = trophy.effect;
  if (e && typeof e === 'object') {
    let text = '';
    try { text = MicroBonus.describe(e, lang); } catch (_) { text = ''; }
    if (text) lines.push({ label: t('events.bonus_label'), text });
  } else if (e) lines.push({ label: t('events.bonus_label'), text: String(e) });
  if (Number(trophy.fragments) > 0) {
    lines.push({ label: t('collection.trophy_fragments_label'),
      text: t(trophy.fragmentsDelivered ? 'collection.trophy_fragments_done' : 'collection.trophy_fragments_pending', { n: Number(trophy.fragments) }) });
  }
  lines.push({ text: t('collection.trophy_rule'), note: true });
  return lines;
}

// ── Trophées de collection hebdomadaire complète (#100) ───────────────────────
// Le serveur attribue le trophée UNE fois (sauvegarde à 7/7) ; le jeu charge les trophées obtenus, verse les
// fragments en attente (transaction serveur, rejeu sans effet) et montre la fenêtre « Collection terminée ! »
// une seule fois (acquittement serveur : pas de nouvelle fenêtre sur un autre appareil ni après F5).
let _trophyCollecting = false;
const _trophyCelebrated = new Set();

async function _loadWeeklyTrophies() {
  if (!_account) { GameState.weeklyTrophies = {}; return; }
  let res;
  try { res = await _apiFetch('GET', '/api/me/weekly-trophies'); } catch (_) { return; }
  if (!res || !res.ok || !res.data || typeof res.data.trophies !== 'object') return;
  GameState.weeklyTrophies = res.data.trophies || {};
  if (isViewActive('collection')) renderCollection();
  if (res.data.pendingFragments > 0) await _collectTrophyFragments();
  for (const tr of Object.values(GameState.weeklyTrophies)) if (tr && !tr.seen) _celebrateWeeklyTrophy(tr);
}

/** Trophées reçus dans la réponse d'une sauvegarde (attribution à l'instant). */
function _onWeeklyTrophies(list) {
  GameState.weeklyTrophies = GameState.weeklyTrophies && typeof GameState.weeklyTrophies === 'object' ? GameState.weeklyTrophies : {};
  for (const tr of list) if (tr && typeof tr.seriesId === 'string') GameState.weeklyTrophies[tr.seriesId] = tr;
  _loadSouvenirBonuses();   // le bonus du trophée s'applique aussitôt (même moteur que les souvenirs #81)
  _loadWeeklyTrophies();    // fragments versés, puis fenêtre « Collection terminée ! »
}

async function _collectTrophyFragments() {
  if (_trophyCollecting || !_account || !_cloudReady) return;
  _trophyCollecting = true;
  try {
    Save.save();
    await _syncToCloud();
    const { ok, status, data } = await _apiFetch('POST', '/api/me/weekly-trophies/collect', { controllerId: _tabId });
    if (!ok) {
      if (status === 409 && data?.notController) _lockPlay(data.adminReset ? 'reset' : 'device');
      return;
    }
    if (!data.delivered) return;
    GameState.relicFragments = data.newRelicFragments;
    if (data.revision) _setCloudMeta(data.revision);
    for (const tr of Object.values(GameState.weeklyTrophies || {})) if (tr && tr.fragments > 0) tr.fragmentsDelivered = true;
    renderStats();
    _relicBadge();
    Save.save();
  } catch (_) { /* nouvel essai au prochain chargement */ }
  finally { _trophyCollecting = false; }
}

// ── Décembre festif (#103) : neige et blocs festifs à fragment garanti ───────
// Le serveur décide de l'apparition (sauvegarde) et paie le fragment (claim) ; ce code ne fait qu'afficher.
let _festiveClaiming = null;

/** Fin de la période : le bloc festif affiché redevient un bloc ordinaire. */
function _dropFestiveBlock() { if (Blocks.current && Blocks.current.festiveId) { delete Blocks.current.festiveId; renderBlock(); } }

async function _loadFestiveConfig() {
  try {
    const sentAt = Date.now(), { ok, data } = await _apiFetch('GET', '/api/festive/config');
    if (!ok) return;
    const wasOn = DigFestive.festiveOn();
    DigFestive.applyConfig(data, sentAt);
    if (wasOn && !DigFestive.festiveOn()) _dropFestiveBlock();
  } catch (_) { /* hors ligne : rien ne change */ }
}

async function _loadFestive() {
  if (!_account) return;
  let res; const sentAt = Date.now();
  try { res = await _apiFetch('GET', '/api/me/festive'); } catch (_) { return; }
  if (!res || !res.ok || !res.data) return;
  DigFestive.applyPlayer(res.data, sentAt);
  // Reprise (F5, autre appareil) : le bloc courant est-il le bloc festif en attente ?
  if (Blocks.current && !Blocks.current.festiveId && DigFestive.link(Blocks.current)) renderBlock();
}

/** Prochain bloc festif à faire apparaître (décidé par le serveur), ou null. */
function _festiveNext() {
  const p = DigFestive.pending;
  if (!_account || !p || !DigFestive.festiveOn() || p.id === _festiveClaiming) return null;
  const type = Blocks.byId(p.typeId);
  return type && type.festive ? { id: p.id, type } : null;
}

/** Bloc festif cassé à la main : sauvegarde validée, puis fragment versé par le serveur (une seule fois). */
async function _claimFestive(id, attempt = 0) {
  if (!_account || !_cloudReady) return;
  if (attempt === 0 && _festiveClaiming === id) return;
  _festiveClaiming = id;
  let retry = false;
  try {
    Save.save();
    await _syncToCloud();
    const { ok, status, data } = await _apiFetch('POST', '/api/me/festive/claim', { id, controllerId: _tabId });
    if (ok && data.delivered) {
      GameState.relicFragments = data.newRelicFragments;
      if (data.revision) _setCloudMeta(data.revision);
      if (DigFestive.pending && DigFestive.pending.id === id) DigFestive.pending = null;
      if (DigFestive.counts) DigFestive.counts.found += 1;
      const type = Blocks.byId(data.typeId);
      showAchievement('🎁', t('festive.claimed_toast', { n: data.delivered, name: type ? Blocks.displayName(type) : '' }), 'success', { cat: 'mine', ev: 'festive', key: `festive:${id}` });
      renderStats();
      _relicBadge();
      Save.save();
      return;
    }
    if (status === 409 && data?.notController) { _lockPlay(data.adminReset ? 'reset' : 'device'); return; }
    const code = data?.code;
    if (code === 'not_validated' && attempt < 3) { retry = true; setTimeout(() => _claimFestive(id, attempt + 1), 5000); return; }
    if (['already_claimed', 'expired', 'not_found', 'invalid'].includes(code)) {
      if (DigFestive.pending && DigFestive.pending.id === id) DigFestive.pending = null;
      return;
    }
    // Vérification anti-bot, arrêt d'urgence, bloc pas encore validé : le bloc festif reviendra plus tard
    showAchievement('🎄', t('festive.claim_later'), 'warning', { cat: 'mine', ev: 'festive_block' });
  } catch (_) { /* hors ligne : le bloc festif en attente reviendra */ }
  finally { if (!retry && _festiveClaiming === id) _festiveClaiming = null; }
}

/**
 * Duels PvP (#126) : fragments gagnés versés par le serveur dans la sauvegarde (une seule fois), même parcours
 * que les blocs festifs : sauvegarde envoyée, puis POST /api/pvp/collect. Renvoie le nombre versé.
 */
async function _collectPvpFragments() {
  if (!_account || !_cloudReady) return 0;
  try {
    Save.save();
    await _syncToCloud();
    const { ok, status, data } = await _apiFetch('POST', '/api/pvp/collect', { controllerId: _tabId });
    if (ok && data.delivered > 0) {
      GameState.relicFragments = data.newRelicFragments;
      if (data.revision) _setCloudMeta(data.revision);
      renderStats();
      _relicBadge();
      Save.save();
      return data.delivered;
    }
    if (status === 409 && data?.notController) _lockPlay(data.adminReset ? 'reset' : 'device');
  } catch (_) { /* hors ligne : versé au prochain essai */ }
  return 0;
}
// Points « nouveau » (#164) : fonctionnalités publiques jamais consultées, état serveur par compte
if (typeof DigDiscover !== 'undefined') DigDiscover.init({ api: _apiFetch, blocks: () => GameState.stats.blocksDestroyed });
if (typeof DigPvp !== 'undefined') {
  if (typeof DigPlays !== 'undefined') DigPlays.init({ pay: (path, body) => _villagePay(path, body), gems: () => GameState.gems || 0 });   // Droit d'entrée des Épreuves (#260)
  if (typeof DigChallenges !== 'undefined') DigChallenges.init({ api: _apiFetch });   // Épreuves (#159)
  if (typeof DigRooms !== 'undefined') DigRooms.init({ api: _apiFetch, quiet: _rageBusy, log: (icon, text, key) => _logMineEvent(icon, text, 'success', 'door', key) });   // Salles enfouies (#249)
  DigPvp.init({ api: _apiFetch, quiet: _rageBusy, collect: _collectPvpFragments, toast: (icon, text, type) => showAchievement(icon, text, type) });
}
// Compagnies, pilote duos de mineurs (#82) : invisible si le serveur ne l'ouvre pas (404)
if (typeof DigCompanies !== 'undefined') DigCompanies.init({ api: _apiFetch, toast: (icon, text, type) => showAchievement(icon, text, type),
  // #155 : invitation ou lien en attente → pastille sur le trophée de l'en-tête (Saison) (le bouton 👥 n'est plus sur l'écran de minage)
  onAlert: on => { if (on) setNavBadge('season'); else clearNavBadge('season'); } });

/**
 * Mon village (#136) : achats (terrain, parcelle, bâtiment). Même parcours que la revente (#134) : la sauvegarde
 * locale part d'abord (le serveur débite SA sauvegarde), puis une seule action avec la main de jeu (#35). Débit
 * appliqué localement (les gains faits pendant la requête sont conservés) ; renvoi d'une action déjà faite : les
 * soldes du serveur font foi.
 */
async function _villagePay(path, body) {
  if (!_account) return { ok: false, status: 401, data: null };
  Save.save();
  await _syncToCloud();
  const r = await _apiFetch('POST', path, { ...body, controllerId: _tabId });
  if (!r.ok) {
    if (r.status === 409 && r.data?.notController) { _lockPlay(r.data.adminReset ? 'reset' : 'device'); return { ...r, handled: true }; }
    return r;
  }
  const d = r.data || {};
  const w = d.wallet;
  if (!d.sandbox && w) {
    if (d.duplicate) {
      if (Number.isSafeInteger(w.coinsCents)) GameState.coinsCents = w.coinsCents;
      if (Number.isSafeInteger(w.gems)) GameState.gems = w.gems;
      if (Number.isSafeInteger(w.fragments)) GameState.relicFragments = w.fragments;
    } else if (d.cost) {
      GameState.coinsCents = Math.max(0, GameState.coinsCents - Math.round((d.cost.coins || 0) * 100));
      GameState.gems = Math.max(0, (GameState.gems || 0) - (d.cost.gems || 0));
      GameState.relicFragments = Math.max(0, (GameState.relicFragments || 0) - (d.cost.fragments || 0));
    }
    if (w.revision) _setCloudMeta(w.revision);
    renderStats();
    Save.save();
  }
  return r;
}
if (typeof DigVillage !== 'undefined') {
  DigVillage.init({
    api: _apiFetch, pay: _villagePay,
    wallet: () => ({ coins: GameState.coins, gems: GameState.gems, fragments: GameState.relicFragments }),
    toast: (icon, text, type, ev) => showAchievement(icon, text, type, ev ? { ev } : undefined),
    back: () => _viewBack('village'),
    mine: () => switchView('dig'),   // #193 : bulle pioche de la carte
    access: () => _invAccess,        // #193 : bulles Mes Diglings et Inventaire (décision serveur)
  });
}

/** Fenêtre unique « Collection terminée ! » : vrai trophée, bonus réel, fragment(s). */
function _celebrateWeeklyTrophy(tr) {
  if (!tr || _trophyCelebrated.has(tr.seriesId)) return;
  _trophyCelebrated.add(tr.seriesId);
  const lang = I18n.getCurrent();
  const name = _badgeText(tr.names) || t('collection.reward_title');
  const series = (Collection.SERIES || []).find(s => s.id === tr.seriesId);
  showAchievement('🏆', t('collection.trophy_toast', { name }), 'success', { cat: 'mine', ev: 'trophy' });   // historique des notifications (#26)
  const show = () => {
    const modal = document.getElementById('find-modal');
    if (modal && !modal.hidden) { setTimeout(show, 1500); return; }   // une autre fiche est ouverte : après
    if (_rageBusy()) { _queueWindow(show); return; }   // #120 : après la Rage, à son tour dans la file (acquittée seulement une fois montrée)
    _openItemSheet({
      found: true,
      icon: tr.icon || '🏆',
      title: `${t('collection.trophy_done_title')} ${name}`,
      context: series ? `${series.icon || '📦'} ${Collection.seriesName(series)}` : '',
      foundText: Number.isFinite(Date.parse(tr.at))
        ? t('collection.found_on', { date: new Date(tr.at).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }) }) : '',
      story: _badgeText(tr.descs) || '',
      extra: _weeklyTrophyLines(tr, lang),
    }, document.activeElement);
    _apiFetch('POST', `/api/me/weekly-trophies/${encodeURIComponent(tr.seriesId)}/seen`).catch(() => {});
    tr.seen = true;
  };
  show();
}

/** Fiche détaillée d'un objet (#39) : grande image, nom, rareté, série/saison, date, quantité, histoire. */
function showFindSheet(find, series, opts = {}) {
  const isFound = GameState.collection.includes(find.id);
  const meta = (GameState.collectionMeta || {})[find.id] || null;
  const season = series && series.seasonId != null ? Collection.SEASONS[series.seasonId] : null;
  const lang = I18n.getCurrent();
  let found = '';
  if (isFound && meta && Number.isFinite(meta.at)) {
    found = t('collection.found_on', { date: new Date(meta.at).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }) });
  } else if (isFound) {
    found = t('collection.found_before');
  }
  // Collection de la semaine (#39, 04/12) : jour de référence visible (sans rien révéler de l'objet) ;
  // « Pourquoi cet objet ? » sourcé seulement une fois l'objet trouvé (même bloc que les souvenirs #56/#86)
  const extra = [];
  if (find.refDate) {
    extra.push({ text: t('collection.ref_day', { date: _refDayLong(find.refDate) }) });
    if (!Collection.isArchived(series)) extra.push({ text: t('collection.ref_any_day'), note: true });
  }
  if (_cardsOn()) {   // #137 : carte à collectionner (mêmes données, jour de référence et « Pourquoi ? » sous la carte)
    _openItemSheet({ found: isFound, title: isFound ? Collection.displayName(find) : t('collection.unknown_title'),
      card: _findCard(find, series, opts, { isFound, found }), extra,
      lore: find.context ? { explains: find.context, historicDate: null, sourceUrl: find.sourceUrl, sourceTitle: find.sourceTitle } : null,
    }, document.activeElement);
    return;
  }
  _openItemSheet({
    found: isFound,
    image: find.image,
    icon: find.icon,
    title: isFound ? Collection.displayName(find) : t('collection.unknown_title'),
    // Rareté publique pour la collection de la semaine (05/12), même avant découverte ; rien d'autre
    rarity: isFound ? (find.rarity || 'commun') : (opts.publicRarity ? RarityUi.normalize(find.rarity) : null),
    context: series ? `${series.icon || '📦'} ${Collection.seriesName(series)}${season ? ' · ' + season.name : ''}` : '',
    // Objets de collection : un seul exemplaire par joueur (05/12) — les ×1/×2/×3 sont réservés aux souvenirs du mois
    foundText: isFound ? found : '',
    story: isFound ? Collection.story(find)
      : t(Collection.isArchived(series) ? 'collection.unknown_archived' : 'collection.unknown_story'),
    extra,
    lore: find.context ? { explains: find.context, historicDate: null, sourceUrl: find.sourceUrl, sourceTitle: find.sourceTitle } : null,
  }, document.activeElement);
}

/** « lun. 7 » / « lundi 7 décembre » : jour de référence (date civile, sans fuseau). */
function _refDate(iso) { return new Date(`${iso}T12:00:00Z`); }
function _refDayShort(iso) {
  return _refDate(iso).toLocaleDateString(I18n.intl(), { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
}
function _refDayLong(iso) {
  return _refDate(iso).toLocaleDateString(I18n.intl(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** Fenêtre de fiche commune (collection et événements) : focus piégé sur Fermer, Échap, retour du focus. */
function _openItemSheet(o, opener) {
  const modal = document.getElementById('find-modal');
  if (!modal) return;
  const $ = id => document.getElementById(id);
  // #137 : fiche au format carte (objets de collection et souvenirs) ; autres fiches (badges, reliques…) inchangées
  const inner = $('find-modal-inner');
  const cardBox = $('find-modal-card');
  const asCard = !!(o.card && cardBox && typeof DigCard !== 'undefined');
  inner?.classList.toggle('fm-as-card', asCard);
  if (cardBox) {
    cardBox.textContent = '';
    if (asCard) DigCard.mount(cardBox, { ...o.card, titleId: 'find-modal-card-title', lang: I18n.getCurrent() });   // HTML entièrement échappé par le composant
    cardBox.hidden = !asCard;
  }
  modal.setAttribute('aria-labelledby', asCard ? 'find-modal-card-title' : 'find-modal-title');
  const art = $('find-modal-art');
  art.textContent = '';
  if (o.found && o.image) {
    const img = document.createElement('img');
    img.src = o.image; img.alt = o.title;
    img.onerror = () => { art.textContent = o.icon || '🎁'; };   // image absente : repli emoji
    art.appendChild(img);
  } else {
    art.textContent = o.found ? (o.icon || '🎁') : '❔';
  }
  $('find-modal-title').textContent = o.title;
  const rarity = $('find-modal-rarity');
  rarity.innerHTML = '';
  if (o.rarity) {
    const badge = document.createElement('span');
    badge.className = `rarity-badge rarity-${o.rarity}`;
    badge.textContent = t('rarity.' + o.rarity.replace('-', '_'));
    rarity.appendChild(badge);
  }
  if (o.chip) {   // statut d'un badge (Acquis / À débloquer) à la place de la rareté
    const chip = document.createElement('span');
    chip.className = `rarity-badge ${o.chip.cls}`;
    chip.textContent = o.chip.text;
    rarity.appendChild(chip);
  }
  $('find-modal-series').textContent = o.context || '';
  $('find-modal-found').textContent = o.foundText || '';
  $('find-modal-story').textContent = o.story || '';
  // Lignes complémentaires (fiche badge) : texte seul, jamais de HTML venant des données
  const extra = $('find-modal-extra');
  extra.textContent = '';
  // Barre d'actions (#137, 19/12) : en mode carte, fixée en bas de la fiche (zone sûre) avec Fermer
  const bar = $('find-modal-actions');
  bar?.querySelectorAll('.fm-action').forEach(b => b.remove());
  bar?.classList.toggle('fm-actions-fixed', asCard);
  const top = $('find-modal-top');
  if (top) top.hidden = !asCard;
  for (const line of o.extra || []) {
    if (line.action) {   // bouton d'action de la fiche (épingler un badge, échanger un double)
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'profile-link fm-action';
      btn.textContent = line.action.text; btn.disabled = !!line.action.disabled;
      btn.addEventListener('click', line.action.onClick);
      if (line.action.bar && asCard && bar) { btn.classList.add('fm-action-main'); bar.insertBefore(btn, bar.firstChild); }
      else extra.appendChild(btn);
      continue;
    }
    if (line.details) {   // section repliée par défaut (histoire, provenance) — texte seul
      const det = document.createElement('details');
      det.className = 'fm-acc';
      const sum = document.createElement('summary');
      sum.textContent = line.details.summary;
      const p = document.createElement('p');
      p.textContent = line.details.text;
      det.append(sum, p);
      extra.appendChild(det);
      continue;
    }
    const div = document.createElement('div');
    div.className = line.note ? 'fm-note' : 'fm-line';
    if (line.label) { const b = document.createElement('b'); b.textContent = `${line.label}${_labelSep()}`; div.appendChild(b); }
    div.appendChild(document.createTextNode(line.text));
    extra.appendChild(div);
    if (line.bar) {
      const bar = document.createElement('div');
      bar.className = 'badge-bar';
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', String(line.bar.target));
      bar.setAttribute('aria-valuenow', String(line.bar.value));
      const fill = document.createElement('span');
      fill.style.width = `${Math.round((line.bar.value / line.bar.target) * 100)}%`;
      bar.appendChild(fill);
      extra.appendChild(bar);
    }
  }
  _renderLore($('find-modal-lore'), o.found ? o.lore : null, { collapsible: asCard });
  modal.hidden = false;
  if (inner) inner.scrollTop = 0;
  const close = $('btn-find-modal-close');
  const closeX = $('btn-find-modal-x');
  const hide = () => {
    modal.hidden = true;
    if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus();
  };
  close.onclick = hide;
  if (closeX) closeX.onclick = hide;
  modal.onclick = e => { if (e.target === modal) hide(); };
  modal.onkeydown = e => {
    if (e.key === 'Escape') hide();
    else if (e.key === 'Tab') {
      // Focus gardé dans la fiche : Fermer, actions (échanger, épingler) et lien de source sont atteignables (#137)
      const f = [...(inner || modal).querySelectorAll('button:not([disabled]), a[href], summary')].filter(x => x.getClientRects().length);
      const i = f.indexOf(document.activeElement);
      if (f.length < 2 || i < 0) { e.preventDefault(); close.focus(); }
      else if (e.shiftKey && i === 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  };
  (asCard && closeX ? closeX : close).focus();
}

// ── Rendu quotidien ───────────────────────────────────────────────────────────

/** Récompenses de connexion (daily.js) : emoji → pictogramme d'interface (#67). */
const DAILY_ICON_IDS = { '💰': 'pieces', '💎': 'gemmes', '⚡': 'boost', '🎁': 'cadeau' };

let _dailyTab = 'day';   // #217, #267 : Jour | Semaine | Épreuves, gardé pendant la visite

const DAILY_TAB_ICONS = { day: () => UiIcons.html('missions_jour', '🎯'), week: () => UiIcons.html('quotidien', '📅'), challenges: () => '<img src="/assets/challenges/v1/eclat.webp" alt="">' };
const _dailyTabName = id => (id === 'challenges' ? DigDailyHub.tr('tab') : DigWeekly.tx(id));

/** Onglets visibles : « Semaine » et « Épreuves » (#267) disparaissent seulement si le serveur les ferme à ce compte. */
function _dailyTabs() {
  return ['day', 'week', 'challenges'].filter(id => (id !== 'week' || (typeof DigWeekly !== 'undefined' && DigWeekly.visible())) && (id !== 'challenges' || DigDailyHub.visible()));
}

function renderDaily() {
  const container = document.getElementById('view-daily');
  if (!container) return;

  const available = Daily.isAvailable();
  const nextDay   = Daily.getNextDay();
  const cells     = Daily.cells();
  const historyWasOpen = !!container.querySelector('details.daily-history[open]');

  // Connexion (#116, #217) : une carte ; 7 cases ouvrant la fiche du jour (montant exact, statut, date)
  let html = `<div class="view-title-bar">${UiIcons.lead('quotidien', t('ui.view_daily'))}${DigHelp.tipHtml('daily')}</div>
    <section class="daily-login" aria-label="${escapeHtml(t('ui.daily_title'))}"><div class="streak-row">`;
  for (const c of cells) {
    const state = c.state === 'received' ? (c.date === Daily.getToday() ? 'claimed-today' : 'done') : c.state;
    const r = c.reward;
    html += `
      <button type="button" class="streak-day ${state}" data-day="${c.day}" aria-haspopup="dialog"
        title="${escapeHtml(t('ui.daily_tap_hint'))}" aria-label="${escapeHtml(_dailyCellAria(c))}">
        <span class="streak-circle" aria-hidden="true">${c.state === 'received' ? '✓' : c.day}</span>
        <span class="streak-icon" aria-hidden="true">${UiIcons.html(DAILY_ICON_IDS[r.icon] ?? '', r.icon)}</span>
      </button>`;
  }
  html += '</div><div class="daily-login-foot">';

  if (available) {
    const r = Daily.REWARDS[nextDay - 1];
    html += `<button class="claim-btn" id="btn-claim" aria-label="${escapeHtml(`${t('ui.daily_btn_claim')} — ${_dailyPlainParts(r).join(', ')}`)}">
        <span>${t('ui.btn_mission_claim')}</span><span class="claim-btn-gain">${_dailyRewardParts(r).join(' + ')}</span></button>`;
  } else {
    // Réclamé : une seule ligne « Aujourd'hui : +X · +Y » (montant du reçu, sinon montant prévu du barème)
    const today = cells.find(c => c.state === 'received' && c.date === Daily.getToday());
    const rec = today?.receipt;
    const txt = rec
      ? t('ui.daily_today_line', { parts: _dailyPlainParts(rec, '+').join(' · ') })
      : t('ui.daily_today_nominal', { n: today?.day ?? GameState.daily.streakDay, parts: _dailyPlainParts(today?.reward ?? Daily.REWARDS[0], '').join(' · ') });
    html += `
      <button type="button" class="daily-today-line" id="btn-daily-today" aria-haspopup="dialog" title="${escapeHtml(t('ui.daily_next_msg'))}">
        <span class="claimed-check" aria-hidden="true">✓</span><span>${escapeHtml(txt)}</span>
      </button>`;
  }

  // Historique replié (#116) : journal du serveur pour un compte, reçus de ce navigateur pour un invité
  html += `
      <details class="daily-history"${historyWasOpen ? ' open' : ''}>
        <summary aria-label="${escapeHtml(t('ui.daily_history_title'))}">${escapeHtml(DigWeekly.tx('hist'))}</summary>
        <div class="daily-history-body" id="daily-history-body"></div>
      </details>
    </div></section>`;

  // Onglets Jour | Semaine (#217) | Épreuves (#267) : grille, jamais de défilement horizontal
  const tabs = _dailyTabs();
  if (!tabs.includes(_dailyTab)) _dailyTab = 'day';
  html += `<div class="daily-tabs" role="tablist" aria-label="${escapeHtml(t('ui.view_daily'))}">${tabs.map(id => `
      <button type="button" class="daily-tab" role="tab" id="daily-tab-${id}" data-tab="${id}" aria-controls="daily-panel-${id}"${id === 'week' ? ' data-disc-node="daily:week"' : id === 'challenges' ? ' data-disc-node="daily:challenges"' : ''}>
        <span class="daily-tab-ico" aria-hidden="true">${DAILY_TAB_ICONS[id]()}</span><span class="daily-tab-name">${escapeHtml(_dailyTabName(id))}</span><span class="daily-tab-n" id="daily-tab-n-${id}"></span></button>`).join('')}</div>
    <div class="daily-panel" id="daily-panel-day" role="tabpanel" aria-labelledby="daily-tab-day"><div id="daily-climate" hidden></div><section class="dh-village" id="daily-village" hidden></section><div id="daily-missions-list"></div></div>
    <div class="daily-panel" id="daily-panel-week" role="tabpanel" aria-labelledby="daily-tab-week"><div id="weekly-missions-list"></div></div>
    <div class="daily-panel" id="daily-panel-challenges" role="tabpanel" aria-labelledby="daily-tab-challenges"><div id="daily-challenges-list"></div></div>`;

  container.innerHTML = html;

  container.querySelectorAll('.streak-row .streak-day').forEach(btn => {
    btn.addEventListener('click', () => _openDailyDaySheet(Number(btn.dataset.day), btn));
  });
  document.getElementById('btn-daily-today')?.addEventListener('click', e => {
    _openDailyDaySheet(GameState.daily.streakDay, e.currentTarget);
  });
  const hist = container.querySelector('details.daily-history');
  hist.addEventListener('toggle', () => { if (hist.open) _renderDailyHistory(); });
  if (hist.open) _renderDailyHistory();

  if (available) {
    document.getElementById('btn-claim').addEventListener('click', () => {
      const result = Daily.claim();
      if (!result) return;
      const { reward, day } = result;
      const parts = [];
      if (reward.coins > 0) parts.push(`💰 ${reward.coins}`);
      if (reward.gems  > 0) parts.push(`💎 ${reward.gems}`);
      if (reward.boost) parts.push(`⚡ ×${reward.boost.mult}`);
      showAchievement('📅', t('notif.daily_reward', { day, parts: parts.join(' + ') }));
      if (reward.boost) renderBoostBanner();
      _dailyServerHistory = null;   // le journal du serveur sera relu après la prochaine sauvegarde
      renderDaily();      // reconstruit tout + missions
      renderStats();
      updateDailyBadge();
      Save.save();
    });
  }

  const list = container.querySelector('.daily-tabs');
  list.addEventListener('click', e => { const b = e.target.closest('.daily-tab'); if (b) _setDailyTab(b.dataset.tab); });
  list.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = tabs[(tabs.indexOf(_dailyTab) + step + tabs.length) % tabs.length];
    _setDailyTab(next);
    document.getElementById(`daily-tab-${next}`)?.focus();
  });

  renderDailyMissions();   // injecte les cards dans #daily-missions-list
  renderWeeklyMissions();
  _renderDailyHub();
  _setDailyTab(_dailyTab);
}

/** #267 : onglet Épreuves et rappel du village (DigDailyHub, serveur seul). */
function _renderDailyHub() {
  DigDailyHub.render(document.getElementById('daily-challenges-list'));
  DigDailyHub.renderVillage(document.getElementById('daily-village'));
  DigDailyHub.renderClimate(document.getElementById('daily-climate'));   // #279
}
/** Vue relue : onglet, cartes, rappel, et pastille « Butin prêt » retirée si le rappel la remplace. */
function _dailyHubChanged() {
  if (!isViewActive('daily')) return;
  if (!!document.getElementById('daily-tab-challenges') !== _dailyTabs().includes('challenges')) { renderDaily(); return; }
  _renderDailyHub(); _renderDailyTabCounts();
  if (typeof DigTrips !== 'undefined') DigTrips.chip();
  if (typeof DigDiscover !== 'undefined') DigDiscover.render();
}

/** Affiche un onglet du Quotidien. */
function _setDailyTab(id) {
  _dailyTab = _dailyTabs().includes(id) ? id : 'day';
  for (const b of document.querySelectorAll('.daily-tab')) {
    const on = b.dataset.tab === _dailyTab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  }
  for (const p of document.querySelectorAll('.daily-panel')) p.hidden = p.id !== `daily-panel-${_dailyTab}`;
  _renderDailyTabCounts();
  DigDailyHub.load();
  if (typeof DigTrips !== 'undefined') DigTrips.chip();
  DigWeekly.load(false, true);   // compteur de l'onglet compris ; au plus toutes les 30 s
  if (typeof DigDiscover !== 'undefined') {
    if (_dailyTab === 'week' && isViewActive('daily') && _account) DigDiscover.visit('daily:week');   // #164 : destination consultée
    if (_dailyTab === 'challenges' && isViewActive('daily') && _account) DigDiscover.visit('daily:challenges');   // #267
    DigDiscover.render();
  }
}

/** Compteurs x/N des onglets et repère « à réclamer ». */
function _renderDailyTabCounts() {
  const day = DailyMissions.counts();
  const n = { day: `${day.claimed}/${day.total}`, week: DigWeekly.count(), challenges: DigDailyHub.count() };
  const ready = { day: DailyMissions.hasUnclaimedCompleted(), week: DigWeekly.claimable() };
  for (const [id, txt] of Object.entries(n)) {
    const el = document.getElementById(`daily-tab-n-${id}`);
    if (!el) continue;
    el.textContent = txt;
    if (id === 'challenges') { const l = txt && DigDailyHub.countLabel(); if (l) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', l); } else { el.removeAttribute('role'); el.removeAttribute('aria-label'); } }
    el.parentElement.classList.toggle('has-claim', !!ready[id]);
  }
}

/** Missions de la semaine (#217) : module DigWeekly, serveur seul. */
function renderWeeklyMissions() {
  const host = document.getElementById('weekly-missions-list');
  if (host) DigWeekly.render(host);
}

/** Vue de la semaine reçue : écran, onglets et pastille du menu. */
function _weeklyChanged() {
  updateDailyBadge();
  if (!isViewActive('daily')) return;
  const shown = !!document.getElementById('daily-tab-week');
  if (shown !== DigWeekly.visible()) { renderDaily(); return; }
  renderWeeklyMissions();
  _renderDailyTabCounts();
}

/** Crédit d'une mission de la semaine : montants payés par le serveur, gains locaux faits entre-temps conservés. */
function _creditWeekly(data) {
  if (data.replayed) {
    _applyServerCoins(data);
    GameState.gems = data.newGems;
    GameState.relicFragments = data.newRelicFragments;
  } else {
    for (const r of [...data.reward, ...data.bonus]) {
      if (r.kind === 'coins') GameState.addCoins(r.qty);
      else if (r.kind === 'gems') GameState.gems += r.qty;
      else if (r.kind === 'fragments') GameState.relicFragments += r.qty;
    }
  }
  if (data.revision) _setCloudMeta(data.revision);
  renderStats();
  Save.save();
}

/** Montants d'une récompense de connexion, avec pictogrammes (HTML sûr : nombres et textes traduits). */
function _dailyRewardParts(r) {
  const parts = [];
  if (r.coins > 0) parts.push(UiIcons.lead('pieces', t('ui.daily_reward_coins', { amount: _dailyNum(r.coins), s: r.coins > 1 ? 's' : '' })));
  if (r.gems  > 0) parts.push(UiIcons.lead('gemmes', t('ui.daily_reward_gems',  { amount: r.gems,  s: r.gems  > 1 ? 's' : '' })));
  if (r.boost) parts.push(UiIcons.lead('boost', t('ui.daily_reward_boost', { mult: r.boost.mult, minutes: r.boost.minutes })));
  return parts;
}

/** Montants en texte seul (« 150 pièces », « 1 gemme », « boost ×2 · 5 min »), préfixe « + » facultatif. */
function _dailyPlainParts(r, plus = '') {
  const parts = [];
  if (r.coins > 0) parts.push(plus + t('ui.daily_amount_coins', { amount: _dailyNum(r.coins), n: r.coins }));
  if (r.gems  > 0) parts.push(plus + t('ui.daily_amount_gems',  { amount: r.gems, n: r.gems }));
  if (r.boost) parts.push(t('ui.daily_amount_boost', { mult: r.boost.mult, minutes: r.boost.minutes }));
  if (!parts.length) parts.push(t('ui.daily_amount_none'));
  return parts;
}

/** Pièces : jusqu'à 2 décimales (#113), séparateurs de la langue. */
function _dailyNum(v) {
  return Number(v).toLocaleString(I18n.intl(), { maximumFractionDigits: 2 });
}

/** Date civile longue (« samedi 5 décembre »). */
function _dailyDate(iso) { return iso ? _refDayLong(iso) : ''; }

function _dailyStatusText(c) {
  if (c.state === 'received') {
    return c.receipt ? t('ui.daily_status_received', { date: _dailyDate(c.date) })
      : t('ui.daily_status_claimed_nominal', { date: _dailyDate(c.date) });
  }
  if (c.state === 'available') return t('ui.daily_status_available');
  return c.date ? t('ui.daily_status_upcoming_on', { date: _dailyDate(c.date) }) : t('ui.daily_status_upcoming');
}

function _dailyCellAria(c) {
  const amounts = _dailyPlainParts(c.receipt ?? c.reward).join(', ');
  return `${t('ui.daily_streak_day', { n: c.day })} — ${amounts} — ${_dailyStatusText(c)}`;
}

/** Fiche d'un jour de la série : montant exact, statut, date ; jamais de bouton de réclamation (#116). */
function _openDailyDaySheet(day, opener) {
  const c = Daily.cells().find(x => x.day === day);
  if (!c) return;
  const r = c.reward;
  const got = c.receipt;
  const extra = [];
  if (got) {
    extra.push({ label: t('ui.daily_sheet_received'), text: _dailyPlainParts(got, '+').join(' · ') });
  } else {
    extra.push({ label: t(c.state === 'received' ? 'ui.daily_sheet_nominal' : 'ui.daily_sheet_reward'), text: _dailyPlainParts(r).join(' · ') });
  }
  if ((got ?? r).boost) {
    const b = (got ?? r).boost;
    extra.push({ text: t('ui.daily_sheet_boost_detail', { mult: b.mult, minutes: b.minutes }), note: true });
  }
  if (c.state === 'received' && !got) extra.push({ text: t('ui.daily_sheet_nominal_note'), note: true });
  if (c.state === 'upcoming') extra.push({ text: t('ui.daily_sheet_upcoming_note'), note: true });
  const chip = c.state === 'received'
    ? { text: t(got ? 'ui.daily_chip_received' : 'ui.daily_chip_claimed'), cls: 'badge-status-earned' }
    : c.state === 'available' ? { text: t('ui.daily_chip_available'), cls: 'badge-status-earned' }
      : { text: t('ui.daily_chip_upcoming'), cls: 'badge-status-locked' };
  _openItemSheet({
    found: true,
    icon: r.icon,
    title: t('ui.daily_streak_day', { n: c.day }),
    chip,
    context: t('ui.daily_title'),
    foundText: _dailyStatusText(c),
    story: '',
    extra,
  }, opener);
}

let _dailyServerHistory = null;   // { entries, total } lu sur /api/me/daily/history (compte connecté)

/** Contenu de la fenêtre « Historique » (lecture seule : aucune réclamation possible ici). */
async function _renderDailyHistory() {
  const body = document.getElementById('daily-history-body');
  if (!body) return;
  let entries = null;
  let attested = false;
  if (_account) {
    if (!_dailyServerHistory) {
      body.textContent = t('ui.daily_history_loading');
      try {
        const r = await _apiFetch('GET', '/api/me/daily/history');
        if (r.ok && Array.isArray(r.data?.entries)) _dailyServerHistory = r.data;
      } catch (_) { /* hors ligne : reçus de ce navigateur */ }
    }
    if (_dailyServerHistory) { entries = _dailyServerHistory.entries; attested = true; }
  }
  const local = Array.isArray(GameState.daily.history) ? GameState.daily.history : [];
  if (!entries) entries = local;
  else {
    // Réclamation de ce navigateur pas encore reçue par le serveur (sauvegarde en cours) : ajoutée, une fois par date
    const known = new Set(entries.map(e => e.date));
    entries = [...entries, ...local.filter(e => !known.has(e.date))].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }
  const cur = document.getElementById('daily-history-body');
  if (!cur) return;
  cur.textContent = '';
  if (!entries.length) {
    const p = document.createElement('p');
    p.className = 'daily-history-empty';
    p.textContent = t('ui.daily_history_empty');
    cur.appendChild(p);
  } else {
    const ul = document.createElement('ul');
    ul.className = 'daily-history-list';
    for (const e of entries) {
      const li = document.createElement('li');
      const d = document.createElement('span');
      d.className = 'dh-date';
      d.textContent = _refDayShortMonth(e.date);
      const day = document.createElement('span');
      day.className = 'dh-day';
      day.textContent = t('ui.daily_history_day', { n: e.day });
      const amt = document.createElement('span');
      amt.className = 'dh-amount';
      amt.textContent = _dailyPlainParts(e, '+').join(' · ');
      li.append(d, day, amt);
      ul.appendChild(li);
    }
    cur.appendChild(ul);
  }
  const note = document.createElement('p');
  note.className = 'daily-history-note';
  note.textContent = t(attested ? 'ui.daily_history_note_account' : 'ui.daily_history_note_local');
  cur.appendChild(note);
}

/** « sam. 5 déc. » : date courte avec mois (historique). */
function _refDayShortMonth(iso) {
  return _refDate(iso).toLocaleDateString(I18n.intl(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

// ── Rendu reliques ────────────────────────────────────────────────────────────

function renderRelics() {
  const grid = document.getElementById('relics-grid');
  const info = document.getElementById('relics-info');
  if (!grid) return;
  if (_upgTab !== 'relics') { grid.innerHTML = ''; return; }   // #114/#187 : vue Reliques masquée

  const unlockedCount = Object.values(GameState.relics).filter(l => l >= 1).length;
  const totalCount    = Relics.DEFS.filter(d => Relics.isVisible(d)).length;
  if (info) {
    info.textContent = t('ui.relic_header', {
      count: unlockedCount,
      total: totalCount,
      s1:    unlockedCount !== 1 ? 's' : '',
      frags: GameState.relicFragments,
      s2:    GameState.relicFragments !== 1 ? 's' : '',
    });
  }

  grid.innerHTML = '';

  for (const def of Relics.DEFS) {
    if (!Relics.isVisible(def)) continue;   // relique archivée jamais débloquée (#64)
    const level      = Relics.getLevel(def.id);
    const unlocked   = level >= 1;
    const maxed      = level >= def.maxLevel;
    const canUnlock  = Relics.canUnlock(def.id);
    const canUpgrade = Relics.canUpgrade(def.id);
    const nextCost   = Relics.getUpgradeCost(def.id);
    const isAffordable = !unlocked ? canUnlock : canUpgrade;

    const shortfall = !unlocked
      ? Math.max(0, (nextCost ?? 0) - GameState.relicFragments)
      : !maxed
        ? Math.max(0, (nextCost ?? 0) - GameState.relicFragments)
        : 0;

    const card = document.createElement('div');
    card.className = `relic-card${unlocked ? ' relic-unlocked' : isAffordable ? ' relic-affordable' : ''}`;
    card.title = Relics.displayDesc(def);

    const levelChip = unlocked
      ? `<span class="relic-level">${t('relic.level_label', { cur: level, max: def.maxLevel })}</span>`
      : '';

    let actionHtml = '';
    if (!unlocked) {
      actionHtml = `
        <div class="relic-cost${canUnlock ? ' can-afford' : ''}">
          ${UiIcons.lead('fragments', t('ui.relic_cost', { n: nextCost, s: nextCost > 1 ? 's' : '' }))}
          ${!canUnlock ? `<span class="relic-shortfall">${t('ui.relic_shortfall', { n: shortfall })}</span>` : ''}
        </div>
        <button class="relic-unlock-btn" ${canUnlock ? '' : `disabled title="${escapeHtml(t('ui.relic_shortfall', { n: shortfall }))}"`}
          aria-label="${canUnlock ? `${t('ui.btn_unlock')} ${escapeHtml(Relics.displayName(def))}` : t('ui.relic_shortfall', { n: shortfall })}">
          ${t('ui.btn_unlock')}
        </button>`;
    } else if (maxed || def.active === false) {
      actionHtml = maxed ? `<div class="relic-max-badge">${t('ui.btn_max')}</div>` : '';
    } else {
      actionHtml = `
        <div class="relic-cost${canUpgrade ? ' can-afford' : ''}">
          ${UiIcons.lead('fragments', t('ui.relic_upgrade_cost', { n: nextCost, next: level + 1, s: nextCost > 1 ? 's' : '' }))}
          ${!canUpgrade ? `<span class="relic-shortfall">${t('ui.relic_shortfall', { n: shortfall })}</span>` : ''}
        </div>
        <button class="relic-upgrade-btn" ${canUpgrade ? '' : `disabled title="${escapeHtml(t('ui.relic_shortfall', { n: shortfall }))}"`}
          aria-label="${t('ui.btn_upgrade')} ${escapeHtml(Relics.displayName(def))} ${t('relic.level_label', { cur: level + 1, max: def.maxLevel })}${canUpgrade ? '' : ' ' + escapeHtml(t('ui.relic_shortfall', { n: shortfall }))}">
          ${t('ui.btn_upgrade')}
        </button>`;
    }

    card.innerHTML = `
      <div class="relic-icon">${def.image && !UiIcons.url(`upgrade_${def.id}`) ? `<img src="${escapeHtml(def.image)}" alt="" width="40" height="40" loading="lazy">` : escapeHtml(def.icon)}</div>
      <div class="relic-name"><button type="button" class="relic-name-btn" aria-haspopup="dialog">${escapeHtml(Relics.displayName(def))}</button>${levelChip}</div>
      <div class="relic-bonus">${Relics.formatBonus(def, level)}</div>
      ${actionHtml}`;

    const _clearBadgeIfNeeded = () => {
      if (!_relicBadge()) clearNavBadge('upgrades');
    };

    // #114 : fiche de la relique (description, effet actuel, niveau suivant) au toucher de son nom ou de son icône
    const openSheet = () => showRelicSheet(def, card.querySelector('.relic-name-btn'));
    card.querySelector('.relic-name-btn').addEventListener('click', openSheet);
    card.querySelector('.relic-icon').addEventListener('click', openSheet);

    if (!unlocked && canUnlock) {
      card.querySelector('.relic-unlock-btn').addEventListener('click', () => {
        if (Relics.unlock(def.id)) {
          showAchievement('🔮', t('notif.relic_unlocked', { name: Relics.displayName(def) }));
          renderRelics();
          renderStats();
          _clearBadgeIfNeeded();
          Save.save();
        }
      });
    } else if (unlocked && !maxed && canUpgrade) {
      card.querySelector('.relic-upgrade-btn').addEventListener('click', () => {
        if (Relics.upgrade(def.id)) {
          showAchievement('🔮', t('notif.relic_upgraded', { name: Relics.displayName(def), n: Relics.getLevel(def.id) }));
          renderRelics();
          renderStats();
          _clearBadgeIfNeeded();
          Save.save();
        }
      });
    }

    grid.appendChild(card);
  }
}

/** Fiche d'une relique (#114) : mêmes données que la carte (aucun prix ni effet inventé), texte seul. */
function showRelicSheet(def, opener) {
  const level = Relics.getLevel(def.id);
  const extra = [];
  if (level >= 1) extra.push({ label: t('relic.sheet_effect'), text: Relics.formatBonus(def, level) });
  else extra.push({ label: t('relic.sheet_first'), text: Relics.formatBonus(def, 1) });
  if (level >= 1 && level < def.maxLevel) extra.push({ label: t('relic.sheet_next'), text: Relics.formatBonus(def, level + 1) });
  _openItemSheet({
    found: true,
    image: def.image || null,
    icon: def.icon,
    title: Relics.displayName(def),
    context: level >= 1 ? t('relic.level_label', { cur: level, max: def.maxLevel }) : t('relic.sheet_locked'),
    story: Relics.displayDesc(def),
    extra,
  }, opener);
}

// ── Badge Quotidien ───────────────────────────────────────────────────────────

/** Met à jour le badge "Quotidien" : visible si streak dispo OU mission réclamable. */
function updateDailyBadge() {
  if (Daily.isAvailable() || DailyMissions.hasUnclaimedCompleted() || (typeof DigWeekly !== 'undefined' && DigWeekly.claimable())) {
    setNavBadge('daily');
  } else {
    clearNavBadge('daily');
  }
}

// ── Rendu missions quotidiennes ───────────────────────────────────────────────

/**
 * Carte d'une mission (jour et semaine, #217) : objectif + palier, barre fine avec x/N, récompense à droite ;
 * bouton « Réclamer » SEULEMENT quand la mission est terminée (sinon la récompense, sans bouton grisé).
 */
function _missionCard({ icon, name, desc, tier = '', progress, target, rewardHtml, rewardLabel, onClaim }) {
  const isDone = progress >= target, shown = Math.min(progress, target);
  const card = document.createElement('div');
  card.className = `mission-card${isDone ? ' mission-done' : ''}`;
  card.innerHTML = `
      <span class="mission-icon">${icon}</span>
      <div class="mission-info">
        <div class="mission-name" title="${escapeHtml(name)}">${escapeHtml(desc)} ${tier}</div>
        <div class="mission-bar-row">
          <div class="mission-progress-wrap" role="progressbar" aria-valuemin="0" aria-valuemax="${target}" aria-valuenow="${shown}"
            aria-label="${escapeHtml(name)}"><div class="mission-progress-bar" style="width:${target > 0 ? Math.round(shown / target * 100) : 100}%"></div></div>
          <span class="mission-count">${t('ui.mission_progress', { done: DailyMissions.fmt(shown), target: DailyMissions.fmt(target) })}</span>
        </div>
      </div>
      <div class="mission-side">
        ${isDone
          ? `<button type="button" class="mission-claim-btn" aria-label="${escapeHtml(t('ui.btn_mission_claim_aria', { reward: rewardLabel }))}">`
            + `<span class="mission-claim-label">${t('ui.btn_mission_claim')}</span><span class="mission-reward-text"><span>${rewardHtml}</span></span></button>`
          : `<span class="mission-reward-text"><span>${rewardHtml}</span></span>`}
      </div>`;
  const btn = card.querySelector('.mission-claim-btn');
  btn?.addEventListener('click', () => onClaim(btn));
  return card;
}

let _missionHistoryOpen = false;   // historique des missions réclamées : replié par défaut, état gardé pendant la visite

function renderDailyMissions() {
  const list = document.getElementById('daily-missions-list');
  if (!list) return;

  DailyMissions.refresh();      // génère / actualise si nouveau jour (missions du navigateur)
  _loadLiveMissions();          // missions du serveur si le drapeau est actif pour ce compte (#68)

  list.innerHTML = '';
  const items = DailyMissions.items();
  const { claimed: nClaimed, total } = DailyMissions.counts();

  // En-tête compact (#68, 06/12) : progression globale x/N et, en mode serveur, prochain changement de jour
  const head = document.createElement('div');
  head.className = 'missions-head';
  const live = DailyMissions._live;
  const next = live && live.nextDayAt ? t('ui.missions_next', { t: _fmtDuration(live.nextDayAt - Date.now()) }) : '';
  head.innerHTML = `<span class="missions-head-count">${escapeHtml(t('ui.missions_progress', { n: nClaimed, total }))}</span>`
    + `<span class="missions-head-bar" aria-hidden="true"><span style="width:${total ? Math.round(nClaimed / total * 100) : 0}%"></span></span>`
    + (next ? `<span class="missions-head-next">${escapeHtml(next)}</span>` : '') + DigHelp.tipHtml('missions');
  list.appendChild(head);

  // 🎁 Bonus du jour : juste sous le compteur x/N, sur une ligne (recette du propriétaire du 19/12)
  _renderDayBonusTile(list, nClaimed, total);
  _renderFirstDayTile(list);

  const done = [];
  items.forEach(m => {
    const idx      = m.idx;
    const progress = DailyMissions.getProgress(idx);
    const claimed  = m.claimed;

    const rewardParts = [];
    if (m.reward.coins > 0) rewardParts.push(`${UiIcons.html('pieces', '💰')}\u202f${m.reward.coins.toLocaleString(I18n.getCurrent())}`);
    if (m.reward.gems  > 0) rewardParts.push(`${UiIcons.html('gemmes', '💎')}\u202f${m.reward.gems}`);
    // Libellé accessible en texte seul : le HTML des pictogrammes (<img … alt="">) dans un attribut le coupait (« 500"> Réclamer », #68-G)
    const rewardLabel = [m.reward.coins > 0 ? `💰 ${DailyMissions.fmt(m.reward.coins)}` : '', m.reward.gems > 0 ? `💎 ${m.reward.gems}` : ''].filter(Boolean).join(' + ');
    // Image du catalogue (#68, chemin validé par le serveur) sinon pictogramme appliqué ou emoji
    const icon = m.image
      ? `<img class="ui-ico" src="${escapeHtml(m.image)}" alt="" aria-hidden="true" draggable="false">`
      : UiIcons.html(`mission_${m.id}`, m.icon);
    // Palier de difficulté (missions graduées du serveur, 06/12)
    const tier = m.tier ? `<span class="mission-tier mission-tier-${escapeHtml(m.tier)}">${escapeHtml(t(`ui.mission_tier.${m.tier}`))}</span>` : '';

    // Mission réclamée : une seule ligne, montant réellement reçu conservé (06/12), dans l'historique replié (19/12)
    if (claimed) {
      const line = document.createElement('li');
      line.className = 'mission-line';
      line.innerHTML = `<span class="mission-line-check" aria-hidden="true">✓</span><span class="mission-icon">${icon}</span>`
        + `<span class="mission-line-text">${escapeHtml(m.desc)}</span>${tier}`
        + `<span class="mission-line-reward">${rewardParts.join(' + ')}</span>`
        + `<span class="sr-only">${escapeHtml(t('ui.mission_claimed'))}</span>`;
      done.push(line);
      return;
    }

    list.appendChild(_missionCard({ icon, name: m.name, desc: m.desc, tier, progress, target: m.target, rewardHtml: rewardParts.join(' + '), rewardLabel,
      onClaim: btn => (DailyMissions.isLive() ? _claimLiveMission(idx, btn) : _claimBrowserMission(idx, btn)) }));
  });

  _renderDailyTabCounts();

  // Missions déjà réclamées : historique du jour replié (une ligne « Réclamées (n) » qui s'ouvre)
  if (done.length) {
    const box = document.createElement('details');
    box.className = 'mission-history';
    if (_missionHistoryOpen) box.open = true;
    box.addEventListener('toggle', () => { _missionHistoryOpen = box.open; });
    box.innerHTML = `<summary>${escapeHtml(t('ui.missions_history', { n: done.length }))}</summary>`;
    const ul = document.createElement('ul');
    ul.className = 'mission-lines';
    ul.setAttribute('aria-label', t('ui.missions_claimed_list', { n: done.length }));
    done.forEach(li => ul.appendChild(li));
    box.appendChild(ul);
    list.appendChild(box);
  }

  // Repère de recette (#68-E) : seuls les comptes pilotes reçoivent `pilot: true`, jamais en mode « tous »
  if (DailyMissions._live?.pilot) {
    const note = document.createElement('p');
    note.className = 'mission-live-test';
    note.textContent = t('ui.mission_live_test');
    list.appendChild(note);
  }
}

/** Durée lisible « 5 h 12 » / « 12 min » (au moins 1 min). */
function _fmtDuration(ms) {
  const min = Math.max(1, Math.ceil((Number(ms) || 0) / 60_000));
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}\u202fh\u202f${String(m).padStart(2, '0')}` : `${m}\u202fmin`;
}

/**
 * Case « 🎁 Bonus du jour » (#68, 06/12) : visible seulement quand le serveur l'a activé pour ce compte.
 * Verrouillée tant que toutes les missions ne sont pas réclamées ; ensuite boost actif et durée restante.
 * Aucun montant inventé : le pourcentage et la durée viennent du serveur.
 */
function _renderDayBonusTile(list, nClaimed, total) {
  const b = DailyMissions.dayBonus();
  const boost = _dayBoostMult() > 1 ? GameState.dayBoost : null;
  if (!b && !boost) return;
  const tile = document.createElement('div');
  let state, text, short;
  if (b && !b.earned) {
    state = 'locked';
    text = t('ui.day_bonus_locked', { n: total - nClaimed, pct: _fmtPct(b.coinsPct), h: b.hours });
    short = t('ui.day_bonus_short_locked', { n: total - nClaimed, pct: _fmtPct(b.coinsPct), h: b.hours });
  } else if (boost) {
    state = 'active';
    text = t('ui.day_bonus_active', { pct: _fmtPct(boost.pct), t: _fmtDuration(boost.endsAt - Date.now()) });
    short = t('ui.day_bonus_short_active', { pct: _fmtPct(boost.pct), t: _fmtDuration(boost.endsAt - Date.now()) });
  } else {
    state = 'done';
    text = t('ui.day_bonus_done');
    short = t('ui.day_bonus_short_done');
  }
  // Une ligne : « 🔒 🎁 Bonus du jour · +10 % · 24 h — encore 3 » ; phrase complète en infobulle et pour les lecteurs d'écran
  tile.className = `day-bonus day-bonus-${state}`;
  tile.title = text;
  // Le titre porte déjà 🎁 : seul l'état verrouillé ajoute un cadenas
  tile.innerHTML = (state === 'locked' ? '<span class="day-bonus-icon" aria-hidden="true">🔒</span>' : '')
    + `<span class="day-bonus-title">${escapeHtml(t('ui.day_bonus_title'))}</span>`
    + `<span class="day-bonus-text" aria-hidden="true">${escapeHtml(short)}</span><span class="sr-only">${escapeHtml(text)}</span>`;
  // Boost encore actif (journée précédente) pendant que le bonus du jour est verrouillé
  if (state === 'locked' && boost) {
    tile.insertAdjacentHTML('beforeend',
      `<span class="day-bonus-still">${escapeHtml(t('ui.day_bonus_short_active', { pct: _fmtPct(boost.pct), t: _fmtDuration(boost.endsAt - Date.now()) }))}</span>`);
  }
  list.appendChild(tile);
}

/**
 * Œuf des missions du premier du mois (#286) : présent seulement ce jour-là (vue du serveur). Missions terminées n/m et temps restant, puis « obtenu »
 * avec l'accès à l'œuf. Le Digling n'est jamais nommé.
 */
function _renderFirstDayTile(list) {
  const f = DailyMissions.isLive() && DailyMissions._live.firstDay;
  if (!f || typeof DigCreatures === 'undefined') return;
  const left = f.endsAt - _firstDayNow(f);
  if (left <= 0) return;
  const items = DailyMissions.items(), done = items.filter(m => m.claimed || DailyMissions.getProgress(m.idx) >= m.target).length;
  const tile = document.createElement('section');
  tile.className = `first-day${f.received ? ' is-got' : ''}`;
  tile.innerHTML = `<span class="first-day-egg" aria-hidden="true">${f.image ? `<img src="${escapeHtml(f.image)}" alt="" draggable="false">` : '🥚'}</span>
    <div class="first-day-body"><strong>${escapeHtml(DigCreatures.tr(f.received ? 'fd_got' : 'fd_goal'))}</strong>
      ${f.received ? '' : `<span class="first-day-sub"><b>${done}/${items.length}</b> · ${escapeHtml(DigCreatures.tr('fd_left', { t: _fmtDuration(left) }))}</span>`}</div>
    ${f.received ? `<button type="button" class="first-day-go">${escapeHtml(DigCreatures.tr('fd_see'))}</button>` : ''}`;
  tile.querySelector('.first-day-go')?.addEventListener('click', () => _openEggInventory('.cr-egg-card.is-first-day'));
  list.appendChild(tile);
}
const _firstDayNow = f => Date.now() + (f.skew || 0);

/** Œuf donné par le serveur à la dernière mission du jour (#286) : journal, fenêtre de découverte, encart à jour. */
function _onFirstDayEgg(egg) {
  if (!egg || typeof DigCreatures === 'undefined') return;
  _logMineEvent('🥚', DigCreatures.tr('found_toast_first'), 'success', 'egg', `creature-find:${egg.uuid}`);   // la fenêtre de découverte suffit à l'écran
  if (DailyMissions.isLive() && DailyMissions._live.firstDay) DailyMissions._live.firstDay.received = true;
  _creatureDiscoveries();
  setNavBadge('collection');
  if (isViewActive('daily')) _renderMissionsOnly();
}

let _missionDayTimers = [];
/** Changement de jour des missions sur une page restée ouverte ; juste avant minuit, les derniers blocs d'un premier du mois sont envoyés. */
function _scheduleMissionDay(data, sentAt) {
  _missionDayTimers.forEach(clearTimeout); _missionDayTimers = [];
  const f = data && data.firstDay, at = Number(data && data.nextDayAt);
  if (!Number.isFinite(at)) return;
  if (f) f.skew = f.nowMs - sentAt;
  const left = at - Date.now() - ((f && f.skew) || 0);
  if (!(left > 0 && left < 26 * 3_600_000)) return;
  if (f && !f.received && left > 4_000) _missionDayTimers.push(setTimeout(() => { Save.save(); _syncToCloud(); }, left - 4_000));
  _missionDayTimers.push(setTimeout(() => _loadLiveMissions(true), left + 1_000 + Math.random() * 3_000));
}

const _fmtPct = v => Number(v).toLocaleString(I18n.getCurrent(), { maximumFractionDigits: 1 });

/**
 * Réclamation des missions du navigateur (mode OFF). Compte connecté : état serveur relu d'abord,
 * une mission déjà payée par le serveur devient « Réclamé » sans crédit (#83).
 */
async function _claimBrowserMission(idx, btn) {
  if (_account) {
    if (btn) btn.disabled = true;
    await _loadLiveMissions(true);
    if (DailyMissions.isLive() || GameState.dailyMissions.missions[idx]?.claimed) {
      _renderMissionsOnly(); updateDailyBadge(); Save.save();
      return;
    }
  }
  const reward = DailyMissions.claim(idx);
  if (!reward) { _renderMissionsOnly(); return; }
  _afterMissionClaim(reward);
}

function _afterMissionClaim(reward) {
  const parts = [];
  if (reward.coins > 0) parts.push(`💰 ${reward.coins}`);
  if (reward.gems  > 0) parts.push(`💎 ${reward.gems}`);
  showAchievement('🎯', t('notif.mission_done', { parts: parts.join(' + ') }));
  renderDailyMissions();
  renderStats();
  updateDailyBadge();
  Save.save();
}

// ── Missions du serveur (#68, étape B) ────────────────────────────────────────
// Drapeau OFF par défaut : GET /api/me/missions répond { live: false } et rien ne change.

let _liveMissionsAt   = 0;
let _liveMissionsBusy = false;

/** Recharge la vue serveur (au plus toutes les 30 s, sauf `force`). Invité : missions du navigateur. */
async function _loadLiveMissions(force = false) {
  if (!_account) { if (DailyMissions.isLive()) { DailyMissions.setLive(null); updateDailyBadge(); } return; }
  if (_liveMissionsBusy || (!force && Date.now() - _liveMissionsAt < 30_000)) return;
  _liveMissionsBusy = true;
  _liveMissionsAt = Date.now();
  try {
    const sentAt = Date.now(), { ok, data } = await _apiFetch('GET', '/api/me/missions');
    if (!ok) return;
    const was = DailyMissions.isLive();
    const marked = DailyMissions.setLive(data);
    _scheduleMissionDay(data, sentAt);   // #286
    const hadBoost = _dayBoostMult() > 1;
    if (typeof GameState.setDayBoost === 'function') GameState.setDayBoost(data && data.boost);   // 🎁 bonus du jour (#68) : le serveur fait foi
    if (hadBoost !== _dayBoostMult() > 1) { try { renderStats(); renderBlock(); } catch (_) { /* jeu pas encore affiché */ } }
    if (was || DailyMissions.isLive() || marked) {
      if (isViewActive('daily')) { const l = document.getElementById('daily-missions-list'); if (l) _renderMissionsOnly(); }
      updateDailyBadge();
      if (marked) Save.save();   // missions payées par le serveur : état « réclamé » sauvegardé (#83)
    }
  } catch (_) { /* réseau : on garde l'état connu */ }
  finally { _liveMissionsBusy = false; }
}

/** Rendu sans relancer de chargement (évite une boucle avec _loadLiveMissions). */
function _renderMissionsOnly() {
  const at = _liveMissionsAt;
  _liveMissionsAt = Date.now();
  renderDailyMissions();
  _liveMissionsAt = at;
}

/** Réclamation vérifiée par le serveur : sauvegarde d'abord envoyée, puis une seule réclamation. */
async function _claimLiveMission(idx, btn) {
  const live = DailyMissions._live;
  const m = live?.missions[idx];
  if (!m || m.claimed) return;
  if (btn) btn.disabled = true;
  Save.save();
  if (await _syncToCloud() === 'adopted') { await _loadLiveMissions(true); return; }
  const { ok, status, data } = await _apiFetch('POST', '/api/me/missions/claim', { slot: m.slot, day: live.day, controllerId: _tabId });
  if (!ok) {
    if (status === 409 && data?.notController) { _lockPlay(data.adminReset ? 'reset' : 'device'); return; }
    showAchievement('❌', data?.error ?? t('ui.shop_chest_error'));
    await _loadLiveMissions(true);
    return;
  }
  if (data.replayed) {
    // Déjà réclamée (autre onglet ou appareil) : l'état du serveur fait foi
    _applyServerCoins(data);
    GameState.gems  = data.newGems;
  } else {
    // Gains locaux faits pendant la requête conservés : on ajoute seulement la récompense
    GameState.addCoins(data.reward.coins);
    GameState.gems += data.reward.gems;
  }
  if (data.revision) _setCloudMeta(data.revision);
  if (data.firstDayEgg) _onFirstDayEgg(data.firstDayEgg);   // #286
  m.claimed = true;
  m.reward = data.reward;
  DailyMissions.markServerClaimed(m);   // mission du navigateur de même identifiant : payée (#83)
  // 🎁 Bonus du jour (#68, 06/12) : attribué par le serveur avec la dernière mission (une fois par jour)
  if (data.boost !== undefined && typeof GameState.setDayBoost === 'function') GameState.setDayBoost(data.boost);
  if (data.bonusGranted && live.dayBonus) {
    live.dayBonus.earned = true;
    const bst = GameState.dayBoost;
    showAchievement('🎁', t('notif.day_bonus', { pct: _fmtPct(bst.pct), t: _fmtDuration(bst.endsAt - Date.now()) }), 'success');
    try { renderBlock(); } catch (_) { /* écran de minage absent */ }
  }
  if (data.replayed) { _renderMissionsOnly(); renderStats(); updateDailyBadge(); Save.save(); return; }
  _afterMissionClaim(data.reward);
}

// ── API comptes ───────────────────────────────────────────────────────────────

let _accountDeletedHandled = false;   // compte supprimé déjà traité sur cette page (#90)
async function _apiFetch(method, url, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  const play = method === 'POST' && _isPlayWrite(url);
  // Écriture de jeu (#150) : toujours signée par cette page, même si un module oublie le champ
  // (sans lui, le serveur croit à un ancien onglet et refuse « Partie ouverte sur un autre appareil »)
  if (play && (body == null || (typeof body === 'object' && !Array.isArray(body) && body.controllerId === undefined))) {
    try { body = { ...(body || {}), controllerId: _tabId }; } catch (_) { /* page en cours de chargement */ }
  }
  if (body) opts.body = JSON.stringify(body);
  const res  = await fetch(url, opts);
  const data = await res.json();
  if (res.headers.get('X-Dig-Account-Deleted') === '1') _onAccountDeleted();
  // Main reprise ailleurs (#150) : passage en lecture seule avec le bouton de reprise, quel que soit le module appelant
  if (play && res.status === 409 && data?.notController && !Save.disabled) _lockPlay(data.adminReset ? 'reset' : 'device');
  return { ok: res.ok, status: res.status, data };
}

/** Requêtes qui modifient la partie : refusées par le serveur à une page qui n'a pas la main (#35, #150). */
const _PLAY_WRITE_RE = /^\/api\/(me\/(save|guest-transfer|missions\/(week\/)?claim|shop\/chest\/open|weekly-trophies\/collect|treasure\/(buy|claim)|chest\/claim|festive\/claim|discord\/collect|referral\/collect)|pvp\/collect|inventory\/sell|seals\/sell|shop\/materials\/buy|runes\/(buy|activate)|bombs\/(buy|use)|magic\/(found|cast)|chest-keys\/use|rage\/(activate|hold|hold-cancel|break)|challenges\/(filons|galleries|survival|tower)\/start|village\/)/;
function _isPlayWrite(url) { return typeof url === 'string' && _PLAY_WRITE_RE.test(url); }

/**
 * Compte supprimé par l'admin (#90, compte de test) : la session est fermée côté serveur. La
 * sauvegarde locale de ce compte est effacée pour qu'une nouvelle inscription parte de zéro,
 * puis le serveur est prévenu (GET /api/me) pour ne pas recommencer au prochain chargement.
 */
function _onAccountDeleted() {
  if (_accountDeletedHandled) return;
  _accountDeletedHandled = true;
  _account = null;
  GameState.setEventBonuses([], null);
  _cloudReady = false;
  _clearCloudMeta();
  Save.purge();
  _refreshAllAfterReset();
  NotifLog.add({ icon: '🗑️', type: 'warning', text: t('notif.account_deleted') });
  showAchievement('🗑️', t('notif.account_deleted'));
  if (isViewActive('settings')) renderSettings();
  if (isViewActive('profile'))  renderProfile();
  _apiFetch('GET', '/api/me').catch(() => {});
}

// Vérification anti-bot du minage manuel (#25 lot C) : branchée dès le chargement (F5 compris)
if (typeof AntibotGate !== 'undefined') AntibotGate.init({
  api: _apiFetch, t,
  counters: () => ({ manualClicks: GameState.seasonStats.manualClicks || 0, manualBlocks: GameState.seasonStats.manualBlocks || 0 }),
  extRecheck: _extRecheck,
});

/** Relit le compte connecté (adresse e-mail, vérification) et la disponibilité des e-mails. */
async function _loadAccount() {
  const { ok, data } = await _apiFetch('GET', '/api/me');
  _account     = ok ? (data.user ?? null) : null;
  _mailEnabled = ok && !!data.mail;
  _social      = ok ? (data.social ?? null) : null;
  _xStatus     = ok ? (data.x ?? null) : null;
  _discordStatus = ok ? (data.discord ?? null) : null;
}

/**
 * Rappel discret de confirmer l'adresse e-mail (#43, décision du 07/12) : un message à l'écran au
 * plus tous les 3 jours, 20 s après le chargement, seulement si les e-mails sont actifs et l'adresse
 * non vérifiée. Ne bloque rien : le jeu continue normalement.
 */
const VERIFY_REMIND_KEY = 'dig_verify_remind_at';
const VERIFY_REMIND_EVERY_MS = 3 * 24 * 3600 * 1000;
let _verifyRemindTimer = null;
function _scheduleVerifyReminder() {
  if (_verifyRemindTimer) return;
  _verifyRemindTimer = setTimeout(() => {
    _verifyRemindTimer = null;
    if (!_account || !_mailEnabled || !_account.email || _account.emailVerified) return;
    let last = 0;
    try { last = Number(localStorage.getItem(VERIFY_REMIND_KEY)) || 0; } catch (_) {}
    if (Date.now() - last < VERIFY_REMIND_EVERY_MS) return;
    try { localStorage.setItem(VERIFY_REMIND_KEY, String(Date.now())); } catch (_) {}
    showAchievement('✉️', t('account.verify_reminder'), 'info');
  }, 20_000);
}

async function _fetchMe() {
  try {
    await _loadAccount();
    // Retour de connexion Google : même chemin qu'une connexion explicite (#18, #28)
    if (_account) { await _syncAfterLogin(_socialResult === 'ok'); _showGuestOutcome(); _collectDiscordFragments(); _scheduleVerifyReminder(); }
  } catch (_) {
    _account = null;
    DailyMissions.setLive(null);
  }
  if (isViewActive('settings')) renderSettings();
  if (isViewActive('profile'))  renderProfile();
  if (!_account && typeof DigPush !== 'undefined') DigPush.onAccount();   // #209 : session expirée, une notification touchée mène à l'accueil
  // Non lues par compte une fois la session connue (#50) ; puis « Quoi de neuf ? » au retour (#102),
  // seulement une fois le compte ET la sauvegarde repris (_syncAfterLogin ci-dessus).
  DigNews.refresh().then(() => { if (_account) DigNews.checkRecap(); });
  // Tutoriel (#79) : proposé seulement à une première partie, une fois la session et la sauvegarde connues
  if (!_tutoBooted) { _tutoBooted = true; DigTutorial.boot({ account: _account, fresh: _tutoIsFresh() }); }
  // Initialise seasonId et CPS limit même sans compte connecté
  _pollSeason();
  _loadChestCatalog();   // probabilités des coffres (fenêtre des chances, tirage anonyme, #20)
}

/** Partie neuve (#79) : aucun bloc cassé à l'ouverture, et aucune partie du compte reprise depuis. */
function _tutoIsFresh() {
  return _tutoFresh && !(_tutoCloudAdopted && (GameState.stats.blocksDestroyed > 0 || GameState.depth > 1));
}

async function _doRegister(username, email, password, inviteCode) {
  // Parrainage (#99) : le code du lien d'un ami part avec l'inscription ; le serveur seul décide du rattachement.
  const refCode = DigReferral.pending() || undefined;
  const { ok, data } = await _apiFetch('POST', '/api/register', { username, email, password, inviteCode, refCode });
  if (ok) {
    _account = data.user; DigBeta.clearInvite(); DigNews.refresh();
    DigReferral.clear();   // compte créé : le lien ne sert plus (attribution unique, jamais réécrite)
    _referralData = null;
    if (data.referral?.attached) _referralAttached = true;
    return null;
  }
  return DigBeta.registerError(data.code) || data.error || t('account.err_generic');
}

async function _doLogin(username, password) {
  const { ok, data } = await _apiFetch('POST', '/api/login', { username, password });
  if (ok) { _account = data.user; DigNews.reset(); DigNews.refresh().then(() => _whatsNewAfterLogin()); return null; }
  return data.error || t('account.err_generic');
}

/**
 * Liens reçus par e-mail (#28) : ?verify=… confirme l'adresse, ?reset=… ouvre le formulaire
 * de nouveau mot de passe. Le jeton est retiré de l'adresse aussitôt (historique, partage).
 */
function _handleAccountLinks() {
  const params = new URLSearchParams(location.search);
  const verify = params.get('verify');
  const reset  = params.get('reset');
  const social = params.get('social');
  const xlink  = params.get('xlink');
  const discord = params.get('discord');
  if (!verify && !reset && !social && !xlink && !discord) return;
  params.delete('discord');
  params.delete('verify');
  params.delete('reset');
  params.delete('social');
  params.delete('xlink');
  const qs = params.toString();
  history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : '') + location.hash);

  // Retour de connexion Google (#28) : message, puis retour dans Paramètres → Compte.
  if (social && /^[a-z]{1,20}$/.test(social)) {
    _socialResult = social;
    if (social === 'linked') { try { localStorage.setItem(SOCIAL_SEEN_KEY, '1'); } catch (_) {} }
    const good = social === 'ok' || social === 'linked';
    const key  = `account.social_msg_${social}`;
    showAchievement(good ? '🔗' : (social === 'pending' ? '👤' : '⚠️'), t(key) !== key ? t(key) : t('account.social_msg_error'));
    switchView('settings');   // le parcours Google part toujours de Paramètres → Compte
  }
  // Retour de liaison X (#51) : message, puis Paramètres → Compte.
  if (xlink && /^[a-z]{1,20}$/.test(xlink)) {
    const key = `account.x_msg_${xlink}`;
    showAchievement(xlink === 'linked' ? '𝕏' : '⚠️', t(key) !== key ? t(key) : t('account.x_msg_error'));
    switchView('settings');
  }
  // Retour de liaison Discord (#104) : message, puis Profil (carte « Discord »).
  if (discord && /^[a-z]{1,20}$/.test(discord)) {
    const key = `discord.msg_${discord}`;
    const good = discord === 'linked' || discord === 'refreshed';
    showAchievement(good ? '🎮' : (discord === 'cancelled' ? 'ℹ️' : '⚠️'), t(key) !== key ? t(key) : t('discord.msg_error'), good ? 'success' : undefined);
    switchView('profile', { profileTab: 'account', profileSub: 'discord' });   // #115 : Compte → Comptes liés
  }
  if (reset) {
    _resetToken = reset;
    _accountTab = 'reset';
    switchView('settings');
  }
  if (verify) {
    _apiFetch('POST', '/api/auth/email/verify', { token: verify, lang: I18n.getCurrent() })
      .then(({ ok, data }) => {
        showAchievement(ok ? '✉️' : '⚠️', ok ? t('account.verify_ok') : (data.error || t('account.verify_fail')));
        if (ok && _account) { _account.email = data.email; _account.emailVerified = true; }
        if (isViewActive('settings')) renderSettings();
      })
      .catch(() => showAchievement('⚠️', t('account.verify_fail')));
  }
}

async function _doLogout() {
  // Dernier envoi de la progression, puis purge locale : le compte suivant part
  // d'une sauvegarde vierge (#18).
  Save.save();
  await _syncToCloud();
  if (typeof DigPush !== 'undefined') await DigPush.onLogout();   // #209 : plus de notification du compte sur cet appareil
  await _apiFetch('POST', '/api/logout', { controllerId: _tabId });
  DigNews.reset();     // plus de récapitulatif du compte précédent (#102)
  DigNews.refresh();   // invité : non lues suivies dans le navigateur (#50)
  _account    = null;
  _cloudReady = false;
  DailyMissions.setLive(null);   // invité : missions du navigateur (#68)
  GameState.setEventBonuses([], null);   // invité : aucun bonus de souvenir (#81)
  _clearCloudMeta();
  Save.purge();
  clearTimeout(_guestRetryTimer); _guestRetryTimer = null;
  const guestBack = _restoreGuestBackup();   // partie invitée gardée sur l'appareil (#95), sinon partie vierge
  NotifLog.clear();   // appareil partagé : le joueur suivant ne voit pas l'historique (#26)
  _updateMinelogDot();
  DigTutorial.onLogout();   // appareil partagé : l'état du tutoriel reste dans le compte (#79)
  if (typeof DigChallenges !== 'undefined') DigChallenges.onAccount(null);   // Épreuves (#159)
  if (typeof DigRooms !== 'undefined') DigRooms.onAccount(null);   // #249
  if (typeof DigPvp !== 'undefined') DigPvp.onAccount(null);   // duels PvP (#126)
  if (typeof DigDailyHub !== 'undefined') DigDailyHub.onAccount();   // #267
  if (typeof DigWeekly !== 'undefined') DigWeekly.onAccount();   // #217
  if (typeof DigDiscover !== 'undefined') DigDiscover.onAccount(null);   // points « nouveau » (#164) : aucun pour l'invité
  if (typeof DigCompanies !== 'undefined') DigCompanies.onAccount(null);   // Compagnies (#82)
  if (typeof DigVillage !== 'undefined') DigVillage.onAccount(null);   // Mon village (#136)
  _loadInventoryAccess();   // onglet 🎒 Inventaire masqué pour la partie invitée (#132)
  DigBeta.clearDraft();   // brouillon de signalement : jamais transmis au joueur suivant (#57)
  _refreshAllAfterReset();
  if (guestBack) {
    blockAnimating = false;
    Blocks.resume(Save.loadedBlock, GameState.depth); DigFestive.link(Blocks.current);
    renderBlock();
    renderStats();
    showAchievement('🗂️', t('guest.restored_toast'));
  }
  _pollSeason();
}

// ── Sauvegarde cloud regroupée ────────────────────────────────────────────────
// La sauvegarde locale reste immédiate (à chaque clic) ; le cloud reçoit au plus une
// sauvegarde toutes les CLOUD_SYNC_INTERVAL_MS, plus une sauvegarde finale quand l'onglet
// est masqué ou fermé (fetch keepalive).
//
// Révision serveur (#18) : chaque écriture cloud augmente la révision de la sauvegarde.
// Le client envoie la révision sur laquelle il travaille (baseRevision) ; si la sauvegarde
// a changé entre-temps (autre appareil, coffre, reset admin), le serveur refuse (409) et
// renvoie la version actuelle, que le client applique au lieu de l'écraser.

const CLOUD_SYNC_INTERVAL_MS = 12_000;
const CLOUD_META_KEY = 'dig_cloud_meta'; // { userId, revision } : révision connue de la save locale
let _cloudLastSync  = 0;     // horodatage du dernier envoi cloud
let _cloudTimer     = null;  // envoi différé en attente
let _cloudLastExit  = 0;     // dernier envoi de sortie (évite le doublon visibilitychange + pagehide)
let _cloudReady     = false; // true une fois la synchro de connexion faite (pas d'envoi avant)
let _cloudChain     = Promise.resolve(); // envois cloud sérialisés
let _lastSentSaveTime = null; // lastSaveTime du dernier envoi (reconnaît notre propre écriture)

function _getCloudMeta() {
  try { return JSON.parse(localStorage.getItem(CLOUD_META_KEY)) ?? null; } catch (_) { return null; }
}
function _setCloudMeta(revision) {
  if (!_account) return;
  try { localStorage.setItem(CLOUD_META_KEY, JSON.stringify({ userId: _account.id, revision })); } catch (_) {}
}
function _clearCloudMeta() {
  try { localStorage.removeItem(CLOUD_META_KEY); } catch (_) {}
}
/** Révision serveur de la save locale pour le compte connecté (null : aucune connue). */
function _baseRevision() {
  const meta = _getCloudMeta();
  return (meta && _account && meta.userId === _account.id) ? meta.revision ?? null : null;
}

/** Appelé après chaque sauvegarde locale : programme un envoi cloud (au plus 1 par intervalle). */
function _scheduleCloudSync() {
  if (_cloudTimer || !_cloudReady) return;
  const wait = Math.max(0, _cloudLastSync + CLOUD_SYNC_INTERVAL_MS - Date.now());
  _cloudTimer = setTimeout(() => {
    showSaveToast();
    _syncToCloud();
  }, wait);
}

/**
 * Pousse la sauvegarde locale courante vers le cloud (silencieux, envois sérialisés).
 * @returns {Promise<'ok'|'adopted'|'skipped'|'error'>}  'adopted' = la version serveur a été appliquée
 */
function _syncToCloud() {
  clearTimeout(_cloudTimer);
  _cloudTimer    = null;
  _cloudLastSync = Date.now();
  const run = _cloudChain.then(() => _pushSave(true)).then(_noteCloudResult);
  _cloudChain = run.catch(() => {});
  return run;
}

/** Historique (#26) : un seul message à la première erreur d'envoi, un autre à la reprise. */
let _cloudFailing = false;
function _noteCloudResult(result) {
  if (result === 'error' && !_cloudFailing) {
    _cloudFailing = true;
    NotifLog.add({ icon: '⚠️', type: 'warning', text: t('notif.cloud_save_error') });
  } else if ((result === 'ok' || result === 'adopted') && _cloudFailing) {
    _cloudFailing = false;
    NotifLog.add({ icon: '☁️', type: 'success', text: t('notif.cloud_save_restored') });
  }
  return result;
}

async function _pushSave(retry) {
  if (!_account || !_cloudReady || Save.disabled) return 'skipped';
  const raw = localStorage.getItem(Save.KEY);
  if (!raw) return 'skipped';
  const data = JSON.parse(raw);
  _lastSentSaveTime = data.lastSaveTime ?? null;
  const tele = _teleSnapshot();
  const runeSnap = typeof DigRunes !== 'undefined' ? DigRunes.snapshot() : 0;   // #144 : blocs prévus inclus dans cet envoi
  const rageSnap = typeof DigRage !== 'undefined' ? DigRage.snapshot() : 0;     // #166 : frappes de jauge incluses dans cet envoi
  let res;
  try {
    res = await _apiFetch('POST', '/api/me/save', { data, baseRevision: _baseRevision(), telemetry: _telePayload(tele), controllerId: _tabId });
  } catch (_) { return 'error'; }
  if (res.ok) {
    _teleConsume(tele);
    // Runes (#144) : état serveur de l'effet actif (compteur sous le bloc)
    if (typeof DigRunes !== 'undefined' && 'runes' in res.data) DigRunes.onSaveState(res.data.runes, runeSnap);
    if (typeof DigRage !== 'undefined' && res.data.rage) DigRage.onSaveState(res.data.rage, rageSnap);   // #166 : jauge serveur, paliers
    if (typeof DigMonuments !== 'undefined') DigMonuments.refresh().catch(() => {});   // #226 : inventaire ouvert → liste à jour
    _setCloudMeta(res.data.revision);
    // Défi / suspension du minage manuel décidés par le serveur (#25 lot C, mode Appliqué seulement)
    if ('antibot' in res.data && typeof AntibotGate !== 'undefined') {
      AntibotGate.update(res.data.antibot);
      if (res.data.antibot) _fastReset();
    }
    _antibotRecipe = res.data.antibotRecipe === true;
    if (Array.isArray(res.data.badgesEarned) && res.data.badgesEarned.length) _onBadgesEarned(res.data.badgesEarned);
    if (res.data.playerLevel && typeof DigSkills !== 'undefined') DigSkills.onLevel(res.data.playerLevel);   // #160 : niveau gagné
    if (res.data.playerLevel && typeof DigMagic !== 'undefined' && DigMagic.isOn()) DigMagic.load();   // #300 : le sort suit le niveau
    if (Array.isArray(res.data.eventFinds) && res.data.eventFinds.length) _onEventFinds(res.data.eventFinds);
    // Collection hebdomadaire complète (#100) : trophée attribué par le serveur à cette sauvegarde
    if (Array.isArray(res.data.weeklyTrophies) && res.data.weeklyTrophies.length) _onWeeklyTrophies(res.data.weeklyTrophies);
    // Pionnier de l'Early Access (#119) : statut attribué à cette sauvegarde → pseudo distinctif et +0,5 dégât tout de suite
    if (res.data.pioneer && _account && !_account.pioneer) {
      _account.pioneer = res.data.pioneer;
      showAchievement('🌟', t('pcard.pioneer_awarded'), 'success', { key: 'pioneer-awarded' });
      _loadSouvenirBonuses();
    }
    // Œuf fossilisé (#135) : trouvé par le serveur sur les blocs validés → annonce + inventaire à jour
    if (res.data.creatureFind && typeof DigCreatures !== 'undefined') {
      const cf = res.data.creatureFind;   // #163 : premier œuf (source starter) → message dédié
      showAchievement(cf.holiday ? '🎄' : '🥚', DigCreatures.foundLog(cf), 'success', { cat: 'mine', ev: 'egg', key: `creature-find:${cf.uuid}` });
      _creatureDiscoveries();
      setNavBadge('collection');
    }
    if (res.data.firstDayEgg) _onFirstDayEgg(res.data.firstDayEgg);   // #286
    // Œufs de progression (#206) : palier de profondeur atteint → une annonce, une fenêtre (même pour plusieurs paliers)
    if (Array.isArray(res.data.progressEggs) && res.data.progressEggs.length && typeof DigCreatures !== 'undefined') {
      const pe = res.data.progressEggs;
      showAchievement('🥚', pe.length === 1 ? DigCreatures.tr('found_toast_progress', { d: pe[0].depth }) : DigCreatures.tr('found_toast_group', { n: pe.length }), 'success', { cat: 'mine', ev: 'egg', key: `progress-egg:${pe[0].uuid}` });
      _creatureDiscoveries();
      _loadEggGoal();
      setNavBadge('collection');
    }
    // Sceaux de maîtrise (#232) : une ligne au journal par trouvaille ; fenêtre seulement pour un sceau jamais vu
    if (Array.isArray(res.data.sealFinds) && res.data.sealFinds.length && typeof DigSeals !== 'undefined') {
      for (const f of res.data.sealFinds) showAchievement('🔰', DigSeals.tr(f.qty > 1 ? 'got_n' : 'got', { s: DigSeals.loc(f.names), n: f.qty }), 'success', { cat: 'mine', ev: 'seal' });
      if (res.data.sealFinds.some(f => f.first)) { _creatureDiscoveries(); setNavBadge('collection'); }
    }
    // Graines du verger (#241) : une ligne au journal par trouvaille ; fenêtre pour une espèce jamais vue (renvoyée par le serveur jusqu'à sa fermeture)
    if (Array.isArray(res.data.seedFinds) && typeof DigVillage !== 'undefined') for (const f of res.data.seedFinds) { showAchievement('🌱', DigVillage.seedLog(f), 'success', { cat: 'mine', ev: 'orchard_seed' }); setNavBadge('collection'); }
    if (Array.isArray(res.data.seedNews) && typeof DigVillage !== 'undefined') _queueDiscoveries(res.data.seedNews.map(DigVillage.seedSheet));
    if (Array.isArray(res.data.grimoireNews)) _onGrimoireNews(res.data.grimoireNews);   // #292
    if (res.data.doorFind && typeof DigRooms !== 'undefined') DigRooms.onFind(res.data.doorFind);   // #249 : repère discret, aucune fenêtre
    // Décembre festif (#103) : bloc festif tiré par le serveur → il sera le prochain bloc
    if (res.data.festiveSpawn && DigFestive.onSpawn(res.data.festiveSpawn)) showAchievement('🎄', t('festive.spawn_log'), 'success', { cat: 'mine', ev: 'festive_block' });
    // Collection à chance croissante (#39) : objet tiré par le serveur, ajouté et annoncé comme un drop
    if (Array.isArray(res.data.collectionFinds) && res.data.collectionFinds.length) {
      Collection.addServerFinds(res.data.collectionFinds).forEach((f, i) => setTimeout(() => handleFindDrop(f), i * 600));
      Save.save();
    }
    // Registre de gemmes en mode « fait foi » (#49, désactivé par défaut) : écart serveur appliqué,
    // les gemmes gagnées depuis l'envoi restent acquises (elles seront validées à la sauvegarde suivante)
    if (Number.isSafeInteger(res.data.gems) && res.data.gems !== (data.gems ?? 0)) {
      GameState.gems = Math.max(0, GameState.gems + res.data.gems - (data.gems ?? 0));
      Save.save();
    }
    if (GameState.lootClaims.length || GameState.lotClaims.length) setTimeout(_claimLoot, 0);   // #147, #274 : contenu de coffre en attente
    if (GameState.treasureClaims.length) setTimeout(_claimTreasure, 0);   // #147 : bonus de coffres resté en attente (hors ligne…)
    _refreshSeasonView();   // onglet Saison ouvert : chiffres serveur à jour après la sauvegarde
    return 'ok';
  }
  // Un autre appareil a la main : reprise automatique s'il ne joue plus (bail expiré), sinon verrou
  if (res.status === 409 && res.data?.adminReset) { _lockPlay('reset'); return 'locked'; }
  if (res.status === 409 && res.data?.notController) { _playHeartbeat(true); return 'locked'; }
  if (res.status === 409 && res.data?.conflict) return _handleSaveConflict(res.data.save, retry);
  if (res.status === 401) { _account = null; _cloudReady = false; }
  return 'error';
}

/**
 * Sauvegarde refusée car obsolète. Si la version serveur est notre propre dernier envoi
 * (réponse perdue, envoi de sortie), on reprend sa révision et on renvoie ; sinon on
 * applique la version serveur et on prévient le joueur.
 */
async function _handleSaveConflict(serverSave, retry) {
  if (!serverSave) { _clearCloudMeta(); return retry ? _pushSave(false) : 'error'; }
  const serverTime = serverSave.data?.lastSaveTime ?? null;
  if (retry && serverTime !== null && serverTime === _lastSentSaveTime) {
    _setCloudMeta(serverSave.revision);
    return _pushSave(false);
  }
  _applyCloudSave(serverSave);
  showAchievement('☁️', t('notif.save_conflict'));
  return 'adopted';
}

/** Applique une sauvegarde cloud ({ data, revision }) au jeu et à la save locale. */
function _applyCloudSave(cloudSave) {
  const cloudData = cloudSave.data;
  Save.loadFromData(cloudData);
  Relics.applyBonuses();
  // Bloc sauvegardé repris à l'identique (#35), sans animation (évite le double-spawn)
  blockAnimating = false;
  Blocks.resume(Save.loadedBlock, GameState.depth); DigFestive.link(Blocks.current);
  // Même sérialisation que Save.save() (seasonStats, shopChestsBought et bloc compris)
  Save.writeLocal(cloudData.lastSaveTime ?? Date.now());
  _setCloudMeta(cloudSave.revision ?? cloudSave.version);

  renderUpgrades();
  renderShopChests();
  renderBoostBanner();
  renderStats();
  renderBlock();
}

/** Sauvegarde finale à la mise en arrière-plan / fermeture de l'onglet. */
function _flushCloudOnExit() {
  if (Save.disabled) return;
  if (Date.now() - _cloudLastExit < 1000) return;
  _cloudLastExit = Date.now();
  Save.save(); // état local à jour (programme aussi un envoi, annulé ci-dessous)
  clearTimeout(_cloudTimer);
  _cloudTimer    = null;
  _cloudLastSync = Date.now();
  if (!_account || !_cloudReady) return;
  try {
    const raw = localStorage.getItem(Save.KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    _lastSentSaveTime = data.lastSaveTime ?? null;
    const tele = _teleSnapshot();
    const body = JSON.stringify({ data, baseRevision: _baseRevision(), telemetry: _telePayload(tele), controllerId: _tabId });
    // keepalive survit à la fermeture de la page ; si l'onglet reste ouvert, la réponse
    // met à jour la révision connue.
    fetch('/api/me/save', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true,
    }).then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.revision) { _teleConsume(tele); _setCloudMeta(d.revision); } })
      .catch(() => {});
  } catch (_) { /* silencieux */ }
}

// ── Partie invitée → compte (#95) ─────────────────────────────────────────────
// Avant une inscription ou une connexion, la partie invitée est copiée (DigGuest.snapshot). Un compte
// sans sauvegarde la reçoit par POST /api/me/guest-transfer ; un compte déjà joué garde sa partie et la
// copie invitée reste sur l'appareil (reprise à la déconnexion). La copie n'est effacée qu'après la
// confirmation du serveur ; le message « progression sauvegardée » n'est affiché qu'à ce moment-là.

let _guestOutcome     = null;   // { kind: 'saved'|'kept'|'failed'|'retry', values } à annoncer au joueur
let _guestRemindTimer = null;
let _guestRetryTimer  = null;

function _localSaveData() {
  try { return JSON.parse(localStorage.getItem(Save.KEY)); } catch (_) { return null; }
}

/** La grande fenêtre ne s'ouvre que sur l'écran de minage, sans tutoriel, coffre ou autre fenêtre ouverte. */
function _guestReminderCanShow() {
  if (_account || Save.disabled || blockAnimating || !isViewActive('dig')) return false;
  // Parcours guidé en cours : jamais interrompu (la simple carte de proposition passe derrière la fenêtre)
  if (typeof DigTutorial !== 'undefined' && DigTutorial.isActive() && DigTutorial.currentStep() !== 0) return false;
  return ![...document.querySelectorAll('[role="dialog"][aria-modal="true"]')]
    .some(d => d.id !== 'guest-modal' && !d.hidden && d.getClientRects().length > 0);
}

/** Après un bloc cassé sans compte : rappel vérifié une fois l'animation passée (jamais au milieu d'un clic). */
function _guestReminderSoon() {
  if (_guestRemindTimer) return;
  _guestRemindTimer = setTimeout(() => {
    _guestRemindTimer = null;
    if (!_account && DigGuest.onBlock(_localSaveData())) DigInstall.hide();   // jamais les deux fenêtres ensemble (#96)
  }, 700);
}

// ── Installer Dig sur l'écran d'accueil (#96) ─────────────────────────────────
// Carte non bloquante, smartphone seulement (DigInstall, js/installPrompt.js). Le rappel d'inscription
// des invités (#95) passe d'abord : un invité ne voit l'invitation qu'à une visite suivante, une fois
// sa fenêtre « Sauvegardez votre progression » passée et tant qu'elle n'est pas de nouveau due.

const _PAGE_LOADED_AT = Date.now();
let _installTimer = null;

function _installPromptCanShow() {
  if (Save.disabled || blockAnimating || !isViewActive('dig') || DigGuest.isOpen() || _rageBusy()) return false;   // #120 : jamais pendant une Rage
  if (typeof DigTutorial !== 'undefined' && DigTutorial.isActive()) return false;
  if ([...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(d => !d.hidden && d.getClientRects().length > 0)) return false;
  return !!_account || DigGuest.settled(GameState.stats.blocksDestroyed, _PAGE_LOADED_AT);
}

// ── « Quoi de neuf ? » au retour (#102) ───────────────────────────────────────
// Le récapitulatif unique ne s'ouvre seul qu'à un moment calme : aucune fenêtre (anti-bot, découverte,
// coffre, rappel d'inscription #95, invitation d'installation #96, tutoriel…), aucun clic depuis 3 s.
let _lastUserClickAt = 0;
document.addEventListener('pointerdown', () => { _lastUserClickAt = Date.now(); }, { capture: true, passive: true });

function _whatsNewCanShow() {
  if (!_account || Save.disabled || blockAnimating || document.visibilityState !== 'visible') return false;
  if (Date.now() - _lastUserClickAt < 3000) return false;   // minage actif : jamais interrompu
  if (_rageBusy() || _discQueue.length) return false;       // #120 : un maintien de Rage dure plus de 3 s ; découvertes en attente d'abord
  if (typeof DigTutorial !== 'undefined' && DigTutorial.isActive()) return false;
  if (typeof DigInstall !== 'undefined' && DigInstall.isOpen()) return false;
  if (typeof DigGuest !== 'undefined' && DigGuest.isOpen()) return false;
  if (typeof DigPvp !== 'undefined' && DigPvp.busy) return false;   // #164 : jamais pendant un duel (manche ou fenêtre)
  return ![...document.querySelectorAll('[role="dialog"][aria-modal="true"]')]
    .some(d => d.id !== 'whatsnew-recap' && !d.hidden && d.getClientRects().length > 0);
}

// ── Fiche de retour des Diglings (#259) ──
/** S'ouvre seule sur Dig, Quotidien ou la carte du village, au même moment calme que « Quoi de neuf ? » : ni Rage, ni duel, ni épreuve, ni geste en cours, ni autre fenêtre. */
function _tripsCanOpen() {
  if (!(isViewActive('dig') || isViewActive('daily') || (isViewActive('village') && DigVillage.backDepth() === 0))) return false;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return false;
  return _whatsNewCanShow() && !(typeof DigNews !== 'undefined' && DigNews.isRecapOpen && DigNews.isRecapOpen());
}
/** Écrans déjà ouverts : stocks, Diglings et village relus après une récolte faite dans la fiche. */
function _tripsCollected() {
  if (isViewActive('daily')) DigDailyHub.load(true);   // #267
  if (typeof DigMonuments !== 'undefined' && DigMonuments.load) DigMonuments.load();
  if (typeof DigCreatures !== 'undefined' && DigCreatures.available()) DigCreatures.reload();
  if (typeof DigVillage !== 'undefined') DigVillage.reload().catch(() => {});
}

/** Bouton « Ouvrir » d'une nouveauté : l'écran du jeu concerné (liste fermée côté serveur). */
function _whatsNewGo(link, opts = {}) {
  if (link === 'friends') { if (typeof DigFriends !== 'undefined') DigFriends.open(); return; }   // #247
  if (link === 'skills') { if (typeof DigSkills !== 'undefined') DigSkills.open(); return; }   // #160
  if (link === 'brotherhood') { if (typeof DigBrotherhood !== 'undefined') DigBrotherhood.open(); return; }   // #248
  if (link === 'building') { if (typeof DigVillage !== 'undefined') DigVillage.goToBuilding(opts.id); return; }   // #191 : l'incubateur concerné
  if (link === 'news') { DigNews.open(); return; }
  if (link === 'help') { if (typeof DigHelp !== 'undefined') DigHelp.open(); return; }
  if (link === 'village') { if (typeof DigVillage !== 'undefined' && DigVillage.isAllowed()) switchView('village'); return; }
  if (link === 'chests') { _openShopTab('chests'); return; }   // #155 : coffres dans la Boutique
  // #164 : liens directs vers un sous-écran de Collection (repli : Collection si l'onglet n'est pas ouvert à ce compte)
  const INV_SUB = { inventory: 'inv', monuments: 'mon', eggs: 'egg' };
  if (link === 'monuments' && typeof DigVillage !== 'undefined' && DigVillage.openMonuments('mon')) return;   // #210 : dans le village (repli : Collection)
  if (link in INV_SUB) {
    switchView('collection');
    if (_invAccess.inventory) { _invTabNext = INV_SUB[link]; _setCollectionTab('inventory', { focus: true }); }
    return;
  }
  if (link === 'creatures') { _openCreatureSheet(null); return; }   // #192 : onglet Diglings de Collection
  if (link === 'grimoire') { _openGrimoire(); return; }   // #292 : onglet fermé à ce compte → Semaine
  if (link === 'trades') {
    switchView('collection');
    if (_tradesAccess.allowed) _setCollectionTab('trades', { focus: true });
    return;
  }
  if (['dig', 'upgrades', 'collection', 'daily', 'shop', 'season', 'profile', 'settings'].includes(link)) switchView(link);
}

function _whatsNewAfterLogin() { if (_account) DigNews.checkRecap(); }

/** Après un bloc cassé : invitation vérifiée après le rappel d'inscription (700 ms), jamais au milieu d'un clic. */
function _installPromptSoon() {
  if (_installTimer) return;
  _installTimer = setTimeout(() => {
    _installTimer = null;
    DigInstall.onBlock(GameState.stats.blocksDestroyed);
  }, 1200);
}

/** « Je m'inscris et je garde ma progression » : le formulaire d'inscription habituel (Paramètres → Compte). */
function _openRegisterForm() {
  Save.save();
  _accountTab = 'register';
  switchView('settings');
  if (isViewActive('settings')) renderSettings();
  setTimeout(() => {
    const el = document.getElementById('acc-username');
    if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }
  }, 60);
}

/**
 * Envoie la partie invitée au compte connecté (qui n'a pas encore de sauvegarde).
 * @returns {Promise<'saved'|'adopted'|'fresh'|'retry'|'locked'>}
 *   saved = transfert confirmé ; adopted = le compte avait déjà une partie (reprise, copie invitée gardée) ;
 *   fresh = partie invitée refusée (le compte démarre, copie gardée) ; retry = réseau, nouvel essai plus tard.
 */
async function _transferGuest(local) {
  const backup = DigGuest.snapshot(local);
  const values = DigGuest.values(local);
  let res = null;
  try { res = await _apiFetch('POST', '/api/me/guest-transfer', { data: local, transferId: backup.transferId, controllerId: _tabId }); }
  catch (_) { res = null; }
  if (res?.ok && res.data?.save) {
    _applyCloudSave(res.data.save);
    DigGuest.clearBackup();
    _guestOutcome = { kind: 'saved', values: DigGuest.values(res.data.save.data) };
    NotifLog.add({ icon: '✅', type: 'success', text: t('guest.saved_title') });
    return 'saved';
  }
  if (res?.status === 409 && res.data?.code === 'account_has_save') {
    // Une partie est apparue sur ce compte entre-temps (autre appareil) : elle est reprise, l'invitée reste en copie
    const r = await _apiFetch('GET', '/api/me/save').catch(() => null);
    if (!r?.ok || !r.data?.save) { _guestOutcome = { kind: 'retry', values }; return 'retry'; }
    _applyCloudSave(r.data.save);
    _guestOutcome = { kind: 'kept', values };
    return 'adopted';
  }
  if (res?.status === 400 && res.data?.code === 'guest_save_invalid') {
    Save.purge();
    _refreshAllAfterReset();
    _guestOutcome = { kind: 'failed', values };
    NotifLog.add({ icon: '⚠️', type: 'warning', text: t('guest.failed_title') });
    return 'fresh';
  }
  if (res?.status === 409 && res.data?.notController) { _lockPlay(res.data.adminReset ? 'reset' : 'device'); return 'locked'; }
  _guestOutcome = { kind: 'retry', values };
  return 'retry';
}

/** Réseau ou serveur indisponible : nouvel essai (même transferId), la partie continue dans le navigateur. */
function _scheduleGuestRetry() {
  if (_guestRetryTimer) return;
  _guestRetryTimer = setTimeout(async () => {
    _guestRetryTimer = null;
    if (!_account || _cloudReady) return;
    await _syncAfterLogin(false);
    _showGuestOutcome(true);
  }, 30_000);
}

/**
 * Annonce le résultat du transfert (une seule fois). `quietRetry` : pas de nouveau message pour un
 * nouvel échec réseau pendant les essais automatiques. Retourne true si un message a été affiché.
 */
function _showGuestOutcome(quietRetry = false) {
  const o = _guestOutcome;
  _guestOutcome = null;
  if (!o) return false;
  if (o.kind === 'retry') {
    if (quietRetry) return false;
    showAchievement('⏳', t('guest.retry_toast'), 'warning');
    NotifLog.add({ icon: '⏳', type: 'warning', text: t('guest.retry_toast') });
    return true;
  }
  DigGuest.show(o.kind, o.values);
  return true;
}

/** Déconnexion : la partie invitée gardée sur l'appareil (connexion à un compte déjà joué, refus) est reprise. */
function _restoreGuestBackup() {
  const b = DigGuest.backup();
  if (!b) return false;
  if (!Save.loadFromData(JSON.parse(JSON.stringify(b.data)))) return false;
  Relics.applyBonuses();
  Save.writeLocal(b.data.lastSaveTime ?? Date.now());
  DigGuest.clearBackup();
  return true;
}

/**
 * Synchronise avec le cloud après login/register ou restauration de session.
 * @param {boolean} forceCloud  true = connexion explicite → toujours appliquer le cloud.
 *                              false = restauration de session → comparer les révisions.
 */
async function _syncAfterLogin(forceCloud = false) {
  _cloudReady = false;
  if (_account?.qa && (await _loadQaReset())?.onAccount(_account, _getCloudMeta()?.userId ?? null)) return new Promise(() => {});   // #270 : la page se recharge
  try {
    // Cette page prend la main sur le compte (#35) : les autres onglets et appareils
    // cessent de miner. La réponse contient la sauvegarde serveur à reprendre.
    let claimed = null;
    try { claimed = await _apiFetch('POST', '/api/me/play/claim', { controllerId: _tabId }); } catch (_) {}
    if (claimed?.data?.offlineMaterials) _showOfflineMaterials(claimed.data.offlineMaterials);   // Auto-Dig pendant l'absence (#132)
    const { ok, data } = claimed?.ok ? claimed : await _apiFetch('GET', '/api/me/save');
    if (!ok || !_account || Save.disabled) return;

    const cloud = data.save;
    const meta  = _getCloudMeta();
    let adopt = false;

    if (cloud) {
      const revision = cloud.revision ?? cloud.version;
      if (forceCloud) {
        adopt = true;
      } else if (meta && meta.userId === _account.id) {
        // La save locale continue la révision `meta.revision` de ce compte :
        // si le serveur a avancé depuis (autre appareil, reset admin), il gagne.
        adopt = revision !== meta.revision;
      } else if (meta) {
        adopt = true; // save locale d'un autre compte
      } else {
        // Save locale sans révision (avant #18) : comparaison des dates, comme avant
        const localRaw  = localStorage.getItem(Save.KEY);
        const localTime = localRaw ? (JSON.parse(localRaw)?.lastSaveTime ?? 0) : 0;
        adopt = (cloud.data?.lastSaveTime ?? 0) > localTime;
        if (!adopt) _setCloudMeta(revision);
      }
      if (adopt) {
        // Connexion depuis une partie invitée (#95) : jamais mélangée au compte ni effacée — copie
        // gardée sur l'appareil (reprise à la déconnexion) et fenêtre d'explication.
        if (forceCloud && !meta) {
          const local = _localSaveData();
          if (DigGuest.hasProgress(local)) { DigGuest.snapshot(local); _guestOutcome = { kind: 'kept', values: DigGuest.values(local) }; }
        }
        _applyCloudSave(cloud);
        _tutoCloudAdopted = true;   // compte déjà joué ailleurs : pas de tutoriel proposé (#79)
        // Reprise silencieuse (autre appareil, « Jouer ici ») : gardée dans l'historique (#26)
        if (!forceCloud) NotifLog.add({ icon: '☁️', type: 'info', text: t('notif.cloud_resumed') });
      }
    } else {
      // Save locale d'un AUTRE compte (session expirée, compte de test supprimé #90) : elle ne
      // passe jamais à un nouveau compte, qui part de zéro. Une partie d'invité (sans compte) reste reprise.
      let moved = null;
      if (meta && meta.userId !== _account.id) { Save.purge(); _refreshAllAfterReset(); }
      // Partie invitée (#95) : transfert contrôlé par le serveur (une fois, journalisé, sans point
      // classé rétroactif), jamais glissée dans une sauvegarde ordinaire
      else if (!meta && DigGuest.hasProgress(_localSaveData())) moved = await _transferGuest(_localSaveData());
      if (moved === 'retry' || moved === 'locked') {   // rien n'est envoyé tant que le transfert n'est pas confirmé
        if (moved === 'retry') _scheduleGuestRetry();
        return;
      }
      if (moved === 'saved' || moved === 'adopted') adopt = true;   // la partie du compte est celle du serveur
      else _clearCloudMeta(); // aucune sauvegarde cloud : la save locale devient celle du compte
    }
    _hasShownGuestWarning = true; // connecté → plus besoin d'avertir
    _cloudReady = true;
    if (!adopt) {
      // Local plus récent (ou pas de cloud) → pousser ; état vierge écrit si aucune save locale
      if (!localStorage.getItem(Save.KEY)) Save.writeLocal();
      await _syncToCloud();
    }
    DigDailyHub.onAccount();   // #267
    DigWeekly.onAccount();   // missions de la semaine (#217)
    _loadLiveMissions(true);   // missions du serveur (#68) si le drapeau est actif pour ce compte
    _rageUnknownUntil = Date.now() + RAGE_UNKNOWN_MAX_MS;   // #120 : F5 pendant une Rage → les fenêtres attendent son état
    _restoreCollectionDiscoveries();
    if (typeof AntibotGate !== 'undefined') AntibotGate.refresh();     // vérification anti-bot en attente (#25 lot C : F5, autre appareil)
    _loadPendingDiscoveries();   // souvenirs d'événement découverts mais pas encore vus (#56 : F5, coupure, autre appareil)
    _loadSouvenirBonuses();      // bonus des souvenirs possédés (#81)
    _creatureDiscoveries();      // œuf fossilisé réel pas encore vu (#135) : fenêtre de découverte
    _loadWeeklyTrophies();       // trophées de collection complète (#100) : fragments en attente, fenêtre unique
    _loadReferral();             // parrainage (#99) : fragments crédités en attente de versement
    _loadFestive();              // décembre festif (#103) : bloc festif en attente (F5, autre appareil)
    if (typeof DigChallenges !== 'undefined') DigChallenges.onAccount(_account);   // Épreuves (#159)
    if (typeof DigPvp !== 'undefined') DigPvp.onAccount(_account);   // duels PvP (#126) : invisible si le serveur ne l'ouvre pas
    if (typeof DigDiscover !== 'undefined') DigDiscover.onAccount(_account);   // points « nouveau » (#164)
    if (typeof DigCompanies !== 'undefined') DigCompanies.onAccount(_account);   // Compagnies (#82) : invisible si OFF
    const opened = [];
    if (typeof DigVillage !== 'undefined') opened.push(DigVillage.onAccount(_account));   // Mon village (#136) : onglet seulement si le serveur l'ouvre
    opened.push(_loadInventoryAccess());      // onglet 🎒 Inventaire (#132) : seulement si le serveur l'ouvre à ce compte
    if (typeof DigPush !== 'undefined') Promise.allSettled(opened).then(() => DigPush.onAccount());   // #209 : écran demandé par une notification, une fois ses accès connus
    if (_tutoBooted) DigTutorial.onAccount(_account, { fresh: _tutoIsFresh() });   // l'état du tutoriel suit le compte (#79)
  } catch (_) { /* silencieux */ }
}

// ── Onglet unique (#18) ───────────────────────────────────────────────────────
// Deux onglets du même navigateur partagent la même save locale : le dernier ouvert
// prend la main, les autres cessent d'écrire et affichent un écran « Jouer ici ».

const ACTIVE_TAB_KEY = 'dig_active_tab';
const _tabId = Math.random().toString(36).slice(2) + Date.now().toString(36);

function _claimActiveTab() {
  try { localStorage.setItem(ACTIVE_TAB_KEY, `${_tabId}:${Date.now()}`); } catch (_) {}
}

function _onStorageEvent(e) {
  if (e.key !== ACTIVE_TAB_KEY || !e.newValue || Save.disabled) return;
  if (e.newValue.split(':')[0] === _tabId) return;
  _lockPlay('tab');
}

/**
 * Cette page perd la main (autre onglet de ce navigateur, ou autre appareil — #35) : plus de
 * clics, plus d'Auto-Dig, plus aucune écriture (ni locale, ni cloud). Le compte reste connecté ;
 * « Jouer ici » recharge la page, qui reprend la main et la progression du serveur.
 */
let _lockedReason = null;
function _lockPlay(reason) {
  if (Save.disabled && _lockedReason === reason) return;   // déjà en lecture seule pour la même raison (#150 : pas de doublon)
  _lockedReason = reason;
  clearTimeout(_cloudTimer);
  _cloudTimer = null;
  Save.disabled = true;
  // 'reset' : un reset ou une restauration admin (#75) a repris la main — rechargement obligatoire
  const key = reason === 'reset' ? 'admin_reset' : reason === 'device' ? 'device_inactive' : 'tab_inactive';
  const icon = reason === 'reset' ? '🔄' : reason === 'device' ? '📱' : '🗂️';
  const qaTxt = reason === 'reset' && _account?.qa && typeof DigQaReset !== 'undefined' ? DigQaReset : null;   // #270 : remise à zéro par le compte lui-même
  NotifLog.add({ icon, type: 'warning', text: qaTxt ? qaTxt.tr('other_title') : t(`ui.${key}_title`) });
  const modal = document.getElementById('tab-inactive-modal');
  if (!modal) return;
  document.getElementById('tab-inactive-icon').textContent = icon;
  document.getElementById('tab-inactive-title').textContent = qaTxt ? qaTxt.tr('other_title') : t(`ui.${key}_title`);
  document.getElementById('tab-inactive-text').textContent  = qaTxt ? qaTxt.tr('other_text') : t(`ui.${key}_text`);
  // Autre appareil (#150) : reprise explicite et immédiate, sans attendre l'expiration ni l'autre appareil
  const btn = document.getElementById('btn-tab-play-here');
  if (btn) btn.textContent = t(reason === 'device' ? 'ui.btn_resume_here' : 'ui.btn_play_here');
  modal.hidden = false;
}

// ── Session de jeu unique entre appareils (#35) ──────────────────────────────
// Le serveur ne connaît qu'un contrôleur par compte (la dernière page qui a pris la main).
// Le contrôleur actif signale sa présence ; une page qui a perdu la main l'apprend au plus
// tard au signal suivant (ou dès sa sauvegarde refusée) et se verrouille. Si plus personne ne
// joue (bail expiré : onglet fermé, appareil éteint), elle reprend la main d'elle-même et relit
// la sauvegarde serveur avant de continuer.

const PLAY_HEARTBEAT_MS = 15_000;
let _heartbeatBusy = false;

async function _playHeartbeat(force = false) {
  if (_heartbeatBusy || !_account || !_cloudReady || Save.disabled) return;
  if (!force && document.visibilityState !== 'visible') return;
  _heartbeatBusy = true;
  try {
    const { ok, data } = await _apiFetch('POST', '/api/me/play/heartbeat', { controllerId: _tabId });
    if (!ok || data.active || Save.disabled) return;
    if (data.adminReset) { _lockPlay('reset'); return; }
    // Page évincée par une reprise ailleurs (#150) : jamais de reprise automatique (canResume faux côté serveur)
    if (data.canResume && !data.displaced) {
      const claim = await _apiFetch('POST', '/api/me/play/claim', { controllerId: _tabId, onlyIfFree: true });
      if (claim.ok) { if (claim.data?.offlineMaterials) _showOfflineMaterials(claim.data.offlineMaterials); await _syncAfterLogin(false); return; }
    }
    _lockPlay('device');
  } catch (_) { /* réseau indisponible : le serveur refusera de toute façon les écritures */ }
  finally { _heartbeatBusy = false; }
}

// ── Saisons ───────────────────────────────────────────────────────────────────

/** Applique le reset de début de saison (côté client). */
function _applySeasonReset(newSeasonId, gemsCap, seasonLabel = null, curve = 0) {
  GameState.coins           = 0;
  GameState.gems            = Math.min(GameState.gems, gemsCap);
  GameState.coinBoost       = { multiplier: 1, expiresAt: 0 };
  DailyMissions.rebase('depth', 1);   // garde la progression du jour (B11)
  GameState.depth           = 1;
  GameState.pickaxeLevel    = 1;
  GameState.damage          = 1;
  GameState.lotClaims        = [];
  GameState.lootClaims       = [];
  GameState.treasureClaims   = [];
  GameState.upgrades         = { luck: 0, bag: 0, treasure: 0, autodig: 0, fragment_shop: 0, block_reroll: 0 };
  GameState.shopChestsBought = { simple: 0, rare: 0, antique: 0 };
  GameState.seasonStats      = { seasonId: newSeasonId, curve, maxDepth: 0, manualBlocks: 0, handFinalBlocks: 0, handFinalByType: {}, manualByType: {}, autoBlocks: 0, manualClicks: 0, suspiciousScore: 0, suspiciousBlocks: 0, suspiciousValidBlocks: 0, fastManualBlocks: 0, fastOnlyBlocks: 0, throttledHits: 0, regularityScore: 0, isActive: false };
  _clickTimestamps.length   = 0;   // reset du buffer d'intervalles
  _clickLog.length          = 0;   // reset du buffer CPS
  // Recalcule damage = pickaxeLevel (1) + relicBonuses.damageFlat (permanent)
  // et recompute tous les relicBonuses depuis GameState.relics (inchangé).
  Relics.applyBonuses();
  Save.save();
  renderStats();
  renderUpgrades();
  renderShopChests();
  renderBoostBanner();
  blockAnimating = false;
  Blocks.spawn(GameState.depth);
  renderBlock();
  showAchievement('🏆', seasonLabel ? t('season.new_season_named', { name: seasonLabel }) : t('season.new_season'));
}

/** Paramètres économiques de l'admin (#20) : redessine ce qui affiche un coût ou un gain. */
function _applyServerEconomy(eco) {
  if (!Balance.applyEconomy(eco)) return;
  renderUpgrades();
  renderShopChests();
  if (!blockAnimating) renderBlock();   // gain affiché du bloc courant
}

/** Rotation : nouvelle synchronisation ~1 min après la fin (le planificateur passe chaque minute). */
let _seasonEndTimer = null;
function _scheduleSeasonEndPoll(diffMs) {
  if (_seasonEndTimer) clearTimeout(_seasonEndTimer);
  _seasonEndTimer = null;
  if (!(diffMs > -60_000) || diffMs > 6 * 3_600_000) return;
  _seasonEndTimer = setTimeout(() => {
    _seasonEndTimer = null;
    _pollSeason().then(() => { if (isViewActive('season')) _openSeasonView(); });
  }, Math.max(0, diffMs) + 75_000);
}

/** Polling toutes les 5 min : détecte un changement de saison. */
async function _pollSeason() {
  _refreshPickaxeConfig();   // compte connecté ou déconnecté : configuration de ce joueur (#71)
  try {
    const { ok, data } = await _apiFetch('GET', '/api/seasons/current');
    if (!ok || !data.season) return;
    _seasonCpsLimit = data.config?.cpsLimit ?? 8;
    _manualBlockRule = data.config?.manualBlockRule === 'any_hit' ? 'any_hit' : 'last_hit';
    _applyHitLimits(data.config);
    _applyServerEconomy(data.config?.economy);
    DigGuest.configure(data.config?.guestReminder);   // rappel d'inscription des invités (#95)
    DigInstall.configure(data.config?.installPrompt);  // invitation « Installer Dig » (#96)
    const curve = data.config?.miningCurve === 1 ? 1 : 0;   // #266 : courbe des PV, la même pour toute la saison
    if (data.season.id !== GameState.seasonStats.seasonId && GameState.seasonStats.seasonId !== 0) {
      // Nouvelle saison : sa collection de la semaine n'apparaît au catalogue qu'à sa création (#39)
      Collection.fetchCatalog(() => { if (isViewActive('collection')) renderCollection(); });
      _applySeasonReset(data.season.id, data.config?.gemsCap ?? 100, _seasonFullName(data.season.name, data.season.theme), curve);
    } else if (GameState.seasonStats.seasonId === 0 && data.season.id) {
      // Premier sync : on enregistre juste l'ID sans reset
      GameState.seasonStats.seasonId = data.season.id;
    }
    GameState.seasonStats.curve = curve;   // le bloc déjà commencé garde ses PV
    GameState.materialYields = data.config?.materialYields ?? null;   // #288 : matériaux par bloc, affichage seulement (le serveur les crédite)
    if (isViewActive('season')) renderSeasonView(data);
    else _updateSeasonNavDot(data.next);
  } catch (err) { console.warn('[saison] synchronisation impossible', err); }
}

// ── Rendu vue Saison (refonte compacte #117) ─────────────────────────────────
// En-tête court : « Saison 49 · <thème réel> », « ⏳ Fin dans … » (date exacte au toucher), lien vers la
// collection de la semaine. Puis trois onglets légers « Classement | Récompenses | Historique » : UN seul
// panneau rendu à la fois (les autres ne sont pas dans le DOM), jamais des ancres. Classement par défaut :
// rang + ligue sur une ligne, classement paginé (fiche publique #107 au toucher), puis trois lignes courtes
// (points, prochaine saison telle que servie par le serveur, « Comprendre les saisons »). Règles dans une
// sous-vue. Retour Android / Échap : un niveau plus haut (règles → onglet → Classement).
// Lecture seule : aucune écriture, aucun changement de règle, de barème, de classement ni de saison.

const SEASON_TABS = ['ranking', 'rewards', 'history'];
// Pictogrammes d'interface remplaçables depuis l'atelier (#67) : emoji d'origine sans image appliquée
const SEASON_TAB_ICONS = { ranking: 'saison', rewards: 'points_recompense', history: 'saison_resultat' };
let _seasTab = 'ranking';
let _seasView = 'official';     // 'official' : classement de la saison (par défaut) ; 'palmares' : records par activité (#250, palmares.js)
let _seasSub = null;            // 'rules' : sous-vue « Comprendre les saisons »
let _seasData = null;           // dernière réponse de GET /api/seasons/current
let _seasLb = null;             // { seasonId, rows, page, totalPages, total, state }
let _seasLbBusy = false;
const SEASON_LB_FIRST = 10;     // lignes montrées d'abord : le reste par « Voir les suivants » (pas un simple podium)
let _seasLbLimit = SEASON_LB_FIRST;
let _seasEndsOpen = false;      // date exacte de fin affichée
let _seasNextOpen = false;      // détails de la saison suivante dépliés
let _seasUncOpen = false;       // détail des blocs non comptés déplié (#118)
let _seasArch = null;           // archives : { rows, page, totalPages, total, state }
let _seasArchBusy = false;
const _seasArchOpen = new Set();       // saisons archivées dépliées (identifiant)
const _seasArchDetail = new Map();     // identifiant → { state: 'loading'|'ok'|'none'|'error', data }
const _seasYears = new Map();          // année → dépliée (true/false) ; la plus récente l'est par défaut

/** « Saison 49-2026 » → « Saison 49 » (année dans les dates) ; « Saison 44-2026 · 2 » → « Saison 44 · 2 ». */
function _seasonShortName(name) {
  const m = /^Saison (\d+)-\d{4}( · \d+)?$/.exec(String(name ?? ''));
  return m ? t('season.short_name', { n: m[1] }) + (m[2] ?? '') : String(name ?? '');
}

/** « Fin dans 2j 4h » / « Fin dans 9h 10min » (dernières 24 h, fin exceptionnelle #44). */
function _seasonEndsIn(diffMs) {
  const d = Math.max(0, Math.floor(diffMs / 86_400_000));
  const h = Math.max(0, Math.floor((diffMs % 86_400_000) / 3_600_000));
  const m = Math.max(0, Math.floor((diffMs % 3_600_000) / 60_000));
  return d ? t('season.ends_in', { d, h }) : t('season.ends_in_hm', { h, m });
}

/**
 * @param {object} apiData    Réponse de GET /api/seasons/current
 * @param {object} [lbData]   Classement déjà chargé (actualisation : pas d'écran de chargement)
 */
function renderSeasonView(apiData, lbData) {
  const el = document.getElementById('view-season');
  if (!el) return;

  if (!apiData) {
    el.innerHTML = `<div class="view-title-bar"><span>${t('season.title')}</span>${DigHelp.tipHtml('season')}</div>
      <p class="season-loading">${t('season.loading')}</p>`;
    return;
  }

  _seasData = apiData;
  const { season } = apiData;
  if (lbData) _setSeasonLb(season.id, lbData);
  else if (_seasLb && _seasLb.seasonId !== season.id) _seasLb = null;

  const endDate = new Date(String(season.endAt).replace(' ', 'T') + (season.endAt.includes('Z') ? '' : 'Z'));
  const diffMs  = endDate - Date.now();
  _scheduleSeasonEndPoll(diffMs);
  const endsAt  = escapeHtml(endDate.toLocaleString(I18n.getCurrent(), { dateStyle: 'full', timeStyle: 'short' }));

  const themeName = season.theme ? _loc(season.theme.names) : '';
  const icon  = season.theme?.icon ? `<span class="season-title-icon" aria-hidden="true">${UiIcons.html('saison_theme', season.theme.icon)}</span> ` : '';
  const title = escapeHtml(_seasonShortName(season.name)) + (themeName ? ` · ${escapeHtml(themeName)}` : '');
  // Collection de la semaine (#39) : un lien, jamais son thème ni son nombre d'objets répétés ici
  const col = season.collection
    ? `<button type="button" class="season-chip" data-season-collection>${escapeHtml(season.collection.icon || '📖')} ${t('season.see_collection')} ›</button>` : '';

  const scrollTop = el.scrollTop;
  // #250 : choix « Saison officielle | Palmarès » ; un seul des deux est dans la page
  const canPal = apiData.config?.palmares === true && typeof DigPalmares !== 'undefined';
  if (!canPal) _seasView = 'official';
  const viewSwitch = canPal ? DigPalmares.switchHtml(_seasView) : '';
  if (!el.dataset.bound) {
    el.dataset.bound = '1';
    el.addEventListener('click', _onSeasonClick);
    el.addEventListener('keydown', _onSeasonKey);
    el.addEventListener('toggle', _onSeasonToggle, true);   // années des archives : état gardé au re-rendu
  }
  if (_seasView === 'palmares') {
    if (document.getElementById('season-palmares')) { DigPalmares.refresh(); return; }   // déjà affichés : rien à redessiner
    el.innerHTML = `${viewSwitch}<div class="pal" id="season-palmares"></div>`;
    DigPalmares.mount(document.getElementById('season-palmares'), _apiFetch);
    return;
  }
  el.innerHTML = `${viewSwitch}
    <div class="view-title-bar season-title-bar"><span class="season-title" title="${escapeHtml(season.name)}">${icon}${title}</span>${DigHelp.tipHtml('season')}</div>
    <div class="season-meta">
      <button type="button" class="season-chip season-ends" data-season-ends aria-expanded="${_seasEndsOpen}" aria-controls="season-ends-at"><span aria-hidden="true">⏳</span> ${_seasonEndsIn(diffMs)}</button>
      ${col}
      <span class="season-co-slot" id="season-co-slot"></span>
    </div>
    <p class="season-ends-at" id="season-ends-at"${_seasEndsOpen ? '' : ' hidden'}>${t('season.ends_at', { date: endsAt })}</p>
    ${_seasonTabsHtml()}
    <div class="season-panel" id="season-panel" role="tabpanel" aria-labelledby="season-tab-${_seasTab}">${_seasonPanelHtml()}</div>`;
  el.scrollTop = scrollTop;
  if (canPal && typeof DigDiscover !== 'undefined') DigDiscover.render();
  _markSeasonAnnouncementSeen(apiData.next);
  // #155 : Compagnies accessibles depuis Saison (bouton 👥 de la ligne du haut, visible sur les trois onglets)
  if (typeof DigCompanies !== 'undefined') DigCompanies.mountEntry(document.getElementById('season-co-slot'));
  _afterSeasonPanel();
}

function _seasonTabsHtml() {
  return `<div class="coll-tabs season-tabs" id="season-tabs" role="tablist" aria-label="${escapeHtml(t('season.tabs_aria'))}">${SEASON_TABS.map(k =>
    `<button type="button" class="coll-tab${k === _seasTab ? ' is-active' : ''}" role="tab" id="season-tab-${k}" data-season-tab="${k}" aria-controls="season-panel" aria-selected="${k === _seasTab}" tabindex="${k === _seasTab ? 0 : -1}">${UiIcons.lead(SEASON_TAB_ICONS[k], escapeHtml(t(`season.tab_${k}`)))}</button>`).join('')}</div>`;
}

function _seasonPanelHtml() {
  if (!_seasData) return '';
  if (_seasSub === 'rules') return _seasonRulesHtml();
  if (_seasTab === 'rewards') return `<div id="season-points">${_pointsHtml()}</div>`;
  if (_seasTab === 'history') return _seasonArchiveHtml();
  return _seasonRankingHtml();
}

/** Re-rend seulement le panneau (onglet, sous-vue, données arrivées) ; défilement gardé si demandé. */
function _renderSeasonPanel({ keepScroll = false } = {}) {
  const el = document.getElementById('view-season');
  const panel = document.getElementById('season-panel');
  if (!el || !panel) return;
  const st = el.scrollTop;
  panel.setAttribute('aria-labelledby', `season-tab-${_seasTab}`);
  panel.innerHTML = _seasonPanelHtml();
  if (keepScroll) el.scrollTop = st;
  _afterSeasonPanel();
}

/** Données manquantes du panneau affiché, chargées à la demande (une requête à la fois). */
function _afterSeasonPanel() {
  if (!_seasData || !isViewActive('season')) return;
  if (_seasSub) return;
  if (_seasTab === 'ranking' && !_seasLb) _loadLeaderboard(_seasData.season.id);
  if (_seasTab !== 'history' && _account && !_pointsData) _loadPoints();
  if (_seasTab === 'history' && !_seasArch) _loadSeasonArchive(1);
  if (_seasTab === 'rewards') _revealGiftShop();
}

// ── Onglet Classement ─────────────────────────────────────────────────────────

/** « 🏆 Ligue Mimosa · Rang #1/3 » : une ligne, palier seulement au-delà du premier. */
function _seasonRankTitleHtml(player) {
  const n = v => Number(v).toLocaleString(I18n.getCurrent());
  const parts = [];
  const lg = player.league;
  if (lg) parts.push(`${escapeHtml(lg.icon ?? '')} ${t('season.league_short', { name: escapeHtml(lg.name) })}`
    + (lg.level > 0 ? ` <span class="muted">· ${t('season.league_level', { n: n(lg.level + 1) })}</span>` : ''));
  const total = _seasLb?.state === 'ok' ? _seasLb.total : null;
  if (player.rank == null) parts.push(t('season.not_ranked'));
  // Le total est celui du classement général affiché : « /n » seulement quand le rang est le rang général
  else if (total && player.rank === player.rankGlobal) parts.push(`<strong>${t('season.rank_of', { n: n(player.rank), total: n(total) })}</strong>`);
  else parts.push(`<strong>${t('season.rank', { n: n(player.rank) })}</strong>`);
  return `<span aria-hidden="true">🏆</span> ${parts.join(' · ')}`;
}

/**
 * Blocs de la saison non retenus au classement (#118), compte connecté seulement. Deux sources certaines et disjointes :
 * blocs finis par une tape trop rapide (compteur du jeu) et blocs refusés par la validation (serveur, fenêtres décidées).
 * `before` : ceux comptés par une version antérieure à la règle du 26/12 (certains avaient reçu un coup valide).
 */
function _seasonUncounted() {
  const { season, player, config } = _seasData;
  if (!_account || !player?.isActive || config?.manualBlockRule !== 'any_hit' || typeof GameState === 'undefined') return null;
  const ss = GameState.seasonStats;
  const c = v => (Number.isSafeInteger(v) && v > 0 ? v : 0);
  const fast = ss && ss.seasonId === season.id ? c(ss.suspiciousBlocks) : 0;
  const before = fast ? Math.max(0, fast - c(ss.fastOnlyBlocks)) : 0;
  const refused = c(player.notValidated);
  return fast + refused > 0 ? { total: fast + refused, fast, before, refused } : null;
}

function _seasonUncountedHtml() {
  const u = _seasonUncounted();
  if (!u) return '';
  const n = v => Number(v).toLocaleString(I18n.getCurrent());
  const row = (key, v, sub = '') => `<li>${t(key)} : <strong>${n(v)}</strong>${sub}</li>`;
  return `<li><button type="button" class="season-link" data-season-uncounted aria-expanded="${_seasUncOpen}" aria-controls="season-uncounted-more"><span aria-hidden="true">⛏️</span> ${t('season.uncounted.line', { n: n(u.total) })} ›</button>
      <div class="season-next-more" id="season-uncounted-more"${_seasUncOpen ? '' : ' hidden'}>
        <p>${t('season.uncounted.rule')}</p>
        <ul class="season-info-list">
          ${u.fast ? row('season.uncounted.fast', u.fast, u.before ? ` <span class="muted">(${t('season.uncounted.before', { n: n(u.before) })})</span>` : '') : ''}
          ${u.refused ? row('season.uncounted.refused', u.refused) : ''}
        </ul>
        <p class="muted">${t('season.uncounted.auto')}</p>
      </div></li>`;
}

function _seasonRankingHtml() {
  const { player } = _seasData;
  const n = v => Number(v).toLocaleString(I18n.getCurrent());
  let head;
  if (!_account) head = `<p class="season-hint">${t('season.not_connected')}</p>`;
  else if (!player || !player.isActive) head = `<p class="season-hint">${t('season.not_active')}</p>`;
  else head = '';
  const titleHtml = _account && player?.isActive ? _seasonRankTitleHtml(player) : `<span aria-hidden="true">🏆</span> ${t('season.leaderboard')}`;

  const lb = _seasLb;
  let body;
  if (!lb) body = `<p class="season-loading">${t('season.loading')}</p>`;
  else if (lb.state === 'error') body = `<p class="season-error" role="alert">${t('season.error')}
      <button type="button" class="season-retry-btn" data-season-lb-retry>${t('season.retry')}</button></p>`;
  else {
    const shown = lb.rows.slice(0, _seasLbLimit);
    body = _leaderboardHtml({ leaderboard: shown });
    // Joueur au-delà des lignes affichées : sa ligne à la suite, sans tout dérouler
    const meRow = _account && player?.isActive && player.rankGlobal != null && shown.length
      && !shown.some(r => r.username === _account.username);
    if (meRow) body += `<div class="lb-gap" aria-hidden="true">⋯</div>` + _lbRowHtml({
      rank: player.rankGlobal, username: _account.username, userId: _account.id ?? null, pioneer: !!_account.pioneer,
      manualBlocks: player.manualBlocks, maxDepth: player.maxDepth, league: player.league });
    const left = lb.total - shown.length;
    if (left > 0 && (shown.length < lb.rows.length || lb.page < lb.totalPages)) {
      body += `<button type="button" class="season-more" data-season-lb-more${_seasLbBusy ? ' disabled' : ''}>${t('season.lb.more', { n: n(Math.min(left, 50)), total: n(lb.total) })}</button>`;
    }
  }

  // Ligne des points juste sous le rang (visible au premier écran), puis en bas : prochaine saison, règles
  let ptsLine = '';
  const links = [];
  if (_account) {
    const d = _pointsData;
    let txt = `${t('points.title')} ›`;
    if (d) {
      const pot = d.potential;
      txt = `<span aria-hidden="true">🏅</span> <strong>${t('points.pts', { n: n(d.balance) })}</strong>`
        + (pot && pot.rank && pot.points > 0 ? ` · ${t(d.mode === 'live' ? 'season.pts_possible' : 'season.pts_possible_sim', { n: n(pot.points) })}` : '')
        + ` <span class="season-link-go">${t('season.details')} ›</span>`;
    }
    ptsLine = `<button type="button" class="season-link season-pts-line" data-season-tab-go="rewards">${txt}</button>`;
  }
  const next = _seasData.next;
  if (next?.theme) {
    const date = escapeHtml(_fmtUtc(next.startAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
    const more = `<div class="season-next-more" id="season-next-more"${_seasNextOpen ? '' : ' hidden'}>
        <p class="season-next-tagline">${escapeHtml(next.theme.icon ?? '')} ${escapeHtml(_loc(next.theme.taglines))}</p>
        <p class="season-next-date">${t('season.next_starts', { date: escapeHtml(_fmtUtc(next.startAt, { dateStyle: 'full', timeStyle: 'short' })) })}</p>
        ${next.collection ? `<p class="season-next-collection">${escapeHtml(next.collection.icon ?? '')} ${t('season.next_collection', { name: escapeHtml(_loc(next.collection.names)), n: escapeHtml(next.collection.count) })}</p>` : ''}
      </div>`;
    links.push(`<li><button type="button" class="season-link" data-season-next aria-expanded="${_seasNextOpen}" aria-controls="season-next-more"><span aria-hidden="true">⏭</span> ${t('season.next_line', { date, name: escapeHtml(_loc(next.theme.names)) })}</button>${more}</li>`);
  }
  const uncounted = _seasonUncountedHtml();
  if (uncounted) links.push(uncounted);
  links.push(`<li><button type="button" class="season-link" data-season-sub="rules" id="season-rules-row">${UiIcons.lead('info', `ℹ️ ${t('season.rules.open')}`)} ›</button></li>`);

  return `
    <h3 class="season-rank-title">${titleHtml}${DigHelp.tipHtml('ranking')}</h3>
    ${head}${ptsLine}
    <div class="season-leaderboard" id="season-lb-body">${body}</div>
    <ul class="season-links">${links.join('')}</ul>`;
}

// ── Sous-vue « Comprendre les saisons » ──────────────────────────────────────
// Règles exactes du code : remise à zéro du client à la rotation (_applySeasonReset), plafond de gemmes
// envoyé par le serveur (config.gemsCap), classement figé (#29), barème des points (#33).

function _seasonRulesHtml() {
  const cap = Number(_seasData?.config?.gemsCap);
  const gems = Number.isFinite(cap) && cap >= 0 ? t('season.rules.k_gems_cap', { n: cap.toLocaleString(I18n.getCurrent()) }) : t('season.info.k_gems');
  const giftsSoon = _shopData && !_shopData.items.length;
  const end = _seasData?.season?.endAt;
  return `
    <button type="button" class="profile-link prof-sub-back" data-season-sub-back>‹ ${t('season.title')}</button>
    <h3 class="season-rules-title">${t('season.rules.title')}</h3>
    <p class="season-rules-intro">${t('season.rules.intro')}</p>
    <section class="season-rules-sec season-info-col-reset">
      <h4 class="season-info-col-title">${t('season.info.reset_title')}</h4>
      <ul class="season-info-list">
        <li>${UiIcons.html('pieces', '💰')} ${t('season.info.r_coins')}</li>
        <li>⛏ ${t('season.info.r_depth')}</li>
        <li>⬆ ${t('season.rules.r_upgrades')}</li>
        <li>${UiIcons.html('boost', '⚡')} ${t('season.rules.r_boosts')}</li>
        <li>${UiIcons.html('saison', '🏆')} ${t('season.info.r_rank')}</li>
      </ul>
    </section>
    <section class="season-rules-sec season-info-col-kept">
      <h4 class="season-info-col-title">${t('season.info.kept_title')}</h4>
      <ul class="season-info-list">
        <li>${UiIcons.html('gemmes', '💎')} ${gems}</li>
        <li>${UiIcons.html('fragments', '🔮')} ${t('season.info.k_frags')}</li>
        <li>${UiIcons.html('reliques', '✨')} ${t('season.info.k_relics')}</li>
        <li>🎁 ${t('season.info.k_bonuses')}</li>
        <li>📖 ${t('season.rules.k_collections')}</li>
        <li>${UiIcons.html('points_recompense', '🏅')} ${t('season.info.k_points')}</li>
      </ul>
    </section>
    <section class="season-rules-sec">
      <h4 class="season-info-col-title">${t('season.merit.title')}</h4>
      <ul class="season-info-list season-merit-list">
        <li>${t('season.merit.join')}</li>
        <li>${t('season.merit.order')}</li>
        <li>${t('season.rules.depth')}</li>
        <li>${t(_seasData?.config?.leagueMode === 'single' ? 'season.league_hint_single' : 'season.league_hint')}${DigHelp.tipHtml('leagues')}</li>
        ${end ? `<li>${t('season.merit.freeze', { date: escapeHtml(_fmtUtc(end, { dateStyle: 'medium', timeStyle: 'short' })) })}</li>` : ''}
      </ul>
    </section>
    <section class="season-rules-sec">
      <h4 class="season-info-col-title">${t('season.rules.rewards_title')}</h4>
      <ul class="season-info-list">
        <li>${t('season.merit.points')}</li>
        <li>${t('points.rules_short')}</li>
        ${giftsSoon ? `<li>🎁 ${t('giftshop.soon')}</li>` : ''}
      </ul>
    </section>`;
}

// ── Onglet Historique : archives compactes, détail au toucher ────────────────

async function _loadSeasonArchive(page) {
  if (_seasArchBusy) return;
  _seasArchBusy = true;
  if (!_seasArch) _seasArch = { rows: [], page: 0, totalPages: 1, total: 0, state: 'loading' };
  try {
    const { ok, data } = await _apiFetch('GET', `/api/seasons/archive?page=${encodeURIComponent(page)}`);
    if (ok && Array.isArray(data?.seasons)) {
      const known = new Set(_seasArch.rows.map(r => r.id));
      _seasArch = { rows: _seasArch.rows.concat(data.seasons.filter(s => !known.has(s.id))), page: data.page, totalPages: data.totalPages, total: data.total, state: 'ok' };
    } else _seasArch = { ..._seasArch, state: 'error' };
  } catch (_) { _seasArch = { ..._seasArch, state: 'error' }; }
  finally { _seasArchBusy = false; }
  if (isViewActive('season') && _seasTab === 'history' && !_seasSub) _renderSeasonPanel({ keepScroll: true });
}

async function _loadSeasonStandings(seasonId) {
  _seasArchDetail.set(seasonId, { state: 'loading' });
  let v;
  try {
    const res = await _apiFetch('GET', `/api/seasons/${encodeURIComponent(seasonId)}/standings`);
    v = res.ok ? { state: 'ok', data: res.data } : res.status === 404 ? { state: 'none' } : { state: 'error' };
  } catch (_) { v = { state: 'error' }; }
  _seasArchDetail.set(seasonId, v);
  if (isViewActive('season') && _seasTab === 'history' && !_seasSub) _renderSeasonPanel({ keepScroll: true });
}

/** Année d'une saison archivée : celle de sa fin, en heure locale. */
function _archYear(s) {
  const d = new Date(String(s.endAt ?? '').replace(' ', 'T') + 'Z');
  return isNaN(d) ? '' : String(d.getFullYear());
}

/** « 23 – 29 nov. » (même mois) / « 26 oct. – 1 nov. » ; heure ajoutée si la saison a duré moins d'une semaine. */
function _archDates(s) {
  const lang = I18n.getCurrent();
  const p = v => new Date(String(v ?? '').replace(' ', 'T') + 'Z');
  const a = p(s.startAt), b = p(s.endAt);
  if (isNaN(a) || isNaN(b)) return '';
  const short = (b - a) < 6 * 86_400_000;   // clôture exceptionnelle (#44) : heures visibles
  const o = short ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' };
  return `${a.toLocaleString(lang, o)} – ${b.toLocaleString(lang, o)}`;
}

function _archRowHtml(s) {
  const n = v => Number(v).toLocaleString(I18n.getCurrent());
  const open = _seasArchOpen.has(s.id);
  const theme = s.theme ? ` · ${escapeHtml(s.theme.icon ?? '')} ${escapeHtml(_loc(s.theme.names))}` : '';
  // Place officielle : seulement depuis le classement figé (aucune place inventée)
  const place = s.me && s.me.eligible && s.me.rank != null && s.eligible
    ? `<span class="season-arch-place">${t('season.arch.place', { rank: n(s.me.rank), n: n(s.eligible) })}</span>` : '';
  return `<li class="season-arch-item">
    <button type="button" class="season-arch-row" data-season-arch="${escapeHtml(s.id)}" aria-expanded="${open}"${open ? ` aria-controls="season-arch-${escapeHtml(s.id)}"` : ''}>
      <span class="season-arch-name"><strong>${escapeHtml(_seasonShortName(s.name))}</strong>${theme}</span>
      <span class="season-arch-date">${escapeHtml(_archDates(s))}</span>
      ${place}
    </button>
    ${open ? `<div class="season-arch-detail" id="season-arch-${escapeHtml(s.id)}">${_archDetailHtml(s)}</div>` : ''}
  </li>`;
}

function _archDetailHtml(s) {
  const v = _seasArchDetail.get(s.id);
  if (!v || v.state === 'loading') return `<p class="season-loading">${t('season.loading')}</p>`;
  if (v.state === 'none') return `<p class="points-note">${t('season.arch.no_snapshot')}</p>`;
  if (v.state === 'error') return `<p class="season-error" role="alert">${t('season.error')}
    <button type="button" class="season-retry-btn" data-season-arch="${escapeHtml(s.id)}" data-season-arch-retry>${t('season.retry')}</button></p>`;
  return _standingsDetailHtml(v.data);
}

function _seasonArchiveHtml() {
  const a = _seasArch;
  if (!a || (a.state === 'loading' && !a.rows.length)) return `<p class="season-loading">${t('season.loading')}</p>`;
  if (a.state === 'error' && !a.rows.length) return `<p class="season-error" role="alert">${t('season.error')}
    <button type="button" class="season-retry-btn" data-season-arch-reload>${t('season.retry')}</button></p>`;
  if (!a.rows.length) return `<p class="season-empty">${t('season.arch.empty')}</p>`;
  const years = [...new Set(a.rows.map(_archYear))];
  const lists = years.map((y, i) => {
    const rows = a.rows.filter(s => _archYear(s) === y);
    const items = `<ul class="season-arch">${rows.map(_archRowHtml).join('')}</ul>`;
    if (years.length === 1) return items;
    const open = _seasYears.has(y) ? _seasYears.get(y) : i === 0;
    return `<details class="season-year" data-season-year="${escapeHtml(y)}"${open ? ' open' : ''}>
      <summary>${escapeHtml(y)} <span class="muted">· ${t('season.arch.count', { n: rows.length })}</span></summary>${items}</details>`;
  }).join('');
  const more = a.page < a.totalPages
    ? `<button type="button" class="season-more" data-season-arch-more${_seasArchBusy ? ' disabled' : ''}>${t('season.arch.more')}</button>` : '';
  const err = a.state === 'error' ? `<p class="season-error" role="alert">${t('season.error')}</p>` : '';
  return `<p class="season-arch-hint">${t('season.arch.hint')}</p>${lists}${err}${more}`;
}

// ── Navigation : onglets, sous-vue, retour Android ───────────────────────────

function _setSeasonTab(tab, { focus = false } = {}) {
  _seasTab = SEASON_TABS.includes(tab) ? tab : 'ranking';
  _seasSub = null;
  for (const k of SEASON_TABS) {
    const btn = document.getElementById(`season-tab-${k}`);
    if (!btn) continue;
    const on = k === _seasTab;
    btn.setAttribute('aria-selected', String(on));
    btn.tabIndex = on ? 0 : -1;
    btn.classList.toggle('is-active', on);
    if (on && focus) btn.focus({ preventScroll: true });
  }
  const el = document.getElementById('view-season');
  if (el) el.scrollTop = 0;
  _renderSeasonPanel();
}

/** Saison officielle ou Palmarès (#250). */
function _setSeasonView(view, { focus = false } = {}) {
  _seasView = view === 'palmares' ? 'palmares' : 'official';
  _seasTab = 'ranking'; _seasSub = null;
  if (_seasData) renderSeasonView(_seasData);
  const el = document.getElementById('view-season');
  if (el) el.scrollTop = 0;
  if (focus) el?.querySelector(`[data-season-view="${_seasView}"]`)?.focus({ preventScroll: true });
}

function _openSeasonRules() {
  _seasSub = 'rules';
  _renderSeasonPanel();
  const el = document.getElementById('view-season');
  if (el) el.scrollTop = 0;
  document.querySelector('#season-panel .prof-sub-back')?.focus({ preventScroll: true });
}

/** Un niveau plus haut : règles → onglet, onglet → Classement. false si déjà au Classement. */
function _seasonUp() {
  if (_seasSub) {
    _seasSub = null;
    _renderSeasonPanel();
    document.getElementById('season-rules-row')?.focus({ preventScroll: true });
    return true;
  }
  if (_seasTab !== 'ranking') { _setSeasonTab('ranking', { focus: true }); return true; }
  if (_seasView !== 'official') { _setSeasonView('official', { focus: true }); return true; }   // #250
  return false;
}

/** On quitte l'onglet Saison : Classement au prochain affichage. */
function _leaveSeason() {
  _seasView = 'official'; _seasTab = 'ranking'; _seasSub = null; _seasNextOpen = false; _seasUncOpen = false; _seasEndsOpen = false; _seasLbLimit = SEASON_LB_FIRST;
}

function _onSeasonToggle(e) {
  const y = e.target?.dataset?.seasonYear;
  if (y != null) _seasYears.set(y, !!e.target.open);
}

function _onSeasonClick(e) {
  const view = e.target.closest('[data-season-view]');   // #250
  if (view) { if (view.dataset.seasonView !== _seasView) _setSeasonView(view.dataset.seasonView, { focus: true }); return; }
  const tab = e.target.closest('[data-season-tab]');
  if (tab) { if (tab.dataset.seasonTab !== _seasTab || _seasSub) _setSeasonTab(tab.dataset.seasonTab); return; }
  const go = e.target.closest('[data-season-tab-go]');
  if (go) { _setSeasonTab(go.dataset.seasonTabGo); document.getElementById(`season-tab-${_seasTab}`)?.focus({ preventScroll: true }); return; }
  if (e.target.closest('[data-season-sub]')) { _openSeasonRules(); return; }
  if (e.target.closest('[data-season-sub-back]')) { _seasonUp(); return; }
  const ends = e.target.closest('[data-season-ends]');
  if (ends) {
    _seasEndsOpen = !_seasEndsOpen;
    ends.setAttribute('aria-expanded', String(_seasEndsOpen));
    const at = document.getElementById('season-ends-at');
    if (at) at.hidden = !_seasEndsOpen;
    return;
  }
  const unc = e.target.closest('[data-season-uncounted]');
  if (unc) {
    _seasUncOpen = !_seasUncOpen;
    unc.setAttribute('aria-expanded', String(_seasUncOpen));
    const more = document.getElementById('season-uncounted-more');
    if (more) more.hidden = !_seasUncOpen;
    return;
  }
  const nx = e.target.closest('[data-season-next]');
  if (nx) {
    _seasNextOpen = !_seasNextOpen;
    nx.setAttribute('aria-expanded', String(_seasNextOpen));
    const more = document.getElementById('season-next-more');
    if (more) more.hidden = !_seasNextOpen;
    return;
  }
  if (e.target.closest('[data-season-collection]')) { switchView('collection', { collectionTab: 'week' }); return; }
  if (e.target.closest('[data-season-lb-more]')) {
    // Lignes déjà chargées d'abord ; la page suivante (50) seulement quand il n'en reste plus
    _seasLbLimit += 50;
    if (_seasLb && _seasLb.rows.length < _seasLbLimit && _seasLb.page < _seasLb.totalPages) _loadLeaderboard(_seasData?.season?.id, _seasLb.page + 1);
    else _renderSeasonPanel({ keepScroll: true });
    return;
  }
  if (e.target.closest('[data-season-lb-retry]')) { _seasLb = null; _renderSeasonPanel({ keepScroll: true }); return; }
  if (e.target.closest('[data-season-arch-more]')) { _loadSeasonArchive((_seasArch?.page ?? 0) + 1); return; }
  if (e.target.closest('[data-season-arch-reload]')) { _seasArch = null; _renderSeasonPanel({ keepScroll: true }); return; }
  const arch = e.target.closest('[data-season-arch]');
  if (arch) {
    const id = Number(arch.dataset.seasonArch);
    if (!Number.isSafeInteger(id)) return;
    const retry = arch.hasAttribute('data-season-arch-retry');
    if (!retry && _seasArchOpen.has(id)) _seasArchOpen.delete(id); else _seasArchOpen.add(id);
    const v = _seasArchDetail.get(id);
    if (_seasArchOpen.has(id) && (!v || v.state === 'error')) _loadSeasonStandings(id);
    _renderSeasonPanel({ keepScroll: true });
    document.querySelector(`#season-panel .season-arch-row[data-season-arch="${id}"]`)?.focus({ preventScroll: true });
  }
}

function _onSeasonKey(e) {
  if (e.key === 'Escape' && !e.target.closest?.('input, textarea') && _seasonUp()) { e.preventDefault(); return; }
  if (!e.target.closest?.('#season-tabs')) return;
  // Clavier (motif « tablist ») : ← → Début Fin, activation immédiate
  const i = SEASON_TABS.indexOf(_seasTab);
  const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: SEASON_TABS.length - 1 }[e.key];
  if (next === undefined) return;
  e.preventDefault();
  _setSeasonTab(SEASON_TABS[(next + SEASON_TABS.length) % SEASON_TABS.length], { focus: true });
}

// ── Thème de la saison (#48) ─────────────────────────────────────────────────

/** Texte d'un objet { fr, en, nl, es } dans la langue courante (français à défaut). */
function _loc(texts) {
  return texts?.[I18n.getCurrent()] || texts?.fr || '';
}

/** Nom public d'une saison : « Saison 46-2026 · La Saison des Lanternes » (numéro toujours visible). */
function _seasonFullName(name, theme) {
  const themeName = _loc(theme?.names);
  return themeName ? `${name} · ${themeName}` : name;
}

/** Point discret sur l'onglet Saison (trophée de l'en-tête, #231) tant qu'une annonce n'a pas été vue (aucune fenêtre surgissante). */
const SEASON_SEEN_KEY = 'dig_season_announce_seen';
function _announceKey(next) { return next?.theme ? `${next.startAt}|${next.theme.names?.fr ?? ''}` : null; }
function _updateSeasonNavDot(next) {
  const btn = document.getElementById('btn-season');
  if (!btn) return;
  const key = _announceKey(next);
  let seen = null;
  try { seen = localStorage.getItem(SEASON_SEEN_KEY); } catch (_) { /* stockage indisponible */ }
  btn.classList.toggle('has-news', !!key && key !== seen);
}
function _markSeasonAnnouncementSeen(next) {
  const key = _announceKey(next);
  if (key) { try { localStorage.setItem(SEASON_SEEN_KEY, key); } catch (_) { /* stockage indisponible */ } }
  _updateSeasonNavDot(next);
}

/** Date UTC du serveur (« AAAA-MM-JJ hh:mm:ss[.mmm] ») affichée en heure locale. */
function _fmtUtc(v, opts = { dateStyle: 'medium' }) {
  const x = new Date(String(v ?? '').replace(' ', 'T') + (String(v ?? '').includes('Z') ? '' : 'Z'));
  return isNaN(x) ? String(v ?? '') : x.toLocaleString(I18n.getCurrent(), opts);
}

/** Message d'erreur de l'onglet Saison, avec bouton « Réessayer ». */
function _seasonErrorHtml() {
  return `<p class="season-error" role="alert">${t('season.error')}
    <button type="button" class="season-retry-btn" data-season-retry>${t('season.retry')}</button></p>`;
}

// ── Classement figé d'une saison archivée (#29, #31 ; détail au toucher #117) ───

/** Médailles du classement : pictogrammes d'interface (#67), emoji d'origine en repli. */
const MEDAL_ICON_IDS = ['medaille_or', 'medaille_argent', 'medaille_bronze'];
const _medalHtml = rank => UiIcons.html(MEDAL_ICON_IDS[rank - 1], ['🥇', '🥈', '🥉'][rank - 1]);

/**
 * Détail d'une saison close (réponse de GET /api/seasons/:id/standings) : ton résultat officiel, date du
 * gel, podium, preuve publique. Rien n'est recalculé : tout vient de l'instantané immuable.
 */
function _standingsDetailHtml(data) {
  const { season, snapshot, standings, me } = data;
  const n = v => Number(v).toLocaleString(I18n.getCurrent());
  // Critère du classement figé : profondeur avant #73 (« merit-v1 »), blocs manuels validés ensuite
  const byDepth = snapshot.algorithm === 'merit-v1';
  const score = x => byDepth ? t('season.last.depth', { n: n(x.maxDepth) }) : t('season.last.blocks', { n: n(x.manualBlocks) });
  const podium = standings.filter(x => x.eligible && x.rank <= 3).map(x => {
    const medal = _medalHtml(x.rank);
    const isMe  = me && x.userId === me.userId;
    return `<li class="${isMe ? 'last-me' : ''}"><span><span aria-hidden="true">${medal}</span>
        <span class="sr-only">${t('season.last.rank_sr', { n: n(x.rank) })}</span>
        ${x.league ? `<span aria-hidden="true">${escapeHtml(x.league.icon)}</span>` : ''}${escapeHtml(x.username ?? t('season.last.deleted'))}</span>
      <span class="points-num">${score(x)}</span></li>`;
  }).join('');

  let mine;
  if (!_account)           mine = '';
  else if (!me)            mine = t('season.last.me_absent');
  else if (!me.eligible)   mine = t(byDepth ? 'season.last.me_ineligible' : 'season.last.me_ineligible_blocks');
  else {
    const award = (_pointsData?.awards ?? []).find(a => a.seasonId === season.id && (a.mode === 'live' || _pointsData.mode !== 'live'));
    const pts = !award ? '' : award.mode === 'live'
      ? ' · ' + t('season.last.me_points', { n: n(award.points) })
      : ' · ' + t('season.last.me_points_sim', { n: n(award.points) });
    mine = (byDepth ? t('season.last.me_rank', { rank: n(me.rank), n: n(snapshot.eligible), depth: n(me.maxDepth) })
                    : t('season.last.me_rank_blocks', { rank: n(me.rank), n: n(snapshot.eligible), blocks: n(me.manualBlocks) })) + pts;
  }

  return `
      ${mine ? `<p class="last-mine">${mine}</p>` : ''}
      <p class="points-note">${t('season.last.frozen', { date: escapeHtml(_fmtUtc(snapshot.createdAt, { dateStyle: 'medium', timeStyle: 'short' })), p: n(snapshot.participants), e: n(snapshot.eligible) })}</p>
      ${snapshot.eligible ? `<ol class="points-list last-podium" aria-label="${t('season.last.podium')}">${podium}</ol>`
        : `<p class="points-empty">${t('season.last.nobody')}</p>`}
      <details class="points-details last-proof">
        <summary>${t('season.last.proof_toggle')}</summary>
        <p class="points-note">${t('season.last.proof_text')}</p>
        <p class="points-note">${t('season.last.hash')} <code class="last-hash">${escapeHtml(snapshot.hash)}</code></p>
        <p class="points-note"><a href="/api/seasons/${encodeURIComponent(season.id)}/standings" target="_blank" rel="noopener">${t('season.last.proof_link')}</a></p>
      </details>`;
}

// ── Points de récompense saisonniers (#33) ───────────────────────────────────

let _pointsData = null;   // dernière réponse de GET /api/points/me (joueur connecté)
let _pointsBusy = false;

async function _loadPoints() {
  if (!_account) { _pointsData = null; _shopData = null; return; }
  if (_pointsBusy) return;
  _pointsBusy = true;
  try {
    const [pts, cat, mine] = await Promise.all([
      _apiFetch('GET', '/api/points/me'), _apiFetch('GET', '/api/shop'), _apiFetch('GET', '/api/shop/me'),
    ]);
    _pointsData = pts.ok ? pts.data : null;
    _shopData   = cat.ok && mine.ok ? { ...cat.data, ...mine.data } : null;
    // Ligne « points » du Classement, onglet Récompenses : seul le panneau affiché est redessiné
    if (isViewActive('season') && !_seasSub && _seasTab !== 'history') _renderSeasonPanel({ keepScroll: true });
    _revealGiftShop();
  } catch (_) {
  } finally { _pointsBusy = false; }
}

/** Libellé traduit d'une catégorie du barème (construit depuis sa règle, pas le libellé serveur). */
function _tierLabel(tier) {
  if (!tier) return '';
  if (tier.rankMax === 1)  return t('points.tier_rank', { n: 1 });
  if (tier.rankMax)        return t('points.tier_ranks', { n: tier.rankMax });
  if (tier.percentMax)     return t('points.tier_pct', { p: tier.percentMax.toLocaleString(I18n.getCurrent()) });
  return t('points.tier_active');
}

/**
 * Onglet Récompenses (#117) : une petite carte « déjà crédités » / « estimation si le classement ne change
 * pas » (jamais une promesse), barème et historique repliés, puis la boutique de cadeaux SEULEMENT si elle
 * a des articles (ou des commandes) ; sinon une ligne discrète « Cadeaux à venir ». Barème #33 inchangé.
 */
function _pointsHtml() {
  if (!_account) return `<p class="season-hint">${t('season.not_connected')}</p>`;
  const d = _pointsData;
  const shop = _shopData && (_shopData.items.length || _shopData.orders.length) ? `<div id="season-shop">${_shopHtml()}</div>` : '';
  const soon = _shopData && !shop ? `<p class="season-gifts-soon" tabindex="-1"><span aria-hidden="true">🎁</span> ${t('giftshop.soon')}</p>` : '';
  if (!d) return shop || soon ? shop + soon : `<p class="season-loading">${t('season.loading')}</p>`;
  const n = v => Number(v).toLocaleString(I18n.getCurrent());
  const tiers = d.scale?.tiers ?? [];
  const tierById = Object.fromEntries(tiers.map(x => [x.id, x]));
  const open = sel => document.querySelector(`#season-points ${sel}`)?.open ? ' open' : '';
  const live = d.mode === 'live';

  const pot = d.potential;
  const hasPot = !!(pot && pot.rank && pot.points > 0);
  const potHtml = hasPot
    ? t('points.potential', { rank: n(pot.tied ? pot.tieRank : pot.rank) + (pot.tied ? ` (${t('points.tied')})` : ''), n: n(pot.eligibleCount), tier: escapeHtml(_tierLabel(tierById[pot.tier])), pts: n(pot.points) })
    : t('points.potential_none');

  const scaleRows = tiers.map(x => `
      <tr><td>${escapeHtml(_tierLabel(x))}${x.minEligible > 1 ? ` <span class="points-min">(${t('points.tier_min', { n: n(x.minEligible) })})</span>` : ''}</td>
          <td class="points-num">${t('points.pts', { n: n(x.points) })}</td></tr>`).join('');
  const notes = [d.scale?.tiesShareTier ? t('points.ties_note') : '',
    d.scale?.leagueBonusPctPerLevel ? t('points.league_note', { p: n(d.scale.leagueBonusPctPerLevel) }) : '']
    .filter(Boolean).map(x => `<p class="points-note">${x}</p>`).join('');

  // Historique : mouvements du portefeuille, puis attributions simulées (non créditées)
  // Crédit de saison : rang au classement figé à côté du montant (attribution réelle de la même saison)
  const liveRank = Object.fromEntries((d.awards ?? []).filter(a => a.mode === 'live').map(a => [a.seasonId, a]));
  const items = [
    ...(d.history ?? []).map(h => {
      const a = h.kind === 'season_award' ? liveRank[h.seasonId] : null;
      return {
        label: t(`points.k_${h.kind}`) + (h.seasonName ? ` — ${escapeHtml(h.seasonName)}` : '')
          + (a ? ` — #${n(a.rank)}/${n(a.eligibleCount)}` : ''),
        delta: h.delta, sim: false };
    }),
    ...(d.awards ?? []).filter(a => a.mode === 'simulation' && d.mode !== 'live').map(a => ({
      label: `${escapeHtml(a.seasonName ?? '')} — #${n(a.rank)}/${n(a.eligibleCount)}`,
      delta: a.points, sim: true })),
  ];
  const histHtml = items.length
    ? items.map(i => `<li><span>${i.label}${i.sim ? ` <em class="points-sim">(${t('points.sim_award')})</em>` : ''}</span>
        <span class="points-num ${i.delta < 0 ? 'neg' : 'pos'}">${i.delta > 0 ? '+' : ''}${t('points.pts', { n: n(i.delta) })}</span></li>`).join('')
    : `<li class="points-empty">${t('points.history_empty')}</li>`;

  return `
    <div class="points-card season-pts-card">
      <h3 class="points-title">${UiIcons.lead('points_recompense', t('points.title'))}${DigHelp.tipHtml('points')}</h3>
      <dl class="season-pts-grid">
        <div class="season-pts-cell"><dt>${t(live ? 'points.credited' : 'points.balance_sim')}</dt><dd><strong>${t('points.pts', { n: n(d.balance) })}</strong></dd></div>
        <div class="season-pts-cell season-pts-est"><dt>${t('points.estimate')}</dt><dd>${hasPot ? `+${t('points.pts', { n: n(pot.points) })}` : '—'}</dd></div>
      </dl>
      <p class="points-potential">${potHtml}</p>
      ${hasPot ? `<p class="points-note">${t('points.estimate_note')}</p>` : ''}
      ${live ? '' : `<p class="points-sim-banner">${t('points.simulation')}</p>`}
    </div>
    <details class="points-details points-scale"${open('.points-scale')}>
      <summary>${t('points.scale_toggle')}</summary>
      <table class="points-table">${scaleRows}</table>
      ${notes}
      <p class="points-rules">${t('points.rules_short')}</p>
    </details>
    <details class="points-details points-history"${open('.points-history')}>
      <summary>${t('points.history_toggle')}</summary>
      <ul class="points-list">${histHtml}</ul>
    </details>
    ${shop}${soon}`;
}

// ── Boutique de cadeaux (#34) ────────────────────────────────────────────────

let _shopData = null;   // catalogue (GET /api/shop) + solde et commandes (GET /api/shop/me)
let _shopMsg  = null;   // { ok, text } : résultat du dernier échange / annulation
let _shopBusy = false;

/** Texte d'un article dans la langue courante, à défaut en français. */
function _shopText(texts, field) {
  return texts?.[I18n.getCurrent()]?.[field] || texts?.fr?.[field] || '';
}

/**
 * Boutique de cadeaux, dans l'onglet Récompenses et seulement si elle a des articles ou des commandes (#117) :
 * pas de guide « Où dépenser quoi ? » (Coffres, Amélios et Boutique sont déjà dans la barre du bas).
 */
function _shopHtml() {
  const d = _shopData;
  if (!_account || !d) return '';
  const lang = I18n.getCurrent();
  const n = v => Number(v).toLocaleString(lang);
  const open = sel => document.querySelector(`#season-shop ${sel}`)?.open ? ' open' : '';
  const foldOpen = document.querySelector('#season-shop > .season-fold')?.open || _shopMsg ? ' open' : '';
  const fmtDate = v => { const x = new Date(String(v).replace(' ', 'T') + 'Z'); return isNaN(x) ? v : x.toLocaleDateString(lang); };

  const items = d.items.map(it => {
    const title = _shopText(it.texts, 'title');
    const desc  = _shopText(it.texts, 'description');
    const cond  = _shopText(it.texts, 'conditions');
    const short = it.blocked ? null : Math.max(0, it.cost - d.balance);
    const label = it.blocked ? t(`giftshop.b_${it.blocked}`) : short > 0 ? t('giftshop.b_short', { n: n(short) }) : t('giftshop.btn');
    const facts = [
      it.stock !== null ? t('giftshop.stock', { n: n(it.stock) }) : '',
      it.maxPerUser ? t('giftshop.per_user', { n: n(it.maxPerUser) }) : '',
      it.validUntil ? t('giftshop.until', { d: escapeHtml(fmtDate(it.validUntil)) }) : '',
      it.kind === 'real' && it.faceValueCents != null && it.currency
        ? t('giftshop.face_value', { v: escapeHtml((it.faceValueCents / 100).toLocaleString(lang, { style: 'currency', currency: it.currency })) }) : '',
      it.kind === 'real' && it.territories.length ? t('giftshop.territories', { list: escapeHtml(it.territories.join(', ')) }) : '',
      it.kind === 'real' && it.minAge ? t('giftshop.min_age', { n: n(it.minAge) }) : '',
    ].filter(Boolean).join(' · ');
    const visual = it.imageUrl
      ? `<img class="shop-item-img" src="${escapeHtml(it.imageUrl)}" alt="" loading="lazy">`
      : `<span class="shop-item-icon" aria-hidden="true">${escapeHtml(it.icon || '🎁')}</span>`;
    return `<li class="shop-item${it.blocked || short > 0 ? ' shop-item-off' : ''}">
      ${visual}
      <div class="shop-item-body">
        <div class="shop-item-title">${escapeHtml(title)}</div>
        ${desc ? `<div class="shop-item-desc">${escapeHtml(desc)}</div>` : ''}
        ${facts ? `<div class="shop-item-facts">${facts}</div>` : ''}
        ${cond ? `<details class="shop-item-cond"><summary>${t('giftshop.conditions')}</summary><p>${escapeHtml(cond)}</p></details>` : ''}
      </div>
      <div class="shop-item-buy">
        <span class="shop-item-cost">${t('giftshop.cost', { n: n(it.cost) })}</span>
        <button class="shop-buy-btn" data-shop-item="${escapeHtml(it.id)}"${it.blocked || short > 0 || _shopBusy ? ' disabled' : ''}
          aria-label="${escapeHtml(`${label} — ${title} (${t('giftshop.cost', { n: n(it.cost) })})`)}">${escapeHtml(label)}</button>
      </div>
    </li>`;
  }).join('');

  const orders = d.orders.length
    ? d.orders.map(o => `<li>
        <span>#${escapeHtml(o.id)} ${escapeHtml(o.icon || '🎁')} ${escapeHtml(_shopText(o.texts, 'title'))}
          <span class="shop-order-meta">${escapeHtml(fmtDate(o.createdAt))} · ${t('giftshop.cost', { n: n(o.cost) })}</span></span>
        <span class="shop-order-status shop-status-${escapeHtml(o.status)}">${t(`giftshop.s_${o.status}`)}${o.status === 'pending'
          ? ` <button class="shop-cancel-btn" data-shop-cancel="${escapeHtml(o.id)}"${_shopBusy ? ' disabled' : ''}>${t('giftshop.cancel')}</button>` : ''}</span>
      </li>`).join('')
    : `<li class="points-empty">${t('giftshop.orders_empty')}</li>`;

  return `
    <details class="points-card shop-card season-fold"${foldOpen}>
      <summary class="points-head">
        <span class="points-title">${UiIcons.lead('cadeaux_boutique', t('giftshop.title'))}</span>
        <span class="points-balance">${t('points.balance')} <strong>${t('points.pts', { n: n(d.balance) })}</strong></span>
      </summary>
      <div class="season-fold-body">
      <p class="points-note">${t('giftshop.intro')}</p>
      ${d.notice ? `<p class="points-sim-banner">${escapeHtml(d.notice)}</p>` : ''}
      ${_shopMsg ? `<p class="${_shopMsg.ok ? 'points-live-banner' : 'points-sim-banner'}" role="status">${escapeHtml(_shopMsg.text)}</p>` : ''}
      ${d.items.length ? `<ul class="shop-list">${items}</ul>` : `<p class="points-empty">${t('giftshop.empty')}</p>`}
      ${d.items.some(i => i.kind === 'real') && !d.realEnabled ? `<p class="points-note">${t('giftshop.real_note')}</p>` : ''}
      <details class="points-details shop-orders"${open('.shop-orders')}>
        <summary>${t('giftshop.orders_toggle')} (${n(d.orders.length)})</summary>
        <ul class="points-list">${orders}</ul>
      </details>
      <p class="points-rules">${t('giftshop.help')}</p>
      </div>
    </details>`;
}

function _shopRequestId() {
  if (window.crypto?.randomUUID) return crypto.randomUUID();
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

async function _shopAction(fn) {
  if (_shopBusy) return;
  _shopBusy = true;
  try { await fn(); }
  catch (_) { _shopMsg = { ok: false, text: t('giftshop.network') }; }
  finally {
    _shopBusy = false;
    await _loadPoints();
  }
}

/**
 * Fenêtre de confirmation Dig (recettes #34-H/J du 03/11) — remplace window.confirm() pour
 * l'échange et l'annulation : article, montants exacts, solde après, deux boutons.
 * Échap, clic hors fenêtre et « Annuler » = refus ; Tab reste dans la fenêtre ; un seul « oui »
 * possible (bouton désactivé dès le premier clic). Résout true / false.
 */
function _shopConfirm({ title, item, itemTitle, rows, note, okLabel, backLabel }) {
  const modal = document.getElementById('shop-confirm-modal');
  if (!modal || !modal.hidden) return Promise.resolve(false);
  const $ = id => document.getElementById(id);
  const ok = $('btn-shop-confirm-ok'), back = $('btn-shop-confirm-back');
  const opener = document.activeElement;
  const visual = item.imageUrl
    ? `<img class="shop-item-img" src="${escapeHtml(item.imageUrl)}" alt="">`
    : `<span class="shop-item-icon" aria-hidden="true">${escapeHtml(item.icon || '🎁')}</span>`;
  $('shop-confirm-title').textContent = title;
  $('shop-confirm-body').innerHTML = `
    <div class="shop-confirm-item">${visual}<span>${escapeHtml(itemTitle)}</span></div>
    <table class="shop-confirm-rows"><tbody>${rows.map(([k, v, key]) =>
      `<tr${key ? ' class="shop-confirm-key"' : ''}><th scope="row">${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('')}</tbody></table>
    <p class="shop-confirm-note">${escapeHtml(note)}</p>`;
  ok.textContent = okLabel;
  back.textContent = backLabel;
  ok.disabled = false;
  return new Promise(resolve => {
    const done = (answer) => {
      if (modal.hidden) return;
      if (answer) ok.disabled = true;
      modal.hidden = true;
      modal.onclick = modal.onkeydown = ok.onclick = back.onclick = null;
      if (opener && opener.isConnected) opener.focus();
      resolve(answer);
    };
    ok.onclick   = () => done(true);
    back.onclick = () => done(false);
    modal.onclick = e => { if (e.target === modal) done(false); };
    modal.onkeydown = e => {
      if (e.key === 'Escape') { e.preventDefault(); done(false); return; }
      if (e.key === 'Tab') {
        e.preventDefault();
        (document.activeElement === ok ? back : ok).focus();
      }
    };
    modal.hidden = false;
    back.focus();
  });
}

async function _shopExchange(itemId) {
  const it = _shopData?.items.find(i => i.id === itemId);
  if (!it) return;
  const title = _shopText(it.texts, 'title');
  const n = v => Number(v).toLocaleString(I18n.getCurrent());
  const ok = await _shopConfirm({
    title: t('giftshop.m_title'), item: it, itemTitle: title,
    rows: [
      [t('giftshop.m_cost'), t('giftshop.cost', { n: n(it.cost) })],
      [t('giftshop.m_before'), t('points.pts', { n: n(_shopData.balance) })],
      [t('giftshop.m_after'), t('points.pts', { n: n(_shopData.balance - it.cost) }), true],
    ],
    note: t('giftshop.m_note'), okLabel: t('giftshop.m_ok'), backLabel: t('giftshop.m_back'),
  });
  if (!ok) return;
  const requestId = _shopRequestId();
  await _shopAction(async () => {
    // Même requestId en cas de nouvel essai réseau : le serveur ne débite qu'une fois.
    let res;
    try { res = await _apiFetch('POST', '/api/shop/orders', { itemId, requestId }); }
    catch (_) { res = await _apiFetch('POST', '/api/shop/orders', { itemId, requestId }); }
    _shopMsg = res.ok ? { ok: true, text: t('giftshop.done', { title }) } : { ok: false, text: t('giftshop.error', { msg: res.data?.error ?? res.status }) };
  });
}

async function _shopCancel(orderId) {
  const o = _shopData?.orders.find(x => x.id === orderId);
  if (!o) return;
  const n = v => Number(v).toLocaleString(I18n.getCurrent());
  const ok = await _shopConfirm({
    title: t('giftshop.c_title', { id: o.id }), item: o, itemTitle: _shopText(o.texts, 'title'),
    rows: [
      [t('giftshop.c_refund'), '+' + t('giftshop.cost', { n: n(o.cost) })],
      [t('giftshop.c_after'), t('points.pts', { n: n(_shopData.balance + o.cost) }), true],
    ],
    note: t('giftshop.c_note'), okLabel: t('giftshop.c_ok'), backLabel: t('giftshop.c_back'),
  });
  if (!ok) return;
  await _shopAction(async () => {
    const res = await _apiFetch('POST', `/api/shop/orders/${orderId}/cancel`, {});
    _shopMsg = res.ok ? null : { ok: false, text: t('giftshop.error', { msg: res.data?.error ?? res.status }) };
  });
}

document.addEventListener('click', (e) => {
  const buy = e.target.closest?.('[data-shop-item]');
  if (buy) { _shopExchange(Number(buy.dataset.shopItem)); return; }
  const cancel = e.target.closest?.('[data-shop-cancel]');
  if (cancel) { _shopCancel(Number(cancel.dataset.shopCancel)); return; }
  if (e.target.closest?.('[data-season-retry]')) _openSeasonView();
});

/** Classement reçu : page 1 (ouverture, actualisation) ; les pages suivantes déjà chargées sont gardées. */
function _setSeasonLb(seasonId, data) {
  const rows = data?.leaderboard ?? [];
  const prev = _seasLb;
  if (prev && prev.seasonId === seasonId && prev.state === 'ok' && prev.page > 1) {
    const seen = new Set(rows.map(r => r.userId ?? r.username));
    _seasLb = { ...prev, rows: rows.concat(prev.rows.slice(rows.length).filter(r => !seen.has(r.userId ?? r.username))),
      total: data.total ?? prev.total, totalPages: data.totalPages ?? prev.totalPages };
    return;
  }
  _seasLb = { seasonId, rows, page: data?.page ?? 1, pageSize: data?.pageSize ?? (rows.length || 50),
    totalPages: data?.totalPages ?? 1, total: data?.total ?? rows.length, state: 'ok' };
}

/** Page `page` du classement général (50 lignes) : la page 1 remplace, les suivantes s'ajoutent. */
async function _loadLeaderboard(seasonId, page = 1) {
  if (!seasonId || _seasLbBusy) return;
  _seasLbBusy = true;
  try {
    const { ok, data } = await _apiFetch('GET', `/api/seasons/${encodeURIComponent(seasonId)}/leaderboard?page=${encodeURIComponent(page)}`);
    if (_seasData?.season?.id !== seasonId) return;
    if (ok && Array.isArray(data?.leaderboard)) {
      if (page === 1 || !_seasLb || _seasLb.state !== 'ok') _setSeasonLb(seasonId, data);
      else {
        const seen = new Set(_seasLb.rows.map(r => r.userId ?? r.username));
        _seasLb = { ..._seasLb, rows: _seasLb.rows.concat(data.leaderboard.filter(r => !seen.has(r.userId ?? r.username))),
          page: data.page ?? page, totalPages: data.totalPages ?? _seasLb.totalPages, total: data.total ?? _seasLb.total };
      }
    } else if (page === 1) _seasLb = { seasonId, rows: [], page: 0, totalPages: 0, total: 0, state: 'error' };
  } catch (err) {
    console.warn('[saison] classement indisponible', err);
    if (page === 1) _seasLb = { seasonId, rows: [], page: 0, totalPages: 0, total: 0, state: 'error' };
  } finally { _seasLbBusy = false; }
  if (isViewActive('season') && _seasTab === 'ranking' && !_seasSub) _renderSeasonPanel({ keepScroll: true });
}

// Rang = blocs détruits manuellement et validés par le serveur (#73) ; profondeur en donnée secondaire.
/**
 * Pseudo distinctif des pionniers de l'Early Access (#119) : couleur dédiée (contraste AA sur le fond sombre)
 * ET étoile 🌟 avec libellé accessible — l'information ne repose jamais sur la seule couleur.
 */
function _pioneerName(username, pioneer) {
  const name = escapeHtml(username ?? '');
  if (!pioneer) return name;
  const tag = escapeHtml(t('pcard.pioneer_tag'));
  return `<span class="pioneer-name" title="${tag}">${name}<span class="pioneer-star" aria-hidden="true">🌟</span><span class="sr-only"> (${tag})</span></span>`;
}

// Un seul en-tête de colonnes ; les lignes ne répètent pas les unités (#117).
function _lbRowHtml(row) {
  const medal  = row.rank >= 1 && row.rank <= 3 ? _medalHtml(row.rank) : `#${escapeHtml(row.rank)}`;
  const league = row.league ? `<span class="lb-league">${escapeHtml(row.league.icon)}</span>` : '';
  const isMe   = _account && row.username === _account.username;
  // Ligne entière cliquable (#107) : fiche publique par identifiant stable (un renommage ne casse rien)
  const tag    = row.userId ? 'button' : 'div';
  const open   = row.userId ? ` type="button" data-player-id="${escapeHtml(row.userId)}" aria-label="${escapeHtml(t('pcard.open', { name: row.username }))}"` : '';
  return `<${tag} class="lb-row${isMe ? ' lb-row-me' : ''}${row.userId ? ' lb-row-btn' : ''}"${open}>
        <span class="lb-rank">${medal}</span>
        <span class="lb-name">${league}${_pioneerName(row.username, row.pioneer)}</span>
        <span class="lb-blocks" title="${escapeHtml(t('season.blocks_label'))}">${escapeHtml(Number(row.manualBlocks).toLocaleString(I18n.getCurrent()))}<span class="sr-only"> ${t('season.blocks_label')}</span></span>
        <span class="lb-depth">${t('season.last.depth', { n: escapeHtml(Number(row.maxDepth).toLocaleString(I18n.getCurrent())) })}</span>
      </${tag}>`;
}

function _leaderboardHtml(data) {
  if (!data?.leaderboard?.length) return `<p class="season-empty">${escapeHtml(t('season.empty'))}</p>`;
  const head = `<div class="lb-row lb-head" aria-hidden="true">
        <span class="lb-rank">#</span><span class="lb-name">${t('season.lb.player')}</span>
        <span class="lb-blocks">${t('season.lb.blocks')}</span><span class="lb-depth">${t('season.lb.depth')}</span>
      </div>`;
  return head + data.leaderboard.map(_lbRowHtml).join('');
}

// ── Fiche publique d'un joueur (#107) ────────────────────────────────────────
// Ouverte au toucher d'une ligne du classement, dans une fenêtre par-dessus l'onglet Saison : le
// classement (défilement, saison) et le minage restent en place ; « Retour » rend le focus à la ligne.
// Une requête à la demande par fiche (jamais une par ligne), gardée 30 s ; aucune action de modification.

const PCARD_TTL = 30_000;
const _pcardCache = new Map();   // userId → { at, profile }
let _pcardReq = 0;

function _pcardNum(v, digits = 0) {
  return Number(v || 0).toLocaleString(I18n.intl(), { maximumFractionDigits: digits });
}

function _pcardDate(ymd) {
  if (!ymd) return '';
  const d = new Date(`${ymd}T12:00:00Z`);
  return isNaN(d) ? '' : d.toLocaleDateString(I18n.intl(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' });
}

const _pcardStat = (label, value) => `<div class="pcard-stat"><dt>${label}</dt><dd>${value}</dd></div>`;

function _pcardBonusLines(sums, { charges = true } = {}) {
  const out = [];
  const val = (k, v) => _pcardNum(v, 2);
  const line = (key, owned, active, note = '') => {
    if (!(owned > 0)) return;
    const today = active !== owned ? ` <span class="pcard-muted">(${t('pcard.b_today', { v: val(key, active) })})</span>` : '';
    out.push(`<li>${t(key, { v: val(key, owned) })}${today}${note}</li>`);
  };
  line('pcard.b_damage', sums.owned.damage, sums.active.damage);
  line('pcard.b_coins', sums.owned.coinsPct, sums.active.coinsPct);
  line('pcard.b_save', sums.owned.chargeSavePct, sums.active.chargeSavePct,
    charges ? '' : ` <span class="pcard-muted">(${t('pcard.b_charges_off')})</span>`);
  return out.join('');
}

function _pcardRelicLine(r) {
  const pct = ['coins_pct', 'luck_pct', 'hp_reduction'].includes(r.effect);
  const v = _pcardNum(pct ? r.value * 100 : r.value, 2);
  const key = `pcard.r_${r.effect}`;
  const effect = t(key) !== key ? t(key, { v }) : '';
  const name = escapeHtml(_loc(r.names) || r.id);
  return `<li>${escapeHtml(r.icon || '✨')} <strong>${name}</strong> <span class="pcard-muted">${t('pcard.level_short', { n: escapeHtml(r.level) })}</span>${effect ? ` — ${effect}` : ''}</li>`;
}

function _playerCardHtml(p) {
  const initial = (Array.from(String(p.username).trim())[0] || '?').toUpperCase();
  const s = p.season;
  const league = s?.league ? `${escapeHtml(s.league.icon)} ${escapeHtml(s.league.name)}` : t('season.no_league');
  const rankTxt = s?.ranked && s.rank != null ? t('season.rank', { n: escapeHtml(s.rank) }) : t('pcard.not_ranked');
  // Ligue unique (#152) : le rang dans la ligue est le rang général, inutile de le répéter
  const inLeague = s?.ranked && s.rankInLeague != null && s.league && _seasData?.config?.leagueMode !== 'single' ? ` · ${t('pcard.rank_in_league', { n: escapeHtml(s.rankInLeague) })}` : '';
  const self = p.self ? `<button type="button" class="account-submit-btn pcard-self" data-pcard-self>${t('pcard.my_full_profile')}</button>` : '';

  const head = `
    <div class="pcard-head">
      <div class="profile-avatar" aria-hidden="true">${escapeHtml(initial)}</div>
      <div class="pcard-id">
        <h2 id="player-modal-title" class="pcard-name">${_pioneerName(p.username, !!p.pioneer)}${p.self ? ` <span class="pcard-you">${t('pcard.you')}</span>` : ''}</h2>
        ${p.memberSince ? `<div class="pcard-muted">${escapeHtml(t('pcard.member_since', { date: _pcardDate(p.memberSince) }))}</div>` : ''}
        ${p.pioneer?.since ? `<div class="pcard-pioneer">${escapeHtml(t('pcard.pioneer_since', { date: _pcardDate(p.pioneer.since) }))}</div>` : ''}
        <div class="pcard-rank">${rankTxt}${inLeague} · ${t('season.league_label')} : ${league}</div>
      </div>
    </div>`;

  const key = [
    _pcardStat(t('pcard.season_blocks'), `<strong class="pcard-gold">${_pcardNum(s?.manualBlocks)}</strong>`),
    _pcardStat(t('pcard.season_depth'), t('season.last.depth', { n: _pcardNum(s?.maxDepth) })),
    p.pickaxe ? _pcardStat(t('pcard.pickaxe'), t('pcard.level_short', { n: _pcardNum(p.pickaxe.level) })) : '',
    p.lifetime ? _pcardStat(t('pcard.lt_chests'), _pcardNum(p.lifetime.chestsMined)) : '',
  ].join('');
  const keyHtml = `<p class="pcard-season-name">${escapeHtml(s?.name ?? '—')}</p>
    <dl class="pcard-stats">${key}</dl>
    <p class="pcard-note">${t('pcard.rank_rule')}</p>`;

  const sections = [];
  const L = p.lifetime;
  if (L) {
    const rows = [
      _pcardStat(t('pcard.lt_manual'), _pcardNum(L.manualBlocks)),
      _pcardStat(t('pcard.lt_best_depth'), t('season.last.depth', { n: _pcardNum(L.bestDepth) })),
      _pcardStat(t('pcard.lt_seasons'), _pcardNum(L.seasonsWithBlocks)),
      L.seasonsRanked ? _pcardStat(t('pcard.lt_ranked'), _pcardNum(L.seasonsRanked)) : '',
      L.seasonsRanked ? _pcardStat(t('pcard.lt_podiums'), _pcardNum(L.podiums)) : '',
      L.seasonsRanked ? _pcardStat(t('pcard.lt_wins'), _pcardNum(L.wins)) : '',
      L.bestRank != null ? _pcardStat(t('pcard.lt_best_rank'), t('season.rank', { n: escapeHtml(L.bestRank) })) : '',
      _pcardStat(t('pcard.lt_blocks'), _pcardNum(L.blocksValidated)),
      _pcardStat(t('pcard.lt_days'), _pcardNum(L.activeDays)),
      _pcardStat(t('pcard.lt_streak'), _pcardNum(L.bestStreak)),
    ].join('');
    sections.push(`<details class="pcard-sec"><summary>${t('pcard.lifetime')}</summary>
      <dl class="pcard-stats">${rows}</dl>
      ${L.trackedSince ? `<p class="pcard-note">${escapeHtml(t('pcard.lt_since', { date: _pcardDate(L.trackedSince) }))}</p>` : ''}</details>`);
  }
  if (p.pickaxe) {
    const up = ['luck', 'bag', 'autodig'].map(k => _pcardStat(escapeHtml(t(`upgrade.${k}.name`)), t('pcard.level_short', { n: _pcardNum(p.pickaxe.upgrades?.[k]) }))).join('');
    sections.push(`<details class="pcard-sec"><summary>${t('pcard.pickaxe_title')}</summary>
      <dl class="pcard-stats">${_pcardStat(t('pcard.pickaxe'), t('pcard.level_short', { n: _pcardNum(p.pickaxe.level) }))}
        ${_pcardStat(t('pcard.damage'), _pcardNum(p.pickaxe.damage, 2))}${up}</dl></details>`);
  }
  const C = p.collections;
  if (C) {
    const w = C.weekly, m = C.monthly;
    const rows = [];
    if (w?.current) rows.push(_pcardStat(`${escapeHtml(w.current.icon)} ${escapeHtml(_loc(w.current.names) || t('pcard.weekly_now'))}`, `${_pcardNum(w.current.owned)} / ${_pcardNum(w.current.total)}`));
    if (w) rows.push(_pcardStat(t('pcard.weekly_total'), _pcardNum(w.typesTotal)));
    if (m?.current) rows.push(_pcardStat(`${escapeHtml(m.current.icon || '🎁')} ${escapeHtml(_loc(m.current.names) || t('pcard.monthly_now'))}`, `${_pcardNum(m.current.owned)} / ${_pcardNum(m.current.total)}`));
    if (m) rows.push(_pcardStat(t('pcard.monthly_total'), _pcardNum(m.types)));
    const rar = m?.rarities ? Object.entries(m.rarities).filter(([, n]) => n > 0)
      .map(([r, n]) => `<span class="pcard-rar rarity-badge rarity-${escapeHtml(r)}">${escapeHtml(t(RarityUi.i18nKey(r)))} × ${_pcardNum(n)}</span>`).join(' ') : '';
    const tro = (w?.trophies || []).map(x => `<li>${escapeHtml(x.icon || '🏆')} ${escapeHtml(_loc(x.names) || x.seriesId)}${x.at ? ` <span class="pcard-muted">· ${escapeHtml(_pcardDate(x.at))}</span>` : ''}</li>`).join('');
    sections.push(`<details class="pcard-sec"><summary>${t('pcard.collections')}</summary>
      <dl class="pcard-stats">${rows.join('')}</dl>
      ${rar ? `<p class="pcard-line">${t('pcard.rarities')} : ${rar}</p>` : ''}
      ${tro ? `<p class="pcard-line">${t('pcard.trophies')}</p><ul class="pcard-list">${tro}</ul>` : ''}</details>`);
  }
  const B = p.bonuses;
  if (B) {
    const parts = [];
    const sv = B.souvenirs, tr = B.trophies;
    if (sv?.count) {
      parts.push(`<p class="pcard-line"><strong>${t('pcard.b_souvenirs', { n: _pcardNum(sv.types) })}</strong>${B.enabled ? '' : ` <span class="pcard-muted">(${t('pcard.bonus_off')})</span>`}</p>
        <ul class="pcard-list">${_pcardBonusLines(sv, { charges: B.chargesActive })}</ul>`);
    }
    if (tr?.count) parts.push(`<p class="pcard-line"><strong>${t('pcard.b_trophies', { n: _pcardNum(tr.count) })}</strong></p><ul class="pcard-list">${_pcardBonusLines(tr, { charges: B.chargesActive })}</ul>`);
    if (B.relics?.length) parts.push(`<p class="pcard-line"><strong>${t('pcard.relics')}</strong></p><ul class="pcard-list">${B.relics.map(_pcardRelicLine).join('')}</ul>`);
    if ((sv?.targeted || tr?.targeted)) parts.push(`<p class="pcard-note">${t('pcard.b_targeted')}</p>`);
    sections.push(`<details class="pcard-sec"><summary>${t('pcard.bonuses')}</summary>
      ${parts.length ? parts.join('') + `<p class="pcard-note">${t('pcard.b_note')}</p>` : `<p class="pcard-line">${t('pcard.b_none')}</p>`}</details>`);
  }
  const G = p.badges;
  if (G) {
    const list = (G.highlights || []).map(b => {
      const name = escapeHtml(_loc(b.names) || b.id);
      const icon = b.image ? `<img src="${escapeHtml(b.image)}" alt="" width="28" height="28" loading="lazy">` : `<span aria-hidden="true">${escapeHtml(b.icon || '🏅')}</span>`;
      return `<li class="pcard-badge" title="${escapeHtml(_loc(b.descriptions) || '')}">${icon}<span>${name}${b.pinned ? ` <span class="pcard-muted">· ${t('pcard.pinned')}</span>` : ''}</span></li>`;
    }).join('');
    sections.push(`<details class="pcard-sec" open><summary>${t('pcard.badges')} · ${_pcardNum(G.earned)}</summary>
      ${list ? `<ul class="pcard-badges">${list}</ul>` : `<p class="pcard-line">${t('pcard.badges_none')}</p>`}</details>`);
  }
  return `${head}${keyHtml}${sections.join('')}${self}`;
}

async function _openPlayerCard(userId, opener) {
  const modal = document.getElementById('player-modal');
  const body  = document.getElementById('player-modal-body');
  const close = document.getElementById('btn-player-modal-close');
  if (!modal || !body || !Number.isSafeInteger(userId)) return;
  const hide = () => {
    modal.hidden = true;
    _pcardReq++;
    // La ligne a pu être redessinée par l'actualisation du classement : on retrouve la même
    const back = opener?.isConnected ? opener : document.querySelector(`#view-season [data-player-id="${userId}"]`);
    try { back?.focus({ preventScroll: true }); } catch (_) {}
  };
  close.onclick = hide;
  modal.onclick = e => {
    if (e.target === modal) { hide(); return; }
    if (e.target.closest?.('[data-pcard-self]')) { hide(); switchView('profile'); return; }
    if (e.target.closest?.('[data-pcard-retry]')) { _pcardCache.delete(userId); _openPlayerCard(userId, opener); }
  };
  modal.onkeydown = e => { if (e.key === 'Escape') hide(); };
  modal.hidden = false;
  const req = ++_pcardReq;
  const cached = _pcardCache.get(userId);
  if (cached && Date.now() - cached.at < PCARD_TTL) {
    body.innerHTML = _playerCardHtml(cached.profile);
  } else {
    body.innerHTML = `<h2 id="player-modal-title" class="pcard-name">${t('pcard.title')}</h2><p class="season-loading">${t('season.loading')}</p>`;
    let profile = null, code = null;
    try {
      const { ok, status, data } = await _apiFetch('GET', `/api/players/${userId}/profile`);
      if (ok && data?.profile) profile = data.profile; else code = status === 404 ? 'not_found' : (status === 429 ? 'busy' : 'error');
    } catch (_) { code = 'error'; }
    if (req !== _pcardReq || modal.hidden) return;
    if (profile) {
      _pcardCache.set(userId, { at: Date.now(), profile });
      if (_pcardCache.size > 100) _pcardCache.delete(_pcardCache.keys().next().value);
      body.innerHTML = _playerCardHtml(profile);
    } else {
      body.innerHTML = `<h2 id="player-modal-title" class="pcard-name">${t('pcard.title')}</h2>
        <p class="pcard-line" role="alert">${t(code === 'not_found' ? 'pcard.not_found' : code === 'busy' ? 'pcard.busy' : 'pcard.error')}</p>
        ${code === 'not_found' ? '' : `<button type="button" class="account-link-btn" data-pcard-retry>${t('pcard.retry')}</button>`}`;
    }
  }
  close.focus({ preventScroll: true });
}

document.addEventListener('click', (e) => {
  const row = e.target.closest?.('[data-player-id]');
  if (!row || !row.closest('#view-season')) return;
  _openPlayerCard(Number(row.dataset.playerId), row);
});

// Actualisation de l'onglet Saison lorsqu'il est affiché : après chaque sauvegarde cloud
// réussie (≤ 1 toutes les 12 s pendant le minage) et toutes les 30 s sinon (progression des
// autres joueurs). Rien n'est demandé si l'onglet est masqué ou la page en arrière-plan.
const SEASON_REFRESH_MIN_MS  = 10_000;
const SEASON_REFRESH_IDLE_MS = 30_000;
let _seasonRefreshAt   = 0;
let _seasonRefreshing  = false;

async function _refreshSeasonView() {
  if (!isViewActive('season') || document.hidden || _seasonRefreshing) return;
  if (Date.now() - _seasonRefreshAt < SEASON_REFRESH_MIN_MS) return;
  _seasonRefreshing = true;
  _seasonRefreshAt  = Date.now();
  try {
    const cur = await _apiFetch('GET', '/api/seasons/current');
    if (!cur.ok || !cur.data.season) return;
    if (_seasView === 'palmares') { _seasData = cur.data; DigPalmares.refresh(); return; }   // #250
    // Historique et règles : rien à rafraîchir (contenu figé), le panneau ouvert n'est pas redessiné
    if (_seasTab === 'history' || _seasSub) { _seasData = cur.data; return; }
    const lb = await _apiFetch('GET', `/api/seasons/${cur.data.season.id}/leaderboard`);
    if (isViewActive('season')) renderSeasonView(cur.data, lb.ok ? lb.data : null);
    if (isViewActive('season')) _loadPoints();
  } catch (_) {
  } finally { _seasonRefreshing = false; }
}

async function _openSeasonView() {
  const el = document.getElementById('view-season');
  if (el) el.innerHTML = `<div class="view-title-bar">${t('season.title')}</div><p class="season-loading">${t('season.loading')}</p>`;
  try {
    // Sauvegarde cloud en attente envoyée d'abord : le classement reflète le minage récent
    _seasonRefreshAt = Date.now();
    if (_cloudTimer) await _syncToCloud();
    const { ok, data } = await _apiFetch('GET', '/api/seasons/current');
    if (ok && data.season) {
      _seasonCpsLimit = data.config?.cpsLimit ?? 8;
      _manualBlockRule = data.config?.manualBlockRule === 'any_hit' ? 'any_hit' : 'last_hit';
    _applyHitLimits(data.config);
      _applyServerEconomy(data.config?.economy);
      _seasonRefreshAt = Date.now();
      _pointsData = null;   // rechargés à la demande par le panneau affiché (compte courant)
      _shopData   = null;
      _shopMsg    = null;
      _seasLb     = null;
      _seasArch   = null;   // archives et détails : relus (nouvelle clôture, compte courant)
      _seasArchDetail.clear();
      _seasArchOpen.clear();
      renderSeasonView(data);
      return;
    }
  } catch (_) {}
  if (el && isViewActive('season')) el.innerHTML = `<div class="view-title-bar">${t('season.title')}</div>${_seasonErrorHtml()}`;
}

// ── Rendu profil (#63, refonte compacte #115) ────────────────────────────────
// Vue distincte des Paramètres, lecture seule. Sélecteur « Aperçu | Badges | Compte » en haut de la vue ;
// UN seul panneau rendu à la fois (les deux autres ne sont pas dans le DOM). Aperçu : identité, 6 chiffres,
// « Toutes mes statistiques » (fiche), carte courte des badges. Badges : vue dédiée (filtres, recherche,
// catégories repliées). Compte : une ligne par entrée (Comptes liés, Inviter des amis, Paramètres,
// Confidentialité) ; Discord et parrainage s'ouvrent dans une sous-vue. Retour Android / Échap : un niveau
// plus haut (sous-vue → Compte → Aperçu), défilement et focus de l'Aperçu restaurés.
// Données : uniquement l'existant (sauvegarde locale, compte, badges, parrainage, Discord) ; un seul appel
// badges partagé et gardé une minute, les points de saison seulement s'ils sont déjà chargés.

let _profileBadges = null;   // { uid, at, earned, total } — dernier décompte des badges du compte
const PROFILE_BADGES_TTL = 60_000;
const PROFILE_TABS = ['overview', 'badges', 'account'];
const PROFILE_SUBS = ['discord', 'referral'];
let _profTab = 'overview';
let _profSub = null;          // sous-vue de Compte : 'discord' | 'referral'
let _profScroll = 0;          // défilement de l'Aperçu, restauré au retour
let _profReturn = null;       // sélecteur refocalisé au retour sur l'Aperçu / la liste Compte
let _profPendingScroll = null; // défilement de l'Aperçu à ré-appliquer une fois la carte des badges remplie

function _profileTabsHtml() {
  return `<div class="coll-tabs prof-tabs" id="profile-tabs" role="tablist" aria-label="${escapeHtml(t('profile.tabs_aria'))}">${PROFILE_TABS.map(k =>
    `<button type="button" class="coll-tab${k === _profTab ? ' is-active' : ''}" role="tab" id="prof-tab-${k}" data-prof-tab="${k}" aria-controls="prof-panel" aria-selected="${k === _profTab}" tabindex="${k === _profTab ? 0 : -1}">${escapeHtml(t(`profile.tab_${k}`))}</button>`).join('')}</div>`;
}

/**
 * @param {object} [o] `tab` : ouvre cet onglet (sinon l'onglet en cours est gardé : langue, compte relu) ;
 *   `sub` : sous-vue de Compte ('discord' | 'referral').
 */
function renderProfile({ tab = null, sub = null } = {}) {
  const container = document.getElementById('view-profile');
  if (!container) return;
  if (typeof DigDiscover !== 'undefined') setTimeout(() => DigDiscover.render(), 0);   // #209 : point « nouveau » vers Paramètres
  if (tab) {
    _profTab = PROFILE_TABS.includes(tab) ? tab : 'overview';
    _profSub = _profTab === 'account' && PROFILE_SUBS.includes(sub) ? sub : null;
    _profScroll = 0; _profReturn = null;
  }
  const acc = _account;
  container.innerHTML = `${_profileTabsHtml()}
    <div class="prof-panel" id="prof-panel" role="tabpanel" aria-labelledby="prof-tab-${_profTab}"></div>
    <button type="button" class="settings-back-btn" id="btn-profile-back">${t('settings.btn_back')}</button>`;
  if (!container.dataset.bound) {
    container.dataset.bound = '1';
    container.addEventListener('click', _onProfileClick);
    container.addEventListener('keydown', _onProfileKey);
  }
  _renderProfilePanel();

  if (acc && _discordStatus?.pendingFragments > 0) _collectDiscordFragments();
  if (acc && !(_referralData?.uid === acc.id && Date.now() - _referralData.at < REFERRAL_TTL)) _loadReferral();
}

function _renderProfilePanel() {
  const panel = document.getElementById('prof-panel');
  if (!panel) return;
  panel.setAttribute('aria-labelledby', `prof-tab-${_profTab}`);
  if (_profTab === 'overview') { panel.innerHTML = _profileOverviewHtml(); if (_account && typeof DigFriends !== 'undefined') DigFriends.profileRow(document.getElementById('prof-friends')); if (_account && typeof DigBrotherhood !== 'undefined') DigBrotherhood.profileRow(document.getElementById('prof-brotherhood')); if (_account && typeof DigSkills !== 'undefined') DigSkills.profileRow(document.getElementById('prof-skills')); }   // #247, #248, #160
  else if (_profTab === 'badges') panel.innerHTML = _account ? '<div id="badges-panel" aria-live="polite"></div>' : `<p class="badges-note">${escapeHtml(t('badges.login'))}</p>`;
  else panel.innerHTML = _profileAccountHtml();
  if (_account && _profTab !== 'account') renderBadges();   // une lecture /api/me/badges par PROFILE_BADGES_TTL (cache partagé)
  if (_profTab === 'overview' && _account) _bindReferralCard(panel);   // #294
  if (_profTab === 'account') {
    const container = document.getElementById('view-profile');
    if (_profSub === 'referral') _bindReferralCard(container);
    if (_profSub === 'discord') _bindDiscordCard(container);
  }
}

function _profileOverviewHtml() {
  const lang = I18n.intl();
  const n = v => Number(v || 0).toLocaleString(lang);
  const acc = _account;
  const name = acc ? acc.username : t('profile.guest');
  const initial = (Array.from(String(name).trim())[0] || '?').toUpperCase();
  let since = '';
  if (acc?.createdAt) {
    const d = new Date(acc.createdAt);
    if (!isNaN(d)) since = `<div class="profile-since">${escapeHtml(t('profile.member_since', {
      date: d.toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' }) }))}</div>`;
  }
  const x = (acc && _xStatus?.linked
    ? `<span class="profile-x">𝕏 @${escapeHtml(_xStatus.linked.username)} · ${t('account.x_verified')}</span>` : '')
    + (acc && _discordStatus?.linked ? `<span class="profile-x">🎮 ${escapeHtml(_discordStatus.linked.name)}</span>` : '');

  // 6 chiffres utiles ; pioche et dégâts (déjà dans le HUD) et le reste dans « Toutes mes statistiques »
  const st = GameState.stats || {};
  const record = Math.max(GameState.seasonStats?.maxDepth || 0, GameState.depth);
  const tile = (k, v, sub = '', id = '') => `<div class="profile-stat"${id ? ` id="${id}"` : ''}><dt>${t(k)}</dt><dd>${v}</dd>${sub ? `<dd class="profile-stat-sub">${sub}</dd>` : ''}</div>`;
  const tiles = [
    tile('profile.stat_depth_now', t('stats.depth_val', { n: GameState.depth }), record > GameState.depth ? escapeHtml(t('profile.depth_record', { n: n(record) })) : ''),
    acc ? tile('profile.stat_manual', _profileManualText(), escapeHtml(t('profile.stat_manual_sub')), 'prof-manual') : '',
    tile('profile.stat_blocks_all', n(st.blocksDestroyed), escapeHtml(t('profile.stat_blocks_all_sub'))),
    tile('profile.stat_chests', n(st.chestsFound)),
    tile('profile.stat_collection', n((GameState.collection || []).length)),
    tile('profile.stat_relics', n(Object.values(GameState.relics || {}).filter(l => l > 0).length)),
  ].join('');

  return `<section class="settings-section profile-card" aria-label="${escapeHtml(t('profile.identity'))}">
      <div class="profile-avatar" aria-hidden="true">${escapeHtml(initial)}</div>
      <div class="profile-id">
        <div class="profile-name">${acc?.pioneer ? _pioneerName(name, true) : escapeHtml(name)}</div>
        ${since}${x}
      </div>
    </section>
    ${acc ? '<div class="prof-rows prof-settings-entry" id="prof-skills"></div>' : ''}
    ${acc ? `<div id="prof-invite">${_inviteCardHtml()}</div>` : ''}
    <div class="prof-rows prof-settings-entry" data-disc-node="prof:settings">${_profileRow('data-profile-go="settings" id="prof-row-settings"', UiIcons.html('parametres', '⚙️'), t('settings.title'), t('profile.row_settings_state'))}</div>
    ${acc ? '<div class="prof-rows prof-settings-entry" id="prof-friends"></div><div class="prof-rows prof-settings-entry" id="prof-brotherhood"></div>' : ''}
    ${acc ? '' : `<section class="settings-section profile-guest">
      <p class="profile-line">${t('profile.guest_hint')}</p>
      <button type="button" class="account-submit-btn profile-action" data-profile-go="settings">${t('profile.btn_login')}</button>
    </section>`}
    <section class="settings-section" aria-labelledby="prof-progress-title">
      <div class="settings-section-label" id="prof-progress-title">${t('profile.progress_title')}</div>
      <dl class="profile-stats">${tiles}</dl>
      <div class="profile-links"><button type="button" class="profile-link" data-profile-go="stats" id="btn-profile-stats">📊 ${t('profile.btn_all_stats')}</button></div>
    </section>
    ${acc ? `<section class="settings-section profile-badges-section" id="profile-badges-section" aria-labelledby="profile-badges-title">
      <div class="settings-section-label" id="profile-badges-title">${t('badges.section')} ${DigHelp.tipHtml('badges')}</div>
      <div id="badges-summary" class="badges-summary" aria-live="polite"></div>
      <div class="profile-links"><button type="button" class="profile-link" data-prof-tab-go="badges" id="btn-profile-badges">${t('profile.btn_badges')} ›</button></div>
    </section>` : ''}`;
}

/** Blocs cassés à la main validés par le serveur (toutes saisons, même compteur que les badges). */
function _profileManualText() {
  const d = _badgesCache?.uid === _account?.id ? _badgesCache.data : null;
  return d && Number.isFinite(Number(d.manualBlocks)) ? Number(d.manualBlocks).toLocaleString(I18n.intl()) : '…';
}
function _renderProfileManualTile(data) {
  const dd = document.querySelector('#prof-manual dd');
  if (dd) dd.textContent = data ? _profileManualText() : '—';
}

/** « Toutes mes statistiques » : fiche (aucune grande grille dans le défilement du Profil). */
function _showProfileStats(opener) {
  const lang = I18n.intl();
  const n = v => Number(v || 0).toLocaleString(lang);
  const st = GameState.stats || {};
  const ss = GameState.seasonStats || {};
  const acc = _account;
  const bd = acc && _badgesCache?.uid === acc.id ? _badgesCache.data : null;
  const line = (k, v) => ({ label: t(k), text: String(v) });
  const extra = [
    line('profile.stat_depth_now', t('stats.depth_val', { n: GameState.depth })),
    line('profile.stat_depth_record', t('stats.depth_val', { n: Math.max(ss.maxDepth || 0, GameState.depth) })),
    line('profile.stat_pickaxe', t('stats.pickaxe_val', { n: GameState.pickaxeLevel })),
    line('profile.stat_damage', NumFmt.damage(GameState.damage)),
    ...(bd ? [{ label: `${t('profile.stat_manual')} (${t('profile.stat_manual_sub')})`, text: n(bd.manualBlocks) }] : []),
    line('profile.stat_manual_season', n(ss.manualBlocks)),
    line('profile.stat_blocks_all', n(st.blocksDestroyed)),
    line('profile.stat_coins', n(st.totalCoinsEarned)),
    line('profile.stat_chests', n(st.chestsFound)),
    line('profile.stat_gems', n(st.gemsFound)),
    line('profile.stat_relics', n(Object.values(GameState.relics || {}).filter(l => l > 0).length)),
    line('profile.stat_collection', n((GameState.collection || []).length)),
    line('profile.stat_daily_day', GameState.daily?.streakDay > 0 ? t('profile.daily_day_val', { n: n(GameState.daily.streakDay), max: 7 }) : '—'),
    ...(bd?.streak ? [line('profile.stat_mining_streak', t('profile.days_val', { n: n(bd.streak.current) })),
      line('profile.stat_active_days', n(bd.activeDays))] : []),
    ...(acc && _pointsData ? [line('points.balance', t('points.pts', { n: n(_pointsData.balance) }))] : []),
    { text: t('profile.stats_note'), note: true },
  ];
  _openItemSheet({ found: true, icon: '📊', title: t('profile.btn_all_stats'), extra }, opener);
}

/** Ligne d'accès du Profil : pictogramme, titre, précision, chevron. */
function _profileRow(attrs, icon, title, state) {
  return `<button type="button" class="prof-row" ${attrs}>
      <span class="prof-row-ico" aria-hidden="true">${icon}</span>
      <span class="prof-row-main"><span class="prof-row-title">${title}</span>${state ? `<span class="prof-row-state">${state}</span>` : ''}</span>
      <span class="prof-row-chev" aria-hidden="true">›</span></button>`;
}

/** Compte : une ligne par entrée ; Discord et parrainage dans une sous-vue. */
function _profileAccountHtml() {
  const acc = _account;
  if (acc && _profSub === 'discord') return `<button type="button" class="profile-link prof-sub-back" data-prof-sub-back="1">‹ ${t('profile.tab_account')}</button>${_discordCardHtml()}`;
  if (acc && _profSub === 'referral') return `<button type="button" class="profile-link prof-sub-back" data-prof-sub-back="1">‹ ${t('profile.tab_account')}</button>${_referralCardHtml()}`;
  const row = _profileRow;
  return `<nav class="prof-rows" aria-label="${escapeHtml(t('profile.tab_account'))}">
    ${acc ? row('data-prof-sub="discord" id="prof-row-discord"', '🎮', t('profile.row_linked'), _profileDiscordState()) : ''}
    ${acc ? row('data-prof-sub="referral" id="prof-row-referral"', '🤝', t('referral.title'), _profileReferralState()) : ''}
    ${row('data-profile-go="settings" id="prof-row-settings"', UiIcons.html('parametres', '⚙️'), t('settings.title'), t('profile.row_settings_state'))}
    ${row('data-profile-go="privacy" id="prof-row-privacy"', '🔒', t('profile.privacy_title'), escapeHtml(t('profile.row_privacy_state')))}
  </nav>`;
}

function _profileDiscordState() {
  const d = _discordStatus;
  if (d?.linked) return t('discord.linked_as', { name: escapeHtml(d.linked.name) });
  if (d && !d.available) return escapeHtml(t('profile.discord_soon'));
  return escapeHtml(t('discord.not_linked'));
}
function _profileReferralState() {
  const d = _referralData?.uid === _account?.id ? _referralData : null;
  if (!d) return escapeHtml(t('badges.loading'));
  if (d.error) return escapeHtml(t('referral.error'));
  if (!d.view?.enabled || !d.view?.link) return escapeHtml(t('profile.referral_off'));
  return escapeHtml(t('profile.referral_count', { n: Number(d.view.registered || 0).toLocaleString(I18n.intl()) }));
}

/** Lignes de Compte relues (statut Discord / parrainage arrivé après le rendu). */
function _refreshProfileAccountRows() {
  if (!isViewActive('profile') || _profTab !== 'account' || _profSub) return;
  const panel = document.getElementById('prof-panel');
  if (!panel) return;
  const had = document.activeElement?.id;
  panel.innerHTML = _profileAccountHtml();
  if (had && panel.querySelector(`#${CSS.escape(had)}`)) panel.querySelector(`#${CSS.escape(had)}`).focus({ preventScroll: true });
}

function _setProfileTab(tab, { focus = false, returnTo = null } = {}) {
  if (!PROFILE_TABS.includes(tab)) tab = 'overview';
  const view = document.getElementById('view-profile');
  if (_profTab === 'overview' && tab !== 'overview' && view) { _profScroll = view.scrollTop; _profReturn = returnTo; }
  const fromTab = _profTab;
  _profTab = tab;
  _profSub = null;
  for (const k of PROFILE_TABS) {
    const btn = document.getElementById(`prof-tab-${k}`);
    if (!btn) continue;
    const on = k === tab;
    btn.setAttribute('aria-selected', String(on));
    btn.tabIndex = on ? 0 : -1;
    btn.classList.toggle('is-active', on);
  }
  _profPendingScroll = tab === 'overview' && fromTab !== 'overview' ? _profScroll : null;
  _renderProfilePanel();
  if (view) view.scrollTop = _profPendingScroll ?? 0;
  if (tab === 'overview' && _profReturn) {
    const el = document.querySelector(_profReturn);
    _profReturn = null;
    if (el) { el.focus({ preventScroll: true }); return; }
  }
  if (focus) document.getElementById(`prof-tab-${tab}`)?.focus({ preventScroll: true });
}

function _openProfileSub(sub) {
  if (!PROFILE_SUBS.includes(sub) || !_account) return;
  _profSub = sub;
  _renderProfilePanel();
  const view = document.getElementById('view-profile');
  if (view) view.scrollTop = 0;
  document.querySelector('#prof-panel .prof-sub-back')?.focus({ preventScroll: true });
}

function _closeProfileSub() {
  const sub = _profSub;
  if (!sub) return;
  _profSub = null;
  _renderProfilePanel();
  document.getElementById(`prof-row-${sub}`)?.focus({ preventScroll: true });
}

/** Un niveau plus haut : sous-vue → liste Compte → Aperçu. false si déjà à l'Aperçu. */
function _profileUp() {
  if (_profSub) { _closeProfileSub(); return true; }
  if (_profTab !== 'overview') { _setProfileTab('overview', { focus: true }); return true; }
  return false;
}

/** On quitte la vue Profil : Aperçu par défaut au prochain affichage. */
function _leaveProfile() {
  _profTab = 'overview'; _profSub = null; _profReturn = null; _profScroll = 0;
}

function _onProfileClick(e) {
  const tabBtn = e.target.closest('[data-prof-tab]');
  if (tabBtn) { if (tabBtn.dataset.profTab !== _profTab || _profSub) _setProfileTab(tabBtn.dataset.profTab); return; }
  const go = e.target.closest('[data-prof-tab-go]');
  if (go) { _setProfileTab(go.dataset.profTabGo, { returnTo: go.id ? `#${go.id}` : null }); if (go.dataset.profSubGo) { _openProfileSub(go.dataset.profSubGo); return; } document.getElementById(`prof-tab-${_profTab}`)?.focus({ preventScroll: true }); return; }
  const sub = e.target.closest('[data-prof-sub]');
  if (sub) { _openProfileSub(sub.dataset.profSub); return; }
  if (e.target.closest('[data-prof-sub-back]')) { _profileUp(); return; }
  const act = e.target.closest('[data-profile-go]');
  if (act) {
    const k = act.dataset.profileGo;
    if (k === 'settings') switchView('settings');
    else if (k === 'stats') _showProfileStats(act);
    else if (k === 'privacy') _openItemSheet({ found: true, icon: '🔒', title: t('profile.privacy_title'), story: t('profile.public_info'), extra: [{ text: t('profile.private_info') }] }, act);
    return;
  }
  if (e.target.closest('#btn-profile-back')) switchView(_previousView, { keepCollectionTab: true });
}

function _onProfileKey(e) {
  if (e.key === 'Escape' && !e.target.closest?.('input, textarea') && _profileUp()) { e.preventDefault(); return; }
  if (e.key === 'Escape' && e.target.id === 'badges-search' && !e.target.value && _profileUp()) { e.preventDefault(); return; }
  if (!e.target.closest?.('#profile-tabs')) return;
  // Clavier (motif « tablist ») : ← → Début Fin, activation immédiate
  const i = PROFILE_TABS.indexOf(_profTab);
  const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: PROFILE_TABS.length - 1 }[e.key];
  if (next === undefined) return;
  e.preventDefault();
  _setProfileTab(PROFILE_TABS[(next + PROFILE_TABS.length) % PROFILE_TABS.length], { focus: true });
}

// ── Compte Discord lié (#104) : carte « Comptes liés » du Profil ──────────────
// Liaison OAuth2 Discord (scope identify) d'un compte DIG! déjà connecté ; aucun e-mail Discord.
// Le serveur décide seul du fragment de bienvenue (un seul à vie par compte et par compte Discord).
let _discordBusy = false;
let _discordCollecting = false;

function _discordDate(v) {
  if (!v) return '';
  const d = new Date(String(v).replace(' ', 'T') + (String(v).includes('Z') ? '' : 'Z'));
  return isNaN(d) ? '' : d.toLocaleDateString(I18n.intl(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' });
}

function _discordCardHtml() {
  const d = _discordStatus;
  const head = `<div class="settings-section-label">🔗 ${t('discord.section')}</div>`;
  const title = `<div class="discord-row"><span class="discord-title">🎮 Discord</span>`;
  if (!d) return `<section class="settings-section discord-card" id="discord-card">${head}${title}<span class="discord-state">${t('discord.not_linked')}</span></div></section>`;
  const privacy = `<p class="profile-note">${t('discord.privacy')}</p>`;
  const frag = UiIcons.html('fragments', '🔮');
  let bonus = '';
  if (d.bonus && d.bonus.status !== 'revoked') {
    bonus = `<p class="profile-line discord-bonus">${frag} ${t(d.bonus.delivered ? 'discord.bonus_received' : 'discord.bonus_pending',
      { n: d.bonus.fragments, date: _discordDate(d.bonus.creditedAt) })}</p>`;
  } else if (d.linked?.rewardNote && d.linked.rewardNote !== 'credited') {
    const key = `discord.note_${d.linked.rewardNote}`;
    bonus = t(key) !== key ? `<p class="profile-note">${t(key, { days: d.rule?.minAccountDays })}</p>` : '';
  }
  if (d.linked) {
    return `<section class="settings-section discord-card" id="discord-card">${head}${title}
        <span class="discord-state is-linked">${t('discord.linked_as', { name: escapeHtml(d.linked.name) })}</span></div>
      <p class="profile-note">${t('discord.linked_since', { date: _discordDate(d.linked.linkedAt) })}</p>
      ${bonus}
      ${d.available ? `<button type="button" class="account-link-btn" id="btn-discord-refresh">${t('discord.btn_refresh')}</button>` : ''}
      <details class="account-details">
        <summary>${t('discord.unlink_title')}</summary>
        <form class="account-form" id="form-discord-unlink" novalidate>
          ${_accInput('acc-discord-unlink-password', 'password', t('account.label_password'), 'current-password')}
          <p class="account-hint">${t('discord.unlink_hint')}</p>
          <button type="submit" class="account-submit-btn" id="btn-discord-unlink">${t('discord.btn_unlink')}</button>
          <p class="account-msg" id="acc-discord-unlink-msg" role="status"></p>
        </form>
      </details>
      ${privacy}
    </section>`;
  }
  if (!d.available) {
    return `<section class="settings-section discord-card" id="discord-card">${head}${title}
        <span class="discord-state">${t('discord.not_linked')}</span></div>
      <p class="profile-line">${t(d.reason === 'paused' ? 'discord.paused' : 'discord.soon')}</p>
    </section>`;
  }
  const rule = d.rule?.rewardsEnabled
    ? `<p class="profile-line discord-bonus">${frag} ${t('discord.reward_rule', { n: d.rule.fragments })}</p>
       ${d.rule.minAccountDays > 0 ? `<p class="profile-note">${t('discord.reward_age', { days: d.rule.minAccountDays })}</p>` : ''}`
    : '';
  return `<section class="settings-section discord-card" id="discord-card">${head}${title}
      <span class="discord-state">${t('discord.not_linked')}</span></div>
    <p class="profile-line">${t('discord.intro')}</p>
    ${bonus || rule}
    <button type="button" class="account-submit-btn discord-link-btn" id="btn-discord-link">${t('discord.btn_link')}</button>
    <p class="account-msg" id="discord-msg" role="status" aria-live="polite"></p>
    ${privacy}
  </section>`;
}

function _rerenderDiscordCard() {
  const container = document.getElementById('view-profile');
  const card = container?.querySelector('#discord-card');
  if (!card) { _refreshProfileAccountRows(); return; }
  const tmp = document.createElement('div');
  tmp.innerHTML = _discordCardHtml();
  card.replaceWith(tmp.firstElementChild);
  _bindDiscordCard(container);
}

/** Départ vers le consentement Discord : dernier enregistrement local et cloud, puis navigation. */
async function _startDiscordLink() {
  if (_discordBusy || !_account) return;
  _discordBusy = true;
  const msg = txt => { const el = document.getElementById('discord-msg'); if (el) { el.textContent = txt; el.classList.add('is-error'); } };
  try {
    const { ok, data } = await _apiFetch('POST', '/api/discord/link/start', {});
    if (!ok || !data?.url) {
      const key = `discord.start_${data?.code || 'error'}`;
      msg(t(key) !== key ? t(key) : t('discord.msg_error'));
      return;
    }
    Save.save();
    await _syncToCloud();
    location.assign(data.url);
  } catch (_) { msg(t('discord.msg_error')); }
  finally { _discordBusy = false; }
}

function _bindDiscordCard(container) {
  container.querySelector('#btn-discord-link')?.addEventListener('click', _startDiscordLink);
  container.querySelector('#btn-discord-refresh')?.addEventListener('click', _startDiscordLink);
  _onAccountSubmit('form-discord-unlink', 'acc-discord-unlink-msg', async () => {
    const password = document.getElementById('acc-discord-unlink-password')?.value || '';
    if (!password) return { ok: false, text: t('discord.unlink_password') };
    const { ok, data } = await _apiFetch('POST', '/api/discord/unlink', { password });
    if (!ok) return { ok: false, text: data?.code === 'password' ? t('discord.unlink_wrong') : (data?.error || t('account.err_generic')) };
    await _loadAccount();
    showAchievement('🎮', t('discord.unlinked'));
    if (isViewActive('profile')) renderProfile();
    return { ok: true, text: t('discord.unlinked') };
  });
}

/**
 * Fragment de bienvenue Discord crédité par le serveur : versé dans la sauvegarde (même parcours que
 * le parrainage : état local envoyé d'abord, puis versement atomique côté serveur, rejeu sans effet).
 */
async function _collectDiscordFragments() {
  if (_discordCollecting || !_account || !_cloudReady || !(_discordStatus?.pendingFragments > 0)) return;
  _discordCollecting = true;
  try {
    Save.save();
    await _syncToCloud();
    const { ok, status, data } = await _apiFetch('POST', '/api/me/discord/collect', { controllerId: _tabId });
    if (!ok) {
      if (status === 409 && data?.notController) _lockPlay(data.adminReset ? 'reset' : 'device');
      return;
    }
    if (_discordStatus) _discordStatus.pendingFragments = 0;
    if (!data.delivered) return;
    GameState.relicFragments = data.newRelicFragments;
    if (data.revision) _setCloudMeta(data.revision);
    renderStats();
    _relicBadge();
    Save.save();
    if (_discordStatus?.bonus) _discordStatus.bonus.delivered = true;
    showAchievement('🎮', t('discord.credited', { n: data.delivered }), 'success');
    if (isViewActive('profile')) _rerenderDiscordCard();
  } catch (_) { /* nouvel essai au prochain chargement du Profil ou de la session */ }
  finally { _discordCollecting = false; }
}

// ── Parrainage bêta (#99) : carte « Inviter des amis » du Profil ──────────────
let _referralData = null;       // { uid, at, view } — dernière réponse de GET /api/me/referral
let _referralReq = 0;
let _referralAttached = false;  // inscription qui vient d'être rattachée à un parrain
let _referralCollecting = false;
const REFERRAL_TTL = 60_000;

function _referralCardHtml() {
  const d = _referralData?.uid === _account?.id ? _referralData : null;
  const head = `<div class="settings-section-label">🤝 ${t('referral.title')}</div>`;
  if (!d) return `<section class="settings-section referral-card" id="referral-card">${head}<p class="profile-line">${t('badges.loading')}</p></section>`;
  if (d.error) return `<section class="settings-section referral-card" id="referral-card">${head}<p class="profile-line">${t('referral.error')}</p></section>`;
  const v = d.view;
  if (!v.enabled || !v.link) return `<section class="settings-section referral-card" id="referral-card">${head}<p class="profile-line">${t(v.ineligible ? 'referral.ineligible' : 'referral.disabled')}</p></section>`;
  const lang = I18n.intl();
  const n = x => Number(x || 0).toLocaleString(lang);
  const r = v.rules || {};
  const text = DigReferral.message(v.link);
  const [before, after = ''] = escapeHtml(text).split(escapeHtml(v.link));
  const share = DigReferral.canShare();
  const copyMsg = main => `<button type="button" class="account-submit-btn${main ? ' referral-main' : ' referral-alt'}" id="btn-referral-copy-message">📋 ${t('referral.copy_message')}</button>`;
  return `<section class="settings-section referral-card" id="referral-card">${head}
    <p class="profile-line">${t('referral.intro')}</p>
    <div class="referral-actions">
      ${share ? `<button type="button" class="account-submit-btn referral-main" id="btn-referral-share">📤 ${t('referral.share')}</button>` : copyMsg(true)}
      <a class="account-submit-btn referral-wa" id="btn-referral-whatsapp" href="${escapeHtml(DigReferral.whatsappUrl(text))}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(t('referral.whatsapp_aria'))}">WhatsApp</a>
      ${share ? copyMsg(false) : ''}
      <button type="button" class="account-submit-btn referral-alt" id="btn-referral-copy">🔗 ${t('referral.copy')}</button>
    </div>
    <p class="account-msg referral-msg" id="referral-msg" role="status" aria-live="polite"></p>
    <p class="referral-message" id="referral-message" role="group" aria-label="${escapeHtml(t('referral.message_label'))}">${before}<span class="referral-link" id="referral-link">${escapeHtml(v.link)}</span>${after}</p>
    <p class="profile-note">${t('referral.paste_hint')}</p>
    <p class="profile-line referral-reward">${r.rewardsEnabled ? `${UiIcons.html('fragments', '🔮')} ${t('referral.reward_rule', { n: r.rewardFragments, blocks: r.activationBlocks })}` : t('referral.no_reward')}</p>
    <details class="referral-egg-rules referral-rules"><summary>ⓘ ${t('referral.rules')}</summary>
      ${r.rewardsEnabled ? `<p class="profile-note">${t('referral.cap_rule', { cap: r.weeklyCap })}</p>` : ''}
      <p class="profile-note">${t('referral.beta_note')}</p></details>
    ${_referralEggHtml(v.egg)}
    <dl class="profile-stats referral-stats">
      <div class="profile-stat"><dt>${t('referral.count_registered')}</dt><dd>${n(v.registered)}</dd></div>
      ${r.rewardsEnabled || v.fragments ? `<div class="profile-stat"><dt>${t('referral.count_fragments')}</dt><dd>${n(v.fragments)}</dd></div>` : ''}
      ${v.waiting ? `<div class="profile-stat"><dt>${t('referral.count_waiting')}</dt><dd>${n(v.waiting)}</dd></div>` : ''}
      ${v.capped ? `<div class="profile-stat"><dt>${t('referral.count_capped')}</dt><dd>${n(v.capped)}</dd></div>` : ''}
    </dl>
  </section>`;
}

/**
 * Aperçu du Profil (#294) : même lien, même message et mêmes actions que la carte complète (Compte), en compact.
 * Parrainage en pause ou compte non éligible (#270) : rien n'est affiché, Compte en donne la raison.
 */
function _inviteCardHtml() {
  const d = _referralData?.uid === _account?.id ? _referralData : null;
  const v = d?.view;
  if (v && (!v.enabled || !v.link)) return '';
  const head = `<div class="invite-head"><span class="prof-row-ico" aria-hidden="true">🤝</span>
      <span class="prof-row-main"><span class="prof-row-title" id="prof-invite-title">${t('referral.title')}</span><span class="prof-row-state">${t('referral.for_new')}</span></span>
      ${v ? `<button type="button" class="profile-link invite-more" id="btn-invite-more" data-prof-tab-go="account" data-prof-sub-go="referral" aria-label="${escapeHtml(t('referral.details'))}" title="${escapeHtml(t('referral.details'))}">ⓘ</button>` : ''}</div>`;
  const wrap = body => `<section class="settings-section invite-card" aria-labelledby="prof-invite-title">${head}${body}</section>`;
  if (!v) return wrap(`<p class="profile-line invite-wait">${t(d?.error ? 'referral.error' : 'badges.loading')}</p>`);
  const text = DigReferral.message(v.link);
  const native = DigReferral.canShare();
  return wrap(`<div class="referral-actions">
      <button type="button" class="account-submit-btn referral-main" id="btn-referral-share"${native ? '' : ' aria-expanded="false" aria-controls="referral-choices"'}>📤 ${t('referral.share')}</button>
    </div>
    <div id="referral-choices" hidden>
      <div class="referral-actions">
        <a class="account-submit-btn referral-wa" id="btn-referral-whatsapp" href="${escapeHtml(DigReferral.whatsappUrl(text))}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(t('referral.whatsapp_aria'))}">WhatsApp</a>
        <button type="button" class="account-submit-btn referral-alt" id="btn-referral-copy-message">📋 ${t('referral.copy_message')}</button>
      </div>
      <p class="profile-note">${t('referral.paste_hint')}</p>
    </div>
    <div class="invite-link">
      <span class="referral-link" id="referral-link" role="group" aria-label="${escapeHtml(t('referral.link_label'))}">${escapeHtml(v.link)}</span>
      <button type="button" class="profile-link" id="btn-referral-copy">🔗 ${t('referral.copy')}</button>
    </div>
    <p class="account-msg referral-msg" id="referral-msg" role="status" aria-live="polite"></p>
    <p class="referral-message" id="referral-message" role="group" aria-label="${escapeHtml(t('referral.message_label'))}" hidden>${escapeHtml(text)}</p>`);
}

/** Œuf de parrainage (#157) : progression compacte, règles à la demande (ⓘ). */
function _referralEggHtml(e) {
  if (!e || !e.enabled) return '';
  const lang = I18n.intl();
  const n = x => Number(x || 0).toLocaleString(lang);
  const pct = Math.round(Math.min(1, (e.qualified || 0) / Math.max(1, e.goal)) * 100);
  const img = e.eggImage ? `<img class="referral-egg-img" src="${escapeHtml(e.eggImage)}" alt="" loading="lazy">` : '<span class="referral-egg-img" aria-hidden="true">🥚</span>';
  const body = e.awarded
    ? `<p class="profile-line referral-egg-done">✅ ${t('referral.egg_done')}</p>`
    : `<div class="referral-egg-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${e.goal}" aria-valuenow="${e.qualified}"><span style="width:${pct}%"></span></div>`;
  return `<div class="referral-egg${e.awarded ? ' is-done' : ''}">${img}<div class="referral-egg-txt">
      <b>${t('referral.egg_title')}</b> <span class="referral-egg-count">${t('referral.egg_progress', { q: n(e.qualified), g: n(e.goal), d: n(e.depth) })}</span>
      ${body}
      <details class="referral-egg-rules"><summary>ⓘ</summary><p class="profile-note">${t('referral.egg_rules', { g: n(e.goal), d: n(e.depth), m: n(e.minManualBlocks) })}</p></details>
    </div></div>`;
}

function _bindReferralCard(container) {
  const $ = sel => container.querySelector(sel);
  const msg = txt => { const el = $('#referral-msg'); if (el) el.textContent = txt; };
  const link = () => $('#referral-link')?.textContent || '';
  const copy = async (text, el, done) => {
    if (await DigReferral.copy(text)) { msg(t(done)); return; }
    msg(t('referral.copy_failed'));
    if (el) { el.hidden = false; getSelection()?.selectAllChildren(el); }   // texte déjà sélectionné : il reste à toucher « Copier »
  };
  const copyMessage = () => copy(DigReferral.message(link()), $('#referral-message'), 'referral.message_copied');
  $('#btn-referral-copy')?.addEventListener('click', () => copy(link(), $('#referral-link'), 'referral.copied'));
  $('#btn-referral-copy-message')?.addEventListener('click', copyMessage);
  const choices = $('#referral-choices');   // Aperçu (#294) : WhatsApp et copie du message, à la demande
  $('#btn-referral-share')?.addEventListener('click', async e => {
    msg('');
    if (choices && !DigReferral.canShare()) { choices.hidden = !choices.hidden; e.currentTarget.setAttribute('aria-expanded', String(!choices.hidden)); return; }
    if (await DigReferral.share(DigReferral.message(link())) !== 'failed') return;   // annulation : sans effet
    if (choices) choices.hidden = false;
    await copyMessage();
  });
}

async function _loadReferral() {
  const req = ++_referralReq;
  const uid = _account?.id;
  let res;
  try { res = await _apiFetch('GET', '/api/me/referral'); } catch (_) { res = null; }
  if (req !== _referralReq || uid !== _account?.id) return;
  _referralData = res?.ok ? { uid, at: Date.now(), view: res.data } : { uid, at: Date.now() - REFERRAL_TTL + 10_000, error: true };
  if (isViewActive('profile')) _rerenderReferralCard();
  if (res?.ok && res.data.pendingFragments > 0) _collectReferralFragments();
}

function _rerenderReferralCard() {
  const container = document.getElementById('view-profile');
  const card = container?.querySelector('#referral-card');
  const box = container?.querySelector('#prof-invite');
  if (box) {   // #294 : même lien déjà à l'écran → rien ne bouge (choix ouverts, message, focus)
    const link = _referralData?.view?.enabled ? _referralData.view.link : null;
    if (link && box.querySelector('#referral-link')?.textContent === link) return;
    box.innerHTML = _inviteCardHtml();
    _bindReferralCard(box);
    return;
  }
  if (!card) { _refreshProfileAccountRows(); return; }
  const tmp = document.createElement('div');
  tmp.innerHTML = _referralCardHtml();
  const next = tmp.firstElementChild;
  card.replaceWith(next);
  _bindReferralCard(container);
}

/**
 * Fragments de parrainage crédités par le serveur : versés dans la sauvegarde (même parcours que
 * l'ouverture d'un coffre : état local envoyé d'abord, puis versement atomique côté serveur).
 */
async function _collectReferralFragments() {
  if (_referralCollecting || !_account || !_cloudReady) return;
  _referralCollecting = true;
  try {
    Save.save();
    if (await _syncToCloud() === 'adopted') { /* sauvegarde serveur reprise : on verse quand même ci-dessous */ }
    const { ok, status, data } = await _apiFetch('POST', '/api/me/referral/collect', { controllerId: _tabId });
    if (!ok) {
      if (status === 409 && data?.notController) _lockPlay(data.adminReset ? 'reset' : 'device');
      return;
    }
    if (!data.delivered) return;
    GameState.relicFragments = data.newRelicFragments;
    if (data.revision) _setCloudMeta(data.revision);
    renderStats();
    _relicBadge();
    Save.save();
    showAchievement('🤝', t('referral.credited', { n: data.delivered }), 'success');
    if (_referralData?.view) _referralData.view.pendingFragments = 0;
  } catch (_) { /* nouvel essai au prochain chargement du Profil ou de la session */ }
  finally { _referralCollecting = false; }
}

// ── Rendu paramètres ─────────────────────────────────────────────────────────

function renderSettings() {
  const container = document.getElementById('view-settings');
  if (!container) return;

  const current = I18n.getCurrent();

  // Sélecteur compact (#42) : un bouton « drapeau + langue » qui déplie une courte liste
  const curLang = I18n.LANGS.find(l => l.code === current) || I18n.LANGS[0];
  const optionsHtml = I18n.LANGS.map(lang => `
    <button type="button" class="lang-option${lang.code === current ? ' is-active' : ''}"
      data-lang="${lang.code}" lang="${lang.code}"
      aria-pressed="${lang.code === current}">
      ${lang.flagSvg}
      <span class="lang-option-name">${lang.label}</span>
      <span class="lang-option-check" aria-hidden="true">✓</span>
    </button>`).join('');

  // ── Section compte ──
  const accountHtml = _accountSectionHtml();

  // Compte en premier → plus visible, puis langue
  container.innerHTML = `
    <div class="view-title-bar">${t('settings.title')}</div>
    <div class="prof-rows help-entry">${_profileRow(`id="help-open" aria-haspopup="dialog" aria-label="${escapeHtml(t('help.btn_aria'))}"`, UiIcons.html('aide', '?'), t('help.title'), escapeHtml(t('help.intro.title')))}</div>
    ${accountHtml}
    ${typeof DigPush !== 'undefined' ? `<div class="prof-rows push-entry" data-disc-node="set:push">${_profileRow('id="push-open" aria-haspopup="dialog"', '📳', t('push.title'), escapeHtml(DigPush.rowState()))}</div>` : ''}
    <div class="settings-section settings-section-lang">
      <div class="settings-section-label" id="lang-title">${t('settings.lang_title')}</div>
      <div class="lang-picker">
        <button type="button" class="lang-current" id="lang-current" lang="${curLang.code}"
          aria-haspopup="true" aria-expanded="false" aria-controls="lang-menu" aria-labelledby="lang-title lang-current">
          ${curLang.flagSvg}
          <span class="lang-option-name">${curLang.label}</span>
          <span class="lang-current-caret" aria-hidden="true">▾</span>
        </button>
        <div class="lang-menu" id="lang-menu" role="group" aria-labelledby="lang-title" hidden>${optionsHtml}</div>
      </div>
    </div>
    <div class="settings-section" id="settings-display">
      <div class="settings-section-label">${t('settings.display_title')}</div>
      <label class="settings-toggle"><input type="checkbox" id="opt-precise"${NumFmt.isPrecise() ? ' checked' : ''}>
        <span>${t('settings.precise_label')}</span></label>
      <p class="settings-hint">${t('settings.precise_hint')}</p>
      ${DigFestive.snowSeason() ? `<label class="settings-toggle"><input type="checkbox" id="opt-snow"${DigFestive.snowAllowed() ? ' checked' : ''}>
        <span>${t('festive.snow_label')}</span></label>
      <p class="settings-hint">${t('festive.snow_hint')}</p>` : ''}
    </div>
    ${DigAudio.settingsSectionHtml(t)}
    ${DigBeta.settingsSectionHtml()}
    <div class="settings-section" id="notif-history"></div>
    ${DigAds.settingsSectionHtml()}
    <details class="settings-section settings-danger" id="settings-danger">
      ${_account?.qa ? '' : `<summary class="settings-section-label">${t('settings.danger_title')}</summary>
      <p class="settings-hint">${t('settings.reset_hint')}</p>
      <button type="button" id="btn-reset">${t('ui.btn_reset')}</button>`}
    </details>
    <p class="settings-legal"><a href="/legal/confidentialite" target="_blank" rel="noopener">${t('ads.privacy_link')}</a></p>
    <button class="settings-back-btn" id="btn-settings-back">
      ${t('settings.btn_back')}
    </button>
    <p class="settings-version">${window.APP_VERSION || '—'}</p>`;

  _bindLangPicker(container);

  _bindAccountSection(container);
  document.getElementById('help-open').addEventListener('click', e => DigHelp.open(null, e.currentTarget));   // Aide générale (#264, ancien « ? » de l'en-tête)
  // Notifications du téléphone (#209) : fenêtre dédiée, rien n'est demandé au navigateur avant le bouton « Activer »
  document.getElementById('push-open')?.addEventListener('click', () => { DigPush.open(); if (typeof DigDiscover !== 'undefined') DigDiscover.visit('set:push'); });
  if (typeof DigDiscover !== 'undefined') setTimeout(() => DigDiscover.render(), 0);
  // Valeurs précises (#81) : affichage seulement, mémorisé sur l'appareil ; le calcul ne change pas
  document.getElementById('opt-precise').addEventListener('change', e => {
    NumFmt.setPrecise(e.target.checked);
    renderStats();
    if (Blocks.current) renderBlock();
  });
  // Neige de décembre (#103) : réglage de cet appareil, indépendant des sons
  document.getElementById('opt-snow')?.addEventListener('change', e => DigFestive.setSnowAllowed(e.target.checked));
  // Sons de pioche et musique (#97) : deux réglages indépendants de cet appareil, éteints par défaut
  DigAudio.bindSettings(container);
  _refreshNotifHistory();
  DigAds.bindSettings(container, renderSettings);
  DigBeta.bindSettings(container, !!_account);
  if (_account?.qa) _mountQaReset(document.getElementById('settings-danger'));   // #270
  container.querySelector('#btn-reset')?.addEventListener('click', _onResetClick);   // #155 : protections inchangées

  // Retour à la vue précédente
  document.getElementById('btn-settings-back')
    .addEventListener('click', () => _viewBack('settings'));   // #194 : Profil s'ils en ont été ouverts, sinon l'onglet
}

/** Ouverture/fermeture du sélecteur de langue compact (#42) : clic, Échap, clic à l'extérieur. */
function _bindLangPicker(container) {
  const toggle = container.querySelector('#lang-current');
  const menu   = container.querySelector('#lang-menu');
  if (!toggle || !menu) return;
  const onOutside = e => { if (!menu.contains(e.target) && !toggle.contains(e.target)) close(false); };
  function close(focusToggle) {
    if (menu.hidden) return;
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onOutside, true);
    if (focusToggle) toggle.focus();
  }
  function open() {
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', onOutside, true);
    (menu.querySelector('.lang-option.is-active') || menu.querySelector('.lang-option'))?.focus();
  }
  toggle.addEventListener('click', () => (menu.hidden ? open() : close(true)));
  container.querySelector('.lang-picker').addEventListener('keydown', e => {
    if (e.key === 'Escape' && !menu.hidden) { e.preventDefault(); close(true); return; }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !menu.hidden) {
      const items = [...menu.querySelectorAll('.lang-option')];
      const i = items.indexOf(document.activeElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
      e.preventDefault();
    }
  });
  menu.querySelectorAll('.lang-option').forEach(btn => {
    btn.addEventListener('click', () => {
      close(false);
      I18n.setLang(btn.dataset.lang);
      renderSettings();
      document.getElementById('lang-current')?.focus();
    });
  });
}

// ── Historique des notifications (Paramètres, #26) ──────────────────────────

var _notifFilter = 'all';   // Paramètres : 'all' | 'mine' (#106)
var _minelogFilter = 'mine';   // Journal : minage par défaut

/** Liste HTML de l'historique (#26), filtrée par catégorie (#106). */
function _notifListHtml(filter, clearId) {
  const entries = NotifLog.list(filter === 'mine' ? { cat: 'mine' } : undefined);
  const lang = I18n.getCurrent();
  const when = at => {
    try { return new Date(at).toLocaleString(lang, { dateStyle: 'short', timeStyle: 'medium' }); }
    catch (_) { return new Date(at).toLocaleString(); }
  };
  const items = entries.map(e => {
    const type = NotifLog.TYPES.includes(e.type) ? e.type : 'info';
    return `
    <li class="notif-entry notif-${type}">
      <div class="notif-meta">
        <span class="notif-type">${escapeHtml(t(`settings.notif_type_${type}`))}</span>
        <time datetime="${escapeHtml(new Date(e.at).toJSON() ?? '')}">${escapeHtml(when(e.at))}</time>
        ${e.count > 1 ? `<span class="notif-count">×${Math.floor(Number(e.count))}</span>` : ''}
      </div>
      <div class="notif-text">${escapeHtml(e.icon)} ${escapeHtml(e.text)}</div>
    </li>`;
  }).join('');
  const btn = (f, label) => `<button type="button" data-notif-filter="${f}" aria-pressed="${filter === f}">${label}</button>`;
  return `
    <div class="notif-filter" role="group" aria-label="${escapeHtml(t('minelog.filter_aria'))}">
      ${btn('mine', t('minelog.filter_mine'))}${btn('all', t('minelog.filter_all'))}
    </div>
    <p class="notif-local-note">${t('minelog.local_note', { n: NotifLog.MAX })}</p>
    ${entries.length
      ? `<ul class="notif-list">${items}</ul>
         <button class="notif-clear-btn" id="${clearId}">${t('settings.notif_clear')}</button>`
      : `<p class="notif-empty">${t(filter === 'mine' ? 'minelog.empty' : 'settings.notif_empty')}</p>`}`;
}

/** Filtre et bouton Effacer d'une liste rendue par _notifListHtml. */
function _wireNotifList(box, clearId, setFilter, rerender) {
  box.querySelectorAll('[data-notif-filter]').forEach(b => b.addEventListener('click', () => {
    const f = b.dataset.notifFilter;
    setFilter(f);
    rerender();
    box.querySelector(`[data-notif-filter="${f}"]`)?.focus();
  }));
  box.querySelector(`#${clearId}`)?.addEventListener('click', () => {
    if (!confirm(t('settings.notif_clear_confirm'))) return;
    NotifLog.clear();
    _refreshNotifHistory();
    if (_minelogOpen()) _renderMinelog();
    _updateMinelogDot();
  });
}

function _refreshNotifHistory() {
  const box = document.getElementById('notif-history');
  if (!box) return;
  box.innerHTML = `<div class="settings-section-label">${t('settings.notif_title')}</div>${_notifListHtml(_notifFilter, 'btn-notif-clear')}`;
  _wireNotifList(box, 'btn-notif-clear', f => { _notifFilter = f; }, _refreshNotifHistory);
}

// ── Journal du minage (#106) : accès direct depuis l'écran Dig, la partie continue derrière ──
var MINELOG_SEEN_KEY = 'dig_minelog_seen';   // var : lu par showAchievement, appelable avant cette ligne au démarrage
let _minelogOpener = null;

function _minelogOpen() { const p = document.getElementById('minelog-panel'); return !!p && !p.hidden; }

function _renderMinelog() {
  const body = document.getElementById('minelog-body');
  if (!body) return;
  body.innerHTML = _notifListHtml(_minelogFilter, 'btn-minelog-clear');
  _wireNotifList(body, 'btn-minelog-clear', f => { _minelogFilter = f; }, _renderMinelog);
}

/** Pastille : nouveaux événements de minage depuis la dernière ouverture du Journal. */
function _updateMinelogDot() {
  const dot = document.querySelector('#btn-minelog .minelog-dot');
  if (!dot) return;
  let seen = 0;
  try { seen = Number(localStorage.getItem(MINELOG_SEEN_KEY)) || 0; } catch (_) {}
  dot.hidden = _minelogOpen() || NotifLog.countSince(seen, { cat: 'mine' }) === 0;
}

function _onMinelogKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); closeMinelog(); return; }
  if (e.key !== 'Tab') return;
  const inner = document.getElementById('minelog-panel-inner');
  const f = [...inner.querySelectorAll('button')].filter(x => x.offsetParent);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && (document.activeElement === first || !inner.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

function openMinelog() {
  const panel = document.getElementById('minelog-panel');
  if (!panel) return;
  _minelogOpener = document.activeElement;
  _renderMinelog();
  panel.hidden = false;
  try { localStorage.setItem(MINELOG_SEEN_KEY, String(Date.now())); } catch (_) {}
  _updateMinelogDot();
  document.getElementById('btn-minelog')?.setAttribute('aria-expanded', 'true');
  document.addEventListener('keydown', _onMinelogKey);
  document.getElementById('minelog-body').scrollTop = 0;
  document.getElementById('btn-minelog-close')?.focus({ preventScroll: true });
}

function closeMinelog() {
  const panel = document.getElementById('minelog-panel');
  if (!panel || panel.hidden) return;
  panel.hidden = true;
  try { localStorage.setItem(MINELOG_SEEN_KEY, String(Date.now())); } catch (_) {}
  _updateMinelogDot();
  document.getElementById('btn-minelog')?.setAttribute('aria-expanded', 'false');
  document.removeEventListener('keydown', _onMinelogKey);
  const o = _minelogOpener;
  _minelogOpener = null;
  if (o && o.isConnected && typeof o.focus === 'function') o.focus({ preventScroll: true });
}

document.getElementById('btn-minelog')?.addEventListener('click', () => (_minelogOpen() ? closeMinelog() : openMinelog()));
document.getElementById('btn-minelog-close')?.addEventListener('click', closeMinelog);
document.getElementById('minelog-panel')?.addEventListener('click', e => { if (e.target.id === 'minelog-panel') closeMinelog(); });

// ── Section compte (Paramètres) ─────────────────────────────────────────────

/** Champ de saisie du formulaire compte. */
function _accInput(id, type, label, autocomplete, extra = '') {
  return `<input class="account-input" id="${id}" type="${type}" placeholder="${label}"
    aria-label="${label}" autocomplete="${autocomplete}" ${extra}>`;
}

function _accountSectionHtml() {
  const head = `<div class="settings-section-label">${t('account.title')}</div>`;

  // Lien « mot de passe oublié » ouvert : prioritaire, connecté ou non (#28)
  if (_resetToken) {
    return `<div class="settings-section">${head}
      <form class="account-form" id="form-account-reset" novalidate>
        <p class="account-hint">${t('account.reset_intro')}</p>
        ${_accInput('acc-new-password', 'password', t('account.label_new_password'), 'new-password', 'maxlength="200"')}
        <p class="account-hint">${t('account.hint_password')}</p>
        <button type="submit" class="account-submit-btn" id="btn-account-reset">${t('account.btn_reset')}</button>
        <button type="button" class="account-link-btn" id="btn-account-reset-cancel">${t('account.btn_cancel')}</button>
        <p class="account-error" id="acc-error" role="alert"></p>
      </form></div>`;
  }

  if (_account) {
    const email = _account.email
      ? `<div class="account-email">
          <span class="account-email-addr">✉️ ${escapeHtml(_account.email)}</span>
          <span class="account-badge ${_account.emailVerified ? 'is-ok' : 'is-warn'}">${
            _account.emailVerified ? t('account.email_verified') : t('account.email_unverified')}</span>
          ${(!_account.emailVerified && _mailEnabled)
            ? `<p class="account-hint" id="acc-verify-why">${t('account.verify_why')}</p>
               <button class="account-link-btn" id="btn-account-send-verify">${t('account.btn_send_verify')}</button>` : ''}
          <p class="account-msg" id="acc-verify-msg" role="status"></p>
        </div>`
      : '';
    const changeEmail = _mailEnabled
      ? `<details class="account-details">
          <summary>${t('account.change_email')}</summary>
          <form class="account-form" id="form-account-change-email" novalidate>
            ${_accInput('acc-new-email', 'email', t('account.label_new_email'), 'email', 'maxlength="254"')}
            ${_accInput('acc-email-password', 'password', t('account.label_password'), 'current-password')}
            <p class="account-hint">${t('account.hint_change_email')}</p>
            <button type="submit" class="account-submit-btn" id="btn-account-change-email">${t('account.btn_change_email')}</button>
            <p class="account-msg" id="acc-email-msg" role="status"></p>
          </form>
        </details>`
      : '';
    return `<div class="settings-section">${head}
      <div class="account-logged">
        <div class="account-username">👤 ${t('account.logged_as', { name: escapeHtml(_account.username) })}</div>
        <button class="account-logout-btn" id="btn-account-logout">${t('account.btn_logout')}</button>
      </div>
      ${email}
      <details class="account-details">
        <summary>${t('account.change_password')}</summary>
        <form class="account-form" id="form-account-change-password" novalidate>
          ${_accInput('acc-cur-password', 'password', t('account.label_current_password'), 'current-password')}
          ${_accInput('acc-new-password', 'password', t('account.label_new_password'), 'new-password', 'maxlength="200"')}
          <p class="account-hint">${t('account.hint_password_others')}</p>
          <button type="submit" class="account-submit-btn" id="btn-account-change-password">${t('account.btn_change_password')}</button>
          <p class="account-msg" id="acc-password-msg" role="status"></p>
        </form>
      </details>
      ${changeEmail}
      ${_socialAccountHtml()}
      ${_xAccountHtml()}
    </div>`;
  }

  if (_accountTab === 'forgot') {
    return `<div class="settings-section">${head}
      <form class="account-form" id="form-account-forgot" novalidate>
        <p class="account-hint">${t('account.forgot_intro')}</p>
        ${_accInput('acc-identifier', 'text', t('account.label_identifier'), 'username', 'maxlength="254"')}
        <button type="submit" class="account-submit-btn" id="btn-account-forgot">${t('account.btn_forgot_send')}</button>
        <button type="button" class="account-link-btn" data-tab="login">${t('account.btn_back_login')}</button>
        <p class="account-msg" id="acc-forgot-msg" role="status"></p>
      </form></div>`;
  }

  const tab = _accountTab === 'register' ? 'register' : 'login';
  // Lien d'invitation périmé (#57) : un message, une action ; pas de formulaire voué à l'échec.
  if (tab === 'register' && DigBeta.inviteBlocked()) {
    return `<div class="settings-section">${head}
      <div class="account-form">
        ${DigBeta.inviteNoticeHtml()}
        <button type="button" class="account-link-btn" data-tab="login">${t('beta.have_account')}</button>
      </div></div>`;
  }
  return `<div class="settings-section">${head}
    <div class="account-tabs">
      <button class="account-tab${tab === 'login'    ? ' is-active' : ''}" data-tab="login">${t('account.tab_login')}</button>
      <button class="account-tab${tab === 'register' ? ' is-active' : ''}" data-tab="register">${t('account.tab_register')}</button>
    </div>
    <form class="account-form" id="form-account-login" novalidate>
      ${tab === 'register' ? DigBeta.inviteNoticeHtml() : ''}
      ${tab === 'register' ? DigReferral.noticeHtml() : ''}
      ${_guestFormNoteHtml(tab)}
      <input class="account-input" id="acc-username" type="text"
        placeholder="${t('account.label_username')}" aria-label="${t('account.label_username')}" autocomplete="username" maxlength="20">
      ${tab === 'register'
        ? `<input class="account-input" id="acc-email" type="email"
            placeholder="${t('account.label_email')}" aria-label="${t('account.label_email')}" autocomplete="email">`
        : ''}
      <input class="account-input" id="acc-password" type="password"
        placeholder="${t('account.label_password')}" aria-label="${t('account.label_password')}" autocomplete="${tab === 'register' ? 'new-password' : 'current-password'}">
      ${(tab === 'register' && DigBeta.showInviteField())
        ? `<input class="account-input" id="acc-invite" type="text" maxlength="20" autocomplete="off" autocapitalize="characters"
            placeholder="${t('beta.invite_label')}" aria-label="${t('beta.invite_label')}">
          <p class="account-hint">${t('beta.invite_required')}</p>`
        : ''}
      ${tab === 'register'
        ? `<p class="account-hint">${t('account.hint_username')}<br>${t('account.hint_email')}<br>${t('account.hint_password')}</p>`
        : ''}
      ${(tab === 'register' && !_mailEnabled) ? `<p class="account-hint" id="acc-no-mail-register">${t('account.no_mail_register')}</p>` : ''}
      <button type="submit" class="account-submit-btn" id="btn-account-submit">
        ${tab === 'login' ? t('account.btn_login') : t('account.btn_register')}
      </button>
      ${(tab === 'login' && _mailEnabled)
        ? `<button type="button" class="account-link-btn" data-tab="forgot">${t('account.btn_forgot')}</button>` : ''}
      ${(tab === 'login' && !_mailEnabled) ? _noMailForgotHtml() : ''}
      <p class="account-error" id="acc-error" role="alert"></p>
    </form>
    ${tab === 'login' ? _socialLoginHtml() : ''}
  </div>`;
}

/**
 * Partie invitée en cours (#95) : ce que deviendra la partie, avant d'envoyer le formulaire.
 * Inscription : rattachée au nouveau compte ; connexion : jamais mélangée à un compte déjà joué.
 */
function _guestFormNoteHtml(tab) {
  if (_account) return '';
  const local = _localSaveData();
  if (!DigGuest.hasProgress(local)) return '';
  const v = DigGuest.values(local);
  const key = tab === 'register' ? 'guest.form_register_note' : 'guest.form_login_note';
  return `<p class="account-hint guest-form-note" id="acc-guest-note">💾 ${escapeHtml(t(key, { coins: NumFmt.coinsExact(Math.round(v.coins * 100)), depth: v.depth }))}</p>`;
}

/**
 * E-mails inactifs (#43) : pas de lien « Mot de passe oublié » automatique. Le joueur sait quoi faire :
 * l'organisateur de la bêta peut lui donner un mot de passe temporaire depuis le panel (#57).
 */
function _noMailForgotHtml() {
  const discord = (typeof DigBeta !== 'undefined') ? DigBeta.discordUrl() : null;
  return `<p class="account-hint" id="acc-no-mail-forgot">${t('account.no_mail_forgot')}${discord
    ? ` <a href="${escapeHtml(discord)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('beta.discord'))}</a>` : ''}</p>`;
}

/**
 * Connexion Google (#28), sous le formulaire de connexion. Bouton visible si le serveur l'ouvre
 * à tous, ou si un compte Google a déjà été lié sur cet appareil (phase de test restreinte).
 */
function _socialLoginHtml() {
  if (!_social) return '';
  let seen = false;
  try { seen = localStorage.getItem(SOCIAL_SEEN_KEY) === '1'; } catch (_) {}
  const pending = _social.pending
    ? `<div class="account-social-pending" role="status">
        <p class="account-hint">${t('account.social_pending_hint')}</p>
        <button type="button" class="account-link-btn" id="btn-social-pending-cancel">${t('account.btn_social_ignore')}</button>
      </div>`
    : '';
  const button = (_social.loginButton || seen)
    ? `<div class="account-social">
        <button type="button" class="account-google-btn" id="btn-social-google">
          <span class="account-google-g" aria-hidden="true">G</span>${t('account.social_continue')}
        </button>
      </div>`
    : '';
  return pending + button;
}

/** Bloc Google du compte connecté (#28) : identité en attente, compte lié, ou lier un compte. */
function _socialAccountHtml() {
  if (!_social) return '';
  const linked = (_social.identities || []).find(i => i.provider === 'google');
  if (_social.pending && _social.pending.email !== undefined) {
    return `<div class="account-social-pending" role="status">
      <p class="account-hint">${t('account.social_confirm', { email: escapeHtml(_social.pending.email || 'Google') })}</p>
      <button type="button" class="account-submit-btn" id="btn-social-pending-link">${t('account.btn_social_confirm')}</button>
      <button type="button" class="account-link-btn" id="btn-social-pending-cancel">${t('account.btn_social_ignore')}</button>
      <p class="account-msg" id="acc-social-pending-msg" role="status"></p>
    </div>`;
  }
  if (linked) {
    return `<div class="account-email">
        <span class="account-email-addr">🔗 ${t('account.social_linked_as', { email: escapeHtml(linked.email || 'Google') })}</span>
      </div>
      <details class="account-details">
        <summary>${t('account.social_unlink_title')}</summary>
        <form class="account-form" id="form-account-social-unlink" novalidate>
          ${_accInput('acc-social-unlink-password', 'password', t('account.label_password'), 'current-password')}
          <p class="account-hint">${t('account.social_unlink_hint')}</p>
          <button type="submit" class="account-submit-btn" id="btn-social-unlink">${t('account.btn_social_unlink')}</button>
          <p class="account-msg" id="acc-social-unlink-msg" role="status"></p>
        </form>
      </details>`;
  }
  if (!_social.canLink) return '';
  return `<details class="account-details">
      <summary>${t('account.social_link_title')}</summary>
      <form class="account-form" id="form-account-social-link" novalidate>
        ${_accInput('acc-social-link-password', 'password', t('account.label_password'), 'current-password')}
        <p class="account-hint">${t('account.social_link_hint')}</p>
        <button type="submit" class="account-submit-btn" id="btn-social-link">${t('account.btn_social_link')}</button>
        <p class="account-msg" id="acc-social-link-msg" role="status"></p>
      </form>
    </details>`;
}

/**
 * Compte X (#51) : statut social vérifié, distinct des badges honorifiques. « Non disponible »
 * explicite tant que la liaison est fermée côté serveur ; la récompense hebdomadaire reste fermée.
 */
function _xAccountHtml() {
  const x = _xStatus;
  const reward = `<p class="account-hint">${t('account.x_reward_off')}</p>`;
  if (!x || !x.available) {
    return `<div class="account-x" id="account-x">
        <span class="account-x-title">${t('account.x_title')}</span>
        <span class="account-x-state">${t('account.x_unavailable')}</span>
      </div>`;
  }
  if (x.linked) {
    return `<div class="account-x" id="account-x">
        <span class="account-x-title">${t('account.x_title')}</span>
        <span class="account-x-badge" title="${escapeHtml(t('account.x_badge_hint'))}">𝕏 @${escapeHtml(x.linked.username)} · ${t('account.x_verified')}</span>
      </div>
      <div class="account-x-block">${reward}</div>
      <details class="account-details">
        <summary>${t('account.x_unlink_title')}</summary>
        <div class="account-x-block">
          <p class="account-hint">${t('account.x_unlink_hint')}</p>
          <button type="button" class="account-submit-btn" id="btn-x-unlink">${t('account.btn_x_unlink')}</button>
          <p class="account-msg" id="acc-x-msg" role="status"></p>
        </div>
      </details>`;
  }
  return `<div class="account-x" id="account-x">
      <span class="account-x-title">${t('account.x_title')}</span>
      <span class="account-x-state">${t('account.x_not_linked')}</span>
    </div>
    <div class="account-x-block">
      <p class="account-hint">${t('account.x_link_hint')}</p>
      <button type="button" class="account-submit-btn" id="btn-x-link">${t('account.btn_x_link')}</button>
      ${reward}
    </div>`;
}

/** Quitte la page vers Google (via Auth0) après un dernier enregistrement local et cloud. */
async function _goToGoogle(url) {
  Save.save();
  if (_account) await _syncToCloud();
  location.assign(url);
}

/** Affiche un message de résultat sous un formulaire du compte. */
function _accMsg(id, text, ok) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('is-ok', !!ok);
  el.classList.toggle('is-error', !ok);
}

/**
 * Erreur d'un formulaire du compte : le message est relié aux champs (lecteurs d'écran) et le
 * focus revient au premier champ vide, sinon au premier champ, pour corriger au clavier (#28).
 */
function _accFocusError(form, msgId) {
  if (!form || !form.isConnected) return;
  const inputs = [...form.querySelectorAll('.account-input')];
  inputs.forEach(el => el.setAttribute('aria-describedby', msgId));
  const target = inputs.find(el => !el.value) || inputs[0];
  if (target) target.focus();
}

/**
 * Formulaire du compte (#28) : soumission par Entrée comme par clic (événement « submit »),
 * un seul envoi à la fois, bouton désactivé pendant l'appel. Le gestionnaire renvoie
 * { ok, text } ; le message s'affiche dans msgId et, en cas d'erreur, le focus revient au champ.
 */
function _onAccountSubmit(formId, msgId, handler) {
  const form = document.getElementById(formId);
  if (!form) return;
  const btn = form.querySelector('button[type="submit"]');
  let busy = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    if (btn) btn.disabled = true;
    form.setAttribute('aria-busy', 'true');
    let res;
    try { res = await handler(); } catch (_) { res = { ok: false, text: t('account.err_generic') }; }
    busy = false;
    if (!form.isConnected) return; // vue re-rendue par le gestionnaire
    if (btn) btn.disabled = false;
    form.removeAttribute('aria-busy');
    if (!res) return;
    _accMsg(msgId, res.text, res.ok);
    if (!res.ok) _accFocusError(form, msgId);
  });
}

/** Bouton désactivé pendant l'appel, réactivé ensuite. */
function _onAccountClick(id, handler) {
  const btn = document.getElementById(id);
  if (!btn) return;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try { await handler(); } catch (_) { /* réseau : message générique ci-dessous */ }
    if (btn.isConnected) btn.disabled = false;
  });
}

function _bindAccountSection(container) {
  const lang = I18n.getCurrent();

  // Onglets et liens de navigation (login / register / forgot)
  container.querySelectorAll('.account-tab, .account-link-btn[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      _accountTab = btn.dataset.tab;
      renderSettings();
    });
  });

  // Logout
  const logoutBtn = document.getElementById('btn-account-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      logoutBtn.disabled = true;
      await _doLogout();
      renderSettings();
    });
  }

  // Nouveau mot de passe depuis le lien reçu par e-mail
  _onAccountSubmit('form-account-reset', 'acc-error', async () => {
    const password = document.getElementById('acc-new-password').value;
    // Compte déjà connecté : dernier envoi de sa progression, puis aucun envoi cloud pendant
    // le changement de session (le serveur connecte ce navigateur au compte du lien).
    const prev = _account;
    if (prev) { Save.save(); await _syncToCloud(); }
    _cloudReady = false;
    const { ok, data } = await _apiFetch('POST', '/api/auth/password/reset', { token: _resetToken, password });
    if (!ok) {
      if (prev) _cloudReady = true;
      return { ok: false, text: data.error || t('account.err_generic') };
    }
    _resetToken = null;
    _accountTab = 'login';
    if (prev && prev.id === data.user.id) {
      _cloudReady = true;
    } else {
      // Autre compte (ou invité) : même chemin qu'une connexion explicite (#18)
      if (prev) { _clearCloudMeta(); Save.purge(); _refreshAllAfterReset(); }
      _account = data.user;
      await _syncAfterLogin(true);
      await _pollSeason();
    }
    await _loadAccount();
    showAchievement('🔑', t('account.reset_ok'));
    _showGuestOutcome();   // partie invitée gardée ou transférée (#95)
    renderSettings();
  });
  const cancelReset = document.getElementById('btn-account-reset-cancel');
  if (cancelReset) cancelReset.addEventListener('click', () => {
    _resetToken = null;
    _accountTab = 'login';
    renderSettings();
  });

  // Mot de passe oublié
  _onAccountSubmit('form-account-forgot', 'acc-forgot-msg', async () => {
    const identifier = document.getElementById('acc-identifier').value.trim();
    const { ok, data } = await _apiFetch('POST', '/api/auth/password/forgot', { identifier, lang });
    return { ok, text: ok ? t('account.forgot_sent') : (data.error || t('account.err_generic')) };
  });

  // Renvoi du lien de vérification
  _onAccountClick('btn-account-send-verify', async () => {
    const { ok, data } = await _apiFetch('POST', '/api/auth/email/send-verification', { lang });
    _accMsg('acc-verify-msg', ok ? t('account.verify_sent') : (data.error || t('account.err_generic')), ok);
  });

  // Changement de mot de passe
  _onAccountSubmit('form-account-change-password', 'acc-password-msg', async () => {
    const currentPassword = document.getElementById('acc-cur-password').value;
    const newPassword     = document.getElementById('acc-new-password').value;
    const { ok, data } = await _apiFetch('POST', '/api/me/password', { currentPassword, newPassword });
    if (ok) {
      document.getElementById('acc-cur-password').value = '';
      document.getElementById('acc-new-password').value = '';
    }
    return { ok, text: ok ? t('account.password_changed') : (data.error || t('account.err_generic')) };
  });

  // Changement d'adresse e-mail (effectif après confirmation par lien)
  _onAccountSubmit('form-account-change-email', 'acc-email-msg', async () => {
    const email    = document.getElementById('acc-new-email').value.trim();
    const password = document.getElementById('acc-email-password').value;
    const { ok, data } = await _apiFetch('POST', '/api/me/email', { email, password, lang });
    if (ok) document.getElementById('acc-email-password').value = '';
    return { ok, text: ok
      ? (data.alreadyVerified ? t('account.email_verified') : t('account.email_change_sent', { email: data.pending }))
      : (data.error || t('account.err_generic')) };
  });

  // Connexion Google (#28)
  _onAccountClick('btn-social-google', () => _goToGoogle('/api/auth/social/start?intent=login'));
  _onAccountClick('btn-social-pending-cancel', async () => {
    await _apiFetch('POST', '/api/auth/social/pending/cancel');
    await _loadAccount();
    renderSettings();
  });
  _onAccountClick('btn-social-pending-link', async () => {
    const { ok, data } = await _apiFetch('POST', '/api/auth/social/pending/link', { lang });
    if (!ok) return _accMsg('acc-social-pending-msg', data.error || t('account.err_generic'), false);
    try { localStorage.setItem(SOCIAL_SEEN_KEY, '1'); } catch (_) {}
    showAchievement('🔗', t('account.social_msg_linked'));
    await _loadAccount();
    renderSettings();
  });
  _onAccountSubmit('form-account-social-link', 'acc-social-link-msg', async () => {
    const password = document.getElementById('acc-social-link-password').value;
    const { ok, data } = await _apiFetch('POST', '/api/auth/social/link/prepare', { password });
    if (!ok) return { ok: false, text: data.error || t('account.err_generic') };
    await _goToGoogle(data.url);
    return null;
  });
  _onAccountSubmit('form-account-social-unlink', 'acc-social-unlink-msg', async () => {
    const password = document.getElementById('acc-social-unlink-password').value;
    const { ok, data } = await _apiFetch('POST', '/api/auth/social/unlink', { password, lang });
    if (!ok) return { ok: false, text: data.error || t('account.err_generic') };
    showAchievement('🔗', t('account.social_unlinked'));
    await _loadAccount();
    renderSettings();
    return null;
  });

  // Compte X (#51)
  _onAccountClick('btn-x-link', () => _goToGoogle('/api/x/start'));
  _onAccountClick('btn-x-unlink', async () => {
    const { ok, data } = await _apiFetch('POST', '/api/x/unlink');
    if (!ok) return _accMsg('acc-x-msg', data.error || t('account.err_generic'), false);
    showAchievement('𝕏', t('account.x_unlinked'));
    await _loadAccount();
    renderSettings();
  });

  // Connexion / inscription
  _onAccountSubmit('form-account-login', 'acc-error', async () => {
    const username = document.getElementById('acc-username').value.trim();
    const email    = (document.getElementById('acc-email')?.value ?? '').trim();
    const password = document.getElementById('acc-password').value;
    // Lien d'invitation valable : le code part seul ; sinon, champ « code » du mode invitation.
    const invite   = DigBeta.inviteAccepted() ? DigBeta.pendingInvite()
      : (document.getElementById('acc-invite')?.value ?? '').trim();
    document.getElementById('acc-error').textContent = '';

    const registering = _accountTab === 'register';
    // Partie invitée (#95) : copie de secours AVANT de créer le compte ou de se connecter
    if (!_account) { Save.save(); const local = _localSaveData(); if (DigGuest.hasProgress(local)) DigGuest.snapshot(local); }
    const error = registering
      ? await _doRegister(username, email, password, invite || undefined)
      : await _doLogin(username, password);
    if (error) return { ok: false, text: error };

    await _syncAfterLogin(true); // connexion explicite → toujours appliquer le cloud
    await _pollSeason();
    try { await _loadAccount(); } catch (_) { /* l'adresse s'affichera au prochain chargement */ }
    renderSettings();
    // Compte créé (#84) : retour direct au bloc, où le tutoriel est proposé, au lieu de rester
    // sur Paramètres sans indication de la suite. Partie invitée (#95) : résultat réel du transfert.
    if (registering) switchView('dig');
    if (!_showGuestOutcome() && registering) showAchievement('✅', t('account.registered_play'));
    // Parrainage (#99) : confirmation du rattachement, sans nom du parrain ni promesse de bonus pour le filleul
    if (registering && _referralAttached) { _referralAttached = false; showAchievement('🤝', t('referral.attached')); }
  });
}

// ── Rendu boutique ────────────────────────────────────────────────────────────
// Rayons en vrais onglets exclusifs (#134, GO propriétaire du 18/12) : un seul contenu visible, rayon mémorisé pour la
// session, liste extensible (ajouter une entrée à SHOP_TABS + son contenu dans _shopPanelHtml/_renderShopPanel).
// Matériaux, runes et bombes n'apparaissent que si le serveur les ouvre à ce compte (réponse asynchrone, mise en cache).
const SHOP_TABS = [   // label() rend du HTML : pictogrammes remplaçables depuis l'atelier (#67-B), textes échappés
  { id: 'materials', async: true,  label: () => `🧱 ${escapeHtml(DigMatShop.tr('title'))}`, cur: 'coins' },
  { id: 'runes',     async: true,  label: () => UiIcons.lead('runes', `🔮 ${escapeHtml(DigRunes.tr('title'))}`), cur: 'coins' },
  { id: 'bombs',     async: true,  label: () => `💣 ${escapeHtml(DigBombs.tr('title'))}`,   cur: 'coins' },
  // #155 : coffres de saison (pièces), auparavant sous les améliorations ; ouverts à tous, invités compris
  { id: 'chests',    async: false, label: () => UiIcons.lead('coffres', t('shopguide.chests')),          cur: 'coins' },
  { id: 'pickaxe',   async: false, label: () => UiIcons.lead('pioche_entretien', t('shop.tab_pickaxe')), cur: 'both', ok: () => PickaxeCharges.isActive() },
  { id: 'gems',      async: false, label: () => UiIcons.lead('gemmes', t('shop.section_gems')),         cur: 'gems' },
  { id: 'boosts',    async: false, label: () => UiIcons.lead('boost', t('shop.section_boosts')),        cur: null },
];
const SHOP_TAB_STORE = 'dig_shop_tab';
let _shopTab = null;      // rayon affiché (mémorisé pour la session)
let _shopTabReq = null;   // rayon demandé par un accès direct (bombe grisée, rune, recharge, village…)
const _shopTabAsked = {}; // rayons asynchrones dont la réponse du serveur est connue
try { _shopTab = sessionStorage.getItem(SHOP_TAB_STORE) || null; } catch (_) { /* stockage indisponible */ }

/** Module d'un rayon asynchrone (null si absent du client). */
function _shopTabModule(id) {
  if (id === 'materials') return typeof DigMatShop !== 'undefined' ? DigMatShop : null;
  if (id === 'runes') return typeof DigRunes !== 'undefined' ? DigRunes : null;
  if (id === 'bombs') return typeof DigBombs !== 'undefined' ? DigBombs : null;
  return null;
}

/** Disponibilité d'un rayon : true / false / null (réponse du serveur pas encore connue). */
function _shopTabState(def) {
  if (!def.async) return def.ok ? !!def.ok() : true;
  const m = _shopTabModule(def.id);
  if (!_account || !m) return false;
  if (m.isOpen()) return true;
  return _shopTabAsked[def.id] ? false : null;
}

/** Accès direct à un rayon : ouvre la Boutique (même chemin que le bouton 🛒, retour au second appui) ou change de rayon. */
function _openShopTab(id) {
  _shopTabReq = id;
  if (isViewActive('shop')) { renderShop(); const v = document.getElementById('view-shop'); if (v) v.scrollTop = 0; }
  else if (typeof _toggleHeaderView === 'function') _toggleHeaderView('shop');
  else switchView('shop');
  if (id === 'pickaxe') _showPickaxeRefill();   // #208
}

/** Solde utile au rayon affiché (pièces, gemmes ou les deux) ; rien pour les rayons payés en euros. */
function _shopBalanceHtml(cur) {
  const coins = `<span class="shop-bal">${UiIcons.html('pieces', '🪙')} <b>${NumFmt.coinsExact(GameState.coinsCents)}</b> <span class="shop-bal-l">${escapeHtml(t('stats.coins'))}</span></span>`;
  const gems = `<span class="shop-bal">${UiIcons.html('gemmes', '💎')} <b>${_fmtN(GameState.gems)}</b> <span class="shop-bal-l">${escapeHtml(t('stats.gems'))}</span>${DigHelp.tipHtml('gems')}</span>`;
  const inner = cur === 'coins' ? coins : cur === 'gems' ? gems : cur === 'both' ? coins + gems : '';
  return inner ? `<div class="shop-balance${cur === 'both' ? ' is-both' : ''}" role="group" aria-label="${escapeHtml(t('shop.balance_label'))}">${inner}</div>` : '';
}

/** Contenu statique d'un rayon (les rayons asynchrones sont remplis par leur module). */
function _shopPanelHtml(id) {
  const disclaimer = `<div class="shop-disclaimer">${t(Monetization.PAYMENTS_ENABLED ? 'shop.disclaimer_live' : 'shop.disclaimer')}</div>`;
  if (id === 'materials') return '<div id="shop-materials"></div>';
  if (id === 'runes') return '<div id="shop-runes"></div>';
  if (id === 'bombs') return '<div id="shop-bombs"></div>';
  if (id === 'pickaxe') return _pickaxeShopHtml();
  if (id === 'chests') return `<div class="shop-chests-tip">${t('ui.section_shop_chests')}${DigHelp.tipHtml('chests')}</div><div id="shop-chests-list"></div><div id="shop-guide-chests"></div>`;
  if (id === 'gems') return `${_shopGuideHtml('gems')}<div class="shop-grid" id="shop-grid-gems"></div>${_fragmentPackShopHtml()}${disclaimer}`;
  if (id === 'boosts') return `<div class="shop-grid shop-grid-2" id="shop-grid-boosts"></div>${disclaimer}`;
  return '';
}

/** Rayon affiché : demande directe, sinon dernier rayon, sinon le premier disponible. Un rayon pas encore confirmé reste choisi. */
function _resolveShopTab() {
  const usable = id => { const d = SHOP_TABS.find(x => x.id === id); return !!d && _shopTabState(d) !== false; };
  if (_shopTabReq && usable(_shopTabReq)) return _shopTabReq;
  if (_shopTab && usable(_shopTab)) return _shopTab;
  const first = SHOP_TABS.find(d => _shopTabState(d) === true);
  return first ? first.id : 'gems';
}

/** Onglet de rayon : pictogramme et texte séparés (téléphone : pictogrammes seuls, nom du rayon choisi dans le titre, #208). */
function _shopTabParts(html) {
  const img = /^(<img[^>]*>)\s*/.exec(html);
  return img ? [img[1], html.slice(img[0].length)] : UiIcons.splitLead(html);
}

function renderShop() {
  const container = document.getElementById('view-shop');
  if (!container) return;
  const active = _resolveShopTab();
  const def = SHOP_TABS.find(d => d.id === active);
  const tabs = SHOP_TABS.map(d => {
    const st = _shopTabState(d);
    const on = d.id === active;
    const [ico, txt] = _shopTabParts(d.label());
    return `<button type="button" role="tab" title="${txt}" class="shop-tab${on ? ' is-active' : ''}" id="shop-tab-${d.id}" data-shop-tab="${d.id}"
      aria-selected="${on}" aria-controls="shop-panel-${d.id}" tabindex="${on ? 0 : -1}"${st === true || on ? '' : ' hidden'}><span class="shop-tab-i" aria-hidden="true">${ico}</span> <span class="shop-tab-l">${txt}</span></button>`;
  }).join('');

  container.innerHTML = `
    <div class="view-title-bar">${UiIcons.lead('boutique', t('ui.view_shop'))}${def ? `<span class="shop-title-cur" aria-hidden="true"> · <b>${_shopTabParts(def.label())[1]}</b></span>` : ''}</div>
    <div class="shop-tabs" role="tablist" id="shop-tabs" aria-label="${escapeHtml(t('shop.tabs_aria'))}">${tabs}</div>
    ${_shopBalanceHtml(def ? def.cur : null)}
    <section class="shop-panel" role="tabpanel" id="shop-panel-${active}" data-shop-panel="${active}" aria-labelledby="shop-tab-${active}">
      ${_shopPanelHtml(active)}
    </section>
  `;

  const bar = container.querySelector('#shop-tabs');
  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-shop-tab]');
    if (b && b.dataset.shopTab !== active) _selectShopTab(b.dataset.shopTab, true);
  });
  // Flèches gauche/droite, Début/Fin : rayon voisin parmi les rayons visibles (modèle « tablist » ARIA)
  bar.addEventListener('keydown', e => {
    const vis = [...bar.querySelectorAll('[data-shop-tab]:not([hidden])')];
    const i = vis.indexOf(document.activeElement);
    if (i < 0) return;
    const j = e.key === 'ArrowRight' ? (i + 1) % vis.length : e.key === 'ArrowLeft' ? (i - 1 + vis.length) % vis.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? vis.length - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    _selectShopTab(vis[j].dataset.shopTab, true);
  });

  _renderShopPanel(container, active);
  // Rayons asynchrones : onglet révélé dès que le serveur ouvre le rayon ; rayon refusé → premier rayon disponible
  for (const d of SHOP_TABS.filter(x => x.async)) {
    const m = _shopTabModule(d.id);
    if (!_account || !m || _shopTabState(d) !== null) continue;
    m.access(_apiFetch).then(ok => {
      _shopTabAsked[d.id] = true;
      if (!container.isConnected || !isViewActive('shop')) return;
      const b = container.querySelector(`#shop-tab-${d.id}`);
      if (b) b.hidden = !ok;
      if (!ok && container.querySelector(`[data-shop-panel="${d.id}"]`)) { if (_shopTabReq === d.id) _shopTabReq = null; renderShop(); }
      else if (ok && !_shopTabReq && !_shopTab && SHOP_TABS.findIndex(x => x.id === d.id) < SHOP_TABS.findIndex(x => x.id === active)) {
        // Première visite : le premier rayon (Matériaux) l'emporte dès qu'il est confirmé
        _selectShopTab(d.id);
      }
    });
  }
}

/** Changement de rayon (clic, clavier ou accès direct) : un seul rayon rendu, choix mémorisé pour la session. */
function _selectShopTab(id, focus = false) {
  _shopTab = id; _shopTabReq = null;
  try { sessionStorage.setItem(SHOP_TAB_STORE, id); } catch (_) { /* stockage indisponible */ }
  renderShop();
  const view = document.getElementById('view-shop');
  if (view) view.scrollTop = 0;
  if (focus) document.getElementById(`shop-tab-${id}`)?.focus({ preventScroll: true });
}

/** Remplit le seul rayon affiché ; un accès direct satisfait devient le rayon mémorisé. */
function _renderShopPanel(container, id) {
  if (_shopTabReq === id) {
    _shopTab = id; _shopTabReq = null;
    try { sessionStorage.setItem(SHOP_TAB_STORE, id); } catch (_) { /* stockage indisponible */ }
  }
  if (id === 'gems') {
    _fillShopGrid('shop-grid-gems', Monetization.SHOP_ITEMS.filter(i => i.type === 'gems'));
    container.querySelector('[data-fragpack-buy]')?.addEventListener('click', _buyFragmentPack);
    _refreshFragmentPack();
  }
  // Pioche et entretien (#71) : remplace les skins de pioche (aucun skin vendu ni possédé)
  if (id === 'pickaxe') {
    _bindPickaxeShop(container);
  }
  if (id === 'boosts') _fillShopGrid('shop-grid-boosts', Monetization.SHOP_ITEMS.filter(i => i.type === 'boost'));
  if (id === 'chests') renderShopChests();
  if (id === 'materials') _renderMaterialShop(container);
  if (id === 'runes') _renderRuneShop(container);
  if (id === 'bombs') _renderBombShop(container);
}

// ── Bombes spécialisées (#146) ───────────────────────────────────────────────────
// Rayon affiché seulement si le serveur ouvre les bombes à ce compte. Le serveur vérifie le bloc visé (dernière
// sauvegarde reçue), la compatibilité et débite ; le client détruit ensuite le bloc : matériau + 1 m, sans pièces,
// jamais compté manuel, aucune charge de pioche.
let _bombShopFocus = false;
function _renderBombShop(container) {
  const host = container.querySelector('#shop-bombs');
  if (!_account || typeof DigBombs === 'undefined' || !host) return;
  DigBombs.access(_apiFetch).then(ok => {
    if (!ok || !host.isConnected) return;
    DigBombs.render(container.querySelector('#shop-bombs'), { api: _apiFetch, buyer: _buyBomb, user: _useBomb, coins: () => GameState.coinsCents,
      onChange: _renderBombHud, openShop: _openBombShop }).then(() => {
      if (!_bombShopFocus) return;
      _bombShopFocus = false;
      // Icône grisée (#146) : formulaire d'achat ouvert sur la bombe compatible la moins puissante → amené à l'écran
      const form = document.querySelector('#shop-bombs .matshop-form');
      if (form) form.closest('li')?.previousElementSibling?.scrollIntoView({ block: 'start' });
    });
  });
}

function _openBombShop() {
  _bombShopFocus = true;
  _openShopTab('bombs');   // rayon 💣 Bombes seul (#134, onglets du 18/12)
}

/** Achat de bombes : sauvegarde envoyée d'abord (solde serveur à jour), main de jeu, puis débit local du montant facturé. */
async function _buyBomb(body) {
  if (!_account) return { ok: false, status: 401, data: null };
  Save.save();
  await _syncToCloud();
  const r = await _apiFetch('POST', '/api/bombs/buy', { ...body, controllerId: _tabId });
  if (!r.ok) {
    if (r.status === 409 && r.data?.notController) { _lockPlay(r.data.adminReset ? 'reset' : 'device'); return { ...r, handled: true }; }
    return r;
  }
  const d = r.data || {};
  if (!d.sandbox && Number.isSafeInteger(d.totalCents)) {
    if (d.duplicate) _applyServerCoins(d);
    else GameState.coinsCents = Math.max(0, GameState.coinsCents - d.totalCents);
    if (d.revision) _setCloudMeta(d.revision);
    renderStats();
    Save.save();
  }
  _renderBombHud();
  return r;
}

/**
 * Utilisation : coups et Auto-Dig suspendus pendant la requête (le bloc visé ne peut pas changer), sauvegarde envoyée
 * d'abord (le serveur vise le bloc de la dernière sauvegarde), puis destruction locale si le serveur accepte.
 */
async function _useBomb(body) {
  if (!_account) return { ok: false, status: 401, data: null };
  const cur = Blocks.current;
  if (!cur || blockAnimating || Save.disabled || cur.hp <= 0) return { ok: false, status: 409, data: { code: 'busy' } };
  if (cur.seq !== body.seq || cur.depth !== body.depth) return { ok: false, status: 409, data: { code: 'block_mismatch' } };
  blockAnimating = true;
  let destroyed = false;
  try {
    Save.save();
    await _syncToCloud();
    if (Blocks.current !== cur) return { ok: false, status: 409, data: { code: 'block_mismatch' } };
    const r = await _apiFetch('POST', '/api/bombs/use', { ...body, controllerId: _tabId });
    if (!r.ok) {
      if (r.status === 409 && r.data?.notController) { _lockPlay(r.data.adminReset ? 'reset' : 'device'); return { ...r, handled: true }; }
      return r;
    }
    const d = r.data || {};
    const name = DigBombs.name(DigBombs.byId(body.item) || { item: body.item });
    const mat = DigBombs.matName(Blocks.idOf(cur.type));
    if (d.sandbox) {
      elBlock.classList.remove('anim-hit'); void elBlock.offsetWidth; elBlock.classList.add('anim-hit');
      showAchievement('💣', DigBombs.tr('used_test', { m: mat }), undefined, { cat: 'mine', ev: 'bomb' });
      return r;
    }
    if (Blocks.current === cur && d.use && d.use.seq === cur.seq) {
      destroyed = true;
      _bombDestroy(DigBombs.tr('used', { m: mat, b: name }));
    }
    return r;
  } finally {
    if (!destroyed) blockAnimating = false;
    _renderBombHud();
  }
}

/**
 * Destruction par une bombe (#146) : matériau compté (stats.minedByType, validé par le serveur à la sauvegarde) et
 * +1 m. Ni pièces, ni gemme, ni trouvaille, ni coffre, ni mission, ni compteur manuel/Auto-Dig, ni charge de pioche.
 */
function _bombDestroy(message) {
  const cur = Blocks.current;
  if (!cur) return;
  const type = cur.type;
  const minedId = Blocks.idOf(Blocks.natureOf(cur));   // rune (#144) : nature tirée validée par le serveur
  if (minedId) GameState.stats.minedByType[minedId] = (GameState.stats.minedByType[minedId] || 0) + 1;
  if (typeof DigRunes !== 'undefined') DigRunes.noteBroken(cur);   // rune active (#144) : bloc transformé compté une fois
  cur.hp = 0;
  GameState.nextDepth();
  if (typeof DigBombs !== 'undefined') DigBombs.clearPending();
  const rect = elBlock.getBoundingClientRect();
  spawnParticles(type.accent);
  screenFlash(type.accent);
  spawnFloatText('💥', 'chest', rect.left + rect.width / 2, rect.top + rect.height / 2 - 40);
  showAchievement('💣', message, 'success', { cat: 'mine', ev: 'bomb' });   // à l'écran seulement (#189)
  renderStats();
  blockAnimating = true;
  elBlock.classList.remove('anim-hit', 'crack-1', 'crack-2', 'crack-3', 'hp-critical');
  void elBlock.offsetWidth;
  elBlock.classList.add('anim-break');
  Save.save();
  _onBlockAnimEnd(BLOCK_BREAK_FALLBACK_MS, () => {
    blockAnimating = false;
    nextBlock();
    Save.save();
  });
}

/**
 * Destruction par la Rage (#166) : le serveur a validé le maintien de 3 s. Moteur NORMAL du bloc (pièces, coffre ouvert
 * une seule fois avec le tirage déterministe du bloc, matériau, +1 m) ; compté manuel seulement si le serveur l'a classé
 * (Rage naturelle ou potion, jamais l'extension VIP). Jamais « fini à la main » (œufs : décidés par le serveur seul), aucune charge de pioche.
 */
function _rageDestroy(brk) {
  const cur = Blocks.current;
  if (!cur || !(cur.hp > 0) || blockAnimating || Save.disabled) return;
  cur.hp = 0;
  const rect = elBlock.getBoundingClientRect();
  // Éclat incandescent (calque enfant .rage-crack : son animationend ne touche pas l'enchaînement anim-break du bloc)
  if (!elBlock.querySelector('.rage-crack')) { const c = document.createElement('span'); c.className = 'rage-crack'; c.setAttribute('aria-hidden', 'true'); elBlock.appendChild(c); }
  elBlock.classList.remove('rage-burst'); void elBlock.offsetWidth; elBlock.classList.add('rage-burst');
  setTimeout(() => elBlock.classList.remove('rage-burst'), 650);
  handleBlockDestroyed(rect.left + rect.width / 2, rect.top + rect.height / 2, brk && brk.ranked ? { isManual: true } : {});
  renderBlock();
  renderStats();
  Save.save();
}

// ── Clés des coffres de la mine (#182) ───────────────────────────────────────────
// Bouton visible seulement sur un coffre qui a sa clé. Le serveur vérifie le bloc et débite ; le coffre s'ouvre ensuite par le moteur
// normal (même tirage déterministe, +1 m), sans bloc manuel, sans œuf, sans jauge de Rage ni charge de pioche.
const KEY_TURN_MS = 700;
/** Un toucher : confirmation, sauvegarde envoyée, débit serveur, ouverture. Coups et Auto-Dig suspendus pendant ce temps. */
async function _useKey() {
  const cur = Blocks.current, key = DigKeys.forBlock(cur);
  if (!_account || !key || blockAnimating || Save.disabled || !(cur.hp > 0)) return;
  if (!key.owned) { if (typeof DigVillage !== 'undefined') DigVillage.goTo(DigKeys.workshop()); return; }
  const chest = Blocks.displayName(cur.type), test = DigKeys.isTest();
  blockAnimating = true;
  let done = false;
  try {
    const yes = await _shopConfirm({
      title: DigKeys.tr('title'), item: { imageUrl: key.image }, itemTitle: chest,
      rows: [[DigKeys.name(key), `${key.owned} → ${key.owned - 1}`, true]],
      note: DigKeys.tr(test ? 'note_test' : 'note'), okLabel: DigKeys.tr('open'), backLabel: DigKeys.tr('back'),
    });
    if (!yes || Blocks.current !== cur) return;
    Save.save();
    await _syncToCloud();
    const r = await DigKeys.use(key, cur, _tabId);
    if (!r.ok) {
      if (r.status === 409 && r.data?.notController) _lockPlay(r.data.adminReset ? 'reset' : 'device');
      else showAchievement('🗝️', DigKeys.errorText(r), 'warning', { cat: 'mine', ev: 'key' });
      return;
    }
    if (Blocks.current !== cur) return;
    done = true;
    _keyTurn(key, () => (r.data.sandbox ? showChestPopup(cur.type, Chests.roll(cur.type.rarityKey, Blocks.rewardRng('chest')), { test: true }) : _keyDestroy()));
  } finally {
    if (!done) blockAnimating = false;
    _renderBombHud();
  }
}
/** La clé tourne sur le coffre, puis `cb` ; immédiat si le joueur réduit les animations. */
function _keyTurn(key, cb) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { cb(); return; }
  const im = document.createElement('img');
  im.className = 'key-turn'; im.src = key.image; im.alt = '';
  elBlock.appendChild(im);
  setTimeout(() => { im.remove(); cb(); }, KEY_TURN_MS);
}
function _keyDestroy() {
  const cur = Blocks.current;
  if (!cur || !(cur.hp > 0) || Save.disabled) { blockAnimating = false; return; }
  cur.hp = 0;
  DigKeys.clearPending();
  const rect = elBlock.getBoundingClientRect();
  handleBlockDestroyed(rect.left + rect.width / 2, rect.top + rect.height / 2);   // ni manuel ni Auto-Dig
  renderBlock();
  renderStats();
  Save.save();
}
/** Clé débitée mais coffre pas encore ouvert (coupure, F5) : ouvert au chargement, sans second débit. */
function _keyResume() {
  const p = DigKeys.pendingUse(), cur = Blocks.current;
  if (!p || !cur || blockAnimating || Save.disabled || cur.seq !== p.seq || cur.depth !== p.depth || Blocks.idOf(cur.type) !== p.blockId) return;
  _keyDestroy();
}
document.getElementById('key-quick')?.addEventListener('click', _useKey);

// ── Magie du mineur (#263) ──────────────────────────────────────────────────────
const SPELL_WAIT_MS = 6000;
/** Attend `p` au plus SPELL_WAIT_MS ; ensuite échoue, et `late` reçoit la réponse si elle finit par arriver. */
function _within(p, late) {
  let over = false, timer = 0;
  if (late) p.then(r => { if (over) late(r); }).catch(() => {});
  return Promise.race([p, new Promise((_, no) => { timer = setTimeout(() => { over = true; no(new Error('délai dépassé')); }, SPELL_WAIT_MS); })]).finally(() => clearTimeout(timer));
}
const _canDrawSpell = () => !Save.disabled && !discoveryOpen() && !(typeof AntibotGate !== 'undefined' && AntibotGate.blocksManual());
/** Sort tracé : partie envoyée, décision du serveur, puis coup sur le bloc visé. Coups et Auto-Dig suspendus pendant l'aller-retour. */
async function _castSpell(body) {
  const cur = Blocks.current;
  if (!_account) return { ok: false, status: 401, data: null };
  if (!cur || blockAnimating || Save.disabled || !(cur.hp > 0)) return { ok: false, status: 409, data: { code: 'busy' } };
  if (cur.seq !== body.seq || cur.depth !== body.depth) return { ok: false, status: 409, data: { code: 'block_mismatch' } };
  blockAnimating = true;
  let r = null, hit = null;
  try {
    Save.save();
    await _within(_syncToCloud());
    if (Blocks.current !== cur) return { ok: false, status: 409, data: { code: 'block_mismatch' } };
    const post = () => _apiFetch('POST', '/api/magic/cast', { ...body, controllerId: _tabId });
    // Réseau coupé : un second envoi de la même clé. Réponse trop lente : le minage reprend, le sort payé est porté à son arrivée (#291)
    r = await _within(post().catch(() => new Promise(res => setTimeout(res, 400)).then(post)), late => { if (late.ok && _spellHit(late.data.cast)) DigMagic.take(late.data.magic); });
    if (r.ok) hit = r.data.cast;
    else if (r.status === 409 && r.data?.notController) { DigMagic.close(); _lockPlay(r.data.adminReset ? 'reset' : 'device'); }
    else if (r.data?.code === 'spell_pending') hit = r.data.magic?.pending ?? null;   // sort payé dont la réponse s'était perdue : porté maintenant, aucun nouveau débit
  } finally { blockAnimating = false; }
  if (hit && _spellHit(hit)) return { ...r, ok: true };
  return r;
}
/** Dégâts décidés par le serveur, chaque sort une seule fois (`magic` = n° du dernier sort reçu par ce bloc, sauvegardé avec lui ; les n° ne font que monter). */
function _spellHit(c) {
  const cur = Blocks.current;
  if (!cur || cur.magic >= c.id || blockAnimating || Save.disabled || !(cur.hp > 0) || cur.seq !== c.seq || cur.depth !== c.depth || Blocks.idOf(cur.type) !== c.blockId) return false;
  cur.magic = c.id; DigMagic.landed();
  const destroyed = Blocks.hit(c.damage), rect = elBlock.getBoundingClientRect(), x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
  spawnFloatText(t('notif.damage_float', { amount: NumFmt.damage(c.damage) }), 'dmg dmg-magic', x, y - 20);
  DigMagic.strike(elBlock.offsetParent || elBlock.parentElement, elBlock);
  _logMineEvent('✨', DigMagic.tr('hit', { d: DigMagic.num(c.damage), m: c.mana }), 'success', 'spell', `spell:${c.id}`);   // le chiffre s'affiche déjà sur le bloc
  if (destroyed) handleBlockDestroyed(x, y);   // ni manuel ni Auto-Dig
  else { elBlock.classList.remove('anim-hit'); void elBlock.offsetWidth; elBlock.classList.add('anim-hit'); }
  renderBlock();
  renderStats();
  Save.save();
  return true;
}
/** Sort débité mais pas encore porté (coupure, F5) : porté au chargement, sans second débit. */
function _magicResume() { const p = DigMagic.pending(); if (p) _spellHit(p); }
function _renderMagicHud() {
  const b = document.getElementById('magic-quick');
  if (!b || typeof DigMagic === 'undefined') return;
  DigMagic.renderQuick(b);
  _placeMagicQuick();
  elBlock.classList.toggle('magic-draw', !b.hidden);
  DigMagic.hintOnce();
}
/** Icône ✨ à droite du bloc, au-dessus des runes ; à leur place si elles sont absentes. */
function _placeMagicQuick() {
  const b = document.getElementById('magic-quick'), rune = document.getElementById('rune-quick');
  if (!b || b.hidden || !elBlock) return;
  const w = b.offsetWidth || 48, h = b.offsetHeight || 48, box = b.offsetParent, mid = Math.round(elBlock.offsetTop + (elBlock.offsetHeight - h) / 2);
  b.style.left = `${Math.max(6, Math.min((box ? box.clientWidth : window.innerWidth) - w - 6, elBlock.offsetLeft + elBlock.offsetWidth + 14))}px`;
  b.style.top = `${rune && !rune.hidden ? mid - h - 16 : mid}px`;
}
document.getElementById('magic-quick')?.addEventListener('click', () => DigMagic.open());

/** Explosion payée mais pas appliquée (coupure, F5 juste après la confirmation) : appliquée au chargement, sans débit. */
function _bombResume() {
  if (typeof DigBombs === 'undefined') return;
  const p = DigBombs.pendingUse();
  const cur = Blocks.current;
  if (!p || !cur || blockAnimating || Save.disabled || !(cur.hp > 0)) return;
  if (cur.seq !== p.seq || cur.depth !== p.depth || Blocks.idOf(cur.type) !== p.blockId) return;
  _bombDestroy(DigBombs.tr('resumed', { m: DigBombs.matName(p.blockId) }));
}

/**
 * Icône ronde 💣 à côté du bloc (décision du propriétaire du 17/12 23:38) : toujours visible quand les bombes sont
 * ouvertes au compte ; quantité de la bombe compatible la moins puissante ; explosion après un maintien de 2 s (#151, progression sur le bloc) ;
 * grisée sans stock compatible (un toucher ouvre la Boutique sur la bombe compatible).
 */
function _renderBombHud() {
  if (typeof DigBombs === 'undefined') return;
  const btn = document.getElementById('bomb-quick');
  if (!btn) return;
  DigBombs.renderQuick(btn, Blocks.current);
  // Coffre et clés ouvertes à ce compte (#182) : la clé prend la place de la bombe, qui ne sert jamais sur un coffre
  const key = document.getElementById('key-quick');
  if (key && typeof DigKeys !== 'undefined' && DigKeys.renderQuick(key, Blocks.current)) btn.hidden = true;
  _placeBombQuick();
}

/** Place l'icône affichée (bombe, ou clé sur un coffre) à gauche du bloc, centrée verticalement. */
function _placeBombQuick() {
  const btn = ['key-quick', 'bomb-quick'].map(id => document.getElementById(id)).find(b => b && !b.hidden);
  if (!btn || !elBlock) return;
  const bw = btn.offsetWidth || 48, bh = btn.offsetHeight || 48;
  const left = Math.max(6, elBlock.offsetLeft - bw - 14);
  btn.style.left = `${left}px`;
  btn.style.top = `${Math.round(elBlock.offsetTop + (elBlock.offsetHeight - bh) / 2)}px`;
}

// ── Runes de transmutation (#144) ───────────────────────────────────────────────
// Rayon affiché seulement si le serveur ouvre les runes à ce compte. Le serveur décide et compte les blocs transformés ;
// le client affiche une prévision (bloc entouré, compteur sous le bloc) recalée à chaque sauvegarde.
function _renderRuneShop(container) {
  const host = container.querySelector('#shop-runes');
  if (!_account || typeof DigRunes === 'undefined' || !host) return;
  DigRunes.access(_apiFetch).then(ok => {
    if (!ok || !host.isConnected) return;
    DigRunes.render(container.querySelector('#shop-runes'), { api: _apiFetch, buyer: _buyRune, activator: _activateRune, coins: () => GameState.coinsCents,
      notify: msg => showAchievement('🔮', msg, 'success', { cat: 'mine', ev: 'rune' }), onChange: _renderRuneHud, onBlock: _runeBlockChanged });
  });
}

/** Achat de runes : sauvegarde envoyée d'abord (solde serveur à jour), main de jeu, puis débit local du montant facturé. */
async function _buyRune(body) {
  if (!_account) return { ok: false, status: 401, data: null };
  Save.save();
  await _syncToCloud();
  const r = await _apiFetch('POST', '/api/runes/buy', { ...body, controllerId: _tabId });
  if (!r.ok) {
    if (r.status === 409 && r.data?.notController) { _lockPlay(r.data.adminReset ? 'reset' : 'device'); return { ...r, handled: true }; }
    return r;
  }
  const d = r.data || {};
  if (!d.sandbox && Number.isSafeInteger(d.totalCents)) {
    if (d.duplicate) _applyServerCoins(d);
    else GameState.coinsCents = Math.max(0, GameState.coinsCents - d.totalCents);
    if (d.revision) _setCloudMeta(d.revision);
    renderStats();
    Save.save();
  }
  return r;
}

/**
 * Activation (#144) : sauvegarde envoyée d'abord. Décision du 17/12 23:38 (« strictement les 10 prochains blocs ») : le
 * bloc affiché est transformé lui aussi s'il n'est pas encore entamé (DigRunes.applyToCurrent) ; un bloc entamé reste
 * tel quel et la rune agit sur les blocs ordinaires qui APPARAISSENT ensuite.
 */
async function _activateRune(body) {
  if (!_account) return { ok: false, status: 401, data: null };
  Save.save();
  await _syncToCloud();
  const r = await _apiFetch('POST', '/api/runes/activate', { ...body, skipCurrent: false, controllerId: _tabId });
  if (!r.ok && r.status === 409 && r.data?.notController) { _lockPlay(r.data.adminReset ? 'reset' : 'device'); return { ...r, handled: true }; }
  if (r.ok && DigRunes.applyToCurrent()) _runeBlockChanged(); else if (r.ok) renderBlock();
  return r;
}

/** Bloc affiché transformé par la rune (#144, bloc intact) : redessiné et sauvegardé (F5 = même bloc). */
function _runeBlockChanged() {
  renderBlock();
  Save.save();
}

function _renderRuneHud() {
  const hud = document.getElementById('rune-hud');
  if (typeof DigRunes === 'undefined') return;
  if (hud) DigRunes.renderHud(hud);
  if (elBlock) elBlock.classList.toggle('rune-charged', DigRunes.willTransform(Blocks.current));
  DigRunes.renderQuick(document.getElementById('rune-quick'), document.getElementById('rune-pick'), { shop: () => _openShopTab('runes') });
  _placeRuneQuick();
}

/** Icône 🔮 à droite du bloc (symétrique de l'icône 💣) ; le sélecteur s'ouvre sous l'icône, centré dans la zone. */
function _placeRuneQuick() {
  const btn = document.getElementById('rune-quick');
  if (!btn || btn.hidden || !elBlock) return;
  const box = btn.offsetParent;
  const bw = btn.offsetWidth || 48, bh = btn.offsetHeight || 48;
  const maxLeft = (box ? box.clientWidth : window.innerWidth) - bw - 6;
  btn.style.left = `${Math.max(6, Math.min(maxLeft, elBlock.offsetLeft + elBlock.offsetWidth + 14))}px`;
  const top = Math.round(elBlock.offsetTop + (elBlock.offsetHeight - bh) / 2);
  btn.style.top = `${top}px`;
  const pick = document.getElementById('rune-pick');
  if (pick && !pick.hidden) pick.style.top = `${top + bh + 10}px`;
}

// ── Boutique communautaire des matériaux (#134, 17/12) ──────────────────────────
// Rayon (onglet) affiché seulement si le serveur ouvre la boutique à ce compte (invité ou drapeau OFF : rien).
function _renderMaterialShop(container) {
  const host = container.querySelector('#shop-materials');
  if (!_account || typeof DigMatShop === 'undefined' || !host) return;
  DigMatShop.access(_apiFetch).then(ok => {
    if (!ok || !host.isConnected) return;
    DigMatShop.render(container.querySelector('#shop-materials'), { api: _apiFetch, buyer: _buyMaterial, coins: () => GameState.coinsCents });
  });
}

/**
 * Achat au stock commun (#134) : sauvegarde envoyée d'abord (solde à jour côté serveur), main de jeu, puis débit
 * local du montant réellement facturé (la progression locale faite pendant l'envoi est conservée).
 */
async function _buyMaterial(body) {
  if (!_account) return { ok: false, status: 401, data: null };
  Save.save();
  await _syncToCloud();
  const r = await _apiFetch('POST', '/api/shop/materials/buy', { ...body, controllerId: _tabId });
  if (!r.ok) {
    if (r.status === 409 && r.data?.notController) { _lockPlay(r.data.adminReset ? 'reset' : 'device'); return { ...r, handled: true }; }
    return r;
  }
  const d = r.data || {};
  if (!d.sandbox && Number.isSafeInteger(d.totalCents)) {
    if (d.duplicate) _applyServerCoins(d);
    else GameState.coinsCents = Math.max(0, GameState.coinsCents - d.totalCents);
    if (d.revision) _setCloudMeta(d.revision);
    renderStats();
    Save.save();
  }
  if (typeof DigMonuments !== 'undefined' && DigMonuments.invalidate) DigMonuments.invalidate();
  return r;
}

// ── Lot de 10 fragments en euros (#85) ──────────────────────────────────────────
// Désactivé : le serveur répond { open: false } et rien n'est affiché. La carte n'apparaît que si le
// serveur ouvre l'offre (prestataire de paiement intégré + feu vert du propriétaire) ; aucun crédit
// de fragments n'a lieu dans le navigateur.
let _fragPack = { open: false }, _fragPackAt = 0;
async function _refreshFragmentPack() {
  if (Date.now() - _fragPackAt < 60_000) return;
  _fragPackAt = Date.now();
  try {
    const { ok, data } = await _apiFetch('GET', '/api/fragment-pack');
    const next = ok && data && data.open === true && data.offer ? data : { open: false };
    const changed = JSON.stringify(next) !== JSON.stringify(_fragPack);
    _fragPack = next;
    if (changed && isViewActive('shop')) renderShop();
  } catch (_) { /* hors ligne ou non connecté : rien ne change */ }
}

function _fragmentPackPrice(o) {
  return (o.priceCents / 100).toLocaleString(I18n.getCurrent(), { style: 'currency', currency: o.currency });
}

function _fragmentPackShopHtml() {
  if (!_fragPack.open) return '';
  const o = _fragPack.offer;
  const price = escapeHtml(_fragmentPackPrice(o));
  const left = Math.max(0, Number(_fragPack.remaining) || 0);
  const label = !Monetization.PAYMENTS_ENABLED ? t('fragpack.btn_unavailable') : left <= 0 ? t('fragpack.btn_limit') : t('fragpack.btn_buy', { price });
  const canBuy = Monetization.PAYMENTS_ENABLED && left > 0;
  return `<div class="section-divider" id="shop-fragpack"><span>${UiIcons.lead('fragments', t('fragpack.section'))}</span></div>
    <div class="shop-grid">
      <div class="shop-card fragpack-card">
        <div class="shop-item-icon" aria-hidden="true">${UiIcons.html('fragments', '🔮')}</div>
        <div class="shop-item-name">${t('fragpack.name', { n: o.fragments })}</div>
        <div class="shop-item-label">${t('fragpack.desc')}</div>
        <div class="shop-item-label">${t('fragpack.free')}</div>
        <div class="shop-item-label">${t('fragpack.limit', { account: o.limitPerAccount, season: o.limitPerSeason })} · ${t('fragpack.left', { n: left })}</div>
        <div class="shop-item-label">${t('fragpack.transparency', { price })}</div>
        <button type="button" class="shop-btn" data-fragpack-buy ${canBuy ? '' : 'disabled'}>${label}</button>
      </div>
    </div>`;
}

async function _buyFragmentPack() {
  try {
    const { ok } = await _apiFetch('POST', '/api/fragment-pack/checkout', {});
    if (!ok) showAchievement('⚠️', t('fragpack.error'), 'warning');
  } catch (_) { showAchievement('⚠️', t('fragpack.error'), 'warning'); }
}

// Pictogrammes des articles de la Boutique remplaçables depuis l'atelier (#67-B) ; emoji d'origine sinon
const SHOP_ITEM_ICON_IDS = { gems_5: 'pack_gems_5', gems_20: 'pack_gems_20', gems_60: 'pack_gems_60', boost_x3_30m: 'boost' };

function _fillShopGrid(gridId, items) {
  const grid = document.getElementById(gridId);
  if (!grid) return;

  const enabled = Monetization.PAYMENTS_ENABLED;

  for (const item of items) {
    const owned = item.type === 'skin' && Monetization.hasSkin(item.value);
    const card  = document.createElement('div');
    card.className = 'shop-card';

    // Sans fournisseur de paiement, la carte reste visible mais le bouton est
    // désactivé : aucun article ne peut être obtenu (ticket #11).
    const btnText = owned ? t('shop.btn_owned') : enabled ? item.price : t('shop.btn_soon');
    card.innerHTML = `
      ${item.badge ? `<div class="shop-badge">${t(item.badge)}</div>` : ''}
      <div class="shop-item-icon">${UiIcons.html(SHOP_ITEM_ICON_IDS[item.id] ?? '', item.icon)}</div>
      <div class="shop-item-name">${t(item.name)}</div>
      <div class="shop-item-label">${t(item.label)}</div>
      <button class="shop-btn${owned ? ' owned' : ''}"
        ${owned || !enabled ? 'disabled' : ''}
        aria-label="${owned ? t('shop.btn_owned') : enabled ? `${t('ui.btn_upgrade')} ${t(item.name)}` : `${t(item.name)} — ${t('shop.btn_soon')}`}">
        ${btnText}
      </button>`;

    if (!owned && enabled) {
      card.querySelector('.shop-btn').addEventListener('click', () => {
        Monetization.purchase(item.id, (bought) => {
          const notif = bought.type === 'gems'  ? t('notif.gems_added', { amount: bought.value })
                      : bought.type === 'skin'  ? t('notif.skin_activated')
                      : t('notif.boost_activated', { mult: bought.mult });
          showAchievement('🛒', notif);
          if (bought.type === 'boost') renderBoostBanner();
          renderShop();
          renderStats();
          renderBlock(); // met à jour le skin sur le bloc
          Save.save();
        });
      });
    }

    grid.appendChild(card);
  }
}

// ── Notifications ─────────────────────────────────────────────────────────────

/**
 * Message d'événement, aussi enregistré dans l'historique de Paramètres (#26) et le Journal (#106).
 * Affiché dans la zone d'événements (DigToasts : 5 s, 2 au plus, regroupés ×N) et non plus comme
 * un texte flottant de 2,4 s perdu sous les « −19 ».
 * @param {string} [type]  info | success | warning | error (déduit de l'icône sinon)
 * @param {{ cat?: 'mine', ev?: string, key?: string }} [opts]  cat 'mine' : événement de la partie (filtre Minage) ;
 *        ev : type d'événement (#189) — absent de NotifLog.REMARKABLE : message à l'écran, rien dans l'historique ;
 *        key : identifiant d'un événement unique — déjà noté (F5, autre onglet) → ni note ni message
 */
function showAchievement(icon, text, type, opts) {
  const noted = NotifLog.add({ icon, text, type, cat: opts?.cat, ev: opts?.ev, key: opts?.key });
  if (!noted && opts?.key && NotifLog.accepts(opts)) return;
  if (noted) _onNotifLogged();
  DigToasts.show({ icon, text, type: type || NotifLog.typeForIcon(icon) });
}

/** Note un événement de minage dans le Journal sans message à l'écran (fenêtre déjà affichée : coffre, découverte). */
function _logMineEvent(icon, text, type, ev, key) {
  if (NotifLog.add({ icon, text, type, cat: 'mine', ev, key })) _onNotifLogged();
}

/** Historique ouvert (Paramètres ou Journal) relu ; pastille du bouton Journal. */
function _onNotifLogged() {
  if (isViewActive('settings')) _refreshNotifHistory();
  if (_minelogOpen()) _renderMinelog();
  _updateMinelogDot();
}

function handleFindDrop(find) {
  // #120 : fenêtre de découverte (comme les souvenirs d'événement) + ligne du Journal ; repli toast sans fenêtre
  if (find) _discSignal(find.icon);
  if (_queueCollectionDiscovery(find)) _logMineEvent('🔍', t('notif.find_drop', { name: Collection.displayName(find) }), 'success', 'find', `find:${find.id}`);
  else showAchievement('🔍', t('notif.find_drop', { name: Collection.displayName(find) }), 'success', { cat: 'mine', ev: 'find' });
  // Objet d'une saison passée → archives dépliées pour le retrouver. Origines (#221) : pas affichées dans Collection,
  // donc ni archives dépliées ni pastille ; la fenêtre de découverte et le Journal gardent la trouvaille.
  const known = find && Collection.getById(find.id);
  const sid = known ? (known.seriesId || 'origines') : null;
  const hidden = COLLECTION_ARCHIVED_SERIES.has(sid);
  if (sid && !hidden && Collection.isArchived(Collection.SERIES.find(x => x.id === sid))) _collectionArchivesOpen = true;
  if (isViewActive('collection')) renderCollection();
  else if (!hidden) setNavBadge('collection');
}

// ── Particules ────────────────────────────────────────────────────────────────

function spawnParticles(color) {
  const rect = elBlock.getBoundingClientRect();
  const cx   = rect.left + rect.width  / 2;
  const cy   = rect.top  + rect.height / 2;

  for (let i = 0; i < 14; i++) {
    const p = document.createElement('div');
    p.className        = 'particle';
    p.style.left       = `${cx}px`;
    p.style.top        = `${cy}px`;
    p.style.background = color;

    const angle = (i / 14) * 360 + (Math.random() * 26 - 13);
    const dist  = 35 + Math.random() * 60;
    p.style.setProperty('--dx', `${Math.cos(angle * Math.PI / 180) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle * Math.PI / 180) * dist}px`);

    document.body.appendChild(p);
    p.addEventListener('animationend', () => p.remove(), { once: true });
  }
}

// ── Textes flottants ──────────────────────────────────────────────────────────

// Rafales de clics (#106) : au plus DMG_FLOAT_MAX « −19 » à l'écran ; le plus ancien laisse la place.
// Affichage seulement : les dégâts réels sont appliqués avant, dans onBlockHit.
var DMG_FLOAT_MAX = 6;
var _dmgFloats = [];

function spawnFloatText(text, cssClass, cx, cy) {
  const el = document.createElement('div');
  el.className   = `float-text ${cssClass}`;
  el.textContent = text;
  el.style.left  = `${cx + (Math.random() * 24 - 12)}px`;
  el.style.top   = `${cy - 8}px`;
  document.body.appendChild(el);
  const isDmg = /(^|\s)dmg(\s|$)/.test(cssClass);
  if (isDmg) {
    _dmgFloats.push(el);
    while (_dmgFloats.length > DMG_FLOAT_MAX) _dmgFloats.shift().remove();
  }
  el.addEventListener('animationend', () => {
    el.remove();
    if (isDmg) { const i = _dmgFloats.indexOf(el); if (i >= 0) _dmgFloats.splice(i, 1); }
  }, { once: true });
}

// ── Gains offline ────────────────────────────────────────────────────────────

function formatDuration(ms) {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0 && m > 0) return `${h}\u202fh\u202f${m}\u202fmin`;
  if (h > 0)          return `${h}\u202fh`;
  return `${m}\u202fmin`;
}

function computeOfflineGains() {
  const last = Save.loadedSaveTime;
  if (!last) return null;

  const elapsedMs = Date.now() - last;
  const MIN_MS    = 60_000;
  const MAX_MS    = 4 * 60 * 60 * 1000;
  if (elapsedMs < MIN_MS) return null;

  const dps = Upgrades.getAutoDigDamage();
  if (dps === 0) return null;

  const cappedMs       = Math.min(elapsedMs, MAX_MS);
  const rewardMult     = Upgrades.getRewardMultiplier();
  const coinsPerMinute = Math.max(1, Math.floor(dps * rewardMult * 30));
  const totalCoins     = Math.floor(coinsPerMinute * (cappedMs / 60_000));
  if (totalCoins <= 0) return null;

  return { elapsedMs, cappedMs, coinsPerMinute, totalCoins };
}

function showOfflinePopup(gains) {
  const modal      = document.getElementById('offline-modal');
  const durationEl = document.getElementById('offline-modal-duration');
  const rewardEl   = document.getElementById('offline-modal-reward');
  const collectBtn = document.getElementById('btn-collect-offline');
  if (!modal) return;

  const cappedStr = formatDuration(gains.cappedMs);
  const elapsed   = gains.elapsedMs;
  const wasCapped = elapsed > gains.cappedMs;
  durationEl.textContent = wasCapped
    ? t('ui.offline_duration_cap', { full: formatDuration(elapsed), capped: cappedStr })
    : t('ui.offline_duration', { dur: cappedStr });
  rewardEl.textContent = t('ui.offline_reward', { coins: gains.totalCoins.toLocaleString(I18n.getCurrent()) });
  rewardEl.hidden = false;

  modal.hidden = false;

  collectBtn.onclick = () => {
    modal.hidden = true;
    const matBox = document.getElementById('offline-modal-materials');
    if (matBox) matBox.hidden = true;   // matériaux (#132) déjà crédités par le serveur : simple affichage
    GameState.addCoins(gains.totalCoins);
    GameState.stats.totalCoinsEarned += gains.totalCoins;
    renderStats();
    updateDailyBadge();
    Save.save();
  };
}

/**
 * Matériaux de l'Auto-Dig pendant l'absence (#132) : DÉJÀ crédités par le serveur à la reprise de la partie (une fois
 * par absence). Ajoutés à la fenêtre « Pendant ton absence » si elle est ouverte (pièces), sinon fenêtre seule.
 */
function _showOfflineMaterials(rep) {
  const modal = document.getElementById('offline-modal');
  const box   = document.getElementById('offline-modal-materials');
  if (!modal || !box || typeof DigMonuments === 'undefined') return;
  const node = DigMonuments.offlineReport(rep);
  if (!node) return;
  box.textContent = '';
  box.appendChild(node);
  box.hidden = false;
  if (!modal.hidden) return;   // fenêtre des pièces déjà affichée : le bouton « Récupérer » garde son rôle
  const rewardEl = document.getElementById('offline-modal-reward');
  const durationEl = document.getElementById('offline-modal-duration');
  if (rewardEl) { rewardEl.textContent = ''; rewardEl.hidden = true; }
  if (durationEl) {
    const full = rep.secs * 1000, capped = rep.cappedSecs * 1000;
    durationEl.textContent = full > capped
      ? t('ui.offline_duration_cap', { full: formatDuration(full), capped: formatDuration(capped) })
      : t('ui.offline_duration', { dur: formatDuration(capped) });
  }
  modal.hidden = false;
  document.getElementById('btn-collect-offline').onclick = () => {
    modal.hidden = true;
    box.hidden = true;
    if (rewardEl) rewardEl.hidden = false;
  };
}

// ── Popup coffre ──────────────────────────────────────────────────────────────

/** Matériaux reçus en plus (#274) : une vignette par matériau ; rien pour un coffre de la boutique. */
function _renderChestLot(lot) {
  const box = document.getElementById('chest-modal-lot');
  if (!box) return;
  box.textContent = '';
  for (const i of lot ?? []) {
    const li = document.createElement('li'), ico = document.createElement('span'), n = document.createElement('b'), name = document.createElement('span');
    ico.className = 'chest-lot-ico'; ico.setAttribute('aria-hidden', 'true');
    const block = Blocks.byId(i.item);
    if (block) IconLibrary.render(ico, block);
    n.textContent = `+${i.qty}`; name.textContent = Chests.materialName(i.item);
    li.append(ico, n, name); box.appendChild(li);
  }
  box.hidden = !lot?.length;
}

/**
 * `test` (#182, clé de recette) : contenu montré seulement — rien n'est crédité, le coffre reste en place.
 * `late` (#120) : fenêtre d'un coffre ouvert pendant une Rage — la partie a déjà continué, fermer ne touche plus au bloc.
 */
function showChestPopup(chestType, reward, { test = false, late = false } = {}) {
  const modal      = document.getElementById('chest-modal');
  const inner      = document.getElementById('chest-modal-inner');
  const iconEl     = document.getElementById('chest-modal-icon');
  const rarityEl   = document.getElementById('chest-modal-rarity');
  const titleEl    = document.getElementById('chest-modal-title');
  const rewardEl   = document.getElementById('chest-modal-reward');
  const collectBtn = document.getElementById('btn-collect-chest');

  if (!modal) {
    // Pas de modal dans le DOM : continuer normalement
    blockAnimating = false;
    spawnBlock();
    return;
  }

  const lotText = () => (reward.lot?.length ? ` · ${Chests.lotLabel(reward.lot)}` : '');   // #274
  // Journal (#106) : contenu consultable après la fermeture de la fenêtre, seulement s'il est rare (#189)
  if (!test && !late && !reward.logged && Chests.isRemarkable(reward)) _logMineEvent('📦', t('notif.chest_log', { name: t(chestType.name), reward: Chests.rewardLabel(reward) + lotText() }), 'success', 'chest_rare');
  const resume = () => {
    nextBlock();
    renderStats();
    if (reward.type === 'boost') renderBoostBanner();
    // Si des fragments ont été gagnés, signaler si une relique devient abordable/améliorable
    if (reward.type === 'relics') _relicBadge();
    Save.save();
  };
  // #120 : pendant une Rage, contenu (déjà crédité) annoncé en bref, bloc suivant tout de suite, fenêtre après la Rage
  if (!test && !late && _rageBusy()) {
    if (!reward.pending) DigToasts.show({ icon: '📦', text: t('notif.chest_log', { name: t(chestType.name), reward: Chests.rewardLabel(reward) + lotText() }), type: 'success' });
    blockAnimating = false;
    resume();
    _queueWindow(() => showChestPopup(chestType, reward, { late: true }));
    return;
  }

  // Remettre les animations à zéro pour que l'ouverture rejoue à chaque coffre
  inner.style.animation  = 'none';
  iconEl.style.animation = 'none';
  void inner.offsetWidth;
  inner.style.animation  = '';
  iconEl.style.animation = '';

  IconLibrary.render(iconEl, chestType);   // image v1 du coffre (emoji en legacy)
  rarityEl.innerHTML   = `<span class="rarity-badge rarity-${chestType.rarityKey}">${t('rarity.' + chestType.rarityKey.replace('-', '_'))}</span>`;
  titleEl.textContent  = t('ui.chest_title', { name: t(chestType.name) }).replace(/^Vieille caisse ouvert /, 'Vieille caisse ouverte ');   // #182 : accord, français seulement
  rewardEl.textContent = test ? `${Chests.rewardLabel(reward)} — ${DigKeys.tr('test_result')}` : Chests.rewardLabel(reward);

  // Bombe ou rune (#147) : le contenu remplace l'attente dès que le serveur l'a versé
  const wait = reward.pending ? [..._lootWaiting.values()].find(w => w.reward === reward) : null;
  rewardEl.classList.remove('is-revealed');
  if (wait) wait.refresh = () => { rewardEl.textContent = Chests.rewardLabel(reward); rewardEl.classList.add('is-revealed'); };

  reward.refreshLot = () => _renderChestLot(reward.lot);
  _renderChestLot(reward.lot);

  modal.hidden = false;
  const openedAt = Date.now();
  if (late) collectBtn.focus();

  collectBtn.onclick = () => {
    if (late) {
      if (Date.now() - openedAt < DISC_ARM_MS) return;   // les derniers coups de la Rage ne la ferment pas
      modal.hidden = true;
      if (wait) wait.closed = true;
      return;
    }
    modal.hidden = true;
    if (wait) wait.closed = true;
    blockAnimating = false;
    if (test) { renderBlock(); return; }   // recette : même coffre, partie inchangée
    resume();
  };
  // Recette autoclicker (#25, 08/11) : le serveur signale l'essai sur ce compte → même récompense,
  // récupérée seule après 1,5 s, pour que l'autoclicker à position fixe continue de miner
  if (_antibotRecipe) {
    const collect = collectBtn.onclick;
    setTimeout(() => { if (!modal.hidden && collectBtn.onclick === collect) collect(); }, 1500);
  }
}

// ── Pioche à charges (#71) ────────────────────────────────────────────────────

let _pickWasBlunt = false;
// Seuil de reprise à 1 charge (#145, option b du 17/12) : à réserve vide, la pioche alterne « 1 coup normal
// toutes les 10 s / coups émoussés ». Pour ne pas afficher deux annonces toutes les 10 s : l'annonce de
// panne au plus une fois par 10 min, celle de retour seulement après une panne d'au moins 1 min.
const PICK_EMPTIED_TOAST_COOLDOWN_MS = 10 * 60_000;
const PICK_RESUMED_TOAST_MIN_MS = 60_000;
let _pickEmptiedToastAt = -Infinity;
let _pickBluntSince = 0;

/** Attente courte lisible : « 42 s », sinon « 3 min » / « 1 h 5 min ». */
function _fmtWait(ms) {
  const s = Math.ceil(ms / 1000);
  return s < 60 ? t('pickaxe.seconds', { n: s }) : formatDuration(Math.ceil(s / 60) * 60_000);
}

/** Durée exacte « 13 h 53 min 20 s » (vide → pleine de la pioche, #71 05/12). */
function _fmtExact(sec) {
  const t0 = Math.max(0, Math.round(sec));
  const h = Math.floor(t0 / 3600), m = Math.floor((t0 % 3600) / 60), s = t0 % 60;
  return [h && `${h}\u202fh`, m && `${m}\u202fmin`, (s || (!h && !m)) && `${s}\u202fs`].filter(Boolean).join(' ');
}

const _fmtN = n => Math.floor(n).toLocaleString(I18n.getCurrent());
const _fmtS = s => (Math.round(s * 10) / 10).toLocaleString(I18n.getCurrent());

/** Clés de la ligne de réserve : forme courte affichée, phrase complète pour l'accessibilité (#145). */
function _pickGaugeKeys(bs, charges, cap) {
  if (bs) return { short: 'pickaxe.blunt_short', full: 'pickaxe.blunt_reserve' };
  if (charges >= cap + 1) return { short: 'pickaxe.gauge_over_short', full: 'pickaxe.gauge_over' };
  if (charges >= cap) return { short: 'pickaxe.gauge_full_short', full: 'pickaxe.gauge_full' };
  return { short: 'pickaxe.gauge_short', full: 'pickaxe.gauge' };
}

/** Jauge sous le bloc ; masquée tant que la pioche à charges n'est pas active pour ce joueur. */
function renderCharges() {
  const box = document.getElementById('pick-charges');
  if (!box) return;
  if (!PickaxeCharges.isActive()) { box.hidden = true; return; }
  PickaxeCharges.sync();
  const p = GameState.pickaxe;
  const cap = PickaxeCharges.capacity();
  const blunt = p.depleted;
  box.hidden = false;
  box.classList.toggle('is-blunt', blunt);
  box.classList.toggle('is-free', !blunt && _freeHits());   // Potion de Dextérité (#275)
  // Panne (#145) : la jauge montre la remontée vers le seuil de reprise (et non 0–10 % de la réserve,
  // immobile à l'œil), le texte la réserve réelle, la prochaine charge et le temps exact restant.
  const bs = blunt ? PickaxeCharges.bluntStatus() : null;
  document.getElementById('pick-charges-fill').style.width = bs
    ? `${(bs.progress * 100).toFixed(2)}%`
    : `${Math.max(0, Math.min(100, p.charges / cap * 100))}%`;
  const sub = document.getElementById('pick-charges-sub');
  if (sub) {
    sub.hidden = !bs;
    sub.textContent = bs ? t('pickaxe.blunt_detail', {
      next: _fmtExact(Math.ceil(bs.nextMs / 1000)), time: _fmtExact(Math.ceil(bs.resumeMs / 1000)),
    }) : '';
  }
  // Une seule ligne courte sous le bloc (#145, retour du 19/12) ; la phrase complète reste lue par les
  // lecteurs d'écran (#pick-charges-sr) et affichée au survol (title).
  const g = _pickGaugeKeys(bs, p.charges, cap);
  const gVars = bs ? { n: _fmtN(bs.charges), need: _fmtN(bs.resumeAt) }
    : { n: _fmtN(p.charges), cap: _fmtN(cap), sec: _fmtS(PickaxeCharges.regenSeconds()) };
  const gText = document.getElementById('pick-charges-text');
  const gFull = t(g.full, gVars);
  gText.textContent = t(g.short, gVars);
  gText.title = gFull;
  const gSr = document.getElementById('pick-charges-sr');
  if (gSr) gSr.textContent = gFull;
  const refillBtn = document.getElementById('btn-pick-refill');
  refillBtn.hidden = !(PickaxeCharges.config.refillPacks || []).length || p.charges >= cap - 1;
  // Fin de panne : bonus de la pioche de retour (une seule annonce)
  if (_pickWasBlunt && !blunt) {
    if (Date.now() - _pickBluntSince >= PICK_RESUMED_TOAST_MIN_MS) showAchievement('⛏', t('pickaxe.resumed_toast'), 'success', { cat: 'mine', ev: 'pickaxe' });
    renderStats();
  }
  if (blunt && !_pickWasBlunt) _pickBluntSince = Date.now();
  _pickWasBlunt = blunt;
}

/** Configuration du serveur (drapeau, réglages) ; en cas d'échec, l'état actuel est conservé. */
async function _refreshPickaxeConfig() {
  try {
    const { ok, data } = await _apiFetch('GET', '/api/pickaxe/config');
    if (!ok) return;
    const changed = PickaxeCharges.applyConfig(data);
    if (changed) {
      _pickWasBlunt = PickaxeCharges.isActive() && GameState.pickaxe.depleted;
      if (_pickWasBlunt) _pickBluntSince = Date.now();
    }
    renderCharges();
    if (changed && isViewActive('shop')) renderShop();
  } catch (_) { /* hors ligne : rien ne change */ }
}

// Recharge de pioche : rayon ⛏ Pioche seul (#134, onglets du 18/12)
document.getElementById('btn-pick-refill').addEventListener('click', () => _openShopTab('pickaxe'));
// Bombes (#146) : l'icône à côté du bloc suit le bloc quand la fenêtre change de taille (portrait ↔ paysage)
window.addEventListener('resize', () => { if (typeof DigBombs !== 'undefined') _placeBombQuick(); if (typeof DigRunes !== 'undefined') _placeRuneQuick(); _placeMagicQuick(); });
// Accès rapide aux runes (#144, GO UX du 18/12) : sélecteur compact ; Échap ou un toucher ailleurs le ferme
document.getElementById('rune-quick')?.addEventListener('click', async () => {
  const p = DigRunes.onQuick();
  _placeRuneQuick();
  await p;
  _placeRuneQuick();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && typeof DigRunes !== 'undefined' && DigRunes.isQuickOpen()) DigRunes.closeQuick(); });
document.addEventListener('pointerdown', e => {
  if (typeof DigRunes === 'undefined' || !DigRunes.isQuickOpen()) return;
  if (e.target.closest && (e.target.closest('#rune-pick') || e.target.closest('#rune-quick'))) return;
  DigRunes.closeQuick();
}, true);
// Compteur de rune (#144) : ouvre la Boutique sur le rayon 🔮 Runes
document.getElementById('rune-hud')?.addEventListener('click', () => {
  _openShopTab('runes');
});

// Rayon ⛏ Pioche (#71, compact depuis #208) : réserve, recharge immédiate en pièces, puis améliorations en gemmes.
let _pickHelpOpen = false;   // « Comment ça marche ? » : reste ouvert quand le rayon est rendu de nouveau
const _pickMissingCoins = cost => Math.ceil((cost * 100 - GameState.coinsCents) / 100);

/** Textes du résumé de réserve (une ligne d'état, une ligne de recharge). */
function _pickReserveView() {
  const p = GameState.pickaxe;
  const cap = PickaxeCharges.capacity();
  const rate = t('pickaxe.shop_rate', { sec: _fmtS(PickaxeCharges.regenSeconds()) });
  const line = p.depleted ? t('pickaxe.shop_line_blunt', { time: _fmtExact(Math.ceil(PickaxeCharges.msUntilResume() / 1000)) })
    : p.charges >= cap + 1 ? t('pickaxe.shop_line_over', { cap: _fmtN(cap) })
    : p.charges >= cap - 1 ? t('pickaxe.refill_full')
    : `${t('pickaxe.shop_line_full_in', { time: _fmtWait(PickaxeCharges.msUntilFull()) })} · ${rate}`;
  return { count: t('pickaxe.shop_count', { n: _fmtN(p.charges), cap: _fmtN(cap) }), line, blunt: p.depleted,
    pct: Math.max(0, Math.min(100, p.charges / cap * 100)) };
}

/** Textes d'une recharge : quantité réellement ajoutée, coût total exact ou pièces manquantes. */
function _pickOfferView(o) {
  return { add: t('pickaxe.shop_add', { add: _fmtN(o.add) }), cost: t('pickaxe.shop_cost', { cost: _fmtN(o.cost) }),
    miss: o.affordable ? '' : t('pickaxe.shop_missing_coins', { n: _fmtN(_pickMissingCoins(o.cost)) }) };
}

/** Structure affichée : tant qu'elle ne change pas, seuls les textes sont mis à jour (_tickPickaxeShop). */
const _pickShopSig = offers => JSON.stringify([GameState.pickaxe.depleted, offers.map(o => [o.pct, o.fill, o.add > 0, o.affordable, o.same.length])]);

function _pickHelpHtml(hasOffers) {
  const cap = PickaxeCharges.capacity();
  const price = PickaxeCharges.refillPricePerCharge().toLocaleString(I18n.getCurrent(), { maximumFractionDigits: 2 });
  return `<p>${t('pickaxe.shop_intro')}</p>
    <p>${t('pickaxe.shop_full_time', { sec: _fmtS(PickaxeCharges.regenSeconds()), cap: _fmtN(cap), time: _fmtExact(PickaxeCharges.fullRefillSeconds()) })}</p>
    ${hasOffers ? `<p>${t('pickaxe.refill_price_help', { price, depth: _fmtN(Math.max(1, GameState.depth || 1)) })}</p>` : ''}`;
}

function _pickaxeShopHtml() {
  if (!PickaxeCharges.isActive()) return '';
  PickaxeCharges.sync();
  const p = GameState.pickaxe;
  const cap = PickaxeCharges.capacity();
  // Recharges (#109) : une ligne par formule qui entre entière dans la réserve, et une seule ligne
  // « Compléter la réserve » quand plusieurs formules reviennent au même (même quantité, même prix).
  const offers = PickaxeCharges.refillOffers();
  const r = _pickReserveView();
  const refill = o => {
    const v = _pickOfferView(o);
    return `<li class="pick-row" data-pick-offer="${o.pct}">
      <span class="pick-row-txt" id="pick-offer-${o.pct}"><b data-pick-add>${v.add}</b><span data-pick-price>${v.cost}</span>${v.miss ? `<span class="pick-row-miss" data-pick-miss>${v.miss}</span>` : ''}</span>
      <button type="button" class="shop-btn pick-row-btn" data-pick-refill="${o.pct}" aria-describedby="pick-offer-${o.pct}" ${o.affordable ? '' : 'disabled'}>${o.fill ? t('pickaxe.refill_fill_name') : t('pickaxe.refill_name', { pct: o.pct })}</button>
    </li>`;
  };
  // Réserve pleine : une seule ligne, aucune recharge proposée
  const full = offers.length && !offers.some(o => o.add > 0);
  const tree = kind => {
    const o = PickaxeCharges.treeNext(kind);
    const max = (kind === 'cap' ? PickaxeCharges.config.capacityMult : PickaxeCharges.config.speedMult).length - 1;
    const lvl = Math.min(kind === 'cap' ? p.capLevel : p.speedLevel, max);
    const desc = !o ? (kind === 'cap' ? t('pickaxe.cap_value', { n: _fmtN(cap) }) : t('pickaxe.speed_value', { sec: _fmtS(PickaxeCharges.regenSeconds()) }))
      : kind === 'cap' ? t('pickaxe.cap_desc', { now: _fmtN(o.now), next: _fmtN(o.next) })
      : t('pickaxe.speed_desc_short', { now: _fmtS(o.now), next: _fmtS(o.next) });
    const miss = o && !o.affordable ? `<span class="pick-row-miss">${t('pickaxe.shop_missing_gems', { n: _fmtN(o.price - GameState.gems) })}</span>` : '';
    return `<li class="pick-row">
      <span class="pick-row-ico" aria-hidden="true">${kind === 'cap' ? UiIcons.html('pioche_reserve', '🔋') : UiIcons.html('pioche_vitesse', '⏱')}</span>
      <span class="pick-row-txt"><b>${t(`pickaxe.${kind}_name`)}</b><span class="pick-row-lvl">${t('pickaxe.level', { n: lvl, max })}</span><span>${desc}</span>${miss}</span>
      ${o ? `<button type="button" class="shop-btn pick-row-btn is-gems" data-pick-tree="${kind}" aria-label="${escapeHtml(`${t(`pickaxe.${kind}_name`)} : ${t('pickaxe.btn_gems', { price: o.price })}`)}" ${o.affordable ? '' : 'disabled'}>${o.price} 💎</button>`
        : `<span class="pick-row-max">${t('pickaxe.maxed')}</span>`}
    </li>`;
  };
  // Rayon ⛏ Pioche (#134) : le nom de l'onglet sert de titre (pas de second intitulé)
  return `<div id="shop-pickaxe" data-pick-sig="${escapeHtml(_pickShopSig(offers))}">
    <section class="pick-box pick-reserve${r.blunt ? ' is-blunt' : ''}">
      <div class="pick-reserve-head">
        <b data-pick-count>${r.count}</b>
        <button type="button" class="pick-help-btn" data-pick-help aria-expanded="${_pickHelpOpen}" aria-controls="pick-help" aria-label="${escapeHtml(t('pickaxe.shop_how'))}" title="${escapeHtml(t('pickaxe.shop_how'))}"><span aria-hidden="true">?</span></button>
      </div>
      <div class="pick-reserve-bar" aria-hidden="true"><i data-pick-fill style="width:${r.pct.toFixed(2)}%"></i></div>
      <p class="pick-reserve-line" data-pick-line>${r.line}</p>
      <p class="pick-reserve-note">${t('pickaxe.shop_auto')}</p>
      <div class="pick-help" id="pick-help"${_pickHelpOpen ? '' : ' hidden'}>${_pickHelpHtml(offers.length > 0)}</div>
    </section>
    ${offers.length ? `<section class="pick-box pick-now" id="pick-now" aria-labelledby="pick-now-t">
      <h3 class="pick-box-t" id="pick-now-t"><span class="pick-row-ico" aria-hidden="true">${UiIcons.html('pioche_recharge', '⚡')}</span>${t('pickaxe.shop_now')}</h3>
      ${full ? `<div class="pick-row"><span class="pick-row-txt"><span>${t('pickaxe.shop_nothing')}</span></span><button type="button" class="shop-btn pick-row-btn" disabled>${t('pickaxe.refill_full')}</button></div>`
        : `<ul class="pick-rows">${offers.map(refill).join('')}</ul>`}
    </section>` : ''}
    <section class="pick-box" aria-labelledby="pick-perm-t">
      <h3 class="pick-box-t" id="pick-perm-t">${t('pickaxe.shop_permanent_short')}</h3>
      <ul class="pick-rows">${tree('cap')}${tree('speed')}</ul>
    </section>
  </div>`;
}

/** Actions du rayon Pioche (après chaque rendu). */
function _bindPickaxeShop(container) {
  container.querySelectorAll('[data-pick-tree]').forEach(b => b.addEventListener('click', () => _buyPickaxeTree(b.dataset.pickTree)));
  container.querySelectorAll('[data-pick-refill]').forEach(b => b.addEventListener('click', () => _buyPickaxeRefill(Number(b.dataset.pickRefill))));
  container.querySelector('[data-pick-help]')?.addEventListener('click', e => {
    _pickHelpOpen = !_pickHelpOpen;
    e.currentTarget.setAttribute('aria-expanded', String(_pickHelpOpen));
    document.getElementById('pick-help').hidden = !_pickHelpOpen;
  });
}

/**
 * Chaque seconde, rayon affiché : la recharge naturelle avance, donc réserve, quantité et coût aussi. Seuls les textes
 * changent (un toucher en cours n'est jamais perdu) ; nouveau rendu quand une offre apparaît, disparaît ou devient abordable.
 */
function _tickPickaxeShop() {
  const root = document.getElementById('shop-pickaxe');
  if (!root || !isViewActive('shop') || !PickaxeCharges.isActive()) return;
  if (!document.getElementById('shop-confirm-modal').hidden) return;   // devis en cours de confirmation : recalculé à la validation
  PickaxeCharges.sync();
  const offers = PickaxeCharges.refillOffers();
  if (root.dataset.pickSig !== _pickShopSig(offers)) {
    const f = document.activeElement?.dataset || {};
    const sel = f.pickRefill ? `[data-pick-refill="${f.pickRefill}"]` : f.pickTree ? `[data-pick-tree="${f.pickTree}"]` : 'pickHelp' in f ? '[data-pick-help]' : null;
    const view = document.getElementById('view-shop'), top = view.scrollTop;
    renderShop();
    view.scrollTop = top;
    if (sel) view.querySelector(sel)?.focus({ preventScroll: true });
    return;
  }
  const put = (el, txt) => { if (el && el.textContent !== txt) el.textContent = txt; };
  const r = _pickReserveView();
  put(root.querySelector('[data-pick-count]'), r.count);
  put(root.querySelector('[data-pick-line]'), r.line);
  root.querySelector('[data-pick-fill]').style.width = `${r.pct.toFixed(2)}%`;
  for (const o of offers) {
    const row = root.querySelector(`[data-pick-offer="${o.pct}"]`);
    if (!row) continue;
    const v = _pickOfferView(o);
    put(row.querySelector('[data-pick-add]'), v.add);
    put(row.querySelector('[data-pick-price]'), v.cost);
    put(row.querySelector('[data-pick-miss]'), v.miss);
  }
}

/** Accès direct (flèches de recharge du minage) : la recharge immédiate est à l'écran, sans rien acheter. */
function _showPickaxeRefill() {
  const view = document.getElementById('view-shop'), box = document.getElementById('pick-now');
  if (!view || !box) return;
  view.scrollTop = 0;
  const nav = document.getElementById('bottom-nav');
  const limit = Math.min(view.getBoundingClientRect().bottom, nav ? nav.getBoundingClientRect().top : Infinity) - 8;
  const over = box.getBoundingClientRect().bottom - limit;
  if (over > 0) view.scrollTop = over;
}

async function _buyPickaxeTree(kind) {
  const o = PickaxeCharges.treeNext(kind);
  if (!o || !o.affordable) return;
  const name = t(`pickaxe.${kind}_name`);
  const val = v => (kind === 'cap' ? t('pickaxe.cap_value', { n: _fmtN(v) }) : t('pickaxe.speed_value', { sec: _fmtS(v) }));
  const yes = await _shopConfirm({
    title: t('pickaxe.confirm_title'), item: { icon: kind === 'cap' ? '🔋' : '⏱' }, itemTitle: name,
    rows: [[t('pickaxe.confirm_before'), val(o.now)], [t('pickaxe.confirm_after'), val(o.next), true],
      [t('pickaxe.confirm_price'), `${o.price} 💎`], [t('pickaxe.confirm_balance'), `${GameState.gems - o.price} 💎`]],
    note: t('pickaxe.confirm_note'), okLabel: t('pickaxe.confirm_ok'), backLabel: t('pickaxe.confirm_back'),
  });
  if (!yes || !PickaxeCharges.buyTree(kind)) { renderShop(); return; }
  showAchievement('⛏', t('pickaxe.bought_tree', { name }), 'success');
  Save.save();
  renderShop(); renderStats(); renderCharges();
}

let _pickRefillBusy = false;
async function _buyPickaxeRefill(pct) {
  // Garde-fou double achat (#71, 05/12) : une seule confirmation à la fois, un seul achat par confirmation
  if (_pickRefillBusy) return;
  _pickRefillBusy = true;
  try {
    let quote = PickaxeCharges.refillOffer(pct);
    let bought = null, changed = false;
    while (quote.affordable) {
      const yes = await _shopConfirm({
        title: t('pickaxe.refill_confirm_title'), item: { icon: '⚡', imageUrl: UiIcons.url('pioche_recharge') || '' },
        itemTitle: quote.fill ? t('pickaxe.refill_fill_name') : t('pickaxe.refill_name', { pct }),
        rows: [[t('pickaxe.refill_confirm_add'), t('pickaxe.shop_add', { add: _fmtN(quote.add) }), true],
          [t('pickaxe.confirm_price'), `${_fmtN(quote.cost)} 🪙`],
          [t('pickaxe.refill_confirm_left'), `${NumFmt.coinsExact(GameState.coinsCents - quote.cost * 100)} 🪙`]],
        note: changed ? t('pickaxe.refill_price_changed') : t('pickaxe.refill_confirm_note'),
        okLabel: t('pickaxe.btn_refill'), backLabel: t('pickaxe.confirm_back'),
      });
      if (!yes) break;
      // Devis confirmé = plafond du débit (#109). Recalcul à la validation : la recharge naturelle a pu réduire quantité et
      // prix (débit plus faible) ; prix plus élevé ou formule différente (autre appareil) → rien n'est débité, nouveau devis à confirmer.
      const now = Date.now();
      const next = PickaxeCharges.refillOffer(pct, now);
      if (next.cost > quote.cost || next.fill !== quote.fill) { quote = next; changed = true; continue; }
      bought = PickaxeCharges.buyRefill(pct, now, quote.cost);
      break;
    }
    if (bought) {
      showAchievement('⚡', t('pickaxe.bought_refill', { add: _fmtN(bought.add) }), 'success', { ev: 'pickaxe' });
      Save.save();
      renderStats(); renderCharges();
    } else if (changed && !quote.affordable) showAchievement('⚡', t('pickaxe.refill_price_changed'), 'warning');
  } finally { _pickRefillBusy = false; }
  if (isViewActive('shop')) renderShop();
}

// ── Logique de jeu ────────────────────────────────────────────────────────────

/** Après une destruction : bloc suivant, sauf si un bloc intact a été repris entre-temps (#35). */
function nextBlock() {
  if (Blocks.current && Blocks.current.hp > 0) { renderBlock(); return; }
  spawnBlock();
}

function spawnBlock() {
  // Bloc festif (#103) décidé par le serveur : il prend la place du bloc suivant (même PV qu'un bloc ordinaire)
  const fest = _festiveNext();
  Blocks.spawn(GameState.depth, fest ? { forceType: fest.type } : undefined);
  if (fest) Blocks.current.festiveId = fest.id;
  elBlock.classList.remove(
    'anim-break','anim-hit','crack-1','crack-2','crack-3','hp-critical',
    'skin-golden','skin-diamond'
  );
  void elBlock.offsetWidth;
  elBlock.classList.add('anim-spawn');
  // Re-render after animation: the GPU compositing layer (will-change:transform)
  // is captured at scale(0), so the emoji texture is blank until scale returns to 1.
  _onBlockAnimEnd(BLOCK_SPAWN_FALLBACK_MS, () => {
    elBlock.classList.remove('anim-spawn');
    renderBlock();
  });
  renderBlock();
}

/**
 * Rappel unique à la fin de l'animation du bloc, ou au plus tard après `ms` (#64).
 * Vue Mine masquée (joueur dans Collection, Améliorations, Boutique… : display:none depuis #26)
 * ou page en arrière-plan : le navigateur ne joue pas l'animation, `animationend` n'arrive
 * jamais et blockAnimating restait vrai — l'Auto-Dig (Moteur antique compris) se figeait
 * après un seul bloc jusqu'au retour sur la Mine. La minuterie garantit la suite du jeu.
 */
function _onBlockAnimEnd(ms, cb) {
  let done = false;
  let timer = null;
  const onEnd = (e) => { if (e.target === elBlock) finish(); };
  function finish() {
    if (done) return;
    done = true;
    clearTimeout(timer);
    elBlock.removeEventListener('animationend', onEnd);
    cb();
  }
  timer = setTimeout(finish, ms);
  elBlock.addEventListener('animationend', onEnd);
}

function handleBlockDestroyed(cx, cy, { isManual = false, isAuto = false, isSuspicious = false, fastFinish = false } = {}) {
  // Avertissement unique si le joueur n'est pas connecté
  if (!_account && !_hasShownGuestWarning) {
    _hasShownGuestWarning = true;
    showAchievement('⚠️', t('ui.guest_warning'));
  }

  if (isManual) {
    GameState.seasonStats.manualBlocks++;
    GameState.seasonStats.isActive = true;
    // Mesure (#118) : bloc classé grâce à un coup valide antérieur, alors que la dernière tape était trop rapide
    if (fastFinish) GameState.seasonStats.fastManualBlocks = (GameState.seasonStats.fastManualBlocks || 0) + 1;
  } else if (isAuto) {
    GameState.seasonStats.autoBlocks++;
  } else if (isSuspicious) {
    // Bloc cassé par un coup jugé suspect : compté à part, jamais classé comme manuel (#74)
    GameState.seasonStats.suspiciousBlocks = (GameState.seasonStats.suspiciousBlocks || 0) + 1;
    // Mesure seule (#118) : bloc déjà touché par un coup valide (règle last_hit seulement), ou jamais (nouvelle règle)
    if (Blocks.current.handHit) GameState.seasonStats.suspiciousValidBlocks = (GameState.seasonStats.suspiciousValidBlocks || 0) + 1;
    else GameState.seasonStats.fastOnlyBlocks = (GameState.seasonStats.fastOnlyBlocks || 0) + 1;
  }

  const { reward: baseReward, festiveId } = Blocks.current;
  // Rune (#144) : un bloc transformé AFFICHE le matériau choisi, mais pièces, gemme, trouvailles, missions et validation
  // serveur restent ceux de sa nature tirée ; le serveur range le matériau choisi dans l'inventaire (compte de la rune)
  const type = Blocks.natureOf(Blocks.current);
  const shown = Blocks.current.type;
  const depth = GameState.depth;
  // Bloc festif (#103) : fragment demandé au serveur seulement s'il a été cassé À LA MAIN (coup non suspect).
  // Sinon, le bloc festif en attente revient comme bloc suivant (aucun fragment perdu ni gagné).
  if (festiveId && isManual && !fastFinish) _claimFestive(festiveId);
  // Compteur cumulé par type pour les badges (#38) : le serveur ne crédite que l'écart, borné
  const minedId = Blocks.idOf(type);
  if (minedId) GameState.stats.minedByType[minedId] = (GameState.stats.minedByType[minedId] || 0) + 1;
  // Rune active (#144) : bloc transformé cassé, compté une seule fois (sauvegardé, le serveur convertit à la sauvegarde)
  if (typeof DigRunes !== 'undefined') DigRunes.noteBroken(Blocks.current);
  // Bonus de récolte (#210) : bloc ordinaire compté manuel, par matériau ; le serveur borne ce compteur par ses propres blocs validés
  if (isManual && minedId && !type.isChest && !festiveId && !Blocks.current.runeId && shown === type) {
    const m = GameState.seasonStats.manualByType || (GameState.seasonStats.manualByType = {});
    m[minedId] = (m[minedId] || 0) + 1;
  }

  GameState.nextDepth();
  spawnParticles(shown.accent);
  screenFlash(shown.accent);

  // Gains tirés avec le générateur du bloc (#35) : rejouer ce bloc donne les mêmes gains
  const find = Collection.tryDrop(type, depth, Blocks.rewardRng('find'));
  if (find) handleFindDrop(find);

  if (type.isChest) {
    // ── Coffre : récompense aléatoire + popup ──────────────────────────────
    GameState.stats.blocksDestroyed += 1;
    GameState.stats.chestsFound     += 1;

    const chestReward = Chests.open(type.rarityKey, Blocks.rewardRng('chest'), { account: !!_account });
    _chestLot(chestReward, { seq: Blocks.current.seq, depth, rarity: type.rarityKey }, type);
    _mineLoot(chestReward, { seq: Blocks.current.seq, depth, rarity: type.rarityKey }, type);
    _treasureBonus(chestReward, { seq: Blocks.current.seq, depth, rarity: type.rarityKey });

    spawnFloatText(t('notif.chest_float'), 'chest', cx, cy - 55);
    updateDailyBadge();

    blockAnimating = true;
    elBlock.classList.remove('anim-hit', 'crack-1', 'crack-2', 'crack-3', 'hp-critical');
    void elBlock.offsetWidth;
    elBlock.classList.add('anim-break');
    _onBlockAnimEnd(BLOCK_BREAK_FALLBACK_MS, () => {
      // blockAnimating reste true : le popup bloque le jeu jusqu'à "Récupérer"
      showChestPopup(type, chestReward);
    });

  } else {
    // ── Bloc normal ────────────────────────────────────────────────────────
    // 🎁 Bonus du jour des missions (#68) : même chaîne que le boost ×2 (#47), jamais sur coffres, gemmes ni hors ligne
    // Gain principal inchangé (entier, #113 : ni barème ni arrondi modifiés) ; la part des souvenirs est déjà
    // créditée au centime par _blockCoins (statistique « pièces gagnées » : pièces entières, sans perte)
    const sc = _blockCoins(baseReward, type);
    const reward = sc.main;
    GameState.addCoins(reward);
    GameState.recordDestroy(reward + GameState.earnedFromCents(sc.cents), type);

    spawnFloatText(t('notif.coin_float', { amount: reward }), 'coin', cx + 14, cy - 24);
    _souvenirCoinFloat(sc, cx, cy);   // ✨ unique : part des souvenirs, réserve ou pièce créditée (#81, 05/12)
    if (type.isGem) {
      spawnFloatText(t('notif.gem_float'), 'gem', cx, cy - 55);
      showAchievement('💎', t('notif.gem_log', { name: Blocks.displayName(type) }), 'success', { cat: 'mine', ev: 'gem' });   // #106
    }
    updateDailyBadge();

    blockAnimating = true;
    elBlock.classList.remove('anim-hit', 'crack-1', 'crack-2', 'crack-3', 'hp-critical');
    void elBlock.offsetWidth;
    elBlock.classList.add('anim-break');
    _onBlockAnimEnd(BLOCK_BREAK_FALLBACK_MS, () => {
      blockAnimating = false;
      nextBlock();
    });
  }
}

/** Potion de Force active (#242) : dégâts fixes en plus, sinon 0. */
/** Potion de Dextérité (#275) : les coups manuels n'usent pas la réserve. */
function _freeHits() { return typeof DigRage !== 'undefined' && DigRage.dexOn(); }
function _forceBonus() { return typeof DigRage !== 'undefined' ? DigRage.forceBonus() : 0; }
/** Dégâts du prochain coup manuel à pleine charge sur ce bloc, tous bonus compris. */
function _manualDamage() {
  const base = Blocks.current && GameState.eventBonuses.length
    ? MicroBonus.clickDamage(GameState.damage, GameState.eventBonuses, { block: Blocks.natureOf(Blocks.current), cap: GameState.eventBonusCaps.damage })
    : GameState.damage;
  return GameState.normAmount(base + _forceBonus());
}

let _saveFloatMs = 0;
function onBlockHit(cx, cy, ev) {
  if (blockAnimating || Save.disabled) return;   // page sans la main (#18, #35) : aucun coup
  if (discoveryOpen()) return;   // fenêtre de découverte d'un souvenir ouverte (#56) : aucun coup compté dessous

  // Safety: if no block is spawned yet (e.g. init failed silently), spawn one now
  if (!Blocks.current) { spawnBlock(); return; }

  // Extension d'autoclic détectée (#92) : coup refusé, sans dégât ni gain ; comme un coup bridé, il reste
  // dans la télémétrie pour que #91 juge l'activité réelle (jamais de sanction sur simple présence)
  if (typeof AntibotGate !== 'undefined' && _extBlockStillOn() && !AntibotGate.serverBlocks()) {
    _teleRecord(ev);
    _recordClickTs();
    _extReportBlockedHits();
    AntibotGate.show();
    return;
  }

  // Vérification anti-bot en cours (#25 lot C) : aucun coup manuel compté ; la fenêtre se rouvre
  if (typeof AntibotGate !== 'undefined' && AntibotGate.blocksManual()) { _fastReset(); AntibotGate.show(); return; }

  _teleRecord(ev);
  _recordClickTs();
  GameState.seasonStats.regularityScore = _computeRegularityScore();

  // Au-delà de la cadence maximale (#74) : coup compté à part, sans dégât ni gain
  if (!_takeHitToken()) {
    _tele.x++;
    GameState.seasonStats.throttledHits = (GameState.seasonStats.throttledHits || 0) + 1;
    const now = performance.now();
    if (now - _hitFloatMs > 300) {
      _hitFloatMs = now;
      spawnFloatText(t('notif.damage_float', { amount: 0 }), 'dmg', cx, cy);
    }
    return;
  }

  // Chaque coup porté compte comme manuel, qu'il détruise ou non le bloc
  GameState.seasonStats.manualClicks++;

  const suspicious = _isSuspiciousCPS();
  if (suspicious) GameState.seasonStats.suspiciousScore++;

  // Potion de Force (#242) : bonus fixe ajouté au total, seulement pour un coup manuel à pleine charge
  // Pioche à charges (#71) : 1 charge par coup à pleine puissance ; émoussée = 1 dégât, sans bonus.
  // Bonus des souvenirs d'événements possédés (#81, 04/12) : un par type, sans plafond de cumul (décision du 05/12)
  const usual = MicroBonus.clickDamage(GameState.damage, GameState.eventBonuses, { block: Blocks.natureOf(Blocks.current), cap: GameState.eventBonusCaps.damage });
  const force = _forceBonus(), full = GameState.normAmount(usual + force);
  // Pioche économe (#81 v2, 05/12) : une part des coups à pleine puissance ne consomme pas de charge
  const savePct = MicroBonus.chargeSavePct(GameState.eventBonuses, { block: Blocks.natureOf(Blocks.current), cap: GameState.eventBonusCaps.chargeSavePct });
  const strike = PickaxeCharges.hit(full, Date.now(), savePct, _freeHits());
  const destroyed = Blocks.hit(strike.damage);
  // Contribution manuelle au bloc (#118) : coup non suspect, même émoussé ; sert à la règle des blocs mixtes
  if (!suspicious) Blocks.current.handHit = true;
  // Jauge de Rage (#166) : seulement un coup à pleine charge qui consomme une charge normale, non suspect, hors Rage
  if (typeof DigRage !== 'undefined') DigRage.noteHit(strike, suspicious);

  elBlock.classList.remove('anim-hit');
  void elBlock.offsetWidth;
  elBlock.classList.add('anim-hit');
  elBlock.addEventListener('animationend', () => elBlock.classList.remove('anim-hit'), { once: true });
  // Son de pioche (#97) : un seul par coup validé, aligné sur l'animation ; rien si le joueur ne l'a pas activé
  DigAudio.hit(Blocks.current.type, { blunt: !strike.full, destroyed });

  spawnFloatText(t('notif.damage_float', { amount: NumFmt.damage(strike.damage) }), strike.full ? (force ? 'dmg dmg-force' : strike.free ? 'dmg dmg-dex' : 'dmg') : 'dmg dmg-blunt', cx, cy);
  if (strike.saved) {   // coup gratuit de la pioche économe : signalé au plus une fois par seconde
    const now = performance.now();
    if (now - _saveFloatMs > 1000) { _saveFloatMs = now; spawnFloatText(t('notif.charge_saved_float'), 'coin-souvenir charge-saved', cx - 20, cy + 26); }
  }
  if (strike.emptied) {
    _pickWasBlunt = true;
    _pickBluntSince = Date.now();
    const nowP = performance.now();
    if (nowP - _pickEmptiedToastAt >= PICK_EMPTIED_TOAST_COOLDOWN_MS) {
      _pickEmptiedToastAt = nowP;
      const need = PickaxeCharges.resumeAt(), time = _fmtWait(PickaxeCharges.msUntilResume());
      showAchievement('🪫', need <= 1 ? t('pickaxe.emptied_toast_next', { time }) : t('pickaxe.emptied_toast', { n: need, time }), 'warning', { cat: 'mine', ev: 'pickaxe' });
    }
  }
  renderCharges();

  // Magie (#263) : bloc touché par un sort — pièces, matériau et mètre, rien de ce qui est réservé au minage à la main
  if (destroyed && Blocks.current.magic) {
    handleBlockDestroyed(cx, cy, { isSuspicious: suspicious });
    renderBlock();
    renderStats();
    Save.save();
    return;
  }

  // Œufs fossilisés (#153) : matériau NATUREL du bloc achevé à la main — un bloc transmuté par une rune (#144) n'y entre jamais
  const handNatural = destroyed && !suspicious && !(Blocks.current.runeId || (Blocks.current.nature && Blocks.current.nature !== Blocks.current.type))
    ? Blocks.idOf(Blocks.natureOf(Blocks.current)) : null;
  // Classement (#118, GO du 26/12) : une dernière tape trop rapide n'annule plus un coup valide déjà porté à ce bloc
  const counted = Blocks.handBreakCountsManual(Blocks.current, suspicious, _manualBlockRule);
  if (destroyed) handleBlockDestroyed(cx, cy, { isManual: counted, isSuspicious: !counted, fastFinish: counted && suspicious });
  // Œufs fossilisés (#135, 17/12) : bloc achevé par un COUP MANUEL non suspect (jamais un bloc mixte fini par l'Auto-Dig)
  if (destroyed && !suspicious) GameState.seasonStats.handFinalBlocks = (GameState.seasonStats.handFinalBlocks || 0) + 1;
  if (handNatural) {
    const byType = GameState.seasonStats.handFinalByType || (GameState.seasonStats.handFinalByType = {});
    byType[handNatural] = (byType[handNatural] || 0) + 1;
  }

  renderBlock();
  renderStats();
  Save.save();
  if (destroyed && !_account) _guestReminderSoon();
  if (destroyed) _installPromptSoon();
}

/** Bloc terminé par l'Auto-Dig mais touché à la main : compté manuel seulement sous la règle 'any_hit' (#118). */
function _isMixedManual(block) {
  return Blocks.autoBreakCountsManual(block, _manualBlockRule);
}

function autoDigTick() {
  const dmg = Upgrades.getAutoDigDamage();
  if (dmg === 0 || blockAnimating || Save.disabled) return;   // Auto-Dig arrêté sans la main (#35)
  if (Blocks.current && Blocks.current.festiveId) return;     // bloc festif (#103) : à casser soi-même, l'Auto-Dig attend

  const destroyed = Blocks.hit(dmg);
  if (destroyed) {
    const rect = elBlock.getBoundingClientRect();
    // Bloc mixte (#118) : compté manuel (une seule fois) si la règle 'any_hit' est active et qu'un coup manuel l'a touché
    const mixed = _isMixedManual(Blocks.current);
    handleBlockDestroyed(rect.left + rect.width / 2, rect.top + rect.height / 2, mixed ? { isManual: true } : { isAuto: true });
    Save.save();   // bloc suivant et gains enregistrés aussitôt (reprise exacte, #35)
    if (!_account) _guestReminderSoon();
    _installPromptSoon();
  }

  renderBlock();
  renderStats();
}

// ── Événements ────────────────────────────────────────────────────────────────

function coordsFrom(e) {
  if (e.touches && e.touches.length > 0) {
    return { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }
  return { x: e.clientX, y: e.clientY };
}

elBlock.addEventListener('click', (e) => {
  if (typeof DigRage !== 'undefined' && DigRage.swallowClick()) return;   // #166 : fin d'un maintien Rage à la souris
  if (typeof DigMagic !== 'undefined' && DigMagic.swallowClick()) return;   // #291 : fin d'un symbole tracé à la souris
  const { x, y } = coordsFrom(e);
  onBlockHit(x, y, e);
});

elBlock.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const { x, y } = coordsFrom(e);
  onBlockHit(x, y, e);
}, { passive: false });

// Clavier (#21) : Entrée ou Espace sur le bloc sélectionné = un coup de pioche.
// La répétition automatique d'une touche maintenue est ignorée (un appui = un coup).
elBlock.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
  e.preventDefault();
  if (e.repeat) return;
  const rect = elBlock.getBoundingClientRect();
  onBlockHit(rect.left + rect.width / 2, rect.top + rect.height / 2, e);
});

// Bouton pub récompensée — accorde un boost ×2 pendant 2 min (visible sur le bloc)
// Si un boost est déjà actif, la pub prolonge sa durée (règle de setCoinBoost, #47).
// L'icône ouvre l'explication ; seul « Regarder » lance la pub (#195).
document.getElementById('btn-bonus-boost').addEventListener('click', () => _toggleBonusPop(document.getElementById('bonus-pop').hidden));
document.addEventListener('keydown', e => { if (e.key === 'Escape') _toggleBonusPop(false); });
document.addEventListener('pointerdown', e => { if (!e.target.closest?.('#bonus-pop, #btn-bonus-boost')) _toggleBonusPop(false); }, true);
document.getElementById('btn-bonus-watch').addEventListener('click', () => {
  _toggleBonusPop(false);
  if (!Monetization.canWatchAd()) return;
  if (!Blocks.current) return;

  Monetization.showRewardedAd(
    () => {
      GameState.setCoinBoost(BONUS_MULT, BONUS_MIN * 60_000);
      const finalMult = GameState.getCoinBoostMultiplier();
      showAchievement('📺', t('notif.boost_activated', { mult: finalMult }));
      renderBlock();          // affiche immédiatement "💰 X ⚡×N → 💰 Y"
      renderBoostBanner();
      renderStats();
      updateAdButtonState();
      Save.save();
    },
    () => { /* joueur a passé la pub — pas de récompense */ }
  );
});

// En-tête (#63) : personne → Profil (d'où s'ouvrent les Paramètres, #194), chariot → Boutique. Un second appui sur le bouton de la
// vue ouverte ramène à l'onglet d'origine (la nav du bas n'a pas changé : bloc et partie intacts).
function _toggleHeaderView(viewId, opts = {}) {
  if (isViewActive(viewId)) { switchView(_previousView, { keepCollectionTab: true }); return; }
  const activeBtn = document.querySelector('.nav-btn.active');
  _previousView = activeBtn ? activeBtn.dataset.view : 'dig';
  switchView(viewId, opts);
}
document.getElementById('btn-account').addEventListener('click', () => _toggleHeaderView('profile'));
document.getElementById('btn-shop')?.addEventListener('click', () => _toggleHeaderView('shop'));   // #134
document.getElementById('btn-season').addEventListener('click', () => _toggleHeaderView('season'));   // #231
// Collection → lien secondaire vers Profil → Badges (vue dédiée #115 ; « Retour » ramène à la Collection)
document.getElementById('btn-collection-badges')?.addEventListener('click', () => {
  _toggleHeaderView('profile', { profileTab: 'badges' });
  document.getElementById('prof-tab-badges')?.focus({ preventScroll: true });
});

// Reset (#155 : bouton déplacé dans Paramètres → zone repliée ; même confirmation qu'avant)
/** Compte de recette (#270) : module demandé au serveur pour ce seul compte, jamais chargé chez les autres joueurs. */
let _qaResetLoading = null;
function _loadQaReset() {
  return _qaResetLoading ??= new Promise(resolve => {
    const s = document.createElement('script');
    s.src = `js/qaReset.js?v=${encodeURIComponent(window.APP_VERSION || '')}`;
    s.onload = () => resolve(typeof DigQaReset !== 'undefined' ? DigQaReset : null);
    s.onerror = () => { _qaResetLoading = null; resolve(null); };
    document.head.appendChild(s);
  });
}
async function _mountQaReset(box) {
  const qa = await _loadQaReset();
  if (!qa || !box?.isConnected || !_account?.qa) return;
  qa.mount(box, { account: _account, api: _apiFetch, controllerId: _tabId,
    sync: async () => { Save.save(); await _syncToCloud(); if (Save.disabled) throw new Error('locked'); },
    stop: () => { clearTimeout(_cloudTimer); _cloudTimer = null; Save.disabled = true; },
    resume: () => { Save.disabled = false; } });
}

function _onResetClick() {
  if (!confirm(t('ui.confirm_reset'))) return;
  Save.reset();
  _refreshAllAfterReset();
}

/** Re-rendu complet après une remise à zéro de GameState (reset, déconnexion). */
function _refreshAllAfterReset() {
  Relics.applyBonuses();          // recompute (tout à 0 après reset)
  renderUpgrades();
  renderShopChests();
  renderCollection();
  if (isViewActive('upgrades')) renderRelics();
  renderBoostBanner();
  updateAdButtonState();
  if (isViewActive('daily')) renderDaily();
  if (isViewActive('shop'))  renderShop();
  updateDailyBadge();
  clearNavBadge('collection');
  if (!_relicBadge()) clearNavBadge('upgrades');   // plus de reliques abordables après reset
  spawnBlock();
  renderStats();
}

// ── Sélection langue (premier lancement) ─────────────────────────────────────

function _showLangPickScreen(onPicked) {
  const screen = document.getElementById('lang-pick-screen');
  const list   = document.getElementById('lang-pick-list');
  if (!screen) { onPicked(); return; }

  screen.hidden = false;

  list.innerHTML = I18n.LANGS.map(lang => `
    <button type="button" class="lang-pick-btn" data-lang="${lang.code}" lang="${lang.code}">
      ${lang.flagSvg}
      <span class="lang-pick-label">${lang.label}</span>
    </button>`).join('');

  list.querySelectorAll('.lang-pick-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      I18n.setLang(btn.dataset.lang);
      screen.classList.add('lang-pick-out');
      setTimeout(() => {
        screen.hidden = true;
        onPicked();
      }, 350);
    });
  });
}

// ── Initialisation ────────────────────────────────────────────────────────────

/** Écran de chargement (#272) : retiré dès que le joueur peut agir, sans attendre le réseau. */
function _splashDone() {
  if (typeof DigSplash !== 'undefined') DigSplash.ready();
  else document.getElementById('dig-splash')?.remove();
}

function init() {
  // Premier lancement : aucune langue enregistrée → afficher le sélecteur
  if (!I18n.hasStoredLang()) {
    _showLangPickScreen(init);
    _splashDone();
    return;
  }

  I18n.init();             // charge la langue sauvegardée
  applyTranslations();     // remplit les [data-i18n] statiques

  // Re-rend les vues dynamiques quand la langue change
  I18n.onLangChange(() => {
    if (isViewActive('dig'))        { renderBlock(); renderStats(); }
    if (isViewActive('settings'))   renderSettings();
    if (isViewActive('profile'))    renderProfile();
    if (isViewActive('upgrades'))   { renderUpgrades(); renderRelics(); }
    if (isViewActive('collection')) renderCollection();
    if (isViewActive('daily'))      renderDaily();
    if (isViewActive('shop'))       renderShop();
  });

  _claimActiveTab();
  window.addEventListener('storage', _onStorageEvent);
  document.getElementById('btn-tab-play-here')?.addEventListener('click', () => location.reload());

  Save.onSave = _scheduleCloudSync;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') _flushCloudOnExit();
    else _playHeartbeat();   // retour sur la page : vérifie qu'elle a toujours la main (#35)
  });
  // Page restaurée depuis le cache du navigateur (retour arrière, appli mobile réveillée) : même contrôle (#150)
  window.addEventListener('pageshow', e => { if (e.persisted) _playHeartbeat(); });
  window.addEventListener('pagehide', _flushCloudOnExit);
  Blocks.loadCached();     // catalogue de blocs publié (#37) mémorisé, avant la reprise du bloc
  Relics.loadCached();     // catalogue de reliques publié (#64) mémorisé, avant le calcul des bonus
  Upgrades.loadCached();   // barème et suspensions des améliorations (#69) mémorisés, avant le calcul des bonus
  Collection.loadCached(); // collections publiées (#39) mémorisées
  Save.load();
  _tutoFresh = GameState.stats.blocksDestroyed === 0 && GameState.depth <= 1;   // première partie (#79)

  Relics.applyBonuses();   // recalcule les bonus depuis GameState.relics chargé
  const offlineGains = computeOfflineGains(); // calculé ici, après applyBonuses()

  DailyMissions.refresh(); // génère les missions du jour si besoin

  renderUpgrades();
  renderShopChests();
  renderBoostBanner();
  updateAdButtonState();
  Blocks.resume(Save.loadedBlock, GameState.depth); DigFestive.link(Blocks.current);   // bloc sauvegardé repris à l'identique (#35)
  renderBlock();
  renderStats();
  _splashDone();           // bloc affiché et jouable ; session et sauvegarde du compte suivent en arrière-plan

  updateDailyBadge();
  _relicBadge();

  if (offlineGains) showOfflinePopup(offlineGains);

  // Partie invitée (#95) : grande fenêtre « Sauvegardez votre progression » → formulaire d'inscription habituel
  DigGuest.init();
  DigGuest.hooks({ canShow: _guestReminderCanShow, onRegister: _openRegisterForm });
  // Installer Dig sur l'écran d'accueil (#96) : invitation sur smartphone + entrée permanente dans l'Aide
  DigInstall.init();
  DigInstall.hooks({ canShow: _installPromptCanShow, toast: msg => showAchievement('📲', msg, 'success') });
  // Centre d'actualités (#50) : cloche à gauche du logo, pastille des annonces non lues.
  DigNews.init();
  DigTrips.init({ api: _apiFetch, canOpen: _tripsCanOpen, chipOn: () => !!_account && !Save.disabled && (isViewActive('dig') || (isViewActive('daily') && !(_dailyTab === 'day' && DigDailyHub.showsTrips()))), onCollected: _tripsCollected });   // #259
  // « Quoi de neuf ? » (#102) : jamais par-dessus une autre fenêtre (anti-bot, découverte, invité, installation…)
  DigNews.hooks({ canShow: _whatsNewCanShow, go: _whatsNewGo, toast: msg => showAchievement('📰', msg) });
  _updateMinelogDot();   // pastille du Journal (#106) : événements notés depuis la dernière lecture
  // Notifications du téléphone (#209) : aucun appel ni demande tant que le joueur n'a rien activé
  DigDailyHub.init({ api: _apiFetch, account: () => _account, active: () => isViewActive('daily'), changed: _dailyHubChanged, go: _whatsNewGo, register: _openRegisterForm, num: n => DailyMissions.fmt(n), dur: _fmtDuration });   // #267
  DigWeekly.init({ api: _apiFetch, account: () => _account, card: _missionCard, changed: _weeklyChanged, credit: _creditWeekly, toast: showAchievement, register: _openRegisterForm, duration: _fmtDuration,
    sync: async () => { Save.save(); return (await _syncToCloud()) !== 'adopted'; } });
  if (typeof DigPush !== 'undefined') DigPush.init({ api: _apiFetch, account: () => _account, go: _whatsNewGo, changed: () => { if (isViewActive('settings')) renderSettings(); } });
  // Aide du joueur (#78) : bouton ? en haut à gauche et ? contextuels (fiche par-dessus le jeu).
  DigHelp.init();
  _initRarityChips();   // pastilles de rareté compactes + bulle (#39, retour du 06/12)
  _initCollectionTabs();   // Collection : Semaine | Événements | Diglings… (#114/#192) ; Amélios : Améliorations | Reliques (#187)
  // Fiches de la barre du haut (#108) : « Améliorations » / « Boutique » depuis une fiche changent d'onglet
  if (typeof HudSheets !== 'undefined') HudSheets.init(v => {
    if (v !== 'relics') { switchView(v); return; }
    switchView('upgrades', { upgradesTab: 'relics' });   // #187 : directement l'onglet Reliques d'Amélios
  });
  // Aperçu admin de la fenêtre de découverte d'un souvenir (#56) : seulement avec ?apercu-decouverte=1
  _discoveryPreviewFromAdmin();
  // Publicité (#45) : désactivée par défaut ; bannière haute seulement si le serveur l'autorise ici.
  DigAds.init();
  // Bêta fermée (#57) : bandeau et section « Bêta » seulement si l'admin les active ; un lien
  // d'invitation ouvre directement le formulaire d'inscription, code prérempli.
  // Parrainage (#99) : lien d'un ami vérifié (valable ou non, rien d'autre) ; accueil une seule fois.
  DigReferral.check().then(() => {
    if (!DigReferral.takeWelcome()) return;
    setTimeout(() => { if (!_account) showAchievement('🤝', t('referral.welcome')); }, 1200);
  });
  DigBeta.init().then(() => {
    if (DigBeta.pendingInvite() && _account) DigBeta.clearInvite();   // déjà connecté : lien sans objet
    else if (DigBeta.pendingInvite() && !isViewActive('settings')) {
      _accountTab = 'register';
      switchView('settings');
    } else if (isViewActive('settings')) renderSettings();
  });
  // Pictogrammes d'interface appliqués depuis l'atelier (#67) : barre du bas et en-tête tout de suite,
  // vues dynamiques re-rendues seulement si la liste a changé (emoji d'origine en repli).
  UiIcons.load(() => {
    if (Blocks.current) renderBlock();
    renderUpgrades(); renderShopChests(); renderRelics(); updateAdButtonState();
    if (isViewActive('daily')) renderDaily();
    if (isViewActive('season')) _refreshSeasonView();
    if (isViewActive('shop')) renderShop();
  });
  // Bibliothèque d'icônes (v1 par défaut, library.json) : re-rendu du bloc une fois la configuration lue.
  IconLibrary.load(() => { if (Blocks.current) renderBlock(); });
  // Catalogue de blocs publié (#37) : s'applique aux prochains blocs, le bloc courant est conservé.
  Blocks.fetchCatalog(() => { if (Blocks.current && isViewActive('dig')) renderBlock(); });
  // Décembre festif (#103) : neige (aussi pour les parties invitées), configuration relue toutes les 30 min
  DigFestive.onEnd = _dropFestiveBlock;   // #286
  DigFestive.bind();
  _loadFestiveConfig();
  setInterval(_loadFestiveConfig, 30 * 60_000);
  Relics.fetchCatalog(() => { renderRelics(); renderStats(); });
  // Barème et suspension d'urgence des améliorations (#69) : relus chaque minute ; niveaux possédés et
  // bloc en cours conservés, seuls les effets, prix et cartes sont recalculés.
  const refreshUpgrades = () => Upgrades.fetchCatalog(() => {
    Relics.applyBonuses();   // dégâts par clic recalculés (pioche suspendue ou rétablie)
    renderUpgrades(); renderStats();
    if (Blocks.current && isViewActive('dig')) renderBlock();
  });
  refreshUpgrades();
  setInterval(refreshUpgrades, 60_000);
  // Pioche à charges (#71) : drapeau et réglages relus chaque minute et à chaque synchronisation de saison
  _refreshPickaxeConfig();
  setInterval(_refreshPickaxeConfig, 60_000);
  // Collections publiées (#39) : séries, objets, fiches.
  Collection.fetchCatalog(() => { if (isViewActive('collection')) renderCollection(); });
  setInterval(() => Collection.fetchCatalog(() => { if (isViewActive('collection')) renderCollection(); }), 10 * 60_000);
  setInterval(() => Save.save(),  15_000);
  setInterval(autoDigTick,         1_000);
  setInterval(_playHeartbeat, PLAY_HEARTBEAT_MS);
  setInterval(() => { renderBoostBanner(); updateAdButtonState(); renderCharges(); _tickPickaxeShop(); }, 1_000);
  setInterval(_pollSeason,      5 * 60_000); // vérifie la saison toutes les 5 min
  setInterval(_refreshSeasonView, SEASON_REFRESH_IDLE_MS); // onglet Saison affiché uniquement

  // Liens reçus par e-mail (vérification, mot de passe oublié — #28)
  _handleAccountLinks();

  // Récupère l'état de session (non bloquant — la page est déjà jouable)
  _fetchMe();

  // Contrôle de version au chargement : utile si la page vient du cache hors ligne
  // ou d'un onglet restauré, et enregistrement du service worker (#21).
  _maybeCheckForUpdate(true);
  _registerServiceWorker();

  // Bouton Retour (#196) : une fois la page chargée, écrans de démarrage compris
  if (typeof DigBack !== 'undefined') { DigBack.setLayers(_backLayers); window.addEventListener('load', () => DigBack.init(), { once: true }); }
}

document.addEventListener('DOMContentLoaded', init);
