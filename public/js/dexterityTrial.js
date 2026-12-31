/**
 * dexterityTrial.js — essai rapide de la Potion de Dextérité (#275) : frapper avant, pendant et après les 30 s, et voir la réserve de pioche.
 * Échéance donnée par le serveur ; la pioche et le bloc prêtés ne donnent rien. Fenêtre, réseau et compte à rebours : quickTrial.js.
 */
const DigDexterityTrial = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { title: 'Potion de Dextérité : essai rapide', res: 'Réserve de pioche', dmg: '{d} dégâts par coup', blunt: 'Réserve vide : 1 dégât par coup', tap: 'Frapper le bloc : {mat}', left: 'Réserve : {n} sur {m}', cmp: 'Réserve utilisée', hits: '{n} coups', before: 'Avant', during: 'Pendant', after: 'Après',
      s1: '1. Préparer la potion', s2: '2. Boire la potion', brew: 'Préparer', brewing: 'En préparation : {t}', take: 'Récupérer la potion', drink: 'Boire ({s} s)', stock: 'En stock : {n}', first: 'Frappe d\'abord quelques coups, pour comparer.',
      active: 'Réserve protégée · {t}', again: 'En boire une autre', rage: 'Lancer une Rage', kept: 'Refusé : la Dextérité agit encore. Rien n\'a été consommé.', empty: 'Refusé : ta réserve est vide. Attends une frappe, rien n\'a été consommé.', over: 'Effet terminé : tes coups usent à nouveau la réserve. Frappe encore.' },
    en: { title: 'Dexterity Potion: quick trial', res: 'Pickaxe reserve', dmg: '{d} damage per hit', blunt: 'Empty reserve: 1 damage per hit', tap: 'Hit the block: {mat}', left: 'Reserve: {n} of {m}', cmp: 'Reserve used', hits: '{n} hits', before: 'Before', during: 'During', after: 'After',
      s1: '1. Brew the potion', s2: '2. Drink the potion', brew: 'Brew', brewing: 'Brewing: {t}', take: 'Collect the potion', drink: 'Drink ({s} s)', stock: 'In stock: {n}', first: 'Hit the block a few times first, to compare.',
      active: 'Reserve protected · {t}', again: 'Drink another one', rage: 'Start a Rage', kept: 'Refused: Dexterity is still working. Nothing was used.', empty: 'Refused: your reserve is empty. Wait for one hit, nothing was used.', over: 'Effect over: your hits use the reserve again. Hit once more.' },
    nl: { title: 'Behendigheidsdrank: snelle proef', res: 'Houweelreserve', dmg: '{d} schade per slag', blunt: 'Reserve leeg: 1 schade per slag', tap: 'Sla op het blok: {mat}', left: 'Reserve: {n} van {m}', cmp: 'Gebruikte reserve', hits: '{n} slagen', before: 'Voor', during: 'Tijdens', after: 'Na',
      s1: '1. De drank brouwen', s2: '2. De drank drinken', brew: 'Brouwen', brewing: 'Wordt gebrouwen: {t}', take: 'De drank ophalen', drink: 'Drinken ({s} s)', stock: 'In voorraad: {n}', first: 'Sla eerst een paar keer, om te vergelijken.',
      active: 'Reserve beschermd · {t}', again: 'Er nog een drinken', rage: 'Een Woede starten', kept: 'Geweigerd: de Behendigheid werkt nog. Er is niets verbruikt.', empty: 'Geweigerd: je reserve is leeg. Wacht op één slag, er is niets verbruikt.', over: 'Uitgewerkt: je slagen kosten weer reserve. Sla nog eens.' },
    es: { title: 'Poción de Destreza: prueba rápida', res: 'Reserva del pico', dmg: '{d} de daño por golpe', blunt: 'Reserva vacía: 1 de daño por golpe', tap: 'Golpear el bloque: {mat}', left: 'Reserva: {n} de {m}', cmp: 'Reserva usada', hits: '{n} golpes', before: 'Antes', during: 'Durante', after: 'Después',
      s1: '1. Preparar la poción', s2: '2. Beber la poción', brew: 'Preparar', brewing: 'En preparación: {t}', take: 'Recoger la poción', drink: 'Beber ({s} s)', stock: 'En reserva: {n}', first: 'Da primero unos golpes, para comparar.',
      active: 'Reserva protegida · {t}', again: 'Beber otra', rage: 'Lanzar una Furia', kept: 'Rechazado: la Destreza sigue activa. No se ha gastado nada.', empty: 'Rechazado: tu reserva está vacía. Espera un golpe, no se ha gastado nada.', over: 'Efecto terminado: tus golpes vuelven a gastar reserva. Golpea otra vez.' },
  };
  const tr = Q.translator(TXT), PHASES = ['before', 'during', 'after'];
  const fresh = d => ({ res: d.reserve, at: Date.now(), hp: d.blockHp, hits: { before: 0, during: 0, after: 0 }, used: { before: 0, during: 0, after: 0 } });
  let st = null;
  const phaseOf = (d, left) => (!d.effect ? 'before' : left > 0 ? 'during' : 'after');
  /** Recharge naturelle au rythme du jeu, y compris pendant l'effet. */
  function regen(s, d, now = Date.now()) { s.res = Math.min(d.reserve, s.res + Math.max(0, now - s.at) / 1000 / d.regenSec); s.at = now; }
  /** Un coup, mêmes règles que PickaxeCharges.hit : réserve vide = 1 dégât ; pendant l'effet, rien n'est consommé. */
  function strike(s, d, phase, now = Date.now()) {
    regen(s, d, now);
    const full = s.res >= 1;
    if (full && phase !== 'during') { s.res -= 1; s.used[phase] += 1; }
    s.hits[phase] += 1; s.hp -= full ? d.pickaxe : 1; if (s.hp <= 0) s.hp = d.blockHp;
    return full;
  }
  const _phase = ui => phaseOf(ui.data, ui.left(ui.data.effect));
  function paint(ui) {
    const b = ui.body && ui.body.querySelector('.fyd-block'), d = ui.data; if (!b || !st) return;
    const q = s => ui.body.querySelector(s), n = Math.floor(st.res), set = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };
    q('.fyd-hp > span').style.width = `${st.hp / d.blockHp * 100}%`;
    b.setAttribute('aria-label', `${tr('tap', { mat: ui.name(d.block) })}. ${tr('left', { n, m: d.reserve })}`);
    set(q('[data-dx="res"]'), `${ui.num(n)} / ${ui.num(d.reserve)}`); set(q('[data-dx="dmg"]'), n < 1 ? tr('blunt') : tr('dmg', { d: ui.num(d.pickaxe) }));
    for (const p of PHASES) { set(q(`[data-dx="u-${p}"]`), st.hits[p] ? ui.num(st.used[p]) : '–'); set(q(`[data-dx="h-${p}"]`), tr('hits', { n: ui.num(st.hits[p]) })); }
    const note = q('[data-dx="first"]'); if (note) note.hidden = st.hits.before > 0;
  }
  function hit(ui) {
    const b = ui.body.querySelector('.fyd-block');
    strike(st, ui.data, _phase(ui)); paint(ui);
    b.classList.remove('is-hit'); void b.offsetWidth; b.classList.add('is-hit');
  }
  function drawBlock(ui) {
    const { el, btn } = ui, d = ui.data, row = el('div', 'fyd-mine'), b = btn('fyd-block', null, () => hit(ui), 'block'), bar = el('span', 'fyd-hp'), info = el('div', 'fyd-info'), p = el('p', 'fyd-stock');
    const tag = (n, k, cls) => { const e = el(n, cls || null); e.dataset.dx = k; return e; };
    if (!st) st = fresh(d); regen(st, d);
    bar.appendChild(el('span')); b.append(ui.icon(d.block), bar);
    p.append(el('span', null, tr('res')), tag('b', 'res'), tag('span', 'dmg')); info.append(p); row.append(b, info);
    const cmp = el('div', 'fyd-stats'); cmp.setAttribute('role', 'group'); cmp.setAttribute('aria-label', tr('cmp'));
    for (const k of PHASES) { const c = el('div'); c.append(el('span', null, tr(k)), tag('b', `u-${k}`), tag('small', `h-${k}`)); cmp.appendChild(c); }
    ui.body.append(row, el('p', 'fyd-note', tr('cmp')), cmp); paint(ui);
    const clock = setInterval(() => { if (!document.contains(b)) { clearInterval(clock); return; } regen(st, ui.data); paint(ui); }, 500);   // recharge visible
  }
  function drawStep(ui) {
    const { el, btn } = ui, d = ui.data, card = el('section', 'fyd-card'), main = (label, act) => btn('btn btn-primary wc-go', label, act, 'main'); ui.body.appendChild(card);
    const drink = () => { regen(st, d); ui.act('drink', { reserve: Math.floor(st.res) }); };
    const stock = () => { const p = el('p', 'fyd-busy'), r = el('span', 'fyd-row-ico'); r.append(ui.icon(d.potion), el('span', null, `${ui.name(d.potion)} · ${tr('stock', { n: ui.num(d.potions) })}`)); p.appendChild(r); return p; };
    if (d.step === 'done') { const p = el('p', 'fyd-done', tr('over')); p.setAttribute('role', 'status'); card.append(p, btn('btn btn-secondary fyd-wide', ui.tr('reset'), () => ui.act('reset'), 'main')); return; }
    if (d.step === 'active') {
      const row = el('div', 'fyd-row'); row.append(btn('btn btn-secondary', tr('again'), drink, 'again'), btn('btn btn-secondary', tr('rage'), () => ui.act('rage'), 'rage'));
      card.append(ui.progress(t => tr('active', { t }), d.effect), stock(), row); return;
    }
    card.appendChild(el('b', null, tr(d.step === 'ready' ? 's2' : 's1')));
    if (d.step === 'ready') { const n = el('p', 'fyd-note', tr('first')); n.dataset.dx = 'first'; n.hidden = st.hits.before > 0; card.append(stock(), n, main(tr('drink', { s: ui.num(d.secs) }), drink)); return; }
    if (d.job && ui.left() > 0) { card.appendChild(ui.progress(t => tr('brewing', { t }))); return; }
    if (d.job) { card.appendChild(main(tr('take'), () => ui.act('collect'))); return; }
    card.append(ui.cost(d.brew.recipe), el('p', 'fyd-note', `⏱ ${ui.tr('times', { real: ui.dur(d.brew.durationSec * 1000), here: ui.dur(d.brew.trialMs) })}`), main(tr('brew'), () => ui.act('brew')));
  }
  const win = Q.create({ id: 'dexterity-trial-modal', api: '/api/quick-trial/dexterity', title: () => tr('title'), errorText: code => (code === 'dex_active' ? tr('kept') : code === 'blunt' ? tr('empty') : null),
    taken: (d, was) => { if (!was || (was.effect && !d.effect) || (was.step !== 'start' && d.step === 'start')) st = null; },
    draw: ui => { drawBlock(ui); drawStep(ui); } });
  return { ...win, tr, phaseOf, _test: { TXT, fresh, regen, strike } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigDexterityTrial;
