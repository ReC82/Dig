/**
 * training-admin.js — Carte « 🎯 Niveaux des Diglings et camp d'entraînement » de 🏡 Mon village → Niveaux & forge (#214) : XP, courbe,
 * bonus de récolte, séances, statistiques et derniers gains. Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _tnZone = typeof admZone === 'function' ? admZone(document.getElementById('trn-card')) : null;   // saisie protégée (#61)
const _TN_FIELDS = [
  ['xp', 'expedition', 'XP par expédition ordinaire'], ['xp', 'event', 'XP par sortie dans un monde exclusif (Niviko)'], ['xp', 'cave', 'XP par victoire en grotte (vraies grottes seulement)'],
  ['curve', 'base', 'XP du niveau 1 au niveau 2'], ['curve', 'step', 'XP en plus à chaque niveau suivant'], ['curve', 'maxLevel', 'Niveau maximum'],
  ['harvest', 'everyLevels', 'Bonus de bois tous les … niveaux'], ['harvest', 'wood', 'Bois ajouté à chaque palier'], ['harvest', 'max', 'Bois en plus, au maximum'],
  ['harvest', 'seedStep', 'Chance de graine en plus par niveau (centièmes de point)'], ['harvest', 'seedMax', 'Chance de graine en plus, au maximum (centièmes de point)'],
  [null, 'buildMinutes', 'Chantier du camp (min)'],
];
const _TN_SRC = { expedition: 'expédition', cave: 'grotte', training: 'camp' };

async function trainingAdminLoad() {
  if (!document.getElementById('trn-fields')) return;
  const r = await api('GET', '/api/admin/training');
  if (!r.ok) { adMessage('trn-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderTrainingAdmin(r.data, !(_tnZone && admZoneDirty(_tnZone)));
}

function _tnInput(value, lim, label, data) {
  const i = document.createElement('input');
  i.setAttribute('aria-label', label); Object.assign(i.dataset, data);
  if (lim) { i.type = 'number'; [i.min, i.max] = lim.map(String); i.style.width = '6.5em'; i.value = String(value); } else { i.type = 'checkbox'; i.checked = value; }
  return i;
}

function renderTrainingAdmin(d, form = true) {
  const s = d.stats, set = d.settings;
  document.getElementById('trn-status').textContent = `Drapeau « training » : ${String(d.feature).toUpperCase()}. ${s.camps} camp(s) · ${s.running} séance(s) en cours · ${s.done} terminée(s) · ${s.coins.toLocaleString('fr-FR')} pièces dépensées. `
    + `Diglings : ${d.levels.map(l => `niv. ${l.level} × ${l.n}`).join(', ') || 'aucun'}. XP : ${d.bySource.map(x => `${_TN_SRC[x.source] ?? x.source} ${x.xp}`).join(', ') || 'aucune'}.`;
  if (form) {
    const box = document.getElementById('trn-fields'); box.textContent = '';
    for (const [g, k, label] of _TN_FIELDS) {
      const l = document.createElement('label'); l.style.cssText = 'display:flex;justify-content:space-between;gap:10px;align-items:center;margin:4px 0';
      l.append(label, _tnInput(g ? set[g][k] : set[k], g ? d.limits[g][k] : d.limits[k], label, { g: g ?? '', k })); box.appendChild(l);
    }
    const tb = document.getElementById('trn-rows'); tb.textContent = '';
    for (const p of d.programs) {
      const tr = document.createElement('tr'), r = set.programs[p.id]; tr.dataset.program = p.id;
      mbCell(tr, p.names.fr);
      for (const [k, label] of [['minutes', 'minutes'], ['xp', 'XP'], ['coins', 'pièces'], ['enabled', 'ouverte']]) {
        const td = document.createElement('td'); td.appendChild(_tnInput(r[k], d.limits.program[k] ?? null, `${p.names.fr} : ${label}`, { k })); tr.appendChild(td);
      }
      tb.appendChild(tr);
    }
    if (_tnZone) admZoneClean(_tnZone);
  }
  const fill = (id, rows) => { const b = document.getElementById(id); b.textContent = ''; for (const r of rows) { const tr = document.createElement('tr'); for (const v of r) mbCell(tr, v); b.appendChild(tr); } };
  fill('trn-table', d.table.map(x => [x.level, x.total, x.wood ? `+${x.wood}` : '—', x.seed ? `+${x.seed.toLocaleString('fr-FR')} pt` : '—']));
  fill('trn-recent', d.recent.map(r => [r.at, r.username, r.species, _TN_SRC[r.source] ?? r.source, `+${r.xp}`, r.to > r.from ? `${r.from} → ${r.to}` : r.to]));
}

document.getElementById('trn-save')?.addEventListener('click', async () => {
  const body = { xp: {}, curve: {}, harvest: {}, programs: {} };
  for (const i of document.querySelectorAll('#trn-fields input')) (i.dataset.g ? body[i.dataset.g] : body)[i.dataset.k] = i.value === '' ? null : Number(i.value);
  for (const tr of document.querySelectorAll('#trn-rows tr')) body.programs[tr.dataset.program] = Object.fromEntries([...tr.querySelectorAll('input')].map(i => [i.dataset.k, i.type === 'checkbox' ? i.checked : i.value === '' ? null : Number(i.value)]));
  const r = await api('PUT', '/api/admin/training', body);
  if (!r.ok) { adMessage('trn-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('trn-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderTrainingAdmin(r.data);
});
