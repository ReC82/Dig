/**
 * wild-cave-admin.js — Carte « 🕳️ Grottes sauvages » de 🥚 Diglings → 🕳️ Grottes (#184) : barème, attente par niveau, comptes, « lever l'attente » et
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
  document.getElementById('wca-status').textContent = `Drapeau « wild_caves » : ${String(d.feature).toUpperCase()} — ${d.feature === 'public' ? 'progression réelle : vrais Diglings, vraie énergie, un œuf par compte et par grotte' : d.feature === 'off' ? 'fermé' : 'essai isolé : copies des Diglings, œuf d\'essai, rien de réel'}. Barème v${d.settings.version}.`;
  if (form) {
    const w = document.getElementById('wca-waits'); w.textContent = '';
    for (const l of d.levels) {
      const lab = document.createElement('label'), i = document.createElement('input');
      lab.append(`Niveau ${l.level}${l.cave ? '' : ' (à venir)'}, minutes`, document.createElement('br'), i);
      i.type = 'number'; i.min = String(d.limits.waitMinutes[0]); i.max = String(d.limits.waitMinutes[1]); i.value = String(d.settings.waitMinutes[l.level]); i.dataset.level = String(l.level); i.style.width = '7em';
      w.appendChild(lab);
    }
    document.getElementById('wca-cost').value = String(d.settings.staminaCost);
    const tb = document.getElementById('wca-rows'); tb.textContent = '';
    for (const c of d.caves) for (const s of c.stages) {
      const v = d.settings.stages[c.id][s.id], tr = document.createElement('tr');
      tr.dataset.cave = c.id; tr.dataset.stage = s.id;
      mbCell(tr, `${c.name} · ${s.level}. ${s.name}`);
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
  box.textContent = d.accounts.length ? '' : 'Personne n\'est encore entré dans une grotte.';
  for (const a of d.accounts) {
    const p = document.createElement('p'), b = document.createElement('button');
    p.textContent = `${a.username} : ${a.caves.map(c => `${c.won}/${c.total} étapes, ${c.hatched ? 'œuf d\'essai éclos' : c.claimed ? (a.sandbox ? 'œuf d\'essai recueilli' : 'œuf recueilli') : c.waitMs ? `prochaine étape dans ${Math.ceil(c.waitMs / 60000)} min` : 'étape ouverte'}`).join(' ; ') || 'fermé'}, ${a.fighters} créature(s)${a.sandbox ? ' d\'essai' : ''} `;
    b.type = 'button'; b.className = 'btn btn-secondary'; b.textContent = '⏭ Lever l\'attente'; b.hidden = !a.sandbox; b.disabled = !a.caves.some(c => c.waitMs);
    b.addEventListener('click', async () => {
      b.disabled = true;
      const r = await api('POST', '/api/admin/caves/skip-wait', { userId: a.id });
      adMessage('wca-msg', r.ok ? `Étape rouverte pour ${a.username}.` : r.data?.error || 'Erreur.', r.ok);
      if (r.ok) renderWildCaveAdmin(r.data, false); else b.disabled = false;
    });
    p.appendChild(b); box.appendChild(p);
  }
  const rec = document.getElementById('wca-recent'); rec.textContent = '';
  for (const j of d.recent) {
    const tr = document.createElement('tr');
    for (const v of [j.startedAt.slice(0, 16).replace('T', ' '), j.scope === 'real' ? 'réel' : 'essai', j.username, `${j.cave} / ${j.stage}`, String(j.turns), _WCA_STATES[j.status] ?? j.status]) mbCell(tr, v);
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
  const r = await api('PUT', '/api/admin/caves', { waitMinutes: Object.fromEntries([...document.querySelectorAll('#wca-waits input')].map(i => [i.dataset.level, Number(i.value)])), staminaCost: Number(document.getElementById('wca-cost').value), stages });
  if (!r.ok) { adMessage('wca-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('wca-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderWildCaveAdmin(r.data);
});
