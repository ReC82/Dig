/**
 * mechanics-admin.js — Carte « ⚙️ Atelier de mécanique » de 🏡 Mon village → Niveaux & forge (#287) : recettes, durées et taille de lot. Utilise api(), adMessage(), admZone*().
 */
'use strict';

const _mecZone = typeof admZone === 'function' ? admZone(document.getElementById('mec-card')) : null;   // saisie protégée (#61)

async function mechanicsAdminLoad() {
  if (!document.getElementById('mec-form')) return;
  const r = await api('GET', '/api/admin/mechanics');
  if (!r.ok) { adMessage('mec-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderMechanicsAdmin(r.data, !(_mecZone && admZoneDirty(_mecZone)));
}

function renderMechanicsAdmin(d, form = true) {
  const s = d.stats;
  document.getElementById('mec-status').textContent = `Drapeau « mechanics » : ${String(d.feature).toUpperCase()} (🧪 Avant-premières ; OFF = plus de construction ni de fabrication, tout est conservé). Ateliers : ${s.buildings} · fabrications en cours : ${s.running} · pièces récupérées : ${d.parts.map(p => `${p.name} ${s.made[p.id]}`).join(', ')}.`;
  if (!form) return;
  const root = document.getElementById('mec-form'); root.textContent = '';
  const group = title => { const f = document.createElement('fieldset'), l = document.createElement('legend'); l.textContent = title; f.style.cssText = 'display:flex;gap:12px;flex-wrap:wrap;margin:8px 0;border:1px solid rgba(128,128,128,.4);border-radius:8px;padding:6px 10px'; f.appendChild(l); root.appendChild(f); return f; };
  const field = (f, key, label, value, [min, max] = [], hint = '') => {
    const l = document.createElement('label'), i = document.createElement('input'); l.append(label, document.createElement('br'), i); i.dataset.mec = key;
    if (typeof value === 'boolean') { i.type = 'checkbox'; i.checked = value; } else { i.type = 'number'; i.min = String(min); i.max = String(max); i.step = '1'; i.value = String(value); i.style.width = '7em'; l.title = `Départ : ${hint}`; }
    f.appendChild(l);
  };
  const L = d.limits; field(group('Lots'), 'maxQty', 'Pièces par lot (maximum)', d.settings.maxQty, L.maxQty, d.defaults.maxQty);
  for (const p of d.parts) {
    const x = d.settings.parts[p.id], def = d.defaults.parts[p.id], g = group(`${p.icon} ${p.name}`), k = `parts.${p.id}`;
    field(g, `${k}.enabled`, 'Ouverte', x.enabled); field(g, `${k}.minutes`, 'Durée (min)', x.minutes, L.minutes, def.minutes); field(g, `${k}.coins`, 'Pièces', x.coins, L.coins, def.coins);
    for (const [m, q] of Object.entries(x.materials)) field(g, `${k}.materials.${m}`, d.materials[m] || m, q, L.material, def.materials[m]);
  }
  if (_mecZone) admZoneClean(_mecZone);
}

document.getElementById('mec-save')?.addEventListener('click', async () => {
  const body = {};
  for (const i of document.querySelectorAll('#mec-form [data-mec]')) {
    const path = i.dataset.mec.split('.'), last = path.pop(); let o = body; for (const k of path) o = o[k] ??= {};
    o[last] = i.type === 'checkbox' ? i.checked : i.value === '' ? null : Number(i.value);
  }
  const r = await api('PUT', '/api/admin/mechanics', body);
  if (!r.ok) { adMessage('mec-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('mec-msg', r.data.changed ? 'Réglages enregistrés. Une fabrication en cours garde ses règles.' : 'Aucun changement.', true);
  renderMechanicsAdmin(r.data.view);
});
