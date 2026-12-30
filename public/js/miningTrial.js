/**
 * miningTrial.js — essai « actuel / proposé » du minage profond (#266), depuis Paramètres → Bêta. Mêmes blocs des deux côtés, pioche prêtée ;
 * les PV viennent du serveur. Fenêtre, réseau, focus : quickTrial.js. Styles : forge-yield.css (.fyd-*, .mt-*).
 */
const DigMiningTrial = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { title: 'Minage profond : comparer', depth: 'Profondeur', gear: 'Pioche prêtée (dégâts)', fresh: '1re saison · {n}', veteran: 'Ancien · {n}', now: 'Actuel', next: 'Proposé', now_live: 'Avant', next_live: 'Maintenant', go: 'Creuser {s} s', redo: 'Refaire', range: '1 Pierre : {a} à {b} PV', tap: 'Frapper : {mat}', left: '{n} / {m} PV', time: '{s} s', stop: 'Arrêter', broken: 'Blocs cassés', count: 'Blocs cassés : {n}', hits: 'Coups par bloc', mats: 'Matériaux de base', log: 'Bloc par bloc', row: '{mat} · {hp} PV · {n} coups', same: 'Mêmes blocs des deux côtés. Légendaires : environ 1 bloc sur {n} ici, avant comme après.', other: 'Autres blocs' },
    en: { title: 'Deep mining: compare', depth: 'Depth', gear: 'Pickaxe on loan (damage)', fresh: '1st season · {n}', veteran: 'Veteran · {n}', now: 'Current', next: 'Proposed', now_live: 'Before', next_live: 'Now', go: 'Dig for {s} s', redo: 'Try again', range: '1 Stone: {a} to {b} HP', tap: 'Hit: {mat}', left: '{n} / {m} HP', time: '{s} s', stop: 'Stop', broken: 'Blocks broken', count: 'Blocks broken: {n}', hits: 'Hits per block', mats: 'Basic materials', log: 'Block by block', row: '{mat} · {hp} HP · {n} hits', same: 'Same blocks on both sides. Legendaries: about 1 block in {n} here, before and after.', other: 'Other blocks' },
    nl: { title: 'Diep graven: vergelijken', depth: 'Diepte', gear: 'Geleend houweel (schade)', fresh: '1e seizoen · {n}', veteran: 'Ervaren · {n}', now: 'Huidig', next: 'Voorstel', now_live: 'Vroeger', next_live: 'Nu', go: '{s} s graven', redo: 'Opnieuw', range: '1 Steen: {a} tot {b} HP', tap: 'Sla op: {mat}', left: '{n} / {m} HP', time: '{s} s', stop: 'Stoppen', broken: 'Gebroken blokken', count: 'Gebroken blokken: {n}', hits: 'Slagen per blok', mats: 'Basismaterialen', log: 'Blok per blok', row: '{mat} · {hp} HP · {n} slagen', same: 'Dezelfde blokken aan beide kanten. Legendarisch: ongeveer 1 op {n} blokken hier, voor en na.', other: 'Andere blokken' },
    es: { title: 'Minería profunda: comparar', depth: 'Profundidad', gear: 'Pico prestado (daño)', fresh: '1.ª temporada · {n}', veteran: 'Veterano · {n}', now: 'Actual', next: 'Propuesta', now_live: 'Antes', next_live: 'Ahora', go: 'Cavar {s} s', redo: 'Repetir', range: '1 Piedra: de {a} a {b} PV', tap: 'Golpear: {mat}', left: '{n} / {m} PV', time: '{s} s', stop: 'Parar', broken: 'Bloques rotos', count: 'Bloques rotos: {n}', hits: 'Golpes por bloque', mats: 'Materiales básicos', log: 'Bloque a bloque', row: '{mat} · {hp} PV · {n} golpes', same: 'Los mismos bloques en ambos lados. Legendarios: cerca de 1 de cada {n} bloques aquí, antes y después.', other: 'Otros bloques' },
  };
  const tr = Q.translator(TXT), SIDES = ['now', 'next'], REST_MS = 250, MIN_GAP_MS = 55;   // touche maintenue : pas plus vite qu'une main
  let play = null;   // manche affichée : { key, i, hp, n, hits, rest, over }
  const now = () => performance.now();
  /** Une fois la courbe en service (#266), « Actuel / Proposé » devient « Avant / Maintenant ». */
  const name = (ui, side) => tr(ui.data.live ? `${side}_live` : side);

  /** Coup à la main ou de l'Auto-Dig ; un bloc cassé laisse place au suivant après une courte pause, comme dans la mine. */
  function damage(ui, amount, byHand) {
    const r = ui.data.round; if (!play || play.over || now() < play.rest || (byHand && now() - play.last < MIN_GAP_MS)) return;
    if (byHand) { play.n += 1; play.last = now(); }
    play.hp -= amount;
    if (play.hp <= 1e-9) { play.hits.push(play.n); play.i += 1; play.n = 0; play.hp = r.blocks[play.i]?.hp ?? Infinity; play.rest = now() + REST_MS; }
  }
  function drawRound(ui) {
    const { el, btn } = ui, d = ui.data, r = d.round, g = d.gears[d.gear], key = r.startedAt;
    if (!play || play.key !== key) play = { key, i: 0, hp: r.blocks[0].hp, n: 0, hits: [], rest: 0, last: 0, over: false, failed: false };
    const left0 = ui.left(r), seen = now(), row = el('div', 'fyd-mine'), b = btn('fyd-block', null, () => { damage(ui, g.damage, true); paint(); if (!play.over) { b.classList.remove('is-hit'); void b.offsetWidth; b.classList.add('is-hit'); } }, 'main');
    const ico = el('span'), bar = el('span', 'fyd-hp'), fill = el('span'), info = el('div', 'fyd-info'), side = el('p', 'fyd-per', name(ui, r.side)), mat = el('p', 'fyd-note'), hp = el('p', 'fyd-note'), time = el('p', 'fyd-stock'), t = el('b'), count = el('p', 'fyd-note');
    bar.appendChild(fill); b.append(ico, bar); time.appendChild(t); info.append(side, mat, hp, time, count); row.append(b, info); ui.body.appendChild(row);
    ui.body.appendChild(btn('btn btn-secondary fyd-wide', tr('stop'), end, 'stop'));
    let shown = -1;
    function paint() {
      const x = r.blocks[play.i]; if (!x) return;
      if (shown !== play.i) { shown = play.i; ico.replaceChildren(ui.icon(x.id)); mat.textContent = ui.name(x.id); b.setAttribute('aria-label', tr('tap', { mat: ui.name(x.id) })); }
      fill.style.width = `${Math.max(0, play.hp) / x.hp * 100}%`; hp.textContent = tr('left', { n: ui.num(Math.ceil(Math.max(0, play.hp))), m: ui.num(x.hp) }); count.textContent = tr('count', { n: play.hits.length });
    }
    async function end() {
      if (play.over) return; play.over = true; clearInterval(clock); b.disabled = true;
      const mine = play, res = await ui.act('finish', { hits: mine.hits });
      if (!res || !res.ok) { mine.over = false; mine.failed = true; }   // réseau coupé : « Arrêter » renvoie le même résultat
    }
    let auto = Math.floor((now() - seen) / 1000);
    const clock = setInterval(() => {
      if (!document.contains(b)) { clearInterval(clock); return; }
      const gone = now() - seen, l = left0 - gone;
      while (auto < Math.floor(gone / 1000)) { auto += 1; damage(ui, g.auto, false); }
      t.textContent = tr('time', { s: Math.max(0, Math.ceil(l / 1000)) }); paint();
      if ((l <= 0 || !r.blocks[play.i]) && !play.failed) end();
    }, 100);
    t.textContent = tr('time', { s: Math.ceil(left0 / 1000) }); paint();
  }
  const mean = r => (r.blocks.length ? Math.round(r.blocks.reduce((s, b) => s + b.hits, 0) / r.blocks.length) : null);
  function choice(ui, label, list, on, name, body) {
    const { el, btn } = ui, g = el('div', 'fyd-tiles mt-tiles'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label);
    for (const v of list) { const b = btn(`fyd-tile${v === on ? ' is-on' : ''}`, name(v), () => { if (v !== on) ui.act('setup', body(v)); }, `c-${v}`); b.setAttribute('aria-pressed', String(v === on)); g.appendChild(b); }
    g.style.gridTemplateColumns = `repeat(${list.length}, minmax(0, 1fr))`;
    ui.body.append(el('small', 'fyd-note', label), g);
  }
  function draw(ui) {
    const { el, btn } = ui, d = ui.data;
    if (d.round) { drawRound(ui); return; }
    play = null;
    choice(ui, tr('depth'), d.depths, d.depth, v => `${v} m`, depth => ({ depth }));
    choice(ui, tr('gear'), Object.keys(d.gears), d.gear, v => tr(v, { n: ui.num(d.gears[v].damage) }), gear => ({ gear }));
    const cols = el('div', 'fyd-row mt-cols'), nextUp = SIDES.find(s => !d.results[s]);
    for (const s of SIDES) {
      const r = d.results[s], c = el('section', 'fyd-card'), [a, b] = d.ranges[s];
      c.append(el('b', null, name(ui, s)), el('p', 'fyd-note', tr('range', { a: ui.num(a), b: ui.num(b) })));
      if (r) for (const [k, v] of [['broken', r.blocks.length], ['hits', mean(r)], ['mats', r.materials]]) { const p = el('p', 'mt-stat'); p.append(el('span', null, tr(k)), el('b', null, v == null ? '—' : ui.num(v))); c.appendChild(p); }
      c.appendChild(btn(`btn ${s === nextUp ? 'btn-primary' : 'btn-secondary'} fyd-wide`, r ? tr('redo') : tr('go', { s: d.roundMs / 1000 }), () => ui.act('start', { side: s }), s === nextUp ? 'main' : `go-${s}`));
      cols.appendChild(c);
    }
    ui.body.append(cols, el('p', 'fyd-note', tr('same', { n: d.legendOneIn })));
    if (SIDES.some(s => d.results[s]?.blocks.length)) {
      const box = el('details', 'fyd-help'); box.appendChild(el('summary', null, tr('log')));
      for (const s of SIDES) if (d.results[s]) { box.appendChild(el('b', null, name(ui, s))); for (const x of d.results[s].blocks) box.appendChild(el('p', null, tr('row', { mat: ui.name(x.id), hp: ui.num(x.hp), n: ui.num(x.hits) }))); }
      ui.body.appendChild(box);
    }
    if (!nextUp) ui.body.appendChild(btn('btn btn-secondary fyd-wide', tr('other'), () => ui.act('setup'), 'main'));
  }
  const win = Q.create({ id: 'mining-trial-modal', api: '/api/quick-trial/mining', title: () => tr('title'), draw });
  return { open: win.open, close: win.close, isOpen: win.isOpen, tr, _test: { TXT } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigMiningTrial;
