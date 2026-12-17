/**
 * Runes de transmutation (#144) — 2e retour de recette du propriétaire (17/12 23:38) : « la rune garantit strictement les
 * 10 prochains blocs ordinaires du matériau demandé, aucun saphir/quartz/granite/argile/autre minerai même rare ; coffres
 * possibles sans consommer de charge ; bug toujours constaté ».
 *
 * Rejeu EXACT de la partie du propriétaire (même catalogue publié format 2 avec atténuation des terres, même graine,
 * Chance 12 + 20 %, relique −10 % PV) avec le vrai code client (gameState.js, blocks.js, save.js, runes.js) :
 *   - les PV tirés correspondent au bloc près aux PV enregistrés par le serveur pour ses bombes (contrôle du rejeu) ;
 *   - AVANT (03d9b1b) : rune Granite activée sur un Saphir affiché → Saphir et Rubis apparaissent (gemmes exclues), le
 *     bloc affiché à l'activation jamais transformé ; c'est exactement le relevé serveur (10 conversions identiques) ;
 *   - APRÈS : le bloc affiché intact devient Granite ; tout bloc qui apparaît (gemmes, saphir, légendaires compris) est
 *     Granite jusqu'à 10 ; les coffres apparaissent encore sans consommer ; un bloc déjà entamé n'est jamais transformé ;
 *     bombe / main / Auto-Dig : même chemin, un décrément par bloc.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');

const ROOT = path.join(__dirname, '..');
const T = (id, category, rarity, minDepth, reward, hpBase, weight, extra = {}) =>
  ({ id, category, rarity, minDepth, reward, hpBase, weight, icon: '⬜', color: '#444', accent: '#666', active: true, ...extra });
/** Catalogue publié en production le 17/12 (format 2 : atténuation des terres en profondeur). */
const CATALOG = { version: 6, types: [
  T('terre_meuble', 'terre', 'commun', 1, 1, 3, 70, { fadeFrom: 12, fadeWeight: 2.1 }), T('argile', 'terre', 'commun', 4, 2, 6, 45, { fadeFrom: 22, fadeWeight: 1.35 }),
  T('pierre', 'pierre', 'commun', 5, 5, 12, 60), T('gres', 'pierre', 'commun', 12, 8, 20, 40), T('granite', 'pierre', 'peu-commun', 25, 16, 38, 28),
  T('charbon', 'minerai', 'peu-commun', 8, 22, 28, 22), T('minerai_fer', 'minerai', 'peu-commun', 20, 50, 55, 15), T('minerai_or', 'minerai', 'rare', 40, 110, 90, 8),
  T('vieille_caisse', 'coffre', 'commun', 1, 0, 8, 5), T('coffre_bois', 'coffre', 'rare', 5, 160, 18, 6), T('coffre_fer', 'coffre', 'epique', 30, 420, 40, 3),
  T('rubis', 'gemme', 'epique', 35, 650, 110, 4), T('emeraude', 'gemme', 'legendaire', 70, 1400, 200, 2), T('diamant', 'gemme', 'legendaire', 120, 3200, 350, 1),
  T('quartz', 'minerai', 'peu-commun', 150, 70, 45, 14), T('obsidienne', 'pierre', 'peu-commun', 200, 40, 60, 16),
  T('minerai_argent', 'minerai', 'rare', 260, 260, 95, 7), T('saphir', 'gemme', 'epique', 330, 1900, 150, 2.5, { gemReward: false }),
  T('minerai_platine', 'minerai', 'rare', 420, 520, 120, 5), T('amethyste', 'gemme', 'epique', 520, 2600, 170, 2, { gemReward: false }),
  T('fer_meteorique', 'minerai', 'legendaire', 650, 5200, 220, 1), T('cristal_ancien', 'gemme', 'legendaire', 800, 9000, 300, 0.6, { gemReward: false }),
  T('festif_bonnet_noel', 'pierre', 'epique', 1, 15, 10, 0.001, { festive: true, active: false }),
] };
const SEED = 4070163309, OFFSET = 1521;   // profondeur = n° de bloc − 1521 sur cette partie

