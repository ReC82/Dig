/**
 * #159 — Résonance des filons : solution unique et déductible de chaque grille, génération bornée et déterministe, filon du jour figé en base, vérification
 * et récompense côté serveur (une fois par niveau et par jour, renvoi sans double), brouillons multi-appareils, solution jamais envoyée, minage intact.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-filons-159-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db         = require('../server/db');
const previews   = require('../server/previews');
const monuments  = require('../server/monuments');
const creatures  = require('../server/creatures');
const Logic      = require('../server/filonLogic');
const Data       = require('../server/filonData');
const filons     = require('../server/filons');
const challenges = require('../server/challenges');
const UI         = require('../public/js/filons');
const HUB        = require('../public/js/challenges');
const PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-29T12:00:00Z'), seq = 0;

function newUser(name = `f159_${++seq}`) {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 100, coinsCents: 10_000, coinSub: 0, walletV: 2, gems: 5, stats: {} }));
  return id;
}
const answer = grid => Logic.count(grid).solution.join('');
const stock = u => monuments.stockOf('real', u);
const win = (u, slot, grid, requestId = rid()) => filons.solve(u, { slot, cells: answer(grid), requestId });
const dailyOf = u => filons.playerView(u).daily;

test.before(() => {
  db.initDb(); require('./helpers/free-plays')(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); require('../server/village').init(); creatures.init(); require('../server/creatureExplore').init(); require('../server/iconStudio').init(); filons.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  previews.updateSettings('inventory', { mode: 'public', go: 'GO', note: 'test 159' });
  filons._setNow(() => clock);
});
test.after(() => filons._setNow(null));

test('ouverture : fermé par défaut, bêta réelle une seule fois, un OFF du panel n\'est jamais rejoué', () => {
  const u = newUser();
  assert.strictEqual(filons.playerView(u), null); assert.deepStrictEqual(challenges.available(u), []); err(() => filons.save(u, { slot: 'n1', cells: '.........', rev: 0 }), 'preview_off');
  assert.strictEqual(filons.applyOpening().done.filons, 'public'); assert.strictEqual(filons.applyOpening(), null);
  assert.deepStrictEqual(challenges.available(u), [{ id: 'filons', done: 0, total: 6, daily: 'open' }], 'ouvert dès l\'inscription, sans village, Digling ni profondeur');
  previews.updateSettings('filons', { mode: 'off' }); assert.strictEqual(filons.applyOpening(), null); assert.deepStrictEqual(challenges.available(u), []);
  previews.updateSettings('filons', { mode: 'public', go: 'GO', note: 'test 159' });
});

test('grilles permanentes et de secours : solution unique prouvée, atteinte sans deviner, difficulté croissante', () => {
  assert.deepStrictEqual(Data.LEVELS.map(l => l.grid.size), [3, 3, 4, 4, 5, 5]);
  const all = [...Data.LEVELS.map(l => [l.spec, l.grid]), ...Object.entries(Data.FALLBACK).flatMap(([k, gs]) => gs.map(g => [k, g]))];
  for (const [spec, g] of all) {
    assert.ok(Logic.fits(g, Logic.SPECS[spec]), `${spec} ${JSON.stringify(g)}`);
    const s = Logic.count(g, 5); assert.strictEqual(s.count, 1); assert.deepStrictEqual(Logic.errors(g, s.solution), []);
    for (const [a, b] of g.links) assert.ok(b === a + g.size || (b === a + 1 && b % g.size), 'liens entre voisins seulement');
  }
  assert.strictEqual(new Set(all.map(([, g]) => JSON.stringify(g))).size, all.length, 'toutes différentes');
  assert.strictEqual(Logic.deduce(Data.LEVELS[0].grid).level, 1); assert.strictEqual(Logic.deduce(Data.LEVELS[5].grid).level, 2);
  assert.strictEqual(Data.LEVELS[0].grid.rows[1], 6, 'la phrase d\'aide du premier niveau parle de la ligne du milieu');
});

test('solveur : une recherche exhaustive indépendante confirme l\'unicité ; ambiguë et impossible sont vues', () => {
  for (const l of Data.LEVELS.slice(0, 2)) {
    let n = 0; for (let k = 0; k < 3 ** 9; k++) { const cells = k.toString(3).padStart(9, '0').split('').map(Number); if (!Logic.errors(l.grid, cells).length) n++; }
    assert.strictEqual(n, 1);
  }
  const free = { size: 3, givens: [], rows: [2, 2, 2], cols: [2, 2, 2], links: [] };
  assert.strictEqual(Logic.count(free).count, 2); assert.strictEqual(Logic.deduce(free).solved, false);
  assert.strictEqual(Logic.count({ ...free, rows: [6, 6, 6] }).count, 0); assert.strictEqual(Logic.count(Data.LEVELS[5].grid, 2, 5).capped, true, 'calcul borné');
});

test('générateur : déterministe, borné, toujours valide sur un an de dates', () => {
  let slow = 0;
  for (let i = 0; i < 366; i++) {
    const day = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), spec = Data.WEEK[new Date(`${day}T00:00:00Z`).getUTCDay()], t = performance.now(), g = Logic.generate(day, spec);
    slow = Math.max(slow, performance.now() - t); assert.ok(g && Logic.fits(g, Logic.SPECS[spec]), day);
    if (i < 7) assert.deepStrictEqual(Logic.generate(day, spec), g);
  }
  assert.ok(slow < 2000, `${slow} ms`); assert.strictEqual(Logic.generate('x', 'expert', 0), null);
});

test('filon du jour : figé en base, secours si le générateur échoue ou se trompe, jour de Bruxelles', () => {
  const a = filons.dailyGrid('2027-03-01'); assert.deepStrictEqual(filons.dailyGrid('2027-03-01', () => { throw new Error('jamais relu'); }), a);
  for (const [day, gen] of [['2027-03-02', () => null], ['2027-03-06', () => { throw new Error('panne'); }], ['2027-03-03', () => ({ size: 4, givens: [], rows: [4, 4, 4, 4], cols: [4, 4, 4, 4], links: [] })]]) {
    const d = filons.dailyGrid(day, gen); assert.strictEqual(c().prepare('SELECT source s FROM filon_daily WHERE day = ?').get(day).s, 'fallback'); assert.ok(Logic.fits(d.grid, Logic.SPECS[d.spec]), day);
  }
  assert.strictEqual(filons.dayOf(Date.parse('2026-12-29T23:30:00Z')), '2026-12-30'); assert.strictEqual(filons.dayEnd(Date.parse('2026-12-29T22:59:00Z')), Date.parse('2026-12-29T23:00:00Z'));
  assert.strictEqual(filons.dayEnd(Date.parse('2027-07-01T12:00:00Z')), Date.parse('2027-07-01T22:00:00Z'));
});

test('parcours : déblocage dans l\'ordre, récompense une fois, renvoi et rejeu sans double', () => {
  const u = newUser(), save0 = db.getUserSave(u).data; let v = filons.playerView(u);
  assert.deepStrictEqual(v.levels.map(l => l.unlocked), [true, false, false, false, false, false]); assert.ok(!('grid' in v.levels[1]));
  err(() => win(u, 'n2', Data.LEVELS[1].grid), 'locked'); err(() => win(u, 'n9', Data.LEVELS[1].grid), 'bad_slot'); assert.deepStrictEqual(stock(u), {});
  err(() => filons.solve(u, { slot: 'n1', cells: '000000000', requestId: rid() }), 'not_solved'); err(() => filons.solve(u, { slot: 'n1', cells: '3'.repeat(9), requestId: rid() }), 'bad_cells'); err(() => filons.solve(u, { slot: 'n1', cells: answer(Data.LEVELS[0].grid), requestId: 'x' }), 'bad_request_id');
  const req = rid(), first = win(u, 'n1', Data.LEVELS[0].grid, req); assert.strictEqual(first.first, true); assert.deepStrictEqual(stock(u), { bois: 2, pierre: 5 });
  assert.deepStrictEqual(win(u, 'n1', Data.LEVELS[0].grid, req).reward, first.reward, 'réponse perdue : même résultat'); assert.deepStrictEqual(win(u, 'n1', Data.LEVELS[0].grid).reward, []);
  assert.deepStrictEqual(stock(u), { bois: 2, pierre: 5 }); assert.strictEqual(c().prepare("SELECT replays n FROM filon_solves WHERE user_id = ? AND slot = 'n1'").get(u).n, 1);
  for (let i = 1; i < 6; i++) win(u, `n${i + 1}`, Data.LEVELS[i].grid);
  assert.deepStrictEqual(v.levels[5].reward, { bois: 13, herbes: 4 }, 'sans rune utilisable, l\'écran annonce le bois vraiment versé');
  v = filons.playerView(u); assert.strictEqual(v.done, 6);
  assert.deepStrictEqual(stock(u), { baies: 2, bois: 33, herbes: 14, pierre: 15 }, 'sans rune utilisable : du bois à la place');
  assert.strictEqual(db.getUserSave(u).data, save0, 'la sauvegarde de minage n\'est jamais écrite');
  assert.throws(() => c().prepare('DELETE FROM filon_solves WHERE user_id = ?').run(u), /définitive/);
});

test('rune de fin de parcours : une vraie rune commune, une fois', () => {
  const runes = require('../server/runes'); runes.init(); previews.updateSettings('runes', { mode: 'public', go: 'GO', note: 'test 159' });
  const loot = require('../server/chestLoot'), was = loot.pickRune, u = newUser(); loot.pickRune = () => 'charbon';
  assert.deepStrictEqual(filons.playerView(u).levels[5].reward, { bois: 8, herbes: 4, rune: 1 });
  try { for (let i = 0; i < 6; i++) { const r = win(u, `n${i + 1}`, Data.LEVELS[i].grid); if (i === 5) assert.deepStrictEqual(r.reward.find(x => x.rune), { item: 'charbon', qty: 1, rune: true }); } } finally { loot.pickRune = was; }
  assert.strictEqual(c().prepare("SELECT qty q FROM rune_stock WHERE scope = 'real' AND user_id = ? AND item = 'charbon'").get(u).q, 1);
  assert.strictEqual(stock(u).bois, 28);
});

test('filon du jour : une récompense par jour, grille d\'hier terminable si commencée, ni avance ni retour', () => {
  const u = newUser(), d = dailyOf(u), next = '2026-12-30'; assert.strictEqual(d.slot, 'j-2026-12-29');
  err(() => win(u, `j-${next}`, filons.dailyGrid(next).grid), 'day_over'); assert.strictEqual(win(u, d.slot, d.grid).first, true); assert.strictEqual(win(u, d.slot, d.grid).first, false); assert.deepStrictEqual(stock(u), { bois: 2, herbes: 1 });
  const a = newUser(), b = newUser(); filons.save(a, { slot: d.slot, cells: dailyOf(a).cells.replace('.', '1'), rev: 0 }); clock += 86_400_000;
  assert.strictEqual(dailyOf(u).slot, `j-${next}`); assert.strictEqual(dailyOf(u).solved, false); assert.strictEqual(win(a, d.slot, d.grid).first, true, 'commencée hier'); err(() => win(b, d.slot, d.grid), 'day_over');
  assert.strictEqual(win(u, `j-${next}`, dailyOf(u).grid).first, true); assert.deepStrictEqual(stock(u), { bois: 4, herbes: 2 }); clock += 86_400_000; err(() => win(a, d.slot, d.grid), 'day_over');
  filons.updateSettings({ daily: { enabled: false } }); assert.strictEqual(filons.playerView(u).daily, null); err(() => win(u, 'j-2026-12-31', filons.dailyGrid('2026-12-31').grid), 'bad_slot'); filons.updateSettings({ daily: { enabled: true } });
});

test('brouillon : repris ailleurs, appareil en retard refusé, cristaux figés intouchables, vidé après réussite', () => {
  const u = newUser(); win(u, 'n1', Data.LEVELS[0].grid); const l = () => filons.playerView(u).levels[1], given = Data.LEVELS[1].grid.givens[0];
  assert.strictEqual(l().started, false); assert.strictEqual(l().cells[given[0]], String(given[1]));
  const one = filons.save(u, { slot: 'n2', cells: '120000000', rev: 0 }); assert.strictEqual(one.cells[given[0]], String(given[1]), 'valeur figée rétablie'); assert.strictEqual(l().started, true); assert.strictEqual(l().cells, one.cells);
  assert.throws(() => filons.save(u, { slot: 'n2', cells: '000000000', rev: 0 }), e => e.code === 'stale' && e.extra.rev === 1 && e.extra.cells === one.cells);
  win(u, 'n2', Data.LEVELS[1].grid); assert.strictEqual(l().started, false); assert.strictEqual(l().solved, true); err(() => filons.save(u, { slot: 'n2', cells: '000000000', rev: 1 }), 'stale'); assert.strictEqual(filons.save(u, { slot: 'n2', cells: '.'.repeat(9), rev: l().rev }).rev, 3);
});

test('indice : contrainte et case à regarder, jamais la valeur ; suivre les indices mène au bout', () => {
  const u = newUser(); for (let i = 0; i < 6; i++) {
    const g = Data.LEVELS[i].grid, sol = answer(g); let cells = filons.playerView(u).levels[i].cells;
    for (let k = 0; k <= g.size ** 2; k++) { const { hint } = filons.hint(u, { slot: `n${i + 1}`, cells }); if (hint.kind === 'none') break; assert.deepStrictEqual(Object.keys(hint).sort(), ['cell', 'index', 'kind', 'wrong']); assert.strictEqual(hint.wrong, false); cells = cells.slice(0, hint.cell) + sol[hint.cell] + cells.slice(hint.cell + 1); }
    assert.strictEqual(cells, sol); win(u, `n${i + 1}`, g);
  }
  const g = Data.LEVELS[0].grid, sol = answer(g), step = Logic.deduce(g).steps[0], bad = sol.slice(0, step.cell) + (Number(sol[step.cell]) + 1) % 3 + sol.slice(step.cell + 1); assert.strictEqual(filons.hint(u, { slot: 'n1', cells: bad }).hint.wrong, true);
});

test('réponse du joueur : aucune solution, nulle part ; le panel seul les montre', () => {
  const u = newUser(), v = filons.playerView(u), txt = JSON.stringify(v);
  assert.deepStrictEqual(Object.keys(v.levels[0].grid).sort(), ['cols', 'givens', 'links', 'rows', 'size']); assert.ok(!/solution|steps|spec/.test(txt)); assert.ok(!txt.includes(`"${answer(Data.LEVELS[0].grid)}"`));
  const a = filons.adminView(); assert.strictEqual(a.levels.length, 6); assert.strictEqual(a.levels[0].solution.join(''), answer(Data.LEVELS[0].grid)); assert.strictEqual(a.feature, 'public');
  for (const k of ['bois', 'herbes', 'baies', 'rune']) assert.ok(v.items[k].names.fr !== k && (v.items[k].image || v.items[k].icon), k);
  assert.ok(!('pierre' in v.items), 'pierre : catalogue des blocs');
});

test('barème : borné, sans objet interdit, appliqué aux réussites suivantes seulement', () => {
  const levels = Data.DEFAULTS.levels.map(x => ({ ...x }));
  for (const bad of [{ gems: 1 }, { fragments: 1 }, { bois: -1 }, { bois: 51 }, { bois: 1.5 }, []]) err(() => filons.updateSettings({ levels: [bad, ...levels.slice(1)] }), 'bad_setting');
  err(() => filons.updateSettings({ levels: levels.slice(1) }), 'bad_setting'); err(() => filons.updateSettings({ daily: { enabled: 'oui' } }), 'bad_setting');
  const a = newUser(), b = newUser(); win(a, 'n1', Data.LEVELS[0].grid); assert.ok(filons.updateSettings({ levels: [{ bois: 7 }, ...levels.slice(1)] }).changed); win(b, 'n1', Data.LEVELS[0].grid); assert.strictEqual(stock(a).bois, 2); assert.deepStrictEqual(stock(b), { bois: 7 });
  filons.updateSettings({ levels }); assert.strictEqual(filons.updateSettings({ levels }).changed, false);
});

test('écran : cinq langues complètes, mêmes règles que le serveur, images présentes et légères', () => {
  for (const T of [UI._txt, HUB._txt]) for (const l of ['fr', 'en', 'nl', 'es', 'it']) { assert.deepStrictEqual(Object.keys(T[l]).sort(), Object.keys(T.fr).sort(), l); for (const k of Object.keys(T.fr)) assert.deepStrictEqual((T[l][k].match(/\{\w+\}/g) || []).sort(), (T.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`); assert.ok(!/b[êe]ta|\btest\b/i.test(Object.values(T[l]).join(' ')), l); }
  assert.deepStrictEqual(['.', '0', '1', '2'].map(UI.nextState), ['1', '1', '2', '0']);
  for (const l of Data.LEVELS) {
    const sol = [...answer(l.grid)]; assert.strictEqual(UI.check(l.grid, sol).solved, true); assert.strictEqual(UI.check(l.grid, sol.map(x => (x === '0' ? '.' : x))).solved, true, 'une case non touchée vaut 0');
    for (let i = 0; i < 60; i++) { const x = sol.map(v => (Math.random() < 0.2 ? String(Math.floor(Math.random() * 3)) : v)); assert.strictEqual(UI.check(l.grid, x).solved, !Logic.errors(l.grid, x.map(Number)).filter(e => e.kind !== 'given').length); }
  }
  for (const f of ['dormant', 'lueur', 'eclat', 'filons']) { const p = path.join(PUB, 'assets/challenges/v1', `${f}.webp`); assert.ok(fs.existsSync(p) && fs.statSync(p).size < 40_000, f); }
});

test('conseil « il reste un lien » : seulement quand tous les totaux sont bons, jamais sur une grille finie ou en cours', () => {
  const left = (g, cells) => UI.linksLeft(g, UI.check(g, cells));
  for (const l of Data.LEVELS) {
    const sol = [...answer(l.grid)], near = Logic.count({ ...l.grid, links: [] }, 1).solution.map(String); assert.deepStrictEqual(left(l.grid, sol), []); assert.deepStrictEqual(left(l.grid, l.grid.rows.flatMap(() => l.grid.rows.map(() => '.'))), []);
    if (near.join('') !== sol.join('')) { assert.ok(left(l.grid, near).length > 0, l.spec); assert.strictEqual(UI.check(l.grid, near).solved, false); assert.deepStrictEqual(left(l.grid, near.map(x => (x === '0' ? '.' : x))), left(l.grid, near), 'une case non touchée compte pour 0'); }
  }
  // Premier niveau, comme dans le retour du propriétaire : six totaux bons, un seul lien « = » manqué
  const g = Data.LEVELS[0].grid; let seen = 0;
  for (let k = 0; k < 3 ** 9; k++) { const x = [...k.toString(3).padStart(9, '0')], st = UI.check(g, x), sums = [...st.rows, ...st.cols].every(t => t.ok), r = UI.linksLeft(g, st); assert.strictEqual(r.length > 0, sums && !st.solved); if (r.length === 1 && g.links[r[0]][2] === 'same') seen++; }
  assert.ok(seen > 0);
});
