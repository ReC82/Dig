/**
 * Parcours Chromium réels du ticket #104 (PC 1280×900 et smartphone 390×844), faux Discord local :
 *  A. Profil → carte « Comptes liés » : « 🎮 Discord — Non lié », règle « +1 fragment une seule fois »,
 *     mention de confidentialité, bouton ≥ 44 px.
 *  B. « Lier mon compte Discord » → consentement (faux Discord) → retour sur DIG! (?discord=linked retiré
 *     de l'adresse) → Profil « Discord lié : … », fragment versé UNE fois dans la partie (+1).
 *  C. Rechargement : « reçu le … », aucun second versement ; « Actualiser » → même compte, aucun fragment.
 *  D. Annulation chez Discord → message clair, rien ne change. Pas de débordement, aucune erreur console.
 *
 * JAMAIS contre la production : serveur de test seulement, lancé avec le faux Discord, par exemple
 *   DISCORD_LINKING_ENABLED=on DISCORD_CLIENT_ID=123456789012345678 DISCORD_CLIENT_SECRET=test \
 *   DISCORD_OAUTH_BASE=http://127.0.0.1:3105 DISCORD_API_BASE=http://127.0.0.1:3105 \
 *   DISCORD_ORIGINS=http://127.0.0.1:3104 DB_FILE=test-104.sqlite PORT=3104 RATE_LIMIT=off node server/index.js
 * puis
 *   DIG_E2E_BASE=http://127.0.0.1:3104 DIG_E2E_DISCORD_PORT=3105 NODE_PATH=<dossier de playwright-core> node test/e2e/discord-link-104.e2e.js
 */
const { chromium } = require('playwright-core');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3104';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DPORT = Number(process.env.DIG_E2E_DISCORD_PORT || 3105);
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };

