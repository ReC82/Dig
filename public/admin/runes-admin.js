/**
 * runes-admin.js — Carte « 🔮 Runes de transmutation » de la rubrique 🛒 Matériaux, runes & bombes (#144, #162).
 * Barème provisoire : blocs par rune × récompense de base × % × multiplicateur de rareté (plancher en pièces), prix propre
 * ou suspension par matériau (toujours > revente des matériaux obtenus, vérifié par le serveur). Surveillance des achats
 * RÉELS, effets actifs, matériaux transformés, journal. Utilise api(), adMessage(), admZone(), mbCell().
 */
'use strict';

let _rn = null;
const _rnZone = typeof admZone === 'function' ? admZone(document.getElementById('rn-card')) : null;
const rnCoins = c => (Math.trunc(Number(c) || 0) / 100).toLocaleString('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const RN_RAR = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];

async function runesAdminLoad({ force = false } = {}) {
  if (!document.getElementById('rn-card')) return;
  const r = await api('GET', '/api/admin/runes');
  if (!r.ok) { adMessage('rn-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  if (!force && admZoneDirty(_rnZone)) { _rn = r.data; _rnInfo(r.data); return; }
  renderRunesAdmin(r.data);
}

function _rnInfo(d) {
  const s = d.settings, t = d.telemetry;
  document.getElementById('rn-status').textContent = `Drapeau « runes » : ${String(d.feature).toUpperCase()} (réel seulement si inventaire ET runes sont PUBLIC ; OFF = conversion en pause, effets conservés). `
    + (s.formula === 'curve'
      ? `Barème (courbe) : ${s.coef} × récompense de base ^ ${s.exponent} × rareté (${RN_RAR.map(k => `${k} ×${s.rarityMult[k]}`).join(', ')}), arrondi à 2 chiffres, plancher ${rnCoins(s.minCents)} pièces ; ${s.blocksPerRune} blocs par rune.`
      : `Barème : ${s.blocksPerRune} blocs × récompense de base × ${s.pct} % × rareté (${RN_RAR.map(k => `${k} ×${s.rarityMult[k]}`).join(', ')}), plancher ${rnCoins(s.minCents)} pièces.`);
  document.getElementById('rn-telemetry').textContent = `📊 Achats réels — 24 h : ${t.last24h.buys} achat(s), ${t.last24h.runes} rune(s), ${t.last24h.players} joueur(s), ${rnCoins(t.last24h.cents)} pièces · `
    + `total : ${t.total.buys} / ${t.total.runes} rune(s) / ${rnCoins(t.total.cents)} pièces · matériaux transformés : ${t.converted.length ? t.converted.map(x => `${x.item} ${x.qty}`).join(' · ') : 'aucun'}`
    + ` · effets actifs : ${d.active.length ? d.active.map(a => `${a.scope === 'real' ? '' : 'TEST '}${a.username} ${a.item} ${a.remaining}/${a.total}`).join(' · ') : 'aucun'}`
    + (d.recent.length ? ` — derniers achats : ${d.recent.slice(0, 10).map(x => `${x.at} ${x.scope === 'real' ? '' : 'TEST '}${x.username} ${x.qty}× ${x.item} ${rnCoins(x.totalCents)}`).join(' · ')}` : '');
  const au = document.getElementById('rn-audit');
  au.textContent = '';
  for (const a of d.audit) {
    const tr = document.createElement('tr');
    mbCell(tr, a.created_at); mbCell(tr, a.action); mbCell(tr, a.details ? JSON.stringify(a.details).slice(0, 500) : ''); mbCell(tr, a.actor || '');
    au.appendChild(tr);
  }
}

function renderRunesAdmin(d) {
  _rn = d;
  _rnInfo(d);
  const s = d.settings;
  document.getElementById('rn-pct').value = String(s.pct);
  document.getElementById('rn-coef').value = s.coef == null ? '' : String(s.coef);
  document.getElementById('rn-exp').value = s.exponent == null ? '' : String(s.exponent);
  document.getElementById('rn-min').value = String(s.minCents / 100);
  document.getElementById('rn-blocks').value = String(s.blocksPerRune);
  for (const k of RN_RAR) { const i = document.getElementById(`rn-mult-${k}`); if (i) i.value = String(s.rarityMult[k]); }
  const tb = document.getElementById('rn-prices');
  tb.textContent = '';
  for (const p of d.prices.slice().sort((a, b) => a.reward - b.reward || a.item.localeCompare(b.item))) {
    const tr = document.createElement('tr');
    tr.dataset.item = p.item;
    mbCell(tr, `${p.icon || ''} ${p.name} (${p.item}, ≥ ${p.minDepth} m)`);
    mbCell(tr, p.rarity || '');
    mbCell(tr, String(p.reward));
    mbCell(tr, rnCoins(p.defaultCents));
    const tdP = mbCell(tr, '');
    const inp = document.createElement('input');
    inp.type = 'number'; inp.min = '0.01'; inp.step = '0.01'; inp.style.width = '8em'; inp.className = 'rn-price';
    inp.placeholder = rnCoins(p.defaultCents);
    inp.value = p.source === 'custom' ? String(p.priceCents / 100) : '';
    inp.setAttribute('aria-label', `Prix propre de la rune ${p.name}`);
    tdP.appendChild(inp);
    const tdE = mbCell(tr, '');
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.className = 'rn-enabled'; cb.checked = !!p.enabled;
    cb.setAttribute('aria-label', `Rune ${p.name} en vente`);
    tdE.appendChild(cb);
    mbCell(tr, `${p.enabled ? rnCoins(p.priceCents) : '⏸ suspendue'} (min. ${rnCoins(p.floorCents)})`);
    tb.appendChild(tr);
  }
  admZoneClean(_rnZone);
}

async function runesAdminSave() {
  if (!_rn) return;
  const s = _rn.settings;
  const body = {};
  const pct = Number(document.getElementById('rn-pct').value);
  if (pct !== s.pct) body.pct = pct;
  const coefRaw = document.getElementById('rn-coef').value.trim(), expRaw = document.getElementById('rn-exp').value.trim();
  const coef = coefRaw === '' ? null : Number(coefRaw), exponent = expRaw === '' ? null : Number(expRaw);
  if (coef !== s.coef || exponent !== s.exponent) { body.coef = coef; body.exponent = exponent; }
  const min = Number(document.getElementById('rn-min').value);
  if (min * 100 !== s.minCents) body.minCoins = min;
  const blocks = Number(document.getElementById('rn-blocks').value);
  if (blocks !== s.blocksPerRune) body.blocksPerRune = blocks;
  const mult = {};
  for (const k of RN_RAR) { const v = Number(document.getElementById(`rn-mult-${k}`)?.value); if (v !== s.rarityMult[k]) mult[k] = v; }
  if (Object.keys(mult).length) body.rarityMult = mult;
  for (const tr of document.querySelectorAll('#rn-prices tr[data-item]')) {
    const it = tr.dataset.item;
    const old = _rn.prices.find(p => p.item === it);
    const raw = tr.querySelector('.rn-price').value.trim();
    const priceCents = raw === '' ? null : Math.round(Number(raw) * 100);
    const enabled = tr.querySelector('.rn-enabled').checked;
    const oldCustom = old?.source === 'custom' ? old.priceCents : null;
    if (priceCents !== oldCustom || enabled !== !!old?.enabled) (body.prices ??= {})[it] = { priceCents, enabled };
  }
  const btn = document.getElementById('rn-save');
  btn.disabled = true;
  try {
    const r = await api('PUT', '/api/admin/runes', body);
    if (!r.ok) { adMessage('rn-msg', r.data?.error || 'Enregistrement refusé.', false); return; }
    renderRunesAdmin(r.data);
    adMessage('rn-msg', r.data.changed ? 'Barème des runes enregistré (journalisé) : il s\'applique aux prochains achats.' : 'Aucun changement.', true);
  } finally { btn.disabled = false; }
}

document.getElementById('rn-save')?.addEventListener('click', runesAdminSave);
