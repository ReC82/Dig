'use strict';
/**
 * #156 — Minage mobile : disposition des lignes « dégâts » et « pièces » sous le bloc stable d'un bloc à l'autre
 * (captures du propriétaire du 21/12 : grès 633,90 (+595,90) côte à côte, granite 1 334,11 (+1 254,11) passé à la
 * ligne → bouton « Doubler la récompense » déplacé).
 *
 * Vérifie : grille fixe (minmax(0, …fr)), hauteur réservée, une seule ligne par cellule, deux rangées fixes sous
 * 360 px ; montants courts (exacts jusqu'à 9 999,99 / gain exact sous 1 000, puis K/M) avec la valeur exacte dans
 * l'infobulle ; toujours deux cellules ; indication du bloc festif sortie des lignes ; aucun calcul changé
 * (le montant crédité reste celui de BlockTrace). La stabilité réelle en pixels (320/360/390/PC × FR/EN/NL/ES ×
 * valeurs extrêmes × bonus actifs/inactifs) est mesurée dans le navigateur (rapport du ticket).
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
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
  vm.runInContext(`this.Blocks = { current: null, displayName: t => t.name };
    this.GS = GameState; this.H = HudSheets; this.NF = NumFmt; this.R = Relics;`, ctx);
  return ctx;
}

const granite = { name: 'Granite', category: 'pierre', isChest: false, rarityKey: 'commun' };
const NOW = Date.parse('2026-12-10T11:00:00Z');

/** Pièces créditées de CE bloc (même modèle que la fiche, lui-même testé contre main.js dans #133). */
const credited = (c, now) => c.H.coinsModel(now).example.creditedCents;
const coinCell = html => html.slice(html.indexOf('data-blk="coins"'));

test('valeurs du bloc : exactes jusqu\'à 9 999,99, compactes au-delà ; gain exact sous 1 000 ; exact dans l\'infobulle', () => {
  const c = client();
  c.GS.pickaxeLevel = 20; c.R.applyBonuses();
  c.GS.coinBoost = { multiplier: 2, expiresAt: NOW + 90_000 };
  for (const [reward, expectExactValue, expectExactGain] of [[300, true, true], [667, true, false], [4_999, true, false], [50_000, false, false]]) {
    c.Blocks.current = { type: granite, hp: 10, maxHp: 10, reward, depth: 40, seq: 1 };
    const html = c.H.blockLinesHtml(NOW);
    const cents = credited(c, NOW);
    const gainCents = cents - reward * 100;
    const exact = c.NF.coinsExact(cents);
    const shown = exactValue => (exactValue ? exact : c.NF.coinsCompact(cents));
    assert.ok(coinCell(html).includes(`<b class="blk-v reward-final">${shown(expectExactValue)}</b>`), `valeur ${reward} → ${shown(expectExactValue)}`);
    const g = expectExactGain ? c.NF.coinsExact(gainCents) : c.NF.coinsCompact(gainCents);
    assert.ok(coinCell(html).includes(`<span class="blk-gain">+${g}</span>`), `gain ${reward} → +${g}`);
    // Infobulle : montant exact et gain exact, quel que soit l'affichage court
    assert.ok(coinCell(html).includes(`title="${exact} / bloc (+${c.NF.coinsExact(gainCents)})`), 'infobulle exacte');
  }
});

test('cas des captures : 1 334,11 reste exact, +1 254,11 devient +1,25K ; 633,90 (+595,90) inchangé', () => {
  const c = client();
  assert.strictEqual(vm.runInContext('NumFmt.coinsExact(133411)', c), '1\u202f334,11');
  const shortOf = (cents, limit) => (Math.abs(cents) < limit ? c.NF.coinsExact(cents) : c.NF.coinsCompact(cents));
  assert.strictEqual(shortOf(133411, 1_000_000), c.NF.coinsExact(133411));
  assert.strictEqual(shortOf(125411, 100_000), '1,25K');
  assert.strictEqual(shortOf(63390, 1_000_000), '633,90');
  assert.strictEqual(shortOf(59590, 100_000), '595,90');
  // la règle du code est bien celle-ci (seuils écrits une seule fois)
  const hud = read('public/js/hudSheets.js');
  assert.match(hud, /const COINS_EXACT_MAX = 1_000_000;/);
  assert.match(hud, /const GAIN_EXACT_MAX = 100_000;/);
});

test('toujours deux cellules, jamais de texte libre entre elles ; bloc sans pièces → cellule réservée', () => {
  const c = client();
  c.Blocks.current = { type: granite, hp: 10, maxHp: 10, reward: 38, depth: 4, seq: 1 };
  let html = c.H.blockLinesHtml(NOW);
  assert.match(html, /^<div class="blk-lines"><button [^>]*data-blk="dmg"[^]*<\/button><button [^>]*data-blk="coins"[^]*<\/button><\/div>$/);
  c.Blocks.current = { type: granite, hp: 10, maxHp: 10, reward: 0, depth: 4, seq: 1 };
  html = c.H.blockLinesHtml(NOW);
  assert.match(html, /<span class="blk-line blk-line-empty" aria-hidden="true"><\/span><\/div>$/);
  c.Blocks.current = { type: { name: 'Coffre', category: 'coffre', isChest: true, rarityKey: 'rare' }, hp: 10, maxHp: 10, reward: 0, depth: 4, seq: 1 };
  assert.match(c.H.blockLinesHtml(NOW), /data-blk="coins"[^>]*><span class="reward-chest">/);
});

