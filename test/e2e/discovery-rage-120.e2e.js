/**
 * Parcours Chromium des découvertes pendant une Rage (#120), serveur de TEST seulement : 320×640, 390×844 (tactile) et 1280×900 (souris).
 *  - Rage réelle : objets, souvenir et coffre découverts pendant un maintien de 3 s → aucune fenêtre, maintien non coupé, bloc détruit ;
 *  - F5 en pleine Rage : rien avant la fin, puis les fenêtres une par une ; F5 après fermeture : plus rien ; hors Rage : fenêtre immédiate.
 *
 *   NODE_ENV=test RATE_LIMIT=off DB_FILE=test-120.sqlite PORT=3101 ADMIN_SECRET=<64 hex> node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_SHOTS=$D NODE_PATH=<playwright-core> node test/e2e/discovery-rage-120.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const exe = fs.readdirSync(PW).filter(d => /^chromium(_headless_shell)?-/.test(d)).sort().map(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`].find(f => fs.existsSync(f))).filter(Boolean).pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra !== '' ? ` — ${extra}` : ''}`);
const pause = ms => new Promise(r => setTimeout(r, ms));
const admin = async (method, path, body) => { const r = await fetch(`${BASE}${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${path} ${r.status} ${await r.text()}`); };

async function run(browser, w, h, tag) {
  const mobile = w < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const user = `dr${tag}${Date.now() % 1e6}`;
  const reg = await ctx.request.post(`${BASE}/api/register`, { data: { username: user, email: `${user}@example.invalid`, password: 'secret123' } });
  check(tag, 'inscription', reg.ok(), reg.status());
  await admin('POST', '/api/admin/rage/grant', { username: user, item: 'rage_1', qty: 0, fillGauge: true }).catch(() => admin('POST', '/api/admin/rage/grant', { username: user, item: 'rage_1', qty: 1, fillGauge: true }));
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const st = () => page.evaluate(() => { const v = id => { const e = document.getElementById(id); return !!e && !e.hidden; };
    return { disc: v('discovery-modal') ? document.getElementById('discovery-title').textContent : null, chest: v('chest-modal'), hold: document.getElementById('block').classList.contains('rage-holding'),
      depth: GameState.depth, active: DigRage.isActive(), left: DigRage.remainingSecs(), toasts: [...document.querySelectorAll('.evt-toast')].map(e => e.textContent), n: _discQueue.length }; });
  const until = async (fn, ms) => { const end = Date.now() + ms; let s; do { s = await st(); if (fn(s)) return s; await pause(100); } while (Date.now() < end); return s; };
  await page.goto(`${BASE}/`);
  await page.waitForSelector('#rage-bar:not([hidden]) .rage-go', { timeout: 15_000 });
  await page.evaluate(() => DigPvp.busy);
  const ids = await page.evaluate(async () => {
    const i = document.getElementById('pvp-intro'); if (i) i.remove();
    Blocks.current = { ...Blocks.current, type: Blocks.byId('pierre'), hp: 99999, maxHp: 99999, festiveId: undefined, nature: undefined, runeId: undefined };
    renderBlock(); Save.save(); await _syncToCloud();
    return Collection.FINDS.slice(0, 3).map(f => f.id);
  });
  await page.click('#rage-bar .rage-go');
  await page.waitForFunction(() => DigRage.isActive(), null, { timeout: 5000 });
  // Maintien réel de 3 s, découvertes au milieu
  const box = await page.evaluate(() => { const r = document.getElementById('block').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const cdp = mobile ? await ctx.newCDPSession(page) : null;
  const d0 = (await st()).depth;
  if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [box] }); else { await page.mouse.move(box.x, box.y); await page.mouse.down(); }
  await pause(1300);
  await page.evaluate(([a, b]) => {
    for (const id of [a]) { Collection.add(id); handleFindDrop(Collection.getById(id)); }
    _onEventFinds([{ discoveryId: 999001, icon: '🔔', names: { fr: 'Souvenir test' }, descs: { fr: 'x' }, rarity: 'rare', eventIcon: '🎄', eventNames: { fr: 'Noël' } }]);
    Collection.add(b); handleFindDrop(Collection.getById(b)); Save.save();
  }, ids);
  await pause(400);
  let s = await st();
  check(tag, 'pendant le maintien : aucune fenêtre, maintien non coupé', s.disc === null && s.hold && s.n === 3, JSON.stringify(s));
  check(tag, 'signal bref « Découverte ! »', s.toasts.some(x => /Découverte/.test(x)));
  await page.screenshot({ path: `${SHOTS}/disc-120-${tag}-rage.png` });
  s = await until(x => x.depth === d0 + 1, 4000);
  if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up();
  check(tag, 'bloc détruit malgré les découvertes', s.depth === d0 + 1, `${d0}→${s.depth}`);
  // Coffre pendant la Rage
  await pause(900);
  await page.evaluate(() => { Blocks.current.hp = 0; Blocks.current.type = Object.values(Blocks.TYPES || {}).find(x => x.isChest) || Blocks.current.type; blockAnimating = true; showChestPopup({ ...Blocks.current.type, rarityKey: 'rare', name: Blocks.current.type.name }, { type: 'coins', amount: 50 }); });
  s = await st();
  check(tag, 'coffre : bloc suivant sans fenêtre', !s.chest && s.disc === null && s.active && await page.evaluate(() => !blockAnimating && Blocks.current.hp > 0), JSON.stringify(s));
  await page.evaluate(async () => { Save.save(); await _syncToCloud(); });
  // F5 en pleine Rage : les objets de collection sont retrouvés, rien avant la fin
  await page.reload();
  await page.waitForFunction(() => DigRage.isKnown() && _discQueue.length > 0, null, { timeout: 10_000 });
  s = await st();
  check(tag, 'F5 pendant la Rage : en attente', s.active && s.disc === null && s.n === 2, JSON.stringify(s));
  let early = false;
  while ((s = await st()).active) { if (s.disc !== null) early = true; await pause(250); }
  s = await until(x => x.disc !== null, 3000);
  check(tag, 'première fenêtre à la fin réelle de la Rage', !early && s.disc !== null, s.disc);
  await pause(1000);
  await page.screenshot({ path: `${SHOTS}/disc-120-${tag}-apres.png` });
  const first = s.disc;
  await page.click('#btn-discovery-close');
  s = await until(x => x.disc !== null && x.disc !== first, 3000);
  check(tag, 'deuxième fenêtre ensuite', s.disc !== null && s.disc !== first, `${first} puis ${s.disc}`);
  await pause(1000); await page.click('#btn-discovery-close'); await pause(700);
  s = await st();
  check(tag, 'file vide', s.disc === null && s.n === 0);
  await page.reload(); await page.waitForFunction(() => typeof DigRage !== 'undefined' && DigRage.isKnown(), null, { timeout: 10_000 }); await pause(1500);
  s = await st();
  check(tag, 'F5 après lecture : rien', s.disc === null && s.n === 0, JSON.stringify(s));
  await page.evaluate(id => { Collection.add(id); handleFindDrop(Collection.getById(id)); }, ids[2]);
  check(tag, 'hors Rage : fenêtre immédiate', (await st()).disc !== null);
  check(tag, 'aucune erreur JS', !errors.length, errors.join(' | '));
  await ctx.close();
}

(async () => {
  await admin('PUT', '/api/admin/previews/rage', { mode: 'public', go: 'GO', note: 'e2e #120' });
  const browser = await chromium.launch({ executablePath: exe });
  await Promise.all([[320, 640, 'm320'], [390, 844, 'm390'], [1280, 900, 'pc']].map(([w, h, tag]) => run(browser, w, h, tag).catch(e => check(tag, 'parcours', false, e.message.slice(0, 400)))));
  await browser.close();
  console.log(results.join('\n'));
  process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})();
