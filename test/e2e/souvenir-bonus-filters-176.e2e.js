/**
 * Parcours Chromium réel #176 : filtres bloc / jour du détail des bonus de souvenirs. Serveur de TEST seulement, base neuve :
 *   DB_FILE=<base> PORT=3101 RATE_LIMIT=off node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=<base> DIG_E2E_SHOTS=<dossier> NODE_PATH=<playwright-core> node test/e2e/souvenir-bonus-filters-176.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'better-sqlite3'));
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
const DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Serveur et base de TEST obligatoires.');
const PW = `${process.env.HOME}/.cache/ms-playwright/`;
const EXE = fs.readdirSync(PW).filter(d => d.startsWith('chromium')).sort().reverse()
  .flatMap(d => ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell'].map(f => PW + d + '/' + f)).find(f => fs.existsSync(f));
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
let ok = 0, ko = 0;
const check = (n, c, x = '') => { c ? ok++ : ko++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n}${!c && x !== '' ? ` — ${x}` : ''}`); };

(async () => {
  const db = new Database(DBF);
  const NOV = 'novembre_histoire_2026', DEC = 'noel_2026';
  db.prepare("UPDATE monthly_events SET status = 'scheduled', audience = 'public', starts_at = '2026-11-30T23:01:00Z', ends_at = ? WHERE id = ?").run(new Date(Date.now() + 5 * 864e5).toISOString(), DEC);
  db.prepare("UPDATE monthly_events SET status = 'scheduled', audience = 'public', starts_at = '2026-10-31T23:01:00Z', ends_at = '2026-11-30T23:00:00Z' WHERE id = ?").run(NOV);
  db.prepare('UPDATE monthly_event_items SET proposal = 0 WHERE event_id = ?').run(DEC);
  const browser = await chromium.launch({ executablePath: EXE });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.addInitScript(() => { if (!localStorage.getItem('dig_lang')) localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  const name = `flt${Date.now() % 1e6}`;
  check('inscription', (await ctx.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } })).status() === 200);
  const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(name).id;
  // 35 souvenirs : 9 de novembre (archivé) et 26 de décembre, comme le retour du propriétaire
  for (const [e, n] of [[DEC, 26], [NOV, 9]]) for (const r of db.prepare('SELECT id FROM monthly_event_items WHERE event_id = ? AND enabled = 1 AND proposal = 0 ORDER BY sort, id LIMIT ?').all(e, n)) {
    db.prepare('INSERT OR IGNORE INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?,?,?,?)').run(uid, e, r.id, new Date().toISOString());
  }
  await p.goto(BASE + '/'); await p.waitForSelector('#block-name:not(:empty)');
  await p.addStyleTag({ content: '#pvp-intro, #discovery-modal, #whatsnew-recap, #find-discovery, .toast, #toast-container, .achievement-toast { display: none !important; }' });
  await p.click('.nav-btn[data-view="collection"]'); await p.click('#coll-tab-events'); await p.waitForSelector('[data-sb-toggle]');
  const chips = await p.textContent('.sb-chips');
  const state = () => p.evaluate(() => JSON.stringify([GameState.eventBonuses, GameState.damage, GameState.coins]));
  await p.waitForFunction(() => GameState.eventBonuses.length > 0);   // bonus du serveur reçus avant de figer l'état
  const before = await state();
  check('résumé compact : aucun filtre visible', await p.locator('.sb-filters').count() === 0);
  await p.click('[data-sb-toggle]');
  check('filtres présents, détail complet par défaut', await p.locator('.sb-day').count() === 7 && await p.locator('.souvenir-bonus-families').count() === 1);
  // Totaux affichés = moteur du jeu dans le navigateur, sur les bonus réellement reçus du serveur
  let bad = 0, n = 0;
  for (const block of ['c:pierre', 'c:terre', 'b:gres', 'b:minerai_fer', 'b:diamant']) {
    await p.selectOption('[data-sb-block]', block);
    for (let d = 1; d <= 7; d++) {
      if (await p.getAttribute(`[data-sb-day="${d}"]`, 'aria-pressed') !== 'true') await p.click(`[data-sb-day="${d}"]`);
      bad += await p.evaluate(({ block, d }) => {
        const id = block.slice(2), bt = block[0] === 'c' ? { id: '', category: id } : Blocks.byId(id);
        const src = GameState.eventBonuses.filter(b => b.source && b.source.eventId);
        const txt = [...document.querySelectorAll('.sb-table tbody tr')].map(r => [r.cells[0].textContent, r.cells[3].textContent]);
        return [['damage_flat', '⚔️'], ['coins_pct', '💰'], ['charge_save_pct', '🔋']].filter(([kind, ic]) => {
          const row = txt.find(r => r[0].startsWith(ic));
          const shown = row ? Number(row[1].replace(/[^\d,]/g, '').replace(',', '.')) : 0;
          return Math.abs(shown - MicroBonus.total(src, { block: bt, kind, nowMs: _sbDayMs(d, Date.now()), cap: 1e6 })) > 1e-9;
        }).length;
      }, { block, d }); n += 3;
    }
  }
  check(`${n} totaux identiques au moteur`, bad === 0, bad);
  check('focus gardé sur le jour', await p.evaluate(() => document.activeElement.dataset.sbDay === '7'));
  await p.selectOption('[data-sb-block]', 'b:gres'); await p.click('[data-sb-day="6"]');
  check('choix rappelé : Grès · samedi', /Grès · samedi/.test(await p.textContent('.sb-choice')), await p.textContent('.sb-choice'));
  for (const [w, h, tag] of [[320, 640, '320'], [390, 844, '390'], [1280, 900, 'pc']]) {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(() => document.querySelector('#souvenir-bonus').scrollIntoView({ block: 'start' }));
    await p.screenshot({ path: `${SHOTS}/176-gres-samedi-${tag}.png` });
    for (const l of ['fr', 'en', 'nl', 'es', 'it']) {
      await p.evaluate(x => { I18n.setLang(x); renderEvents(); }, l); await p.waitForTimeout(150);
      const v = await p.evaluate(() => { const o = [...document.querySelectorAll('#souvenir-bonus, #souvenir-bonus *')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline' && e.tagName !== 'SELECT').map(e => e.className || e.tagName);
        return { o, wide: document.documentElement.scrollWidth > innerWidth + 1, h: Math.min(...[...document.querySelectorAll('.sb-day, .sb-select, .sb-reset')].map(e => e.getBoundingClientRect().height)) }; });
      check(`${tag} ${l} : sans débordement, cibles ≥ 44 px`, !v.o.length && !v.wide && v.h >= 44, JSON.stringify(v));
      if (w === 320 && l !== 'fr') await p.screenshot({ path: `${SHOTS}/176-${l}-320.png` });
    }
    await p.evaluate(() => { I18n.setLang('fr'); renderEvents(); }); await p.waitForTimeout(150);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator('.souvenir-bonus-list .sb-row').first().click();
  check('fiche du souvenir ouverte', await p.locator('#find-modal').isVisible());
  await p.click('#btn-find-modal-close');
  check('fiche fermée : filtre conservé', /Grès/.test(await p.textContent('.sb-choice')));
  await p.click('[data-sb-day="6"]'); check('jour retouché : tous les jours', /tous les jours/.test(await p.textContent('.sb-choice')));
  await p.screenshot({ path: `${SHOTS}/176-gres-tous-390.png` });
  await p.click('[data-sb-reset]'); check('« Tout afficher »', await p.locator('.souvenir-bonus-families').count() === 1 && await p.locator('.sb-reset').count() === 0);
  await p.evaluate(() => document.querySelector('#souvenir-bonus').scrollIntoView({ block: 'start' })); await p.screenshot({ path: `${SHOTS}/176-sans-filtre-390.png` });
  const after = await state(), chipsAfter = await p.textContent('.sb-chips');
  check('jeu inchangé (bonus actifs, dégâts, pièces)', after === before, `avant ${before.length}: ${before.slice(0, 90)}…${before.slice(-30)} | après ${after.length}: ${after.slice(0, 90)}…${after.slice(-30)}`);
  check('résumé du jour inchangé', chipsAfter === chips, `${chips} | ${chipsAfter}`);
  check('aucune erreur JavaScript', !errors.length, errors.join(' | '));
  await browser.close();
  console.log(`\n${ok} OK, ${ko} FAIL`); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
