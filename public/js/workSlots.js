/**
 * workSlots.js — emplacements d'un bâtiment du village (#297) : lignes de la Fonderie, postes de la Scierie, places du Camp. Une case par emplacement (libre, en cours,
 * prêt) ; la case choisie montre le lot juste dessous, avec les mêmes commandes qu'à un seul emplacement. Nombre et lots viennent du serveur (`slots`, `jobs`).
 */
const DigSlots = (() => {
  'use strict';
  const Q = typeof DigQuickTrial !== 'undefined' ? DigQuickTrial : require('./quickTrial');
  const TXT = {
    fr: { t_sawmill: 'Poste', t_foundry: 'Ligne', t_training: 'Place', used: '{n} / {m} occupés', free: 'Libre', ready: 'Prêt', wait: 'En attente', take_all: 'Tout récupérer ({n})',
      e_training: '{n} Diglings en même temps', e_sawmill: '{n} fabrications en même temps', e_foundry: '{n} fontes en même temps', e_one: 'Une seule à la fois',
      u_training: 'Places d\'entraînement', u_sawmill: 'Postes de fabrication', u_foundry: 'Lignes de fonte', u_stock: 'Stock de lingots', u_unit: 'Par lingot', same: 'Mêmes coûts et mêmes durées pour chaque emplacement.',
      need: '🏠 Maison niveau {n} requise', need_s: '🏠 Maison niv. {n}', go_house: '🏠 Améliorer la Maison', many: '➕ Choisir plusieurs Diglings (max {n})', many_on: '✓ {n} choisis sur {m}', many_go: 'Entraîner {n} Diglings', many_ask: '{n} Diglings s\'entraînent {t} chacun : {cost}. XP au total : +{x}.', many_got: '{n} Diglings : +{x} XP',
      e_house_first: 'Améliore d\'abord ta Maison. Rien n\'a été débité.', e_slot_locked: 'Cet emplacement n\'est pas encore ouvert. Rien n\'a été débité.', e_bad_slot: 'Choisis une place libre. Rien n\'a été débité.' },
    en: { t_sawmill: 'Station', t_foundry: 'Line', t_training: 'Spot', used: '{n} / {m} in use', free: 'Free', ready: 'Ready', wait: 'Waiting', take_all: 'Collect all ({n})',
      e_training: '{n} Diglings at the same time', e_sawmill: '{n} crafts at the same time', e_foundry: '{n} batches at the same time', e_one: 'One at a time',
      u_training: 'Training spots', u_sawmill: 'Crafting stations', u_foundry: 'Smelting lines', u_stock: 'Ingot stock', u_unit: 'Per ingot', same: 'Same costs and same times for each one.',
      need: '🏠 House level {n} required', need_s: '🏠 House lv. {n}', go_house: '🏠 Upgrade the House', many: '➕ Pick several Diglings (max {n})', many_on: '✓ {n} of {m} picked', many_go: 'Train {n} Diglings', many_ask: '{n} Diglings train for {t} each: {cost}. Total XP: +{x}.', many_got: '{n} Diglings: +{x} XP',
      e_house_first: 'Upgrade your House first. Nothing was charged.', e_slot_locked: 'This spot is not open yet. Nothing was charged.', e_bad_slot: 'Choose a free spot. Nothing was charged.' },
    nl: { t_sawmill: 'Werkplek', t_foundry: 'Lijn', t_training: 'Plek', used: '{n} / {m} bezet', free: 'Vrij', ready: 'Klaar', wait: 'Wacht', take_all: 'Alles ophalen ({n})',
      e_training: '{n} Diglings tegelijk', e_sawmill: '{n} dingen tegelijk maken', e_foundry: '{n} ladingen tegelijk', e_one: 'Eén tegelijk',
      u_training: 'Trainingsplekken', u_sawmill: 'Werkplekken', u_foundry: 'Smeltlijnen', u_stock: 'Voorraad staven', u_unit: 'Per staaf', same: 'Overal dezelfde kosten en dezelfde tijden.',
      need: '🏠 Huis niveau {n} nodig', need_s: '🏠 Huis niv. {n}', go_house: '🏠 Huis verbeteren', many: '➕ Meerdere Diglings kiezen (max. {n})', many_on: '✓ {n} van {m} gekozen', many_go: '{n} Diglings trainen', many_ask: '{n} Diglings trainen elk {t}: {cost}. XP in totaal: +{x}.', many_got: '{n} Diglings: +{x} XP',
      e_house_first: 'Verbeter eerst je Huis. Er is niets aangerekend.', e_slot_locked: 'Deze plek is nog niet open. Er is niets aangerekend.', e_bad_slot: 'Kies een vrije plek. Er is niets aangerekend.' },
    es: { t_sawmill: 'Puesto', t_foundry: 'Línea', t_training: 'Plaza', used: '{n} / {m} en uso', free: 'Libre', ready: 'Listo', wait: 'En espera', take_all: 'Recoger todo ({n})',
      e_training: '{n} Diglings a la vez', e_sawmill: '{n} fabricaciones a la vez', e_foundry: '{n} lotes a la vez', e_one: 'De uno en uno',
      u_training: 'Plazas de entrenamiento', u_sawmill: 'Puestos de fabricación', u_foundry: 'Líneas de fundición', u_stock: 'Reserva de lingotes', u_unit: 'Por lingote', same: 'Mismos costes y mismas duraciones en cada uno.',
      need: '🏠 Casa de nivel {n} necesaria', need_s: '🏠 Casa niv. {n}', go_house: '🏠 Mejorar la Casa', many: '➕ Elegir varios Diglings (máx. {n})', many_on: '✓ {n} de {m} elegidos', many_go: 'Entrenar {n} Diglings', many_ask: '{n} Diglings entrenan {t} cada uno: {cost}. XP en total: +{x}.', many_got: '{n} Diglings: +{x} XP',
      e_house_first: 'Mejora primero tu Casa. No se ha cobrado nada.', e_slot_locked: 'Este puesto aún no está abierto. No se ha cobrado nada.', e_bad_slot: 'Elige un puesto libre. No se ha cobrado nada.' },
    it: { t_sawmill: 'Postazione', t_foundry: 'Linea', t_training: 'Posto', used: '{n} / {m} in uso', free: 'Libero', ready: 'Pronto', wait: 'In attesa', take_all: 'Ritira tutto ({n})',
      e_training: '{n} Digling insieme', e_sawmill: '{n} creazioni insieme', e_foundry: '{n} lotti insieme', e_one: 'Uno alla volta',
      u_training: 'Posti di allenamento', u_sawmill: 'Postazioni', u_foundry: 'Linee di fusione', u_stock: 'Scorta di lingotti', u_unit: 'Per lingotto', same: 'Stessi costi e stesse durate per ciascuno.',
      need: '🏠 Serve la Casa al livello {n}', need_s: '🏠 Casa liv. {n}', go_house: '🏠 Migliora la Casa', many: '➕ Scegli più Digling (max {n})', many_on: '✓ {n} su {m} scelti', many_go: 'Allena {n} Digling', many_ask: '{n} Digling si allenano {t} ciascuno: {cost}. XP in totale: +{x}.', many_got: '{n} Digling: +{x} XP',
      e_house_first: 'Migliora prima la Casa. Nulla è stato addebitato.', e_slot_locked: 'Questo posto non è ancora aperto. Nulla è stato addebitato.', e_bad_slot: 'Scegli un posto libero. Nulla è stato addebitato.' },
  };
  const tr = Q.translator(TXT);
  /** Texte d'un refus ; '' = pas le nôtre. */
  const err = code => (TXT.fr[`e_${code}`] && /^(house_first|slot_locked|bad_slot)$/.test(code) ? tr(`e_${code}`) : '');

  const jobs = v => (!v ? [] : v.jobs || (v.job ? [v.job] : []));
  /** Emplacements affichés : ceux du niveau, et tout lot déjà lancé au-delà (niveau réglé à la baisse au panel). */
  const total = v => Math.max(1, (v && v.slots) || 1, ...jobs(v).map(j => j.slot || 1));
  const isReady = (j, now) => !!j && j.endsAt != null && j.endsAt <= now;
  const ready = (v, now) => jobs(v).filter(j => isReady(j, now));
  const running = (v, now) => jobs(v).some(j => !j.paused && j.endsAt != null && j.endsAt > now);
  /** Prochain lot à finir, sinon le premier lot. */
  const soonest = (v, now) => jobs(v).filter(j => j.endsAt != null && j.endsAt > now).sort((a, b) => a.endsAt - b.endsAt)[0] || jobs(v)[0] || null;
  const freeSlots = v => { const used = new Set(jobs(v).map(j => j.slot || 1)), out = []; for (let i = 1; i <= ((v && v.slots) || 1); i++) if (!used.has(i)) out.push(i); return out; };

  const _sel = {};   // emplacement choisi par bâtiment ; oublié à l'ouverture de l'écran et après un lancement
  const reset = key => { if (key) delete _sel[key]; else for (const k of Object.keys(_sel)) delete _sel[k]; };
  const choose = (key, slot) => { _sel[key] = slot; };
  /** Emplacement montré : choisi, sinon le premier prêt, le premier libre, le premier à finir. Stable jusqu'au prochain choix. */
  function current(key, v, now) {
    if (_sel[key] > total(v)) delete _sel[key];
    const r = ready(v, now)[0], s = soonest(v, now);
    const slot = _sel[key] = _sel[key] || (r && r.slot) || freeSlots(v)[0] || (s && s.slot) || 1;
    return { slot, job: jobs(v).find(j => (j.slot || 1) === slot) || null };
  }
  /**
   * Cases des emplacements ; rien à un seul. `ui` : { el, btn, num, now, dur, lock, pick, tick, art(job) → { src, n, name } }.
   */
  function grid(box, key, v, ui) {
    const n = total(v); if (n < 2) return;
    const list = jobs(v), now = ui.now(), cur = current(key, v, now).slot, wrap = ui.el('div', 'vil-slots'), made = [], name = tr(`t_${key}`);
    wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', tr('used', { n: ui.num(list.length), m: ui.num(n) }));
    box.appendChild(ui.el('p', 'vil-slots-n', tr('used', { n: ui.num(list.length), m: ui.num(n) })));
    for (let i = 1; i <= n; i++) {
      const j = list.find(x => (x.slot || 1) === i) || null, a = j && ui.art(j), b = ui.btn('', `vil-slot${i === cur ? ' is-on' : ''}${j ? '' : ' is-free'}`, () => { choose(key, i); ui.pick(); }), st = ui.el('span', 'vil-slot-t');
      b.dataset.slot = i; b.setAttribute('aria-pressed', String(i === cur)); b.disabled = ui.lock;
      if (a) { const im = ui.el('img'); im.src = a.src; im.alt = ''; im.decoding = 'async'; b.append(im); } else b.append(ui.el('span', 'vil-slot-add', '+'));
      b.append(st); if (a && a.n) b.append(ui.el('b', 'vil-slot-q', a.n));
      wrap.appendChild(b); made.push({ b, st, j, label: `${name} ${i}${a ? ` : ${a.n ? `${a.n} ` : ''}${a.name}` : ''}` });
    }
    const upd = () => {
      const t = ui.now(); let run = false;
      for (const m of made) {
        const ok = isReady(m.j, t), txt = !m.j ? tr('free') : ok ? `✓ ${tr('ready')}` : m.j.endsAt == null ? tr('wait') : ui.dur(Math.ceil((m.j.endsAt - t) / 1000));
        if (m.j && !ok && m.j.endsAt != null) run = true;
        if (m.st.textContent !== txt) { m.st.textContent = txt; m.b.classList.toggle('is-ready', ok); m.b.setAttribute('aria-label', `${m.label}, ${txt}`); }
      }
      return run;
    };
    if (upd()) ui.tick(upd);
    box.appendChild(wrap);
  }
  /** Lignes « avant → après » d'une amélioration : [libellé, avant, après]. */
  function gains(kind, a, b, num, unit) {
    const out = [];
    if (a && b && Number.isFinite(b.slots)) out.push([tr(`u_${kind}`), num(a.slots || 1), num(b.slots)]);
    if (kind === 'foundry' && a && b && a.stock !== b.stock) out.push([tr('u_stock'), num(a.stock), num(b.stock)]);
    if (kind === 'foundry' && a && b && unit && unit(a) !== unit(b)) out.push([tr('u_unit'), unit(a), unit(b)]);
    return out;
  }
  return { TXT, tr, err, jobs, total, isReady, ready, running, soonest, freeSlots, current, choose, reset, grid, gains };
})();
if (typeof module !== 'undefined') module.exports = { DigSlots };
