/**
 * #251 — Les Galeries oubliées : règles du parcours, chemin gagnant unique prouvé par une recherche indépendante, génération déterministe et bornée, galerie du jour
 * figée, jugement et récompense côté serveur, brouillon multi-appareils, indice sans réponse, chemin jamais envoyé, essai isolé, salle enfouie.
 */
'use strict';
const test   = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');
const { makeTmpDir } = require('./helpers/tmp-dir');
process.env.DB_FILE = path.join(makeTmpDir('dig-galleries-251-'), 'unit.sqlite');
process.env.DIG_HOLIDAY_GIFT = '0';

const db         = require('../server/db');
const previews   = require('../server/previews');
const monuments  = require('../server/monuments');
const Logic      = require('../server/galleryLogic');
const Data       = require('../server/galleryData');
const galleries  = require('../server/galleries');
const filons     = require('../server/filons');
const T          = require('../server/galleryTrial');
const rooms      = require('../server/rooms');
const challenges = require('../server/challenges');
const UI         = require('../public/js/galleries');
const ROOMS_UI   = require('../public/js/rooms');
const PUB = path.join(__dirname, '..', 'public');
const c = () => db.getDb(), rid = () => crypto.randomBytes(8).toString('hex');
const err = (fn, code) => assert.throws(fn, e => e.code === code, code);
let clock = Date.parse('2026-12-29T12:00:00Z'), seq = 0;

function newUser(name = `g251_${++seq}`) {
  const id = Number(c().prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, 'x', '2026-01-01 00:00:00')").run(name).lastInsertRowid);
  db.upsertUserSave(id, JSON.stringify({ coins: 100, coinsCents: 10_000, coinSub: 0, walletV: 2, gems: 5, stats: {} }));
  return id;
}
const way = grid => Logic.count(grid).solution, answer = grid => Logic.text(way(grid)), G = Data.LEVELS.map(l => l.grid);
const stock = u => monuments.stockOf('real', u);
const win = (u, slot, grid, requestId = rid()) => galleries.solve(u, { slot, cells: answer(grid), requestId });
const dailyOf = u => galleries.playerView(u).daily;
/** Toute la base, sauf le bac à sable des essais. */
const fingerprint = () => c().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'preview_%' ORDER BY name").all()
  .map(({ name }) => [name, crypto.createHash('sha1').update(JSON.stringify(c().prepare(`SELECT * FROM "${name}"`).all())).digest('hex')]);
/** Énumération indépendante du solveur : tous les chemins sans repasser, puis toutes les conditions vérifiées sur le chemin fini. */
function brute(p) {
  const n = p.size, out = [];
  (function go(w) {
    const at = w[w.length - 1];
    if (w.length === p.steps + 1) {
      const order = p.beacons.map(b => w.indexOf(b)), straight = p.bridges.every(b => { const k = w.indexOf(b); return k <= 0 || k === w.length - 1 || w[k + 1] - w[k] === w[k] - w[k - 1]; });
      if (at === p.end && w.indexOf(p.end) === p.steps && straight && order.every((x, i) => x > 0 && (!i || x > order[i - 1]))) out.push(w.slice());
      return;
    }
    const r = Math.floor(at / n), k = at % n;
    for (const [a, b] of [[r - 1, k], [r + 1, k], [r, k - 1], [r, k + 1]]) { const x = a * n + b; if (a >= 0 && b >= 0 && a < n && b < n && !p.rocks.includes(x) && !w.includes(x)) { w.push(x); go(w); w.pop(); } }
  })([p.start]);
  return out;
}