function device() {
  const ctx = vm.createContext({ localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, Date, JSON, Math, Object, Array, Number, String, Boolean, Set, Map, RegExp, console });
  for (const [f, name] of [['gameState.js', 'GameState'], ['blocks.js', 'Blocks'], ['save.js', 'Save'], ['runes.js', 'DigRunes']]) {
    vm.runInContext(`${fs.readFileSync(path.join(ROOT, 'public', 'js', f), 'utf8')}\nthis.${name} = ${name};`, ctx);
  }
  assert.ok(ctx.Blocks.applyCatalog(CATALOG));
  ctx.DigRunes.setDeps({});
  const G = ctx.GameState;
  G.blockSeed = SEED; G.upgrades = { luck: 12 }; G.relicBonuses = { luckPct: 0.2, hpReduction: 0.1 };
  return ctx;
}
const idOf = (d, t) => d.Blocks.idOf(t);
function showAt(d, seq) { d.GameState.blockSeq = seq - 1; d.GameState.depth = seq - OFFSET; return d.Blocks.spawn(d.GameState.depth); }
function breakBlock(d) {
  const cur = d.Blocks.current;
  d.DigRunes.noteBroken(cur);
  d.GameState.depth += 1;
  d.Blocks.spawn(d.GameState.depth);
  return { seq: cur.seq, shown: idOf(d, cur.type), nature: idOf(d, d.Blocks.natureOf(cur)), runeId: cur.runeId ?? null, maxHp: cur.maxHp };
}
const activate = (d, eff) => d.DigRunes.onSaveState({ active: { acked: 0, ackedBy: {}, ...eff } });

test('rejeu fidèle : PV tirés identiques aux PV enregistrés par le serveur pour les bombes du propriétaire', () => {
  const d = device();
  const recorded = { 2028: 3333, 2029: 6679, 2030: 3068, 2031: 671, 2039: 6241, 2043: 3431, 2044: 3151, 2051: 3482, 2055: 3216 };
  for (const [seq, hp] of Object.entries(recorded)) assert.strictEqual(showAt(d, Number(seq)).maxHp, hp, `bloc n° ${seq}`);
});

test('rune Granite activée sur un Saphir affiché : 10 blocs Granite, saphir/rubis/émeraude remplacés, coffres sans consommer', () => {
  const d = device();
  showAt(d, 2079);
  assert.strictEqual(idOf(d, d.Blocks.current.type), 'saphir', 'le propriétaire voyait un Saphir à l\'activation');
  activate(d, { id: 5, item: 'granite', total: 10, remaining: 10 });
  assert.deepStrictEqual([idOf(d, d.Blocks.current.type), idOf(d, d.Blocks.natureOf()), d.Blocks.current.runeId], ['granite', 'saphir', 5],
    'bloc affiché intact transformé lui aussi');
  const seen = [];
  while (d.DigRunes.predicted() > 0 && seen.length < 60) seen.push(breakBlock(d));
  const during = seen;
  const chests = during.filter(b => d.Blocks.byId(b.nature).isChest);
  assert.ok(chests.length >= 1, 'des coffres apparaissent pendant l\'effet');
  for (const b of chests) assert.deepStrictEqual([b.shown, b.runeId], [b.nature, null], 'coffre inchangé, sans consommer');
  for (const b of during.filter(x => !d.Blocks.byId(x.nature).isChest)) assert.strictEqual(b.shown, 'granite', `aucun autre matériau (${b.nature}, n° ${b.seq})`);
  const natures = during.filter(b => b.runeId === 5).map(b => b.nature);
  assert.strictEqual(natures.length, 10, 'exactement 10 blocs transformés');
  assert.ok(natures.includes('saphir') && natures.includes('rubis'), 'saphir et rubis transformés (exclus avant la correction)');
  assert.deepStrictEqual(Object.values(d.GameState.runeUse.from).reduce((a, b) => a + b, 0), 10);
  assert.ok(!d.Blocks.current.runeId, 'après 10 : retour au tirage normal');
});

