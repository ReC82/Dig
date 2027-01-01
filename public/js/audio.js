/**
 * DIG! — Sons de pioche par matériau et musique d'ambiance facultative (#97).
 *
 * Tout est SYNTHÉTISÉ en direct avec la Web Audio API : aucun fichier son à télécharger, aucune
 * licence tierce, aucun appel d'IA. Sons et musique sont des créations originales du projet DIG!.
 *
 * Règles :
 *  - deux réglages indépendants, ÉTEINTS par défaut : 🔊 sons de pioche et 🎵 musique, chacun avec son
 *    volume ; mémorisés sur l'appareil (comme la neige ou les valeurs précises) ;
 *  - tant que les deux sont éteints : aucun AudioContext n'est créé, donc zéro son, zéro calcul ;
 *  - le contexte audio n'est créé ou relancé que pendant un geste du joueur (règles autoplay) ; un F5
 *    ne relance la musique qu'au premier geste et seulement si elle est activée ;
 *  - un son par coup VALIDÉ (appelé depuis onBlockHit, jamais par l'Auto-Dig) ; le coup qui casse le
 *    bloc joue une seule variante « casse » à la place du son de frappe ;
 *  - clics rapides : au plus MAX_VOICES sons simultanés et un écart minimal entre deux sons ; au-delà,
 *    le son est simplement omis (le coup, lui, compte normalement) ;
 *  - onglet caché / téléphone verrouillé : contexte suspendu (rien ne joue en arrière-plan) ;
 *  - iOS : session audio « ambient » quand le navigateur la propose → respecte le mode silencieux et
 *    ne coupe pas la musique d'une autre application.
 */
