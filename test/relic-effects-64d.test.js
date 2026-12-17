/**
 * #64-D (signalement du 10/11) — effets des reliques et Auto-Dig hors de la vue Mine.
 * Cause : depuis #26 (30/10) la vue Mine est en display:none quand le joueur ouvre un autre onglet ;
 * l'animation de casse du bloc n'y est pas jouée, `animationend` n'arrivait jamais, blockAnimating
 * restait vrai et l'Auto-Dig (Moteur antique compris) se figeait après un seul bloc.
 * Ici : la fin d'animation du bloc a un filet de minuterie (vm, faux élément sans animation), et les
 * six bonus de relique sont calculés depuis le catalogue d'origine. Parcours navigateur chiffré :
 * test/e2e/relic-effects-64d.e2e.js.
 */

'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const MAIN = fs.readFileSync(path.join(ROOT, 'public', 'js', 'main.js'), 'utf8');

function extract(re) {
  const m = re.exec(MAIN);
  assert.ok(m, `introuvable : ${re}`);
  return m[0];
}

/** Faux #block : enregistre les écouteurs ; aucune animation n'est jouée (vue masquée). */
function fakeBlock() {
  const listeners = new Set();
  return {
    listeners,
    addEventListener(type, fn) { if (type === 'animationend') listeners.add(fn); },
    removeEventListener(type, fn) { if (type === 'animationend') listeners.delete(fn); },
    fire(target) { for (const fn of [...listeners]) fn({ target }); },
  };
}

function load(elBlock) {
  const ctx = vm.createContext({ setTimeout, clearTimeout, elBlock });
  vm.runInContext(`${extract(/const BLOCK_BREAK_FALLBACK_MS = \d+;/)}\n${extract(/const BLOCK_SPAWN_FALLBACK_MS = \d+;/)}\n`
    + `${extract(/function _onBlockAnimEnd\(ms, cb\) \{[\s\S]*?\n\}/)}\n`
    + 'this._onBlockAnimEnd = _onBlockAnimEnd; this.BREAK = BLOCK_BREAK_FALLBACK_MS; this.SPAWN = BLOCK_SPAWN_FALLBACK_MS;', ctx);
  return ctx;
}

const wait = ms => new Promise(r => setTimeout(r, ms));

test('vue Mine masquée : sans animationend, la suite du bloc arrive quand même (Auto-Dig non figé)', async () => {
  const el = fakeBlock();
  const ctx = load(el);
  let calls = 0;
  ctx._onBlockAnimEnd(30, () => { calls++; });
  await wait(80);
  assert.strictEqual(calls, 1, 'rappel par la minuterie');
  assert.strictEqual(el.listeners.size, 0, 'écouteur retiré (aucune accumulation bloc après bloc)');
});

test('vue Mine affichée : la fin d\'animation déclenche la suite une seule fois', async () => {
  const el = fakeBlock();
  const ctx = load(el);
  let calls = 0;
  ctx._onBlockAnimEnd(50, () => { calls++; });
  el.fire({});               // animation d'un enfant (texte flottant…) : ignorée
  assert.strictEqual(calls, 0);
  el.fire(el);               // fin de l'animation du bloc
  assert.strictEqual(calls, 1);
  await wait(100);           // la minuterie ne rappelle pas une 2ᵉ fois
  el.fire(el);
  assert.strictEqual(calls, 1, 'jamais deux blocs suivants pour une casse');
});

test('les filets dépassent la durée des animations CSS (0,35 s casse, 0,4 s apparition)', () => {
  const ctx = load(fakeBlock());
  const css = fs.readFileSync(path.join(ROOT, 'public', 'css', 'style.css'), 'utf8');
  const dur = name => Number(new RegExp(`#block\\.${name} \\{ animation: [\\w-]+ ([\\d.]+)s`).exec(css)[1]) * 1000;
  assert.ok(ctx.BREAK > dur('anim-break'), `${ctx.BREAK} > ${dur('anim-break')}`);
  assert.ok(ctx.SPAWN > dur('anim-spawn'), `${ctx.SPAWN} > ${dur('anim-spawn')}`);
  assert.ok(ctx.BREAK <= 1000 && ctx.SPAWN <= 1000, 'le jeu ne reste jamais bloqué plus d\'une seconde');
});

test('casse et apparition du bloc passent toutes par le filet (plus aucun animationend seul sur #block)', () => {
  assert.doesNotMatch(MAIN, /elBlock\.addEventListener\('animationend', \(\) => \{\s*(blockAnimating = false|\/\/ blockAnimating reste true|elBlock\.classList\.remove\('anim-spawn'\))/);
  assert.strictEqual((MAIN.match(/_onBlockAnimEnd\(BLOCK_BREAK_FALLBACK_MS/g) || []).length, 3, 'bloc normal + coffre + bombe (#146)');
  assert.strictEqual((MAIN.match(/_onBlockAnimEnd\(BLOCK_SPAWN_FALLBACK_MS/g) || []).length, 1, 'apparition');
});

test('six reliques aux niveaux du signalement : bonus calculés (Œil 4, Cœur 2, autres 1)', () => {
  const GameState = {
    relics: { eye_of_miner: 4, golden_heart: 2, shard_magnet: 1, cracked_lens: 1, obsidian_claw: 1, ancient_engine: 1 },
    pickaxeLevel: 4, damage: 0, relicFragments: 0,
    relicBonuses: {},
    normAmount: n => Math.round(n * 100) / 100,
  };
  const ctx = vm.createContext({ GameState, t: k => k });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'public', 'js', 'relics.js'), 'utf8') + '\nthis.Relics = Relics;', ctx);
  ctx.Relics.applyBonuses();
  assert.deepStrictEqual({ ...GameState.relicBonuses }, {
    damageFlat: 8, coinsPct: 0.3, relicFragmentBonus: 1, luckPct: 0.2, hpReduction: 0.1, autodigBonus: 2,
  });
  assert.strictEqual(GameState.damage, 12, 'pioche 4 + Œil niv.4');
});
