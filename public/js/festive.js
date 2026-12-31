/**
 * DIG! — Décembre festif (#103) : neige légère et blocs festifs à fragment garanti.
 *
 * Neige : quelques flocons en CSS pur (transform, aucune boucle JS par image), derrière le bloc dans la
 * vue Mine uniquement (pointer-events: none ; jamais au-dessus du bloc, des menus ni des fenêtres).
 * 12 flocons (léger) ou 20 (normal), moins sur petit écran ou appareil modeste ; aucun flocon si le
 * système demande moins d'animations ; en pause quand l'onglet est caché ou la batterie faible. Le joueur
 * peut la masquer dans Paramètres → Affichage (mémorisé sur l'appareil, indépendant des sons).
 *
 * Blocs festifs : le SERVEUR décide de leur apparition (sauvegarde) ; ce module garde le bloc en attente
 * pour le prochain bloc à miner. Le fragment n'est versé que par le serveur (POST /api/me/festive/claim).
 */
const DigFestive = {
  STORAGE_KEY: 'dig.snow.off',
  config: null,        // { snow: { on, intensity }, festive: { on, endsAt, dailyCap, periodCap, fragments }, types }
  pending: null,       // { id, typeId } : bloc festif à faire apparaître (décidé par le serveur)
  counts: null,        // { today, period, found }
  _layer: null,
  _lowBattery: false,

  // ── Préférence du joueur (par appareil) ──
  snowAllowed() {
    try { return localStorage.getItem(this.STORAGE_KEY) !== '1'; } catch (_) { return true; }
  },
  setSnowAllowed(on) {
    try { if (on) localStorage.removeItem(this.STORAGE_KEY); else localStorage.setItem(this.STORAGE_KEY, '1'); } catch (_) { /* quota */ }
    this.renderSnow();
  },
  /** Le réglage n'a de sens que pendant la période (sinon il est masqué). */
  snowSeason() { return !!(this.config && this.config.snow && this.config.snow.on); },
  festiveOn() { return !!(this.config && this.config.festive && this.config.festive.on); },

  reducedMotion() {
    try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; }
  },

  /** Nombre de flocons : intensité, taille d'écran, appareil modeste, économie de données. */
  flakeCount() {
    let n = this.config?.snow?.intensity === 'normal' ? 20 : 12;
    const nav = typeof navigator !== 'undefined' ? navigator : {};
    const weak = (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) || (nav.deviceMemory && nav.deviceMemory <= 2)
      || (nav.connection && nav.connection.saveData);
    if (weak) n = Math.round(n * 0.6);
    if (typeof innerWidth === 'number' && innerWidth < 420) n = Math.min(n, 10);
    return Math.max(6, n);
  },

  shouldSnow() {
    return this.snowSeason() && this.snowAllowed() && !this.reducedMotion() && !this._lowBattery;
  },

  /** Crée ou retire la couche de neige (une seule fois : les flocons ne sont jamais recalculés). */
  renderSnow() {
    const host = typeof document !== 'undefined' && document.getElementById('view-dig');
    if (!host) return;
    if (!this.shouldSnow()) {
      if (this._layer) { this._layer.remove(); this._layer = null; }
      return;
    }
    if (this._layer && this._layer.isConnected) return;
    const layer = document.createElement('div');
    layer.id = 'snow-layer';
    layer.setAttribute('aria-hidden', 'true');
    const n = this.flakeCount();
    for (let i = 0; i < n; i++) {
      const f = document.createElement('span');
      f.className = 'snowflake';
      const size = 3 + Math.random() * 4;
      const dur = 9 + Math.random() * 9;
      f.style.cssText = `left:${(i + Math.random()) / n * 100}%;--s:${size.toFixed(1)}px;--d:${dur.toFixed(1)}s;`
        + `--delay:${(-Math.random() * dur).toFixed(1)}s;--drift:${Math.round(Math.random() * 60 - 30)}px;--o:${(0.35 + Math.random() * 0.4).toFixed(2)}`;
      layer.appendChild(f);
    }
    host.insertBefore(layer, host.firstChild);
    this._layer = layer;
    this._syncPause();
  },

  _syncPause() {
    if (this._layer) this._layer.classList.toggle('is-paused', typeof document !== 'undefined' && document.hidden);
  },

  /** Écoute : onglet caché (pause), batterie faible (retrait), préférence système. */
  bind() {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;   // lanternes du décor (#285) : mêmes pauses que la neige
    const hidden = () => root?.classList?.toggle('tab-hidden', !!document.hidden);
    document.addEventListener('visibilitychange', () => { this._syncPause(); hidden(); }); hidden();
    try {
      const mq = matchMedia('(prefers-reduced-motion: reduce)');
      const on = () => this.renderSnow();
      if (mq.addEventListener) mq.addEventListener('change', on); else if (mq.addListener) mq.addListener(on);
    } catch (_) { /* navigateur ancien */ }
    try {
      if (navigator.getBattery) navigator.getBattery().then(b => {
        const upd = () => { this._lowBattery = !b.charging && b.level <= 0.2; root?.classList?.toggle('low-power', this._lowBattery); this.renderSnow(); };
        b.addEventListener('levelchange', upd); b.addEventListener('chargingchange', upd); upd();
      }).catch(() => {});
    } catch (_) { /* API absente */ }
  },

  applyConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return;
    this.config = cfg;
    if (!this.festiveOn()) this.pending = null;
    this.renderSnow();
  },

  /** État du joueur (GET /api/me/festive) : configuration, bloc en attente, compteurs. */
  applyPlayer(data) {
    if (!data || typeof data !== 'object') return;
    this.applyConfig(data);
    this.pending = data.pending && typeof data.pending.id === 'string' ? { id: data.pending.id, typeId: data.pending.typeId } : null;
    this.counts = { today: data.today ?? 0, period: data.period ?? 0, found: data.found ?? 0 };
  },

  /** Bloc festif tiré par le serveur à une sauvegarde : il sera le prochain bloc. */
  onSpawn(spawn) {
    if (!spawn || typeof spawn.id !== 'string' || typeof spawn.typeId !== 'string') return false;
    this.pending = { id: spawn.id, typeId: spawn.typeId };
    if (this.counts) { this.counts.today += 1; this.counts.period += 1; }
    return true;
  },

  /** Lien entre le bloc courant et le bloc festif en attente (reprise après F5 : même type). */
  link(current) {
    if (!current || !this.pending) return false;
    const id = current.type && (current.type.id || String(current.type.name || '').replace(/^block\./, ''));
    if (id !== this.pending.typeId) return false;
    current.festiveId = this.pending.id;
    return true;
  },
};

if (typeof module !== 'undefined') module.exports = DigFestive;
