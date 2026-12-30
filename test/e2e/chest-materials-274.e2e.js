/**
 * #274 — lots de matériaux des coffres de la mine (serveur de TEST seulement, base neuve, décisions de démarrage ACTIVES) : coffre cassé à la main, par
 * l'Auto-Dig, à la clé, pendant une Rage, hors réseau ; chances et derniers coffres ; essai rapide sans effet réel. 320 / 390 / PC, 4 langues.
 *
 *   RATE_LIMIT=off DIG_HOLIDAY_GIFT=0 DB_FILE=test-274.sqlite PORT=3197 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3197 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/chest-materials-274.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const openTrial = require('./_trial-hub');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3197', DBF = process.env.DIG_E2E_DB, SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
if (!DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('DIG_E2E_DB : base de TEST obligatoire');
const PW = process.env.DIG_E2E_BROWSERS || `${process.env.HOME}/.cache/ms-playwright`;
const EXE = fs.readdirSync(PW).sort().reverse().flatMap(d => [`${PW}/${d}/chrome-linux64/chrome`, `${PW}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`]).find(f => fs.existsSync(f));
const results = [], pause = ms => new Promise(r => setTimeout(r, ms));
const check = (name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} ${name}${!cond && extra !== '' ? ' — ' + extra : ''}`); };
const SIZES = [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']];

(async () => {
  const db = new Database(DBF), errors = [], browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '#pvp-intro, #discovery-modal, #news-modal { display: none !important; }'; document.head.appendChild(e); }));
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => { if (page.url() !== 'about:blank') errors.push('pageerror ' + e.message); });
  const ready = async () => { await page.goto(BASE + '/'); await page.waitForSelector('#block-name:not(:empty)'); await page.waitForFunction(() => _account && _cloudReady && Chests.LOTS, null, { timeout: 15_000 }); await pause(700); };
  await page.goto(BASE + '/'); const name = `cof${Date.now() % 1e6}`;
  await page.evaluate(async u => fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, email: `${u}@example.invalid`, password: 'secret123' }) }), name);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id; await ready(); await page.evaluate(() => { Save.save(); return _syncToCloud(); }); await pause(300);
  const chestQty = () => db.prepare("SELECT COALESCE(SUM(delta), 0) q FROM inventory_ledger WHERE user_id = ? AND kind = 'mined_chest'").get(uid).q, rows = () => db.prepare('SELECT COUNT(*) n FROM mine_chest_lots WHERE user_id = ?').get(uid).n;
  /** Le serveur valide une profondeur confortable : seul le contenu des coffres est essayé ici. */
  const deep = async d => { await page.evaluate(d => { GameState.depth = d; GameState.seasonStats.maxDepth = d; Blocks.spawn(d); renderBlock(); renderStats(); }, d); if (!db.prepare('UPDATE season_rankings SET max_depth = 900 WHERE user_id = ?').run(uid).changes) db.prepare('INSERT INTO season_rankings (season_id, user_id, league_id, max_depth) SELECT id, ?, 1, 900 FROM seasons ORDER BY id DESC LIMIT 1').run(uid); db.prepare("INSERT INTO badge_player_stats (user_id, stat, value) VALUES (?, 'blocks:coffre_bois', 60) ON CONFLICT(user_id, stat) DO UPDATE SET value = MAX(value, 60)").run(uid); };
  /** Prochain coffre du vrai tirage (`pred` sur son lot), placé comme bloc courant. */
  const nextChest = (o = {}) => page.evaluate(({ rarity, both, plain }) => {
    const d = GameState.depth;
    for (let seq = GameState.blockSeq + 1; ; seq++) {
      const type = Blocks._pickType(d, Blocks.luckMultiplier(), Blocks.rng(seq, 'type')); if (!type.isChest || (rarity && type.rarityKey !== rarity)) continue;
      const lot = DigChestLots.roll(Chests.LOTS[type.rarityKey], Blocks.rng(seq, 'reward:' + DigChestLots.SALT)), main = Chests.roll(type.rarityKey, Blocks.rng(seq, 'reward:chest'));
      if ((both && lot.length < 2) || (plain && main.type !== 'coins')) continue;
      GameState.blockSeq = seq - 1; Blocks.spawn(d); renderBlock(); return { lot, total: lot.reduce((s, i) => s + i.qty, 0), label: Chests.lotLabel(lot), main: Chests.rewardLabel(main), coins: main.amount ?? 0, had: GameState.coins };
    }
  }, o);
  /** Bloc cassé sans vrai clic (refusé par l'anti-triche) : le coffre est compté comme validé dans la base de TEST. */
  const bump = () => db.prepare("UPDATE badge_player_stats SET value = value + 1 WHERE user_id = ? AND stat = 'blocks:coffre_bois'").run(uid);
  const smash = how => bump() && page.evaluate(h => { Blocks.current.hp = 0; handleBlockDestroyed(100, 100, h); }, how);
  const shown = () => page.waitForFunction(() => !document.getElementById('chest-modal').hidden); const settled = async () => { await page.waitForFunction(() => !GameState.lotClaims.length && !_lootBusy, null, { timeout: 8000 }).catch(() => {}); await pause(150); };
  const collect = async () => { await page.evaluate(() => document.getElementById('btn-collect-chest').click()); await pause(250); };
  const shots = async (n, box) => { for (const [w, h, tag] of SIZES) { await page.setViewportSize({ width: w, height: h }); await pause(200);
    check(`${n} ${tag} : aucun débordement`, await page.evaluate(b => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll(`${b} *`)].every(e => e.getBoundingClientRect().right <= innerWidth + 1), box)); await page.screenshot({ path: `${SHOTS}/c274-${n}-${tag}.png` }); }
    await page.setViewportSize({ width: 390, height: 844 }); await pause(100); };

  // À la main : récompense habituelle ET lot, affichés tout de suite, crédités une fois
  await deep(120); let c = await nextChest({ rarity: 'epique', both: true, plain: true }), q = chestQty(); await smash({ isManual: true }); await shown(); await settled();
  let txt = await page.innerText('#chest-modal'); check('main : pièces et lot illustré', txt.includes(c.main) && c.lot.every(i => txt.includes(`+${i.qty}`)) && await page.locator('#chest-modal-lot li').count() === 2 && await page.locator('#chest-modal-lot .chest-lot-ico > *').count() === 2, txt);
  check('main : crédit exact', chestQty() - q === c.total && await page.evaluate(() => GameState.coins) === c.had + c.coins, `${chestQty() - q} / ${c.total}`); await shots('coffre', '#chest-modal-inner'); await collect();
  // Auto-Dig
  q = chestQty(); c = await nextChest({ plain: true }); await smash({ isAuto: true }); await shown(); await settled(); check('Auto-Dig connecté : même lot', chestQty() - q === c.total); await collect();
  // Clé : même contenu que celui annoncé par le bloc
  db.prepare("INSERT INTO chest_key_stock (scope, user_id, item, qty) VALUES ('real', ?, 'cle_rare', 2)").run(uid); await page.evaluate(() => { Save.save(); return _syncToCloud(); }); await ready(); await deep(130);
  q = chestQty(); c = await nextChest({ rarity: 'rare', plain: true }); await page.evaluate(() => { renderBlock(); _renderBombHud(); }); bump(); await page.locator('#key-quick').click(); await page.getByRole('button', { name: 'Ouvrir', exact: true }).click(); await shown(); await settled();
  txt = await page.innerText('#chest-modal'); check('clé : même récompense et même lot', txt.includes(c.main) && c.lot.every(i => txt.includes(`+${i.qty}`)) && chestQty() - q === c.total, txt); check('clé débitée', db.prepare("SELECT qty FROM chest_key_stock WHERE user_id = ? AND item = 'cle_rare'").get(uid).qty === 1); await collect();
  // Rage : bloc suivant aussitôt, lot versé
  q = chestQty(); c = await nextChest({ plain: true }); await page.evaluate(() => { window.__rb = _rageBusy; window._rageBusy = () => true; }); await smash({ isManual: true }); await settled(); await pause(500); check('Rage : lot versé sans fenêtre', chestQty() - q === c.total && await page.locator('#chest-modal').isHidden()); await page.evaluate(() => { window._rageBusy = window.__rb; }); await pause(1500); await page.evaluate(() => { const m = document.getElementById('chest-modal'); if (!m.hidden) document.getElementById('btn-collect-chest').click(); }); await pause(400);
  // Réseau coupé, puis rechargement : versé une fois
  q = chestQty(); const n0 = rows(); await page.route('**/api/me/chest/claim', r => r.abort()); c = await nextChest({ plain: true }); await smash({ isManual: true }); await shown(); await pause(500); check('hors réseau : lot affiché, pas encore versé', chestQty() === q && (await page.innerText('#chest-modal-lot')).includes(`+${c.lot[0].qty}`)); await collect(); await page.unroute('**/api/me/chest/claim');
  await page.evaluate(() => { Save.save(); }); await ready(); await page.evaluate(() => _claimLoot()); await settled(); await page.evaluate(() => _claimLoot()); await settled(); check('retour du réseau : versé une seule fois', chestQty() - q === c.total && rows() === n0 + 1, `${chestQty() - q} / ${c.total}`);
  // Chances et derniers coffres
  for (const [l, re, hist] of [['en', /Plus a lot of materials/], ['nl', /Plus een pakket materialen/], ['es', /Además, un lote de materiales/], ['fr', /En plus, un lot de matériaux/]]) {
    await page.evaluate(x => { localStorage.setItem('dig_lang', x); }, l); await ready(); await page.evaluate(() => { switchView('shop'); _openShopTab('chests'); }); await pause(300); await page.locator('.mined-chests-row [data-mined="epique"]').click(); await page.waitForSelector('.odds-lots');
    await page.locator('.odds-history summary').click(); await page.waitForFunction(() => document.querySelectorAll('.odds-history li').length > 2); txt = await page.innerText('#odds-modal'); check(`${l} : lots, chances et historique`, re.test(txt) && await page.locator('.odds-lots tr').count() === 3 && !/chest_odds\.|undefined/.test(txt), txt);
    if (l !== 'fr') { await page.setViewportSize({ width: 320, height: 640 }); await pause(150); check(`${l} 320 : aucun débordement`, await page.evaluate(() => [...document.querySelectorAll('#odds-modal *')].every(e => e.getBoundingClientRect().right <= innerWidth + 1))); await page.setViewportSize({ width: 390, height: 844 }); }
  }
  await shots('chances', '#odds-modal'); await page.locator('.odds-lots').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOTS}/c274-lots-390.png` }); await page.click('#btn-odds-modal-close');
  // Essai rapide : trois coffres, main et clé, rien de réel
  const real = () => JSON.stringify([db.prepare('SELECT * FROM inventory_stock WHERE user_id = ?').all(uid), db.prepare('SELECT * FROM chest_key_stock WHERE user_id = ?').all(uid), db.prepare('SELECT * FROM bomb_stock WHERE user_id = ?').all(uid), rows()]), r0 = real(), t0 = Date.now();
  await openTrial(page, 'chests_trial'); await page.waitForSelector('.ct-tile'); await shots('essai', '.fyd-box');
  for (const r of ['commun', 'rare', 'epique']) { await page.locator(`.fyd-box [data-k="c-${r}"]`).click(); for (let i = 0; i < 3; i++) { await page.locator('.fyd-box [data-k="main"]').click(); await pause(120); } await page.waitForFunction(x => document.querySelector('.ct-last')?.innerText.includes(x), 'à la main'); await page.locator('.fyd-box [data-k="key"]').click(); await page.waitForFunction(x => document.querySelector('.ct-last')?.innerText.includes(x), 'à la clé'); check(`essai ${r} : lot affiché`, await page.locator('.ct-last .fyd-cost li').count() > 0); }
  await shots('essai-fin', '.fyd-box'); check('essai : rien de réel, moins de 60 s', real() === r0 && Date.now() - t0 < 60_000); 
  // Panel : lots d'un coffre de la mine, total à 100 %, brouillon enregistré sans toucher au jeu
  const actx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), ad = await actx.newPage(); ad.setDefaultTimeout(8000); ad.on('pageerror', e => errors.push('admin ' + e.message));
  await ad.goto(BASE + '/admin/'); await ad.fill('#secret-input', process.env.DIG_E2E_ADMIN); await ad.click('#secret-btn'); await ad.waitForSelector('.tab-btn', { state: 'attached' }); await pause(800); await ad.evaluate(() => admNavOpen('rewards')); await ad.waitForSelector('#rw-cards > *'); await pause(400);
  check('panel : lots sur les cartes', /Lot en plus/.test(await ad.innerText('#rw-cards'))); await ad.evaluate(() => rwOpen('mined', 'epique')); await ad.waitForSelector('#rw-dlg-lot-rows .rw-line');
  check('panel : trois lots, 100 %', await ad.locator('#rw-dlg-lot-rows .rw-line').count() === 3 && /en moyenne par coffre/.test(await ad.innerText('#rw-dlg-lots-total')));
  const q0 = ad.locator('#rw-dlg-lot-rows [data-l="max0"]').first(); await q0.fill('16'); await ad.locator('#rw-dlg-lots').scrollIntoViewIfNeeded(); await ad.screenshot({ path: `${SHOTS}/c274-admin-pc.png` });
  await ad.setViewportSize({ width: 390, height: 844 }); await pause(200); await ad.locator('#rw-dlg-lots').scrollIntoViewIfNeeded(); await ad.screenshot({ path: `${SHOTS}/c274-admin-390.png` }); check('panel 390 : fiche sans défilement horizontal', await ad.evaluate(() => { const d = document.getElementById('rw-dialog'); return d.scrollWidth <= d.clientWidth + 1; }));
  const pc = ad.locator('#rw-dlg-lot-rows [data-l="pct"]').first(), was = await pc.inputValue(); await pc.fill('10'); check('panel : total faux signalé', /doit faire 100/.test(await ad.innerText('#rw-dlg-lots-total'))); await pc.fill(was);
  await ad.click('#rw-dialog button.btn-primary, #rw-dialog button[type=submit]'); await pause(900); const dr = db.prepare('SELECT tables FROM reward_table_draft').get(); check('panel : brouillon enregistré', !!dr && JSON.parse(dr.tables).materials.epique[0].items[0].max === 16, (await ad.innerText('#rw-dlg-error')));
  check('aucune erreur', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
})().catch(e => { results.push(`FAIL parcours interrompu — ${e.stack.slice(0, 600)}`); }).finally(() => { console.log(results.join('\n')); process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0); });
