/**
 * lithomancy-admin.js — Carte « 💠 Sanctuaire de lithomancie » de 🏡 Mon village → Niveaux & forge (#183) : ingrédients, durée, limite,
 * accélération, kit de recette et journal des incantations. Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _litZone = typeof admZone === 'function' ? admZone(document.getElementById('lit-card')) : null;   // saisie protégée (#61)
const _LIT_STATES = { casting: 'en cours', ready: 'prête', collected: 'récupérée' };

async function lithomancyAdminLoad() {
  if (!document.getElementById('lit-rows')) return;
  const r = await api('GET', '/api/admin/lithomancy');
  if (!r.ok) { adMessage('lit-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderLithomancyAdmin(r.data, !(_litZone && admZoneDirty(_litZone)));
}

function renderLithomancyAdmin(d, form = true) {
  const name = id => d.materials[id] ?? d.items.find(i => i.id === id)?.name ?? id;
  const list = o => Object.entries(o).filter(([, n]) => n > 0).map(([k, n]) => `${name(k)} ×${n}`).join(', ');
  const real = d.stats.map(s => `${s.material} : ${s.launched} lancée(s), ${s.collected} récupérée(s), ${s.players} joueur(s)`).join(' ; ');
  document.getElementById('lit-status').textContent = `Drapeau « lithomancy » : ${String(d.feature).toUpperCase()}${d.feature === 'public' ? ' — réel' : ' — matériaux et pierres de test'}.${real ? ` Réel : ${real}.` : ''}`;
  if (form) {
    document.getElementById('lit-max').value = String(d.settings.maxQty);
    document.getElementById('lit-speed').value = String(d.settings.speed);
    const tb = document.getElementById('lit-rows');
    tb.textContent = '';
    for (const r of d.items) {
      const s = d.settings.recipes[r.material], tr = document.createElement('tr');
      tr.dataset.recipe = r.material;
      const input = (type, k, value, [min, max] = []) => {
        const i = document.createElement('input'); i.type = type; i.dataset.k = k;
        if (type === 'number') { i.min = String(min); i.max = String(max); i.style.width = '5.5em'; i.value = String(value); } else i.checked = value;
        return i;
      };
      const cell = (...els) => { const td = document.createElement('td'); td.append(...els); tr.appendChild(td); };
      const img = r.image ? document.createElement('img') : ''; if (img) { img.src = r.image; img.alt = ''; img.width = 32; img.height = 32; img.style.cssText = 'vertical-align:middle;object-fit:contain'; }
      cell(img, ` ${r.name} · ${r.rarity}`);
      cell(...Object.entries(s.materials).map(([m, q]) => {
        const l = document.createElement('label'); l.style.cssText = 'display:inline-block;margin-right:12px';
        const i = input('number', 'material', q, d.limits.material); i.dataset.material = m;
        l.append(`${name(m)} `, i); return l;
      }));
      const min = input('number', 'minutes', s.minutes, d.limits.minutes); min.setAttribute('aria-label', `${r.name} : minutes`); cell(min);
      const on = input('checkbox', 'enabled', s.enabled); on.setAttribute('aria-label', `${r.name} : ouverte`); cell(on);
      tb.appendChild(tr);
    }
    if (_litZone) admZoneClean(_litZone);
  }
  const box = document.getElementById('lit-accounts');
  box.textContent = d.accounts.length ? '' : 'Aucun compte listé (🧪 Avant-premières → lithomancy).';
  for (const a of d.accounts) {
    const p = document.createElement('p');
    p.textContent = `${a.username} : ${list(a.stock) || 'stock de test vide'} `;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn btn-secondary'; b.textContent = '🎁 Donner un kit de recette'; b.title = list(d.kit);
    b.disabled = !a.sandbox;
    b.addEventListener('click', async () => {
      b.disabled = true;
      const r = await api('POST', '/api/admin/lithomancy/kit', { userId: a.id });
      adMessage('lit-msg', r.ok ? `Kit donné à ${a.username} (stock de test).` : r.data?.error || 'Erreur.', r.ok);
      if (r.ok) renderLithomancyAdmin(r.data, false); else b.disabled = false;
    });
    p.appendChild(b); box.appendChild(p);
  }
  const rec = document.getElementById('lit-recent');
  rec.textContent = '';
  for (const j of d.recent) {
    const tr = document.createElement('tr');
    for (const v of [j.startedAt.slice(0, 16).replace('T', ' '), j.scope === 'real' ? 'réel' : 'test', j.username, `${name(j.item)} ×${j.qty}`, list(j.cost), `v${j.version}`, _LIT_STATES[j.state] ?? j.state]) mbCell(tr, v);
    rec.appendChild(tr);
  }
}

document.getElementById('lit-save')?.addEventListener('click', async () => {
  const recipes = {};
  for (const tr of document.querySelectorAll('#lit-rows tr')) {
    const x = { materials: {} };
    for (const i of tr.querySelectorAll('input')) {
      if (i.dataset.k === 'material') x.materials[i.dataset.material] = Number(i.value);
      else x[i.dataset.k] = i.type === 'checkbox' ? i.checked : Number(i.value);
    }
    recipes[tr.dataset.recipe] = x;
  }
  const r = await api('PUT', '/api/admin/lithomancy', { maxQty: Number(document.getElementById('lit-max').value), speed: Number(document.getElementById('lit-speed').value), recipes });
  if (!r.ok) { adMessage('lit-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('lit-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderLithomancyAdmin(r.data);
});