// Faux Discord : consentement immédiat (ou refus), jeton, /users/@me, révocation.
const fake = { deny: false, user: null };
const codes = new Map(), tokens = new Map();
const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${DPORT}`);
  const json = (s, b) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
  if (url.pathname === '/oauth2/authorize') {
    const p = Object.fromEntries(url.searchParams);
    if (fake.deny) { res.writeHead(302, { Location: `${p.redirect_uri}?error=access_denied&state=${encodeURIComponent(p.state)}` }); return res.end(); }
    const code = crypto.randomBytes(8).toString('hex');
    codes.set(code, fake.user);
    res.writeHead(302, { Location: `${p.redirect_uri}?code=${code}&state=${encodeURIComponent(p.state)}` });
    return res.end();
  }
  let body = '';
  req.on('data', d => { body += d; });
  req.on('end', () => {
    const p = Object.fromEntries(new URLSearchParams(body));
    if (url.pathname === '/oauth2/token') {
      const u = codes.get(p.code); codes.delete(p.code);
      if (!u) return json(400, { error: 'invalid_grant' });
      const t = crypto.randomBytes(8).toString('hex'); tokens.set(t, u);
      return json(200, { access_token: t, token_type: 'Bearer' });
    }
    if (url.pathname === '/users/@me') {
      const u = tokens.get(String(req.headers.authorization || '').replace('Bearer ', ''));
      return u ? json(200, u) : json(401, {});
    }
    if (url.pathname === '/oauth2/token/revoke') return json(200, {});
    json(404, {});
  });
});
const snowflake = (days, n) => String(((BigInt(Date.now() - days * 86400000) - 1420070400000n) << 22n) + BigInt(n));

(async () => {
  await new Promise(r => server.listen(DPORT, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  let n = 0;
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: tag === 'mob', isMobile: tag === 'mob' });
    await ctx.addInitScript(() => localStorage.setItem('dig_lang', 'fr'));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    const tap = sel => (tag === 'mob' ? page.tap(sel) : page.click(sel));
    fake.user = { id: snowflake(400, ++n), username: `mineur_${tag}`, global_name: `Mineur ${tag.toUpperCase()}` };

    const name = `d104${tag}${Date.now() % 1e6}`;
    await page.goto(BASE + '/');
    const r = await page.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
    if (!r.ok()) throw new Error(`inscription ${r.status()} ${await r.text()}`);
    await page.reload();
    await page.waitForSelector('#block-name:not(:empty)');
    await page.waitForTimeout(1500);
    const frag0 = (await (await page.request.get(BASE + '/api/me/save')).json())?.save?.data?.relicFragments ?? 0;

    // A. Carte non liée
    await tap('#btn-account');
    await tap('#prof-tab-account');   // #115 : Compte → Comptes liés (sous-vue)
    await tap('#prof-row-discord');
    await page.waitForSelector('#discord-card');
    const card = await page.textContent('#discord-card');
    check(tag, 'A carte « Comptes liés » + Discord non lié', /Comptes liés/.test(card) && /Discord/.test(card) && /Non lié/.test(card), card.slice(0, 120));
    check(tag, 'A règle +1 fragment une seule fois', /\+1 fragment une seule fois/.test(card));
    check(tag, 'A confidentialité (ni e-mail…)', /ni e-mail/.test(card));
    const bh = await page.$eval('#btn-discord-link', b => b.getBoundingClientRect().height);
    check(tag, 'A bouton ≥ 44 px', bh >= 44, String(bh));
    await page.$eval('#discord-card', el => el.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: `${SHOTS}/104-${tag}-non-lie.png` });

    // D. Annulation chez Discord
    fake.deny = true;
    await Promise.all([page.waitForURL(u => !String(u).includes('discord=') && String(u).startsWith(BASE), { timeout: 15000 }), tap('#btn-discord-link')]);
    await page.waitForSelector('#discord-card');
    await page.waitForTimeout(1200);
    const toastCancel = await page.evaluate(() => [...document.querySelectorAll('.achievement, .toast, [class*="achiev"]')].map(e => e.textContent).join(' | '));
    check(tag, 'D annulation : message « rien n\'a changé »', /annulée/.test(toastCancel) || /annulée/.test(await page.textContent('body')), toastCancel.slice(0, 120));
    check(tag, 'D toujours non lié', /Non lié/.test(await page.textContent('#discord-card')));
    fake.deny = false;

    // B. Liaison
    await Promise.all([page.waitForURL(u => String(u).startsWith(BASE) && !String(u).includes('discord='), { timeout: 15000 }), tap('#btn-discord-link')]);
    await page.waitForFunction(() => /Discord lié/.test(document.getElementById('discord-card')?.textContent || ''), null, { timeout: 15000 });
    await page.waitForFunction(() => /reçu le/.test(document.getElementById('discord-card')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
    const linked = await page.textContent('#discord-card');
    check(tag, 'B « Discord lié : Mineur … »', linked.includes(`Discord lié : Mineur ${tag.toUpperCase()}`), linked.slice(0, 160));
    check(tag, 'B fragment de bienvenue reçu', /\+1 fragment de bienvenue reçu le/.test(linked));
    check(tag, 'B adresse nettoyée', !page.url().includes('discord='), page.url());
    check(tag, 'B identifiant Discord jamais affiché', !(await page.textContent('body')).includes(fake.user.id));
    await page.$eval('#discord-card', el => el.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: `${SHOTS}/104-${tag}-lie.png` });
    const frag1 = (await (await page.request.get(BASE + '/api/me/save')).json())?.save?.data?.relicFragments ?? 0;
    check(tag, 'B +1 fragment dans la sauvegarde', frag1 === frag0 + 1, `${frag0} → ${frag1}`);

    // C. Rechargement, actualisation : jamais de second fragment
    await page.reload();
    await page.waitForSelector('#block-name:not(:empty)');
    await tap('#btn-account');
    await tap('#prof-tab-account');
    await tap('#prof-row-discord');
    await page.waitForSelector('#btn-discord-refresh');
    fake.user = { ...fake.user, global_name: `Renommé ${tag}` };
    await Promise.all([page.waitForURL(u => String(u).startsWith(BASE) && !String(u).includes('discord='), { timeout: 15000 }), tap('#btn-discord-refresh')]);
    await page.waitForFunction(t => (document.getElementById('discord-card')?.textContent || '').includes(`Renommé ${t}`), tag, { timeout: 15000 });
    await page.waitForTimeout(1500);
    const frag2 = (await (await page.request.get(BASE + '/api/me/save')).json())?.save?.data?.relicFragments ?? 0;
    check(tag, 'C pseudo actualisé, aucun second fragment', frag2 === frag1, `${frag1} → ${frag2}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check(tag, 'D pas de débordement horizontal', !overflow);
    check(tag, 'D aucune erreur console', errors.length === 0, errors.join(' ; ').slice(0, 300));
    await ctx.close();
  }
  await browser.close();
  server.close();
  console.log(results.join('\n'));
  const failed = results.filter(l => l.startsWith('FAIL')).length;
  console.log(`\n${results.length - failed}/${results.length} contrôles réussis`);
  process.exit(failed ? 1 : 0);
})().catch(err => { console.error(err); server.close(); process.exit(1); });
