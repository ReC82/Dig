/**
 * previews.js — Avant-premières privées (#131).
 *
 * Invisible pour tous les comptes que le serveur n'a pas listés : GET /api/previews renvoie une liste vide,
 * aucun bouton n'est créé, aucune autre requête n'est faite. Pour un compte listé (ex. le propriétaire), un petit
 * bouton « 🧪 Aperçu » ouvre une fiche : fonctionnalités en avant-première et, en bac à sable, le stock de TEST
 * (ressources fictives injectées par l'admin) — jamais mélangé à la vraie partie. Chaque appareil relit l'état
 * serveur à l'ouverture (multi-appareil cohérent).
 */
const DigPreviews = (() => {
  'use strict';

  const TXT = {
    fr: {
      entry: 'Aperçu', title: '🧪 Avant-premières', close: 'Fermer',
      intro: 'Ces fonctionnalités ne sont visibles que par ton compte (ou les comptes pilotes).',
      sandbox: 'Bac à sable : données de test, sans effet sur ta vraie partie, ton classement ni ta monnaie.',
      live: 'Ouvert à tous.',
      stock: 'Stock de test', stock_none: 'Aucune ressource de test pour l\'instant.',
      log: 'Derniers mouvements de test', loading: 'Chargement…', error: 'Impossible de charger l\'aperçu.',
      f_inventory: '🎒 Inventaire permanent', f_monuments: '🎅 Monuments de Noël', f_material_sale: '💰 Revente des matériaux',
      f_vip_pass: '👑 Pass VIP (aperçu)',
      f_souvenir_trades: '🔄 Échanges de souvenirs', trades_real: 'Échanges RÉELS de tes doubles, seulement avec les autres comptes de la recette. Ouvre Collection → 🔄 Échanges.',
      vip_active: 'VIP actif jusqu\'au {until} ({days} j restants).', vip_inactive: 'Pas de VIP en cours.',
      vip_norenew: 'Aucun renouvellement automatique, aucun paiement.', vip_nobenefit: 'Aucun avantage n\'est encore appliqué en jeu : c\'est un aperçu du compteur de jours.',
      k_admin_inject: 'Ajout de test', k_adjust: 'Mouvement',
    },
    en: {
      entry: 'Preview', title: '🧪 Early previews', close: 'Close',
      intro: 'These features are only visible to your account (or pilot accounts).',
      sandbox: 'Sandbox: test data, with no effect on your real game, ranking or coins.',
      live: 'Open to everyone.',
      stock: 'Test stock', stock_none: 'No test resources yet.',
      log: 'Latest test movements', loading: 'Loading…', error: 'Couldn\'t load the preview.',
      f_inventory: '🎒 Permanent inventory', f_monuments: '🎅 Christmas monuments', f_material_sale: '💰 Selling materials',
      f_vip_pass: '👑 VIP Pass (preview)',
      f_souvenir_trades: '🔄 Souvenir trades', trades_real: 'REAL trades of your duplicates, only with the other test accounts. Open Collection → 🔄 Trades.',
      vip_active: 'VIP active until {until} ({days} days left).', vip_inactive: 'No VIP right now.',
      vip_norenew: 'No automatic renewal, no payment.', vip_nobenefit: 'No perk is applied in the game yet: this only previews the day counter.',
      k_admin_inject: 'Test top-up', k_adjust: 'Movement',
    },
    nl: {
      entry: 'Preview', title: '🧪 Voorproefjes', close: 'Sluiten',
      intro: 'Deze functies zijn alleen zichtbaar voor jouw account (of pilotaccounts).',
      sandbox: 'Testomgeving: testgegevens, zonder invloed op je echte spel, je ranglijst of je munten.',
      live: 'Open voor iedereen.',
      stock: 'Testvoorraad', stock_none: 'Nog geen testmaterialen.',
      log: 'Laatste testbewegingen', loading: 'Laden…', error: 'Het voorproefje kon niet worden geladen.',
      f_inventory: '🎒 Permanente inventaris', f_monuments: '🎅 Kerstmonumenten', f_material_sale: '💰 Materialen verkopen',
      f_vip_pass: '👑 VIP-pas (voorproefje)',
      f_souvenir_trades: '🔄 Souvenirs ruilen', trades_real: 'ECHTE ruilen van je dubbels, alleen met de andere testaccounts. Open Collectie → 🔄 Ruilen.',
      vip_active: 'VIP actief tot {until} (nog {days} d).', vip_inactive: 'Momenteel geen VIP.',
      vip_norenew: 'Geen automatische verlenging, geen betaling.', vip_nobenefit: 'Er wordt nog geen voordeel toegepast in het spel: dit toont alleen de dagenteller.',
      k_admin_inject: 'Testaanvulling', k_adjust: 'Beweging',
    },
    es: {
      entry: 'Avance', title: '🧪 Avances privados', close: 'Cerrar',
      intro: 'Estas funciones solo son visibles para tu cuenta (o las cuentas piloto).',
      sandbox: 'Entorno de prueba: datos de prueba, sin efecto en tu partida real, tu clasificación ni tus monedas.',
      live: 'Abierto a todos.',
      stock: 'Reserva de prueba', stock_none: 'Aún no hay recursos de prueba.',
      log: 'Últimos movimientos de prueba', loading: 'Cargando…', error: 'No se pudo cargar el avance.',
      f_inventory: '🎒 Inventario permanente', f_monuments: '🎅 Monumentos de Navidad', f_material_sale: '💰 Vender materiales',
      f_vip_pass: '👑 Pase VIP (avance)',
      f_souvenir_trades: '🔄 Intercambio de recuerdos', trades_real: 'Intercambios REALES de tus repetidos, solo con las demás cuentas de la prueba. Abre Colección → 🔄 Intercambios.',
      vip_active: 'VIP activo hasta el {until} ({days} días restantes).', vip_inactive: 'Ahora mismo no tienes VIP.',
      vip_norenew: 'Sin renovación automática ni pago.', vip_nobenefit: 'Todavía no se aplica ninguna ventaja en el juego: solo es un avance del contador de días.',
      k_admin_inject: 'Recarga de prueba', k_adjust: 'Movimiento',
    },
  };
  const _lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  function tr(key, vars = {}) {
    const d = TXT[_lang()] || TXT.en;
    const s = d[key] ?? TXT.fr[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  }

  let deps = { api: null };
  let account = null, list = [], seq = 0;
  let _entry = null, _modal = null, _body = null;

  function _ensureDom() {
    if (_entry) return;
    _entry = document.createElement('button');
    _entry.id = 'btn-previews'; _entry.type = 'button'; _entry.hidden = true;
    _entry.setAttribute('aria-haspopup', 'dialog'); _entry.setAttribute('aria-controls', 'previews-modal');
    _entry.innerHTML = '<span aria-hidden="true">🧪</span><span class="previews-entry-label"></span>';
    _entry.addEventListener('click', e => { e.stopPropagation(); open(); });
    (document.getElementById('block-container') || document.body).appendChild(_entry);
    _modal = document.createElement('div');
    _modal.id = 'previews-modal'; _modal.className = 'pvp-modal previews-modal'; _modal.hidden = true;
    _modal.setAttribute('role', 'dialog'); _modal.setAttribute('aria-modal', 'true'); _modal.setAttribute('aria-labelledby', 'previews-title');
    _modal.innerHTML = '<div class="pvp-sheet"><div class="pvp-head"><h2 id="previews-title"></h2><button type="button" class="pvp-close" aria-label="×">✕</button></div><div class="previews-body"></div></div>';
    _body = _modal.querySelector('.previews-body');
    _modal.querySelector('.pvp-close').addEventListener('click', close);
    _modal.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.target === _modal) close(); });
    _modal.addEventListener('keydown', e => { if (e.key === 'Escape') close(); e.stopPropagation(); });
    document.body.appendChild(_modal);
  }
  function _renderEntry() {
    if (!list.length) { if (_entry) _entry.hidden = true; if (_modal) _modal.hidden = true; return; }
    _ensureDom();
    _entry.hidden = false;
    _entry.querySelector('.previews-entry-label').textContent = tr('entry');
    _entry.title = tr('title'); _entry.setAttribute('aria-label', tr('title'));
    _modal.querySelector('#previews-title').textContent = tr('title');
    _modal.querySelector('.pvp-close').setAttribute('aria-label', tr('close'));
  }

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function _item(row) {
    const li = el('li', 'previews-item');
    const ico = el('span', 'previews-ico');
    let type = null, name = row.item;
    try { type = typeof Blocks !== 'undefined' ? Blocks.byId(row.item) : null; } catch (_) {}
    try { if (type) name = Blocks.displayName(type); } catch (_) {}
    try { if (type && typeof IconLibrary !== 'undefined') IconLibrary.render(ico, type); else ico.textContent = (type && type.icon) || row.icon || '⬜'; }
    catch (_) { ico.textContent = row.icon || '⬜'; }
    li.append(ico, el('span', 'previews-name', name), el('span', 'previews-qty', `×${Number(row.qty).toLocaleString(_lang())}`));
    return li;
  }

  async function _renderDetails(token) {
    _body.textContent = '';
    _body.appendChild(el('p', 'pvp-line', tr('intro')));
    let monDrawn = false;
    for (const p of list) {
      // Inventaire et monuments (#132) : un seul module pour les deux drapeaux (le serveur décide de ce qu'il montre)
      if ((p.key === 'inventory' || p.key === 'monuments' || p.key === 'material_sale') && monDrawn) continue;
      // Échanges de souvenirs (#93) : échanges RÉELS entre comptes listés (pas de bac à sable), dans Collection → 🔄 Échanges
      if (p.key === 'souvenir_trades') {
        const sec = el('section', 'previews-feature');
        sec.append(el('h3', null, tr('f_souvenir_trades')), el('p', 'previews-badge previews-live', tr('trades_real')));
        _body.appendChild(sec);
        continue;
      }
      const sec = el('section', 'previews-feature');
      sec.appendChild(el('h3', null, tr(`f_${p.key}`)));
      sec.appendChild(el('p', `previews-badge${p.sandbox ? '' : ' previews-live'}`, p.sandbox ? tr('sandbox') : tr('live')));
      const holder = el('div', null, tr('loading'));
      sec.appendChild(holder);
      _body.appendChild(sec);
      // Inventaire et monuments (#132) : module dédié (stock, dons confirmés, galerie), y compris une fois public
      if ((p.key === 'inventory' || p.key === 'monuments' || p.key === 'material_sale') && typeof DigMonuments !== 'undefined') { monDrawn = true; DigMonuments.render(holder, deps.api); continue; }
      // Pass VIP (#130) : compteur de jours seulement, aucun avantage branché
      if (p.key === 'vip_pass') {
        let v = { ok: false };
        try { v = await deps.api('GET', '/api/me/vip'); } catch (_) {}
        if (token !== seq) return;
        holder.textContent = '';
        if (!v.ok) { holder.appendChild(el('p', 'pvp-line', tr('error'))); continue; }
        const st = v.data.status;
        let until = st.until;
        try { until = new Date(st.until).toLocaleDateString(_lang(), { day: 'numeric', month: 'long', year: 'numeric' }); } catch (_) {}
        holder.appendChild(el('p', 'pvp-line', st.until ? tr('vip_active', { until, days: st.remainingDays }) : tr('vip_inactive')));
        holder.appendChild(el('p', 'pvp-line muted', tr('vip_norenew')));
        holder.appendChild(el('p', 'pvp-line muted', tr('vip_nobenefit')));
        continue;
      }
      if (!p.sandbox) { holder.textContent = ''; continue; }
      let r = { ok: false };
      try { r = await deps.api('GET', `/api/previews/${encodeURIComponent(p.key)}`); } catch (_) {}
      if (token !== seq) return;
      holder.textContent = '';
      if (!r.ok) { holder.appendChild(el('p', 'pvp-line', tr('error'))); continue; }
      holder.appendChild(el('h4', null, tr('stock')));
      if (!r.data.stock.length) holder.appendChild(el('p', 'pvp-line muted', tr('stock_none')));
      else { const ul = el('ul', 'previews-stock'); r.data.stock.forEach(s => ul.appendChild(_item(s))); holder.appendChild(ul); }
      if (r.data.events.length) {
        const det = el('details', 'previews-log');
        det.appendChild(el('summary', null, tr('log')));
        const ul = el('ul');
        for (const e of r.data.events.slice(0, 10)) {
          const pl = e.payload || {};
          ul.appendChild(el('li', null, `${(e.createdAt || '').slice(0, 16).replace('T', ' ')} · ${tr(`k_${e.kind}`)} · ${pl.item || ''} ${pl.delta > 0 ? '+' : ''}${pl.delta ?? ''}`));
        }
        det.appendChild(ul); holder.appendChild(det);
      }
    }
  }

  async function refresh() {
    const token = ++seq;
    if (!account || !deps.api) { list = []; _renderEntry(); return list; }
    let r = { ok: false };
    try { r = await deps.api('GET', '/api/previews'); } catch (_) {}
    if (token !== seq) return list;
    list = r.ok && Array.isArray(r.data && r.data.previews) ? r.data.previews : [];
    _renderEntry();
    return list;
  }
  async function open() {
    await refresh();
    if (!list.length) return;
    _modal.hidden = false;
    _modal.querySelector('.pvp-close').focus();
    _renderDetails(seq);
  }
  function close() {
    if (!_modal) return;
    _modal.hidden = true;
    if (_entry && !_entry.hidden) _entry.focus();
  }

  function init(d) { deps = { ...deps, ...d }; }
  /** Connexion (compte) ou déconnexion (null) : la liste est toujours redemandée au serveur. */
  function onAccount(acc) {
    account = acc && acc.id ? { id: acc.id } : null;
    if (!account) { seq++; list = []; _renderEntry(); return Promise.resolve([]); }
    return refresh();
  }
  try { I18n.onLangChange(() => { if (list.length) { _renderEntry(); if (_modal && !_modal.hidden) _renderDetails(++seq); } }); } catch (_) {}

  return { init, onAccount, refresh, open, close, tr, _txt: TXT, get list() { return list; } };
})();
if (typeof module !== 'undefined') module.exports = DigPreviews;
