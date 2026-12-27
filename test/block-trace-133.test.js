'use strict';
/**
 * #133 — Détail exhaustif des bonus actifs et calcul réel par bloc.
 *
 * La fiche « Détail du bloc » et les deux lignes sous le bloc doivent donner EXACTEMENT ce que le jeu applique :
 *  - dégâts : MicroBonus.clickDamage (coup manuel de main.js), pioche émoussée (#71) ;
 *  - pièces : la destruction d'un bloc (main.js _blockCoins → BlockTrace.coinsNow) ; on exécute le VRAI code de
 *    main.js sur un portefeuille réel et on compare le crédit au centime avec la trace.
 * Combinaisons : pioche + reliques + souvenirs (dont conditionnels) + trophée + Pionnier, boost, bonus du jour,
 * expiration, arrondi au supérieur, fraction < 0,01, coffre, langues FR/EN/NL/ES.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const BlockTrace = require('../public/js/blockTrace');
// La destruction réelle lit Date.now() : horloge figée au jeudi 10/12/2026 (THU), où le bonus du jour du scénario est
// actif, pour ne pas dépendre du jour réel du passage des tests
require('./helpers/frozen-clock').freezeClock('2026-12-10T11:00:00Z');

function client({ lang = 'fr' } = {}) {
  const store = new Map();
  const ctx = {
    console, Intl, URLSearchParams, Math, Date, JSON,
    location: { search: '' },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    document: { documentElement: {}, querySelectorAll: () => [], head: { appendChild() {} }, createElement: () => ({}), getElementById: () => null, hidden: true },
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('public/js/languages.js'), ctx);
  vm.runInContext(`${read('public/js/i18n.js')}\n;this.I18n = I18n; this.t = t;`, ctx);
  ctx.I18n.setLang(lang);
  for (const f of ['escapeHtml.js', 'balance.js', 'gameState.js', 'numFmt.js', 'microBonus.js', 'upgrades.js', 'relics.js', 'pickaxeCharges.js', 'blockTrace.js', 'hudSheets.js']) {
    vm.runInContext(read(`public/js/${f}`), ctx, { filename: f });
  }
  // Code RÉEL du crédit des pièces, extrait de main.js (aucune recopie de la formule dans le test)
  const main = read('public/js/main.js');
  const fn = main.slice(main.indexOf('function _blockCoins('), main.indexOf('/**\n * Gain des souvenirs affiché pendant le minage'));
  vm.runInContext(`${fn}\nthis.blockCoins = _blockCoins;`, ctx);
  vm.runInContext(`this.Blocks = { current: null, displayName: t => t.name };
    this.GS = GameState; this.H = HudSheets; this.MB = MicroBonus; this.PC = PickaxeCharges; this.R = Relics; this.U = Upgrades; this.B = Balance; this.BT = BlockTrace;`, ctx);
  return ctx;
}

const pierre = { name: 'Pierre', category: 'pierre', isChest: false, rarityKey: 'commun' };
const bonus = (kind, value, target = { type: 'all' }, extra = {}) => ({ kind, value, target, schedule: {}, ...extra });
const sv = (item, ev = 'noel_2026') => ({ source: { eventId: ev, itemId: item } });

/** Destruction réelle (main.js) : crédit en centimes ajouté au solde par CE bloc. */
function destroy(c, reward, type) {
  const before = c.GS.coinsCents;
  const sc = c.blockCoins(reward, type);
  c.GS.addCoins(sc.main);
  return { delta: c.GS.coinsCents - before, sc };
}

