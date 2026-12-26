/**
 * Parcours Chromium réels du ticket #133 (PC 1280×900, smartphones 390×844 et 320×640), serveur de TEST seulement :
 *  A. Sous le bloc : deux lignes compactes (dégâts / pièces), valeurs = moteur, aucun débordement, zones ≥ 32 px.
 *  B. Toucher « dégâts » ouvre la fiche « Détail du bloc » sur l'onglet Pioche ; « pièces », sur l'onglet Pièces (#174).
 *  F. Compte riche (60 souvenirs, 3 trophées) : fiche courte par défaut, onglets collés, clavier, tout est atteignable.
 *  C. Crédit réel d'un bloc cassé à la main = « Crédit final » de la trace, au centime.
 *  D. La fiche ouverte suit le bloc suivant et l'expiration d'un boost, sans requête réseau.
 *  E. FR/EN/NL/ES sur téléphone : aucune clé brute, aucun débordement.
 *
 *   DB_FILE=test-133.sqlite PORT=3133 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3133 NODE_PATH=<playwright-core> node test/e2e/block-detail-133.e2e.js
 */
const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.DIG_E2E_BASE || 'http://127.0.0.1:3133';
if (/:3000\b|lodygames|lodylands/.test(BASE)) throw new Error('Parcours réservé à un serveur de test.');
// Chromium complet s'il est installé, sinon le « headless shell » (seul présent depuis le 25/12/2026)
const PW = process.env.HOME + '/.cache/ms-playwright/';
const last = pre => fs.readdirSync(PW).filter(d => d.startsWith(pre)).sort().pop();
const exe = last('chromium-') ? `${PW}${last('chromium-')}/chrome-linux64/chrome` : `${PW}${last('chromium_headless_shell-')}/chrome-headless-shell-linux64/chrome-headless-shell`;
const SHOTS = process.env.DIG_E2E_SHOTS || '/tmp';
const results = [];
const check = (tag, name, cond, extra = '') => { results.push(`${cond ? 'OK  ' : 'FAIL'} [${tag}] ${name}${extra ? ' — ' + extra : ''}`); };
const pause = ms => new Promise(r => setTimeout(r, ms));

/** Bloc courant forcé en Pierre (jamais coffre), PV donnés. */
const PIERRE = hp => {
  const type = Blocks.TYPES.find(t => t.category === 'pierre' && !t.isChest && !t.isGem) || Blocks.TYPES.find(t => !t.isChest);
  Blocks.current = { ...Blocks.current, type, hp, maxHp: Math.max(hp, 40), reward: 154, festiveId: undefined };
  renderBlock(); renderStats();
};

