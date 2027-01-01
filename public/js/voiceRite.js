/**
 * voiceRite.js — réciter une formule à voix haute (#293) avec la reconnaissance vocale du navigateur. Rien ne part vers DIG! : ni son, ni texte, ni choix du joueur.
 *   - `probe` : 'local' (sur l'appareil), 'pack' (sur l'appareil après un téléchargement de langue), 'remote' (service du navigateur : accord demandé par l'écran), 'none'.
 *   - `listen` : une écoute de 12 s au plus, arrêtée au succès, à l'annulation, à l'erreur, onglet caché ou écran quitté. Le texte entendu reste en mémoire le temps de l'écoute.
 *   - `judge` : compare la formule au texte entendu, lettre à lettre, sans accents, ponctuation ni coupure de mots. Chaque moitié doit être reconnue, dans l'ordre.
 * La voix n'est pas une preuve : le serveur juge la page et l'œuf comme pour les signes tracés.
 */
const DigVoice = (() => {
  'use strict';
  const LISTEN_MS = 12_000, ASK_MS = 45_000, PACK_MS = 180_000, TOLERANCE = 0.25;
  const TAGS = { fr: 'fr-FR', en: 'en-US', nl: 'nl-NL', es: 'es-ES', it: 'it-IT' };
  const root = () => (typeof window !== 'undefined' ? window : globalThis);
  const engine = () => root().SpeechRecognition || root().webkitSpeechRecognition || null;
  const supported = () => typeof engine() === 'function' && root().isSecureContext !== false;

  // ── Comparaison ──
  const letters = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, '');
  /** Meilleure place du début de `want` (chaque longueur) n'importe où dans `heard` : erreurs, et fin de la meilleure place de `want` entier. */
  function align(want, heard) {
    let col = Array.from({ length: want.length + 1 }, (_, i) => i); const best = [...col]; let end = 0;
    for (let j = 1; j <= heard.length; j++) {
      const next = [0];
      for (let i = 1; i <= want.length; i++) next[i] = Math.min(col[i] + 1, next[i - 1] + 1, col[i - 1] + (want[i - 1] === heard[j - 1] ? 0 : 1));
      for (let i = 1; i <= want.length; i++) if (next[i] < best[i]) { best[i] = next[i]; if (i === want.length) end = j; }
      col = next;
    }
    return { best, end };
  }
  /** Mots de la formule reconnus depuis le début (`lit`) ; `ok` : toutes ses moitiés (séparées par une virgule) sont là. */
  function judge(formula, text) {
    let heard = letters(text), lit = 0;
    for (const part of String(formula).split(',')) {
      const words = part.trim().split(/\s+/).filter(Boolean), want = letters(part), { best, end } = align(want, heard), good = n => best[n] <= Math.floor(n * TOLERANCE);
      if (!good(want.length)) {
        let n = 0, k = 0; words.forEach((w, i) => { n += letters(w).length; if (n >= 4 && good(n)) k = i + 1; });
        return { ok: false, lit: lit + k };
      }
      lit += words.length; heard = heard.slice(end);
    }
    return { ok: true, lit };
  }

  // ── Ce que l'appareil sait faire ──
  const limit = (p, ms, late) => { let t; return Promise.race([p, new Promise(r => { t = setTimeout(() => r(late), ms); })]).finally(() => clearTimeout(t)); };
  const canLocal = R => typeof R.available === 'function' && typeof R.install === 'function' && 'processLocally' in R.prototype;
  const opts = lang => ({ langs: [TAGS[lang]], processLocally: true });
  async function probe(lang) {
    if (!supported() || !TAGS[lang]) return 'none';
    const R = engine(); if (!canLocal(R)) return 'remote';
    let s = null; try { s = await limit(R.available(opts(lang)), 3000, null); } catch (_) { s = null; }
    return s === 'available' ? 'local' : s === 'downloadable' || s === 'downloading' ? 'pack' : 'remote';
  }
  /** Télécharge la langue ; à appeler dans le geste du joueur. false : refus, échec ou trop long. */
  async function install(lang) { try { return await limit(engine().install(opts(lang)), PACK_MS, false) === true; } catch (_) { return false; } }
  /** Qui traite la voix quand elle quitte l'appareil ; null = inconnu. */
  function service(nav = root().navigator || {}) {
    const ua = String(nav.userAgent || '');
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg/.test(ua))) return 'Apple';
    if (/Edg(A|iOS)?\//.test(ua)) return 'Microsoft';
    return /Chrome\//.test(ua) && !/SamsungBrowser|OPR\/|Vivaldi|YaBrowser/.test(ua) && !nav.brave ? 'Google' : null;
  }

  // ── Écoute ──
  const WHY = { 'not-allowed': 'denied', 'audio-capture': 'nomic', network: 'net', 'no-speech': 'silent', 'service-not-allowed': 'unable', 'language-not-supported': 'unable', aborted: 'left' };
  let current = null;
  /**
   * Une écoute à la fois, dans le geste du joueur. `local` : exigé sur l'appareil. `alive` : l'écran est-il encore là ? Rend une fonction d'arrêt (sans `onEnd`).
   * `onEnd(r)`, une fois : ok · wrong · silent · denied · nomic · net · unable · left.
   */
  function listen({ lang, formula, local, alive, onStart, onText, onEnd }) {
    if (current) current();
    const R = engine(), doc = root().document; let rec = null, over = false, text = '', late = null;
    const finish = why => {
      if (over) return; over = true; current = null; text = '';
      clearTimeout(late); clearInterval(watch); doc.removeEventListener('visibilitychange', hidden); root().removeEventListener('pagehide', away);
      if (rec) { for (const k of ['onstart', 'onresult', 'onerror', 'onend', 'onnomatch']) rec[k] = null; try { rec.abort(); } catch (_) { /* déjà arrêtée */ } rec = null; }
      if (why) onEnd(why);
    };
    const away = () => finish('left'), hidden = () => { if (doc.hidden) away(); }, missed = () => finish(text.trim() ? 'wrong' : 'silent');
    const watch = setInterval(() => { if (!alive()) away(); }, 200);
    doc.addEventListener('visibilitychange', hidden); root().addEventListener('pagehide', away);
    late = setTimeout(() => finish('unable'), ASK_MS);   // ni réponse à la demande de micro, ni départ
    current = () => finish(null);
    try {
      rec = new R(); rec.lang = TAGS[lang]; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 3;
      if ('processLocally' in rec) rec.processLocally = local === true; else if (local) throw new Error('local impossible');
      rec.onstart = () => { clearTimeout(late); late = setTimeout(missed, LISTEN_MS); onStart(); };
      rec.onresult = e => {
        const all = [...e.results], first = all.map(r => r[0].transcript).join(' '); text = first;
        const tries = [first, ...all.flatMap(r => [...r].slice(1).map(a => a.transcript))].map(t => judge(formula, t)), top = tries.reduce((a, b) => (b.ok || b.lit > a.lit ? b : a));
        onText(first, top.lit); if (top.ok) finish('ok');
      };
      rec.onerror = e => finish(e.error === 'no-speech' && text.trim() ? 'wrong' : WHY[e.error] || 'unable');
      rec.onend = missed; rec.start();
    } catch (_) { finish('unable'); }
    return () => finish(null);
  }
  return { supported, probe, install, service, judge, listen, LISTEN_MS, _test: { letters, align, TAGS, ASK_MS } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigVoice;
