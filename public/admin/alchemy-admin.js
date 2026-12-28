/**
 * alchemy-admin.js — Carte « ⚗️ Alchimie » de la rubrique 🏡 Mon village (#169) : recettes, minutes et ouverture des
 * catalyseurs d'éclosion, stocks, journal. Utilise api(), adMessage(), mbCell(), vilRecipeText(), vilParseRecipe().
 */
'use strict';

const _alcZone = typeof admZone === 'function' ? admZone(document.getElementById('alc-card')) : null;   // saisie protégée (#61)

async function alchemyAdminLoad() {
  if (!document.getElementById('alc-rows')) return;
  const r = await api('GET', '/api/admin/alchemy');
  if (!r.ok) { adMessage('alc-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderAlchemyAdmin(r.data, !(_alcZone && admZoneDirty(_alcZone)));
}

function renderAlchemyAdmin(d, form = true) {
  const name = id => d.items.find(i => i.id === id)?.names.fr ?? id;
  const n = (item, kind) => d.stats.moves.find(m => m.item === item && m.kind === kind)?.n ?? 0;
  document.getElementById('alc-status').textContent = `Drapeau « alchemy » : ${String(d.feature).toUpperCase()} (🧪 Avant-premières ; OFF = ni fabrication ni utilisation, ateliers et stocks conservés). Ateliers construits : ${d.stats.buildings}.`;
  const prop = document.getElementById('alc-prop');
  prop.textContent = d.proportional ? '✅ Coût strictement proportionnel aux minutes retirées.' : '⚠️ Le coût par minute n\'est pas le même pour tous les catalyseurs : l\'un d\'eux est plus avantageux.';
  prop.style.color = d.proportional ? '' : '#ffb74d';
  if (form) {
    document.getElementById('alc-max').value = String(d.settings.maxCraft);
    const tb = document.getElementById('alc-rows');
    tb.textContent = '';
    for (const it of d.items) {
      const s = d.settings.recipes[it.id];
      const tr = document.createElement('tr');
      tr.dataset.item = it.id;
      const cell = (...els) => { const td = document.createElement('td'); td.append(...els); tr.appendChild(td); };
      const input = (type, cls, label) => { const i = document.createElement('input'); i.type = type; i.className = cls; i.setAttribute('aria-label', `${it.names.fr} : ${label}`); return i; };
      const img = document.createElement('img');
      img.src = it.image; img.alt = ''; img.width = 32; img.height = 32; img.style.verticalAlign = 'middle';
      cell(img, ` ${it.names.fr}`);
      const min = input('number', 'alc-min', 'minutes'); min.min = '1'; min.max = '1440'; min.style.width = '5em'; min.value = String(s.minutes);
      cell(min);
      const rec = input('text', 'alc-recipe', 'recette'); rec.style.width = '18em'; rec.value = vilRecipeText(s.recipe);
      cell(rec);
      const nat = input('text', 'alc-natural', 'recette naturelle'); nat.style.width = '18em'; nat.value = s.natural ? vilRecipeText(s.natural) : '';   // #188
      cell(nat);
      const on = input('checkbox', 'alc-on', 'fabrication ouverte'); on.checked = s.enabled;
      cell(on);
      tr.appendChild(document.createElement('td')).className = 'alc-stats';
      tb.appendChild(tr);
    }
    if (_alcZone) admZoneClean(_alcZone);
  }
  for (const tr of document.querySelectorAll('#alc-rows tr')) {
    const id = tr.dataset.item;
    tr.querySelector('.alc-stats').textContent = `${n(id, 'craft')} / ${n(id, 'use')} / ${d.stats.stock.find(s => s.item === id)?.n ?? 0}`;
  }
  const fill = (id, rows) => {
    const tb = document.getElementById(id);
    tb.textContent = '';
    for (const cells of rows) { const tr = document.createElement('tr'); for (const c of cells) mbCell(tr, c); tb.appendChild(tr); }
  };
  const min = ms => `${Math.round(ms / 60000)} min`;
  const det = r => r.kind === 'craft' ? (r.details?.cost ? vilRecipeText(r.details.cost) : '')
    : (r.details ? `reste ${min(r.details.beforeMs)} → ${min(r.details.afterMs)}${r.details.lostMs ? ` (perdu ${min(r.details.lostMs)})` : ''}` : '');
  fill('alc-recent', d.recent.map(r => [r.at, r.scope === 'real' ? 'réel' : 'test', r.username, r.kind === 'craft' ? 'fabrication' : 'utilisation', `${name(r.item)} ${r.delta > 0 ? '+' : ''}${r.delta} → ${r.qtyAfter}`, det(r)]));
  fill('alc-audit', d.audit.map(a => [a.created_at, a.action, (a.details || '').slice(0, 500), a.actor || '']));
}

document.getElementById('alc-save')?.addEventListener('click', async () => {
  const recipes = {};
  try {
    for (const tr of document.querySelectorAll('#alc-rows tr')) {
      recipes[tr.dataset.item] = { minutes: Number(tr.querySelector('.alc-min').value), enabled: tr.querySelector('.alc-on').checked,
        recipe: vilParseRecipe(tr.querySelector('.alc-recipe').value),
        natural: tr.querySelector('.alc-natural').value.trim() ? vilParseRecipe(tr.querySelector('.alc-natural').value) : null };
    }
  } catch (e) { adMessage('alc-msg', e.message, false); return; }
  const r = await api('PUT', '/api/admin/alchemy', { maxCraft: Number(document.getElementById('alc-max').value), recipes });
  if (!r.ok) { adMessage('alc-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('alc-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderAlchemyAdmin(r.data);
});
