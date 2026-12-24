/**
 * material-sale-admin.js — Carte « 💰 Revente des matériaux » de la rubrique 🛒 Matériaux, runes & bombes (#134, #162).
 * Barème : pourcentage par défaut de la récompense de base, prix propre ou suspension par matériau, plafond
 * facultatif de pièces par joueur sur 24 h (aucun par défaut). Surveillance des ventes RÉELLES (24 h, 7 j, total,
 * par matériau, plus gros vendeur) pour suivre l'inflation. Utilise api(), adMessage(), admZone(), mbCell().
 */
'use strict';

let _ms = null;
const _msZone = typeof admZone === 'function' ? admZone(document.getElementById('ms-card')) : null;
const msCoins = c => (Math.trunc(Number(c) || 0) / 100).toLocaleString('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MS_RAR = { commun: 'Commun', 'peu-commun': 'Peu commun', rare: 'Rare', epique: 'Épique', legendaire: 'Légendaire' };

async function materialSaleAdminLoad({ force = false } = {}) {
  if (!document.getElementById('ms-card')) return;
  const r = await api('GET', '/api/admin/material-sale');
  if (!r.ok) { adMessage('ms-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  // Saisie en cours (#61) : un rechargement ne réécrit pas le barème modifié et non enregistré
  if (!force && admZoneDirty(_msZone)) { _ms = r.data; _msRenderInfo(r.data); return; }
  renderMaterialSaleAdmin(r.data);
}

function _msRenderInfo(d) {
  const s = d.settings;
  document.getElementById('ms-status').textContent = `Drapeau « material_sale » : ${String(d.feature).toUpperCase()} · inventaire : ${String(d.inventory).toUpperCase()}`
    + ` (pièces réelles seulement si les deux sont PUBLIC). Barème : ${s.defaultPct} % de la récompense de base · plafond quotidien (minuit, heure de Belgique) : `
    + `${s.dailyCapCents == null ? 'aucun' : `${msCoins(s.dailyCapCents)} pièces par joueur et par jour`}${s.updatedBy ? ` · modifié par ${s.updatedBy} (${s.updatedAt} UTC)` : ''}.`;
  const t = d.telemetry;
  const line = (label, a) => `${label} : ${a.sales} vente(s), ${a.players} joueur(s), ${a.units} u., ${msCoins(a.cents)} pièces`;
  document.getElementById('ms-telemetry').textContent = `📊 Ventes réelles — ${line('24 h', t.last24h)} · ${line('7 j', t.last7d)} · ${line('total', t.total)}`
    + (t.top24h ? ` · plus gros vendeur 24 h : ${t.top24h.username} (${msCoins(t.top24h.cents)} pièces, ${t.top24h.units} u.)` : '')
    + (t.byItem.length ? ` — par matériau : ${t.byItem.map(x => `${x.item} ${x.units} u. / ${msCoins(x.cents)}`).join(' · ')}` : '');
  const sh = d.shop;
  if (sh) {
    const t2 = sh.telemetry;
    document.getElementById('ms-shop-status').textContent = `🧱 Boutique communautaire — drapeau « material_shop » : ${String(sh.feature).toUpperCase()}`
      + ` (achats réels seulement si inventaire ET boutique sont PUBLIC). Achat par défaut : ${sh.buyPct} % de la récompense de base, toujours > prix de vente. Limite par joueur et matériau sur 24 h : ${sh.buyCapUnits == null ? 'aucune' : `${sh.buyCapUnits} u.`}.`
      + ` Achats réels : 24 h ${t2.last24h.buys} achat(s) / ${t2.last24h.units} u. / ${msCoins(t2.last24h.cents)} pièces · total ${t2.total.buys} / ${t2.total.units} u. / ${msCoins(t2.total.cents)} pièces.`;
    const pool = Object.entries(sh.pool);
    document.getElementById('ms-shop-pool').textContent = `Stock commun réel (alimenté seulement par les ventes) : ${pool.length ? pool.map(([k, v]) => `${k} ${v}`).join(' · ') : 'vide'}`
      + (sh.recent.length ? ` — derniers achats : ${sh.recent.slice(0, 10).map(x => `${x.at} ${x.scope === 'real' ? '' : 'TEST '}${x.username} ${x.qty}× ${x.item} ${msCoins(x.totalCents)} (${x.source || 'shop'})`).join(' · ')}` : '');
  }
  const rec = document.getElementById('ms-recent');
  rec.textContent = '';
  if (!d.recent.length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucune vente.').colSpan = 8; rec.appendChild(tr); }
  for (const x of d.recent) {
    const tr = document.createElement('tr');
    mbCell(tr, x.at); mbCell(tr, x.scope === 'real' ? 'réelle' : 'TEST'); mbCell(tr, x.username); mbCell(tr, x.item); mbCell(tr, x.qty);
    mbCell(tr, msCoins(x.unitCents)); mbCell(tr, msCoins(x.totalCents)); mbCell(tr, x.stockAfter);
    rec.appendChild(tr);
  }
  const au = document.getElementById('ms-audit');
  au.textContent = '';
  for (const a of d.audit) {
    const tr = document.createElement('tr');
    mbCell(tr, a.createdAt); mbCell(tr, a.action); mbCell(tr, a.details ? JSON.stringify(a.details).slice(0, 500) : ''); mbCell(tr, a.actor || '');
    au.appendChild(tr);
  }
}

function renderMaterialSaleAdmin(d) {
  _ms = d;
  _msRenderInfo(d);
  document.getElementById('ms-pct').value = String(d.settings.defaultPct);
  document.getElementById('ms-cap').value = d.settings.dailyCapCents == null ? '' : String(d.settings.dailyCapCents / 100);
  if (d.shop) document.getElementById('ms-buy-pct').value = String(d.shop.buyPct);
  if (d.shop) document.getElementById('ms-buy-cap').value = d.shop.buyCapUnits == null ? '' : String(d.shop.buyCapUnits);
  const tb = document.getElementById('ms-prices');
  tb.textContent = '';
  const rows = d.prices.slice().sort((a, b) => a.baseReward - b.baseReward || a.item.localeCompare(b.item));
  for (const p of rows) {
    const tr = document.createElement('tr');
    tr.dataset.item = p.item;
    mbCell(tr, `${p.icon || ''} ${p.name} (${p.item}, ≥ ${p.minDepth} m)`);
    mbCell(tr, MS_RAR[p.rarity] || p.rarity || '');
    mbCell(tr, String(p.baseReward));
    mbCell(tr, msCoins(p.defaultCents));
    const tdP = mbCell(tr, '');
    const inp = document.createElement('input');
    inp.type = 'number'; inp.min = '0.01'; inp.step = '0.01'; inp.style.width = '7em'; inp.className = 'ms-price';
    inp.placeholder = msCoins(p.defaultCents);
    inp.value = p.source === 'custom' ? String(p.unitCents / 100) : '';
    inp.setAttribute('aria-label', `Prix propre de ${p.name}`);
    tdP.appendChild(inp);
    const tdE = mbCell(tr, '');
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.className = 'ms-enabled'; cb.checked = !!p.enabled;
    cb.setAttribute('aria-label', `${p.name} en vente`);
    tdE.appendChild(cb);
    mbCell(tr, p.enabled ? `${msCoins(p.unitCents)}${p.source === 'custom' ? ' (propre)' : ''}` : '⏸ suspendu');
    const b = d.shop?.buyPrices?.find(x => x.item === p.item);
    if (b) {
      mbCell(tr, msCoins(b.defaultBuyCents));
      const tdB = mbCell(tr, '');
      const bi = document.createElement('input');
      bi.type = 'number'; bi.min = '0.01'; bi.step = '0.01'; bi.style.width = '7em'; bi.className = 'ms-buy-price';
      bi.placeholder = msCoins(b.defaultBuyCents);
      bi.value = b.source === 'custom' ? String(b.buyCents / 100) : '';
      bi.setAttribute('aria-label', `Prix d'achat propre de ${p.name}`);
      tdB.appendChild(bi);
      const tdBE = mbCell(tr, '');
      const bc = document.createElement('input');
      bc.type = 'checkbox'; bc.className = 'ms-buy-enabled'; bc.checked = !!b.enabled;
      bc.setAttribute('aria-label', `${p.name} en boutique`);
      tdBE.appendChild(bc);
      mbCell(tr, `${b.enabled ? msCoins(b.buyCents) : '⏸ suspendu'} · ${d.shop.pool[p.item] ?? 0} u.`);
    }
    tb.appendChild(tr);
  }
  admZoneClean(_msZone);
}

async function materialSaleAdminSave() {
  if (!_ms) return;
  const pct = Number(document.getElementById('ms-pct').value);
  const capRaw = document.getElementById('ms-cap').value.trim();
  const body = { defaultPct: pct, dailyCapCents: capRaw === '' ? null : Math.round(Number(capRaw) * 100), prices: {} };
  for (const tr of document.querySelectorAll('#ms-prices tr[data-item]')) {
    const it = tr.dataset.item;
    const old = _ms.prices.find(p => p.item === it);
    const raw = tr.querySelector('.ms-price').value.trim();
    const priceCents = raw === '' ? null : Math.round(Number(raw) * 100);
    const enabled = tr.querySelector('.ms-enabled').checked;
    const oldCustom = old?.source === 'custom' ? old.unitCents : null;
    if (priceCents !== oldCustom || enabled !== !!old?.enabled) body.prices[it] = { priceCents, enabled };
    const bOld = _ms.shop?.buyPrices?.find(p => p.item === it);
    const bIn = tr.querySelector('.ms-buy-price');
    if (bOld && bIn) {
      const bRaw = bIn.value.trim();
      const buyCents = bRaw === '' ? null : Math.round(Number(bRaw) * 100);
      const bEnabled = tr.querySelector('.ms-buy-enabled').checked;
      const bOldCustom = bOld.source === 'custom' ? bOld.buyCents : null;
      if (buyCents !== bOldCustom || bEnabled !== !!bOld.enabled) (body.buyPrices ??= {})[it] = { buyCents, enabled: bEnabled };
    }
  }
  const bp = document.getElementById('ms-buy-pct')?.value;
  if (_ms.shop && bp !== '' && Number(bp) !== _ms.shop.buyPct) body.buyPct = Number(bp);
  const bcap = document.getElementById('ms-buy-cap')?.value.trim();
  if (_ms.shop && (bcap === '' ? null : Number(bcap)) !== _ms.shop.buyCapUnits) body.buyCapUnits = bcap === '' ? null : Number(bcap);
  const btn = document.getElementById('ms-save');
  btn.disabled = true;
  try {
    const r = await api('PUT', '/api/admin/material-sale', body);
    if (!r.ok) { adMessage('ms-msg', r.data?.error || 'Enregistrement refusé.', false); return; }
    renderMaterialSaleAdmin(r.data);
    adMessage('ms-msg', r.data.changed ? 'Barème enregistré (journalisé) : il s\'applique aux prochaines ventes.' : 'Aucun changement.', true);
  } finally { btn.disabled = false; }
}

document.getElementById('ms-save')?.addEventListener('click', materialSaleAdminSave);
