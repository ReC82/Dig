/**
 * Parcours Chromium réel #209 — Paramètres → Notifications du téléphone : 320 / 390 / PC, 5 langues, refus, iPhone, clavier, Retour, admin.
 * L'abonnement du navigateur est simulé (aucun appel à un service de notification) ; le service worker est le vrai.
 *
 *   RATE_LIMIT=off PUSH_TRANSPORT=file PUSH_OUTBOX_DIR=<dossier> DB_FILE=test-209.sqlite PORT=3209 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3209 DIG_E2E_ADMIN=… DIG_E2E_OUTBOX=<dossier> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/push-209.e2e.js
 */
const { chromium } = require('playwright-core');
const crypto = require('crypto');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3209';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp', OUT = process.env.DIG_E2E_OUTBOX, RUN = Date.now() % 1000000;
const results = [], errors = [], check = (name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));
const key = () => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { p256dh: e.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') }; };

/** Abonnement et autorisation simulés, gardés d'une page à l'autre. */
const fake = ({ keys, id, perm }) => {
  window.__asked = 0;
  const get = () => JSON.parse(localStorage.getItem('__sub') || 'null');
  const wrap = s => s && { endpoint: s.endpoint, options: {}, toJSON: () => s, unsubscribe: async () => { localStorage.removeItem('__sub'); return true; } };
  Object.defineProperty(Notification, 'permission', { get: () => localStorage.getItem('__perm') || 'default' });
  Notification.requestPermission = async () => { window.__asked++; localStorage.setItem('__perm', perm); return perm; };
  PushManager.prototype.getSubscription = async () => wrap(get());
  PushManager.prototype.subscribe = async () => { localStorage.setItem('__sub', JSON.stringify({ endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, keys })); return wrap(get()); };
};

(async () => {
  const browser = await chromium.launch({ executablePath: EXE });
  const open = async (tag, w, h, { touch = true, lang = 'fr', perm = 'granted', ua } = {}) => {
    const USER = `pn209${tag}${RUN}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, ...(ua ? { userAgent: ua } : {}) });
    if (perm !== 'ios') await ctx.addInitScript(fake, { keys: key(), id: `${tag}${RUN}`, perm });
    else await ctx.addInitScript(() => { delete window.PushManager; });
    await ctx.addInitScript(l => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(`${tag} ${e.message}`));
    await page.goto(BASE + '/');
    const st = await page.evaluate(u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }).then(r => r.status), USER);
    if (st >= 300) throw new Error(`inscription ${tag} : ${st}`);
    const load = async (q = '') => { await page.goto(`${BASE}/${q}`); await page.waitForSelector('#block-name:not(:empty)'); await page.addStyleTag({ content: '#pvp-intro, #discovery-modal, #news-modal, #soon-modal, #whatsnew-modal, #creature-reveal, #egg-modal { display: none !important; }' }); await page.waitForFunction(() => /connect|log|cuenta|account/i.test(document.body.innerText) || true); await pause(700); };
    const settings = async () => { await page.evaluate(() => switchView('settings')); await page.waitForSelector('#push-open'); await pause(200); };
    const dlg = async () => { await page.click('#push-open'); await page.waitForFunction(() => { const b = document.querySelector('#push-inner .push-body'); return b && !/^(Chargement|Loading|Laden|Cargando|Caricamento)…/.test(b.innerText); }); await pause(150); };
    const geo = () => page.evaluate(() => { const b = document.querySelector('.push-body'), i = document.querySelector('#push-inner').getBoundingClientRect(); return { txt: b.innerText, over: b.scrollWidth > b.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1, in: i.left >= 0 && i.right <= innerWidth + 1 && i.bottom <= innerHeight + 1, scroll: b.scrollHeight - b.clientHeight,
      small: [...b.querySelectorAll('button, .push-opt, select')].filter(x => x.getBoundingClientRect().height < 43.5).map(x => x.innerText), raw: /push\.[a-z_]+/.test(b.innerText), asked: window.__asked }; });
    return { ctx, page, USER, load, settings, dlg, geo, shot: n => page.screenshot({ path: `${SHOTS}/p209-${n}.png` }) };
  };
  const flow = async (tag, w, h, o = {}) => {
    const s = await open(tag, w, h, o), n = `${w} ${o.lang || 'fr'}`; await s.load(); await s.settings(); await s.shot(`param-${tag}`);
    await s.dlg(); let g = await s.geo();
    check(`${n} : éteint, un seul bouton, aucune demande sans geste`, g.asked === 0 && await s.page.locator('.push-main').count() === 1 && await s.page.locator('.push-opt').count() === 0 && !g.over && g.in && !g.raw, JSON.stringify(g)); await s.shot(`off-${tag}`);
    await s.page.click('[data-push="on"]'); await s.page.waitForSelector('.push-cats'); await pause(200); g = await s.geo();
    check(`${n} : activé, une seule demande, aucune catégorie cochée`, g.asked === 1 && await s.page.locator('[data-cat]:checked').count() === 0 && await s.page.locator('[data-cat]').count() === 5);
    check(`${n} : sans débordement, cibles ≥ 44 px`, !g.over && g.in && !g.small.length && !g.raw, JSON.stringify(g.small)); await s.shot(`on-${tag}`);
    await s.page.check('[data-cat="works"]'); await s.page.waitForSelector('[data-cat="craft"]'); await s.page.check('[data-cat="egg"]'); await s.page.check('[data-cat="weekly"]'); await pause(400);
    await s.page.evaluate(() => { document.querySelector('.push-body').scrollTop = 1e4; }); await s.shot(`bas-${tag}`);
    return s;
  };
  const jobs = [
    async () => {
      const s = await flow('a', 390, 844);
      await s.page.click('[data-push="test"]'); await s.page.waitForFunction(() => /Essai envoyé/.test(document.querySelector('.push-msg').innerText));
      const m = fs.readdirSync(OUT).map(f => JSON.parse(fs.readFileSync(`${OUT}/${f}`))).filter(x => x.endpoint.endsWith(`a${RUN}`)); check('essai reçu par cet appareil seulement', m.length === 1 && m[0].payload.t === 'Notifications activées');
      await s.page.goBack(); await pause(300); check('Retour du téléphone : fenêtre fermée, toujours dans Paramètres', await s.page.locator('#push-modal').isHidden() && await s.page.locator('#push-open').isVisible());
      check('ligne à jour', /Activées/.test(await s.page.innerText('#push-open'))); await s.shot('param-on-a');
      await s.load(); await s.settings(); await s.dlg(); check('après rechargement : choix conservés', await s.page.isChecked('[data-cat="works"]') && await s.page.isChecked('[data-cat="weekly"]') && !await s.page.isChecked('[data-cat="incubation"]'));
      await s.page.keyboard.press('Escape'); check('Échap ferme et rend le focus', await s.page.evaluate(() => document.activeElement?.id) === 'push-open');
      await pause(400); await s.load('?go=news'); await s.page.waitForSelector('#news-panel:not([hidden])').catch(() => {}); check('lien d\'une notification : adresse nettoyée, cloche ouverte', !/go=/.test(s.page.url()) && await s.page.evaluate(() => !document.getElementById('news-panel').hidden));
      await s.load(); await s.page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'dig-go', url: '/?go=settings' } }))); await s.page.waitForSelector('#push-open').catch(() => {}); check('jeu déjà ouvert : bon écran sans rechargement', await s.page.locator('#push-open').isVisible());
      await s.dlg(); await s.page.click('[data-push="remove"]'); await s.page.waitForSelector('[data-push="on"]'); check('appareil retiré : retour au départ', await s.page.evaluate(() => !localStorage.getItem('__sub')) && await s.page.locator('[data-cat]').count() === 0);
      await s.page.click('[data-push="on"]'); await s.page.waitForSelector('.push-cats'); check('réactivé : anciens choix retrouvés', await s.page.isChecked('[data-cat="works"]'));
      await s.page.click('[data-push="close"]'); await s.page.evaluate(() => _doLogout()); await pause(2500); check('déconnexion : abonnement local supprimé', await s.page.evaluate(() => !localStorage.getItem('__sub')));
      await s.settings(); await s.dlg(); check('invité : invitation à se connecter, sans bouton', /Connecte-toi/.test((await s.geo()).txt) && await s.page.locator('.push-main').count() === 0); await s.ctx.close();
    },
    async () => { const s = await flow('b', 320, 568); await s.ctx.close(); const p = await flow('c', 1280, 800, { touch: false }); await p.ctx.close(); },
    async () => { for (const [i, lang] of ['en', 'nl', 'es', 'it'].entries()) { const s = await flow(`l${i}`, 320, 640, { lang }); await s.ctx.close(); } },
    async () => {
      let s = await open('d', 390, 844, { perm: 'denied' }); await s.load(); await s.settings(); await s.dlg(); await s.page.click('[data-push="on"]'); await pause(400); let g = await s.geo();
      check('refus : aide affichée, plus aucun bouton de demande', /bloque les notifications/.test(g.txt) && await s.page.locator('[data-push="on"]').count() === 0 && g.asked === 1); await s.shot('refus');
      await s.load(); await s.settings(); check('refus : ligne claire, pas de nouvelle demande', /Bloquées/.test(await s.page.innerText('#push-open')) && await s.page.evaluate(() => window.__asked) === 0); await s.ctx.close();
      s = await open('e', 390, 844, { perm: 'ios', ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
      await s.load(); await s.settings(); await s.dlg(); g = await s.geo(); check('iPhone hors écran d\'accueil : installer d\'abord', /écran d'accueil/.test(g.txt)); await s.shot('iphone'); await s.page.click('[data-push="install"]'); await pause(400); check('iPhone : guide d\'installation ouvert', await s.page.locator('#push-modal').isHidden()); await s.ctx.close();
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), a = await ctx.newPage(); a.on('pageerror', e => errors.push(`admin ${e.message}`));
      await a.goto(`${BASE}/admin/`); await a.fill('#secret-input', process.env.DIG_E2E_ADMIN); await a.press('#secret-input', 'Enter'); await pause(1500); await a.evaluate(() => { location.hash = '#news'; }); await a.waitForSelector('#push-card', { state: 'visible', timeout: 15000 });
      await a.click('#push-card > summary'); await a.waitForSelector('#push-rows tr'); check('admin : 6 catégories, état affiché', await a.locator('#push-rows tr').count() === 6 && /Envoi opérationnel/.test(await a.innerText('#push-state')), await a.innerText('#push-state'));
      await a.uncheck('[data-push-cat="craft"]'); await a.click('#btn-push-save'); await pause(600); check('admin : enregistré', /enregistrés/.test(await a.innerText('#push-msg')) && !await a.isChecked('[data-push-cat="craft"]')); await a.locator('#push-card').screenshot({ path: `${SHOTS}/p209-admin.png` });
      await a.check('[data-push-cat="craft"]'); await a.click('#btn-push-save'); await pause(400); await ctx.close();
    },
  ];
  for (const r of await Promise.allSettled(jobs.map(j => j()))) if (r.status === 'rejected') check('parcours interrompu', false, r.reason.message.slice(0, 400));
  await browser.close();
  console.log(results.join('\n')); if (errors.length) console.log(`ERREURS JS\n${errors.join('\n')}`);
  process.exit(results.some(r => r.startsWith('FAIL')) || errors.length ? 1 : 0);
})();