test.before(() => {
  db.initDb(); require('./helpers/free-plays')(); require('../server/blockCatalog').init(); require('../server/badges').init(); previews.init(); monuments.init(); require('../server/gemLedger').init(); require('../server/village').init(); require('../server/creatures').init(); require('../server/creatureExplore').init(); require('../server/iconStudio').init(); filons.init(); galleries.init(); galleries.init(); rooms.init();
  c().exec('CREATE TABLE IF NOT EXISTS admin_config_decisions (id TEXT PRIMARY KEY, config_key TEXT, old_value TEXT, new_value TEXT, outcome TEXT)');
  previews.updateSettings('inventory', { mode: 'public', go: 'GO', note: 'test 251' });
  galleries._setNow(() => clock); rooms._setNow(() => clock);
});
test.after(() => { galleries._setNow(null); rooms._setNow(null); });

test('ouverture : fermé par défaut, bêta réelle et essai une seule fois, un OFF du panel n\'est jamais rejoué', () => {
  const u = newUser();
  assert.strictEqual(galleries.playerView(u), null); err(() => galleries.save(u, { slot: 'n1', cells: '5', rev: 0 }), 'preview_off'); err(() => T.view(u), 'preview_off');
  assert.strictEqual(galleries.applyOpening().done.galleries, 'public'); assert.strictEqual(galleries.applyOpening(), null); assert.strictEqual(T.applyOpening().done.galleries_trial, 'test'); assert.strictEqual(T.applyOpening(), null);
  assert.deepStrictEqual(challenges.available(u), [{ id: 'galleries', done: 0, total: 6, daily: 'open' }], 'ouvert dès l\'inscription');
  previews.updateSettings('galleries', { mode: 'off' }); assert.strictEqual(galleries.applyOpening(), null); assert.deepStrictEqual(challenges.available(u), []);
  previews.updateSettings('galleries', { mode: 'public', go: 'GO', note: 'test 251' }); assert.throws(() => previews.updateSettings('galleries_trial', { mode: 'public', go: 'GO', note: 'x' }));
});

test('règles : chaque refus a son motif, l\'état dit ce qui manque', () => {
  const p = { size: 3, start: 0, end: 8, rocks: [6], beacons: [4, 2], bridges: [1], steps: 6 }, no = (w, to) => Logic.refusal(p, w, to);
  assert.strictEqual(no([0], 4), 'far'); assert.strictEqual(no([0], 8), 'far'); assert.strictEqual(no([0, 3], 6), 'rock'); assert.strictEqual(no([0, 3], 0), 'seen'); assert.strictEqual(no([0, 1], 4), 'bridge'); assert.strictEqual(no([0, 1], 2), 'order'); assert.strictEqual(no([0, 3], 4), null);
  assert.strictEqual(Logic.refusal({ ...p, steps: 2 }, [0, 3, 4], 5), 'spent'); assert.strictEqual(no([0, 3, 4, 5, 8], 7), 'ended'); assert.strictEqual(Logic.near(3, 2, 3), false, 'pas de passage par le bord');
  const early = Logic.state(p, [0, 3, 4, 5, 8]); assert.deepStrictEqual([early.atEnd, early.solved, early.stepsLeft, early.beaconsLeft], [true, false, 2, 1]);
  assert.strictEqual(Logic.state({ ...p, bridges: [], beacons: [] , rocks: [4, 6] }, [0, 3]).stuck, true);
  for (const bad of [[], [3], [0, 4], [0, 3, 0], [0, 3, 6], [0, 9], [0, NaN], [0, 1, 4]]) assert.strictEqual(Logic.legal(p, bad), false, JSON.stringify(bad));
});

test('grilles permanentes et de secours : un seul chemin gagnant, confirmé par une énumération indépendante ; difficulté croissante', () => {
  assert.deepStrictEqual(G.map(g => g.size), [3, 3, 4, 4, 5, 5]); assert.ok(G.every((g, i) => !i || g.steps > G[i - 1].steps)); assert.strictEqual(G[0].steps, 4);
  const all = [...Data.LEVELS.map(l => [l.spec, l.grid]), ...Object.entries(Data.FALLBACK).flatMap(([k, gs]) => gs.map(g => [k, g]))];
  for (const [spec, g] of all) { assert.ok(Logic.fits(g, Logic.SPECS[spec]), `${spec} ${JSON.stringify(g)}`); assert.deepStrictEqual(brute(g), [way(g)], spec); }
  assert.strictEqual(new Set(all.map(([, g]) => JSON.stringify(g))).size, all.length, 'toutes différentes');
  const look = G.map(g => Logic.effort(g, way(g)).look); assert.ok(look[0] === 1 && look[5] === 4, `${look}`);
  assert.ok(G.slice(0, 4).every(g => !g.bridges.length) && G[4].bridges.length === 1, 'la passerelle n\'arrive qu\'au niveau 5');
});

