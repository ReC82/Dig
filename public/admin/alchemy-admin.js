/**
 * alchemy-admin.js — Carte « ⚗️ Alchimie » de la rubrique 🏡 Mon village (#169) : recettes, minutes et ouverture des
 * catalyseurs d'éclosion, stocks, journal ; carte « 🧪 potions de Rage » (#228). Utilise api(), adMessage(), mbCell(), vilRecipeText(), vilParseRecipe().
 */
'use strict';

const _alcZone = typeof admZone === 'function' ? admZone(document.getElementById('alc-card')) : null;   // saisie protégée (#61)

async function alchemyAdminLoad() {
  potionAdminLoad();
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
      const gro = input('text', 'alc-grown', 'recette cultivée'); gro.style.width = '18em'; gro.value = s.grown ? vilRecipeText(s.grown) : '';   // #240
      const orc = input('text', 'alc-orchard', 'recette du verger'); orc.style.width = '18em'; orc.value = s.orchard ? vilRecipeText(s.orchard) : '';   // #241
      cell(gro);
      cell(orc);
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
        natural: tr.querySelector('.alc-natural').value.trim() ? vilParseRecipe(tr.querySelector('.alc-natural').value) : null,
        grown: tr.querySelector('.alc-grown').value.trim() ? vilParseRecipe(tr.querySelector('.alc-grown').value) : null,
        orchard: tr.querySelector('.alc-orchard').value.trim() ? vilParseRecipe(tr.querySelector('.alc-orchard').value) : null };
    }
  } catch (e) { adMessage('alc-msg', e.message, false); return; }
  const r = await api('PUT', '/api/admin/alchemy', { maxCraft: Number(document.getElementById('alc-max').value), recipes });
  if (!r.ok) { adMessage('alc-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('alc-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderAlchemyAdmin(r.data);
});

// ── Potions de Rage fabriquées (#228) ───────────────────────────────────────────
const _potZone = typeof admZone === 'function' ? admZone(document.getElementById('pot-card')) : null;
const POT_GLOBALS = ['maxQty', 'maxOwned', 'dailyMax'], POT_FORCE = ['damage', 'secs', 'minDepth'];   // Potion de Force (#242) ; Dextérité (#275) : durée seule

async function potionAdminLoad() {
  if (!document.getElementById('pot-rows')) return;
  const r = await api('GET', '/api/admin/potions');
  if (!r.ok) { adMessage('pot-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderPotionAdmin(r.data, !(_potZone && admZoneDirty(_potZone)));
}

function renderPotionAdmin(d, form = true) {
  const name = id => d.potions.find(p => p.id === id)?.name ?? id, utc = ms => ms ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') : '—';
  document.getElementById('pot-status').textContent = `Drapeaux « rage » : ${String(d.feature.rage).toUpperCase()} · « rage_potions » : ${String(d.feature.potions).toUpperCase()} · « force_potion » : ${String(d.feature.force).toUpperCase()} · « dexterity_potion » : ${String(d.feature.dexterity).toUpperCase()} (🧪 Avant-premières ; OFF = ni fabrication ni utilisation, lots et potions conservés).`;
  document.getElementById('pot-ingredients').textContent = d.ingredients.map(i => i.id).join(', ') + '.';
  if (form) {
    for (const k of POT_GLOBALS) document.getElementById(`pot-${k}`).value = String(d.settings[k]);
    for (const k of POT_FORCE) document.getElementById(`pot-force-${k}`).value = String(d.settings.force[k]);
    document.getElementById('pot-dexterity-secs').value = String(d.settings.dexterity.secs);
    const tb = document.getElementById('pot-rows');
    tb.textContent = '';
    for (const p of d.potions) {
      const s = d.settings.recipes[p.id], tr = document.createElement('tr');
      tr.dataset.item = p.id;
      mbCell(tr, p.name);
      const input = (type, cls, label, width) => {
        const i = document.createElement('input'), td = document.createElement('td');
        i.type = type; i.className = cls; if (width) i.style.width = width; i.setAttribute('aria-label', `${p.name} : ${label}`);
        td.appendChild(i); tr.appendChild(td); return i;
      };
      const min = input('number', 'pot-min', 'minutes', '5em'); min.min = '1'; min.max = '1440'; min.value = String(s.minutes);
      input('text', 'pot-recipe', 'recette', '18em').value = vilRecipeText({ materials: s.materials }).replace('coins=0; ', '');
      input('checkbox', 'pot-on', 'fabrication ouverte').checked = s.enabled;
      tr.appendChild(document.createElement('td')).className = 'pot-stats';
      tb.appendChild(tr);
    }
    if (_potZone) admZoneClean(_potZone);
  }
  for (const tr of document.querySelectorAll('#pot-rows tr')) {
    const s = d.stats.find(x => x.item === tr.dataset.item);
    tr.querySelector('.pot-stats').textContent = `${s?.made ?? 0} / ${s?.players ?? 0} / ${s?.running ?? 0}`;
  }
  const tb = document.getElementById('pot-recent');
  tb.textContent = '';
  for (const r of d.recent) {
    const tr = document.createElement('tr');
    for (const c of [utc(r.startedAt), r.username, `${name(r.item)} ×${r.qty}`, vilRecipeText({ materials: r.cost || {} }).replace('coins=0; ', ''), utc(r.readyAt), utc(r.collectedAt)]) mbCell(tr, c);
    tb.appendChild(tr);
  }
}

document.getElementById('pot-save')?.addEventListener('click', async () => {
  const body = { recipes: {}, force: {} };
  try {
    for (const k of POT_GLOBALS) body[k] = Number(document.getElementById(`pot-${k}`).value);
    for (const k of POT_FORCE) body.force[k] = Number(document.getElementById(`pot-force-${k}`).value);
    body.dexterity = { secs: Number(document.getElementById('pot-dexterity-secs').value) };
    for (const tr of document.querySelectorAll('#pot-rows tr')) {
      const { materials = {}, ...money } = vilParseRecipe(tr.querySelector('.pot-recipe').value);
      if (Object.values(money).some(v => v)) throw new Error('Une potion ne coûte ni pièces, ni gemmes, ni fragments.');
      body.recipes[tr.dataset.item] = { minutes: Number(tr.querySelector('.pot-min').value), enabled: tr.querySelector('.pot-on').checked, materials };
    }
  } catch (e) { adMessage('pot-msg', e.message, false); return; }
  const r = await api('PUT', '/api/admin/potions', body);
  if (!r.ok) { adMessage('pot-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('pot-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderPotionAdmin(r.data);
});