function richPlayer(c, nowMs) {
  c.GS.pickaxeLevel = 6;
  c.GS.upgrades.bag = 4;                        // × 2,2 (0,3 par niveau)
  c.GS.relics = { eye_of_miner: 1, golden_heart: 2 };
  c.R.applyBonuses();
  c.B.economy.coinGainMultiplier = 1.5;
  c.GS.coinBoost = { multiplier: 2, expiresAt: nowMs + 90_000 };
  c.GS.setDayBoost({ pct: 10, endsAt: nowMs + 3_600_000 }, nowMs);
  c.GS.setEventBonuses([
    bonus('damage_flat', 0.05, { type: 'all' }, sv('etoile')),
    bonus('damage_flat', 0.02, { type: 'category', id: 'minerai' }, sv('cloche')),          // autre famille → inactif
    bonus('damage_flat', 0.03, { type: 'all' }, { schedule: { weekdays: [7] }, ...sv('sapin') }), // dimanche seulement
    bonus('damage_flat', 0.01, { type: 'all' }, { source: { trophy: '2026-W49' } }),
    bonus('damage_flat', 0.5, { type: 'all' }, { source: { pioneer: true } }),
    bonus('coins_pct', 1, { type: 'all' }, sv('etoile')),
    bonus('coins_pct', 0.3, { type: 'category', id: 'pierre' }, sv('bougie')),
    bonus('coins_pct', 2, { type: 'category', id: 'terre' }, sv('neige')),                // inactif sur Pierre
    bonus('coins_pct', 1, { type: 'all' }, { source: { trophy: '2026-W49' } }),
  ], null);
  c.GS.eventBonusLabels = {
    'noel_2026/etoile': { icon: '⭐', names: { fr: 'Étoile du sapin', en: 'Tree star' }, eventIcon: '🎄', eventNames: { fr: 'Noël' }, month: '2026-12', image: `/api/collections/images/${'b'.repeat(64)}.png` },
    'noel_2026/bougie': { icon: '🕯️', names: { fr: 'Bougie' }, eventIcon: '🎄', eventNames: { fr: 'Noël' }, month: '2026-12', image: null },
  };
}

const THU = Date.parse('2026-12-10T11:00:00Z');   // jeudi à Bruxelles

test('BlockTrace.coins reproduit l\'expression historique du moteur (ordre des facteurs et arrondi au supérieur)', () => {
  for (const reward of [1, 7, 25, 154, 9_999, 123_456]) {
    for (const rm of [1, 1.3, 2.2, 3.4 * 1.3 * 1.5]) {
      for (const boost of [1, 2, 3]) {
        for (const day of [1, 1.1, 1.25]) {
          const ct = BlockTrace.coins({ reward, rewardMult: rm, boostMult: boost, dayMult: day, pct: 1.3 });
          assert.strictEqual(ct.main, Math.ceil(reward * rm * boost * day));
          assert.strictEqual(ct.part, reward * rm * boost * day * 1.3 / 100);
        }
      }
    }
  }
  // Artefact flottant connu (signalé à #129, formule inchangée) : 25 × 2,2 = 55,000…01 → 56, la trace le montre tel quel
  assert.strictEqual(BlockTrace.coins({ reward: 25, rewardMult: 2.2 }).main, 56);
  // Fraction < 0,01 : rien crédité, gardée ; sub existant complété
  let ct = BlockTrace.coins({ reward: 1, pct: 0.1 });
  assert.deepStrictEqual([ct.partCents, ct.subAfter, ct.creditedCents], [0, 1_000, 100]);   // 0,001 pièce = 1 000 millionièmes
  ct = BlockTrace.coins({ reward: 1, pct: 0.1, sub: 9_995 });
  assert.deepStrictEqual([ct.partCents, ct.subAfter, ct.creditedCents], [1, 995, 101]);
  assert.strictEqual(BlockTrace.coins({ reward: 0, pct: 5 }).creditedCents, 0);
  assert.strictEqual(BlockTrace.hitsToBreak(10, 3), 4);
  assert.strictEqual(BlockTrace.hitsToBreak(9.06, 3.02), 3);
  assert.strictEqual(BlockTrace.hitsToBreak(5, 0), Infinity);
});

