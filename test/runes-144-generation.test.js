/**
 * Runes de transmutation (#144) — correction du 17/12 après la recette du propriétaire (« rune active mais d'autres
 * minerais ordinaires apparaissent, argile après une bombe ; le compteur baisse malgré le matériau affiché incorrect »).
 *
 * Reproduction côté client (public/js/gameState.js, blocks.js, save.js, runes.js dans un contexte vm = un appareil) :
 *   - AVANT la correction, Blocks.spawn tirait la nature sans tenir compte de la rune : à 493 m, Granite / Quartz
 *     apparaissaient alors que la rune Pierre était active (le serveur convertissait seulement l'inventaire) ;
 *   - APRÈS : chaque bloc ordinaire qui APPARAÎT pendant l'effet est un bloc du matériau choisi (apparence), avec les
 *     PV, la récompense et la nature tirée d'origine ; coffres, gemmes, légendaires, festifs et bloc déjà affiché
 *     jamais remplacés ; compteur décrémenté exactement une fois par bloc transformé cassé (main, Auto-Dig, bombe) ;
 *     F5 et changement d'appareil sans perte ni double compte ; exactement 10 blocs transformés.
 * Lancer : npm test
 */
'use strict';

const test   = require('node:test');
const assert = require('node:assert');
const fs     = require('fs');
const path   = require('path');
const vm     = require('vm');

const ROOT = path.join(__dirname, '..');

/** Catalogue proche de la production (ids, catégories, raretés, récompenses, profondeurs). */
const CATALOG = (() => {
  const t = (id, category, rarity, minDepth, reward, hpBase, weight, extra = {}) =>
    ({ id, category, rarity, minDepth, reward, hpBase, weight, icon: '⬜', color: '#444', accent: '#666', active: true, ...extra });
  return { version: 7, types: [
    t('terre_meuble', 'terre', 'commun', 1, 1, 3, 30), t('argile', 'terre', 'commun', 4, 2, 6, 25),
    t('pierre', 'pierre', 'commun', 5, 5, 12, 30), t('gres', 'pierre', 'commun', 12, 8, 20, 20),
    t('granite', 'pierre', 'peu-commun', 25, 16, 38, 15), t('charbon', 'minerai', 'peu-commun', 8, 22, 28, 12),
    t('minerai_fer', 'minerai', 'peu-commun', 20, 50, 55, 8), t('minerai_or', 'minerai', 'rare', 40, 110, 90, 4),
    t('vieille_caisse', 'coffre', 'commun', 1, 0, 8, 6), t('coffre_bois', 'coffre', 'rare', 5, 160, 18, 3),
    t('rubis', 'gemme', 'epique', 35, 650, 110, 3), t('diamant', 'gemme', 'legendaire', 120, 3200, 350, 1),
    t('quartz', 'minerai', 'peu-commun', 150, 70, 45, 10), t('obsidienne', 'pierre', 'peu-commun', 200, 40, 60, 10),
    t('minerai_platine', 'minerai', 'rare', 420, 520, 120, 4), t('fer_meteorique', 'minerai', 'legendaire', 400, 5200, 220, 2),
    t('festif_bonnet_noel', 'pierre', 'epique', 1, 15, 10, 0, { festive: true, active: false }),
  ] };
})();

function device() {
  const store = new Map();
  const localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const ctx = vm.createContext({ localStorage, Date, JSON, Math, Object, Array, Number, String, Boolean, Set, Map, RegExp, console });
  for (const [f, name] of [['gameState.js', 'GameState'], ['blocks.js', 'Blocks'], ['save.js', 'Save'], ['runes.js', 'DigRunes']]) {
    const src = fs.readFileSync(path.join(ROOT, 'public', 'js', f), 'utf8');
    vm.runInContext(`${src}\nthis.${name} = ${name};`, ctx);
  }
  assert.ok(ctx.Blocks.applyCatalog(CATALOG));
  ctx.DigRunes.setDeps({});   // branche Blocks.runeOverride
  return ctx;
}
/** Sauvegarde envoyée au cloud puis rechargée sur un autre appareil (ou après F5). */
const transfer = (from, to) => { to.Save.loadFromData(JSON.parse(JSON.stringify(from.Save.serialize(1)))); to.Blocks.resume(to.Save.loadedBlock, to.GameState.depth); };
const idOf = (d, t) => d.Blocks.idOf(t);
/** Casse le bloc courant comme main.js (handleBlockDestroyed / _bombDestroy) puis fait apparaître le suivant. */
function breakBlock(d) {
  const cur = d.Blocks.current;
  const nat = idOf(d, d.Blocks.natureOf(cur));
  d.GameState.stats.minedByType[nat] = (d.GameState.stats.minedByType[nat] || 0) + 1;
  d.DigRunes.noteBroken(cur);
  d.GameState.depth += 1;
  d.Blocks.spawn(d.GameState.depth);
  return { shown: idOf(d, cur.type), nature: nat, runeId: cur.runeId ?? null, reward: cur.reward, maxHp: cur.maxHp };
}
const activate = (d, eff) => d.DigRunes.onSaveState({ active: { acked: 0, ackedBy: {}, ...eff } });

