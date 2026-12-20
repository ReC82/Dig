/**
 * #139 — correction du propriétaire du 20/12/2026 : plus aucun bouton « 🧪 Aperçu » ni fiche d'avant-première dans
 * l'expérience joueur, compte propriétaire compris — serveur de TEST seulement.
 *
 * Deux comptes par format (320×640, 390×844, 1280×900) : un compte « propriétaire » LISTÉ en privé sur le drapeau
 * creatures (pire cas : l'ancien ciblage résiduel), et un compte standard. Pour chacun : écran de minage chargé, aucun
 * #btn-previews ni #previews-modal, GET /api/previews vide, détail 404 ; puis déconnexion / reconnexion (même contrôle).
 *
 *   NODE_ENV=test DB_FILE=test-139.sqlite ADMIN_SECRET=<jeton> PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=<jeton> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/previews-removed-139.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const ADMIN = process.env.DIG_E2E_ADMIN;
if (!ADMIN) throw new Error('DIG_E2E_ADMIN requis (jeton admin du serveur de test).');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '.';
const pause = ms => new Promise(r => setTimeout(r, ms));
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` },
  body: body === undefined ? undefined : JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));

let fails = 0;
const check = (tag, label, ok) => { console.log(`${ok ? 'OK  ' : 'FAIL'} [${tag}] ${label}`); if (!ok) fails++; };

async function probe(page, tag) {
  await page.waitForSelector('#block-name:not(:empty)');
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  await pause(1200);
  const r = await page.evaluate(async () => ({
    btn: !!document.getElementById('btn-previews'), modal: !!document.getElementById('previews-modal'),
    flask: [...document.querySelectorAll('#block-container button')].some(b => b.textContent.includes('🧪')),
    script: !!document.querySelector('script[src*="previews.js"]'),
    list: await (await fetch('/api/previews')).json(),
    detail: (await fetch('/api/previews/creatures')).status,
  }));
  check(tag, 'aucun bouton 🧪 sur l\'écran de minage', !r.btn && !r.flask);
  check(tag, 'aucune fiche d\'avant-première dans la page', !r.modal && !r.script);
  check(tag, 'GET /api/previews vide', JSON.stringify(r.list) === '{"previews":[]}');
  check(tag, 'détail /api/previews/creatures fermé (404)', r.detail === 404);
}

(async () => {
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, fmt] of [[320, 640, 'mob320'], [390, 844, 'mob390'], [1280, 900, 'pc']]) {
    const mobile = fmt !== 'pc';
    for (const kind of ['proprio', 'standard']) {
      const tag = `${fmt}/${kind}`;
      const user = `pv139${kind.slice(0, 3)}${fmt}${Date.now() % 100000}`;
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
      await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(BASE + '/');
      const reg = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, user);
      check(tag, 'inscription', reg === 200);
      if (kind === 'proprio') {
        const s = await admin('PUT', '/api/admin/previews/creatures', { mode: 'private', privateAccounts: [user], note: 'e2e #139 : pire cas, compte listé' });
        check(tag, 'compte listé en privé sur creatures (ancien ciblage)', s.status === 200);
      }
      await page.goto(BASE + '/');
      await probe(page, tag);
      await page.screenshot({ path: `${SHOTS}/pv139-${fmt}-${kind}.png` });
      // Reconnexion : déconnexion, nouvelle connexion, rechargement
      await page.evaluate(async () => { await fetch('/api/logout', { method: 'POST' }); });
      const login = await page.evaluate(async u => (await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u, password: 'secret123' }) })).status, user);
      check(tag, 'reconnexion', login === 200);
      await page.goto(BASE + '/');
      await probe(page, `${tag}/reco`);
      check(tag, 'aucune erreur JavaScript', !errors.length);
      if (errors.length) console.log(errors.slice(0, 3).join(' | '));
      await ctx.close();
    }
  }
  await admin('PUT', '/api/admin/previews/creatures', { mode: 'off', privateAccounts: [], pilotAccounts: [] });
  await browser.close();
  console.log(fails ? `ÉCHEC : ${fails} contrôle(s)` : 'Tous les contrôles sont verts.');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