test('rune Pierre activée sur un Quartz affiché (effet 2 du propriétaire) : le Quartz devient Pierre, émeraude et saphir aussi', () => {
  const d = device();
  showAt(d, 2027);
  assert.strictEqual(idOf(d, d.Blocks.current.type), 'quartz');
  activate(d, { id: 2, item: 'pierre', total: 10, remaining: 10 });
  assert.strictEqual(idOf(d, d.Blocks.current.type), 'pierre');
  const seen = [];
  while (d.DigRunes.predicted() > 0 && seen.length < 60) seen.push(breakBlock(d));
  for (const b of seen) if (!d.Blocks.byId(b.nature).isChest) assert.strictEqual(b.shown, 'pierre', `${b.nature} n° ${b.seq}`);
  const n = seen.filter(b => b.runeId === 2).map(b => b.nature);
  assert.ok(n.includes('emeraude') && n.includes('saphir'), 'émeraude (légendaire) et saphir transformés');
  assert.strictEqual(n.length, 10);
});

test('bloc déjà entamé à l\'activation : jamais transformé ; le suivant l\'est ; F5 garde le bloc intact transformé', () => {
  const d = device();
  showAt(d, 2079);
  d.Blocks.hit(1);
  activate(d, { id: 7, item: 'granite', total: 10, remaining: 10 });
  assert.deepStrictEqual([idOf(d, d.Blocks.current.type), d.Blocks.current.runeId], ['saphir', undefined], 'bloc entamé inchangé');
  breakBlock(d);
  assert.strictEqual(d.Blocks.current.seq, 2080);
  assert.deepStrictEqual([idOf(d, d.Blocks.current.type), idOf(d, d.Blocks.natureOf())], ['granite', 'rubis']);
  assert.strictEqual(d.DigRunes.predicted(), 10, 'rien consommé tant que le bloc transformé n\'est pas cassé');
  // Bloc affiché intact au chargement (F5) d'une partie dont l'effet est actif : transformé au chargement, puis repris tel quel
  const e = device();
  showAt(e, 2079);
  e.Save.loadFromData(JSON.parse(JSON.stringify(e.Save.serialize(1))));
  e.Blocks.resume(e.Save.loadedBlock, e.GameState.depth);
  activate(e, { id: 8, item: 'granite', total: 10, remaining: 10 });
  assert.deepStrictEqual([idOf(e, e.Blocks.current.type), idOf(e, e.Blocks.natureOf()), e.Blocks.current.runeId], ['granite', 'saphir', 8]);
  const f = device();
  f.Save.loadFromData(JSON.parse(JSON.stringify(e.Save.serialize(1))));
  f.Blocks.resume(f.Save.loadedBlock, f.GameState.depth);
  activate(f, { id: 8, item: 'granite', total: 10, remaining: 10 });
  assert.deepStrictEqual([idOf(f, f.Blocks.current.type), idOf(f, f.Blocks.natureOf()), f.Blocks.current.runeId, f.Blocks.current.maxHp],
    ['granite', 'saphir', 8, e.Blocks.current.maxHp], 'F5 : même bloc transformé, mêmes PV');
  // Bloc festif imposé par le serveur à l'activation : jamais transformé
  const g = device();
  g.GameState.depth = 500; g.Blocks.spawn(500, { forceType: g.Blocks.byId('festif_bonnet_noel') });
  g.Blocks.current.festiveId = 1;
  activate(g, { id: 9, item: 'granite', total: 10, remaining: 10 });
  assert.strictEqual(idOf(g, g.Blocks.current.type), 'festif_bonnet_noel');
});

test('code de production : activation et chargement redessinent et sauvegardent le bloc transformé', () => {
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.ok(/onBlock: _runeBlockChanged/.test(main), 'setDeps → onBlock');
  assert.ok(/function _runeBlockChanged\(\) \{\s*renderBlock\(\);\s*Save\.save\(\);/.test(main));
  const runes = fs.readFileSync(path.join(ROOT, 'public/js/runes.js'), 'utf8');
  assert.ok(/if \(active && applyToCurrent\(\) && onBlock\)/.test(runes), '_setActive applique la rune au bloc affiché intact');
  const server = fs.readFileSync(path.join(ROOT, 'server/runes.js'), 'utf8');
  assert.ok(!/category !== 'gemme'/.test(server) && !/rarity !== 'legendaire'/.test(server), 'serveur : gemmes et légendaires convertibles');
});
