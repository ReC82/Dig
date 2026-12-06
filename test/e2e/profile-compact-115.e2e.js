/**
 * #115 — Profil compact, parcours Chromium réels (390×844, 320×640, 1280×900), FR puis NL :
 *  A. Aperçu : sélecteur Aperçu | Badges | Compte en haut, ≤ 6 cases, carte courte des badges (n / total,
 *     3 épinglés, UN prochain objectif), « Toutes mes statistiques » en fiche, hauteur mesurée.
 *  B. Badges : vue dédiée, catégories repliées (aucune carte au départ), filtres Obtenus / En cours / Tous,
 *     recherche, dépliage ; retour navigateur (Android) → Aperçu, défilement et focus restaurés.
 *  C. Compte : lignes visibles sans défiler, sous-vue Parrainage (Copier), Échap → liste, Confidentialité en fiche.
 *  D. Collection → « Voir mes badges » ouvre l'onglet Badges ; aucune erreur console ; pas de défilement horizontal.
 *  E. Invité : Aperçu sans carte badges, Compte = connexion + confidentialité.
 *
 * JAMAIS contre la production : serveur de test seulement, par exemple
 *   DB_FILE=test-115.sqlite PORT=3115 node server/index.js
 * puis
 *   DIG_E2E_BASE=http://127.0.0.1:3115 DIG_E2E_DB=<chemin de test-115.sqlite> \
 *   NODE_PATH=<dossier contenant playwright-core> node test/e2e/profile-compact-115.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const { execFileSync } = require('child_process');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3115';
const DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Parcours réservé à un serveur et une base de test.');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const sql = q => execFileSync('sqlite3', [DBF, q], { encoding: 'utf8' }).trim();
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

function seed(userId, nEarned) {
  const stats = { streak_current: 1, streak_best: 1, play_days: 5, manual_blocks: 1234, manual_seen: 1234, max_depth: 441, 'blocks:pierre': 40, blocks_total: 52 };
  for (const [k, v] of Object.entries(stats)) sql(`INSERT OR REPLACE INTO badge_player_stats (user_id, stat, value) VALUES (${userId}, '${k}', ${v})`);
  sql(`INSERT OR REPLACE INTO badge_tracking (user_id, season_id, ref_depth, ref_counts, last_day) VALUES (${userId}, NULL, 0, '{}', '${today}')`);
  const ids = sql("SELECT id FROM badges WHERE status = 'active' ORDER BY id").split('\n').slice(0, nEarned);
  ids.forEach((id, i) => sql(`INSERT OR IGNORE INTO player_badges (user_id, badge_id, earned_at, value, notified, pinned_at) VALUES (${userId}, '${id}', '${new Date(Date.now() - (ids.length - i) * 60e3).toISOString()}', 1, 1, ${i < 3 ? `'${new Date().toISOString()}'` : 'NULL'})`));
  return ids;
}

async function skipTuto(p) {
  const skip = await p.$('#tuto-card button[data-tuto="skip"]');
  if (skip && await skip.isVisible()) { await skip.click(); await p.waitForTimeout(300); }
}
const noHScroll = p => p.evaluate(() => { const v = document.getElementById('view-profile'); return v.scrollWidth <= v.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; });
const inViewport = (p, sel) => p.evaluate(s => { const r = document.querySelector(s)?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight; }, sel);

(async () => {
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag, lang] of [[390, 844, 'mob', 'fr'], [320, 640, 'm320', 'nl'], [1280, 900, 'pc', 'fr']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: tag !== 'pc' });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); }, lang);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    page.on('dialog', d => d.dismiss());
    const name = `p115${tag}${Date.now() % 1e6}`;
    const r = await page.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
    const userId = (await r.json()).user.id;
    seed(userId, 26);

    await page.goto(BASE);
    await page.waitForTimeout(900);
    await skipTuto(page);
    // ── A. Aperçu ──
    await page.click('#btn-account');
    await page.waitForSelector('#badges-summary .bsum-count', { timeout: 8000 });
    await page.waitForTimeout(300);
    check(tag, 'onglets en haut', await page.$$eval('#profile-tabs [role="tab"]', els => els.length) === 3 && await inViewport(page, '#prof-tab-account'));
    check(tag, 'pas de titre « Profil » doublé', !(await page.$('#view-profile .view-title-bar')));
    check(tag, '≤ 6 cases', (await page.$$('#prof-panel .profile-stat')).length <= 6);
    const sum = (await page.textContent('#badges-summary')).replace(/\s+/g, ' ');
    const total = sql(`SELECT COUNT(*) FROM badges WHERE status IN ('active','archived')`);
    check(tag, 'carte badges : décompte', /\b(2[6-9]|3\d) \/ \d+ (badges)\b/.test(sum), sum.slice(0, 80));
    check(tag, 'carte badges : 3 épinglés', (await page.$$('#badges-summary .badge-mini')).length === 3);
    check(tag, 'carte badges : UN prochain objectif', (await page.$$('#badges-summary .bsum-next')).length === 1);
    check(tag, 'aucune carte de badge complète dans l’Aperçu', (await page.$$('#prof-panel .badge-card')).length === 0);
    check(tag, 'aucune carte parrainage/Discord dans l’Aperçu', !(await page.$('#referral-card, #discord-card')));
    const manual = (await page.textContent('#prof-manual')).replace(/\s+/g, ' ');
    check(tag, 'blocs à la main validés (serveur)', /1[\s ., ]?234/.test(manual), manual);
    const height = await page.evaluate(() => document.getElementById('view-profile').scrollHeight);
    check(tag, `hauteur Aperçu ${height}px (${(height / h).toFixed(1)} écran)`, height < h * 2.2);
    check(tag, 'pas de défilement horizontal (Aperçu)', await noHScroll(page));
    await page.screenshot({ path: `${SHOTS}/p115-${tag}-overview.png`, fullPage: false });
    await page.click('#btn-profile-stats');
    await page.waitForSelector('#find-modal:not([hidden])');
    const st = (await page.textContent('#find-modal-extra')).replace(/\s+/g, ' ');
    check(tag, 'toutes les stats : cycle quotidien + série de minage distincts', lang === 'fr' ? /Récompense quotidienne : —/.test(st) && /Série de minage : 1 jour/.test(st) : /Dagelijkse beloning/.test(st) && /Graafreeks/.test(st), st.slice(0, 160));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/p115-${tag}-stats.png` });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    check(tag, 'fiche stats refermée, focus revenu', await page.evaluate(() => document.activeElement?.id) === 'btn-profile-stats');

    // ── B. Badges ──
    await page.evaluate(() => { const v = document.getElementById('view-profile'); v.scrollTop = Math.min(120, v.scrollHeight - v.clientHeight); });
    const scrollBefore = await page.evaluate(() => document.getElementById('view-profile').scrollTop);
    await page.evaluate(() => document.getElementById('btn-profile-badges').click());   // sans défilement automatique
    await page.waitForSelector('#badges-panel .bcat-head');
    check(tag, 'Badges : catégories repliées, aucune carte', (await page.$$('#badges-panel .badge-card')).length === (await page.$$('#badges-panel .badges-grid .badge-card')).length
      && (await page.$$('#badges-panel .badges-cat .badge-card')).length === 0);
    check(tag, 'Badges : 3 épinglés en tête', (await page.$$('#badges-panel > .badges-grid .badge-card')).length === 3);
    await page.screenshot({ path: `${SHOTS}/p115-${tag}-badges.png` });
    await page.click('#badges-panel .bcat-head >> nth=1');
    await page.waitForTimeout(200);
    check(tag, 'catégorie dépliée', (await page.$$('#badges-panel .badges-cat .badge-card')).length > 0
      && await page.evaluate(() => document.activeElement?.classList.contains('bcat-head')));
    await page.click('[data-badges-filter="progress"]');
    await page.waitForTimeout(200);
    check(tag, 'filtre En cours : aucun obtenu', (await page.$$('#badges-panel .badge-card.earned')).length === 0);
    await page.click('[data-badges-filter="earned"]');
    await page.waitForTimeout(200);
    check(tag, 'filtre Obtenus : uniquement obtenus', (await page.$$('#badges-panel .badge-card:not(.earned)')).length === 0);
    await page.click('[data-badges-filter="all"]');
    await page.fill('#badges-search', 'zzzz-introuvable');
    await page.waitForTimeout(450);
    check(tag, 'recherche sans résultat', (await page.$$('#badges-panel .badge-card')).length === 0 && await page.evaluate(() => document.activeElement?.id) === 'badges-search');
    await page.fill('#badges-search', '');
    await page.waitForTimeout(450);
    check(tag, 'pas de défilement horizontal (Badges)', await noHScroll(page));
    await page.goBack();
    await page.waitForTimeout(400);
    check(tag, 'retour navigateur → Aperçu', await page.getAttribute('#prof-tab-overview', 'aria-selected') === 'true' && await page.isVisible('#view-profile'));
    const scrollAfter = await page.evaluate(() => document.getElementById('view-profile').scrollTop);
    check(tag, 'défilement restauré', Math.abs(scrollAfter - scrollBefore) < 4, `${scrollBefore} → ${scrollAfter}`);
    check(tag, 'focus restauré sur « Voir mes badges »', await page.evaluate(() => document.activeElement?.id) === 'btn-profile-badges');

    // ── C. Compte ──
    await page.click('#prof-tab-account');
    await page.waitForTimeout(300);
    for (const id of ['prof-row-discord', 'prof-row-referral', 'prof-row-settings', 'prof-row-privacy']) check(tag, `${id} visible sans défiler`, await inViewport(page, `#${id}`));
    await page.screenshot({ path: `${SHOTS}/p115-${tag}-account.png` });
    await page.click('#prof-row-referral');
    await page.waitForSelector('#referral-card');
    await page.waitForTimeout(400);
    check(tag, 'sous-vue parrainage : lien + Copier', await page.isVisible('#referral-card') && (await page.$('#btn-referral-copy')) !== null || /ferm|gesloten/i.test(await page.textContent('#referral-card')));
    await page.screenshot({ path: `${SHOTS}/p115-${tag}-referral.png` });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check(tag, 'Échap → liste Compte, focus sur la ligne', !(await page.$('#referral-card')) && await page.evaluate(() => document.activeElement?.id) === 'prof-row-referral');
    await page.click('#prof-row-discord');
    await page.waitForSelector('#discord-card');
    await page.goBack();
    await page.waitForTimeout(300);
    check(tag, 'retour navigateur : sous-vue → Compte', !(await page.$('#discord-card')) && await page.getAttribute('#prof-tab-account', 'aria-selected') === 'true');
    await page.goBack();
    await page.waitForTimeout(300);
    check(tag, 'retour navigateur : Compte → Aperçu', await page.getAttribute('#prof-tab-overview', 'aria-selected') === 'true');
    await page.click('#prof-tab-account');
    await page.click('#prof-row-privacy');
    await page.waitForSelector('#find-modal:not([hidden])');
    check(tag, 'confidentialité en fiche', /Public|Openbaar/.test(await page.textContent('#find-modal')));
    await page.keyboard.press('Escape');

    // ── D. Collection → Badges ──
    await page.click('#btn-profile-back');
    await page.waitForTimeout(300);
    await page.click('.nav-btn[data-view="collection"]');
    await page.waitForTimeout(400);
    await page.click('#btn-collection-badges');
    await page.waitForSelector('#badges-panel .bcat-head');
    check(tag, 'Collection → onglet Badges', await page.getAttribute('#prof-tab-badges', 'aria-selected') === 'true');
    await page.click('#btn-profile-back');
    await page.waitForTimeout(300);
    check(tag, 'Retour → Collection', await page.isVisible('#view-collection'));
    check(tag, 'aucune erreur console', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // ── E. Invité ──
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  await page.goto(BASE);
  await page.waitForTimeout(900);
  await skipTuto(page);
  await page.click('#btn-account');
  await page.waitForTimeout(300);
  check('guest', 'Aperçu invité : connexion proposée, pas de carte badges', await page.isVisible('.profile-guest') && !(await page.$('#badges-summary')));
  await page.click('#prof-tab-account');
  check('guest', 'Compte invité : connexion + confidentialité', (await page.$$('#prof-panel .prof-row')).length === 2);
  await page.click('#prof-tab-badges');
  check('guest', 'Badges invité : invitation à se connecter', /Connecte-toi/.test(await page.textContent('#prof-panel')));
  await page.screenshot({ path: `${SHOTS}/p115-guest-overview.png` });
  check('guest', 'aucune erreur', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(results.join('\n'));
  if (results.some(l => l.startsWith('FAIL'))) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