test('reproduction : sans effet, la nature tirée s\'affiche (Granite / Quartz à 493 m) ; avec la rune Pierre, 10 blocs Pierre', () => {
  const ref = device();
  ref.GameState.blockSeed = 123456; ref.GameState.depth = 493;
  ref.Blocks.spawn(493);
  const natural = [];
  for (let i = 0; i < 40; i++) natural.push(breakBlock(ref));
  assert.ok(natural.some(b => b.shown === 'granite' || b.shown === 'quartz'), 'le tirage naturel contient du granite ou du quartz');

  const d = device();
  d.GameState.blockSeed = 123456; d.GameState.depth = 493;
  d.Blocks.spawn(493);                                  // bloc affiché AVANT l'activation, intact : transformé lui aussi (17/12 23:38)
  const first = d.Blocks.current.type;
  activate(d, { id: 1, item: 'pierre', total: 10, remaining: 10 });
  if (!first.isChest && idOf(d, first) !== 'pierre') {
    assert.deepStrictEqual([idOf(d, d.Blocks.current.type), idOf(d, d.Blocks.natureOf()), d.Blocks.current.runeId], ['pierre', idOf(d, first), 1], 'bloc affiché intact transformé');
  }
  assert.strictEqual(d.DigRunes.predicted(), 10);
  const seen = [];
  for (let i = 0; i < 40; i++) seen.push(breakBlock(d));
  // Même graine, même suite de natures, PV et récompenses : seule l'apparence des blocs ordinaires change
  assert.deepStrictEqual(seen.map(b => [b.nature, b.reward, b.maxHp]), natural.map(b => [b.nature, b.reward, b.maxHp]));
  const transformed = seen.filter(b => b.runeId === 1);
  assert.strictEqual(transformed.length, 10, 'exactement 10 blocs transformés');
  assert.ok(transformed.every(b => b.shown === 'pierre' && b.nature !== 'pierre'));
  const firstTen = seen.slice(0, seen.indexOf(transformed[9]) + 1);
  for (const b of firstTen) {
    const t = d.Blocks.byId(b.nature);
    const excluded = t.isChest || b.nature === 'pierre';   // gemmes et légendaires remplacés aussi (17/12 23:38)
    if (!excluded) assert.deepStrictEqual([b.shown, b.runeId], ['pierre', 1], `pendant l'effet, aucun autre matériau n'apparaît (${b.nature})`);
    else assert.deepStrictEqual([b.shown, b.runeId], [b.nature, null], `${b.nature} n'est pas remplacé`);
  }
  assert.strictEqual(d.DigRunes.predicted(), 0);
  assert.ok(!seen.slice(seen.indexOf(transformed[9]) + 1).some(b => b.runeId), 'plus rien après 10');
  const from = d.GameState.runeUse.from;
  assert.strictEqual(Object.values(from).reduce((a, b) => a + b, 0), 10, 'compteur : 10 décréments exactement');
  assert.strictEqual(d.GameState.runeUse.effectId, 1);
  assert.ok(!('pierre' in from), 'nature d\'origine enregistrée (jamais le matériau choisi)');
});

test('exclusions : coffres et blocs festifs imposés jamais remplacés ni comptés ; gemmes et légendaires remplacés', () => {
  const d = device();
  d.GameState.blockSeed = 99; d.GameState.depth = 450;
  activate(d, { id: 5, item: 'minerai_fer', total: 10, remaining: 10 });
  const pick = id => () => d.Blocks.byId(id);
  for (const id of ['vieille_caisse', 'coffre_bois', 'minerai_fer']) {
    const orig = d.Blocks._pickType; let calls = 0;   // 1er tirage = nature imposée, 2e = PV
    d.Blocks._pickType = function (depth, luck, rnd) { return calls++ === 0 ? pick(id)() : orig.call(this, depth, 1, rnd); };
    d.Blocks.spawn(450);
    d.Blocks._pickType = orig;
    assert.strictEqual(idOf(d, d.Blocks.current.type), id, `${id} jamais remplacé`);
    assert.ok(!d.Blocks.current.runeId);
    d.DigRunes.noteBroken(d.Blocks.current);
  }
  d.Blocks.spawn(450, { forceType: d.Blocks.byId('festif_bonnet_noel') });
  assert.strictEqual(idOf(d, d.Blocks.current.type), 'festif_bonnet_noel', 'bloc festif imposé par le serveur inchangé');
  d.DigRunes.noteBroken(d.Blocks.current);
  assert.strictEqual(d.DigRunes.predicted(), 10, 'aucune consommation');
  // Décision du propriétaire du 17/12 23:38 : « aucun saphir/quartz/granite/argile/autre minerai même rare »
  for (const id of ['rubis', 'diamant', 'fer_meteorique']) {
    const orig = d.Blocks._pickType; let calls = 0;
    d.Blocks._pickType = function (depth, luck, rnd) { return calls++ === 0 ? pick(id)() : orig.call(this, depth, 1, rnd); };
    d.Blocks.spawn(450);
    d.Blocks._pickType = orig;
    assert.deepStrictEqual([idOf(d, d.Blocks.current.type), idOf(d, d.Blocks.natureOf()), d.Blocks.current.runeId], ['minerai_fer', id, 5], `${id} remplacé`);
    d.DigRunes.noteBroken(d.Blocks.current);
  }
  assert.strictEqual(d.DigRunes.predicted(), 7, 'gemmes et légendaire : 1 décrément chacun');
});

