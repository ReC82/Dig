/**
 * sawmill-admin.js — Carte « 🪚 Scierie et carriole » de 🏡 Mon village → Niveaux & forge (#281) : planches (réglage unique, partagé avec l'Atelier d'artisanat),
 * recette de la carriole, durée, énergie, récoltes et XP d'une récolte longue. Utilise api(), adMessage(), admZone*().
 */
'use strict';

const _sawZone = typeof admZone === 'function' ? admZone(document.getElementById('saw-card')) : null;   // saisie protégée (#61)
const SAW_LONG = { durationMinutes: 'Durée (min)', staminaCost: 'Énergie', rounds: 'Récoltes à la suite', xpTimes: 'Fois l\'XP d\'une récolte' };

async function sawmillAdminLoad() {
  if (!document.getElementById('saw-form')) return;
  const r = await api('GET', '/api/admin/sawmill');
  if (!r.ok) { adMessage('saw-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderSawmillAdmin(r.data, !(_sawZone && admZoneDirty(_sawZone)));
}

function renderSawmillAdmin(d, form = true) {
  const s = d.stats;
  document.getElementById('saw-status').textContent = `Drapeau « sawmill » : ${String(d.feature).toUpperCase()} (🧪 Avant-premières ; OFF = planches de nouveau à l'Atelier d'artisanat, départs longs fermés, carrioles et sorties en cours conservées). Scieries : ${s.buildings} · fabrications en cours : ${s.running} (anciens lots de planches à l'Atelier : ${s.oldPlanks}) · planches faites ici : ${s.planks} · carrioles : ${s.gear}, dont ${s.worn} attelée(s) · récoltes longues : ${s.trips}.`;
  if (!form) return;
  const root = document.getElementById('saw-form'); root.textContent = '';
  const group = title => { const f = document.createElement('fieldset'), l = document.createElement('legend'); l.textContent = title; f.className = 'saw-group'; f.style.cssText = 'display:flex;gap:12px;flex-wrap:wrap;margin:8px 0;border:1px solid rgba(128,128,128,.4);border-radius:8px;padding:6px 10px'; f.appendChild(l); root.appendChild(f); return f; };
  const field = (f, key, label, value, [min, max] = [], hint = '') => {
    const l = document.createElement('label'), i = document.createElement('input'); l.append(label, document.createElement('br'), i); i.dataset.saw = key;
    if (typeof value === 'boolean') { i.type = 'checkbox'; i.checked = value; } else { i.type = 'number'; i.min = String(min); i.max = String(max); i.step = '1'; i.value = String(value); i.style.width = '7em'; if (hint !== '') l.title = `Départ : ${hint}`; }
    f.appendChild(l);
  };
  const p = group('🪵 Planche'), L = d.limits;
  field(p, 'plank.enabled', 'Ouverte', d.plank.enabled); field(p, 'plank.minutes', 'Durée (min)', d.plank.minutes, L.minutes, d.plankDefault.minutes); field(p, 'plank.bois', 'Bois', d.plank.bois, L.material, d.plankDefault.materials.bois);
  for (const c of d.carts) {
    const x = d.settings.carts[c.id], def = d.defaults.carts[c.id], g = group(`🛒 ${c.name}`), h = group(`🧺 Récolte longue avec : ${c.name}`), k = `carts.${c.id}`;
    field(g, `${k}.enabled`, 'Ouverte', x.enabled); field(g, `${k}.minutes`, 'Durée (min)', x.minutes, L.minutes, def.minutes); field(g, `${k}.coins`, 'Pièces', x.coins, L.coins, def.coins);
    for (const [m, q] of Object.entries(x.materials)) field(g, `${k}.materials.${m}`, d.materials[m] || m, q, L.material, def.materials[m]);
    for (const [m, label] of Object.entries(SAW_LONG)) field(h, `${k}.long.${m}`, label, x.long[m], L[m], def.long[m]);
  }
  if (_sawZone) admZoneClean(_sawZone);
}

document.getElementById('saw-save')?.addEventListener('click', async () => {
  const body = {};
  for (const i of document.querySelectorAll('#saw-form [data-saw]')) {
    const path = i.dataset.saw.split('.'), last = path.pop(); let o = body; for (const k of path) o = o[k] ??= {};
    o[last] = i.type === 'checkbox' ? i.checked : i.value === '' ? null : Number(i.value);
  }
  const r = await api('PUT', '/api/admin/sawmill', body);
  if (!r.ok) { adMessage('saw-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('saw-msg', r.data.changed ? 'Réglages enregistrés. Les départs et fabrications en cours gardent leurs règles.' : 'Aucun changement.', true);
  renderSawmillAdmin(r.data.view);
});
