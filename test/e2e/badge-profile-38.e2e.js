/**
 * ⚠️ Mise en page remplacée par #115 (Profil en onglets Aperçu | Badges | Compte) : parcours à jour dans
 * test/e2e/profile-compact-115.e2e.js. Gardé pour l’historique du lot 2 des badges (sélecteurs d’avant #115).
 *
 * Parcours Chromium réels du lot 2 des badges (décision du propriétaire du 05/12/2026), PC 1280×900 et
 * smartphone 390×844, langue FR :
 *  A. Profil → Badges et succès : série de jours (en cours, record, jours actifs, « suivi depuis »), dernier badge,
 *     3 prochains objectifs, catégories avec paliers colorés, paliers suivants repliés puis dépliés.
 *  B. Épingler depuis la fiche d'un badge obtenu : section « Mes badges épinglés », limite de 3, désépingler.
 *  C. Collection : lien secondaire vers Profil → Badges et succès ; aucune erreur console, aucun défilement horizontal.
 *
 * JAMAIS contre la production : serveur de test seulement, par exemple
 *   DB_FILE=test-38.sqlite PORT=3101 node server/index.js
 * puis
 *   DIG_E2E_BASE=http://127.0.0.1:3101 DIG_E2E_DB=<chemin de test-38.sqlite> \
 *   NODE_PATH=<dossier contenant playwright-core> node test/e2e/badge-profile-38.e2e.js
 * Le parcours crée deux comptes jetables et écrit leurs statistiques et badges dans la base de TEST.
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const { execFileSync } = require('child_process');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
const DBF = process.env.DIG_E2E_DB;
if (/:3000\b|lodygames|lodylands/.test(BASE) || !DBF || /\/home\/ubuntu\/Dig\//.test(DBF)) throw new Error('Parcours réservé à un serveur et une base de test.');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const sql = q => execFileSync('sqlite3', [DBF, q], { encoding: 'utf8' }).trim();
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

function seed(userId) {
  const now = new Date().toISOString();
  const stats = { streak_current: 4, streak_best: 6, play_days: 9, manual_blocks: 150, manual_seen: 150, max_depth: 60, 'blocks:pierre': 40, 'blocks:charbon': 12, blocks_total: 52 };
  for (const [k, v] of Object.entries(stats)) sql(`INSERT OR REPLACE INTO badge_player_stats (user_id, stat, value) VALUES (${userId}, '${k}', ${v})`);
  sql(`INSERT OR REPLACE INTO badge_tracking (user_id, season_id, ref_depth, ref_counts, last_day) VALUES (${userId}, NULL, 0, '{}', '${today}')`);
  const earned = ['profondeur_10', 'profondeur_50', 'serie_3', 'manuel_100', 'pierre_10', 'fidele_7', 'famille_minerai_10'];
  earned.forEach((id, i) => sql(`INSERT OR IGNORE INTO player_badges (user_id, badge_id, earned_at, value, notified) VALUES (${userId}, '${id}', '${new Date(Date.now() - (earned.length - i) * 60e3).toISOString()}', 1, 1)`));
  return earned;
}

async function skipTuto(p) {
  const skip = await p.$('#tuto-card button[data-tuto="skip"]');
  if (skip && await skip.isVisible()) { await skip.click(); await p.waitForTimeout(300); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: tag === 'mob' });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0 })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    page.on('dialog', d => d.dismiss());
    const name = `b38p${tag}${Date.now() % 1e6}`;
    const r = await page.request.post(BASE + '/api/register', { data: { username: name, email: `${name}@example.invalid`, password: 'secret123' } });
    const userId = (await r.json()).user.id;
    const earned = seed(userId);

    // ── A. Profil → Badges et succès ──
    await page.goto(BASE);
    const pick = page.locator('.lang-pick-btn[data-lang="fr"]');
    if (await pick.isVisible().catch(() => false)) await pick.click();
    await page.waitForTimeout(800);
    await skipTuto(page);
    await page.click('#btn-account');
    await page.waitForSelector('#badges-panel .badge-streak', { timeout: 8000 });
    const streak = await page.textContent('#badges-panel .badge-streak');
    check(tag, 'série en cours', /Série : 4 jour\(s\) de suite/.test(streak), streak.replace(/\s+/g, ' ').trim());
    check(tag, 'record + jours actifs', /Record : 6/.test(streak) && /Jours actifs : 9/.test(streak));
    check(tag, 'aujourd’hui compté', /Aujourd’hui est compté/.test(streak));
    check(tag, 'suivi depuis', /Série suivie depuis le/.test(streak));
    const count = await page.textContent('#profile-badges');
    // Les statistiques semées donnent aussi « charbon_10 » à la première sauvegarde (attribution serveur normale)
    const owned = sql(`SELECT COUNT(*) FROM player_badges WHERE user_id = ${userId}`);
    check(tag, 'décompte obtenus / total = serveur', new RegExp(`^${owned} / \\d+ obtenus$`).test(count.trim()) && Number(owned) >= earned.length, count);
    const subs = await page.$$eval('#badges-panel .badges-subtitle', els => els.map(e => e.textContent));
    check(tag, 'dernier badge + prochains objectifs', subs.includes('Dernier badge obtenu') && subs.includes('Prochains objectifs'), subs.slice(0, 4).join(' | '));
    check(tag, '3 prochains objectifs', await page.evaluate(() => {
      const t = [...document.querySelectorAll('#badges-panel .badges-subtitle')].find(e => e.textContent === 'Prochains objectifs');
      return t?.nextElementSibling?.querySelectorAll('.badge-card').length === 3;
    }));
    check(tag, 'catégorie Série de jours', subs.some(s => /^Série de jours · 1 \/ 8$/.test(s)), subs.filter(s => /Série/.test(s)).join(','));
    const tiers = await page.$$eval('.badges-cat .badge-card[class*="tier-"]', els => els.length);
    check(tag, 'cartes colorées par palier', tiers > 10, String(tiers));
    // Profondeur : 10, 50 obtenus + 100 (prochain) affichés ; 250/500/1000 repliés
    const depthCat = page.locator('.badges-cat', { hasText: 'Profondeur ·' });
    const before = await depthCat.locator('.badge-card').count();
    check(tag, 'paliers suivants repliés', before === 3, String(before));
    await page.screenshot({ path: `${SHOTS}/t38v2-${tag}-1-profil.png`, fullPage: false });
    await depthCat.locator('.badges-more').click();
    const after = await page.locator('.badges-cat', { hasText: 'Profondeur ·' }).locator('.badge-card').count();
    check(tag, 'paliers suivants dépliés', after === 6, String(after));
    check(tag, 'bouton replier', /Masquer/.test(await page.locator('.badges-cat', { hasText: 'Profondeur ·' }).locator('.badges-more').textContent()));

    // ── B. Épingler ──
    const pinOne = async id => {
      await page.locator(`.badges-cat .badge-card[data-badge="${id}"]`).click();
      await page.waitForSelector('#find-modal:not([hidden]) .fm-action');
      const label = await page.textContent('#find-modal .fm-action');
      const disabled = await page.locator('#find-modal .fm-action').isDisabled();
      if (!disabled) {
        await page.click('#find-modal .fm-action');
        await page.waitForFunction(() => document.getElementById('find-modal').hidden);
        await page.waitForTimeout(400);
      } else await page.keyboard.press('Escape');
      return { label, disabled };
    };
    const p1 = await pinOne('serie_3');
    check(tag, 'fiche : bouton Épingler', /Épingler dans mon profil/.test(p1.label), p1.label);
    await pinOne('manuel_100'); await pinOne('profondeur_50');
    const pinnedTitle = await page.$$eval('#badges-panel .badges-subtitle', els => els.map(e => e.textContent).find(t => /épinglés/.test(t)) || '');
    check(tag, 'section épinglés 3/3', pinnedTitle === 'Mes badges épinglés (3/3)', pinnedTitle);
    const p4 = await pinOne('pierre_10');
    check(tag, 'limite de 3 : bouton désactivé et expliqué', p4.disabled && /Trois badges épinglés au plus/.test(p4.label), p4.label);
    check(tag, 'serveur : 3 épinglés', sql(`SELECT COUNT(*) FROM player_badges WHERE user_id = ${userId} AND pinned_at IS NOT NULL`) === '3');
    const p5 = await pinOne('serie_3');
    check(tag, 'désépingler', /Retirer/.test(p5.label) && sql(`SELECT COUNT(*) FROM player_badges WHERE user_id = ${userId} AND pinned_at IS NOT NULL`) === '2');
    const locked = page.locator('.badges-cat .badge-card[data-badge="serie_7"]');
    await locked.click();
    check(tag, 'badge non obtenu : pas de bouton Épingler', await page.locator('#find-modal .fm-action').count() === 0);
    await page.keyboard.press('Escape');
    const hscroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(tag, 'pas de défilement horizontal', hscroll <= 0, String(hscroll));
    await page.locator('#profile-badges-section').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/t38v2-${tag}-2-epingles.png`, fullPage: false });

    // ── C. Collection → lien secondaire ──
    await page.click('#btn-profile-back');
    await skipTuto(page);
    await page.click('.nav-btn[data-view="collection"]');
    await skipTuto(page);
    check(tag, 'Collection : plus de panneau complet', await page.locator('#view-collection #badges-panel').count() === 0);
    const link = page.locator('#btn-collection-badges');
    await link.evaluate(e => e.scrollIntoView({ block: 'center' }));
    check(tag, 'Collection : lien vers le Profil', /Voir mes badges et succès dans le Profil/.test(await link.textContent()));
    await link.click();
    await page.waitForSelector('#view-profile:not(.hidden) #badges-panel .badge-card');
    check(tag, 'lien → Profil, section badges', await page.isVisible('#profile-badges-section'));
    await page.click('#btn-profile-back');
    check(tag, 'Retour → Collection', await page.isVisible('#view-collection'));
    check(tag, 'aucune erreur console', errors.length === 0, errors.join(' / '));
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  const failed = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - failed}/${results.length} contrôles réussis`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
