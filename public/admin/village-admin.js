/**
 * village-admin.js — Carte « 🏡 Mon village » de la rubrique 🎅 Monuments (#136).
 * Réglages (géométrie verrouillée dès qu'un joueur possède un terrain, recettes du terrain et des extensions),
 * catalogue des bâtiments (bouton « Ajouter », une ligne = un type), dernières actions des joueurs, journal.
 * Recettes saisies en texte : « coins=5000; gems=0; fragments=0; pierre=40 ». Utilise api(), adMessage(), mbCell().
 */
'use strict';

let _vil = null;
const _vilZone = typeof admZone === 'function' ? admZone(document.getElementById('vil-card')) : null;

/** Recette → texte éditable. */
function vilRecipeText(r) {
  if (!r) return '';
  const parts = [`coins=${r.coins || 0}`];
  if (r.gems) parts.push(`gems=${r.gems}`);
  if (r.fragments) parts.push(`fragments=${r.fragments}`);
  for (const [k, v] of Object.entries(r.materials || {})) parts.push(`${k}=${v}`);
  return parts.join('; ');
}
/** Texte → recette (le serveur valide les valeurs et les matériaux). */
function vilParseRecipe(txt) {
  const out = { coins: 0, gems: 0, fragments: 0, materials: {} };
  for (const raw of String(txt || '').split(/[;,\n]/)) {
    const p = raw.trim();
    if (!p) continue;
    const m = /^([a-z_][a-z0-9_]*)\s*[=:]\s*(-?\d+)$/i.exec(p);
    if (!m) throw new Error(`Recette illisible : « ${p} » (attendu : nom=quantité).`);
    const k = m[1].toLowerCase(), n = Number(m[2]);
    if (k === 'coins' || k === 'pieces' || k === 'pièces') out.coins = n;
    else if (k === 'gems' || k === 'gemmes') out.gems = n;
    else if (k === 'fragments') out.fragments = n;
    else out.materials[k] = n;
  }
  return out;
}

