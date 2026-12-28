/**
 * forgePower.js — essai rapide de la Forge (#180) : pierre d'affinité → chantier du niveau 1 → +1 dégât sur la Pierre, en moins d'une minute.
 * Un bloc de Pierre reste à casser en haut : on compare avant / après. Coups calculés par MicroBonus.clickDamage, comme dans la mine, avec le
 * bonus renvoyé par le serveur ; le bloc ne donne rien. Fenêtre, réseau et compte à rebours : quickTrial.js.
 */
const DigForgePower = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { title: 'Forge : essai rapide', try: 'Essayer le +{n} dégât (1 min)', try_out: 'Forge : essayer le +{n} dégât (1 min)', dmg: 'Dégâts par coup', tap: 'Frapper le bloc : {mat}', left: 'Reste {n} sur {m}', hits: 'Cassé en {n} coups', s1: '1. Pierre d\'affinité', s2: '2. Forger le niveau 1', incant: 'Lancer l\'incantation', casting: 'Incantation : {t}', collect: 'Récupérer la pierre', forge: 'Forger le niveau 1', forging: 'Forge au travail : {t}', done: '+{n} dégât sur la {mat} !', again: 'Frappe encore : le bloc casse plus vite.' },
    en: { title: 'Forge: quick trial', try: 'Try the +{n} damage (1 min)', try_out: 'Forge: try the +{n} damage (1 min)', dmg: 'Damage per hit', tap: 'Hit the block: {mat}', left: '{n} of {m} left', hits: 'Broken in {n} hits', s1: '1. Affinity stone', s2: '2. Forge level 1', incant: 'Start the incantation', casting: 'Incantation: {t}', collect: 'Collect the stone', forge: 'Forge level 1', forging: 'Forge at work: {t}', done: '+{n} damage on {mat}!', again: 'Hit again: the block breaks faster.' },
    nl: { title: 'Smederij: snel uitproberen', try: 'Probeer +{n} schade (1 min)', try_out: 'Smederij: probeer +{n} schade (1 min)', dmg: 'Schade per slag', tap: 'Sla op het blok: {mat}', left: 'Nog {n} van {m}', hits: 'Gebroken in {n} slagen', s1: '1. Affiniteitssteen', s2: '2. Niveau 1 smeden', incant: 'Bezwering starten', casting: 'Bezwering: {t}', collect: 'Steen ophalen', forge: 'Niveau 1 smeden', forging: 'Smederij aan het werk: {t}', done: '+{n} schade op {mat}!', again: 'Sla opnieuw: het blok breekt sneller.' },
    es: { title: 'Forja: prueba rápida', try: 'Probar el +{n} de daño (1 min)', try_out: 'Forja: probar el +{n} de daño (1 min)', dmg: 'Daño por golpe', tap: 'Golpear el bloque: {mat}', left: 'Quedan {n} de {m}', hits: 'Roto en {n} golpes', s1: '1. Piedra de afinidad', s2: '2. Forjar el nivel 1', incant: 'Iniciar el conjuro', casting: 'Conjuro: {t}', collect: 'Recoger la piedra', forge: 'Forjar el nivel 1', forging: 'Forja trabajando: {t}', done: '¡+{n} de daño en {mat}!', again: 'Golpea otra vez: el bloque se rompe antes.' },
  };
  const tr = Q.translator(TXT);
  let hp = null, hits = 0, said = '', fresh = false;
  /** Dégâts d'un coup à la main sur ce bloc : même fonction et mêmes bornes que la mine (main.js). */
  const damage = (d, micro = MicroBonus) => micro.clickDamage(d.pickaxe, d.bonuses, { block: { id: d.material }, cap: micro.SAFETY_BOUNDS.damage });

  function hit(ui, b) {
    if (hp <= 0) { hp = ui.data.blockHp; hits = 0; }
    hp = Math.max(0, hp - damage(ui.data)); hits += 1;
    said = hp <= 0 ? tr('hits', { n: hits }) : '';
    paint(ui, b);
    b.classList.remove('is-hit'); void b.offsetWidth; b.classList.add('is-hit');
    ui.body.querySelector('.fyd-got').textContent = said;
  }
  function paint(ui, b) {
    b.querySelector('.fyd-hp > span').style.width = `${hp / ui.data.blockHp * 100}%`;
    b.setAttribute('aria-label', `${tr('tap', { mat: ui.name(ui.data.material) })}. ${tr('left', { n: hp, m: ui.data.blockHp })}`);
  }
  function drawBlock(ui) {
    const { el, btn } = ui, d = ui.data, row = el('div', 'fyd-mine'), b = btn('fyd-block', null, () => hit(ui, b), 'block'), bar = el('span', 'fyd-hp'), info = el('div', 'fyd-info'), st = el('p', 'fyd-stock');
    bar.appendChild(el('span')); b.append(ui.icon(d.material), bar); paint(ui, b);
    st.append(el('span', null, tr('dmg')), el('b', fresh ? 'fx-gain' : null, ui.num(damage(d))));
    const say = el('p', 'fyd-got', said); say.setAttribute('role', 'status');
    info.append(st, say); row.append(b, info); ui.body.appendChild(row);
  }
  function drawStep(ui) {
    const { el, btn } = ui, d = ui.data, card = el('section', 'fyd-card'); ui.body.appendChild(card);
    if (d.step === 'done') {
      const p = el('p', 'fyd-done', tr('done', { n: ui.num(d.gain), mat: ui.name(d.material) })); p.setAttribute('role', 'status');
      card.append(p, el('p', 'wc-note', tr('again')), btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'main'));
      return;
    }
    const first = d.step === 'start' || d.step === 'incant', x = first ? d.carve : d.forge;
    card.appendChild(el('b', null, tr(first ? 's1' : 's2')));
    if (d.job && ui.left() > 0) { card.appendChild(ui.progress(t => tr(first ? 'casting' : 'forging', { t }))); return; }
    if (d.step === 'incant') { const got = el('p', 'fyd-busy'), row = el('span', 'fyd-row-ico'); row.append(ui.icon(d.stone), el('span', null, ui.name(d.stone))); got.appendChild(row); card.append(got, btn('btn btn-primary wc-go', tr('collect'), () => ui.act('collect'), 'main')); return; }
    const times = el('p', 'fyd-note', `⏱ ${ui.tr('times', { real: ui.dur(x.durationSec * 1000), here: ui.dur(x.trialMs) })}`);
    card.append(ui.cost(x.recipe), times, btn('btn btn-primary wc-go', tr(first ? 'incant' : 'forge'), () => ui.act(first ? 'incant' : 'forge'), 'main'));
  }
  const win = Q.create({ id: 'forge-power-modal', api: '/api/forge-power', title: () => tr('title'),
    taken: (d, was) => { fresh = !!was && was.level < d.level; if (!was || was.level !== d.level) { hp = d.blockHp; hits = 0; said = ''; } },
    draw: ui => { drawBlock(ui); drawStep(ui); fresh = false; } });
  return { ...win, tr, damage, _test: { TXT } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigForgePower;
