/**
 * #117 — Onglet Saison compact, parcours Chromium réels :
 *  A. 1er écran : titre court (plus de « SAISON — SAISON »), « Fin dans … », onglets, rang + ligue, classement
 *     et ligne des points visibles sans défiler ; hauteur mesurée ; pas de défilement horizontal.
 *  B. Classement : 100 participants, « Voir les 50 suivants », ma ligne au-delà ; fiche publique #107 au toucher.
 *  C. Récompenses : crédités ≠ estimation, « Cadeaux à venir », aucun guide de boutique ; retour navigateur → Classement.
 *  D. Historique : une ligne par saison, groupes par année, détail (podium + mon résultat) au toucher,
 *     deux saisons « 44 » distinctes ; « Comprendre les saisons » en sous-vue (Échap / retour).
 *  E. « Voir la collection » ouvre Collection → Semaine. Aucune erreur console.
 * Tailles : 390×844 FR, 320×640 NL, 360×780 ES, 430×932 EN, 1280×900 FR ; invité 390×844.
 *
 * JAMAIS contre la production : serveur de test seulement, par exemple
 *   DB_FILE=test-117.sqlite PORT=3217 node server/index.js
 * puis
 *   DIG_E2E_BASE=http://127.0.0.1:3217 DIG_E2E_DB=<chemin de test-117.sqlite> \
 *   NODE_PATH=<dossier contenant playwright-core> node test/e2e/season-compact-117.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const { execFileSync } = require('child_process');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3217';
const DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Parcours réservé à un serveur et une base de test.');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const sql = q => execFileSync('sqlite3', [DBF, q], { encoding: 'utf8' }).trim();

/** 100 participants dans la saison active ; deux saisons « 44 » closes et figées, une saison 2025. */
function seedWorld() {
  if (sql("SELECT COUNT(*) FROM users WHERE username LIKE 'e117_%'") !== '0') return;
  const sid = sql("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1");
  for (let i = 1; i <= 100; i++) {
    const uid = sql(`INSERT INTO users (username, password_hash) VALUES ('e117_${i}', 'x') RETURNING id`);
    sql(`INSERT INTO season_rankings (season_id, user_id, max_depth, reported_max_depth, manual_blocks, effective_manual_blocks, is_active, manual_blocks_reached_at)
         VALUES (${sid}, ${uid}, ${10 + i}, ${10 + i}, ${5000 - i * 40}, ${5000 - i * 40}, 1, '2026-12-01 10:00:${String(i % 60).padStart(2, '0')}')`);
  }
  const mk = (name, a, b) => sql(`INSERT INTO seasons (name, start_at, end_at, status) VALUES ('${name}', '${a}', '${b}', 'closed') RETURNING id`);
  const s44 = mk('Saison 44-2026', '2026-10-26 00:00:00', '2026-10-30 15:45:00');
  const s44b = mk('Saison 44-2026 · 2', '2026-10-30 15:45:01', '2026-11-01 23:59:59');
  mk('Saison 52-2025', '2025-12-22 00:00:00', '2025-12-28 23:59:59');
  for (let i = 1; i <= 3; i++) {
    const uid = sql(`SELECT id FROM users WHERE username = 'e117_${i}'`);
    sql(`INSERT INTO season_rankings (season_id, user_id, max_depth, reported_max_depth, manual_blocks, effective_manual_blocks, is_active, manual_blocks_reached_at)
         VALUES (${s44}, ${uid}, 50, 50, ${300 - i * 10}, ${300 - i * 10}, 1, '2026-10-27 10:00:00')`);
  }
  // Instantané immuable via le vrai module (même code que la clôture)
  execFileSync(process.execPath, ['-e', `process.env.DB_FILE=${JSON.stringify(DBF)};const db=require('./server/db');db.initDb();require('./server/standings').freezeSeasonStandings(${s44},{source:'backfill'});`], { cwd: require('path').join(__dirname, '..', '..') });
  return { sid, s44, s44b };
}

