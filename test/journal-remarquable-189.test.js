/**
 * Tests du ticket #189 : le journal du joueur ne garde que les événements remarquables.
 *  - tri à l'écriture par type d'événement (`ev`), jamais par texte : le banal n'évince rien ;
 *  - vraies fonctions du jeu (bombe, fenêtre de coffre, coffre de boutique, message d'événement) sur un journal réel ;
 *  - anciennes entrées ordinaires écartées à la lecture dans toutes les langues, gains rares conservés.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const MAIN = read('public/js/main.js');
const fn = name => {
  const m = MAIN.match(new RegExp(`(?:async )?function ${name}\\([\\s\\S]*?\\n\\}`));
  assert.ok(m, `fonction ${name} introuvable`);
  return m[0];
};

/** Dictionnaires intégrés + pilote italien, lus par l'outil i18n. */
const lib = require('../tools/i18n/lib.js');
const DICTS = { ...lib.builtinDictionaries() };
const text = (lang, key, v) => {
  let s = lib.flatten(DICTS[lang])[key];
  if (s && typeof s === 'object') s = v[s.$n || 'n'] === 1 ? s.one : s.other;
  return s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
};

function world(store = new Map()) {
  const toasts = [];
  const el = () => ({ style: {}, classList: { add() {}, remove() {} }, hidden: true, offsetWidth: 1, textContent: '', innerHTML: '',
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }) });
  const els = new Map();
  const ctx = vm.createContext({
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    document: { getElementById: id => { if (!els.has(id)) els.set(id, el()); return els.get(id); } },
    DigToasts: { show: x => toasts.push(x) },
    t: (k, v = {}) => (k.startsWith('ui.') || k.startsWith('notif.') ? text('fr', k, v) : k),
    _rageBusy: () => false,   // #120 : hors Rage, fenêtre de coffre immédiate
    isViewActive: () => false, _minelogOpen: () => false, _updateMinelogDot: () => {},
    IconLibrary: { render() {} }, UiIcons: { html: () => '' }, elBlock: el(), blockAnimating: false,
    GameState: { stats: { minedByType: {} }, nextDepth() {}, collection: [], relicBonuses: {} },
    Blocks: { current: null, idOf: x => x.id, natureOf: b => b.type },
    Collection: { getById: () => null }, I18n: { getCurrent: () => 'fr' },
    Save: { save() {} }, _antibotRecipe: false, DigKeys: { tr: k => k }, BLOCK_BREAK_FALLBACK_MS: 0,
    spawnParticles() {}, screenFlash() {}, spawnFloatText() {}, renderStats() {}, _onBlockAnimEnd() {},
  });
  vm.runInContext([read('public/js/notifLog.js'), 'this.NotifLog = this.NotifLog || NotifLog;', read('public/js/chests.js'), 'this.Chests = Chests;',
    ...['showAchievement', '_logMineEvent', '_onNotifLogged', '_bombDestroy', '_renderChestLot', 'showChestPopup', '_showShopChestReward', '_shopChestRewardLabel'].map(fn)].join('\n'), ctx);
  return { ctx, toasts, store, NL: ctx.NotifLog, texts: () => Array.from(ctx.NotifLog.list(), e => e.text) };
}
const CHEST = { name: 'Coffre', rarityKey: 'rare', isChest: true };

test('200 bombes, runes, pioches et coffres ordinaires n\'évincent pas une découverte antérieure', () => {
  const w = world();
  w.ctx._logMineEvent('🎁', 'Souvenir ancien', 'success', 'souvenir', 'disc:1');
  for (let i = 0; i < 200; i++) {
    w.ctx.Blocks.current = { type: { id: 'pierre', accent: '#000' }, hp: 5 };
    w.ctx._bombDestroy(`BOUM ! bloc ${i}`);
    w.ctx.showAchievement('🔮', `Rune ${i}`, 'success', { cat: 'mine', ev: 'rune' });
    w.ctx.showAchievement('🪫', `Pioche ${i}`, 'warning', { cat: 'mine', ev: 'pickaxe' });
    w.ctx.showChestPopup(CHEST, { type: 'coins', amount: 100 + i });
    w.ctx.showChestPopup(CHEST, { type: 'boost', mult: 2, minutes: 3 + i });
  }
  assert.deepStrictEqual(w.texts(), ['Souvenir ancien']);
  assert.strictEqual(w.toasts.filter(x => /BOUM/.test(x.text)).length, 200, 'message immédiat de la bombe conservé');
  assert.strictEqual(w.ctx.GameState.stats.minedByType.pierre, 200, 'effet de la bombe inchangé');
});

test('coffre de la mine : contenu rare noté une seule fois avec son gain, clé de recette jamais notée', () => {
  const w = world();
  w.ctx.showChestPopup(CHEST, { type: 'relics', amount: 2 });
  w.ctx.showChestPopup(CHEST, { type: 'relics', amount: 3 }, { test: true });
  assert.deepStrictEqual(w.texts(), ['Coffre : 🔮 2 fragments de relique']);
  assert.strictEqual(w.NL.list({ cat: 'mine' }).length, 1);
});

