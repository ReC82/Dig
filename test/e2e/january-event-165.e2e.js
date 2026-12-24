/**
 * Essai navigateur #165 — « Janvier, la mine remonte le temps » vu par un joueur (320×640, 390×844, 1280×900).
 *
 * La réponse `/api/events` est celle du VRAI serveur (monthlyEvents.publicView) calculée sur une COPIE de la base de
 * test où l'événement est planifié et ses images publiées, avec 6 souvenirs trouvés le 15/01/2027 (préparation :
 * PREP=1, voir plus bas) — rien n'est planifié ni publié sur la base du serveur de test ni en production.
 * Vérifie : carte de l'événement (31 cartes : 6 trouvées illustrées, 25 « ? » avec rareté seule), fiche d'un souvenir
 * trouvé (image, histoire, « Pourquoi cet objet ? », date historique, source https dans un nouvel onglet), fiche
 * d'un « ? » sans aucune donnée cachée, aucun débordement horizontal, 0 erreur JS. Hors `npm test`.
 *
 *   1) DB_FILE=/abs/copie.sqlite PREP=/abs/events.json node test/e2e/january-event-165.e2e.js   (prépare la réponse)
 *   2) PW=…/playwright-core CHROME=…/chrome BASE=http://127.0.0.1:3101 EVENTS=/abs/events.json OUT=<dossier> node test/e2e/january-event-165.e2e.js
 */
'use strict';

const assert = require('node:assert');
const fs = require('fs');
const ID = 'janvier_histoire_2027';
const FOUND = ['jan27_01_euro_tout_neuf', 'jan27_09_lampe_davy', 'jan27_10_ticket_metro', 'jan27_14_galet_titan', 'jan27_23_hublot_trieste', 'jan27_24_pepite_marshall'];

if (process.env.PREP) {
  if (!process.env.DB_FILE || /\/home\/ubuntu\/Dig\//.test(process.env.DB_FILE)) throw new Error('DB_FILE : copie de base de TEST obligatoire.');
  const db = require('../../server/db');
  db.initDb();
  const ev = require('../../server/monthlyEvents');
  ev.init();
  ev.publishImages(ID);
  db.getDb().prepare("UPDATE monthly_events SET status = 'scheduled' WHERE id = ?").run(ID);   // copie jetable seulement
  const uid = db.getDb().prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(`e2e165_${Date.now() % 1e6}`, 'x').lastInsertRowid;
  FOUND.forEach((it, k) => db.getDb().prepare('INSERT INTO monthly_event_finds (user_id, event_id, item_id, found_at) VALUES (?, ?, ?, ?)')
    .run(uid, ID, it, `2027-01-${String(2 + k * 2).padStart(2, '0')}T10:00:00Z`));
  const view = ev.publicView(uid, Date.parse('2027-01-15T12:00:00Z'));
  fs.writeFileSync(process.env.PREP, JSON.stringify(view));
  console.log(`réponse préparée : ${view.active.length} événement(s) actif(s), ${view.active[0]?.items.length} objets`);
  db.getDb().close();
  process.exit(0);
}

const { chromium } = require(process.env.PW);
const BASE = process.env.BASE, OUT = process.env.OUT || '/tmp';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const EVENTS = JSON.parse(fs.readFileSync(process.env.EVENTS, 'utf8'));
const errors = [];

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  for (const [w, h, tag] of [[320, 640, 'mob320'], [390, 844, 'mob390'], [1280, 900, 'pc']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${tag}: ${e.message}`));
    await page.route('**/api/events', r => r.fulfill({ json: EVENTS }));
    await page.goto(BASE + '/');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await page.evaluate(() => switchView('collection'));
    await page.click('#coll-tab-events');
    await page.waitForSelector(`#events-panel .find-card[data-item="jan27_24_pepite_marshall"]`);
    await page.waitForTimeout(600);
    const m = await page.evaluate(() => {
      const p = document.getElementById('events-panel');
      const cards = [...p.querySelectorAll('.find-card[data-item^="jan27_"]')];
      return { cards: cards.length, imgs: cards.filter(c => c.querySelector('img')).length,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    console.log(tag, JSON.stringify(m));
    assert.strictEqual(m.cards, 31);
    assert.strictEqual(m.imgs, 6, '6 souvenirs trouvés illustrés');
    assert.ok(m.overflow <= 0, 'pas de défilement horizontal');
    await page.evaluate(() => document.querySelector('#events-panel .find-card[data-item^="jan27_"]').scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: `${OUT}/jan165-${tag}-collection.png` });
    // Fiche d'un souvenir trouvé
    await page.click('#events-panel .find-card[data-item="jan27_24_pepite_marshall"]');
    await page.waitForSelector('#find-modal:not([hidden])');
    await page.waitForTimeout(500);
    const s = await page.evaluate(() => {
      const q = id => document.getElementById(id);
      const a = q('find-modal').querySelector('a[href^="https://"]');
      return { title: q('find-modal-title').textContent, rarity: q('find-modal-rarity').textContent, img: !!q('find-modal-art').querySelector('img'),
        text: q('find-modal').textContent, href: a?.href, target: a?.target, rel: a?.rel,
        fitsW: q('find-modal-inner').getBoundingClientRect().right <= innerWidth + 0.5 };
    });
    assert.strictEqual(s.title, 'La pépite de Marshall');
    assert.match(s.rarity, /gendaire/i);
    assert.ok(s.img, 'illustration publiée affichée');
    assert.match(s.text, /réclament une démonstration/);
    assert.match(s.text, /Pourquoi cet objet/);
    assert.match(s.text, /24 janvier 1848/);
    assert.match(s.text, /31 janvier 2027/, 'dernier jour inclus (fin exclue le 01/02 00:00)');
    assert.ok(!/1 février 2027|1er février 2027/.test(s.text), 'jamais « jusqu\'au 1er février »');
    assert.strictEqual(s.href, 'https://www.nps.gov/cali/learn/historyculture/california-gold-rush.htm');
    assert.strictEqual(s.target, '_blank');
    assert.match(s.rel, /noopener/);
    assert.ok(s.fitsW, 'fiche dans la largeur');
    await page.screenshot({ path: `${OUT}/jan165-${tag}-fiche.png` });
    await page.evaluate(() => { const i = document.getElementById('find-modal-inner'); i.scrollTop = i.scrollHeight; });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}/jan165-${tag}-fiche-bas.png` });
    await page.keyboard.press('Escape');
    // Fiche d'un « ? » : rareté seule (règle du 05/12), aucun nom ni source
    await page.click('#events-panel .find-card[data-item="jan27_06_puzzle_continents"]');
    await page.waitForSelector('#find-modal:not([hidden])');
    const u = await page.evaluate(() => document.getElementById('find-modal').textContent);
    assert.ok(!/puzzle|Wegener|Pourquoi cet objet/i.test(u), 'rien de révélé sur un objet non trouvé');
    await page.screenshot({ path: `${OUT}/jan165-${tag}-inconnu.png` });
    await page.keyboard.press('Escape');
    await ctx.close();
  }
  await b.close();
  assert.deepStrictEqual(errors, [], 'aucune erreur JS');
  console.log('OK');
})().catch(e => { console.error(e); process.exit(1); });
