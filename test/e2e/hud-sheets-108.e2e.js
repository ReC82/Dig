/**
 * Parcours Chromium réels du ticket #108 (PC 1280×900, smartphone 390×844 et 320×640), serveur de TEST seulement :
 *  A. Barre du haut : 5 compteurs, pioche « Nv.X · Y » sur une seule zone, aucun débordement, zones ≥ 44 px.
 *  B. Fiche Pioche : ouverture au toucher, total = dégâts réels du coup (moteur), fermeture ✕ / Échap /
 *     clic extérieur / bouton Retour ; plus rien n'intercepte les coups une fois fermée.
 *  C. Fiche Pièces : multiplicateurs + exemple du bloc actuel = récompense affichée sous le bloc.
 *  D. Une seule fiche à la fois ; fiches Gemmes / Profondeur / Fragments ; liens vers les onglets.
 *  E. Refonte du 06/12 (capture du propriétaire : « Auto-Dig » empilé lettre par lettre) : état réaliste
 *     (Nv.15, relique +8, 5 souvenirs dont 1 actif, réserve 7 454 / 7 500, Auto-Dig 6/s, résistance −10 %),
 *     aucune ligne écrasée (libellé < 60 px de large ou plus haut que large), aucun débordement horizontal,
 *     en-tête + ✕ visibles après défilement jusqu'à la fin, 100 bonus, 4 langues, texte agrandi à 130 %.
 *
 *   DB_FILE=test-108.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 NODE_PATH=<playwright-core> node test/e2e/hud-sheets-108.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3101';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').filter(d => d.startsWith('chromium-')).sort().pop();
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob'], [320, 640, 'mob320'], [360, 800, 'mob360'], [430, 932, 'mob430']]) {
    const mobile = tag !== 'pc';
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    const tap = sel => (mobile ? page.tap(sel) : page.click(sel));
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await pause(400);

    // État de test : pioche niv. 4, relique +2, un souvenir +0,05 (dans cette page seulement)
    await page.evaluate(() => {
      GameState.pickaxeLevel = 4; GameState.relics = { eye_of_miner: 1 }; GameState.upgrades.bag = 2;
      Relics.applyBonuses();
      GameState.setEventBonuses([{ kind: 'damage_flat', value: 0.05, target: { type: 'all' }, schedule: {}, source: { eventId: 'test_ev', itemId: 'test_it' } },
        { kind: 'coins_pct', value: 0.5, target: { type: 'all' }, schedule: {}, source: { trophy: 'test' } }], null);
      renderStats(); renderBlock();
    });

    // A. Barre du haut
    const bar = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll('#stats .stat')];
      return {
        n: tiles.length,
        pick: document.querySelector('[data-hud="pickaxe"]').innerText.replace(/\s+/g, ' ').trim(),
        oneLine: innerWidth <= 360 || document.querySelector('.stat-pick-val').getBoundingClientRect().height < 26,
        overflow: tiles.filter(t => t.scrollWidth > t.clientWidth + 1).map(t => t.dataset.hud),
        small: tiles.filter(t => t.getBoundingClientRect().height < 44).map(t => t.dataset.hud),
        statsH: Math.round(document.getElementById('stats').getBoundingClientRect().height),
      };
    });
    check(tag, 'A 5 compteurs', bar.n === 5, JSON.stringify(bar));
    check(tag, 'A pioche « Nv.4 · 6,05✨ » réunis sur une ligne', /Nv\.4/.test(bar.pick) && /6(,05)?✨/.test(bar.pick) && bar.oneLine, bar.pick);
    check(tag, 'A aucun débordement', bar.overflow.length === 0, bar.overflow.join(','));
    check(tag, 'A zones tactiles ≥ 44 px', bar.small.length === 0, bar.small.join(','));
    await page.screenshot({ path: `${SHOTS}/hud108-${tag}-bar.png`, clip: { x: 0, y: 0, width: w, height: Math.min(h, 220) } });

    // B. Fiche Pioche
    await tap('[data-hud="pickaxe"]');
    await page.waitForSelector('#hud-modal:not([hidden])');
    const pk = await page.evaluate(() => ({
      text: document.getElementById('hud-modal-body').innerText,
      total: document.querySelector('#hud-modal .hud-row-total .hud-dmg')?.textContent,
      engine: MicroBonus.clickDamage(GameState.damage, GameState.eventBonuses, { block: Blocks.current.type, cap: GameState.eventBonusCaps.damage }),
      expanded: document.querySelector('[data-hud="pickaxe"]').getAttribute('aria-expanded'),
      focus: document.activeElement?.id,
      fits: (() => { const r = document.getElementById('hud-modal-inner').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5; })(),
    }));
    check(tag, 'B total = moteur (6,05)', pk.total === '6,05' && pk.engine === 6.05, `${pk.total} / ${pk.engine}`);
    check(tag, 'B niveau, reliques, souvenirs listés', /Nv\.4/.test(pk.text) && /Œil du mineur/.test(pk.text) && /Actifs contre «\s.+\s» : 1 sur 1/.test(pk.text), pk.text.slice(0, 300));
    check(tag, 'B aria-expanded + focus sur Fermer + tient dans l\'écran', pk.expanded === 'true' && pk.focus === 'btn-hud-modal-x' && pk.fits, JSON.stringify(pk).slice(0, 120));
    await page.screenshot({ path: `${SHOTS}/hud108-${tag}-pioche.png` });
    await page.keyboard.press('Escape');
    check(tag, 'B Échap ferme', await page.evaluate(() => document.getElementById('hud-modal').hidden));
    check(tag, 'B focus rendu au compteur', await page.evaluate(() => document.activeElement?.dataset?.hud === 'pickaxe'));
    // Clic extérieur
    await tap('[data-hud="pickaxe"]');
    await page.mouse.click(5, h - 5);
    check(tag, 'B clic extérieur ferme', await page.evaluate(() => document.getElementById('hud-modal').hidden));
    // Bouton Retour (historique)
    await tap('[data-hud="pickaxe"]');
    await pause(60);   // #196 : l'historique est aligné au tour suivant ; un doigt n'enchaîne jamais fermer, rouvrir et Retour en quelques ms
    await page.goBack().catch(() => {});
    await pause(300);
    check(tag, 'B Retour ferme sans quitter le jeu', await page.evaluate(() => document.getElementById('hud-modal').hidden && !!document.getElementById('block')), page.url());
    // ✕ puis coup sur le bloc : le coup passe
    await tap('[data-hud="pickaxe"]');
    await tap('#btn-hud-modal-close');
    const clicks0 = await page.evaluate(() => GameState.seasonStats.manualClicks);
    await tap('#block');
    await pause(150);
    const clicks1 = await page.evaluate(() => GameState.seasonStats.manualClicks);
    check(tag, 'B fermée : le bloc reçoit le coup', clicks1 === clicks0 + 1, `${clicks0}→${clicks1}`);

    // C. Fiche Pièces
    await page.evaluate(() => { GameState.coins = 1234; renderStats(); });
    await tap('[data-hud="coins"]');
    const co = await page.evaluate(() => {
      const r = Upgrades.getRewardBreakdown(Blocks.current.reward, GameState.getCoinBoostMultiplier());
      return { text: document.getElementById('hud-modal-body').innerText, under: r.total, chest: Blocks.current.type.isChest };
    });
    check(tag, 'C solde + sac + total', /1\s?234/.test(co.text) && /Sac \(niv\. 2\)/.test(co.text) && /Multiplicateur total/.test(co.text), co.text.slice(0, 200));
    check(tag, 'C exemple = récompense sous le bloc', co.chest || new RegExp(`→ ${co.under}\\b`).test(co.text), `sous le bloc ${co.under}`);
    check(tag, 'C trophée % + réserve', /Actifs maintenant : 1 sur 1/.test(co.text) && /Réserve en attente/.test(co.text), co.text.slice(0, 400));
    await page.screenshot({ path: `${SHOTS}/hud108-${tag}-pieces.png` });

    // D. Une seule fiche à la fois + autres fiches + liens
    await page.evaluate(() => HudSheets.open('gems', document.querySelector('[data-hud="gems"]')));
    const one = await page.evaluate(() => ({ n: [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].filter(d => !d.hidden && d.getClientRects().length).length,
      title: document.getElementById('hud-modal-title').textContent, coinsExp: document.querySelector('[data-hud="coins"]').getAttribute('aria-expanded') }));
    check(tag, 'D une seule fiche ouverte', one.n === 1 && /gemmes/.test(one.title) && one.coinsExp === 'false', JSON.stringify(one));
    for (const k of ['depth', 'frags']) {
      await page.evaluate(k => HudSheets.open(k), k);
      check(tag, `D fiche ${k}`, (await page.evaluate(() => document.getElementById('hud-modal-body').innerText.length)) > 60);
    }
    await tap('[data-hud-go="relics"]');
    await pause(500);
    check(tag, 'D « Voir les reliques » → Collection', await page.evaluate(() => isViewActive('collection') && document.getElementById('hud-modal').hidden));
    // Le coup de B a pu ouvrir un coffre (bloc tiré au hasard) : sa fenêtre de gain se ferme comme le ferait le joueur
    await page.evaluate(() => { const c = document.getElementById('chest-modal'); if (c && !c.hidden) c.hidden = true; });
    await page.click('.nav-btn[data-view="dig"]');

    // E. Fiche réaliste et longue, comme sur la capture du propriétaire
    await page.evaluate(() => {
      GameState.pickaxeLevel = 15; GameState.relics = { eye_of_miner: 4, obsidian_claw: 1 }; GameState.upgrades.autodig = 6;
      Relics.applyBonuses();
      PickaxeCharges.applyConfig({ enabled: true, capacity: 7500, regenSeconds: 9, capacityMult: [1], speedMult: [1] });
      GameState.pickaxe.charges = 7454;
      const src = i => ({ eventId: 'noel_test', itemId: `objet_${i}` });
      GameState.setEventBonuses([
        { kind: 'damage_flat', value: 0.01, target: { type: 'all' }, schedule: {}, source: src(0) },
        { kind: 'damage_flat', value: 0.02, target: { type: 'category', id: 'terre' }, schedule: {}, source: src(1) },
        { kind: 'damage_flat', value: 0.03, target: { type: 'all' }, schedule: { weekdays: [4] }, source: src(2) },
        { kind: 'damage_flat', value: 0.02, target: { type: 'all' }, schedule: { weekdays: [4, 5] }, source: src(3) },
        { kind: 'damage_flat', value: 0.02, target: { type: 'category', id: 'terre' }, schedule: { weekdays: [5] }, source: src(4) },
        { kind: 'charge_save_pct', value: 3, target: { type: 'all' }, schedule: {}, source: src(5) },
      ], null);
      GameState.eventBonusLabels = { 'noel_test/objet_0': { icon: '🎄', names: { fr: 'Boule de verre soufflé de l’atelier du village', en: 'Village workshop blown-glass bauble', nl: 'Glazen kerstbal uit de dorpswerkplaats', es: 'Bola de vidrio soplado del taller del pueblo' }, eventIcon: '🎅', eventNames: { fr: 'Noël des mineurs', en: 'Miners’ Christmas', nl: 'Mijnwerkerskerst', es: 'Navidad minera' } } };
      Blocks.current.type = Blocks.byId('pierre');   // comme sur la capture : bloc « Pierre »
      // #133 : bloc très résistant pendant la mesure, sinon l'Auto-Dig (6/s) le casse et la fiche change de hauteur
      Blocks.current.hp = Blocks.current.maxHp = 1e6;
      renderStats(); renderBlock();
    });
    const shape = async () => page.evaluate(() => {
      const inner = document.getElementById('hud-modal-inner');
      const sc = document.getElementById('hud-modal-scroll');
      const bad = [];
      for (const el of inner.querySelectorAll('.hud-row-l, .hud-row-v, .hud-item-n, .hud-item-s, .hud-item-v, .hud-h, .hud-title, .hud-chip')) {
        const r = el.getBoundingClientRect();
        if (!r.width && !r.height) continue;
        const txt = el.textContent.trim();
        const cs = getComputedStyle(el);
        const lh = parseFloat(cs.fontSize) * 1.6 + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
        if (/hud-(row|item)-v|hud-chip/.test(el.className)) {
          // valeurs et pastilles : toujours sur UNE ligne
          if (r.height > lh + 2) bad.push(`valeur sur plusieurs lignes:${txt}:${Math.round(r.width)}x${Math.round(r.height)}`);
        } else if (txt.length > 6 && (r.width < 80 || r.height > 4 * lh)) {
          // « lettre par lettre » : un libellé dans une colonne très étroite, ou démesurément haut
          bad.push(`${el.className}:${txt.slice(0, 20)}:${Math.round(r.width)}x${Math.round(r.height)}`);
        }
        if (r.right > inner.getBoundingClientRect().right + 0.5 || r.left < inner.getBoundingClientRect().left - 0.5) bad.push(`déborde:${txt.slice(0, 20)}`);
      }
      const ir = inner.getBoundingClientRect();
      return { bad, hScroll: sc.scrollWidth > sc.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1,
        fits: ir.left >= 0 && ir.right <= innerWidth + 0.5 && ir.top >= 0 && ir.bottom <= innerHeight + 0.5,
        text: document.getElementById('hud-modal-body').innerText };
    });
    for (const lang of ['fr', 'nl', 'en', 'es']) {
      await page.evaluate(l => { I18n.setLang(l); }, lang);
      await page.evaluate(() => HudSheets.open('pickaxe', document.querySelector('[data-hud="pickaxe"]')));
      await page.evaluate(() => document.querySelectorAll('#hud-modal details').forEach(d => { d.open = true; }));
      for (const k of ['level', 'autodig', 'coll', 'charges']) await page.evaluate(k => document.querySelector(`[data-hud-tip="${k}"]`)?.click(), k);
      const s1 = await shape();
      check(tag, `E ${lang} aucune ligne écrasée ni débordement`, !s1.bad.length && !s1.hScroll && s1.fits, s1.bad.slice(0, 4).join(' | '));
      if (lang === 'fr') {
        check(tag, 'E synthèse « 23,01 dégâts contre … »', /Niveau 15/.test(s1.text) && /23,0\d\s+dégâts contre «\sPierre\s»/.test(s1.text) && /Base 15/.test(s1.text) && /Reliques \+8/.test(s1.text), s1.text.slice(0, 160));
        check(tag, 'E souvenir nommé + groupes + Auto-Dig 6 / s + réserve 7 454 / 7 500', /Boule de verre soufflé/.test(s1.text) && /Pas actifs maintenant \(\d\)/i.test(s1.text)
          && /Auto-Dig[\s?]*6\s*\/\s*s/.test(s1.text) && /7\s454\s*\/\s*7\s500/.test(s1.text) && /Terre seulement/.test(s1.text), s1.text.slice(0, 900));
        await page.screenshot({ path: `${SHOTS}/hud108r-${tag}-pioche-haut.png` });
      }
      // Fin de la fenêtre atteignable, en-tête et ✕ toujours visibles
      await page.evaluate(() => { const sc = document.getElementById('hud-modal-scroll'); sc.scrollTop = sc.scrollHeight; });
      await pause(100);
      const end = await page.evaluate(() => {
        const vis = el => { const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; return r.height > 0 && y > 0 && y < innerHeight && document.elementFromPoint(x, y)?.closest('button') === el; };
        return { x: vis(document.getElementById('btn-hud-modal-x')), close: vis(document.getElementById('btn-hud-modal-close')) };
      });
      check(tag, `E ${lang} fin atteignable, ✕ visible`, end.x && end.close, JSON.stringify(end));
      if (lang === 'fr') await page.screenshot({ path: `${SHOTS}/hud108r-${tag}-pioche-bas.png` });
      await page.evaluate(() => HudSheets.close());
    }
    await page.evaluate(() => I18n.setLang('fr'));
    // Texte agrandi (réglage système) et 100 bonus
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '130%'; document.body.style.fontSize = '130%';
      const list = [];
      for (let i = 0; i < 100; i++) list.push({ kind: 'damage_flat', value: 0.01, target: i % 3 ? { type: 'category', id: 'minerai' } : { type: 'all' }, schedule: i % 4 ? {} : { weekdays: [1, 3] }, source: { eventId: 'ev_test', itemId: `it_${i}` } });
      GameState.setEventBonuses(list, null);
      HudSheets.open('pickaxe', document.querySelector('[data-hud="pickaxe"]'));
      document.querySelectorAll('#hud-modal details').forEach(d => { d.open = true; });
    });
    const big = await shape();
    check(tag, 'E texte 130 % + 100 bonus : lisible, sans débordement', !big.bad.length && !big.hScroll && big.fits && (big.text.match(/\+0,01/g) || []).length >= 100, big.bad.slice(0, 4).join(' | '));
    await page.screenshot({ path: `${SHOTS}/hud108r-${tag}-grand-texte.png` });
    await page.keyboard.press('Escape');
    check(tag, 'E Échap ferme encore', await page.evaluate(() => document.getElementById('hud-modal').hidden));
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; document.body.style.fontSize = ''; });
    check(tag, 'D aucune erreur JS', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
