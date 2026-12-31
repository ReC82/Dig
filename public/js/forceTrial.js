/**
 * forceTrial.js — essai rapide de la Potion de Force (#242) : préparer, boire, casser le même bloc avant, pendant et après les 30 s.
 * Dégâts et échéance donnés par le serveur ; le bloc prêté ne donne rien. Fenêtre, réseau et compte à rebours : quickTrial.js.
 */
const DigForceTrial = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { title: 'Potion de Force : essai rapide', dmg: 'Dégâts par coup', tap: 'Frapper le bloc : {mat}', left: 'Reste {n} sur {m}', cmp: 'Coups pour casser ce bloc', before: 'Avant', during: 'Pendant', after: 'Après',
      s1: '1. Préparer la potion', s2: '2. Boire la potion', brew: 'Préparer', brewing: 'En préparation : {t}', take: 'Récupérer la potion', drink: 'Boire (+{x}, {s} s)', stock: 'En stock : {n}', first: 'Casse d\'abord le bloc une fois, pour comparer.',
      active: '+{x} dégâts par coup · {t}', again: 'En boire une autre', rage: 'Lancer une Rage', kept: 'Refusé : la Force agit encore. Rien n\'a été consommé.', over: 'Effet terminé : tes coups refont {d} dégâts. Casse encore le bloc.' },
    en: { title: 'Strength Potion: quick trial', dmg: 'Damage per hit', tap: 'Hit the block: {mat}', left: '{n} of {m} left', cmp: 'Hits to break this block', before: 'Before', during: 'During', after: 'After',
      s1: '1. Brew the potion', s2: '2. Drink the potion', brew: 'Brew', brewing: 'Brewing: {t}', take: 'Collect the potion', drink: 'Drink (+{x}, {s} s)', stock: 'In stock: {n}', first: 'Break the block once first, to compare.',
      active: '+{x} damage per hit · {t}', again: 'Drink another one', rage: 'Start a Rage', kept: 'Refused: Strength is still working. Nothing was used.', over: 'Effect over: your hits deal {d} damage again. Break the block once more.' },
    nl: { title: 'Krachtdrank: snelle proef', dmg: 'Schade per slag', tap: 'Sla op het blok: {mat}', left: 'Nog {n} van {m}', cmp: 'Slagen om dit blok te breken', before: 'Voor', during: 'Tijdens', after: 'Na',
      s1: '1. De drank brouwen', s2: '2. De drank drinken', brew: 'Brouwen', brewing: 'Wordt gebrouwen: {t}', take: 'De drank ophalen', drink: 'Drinken (+{x}, {s} s)', stock: 'In voorraad: {n}', first: 'Breek het blok eerst één keer, om te vergelijken.',
      active: '+{x} schade per slag · {t}', again: 'Er nog een drinken', rage: 'Een Woede starten', kept: 'Geweigerd: de Kracht werkt nog. Er is niets verbruikt.', over: 'Uitgewerkt: je slagen doen weer {d} schade. Breek het blok nog eens.' },
    es: { title: 'Poción de Fuerza: prueba rápida', dmg: 'Daño por golpe', tap: 'Golpear el bloque: {mat}', left: 'Quedan {n} de {m}', cmp: 'Golpes para romper este bloque', before: 'Antes', during: 'Durante', after: 'Después',
      s1: '1. Preparar la poción', s2: '2. Beber la poción', brew: 'Preparar', brewing: 'En preparación: {t}', take: 'Recoger la poción', drink: 'Beber (+{x}, {s} s)', stock: 'En reserva: {n}', first: 'Rompe primero el bloque una vez, para comparar.',
      active: '+{x} de daño por golpe · {t}', again: 'Beber otra', rage: 'Lanzar una Furia', kept: 'Rechazado: la Fuerza sigue activa. No se ha gastado nada.', over: 'Efecto terminado: tus golpes vuelven a hacer {d} de daño. Rompe el bloque otra vez.' },
  };
  const tr = Q.translator(TXT), PHASES = ['before', 'during', 'after'];
  let hp = 0, hits = 0, phase = 'before', counts = {};
  const phaseOf = (d, left) => (!d.effect ? 'before' : left > 0 ? 'during' : 'after');
  /** Bonus fixe ajouté au total, jusqu'à l'échéance exacte. */
  const damage = (d, left) => d.pickaxe + (phaseOf(d, left) === 'during' ? d.effect.damage : 0);

  /** Le bloc repart entier à chaque changement de phase : jamais un bloc cassé à moitié avec la potion. */
  function sync(ui) { const p = phaseOf(ui.data, ui.left(ui.data.effect)); if (p !== phase || hp <= 0) { phase = p; hp = ui.data.blockHp; hits = 0; } }
  function hit(ui) {
    sync(ui);
    hp = Math.max(0, hp - damage(ui.data, ui.left(ui.data.effect))); hits += 1;
    const broke = hp <= 0;
    if (broke) { counts[phase] = hits; ui.redraw(); }
    const b = ui.body.querySelector('.fyd-block'); if (!broke) paint(ui, b);
    b.classList.remove('is-hit'); void b.offsetWidth; b.classList.add('is-hit');
  }
  function paint(ui, b) {
    b.querySelector('.fyd-hp > span').style.width = `${hp / ui.data.blockHp * 100}%`;
    b.setAttribute('aria-label', `${tr('tap', { mat: ui.name(ui.data.block) })}. ${tr('left', { n: hp, m: ui.data.blockHp })}`);
  }
  function drawBlock(ui) {
    const { el, btn } = ui, d = ui.data, row = el('div', 'fyd-mine'), b = btn('fyd-block', null, () => hit(ui), 'block'), bar = el('span', 'fyd-hp'), info = el('div', 'fyd-info'), st = el('p', 'fyd-stock');
    sync(ui); bar.appendChild(el('span')); b.append(ui.icon(d.block), bar); paint(ui, b);
    st.append(el('span', null, tr('dmg')), el('b', phase === 'during' ? 'fx-gain' : null, ui.num(damage(d, ui.left(d.effect))))); info.append(st); row.append(b, info);
    const cmp = el('div', 'fyd-stats'); cmp.setAttribute('role', 'group'); cmp.setAttribute('aria-label', tr('cmp'));
    for (const p of PHASES) { const c = el('div'); c.append(el('span', null, tr(p)), el('b', null, counts[p] ? ui.num(counts[p]) : '–')); cmp.appendChild(c); }
    ui.body.append(row, el('p', 'fyd-note', tr('cmp')), cmp);
  }
  function drawStep(ui) {
    const { el, btn } = ui, d = ui.data, card = el('section', 'fyd-card'), main = (label, act) => btn('btn btn-primary wc-go', label, () => ui.act(act), 'main'); ui.body.appendChild(card);
    const stock = () => { const p = el('p', 'fyd-busy'), r = el('span', 'fyd-row-ico'); r.append(ui.icon(d.potion), el('span', null, `${ui.name(d.potion)} · ${tr('stock', { n: ui.num(d.potions) })}`)); p.appendChild(r); return p; };
    if (d.step === 'done') { const p = el('p', 'fyd-done', tr('over', { d: ui.num(d.pickaxe) })); p.setAttribute('role', 'status'); card.append(p, btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'main')); return; }
    if (d.step === 'active') {
      const row = el('div', 'fyd-row'); row.append(btn('btn btn-secondary', tr('again'), () => ui.act('drink'), 'again'), btn('btn btn-secondary', tr('rage'), () => ui.act('rage'), 'rage'));
      card.append(ui.progress(t => tr('active', { x: ui.num(d.effect.damage), t }), d.effect), stock(), row); return;
    }
    card.appendChild(el('b', null, tr(d.step === 'ready' ? 's2' : 's1')));
    if (d.step === 'ready') { card.append(stock(), ...(counts.before ? [] : [el('p', 'fyd-note', tr('first'))]), main(tr('drink', { x: ui.num(d.damage), s: ui.num(d.secs) }), 'drink')); return; }
    if (d.job && ui.left() > 0) { card.appendChild(ui.progress(t => tr('brewing', { t }))); return; }
    if (d.job) { card.appendChild(main(tr('take'), 'collect')); return; }
    card.append(ui.cost(d.brew.recipe), el('p', 'fyd-note', `⏱ ${ui.tr('times', { real: ui.dur(d.brew.durationSec * 1000), here: ui.dur(d.brew.trialMs) })}`), main(tr('brew'), 'brew'));
  }
  const win = Q.create({ id: 'force-trial-modal', api: '/api/quick-trial/force', title: () => tr('title'), errorText: code => (code === 'force_active' ? tr('kept') : null),
    taken: (d, was) => { if (!was || (was.effect && !d.effect) || (was.step !== 'start' && d.step === 'start')) { counts = {}; hp = 0; } },
    draw: ui => { drawBlock(ui); drawStep(ui); } });
  return { ...win, tr, damage, phaseOf, _test: { TXT } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigForceTrial;