test('coffre de la boutique : fragments, bombe et rune notés, pièces et boost non, objet de collection pas en double', () => {
  const w = world();
  const def = { id: 'rare', icon: '📦' };
  w.ctx._showShopChestReward(def, { type: 'coins', amount: 5_000_000 });
  w.ctx._showShopChestReward(def, { type: 'boost', mult: 3, minutes: 5 });
  w.ctx._showShopChestReward(def, { type: 'collection', itemId: 'x' });
  assert.deepStrictEqual(w.texts(), []);
  w.ctx._showShopChestReward(def, { type: 'relics', amount: 1 });
  w.ctx._showShopChestReward(def, { type: 'bomb', item: 'b', names: { fr: 'Charge' }, qty: 1 });
  w.ctx._showShopChestReward(def, { type: 'rune', item: 'or', name: 'Or', names: { fr: 'Or' }, qty: 1 });
  assert.strictEqual(w.NL.list().length, 3);
  assert.strictEqual(w.NL.list({ cat: 'mine' }).length, 0, 'achat de boutique : onglet Tout');
});

test('tous les types de lots des coffres sont classés explicitement', () => {
  const w = world();
  const routine = ['coins', 'boost'];
  const known = [...routine, ...w.ctx.Chests.REMARKABLE_TYPES];
  for (const rows of Object.values(w.ctx.Chests.TABLES)) for (const r of rows) assert.ok(known.includes(r.type), r.type);
  const { SHOP_CHESTS } = require('../server/chestShop.js');
  const rows = Object.values(SHOP_CHESTS).flatMap(c => c.table);
  assert.ok(rows.length > 5);
  for (const r of rows) assert.ok(known.includes(r.type), r.type);
});

test('œuf et gemme réellement obtenus notés ; événement à clé jamais deux fois, ni note ni message', () => {
  const w = world();
  w.ctx.showAchievement('🥚', 'Œuf trouvé', 'success', { cat: 'mine', ev: 'egg', key: 'creature-find:u1' });
  w.ctx.showAchievement('🥚', 'Œuf trouvé', 'success', { cat: 'mine', ev: 'egg', key: 'creature-find:u1' });
  w.ctx.showAchievement('💎', 'Gemme trouvée', 'success', { cat: 'mine', ev: 'gem' });
  assert.deepStrictEqual(w.texts(), ['Gemme trouvée', 'Œuf trouvé']);
  assert.strictEqual(w.toasts.length, 2);
});

test('tri par type : minage sans type ou inconnu refusé, message général conservé, banal hors mine écarté', () => {
  const { NL } = world();
  assert.strictEqual(NL.add({ icon: '💎', text: 'a', cat: 'mine' }), false);
  assert.strictEqual(NL.add({ icon: '💎', text: 'a', cat: 'mine', ev: 'toString' }), false);
  assert.strictEqual(NL.add({ icon: '⚠️', text: 'Erreur de sauvegarde' }), true);
  assert.strictEqual(NL.add({ icon: '🏡', text: 'Bâtiment déplacé', ev: 'village_move' }), false);
  // Tout message « mine » du jeu déclare son type
  for (const l of MAIN.split('\n').filter(x => /(showAchievement|NotifLog\.add)\(.*cat: 'mine'/.test(x))) assert.match(l, /cat: 'mine', ev/, l.trim().slice(0, 120));
  assert.match(MAIN, /if \(type\.isGem\) \{[\s\S]{0,300}ev: 'gem'/);
  assert.match(MAIN, /ev: 'egg', key: `creature-find:/);
});

test('anciennes entrées : bombes et coffres ordinaires écartés dans toutes les langues, gains rares et doutes conservés', () => {
  const old = (icon, tx, x = {}) => ({ at: 1, type: 'success', icon, text: tx, count: 1, cat: 'mine', ...x });
  const drop = [old('💣', 'BOUM ! Or détruit par Charge à minerai.'), old('🔮', 'Rune terminée'), old('🪫', 'Pioche émoussée', { type: 'warning' })];
  const keep = [
    old('🎄', 'Un œuf de Noël !', { key: 'creature-find:u' }), old('💎', 'Gemme trouvée : +1 💎 (Rubis)'),
    old('🔍', 'Fossile trouvé'), old('📦', 'Coffre : contenu inconnu'), old('🔮', 'Duel gagné : 1 fragment', { cat: undefined }),
    old('💣', 'Objet d\'événement', { key: 'disc:9' }),
  ];
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    const line = reward => old('📦', text(lang, 'notif.chest_log', { name: 'X', reward }));
    drop.push(line(text(lang, 'ui.chest_reward_coins', { amount: 1234 })), line(text(lang, 'ui.chest_reward_boost', { mult: 2, minutes: 3 })));
    keep.push(line(text(lang, 'ui.chest_reward_relics', { amount: 1, s: '' })), line(text(lang, 'ui.chest_reward_relics', { amount: 2, s: 's' })));
  }
  drop.push(old('📦', 'X: 💰 80 monete'), old('📦', 'X: ⚡ Boost monete ×3 — 5 min'));
  const store = new Map([['dig_notif_log', JSON.stringify(drop.flatMap((d, i) => [d, keep[i]].filter(Boolean)).concat(keep.slice(drop.length)))]]);
  const w = world(store);
  assert.deepStrictEqual(w.texts(), keep.map(k => k.text), 'ordre conservé, rien d\'important perdu');
  w.ctx._logMineEvent('💎', 'Nouvelle gemme', 'success', 'gem');
  assert.strictEqual(JSON.parse(store.get('dig_notif_log')).length, keep.length + 1, 'stockage nettoyé à l\'écriture suivante');
});
