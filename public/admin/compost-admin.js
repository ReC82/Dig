/**
 * compost-admin.js — Carte « 🌱 Composteur et engrais » de la rubrique 🏡 Mon village → Cultures (#239) : recettes, minutes, effet et
 * plafond de l'engrais, stocks, journal. Utilise api(), adMessage(), mbCell(), vilRecipeText(), vilParseRecipe().
 */
'use strict';

const CMP_GLOBALS = ['boostPct', 'maxOwned'];
const _cmpZone = typeof admZone === 'function' ? admZone(document.getElementById('cmp-card')) : null;   // saisie protégée (#61)

async function compostAdminLoad() {
  if (!document.getElementById('cmp-rows')) return;
  const r = await api('GET', '/api/admin/compost');
  if (!r.ok) { adMessage('cmp-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderCompostAdmin(r.data, !(_cmpZone && admZoneDirty(_cmpZone)));
}

function renderCompostAdmin(d, form = true) {
  const name = id => d.recipes.find(r => r.id === id)?.name ?? id, utc = ms => ms ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') : '—';
  document.getElementById('cmp-status').textContent = `Drapeau « compost » : ${String(d.feature).toUpperCase()} (🧪 Avant-premières ; OFF = ni compostage ni engrais, lots et stocks conservés). Composteurs : ${d.stats.buildings} · engrais récupérés : ${d.stats.made} · utilisés : ${d.stats.used} · en stock : ${d.stats.stock}.`;
  document.getElementById('cmp-ingredients').textContent = d.ingredients.map(i => i.id).join(', ') + '.';
  if (form) {
    for (const k of CMP_GLOBALS) document.getElementById(`cmp-${k}`).value = String(d.settings[k]);
    const tb = document.getElementById('cmp-rows');
    tb.textContent = '';
    for (const r of d.recipes) {
      const s = d.settings.recipes[r.id], tr = document.createElement('tr');
      tr.dataset.recipe = r.id;
      mbCell(tr, r.name);
      const input = (type, cls, label, width) => {
        const i = document.createElement('input'), td = document.createElement('td');
        i.type = type; i.className = cls; if (width) i.style.width = width; i.setAttribute('aria-label', `${r.name} : ${label}`);
        td.appendChild(i); tr.appendChild(td); return i;
      };
      const min = input('number', 'cmp-min', 'minutes', '5em'); min.min = '1'; min.max = '1440'; min.value = String(s.minutes);
      const out = input('number', 'cmp-out', 'engrais par lot', '4em'); out.min = '1'; out.max = '10'; out.value = String(s.output);
      input('text', 'cmp-recipe', 'ingrédients', '16em').value = vilRecipeText({ materials: s.materials }).replace('coins=0; ', '');
      input('checkbox', 'cmp-on', 'recette ouverte').checked = s.enabled;
      tb.appendChild(tr);
    }
    if (_cmpZone) admZoneClean(_cmpZone);
  }
  const tb = document.getElementById('cmp-recent');
  tb.textContent = '';
  for (const r of d.recent) {
    const tr = document.createElement('tr');
    for (const c of [utc(r.startedAt), r.username, name(r.recipe), vilRecipeText({ materials: r.cost || {} }).replace('coins=0; ', ''), `×${r.qty}`, utc(r.readyAt), utc(r.collectedAt)]) mbCell(tr, c);
    tb.appendChild(tr);
  }
}

document.getElementById('cmp-save')?.addEventListener('click', async () => {
  const body = { recipes: {} };
  try {
    for (const k of CMP_GLOBALS) body[k] = Number(document.getElementById(`cmp-${k}`).value);
    for (const tr of document.querySelectorAll('#cmp-rows tr')) {
      const { materials = {}, ...money } = vilParseRecipe(tr.querySelector('.cmp-recipe').value);
      if (Object.values(money).some(v => v)) throw new Error('Un compost ne coûte ni pièces, ni gemmes, ni fragments.');
      body.recipes[tr.dataset.recipe] = { minutes: Number(tr.querySelector('.cmp-min').value), output: Number(tr.querySelector('.cmp-out').value), enabled: tr.querySelector('.cmp-on').checked, materials };
    }
  } catch (e) { adMessage('cmp-msg', e.message, false); return; }
  const r = await api('PUT', '/api/admin/compost', body);
  if (!r.ok) { adMessage('cmp-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('cmp-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderCompostAdmin(r.data);
});