const DigAudio = {
  KEYS: { sfx: 'dig.audio.sfx', music: 'dig.audio.music', sfxVol: 'dig.audio.sfxVol', musicVol: 'dig.audio.musicVol' },
  DEFAULTS: { sfx: false, music: false, sfxVol: 50, musicVol: 30 },
  /** Familles = catégories réelles du catalogue de blocs #37 (server/blockCatalog.js CATEGORIES). */
  FAMILIES: ['terre', 'pierre', 'minerai', 'gemme', 'coffre'],
  MAX_VOICES: 4,       // sons de pioche simultanés au maximum
  MIN_GAP_MS: 40,      // écart minimal entre deux sons (au-delà de ~25 coups/s, certains sons sont omis)
  SFX_MAX: 0.55,       // gain maximal des effets (volume 100 %)
  MUSIC_MAX: 0.22,     // gain maximal de la musique (volume 100 %), volontairement discret

  _ctx: null, _sfxBus: null, _musicBus: null, _noise: null,
  _voices: [], _lastSfxAt: -Infinity,
  _musicTimer: null, _musicStep: 0, _musicNext: 0, _musicOn: false,
  _bound: false,

  // ── Préférences (par appareil) ───────────────────────────────────────────────────────────────
  prefs() {
    const get = k => { try { return localStorage.getItem(this.KEYS[k]); } catch (_) { return null; } };
    const vol = (k) => {
      const n = Number(get(k));
      return get(k) !== null && Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : this.DEFAULTS[k];
    };
    return { sfx: get('sfx') === '1', music: get('music') === '1', sfxVol: vol('sfxVol'), musicVol: vol('musicVol') };
  },
  setPref(key, value) {
    if (!(key in this.KEYS)) return;
    let v = value;
    if (key === 'sfx' || key === 'music') v = value ? '1' : '0';
    else v = String(Math.max(0, Math.min(100, Math.round(Number(value) || 0))));
    try { localStorage.setItem(this.KEYS[key], v); } catch (_) { /* quota : réglage non mémorisé */ }
    this._apply();
  },
  /** Volume 0–100 → gain (courbe quadratique, plus naturelle à l'oreille). */
  gainFor(vol, max) { const x = Math.max(0, Math.min(100, Number(vol) || 0)) / 100; return x * x * max; },

  // ── Familles et variations ───────────────────────────────────────────────────────────────────
  familyOf(type) {
    const c = type && String(type.category || '');
    if (type && type.isChest) return 'coffre';
    return this.FAMILIES.includes(c) ? c : 'pierre';
  },
  /** Légère variation de hauteur (±4 %) et de volume (85–100 %) pour éviter l'effet mécanique. */
  variation(rng = Math.random) {
    return { pitch: 0.96 + rng() * 0.08, gain: 0.85 + rng() * 0.15 };
  },
  /** Limiteur de voix : true si un nouveau son peut démarrer à `now` (ms), en libérant les voix finies. */
  _admit(now, durMs) {
    this._voices = this._voices.filter(end => end > now);
    if (now - this._lastSfxAt < this.MIN_GAP_MS) return false;
    if (this._voices.length >= this.MAX_VOICES) return false;
    this._voices.push(now + durMs);
    this._lastSfxAt = now;
    return true;
  },

  // ── Contexte audio (créé seulement si un réglage est actif, pendant un geste) ────────────────
  _supported() { return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext); },
  _anyOn() { const p = this.prefs(); return p.sfx || p.music; },
  _ensureCtx(force = false) {
    if (this._ctx) return this._ctx;
    if (!this._supported() || (!force && !this._anyOn())) return null;
    try {
      // iOS / Safari 16.4+ : session « ambient » → muette en mode silencieux, se mélange aux autres apps
      if (typeof navigator !== 'undefined' && navigator.audioSession) {
        try { navigator.audioSession.type = 'ambient'; } catch (_) { /* non modifiable */ }
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC({ latencyHint: 'interactive' });
      const comp = ctx.createDynamicsCompressor();   // évite les pics quand plusieurs sons se superposent
      comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4;
      comp.attack.value = 0.002; comp.release.value = 0.12;
      comp.connect(ctx.destination);
      this._sfxBus = ctx.createGain(); this._sfxBus.connect(comp);
      this._musicBus = ctx.createGain(); this._musicBus.connect(ctx.destination);
      // Bruit blanc commun (0,5 s) : réutilisé par tous les sons, jamais recalculé
      const len = Math.floor(ctx.sampleRate * 0.5);
      this._noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this._noise.getChannelData(0);
      let seed = 97;
      for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; data[i] = (seed / 2147483647) * 2 - 1; }
      this._ctx = ctx;
      this._applyGains();
    } catch (_) { this._ctx = null; }
    return this._ctx;
  },
  _applyGains() {
    if (!this._ctx) return;
    const p = this.prefs();
    const t = this._ctx.currentTime;
    this._sfxBus.gain.setTargetAtTime(p.sfx ? this.gainFor(p.sfxVol, this.SFX_MAX) : 0, t, 0.02);
    this._musicBus.gain.setTargetAtTime(p.music ? this.gainFor(p.musicVol, this.MUSIC_MAX) : 0, t, 0.3);
  },
  _hidden() { return typeof document !== 'undefined' && document.visibilityState === 'hidden'; },
  /** Appelé à chaque geste du joueur (capture) : crée/relance le contexte seulement si un réglage est actif. */
  unlock() {
    if (!this._anyOn() || this._hidden() || this._hushed) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    if (ctx.state !== 'running') { try { ctx.resume(); } catch (_) { /* refusé hors geste */ } }
    if (this.prefs().music && !this._musicOn) this._startMusic();
  },
  /** Applique un changement de réglage (depuis Paramètres = geste du joueur). */
  _apply() {
    const p = this.prefs();
    if (!p.sfx && !p.music) {   // tout coupé : arrêt complet, contexte fermé (zéro lecture en arrière-plan)
      this._stopMusic();
      if (this._ctx) { try { this._ctx.close(); } catch (_) { /* déjà fermé */ } }
      this._ctx = null; this._sfxBus = this._musicBus = this._noise = null; this._voices = [];
      return;
    }
    this.unlock();
    this._applyGains();
    if (!p.music) this._stopMusic();
  },

  // ── Briques de synthèse ──────────────────────────────────────────────────────────────────────
  _env(t, peak, dur) {
    const g = this._ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  },
  _tone(dest, t, { f, f2 = f, type = 'sine', dur, g }) {
    const o = this._ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2 !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    const e = this._env(t, g, dur);
    o.connect(e); e.connect(dest);
    o.start(t); o.stop(t + dur + 0.02);
  },
  _hiss(dest, t, { filter = 'bandpass', f, f2 = f, q = 1, dur, g }) {
    const s = this._ctx.createBufferSource();
    s.buffer = this._noise;
    const flt = this._ctx.createBiquadFilter();
    flt.type = filter; flt.Q.value = q;
    flt.frequency.setValueAtTime(f, t);
    if (f2 !== f) flt.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur);
    const e = this._env(t, g, dur);
    s.connect(flt); flt.connect(e); e.connect(dest);
    s.start(t, Math.random() * 0.3); s.stop(t + dur + 0.02);
  },

  /** Recettes de frappe par famille (fréquences en Hz, durées en s, gains relatifs). Courtes et douces. */
  RECIPES: {
    terre:   { dur: 0.10, parts: [['tone', { f: 150, f2: 70, dur: 0.09, g: 0.50 }], ['hiss', { filter: 'lowpass', f: 600, f2: 250, dur: 0.07, g: 0.35 }]] },
    pierre:  { dur: 0.08, parts: [['hiss', { f: 1700, q: 1.3, dur: 0.05, g: 0.45 }], ['tone', { f: 270, f2: 200, type: 'triangle', dur: 0.06, g: 0.25 }]] },
    minerai: { dur: 0.22, parts: [['hiss', { f: 2600, q: 2, dur: 0.03, g: 0.30 }], ['tone', { f: 1180, dur: 0.22, g: 0.16 }], ['tone', { f: 3257, dur: 0.12, g: 0.06 }]] },
    gemme:   { dur: 0.30, parts: [['hiss', { filter: 'highpass', f: 4000, dur: 0.02, g: 0.10 }], ['tone', { f: 1760, dur: 0.30, g: 0.14 }], ['tone', { f: 2637, dur: 0.22, g: 0.07 }]] },
    coffre:  { dur: 0.09, parts: [['tone', { f: 200, f2: 150, type: 'triangle', dur: 0.08, g: 0.40 }], ['hiss', { f: 900, q: 1.5, dur: 0.05, g: 0.30 }]] },
  },
  /** Éboulement ajouté au coup qui casse le bloc (un seul son par clic). */
  BREAK: { dur: 0.20, part: { filter: 'lowpass', f: 1800, f2: 280, dur: 0.18, g: 0.30 } },

  _play(family, { blunt = false, destroyed = false } = {}, rng = Math.random) {
    const ctx = this._ctx;
    const r = this.RECIPES[family] || this.RECIPES.pierre;
    const v = this.variation(rng);
    const pitch = v.pitch * (blunt ? 0.85 : 1);   // pioche émoussée (#71) : plus sourde, plus faible
    const gain = v.gain * (blunt ? 0.7 : 1);
    const t = ctx.currentTime + 0.001;
    for (const [kind, p] of r.parts) {
      const q = { ...p, g: p.g * gain };
      if (q.f) q.f *= pitch;
      if (q.f2) q.f2 *= pitch;
      if (kind === 'tone') this._tone(this._sfxBus, t, q); else this._hiss(this._sfxBus, t, q);
    }
    if (destroyed) this._hiss(this._sfxBus, t + 0.02, { ...this.BREAK.part, g: this.BREAK.part.g * gain });
  },

  /**
   * Son d'un coup de pioche VALIDÉ. `type` = type du bloc frappé ; opts : { blunt, destroyed }.
   * Retourne true si un son a été joué (utile aux tests), false sinon (coupé, limité, indisponible).
   */
  hit(type, opts = {}) {
    if (!this.prefs().sfx || this._hidden()) return false;
    const ctx = this._ensureCtx();
    if (!ctx) return false;
    // Contexte en attente d'un geste (1er toucher après F5, appel iOS…) : on le relance et on omet CE son,
    // plutôt que de le jouer en retard quand le navigateur libère l'audio.
    if (ctx.state !== 'running') { try { ctx.resume(); } catch (_) { /* attend un geste */ } return false; }
    const family = this.familyOf(type);
    const durMs = ((this.RECIPES[family] || this.RECIPES.pierre).dur + (opts.destroyed ? this.BREAK.dur : 0)) * 1000;
    if (!this._admit(performance.now(), durMs)) return false;
    try { this._play(family, opts); } catch (_) { return false; }
    return true;
  },
  /** Exemples à écouter (Paramètres) : les cinq familles, l'une après l'autre. Ignore le réglage on/off. */
  preview() {
    if (!this._supported()) return false;
    const p = this.prefs();
    // L'essai doit s'entendre même si les sons sont éteints : contexte temporaire au volume choisi
    if (!this._ensureCtx(true)) return false;
    const ctx = this._ctx;
    if (ctx.state !== 'running') { try { ctx.resume(); } catch (_) { /* */ } }
    const t0 = ctx.currentTime;
    this._sfxBus.gain.cancelScheduledValues(t0);
    this._sfxBus.gain.setValueAtTime(this.gainFor(p.sfxVol || this.DEFAULTS.sfxVol, this.SFX_MAX), t0);
    const step = 450;
    this.FAMILIES.forEach((fam, i) => setTimeout(() => {
      if (this._ctx === ctx) this._play(fam, { destroyed: i === this.FAMILIES.length - 1 });
    }, i * step));
    setTimeout(() => { if (this._ctx === ctx) { if (this._anyOn()) this._applyGains(); else this._apply(); } }, this.FAMILIES.length * step + 400);
    return true;
  },

  // ── Musique d'ambiance générative (boucle de 4 accords, nappes douces + gouttes rares) ───────
  CHORDS: [[45, 52, 60, 64], [41, 48, 57, 60], [48, 55, 64, 67], [43, 50, 59, 62]],   // Lam, Fa, Do, Sol (MIDI)
  DRIPS: [69, 72, 74, 76, 79, 81],                                                    // pentatonique, aigu doux
  CHORD_SEC: 8,
  _midi(n) { return 440 * Math.pow(2, (n - 69) / 12); },
  _scheduleChord(t) {
    const ctx = this._ctx;
    const chord = this.CHORDS[this._musicStep % this.CHORDS.length];
    const len = this.CHORD_SEC + 2.5;   // léger chevauchement entre accords
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.5;
    lp.connect(this._musicBus);
    chord.forEach((n, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? 'sine' : 'triangle';
      o.frequency.value = this._midi(n);
      o.detune.value = (i % 2 ? 4 : -4);
      const g = ctx.createGain();
      const peak = i === 0 ? 0.32 : 0.16;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 2.2);
      g.gain.setValueAtTime(peak, t + len - 3);
      g.gain.linearRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(lp);
      o.start(t); o.stop(t + len + 0.05);
    });
    // 1 à 2 « gouttes » cristallines pendant l'accord, à des moments irréguliers
    const drops = 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let k = 0; k < drops; k++) {
      const at = t + 1.5 + Math.random() * (this.CHORD_SEC - 2.5);
      const n = this.DRIPS[Math.floor(Math.random() * this.DRIPS.length)];
      const o = ctx.createOscillator();
      o.type = 'sine'; o.frequency.value = this._midi(n);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(0.09, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 1.6);
      o.connect(g); g.connect(this._musicBus);
      o.start(at); o.stop(at + 1.7);
    }
    this._musicStep++;
  },
  _musicTick() {
    if (!this._musicOn || !this._ctx) return;
    const now = this._ctx.currentTime;
    if (this._ctx.state === 'running') {
      if (this._musicNext < now) this._musicNext = now + 0.1;
      while (this._musicNext < now + 1.5) { this._scheduleChord(this._musicNext); this._musicNext += this.CHORD_SEC; }
    }
    this._musicTimer = setTimeout(() => this._musicTick(), 1000);
  },
  _startMusic() {
    if (this._musicOn || !this._ctx || !this.prefs().music) return;
    this._musicOn = true;
    this._musicNext = 0;
    this._musicTick();
  },
  _stopMusic() {
    this._musicOn = false;
    if (this._musicTimer) { clearTimeout(this._musicTimer); this._musicTimer = null; }
    if (this._ctx && this._musicBus) this._musicBus.gain.setTargetAtTime(0, this._ctx.currentTime, 0.15);
  },
  /** Silence pendant une écoute au micro (#293), puis reprise. Sur iPhone, la session « ambient » interdit le micro : rendue le temps de l'écoute. */
  hush(on) {
    const a = typeof navigator !== 'undefined' && navigator.audioSession;
    if (on === !!this._hushed) return; this._hushed = on;
    try { if (a) { if (on) { this._wasType = a.type; a.type = 'play-and-record'; } else a.type = this._wasType; } } catch (_) { /* non modifiable */ }
    if (this._ctx && (on || !this._hidden())) (on ? this._ctx.suspend() : this._ctx.resume()).catch(() => {});
  },
  musicPlaying() { return this._musicOn; },

  // ── Arrière-plan, verrouillage, gestes ───────────────────────────────────────────────────────
  _onVisibility() {
    if (!this._ctx) return;
    if (this._hidden()) {
      try { this._ctx.suspend(); } catch (_) { /* */ }
    } else if (this._anyOn()) {
      try { this._ctx.resume(); } catch (_) { /* attendra le prochain geste */ }
      this._applyGains();
    }
  },
  init() {
    if (this._bound || typeof document === 'undefined') return;
    this._bound = true;
    const onGesture = () => this.unlock();
    // pointerdown/pointerup/keydown/touchend : événements reconnus comme « geste » par les navigateurs (iOS : touchend)
    for (const ev of ['pointerdown', 'pointerup', 'keydown', 'touchend']) document.addEventListener(ev, onGesture, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this._onVisibility());
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => { if (this._ctx) { try { this._ctx.suspend(); } catch (_) { /* */ } } });
    }
  },

  // ── Section Paramètres ───────────────────────────────────────────────────────────────────────
  settingsSectionHtml(tr) {
    const p = this.prefs();
    if (!this._supported()) {
      return `<div class="settings-section" id="settings-audio"><div class="settings-section-label">${tr('audio.title')}</div>
        <p class="settings-hint">${tr('audio.unsupported')}</p></div>`;
    }
    const slider = (id, val, on, label) => `<div class="settings-audio-vol"${on ? '' : ' hidden'}>
        <label for="${id}">${label}</label>
        <input type="range" id="${id}" min="0" max="100" step="5" value="${val}" aria-valuetext="${val} %">
        <output for="${id}" id="${id}-out">${val} %</output></div>`;
    return `<div class="settings-section" id="settings-audio">
      <div class="settings-section-label">${tr('audio.title')}</div>
      <label class="settings-toggle"><input type="checkbox" id="opt-sfx"${p.sfx ? ' checked' : ''}>
        <span>${tr('audio.sfx_label')}</span></label>
      ${slider('opt-sfx-vol', p.sfxVol, p.sfx, tr('audio.volume'))}
      <p class="settings-hint">${tr('audio.sfx_hint')}</p>
      <button type="button" class="settings-audio-try" id="btn-audio-try">${tr('audio.try')}</button>
      <label class="settings-toggle"><input type="checkbox" id="opt-music"${p.music ? ' checked' : ''}>
        <span>${tr('audio.music_label')}</span></label>
      ${slider('opt-music-vol', p.musicVol, p.music, tr('audio.volume'))}
      <p class="settings-hint">${tr('audio.music_hint')}</p>
    </div>`;
  },
  bindSettings(container) {
    if (!container) return;
    const bindToggle = (key, volId) => {
      const box = container.querySelector(`#opt-${key}`);
      if (!box) return;
      box.addEventListener('change', e => {
        this.setPref(key, e.target.checked);
        const vol = container.querySelector(`#${volId}`)?.closest('.settings-audio-vol');
        if (vol) vol.hidden = !e.target.checked;
        if (key === 'sfx' && e.target.checked) this.hit({ category: 'pierre' });   // retour immédiat : un petit coup
      });
    };
    const bindVol = (key, id) => {
      const input = container.querySelector(`#${id}`);
      if (!input) return;
      input.addEventListener('input', e => {
        const v = Number(e.target.value);
        const out = container.querySelector(`#${id}-out`);
        if (out) out.textContent = `${v} %`;
        e.target.setAttribute('aria-valuetext', `${v} %`);
        this.setPref(key, v);
      });
      if (key === 'sfxVol') input.addEventListener('change', () => this.hit({ category: 'minerai' }));
    };
    bindToggle('sfx', 'opt-sfx-vol');
    bindToggle('music', 'opt-music-vol');
    bindVol('sfxVol', 'opt-sfx-vol');
    bindVol('musicVol', 'opt-music-vol');
    container.querySelector('#btn-audio-try')?.addEventListener('click', () => this.preview());
  },
};

// Écoute des gestes et de la mise en arrière-plan dès le chargement (aucun son tant que rien n'est activé)
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') DigAudio.init();