test('combinaison complète : dégâts de la trace = coup réel ; pièces de la trace = crédit réel au centime', () => {
  const c = client();
  const now = THU;
  richPlayer(c, now);
  c.Blocks.current = { type: pierre, hp: 40, maxHp: 55, reward: 154, depth: 30, seq: 3 };
  const m = c.H.blockModel(now);
  // Dégâts : même valeur que onBlockHit (main.js)
  const engine = c.MB.clickDamage(c.GS.damage, c.GS.eventBonuses, { block: pierre, cap: c.GS.eventBonusCaps.damage, nowMs: now });
  assert.strictEqual(m.damage.total, engine);
  assert.strictEqual(m.damage.full, engine);
  // Sources additives actives (ordre du moteur) : niveau, relique, souvenir, trophée, Pionnier
  const on = m.damage.steps.filter(s => s.active);
  assert.deepStrictEqual(Array.from(on, x => x).map(s => s.key), ['level', 'relic', 'souvenir', 'trophy', 'pioneer']);
  assert.strictEqual(c.GS.normAmount(on.reduce((a, s) => a + s.value, 0)), engine, 'somme des sources actives = total appliqué');
  // Inactifs (autre famille, autre jour) : présents, avec leur raison, jamais comptés
  const off = m.damage.steps.filter(s => !s.active);
  assert.deepStrictEqual(Array.from(off, s => s.why).sort(), ['block', 'time']);
  assert.ok(off.every(s => s.whyText));
  assert.strictEqual(m.damage.gain, c.GS.normAmount(engine - m.damage.levelDamage));
  // Coups nécessaires (déterministe sans pioche à charges)
  assert.strictEqual(m.hits.exact, true);
  assert.strictEqual(m.hits.n, BlockTrace.hitsToBreak(40, engine));

  // Pièces : trace calculée AVANT, puis destruction réelle (main.js) sur le portefeuille
  const ex = m.coins.example;
  c.GS.coinsCents = 12_345; c.GS.coinSub = 9_000;
  const ex2 = c.H.blockModel(now).coins.example;   // dépend de la fraction en réserve
  const real = destroy(c, 154, pierre);
  // (la destruction réelle utilise Date.now() : boost et bonus du jour sont actifs aux deux instants)
  assert.strictEqual(real.delta, ex2.creditedCents);
  assert.strictEqual(real.sc.main, ex.main);
  // Groupe multiplicatif dans l'ordre : Sac, relique, réglage, boost, bonus du jour
  assert.deepStrictEqual(Array.from(m.coins.factors, f => f.key), ['bag', 'relic', 'event', 'boost', 'day']);
  assert.ok(m.coins.factors.every(f => f.active));
  const product = m.coins.factors.reduce((p, f) => p * f.mult, 1);
  assert.ok(Math.abs(product - m.coins.mult) < 1e-9);
  // Groupe additif « % » : 1 + 0,3 + 1 actifs (souvenir terre inactif), part par source exacte (somme = part)
  assert.strictEqual(m.coins.pct, 2.3);
  const pon = m.coins.pctSrc.filter(s => s.active);
  assert.strictEqual(pon.length, 3);
  assert.ok(Math.abs(pon.reduce((a, s) => a + s.coins, 0) - ex.part) < 1e-9);
  assert.deepStrictEqual(Array.from(m.coins.pctSrc.filter(s => !s.active), s => s.why), ['block']);
  // Récompense prévue (exacte) ≠ crédit final (centimes entiers ajoutés maintenant)
  assert.ok(Math.abs(ex.trace.expected - (ex.main + ex.part)) < 1e-9);
  assert.strictEqual(m.coins.gainCents, ex.creditedCents - 15_400);
});

