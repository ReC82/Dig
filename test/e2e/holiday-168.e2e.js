/**
 * Parcours Chromium réel #168 — serveur de TEST seulement (base neuve, décisions appliquées au démarrage, horloge réelle dans
 * la fenêtre de Noël 2026) :
 *  - inscription pendant la fenêtre → œuf de Noël attribué par le serveur, fenêtre festive volontaire (titre, visuel, Digling
 *    secret, « Voir mon œuf »), taps immédiats ignorés, pas de nouvelle fenêtre après F5 ;
 *  - Objets spéciaux : carte « Œuf de Noël » (dates, 1 par compte) ; bestiaire : source datée ;
 *  - Niviko éclos (préparé en base) : expédition hivernale (2 destinations illustrées, ressource, quota 0/2), départ et
 *    trajet animé ; inventaire : Glace antique avec son nom et son icône ;
 *  - FR/EN/NL/ES, captures 320 / 390 / 1280, aucun débordement, aucune erreur JavaScript.
 *
 *   DB_FILE=<base> PORT=3101 ADMIN_SECRET=… node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_ADMIN=… DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/holiday-168.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..', '..');
const Database = require(path.join(ROOT, 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const DBF = process.env.DIG_E2E_DB;
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = `${process.env.HOME}/.cache/ms-playwright`;
const EXE = process.env.DIG_E2E_CHROME || fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];
const admin = (method, url, body) => fetch(BASE + url, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DIG_E2E_ADMIN}` }, body: body ? JSON.stringify(body) : undefined })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));

async function newPage(browser, lang = 'fr') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
  return { ctx, page: await ctx.newPage() };
}
async function register(page, u) {
  await page.goto(BASE + '/');
  const st = await page.evaluate(async u => (await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) })).status, u);
  check(`inscription ${u}`, st === 200, String(st));
}
const popup = page => page.evaluate(() => { const m = document.getElementById('discovery-modal'); return { open: !m.hidden, title: document.getElementById('discovery-title').textContent,
  kicker: document.getElementById('discovery-kicker').textContent, img: !!document.querySelector('#discovery-art img'), alt: !document.getElementById('btn-discovery-alt').hidden,
  altTxt: document.getElementById('btn-discovery-alt').textContent, festive: document.getElementById('discovery-inner').classList.contains('disc-xmas'),
  note: document.getElementById('discovery-note').textContent, story: document.getElementById('discovery-desc').textContent }; });
async function openInv(page, sub) {
  await page.evaluate(() => { const m = document.getElementById('discovery-modal'); if (m && !m.hidden) document.getElementById('btn-discovery-close').click(); });
  await page.evaluate(s => { _invTabNext = s; switchView('collection'); _setCollectionTab('inventory', { focus: true }); }, sub);
  await pause(1200);
}

(async () => {
  for (const key of ['inventory', 'village', 'creatures']) await admin('PUT', `/api/admin/previews/${key}`, { mode: 'public', go: 'GO', note: 'e2e #168' });
  const db = new Database(DBF);
  const browser = await chromium.launch({ executablePath: EXE });
  const errors = [];
  const watch = page => { page.on('pageerror', e => errors.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console ' + m.text()); }); };
  const shots = async (page, name) => {
    for (const [w, h, tag] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await pause(400);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      check(`${name} ${tag} : aucun débordement horizontal`, !ov);
      await page.screenshot({ path: `${SHOTS}/holiday168-${name}-${tag}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };

  // ── Joueur A : inscription pendant la fenêtre → œuf de Noël + fenêtre festive ──
  let { ctx, page } = await newPage(browser); watch(page);
  await register(page, 'noela168');
  const ua = db.prepare('SELECT id FROM users WHERE username = ?').get('noela168').id;
  const eggRow = db.prepare("SELECT uuid, serial, status, mint_key FROM creature_eggs WHERE owner_id = ? AND edition_id = 'noel_2026'").get(ua);
  check('œuf de Noël attribué par le serveur à l\'inscription (clé holiday2026:<id>, œuf stocké)', eggRow && eggRow.mint_key === `holiday2026:${ua}` && eggRow.status === 'stored', JSON.stringify(eggRow));
  await page.goto(BASE + '/');
  await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
  await page.waitForSelector('#discovery-modal:not([hidden])', { timeout: 15_000 }).catch(() => null);
  const p1 = await popup(page);
  const allTxt = await page.evaluate(() => document.getElementById('discovery-modal').textContent);
  check('Digling non révélé dans la fenêtre', !/Niviko/.test(allTxt));
  check('fenêtre festive : « Ton cadeau de Noël ! », « Joyeux Noël », visuel, Digling secret, « Voir mon œuf »', p1.open && /cadeau de Noël/.test(p1.title) && /Joyeux Noël/.test(p1.kicker) && p1.img && p1.alt && p1.festive && !/Niviko/.test(p1.title + p1.story + p1.note + p1.kicker), JSON.stringify(p1));
  check('message de Noël / Nouvel An', /Joyeux Noël/.test(p1.story) && /2027/.test(p1.story), p1.story);
  await page.locator('#btn-discovery-close').click({ force: true }).catch(() => {});
  check('tap immédiat ignoré (fenêtre armée)', (await popup(page)).open);
  await shots(page, 'fenetre');
  await pause(1000);
  await page.locator('#btn-discovery-alt').click();
  await pause(1500);
  const seen = db.prepare('SELECT seen_at FROM creature_eggs WHERE uuid = ?').get(eggRow.uuid).seen_at;
  check('« Voir mon œuf » : fenêtre fermée, œuf acquitté', !(await popup(page)).open && !!seen);
  const card = await page.evaluate(() => { const c = document.querySelector('.cr-egg-card.is-xmas'); return c && { title: c.querySelector('strong').textContent, gift: (c.querySelector('.cr-xmas-gift') || {}).textContent, img: !!c.querySelector('.cr-egg img') }; });
  check('Objets spéciaux : carte « Œuf de Noël », dates et 1 par compte, visuel', card && card.title === 'Œuf de Noël' && /25 décembre/.test(card.gift || '') && /31 décembre/.test(card.gift || '') && card.img, JSON.stringify(card));
  await shots(page, 'objets-speciaux');
  await page.reload(); await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' }); await pause(3500);
  check('F5 : pas de nouvelle fenêtre (une seule notification)', !(await popup(page)).open);
  check('toujours un seul œuf de Noël', db.prepare("SELECT COUNT(*) n FROM creature_eggs WHERE owner_id = ? AND edition_id = 'noel_2026'").get(ua).n === 1);
  await openInv(page, 'cre');
  const best = await page.evaluate(() => { const b = [...document.querySelectorAll('.cr-seg-btn')].find(x => /Bestiaire/.test(x.textContent)); if (b) b.click(); return !!b; });
  await pause(500);
  const tiles = await page.evaluate(() => [...document.querySelectorAll('.cr-btile')].length);
  check('bestiaire accessible (espèce secrète en silhouette)', best && tiles >= 1, String(tiles));

  // ── Niviko éclos (préparé en base) : expédition hivernale ──
  const cu = crypto.randomUUID();
  db.prepare("UPDATE creature_eggs SET status = 'hatched', hatched_at = datetime('now'), creature_uuid = ? WHERE uuid = ?").run(cu, eggRow.uuid);
  db.prepare(`INSERT INTO creatures (uuid, scope, synthetic, egg_uuid, edition_id, species_id, serial, owner_id, original_owner_id, sex, rarity, variant, birth_stats, skills, stamina, stamina_max, public_no)
    VALUES (?, 'real', 0, ?, 'noel_2026', 'givrelutin', ?, ?, ?, 'f', 'epique', 'normal', '{"hp":100,"atk":10,"def":12,"shield":10,"speed":14}', '{"active":["souffle_givre"],"passive":["flair_hivernal"]}', 100, 100, 9001)`)
    .run(cu, eggRow.uuid, eggRow.serial, ua, ua);
  await page.reload(); await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' }); await pause(2500);
  await openInv(page, 'cre');
  await page.evaluate(() => { const b = [...document.querySelectorAll('.cr-seg-btn')].find(x => /Mes/.test(x.textContent)); if (b) b.click(); });
  await pause(600);
  const xp = await page.evaluate(() => { const x = document.querySelector('.crx.is-givre'); return x && { title: x.querySelector('.crx-head strong').textContent, tag: (x.querySelector('.crx-givre-tag') || {}).textContent,
    zones: [...x.querySelectorAll('.crx-zone strong')].map(z => z.textContent), thumbs: [...x.querySelectorAll('.crx-thumb')].map(t => t.style.backgroundImage).join(' '),
    res: x.querySelectorAll('.crx-res-img').length, daily: (x.querySelector('.crx-givre-tag') || {}).textContent, go: [...x.querySelectorAll('.crx-go')].map(b => b.disabled) }; });
  check('expédition hivernale : titre, 2 destinations illustrées, icônes des ressources, quota 0 / 2', xp && /Monde de Niviko/.test(xp.title) && xp.zones.length === 2 && /grotte_givre/.test(xp.thumbs) && /clairiere_etoiles/.test(xp.thumbs) && xp.res >= 2 && /0 \/ 2/.test(xp.daily) && xp.go.every(d => !d), JSON.stringify(xp));
  await page.evaluate(() => document.querySelector('.crx.is-givre').scrollIntoView({ block: 'center' }));
  await shots(page, 'expedition');
  await page.locator('.crx.is-givre .crx-go').first().click();
  await pause(1500);
  const live = await page.evaluate(() => { const x = document.querySelector('.crx.is-givre'); return x && { live: !!x.querySelector('.crx-live'), bg: (x.querySelector('.crx-scene') || {}).style?.backgroundImage || '', walker: !!x.querySelector('.crx-walker img') }; });
  check('départ : trajet animé dans la grotte du givre (Niviko visible)', live && live.live && /grotte_givre/.test(live.bg) && live.walker, JSON.stringify(live));
  const ex = db.prepare("SELECT zone_id, params FROM creature_explorations WHERE user_id = ? ORDER BY id DESC LIMIT 1").get(ua);
  check('expédition enregistrée par le serveur (mode givre, 15 min)', ex && ex.zone_id === 'grotte_givre' && /"mode":"givre"/.test(ex.params) && /"durationMinutes":15/.test(ex.params), JSON.stringify(ex));
  await page.evaluate(() => document.querySelector('.crx.is-givre').scrollIntoView({ block: 'center' }));
  await shots(page, 'expedition-en-cours');

  // ── Inventaire : ressource exclusive avec nom et icône ──
  db.prepare("INSERT INTO inventory_stock (user_id, item, qty) VALUES (?, 'glace_antique', 1) ON CONFLICT(user_id, item) DO UPDATE SET qty = 1").run(ua);
  await page.reload(); await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' }); await pause(2500);
  await openInv(page, 'inv');
  const inv = await page.evaluate(() => [...document.querySelectorAll('.inv-name')].map(n => ({ name: n.textContent, img: !!n.parentElement.querySelector('.mon-ico img') })).find(x => /Glace/.test(x.name)) || null);
  check('inventaire : « Glace antique » avec son icône', inv && inv.name === 'Glace antique' && inv.img, JSON.stringify(inv));
  await shots(page, 'inventaire');
  await ctx.close();

  // ── Langues : fenêtre festive EN / NL / ES ──
  for (const [l, re] of [['en', /Christmas present/], ['nl', /kerstcadeau/], ['es', /regalo de Navidad/]]) {
    ({ ctx, page } = await newPage(browser, l)); watch(page);
    await register(page, `noel${l}168`);
    await page.goto(BASE + '/'); await page.addStyleTag({ content: '#pvp-intro { display: none !important; }' });
    await page.waitForSelector('#discovery-modal:not([hidden])', { timeout: 15_000 }).catch(() => null);
    const p = await popup(page);
    check(`langue ${l} : fenêtre festive`, p.open && re.test(p.title) && p.festive, JSON.stringify({ title: p.title, kicker: p.kicker }));
    await page.screenshot({ path: `${SHOTS}/holiday168-fenetre-${l}-390.png` });
    await ctx.close();
  }

  await browser.close();
  check('aucune erreur JavaScript', !errors.length, errors.slice(0, 5).join(' | '));
  console.log(results.join('\n'));
  const fail = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fail}/${results.length} OK`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
