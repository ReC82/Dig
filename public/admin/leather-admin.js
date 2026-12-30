/**
 * leather-admin.js — Carte « 👜 Maroquinerie » de 🏡 Mon village → Niveaux & forge (#213) : recettes, effet, charge et palier
 * des sacoches (#256), aperçu des durées, ouverture et derniers mouvements des sacoches. Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _mqZone = typeof admZone === 'function' ? admZone(document.getElementById('mqr-card')) : null;   // saisie protégée (#61)
const _MQ_MOVES = { craft: 'fabriquée', equip: 'mise', unequip: 'retirée', release: 'rendue (Digling retiré)' };

const _mqMs = ms => `${Math.floor(ms / 60_000)} min ${String(Math.round(ms % 60_000 / 1000)).padStart(2, '0')}`;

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
      const eff = document.createElement('small'); eff.className = 'muted'; eff.textContent = ` ${it.effect.replace(/^%/, 'graine : même graine')}`;
      cell(input('qty', r.qty, it.target === 'seed' ? [0, 1] : d.limits.qty, 'unités en plus'), eff);
      cell(input('chance', r.chance, d.limits.chance, 'chance en %'));
      cell(input('load', r.load, d.limits.load, 'charge en %'), (() => { const t = document.createElement('small'); t.className = 'muted'; t.textContent = ` ${_mqMs(d.preview.items[it.id])}`; return t; })());
      cell(input('tier', r.tier, d.limits.tier, 'palier de l\'atelier'));
      cell(input('enabled', r.enabled, null, 'ouverte'));
      tb.appendChild(tr);
    }
    const cap = document.getElementById('mqr-maxload'); [cap.min, cap.max] = d.limits.maxLoad.map(String); cap.value = String(d.settings.maxLoad);
    document.getElementById('mqr-cap').textContent = `Expédition sans sacoche : ${_mqMs(d.preview.base)} ; charge maximale : ${_mqMs(d.preview.max)}. Paliers de l'atelier : ${d.levels.map(l => `niveau ${l.level} → ${l.tier}`).join(', ')} (onglet Niveaux).`;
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

function _mqRead() {
  const recipes = {};
  for (const tr of document.querySelectorAll('#mqr-rows tr')) {
    const x = { materials: {} };
    for (const i of tr.querySelectorAll('input')) {
      if (i.dataset.item) x.materials[i.dataset.item] = Number(i.value);
      else x[i.dataset.k] = i.type === 'checkbox' ? i.checked : Number(i.value);
    }
    recipes[tr.dataset.recipe] = x;
  }
  return { recipes, maxLoad: Number(document.getElementById('mqr-maxload').value) };
}
// Aperçu : contrôlé par le serveur, rien n'est écrit
document.getElementById('mqr-preview')?.addEventListener('click', async () => {
  const r = await api('PUT', '/api/admin/leather', { ..._mqRead(), dryRun: true });
  if (!r.ok) { adMessage('mqr-msg', r.data?.error || 'Erreur.', false); return; }
  const keys = Object.keys(r.data.changes), p = r.data.preview, of = id => r.data.items.find(i => i.id === id)?.names.fr ?? 'Charge maximale';
  adMessage('mqr-msg', keys.length ? `Aperçu, rien n'est enregistré : ${keys.map(k => `${of(k)} → ${_mqMs(p.items[k] ?? p.max)}`).join(' · ')}. Les sorties déjà parties gardent leur durée et leur bonus.` : 'Aucun changement.', true);
});
document.getElementById('mqr-save')?.addEventListener('click', async () => {
  const r = await api('PUT', '/api/admin/leather', _mqRead());
  if (!r.ok) { adMessage('mqr-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('mqr-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderLeatherAdmin(r.data);
});
