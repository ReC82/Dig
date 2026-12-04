/**
 * Lecture propriétaire #67 du 10/11 — « Actuelle en jeu » des pictogrammes d'interface = ce que le jeu dessine
 * réellement sans image appliquée (source de vérité), et non l'emoji du registre :
 *  1. boutons ronds de l'en-tête (aide, profil, paramètres, actualités) : le dessin vectoriel de public/index.html ;
 *  2. emblème « Thème de la semaine » : l'icône du thème en cours (identique à celle du jeu, /api/season) ;
 *  3. cibles en stockage seul (logo, blocs_mines) : « Pas en jeu », avec ce que le jeu affiche à la place ;
 *  4. pictogramme emoji ordinaire : inchangé ; image appliquée : « image appliquée ».
 * Aucun appel IA. Hors `npm test`. Serveur de test (copie de la base de production possible) :
 *   PW=/chemin/node_modules/playwright-core BASE=http://127.0.0.1:3101 ADMIN=<secret> SHOTS=/tmp/dossier \
 *   node test/e2e/ui-origin-67f.e2e.js
 * Retire l'image de ui:actualites SUR LE SERVEUR DE TEST (journal en ajout seul) pour vérifier le dessin vectoriel.
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const { admOpenTab } = require('./_admin-nav');

const BASE = process.env.BASE;
const ADMIN = process.env.ADMIN;
const SHOTS = process.env.SHOTS || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const H = { Authorization: `Bearer ${ADMIN}`, 'Content-Type': 'application/json' };
const api = async (p, method = 'GET', body) => (await fetch(`${BASE}${p}`, { method, headers: H, body: body ? JSON.stringify(body) : undefined })).json();
const log = (...a) => console.log('✓', ...a);

async function sheet(page, key) {
  await page.evaluate(k => icOpen(k), key);
  await page.waitForFunction(k => document.querySelector('#ic-sheet')?.offsetParent && document.querySelector('#ic-sheet .ic-compare figcaption'), key);
  await page.waitForTimeout(300);
  const fig = page.locator('#ic-sheet .ic-compare .ic-fig').first();
  return { cap: await fig.locator('figcaption').textContent(), svg: await fig.locator('svg.ic-origin-svg').count(),
    img: await fig.locator('img').count(), text: (await fig.locator('.ic-thumb').textContent()).trim() };
}

(async () => {
  const exe = require('fs').readdirSync(`${process.env.HOME}/.cache/ms-playwright`).filter(d => d.startsWith('chromium-')).sort().pop();
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  const calls0 = (await api('/api/admin/icons')).calls?.length ?? 0;
  // Serveur de test : ui:actualites revient au pictogramme d'origine (aucune image supprimée)
  const rv = await api('/api/admin/icons/targets/ui:actualites/apply', 'POST', { sha: null, live: true });
  assert.ok(!rv.error || /déjà affiché/.test(rv.error), rv.error);
  const season = await (await fetch(`${BASE}/api/seasons/current`)).json().catch(() => ({}));
  const gameTheme = season?.theme?.icon ?? season?.season?.theme?.icon ?? null;

  for (const [tag, viewport] of [['pc', { width: 1280, height: 900 }], ['390', { width: 390, height: 844 }]]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(`${BASE}/admin/`);
    await page.fill('#secret-input', ADMIN);
    await page.click('#secret-btn');
    await admOpenTab(page, 'icons');

    let s = await sheet(page, 'ui:actualites');
    assert.match(s.cap, /^Actuelle en jeu : le dessin vectoriel d'origine du jeu \(aucune image appliquée\)/, s.cap);
    assert.strictEqual(s.svg, 1, 'dessin vectoriel de la cloche affiché');
    const box = await page.locator('#ic-sheet .ic-compare .ic-fig svg.ic-origin-svg').first().boundingBox();
    assert.ok(box && box.width >= 60 && box.height >= 60, `dessin vectoriel visible (${JSON.stringify(box)})`);
    assert.ok(!s.text.includes('🔔'), 'pas l\'emoji du registre');
    assert.match(await page.locator('#ic-sheet').textContent(), /Revenir|Appliquer|Proposer|Générer|Téléverser/);
    await page.screenshot({ path: `${SHOTS}/67f-${tag}-actualites.png`, fullPage: false });
    log(`${tag} : ui:actualites sans image → dessin vectoriel du jeu`);

    s = await sheet(page, 'ui:aide');
    assert.match(s.cap, /^Actuelle en jeu \(image appliquée\)/, s.cap);
    assert.strictEqual(s.img, 1);
    log(`${tag} : ui:aide (image appliquée en production) → « image appliquée »`);

    s = await sheet(page, 'ui:saison_theme');
    if (gameTheme) {
      assert.ok(s.cap.includes(gameTheme) && s.text === gameTheme, `${s.cap} / ${s.text} ≠ ${gameTheme}`);
      assert.ok(!s.cap.includes('🏮') || gameTheme === '🏮');
    }
    await page.screenshot({ path: `${SHOTS}/67f-${tag}-theme.png`, fullPage: false });
    log(`${tag} : ui:saison_theme → ${s.cap} (jeu : ${gameTheme})`);

    s = await sheet(page, 'ui:blocs_mines');
    assert.match(s.cap, /^Pas en jeu : le jeu affiche le texte seul « Blocs manuels », sans pictogramme/, s.cap);
    assert.strictEqual(s.text, 'non affiché');
    log(`${tag} : ui:blocs_mines → ${s.cap}`);

    s = await sheet(page, 'ui:logo');
    assert.match(s.cap, /^Pas en jeu : le jeu affiche le logo DIG!/, s.cap);
    log(`${tag} : ui:logo → ${s.cap}`);

    s = await sheet(page, 'ui:info');
    assert.match(s.cap, /^Actuelle en jeu : le pictogramme d'origine ℹ️ \(aucune image appliquée\)/, s.cap);
    log(`${tag} : ui:info → ${s.cap}`);

    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(over <= 1, `débordement horizontal ${over}px`);
    assert.deepStrictEqual(errors, []);
    await page.close();
  }
  assert.strictEqual((await api('/api/admin/icons')).calls?.length ?? 0, calls0, 'aucun appel IA');
  log('aucun appel IA');
  await browser.close();
})().catch(e => { console.error('✗', e.message); process.exit(1); });