test('solveur : plusieurs chemins et aucun chemin sont vus, calcul borné', () => {
  const open = { size: 3, start: 0, end: 8, rocks: [], beacons: [], bridges: [], steps: 4 };
  assert.strictEqual(Logic.count(open).count, 2); assert.strictEqual(Logic.count(open, 99).count, brute(open).length); assert.strictEqual(Logic.count({ ...open, steps: 5 }).count, 0); assert.strictEqual(Logic.count(G[5], 2, 5).capped, true);
});

test('générateur : déterministe, borné, un seul chemin sur un an de dates', () => {
  let slow = 0;
  for (let i = 0; i < 366; i++) {
    const day = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), spec = Data.WEEK[new Date(`${day}T00:00:00Z`).getUTCDay()], t = performance.now(), g = Logic.generate(day, spec);
    slow = Math.max(slow, performance.now() - t); assert.ok(g && Logic.fits(g, Logic.SPECS[spec]), day); if (i % 12 === 0) assert.strictEqual(brute(g).length, 1, day);
    if (i < 7) assert.deepStrictEqual(Logic.generate(day, spec), g);
  }
  assert.ok(slow < 4000, `${slow} ms`); assert.strictEqual(Logic.generate('x', 'expert', 0), null);
});

test('galerie du jour : la même pour tous, figée en base, secours si le générateur échoue ou se trompe', () => {
  const a = galleries.dailyGrid('2027-03-01'); assert.deepStrictEqual(galleries.dailyGrid('2027-03-01', () => { throw new Error('jamais relu'); }), a);
  for (const [day, gen] of [['2027-03-02', () => null], ['2027-03-06', () => { throw new Error('panne'); }], ['2027-03-03', () => ({ size: 4, start: 0, end: 15, rocks: [], beacons: [5, 6], bridges: [], steps: 10 })]]) {
    const d = galleries.dailyGrid(day, gen); assert.strictEqual(c().prepare('SELECT source s FROM gallery_daily WHERE day = ?').get(day).s, 'fallback'); assert.ok(Logic.fits(d.grid, Logic.SPECS[d.spec]), day);
  }
  assert.deepStrictEqual(dailyOf(newUser()).grid, dailyOf(newUser()).grid);
});

test('jugement : le serveur refuse tout chemin faux, incomplet ou inventé, sans rien verser', () => {
  const u = newUser(), g = G[0], sol = way(g), go = (cells, extra = {}) => galleries.solve(u, { slot: 'n1', cells, requestId: rid(), solved: true, score: 99, ...extra });
  err(() => go(Logic.text(sol.slice(0, -1))), 'not_solved'); err(() => go(Logic.text([g.start])), 'not_solved');
  err(() => go(Logic.text([5, 4, 3])), 'not_solved');   // sortie et balise atteintes, trop tôt
  for (const bad of ['', '4', '53', '5454', '512', 'zz', '5!4', '5'.repeat(40), null, Logic.text([...sol, 0])]) err(() => go(bad), 'bad_cells');
  err(() => go(answer(g), { requestId: 'x' }), 'bad_request_id'); err(() => win(u, 'n2', G[1]), 'locked'); err(() => win(u, 'n9', G[0]), 'bad_slot');
  assert.deepStrictEqual(stock(u), {}); assert.strictEqual(galleries.summary(u).done, 0);
});