test('dégâts : exacts sous 1 000, compacts au-delà, exacts dans l\'infobulle', () => {
  const c = client();
  c.GS.pickaxeLevel = 12; c.R.applyBonuses();
  c.Blocks.current = { type: granite, hp: 10, maxHp: 10, reward: 5, depth: 4, seq: 1 };
  assert.match(c.H.blockLinesHtml(NOW), /data-blk="dmg"[^>]*title="12 \/ coup — [^"]+"><span class="blk-ic" aria-hidden="true">⚔️<\/span><b class="blk-v">12<\/b>/);
  c.GS.pickaxeLevel = 2_500; c.R.applyBonuses();
  const html = c.H.blockLinesHtml(NOW);
  assert.ok(html.includes(`<b class="blk-v">${c.NF.coinsCompact(c.H.pickaxeModel(NOW).total * 100)}</b>`), 'dégâts compacts');
  assert.ok(html.includes(`title="${c.H.num(c.H.pickaxeModel(NOW).total)} / coup`), 'dégâts exacts en infobulle');
});

test('bloc festif : repère 🎄 dans la ligne des pièces ; l\'indication longue n\'est plus dans les lignes', () => {
  const c = client();
  c.Blocks.current = { type: granite, hp: 10, maxHp: 10, reward: 38, depth: 4, seq: 1, festiveId: 'f1' };
  const html = c.H.blockLinesHtml(NOW);
  assert.match(coinCell(html), /<span class="blk-tags" aria-hidden="true">[^<]*🎄<\/span>/);
  const main = read('public/js/main.js');
  assert.doesNotMatch(main, /rewardHtml \+= `<span class="festive-hint">/);
  assert.match(main, /elFestiveHint\.textContent = festiveTxt; elFestiveHint\.hidden = !festiveTxt;/);
  const index = read('public/index.html');
  const zone = index.indexOf('<div id="bonus-zone">');
  const hint = index.indexOf('<div id="festive-hint" class="festive-hint" hidden></div>');
  assert.ok(zone > 0 && hint > zone && hint > index.indexOf('<div id="bonus-timer"'), 'indication sous le bouton Doubler');
});

test('CSS : grille fixe minmax(0, …fr), hauteur réservée, une ligne par cellule, deux rangées fixes sous 360 px', () => {
  const css = read('public/css/style.css');
  const rule = sel => { const m = css.match(new RegExp(`${sel.replace(/[.#]/g, '\\$&')} \\{([^}]*)\\}`)); return m ? m[1] : ''; };
  assert.match(rule('#block-reward'), /height: var\(--blk-h\);/);
  assert.doesNotMatch(rule('#block-reward'), /min-height/, 'hauteur fixe, pas minimale');
  assert.match(rule('#block-reward .blk-lines'), /display: grid; grid-template-columns: minmax\(0, 2fr\) minmax\(0, 3fr\);/);
  assert.doesNotMatch(rule('#block-reward .blk-lines'), /flex-wrap/);
  const line = rule('#block-reward .blk-line');
  assert.match(line, /white-space: nowrap;/);
  assert.match(line, /min-width: 0; height: var\(--blk-h\);/);
  assert.match(line, /overflow: hidden;/);
  assert.match(css, /@media \(max-width: 359px\) \{\n {2}#block-reward \{ height: calc\(var\(--blk-h\) \* 2 \+ 6px\); \}\n {2}#block-reward \.blk-lines \{ grid-template-columns: minmax\(0, 1fr\); grid-template-rows: var\(--blk-h\) var\(--blk-h\); \}/);
  assert.match(css, /@container \(max-width: 200px\) \{ #block-reward \.blk-u \{ display: none; \} \}/);
});

test('FR/EN/NL/ES : lignes rendues sans clé brute, même structure', () => {
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    const c = client({ lang });
    c.GS.coinBoost = { multiplier: 2, expiresAt: NOW + 90_000 };
    c.Blocks.current = { type: granite, hp: 10, maxHp: 10, reward: 667, depth: 40, seq: 1, festiveId: 'f' };
    const html = c.H.blockLinesHtml(NOW);
    assert.doesNotMatch(html, /\bblk\.[a-z_]+|\bui\.[a-z_]+/, lang);
    assert.strictEqual((html.match(/class="blk-line /g) || []).length, 2, lang);
  }
});

test('jauge de la pioche : hauteur du bouton « Recharger » réservée (plus de saut quand elle quitte « pleine »)', () => {
  const css = read('public/css/style.css');
  assert.match(css, /\.pick-charges-row \{[^}]*min-height: 24px;/);
  assert.match(css, /\.pick-charges-btn \{[^}]*min-height: 24px;/);
});
