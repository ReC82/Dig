/**
 * yield-admin.js — Carte « ⚒️ Rendement de la Forge » de 🏡 Mon village → Niveaux & forge (#204) : coûts et durées des cinq niveaux.
 * Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _fyrZone = typeof admZone === 'function' ? admZone(document.getElementById('fyr-card')) : null;   // saisie protégée (#61)
const _FYR_FIELDS = { coins: 'pièces', stones: 'pierres d\'affinité', charbon: 'charbon', lingot_fer: 'lingots de fer', minutes: 'minutes' };

async function yieldAdminLoad() {
  if (!document.getElementById('fyr-rows')) return;
  const r = await api('GET', '/api/admin/yield');
  if (!r.ok) { adMessage('fyr-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderYieldAdmin(r.data, !(_fyrZone && admZoneDirty(_fyrZone)));
}

function renderYieldAdmin(d, form = true) {
  const dec = v => (v / 100).toLocaleString('fr', { maximumFractionDigits: 2 });
  const stats = d.stats.map(s => `${s.material} niv. ${s.level} : ${s.n} joueur(s)${s.working ? `, ${s.working} en travaux` : ''}`).join(' ; ');
  const given = d.given.map(g => `${g.item} +${dec(g.cents)} sur ${g.blocks} blocs`).join(' ; ');
  document.getElementById('fyr-status').textContent = `Drapeau « harvest_yield » : ${String(d.feature).toUpperCase()} — barème v${d.version}.${stats ? ` Niveaux : ${stats}.` : ''}${given ? ` Bonus donnés, monuments compris : ${given}.` : ''}`;
  if (!form) return;
  const tb = document.getElementById('fyr-rows');
  tb.textContent = '';
  d.levels.forEach((l, i) => {
    const tr = document.createElement('tr');
    mbCell(tr, String(i + 1)); mbCell(tr, dec(100 + d.bonus[i + 1]));
    for (const [k, label] of Object.entries(_FYR_FIELDS)) {
      const td = document.createElement('td'), n = document.createElement('input');
      n.type = 'number'; n.dataset.k = k; [n.min, n.max] = d.limits[k].map(String); n.value = String(l[k]); n.style.width = k === 'coins' ? '8em' : '5.5em';
      n.setAttribute('aria-label', `Niveau ${i + 1} : ${label}`); td.appendChild(n); tr.appendChild(td);
    }
    tb.appendChild(tr);
  });
  if (_fyrZone) admZoneClean(_fyrZone);
}

document.getElementById('fyr-save')?.addEventListener('click', async () => {
  const levels = [...document.querySelectorAll('#fyr-rows tr')].map(tr => Object.fromEntries([...tr.querySelectorAll('input')].map(i => [i.dataset.k, i.value === '' ? null : Number(i.value)])));
  const r = await api('PUT', '/api/admin/yield', { levels });
  if (!r.ok) { adMessage('fyr-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('fyr-msg', r.data.changed ? 'Rendement enregistré.' : 'Aucun changement.', true);
  renderYieldAdmin(r.data);
});
