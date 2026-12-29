/**
 * crops-admin.js — Carte « 🌱 Cultures » de la rubrique 🏡 Mon village (#171, puits #172) : durées, eau, récoltes, accélération de
 * recette et kit de test. Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _crpZone = typeof admZone === 'function' ? admZone(document.getElementById('crp-card')) : null;   // saisie protégée (#61)
const _CRP_FIELDS = [['minutes', 'minutes'], ['water', 'seaux'], ['min', 'récolte min'], ['max', 'récolte max'], ['seedPct', 'chance de retrouver la graine (%)'], ['seedCap', 'plafond de graine, bonus compris (%)']];
const _CRP_STATES = { sown: 'semée (à arroser)', growing: 'en pousse', thirsty: 'en pause (eau)', ripe: 'mûre', harvest: 'récoltée', uproot: 'déterrée' };

async function cropsAdminLoad() {
  if (!document.getElementById('crp-rows')) return;
  const r = await api('GET', '/api/admin/crops');
  if (!r.ok) { adMessage('crp-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderCropsAdmin(r.data, !(_crpZone && admZoneDirty(_crpZone)));
}

function renderCropsAdmin(d, form = true) {
  document.getElementById('crp-status').textContent = `Drapeau « crops » : ${String(d.feature).toUpperCase()}${d.feature === 'public' ? ' — réel : inventaire des joueurs, coût du puits débité.' : d.feature === 'off' ? ' — fermé, cultures et stocks conservés.' : ' — recette : stock de test.'}`;
  if (form) {
    document.getElementById('crp-speed').value = String(d.settings.speed);
    const w = d.settings.well;
    document.getElementById('crp-well-minutes').value = String(w.minutes);
    document.getElementById('crp-well-qty').value = String(w.qty);
    document.getElementById('crp-well-enabled').checked = w.enabled;
    const tb = document.getElementById('crp-rows');
    tb.textContent = '';
    for (const p of d.plants) {
      const s = d.settings.plants[p.id], tr = document.createElement('tr');
      tr.dataset.plant = p.id;
      mbCell(tr, p.name);
      const input = (k, label, type = 'number') => {
        const i = document.createElement('input'); i.type = type; i.dataset.k = k; i.setAttribute('aria-label', `${p.name} : ${label}`);
        if (type === 'number') { [i.min, i.max] = d.limits[k].map(String); i.style.width = '5.5em'; i.value = String(s[k]); } else i.checked = s[k];
        const td = document.createElement('td'); td.appendChild(i); tr.appendChild(td);
      };
      for (const [k, label] of _CRP_FIELDS) input(k, label);
      input('enabled', 'ouverte', 'checkbox');
      tb.appendChild(tr);
    }
    if (_crpZone) admZoneClean(_crpZone);
  }
  const box = document.getElementById('crp-accounts');
  box.textContent = d.accounts.length ? '' : 'Aucun compte en recette (kit de test réservé au mode privé ou pilote).';
  for (const a of d.accounts) {
    const p = document.createElement('p');
    p.textContent = `${a.username} : ${Object.entries(a.stock).map(([k, n]) => `${k} ×${n}`).join(', ') || 'stock vide'} `;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-secondary'; b.textContent = '🎁 Donner un kit de recette';
    b.title = Object.entries(d.kit).map(([k, n]) => `${k} ×${n}`).join(', ');
    b.disabled = !a.open;
    b.addEventListener('click', async () => {
      b.disabled = true;
      const r = await api('POST', '/api/admin/crops/kit', { userId: a.id });
      adMessage('crp-msg', r.ok ? `Kit donné à ${a.username} (stock de test).` : r.data?.error || 'Erreur.', r.ok);
      if (r.ok) renderCropsAdmin(r.data, false); else b.disabled = false;
    });
    p.appendChild(b); box.appendChild(p);
  }
  const rec = document.getElementById('crp-recent');
  rec.textContent = '';
  for (const c of d.recent) {
    const tr = document.createElement('tr');
    for (const v of [c.plantedAt.slice(0, 16).replace('T', ' '), `${c.username}${c.scope === 'sandbox' ? ' 🧪' : ''}`, c.plant, `${c.px},${c.py}`, c.water, _CRP_STATES[c.state] ?? c.state, c.qty == null ? '' : `+${c.qty}`, c.seedPct == null ? '—' : `${c.seedPct} %${c.seedBack == null ? '' : c.seedBack ? ' → +1' : ' → 0'}`]) mbCell(tr, v);
    rec.appendChild(tr);
  }
  const wells = document.getElementById('crp-wells');
  wells.textContent = '';
  for (const w of d.recentWells) {
    const tr = document.createElement('tr');
    for (const v of [w.startedAt.slice(0, 16).replace('T', ' '), `${w.username}${w.scope === 'sandbox' ? ' 🧪' : ''}`, { down: 'se remplit', ready: 'prêt', raised: 'remonté' }[w.state] ?? w.state, `×${w.qty}`]) mbCell(tr, v);
    wells.appendChild(tr);
  }
}

document.getElementById('crp-save')?.addEventListener('click', async () => {
  const plants = {};
  for (const tr of document.querySelectorAll('#crp-rows tr')) {
    const x = {};
    for (const i of tr.querySelectorAll('input')) x[i.dataset.k] = i.type === 'checkbox' ? i.checked : Number(i.value);
    plants[tr.dataset.plant] = x;
  }
  const r = await api('PUT', '/api/admin/crops', { speed: Number(document.getElementById('crp-speed').value), plants, well: {
    minutes: Number(document.getElementById('crp-well-minutes').value), qty: Number(document.getElementById('crp-well-qty').value),
    enabled: document.getElementById('crp-well-enabled').checked } });
  if (!r.ok) { adMessage('crp-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('crp-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderCropsAdmin(r.data);
});
