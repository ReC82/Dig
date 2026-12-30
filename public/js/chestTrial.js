/**
 * chestTrial.js — essai rapide des coffres de la mine (#274), depuis Paramètres → Bêta : choisir un coffre, l'ouvrir à la main (3 coups) ou avec
 * une clé prêtée, voir la récompense et le lot de matériaux. Contenu tiré par le serveur. Fenêtre, réseau, focus : quickTrial.js.
 */
const DigChestTrial = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { title: 'Coffres de la mine : essai', pick: 'Coffre à ouvrir', hit: 'Frapper {name}', hand: 'À la main : {n} coups', key: 'Avec une clé ({n})', got: 'Coffre n° {n}, {how}', by_hand: 'à la main', by_key: 'à la clé', plus: 'En plus', same: 'Même contenu à la main ou à la clé.', total: 'Reçu dans cet essai', done: 'Essai terminé : {n} coffres ouverts.' },
    en: { title: 'Mine chests: trial', pick: 'Chest to open', hit: 'Hit {name}', hand: 'By hand: {n} hits', key: 'With a key ({n})', got: 'Chest no. {n}, {how}', by_hand: 'by hand', by_key: 'with a key', plus: 'Plus', same: 'Same contents by hand or with a key.', total: 'Received in this trial', done: 'Trial over: {n} chests opened.' },
    nl: { title: 'Mijnkisten: proef', pick: 'Kist om te openen', hit: 'Sla op {name}', hand: 'Met de hand: {n} slagen', key: 'Met een sleutel ({n})', got: 'Kist nr. {n}, {how}', by_hand: 'met de hand', by_key: 'met een sleutel', plus: 'Extra', same: 'Zelfde inhoud met de hand of met een sleutel.', total: 'Gekregen in deze proef', done: 'Proef voorbij: {n} kisten geopend.' },
    es: { title: 'Cofres de la mina: prueba', pick: 'Cofre para abrir', hit: 'Golpear {name}', hand: 'A mano: {n} golpes', key: 'Con una llave ({n})', got: 'Cofre n.º {n}, {how}', by_hand: 'a mano', by_key: 'con llave', plus: 'Además', same: 'Mismo contenido a mano o con llave.', total: 'Recibido en esta prueba', done: 'Prueba terminada: {n} cofres abiertos.' },
  };
  const tr = Q.translator(TXT), HITS = 3;
  let on = 'commun', hits = 0;
  const typeOf = r => Blocks.TYPES.find(b => b.isChest && b.rarityKey === r), nameOf = r => t(typeOf(r).name);
  function pic(ui, r) { const s = ui.el('span', 'fyd-ico'); s.setAttribute('aria-hidden', 'true'); IconLibrary.render(s, typeOf(r)); return s; }

  function draw(ui) {
    const { el, btn } = ui, d = ui.data, over = d.opened >= d.max, tiles = el('div', 'fyd-tiles');
    tiles.setAttribute('role', 'group'); tiles.setAttribute('aria-label', tr('pick'));
    for (const r of d.chests) {
      const b = btn(`fyd-tile ct-tile${r === on ? ' is-on' : ''}`, null, () => { if (r !== on) { on = r; hits = 0; ui.redraw(); } }, `c-${r}`);
      b.setAttribute('aria-pressed', String(r === on)); b.append(pic(ui, r), el('span', null, nameOf(r))); tiles.appendChild(b);
    }
    ui.body.appendChild(tiles);
    if (over) ui.body.appendChild(el('p', 'fyd-got', tr('done', { n: d.max })));
    else {
      const row = el('div', 'fyd-mine'), bar = el('span', 'fyd-hp'), fill = el('span'), ico = pic(ui, on), side = el('div', 'fyd-info');
      const block = btn('fyd-block', null, async () => {
        hits += 1; fill.style.width = `${100 - hits / HITS * 100}%`; block.classList.remove('is-hit'); void block.offsetWidth; block.classList.add('is-hit');
        if (hits >= HITS) { block.disabled = true; await ui.act('open', { rarity: on, how: 'hand' }); hits = 0; if (ui.body) ui.redraw(); }
      }, 'main');
      block.setAttribute('aria-label', tr('hit', { name: nameOf(on) })); fill.style.width = `${100 - hits / HITS * 100}%`; bar.appendChild(fill); block.append(ico, bar);
      const key = btn('btn btn-secondary fyd-wide', `🗝️ ${tr('key', { n: d.keys[on] })}`, () => ui.act('open', { rarity: on, how: 'key' }), 'key'); key.disabled = !(d.keys[on] > 0);
      side.append(el('p', 'fyd-note', tr('hand', { n: HITS })), key); row.append(block, side); ui.body.appendChild(row);
    }
    if (d.last) {
      const c = el('section', 'fyd-card ct-last'); c.setAttribute('role', 'status');
      c.append(el('b', null, `${nameOf(d.last.rarity)} · ${tr('got', { n: d.last.n, how: tr(`by_${d.last.how}`) })}`), el('p', 'fyd-got', label(d.last.reward)));
      if (d.last.lot.length) { c.appendChild(el('small', 'fyd-note', tr('plus'))); c.appendChild(goods(ui, Object.fromEntries(d.last.lot.map(i => [i.item, i.qty])), '+')); }
      ui.body.appendChild(c);
    }
    ui.body.appendChild(el('p', 'fyd-note', tr('same')));
    if (d.opened) {
      const { coins, fragments, materials } = d.stock;
      ui.body.append(el('small', 'fyd-note', tr('total')), goods(ui, { ...(coins ? { coins } : {}), ...(fragments ? { fragments } : {}), ...materials }));
      ui.body.appendChild(btn(`btn ${over ? 'btn-primary' : 'btn-secondary'} fyd-wide`, DigQuickTrial._test.TXT[I18n.getCurrent()]?.reset ?? DigQuickTrial._test.TXT.en.reset, () => { hits = 0; ui.act('reset'); }, over ? 'main' : 'reset'));
    }
  }
  const label = r => (r.type === 'rune' ? t('chest_odds.rune', { tier: t(`chest_odds.tier_${r.tier}`), n: r.qty ?? 1 })
    : r.type === 'bomb' ? t('chest_odds.bomb', { icon: r.icon || '💣', name: r.names?.[I18n.getCurrent()] || r.names?.fr || r.item, n: r.qty ?? 1 }) : Chests.rewardLabel(r));
  function goods(ui, list, sign = '') {
    const ul = ui.el('ul', 'fyd-cost');
    for (const [k, q] of Object.entries(list)) { const li = ui.el('li'); li.append(ui.icon(k), ui.el('b', null, `${sign}${ui.num(q)}`)); if (k !== 'coins' && k !== 'fragments') li.append(ui.el('span', null, ui.name(k))); ul.appendChild(li); }
    return ul;
  }
  const win = Q.create({ id: 'chest-trial-modal', api: '/api/quick-trial/chests', title: () => tr('title'), draw });
  return { open: () => { on = 'commun'; hits = 0; win.open(); }, close: win.close, isOpen: win.isOpen, tr, _test: { TXT } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigChestTrial;
