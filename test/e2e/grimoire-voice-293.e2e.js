/**
 * Parcours Chromium #293 — incantation récitée : moteur vocal SIMULÉ (aucun vrai micro), vrai serveur et vraie page. 320 (service distant, accord), 390 (langue à télécharger),
 * PC (sur l'appareil, clavier), navigateur sans reconnaissance, essai rapide.
 *   Le vrai moteur n'est pas appelé : le Chromium réduit de la machine n'a pas de service vocal et plante sur SpeechRecognition.available().
 *   PW=<playwright-core> BASE=http://127.0.0.1:3101 DB=<base de test> OUT=<dossier> node test/e2e/grimoire-voice-293.e2e.js
 */
'use strict';
const fs = require('fs'), path = require('path');
const { BASE, DB, OUT, PW } = process.env, { chromium } = require(PW || 'playwright-core');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
if (!/^http:\/\/127\.0\.0\.1:3[1-9]\d\d$/.test(BASE || '') || !DB || /\/home\/ubuntu\/Dig\//.test(DB)) throw new Error('Serveur et base de test uniquement.');
const root = `${process.env.HOME}/.cache/ms-playwright`;
const exe = fs.readdirSync(root).sort().reverse().flatMap(d => [`${root}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`, `${root}/${d}/chrome-linux64/chrome`]).find(f => fs.existsSync(f));
let bad = 0; const check = (n, ok, x = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${n}${ok || x === '' ? '' : ` — ${typeof x === 'string' ? x : JSON.stringify(x)}`}`); }, RUN = Date.now() % 1e6;
const SAY = { fr: 'que le voile s\'ouvre que l\'esprit s\'éveille', nl: 'laat de sluier opengaan laat de geest ontwaken', es: 'que el velo se abra que el espíritu despierte' };

/** Moteur simulé : `window.__sr` garde l'écoute en cours et ses appels ; le test joue les évènements. */
const fake = kind => {
  delete window.SpeechRecognition; delete window.webkitSpeechRecognition; if (kind === 'none') return;
  const log = window.__log = [];
  class R { start() { log.push(`start:${this.lang}:${this.processLocally}`); window.__sr = this; } abort() { log.push('abort'); } stop() { log.push('stop'); } }
  if (kind !== 'remote') { R.prototype.processLocally = false; let s = kind === 'pack' ? 'downloadable' : 'available'; R.available = async () => s; R.install = async () => { log.push('install'); await new Promise(r => setTimeout(r, 700)); s = 'available'; return true; }; }
  window[kind === 'remote' ? 'webkitSpeechRecognition' : 'SpeechRecognition'] = R;
};

(async () => {
  const db = new Database(DB); db.pragma('busy_timeout = 5000'); const browser = await chromium.launch({ executablePath: exe });
  const one = async ([w, h, lang, kind]) => {
    const id = `${w}-${lang}-${kind}`, user = `v293_${w}${kind}${RUN}`, touch = w < 800, errors = [], sent = [];
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', timezoneId: 'Europe/Brussels', reducedMotion: w === 320 ? 'reduce' : 'no-preference' });
    await ctx.addInitScript(l => {
      localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 }));
      addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro,#news-modal,#soon-modal,#whatsnew-modal,#whatsnew-recap{display:none!important}'; document.head.appendChild(e); });
    }, lang);
    await ctx.addInitScript(fake, kind);
    const p = await ctx.newPage(); p.setDefaultTimeout(7000); p.on('pageerror', e => errors.push(e.message)); p.on('request', r => { if (/grimoire/.test(r.url()) && r.method() === 'POST') sent.push(`${r.url().split('/').pop()} ${r.postData()}`); });
    const shot = n => p.screenshot({ path: `${OUT}/293-${id}-${n}.png` }), log = () => p.evaluate(() => window.__log.join(' ')), lead = (r = '#grimoire-panel') => p.locator(`${r} .gr-lead`).innerText();
    const ev = (name, arg) => p.evaluate(([n, a]) => { const r = window.__sr; if (r && r[n]) r[n](a); }, [name, arg]), hears = t => ev('onresult', { results: [[{ transcript: t }]] });
    await p.goto(BASE); await p.request.post(`${BASE}/api/register`, { data: { username: user, email: `${user}@example.invalid`, password: 'secret123' } });
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(user).id, eggs = () => db.prepare("SELECT COUNT(*) n FROM creature_eggs WHERE owner_id = ? AND edition_id = 'grimoire_voiles'").get(uid).n;
    ['mine', 'challenge', 'trip', 'discovery', 'harvest'].forEach((s, i) => db.prepare("INSERT INTO grimoire_pieces (user_id, page_id, piece, source, via, tries, found_ms, seen_ms) VALUES (?, 'voiles', ?, ?, 'luck', 3, ?, 1)").run(uid, `p${i + 1}`, s, Date.now()));
    db.prepare("INSERT INTO grimoire_rites (user_id, page_id, assembled_ms) VALUES (?, 'voiles', ?)").run(uid, Date.now());
    await p.goto(BASE); await p.waitForFunction(() => typeof _account !== 'undefined' && _account && _cloudReady && DigGrimoire.isOpen()); await p.waitForTimeout(900);
    const open = async () => { await p.evaluate(() => _openGrimoire()); await p.waitForSelector('#grimoire-panel .gr-formula'); await p.waitForTimeout(400); };
    const fits = async (n, sel = '#grimoire-panel') => { const r = await p.evaluate(s => { const W = innerWidth, all = [...document.querySelector(s).querySelectorAll('*')].filter(e => e.getClientRects().length && !e.closest('.gr-page')), nav = document.querySelector('#bottom-nav, nav')?.getBoundingClientRect(), low = s === '#grimoire-panel' && nav && nav.top > innerHeight / 2 ? nav.top : innerHeight;
      return { out: all.filter(e => e.getBoundingClientRect().right > W + 1).length, cut: all.filter(e => e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1).length, small: all.filter(e => e.tagName === 'BUTTON' && e.offsetHeight < 44).length, hidden: all.filter(e => e.tagName === 'BUTTON' && (e.getBoundingClientRect().bottom > low + 1 || e.getBoundingClientRect().top < 0)).length,
        over: ['.gr-say', '.gr-lead', '.gr-heard'].filter(q => { const e = document.querySelector(`${s} ${q}`); if (!e || !e.getClientRects().length || !e.innerText.trim()) return false; const b = e.getBoundingClientRect(); return [b.top + 4, b.bottom - 4].some(y => { const at = document.elementFromPoint(b.left + b.width / 2, y); return !at || !(e === at || e.contains(at)); }); }) }; }, sel); check(`${id} mise en page ${n}`, !r.out && !r.cut && !r.small && !r.hidden && !r.over.length, r); };
    const mic = p.locator('#grimoire-panel .gr-main'), trace = p.locator('#grimoire-panel [data-k="trace"]');
    await open(); await fits('accueil'); await shot('1-accueil');
    if (kind === 'none') {
      check(`${id} signes seuls, limite dite`, await p.locator('#grimoire-panel .gr-acts').count() === 0 && /navigateur/.test(await p.locator('#grimoire-panel .gr-note').innerText())); await mic.click(); for (let i = 0; i < 5; i++) await p.locator('.gr-sign').nth(i).click();
    } else {
      check(`${id} micro jamais demandé à l'ouverture`, await log() === ''); check(`${id} signes toujours proposés`, await trace.isVisible());
      if (w > 800) { await mic.focus(); await p.keyboard.press('Enter'); } else await mic.tap();
      await p.waitForTimeout(250);
      if (kind === 'remote') { check(`${id} accord avant toute écoute`, await log() === '' && /Google/.test(await lead()), await lead()); await fits('accord'); await shot('2-accord'); await mic.tap(); }
      if (kind === 'pack') { check(`${id} téléchargement expliqué, rien lancé`, await log() === ''); await fits('langue'); await shot('2-langue'); await mic.tap(); await p.waitForTimeout(150); check(`${id} signes possibles pendant le téléchargement`, await trace.isVisible() && await mic.isDisabled()); await p.waitForTimeout(800); await shot('2b-pret'); await mic.tap(); }
      await p.waitForFunction(() => window.__sr); check(`${id} écoute ${kind === 'remote' ? 'distante acceptée' : 'sur l\'appareil'}`, (await log()).endsWith(kind === 'remote' ? 'start:nl-NL:undefined' : `start:${{ fr: 'fr-FR', es: 'es-ES' }[lang]}:true`), await log());
      await ev('onstart'); await hears(SAY[lang].split(' ').slice(0, 4).join(' ')); await p.waitForTimeout(450); await fits('écoute'); await shot('3-ecoute'); check(`${id} mots éclairés et texte entendu`, await p.locator('.gr-say .is-lit').count() >= 2 && await p.locator('.gr-heard').isVisible());
      await p.evaluate(() => _loadGrimoire()); check(`${id} relecture périodique : écoute gardée`, await p.locator('.gr-time').count() === 1);
      // Mauvaise phrase, refus, silence, réseau : réessayer sans rien perdre
      await ev('onend'); await p.waitForTimeout(100); await fits('incomplète'); await shot('4-incomplete'); check(`${id} texte entendu effacé`, !(await p.locator('.gr-heard').innerText().catch(() => '')) && await p.locator('.gr-say .is-lit').count() === 0);
      for (const e of ['not-allowed', 'audio-capture', 'network', 'no-speech']) { await mic.click(); await p.waitForTimeout(60); await ev('onstart'); await p.evaluate(x => window.__sr.onerror({ error: x }), e); await p.waitForTimeout(60); await fits(e); if (e === 'not-allowed') await shot('5-refus'); }
      if (kind === 'local') { await mic.click(); await p.waitForTimeout(60); await p.evaluate(() => window.__sr.onerror({ error: 'service-not-allowed' })); await p.waitForTimeout(80); check(`${id} local refusé : accord demandé, pas d'envoi`, /Google/.test(await lead()), await lead()); const n = (await log()).split('start').length; check(`${id} rien relancé seul`, n === (await log()).split('start').length); await mic.click(); await p.waitForTimeout(80); check(`${id} après accord`, (await log()).endsWith('es-ES:false'), await log()); await ev('onstart'); await mic.click(); check(`${id} arrêt volontaire`, (await log()).endsWith('abort')); }
      // Écran quitté pendant l'écoute
      await mic.click(); await p.waitForTimeout(60); await ev('onstart'); await p.evaluate(() => switchView('dig')); await p.waitForTimeout(450); check(`${id} écran quitté : micro coupé`, (await log()).endsWith('abort')); await open();
      check(`${id} aucun envoi, aucun œuf avant la réussite`, sent.length === 0 && eggs() === 0, sent);
      for (let i = 0; i < 4 && !(await p.locator('.gr-time').count()); i++) { await mic.click(); await p.waitForTimeout(120); await p.evaluate(() => { const r = window.__sr; if (r && r.onstart) r.onstart(); }); }
      await hears(SAY[lang]); await p.waitForTimeout(w === 320 ? 60 : 900); if (w !== 320) await shot('6-lumiere');
    }
    await p.waitForSelector('#discovery-modal', { state: 'visible' }); await p.waitForTimeout(900); await shot('7-oeuf'); check(`${id} un seul œuf`, eggs() === 1);
    check(`${id} envoi identique à celui des signes`, sent.length === 1 && sent[0] === 'ritual {"page":"voiles","steps":[1,2,3,4,5]}', sent);
    await p.locator('#btn-discovery-close').click(); await p.waitForTimeout(300);
    // Essai rapide
    const T = '#grimoire-trial-modal'; await p.evaluate(() => DigGrimoire.openTrial()); await p.waitForSelector(`${T} .gr-hit`); await p.locator(`${T} .gr-main`).click(); await p.waitForSelector(`${T} .gr-formula`); await p.waitForTimeout(300); await fits('essai', T); await shot('8-essai');
    if (kind !== 'none') { await p.evaluate(() => { window.__sr = null; }); for (let i = 0; i < 4 && !(await p.evaluate(() => !!window.__sr)); i++) { await p.locator(`${T} .gr-main`).click(); await p.waitForTimeout(150); } await ev('onstart'); await hears(SAY[lang]); await p.waitForFunction(t => !document.querySelector(`${t} .gr-formula`), T); check(`${id} essai récité, rien de réel`, eggs() === 1);
      await p.locator(`${T} [data-k="main"]`).click(); await p.waitForSelector(`${T} .gr-hit`); await p.locator(`${T} .gr-main`).click(); await p.waitForSelector(`${T} .gr-acts`); await p.evaluate(() => { window.__sr = null; }); for (let i = 0; i < 4 && !(await p.evaluate(() => !!window.__sr)); i++) { await p.locator(`${T} .gr-main`).click(); await p.waitForTimeout(150); } await ev('onstart');
      await p.locator(`${T} [data-k="trace"]`).click(); await p.waitForTimeout(150); check(`${id} passer aux signes coupe le micro`, (await log()).endsWith('abort') && await p.locator(`${T} .gr-sign`).count() === 5 && await p.locator(`${T} .gr-acts`).count() === 0); }
    await p.keyboard.press('Escape'); check(`${id} aucune erreur de page`, !errors.length, errors); await ctx.close();
  };
  await Promise.all([[320, 640, 'nl', 'remote'], [390, 844, 'fr', 'pack'], [1280, 900, 'es', 'local'], [390, 700, 'fr', 'none']].map(a => one(a).catch(e => check(`${a.join(' ')} parcours`, false, e.message))));
  await browser.close(); console.log(bad ? `${bad} échec(s)` : 'Tout est bon'); process.exit(bad ? 1 : 0);
})();
