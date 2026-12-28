/**
 * #82 (28/12) — Inviter un partenaire : pseudos proposés pendant la saisie et résultat visible DANS la fenêtre (Chromium réel).
 * Reproduit d'abord l'ancien défaut (script et style de 4ba8f28), puis 320 / 390 / PC en FR/EN/NL/ES.
 *
 * JAMAIS contre la production : DB_FILE=test-82.sqlite PORT=3182 RATE_LIMIT=off ADMIN_SECRET=<secret> node server/index.js puis
 *   BASE=http://127.0.0.1:3182 DB=<chemin test-82.sqlite> ADMIN=<secret> OUT=<dossier> PW=<playwright-core> node test/e2e/companies-invite-82.e2e.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { BASE, DB, ADMIN, OUT, PW } = process.env;
const { chromium } = require(PW || 'playwright-core');
if (!/^http:\/\/127\.0\.0\.1:3[1-9]\d\d$/.test(BASE || '') || !DB || /\/home\/ubuntu\/Dig\//.test(DB)) throw new Error('Serveur et base de test uniquement.');
const root = `${process.env.HOME}/.cache/ms-playwright`, shell = fs.readdirSync(root).filter(d => d.startsWith('chromium_headless_shell-')).sort().pop();
const exe = `${root}/${shell}/${fs.readdirSync(`${root}/${shell}`).find(d => d.startsWith('chrome'))}/chrome-headless-shell`;
const sql = q => execFileSync('sqlite3', ['-cmd', '.timeout 5000', DB, q], { encoding: 'utf8' }).trim();
const old = f => execFileSync('git', ['show', `4ba8f28:public/${f}`], { cwd: path.join(__dirname, '../..'), encoding: 'utf8' });
let bad = 0;
const check = (ok, name, extra = '') => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`); };
const ERR = '.co-msg.err', FIELD = '[data-fk="invitee"]', SEND = '[data-fk="invite-send"]';

(async () => {
  await fetch(`${BASE}/api/admin/companies/settings`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ADMIN}` }, body: JSON.stringify({ mode: 'on', note: 'essai local 82' }) });
  const browser = await chromium.launch({ executablePath: exe });
  const run = Date.now() % 1e5;
  for (const n of ['adrien', 'adriana', 'adrixduo', 'mireille_longue_x']) sql(`INSERT OR IGNORE INTO users (username, password_hash) VALUES ('${n}', 'x')`);
  const start = async (w, h, lang, who, routes) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); }, lang);
    const page = await ctx.newPage(); page.errs = [];
    page.on('pageerror', e => page.errs.push(e.message));
    if (routes) await routes(page);
    await page.request.post(`${BASE}/api/register`, { data: { username: who, email: `${who}@example.invalid`, password: 'secret123' } });
    const r = await page.request.post(`${BASE}/api/companies`, { data: { name: `Duo ${who}`.slice(0, 24), acceptRules: true } });
    if (!r.ok()) throw new Error(await r.text());
    await page.goto(BASE);
    await page.waitForFunction(() => typeof DigCompanies !== 'undefined' && DigCompanies.enabled);
    await page.waitForTimeout(700);
    await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); DigCompanies.openModal(); });
    await page.waitForSelector('#companies-modal .co-inline input');
    return { ctx, page };
  };
  /** Vraiment visible : l'élément est celui que l'on toucherait à cet endroit. */
  const onTop = (page, sel) => page.evaluate(s => { const n = document.querySelector(s); if (!n) return null; const r = n.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!t && (n === t || n.contains(t)); }, sel);

  // 1. Ancien défaut
  {
    const { ctx, page } = await start(390, 844, 'fr', `o${run}`, async p => {
      await p.route(/\/js\/companies\.js/, r => r.fulfill({ contentType: 'text/javascript', body: old('js/companies.js') }));
      await p.route(/\/css\/companies\.css/, r => r.fulfill({ contentType: 'text/css', body: old('css/companies.css') }));
    });
    await page.fill('.co-inline input', 'nexistepas'); await page.click('.co-inline button');
    await page.waitForSelector('.evt-toast');
    const z = await page.evaluate(() => [document.querySelector('#event-toasts'), document.querySelector('#companies-modal')].map(n => +getComputedStyle(n).zIndex));
    check(z[0] < z[1] && !(await page.$(ERR)), 'AVANT : erreur derrière la fenêtre (reproduit)', `z-index ${z.join(' < ')}`);
    await page.screenshot({ path: `${OUT}/82-avant.png` });
    await ctx.close();
  }

  // 2. Tailles et langues
  const sizes = [[320, 640, 'fr'], [320, 640, 'nl'], [390, 844, 'es'], [390, 844, 'fr'], [1280, 900, 'en']];
  await Promise.all([sizes.slice(0, 3), sizes.slice(3)].map(async group => {
    for (const [w, h, lang] of group) {
      const tag = `${w}-${lang}`, who = `${lang}${w}${run}`.slice(0, 20);
      const { ctx, page } = await start(w, h, lang, who);
      const layout = () => page.evaluate(() => { const s = document.querySelector('.co-sheet'), W = innerWidth; return s.scrollWidth <= s.clientWidth && [...s.querySelectorAll('*')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.right <= W + 1 && r.left >= -1); }) && !/undefined|\{\w+\}/.test(s.innerText); });
      let posts = 0; page.on('request', r => { if (r.method() === 'POST' && r.url().endsWith('/companies/invite')) posts++; });
      let gets = 0; page.on('request', r => { if (r.url().includes('/companies/invitees')) gets++; });

      await page.focus(FIELD); await page.keyboard.type('a'); await page.waitForTimeout(400);
      check(gets === 0, `[${tag}] 1 lettre : aucune recherche`);
      await page.keyboard.type('dri', { delay: 40 });
      await page.waitForSelector('.co-sug');
      check(gets === 1, `[${tag}] saisie regroupée`, `${gets} requête(s)`);
      check((await page.$$('.co-sug')).length === 3 && await onTop(page, '.co-sug') && await layout(), `[${tag}] pseudos proposés, visibles, sans débordement`);
      await page.screenshot({ path: `${OUT}/82-${tag}-liste.png` });
      // Actualisation pendant la saisie, avec un vrai changement : focus, curseur et liste gardés
      sql(`UPDATE companies SET name = name || '!' WHERE name = 'Duo ${who}'`);
      await page.evaluate(() => DigCompanies.refresh());
      check(await page.evaluate(f => document.activeElement === document.querySelector(f) && document.activeElement.selectionStart === 4 && document.querySelectorAll('.co-sug').length === 3, FIELD), `[${tag}] actualisation : focus et liste gardés`);
      // Clavier : bas, entrée = remplir ; échap = fermer la liste, pas la fenêtre
      await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
      check(await page.inputValue(FIELD) === 'adrien' && posts === 0 && !(await page.$('.co-sug')), `[${tag}] clavier : champ rempli, rien d'envoyé`);
      await page.fill(FIELD, 'adr'); await page.waitForSelector('.co-sug'); await page.keyboard.press('Escape');
      check(!(await page.$('.co-sug')) && await page.isVisible('#companies-modal'), `[${tag}] Échap ferme la liste seulement`);
      // Aucun résultat, puis pseudo inconnu
      await page.fill(FIELD, 'nexistepas'); await page.waitForFunction(() => /nexistepas/.test(document.querySelector('.co-sug-note').textContent));
      await page.click(SEND); await page.waitForSelector(ERR);
      check(await onTop(page, ERR) && await page.inputValue(FIELD) === 'nexistepas' && await layout() && await page.getAttribute(FIELD, 'aria-invalid') === 'true', `[${tag}] pseudo inconnu : erreur visible sous le champ, saisie gardée`, await page.textContent(ERR));
      await page.screenshot({ path: `${OUT}/82-${tag}-erreur.png` });
      await page.type(FIELD, 'x');
      check(!(await page.$(ERR)), `[${tag}] l'erreur part dès la correction`);
      // Soi-même, vide, réseau, serveur
      const err = async v => { await page.fill(FIELD, v); await page.click(SEND); await page.waitForSelector(ERR); return page.textContent(ERR); };
      const T = await page.evaluate(l => DigCompanies._txt[l], lang);
      check((await err(who)).includes(T.e_self), `[${tag}] soi-même`);
      check((await err('')).includes(T.e_empty), `[${tag}] vide`);
      await page.route('**/api/companies/invite', r => r.abort());
      check((await err('adrien')).includes(T.e_network) && await page.inputValue(FIELD) === 'adrien', `[${tag}] réseau coupé`);
      await page.unroute('**/api/companies/invite');
      await page.route('**/api/companies/invite', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Erreur serveur."}' }));
      check((await err('adrien')).includes(T.e_server), `[${tag}] erreur serveur`);
      await page.unroute('**/api/companies/invite');
      await page.route('**/api/companies/invitees*', r => r.fulfill({ status: 429, contentType: 'application/json', body: '{}' }));
      await page.fill(FIELD, 'adri'); await page.waitForFunction(t => document.querySelector('.co-sug-note').textContent === t, T.sug_off);
      check(true, `[${tag}] suggestions indisponibles : dit clairement`);
      await page.unroute('**/api/companies/invitees*');
      // Toucher un pseudo puis double clic sur Inviter : une seule invitation
      await page.fill(FIELD, 'adria'); await page.waitForSelector('.co-sug');
      if (w < 900) await page.tap('.co-sug'); else await page.click('.co-sug');
      check(await page.inputValue(FIELD) === 'adriana', `[${tag}] toucher remplit le champ`);
      posts = 0;
      await page.evaluate(s => { const b = document.querySelector(s); b.click(); b.click(); }, SEND);
      await page.waitForSelector('.co-msg.ok');
      check(posts === 1 && await onTop(page, '.co-msg.ok') && await page.inputValue(FIELD) === '' && await layout(), `[${tag}] succès visible, clics répétés ignorés`, await page.textContent('.co-msg.ok'));
      await page.screenshot({ path: `${OUT}/82-${tag}-succes.png` });
      check((await err('adriana')).includes(T.e_already_invited) && /adriana/.test(await page.textContent('.co-mine')), `[${tag}] doublon : erreur, invitation gardée`);
      await page.fill(FIELD, 'adria'); await page.waitForSelector('.co-sug[aria-disabled]');
      await page.click('.co-sug', { force: true });
      check(await page.inputValue(FIELD) === 'adria', `[${tag}] déjà invité : signalé, non sélectionnable`);
      check(!page.errs.length, `[${tag}] aucune erreur JavaScript`, page.errs.join(' | '));
      await ctx.close();
    }
  }));
  await browser.close();
  console.log(bad ? `${bad} ÉCHEC(S)` : 'TOUT EST BON');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
