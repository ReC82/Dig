/**
 * orchard-admin.js — Carte « 🌳 Verger » de la rubrique 🏡 Mon village → Cultures (#241) : préparation, chance des graines, durées, récoltes, journal.
 * Utilise api(), adMessage(), mbCell(), vilRecipeText(), vilParseRecipe().
 */
'use strict';

const ORC_DROP = ['chancePerMillion', 'minDepth', 'firstGuarantee'], ORC_COLS = [['weight', 'part du jet'], ['water', 'seaux'], ['growMinutes', 'minutes de pousse'], ['fruitMinutes', 'minutes entre deux récoltes'], ['min', 'récolte min'], ['max', 'récolte max']];
const _orcZone = typeof admZone === 'function' ? admZone(document.getElementById('orc-card')) : null;   // saisie protégée (#61)

async function orchardAdminLoad() {
  if (!document.getElementById('orc-rows')) return;
  const r = await api('GET', '/api/admin/orchard');
  if (!r.ok) { adMessage('orc-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderOrchardAdmin(r.data, !(_orcZone && admZoneDirty(_orcZone)));
}

function renderOrchardAdmin(d, form = true) {
  const $ = id => document.getElementById(`orc-${id}`), utc = ms => ms ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') : '—', name = id => d.plants.find(p => p.id === id)?.name ?? '—';
  const x = d.stats, s = d.settings;
  $('status').textContent = `Drapeau « orchard » : ${String(d.feature).toUpperCase()}. Parcelles : ${x.plots} (${x.planted} plantées) · récoltes : ${x.harvests} · graines trouvées : ${x.finds} par ${x.finders} joueur(s), dont ${x.sure} garantie(s), sur ${x.blocks} blocs éligibles.`;
  if (form) {
    $('prepMinutes').value = String(s.prepMinutes); $('recipe').value = vilRecipeText(s.recipe); $('drop').checked = s.drop.enabled;
    for (const k of ORC_DROP) $(k).value = String(s.drop[k]);
    const tb = $('rows'); tb.textContent = '';
    for (const p of d.plants) {
      const tr = document.createElement('tr'), c = s.plants[p.id]; tr.dataset.plant = p.id; mbCell(tr, p.name);
      const input = (type, k, label) => { const i = document.createElement('input'), td = document.createElement('td'); i.type = type; i.dataset.k = k; i.setAttribute('aria-label', `${p.name} : ${label}`); td.appendChild(i); tr.appendChild(td); return i; };
      for (const [k, label] of ORC_COLS) { const i = input('number', k, label); i.style.width = '5em'; [i.min, i.max] = d.limits[k].map(String); i.value = String(c[k]); }
      input('checkbox', 'enabled', 'ouverte').checked = c.enabled;
      tb.appendChild(tr);
    }
    if (_orcZone) admZoneClean(_orcZone);
  }
  const fill = (id, rows) => { const tb = $(id); tb.textContent = ''; for (const r of rows) { const tr = document.createElement('tr'); for (const c of r) mbCell(tr, c); tb.appendChild(tr); } };
  fill('recent', d.recent.map(r => [utc(r.preparedAt), r.username, `${r.px}, ${r.py}`, name(r.plant), r.state, String(r.cycles)]));
  fill('finds', d.finds.map(f => [utc(f.at), f.username, f.seed, `${f.exact ? '' : '≈ '}${f.depth} m`, String(f.block), f.sure ? 'oui' : '']));
}

document.getElementById('orc-save')?.addEventListener('click', async () => {
  const $ = id => document.getElementById(`orc-${id}`), body = { drop: { enabled: $('drop').checked }, plants: {} };
  try {
    body.prepMinutes = Number($('prepMinutes').value); body.recipe = vilParseRecipe($('recipe').value);
    for (const k of ORC_DROP) body.drop[k] = Number($(k).value);
    for (const tr of document.querySelectorAll('#orc-rows tr')) body.plants[tr.dataset.plant] = Object.fromEntries([...tr.querySelectorAll('input')].map(i => [i.dataset.k, i.type === 'checkbox' ? i.checked : Number(i.value)]));
  } catch (e) { adMessage('orc-msg', e.message, false); return; }
  const r = await api('PUT', '/api/admin/orchard', body);
  if (!r.ok) { adMessage('orc-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('orc-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderOrchardAdmin(r.data);
});
