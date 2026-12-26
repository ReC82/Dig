/**
 * wild-cave-admin.js — Carte « 🕳️ Grottes sauvages » de 🥚 Diglings → 🕳️ Grottes (#184) : barème, comptes en recette, « jour suivant » et
 * derniers combats. Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _wcaZone = typeof admZone === 'function' ? admZone(document.getElementById('wca-card')) : null;   // saisie protégée (#61)
const _WCA_STATES = { active: 'en cours', won: 'gagné', lost: 'perdu', left: 'quitté', cancelled: 'annulé' };
const _WCA_STATS = ['hp', 'atk', 'def', 'shield', 'speed'];

async function wildCaveAdminLoad() {
  if (!document.getElementById('wca-rows')) return;
  const r = await api('GET', '/api/admin/caves');
  if (!r.ok) { adMessage('wca-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderWildCaveAdmin(r.data, !(_wcaZone && admZoneDirty(_wcaZone)));
}

function renderWildCaveAdmin(d, form = true) {
  document.getElementById('wca-status').textContent = `Drapeau « wild_caves » : ${String(d.feature).toUpperCase()} — créatures et œuf de test seulement. Barème v${d.settings.version}.`;
  if (form) {
    const w = document.getElementById('wca-wins'); w.max = String(d.limits.winsPerDay[1]); w.value = String(d.settings.winsPerDay);
    document.getElementById('wca-cost').value = String(d.settings.staminaCost);
    const tb = document.getElementById('wca-rows'); tb.textContent = '';
    for (const c of d.caves) for (const s of c.stages) {
      const v = d.settings.stages[c.id][s.id], tr = document.createElement('tr');
      tr.dataset.cave = c.id; tr.dataset.stage = s.id;
      mbCell(tr, `${s.level}. ${s.name}`);
      for (const k of [..._WCA_STATS, 'pattern']) {
        const i = document.createElement('input'), td = document.createElement('td'); i.dataset.k = k; i.setAttribute('aria-label', `${s.name} : ${k}`);
        if (k === 'pattern') { i.type = 'text'; i.value = v.pattern.join(', '); i.style.width = '20em'; }
        else { i.type = 'number'; i.min = String(d.limits[k][0]); i.max = String(d.limits[k][1]); i.value = String(v[k]); i.style.width = '5em'; }
        td.appendChild(i); tr.appendChild(td);
      }
      tb.appendChild(tr);
    }
    if (_wcaZone) admZoneClean(_wcaZone);
  }
  const box = document.getElementById('wca-accounts');
  box.textContent = d.accounts.length ? '' : 'Aucun compte listé (🧪 Avant-premières → wild_caves).';
  for (const a of d.accounts) {
    const p = document.createElement('p'), b = document.createElement('button');
    p.textContent = `${a.username} : ${a.caves.map(c => `${c.won}/${c.total} étapes, ${c.claimed ? 'œuf recueilli' : c.quotaOpen ? 'étape du jour ouverte' : 'étape du jour faite'}`).join(' ; ') || 'fermé'}, ${a.fighters} créature(s) de test `;
    b.type = 'button'; b.className = 'btn btn-secondary'; b.textContent = '⏭ Jour suivant'; b.disabled = !a.sandbox;
    b.addEventListener('click', async () => {
      b.disabled = true;
      const r = await api('POST', '/api/admin/caves/skip-day', { userId: a.id });
      adMessage('wca-msg', r.ok ? `Étape du jour rouverte pour ${a.username}.` : r.data?.error || 'Erreur.', r.ok);
      if (r.ok) renderWildCaveAdmin(r.data, false); else b.disabled = false;
    });
    p.appendChild(b); box.appendChild(p);
  }
  const rec = document.getElementById('wca-recent'); rec.textContent = '';
  for (const j of d.recent) {
    const tr = document.createElement('tr');
    for (const v of [j.startedAt.slice(0, 16).replace('T', ' '), j.scope === 'real' ? 'réel' : 'test', j.username, `${j.cave} / ${j.stage}`, String(j.turns), _WCA_STATES[j.status] ?? j.status]) mbCell(tr, v);
    rec.appendChild(tr);
  }
}

document.getElementById('wca-save')?.addEventListener('click', async () => {
  const stages = {};
  for (const tr of document.querySelectorAll('#wca-rows tr')) {
    const x = {};
    for (const i of tr.querySelectorAll('input')) x[i.dataset.k] = i.dataset.k === 'pattern' ? i.value.split(/[\s,]+/).filter(Boolean) : Number(i.value);
    (stages[tr.dataset.cave] ??= {})[tr.dataset.stage] = x;
  }
  const r = await api('PUT', '/api/admin/caves', { winsPerDay: Number(document.getElementById('wca-wins').value), staminaCost: Number(document.getElementById('wca-cost').value), stages });
  if (!r.ok) { adMessage('wca-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('wca-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderWildCaveAdmin(r.data);
});