test('synthèse sous le bloc : totaux réels, identiques à la trace ; image et mois réels dans la fiche', () => {
  const c = client();
  const now = Date.now();
  richPlayer(c, now);
  c.Blocks.current = { type: pierre, hp: 40, maxHp: 55, reward: 154, depth: 30, seq: 3 };
  const m = c.H.blockModel(now);
  const html = c.H.blockLinesHtml(now);
  assert.match(html, new RegExp(`data-blk="dmg"[^]*<b class="blk-v">${c.H.num(m.damage.total).replace('.', '\\.')}</b>`));
  const credited = vm.runInContext(`NumFmt.coinsExact(${m.coins.example.creditedCents})`, c);
  assert.ok(html.includes(`>${credited}</b>`), 'pièces créditées affichées');
  // #195 : le gain n'est plus affiché à côté du total (infobulle et fiche) ; un repère unique signale un bonus actif
  assert.ok(html.includes(`(+${c.H.num(m.damage.gain)})`), 'gain de dégâts dans l\'infobulle');
  assert.doesNotMatch(html.replace(/title="[^"]*"/g, ''), /\+|⚡|🎁|✨/, 'ni gain ni accumulation d\'emojis à l\'écran');
  assert.match(html, /^<div class="blk-lines" data-fx="1">/);
  const sheet = c.H.blockHtml(m);
  assert.ok(sheet.includes(`src="/api/collections/images/${'b'.repeat(64)}.png"`), 'image publiée du souvenir');
  assert.ok(sheet.includes('Étoile du sapin') && /décembre 2026/.test(sheet), 'nom exact et mois');
  assert.ok(sheet.includes('🕯️'), 'sans image : emoji du souvenir');
  assert.ok(sheet.includes('data-sec="dmg"') && sheet.includes('data-sec="coins"'));
  // Récompense prévue tronquée à 4 décimales, jamais arrondie au-dessus du crédit réel (ex. 978,6897 et pas 978,69)
  const exp = m.coins.example.trace.expected;
  const shown = (Math.trunc(exp * 10_000 + 1e-7) / 10_000).toLocaleString('fr', { maximumFractionDigits: 4 });
  assert.ok(sheet.includes(`>${shown}<`), `prévue ${shown}`);
  assert.doesNotMatch(sheet, /blk\.|hud\.[a-z_]+/, 'aucune clé de traduction brute');
});

test('expiration du boost et du bonus du jour : la trace suit, comme le crédit', () => {
  const c = client();
  const now = Date.now();
  richPlayer(c, now);
  c.Blocks.current = { type: pierre, hp: 40, maxHp: 55, reward: 154, depth: 30, seq: 3 };
  const before = c.H.blockModel(now).coins;
  const later = now + 2 * 3_600_000;   // boost (90 s) et bonus du jour (1 h) terminés
  const after = c.H.blockModel(later).coins;
  assert.deepStrictEqual(Array.from(after.factors.filter(f => !f.active), f => f.key), ['boost', 'day']);
  assert.ok(after.example.creditedCents < before.example.creditedCents);
  assert.strictEqual(after.example.main, BlockTrace.coins({ reward: 154, rewardMult: c.U.getRewardMultiplier() }).main);
  assert.match(c.H.blockHtml(c.H.blockModel(later)), /Boost temporaire : aucun/);
});

test('pioche à charges : émoussée = 1 dégât ; réserve insuffisante = coups estimés', () => {
  const c = client();
  const now = Date.now();
  c.GS.pickaxeLevel = 3;
  c.R.applyBonuses();
  c.Blocks.current = { type: pierre, hp: 30, maxHp: 30, reward: 10, depth: 5, seq: 1 };
  vm.runInContext(`PickaxeCharges.isActive = () => true; PickaxeCharges.isFull = () => true; PickaxeCharges.capacity = () => 100;
    PickaxeCharges.regenSeconds = () => 10; PickaxeCharges.msUntilResume = () => 0; PickaxeCharges.msUntilFull = () => 0;`, c);
  c.GS.pickaxe = { charges: 4, depleted: false };
  let m = c.H.blockModel(now);
  assert.strictEqual(m.damage.total, 3);
  assert.strictEqual(m.hits.exact, false);
  assert.strictEqual(m.hits.n, 4 + 18);   // 4 coups à 3 puis 18 coups émoussés à 1
  vm.runInContext('PickaxeCharges.isFull = () => false;', c);
  c.GS.pickaxe = { charges: 0, depleted: true };
  m = c.H.blockModel(now);
  assert.strictEqual(m.damage.blunt, true);
  assert.strictEqual(m.damage.total, 1);
  assert.match(c.H.blockLinesHtml(now), /1 🪫/);
});

test('coffre : aucun calcul de pièces inventé ; Auto-Dig à part, sans bonus de collection', () => {
  const c = client();
  const now = Date.now();
  c.GS.upgrades.autodig = 3;
  c.GS.setEventBonuses([bonus('damage_flat', 0.05, { type: 'all' }, sv('etoile'))], null);
  c.Blocks.current = { type: { name: 'Coffre', category: 'coffre', isChest: true, rarityKey: 'rare' }, hp: 12, maxHp: 12, reward: 0, depth: 9, seq: 2 };
  const m = c.H.blockModel(now);
  assert.strictEqual(m.coins.example, null);
  assert.strictEqual(m.coins.chest, true);
  assert.strictEqual(m.autodig.dps, 3);
  assert.strictEqual(m.autodig.seconds, 4);
  assert.match(c.H.blockHtml(m), /Auto-Dig/);
  // bloc festif : l'Auto-Dig attend
  c.Blocks.current = { type: pierre, hp: 12, maxHp: 12, reward: 4, depth: 9, seq: 2, festiveId: 'f1' };
  assert.strictEqual(c.H.blockModel(now).autodig.applies, false);
});

test('FR/EN/NL/ES : mêmes clés « blk », fiche rendue sans clé brute', () => {
  const src = read('public/js/i18n.js');
  const blocks = [...src.matchAll(/\n {6}blk: \{\n([^]*?)\n {6}\},/g)].map(m => [...m[1].matchAll(/^ {8}([a-z_]+):/gm)].map(x => x[1]).sort().join(','));
  assert.strictEqual(blocks.length, 4);
  assert.ok(blocks.every(b => b === blocks[0]));
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    const c = client({ lang });
    const now = Date.now();
    richPlayer(c, now);
    c.Blocks.current = { type: pierre, hp: 40, maxHp: 55, reward: 154, depth: 30, seq: 3 };
    const html = c.H.blockHtml(c.H.blockModel(now)) + c.H.blockLinesHtml(now);
    assert.doesNotMatch(html, /\bblk\.[a-z_]+|\bhud\.[a-z_]+/, lang);
  }
});