test('parcours : déblocage dans l\'ordre, récompense une fois, renvoi et rejeu sans double, minage intact', () => {
  const u = newUser(), save0 = db.getUserSave(u).data; let v = galleries.playerView(u);
  assert.deepStrictEqual(v.levels.map(l => l.unlocked), [true, false, false, false, false, false]); assert.ok(!('grid' in v.levels[1]));
  const req = rid(), first = win(u, 'n1', G[0], req); assert.strictEqual(first.first, true); assert.deepStrictEqual(stock(u), { bois: 2, pierre: 5 });
  assert.deepStrictEqual(win(u, 'n1', G[0], req).reward, first.reward, 'réponse perdue : même résultat'); assert.deepStrictEqual(win(u, 'n1', G[0]).reward, []); assert.deepStrictEqual(stock(u), { bois: 2, pierre: 5 });
  for (let i = 1; i < 6; i++) win(u, `n${i + 1}`, G[i]);
  v = galleries.playerView(u); assert.strictEqual(v.done, 6); assert.deepStrictEqual(stock(u), { bois: 33, charbon: 8, herbes: 5, pierre: 15, roseau: 3 }, 'sans rune utilisable : 5 bois à la place');
  assert.strictEqual(db.getUserSave(u).data, save0); assert.throws(() => c().prepare('DELETE FROM gallery_solves WHERE user_id = ?').run(u), /définitive \(#251\)/);
  assert.deepStrictEqual(c().prepare("SELECT DISTINCT kind k FROM inventory_ledger WHERE user_id = ?").all(u), [{ k: 'galleries' }]);
});

test('galerie du jour : une récompense par jour, celle d\'hier terminable si commencée, jamais celle de demain', () => {
  const u = newUser(), d = dailyOf(u), next = '2026-12-30'; assert.strictEqual(d.slot, 'j-2026-12-29');
  err(() => win(u, `j-${next}`, galleries.dailyGrid(next).grid), 'day_over'); assert.strictEqual(win(u, d.slot, d.grid).first, true); assert.strictEqual(win(u, d.slot, d.grid).first, false); assert.deepStrictEqual(stock(u), { bois: 2, herbes: 1 });
  const a = newUser(), b = newUser(); galleries.save(a, { slot: d.slot, cells: Logic.text(way(d.grid).slice(0, 3)), rev: 0 }); clock += 86_400_000;
  assert.strictEqual(dailyOf(u).slot, `j-${next}`); assert.strictEqual(win(a, d.slot, d.grid).first, true, 'commencée hier'); err(() => win(b, d.slot, d.grid), 'day_over'); clock += 86_400_000; err(() => win(a, d.slot, d.grid), 'day_over');
});

test('brouillon : repris ailleurs, appareil en retard refusé, chemin impossible jamais gardé, vidé après réussite', () => {
  const u = newUser(), l = () => galleries.playerView(u).levels[0], part = Logic.text(way(G[0]).slice(0, 3)); assert.deepStrictEqual([l().cells, l().started], [Logic.text([G[0].start]), false]);
  assert.strictEqual(galleries.save(u, { slot: 'n1', cells: part, rev: 0 }).rev, 1); assert.deepStrictEqual([l().cells, l().started], [part, true]);
  assert.throws(() => galleries.save(u, { slot: 'n1', cells: '5', rev: 0 }), e => e.code === 'stale' && e.extra.rev === 1 && e.extra.cells === part); err(() => galleries.save(u, { slot: 'n1', cells: '53', rev: 1 }), 'bad_cells'); assert.strictEqual(l().cells, part);
  win(u, 'n1', G[0]); assert.deepStrictEqual([l().started, l().solved], [false, true]); err(() => galleries.save(u, { slot: 'n1', cells: part, rev: 1 }), 'stale');
});

test('indice : une direction à éviter ou un retour, jamais la bonne case ; les suivre n\'égare jamais', () => {
  for (const g of [...G, ...Data.FALLBACK.expert]) {
    const sol = way(g);
    for (let i = 1; i <= sol.length; i++) {
      const w = sol.slice(0, i), h = Logic.hint(g, w), free = Logic.moves(g, w);
      if (i === sol.length) assert.deepStrictEqual(h, { kind: 'none' });
      else if (free.length === 1) assert.deepStrictEqual(h, { kind: 'only' });
      else { assert.strictEqual(h.kind, 'not'); assert.notStrictEqual(h.cell, sol[i]); assert.ok(free.includes(h.cell)); assert.ok(['beacon', 'exit', 'steps', 'dead'].includes(h.why)); }
      for (const x of free) if (x !== sol[i]) { assert.deepStrictEqual(Logic.hint(g, [...w, x]), { kind: 'back', cell: sol[i - 1] }); }
    }
  }
  const u = newUser(); assert.deepStrictEqual(galleries.hint(u, { slot: 'n1', cells: '5' }).hint, Logic.hint(G[0], [5]));
});

test('réponse du joueur : aucun chemin gagnant, nulle part ; le panel seul le montre', () => {
  const u = newUser(); win(u, 'n1', G[0]); const v = galleries.playerView(u), txt = JSON.stringify(v);
  assert.deepStrictEqual(Object.keys(v.levels[0].grid).sort(), ['beacons', 'bridges', 'end', 'rocks', 'size', 'start', 'steps']); assert.ok(!/solution|look|spec/.test(txt)); for (const g of [...G, v.daily.grid]) assert.ok(!txt.includes(`"${answer(g)}"`));
  const a = galleries.adminView(); assert.deepStrictEqual(a.levels[0].solution, way(G[0])); assert.deepStrictEqual(a.daily.grid, v.daily.grid);
  for (const k of ['bois', 'herbes', 'roseau', 'rune']) assert.ok(v.items[k].names.fr !== k && (v.items[k].image || v.items[k].icon), k); assert.ok(!('charbon' in v.items), 'catalogue des blocs');
});

test('barème : borné, sans objet interdit, indépendant de celui des filons', () => {
  const levels = Data.DEFAULTS.levels.map(x => ({ ...x })), was = JSON.stringify(filons.settings());
  for (const bad of [{ gems: 1 }, { fragments: 1 }, { baies: 1 }, { charbon: 51 }, { bois: 1.5 }, []]) err(() => galleries.updateSettings({ levels: [bad, ...levels.slice(1)] }), 'bad_setting');
  assert.ok(galleries.updateSettings({ levels: [{ bois: 7 }, ...levels.slice(1)] }).changed); const u = newUser(); win(u, 'n1', G[0]); assert.deepStrictEqual(stock(u), { bois: 7 }); assert.strictEqual(JSON.stringify(filons.settings()), was);
  galleries.updateSettings({ levels }); assert.strictEqual(galleries.updateSettings({ levels }).changed, false);
});

test('essai : deux grilles, indice, récompense simulée, remise à zéro ; aucune donnée réelle, compte standard et lody', () => {
  for (const name of ['g251_std', 'lody']) {
    const u = newUser(name), before = fingerprint(), run = (k, b = {}) => T.trial.run(k, u, { ...b, requestId: rid() });
    assert.strictEqual(T.view(u).levels.length, 2); err(() => run('solve', { slot: 'n2', cells: answer(G[1]) }), 'locked'); err(() => run('solve', { slot: 'n1', cells: '5' }), 'not_solved'); err(() => run('solve', { slot: 'n1', cells: '53' }), 'bad_cells'); err(() => run('solve', { slot: 'n3', cells: '5' }), 'bad_slot');
    assert.deepStrictEqual(run('hint', { slot: 'n1', cells: '5' }).result.hint, Logic.hint(G[0], [5])); assert.deepStrictEqual(run('solve', { slot: 'n1', cells: answer(G[0]) }).result.reward, [{ item: 'bois', qty: 2 }, { item: 'pierre', qty: 5 }]);
    assert.deepStrictEqual(run('solve', { slot: 'n1', cells: answer(G[0]) }).result.reward, []); run('solve', { slot: 'n2', cells: answer(G[1]) }); assert.strictEqual(T.view(u).done, 2); assert.ok(!JSON.stringify(T.view(u)).includes(answer(G[1])));
    run('reset'); assert.strictEqual(T.view(u).done, 0); assert.deepStrictEqual(fingerprint(), before);
  }
});

test('salle enfouie : « Galerie des balises » mène à la même épreuve, sans progression ni gain propres', () => {
  previews.updateSettings('buried_rooms', { mode: 'public', go: 'GO', note: 'test 251' }); const u = newUser();
  assert.deepStrictEqual(rooms.candidates(u).map(r => [r.id, r.mode]), [['beacons', 'galleries']]);
  c().prepare("INSERT INTO buried_doors (id, user_id, room, source, depth, block, waited, need, hits, found_ms, opened_ms) VALUES ('d251', ?, 'beacons', 'intro', 12, 12, 12, 6, 6, ?, ?)").run(u, clock, clock);
  assert.deepStrictEqual(rooms.enter(u, { room: 'beacons' }), { room: 'beacons', mode: 'galleries' }); assert.deepStrictEqual(stock(u), {}); assert.strictEqual(win(u, 'n1', G[0]).first, true); rooms.enter(u, { room: 'beacons' }); assert.strictEqual(win(u, 'n1', G[0]).first, false);
  previews.updateSettings('galleries', { mode: 'off' }); assert.deepStrictEqual(rooms.view(u).rooms, []); previews.updateSettings('galleries', { mode: 'public', go: 'GO', note: 'test 251' }); assert.strictEqual(rooms.view(u).rooms.length, 1);
  for (const l of ['fr', 'en', 'nl', 'es', 'it']) assert.ok(ROOMS_UI._txt[l].n_beacons && ROOMS_UI._txt[l].g_beacons, l);
});

test('écran : cinq langues complètes, un motif pour chaque refus et chaque indice, images présentes et légères', () => {
  const keys = Object.keys(UI._txt.fr).sort();
  for (const l of ['fr', 'en', 'nl', 'es', 'it']) { const t = UI._txt[l]; assert.deepStrictEqual(Object.keys(t).sort(), keys, l); for (const k of keys) assert.deepStrictEqual((t[k].match(/\{\w+\}/g) || []).sort(), (UI._txt.fr[k].match(/\{\w+\}/g) || []).sort(), `${l}.${k}`); assert.ok(!/b[êe]ta\b|\btest\b|—/i.test(Object.values(t).join(' ')), l); }
  for (const k of ['seen', 'rock', 'ended', 'far', 'spent', 'bridge', 'order']) assert.ok(UI._txt.fr[`no_${k}`], k); for (const k of ['back', 'beacon', 'exit', 'steps', 'dead', 'only', 'none']) assert.ok(UI._txt.fr[`h_${k}`], k);
  const say = (p, w, slot = 'n3') => UI.coach({ p, cells: [...Logic.text(w)], sheet: { slot } }), g = G[0];
  assert.match(say(g, [5, 4, 3]), /encore 2 pas/); assert.match(say(g, [5, 2]), /Plus aucun passage/); assert.match(say(g, [5]), /exactement/); assert.match(say(g, [5], 'n1'), /case claire/); assert.match(say(G[4], [2]), /passerelle/); assert.strictEqual(say(g, way(g)), '');
  for (const f of ['galeries', 'galerie-mineur', 'galerie-roche', 'galerie-entree', 'galerie-sortie', 'galerie-passerelle']) { const p = path.join(PUB, 'assets/challenges/v1', `${f}.webp`); assert.ok(fs.existsSync(p) && fs.statSync(p).size < 45_000, f); }
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'), at = f => html.indexOf(`js/${f}.js`); assert.ok(at('challenges') < at('logicGame') && at('logicGame') < at('filons') && at('galleryRules') < at('galleries') && at('logicGame') < at('galleries'));
});
