/**
 * chest-keys-admin.js — Carte « 🗝️ Atelier d'artisanat » de 🏡 Mon village → Niveaux & forge (#182) : ingrédients, durée, limites,
 * accélération, kit de recette et journal des ouvertures. Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _ckyZone = typeof admZone === 'function' ? admZone(document.getElementById('cky-card')) : null;   // saisie protégée (#61)
const _CKY_STATES = { crafting: 'en cours', ready: 'prêt', collected: 'récupéré' };

async function chestKeysAdminLoad() {
  if (!document.getElementById('cky-rows')) return;
  const r = await api('GET', '/api/admin/chest-keys');
  if (!r.ok) { adMessage('cky-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderChestKeysAdmin(r.data, !(_ckyZone && admZoneDirty(_ckyZone)));
}

function renderChestKeysAdmin(d, form = true) {
  const name = id => d.materials[id] ?? d.items.find(i => i.id === id)?.name ?? id;
  const list = o => Object.entries(o).filter(([, n]) => n > 0).map(([k, n]) => `${name(k)} ×${n}`).join(', ');
  const real = d.stats.map(s => `${name(s.item)} : ${s.n} ${s.kind === 'use' ? 'utilisée(s)' : 'fabriquée(s)'}, ${s.players} joueur(s)`).join(' ; ');
  document.getElementById('cky-status').textContent = `Drapeau « chest_keys » : ${String(d.feature).toUpperCase()}${d.feature === 'public' ? ' — réel' : ' — ingrédients et clés de test, ouverture simulée'}.${real ? ` Réel : ${real}.` : ''}`;
  if (form) {
    document.getElementById('cky-max').value = String(d.settings.maxQty);
    document.getElementById('cky-owned').value = String(d.settings.maxOwned);
    document.getElementById('cky-speed').value = String(d.settings.speed);
    const tb = document.getElementById('cky-rows');
    tb.textContent = '';
    for (const r of d.items) {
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
      const on = input('checkbox', 'enabled', s.enabled); on.setAttribute('aria-label', `${r.name} : ouverte`); cell(on);
      tb.appendChild(tr);
    }
    if (_ckyZone) admZoneClean(_ckyZone);
  }
  const box = document.getElementById('cky-accounts');
  box.textContent = d.accounts.length ? '' : 'Aucun compte listé (🧪 Avant-premières → chest_keys).';
  for (const a of d.accounts) {
    const p = document.createElement('p');
    p.textContent = `${a.username} : ${list(a.stock) || 'stock de test vide'} · ${list(a.keys) || 'aucune clé'} `;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-secondary'; b.textContent = '🎁 Donner un kit de recette'; b.title = list(d.kit);
    b.disabled = !a.sandbox;
    b.addEventListener('click', async () => {
      b.disabled = true;
      const r = await api('POST', '/api/admin/chest-keys/kit', { userId: a.id });
      adMessage('cky-msg', r.ok ? `Kit donné à ${a.username} (stock de test).` : r.data?.error || 'Erreur.', r.ok);
      if (r.ok) renderChestKeysAdmin(r.data, false); else b.disabled = false;
    });
    p.appendChild(b); box.appendChild(p);
  }
  const rec = document.getElementById('cky-recent');
  rec.textContent = '';
  for (const j of d.recent) {
    const tr = document.createElement('tr');
    for (const v of [j.startedAt.slice(0, 16).replace('T', ' '), j.scope === 'real' ? 'réel' : 'test', j.username, `${name(j.item)} ×${j.qty}`, list(j.cost), `v${j.version}`, _CKY_STATES[j.state] ?? j.state]) mbCell(tr, v);
    rec.appendChild(tr);
  }
  const uses = document.getElementById('cky-uses');
  uses.textContent = '';
  for (const u of d.uses) {
    const tr = document.createElement('tr');
    for (const v of [u.at, u.scope === 'real' ? 'réel' : 'test (simulée)', u.username, name(u.item), `n° ${u.seq}, ${u.depth} m`]) mbCell(tr, v);
    uses.appendChild(tr);
  }
}

document.getElementById('cky-save')?.addEventListener('click', async () => {
  const recipes = {};
  for (const tr of document.querySelectorAll('#cky-rows tr')) {
    const x = { materials: {} };
    for (const i of tr.querySelectorAll('input')) {
      if (i.dataset.k === 'material') x.materials[i.dataset.material] = Number(i.value);
      else x[i.dataset.k] = i.type === 'checkbox' ? i.checked : Number(i.value);
    }
    recipes[tr.dataset.recipe] = x;
  }
  const r = await api('PUT', '/api/admin/chest-keys', { maxQty: Number(document.getElementById('cky-max').value), maxOwned: Number(document.getElementById('cky-owned').value), speed: Number(document.getElementById('cky-speed').value), recipes });
  if (!r.ok) { adMessage('cky-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('cky-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderChestKeysAdmin(r.data);
});