test('intégration : script chargé avant la fiche et main.js ; crédit de main.js passe par BlockTrace', () => {
  const html = read('public/index.html');
  const i = html.indexOf('js/blockTrace.js');
  assert.ok(i > html.indexOf('js/upgrades.js') && i < html.indexOf('js/hudSheets.js') && i < html.indexOf('js/main.js'));
  const main = read('public/js/main.js');
  assert.match(main, /const ct = BlockTrace\.coinsNow\(baseReward, type\);/);
  assert.match(main, /const sc = _blockCoins\(baseReward, type\);\n\s+const reward = sc\.main;/);
  // Aucun appel réseau par coup : la fiche et les lignes ne font aucune requête
  const hud = read('public/js/hudSheets.js');
  assert.doesNotMatch(hud, /fetch\(|_apiFetch|XMLHttpRequest/);
});

// ── #174 : fiche compacte (deux onglets, catégories repliées) ────────────────────
/** Joueur avec plusieurs dizaines de souvenirs sur trois mois, trois trophées, et des bonus conditionnels. */
function hugePlayer(c, now) {
  richPlayer(c, now);
  const list = [], labels = {};
  for (let i = 0; i < 60; i++) {
    const month = ['2026-10', '2026-11', '2026-12'][i % 3];
    const target = i % 5 === 0 ? { type: 'category', id: 'terre' } : { type: 'all' };
    const src = { source: { eventId: `ev_${month.replace('-', '_')}`, itemId: `o${i}` } };
    list.push(bonus('damage_flat', 0.03, target, src), bonus('coins_pct', 0.7, target, src));
    labels[`ev_${month.replace('-', '_')}/o${i}`] = { icon: '🎁', names: { fr: `Objet ${i}` }, eventNames: { fr: 'Événement' }, month, image: null };
  }
  for (const w of ['2026-W47', '2026-W48', '2026-W49']) list.push(bonus('damage_flat', 0.01, { type: 'all' }, { source: { trophy: w } }), bonus('coins_pct', 1, { type: 'all' }, { source: { trophy: w } }));
  c.GS.setEventBonuses(list, null);
  c.GS.eventBonusLabels = labels;
  c.Blocks.current = { type: pierre, hp: 40, maxHp: 55, reward: 154, depth: 30, seq: 3 };
}

test('#174 : deux onglets portant le total réel ; un seul panneau visible, celui demandé', () => {
  const c = client();
  hugePlayer(c, THU);
  const m = c.H.blockModel(THU);
  for (const [tab, other] of [['dmg', 'coins'], ['coins', 'dmg']]) {
    const html = c.H.blockHtml(m, tab);
    assert.match(html, new RegExp(`id="hud-tab-${tab}"[^>]*aria-selected="true" tabindex="0"`));
    assert.match(html, new RegExp(`id="hud-tab-${other}"[^>]*aria-selected="false" tabindex="-1"`));
    assert.match(html, new RegExp(`id="hud-tabp-${tab}"[^>]*data-sec="${tab}">`));
    assert.match(html, new RegExp(`id="hud-tabp-${other}"[^>]*data-sec="${other}" hidden>`));
    assert.ok(html.includes(`<b class="hud-dmg">${c.H.num(m.damage.total)}</b> <span`), 'total du coup dans l\'onglet');
    const cr = vm.runInContext(`NumFmt.coinsExact(${m.coins.example.creditedCents})`, c);
    assert.ok(html.includes(`<b class="hud-coins">${cr}</b> <span`), 'crédit final dans l\'onglet');
  }
});

test('#174 : compte riche — tout est replié par défaut, rien n\'est perdu, les sous-totaux font le total', () => {
  const c = client();
  hugePlayer(c, THU);
  const m = c.H.blockModel(THU);
  const html = c.H.blockHtml(m, 'dmg');
  assert.doesNotMatch(html, /<details[^>]* open/);
  // Hors sections repliées : au plus une source isolée par catégorie
  const visible = html.replace(/<details[^]*?<\/details>/g, '');
  assert.ok((visible.match(/class="hud-item /g) || []).length <= 4, 'pas de longue liste ouverte');
  // Chaque source (active ou non) reste présente une fois, avec son nom
  const count = (html.match(/class="hud-item /g) || []).length;
  assert.strictEqual(count, m.damage.steps.filter(s => s.key !== 'level').length + m.coins.pctSrc.length);
  for (let i = 0; i < 60; i++) assert.strictEqual(html.split(`>Objet ${i}<`).length - 1, 2, `objet ${i} dans les deux onglets`);
  // Sous-totaux = moteur
  const on = m.damage.steps.filter(s => s.active);
  const sub = key => c.GS.normAmount(on.filter(s => s.key === key).reduce((a, s) => a + s.value, 0));
  assert.strictEqual(c.GS.normAmount(m.damage.base + sub('souvenir') + sub('trophy') + sub('pioneer') + sub('forge')), m.damage.full);
  const summary = k => (html.match(new RegExp(`data-k="${k}"><summary>([^]*?)</summary>`)) || [])[1] || '';
  assert.ok(summary('blk-d-souvenir').includes('(48)') && summary('blk-d-souvenir').includes(`+${c.H.num(sub('souvenir'))}<`), summary('blk-d-souvenir'));
  assert.ok(summary('blk-d-trophy').includes('(3)'));
  const pon = m.coins.pctSrc.filter(s => s.active);
  assert.ok(summary('blk-c-souvenir').includes(`+${c.H.num(pon.filter(s => s.family === 'souvenir').reduce((a, s) => a + s.value, 0))} %`), summary('blk-c-souvenir'));
  // Mois : du plus récent au plus ancien ; inactifs rangés avec leur raison
  assert.ok(html.indexOf('décembre 2026 (') < html.indexOf('novembre 2026 (') && html.indexOf('novembre 2026 (') < html.indexOf('octobre 2026 ('));
  assert.match(html, /data-k="blk-doff">[^]*?Pour un autre bloc \(12\)[^]*?Terre seulement/);
});

test('#174 : ouverture par la pastille touchée ; « pioche économe » détaille ses sources', () => {
  const main = read('public/js/main.js');
  assert.match(main, /HudSheets\.open\('block', btn, btn\.dataset\.blk\)/);
  const c = client();
  c.Blocks.current = { type: pierre, hp: 30, maxHp: 30, reward: 10, depth: 5, seq: 1 };
  vm.runInContext(`PickaxeCharges.isActive = () => true; PickaxeCharges.isFull = () => true; PickaxeCharges.capacity = () => 100;
    PickaxeCharges.regenSeconds = () => 10; PickaxeCharges.msUntilResume = () => 0; PickaxeCharges.msUntilFull = () => 0;`, c);
  c.GS.pickaxe = { charges: 90, depleted: false };
  c.GS.setEventBonuses([bonus('charge_save_pct', 2, { type: 'all' }, sv('etoile'))], null);
  c.GS.eventBonusLabels = { 'noel_2026/etoile': { icon: '⭐', names: { fr: 'Étoile du sapin' }, month: '2026-12' } };
  const html = c.H.blockHtml(c.H.blockModel(THU));
  assert.match(html, /data-k="blk-save"><summary>[^]*?2 %[^]*?<\/summary>[^]*?Étoile du sapin/);
});
