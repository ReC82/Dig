/**
 * monuments.js — Inventaire permanent et monuments communautaires (#132), affichés dans la fiche « 🧪 Aperçu »
 * (#131) tant que la fonctionnalité est en avant-première. Tout vient du serveur (GET /api/monuments) : un compte
 * non listé ne reçoit qu'un 404 et ce module ne dessine rien.
 *
 * Règle du propriétaire (09/12/2026) : AUCUN don automatique. Le joueur choisit le monument, le matériau et la
 * quantité, voit son stock, le reste à construire et le stock restant, puis CONFIRME. Chaque don porte une clé
 * de requête unique, réutilisée si le réseau coupe : le serveur ne débite jamais deux fois.
 */
const DigMonuments = (() => {
  'use strict';

  const TXT = {
    fr: {
      tab_inv: '🎒 Inventaire', tab_mon: '🎅 Monuments', tab_gal: '🖼️ Galerie',
      sandbox: 'Avant-première : stock et dons de TEST, sans effet sur ta vraie partie.',
      inv_intro: 'Chaque bloc détruit et validé (à la main, Auto-Dig ou mixte) ajoute 1 matériau. Rien ne part tout seul : c\'est toi qui choisis quoi donner.',
      inv_since: 'Collecte depuis le {d}.', inv_empty: 'Ton inventaire est vide pour l\'instant : mine des blocs, ils s\'ajoutent ici.',
      inv_total: '{n} matériaux', f_all: 'Tout', f_terre: 'Terre', f_pierre: 'Pierre', f_minerai: 'Minerais', f_gemme: 'Gemmes',
      mon_empty: 'Aucun monument en construction pour l\'instant.', gal_empty: 'Aucun monument terminé pour l\'instant.',
      ph_open: 'En construction', ph_upcoming: 'Bientôt', ph_ended: 'Terminé (incomplet)', ph_completed: 'Achevé ✨',
      until: 'Jusqu\'au {d}', from: 'À partir du {d}', progress: '{p} % construit',
      need_line: '{g} / {n}', you_have: 'Ton stock : {n}', give: 'Donner',
      form_title: 'Donner {m}', available: 'Disponible', remaining: 'Reste à construire', qty: 'Quantité', all: 'Tout',
      after: 'Après ce don : il te restera {s}, il manquera {r} au monument.', confirm: 'Confirmer le don', cancel: 'Annuler',
      sending: 'Envoi…', thanks: 'Merci ! {q} × {m} donnés.', nothing: 'Rien à donner : stock vide ou matériau déjà complet.',
      contributors: 'Contributeurs ({n})', you: 'toi', my_share: 'Ta part : {u} matériaux ({s} %), rang {r}.',
      share: '{s} %', reward: 'Récompense', history: 'Mes derniers dons', gal_you: '🏅 Tu as contribué', gal_count: '{n} contributeurs',
      err: 'Le don a échoué.', e_insufficient_stock: 'Stock insuffisant.', e_over_need: 'C\'est plus que ce qu\'il manque.',
      e_item_complete: 'Ce matériau est déjà complet.', e_completed: 'Monument déjà achevé.', e_closed: 'Monument fermé.', e_upcoming: 'Pas encore ouvert.',
      e_net: 'Réseau indisponible : réessaie, ton don ne sera pas compté deux fois.', loading: 'Chargement…', load_err: 'Impossible de charger les monuments.',
    },
    en: {
      tab_inv: '🎒 Inventory', tab_mon: '🎅 Monuments', tab_gal: '🖼️ Gallery',
      sandbox: 'Preview: TEST stock and donations, with no effect on your real game.',
      inv_intro: 'Every destroyed and validated block (by hand, Auto-Dig or mixed) adds 1 material. Nothing leaves on its own: you choose what to give.',
      inv_since: 'Collecting since {d}.', inv_empty: 'Your inventory is empty for now: mine blocks and they show up here.',
      inv_total: '{n} materials', f_all: 'All', f_terre: 'Earth', f_pierre: 'Stone', f_minerai: 'Ores', f_gemme: 'Gems',
      mon_empty: 'No monument under construction right now.', gal_empty: 'No finished monument yet.',
      ph_open: 'Under construction', ph_upcoming: 'Soon', ph_ended: 'Over (unfinished)', ph_completed: 'Completed ✨',
      until: 'Until {d}', from: 'From {d}', progress: '{p}% built',
      need_line: '{g} / {n}', you_have: 'Your stock: {n}', give: 'Give',
      form_title: 'Give {m}', available: 'Available', remaining: 'Still needed', qty: 'Quantity', all: 'All',
      after: 'After this donation you\'ll have {s} left and the monument will still need {r}.', confirm: 'Confirm donation', cancel: 'Cancel',
      sending: 'Sending…', thanks: 'Thank you! {q} × {m} given.', nothing: 'Nothing to give: empty stock or material already complete.',
      contributors: 'Contributors ({n})', you: 'you', my_share: 'Your share: {u} materials ({s}%), rank {r}.',
      share: '{s}%', reward: 'Reward', history: 'My latest donations', gal_you: '🏅 You contributed', gal_count: '{n} contributors',
      err: 'The donation failed.', e_insufficient_stock: 'Not enough stock.', e_over_need: 'That\'s more than what\'s missing.',
      e_item_complete: 'This material is already complete.', e_completed: 'Monument already completed.', e_closed: 'Monument closed.', e_upcoming: 'Not open yet.',
      e_net: 'Network unavailable: try again, your donation won\'t be counted twice.', loading: 'Loading…', load_err: 'Couldn\'t load the monuments.',
    },
    nl: {
      tab_inv: '🎒 Inventaris', tab_mon: '🎅 Monumenten', tab_gal: '🖼️ Galerij',
      sandbox: 'Voorproefje: TEST-voorraad en -giften, zonder invloed op je echte spel.',
      inv_intro: 'Elk vernietigd en gevalideerd blok (met de hand, Auto-Dig of gemengd) geeft 1 materiaal. Niets gaat vanzelf weg: jij kiest wat je geeft.',
      inv_since: 'Verzameld sinds {d}.', inv_empty: 'Je inventaris is nog leeg: hak blokken en ze verschijnen hier.',
      inv_total: '{n} materialen', f_all: 'Alles', f_terre: 'Aarde', f_pierre: 'Steen', f_minerai: 'Ertsen', f_gemme: 'Edelstenen',
      mon_empty: 'Er wordt nu geen monument gebouwd.', gal_empty: 'Nog geen voltooid monument.',
      ph_open: 'In aanbouw', ph_upcoming: 'Op komst', ph_ended: 'Voorbij (onvoltooid)', ph_completed: 'Voltooid ✨',
      until: 'Tot {d}', from: 'Vanaf {d}', progress: '{p}% gebouwd',
      need_line: '{g} / {n}', you_have: 'Jouw voorraad: {n}', give: 'Geven',
      form_title: '{m} geven', available: 'Beschikbaar', remaining: 'Nog nodig', qty: 'Aantal', all: 'Alles',
      after: 'Na deze gift heb je nog {s} en heeft het monument nog {r} nodig.', confirm: 'Gift bevestigen', cancel: 'Annuleren',
      sending: 'Versturen…', thanks: 'Bedankt! {q} × {m} gegeven.', nothing: 'Niets te geven: lege voorraad of materiaal al compleet.',
      contributors: 'Bijdragers ({n})', you: 'jij', my_share: 'Jouw deel: {u} materialen ({s}%), plaats {r}.',
      share: '{s}%', reward: 'Beloning', history: 'Mijn laatste giften', gal_you: '🏅 Jij hebt bijgedragen', gal_count: '{n} bijdragers',
      err: 'De gift is mislukt.', e_insufficient_stock: 'Onvoldoende voorraad.', e_over_need: 'Dat is meer dan wat ontbreekt.',
      e_item_complete: 'Dit materiaal is al compleet.', e_completed: 'Monument al voltooid.', e_closed: 'Monument gesloten.', e_upcoming: 'Nog niet open.',
      e_net: 'Netwerk niet beschikbaar: probeer opnieuw, je gift telt niet dubbel.', loading: 'Laden…', load_err: 'De monumenten konden niet worden geladen.',
    },
    es: {
      tab_inv: '🎒 Inventario', tab_mon: '🎅 Monumentos', tab_gal: '🖼️ Galería',
      sandbox: 'Avance: reserva y donaciones de PRUEBA, sin efecto en tu partida real.',
      inv_intro: 'Cada bloque destruido y validado (a mano, Auto-Dig o mixto) añade 1 material. Nada se va solo: tú eliges qué donar.',
      inv_since: 'Recolectando desde el {d}.', inv_empty: 'Tu inventario está vacío por ahora: pica bloques y aparecerán aquí.',
      inv_total: '{n} materiales', f_all: 'Todo', f_terre: 'Tierra', f_pierre: 'Piedra', f_minerai: 'Minerales', f_gemme: 'Gemas',
      mon_empty: 'Ningún monumento en construcción por ahora.', gal_empty: 'Aún no hay ningún monumento terminado.',
      ph_open: 'En construcción', ph_upcoming: 'Próximamente', ph_ended: 'Terminado (incompleto)', ph_completed: 'Completado ✨',
      until: 'Hasta el {d}', from: 'Desde el {d}', progress: '{p} % construido',
      need_line: '{g} / {n}', you_have: 'Tu reserva: {n}', give: 'Donar',
      form_title: 'Donar {m}', available: 'Disponible', remaining: 'Falta construir', qty: 'Cantidad', all: 'Todo',
      after: 'Tras esta donación te quedarán {s} y al monumento le faltarán {r}.', confirm: 'Confirmar donación', cancel: 'Cancelar',
      sending: 'Enviando…', thanks: '¡Gracias! {q} × {m} donados.', nothing: 'Nada que donar: reserva vacía o material ya completo.',
      contributors: 'Contribuyentes ({n})', you: 'tú', my_share: 'Tu parte: {u} materiales ({s} %), puesto {r}.',
      share: '{s} %', reward: 'Recompensa', history: 'Mis últimas donaciones', gal_you: '🏅 Has contribuido', gal_count: '{n} contribuyentes',
      err: 'La donación ha fallado.', e_insufficient_stock: 'Reserva insuficiente.', e_over_need: 'Es más de lo que falta.',
      e_item_complete: 'Este material ya está completo.', e_completed: 'Monumento ya completado.', e_closed: 'Monumento cerrado.', e_upcoming: 'Aún no está abierto.',
      e_net: 'Red no disponible: vuelve a intentarlo, tu donación no contará dos veces.', loading: 'Cargando…', load_err: 'No se pudieron cargar los monumentos.',
    },
  };
  const _lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(key, vars = {}) {
    const d = TXT[_lang()] || TXT.en;
    const s = d[key] ?? TXT.fr[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  }
  const loc = (o) => (o && (o[_lang()] || o.fr || o.en)) || '';
  const num = n => Number(n || 0).toLocaleString(_lang());
  const day = iso => { try { return new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`).toLocaleDateString(_lang(), { day: 'numeric', month: 'long' }); } catch (_) { return iso; } };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const FILTERS = ['all', 'terre', 'pierre', 'minerai', 'gemme'];

  let api = null, data = null, tab = 'mon', filter = 'all', host = null, pending = null;

  function _matName(id) {
    try { const t = typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; if (t) return Blocks.displayName(t); } catch (_) {}
    return id;
  }
  function _ico(id, fallback) {
    const s = el('span', 'mon-ico');
    let t = null;
    try { t = typeof Blocks !== 'undefined' ? Blocks.byId(id) : null; } catch (_) {}
    try { if (t && typeof IconLibrary !== 'undefined') IconLibrary.render(s, t); else s.textContent = (t && t.icon) || fallback || '⬜'; }
    catch (_) { s.textContent = fallback || '⬜'; }
    return s;
  }
  const _stock = id => (data && (data.stock.find(s => s.item === id) || {}).qty) || 0;
  function _reqId() {
    try { if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch (_) {}
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }

  function _tabs() {
    const nav = el('div', 'mon-tabs');
    nav.setAttribute('role', 'tablist');
    for (const [k, label] of [['mon', 'tab_mon'], ['inv', 'tab_inv'], ['gal', 'tab_gal']]) {
      const b = el('button', 'mon-tab', tr(label));
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(tab === k));
      b.addEventListener('click', () => { tab = k; pending = null; _draw(); });
      nav.appendChild(b);
    }
    return nav;
  }

  function _inventory() {
    const box = el('div', 'mon-pane');
    box.appendChild(el('p', 'mon-note', tr('inv_intro')));
    if (data.collectingSince) box.appendChild(el('p', 'mon-note muted', tr('inv_since', { d: day(data.collectingSince) })));
    const chips = el('div', 'mon-chips');
    for (const f of FILTERS) {
      const c = el('button', 'mon-chip', tr(`f_${f}`));
      c.type = 'button'; c.setAttribute('aria-pressed', String(filter === f));
      c.addEventListener('click', () => { filter = f; _draw(); });
      chips.appendChild(c);
    }
    box.appendChild(chips);
    const rows = data.stock.filter(s => filter === 'all' || s.category === filter);
    if (!data.stock.length) { box.appendChild(el('p', 'mon-note muted', tr('inv_empty'))); return box; }
    box.appendChild(el('p', 'mon-note', tr('inv_total', { n: num(data.totalUnits) })));
    const ul = el('ul', 'mon-grid');
    for (const s of rows) {
      const li = el('li', 'mon-cell');
      li.append(_ico(s.item, s.icon), el('span', 'mon-name', _matName(s.item)), el('span', 'mon-qty', `×${num(s.qty)}`));
      ul.appendChild(li);
    }
    box.appendChild(ul);
    return box;
  }

  function _head(m) {
    const h = el('div', 'mon-head');
    if (m.image) { const img = el('img', 'mon-img'); img.src = m.image; img.alt = ''; img.width = 56; img.height = 56; img.loading = 'lazy'; h.appendChild(img); }
    else h.appendChild(el('span', 'mon-emoji', m.icon || '🎅'));
    const t = el('div', 'mon-title');
    t.appendChild(el('strong', null, loc(m.names)));
    const sub = m.phase === 'upcoming' ? tr('from', { d: day(m.startsAt) }) : m.phase === 'open' ? tr('until', { d: day(m.endsAt) }) : '';
    t.appendChild(el('span', `mon-phase mon-ph-${m.phase}`, `${tr(`ph_${m.phase}`)}${sub ? ` · ${sub}` : ''}`));
    h.appendChild(t);
    return h;
  }

  function _bar(p) {
    const wrap = el('div', 'mon-bar');
    wrap.setAttribute('role', 'progressbar'); wrap.setAttribute('aria-valuemin', '0'); wrap.setAttribute('aria-valuemax', '100');
    wrap.setAttribute('aria-valuenow', String(Math.floor(p.percent)));
    const fill = el('span', 'mon-bar-fill'); fill.style.width = `${Math.min(100, p.percent)}%`;
    wrap.append(fill, el('span', 'mon-bar-txt', tr('progress', { p: p.percent.toLocaleString(_lang()) })));
    return wrap;
  }

  function _form(m, line) {
    const have = _stock(line.item);
    const max = Math.min(have, line.remaining);
    const f = el('div', 'mon-form');
    f.setAttribute('role', 'group'); f.setAttribute('aria-label', tr('form_title', { m: _matName(line.item) }));
    const facts = el('p', 'mon-note', `${tr('available')} : ${num(have)} · ${tr('remaining')} : ${num(line.remaining)}`);
    f.appendChild(facts);
    if (max <= 0) { f.appendChild(el('p', 'mon-note muted', tr('nothing'))); return f; }
    const lab = el('label', 'mon-qty-lab', `${tr('qty')} `);
    const input = el('input', 'mon-qty-input'); input.type = 'number'; input.min = '1'; input.max = String(max); input.step = '1'; input.inputMode = 'numeric';
    input.value = String(Math.min(pending.qty || 1, max));
    lab.appendChild(input);
    const quick = el('div', 'mon-quick');
    const after = el('p', 'mon-note');
    const sync = () => {
      let q = Math.floor(Number(input.value) || 0);
      if (q > max) q = max;
      pending.qty = q;
      after.textContent = q > 0 ? tr('after', { s: num(have - q), r: num(line.remaining - q) }) : '';
      ok.disabled = !(q >= 1 && q <= max) || pending.busy;
    };
    for (const q of [1, 5, 10]) {
      if (q > max) continue;
      const b = el('button', 'mon-chip', String(q)); b.type = 'button';
      b.addEventListener('click', () => { input.value = String(q); sync(); });
      quick.appendChild(b);
    }
    const allB = el('button', 'mon-chip', `${tr('all')} (${num(max)})`); allB.type = 'button';
    allB.addEventListener('click', () => { input.value = String(max); sync(); });
    quick.appendChild(allB);
    const btns = el('div', 'mon-actions');
    const ok = el('button', 'btn btn-primary mon-confirm', tr('confirm')); ok.type = 'button';
    const no = el('button', 'btn mon-cancel', tr('cancel')); no.type = 'button';
    no.addEventListener('click', () => { pending = null; _draw(); });
    ok.addEventListener('click', () => _send(m, line, max));
    input.addEventListener('input', sync);
    btns.append(ok, no);
    f.append(lab, quick, after, btns);
    if (pending.msg) f.appendChild(el('p', 'mon-msg', pending.msg));
    sync();
    return f;
  }

  async function _send(m, line, max) {
    if (!pending || pending.busy) return;
    const q = Math.floor(Number(pending.qty) || 0);
    if (!(q >= 1 && q <= max)) return;
    // Même clé tant que la quantité n'a pas changé : un renvoi après coupure n'est jamais compté deux fois
    if (!pending.requestId || pending.sentQty !== q) { pending.requestId = _reqId(); pending.sentQty = q; }
    pending.busy = true; pending.msg = tr('sending'); _draw();
    let r = { ok: false, status: 0, data: null };
    try { r = await api('POST', `/api/monuments/${m.id}/contribute`, { item: line.item, qty: q, requestId: pending.requestId }); } catch (_) {}
    if (r.ok) {
      const msg = tr('thanks', { q: num(q), m: _matName(line.item) });
      pending = null;
      await load();
      _flash(msg);
      return;
    }
    pending.busy = false;
    const code = r.data && r.data.code;
    pending.msg = !r.status ? tr('e_net') : (TXT.fr[`e_${code}`] ? tr(`e_${code}`) : tr('err'));
    if (r.status) pending.requestId = null;   // refus définitif : la prochaine tentative est un nouveau don
    if (r.status === 409) await load(); else _draw();
  }

  let _flashMsg = null;
  function _flash(msg) { _flashMsg = msg; _draw(); setTimeout(() => { if (_flashMsg === msg) { _flashMsg = null; } }, 4000); }

  function _monCard(m) {
    const card = el('article', `mon-card mon-${m.phase}`);
    card.appendChild(_head(m));
    if (loc(m.descriptions)) card.appendChild(el('p', 'mon-note', loc(m.descriptions)));
    card.appendChild(_bar(m.progress));
    const ul = el('ul', 'mon-lines');
    for (const line of m.progress.items) {
      const li = el('li', 'mon-line');
      li.append(_ico(line.item), el('span', 'mon-name', _matName(line.item)), el('span', 'mon-need', tr('need_line', { g: num(line.given), n: num(line.need) })));
      const have = _stock(line.item);
      li.appendChild(el('span', 'mon-have', tr('you_have', { n: num(have) })));
      if (m.phase === 'open' && line.remaining > 0) {
        const b = el('button', 'btn btn-sm mon-give', tr('give')); b.type = 'button';
        b.disabled = have <= 0;
        b.setAttribute('aria-expanded', String(!!(pending && pending.mid === m.id && pending.item === line.item)));
        b.addEventListener('click', () => { pending = pending && pending.mid === m.id && pending.item === line.item ? null : { mid: m.id, item: line.item, qty: 1 }; _draw(); });
        li.appendChild(b);
      }
      ul.appendChild(li);
      if (pending && pending.mid === m.id && pending.item === line.item) { const fli = el('li', 'mon-line-form'); fli.appendChild(_form(m, line)); ul.appendChild(fli); }
    }
    card.appendChild(ul);
    if (m.mine) card.appendChild(el('p', 'mon-note', tr('my_share', { u: num(m.mine.units), s: m.mine.share.toLocaleString(_lang()), r: m.mine.rank })));
    if (m.contributors.length) {
      const det = el('details', 'mon-contrib');
      det.appendChild(el('summary', null, tr('contributors', { n: m.contributorCount })));
      const ol = el('ol');
      for (const c of m.contributors) {
        const li = el('li', c.me ? 'mon-me' : null, `${c.username}${c.me ? ` (${tr('you')})` : ''} · ${num(c.units)} · ${tr('share', { s: c.share.toLocaleString(_lang()) })}`);
        ol.appendChild(li);
      }
      det.appendChild(ol); card.appendChild(det);
    }
    if (loc(m.rewardNote)) card.appendChild(el('p', 'mon-note muted', `${tr('reward')} : ${loc(m.rewardNote)}`));
    return card;
  }

  function _gallery() {
    const box = el('div', 'mon-pane');
    const done = data.monuments.filter(m => m.phase === 'completed');
    if (!done.length) { box.appendChild(el('p', 'mon-note muted', tr('gal_empty'))); return box; }
    const ul = el('ul', 'mon-gallery');
    for (const m of done) {
      const li = el('li', 'mon-gal-item');
      li.appendChild(_head(m));
      li.appendChild(el('p', 'mon-note', tr('gal_count', { n: m.contributorCount })));
      if (m.mine) li.appendChild(el('p', 'mon-badge', tr('gal_you')));
      ul.appendChild(li);
    }
    box.appendChild(ul);
    return box;
  }

  function _draw() {
    if (!host) return;
    const keepFocus = document.activeElement && host.contains(document.activeElement) ? document.activeElement.className : null;
    host.textContent = '';
    if (!data) { host.appendChild(el('p', 'mon-note', tr('loading'))); return; }
    // Hors de la fiche « 🧪 Aperçu » (qui l'affiche déjà), rappeler que tout est en bac à sable
    if (data.sandbox && !host.closest('.previews-feature')) host.appendChild(el('p', 'previews-badge', tr('sandbox')));
    host.appendChild(_tabs());
    if (_flashMsg) host.appendChild(el('p', 'mon-msg', _flashMsg));
    if (tab === 'inv') host.appendChild(_inventory());
    else if (tab === 'gal') host.appendChild(_gallery());
    else {
      const box = el('div', 'mon-pane');
      const list = data.monuments.filter(m => m.phase === 'open' || m.phase === 'upcoming');
      if (!list.length) box.appendChild(el('p', 'mon-note muted', tr('mon_empty')));
      for (const m of list) box.appendChild(_monCard(m));
      for (const m of data.monuments.filter(x => x.phase === 'ended')) box.appendChild(_monCard(m));
      host.appendChild(box);
    }
    if (keepFocus && keepFocus.includes('mon-qty-input')) { const i = host.querySelector('.mon-qty-input'); if (i) i.focus(); }
  }

  async function load() {
    if (!api) return null;
    let r = { ok: false };
    try { r = await api('GET', '/api/monuments'); } catch (_) {}
    if (!r.ok) { data = null; if (host) { host.textContent = ''; host.appendChild(el('p', 'mon-note', tr('load_err'))); } return null; }
    data = r.data;
    _draw();
    return data;
  }

  /** Dessine l'inventaire et les monuments dans `holder` (fiche « 🧪 Aperçu »). */
  function render(holder, apiFn) {
    api = apiFn || api; host = holder; pending = null; data = null; _draw();
    return load();
  }

  try { I18n.onLangChange(() => { if (host && host.isConnected) _draw(); }); } catch (_) {}

  return { render, load, tr, _txt: TXT };
})();
if (typeof module !== 'undefined') module.exports = DigMonuments;
