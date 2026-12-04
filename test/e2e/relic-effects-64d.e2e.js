/**
 * Parcours Chromium réels du ticket #64-D (PC 1280×900 et smartphone 390×844), serveur de TEST seulement.
 * Signalement du propriétaire (10/11) : « le boost Auto-Dig du Moteur antique (et les autres ?) ne semble plus
 * fonctionner ». Mesure chiffrée, attendu/observé, des six reliques aux niveaux exacts de sa capture
 * (Œil 4, Cœur 2, Aimant 1, Lentille 1, Griffe 1, Moteur 1), pioche 4, Auto-Dig niveau 0 :
 *  1. Œil du mineur niv.4 : un coup retire 4 + 8 = 12 PV (4 sans relique).
 *  2. Cœur d'or niv.2 : bloc de récompense 100 → +130 pièces (+100 sans relique).
 *  3. Aimant à éclats niv.1 : coffre « fragments » de la mine → montant + 1 ; coffre de boutique → +1.
 *  4. Lentille fissurée niv.1 : multiplicateur de chance 1,20 (1,00 sans).
 *  5. Griffe d'obsidienne niv.1 : même bloc (même graine, même n°) → PV = ceil(base × échelle × 0,9).
 *  6. Moteur antique niv.1, Auto-Dig niveau 0 : 2 dégâts/s mesurés sur 10 s (0 sans relique) ;
 *     • vue Mine affichée ; • joueur dans Collection → Reliques (régression : figé après un bloc) ;
 *     • après F5 (sauvegarde locale) les bonus sont toujours appliqués.
 *  7. Cartes de reliques : bouton « Améliorer » désactivé lisible (opacité 1) + « (manque n) » lisible.
 *
 *   DB_FILE=test-64.sqlite PORT=3101 node server/index.js
 *   DIG_E2E_BASE=http://127.0.0.1:3101 NODE_PATH=<playwright-core> node test/e2e/relic-effects-64d.e2e.js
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
const OWNER_RELICS = { eye_of_miner: 4, golden_heart: 2, shard_magnet: 1, cracked_lens: 1, obsidian_claw: 1, ancient_engine: 1 };

(async () => {
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
  for (const [w, h, tag] of [[1280, 900, 'pc'], [390, 844, 'mob']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: tag === 'mob', isMobile: tag === 'mob' });
    await ctx.addInitScript(() => { localStorage.setItem('dig_lang', 'fr'); localStorage.setItem('dig_tutorial', JSON.stringify({ v: 1, state: 'skipped', step: 0, at: new Date().toISOString() })); });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
    await page.goto(BASE + '/');
    await page.waitForSelector('#block-name:not(:empty)');
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));

    const setRelics = rel => page.evaluate(r => { GameState.relics = { ...r }; GameState.pickaxeLevel = 4; Relics.applyBonuses(); renderStats(); }, rel);
    const hitOnce = () => page.evaluate(() => { const r = document.getElementById('block').getBoundingClientRect(); onBlockHit(r.left + r.width / 2, r.top + r.height / 2, null); });
    const settle = () => page.waitForFunction(() => !blockAnimating, null, { timeout: 5000 });
    const freshBlock = (hp, reward = 1) => page.evaluate(([v, rw]) => {
      Blocks.current.type = Blocks.TYPES.find(t => t.name === 'block.pierre'); Blocks.current.hp = v; Blocks.current.maxHp = v; Blocks.current.reward = rw; renderBlock();
    }, [hp, reward]);

    for (const [label, rel] of [['sans relique', {}], ['reliques du propriétaire', OWNER_RELICS]]) {
      const on = label !== 'sans relique';
      await setRelics(rel);
      // 1. Œil du mineur — un coup manuel sur un bloc de 100 PV
      check(tag, `0 aucun boost de pièces actif (${label})`, (await page.evaluate(() => GameState.getCoinBoostMultiplier())) === 1);
      await freshBlock(100);
      await hitOnce();
      const hpAfter = await page.evaluate(() => Blocks.current.hp);
      check(tag, `1 Œil niv.4 (${label}) : un coup retire ${on ? 12 : 4} PV`, hpAfter === (on ? 88 : 96), `observé ${100 - hpAfter}`);

      // 2. Cœur d'or — bloc pierre de récompense 100 détruit d'un coup
      await freshBlock(1, 100);
      // Seul le gain du bloc est compté (une quête accomplie au même moment ajoute ses propres pièces)
      await page.evaluate(() => { window._coinLog = []; if (!window._origAdd) { window._origAdd = GameState.addCoins; GameState.addCoins = function (n) { window._coinLog.push(n); return window._origAdd.call(this, n); }; } });
      await hitOnce();
      await settle();
      const gain = await page.evaluate(() => window._coinLog[0]);
      check(tag, `2 Cœur niv.2 (${label}) : récompense 100 → +${on ? 130 : 100} pièces`, gain === (on ? 130 : 100), `observé +${gain}`);

      // 3. Aimant à éclats — coffre « fragments » de la mine (même tirage) et coffre de boutique
      const frag = await page.evaluate(() => {
        const table = Chests.TABLES.commun;
        const total = table.reduce((s, r) => s + r.weight, 0);
        let acc = 0, x = null;
        for (const row of table) { if (row.type === 'relics') { x = (acc + row.weight / 2) / total; break; } acc += row.weight; }
        const entry = table.find(r => r.type === 'relics');
        const f0 = GameState.relicFragments;
        const res = Chests.open('commun', () => x);
        const got = GameState.relicFragments - f0;
        GameState.relicFragments = f0;
        return { base: entry.amount, got, res: res.amount, shop: Balance.chestFragmentAmount(entry.amount, Relics.getLevel('shard_magnet')), shopBase: Balance.chestFragmentAmount(entry.amount, 0) };
      });
      check(tag, `3 Aimant niv.1 (${label}) : coffre de la mine ${frag.base} → ${frag.base + (on ? 1 : 0)} fragments`, frag.got === frag.base + (on ? 1 : 0), JSON.stringify(frag));
      check(tag, `3 Aimant niv.1 (${label}) : coffre de boutique +${on ? 1 : 0}`, frag.shop - frag.shopBase === (on ? 1 : 0), `${frag.shopBase} → ${frag.shop}`);

      // 4. Lentille fissurée — multiplicateur de chance des blocs rares
      const luck = await page.evaluate(() => Blocks.luckMultiplier());
      check(tag, `4 Lentille niv.1 (${label}) : chance ×${on ? '1,20' : '1,00'}`, Math.abs(luck - (on ? 1.2 : 1)) < 1e-9, `observé ×${luck}`);

      // 5. Griffe d'obsidienne — même bloc tiré (même graine, même n°) à 44 m
      const claw = await page.evaluate(() => {
        const seq0 = GameState.blockSeq, cur = Blocks.current;
        const b = Blocks.spawn(44);
        GameState.blockSeq = seq0; Blocks.current = cur;
        const hpType = Blocks._pickType(44, 1, Blocks.rng(seq0 + 1, 'hp'));
        return { hp: b.hp, base: hpType.hpBase, scale: 1 + 43 * 0.12 };
      });
      const want = Math.ceil(claw.base * claw.scale * (on ? 0.9 : 1));
      check(tag, `5 Griffe niv.1 (${label}) : PV ${on ? '−10 %' : 'pleins'} (${want})`, claw.hp === want, `observé ${claw.hp}, hpBase ${claw.base}`);

      // 6a. Moteur antique — Auto-Dig niveau 0, 10 s chronométrées, vue Mine, bloc de 1000 PV
      await freshBlock(1000);
      await settle();
      const a0 = await page.evaluate(() => ({ hp: Blocks.current.hp, t: performance.now() }));
      await pause(10_000);
      const a1 = await page.evaluate(() => ({ hp: Blocks.current.hp, t: performance.now() }));
      const dmg = a0.hp - a1.hp, secs = (a1.t - a0.t) / 1000;
      const lo = on ? 2 * Math.floor(secs) - 2 : 0, hi = on ? 2 * Math.ceil(secs) + 2 : 0;
      check(tag, `6 Moteur niv.1 (${label}), Auto-Dig 0, Mine : ${on ? '≈ 20' : '0'} dégâts en 10 s`, dmg >= lo && dmg <= hi, `observé ${dmg} en ${secs.toFixed(1)} s`);
    }

    // 6b. Moteur antique pendant que le joueur regarde Collection → Reliques (régression #26 du 30/10)
    await setRelics(OWNER_RELICS);
    await page.evaluate(() => switchView('collection'));
    await pause(300);
    await page.evaluate(() => { Blocks.current.hp = 2; Blocks.current.maxHp = 2; });
    const b0 = await page.evaluate(() => GameState.seasonStats.autoBlocks);
    await pause(10_000);
    const b1 = await page.evaluate(() => ({ auto: GameState.seasonStats.autoBlocks, anim: blockAnimating, hp: Blocks.current.hp, view: document.getElementById('view-dig').classList.contains('hidden') }));
    check(tag, '6 Moteur niv.1 dans Collection (vue Mine masquée) : l\'Auto-Dig continue (≥ 2 blocs en 10 s)', b1.view && b1.auto - b0 >= 2, `blocs auto +${b1.auto - b0}`);

    // 7. Cartes : boutons désactivés lisibles
    await page.evaluate(() => { GameState.relicFragments = 0; renderRelics(); });
    await pause(200);
    const btn = await page.evaluate(() => {
      const b = document.querySelector('.relic-upgrade-btn:disabled, .relic-unlock-btn:disabled');
      const s = document.querySelector('.relic-shortfall');
      if (!b || !s) return null;
      const cs = getComputedStyle(b), ss = getComputedStyle(s);
      return { op: cs.opacity, color: cs.color, bg: cs.backgroundColor, title: b.title, sOp: ss.opacity, sColor: ss.color, sText: s.textContent };
    });
    check(tag, '7 Bouton désactivé lisible (opacité 1, motif « manque n »)', btn && btn.op === '1' && btn.sOp === '1' && /manque/.test(btn.title), JSON.stringify(btn));
    await page.screenshot({ path: `${SHOTS}/64d-${tag}-reliques.png`, fullPage: false });
    await page.evaluate(() => switchView('dig'));

    // 6c. F5 : bonus repris depuis la sauvegarde
    await page.evaluate(() => Save.save());
    await page.reload();
    await page.waitForSelector('#block-name:not(:empty)');
    const after = await page.evaluate(() => ({ rel: GameState.relics, dmg: GameState.damage, auto: Upgrades.getAutoDigDamage(), mult: Upgrades.getRewardMultiplier(), luck: Blocks.luckMultiplier(), hpr: GameState.relicBonuses.hpReduction, frag: GameState.relicBonuses.relicFragmentBonus }));
    check(tag, '6 F5 : reliques et bonus repris (12 dégâts, 2/s, ×1,3, ×1,2, −10 %, +1)',
      after.dmg === 12 && after.auto === 2 && Math.abs(after.mult - 1.3) < 1e-9 && Math.abs(after.luck - 1.2) < 1e-9 && after.hpr === 0.1 && after.frag === 1, JSON.stringify(after));

    check(tag, 'aucune erreur JS', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  const fails = results.filter(r => r.startsWith('FAIL')).length;
  console.log(fails ? `${fails} ÉCHEC(S)` : 'TOUT OK');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
