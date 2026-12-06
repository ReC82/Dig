/**
 * ⚠ Mise en page d'avant le 06/12 : titres, ligne « un seul exemplaire » et pastilles libellées ont été compactés
 * (retour du propriétaire du 06/12). Essai à jour : test/e2e/collection-compact-39.e2e.js.
 * Essai navigateur #56-P (décisions du propriétaire du 05/12) :
 *  (1) Collection → Événements : chaque case de l'événement en cours porte la couleur ET le libellé de sa
 *      rareté, même « ? » (classes == /api/events), légende 5 raretés « trouvés / total » == objets
 *      publiés disponibles ; fiche d'un « ? » : rareté seulement ; 320/390/1280 px sans débordement ;
 *  (2) fenêtre de découverte : « ✨ Bonus débloqué », effet et état ; double → « Bonus déjà débloqué —
 *      … ne multiplie pas l'effet » ; sans bonus → aucun encadré. 0 erreur JS.
 * Prérequis : serveur sur une COPIE de la base de production (Noël publié). Hors `npm test`.
 *
 *   PW=/chemin/node_modules/playwright-core CHROME=/chemin/chrome-headless-shell BASE=http://127.0.0.1:3122 \
 *   OUT=/tmp/dossier node test/e2e/event-rarity-bonus-56p.e2e.js
 */
'use strict';

const assert = require('node:assert');
const { chromium } = require(process.env.PW);
const BASE = process.env.BASE, OUT = process.env.OUT || '/tmp';
const errors = [];
const ORDER = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];