test('F5 et autre appareil : bloc transformé repris (nature, PV, récompense), aucun double compte ni perte', () => {
  const pc = device();
  pc.GameState.blockSeed = 777; pc.GameState.depth = 300;
  pc.Blocks.spawn(300);
  activate(pc, { id: 9, item: 'charbon', total: 10, remaining: 10 });
  let n = 0;
  while (!(pc.Blocks.current.runeId)) { breakBlock(pc); if (++n > 50) throw new Error('aucun bloc transformé'); }
  breakBlock(pc); breakBlock(pc);
  while (!pc.Blocks.current.runeId) breakBlock(pc);
  pc.Blocks.hit(3);                                     // bloc transformé entamé
  const cur = pc.Blocks.current;
  const used = Object.values(pc.GameState.runeUse.from).reduce((a, b) => a + b, 0);
  const left = pc.DigRunes.predicted();
  assert.strictEqual(left, 10 - used);
  // F5 (sauvegarde locale) puis autre appareil (cloud)
  for (const target of [device(), device()]) {
    transfer(pc, target);
    activate(target, { id: 9, item: 'charbon', total: 10, remaining: 10 });
    const c2 = target.Blocks.current;
    assert.deepStrictEqual([idOf(target, c2.type), idOf(target, target.Blocks.natureOf(c2)), c2.hp, c2.maxHp, c2.reward, c2.runeId],
      [idOf(pc, cur.type), idOf(pc, pc.Blocks.natureOf(cur)), cur.hp, cur.maxHp, cur.reward, 9]);
    assert.strictEqual(target.DigRunes.predicted(), left, 'même restant après reprise');
    breakBlock(target);
    assert.strictEqual(target.DigRunes.predicted(), left - 1, 'un seul décrément');
  }
  // Le serveur a déjà pris en compte 4 blocs (acked) : le restant affiché ne compte pas deux fois
  const phone = device();
  transfer(pc, phone);
  const ackedBy = { ...pc.GameState.runeUse.from };
  const acked = used;
  activate(phone, { id: 9, item: 'charbon', total: 10, remaining: 10 - acked, acked, ackedBy });
  assert.strictEqual(phone.DigRunes.predicted(), left);
  // Sauvegarde locale perdue (runeUse vide) : le décompte serveur reste la référence (jamais de restant gonflé)
  const lost = device();
  lost.GameState.depth = 300; lost.Blocks.spawn(300);
  activate(lost, { id: 9, item: 'charbon', total: 10, remaining: 10 - acked, acked, ackedBy });
  assert.strictEqual(lost.DigRunes.predicted(), 10 - acked);
  assert.deepStrictEqual({ ...lost.GameState.runeUse.from }, ackedBy, 'compteur local recalé sur le serveur');
});

test('bombe et Auto-Dig : même chemin de destruction, décompte une fois, aucune interruption de l\'effet', () => {
  const d = device();
  d.GameState.blockSeed = 4242; d.GameState.depth = 120;
  d.Blocks.spawn(120);
  activate(d, { id: 3, item: 'pierre', total: 10, remaining: 10 });
  const kinds = ['main', 'bombe', 'auto'];
  let i = 0, transformed = 0;
  while (d.DigRunes.predicted() > 0 && i < 200) {
    const was = d.Blocks.current.runeId;
    breakBlock(d);   // main.js : handleBlockDestroyed (main/Auto-Dig) et _bombDestroy appellent noteBroken une fois
    if (was) transformed++;
    i++; void kinds[i % 3];
  }
  assert.strictEqual(transformed, 10);
  // Une sauvegarde serveur qui confirme 10 blocs termine l'effet ; l'apparition suivante est ordinaire
  d.DigRunes.onSaveState({ active: null });
  breakBlock(d);
  assert.ok(!d.Blocks.current.runeId);
  // Code de production : les trois chemins appellent noteBroken et créditent la nature tirée
  const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
  assert.ok(/const type = Blocks\.natureOf\(Blocks\.current\);[\s\S]{0,900}DigRunes\.noteBroken\(Blocks\.current\)/.test(main), 'main / Auto-Dig');
  assert.ok(/Blocks\.idOf\(Blocks\.natureOf\(cur\)\)[\s\S]{0,300}DigRunes\.noteBroken\(cur\)/.test(main), 'bombe');
});
