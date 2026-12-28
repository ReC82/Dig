/**
 * leather-admin.js — Carte « 👜 Maroquinerie » de 🏡 Mon village → Niveaux & forge (#213) : ingrédients, durée, bonus par expédition,
 * ouverture et derniers mouvements des sacoches. Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _mqZone = typeof admZone === 'function' ? admZone(document.getElementById('mqr-card')) : null;   // saisie protégée (#61)
const _MQ_MOVES = { craft: 'fabriquée', equip: 'mise', unequip: 'retirée', release: 'rendue (Digling retiré)' };

async function leatherAdminLoad() {
  if (!document.getElementById('mqr-rows')) return;
  const r = await api('GET', '/api/admin/leather');
  if (!r.ok) { adMessage('mqr-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderLeatherAdmin(r.data, !(_mqZone && admZoneDirty(_mqZone)));
}

function renderLeatherAdmin(d, form = true) {
  const s = d.stats, name = id => d.items.find(i => i.id === id)?.names.fr ?? d.materials[id] ?? id;
  document.getElementById('mqr-status').textContent = `Drapeau « leather » : ${String(d.feature).toUpperCase()}. ${s.buildings} maroquinerie(s) · ${s.running} en fabrication · ${s.gear} sacoche(s), dont ${s.worn} portée(s) · ${s.trips} expédition(s) avec sacoche.`;
  if (form) {
    const tb = document.getElementById('mqr-rows');
    tb.textContent = '';
    for (const it of d.items) {
      const r = d.settings.recipes[it.id], tr = document.createElement('tr');
      tr.dataset.recipe = it.id;
      const cell = (...els) => { const td = document.createElement('td'); td.append(...els); tr.appendChild(td); };
      const input = (k, value, lim, label) => {
        const i = document.createElement('input'); i.dataset.k = k; i.setAttribute('aria-label', `${it.names.fr} : ${label}`);
        if (lim) { i.type = 'number'; [i.min, i.max] = lim.map(String); i.style.width = '5.5em'; i.value = String(value); } else { i.type = 'checkbox'; i.checked = value; }
        return i;
      };
      const group = (k, lim) => Object.entries(r[k]).map(([m, q]) => {
        const l = document.createElement('label'); l.style.cssText = 'display:inline-block;margin-right:12px';
        const i = input(k, q, lim, name(m)); i.dataset.item = m; l.append(`${name(m)} `, i); return l;
      });
      const img = document.createElement('img'); img.src = it.image; img.alt = ''; img.width = 32; img.height = 32; img.style.verticalAlign = 'middle';
      cell(img, ` ${it.names.fr}`);
      cell(...group('materials', d.limits.material));
      cell(input('minutes', r.minutes, d.limits.minutes, 'minutes'));
      cell(...group('bonus', d.limits.bonus));
      cell(input('enabled', r.enabled, null, 'ouverte'));
      tb.appendChild(tr);
    }
    if (_mqZone) admZoneClean(_mqZone);
  }
  const rec = document.getElementById('mqr-recent');
  rec.textContent = '';
  for (const m of d.recent) {
    const tr = document.createElement('tr');
    for (const v of [m.at, m.username, `${name(m.item)} n° ${m.gearId}`, _MQ_MOVES[m.kind] ?? m.kind]) mbCell(tr, v);
    rec.appendChild(tr);
  }
}

document.getElementById('mqr-save')?.addEventListener('click', async () => {
  const recipes = {};
  for (const tr of document.querySelectorAll('#mqr-rows tr')) {
    const x = { materials: {}, bonus: {} };
    for (const i of tr.querySelectorAll('input')) {
      if (i.dataset.item) x[i.dataset.k][i.dataset.item] = Number(i.value);
      else x[i.dataset.k] = i.type === 'checkbox' ? i.checked : Number(i.value);
    }
    recipes[tr.dataset.recipe] = x;
  }
  const r = await api('PUT', '/api/admin/leather', { recipes });
  if (!r.ok) { adMessage('mqr-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('mqr-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderLeatherAdmin(r.data);
});
