'use strict';
/**
 * #108 — Barre du haut : pioche (niveau + dégâts réunis) et fiches cliquables.
 * Les fiches doivent donner EXACTEMENT les montants du moteur du jeu (coup manuel, destruction d'un
 * bloc) : on charge les vrais modules du navigateur et on compare au calcul de main.js.
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function client({ lang = 'fr' } = {}) {
  const store = new Map();
  const ctx = {
    console, Intl, URLSearchParams, Math, Date, JSON,
    location: { search: '' },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    document: { documentElement: {}, querySelectorAll: () => [], head: { appendChild() {} }, createElement: () => ({}), getElementById: () => null },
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
    this.GS = GameState; this.H = HudSheets; this.MB = MicroBonus; this.PC = PickaxeCharges; this.R = Relics; this.U = Upgrades; this.B = Balance;`, ctx);
  return ctx;
}

const pierre = { name: 'Pierre', category: 'pierre', isChest: false };
const bonus = (kind, value, target = { type: 'all' }, extra = {}) => ({ kind, value, target, schedule: {}, ...extra });

test('pioche niveau 1 sans aucun bonus : 1 dégât, aucun bonus inventé', () => {
  const c = client();
  c.Blocks.current = { type: pierre, reward: 10 };
  const m = c.H.pickaxeModel();
  assert.strictEqual(m.level, 1);
  assert.strictEqual(m.levelDamage, 1);
  assert.strictEqual(m.relicFlat, 0);
  assert.strictEqual(m.total, 1);
  assert.strictEqual(m.souvenirs.owned + m.trophies.owned, 0);
  assert.strictEqual(m.charges, null);
});

test('pioche améliorée + relique + souvenirs (dont un conditionnel) + trophée = dégâts réels du coup', () => {
  const c = client();
  c.GS.pickaxeLevel = 5;
  c.GS.relics = { eye_of_miner: 2 };
  c.R.applyBonuses();
  c.Blocks.current = { type: pierre, reward: 10 };
  c.GS.setEventBonuses([
    bonus('damage_flat', 0.05, { type: 'all' }, { source: { eventId: 'noel_2026', itemId: 'objet_a' } }),
    bonus('damage_flat', 0.02, { type: 'category', id: 'minerai' }, { source: { eventId: 'noel_2026', itemId: 'objet_b' } }),
    bonus('damage_flat', 0.01, { type: 'all' }, { source: { trophy: '2026-W49' } }),
    bonus('coins_pct', 1, { type: 'all' }, { source: { eventId: 'noel_2026', itemId: 'objet_c' } }),
  ], null);
  const m = c.H.pickaxeModel();
  // Même expression que onBlockHit (main.js)
  const engine = c.MB.clickDamage(c.GS.damage, c.GS.eventBonuses, { block: pierre, cap: c.GS.eventBonusCaps.damage });
  assert.strictEqual(m.total, engine);
  assert.strictEqual(m.total, 9.06);
  assert.strictEqual(m.levelDamage, 5);
  assert.strictEqual(m.relicFlat, 4);
  assert.strictEqual(m.base, 9);
  assert.deepStrictEqual([m.souvenirs.owned, m.souvenirs.active, m.souvenirs.value], [2, 1, 0.05]);
  assert.deepStrictEqual([m.trophies.owned, m.trophies.active, m.trophies.value], [1, 1, 0.01]);
  assert.strictEqual(m.capped, false);
  // Décomposition = total (aucune addition « naïve » qui s'écarterait du moteur)
  assert.strictEqual(c.GS.normAmount(m.levelDamage + m.relicFlat + m.souvenirs.value + m.trophies.value), m.total);
});

test('effet de la pioche suspendu (#69) : dégâts du niveau 1, niveau possédé affiché', () => {
  const c = client();
  c.GS.pickaxeLevel = 7;
  c.U.controls = { pickaxe: { effects: true } };
  c.R.applyBonuses();
  const m = c.H.pickaxeModel();
  assert.strictEqual(m.level, 7);
  assert.strictEqual(m.suspended, true);
  assert.strictEqual(m.levelDamage, 1);
  assert.strictEqual(m.total, 1);
});

test('pioche à charges émoussée (#71) : 1 dégât affiché, puissance normale rappelée, réserve', () => {
  const c = client();
  c.GS.pickaxeLevel = 4;
  c.R.applyBonuses();
  c.PC.applyConfig({ enabled: true, capacity: 100, regenSeconds: 10, capacityMult: [1, 1.5], speedMult: [1, 0.8], resumeThreshold: 0.2, refillPacks: [] });
  const now = Date.now();
  Object.assign(c.GS.pickaxe, { charges: 0.5, at: now, depleted: true });
  const m = c.H.pickaxeModel(now);
  assert.strictEqual(m.blunt, true);
  assert.strictEqual(m.total, 1);
  assert.strictEqual(m.full, 4);
  assert.strictEqual(m.charges.max, 100);
  assert.strictEqual(m.charges.now, 0);
  assert.ok(m.charges.resumeMs > 0);
  // Réserve pleine : pleine puissance
  Object.assign(c.GS.pickaxe, { charges: 100, at: now, depleted: false });
  const m2 = c.H.pickaxeModel(now);
  assert.strictEqual(m2.blunt, false);
  assert.strictEqual(m2.total, 4);
});

test('pièces : sac, relique, boost, souvenir en % avec report = crédit réel de la destruction du bloc', () => {
  const c = client();
  c.GS.upgrades.bag = 2;
  c.GS.relics = { golden_heart: 1 };
  c.R.applyBonuses();
  const now = Date.now();
  c.GS.coinBoost = { multiplier: 2, expiresAt: now + 90_000 };
  c.GS.coinSub = 9000;   // 0,009 pièce en cours (#113)
  c.Blocks.current = { type: pierre, reward: 13 };
  c.GS.setEventBonuses([bonus('coins_pct', 0.5, { type: 'all' }, { source: { eventId: 'noel_2026', itemId: 'objet_a' } })], null);
  const m = c.H.coinsModel(now);
  const mult = c.U.getRewardMultiplier() * 2;
  assert.ok(Math.abs(m.mult - mult) < 1e-12);
  assert.strictEqual(m.bagMult, 1 + 2 * c.U.BAG_PER_LEVEL);
  assert.ok(m.relicPct > 0);
  assert.strictEqual(m.boostActive, true);
  assert.ok(m.boostMs > 0 && m.boostMs <= 90_000);
  assert.strictEqual(m.pct, 0.5);
  // Destruction du bloc (main.js) : ceil(base × mult × boost) + part des souvenirs créditée au centime (#113),
  // avec la fraction < 0,01 déjà en cours (même calcul que GameState.addMicroCoins)
  const main = Math.ceil(13 * mult);
  const part = 13 * mult * 0.5 / 100;
  const cents = Math.floor((9000 + Math.round(part * 1e6)) / 10000);
  assert.strictEqual(m.example.main, main);
  assert.strictEqual(m.example.partCents, cents);
  assert.strictEqual(m.example.creditedCents, main * 100 + cents);
  c.GS.addCoins(main);
  assert.strictEqual(c.GS.addMicroCoins(part * 1e6), cents);
  assert.strictEqual(c.GS.coinsCents, main * 100 + cents);
  // Aucun bonus : exemple = récompense affichée sous le bloc
  const c2 = client();
  c2.Blocks.current = { type: pierre, reward: 7 };
  const m2 = c2.H.coinsModel();
  assert.strictEqual(m2.example.creditedCents, 700);
  assert.strictEqual(m2.pct, 0);
  assert.strictEqual(m2.souvenirs.owned, 0);
});

test('pièces : coffre = pas d’exemple chiffré (tirage au sort)', () => {
  const c = client();
  c.Blocks.current = { type: { name: 'Coffre', isChest: true }, reward: 0 };
  const m = c.H.coinsModel();
  assert.strictEqual(m.example, null);
  assert.strictEqual(m.chest, true);
});

test('affichage : au plus 2 décimales, une petite fraction réelle n’est jamais « 0 »', () => {
  const c = client();
  assert.strictEqual(c.H.num(1.234), '1,23');
  assert.strictEqual(c.H.num(0.001), '< 0,01');
  assert.strictEqual(c.H.num(0), '0');
});

test('rendu des 5 fiches dans les 4 langues : aucun texte manquant', () => {
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    const c = client({ lang });
    c.GS.pickaxeLevel = 3;
    c.GS.relics = { eye_of_miner: 1 };
    c.R.applyBonuses();
    c.Blocks.current = { type: pierre, reward: 10 };
    c.GS.setEventBonuses([bonus('damage_flat', 0.05, { type: 'all' }, { source: { eventId: 'noel_2026', itemId: 'objet_a' } }),
      bonus('coins_pct', 0.3, { type: 'all' }, { source: { trophy: 's' } })], null);
    const html = vm.runInContext(`(() => {
      const out = [];
      const fake = { hidden: true, innerHTML: '', querySelectorAll: () => [], querySelector: () => null, contains: () => false, addEventListener() {}, focus() {} };
      document.getElementById = () => fake; document.querySelector = () => null; document.addEventListener = () => {}; document.removeEventListener = () => {};
      document.activeElement = null;
      for (const k of ['pickaxe', 'coins', 'gems', 'depth', 'frags']) { HudSheets.open(k); out.push(fake.innerHTML); }
      HudSheets.close();
      return out;
    })()`, Object.assign(c, { history: { pushState() {}, state: null, back() {} }, window: { addEventListener() {}, removeEventListener() {} },
      setInterval: () => 1, clearInterval() {} }));
    assert.strictEqual(html.length, 5);
    for (const h of html) {
      assert.ok(h.length > 100, lang);
      assert.ok(!/hud\.[a-z_]+/.test(h), `${lang} : clé non traduite ${h.match(/hud\.[a-z_]+/)}`);
      assert.ok(!/undefined|NaN/.test(h), `${lang} : ${h}`);
    }
    assert.match(html[0], /5,05|5\.05/);   // niveau 3 + relique 2 + souvenir 0,05
  }
});

test('barre du haut : 5 compteurs cliquables, niveau et dégâts réunis dans UNE seule zone', () => {
  const html = read('public/index.html');
  const stats = html.slice(html.indexOf('<div id="stats">'), html.indexOf('<!-- Bannière boost -->'));
  const tiles = stats.match(/<button type="button" class="stat stat-btn[^"]*" data-hud="([a-z]+)"/g) || [];
  assert.strictEqual(tiles.length, 5);
  assert.deepStrictEqual(tiles.map(t => t.match(/data-hud="([a-z]+)"/)[1]), ['coins', 'gems', 'depth', 'pickaxe', 'frags']);
  const pick = stats.slice(stats.indexOf('data-hud="pickaxe"'), stats.indexOf('data-hud="frags"'));
  assert.ok(pick.includes('id="stat-pickaxe"') && pick.includes('id="stat-damage"'));
  assert.ok(!stats.includes('data-i18n="stats.damage"'), 'plus de compteur « Dégâts » séparé');
  assert.ok(/id="hud-modal"[^>]*role="dialog"[^>]*aria-modal="true"/.test(html));
  assert.ok(html.indexOf('js/hudSheets.js') > 0 && html.indexOf('js/hudSheets.js') < html.indexOf('js/main.js'));
});

// ── Refonte du 06/12 (retour du propriétaire : Auto-Dig empilé lettre par lettre, fiche peu lisible) ──

function renderPickaxe(c) {
  return vm.runInContext(`(() => {
    const fake = { hidden: true, innerHTML: '', textContent: '', scrollTop: 0, querySelectorAll: () => [], querySelector: () => null, contains: () => false, addEventListener() {}, focus() {} };
    document.getElementById = () => fake; document.querySelector = () => null; document.addEventListener = () => {}; document.removeEventListener = () => {};
    document.activeElement = null;
    // Jour figé (dimanche 06/12) : sans cela, le rendu dépend du jour réel (bonus « les jeudis » actifs le jeudi).
    const realNow = Date.now; Date.now = () => ${Date.parse('2026-12-06T11:00:00Z')};
    try { HudSheets.open('pickaxe'); const h = fake.innerHTML; HudSheets.close(); return h; } finally { Date.now = realNow; }
  })()`, Object.assign(c, { history: { pushState() {}, state: null, back() {} }, window: { addEventListener() {}, removeEventListener() {} },
    setInterval: () => 1, clearInterval() {} }));
}

test('fiche Pioche : souvenirs NOMMÉS, actifs puis pas actifs, condition courte, compte « 1 sur 5 » expliqué', () => {
  const c = client();
  c.GS.pickaxeLevel = 15;
  c.GS.relics = { eye_of_miner: 4 };
  c.R.applyBonuses();
  c.Blocks.current = { type: pierre, reward: 10 };
  const thu = Date.parse('2026-12-10T11:00:00Z');   // jeudi
  const sun = Date.parse('2026-12-06T11:00:00Z');   // dimanche
  const src = id => ({ source: { eventId: 'noel_2026', itemId: `obj_${id}` } });
  c.GS.setEventBonuses([
    bonus('damage_flat', 0.01, { type: 'category', id: 'pierre' }, src('a')),
    bonus('damage_flat', 0.02, { type: 'category', id: 'terre' }, src('b')),
    { kind: 'damage_flat', value: 0.03, target: { type: 'all' }, schedule: { weekdays: [4] }, ...src('c') },
    { kind: 'damage_flat', value: 0.02, target: { type: 'all' }, schedule: { weekdays: [4, 5] }, ...src('d') },
    bonus('damage_flat', 0.04, { type: 'category', id: 'minerai' }, src('e')),
  ], null);
  c.GS.eventBonusLabels = { 'noel_2026/obj_a': { icon: '🎄', names: { fr: 'Boule de Noël' }, eventIcon: '🎅', eventNames: { fr: 'Noël' } } };
  const m = c.H.pickaxeModel(sun);
  assert.strictEqual(m.souvenirs.owned, 5);
  assert.strictEqual(m.souvenirs.active, 1);
  assert.strictEqual(m.total, 23.01);   // 15 + relique 8 + 0,01 : même appel que le coup
  assert.strictEqual(m.total, c.MB.clickDamage(c.GS.damage, c.GS.eventBonuses, { block: pierre, cap: c.GS.eventBonusCaps.damage, nowMs: sun }));
  const items = vm.runInContext('HudSheets', c).bonusItems(m.souvenirs, pierre, sun);
  assert.strictEqual(items[0].name, 'Boule de Noël');
  assert.strictEqual(items[0].from, '🎅 Noël');
  assert.ok(items[0].active);
  assert.strictEqual(items[1].cond, 'Terre seulement');
  assert.strictEqual(items[1].why, 'block');
  assert.strictEqual(items[2].cond, 'les jeudis');
  assert.strictEqual(items[2].why, 'time');
  assert.strictEqual(items[3].cond, 'les jeudis et vendredis');
  // Souvenir sans nom connu : « Souvenir », jamais un identifiant interne
  assert.strictEqual(items[1].name, 'Souvenir');
  // Le jeudi, les bonus « jeudi » passent dans les actifs, sans rien perdre
  assert.strictEqual(c.H.pickaxeModel(thu).souvenirs.active, 3);
  // Rendu : synthèse, compte expliqué, deux groupes
  const h = renderPickaxe(c);
  assert.match(h, /Niveau 15/);
  assert.match(h, /<b class="hud-dmg">23,01<\/b> <span>dégâts contre «\sPierre\s»<\/span>/);
  assert.match(h, /Base 15/);
  assert.match(h, /Reliques \+8/);
  assert.match(h, /Actifs contre «\sPierre\s» : 1 sur 5/);
  assert.match(h, /Voir les 5 bonus/);
  assert.ok(h.indexOf('Actifs maintenant (1)') < h.indexOf('Pas actifs maintenant (4)'));
});

test('fiche Pioche : la colonne valeur ne contient jamais de phrase (cause de « Auto-Dig » lettre par lettre)', () => {
  for (const lang of ['fr', 'en', 'nl', 'es']) {
    const c = client({ lang });
    c.GS.pickaxeLevel = 15;
    c.GS.upgrades.autodig = 3;
    c.GS.relics = { eye_of_miner: 4 };
    c.R.applyBonuses();
    c.Blocks.current = { type: pierre, reward: 10 };
    const h = renderPickaxe(c);
    const vals = [...h.matchAll(/<span class="hud-row-v">(.*?)<\/span><\/li>/g)].map(x => x[1].replace(/<[^>]+>/g, ''));
    assert.ok(vals.length >= 4, lang);
    for (const v of vals) assert.ok(v.length <= 20, `${lang} : valeur trop longue « ${v} »`);
    assert.match(h, /Auto-Dig/);
  }
});

test('fiche Pioche : 0, 1, 5, 30 et 100 bonus — rendu complet, compte exact, aucune valeur inventée', () => {
  for (const n of [0, 1, 5, 30, 100]) {
    const c = client();
    c.Blocks.current = { type: pierre, reward: 10 };
    const list = [];
    for (let i = 0; i < n; i++) list.push(bonus('damage_flat', 0.01, i % 2 ? { type: 'category', id: 'terre' } : { type: 'all' }, { source: { eventId: 'ev_test', itemId: `it_${i}` } }));
    c.GS.setEventBonuses(list, null);
    const m = c.H.pickaxeModel();
    const h = renderPickaxe(c);
    assert.strictEqual(m.souvenirs.owned, n);
    assert.strictEqual(m.total, c.MB.clickDamage(c.GS.damage, c.GS.eventBonuses, { block: pierre, cap: c.GS.eventBonusCaps.damage }));
    if (!n) assert.match(h, /Aucun bonus/);
    else {
      assert.match(h, n === 1 ? /Voir 1 bonus/ : new RegExp(`Voir les ${n} bonus`));
      assert.strictEqual((h.match(/class="hud-item( on)?"/g) || []).length, n);
    }
    assert.ok(!/undefined|NaN|hud\.[a-z_]+/.test(h));
  }
});
