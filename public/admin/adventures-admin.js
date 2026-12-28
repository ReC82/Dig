/**
 * adventures-admin.js — Carte « 🧭 Aventures de découverte » de 🥚 Diglings → 🧭 Aventures (#188) : durée, énergie, lieux ouverts ou fermés,
 * découvertes et dernières aventures. Butins : réglages des expéditions. Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _advaZone = typeof admZone === 'function' ? admZone(document.getElementById('adva-card')) : null;   // saisie protégée (#61)
const _ADVA_LABELS = { adventureMinutes: 'Durée, minutes', extraMinutesPerPlace: 'Minutes en plus par lieu découvert', adventureCost: 'Énergie' };
const _ADVA_STATES = { away: 'dehors', back: 'rentré, lieu à découvrir', done: 'terminée' };

async function adventuresAdminLoad() {
  if (!document.getElementById('adva-places')) return;
  const r = await api('GET', '/api/admin/adventures');
  if (!r.ok) { adMessage('adva-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderAdventuresAdmin(r.data, !(_advaZone && admZoneDirty(_advaZone)));
}

function renderAdventuresAdmin(d, form = true) {
  document.getElementById('adva-status').textContent = `Drapeau « adventures » : ${String(d.feature).toUpperCase()} — vrais Diglings, découvertes définitives. Barème v${d.settings.version}.`;
  if (form) {
    const w = document.getElementById('adva-rules'); w.textContent = '';
    for (const [k, [lo, hi]] of Object.entries(d.limits)) {
      const lab = document.createElement('label'), i = document.createElement('input');
      lab.append(_ADVA_LABELS[k] ?? k, document.createElement('br'), i);
      i.type = 'number'; i.min = String(lo); i.max = String(hi); i.value = String(d.settings[k]); i.dataset.k = k; i.style.width = '7em';
      w.appendChild(lab);
    }
    const tb = document.getElementById('adva-places'); tb.textContent = '';
    for (const p of d.places) {
      const tr = document.createElement('tr'), td = document.createElement('td'), i = document.createElement('input');
      i.type = 'checkbox'; i.checked = !p.closed; i.dataset.place = p.id; i.setAttribute('aria-label', `${p.name} ouvert`); td.appendChild(i); tr.appendChild(td);
      for (const v of [`${p.icon} ${p.name}`, String(p.found), p.loot]) mbCell(tr, v);
      tb.appendChild(tr);
    }
    if (_advaZone) admZoneClean(_advaZone);
  }
  const rec = document.getElementById('adva-recent'); rec.textContent = '';
  for (const j of d.recent) {
    const tr = document.createElement('tr');
    for (const v of [j.startedAt.slice(0, 16).replace('T', ' '), j.username, j.place, _ADVA_STATES[j.status] ?? j.status]) mbCell(tr, v);
    rec.appendChild(tr);
  }
}

document.getElementById('adva-save')?.addEventListener('click', async () => {
  const body = Object.fromEntries([...document.querySelectorAll('#adva-rules input')].map(i => [i.dataset.k, Number(i.value)]));
  body.closed = [...document.querySelectorAll('#adva-places input')].filter(i => !i.checked).map(i => i.dataset.place);
  const r = await api('PUT', '/api/admin/adventures', body);
  if (!r.ok) { adMessage('adva-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('adva-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderAdventuresAdmin(r.data);
});
