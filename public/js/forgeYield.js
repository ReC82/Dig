/**
 * forgeYield.js — Essai gratuit du Rendement de la Forge (#204). Fenêtre plein écran ouverte depuis la Forge, le catalogue Artisanat ou l'achat du terrain.
 * En haut la mini-mine (un bloc à casser), en dessous les deux spécialités du matériau : Puissance (vraie Forge, lecture seule) et Rendement (essai).
 * Les coups se jouent ici, mais seul un bloc DÉTRUIT part au serveur ; quantités, bonus et coûts viennent de lui (GET /api/forge-yield).
 */
const DigYield = (() => {
  'use strict';
  const TXT = {
    fr: { title: 'Rendement de la Forge', close: 'Fermer', loading: 'Chargement…', net: 'Pas de réseau : réessaie.', try: 'Essayer le Rendement', resume: 'Reprendre l\'essai du Rendement', pick: 'Matériau', stock: 'En stock', per: '+{n} par bloc', tap: 'Casser le bloc : {mat}', left: 'Reste {n} sur {m}', ten: 'Casser {n} blocs', auto: 'Finir à l\'Auto-Dig', got: '+{n} {mat}',
      power: 'Puissance', yield: 'Rendement', specs: 'Spécialités', now: 'Maintenant', lv: 'Niveau {n}', unit: 'par bloc', dmg: 'dégâts/coup', real_time: 'Durée', trial: '{t} ici', go: 'Améliorer au niveau {n}', busy: 'Niveau {n} : {mat}, {t}', other: 'La Forge d\'essai travaille déjà.', max: 'Niveau maximum : 1,5 par bloc.', carve: 'Tailler une pierre d\'affinité', carve_of: 'Pierre d\'affinité', done: 'Rendement niveau {n} !', lack: 'Il manque des ressources.', have: '{b} ({a} en stock)',
      power_note: 'Elle vient de ta vraie Forge et s\'améliore là-bas. Elle casse plus vite, sans changer la quantité.', forge: 'Demanderait une Forge niveau {n}.', reset: 'Recommencer l\'essai',
      help: 'Comment ça marche', h1: 'Le gain tombe quand le bloc casse, jamais à chaque coup. Les dixièmes s\'accumulent : 10 blocs à 1,1 donnent 11.', h2: 'Un bloc que tu as touché compte comme cassé à la main, même si l\'Auto-Dig le finit. L\'Auto-Dig seul donne 1.', h3: 'On paie toujours en unités entières : avec 1,3 tu peux dépenser 1 et il reste 0,3 ; avec 0,9 tu ne peux pas.', h4: 'Ici, le temps passe {s} fois plus vite. Ton vrai stock et ta vraie Forge ne changent pas.' },
    en: { title: 'Forge Yield', close: 'Close', loading: 'Loading…', net: 'No connection: try again.', try: 'Try Yield', resume: 'Resume the Yield trial', pick: 'Material', stock: 'In stock', per: '+{n} per block', tap: 'Break the block: {mat}', left: '{n} of {m} left', ten: 'Break {n} blocks', auto: 'Finish with Auto-Dig', got: '+{n} {mat}',
      power: 'Power', yield: 'Yield', specs: 'Specialities', now: 'Now', lv: 'Level {n}', unit: 'per block', dmg: 'damage/hit', real_time: 'Duration', trial: '{t} here', go: 'Upgrade to level {n}', busy: 'Level {n}: {mat}, {t}', other: 'The trial Forge is already working.', max: 'Maximum level: 1.5 per block.', carve: 'Carve an affinity stone', carve_of: 'Affinity stone', done: 'Yield level {n}!', lack: 'Some resources are missing.', have: '{b} ({a} in stock)',
      power_note: 'It comes from your real Forge and is upgraded there. It breaks faster without changing the amount.', forge: 'Would need a level {n} Forge.', reset: 'Restart the trial',
      help: 'How it works', h1: 'You earn when the block breaks, never on each hit. Tenths add up: 10 blocks at 1.1 give 11.', h2: 'A block you touched counts as broken by hand, even if Auto-Dig finishes it. Auto-Dig alone gives 1.', h3: 'You always pay in whole units: with 1.3 you can spend 1 and keep 0.3; with 0.9 you can\'t.', h4: 'Here, time runs {s} times faster. Your real stock and your real Forge don\'t change.' },
    nl: { title: 'Opbrengst van de Smederij', close: 'Sluiten', loading: 'Laden…', net: 'Geen verbinding: probeer opnieuw.', try: 'Opbrengst uitproberen', resume: 'Opbrengst verder uitproberen', pick: 'Materiaal', stock: 'Op voorraad', per: '+{n} per blok', tap: 'Breek het blok: {mat}', left: 'Nog {n} van {m}', ten: 'Breek {n} blokken', auto: 'Afmaken met Auto-Dig', got: '+{n} {mat}',
      power: 'Kracht', yield: 'Opbrengst', specs: 'Specialiteiten', now: 'Nu', lv: 'Niveau {n}', unit: 'per blok', dmg: 'schade/slag', real_time: 'Duur', trial: '{t} hier', go: 'Verbeter naar niveau {n}', busy: 'Niveau {n}: {mat}, {t}', other: 'De proefsmederij is al bezig.', max: 'Hoogste niveau: 1,5 per blok.', carve: 'Affiniteitssteen slijpen', carve_of: 'Affiniteitssteen', done: 'Opbrengst niveau {n}!', lack: 'Er ontbreken grondstoffen.', have: '{b} ({a} op voorraad)',
      power_note: 'Die komt uit je echte Smederij en verbeter je daar. Je breekt sneller, maar krijgt niet meer.', forge: 'Zou een Smederij van niveau {n} vragen.', reset: 'Opnieuw beginnen',
      help: 'Hoe het werkt', h1: 'Je krijgt iets als het blok breekt, nooit per slag. Tienden tellen op: 10 blokken van 1,1 geven 11.', h2: 'Een blok dat je hebt geraakt telt als met de hand gebroken, ook als Auto-Dig het afmaakt. Alleen Auto-Dig geeft 1.', h3: 'Je betaalt altijd in hele eenheden: met 1,3 kun je 1 uitgeven en houd je 0,3 over; met 0,9 kan het niet.', h4: 'Hier gaat de tijd {s} keer sneller. Je echte voorraad en Smederij veranderen niet.' },
    es: { title: 'Rendimiento de la Forja', close: 'Cerrar', loading: 'Cargando…', net: 'Sin conexión: inténtalo de nuevo.', try: 'Probar el Rendimiento', resume: 'Seguir probando el Rendimiento', pick: 'Material', stock: 'En reserva', per: '+{n} por bloque', tap: 'Romper el bloque: {mat}', left: 'Quedan {n} de {m}', ten: 'Romper {n} bloques', auto: 'Acabar con Auto-Dig', got: '+{n} {mat}',
      power: 'Potencia', yield: 'Rendimiento', specs: 'Especialidades', now: 'Ahora', lv: 'Nivel {n}', unit: 'por bloque', dmg: 'daño/golpe', real_time: 'Duración', trial: '{t} aquí', go: 'Mejorar al nivel {n}', busy: 'Nivel {n}: {mat}, {t}', other: 'La Forja de prueba ya está trabajando.', max: 'Nivel máximo: 1,5 por bloque.', carve: 'Tallar una piedra de afinidad', carve_of: 'Piedra de afinidad', done: '¡Rendimiento nivel {n}!', lack: 'Faltan recursos.', have: '{b} ({a} en reserva)',
      power_note: 'Viene de tu Forja real y se mejora allí. Rompe más rápido, sin cambiar la cantidad.', forge: 'Necesitaría una Forja de nivel {n}.', reset: 'Reiniciar la prueba',
      help: 'Cómo funciona', h1: 'Ganas cuando el bloque se rompe, nunca en cada golpe. Las décimas se acumulan: 10 bloques a 1,1 dan 11.', h2: 'Un bloque que has tocado cuenta como roto a mano, aunque lo acabe el Auto-Dig. El Auto-Dig solo da 1.', h3: 'Siempre se paga en unidades enteras: con 1,3 puedes gastar 1 y te queda 0,3; con 0,9 no puedes.', h4: 'Aquí el tiempo pasa {s} veces más rápido. Tu reserva y tu Forja reales no cambian.' },
  };
  const lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const tr = (k, v = {}) => String((TXT[lang()] || TXT.en)[k] ?? TXT.fr[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn, k) => { const b = el('button', cls, text); b.type = 'button'; if (k) b.dataset.k = k; b.addEventListener('click', fn); return b; };
  const reqId = () => { try { return crypto.randomUUID().replace(/-/g, ''); } catch (_) { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; } };
  const dur = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : m ? `${m} min${x ? ` ${x} s` : ''}` : `${x} s`; };
  /** Quantité exacte { qty, rest } : écrite chiffre à chiffre, sans passer par un nombre à virgule. 5 + 50/100 → « 5,5 ». */
  function amount(a, l = lang()) {
    const dec = String(a.rest).padStart(2, '0').replace(/0+$/, '');
    return `${a.qty}${dec ? `${l === 'en' ? '.' : ','}${dec}` : ''}`;
  }
  const cents = (c, l) => amount({ qty: Math.floor(c / 100), rest: c % 100 }, l);
  const coins = n => { try { return n.toLocaleString(lang()); } catch (_) { return String(n); } };

  let root = null, body = null, opener = null, onClose = null, data = null, seenAt = 0, busy = false, msg = null, mat = 'pierre', spec = 'yield', hp = 0, touched = false, key = null, clock = null, fx = null;
  function take(d) {
    const was = data; data = d; seenAt = performance.now();
    if (was && was.job && !d.job) { const m = d.materials.find(x => x.id === was.job.material); if (m && m.level === was.job.level) fx = { level: m.level, id: m.id }; }
    if (!was || was.block !== d.block) { hp = d.blockHp; touched = false; }
  }
  const left = () => (data.job ? Math.max(0, data.job.endsAt - data.now - (performance.now() - seenAt)) : 0);
  const cur = () => data.materials.find(m => m.id === mat) || data.materials[0];

  async function open(done, material) {
    if (root) return;
    opener = document.activeElement; onClose = done || null; data = null; msg = null; fx = null; key = null; spec = 'yield'; if (material) mat = material;
    root = el('div', 'wc-modal fyd-modal'); root.id = 'forge-yield-modal';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'fyd-title');
    root.addEventListener('keydown', _keys);
    body = el('div', 'wc-box fyd-box'); root.appendChild(body); document.body.appendChild(root);
    document.addEventListener('visibilitychange', _wake);
    draw(); await load();
  }
  function _wake() { if (!document.hidden && root && data && !busy) load(); }
  async function load() {
    let r = null;
    try { r = await _apiFetch('GET', '/api/forge-yield'); } catch (_) { r = null; }
    if (!root || busy) return;   // une action est partie entre-temps : sa réponse est plus récente
    if (r && r.ok) { take(r.data); msg = null; } else msg = tr('net');
    draw();
  }
  function _keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll('button:not(:disabled), summary')].filter(x => x.getClientRects().length), a = f[0], z = f[f.length - 1];
    if (!a) return;
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function close() {
    if (!root) return;
    clearInterval(clock); document.removeEventListener('visibilitychange', _wake);
    root.remove(); root = null; body = null;
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
    if (opener && document.contains(opener)) opener.focus();
    if (onClose) onClose();
  }

  /** Une action à la fois ; sans réponse, la même clé est renvoyée : un bloc n'est jamais récolté deux fois. */
  async function act(kind, payload = {}) {
    if (busy || !root) return null;
    const id = `${kind}:${JSON.stringify(payload)}`;
    if (!key || key.id !== id) key = { id, req: reqId() };
    busy = true; msg = null;
    let r = null;
    try { r = await _apiFetch('POST', `/api/forge-yield/${kind}`, { ...payload, requestId: key.req }); } catch (_) { r = null; }
    busy = false;
    if (!root) return null;
    if (r && r.data && r.data.yield) take(r.data.yield);
    if (r && r.data) key = null;
    if (r && r.ok) return r.data;
    msg = !r || !r.data ? tr('net') : r.data.code === 'missing' ? tr('lack') : r.data.error || tr('net');
    draw();
    return null;
  }
  async function harvest(o) {
    const r = await act('mine', { material: mat, block: data.block, count: 1, by: 'hand', touched: false, ...o });
    if (r) { fx = { gain: r.result.gain, ...(fx || {}) }; draw(); }
  }
  /** Un coup : seul le dernier, qui casse le bloc, part au serveur. */
  function hit() {
    if (busy) return;
    if (hp > 0) { hp = Math.max(0, hp - 1 - cur().power.damage); touched = true; }
    const b = body.querySelector('.fyd-block'); if (b) { paint(b); b.classList.remove('is-hit'); void b.offsetWidth; b.classList.add('is-hit'); }
    if (hp <= 0) harvest();
  }
  function paint(b) {
    b.querySelector('.fyd-hp > span').style.width = `${hp / data.blockHp * 100}%`;
    b.setAttribute('aria-label', `${tr('tap', { mat: name(mat) })}. ${tr('left', { n: hp, m: data.blockHp })}`);
  }

  // ── Dessin ──
  /** Noms et images du reste du jeu : catalogue des blocs, pierre d'affinité (#183), lingot (#181). */
  const block = id => { try { return typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; } catch (_) { return null; } };
  const isStone = id => id.startsWith('affinite_');
  const INGOT = { fr: 'Lingot de fer', en: 'Iron ingot', nl: 'IJzerstaaf', es: 'Lingote de hierro' };
  const name = id => { const b = block(id); return isStone(id) ? tr('carve_of') : id === 'lingot_fer' ? INGOT[lang()] || INGOT.en : b ? Blocks.displayName(b) : id; };
  function icon(id) {
    const s = el('span', 'fyd-ico'), src = isStone(id) ? VillageAssets.buildingUrl(`affinity-${id.slice(9)}`, 256) : id === 'lingot_fer' ? VillageAssets.buildingUrl('ingot-iron', 256) : null;
    s.setAttribute('aria-hidden', 'true');
    if (src) { const i = el('img'); i.alt = ''; i.src = src; s.appendChild(i); return s; }
    const b = block(id); try { IconLibrary.render(s, b); } catch (_) { s.textContent = (b && b.icon) || ''; }
    return s;
  }
  const enough = r => (data.stock.coins.qty >= (r.coins || 0)) && Object.entries(r.materials).every(([k, q]) => data.stock[k].qty >= q);

  function draw() {
    if (!root) return;
    const kept = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    const help = !!body.querySelector('.fyd-help[open]'); clearInterval(clock); body.textContent = '';
    const head = el('header', 'wc-head'), h = el('h2', null, tr('title')), x = btn('wc-close', '✕', close, 'close');
    h.id = 'fyd-title'; x.setAttribute('aria-label', tr('close')); head.append(h, x); body.appendChild(head);
    const mode = data && DigModeBadge.node(data.mode, lang()); if (mode) body.appendChild(mode);
    const m = el('p', `wc-msg${msg ? '' : ' is-empty'}`, msg || ''); m.setAttribute('role', 'status'); body.appendChild(m);
    if (!data) body.appendChild(msg ? btn('btn btn-primary wc-go', '↻', () => { msg = null; draw(); load(); }, 'main') : el('p', 'wc-note', tr('loading')));
    else { drawMine(); drawSpecs(); drawHelp(help); }
    fx = null;
    (body.querySelector(`[data-k="${kept || 'block'}"]:not(:disabled)`) || body.querySelector('[data-k="block"]') || x).focus({ preventScroll: true });
    if (typeof DigBack !== 'undefined' && DigBack.sync) DigBack.sync();
  }
  function drawMine() {
    const tiles = el('div', 'fyd-tiles'), c = cur(), gain = fx && fx.gain;
    tiles.setAttribute('role', 'group'); tiles.setAttribute('aria-label', tr('pick'));
    for (const m of data.materials) {
      const t = btn(`fyd-tile${m.id === mat ? ' is-on' : ''}`, null, () => { if (busy) return; if (mat !== m.id) { mat = m.id; hp = data.blockHp; touched = false; } msg = null; draw(); }, `mat-${m.id}`);
      t.setAttribute('aria-pressed', String(m.id === mat)); t.append(icon(m.id), el('span', null, name(m.id)), el('b', null, `${m.level}/${m.maxLevel}`)); tiles.appendChild(t);
    }
    const row = el('div', 'fyd-mine'), b = btn(`fyd-block${gain ? ' is-new' : ''}`, null, hit, 'block'), bar = el('span', 'fyd-hp'), info = el('div', 'fyd-info');
    bar.appendChild(el('span')); b.append(icon(mat), bar); paint(b);
    const st = el('p', 'fyd-stock'); st.append(el('span', null, tr('stock')), el('b', gain ? 'fx-gain' : null, amount(data.stock[mat])));
    info.append(st, el('p', 'fyd-per', tr('per', { n: cents(100 + c.bonus) })));
    const say = el('p', 'fyd-got', gain ? tr('got', { n: amount(gain), mat: name(mat) }) : ''); say.setAttribute('role', 'status'); info.appendChild(say);
    row.append(b, info);
    const more = el('div', 'fyd-row');
    more.append(btn('btn btn-secondary', tr('ten', { n: data.batch }), () => harvest({ count: data.batch }), 'ten'), btn('btn btn-secondary', tr('auto'), () => harvest({ by: 'auto', touched }), 'auto'));
    body.append(tiles, row, more);
  }
  function drawSpecs() {
    const c = cur(), tabs = el('div', 'fyd-specs'), card = el('section', 'fyd-card');
    tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', tr('specs'));
    for (const [k, lv] of [['yield', c.level], ['power', c.power.level]]) {
      const t = btn(`fyd-spec${spec === k ? ' is-on' : ''}`, `${tr(k)} · ${lv}`, () => { spec = k; draw(); }, `spec-${k}`); t.setAttribute('aria-pressed', String(spec === k)); tabs.appendChild(t);
    }
    body.append(tabs, card);
    const stats = el('div', 'fyd-stats'), stat = (label, value, unit) => { const s = el('div'); s.append(el('span', null, label), el('b', null, value), el('small', null, unit)); stats.appendChild(s); };
    card.appendChild(stats);
    if (spec === 'power') { stat(tr('now'), `+${c.power.damage}`, tr('dmg')); card.appendChild(el('p', 'fyd-note', tr('power_note'))); return; }
    if (fx && fx.level && fx.id === mat) { const d = el('p', 'fyd-done', tr('done', { n: fx.level })); d.setAttribute('role', 'status'); card.prepend(d); }
    stat(tr('now'), cents(100 + c.bonus), tr('unit'));
    const nx = c.next, j = data.job;
    if (!nx) { card.appendChild(el('p', 'fyd-note', tr('max'))); return; }
    stat(tr('lv', { n: nx.level }), cents(100 + nx.bonus), tr('unit')); stat(tr('real_time'), dur(nx.durationSec * 1000), tr('trial', { t: dur(nx.trialMs) }));
    if (j) drawJob(card, j);
    if (j && j.material === mat) return;
    const list = el('ul', 'fyd-cost'), line = (ico, label, have, need) => { const li = el('li', have.qty < need ? 'is-lack' : null); li.append(ico, el('span', null, label), el('b', null, tr('have', { a: amount(have), b: need }))); list.appendChild(li); };
    const money = el('li', data.stock.coins.qty < nx.recipe.coins ? 'is-lack' : null), ci = el('span', 'fyd-ico', '🪙'); ci.setAttribute('aria-hidden', 'true'); money.append(ci, el('b', null, coins(nx.recipe.coins))); list.appendChild(money);
    for (const [id, q] of Object.entries(nx.recipe.materials)) line(icon(id), name(id), data.stock[id], q);
    card.appendChild(list);
    const need = nx.recipe.materials[c.stone.id];
    if (need && data.stock[c.stone.id].qty < need) {
      const parts = el('ul', 'fyd-cost is-sub'); for (const [id, q] of Object.entries(c.stone.materials)) { const li = el('li', data.stock[id].qty < q ? 'is-lack' : null); li.append(icon(id), el('span', null, name(id)), el('b', null, tr('have', { a: amount(data.stock[id]), b: q }))); parts.appendChild(li); }
      const cv = btn('btn btn-secondary fyd-wide', tr('carve'), async () => { if (await act('carve', { material: mat })) draw(); }, 'carve'); cv.disabled = !enough({ materials: c.stone.materials });
      card.append(parts, cv);
    }
    const go = btn('btn btn-primary wc-go', tr('go', { n: nx.level }), async () => { if (await act('upgrade', { material: mat, level: nx.level, version: data.version })) draw(); }, 'main');
    go.disabled = !!j || !enough(nx.recipe); card.appendChild(go);
    if (c.forgeLevel > 1) card.appendChild(el('p', 'fyd-note', tr('forge', { n: c.forgeLevel })));
  }
  function drawJob(card, j) {
    const p = el('p', 'fyd-busy'), txt = el('span'), bar = el('span', 'fyd-bar'), fill = el('span'), total = Math.max(1, j.endsAt - j.startedAt); let ended = false;
    bar.appendChild(fill); p.append(txt, bar); card.appendChild(p);
    const upd = () => { const l = left(); txt.textContent = tr('busy', { n: j.level, mat: name(j.material), t: dur(l) }); fill.style.width = `${Math.min(100, 100 - l / total * 100)}%`; if (l <= 0 && !ended && !busy) { ended = true; clearInterval(clock); load(); } };
    clock = setInterval(upd, 500); txt.textContent = tr('busy', { n: j.level, mat: name(j.material), t: dur(left()) }); fill.style.width = `${Math.min(100, 100 - left() / total * 100)}%`;
  }
  async function restart() { if (await act('reset')) { mat = data.materials[0].id; hp = data.blockHp; touched = false; draw(); root.scrollTop = 0; } }
  function drawHelp(open) {
    const d = el('details', 'fyd-help'); d.open = open; d.append(el('summary', null, `ⓘ ${tr('help')}`), el('p', null, tr('h1')), el('p', null, tr('h2')), el('p', null, tr('h3')), el('p', null, tr('h4', { s: data.speed })), btn('btn btn-secondary fyd-wide', tr('reset'), restart, 'reset'));
    body.appendChild(d);
  }
  return { open, close, tr, isOpen: () => !!root, amount, cents, _test: { TXT } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigYield;