(async () => {
  const browser = await chromium.launch({ executablePath: exe });
  for (const [w, h, tag, lang] of [[1280, 900, 'pc', 'fr'], [390, 844, 'mob', 'fr'], [320, 640, 'mob320', 'fr'],
    [390, 844, 'mob-en', 'en'], [390, 844, 'mob-nl', 'nl'], [390, 844, 'mob-es', 'es']]) {
    const mobile = tag !== 'pc';
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
    await ctx.addInitScript(l => { localStorage.setItem('dig_lang', l); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); }, lang);
    const page = await ctx.newPage();
    const errors = [];
    const reqs = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    const tap = sel => (mobile ? page.tap(sel) : page.click(sel));
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await pause(400);

    // État riche (cette page seulement) : pioche 6, reliques, Sac 4, réglage ×1,5, boost ×2 (3 s), bonus du jour,
    // souvenirs actifs/inactifs, trophée, Pionnier
    await page.evaluate(() => {
      GameState.pickaxeLevel = 6; GameState.relics = { eye_of_miner: 1, golden_heart: 2 }; GameState.upgrades.bag = 4;
      Relics.applyBonuses();
      GameState.coinBoost = { multiplier: 2, expiresAt: Date.now() + 4_000 };
      GameState.setDayBoost({ pct: 10, endsAt: Date.now() + 3_600_000 });
      const sv = (i) => ({ source: { eventId: 'noel_2026', itemId: i } });
      GameState.setEventBonuses([
        { kind: 'damage_flat', value: 0.05, target: { type: 'all' }, schedule: {}, ...sv('etoile') },
        { kind: 'damage_flat', value: 0.02, target: { type: 'category', id: 'minerai' }, schedule: {}, ...sv('cloche') },
        { kind: 'damage_flat', value: 0.01, target: { type: 'all' }, schedule: {}, source: { trophy: '2026-W49' } },
        { kind: 'damage_flat', value: 0.5, target: { type: 'all' }, schedule: {}, source: { pioneer: true } },
        { kind: 'coins_pct', value: 1, target: { type: 'all' }, schedule: {}, ...sv('etoile') },
        { kind: 'coins_pct', value: 2, target: { type: 'category', id: 'terre' }, schedule: {}, ...sv('neige') },
      ], null);
      GameState.eventBonusLabels = { 'noel_2026/etoile': { icon: '⭐', names: { fr: 'Étoile du sapin', en: 'Tree star', nl: 'Boomster', es: 'Estrella' }, eventIcon: '🎄', eventNames: { fr: 'Noël 2026' }, month: '2026-12', image: null } };
    });
    await page.evaluate(PIERRE, 40);
    await pause(200);

    // A. Lignes sous le bloc
    const a = await page.evaluate(() => {
      const box = document.getElementById('block-reward');
      const lines = [...box.querySelectorAll('.blk-line')];
      const dmg = MicroBonus.clickDamage(GameState.damage, GameState.eventBonuses, { block: Blocks.current.type, cap: GameState.eventBonusCaps.damage });
      const ct = BlockTrace.coinsNow(Blocks.current.reward, Blocks.current.type);
      return { n: lines.length, txt: lines.map(l => l.innerText.replace(/\s+/g, ' ').trim()),
        dmg: HudSheets.num(dmg), coins: NumFmt.coinsExact(ct.creditedCents),
        overflow: lines.some(l => l.getBoundingClientRect().right > innerWidth + 0.5 || l.getBoundingClientRect().left < -0.5) || document.documentElement.scrollWidth > innerWidth,
        small: lines.filter(l => l.getBoundingClientRect().height < 32).length, oldFormula: !!box.querySelector('.reward-result') };
    });
    check(tag, 'A deux lignes, plus de formule', a.n === 2 && !a.oldFormula, JSON.stringify(a.txt));
    check(tag, 'A dégâts = moteur', a.txt[0].includes(a.dmg), `${a.dmg}`);
    check(tag, 'A pièces = crédit du moteur', a.txt[1].includes(a.coins), `${a.coins}`);
    check(tag, 'A aucun débordement, zones ≥ 32 px', !a.overflow && a.small === 0, JSON.stringify({ o: a.overflow, s: a.small }));
    await page.screenshot({ path: `${SHOTS}/blk133-${tag}-1-lignes.png` });

    // B. Ouverture depuis les lignes
    await tap('#block-reward .blk-line-dmg');
    await pause(250);
    const b = await page.evaluate(() => ({ shown: !document.getElementById('hud-modal').hidden, title: document.getElementById('hud-modal-title').textContent,
      text: document.getElementById('hud-modal-body').textContent, tab: document.querySelector('[data-hud-tab][aria-selected="true"]')?.dataset.hudTab, open: document.querySelectorAll('#hud-modal-body details[open]').length, overflow: document.getElementById('hud-modal-body').scrollWidth > document.getElementById('hud-modal-body').clientWidth + 1 }));
    check(tag, 'B ligne dégâts → fiche du bloc', b.shown && /🔎/.test(b.title) && b.tab === 'dmg' && b.open === 0, `${b.title} ${b.tab}`);
    check(tag, 'B aucune clé brute', !/\bblk\.[a-z_]+|\bhud\.[a-z_]+/.test(b.text), b.text.slice(0, 120));
    check(tag, 'B fiche sans débordement horizontal', !b.overflow);
    if (lang === 'fr') {
      check(tag, 'B sources : souvenir nommé + mois + inactif expliqué', /Étoile du sapin/.test(b.text) && /décembre 2026/.test(b.text) && /pas appliqué/.test(b.text), '');
      check(tag, 'B Pionnier, trophée et Auto-Dig absent si 0', /Pionnier/.test(b.text) && /Trophée|2026-W49|trophée/i.test(b.text));
    }
    await page.screenshot({ path: `${SHOTS}/blk133-${tag}-2-fiche.png` });
    if (!mobile) await page.keyboard.press('Escape'); else await tap('#btn-hud-modal-x');
    await pause(200);
    await tap('#block-reward .blk-line-coins');
    await pause(300);
    const c0 = await page.evaluate(() => {
      const sc = document.getElementById('hud-modal-scroll');
      const sec = document.querySelector('#hud-modal-body [data-sec="coins"]');
      const r = sec.getBoundingClientRect(), s = sc.getBoundingClientRect();
      const visible = !sec.hidden && r.top >= s.top - 2 && r.top < s.bottom && document.querySelector('#hud-modal-body [data-sec="dmg"]').hidden;
      document.querySelector('details[data-k="blk-c-mult"]').open = true;   // multiplicateurs dépliés pour suivre le boost (D)
      return { visible, tab: document.querySelector('[data-hud-tab][aria-selected="true"]').dataset.hudTab };
    });
    check(tag, 'B ligne pièces → onglet Pièces', c0.visible, JSON.stringify(c0));
    await page.screenshot({ path: `${SHOTS}/blk133-${tag}-3-pieces.png` });

    // D. Expiration du boost (4 s) : la fiche ouverte suit, sans requête réseau
    page.on('request', r => { if (/\/api\//.test(r.url())) reqs.push(r.url()); });
    const before = await page.evaluate(() => document.getElementById('hud-modal-body').innerText);
    await pause(4_500);
    const after = await page.evaluate(() => document.getElementById('hud-modal-body').innerText);
    if (lang === 'fr') check(tag, 'D boost expiré : fiche mise à jour', /Boost temporaire \(encore/.test(before) && /Boost temporaire : aucun/.test(after));
    check(tag, 'D aucune requête /api pendant l\'affichage', reqs.length === 0, reqs.join(','));
    check(tag, 'D section dépliée conservée pendant les actualisations', await page.evaluate(() => document.querySelector('details[data-k="blk-c-mult"]').open));
    // Fermeture, puis C : bloc cassé à la main (1 PV) → crédit réel = crédit final de la trace
    await page.evaluate(() => HudSheets.close());
    await page.evaluate(PIERRE, 1);
    // Crédit du BLOC capté à la source (addCoins du gain principal + centimes de la part %), distinct d'une éventuelle
    // récompense de mission/objectif débloquée par le même bloc (créditée à part, hors de ce calcul)
    const pre = await page.evaluate(() => {
      window.__cred = [];
      const a = GameState.addCoins.bind(GameState), m = GameState.addMicroCoins.bind(GameState);
      GameState.addCoins = v => { window.__cred.push(['coins', v, new Error().stack.includes('handleBlockDestroyed')]); return a(v); };
      GameState.addMicroCoins = v => { const c = m(v); window.__cred.push(['micro', c, true]); return c; };
      return { cents: GameState.coinsCents, exp: HudSheets.blockModel().coins.example.creditedCents };
    });
    await tap('#block');
    await pause(900);
    const post = await page.evaluate(() => ({ cents: GameState.coinsCents, cred: window.__cred }));
    // main.js crédite d'abord la part % (addMicroCoins), puis le gain principal (1er addCoins) ; un addCoins suivant
    // vient d'un objectif / d'une mission terminée par ce bloc (handleQuestsCompleted)
    const micro = post.cred.find(c => c[0] === 'micro');
    const mainC = post.cred.find(c => c[0] === 'coins');
    const blockCents = (micro ? micro[1] : 0) + (mainC ? Math.round(mainC[1] * 100) : 0);
    check(tag, 'C crédit réel du bloc = crédit final de la trace', blockCents === pre.exp,
      `bloc ${blockCents} vs trace ${pre.exp} (solde +${post.cents - pre.cents}, appels ${JSON.stringify(post.cred)})`);
    // D bis : fiche ouverte, bloc suivant → la fiche change de bloc
    await page.evaluate(() => { const c = document.getElementById('chest-modal'); if (c && !c.hidden) c.hidden = true; });
    await page.evaluate(PIERRE, 40);
    await page.evaluate(() => HudSheets.open('block'));
    const n1 = await page.evaluate(() => document.querySelector('#hud-modal-body .hud-hero-lv').textContent);
    await page.evaluate(() => { const t = Blocks.TYPES.find(x => x.category === 'terre' && !x.isChest); Blocks.current = { ...Blocks.current, type: t }; renderBlock(); });
    await pause(150);
    const n2 = await page.evaluate(() => document.querySelector('#hud-modal-body .hud-hero-lv').textContent);
    check(tag, 'D bloc suivant : fiche à jour', n1 !== n2, `${n1} → ${n2}`);
    await page.evaluate(() => HudSheets.close());

    // F. Compte riche : 60 souvenirs sur 3 mois, 3 trophées, gros montants
    await page.evaluate(() => {
      const list = [], labels = {};
      for (let i = 0; i < 60; i++) {
        const month = ['2026-10', '2026-11', '2026-12'][i % 3];
        const target = i % 5 === 0 ? { type: 'category', id: 'terre' } : { type: 'all' };
        const source = { eventId: `ev_${month.replace('-', '_')}`, itemId: `o${i}` };
        for (const [kind, value] of [['damage_flat', 0.03], ['coins_pct', 0.7]]) list.push({ kind, value, target, schedule: {}, source });
        labels[`ev_${month.replace('-', '_')}/o${i}`] = { icon: '🎁', names: { fr: `Souvenir au nom assez long ${i}` }, eventNames: { fr: 'Événement' }, month, image: null };
      }
      for (const trophy of ['2026-W47', '2026-W48', '2026-W49']) for (const [kind, value] of [['damage_flat', 0.01], ['coins_pct', 1]]) list.push({ kind, value, target: { type: 'all' }, schedule: {}, source: { trophy } });
      GameState.upgrades.autodig = 5;
      GameState.coinBoost = { multiplier: 2, expiresAt: Date.now() + 600_000 };
      GameState.setEventBonuses(list, null); GameState.eventBonusLabels = labels;
    });
    await page.evaluate(PIERRE, 40);
    await page.evaluate(() => { Blocks.current.reward = 1_234_567; Blocks.current.hp = Blocks.current.maxHp = 1e6; renderBlock(); });
    for (const [k, n] of [['dmg', 6], ['coins', 7]]) {
      await tap(`#block-reward .blk-line-${k}`);
      await pause(200);
      const f = await page.evaluate(() => { const b = document.getElementById('hud-modal-body'), sc = document.getElementById('hud-modal-scroll');
        return { h: b.scrollHeight, view: sc.clientHeight, ov: b.scrollWidth > b.clientWidth + 1 || sc.scrollWidth > sc.clientWidth + 1,
          small: [...b.querySelectorAll('.hud-tab, summary')].filter(x => x.offsetParent && x.getBoundingClientRect().height < 43.5).length,
          raw: /\bblk\.[a-z_]+|\bhud\.[a-z_]+/.test(b.textContent), cut: [...b.querySelectorAll('.hud-tab-v b')].some(x => x.getBoundingClientRect().right > x.closest('.hud-tab').getBoundingClientRect().right || x.getClientRects().length > 1), items: [...b.querySelectorAll('.hud-item')].filter(x => x.checkVisibility()).length }; });
      check(tag, `F ${k} : compact (≤ 1,6 écran), sans longue liste`, f.h <= f.view * 1.6 && f.items <= 4, JSON.stringify(f));
      check(tag, `F ${k} : aucun débordement, cibles ≥ 44 px, aucune clé brute`, !f.ov && !f.small && !f.raw && !f.cut);
      await page.screenshot({ path: `${SHOTS}/blk174-${tag}-${n}-riche-${k}.png` });
      const cat = `details[data-k="blk-${k === 'dmg' ? 'd' : 'c'}-souvenir"]`;
      await tap(`${cat} > summary`);
      await pause(150);
      const g = await page.evaluate(c => { const d = document.querySelector(c); d.querySelector('.hud-items:last-child').scrollIntoView({ block: 'end' });
        const s = document.getElementById('hud-modal-scroll').getBoundingClientRect(), t = document.querySelector('.hud-tabs').getBoundingClientRect();
        return { n: d.querySelectorAll('.hud-item').length, stuck: Math.abs(t.top - s.top) < 3 }; }, cat);
      check(tag, `F ${k} : 48 souvenirs actifs accessibles, onglets et totaux toujours visibles`, g.n === 48 && g.stuck, JSON.stringify(g));
      await page.screenshot({ path: `${SHOTS}/blk174-${tag}-${n}b-deplie-${k}.png` });
      if (k === 'dmg') {
        await page.focus('[data-hud-tab="dmg"]');
        await page.keyboard.press('ArrowRight');
        const kb = await page.evaluate(() => [document.activeElement.dataset.hudTab, document.querySelector('#hud-modal-body [data-sec="coins"]').hidden, document.getElementById('hud-modal-scroll').scrollTop]);
        check(tag, 'F clavier : → passe à Pièces, focus conservé, haut de page', kb[0] === 'coins' && kb[1] === false && kb[2] === 0, JSON.stringify(kb));
        await tap('[data-hud-tab="dmg"]');
        check(tag, 'F toucher un onglet le rouvre', await page.evaluate(() => !document.querySelector('#hud-modal-body [data-sec="dmg"]').hidden));
      }
      await tap('#btn-hud-modal-x');
      await tap(`#block-reward .blk-line-${k}`);
      check(tag, `F ${k} : rouvre repliée`, await page.evaluate(() => document.querySelectorAll('#hud-modal-body details[open]').length === 0));
      await tap('#btn-hud-modal-x');
    }
    check(tag, 'aucune erreur JS', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  const fails = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`\n${results.length - fails}/${results.length} OK`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