async function villageAdminLoad({ force = false } = {}) {
  if (!document.getElementById('vil-card')) return;
  const r = await api('GET', '/api/admin/village');
  if (!r.ok) { adMessage('vil-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  if (!force && admZoneDirty(_vilZone)) { _vil = r.data; _vilInfo(r.data); return; }
  renderVillageAdmin(r.data);
}

function _vilInfo(d) {
  const st = d.stats;
  document.getElementById('vil-status').textContent = `Drapeau « village » : ${String(d.feature).toUpperCase()} · inventaire : ${String(d.inventory).toUpperCase()}`
    + ` (réel seulement si les deux sont PUBLIC). Villages réels : ${st.villages} (maison construite : ${st.withHouse}, maison à construire : ${st.houseRequired})`
    + ` · parcelles : ${st.parcels} · bâtiments : ${st.buildings.map(b => `${b.type} ${b.n}`).join(', ') || 'aucun'}`
    + `${d.geometryLocked ? ' · géométrie verrouillée' : ''}${d.settings.updatedBy ? ` · réglages modifiés par ${d.settings.updatedBy} (${d.settings.updatedAt} UTC)` : ''}.`;
  const rec = document.getElementById('vil-recent');
  rec.textContent = '';
  if (!d.recent.length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucune action.').colSpan = 6; rec.appendChild(tr); }
  for (const x of d.recent) {
    const tr = document.createElement('tr');
    mbCell(tr, x.at); mbCell(tr, x.scope === 'real' ? 'réelle' : 'TEST'); mbCell(tr, x.username); mbCell(tr, x.kind);
    mbCell(tr, JSON.stringify(x.payload)); mbCell(tr, x.cost ? vilRecipeText(x.cost) : 'gratuit');
    rec.appendChild(tr);
  }
  const au = document.getElementById('vil-audit');
  au.textContent = '';
  if (!d.audit.length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucun réglage modifié.').colSpan = 4; au.appendChild(tr); }
  for (const a of d.audit) {
    const tr = document.createElement('tr');
    mbCell(tr, a.createdAt); mbCell(tr, a.action); mbCell(tr, JSON.stringify(a.details).slice(0, 400)); mbCell(tr, a.actor || '');
    au.appendChild(tr);
  }
  document.getElementById('vil-mats').textContent = d.materials.map(m => `${m.id} (${m.name}, ${m.rarity}, ${m.minDepth} m)`).join(' · ');
}

function _vilOpt(sel, values, cur) {
  for (const v of values) { const o = document.createElement('option'); o.value = v; o.textContent = v; if (v === cur) o.selected = true; sel.appendChild(o); }
  return sel;
}
function _vilInput(type, value, attrs = {}) {
  const i = document.createElement('input');
  i.type = type; i.value = value ?? '';
  for (const [k, v] of Object.entries(attrs)) i.setAttribute(k, v);
  return i;
}

function _vilCatRow(c, d, isNew = false) {
  const tr = document.createElement('tr');
  tr.dataset.id = c.id || '';
  const td = () => { const x = document.createElement('td'); tr.appendChild(x); return x; };
  const idTd = td();
  if (isNew) idTd.appendChild(_vilInput('text', '', { class: 'vil-id', placeholder: 'ex. puits', style: 'width:7em' }));
  else idTd.textContent = c.id;
  const names = td();
  for (const l of ['fr', 'en', 'nl', 'es']) names.appendChild(_vilInput('text', c.names?.[l] || '', { class: `vil-n-${l}`, placeholder: l.toUpperCase(), style: 'width:9em;display:block;margin:1px 0' }));
  _vilOpt(td().appendChild(document.createElement('select')), d.kinds, c.kind || 'decoration').className = 'vil-kind';
  const fp = td();
  fp.appendChild(_vilInput('number', c.w ?? 2, { class: 'vil-w', min: 1, max: 8, style: 'width:3.5em' }));
  fp.appendChild(document.createTextNode('×'));
  fp.appendChild(_vilInput('number', c.h ?? 2, { class: 'vil-h', min: 1, max: 8, style: 'width:3.5em' }));
  td().appendChild(_vilInput('number', c.maxCount ?? 0, { class: 'vil-max', min: 0, max: 99, style: 'width:4em', title: '0 = illimité' }));
  _vilOpt(td().appendChild(document.createElement('select')), d.statuses, c.status || 'hidden').className = 'vil-status';
  td().appendChild(_vilInput('number', c.sort ?? 100, { class: 'vil-sort', min: 0, max: 9999, style: 'width:4.5em' }));
  const ic = td();
  ic.appendChild(_vilInput('text', c.icon || '🏗️', { class: 'vil-icon', style: 'width:3em' }));
  ic.appendChild(_vilInput('color', c.color || '#888888', { class: 'vil-color' }));
  td().appendChild(_vilInput('text', vilRecipeText(c.recipe || { coins: 0 }), { class: 'vil-recipe', style: 'width:18em' }));
  td().textContent = isNew ? '—' : String((d.stats.buildings.find(b => b.type === c.id) || { n: 0 }).n);
  const act = td();
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn btn-primary btn-sm'; b.textContent = isNew ? 'Créer' : 'Enregistrer';
  b.addEventListener('click', () => villageAdminSaveRow(tr, isNew));
  act.appendChild(b);
  return tr;
}

function renderVillageAdmin(d) {
  _vil = d;
  _vilInfo(d);
  const s = d.settings;
  document.getElementById('vil-psize').value = s.parcelSize;
  document.getElementById('vil-grid').value = s.gridParcels;
  document.getElementById('vil-psize').disabled = d.geometryLocked;
  document.getElementById('vil-grid').disabled = d.geometryLocked;
  document.getElementById('vil-maxp').value = s.maxParcels;
  document.getElementById('vil-growth').value = s.parcelGrowth;
  document.getElementById('vil-lp').value = s.longPressMs;
  document.getElementById('vil-land').value = vilRecipeText(s.landRecipe);
  document.getElementById('vil-parcel').value = vilRecipeText(s.parcelRecipe);
  const body = document.getElementById('vil-cat');
  body.textContent = '';
  for (const c of d.catalog) body.appendChild(_vilCatRow(c, d));
  if (typeof admZoneClean === 'function') admZoneClean(document.getElementById('vil-card'));
}

async function villageAdminSave() {
  if (!_vil) return;
  let body;
  try {
    body = {
      maxParcels: Number(document.getElementById('vil-maxp').value),
      parcelGrowth: Number(document.getElementById('vil-growth').value),
      longPressMs: Number(document.getElementById('vil-lp').value),
      landRecipe: vilParseRecipe(document.getElementById('vil-land').value),
      parcelRecipe: vilParseRecipe(document.getElementById('vil-parcel').value),
    };
    if (!_vil.geometryLocked) {
      body.parcelSize = Number(document.getElementById('vil-psize').value);
      body.gridParcels = Number(document.getElementById('vil-grid').value);
    }
  } catch (e) { adMessage('vil-msg', e.message, false); return; }
  const btn = document.getElementById('vil-save');
  btn.disabled = true;
  try {
    const r = await api('PUT', '/api/admin/village', body);
    if (!r.ok) { adMessage('vil-msg', r.data?.error || 'Enregistrement refusé.', false); return; }
    renderVillageAdmin(r.data);
    adMessage('vil-msg', r.data.changed ? 'Réglages enregistrés (journalisés) : ils s\'appliquent aux prochains achats.' : 'Aucun changement.', true);
  } finally { btn.disabled = false; }
}

async function villageAdminSaveRow(tr, isNew) {
  const q = sel => tr.querySelector(sel);
  const id = isNew ? q('.vil-id').value.trim() : tr.dataset.id;
  let body;
  try {
    body = {
      names: { fr: q('.vil-n-fr').value, en: q('.vil-n-en').value, nl: q('.vil-n-nl').value, es: q('.vil-n-es').value },
      kind: q('.vil-kind').value, w: Number(q('.vil-w').value), h: Number(q('.vil-h').value), maxCount: Number(q('.vil-max').value),
      status: q('.vil-status').value, sort: Number(q('.vil-sort').value), icon: q('.vil-icon').value, color: q('.vil-color').value,
      recipe: vilParseRecipe(q('.vil-recipe').value),
    };
  } catch (e) { adMessage('vil-cat-msg', e.message, false); return; }
  const r = await api('PUT', `/api/admin/village/catalog/${encodeURIComponent(id)}`, body);
  if (!r.ok) { adMessage('vil-cat-msg', r.data?.error || 'Enregistrement refusé.', false); return; }
  renderVillageAdmin(r.data);
  adMessage('vil-cat-msg', `« ${id} » enregistré (journalisé).`, true);
}

document.getElementById('vil-save')?.addEventListener('click', villageAdminSave);
document.getElementById('vil-add')?.addEventListener('click', () => {
  if (!_vil) return;
  document.getElementById('vil-cat').appendChild(_vilCatRow({ status: 'hidden', kind: 'decoration', w: 2, h: 2, maxCount: 0, sort: 100, recipe: { coins: 0 } }, _vil, true));
});