async function skipTuto(p) {
  const skip = await p.$('#tuto-card button[data-tuto="skip"]');
  if (skip && await skip.isVisible()) { await skip.click(); await p.waitForTimeout(300); }
}
const noHScroll = p => p.evaluate(() => { const v = document.getElementById('view-season'); return v.scrollWidth <= v.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
const visibleNoScroll = (p, sel) => p.evaluate(s => {
  const el = document.querySelector(s); if (!el) return false;
  const r = el.getBoundingClientRect(); const nav = document.querySelector('.bottom-nav, nav.nav, #bottom-nav')?.getBoundingClientRect();
  const limit = nav && nav.top > 0 ? nav.top : innerHeight;
  return r.top >= 0 && r.bottom <= limit + 1 && document.getElementById('view-season').scrollTop === 0;
}, sel);

(async () => {
  seedWorld();
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  const sizes = [[390, 844, 'mob', 'fr'], [320, 640, 'm320', 'nl'], [360, 780, 'm360', 'es'], [430, 932, 'm430', 'en'], [1280, 900, 'pc', 'fr'], [390, 844, 'guest', 'fr']];
  for (const [w, h, tag, lang] of sizes) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: tag !== 'pc' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); }, lang);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    page.on('dialog', d => d.dismiss());
    const guest = tag === 'guest';
    if (!guest) {
      const name = `p117${tag}${Date.now() % 1e6}`;
      const r = await page.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
      const uid = (await r.json()).user.id;
      const sid = sql("SELECT id FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1");
      // Joueur classé loin (au-delà des 50 premiers) sauf sur PC (dans le top 3)
      const blocks = tag === 'pc' ? 4990 : 100;
      sql(`INSERT OR REPLACE INTO season_rankings (season_id, user_id, max_depth, reported_max_depth, manual_blocks, effective_manual_blocks, is_active, manual_blocks_reached_at)
           VALUES (${sid}, ${uid}, 77, 77, ${blocks}, ${blocks}, 1, '2026-12-02 10:00:00')`);
      const s44 = sql("SELECT id FROM seasons WHERE name = 'Saison 44-2026'");
      sql(`INSERT OR IGNORE INTO season_rankings (season_id, user_id, max_depth, reported_max_depth, manual_blocks, effective_manual_blocks, is_active) VALUES (${s44}, ${uid}, 5, 5, 1, 1, 1)`);
    }
    await page.goto(BASE + '/');
    await page.waitForTimeout(1200);
    await skipTuto(page);
    await page.click('.nav-btn[data-view="season"]');
    await page.waitForSelector('#season-tabs', { timeout: 8000 });
    await page.waitForSelector('#season-lb-body .lb-row-btn', { timeout: 8000 });
    await page.waitForTimeout(800);

    // A. Premier écran
    const title = await page.textContent('.season-title');
    check(tag, 'titre court sans « Saison — Saison »', !/—/.test(title) && /\d/.test(title), title.trim());
    check(tag, 'onglets : 3 touches, Classement sélectionné', await page.$$eval('#season-tabs [role="tab"]', b => b.length === 3 && b[0].getAttribute('aria-selected') === 'true'));
    check(tag, 'un seul panneau dans le DOM', await page.$$eval('#view-season [role="tabpanel"]', p => p.length === 1));
    check(tag, 'premier joueur visible sans défiler', await visibleNoScroll(page, '#season-lb-body .lb-row-btn'));
    if (!guest) {
      const rt = await page.textContent('.season-rank-title');
      check(tag, 'rang « #n/total » sur une ligne', /#\d+\s*\/\s*\d+/.test(rt), rt.trim());
      check(tag, 'rang visible sans défiler', await visibleNoScroll(page, '.season-rank-title'));
      await page.waitForSelector('.season-pts-line strong', { timeout: 8000 }).catch(() => {});
      check(tag, 'ligne des points visible sans défiler', await visibleNoScroll(page, '.season-pts-line'));
    }
    const height = await page.$eval('#view-season', v => v.scrollHeight);
    check(tag, `hauteur de la vue mesurée (${height} px, ${(height / h).toFixed(1)} écran)`, height > 0);
    check(tag, 'pas de défilement horizontal', await noHScroll(page));
    check(tag, 'aucun guide de boutique ni « Crédit réel actif »', !(await page.$('#view-season .shop-guide')) && !/Crédit réel actif/.test(await page.textContent('#view-season')));
    await page.screenshot({ path: `${SHOTS}/s117-${tag}-ranking.png` });

    // B. Pagination et ma ligne
    const rows0 = await page.$$eval('#season-lb-body .lb-row-btn', r => r.length);
    if (!guest && tag !== 'pc') check(tag, 'ma ligne ajoutée au-delà des 50 premiers', !!(await page.$('#season-lb-body .lb-gap')) && !!(await page.$('#season-lb-body .lb-row-me')));
    const more = await page.$('[data-season-lb-more]');
    check(tag, 'bouton « suivants » présent', !!more);
    check(tag, 'top 10 d\'abord (pas un simple podium)', rows0 >= 10 && rows0 <= 11, `${rows0} lignes`);
    if (more) {
      await more.click();
      await page.waitForFunction(n => document.querySelectorAll('#season-lb-body .lb-row-btn').length > n, rows0, { timeout: 8000 }).catch(() => {});
      const rows1 = await page.$$eval('#season-lb-body .lb-row-btn', r => r.length);
      check(tag, 'page suivante chargée', rows1 > rows0, `${rows0} → ${rows1}`);
    }
    if (tag === 'mob') {
      await page.click('#season-lb-body .lb-row-btn');
      await page.waitForFunction(() => !document.getElementById('player-modal').hidden, null, { timeout: 5000 }).catch(() => {});
      check(tag, 'fiche publique #107 au toucher', await page.evaluate(() => !document.getElementById('player-modal').hidden));
      await page.click('#btn-player-modal-close');
      await page.waitForTimeout(300);
      check(tag, 'fiche refermée', await page.evaluate(() => document.getElementById('player-modal').hidden));
    }

    // C. Récompenses
    if (!guest) {
      await page.evaluate(() => { document.getElementById('view-season').scrollTop = 0; });
      await page.waitForSelector('[data-season-tab-go="rewards"] strong', { timeout: 8000 }).catch(() => {});
      const line = await page.textContent('[data-season-tab-go="rewards"]').catch(() => '');
      check(tag, 'ligne des points courte', /\d/.test(line), line.trim());
      await page.click('[data-season-tab-go="rewards"]');
      await page.waitForSelector('.season-pts-card', { timeout: 8000 }).catch(() => {});
      check(tag, 'Récompenses sélectionné', await page.$eval('#season-tab-rewards', b => b.getAttribute('aria-selected') === 'true'));
      check(tag, 'crédités et estimation séparés', (await page.$$('.season-pts-cell')).length === 2);
      check(tag, 'cadeaux à venir (catalogue vide), pas de carte boutique', !!(await page.$('.season-gifts-soon')) && !(await page.$('#season-shop')));
      check(tag, 'classement absent du DOM', !(await page.$('#season-lb-body')));
      await page.screenshot({ path: `${SHOTS}/s117-${tag}-rewards.png` });
      await page.goBack();
      await page.waitForTimeout(400);
      check(tag, 'retour navigateur → Classement', await page.$eval('#season-tab-ranking', b => b.getAttribute('aria-selected') === 'true') && !!(await page.$('#season-lb-body')));
      check(tag, 'toujours sur l\'onglet Saison', await page.evaluate(() => !document.getElementById('view-season').classList.contains('hidden')));
    }

    // D. Historique
    await page.click('#season-tab-history');
    await page.waitForSelector('.season-arch-row', { timeout: 8000 }).catch(() => {});
    const arch = await page.$$eval('.season-arch-row', r => r.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
    check(tag, 'une ligne par saison close', arch.length >= 3, `${arch.length} saisons`);
    check(tag, 'deux saisons « 44 » distinctes', arch.filter(x => /44/.test(x)).length === 2, arch.filter(x => /44/.test(x)).join(' | '));
    check(tag, 'groupes par année (2026 ouvert, 2025 replié)', await page.evaluate(() => {
      const y = [...document.querySelectorAll('.season-year')]; return y.length >= 2 && y[0].open && !y[y.length - 1].open;
    }));
    const s44 = sql("SELECT id FROM seasons WHERE name = 'Saison 44-2026'");
    await page.click(`.season-arch-row[data-season-arch="${s44}"]`);
    await page.waitForSelector(`#season-arch-${s44} .last-podium`, { timeout: 8000 }).catch(() => {});
    check(tag, 'détail au toucher : podium figé', !!(await page.$(`#season-arch-${s44} .last-podium`)));
    // Instantané figé avant l'inscription de ce compte : « pas participé » (aucune place inventée)
    if (!guest) check(tag, 'détail : ma ligne officielle (ou absence) affichée', (await page.textContent(`#season-arch-${s44} .last-mine`).catch(() => '')).trim().length > 0);
    await page.screenshot({ path: `${SHOTS}/s117-${tag}-history.png`, fullPage: false });
    await page.click('#season-tab-ranking');
    await page.waitForSelector('#season-lb-body', { timeout: 8000 });

    // Règles en sous-vue
    await page.click('[data-season-sub="rules"]');
    await page.waitForSelector('.season-rules-title', { timeout: 5000 }).catch(() => {});
    const rules = await page.textContent('#season-panel');
    check(tag, 'Comprendre les saisons : 4 sections', (await page.$$('.season-rules-sec')).length === 4);
    check(tag, 'plafond de gemmes réel affiché', /100/.test(rules));
    await page.screenshot({ path: `${SHOTS}/s117-${tag}-rules.png` });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check(tag, 'Échap : retour au classement, focus sur la ligne Règles', await page.evaluate(() => document.activeElement?.id === 'season-rules-row'));

    // E. Lien collection (si la saison en publie une)
    const col = await page.$('[data-season-collection]');
    if (col) {
      await col.click();
      await page.waitForTimeout(500);
      check(tag, 'Voir la collection → Collection · Semaine', await page.evaluate(() => !document.getElementById('view-collection').classList.contains('hidden')
        && document.getElementById('coll-tab-week')?.getAttribute('aria-selected') === 'true'));
    }
    check(tag, 'aucune erreur console', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  const fails = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} contrôles réussis`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log(results.join('\n')); process.exit(1); });