(async () => {
  const evs = await (await fetch(`${BASE}/api/events`)).json();
  const ev = evs.active[0];
  assert.ok(ev, 'un événement mensuel en cours');
  for (const it of ev.items) assert.deepStrictEqual(Object.keys(it).sort(), ['found', 'id', 'rarity'], 'invité : rareté seulement');
  const total = r => ev.items.filter(i => !i.retired && i.rarity === r).length;
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  for (const [w, h] of [[320, 568], [390, 844], [1280, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${w}: ${e.message}`));
    await page.goto(BASE);
    const pick = page.locator('.lang-pick-btn[data-lang="fr"]');
    if (await pick.isVisible().catch(() => false)) await pick.click();
    await page.waitForFunction(() => typeof renderEvents === 'function' && typeof RarityUi !== 'undefined');
    await page.click('.nav-btn[data-view="collection"]');
    const sel = `#events-panel .event-series[data-ev="${ev.id}"]`;
    await page.waitForSelector(`${sel} .rarity-summary`, { timeout: 20000 });
    const st = await page.evaluate(s => {
      const sec = document.querySelector(s);
      return {
        cards: [...sec.querySelectorAll('.find-card')].map(c => ({ id: c.dataset.item, cls: c.className, found: c.classList.contains('found'),
          icon: c.querySelector('.find-icon').innerText, img: !!c.querySelector('img'), name: c.querySelector('.find-name').innerText,
          rar: c.querySelector('.find-rar')?.innerText ?? '', aria: c.getAttribute('aria-label'), border: getComputedStyle(c).borderTopColor })),
        chips: [...sec.querySelectorAll('.rar-chip')].map(c => c.innerText.replace(/\s+/g, ' ').trim()),
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    }, sel);
    assert.strictEqual(st.cards.length, ev.items.length, `${w} : ${ev.items.length} cases`);
    for (const c of st.cards) {
      const e = ev.items.find(x => x.id === c.id);
      assert.ok(c.cls.includes(`has-rar rar-${e.rarity}`), `${w} : ${c.id} ${c.cls}`);
      assert.ok(c.rar.length > 2, `${w} : libellé de rareté ${c.id}`);
      assert.match(c.aria, /rareté : /);
      if (!c.found) { assert.strictEqual(c.icon, '?'); assert.ok(!c.img); assert.strictEqual(c.name, 'À découvrir'); }
    }
    assert.strictEqual(new Set(st.cards.map(c => c.border)).size, new Set(ev.items.map(e => e.rarity)).size, `${w} : une couleur par rareté`);
    const labels = ['Commun', 'Peu commun', 'Rare', 'Épique', 'Légendaire'];
    assert.deepStrictEqual(st.chips.map(s => s.toLowerCase()), ORDER.map((r, i) => `${labels[i]} ${total(r) ? `0/${total(r)}` : '—'}`.toLowerCase()), `${w} : légende`);
    assert.ok(!st.overflow, `${w} : débordement horizontal`);
    await page.locator(sel).screenshot({ path: `${OUT}/ev-rar-${w}.png` });
    // Fiche d'un « ? »
    await page.locator(`${sel} .find-card:not(.found)`).last().click();
    const sheet = await page.evaluate(() => ({ title: document.getElementById('find-modal-title').innerText,
      rarity: document.getElementById('find-modal-rarity').innerText, lore: document.getElementById('find-modal-lore')?.innerText ?? '' }));
    assert.strictEqual(sheet.title, 'Objet non découvert');
    assert.ok(sheet.rarity.trim().length > 2, `${w} : rareté dans la fiche`);
    assert.ok(!/https?:|Pourquoi/.test(sheet.lore));
    await page.screenshot({ path: `${OUT}/ev-rar-sheet-${w}.png` });
    await page.click('#btn-find-modal-close');

    // Fenêtre de découverte (aperçu local, rien envoyé au serveur) : bonus, double, sans bonus
    const bonus = { kind: 'coins_pct', value: 0.3, target: { type: 'category', id: 'pierre' }, schedule: { weekdays: [1, 3] } };
    const base = { preview: true, icon: '🎄', names: { fr: 'Boule de Noël' }, descs: { fr: 'Essai' }, rarity: 'rare', eventIcon: ev.icon, eventNames: ev.names };
    const disc = await page.evaluate(async ([a, bo]) => {
      const read = () => ({ hidden: document.getElementById('discovery-bonus').hidden, text: document.getElementById('discovery-bonus').innerText,
        note: document.getElementById('discovery-note').innerText });
      const out = [];
      for (const d of [{ ...a, bonus: bo }, { ...a, bonus: bo, duplicate: true, qty: 3 }, { ...a }]) {
        _queueDiscoveries([d]);
        await new Promise(r => setTimeout(r, 400));
        out.push(read());
        _closeDiscovery();
        await new Promise(r => setTimeout(r, 100));
      }
      return out;
    }, [base, bonus]);
    assert.strictEqual(disc[0].hidden, false);
    assert.match(disc[0].text, /Bonus débloqué/);
    assert.match(disc[0].text, /0,3/);
    assert.match(disc[0].text, /(Actif|Inactif|actif)/i);
    assert.match(disc[1].text, /Bonus déjà débloqué — cet exemplaire supplémentaire ne multiplie pas l.effet/);
    assert.match(disc[1].note, /3/);
    assert.ok(!/compte une seule fois/.test(disc[1].note), 'pas de double message');
    assert.strictEqual(disc[2].hidden, true, 'sans bonus : aucun encadré');
    // capture de la fenêtre avec bonus
    await page.evaluate(([a, bo]) => _queueDiscoveries([{ ...a, bonus: bo }]), [base, bonus]);
    await page.waitForTimeout(450);
    const ov = await page.evaluate(() => { const r = document.getElementById('discovery-inner').getBoundingClientRect(); return r.right > window.innerWidth + 1 || r.left < -1; });
    assert.ok(!ov, `${w} : popup dans l'écran`);
    await page.screenshot({ path: `${OUT}/ev-disc-bonus-${w}.png` });
    await ctx.close();
  }
  await b.close();
  assert.deepStrictEqual(errors, [], 'aucune erreur JS');
  console.log(`OK essai #56-P : ${ev.items.length} cases colorées + libellé, légende ${ORDER.map(r => total(r)).join('/')}, fiche « ? » rareté seule, popup bonus/double/sans bonus, 320/390/1280, 0 erreur JS`);
})().catch(e => { console.error(e); process.exit(1); });
