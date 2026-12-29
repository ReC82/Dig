/**
 * challenges-admin.js — Rubrique « 🧩 Épreuves » (#159) : barème, suivi et solutions de Résonance des filons.
 * Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _filZone = typeof admZone === 'function' ? admZone(document.getElementById('fil-card')) : null;   // saisie protégée (#61)
const _FIL_ITEMS = { bois: 'Bois', pierre: 'Pierre', herbes: 'Herbes', baies: 'Baies', rune: 'Rune commune' };
const _FIL_SPECS = { initiation: 'Initiation', facile: 'Facile', moyen: 'Moyen', avance: 'Avancé', expert: 'Expert' };

async function filonsAdminLoad() {
  const r = await api('GET', '/api/admin/challenges/filons');
  if (!r.ok) { adMessage('fil-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderFilonsAdmin(r.data, !(_filZone && admZoneDirty(_filZone)));
}

function renderFilonsAdmin(d, form = true) {
  const $ = id => document.getElementById(id), make = (tag, text) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; };
  $('fil-status').textContent = `Drapeau « filons » : ${String(d.feature).toUpperCase()} — ${d.players} joueur(s) ont commencé.`;
  const lines = [...d.levels.map((l, i) => ({ ...l, label: `Niveau ${i + 1}`, reward: d.settings.levels[i] })), { ...d.daily, label: `Filon du jour (${d.daily.slot.slice(2)})`, reward: d.settings.daily.reward }];
  if (form) {
    $('fil-head').textContent = ''; for (const h of ['Grille', 'Difficulté', ...d.rewardItems.map(k => _FIL_ITEMS[k] || k), 'En cours', 'Réussites', 'Rejouées']) $('fil-head').appendChild(make('th', h));
    $('fil-rows').textContent = ''; $('fil-daily').checked = d.settings.daily.enabled;
    for (const l of lines) {
      const tr = make('tr'); mbCell(tr, l.label); mbCell(tr, `${_FIL_SPECS[l.spec] || l.spec} ${l.size} × ${l.size}`);
      for (const k of d.rewardItems) {
        const td = make('td'), i = make('input'); i.type = 'number'; i.min = '0'; i.max = String(d.maxQty[k]); i.step = '1'; i.value = String(l.reward[k] ?? 0); i.dataset.k = k; i.style.width = '5em'; i.setAttribute('aria-label', `${l.label} : ${_FIL_ITEMS[k] || k}`);
        td.appendChild(i); tr.appendChild(td);
      }
      for (const v of [l.started, l.solved, l.replays]) mbCell(tr, String(v));
      $('fil-rows').appendChild(tr);
    }
    if (_filZone) admZoneClean(_filZone);
  }
  $('fil-solutions').textContent = '';
  for (const l of lines) {
    const box = make('div'), pre = make('pre', Array.from({ length: l.size }, (_, r) => `${l.solution.slice(r * l.size, r * l.size + l.size).join(' ')}  = ${l.rows[r]}`).join('\n')); pre.style.margin = '4px 0'; box.append(make('strong', l.label), pre); $('fil-solutions').appendChild(box);
  }
  $('fil-days').textContent = '';
  for (const x of d.days) { const tr = make('tr'); for (const v of [x.day, _FIL_SPECS[x.spec] || x.spec, x.source === 'generated' ? 'générée' : 'secours', String(x.solved)]) mbCell(tr, v); $('fil-days').appendChild(tr); }
}

document.getElementById('fil-save')?.addEventListener('click', async () => {
  const rows = [...document.querySelectorAll('#fil-rows tr')].map(tr => Object.fromEntries([...tr.querySelectorAll('[data-k]')].map(i => [i.dataset.k, Number(i.value)])));
  const r = await api('PUT', '/api/admin/challenges/filons', { levels: rows.slice(0, -1), daily: { enabled: document.getElementById('fil-daily').checked, reward: rows[rows.length - 1] } });
  if (!r.ok) { adMessage('fil-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('fil-msg', r.data.changed ? 'Barème enregistré.' : 'Aucun changement.', true);
  renderFilonsAdmin(r.data);
});
