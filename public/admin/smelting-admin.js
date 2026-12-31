/**
 * smelting-admin.js — Carte « 🔥 Fonte (Fonderie, ou Forge) » de 🏡 Mon village → Niveaux & forge (#181, #203) : ingrédients, durée, taille des
 * lots, accélération et kit de recette. Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _smtZone = typeof admZone === 'function' ? admZone(document.getElementById('smt-card')) : null;   // saisie protégée (#61)
const _SMT_STATES = { melting: 'en cours', ready: 'à récupérer', collected: 'récupéré' };

async function smeltingAdminLoad() {
  if (!document.getElementById('smt-rows')) return;
  const r = await api('GET', '/api/admin/smelting');
  if (!r.ok) { adMessage('smt-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderSmeltingAdmin(r.data, !(_smtZone && admZoneDirty(_smtZone)));
}

function renderSmeltingAdmin(d, form = true) {
  const name = id => d.materials[id] ?? id;
  const list = o => Object.entries(o).filter(([, n]) => n > 0).map(([k, n]) => `${name(k)} ×${n}`).join(', ');
  const real = d.stats.map(s => `${name(s.output)} : ${s.produced} sortis sur ${s.launched} lancés, ${s.players} joueur(s)`).join(' ; ') + (d.waiting ? ` ; ${d.waiting} en stock de sortie` : '');
  document.getElementById('smt-status').textContent = `Drapeau « smelting » : ${String(d.feature).toUpperCase()}${d.feature === 'public' ? ' — inventaire réel' : ' — minerais et lingots de test seulement'}.${real ? ` Réel : ${real}.` : ''}`;
  if (form) {
    document.getElementById('smt-max').value = String(d.settings.maxQty);
    document.getElementById('smt-speed').value = String(d.settings.speed);
    const tb = document.getElementById('smt-rows');
    tb.textContent = '';
    for (const r of d.recipes) {
      const s = d.settings.recipes[r.id], tr = document.createElement('tr');
      tr.dataset.recipe = r.id;
      const input = (type, k, value, [min, max] = []) => {
        const i = document.createElement('input'); i.type = type; i.dataset.k = k;
        if (type === 'number') { i.min = String(min); i.max = String(max); i.style.width = '5.5em'; i.value = String(value); } else i.checked = value;
        return i;
      };
      const cell = (...els) => { const td = document.createElement('td'); td.append(...els); tr.appendChild(td); };
      const img = document.createElement('img'); img.src = r.image; img.alt = ''; img.width = 32; img.height = 32; img.style.verticalAlign = 'middle';
      cell(img, ` ${r.name}`);
      cell(...Object.entries(s.materials).map(([m, q]) => {
        const l = document.createElement('label'); l.style.cssText = 'display:inline-block;margin-right:12px';
        const i = input('number', 'material', q, d.limits.material); i.dataset.material = m;
        l.append(`${name(m)} `, i); return l;
      }));
      const min = input('number', 'minutes', s.minutes, d.limits.minutes); min.setAttribute('aria-label', `${r.name} : minutes`); cell(min);
      const lv = input('number', 'level', s.level, d.limits.level); lv.setAttribute('aria-label', `${r.name} : niveau de Fonderie`); cell(lv);
      const on = input('checkbox', 'enabled', s.enabled); on.setAttribute('aria-label', `${r.name} : ouverte`); cell(on);
      tb.appendChild(tr);
    }
    if (_smtZone) admZoneClean(_smtZone);
  }
  const box = document.getElementById('smt-accounts');
  box.textContent = d.accounts.length ? '' : 'Aucun compte listé (🧪 Avant-premières → smelting).';
  for (const a of d.accounts) {
    const p = document.createElement('p');
    p.textContent = `${a.username} : ${list(a.stock) || 'stock de test vide'} `;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-secondary'; b.textContent = '🎁 Donner un kit de recette'; b.title = list(d.kit);
    b.disabled = !a.sandbox;
    b.addEventListener('click', async () => {
      b.disabled = true;
      const r = await api('POST', '/api/admin/smelting/kit', { userId: a.id });
      adMessage('smt-msg', r.ok ? `Kit donné à ${a.username} (stock de test).` : r.data?.error || 'Erreur.', r.ok);
      if (r.ok) renderSmeltingAdmin(r.data, false); else b.disabled = false;
    });
    p.appendChild(b); box.appendChild(p);
  }
  const rec = document.getElementById('smt-recent');
  rec.textContent = '';
  for (const j of d.recent) {
    const tr = document.createElement('tr');
    for (const v of [j.startedAt.slice(0, 16).replace('T', ' '), j.scope === 'real' ? 'réel' : 'test', j.username, `${name(j.output)} ${j.made}/${j.qty}`, list(j.cost), `v${j.version}`, _SMT_STATES[j.state] ?? j.state]) mbCell(tr, v);
    rec.appendChild(tr);
  }
}

document.getElementById('smt-save')?.addEventListener('click', async () => {
  const recipes = {};
  for (const tr of document.querySelectorAll('#smt-rows tr')) {
    const x = { materials: {} };
    for (const i of tr.querySelectorAll('input')) {
      if (i.dataset.k === 'material') x.materials[i.dataset.material] = Number(i.value);
      else x[i.dataset.k] = i.type === 'checkbox' ? i.checked : Number(i.value);
    }
    recipes[tr.dataset.recipe] = x;
  }
  const r = await api('PUT', '/api/admin/smelting', { maxQty: Number(document.getElementById('smt-max').value), speed: Number(document.getElementById('smt-speed').value), recipes });
  if (!r.ok) { adMessage('smt-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('smt-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderSmeltingAdmin(r.data);
});
