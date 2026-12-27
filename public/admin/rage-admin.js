/**
 * rage-admin.js — Carte « 🔥 Mode Rage & potions » de la rubrique 🛒 Matériaux, runes & bombes (#166).
 * Réglages du barème de recette (seuil, durées, maintien, paliers, extension VIP, classement des potions), surveillance,
 * journal. Utilise api(), adMessage(), mbCell().
 */
'use strict';

const RG_FIELDS = [
  ['threshold', 'Seuil de la jauge (frappes)'], ['naturalSecs', 'Rage naturelle (s, classée)'], ['holdMs', 'Maintien (ms)'],
  ['potion1Secs', 'Potion I (s)'], ['potion2Secs', 'Potion II (s)'], ['potion3Secs', 'Potion III (s)'],
  ['milestone1', 'Palier potion I (m)'], ['milestone2', 'Palier potion II (m)'], ['milestone3', 'Palier potion III (m)'],
  ['vipSecs', 'Rage avec VIP réel (s)'], ['vipEnabled', 'Extension VIP branchée'], ['potionsRanked', 'Potions classées'],
];

async function rageAdminLoad() {
  if (!document.getElementById('rg-card')) return;
  const r = await api('GET', '/api/admin/rage');
  if (!r.ok) { adMessage('rg-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderRageAdmin(r.data);
}

function renderRageAdmin(d) {
  const t = d.telemetry;
  const fmt = rows => rows.map(x => `${x.source}${x.ranked != null ? (x.ranked ? ' classé' : ' non classé') : ''} ${x.n}`).join(' · ') || 'aucune';
  document.getElementById('rg-status').textContent = `Rage naturelle (« rage ») : ${String(d.feature).toUpperCase()} · Potions (« rage_potions ») : ${String(d.potionsFeature).toUpperCase()} (TEST = mine d'essai gratuite pour tous, potions réelles fermées ; privé/pilote = RÉEL pour les comptes listés ; OFF = jauge masquée, stocks et jauges conservés).`;
  document.getElementById('rg-telemetry').textContent = `📊 24 h : activations ${fmt(t.last24h.sessions)} ; destructions ${fmt(t.last24h.breaks)} · total : activations ${fmt(t.total.sessions)} ; destructions ${fmt(t.total.breaks)} · `
    + `paliers attribués : ${t.milestones.map(m => `R${m.tier} ×${m.n}`).join(' · ') || 'aucun'} · jauges pleines : ${t.gaugeFull}`;
  const box = document.getElementById('rg-settings');
  box.textContent = '';
  for (const [k, label] of RG_FIELDS) {
    const l = document.createElement('label');
    l.style.fontSize = '0.85rem';
    l.append(label, document.createElement('br'));
    const i = document.createElement('input');
    i.id = `rg-${k}`;
    if (typeof d.defaults[k] === 'boolean') { i.type = 'checkbox'; i.checked = !!d.settings[k]; }
    else { i.type = 'number'; i.min = '1'; i.style.width = '7em'; i.value = String(d.settings[k]); i.title = `Défaut : ${d.defaults[k]}`; }
    l.appendChild(i);
    box.appendChild(l);
  }
  document.getElementById('rg-recent').textContent = [
    ...d.recentSessions.map(s => `${s.at} ${s.username} ${s.source}${s.item ? ` ${s.item}` : ''} ${Math.round((s.endsMs - s.startedMs) / 1000)} s${s.vip ? ' VIP' : ''}`),
    ...d.recentBreaks.map(b => `${b.at} ${b.username} 🔥 ${b.blockId} à ${b.depth} m (${b.heldMs} ms)${b.ranked ? ' classé' : ''}`),
  ].join(' · ') || 'Rien pour l\'instant.';
  const au = document.getElementById('rg-audit');
  au.textContent = '';
  for (const a of d.audit) {
    const tr = document.createElement('tr');
    mbCell(tr, a.created_at); mbCell(tr, a.action); mbCell(tr, (a.details || '').slice(0, 500)); mbCell(tr, a.actor || '');
    au.appendChild(tr);
  }
  window._rgDefaults = d.defaults;
}

document.getElementById('rg-save')?.addEventListener('click', async () => {
  const defs = window._rgDefaults || {};
  const settings = {};
  for (const [k] of RG_FIELDS) {
    const i = document.getElementById(`rg-${k}`);
    if (!i) continue;
    settings[k] = typeof defs[k] === 'boolean' ? i.checked : Number(i.value);
  }
  const r = await api('PUT', '/api/admin/rage', { settings });
  if (!r.ok) { adMessage('rg-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('rg-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderRageAdmin(r.data);
});

document.getElementById('rg-g-go')?.addEventListener('click', async () => {
  const body = { username: document.getElementById('rg-g-user').value.trim(), item: document.getElementById('rg-g-item').value,
    qty: Number(document.getElementById('rg-g-qty').value) || 0, fillGauge: document.getElementById('rg-g-fill').checked };
  const r = await api('POST', '/api/admin/rage/grant', body);
  if (!r.ok) { adMessage('rg-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('rg-msg', `${r.data.user} : potions ${JSON.stringify(r.data.owned)}, jauge ${r.data.gauge}.`, true);
  rageAdminLoad();
});
