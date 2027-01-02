/**
 * magic-admin.js — Carte « ✨ Magie du mineur » de la rubrique 🏡 Mon village (#263) : barème du prototype et derniers sorts.
 * Utilise api(), adMessage(), mbCell(), vilRecipeText(), vilParseRecipe().
 */
'use strict';

const _mgcZone = typeof admZone === 'function' ? admZone(document.getElementById('mgc-card')) : null;   // saisie protégée (#61)

async function magicAdminLoad() {
  if (!document.getElementById('mgc-fields')) return;
  const r = await api('GET', '/api/admin/magic');
  if (!r.ok) { adMessage('mgc-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderMagicAdmin(r.data, !(_mgcZone && admZoneDirty(_mgcZone)));
}

function renderMagicAdmin(d, form = true) {
  document.getElementById('mgc-status').textContent = `Drapeau « mining_magic » : ${String(d.feature).toUpperCase()} · fragments trouvés : ${d.stats.found} · sorts appris : ${d.stats.learned} · mana en réserve : ${d.stats.mana} · sorts lancés : ${d.stats.casts} (${d.stats.kills} blocs finis)`;
  if (form) {
    const box = document.getElementById('mgc-fields'); box.textContent = '';
    const add = (id, label, value, attrs) => { const l = document.createElement('label'), i = document.createElement('input'); l.append(label, document.createElement('br'), i); i.id = `mgc-${id}`; Object.assign(i, attrs); i.value = String(value); box.appendChild(l); };
    for (const [k, [min, max]] of Object.entries(d.limits)) { add(k, d.labels[k], d.settings[k], { type: 'number', min: String(min), max: String(max), step: d.decimals.includes(k) ? '0.01' : '1' }); document.getElementById(`mgc-${k}`).style.width = '7em'; }
    add('materials', 'Matériaux par lot', vilRecipeText({ materials: d.settings.materials }).replace('coins=0; ', ''), { type: 'text' });
    if (_mgcZone) admZoneClean(_mgcZone);
  }
  const tb = document.getElementById('mgc-recent'); tb.textContent = '';
  for (const r of d.recent) {
    const tr = document.createElement('tr');
    for (const c of [new Date(r.at).toISOString().slice(0, 19).replace('T', ' '), r.username, r.blockId, `${r.depth} m`, r.input === 'steps' ? '4 points' : 'tracé', `−${r.damage}${r.pct == null ? '' : ` (${r.pct} %, niv. ${r.level})`}`, `${r.hpBefore} → ${r.hpAfter}`, `−${r.mana}`]) mbCell(tr, c);
    tb.appendChild(tr);
  }
}

document.getElementById('mgc-save')?.addEventListener('click', async () => {
  const body = {};
  try {
    for (const i of document.querySelectorAll('#mgc-fields input[type=number]')) body[i.id.slice(4)] = i.value === '' ? null : Number(i.value);
    const { materials = {}, ...money } = vilParseRecipe(document.getElementById('mgc-materials').value);
    if (Object.values(money).some(v => v)) throw new Error('Les pièces ont leur propre champ ; ni gemmes ni fragments.');
    body.materials = materials;
  } catch (e) { adMessage('mgc-msg', e.message, false); return; }
  const r = await api('PUT', '/api/admin/magic', body);
  if (!r.ok) { adMessage('mgc-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('mgc-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderMagicAdmin(r.data);
});
