/**
 * creatures-admin.js — Rubrique « 🥚 Créatures » (#135 ; rubrique propre depuis #162 : Tests admin, Incubation, Drop & éditions, Espèces, Parrainage, Journaux).
 * Incubation (réglages figés par incubation), drop réel verrouillé (GO + note), éditions à plafond global + quotas par
 * canal, pool validé des espèces (JSON contrôlé par le serveur), œuf de TEST pour la recette en bac à sable, journaux.
 * Utilise api(), adMessage(), mbCell(), admZone().
 */
'use strict';

let _cre = null;
const _creZone = typeof admZone === 'function' ? admZone(document.getElementById('cre-card')) : null;
const _creEl = id => document.getElementById(id);

async function creaturesAdminLoad({ force = false } = {}) {
  if (!_creEl('cre-card')) return;
  const r = await api('GET', '/api/admin/creatures');
  if (!r.ok) { adMessage('cre-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  if (!force && admZoneDirty(_creZone)) { _cre = r.data; _creInfo(r.data); return; }
  renderCreaturesAdmin(r.data);
}

function _creInfo(d) {
  const st = d.stats, dr = d.settings.drop;
  _creEl('cre-status').textContent = `Drapeau « creatures » : ${String(d.feature).toUpperCase()}${d.privateIds.length ? ` (privé : ${d.privateIds.map(i => `#${i}`).join(', ')})` : ''}`
    + ` · drop réel : ${dr.enabled ? `ACTIVÉ (${dr.chancePerMillion} / million${dr.materialId || dr.materialRarity ? ` par bloc de ${[dr.materialId, dr.materialRarity ? `tout « ${dr.materialRarity} »` : null].filter(Boolean).join(' + ')}${d.dropMaterials ? ` = ${d.dropMaterials.join(', ')}` : ''}` : ''}, ${(d.dropPool || []).length > 1 ? `pool ${d.dropPool.length} éditions (${(d.dropPoolOpen || []).length} ouvertes), un seul jet` : `édition ${dr.editionId}`}, ${dr.audience === 'preview' ? 'comptes du drapeau' : 'tous les inscrits'})` : 'OFF'}`
    + ` · œufs réels : ${st.realEggs} (en incubation : ${st.realIncubating}) · créatures réelles : ${st.realCreatures}`
    + ` · bac à sable : ${st.sandboxEggs} œuf(s), ${st.sandboxCreatures} créature(s)`
    + `${d.settings.updatedBy ? ` · réglages modifiés par ${d.settings.updatedBy} (${d.settings.updatedAt} UTC)` : ''}.`;
  const rec = _creEl('cre-recent');
  rec.textContent = '';
  if (!d.recent.length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucune action.').colSpan = 6; rec.appendChild(tr); }
  for (const x of d.recent) {
    const tr = document.createElement('tr');
    mbCell(tr, x.at); mbCell(tr, x.scope === 'real' ? 'réelle' : 'TEST'); mbCell(tr, x.username); mbCell(tr, x.kind);
    mbCell(tr, (x.eggUuid || '').slice(0, 8)); mbCell(tr, JSON.stringify(x.payload ?? null).slice(0, 300));
    rec.appendChild(tr);
  }
  const au = _creEl('cre-audit');
  au.textContent = '';
  if (!d.audit.length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucun réglage modifié.').colSpan = 4; au.appendChild(tr); }
  for (const a of d.audit) {
    const tr = document.createElement('tr');
    mbCell(tr, a.createdAt); mbCell(tr, a.action); mbCell(tr, JSON.stringify(a.details).slice(0, 400)); mbCell(tr, a.actor || '');
    au.appendChild(tr);
  }
}

function _creOpts(sel, list, cur) {
  sel.textContent = '';
  for (const [v, label] of list) { const o = document.createElement('option'); o.value = v; o.textContent = label; if (v === cur) o.selected = true; sel.appendChild(o); }
  return sel;
}

function _creEdRow(e, d, isNew = false) {
  const tr = document.createElement('tr');
  const td = () => { const x = document.createElement('td'); tr.appendChild(x); return x; };
  const inp = (type, value, attrs = {}) => { const i = document.createElement('input'); i.type = type; i.value = value ?? ''; for (const [k, v] of Object.entries(attrs)) i.setAttribute(k, v); return i; };
  const idTd = td();
  if (isNew) idTd.appendChild(inp('text', '', { class: 'cre-ed-id', placeholder: 'ex. saison_hiver', style: 'width:8em' }));
  else idTd.textContent = e.id;
  td().appendChild(inp('text', e.names?.fr || '', { class: 'cre-ed-name', style: 'width:11em' }));
  _creOpts(td().appendChild(document.createElement('select')), d.species.map(s => [s.id, `${s.icon || ''} ${s.names.fr || s.id}`]), e.speciesId).className = 'cre-ed-sp';
  td().appendChild(inp('number', e.cap ?? 0, { class: 'cre-ed-cap', min: 0, style: 'width:5em' }));
  td().appendChild(inp('number', e.minDepth ?? 0, { class: 'cre-ed-depth', min: 0, style: 'width:5em', title: 'Profondeur validée minimale (m, incluse)' }));
  // #168 : catégorie de l'édition — « event » = œufs d'événement, incubés seulement dans l'incubateur événementiel du village
  _creOpts(td().appendChild(document.createElement('select')), [['ordinary', 'ordinaire'], ['event', 'événement']], e.category || 'ordinary').className = 'cre-ed-cat';
  _creOpts(td().appendChild(document.createElement('select')), ['draft', 'active', 'closed'].map(x => [x, x]), e.status || 'draft').className = 'cre-ed-status';
  const q = td();
  for (const ch of d.channels) {
    const lab = document.createElement('label');
    lab.style.cssText = 'display:inline-block;margin:1px 6px 1px 0;font-size:0.8rem';
    lab.textContent = `${ch} ${isNew ? '' : `${e.channels[ch].issued}/`}`;
    lab.appendChild(inp('number', isNew ? 0 : e.channels[ch].quota, { 'data-ch': ch, class: 'cre-ed-q', min: 0, style: 'width:4em' }));
    q.appendChild(lab);
  }
  td().textContent = isNew ? '—' : `${e.hatched} / ${e.creatures} (reste ${e.remaining})`;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn btn-primary btn-sm'; b.textContent = isNew ? 'Créer' : 'Enregistrer';
  b.addEventListener('click', () => creaturesAdminSaveEdition(tr, isNew ? null : e.id));
  td().appendChild(b);
  return tr;
}

function _creSpeciesJson(id) {
  const sp = _cre && _cre.species.find(s => s.id === id);
  if (!sp) return JSON.stringify({ status: 'active', rarity: 'rare', icon: '🥚', color: '#d98a1f', names: { fr: '', en: '', nl: '', es: '' }, descriptions: { fr: '' },
    stats: { hp: 100, atk: 10, def: 10, shield: 5, speed: 10 }, variancePct: 10, staminaMax: 100, skills: { active: [], passive: [] },
    variants: [{ id: 'normal', weight: 1, names: { fr: 'Normal' } }] }, null, 2);
  const { id: _i, updatedAt, updatedBy, image, eggImage, catalogStatus, published, publishedAt, publishedBy, ...rest } = sp;
  return JSON.stringify(rest, null, 2);
}

function renderCreaturesAdmin(d) {
  _cre = d;
  _creInfo(d);
  const inc = d.settings.incubation, dr = d.settings.drop;
  _creEl('cre-dur').value = inc.durationHours;
  _creOpts(_creEl('cre-fuel-item'), d.materials.map(m => [m.id, `${m.name} (${m.id})`]), inc.fuelItem);
  _creEl('cre-fph').value = inc.fuelPerHour;
  _creEl('cre-res').value = inc.reserveMax;
  _creEl('cre-care').value = inc.careIntervalHours;
  _creEl('cre-care-mode').value = inc.careExpired;
  _creEl('cre-slow').value = inc.slowPct;
  _creEl('cre-scale').value = inc.sandboxTimeScale;
  _creEl('cre-drop-on').checked = !!dr.enabled;
  _creEl('cre-chance').value = dr.chancePerMillion;
  _creEl('cre-maxpp').value = dr.maxPerPlayerPerEdition;
  _creOpts(_creEl('cre-drop-mat'), [['', 'tous les blocs éligibles'], ...d.materials.map(m => [m.id, `${m.name} (${m.id})`])], dr.materialId || '');
  _creOpts(_creEl('cre-drop-rar'), [['', 'aucune'], ...(d.rarities || []).map(r => [r, r])], dr.materialRarity || '');
  const eds = d.editions.map(e => [e.id, `${e.names.fr || e.id} (${e.status}, ${e.issued}/${e.cap})`]);
  _creOpts(_creEl('cre-drop-ed'), eds, dr.editionId);
  // #177 — pool fossile : éditions avec un quota minage (vide = la seule « Édition » ci-dessus)
  const poolBox = _creEl('cre-drop-pool');
  if (poolBox) {
    poolBox.textContent = '';
    const inPool = new Set(d.dropPool || [dr.editionId]);
    for (const e of d.editions.filter(x => (x.channels.mining?.quota ?? 0) > 0)) {
      const lab = document.createElement('label');
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.value = e.id; cb.checked = inPool.has(e.id); cb.className = 'cre-pool-cb';
      lab.append(cb, ` ${e.names.fr || e.id} (${e.status}, ${e.channels.mining.issued}/${e.channels.mining.quota})`);
      poolBox.appendChild(lab);
    }
  }
  _creOpts(_creEl('cre-test-ed'), eds, dr.editionId);
  _creEl('cre-go').value = ''; _creEl('cre-note').value = '';
  const body = _creEl('cre-eds');
  body.textContent = '';
  for (const e of d.editions) body.appendChild(_creEdRow(e, d));
  const sel = _creEl('cre-sp-sel');
  const cur = sel.value || d.editions.find(e => e.id === dr.editionId)?.speciesId || (d.species[0] && d.species[0].id);
  _creOpts(sel, d.species.map(s => [s.id, `${s.icon || ''} ${s.names.fr || s.id} (${s.rarity}, ${s.status})`]), cur);
  _creEl('cre-sp-json').value = _creSpeciesJson(sel.value);
  _creEl('cre-drop-aud').value = dr.audience || 'registered';
  _creEl('cre-ed-go').value = ''; _creEl('cre-ed-note').value = '';
  _creEl('cre-pub-go').value = ''; _creEl('cre-pub-note').value = ''; _creEl('cre-pub-prov').checked = false;
  _creVisuals(d, sel.value);
  _creSpMeta(d, sel.value);
  _creStarter(d);
  _creOwnerTest(d);
  _creEl('cre-anim-mode').value = d.settings.anim.mode; _creEl('cre-anim-go').value = ''; _creEl('cre-anim-note').value = '';   // #185
  _creExplore(d);
  _creHoliday(d);
  _creFirstDay(d);
  if (typeof admZoneClean === 'function') admZoneClean(_creEl('cre-card'));
}

/** #163 — premier œuf : état, barème (simulation exacte de la chance cumulée), types, compatibilité des incubateurs. */
function _creStarter(d) {
  if (!_creEl('cre-st-on')) return;
  const st = d.settings.starter, ss = d.starterStats || {};
  _creEl('cre-st-on').checked = !!st.enabled;
  _creEl('cre-st-base').value = st.baseChancePerMillion; _creEl('cre-st-step').value = st.stepPerMillion; _creEl('cre-st-g').value = st.guaranteeBlocks;
  _creOpts(_creEl('cre-st-ed'), d.editions.map(e => [e.id, `${e.names.fr || e.id} (${e.status}, starter ${e.channels.starter?.issued ?? 0}/${e.channels.starter?.quota ?? 0})`]), st.editionId);
  _creEl('cre-st-state').textContent = `Premier œuf : ${st.enabled ? 'ACTIF' : 'OFF'} (activation n° ${st.epoch}) · œufs attribués : ${ss.eggs ?? 0}`
    + ` · joueurs en cours de comptage : ${ss.players ?? 0} · numéros publics attribués : ${ss.publicCounter ?? 0}.`;
  _creStarterSim();
  _creEl('cre-pg-on').checked = !!d.settings.progress?.enabled;   // #206
  const pg = _creEl('cre-pg-rows'); pg.textContent = '';
  for (const x of d.progressStats || []) {
    const row = document.createElement('tr');
    for (const v of [`${x.depth} m`, x.species, `${x.hours} h`, x.status, x.eggs, x.hatched]) row.appendChild(Object.assign(document.createElement('td'), { textContent: v }));
    pg.appendChild(row);
  }
  _creHidden(d); _creCoverage();   // #225
  _creResonance(d);
  _creNaming(d.settings.naming);
  const tb = _creEl('cre-types'); tb.textContent = '';
  for (const t of d.types) tb.appendChild(_creTypeRow(t));
  const box = _creEl('cre-compat'); box.textContent = '';
  const kinds = d.incubatorKinds || [];
  if (!kinds.length) box.appendChild(Object.assign(document.createElement('p'), { className: 'muted', textContent: 'Aucun incubateur dans le catalogue du village.' }));
  for (const k of kinds) {
    const list = (d.settings.compat || {})[k.id] || ['*'];
    const row = document.createElement('div'); row.className = 'cre-compat-row'; row.dataset.id = k.id; row.style.cssText = 'margin:6px 0';
    const h = document.createElement('strong'); h.textContent = `${k.names?.fr || k.id} (${k.id}) : `; row.appendChild(h);
    const lab = (val, text, on) => { const l = document.createElement('label'); l.style.cssText = 'display:inline-block;margin-right:10px';
      const i = document.createElement('input'); i.type = 'checkbox'; i.value = val; i.checked = on; l.append(i, ` ${text}`); row.appendChild(l); };
    lab('*', 'tous les types', list.includes('*'));
    for (const t of d.types.filter(x => x.status === 'active')) lab(t.id, `${t.icon || ''} ${t.names.fr || t.id}`, !list.includes('*') && list.includes(t.id));
    box.appendChild(row);
  }
}
/** Chance cumulée exacte (même formule que le serveur) après 25 / 50 / 100 blocs et médiane. */
function _creStarterSim() {
  const b = Number(_creEl('cre-st-base').value) || 0, p = Number(_creEl('cre-st-step').value) || 0, g = Math.max(1, Number(_creEl('cre-st-g').value) || 1);
  let miss = 1, med = null; const at = {};
  for (let k = 1; k <= g; k++) { const c = k >= g ? 1 : Math.min(1, (b + p * (k - 1)) / 1e6); miss *= 1 - c; if (med == null && 1 - miss >= 0.5) med = k; if ([25, 50, 100].includes(k)) at[k] = 1 - miss; }
  const pct = x => (x == null ? '—' : `${Math.round(x * 100)} %`);
  _creEl('cre-st-sim').textContent = `Simulation : trouvé après 25 blocs ${pct(at[25] ?? (g <= 25 ? 1 : null))} · 50 blocs ${pct(at[50] ?? (g <= 50 ? 1 : null))} · 100 blocs ${pct(at[100] ?? (g <= 100 ? 1 : null))} · médiane ≈ ${med ?? g} blocs · garanti au bloc ${g}.`;
}
function _creTypeRow(t, isNew = false) {
  const tr = document.createElement('tr');
  const td = () => { const x = document.createElement('td'); tr.appendChild(x); return x; };
  const inp = (cls, value, w, type = 'text') => { const i = document.createElement('input'); i.type = type; i.className = cls; i.value = value ?? ''; i.style.width = w; return i; };
  const idTd = td();
  if (isNew) idTd.appendChild(inp('cre-t-id', '', '6em')); else idTd.textContent = t.id;
  td().appendChild(inp('cre-t-icon', t.icon, '3em'));
  td().appendChild(inp('cre-t-color', t.color || '#888888', '3.5em', 'color'));
  td().appendChild(inp('cre-t-sort', t.sort ?? 100, '4em', 'number'));
  for (const l of ['fr', 'en', 'nl', 'es']) td().appendChild(inp(`cre-t-${l}`, t.names?.[l] || '', '6em'));
  const sel = document.createElement('select'); sel.className = 'cre-t-status'; _creOpts(sel, [['active', 'actif'], ['hidden', 'masqué']], t.status || 'active'); td().appendChild(sel);
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm btn-primary'; b.textContent = isNew ? 'Créer' : 'Enregistrer';
  b.addEventListener('click', () => {
    const id = isNew ? tr.querySelector('.cre-t-id').value.trim() : t.id;
    const names = {}; for (const l of ['fr', 'en', 'nl', 'es']) names[l] = tr.querySelector(`.cre-t-${l}`).value.trim();
    _creSend('PUT', `/api/admin/creatures/types/${encodeURIComponent(id)}`, { icon: tr.querySelector('.cre-t-icon').value.trim(), color: tr.querySelector('.cre-t-color').value,
      sort: Number(tr.querySelector('.cre-t-sort').value), names, status: tr.querySelector('.cre-t-status').value }, `Type ${id} enregistré.`);
  });
  td().appendChild(b);
  return tr;
}
function _creSpMeta(d, spId) {
  if (!_creEl('cre-sp-type')) return;
  const sp = d.species.find(s => s.id === spId);
  _creOpts(_creEl('cre-sp-type'), [['', '— aucun —'], ...d.types.map(t => [t.id, `${t.icon || ''} ${t.names.fr || t.id}${t.status === 'hidden' ? ' (masqué)' : ''}`])], sp?.typeId || '');
  _creEl('cre-sp-best').value = sp?.bestiary || 'auto';
}
/** #163 — nom collectif (Digling / Diglings) : singulier et pluriel dans les 4 langues. */
function _creNaming(nm) {
  const box = _creEl('cre-nm-fields');
  if (!box || !nm) return;
  box.textContent = '';
  for (const g of ['singular', 'plural']) for (const l of ['fr', 'en', 'nl', 'es']) {
    const lab = document.createElement('label');
    lab.append(`${g === 'singular' ? 'Singulier' : 'Pluriel'} ${l.toUpperCase()}`, document.createElement('br'));
    const i = document.createElement('input');
    i.type = 'text'; i.maxLength = 24; i.style.width = '8em'; i.id = `cre-nm-${g}-${l}`; i.value = nm[g]?.[l] || '';
    lab.appendChild(i); box.appendChild(lab);
  }
}
function creaturesAdminNamingSave() {
  const naming = { singular: {}, plural: {} };
  for (const g of ['singular', 'plural']) for (const l of ['fr', 'en', 'nl', 'es']) naming[g][l] = _creEl(`cre-nm-${g}-${l}`)?.value ?? '';
  return _creSend('PUT', '/api/admin/creatures/settings', { naming }, 'Nom collectif enregistré.');
}
function creaturesAdminStarterSave() {
  const n = id => Number(_creEl(id).value);
  return _creSend('PUT', '/api/admin/creatures/settings', { starter: { enabled: _creEl('cre-st-on').checked, baseChancePerMillion: n('cre-st-base'), stepPerMillion: n('cre-st-step'),
    guaranteeBlocks: n('cre-st-g'), editionId: _creEl('cre-st-ed').value } }, 'Premier œuf enregistré.');
}
function creaturesAdminProgressSave() {   // #206
  return _creSend('PUT', '/api/admin/creatures/settings', { progress: { enabled: _creEl('cre-pg-on').checked } }, 'Œufs de progression enregistrés.');
}
/** #225 — œufs cachés : interrupteur, chance et garantie par rareté. */
const _CRE_RAR = { commun: 'Commun', 'peu-commun': 'Peu commun', rare: 'Rare', epique: 'Épique', legendaire: 'Légendaire' };
const _CRE_HD = ['peu-commun', 'rare', 'epique'];
function _creHidden(d) {
  const h = d.settings.hidden, tb = _creEl('cre-hd-tiers');
  _creEl('cre-hd-on').checked = !!h.enabled; tb.textContent = '';
  for (const t of _CRE_HD) {
    const row = document.createElement('tr'), cell = (k, max, label) => { const td = document.createElement('td'), i = Object.assign(document.createElement('input'), { type: 'number', min: k === 'g' ? 1 : 0, max, value: k === 'g' ? h[t].guaranteeBlocks : h[t].chancePerMillion, id: `cre-hd-${k}-${t}` }); i.style.width = '8em'; i.setAttribute('aria-label', `${label} — ${_CRE_RAR[t]}`); td.appendChild(i); return td; };
    row.append(Object.assign(document.createElement('td'), { textContent: _CRE_RAR[t] }), cell('c', 1000000, 'Chance par million'), cell('g', 1000000, 'Garantie')); tb.appendChild(row);
  }
  const x = d.hiddenStats || { editions: [] };
  _creEl('cre-hd-state').textContent = `${h.enabled ? 'ACTIF' : 'OFF'} · joueurs comptés : ${x.players ?? 0} · blocs tirés : ${x.blocks ?? 0} · œufs trouvés : ${x.editions.map(e => `${e.speciesId} ${e.eggs} (${e.depth} m${e.status === 'active' ? '' : `, ${e.status}`})`).join(' · ') || '—'}`;
}
function creaturesAdminHiddenSave() {
  const v = (k, t) => Number(_creEl(`cre-hd-${k}-${t}`).value);
  return _creSend('PUT', '/api/admin/creatures/settings', { hidden: { enabled: _creEl('cre-hd-on').checked, ...Object.fromEntries(_CRE_HD.map(t => [t, { chancePerMillion: v('c', t), guaranteeBlocks: v('g', t) }])) } }, 'Œufs cachés enregistrés.');
}
/** #225 — les 45 cases : espèces, régime, source et disponibilité réelle (lecture seule). */
const _CRE_COV = { live: '✅ obtenable', event: '🎁 événement ou parrainage', event_past: '⏳ événement terminé', sold_out: '⛔ épuisé', published: '⚪ sans source ouverte', draft: '✏️ en préparation' };
const _CRE_SRC = { mining: 'fossile', hidden: 'œuf caché', progress: 'palier', cave: 'grotte', starter: 'premier œuf', referral: 'parrainage', holiday: 'événement', first_day: 'premier du mois', ritual: 'incantation' };
function _creCoverage() {
  const c = _cre?.coverage; if (!c) return;
  const sel = _creEl('cre-cov-diet'), f = _creEl('cre-cov-filter').value, diets = [...new Set(c.cells.flatMap(x => x.species.map(s => s.diet)).filter(Boolean))].sort();
  _creOpts(sel, [['', 'Tous'], ...diets.map(x => [x, x])], sel.value);
  const diet = sel.value, box = _creEl('cre-cov-grid'); box.textContent = '';
  _creEl('cre-cov-state').textContent = `${c.covered} / ${c.total} combinaisons couvertes par une espèce publiée. ` + c.rarities.map(r => { const l = c.cells.filter(x => x.rarity === r); return `${_CRE_RAR[r]} ${l.filter(x => x.covered).length}/${l.length}`; }).join(' · ');
  for (const t of c.types) {
    const cells = c.cells.filter(x => x.typeId === t.id).map(x => ({ ...x, species: x.species.filter(s => !diet || s.diet === diet) }))
      .filter(x => (f === 'missing' ? !x.covered : f === 'unavailable' ? !x.species.some(s => s.state === 'live') : true) && (!diet || x.species.length));
    if (!cells.length) continue;
    const row = document.createElement('section'); row.className = 'cre-cov-type';
    row.appendChild(Object.assign(document.createElement('h5'), { textContent: `${t.icon || ''} ${t.name}` }));
    for (const x of cells) {
      const cell = document.createElement('div'); cell.className = `cre-cov-cell${x.covered ? '' : ' is-missing'}`;
      cell.appendChild(Object.assign(document.createElement('b'), { textContent: _CRE_RAR[x.rarity] }));
      if (!x.species.length) cell.appendChild(Object.assign(document.createElement('span'), { textContent: '— à créer' }));
      for (const s of x.species) cell.appendChild(Object.assign(document.createElement('span'), { textContent: `${s.name} · ${s.diet || 'sans régime'} · ${s.kinds.map(k => _CRE_SRC[k] || k).join(', ') || 'aucune source'}${s.minDepth ? ` ${s.minDepth} m` : ''} · ${_CRE_COV[s.state] || s.state}` }));
      row.appendChild(cell);
    }
    box.appendChild(row);
  }
}
function creaturesAdminCompatSave() {
  const compat = {};
  for (const row of document.querySelectorAll('#cre-compat .cre-compat-row')) {
    const on = [...row.querySelectorAll('input:checked')].map(i => i.value);
    compat[row.dataset.id] = on.includes('*') || !on.length ? ['*'] : on;
  }
  return _creSend('PUT', '/api/admin/creatures/settings', { compat }, 'Compatibilité enregistrée (vérifiée au prochain placement d\'un œuf).');
}
function creaturesAdminSpMetaSave() {
  const id = _creEl('cre-sp-sel').value;
  return _creSend('PUT', `/api/admin/creatures/species/${encodeURIComponent(id)}`, { typeId: _creEl('cre-sp-type').value || null, bestiary: _creEl('cre-sp-best').value }, `Espèce ${id} : type et bestiaire enregistrés.`);
}

/** #157 — recette de l'incubation (œuf expérimental), bâtiment, œuf de parrainage. */
function _creOwnerTest(d) {
  const ot = d.ownerTest, st = d.settings, t = st.test;
  const state = _creEl('cre-ot-state');
  if (!ot || !ot.account) state.textContent = `Compte de recette introuvable (attendu : ID ${ot?.expected?.id}, « ${ot?.expected?.username} ») : attribution impossible.`;
  else {
    const inc = ot.incubation;
    state.textContent = `Compte vérifié : ${ot.account.username} (ID ${ot.account.id}) · incubateur dans son village : ${ot.hasIncubator ? 'oui' : 'NON (à construire après la maison)'} · essais : ${ot.attempts}`
      + ` · retirés : ${ot.retired.eggs} œuf(s), ${ot.retired.creatures} créature(s)`
      + (ot.active ? ` · œuf en jeu n° ${ot.active.serial} (${ot.active.status})` : ot.creature ? ` · créature éclose le ${ot.creature.hatchedAt} (${ot.creature.sex === 'm' ? '♂' : '♀'})` : ' · rien en jeu')
      + (inc ? ` · incubation ${Math.floor(inc.progress * 1000) / 10} %, ${inc.ready ? 'PRÊT' : inc.cold ? 'froid (pause)' : inc.careExpired ? 'soin dû (pause)' : 'au chaud'}, charbon ${inc.fuel.toFixed(2)}/${inc.fuelMax}` : '') + '.';
  }
  _creEl('cre-ot-want').textContent = ot?.nextConfirm || 'GO';
  _creEl('cre-ot-grant').disabled = !ot?.account || !!ot.active || !!ot.creature;
  _creEl('cre-ot-reset').disabled = !ot?.account || (!ot.active && !ot.creature);
  _creEl('cre-ot-user').value = ''; _creEl('cre-ot-confirm').value = ''; _creEl('cre-ot-reset-confirm').value = '';
  _creEl('cre-ot-dur').value = t.durationHours; _creEl('cre-ot-care').value = t.careIntervalMinutes; _creEl('cre-ot-fph').value = t.fuelPerHour;
  _creEl('cre-ot-res').value = t.reserveMax; _creEl('cre-ot-mode').value = t.careExpired;
  const log = _creEl('cre-ot-log'); log.textContent = '';
  for (const x of ot?.log || []) { const tr = document.createElement('tr'); mbCell(tr, x.at); mbCell(tr, x.kind); mbCell(tr, (x.eggUuid || '').slice(0, 8)); mbCell(tr, JSON.stringify(x.payload ?? null).slice(0, 240)); log.appendChild(tr); }
  if (!(ot?.log || []).length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucune action.').colSpan = 4; log.appendChild(tr); }
  _creEl('cre-bld-on').checked = !!st.building.enabled;
  _creEl('cre-ref-on').checked = !!st.referral.enabled;
  _creEl('cre-ref-n').value = st.referral.referees; _creEl('cre-ref-d').value = st.referral.depth;
  _creEl('cre-ref-m').value = st.referral.minManualBlocks; _creEl('cre-ref-age').value = st.referral.minAccountAgeHours;
  const re = d.referralEggs;
  _creEl('cre-ref-state').textContent = re ? `Édition ${st.referral.editionId} · filleuls qualifiés : ${re.qualifications} (chez ${re.referrers} parrain(s)) · œufs attribués : ${re.awarded}`
    + (re.top.length ? ` · ${re.top.slice(0, 5).map(x => `${x.username} ${x.qualified}/${st.referral.referees}`).join(', ')}` : '') + '.' : '';
}
/** #168 — cadeau de Noël (œuf Niviko) et expéditions hivernales : état, interrupteurs, fenêtre, barème. */
function _creHoliday(d) {
  if (!_creEl('cre-holiday') || !d.holiday) return;
  const h = d.holiday, s = h.settings, g = d.exploration && d.exploration.settings && d.exploration.settings.givre;
  const loot = (d.exploration && d.exploration.totals || []).filter(r => !r.test && ['glace_antique', 'eclat_etoile_noel'].includes(r.item));
  _creEl('cre-hol-state').textContent = `Cadeau : ${s.enabled ? 'ACTIF' : 'OFF'}${h.live ? ' (fenêtre en cours)' : ' (hors fenêtre)'} · œufs donnés : ${h.eggs} dont ${h.retro} rétroactifs`
    + ` · en incubation : ${h.incubating} · éclos : ${h.hatched} · comptes inscrits : ${h.registered}`
    + (g ? ` · expéditions : ${g.enabled ? 'OUVERTES' : 'FERMÉES'} (${g.durationMinutes} min, ⚡${g.staminaCost}, ${g.dailyMax}/jour)` : '')
    + ` · ressources rapportées : ${loot.map(r => `${r.item} ${r.n}`).join(', ') || '—'}.`;
  _creEl('cre-hol-on').checked = !!s.enabled;
  _creEl('cre-hol-start').value = s.startsAt; _creEl('cre-hol-end').value = s.endsAt;
  if (g) {
    _creEl('cre-gv-on').checked = !!g.enabled;
    _creEl('cre-gv-dur').value = g.durationMinutes; _creEl('cre-gv-cost').value = g.staminaCost; _creEl('cre-gv-max').value = g.dailyMax;
  }
}
/** #286 — œuf des missions du premier du mois : état, calendrier, mois exclus. */
function _creFirstDay(d) {
  if (!_creEl('cre-first-day') || !d.firstDay) return;
  const f = d.firstDay, s = f.settings;
  _creEl('cre-fd-state').textContent = `${s.enabled ? 'ACTIF' : 'OFF'}${f.live ? ' · journée ouverte aujourd\'hui' : ''} · prochaines dates (Bruxelles, de 00:00 à minuit) : ${f.upcoming.join(', ') || 'aucune'}`
    + ` · œufs donnés : ${f.byDay.map(x => `${x.day} : ${x.n}`).join(', ') || '0'}.`;
  _creEl('cre-fd-on').checked = !!s.enabled; _creEl('cre-fd-rec').checked = !!s.recurring;
  _creEl('cre-fd-date').value = s.firstDate; _creEl('cre-fd-skip').value = s.skipMonths.join(', ');
}
function creaturesAdminFirstDaySave() {
  return _creSend('PUT', '/api/admin/creatures/settings', { firstDay: { enabled: _creEl('cre-fd-on').checked, recurring: _creEl('cre-fd-rec').checked, firstDate: _creEl('cre-fd-date').value,
    skipMonths: _creEl('cre-fd-skip').value.split(/[\s,;]+/).filter(Boolean) } }, 'Œuf du premier du mois enregistré (les œufs déjà donnés restent acquis).');
}
function creaturesAdminHolidaySave() {
  return _creSend('PUT', '/api/admin/creatures/settings', { holiday: { enabled: _creEl('cre-hol-on').checked, startsAt: _creEl('cre-hol-start').value.trim(), endsAt: _creEl('cre-hol-end').value.trim() } },
    'Cadeau de Noël enregistré (les œufs déjà donnés restent acquis).');
}
function creaturesAdminGivreSave() {
  const n = id => Number(_creEl(id).value);
  return _creSend('PUT', '/api/admin/creatures/explore', { givre: { enabled: _creEl('cre-gv-on').checked, durationMinutes: n('cre-gv-dur'), staminaCost: n('cre-gv-cost'),
    dailyMax: n('cre-gv-max') } }, 'Expéditions hivernales enregistrées (une expédition en cours garde ses paramètres).');
}
/** #158 — exploration de recette : état, réglages (GO + note à l'ouverture), zones, remise à zéro, journal. */
function _creExplore(d) {
  const x = d.exploration;
  if (!x || !_creEl('cre-explore')) return;
  const s = x.settings, t = s.test;
  const tc = x.testCreatures;
  _creEl('cre-x-state').textContent = `Exploration de recette : ${t.enabled ? 'OUVERTE' : 'FERMÉE'} · ${t.durationMinutes} min, ⚡${t.staminaCost}, +${t.staminaRegenPerHour}/h`
    + ` · expéditions publiques : ${s.normal.enabled ? 'OUVERTES' : 'FERMÉES'} (${s.normal.durationMinutes} min, ⚡${s.normal.staminaCost}, +${s.normal.staminaRegenPerHour}/h)`
    + ` · créature de recette : ${tc.length ? tc.map(c => `${c.speciesId} (${c.username}) stamina ${c.stamina}/${c.staminaMax}`).join(', ') : 'aucune (éclosion à faire)'}`
    + ` · explorations : ${x.counts.n || 0} (en cours ${x.counts.away || 0}, récupérées ${x.counts.claimed || 0}, annulées ${x.counts.cancelled || 0})`
    + ` · butin de recette (non crédité) : ${x.totals.filter(r => r.test).map(r => `${r.item} ${r.n}`).join(', ') || '—'}.`;
  _creEl('cre-x-on').checked = !!t.enabled;
  if (_creEl('cre-x-pub-on')) _creEl('cre-x-pub-on').checked = !!s.normal.enabled;
  _creEl('cre-x-go').value = ''; _creEl('cre-x-note').value = ''; _creEl('cre-x-reset-confirm').value = '';
  _creEl('cre-x-dur').value = t.durationMinutes; _creEl('cre-x-cost').value = t.staminaCost; _creEl('cre-x-regen').value = t.staminaRegenPerHour;
  _creEl('cre-x-ndur').value = s.normal.durationMinutes; _creEl('cre-x-ncost').value = s.normal.staminaCost; _creEl('cre-x-nregen').value = s.normal.staminaRegenPerHour;
  _creEl('cre-x-zones').value = JSON.stringify(s.zones, null, 2);
  _creForage(x);
  const log = _creEl('cre-x-log'); log.textContent = '';
  for (const e of x.recent) {
    const tr = document.createElement('tr');
    mbCell(tr, e.startedAt.replace('T', ' ').slice(0, 19)); mbCell(tr, `${e.username}${e.test ? ' (recette)' : ''}`); mbCell(tr, e.zone);
    mbCell(tr, e.status === 'away' ? e.phase : e.status); mbCell(tr, JSON.stringify(e.loot));
    log.appendChild(tr);
  }
  if (!x.recent.length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucune exploration.').colSpan = 5; log.appendChild(tr); }
}
/** #215 — Résonances : chances (somme 100 %), répartition réelle, aperçu local des quatre effets. */
const _CRE_RZ = [['normal', 'Normal'], ['rare', 'Rare'], ['epique', 'Épique'], ['legendaire', 'Légendaire']];
function _creResonance(d) {
  const x = d.resonanceStats; if (!x) return;
  _creEl('cre-rz-on').checked = !!d.settings.resonance.enabled;
  for (const [k] of _CRE_RZ) _creEl(`cre-rz-${k}`).value = x.pct[k];
  _creEl('cre-rz-state').textContent = `Diglings réels : ${_CRE_RZ.map(([k, l]) => `${l} ${x.counts[k] ?? 0}`).join(' · ')} · éclos avant les Résonances ${x.counts.legacy ?? 0}.`;
  const sel = _creEl('cre-rz-sp'), withImg = d.species.filter(s => s.image);
  _creOpts(sel, withImg.map(s => [s.id, s.names.fr || s.id]), sel.value || withImg[0]?.id);
  _creResonancePreview();
}
function _creResonancePreview() {
  const box = _creEl('cre-rz-prev'), sp = _cre?.species.find(s => s.id === _creEl('cre-rz-sp').value);
  box.textContent = '';
  if (!sp) return;
  for (const [k, label] of _CRE_RZ) {
    const f = document.createElement('figure'); f.style.cssText = 'margin:0;text-align:center';
    const p = document.createElement('span'); p.className = 'cr-portrait'; p.style.cssText = 'display:block;width:120px;height:120px;border-radius:12px';
    p.style.setProperty('--cr-color', sp.color || '#d98a1f');
    p.appendChild(Object.assign(document.createElement('img'), { src: sp.image, alt: '', style: 'width:100%;height:100%;object-fit:contain;display:block' }));
    f.append(DigResonance.apply(p, k), Object.assign(document.createElement('figcaption'), { textContent: label, style: 'margin-top:12px' }));
    box.appendChild(f);
  }
}
function creaturesAdminResonanceSave() {
  const odds = Object.fromEntries(_CRE_RZ.map(([k]) => [k, _creEl(`cre-rz-${k}`).value === '' ? null : Number(_creEl(`cre-rz-${k}`).value)]));
  return _creSend('PUT', '/api/admin/creatures/settings', { resonance: { enabled: _creEl('cre-rz-on').checked, odds } }, 'Résonances enregistrées.');
}
/** #185 — animations : off / démonstration pour tous / tous les Diglings (GO + note). */
function creaturesAdminAnimSave() {
  return _creSend('PUT', '/api/admin/creatures/settings', { anim: { mode: _creEl('cre-anim-mode').value }, go: _creEl('cre-anim-go').value.trim(), note: _creEl('cre-anim-note').value }, 'Animations enregistrées.');
}
/** #170 — régimes par espèce et butins naturels (recette et public) : réglages et aperçu espèce × lieu. */
const _CRE_FO_W = [['cre-fo-w0', 'commun'], ['cre-fo-w1', 'peu-commun'], ['cre-fo-w2', 'rare']];
function _creForage(x) {
  const f = x.forage, s = x.settings.forage;
  if (!f || !s || !_creEl('cre-forage')) return;
  _creEl('cre-fo-on').checked = !!s.enabled;
  _creOpts(_creEl('cre-fo-sim'), [['', '— régime de l\'espèce —'], ...f.dietKeys.map(k => [k.key, k.name])], s.simulateDiet || '');
  _creEl('cre-fo-finds').value = s.finds; _creEl('cre-fo-seed').value = s.seedChancePct;
  for (const [id, k] of _CRE_FO_W) _creEl(id).value = s.rarityWeights[k];
  _creEl('cre-fo-tables').value = JSON.stringify(s.tables, null, 1);
  const p = s.public;
  _creEl('cre-fo-pon').checked = !!p.enabled; _creEl('cre-fo-pon').disabled = !p.openedAt;
  _creEl('cre-fo-pstate').textContent = p.openedAt ? '' : '— prêt, s\'ouvre avec les cultures et le puits (#171)';
  const h = x.settings.harvest;   // #205
  _creEl('cre-hv-w0').value = h.wood.min; _creEl('cre-hv-w1').value = h.wood.max; _creEl('cre-hv-g0').value = h.givreWood.min; _creEl('cre-hv-g1').value = h.givreWood.max;
  _creEl('cre-hv-on').checked = !!h.build.enabled; _creEl('cre-hv-pct').value = h.build.chancePct; _creEl('cre-hv-tables').value = JSON.stringify(h.build.tables, null, 1);
  _creEl('cre-fo-pfmin').value = p.findsMin ?? p.finds; _creEl('cre-fo-pfinds').value = p.finds; _creEl('cre-fo-pseed').value = p.seedChancePct; _creEl('cre-fo-psure').value = p.seedGuarantee;
  _creEl('cre-fo-ptables').value = JSON.stringify(p.tables, null, 1);
  const name = id => f.resources.find(r => r.id === id)?.name ?? id;
  const spots = _creEl('cre-fo-places'); spots.textContent = '';   // #253 : chance de graine et butin réel de chaque lieu
  for (const [z, v] of Object.entries(f.places || {})) {
    const row = document.createElement('tr'), td = document.createElement('td'), inp = document.createElement('input');
    Object.assign(inp, { type: 'number', min: 0, max: 100, step: '0.01', value: v.own ?? '', placeholder: String(p.seedChancePct) }); inp.dataset.seedZone = z; inp.style.width = '6em'; inp.setAttribute('aria-label', `Chance de graine, ${v.name} (%)`); td.appendChild(inp);
    const n2 = x => Number(x.toFixed(2)), span = i => (n2(i.pctMin) === n2(i.pctMax) ? `${n2(i.pctMax)} %` : `${n2(i.pctMin)}–${n2(i.pctMax)} %`);
    mbCell(row, v.name); row.appendChild(td); mbCell(row, [...v.items.map(i => `${name(i.item)} ×${i.min}–${i.max} : ${span(i)} (${i.diets ? i.diets.join(', ') : 'tous'})`), ...v.seeds.map(i => `${name(i.item)} ${n2(i.pct)} %`)].join(' · ') || 'rien'); spots.appendChild(row);
  }
  const st = x.seedStats, seen = _creEl('cre-seed-rows'); seen.textContent = '';   // #227 : anonyme, 5 000 derniers retours
  if (st) {
    _creEl('cre-seed-sum').textContent = `${st.players} compte(s) suivi(s) · plus longue série en cours : ${st.longest} retour(s) sans graine · ${st.given} graine(s) garantie(s) remise(s). « Attendues » : d'après les chances figées au départ. Aucun joueur nommé.`;
    for (const r of st.rows) { const tr = document.createElement('tr'); for (const v of [r.name, `${r.base} %`, r.returns, r.expected, r.found, r.sure]) mbCell(tr, String(v)); seen.appendChild(tr); }
  }
  const cell = z => (!z ? '—' : [...z.items.map(i => `${name(i.item)} ${i.min}–${i.max} (${i.rarity})`), ...z.seeds.map(i => `${name(i.item)} ${i.pct} %`)].join(', ') || 'rien pour son régime');
  const body = _creEl('cre-fo-rows'); body.textContent = '';
  for (const sp of f.species) {
    const tr = document.createElement('tr');
    mbCell(tr, `${sp.icon || ''} ${sp.name}${sp.catalogStatus === 'published' ? '' : ' (brouillon)'}`); mbCell(tr, sp.diet ? `${sp.diet} (${sp.key})` : '— non défini —');
    for (const zones of [sp.zones, sp.publicZones]) for (const z of ['lisiere', 'rives_lac']) mbCell(tr, cell(zones[z]));
    body.appendChild(tr);
  }
}
function creaturesAdminForageSave() {
  let tables, ptables, btables;
  try { tables = JSON.parse(_creEl('cre-fo-tables').value); ptables = JSON.parse(_creEl('cre-fo-ptables').value); btables = JSON.parse(_creEl('cre-hv-tables').value); } catch (e) { adMessage('cre-msg', `JSON illisible : ${e.message}`, false); return null; }
  const n = id => Number(_creEl(id).value);
  return _creSend('PUT', '/api/admin/creatures/explore', { harvest: { wood: { min: n('cre-hv-w0'), max: n('cre-hv-w1') }, givreWood: { min: n('cre-hv-g0'), max: n('cre-hv-g1') },
    build: { enabled: _creEl('cre-hv-on').checked, chancePct: n('cre-hv-pct'), tables: btables } }, forage: { enabled: _creEl('cre-fo-on').checked, simulateDiet: _creEl('cre-fo-sim').value || null, finds: n('cre-fo-finds'),
    seedChancePct: n('cre-fo-seed'), rarityWeights: Object.fromEntries(_CRE_FO_W.map(([id, k]) => [k, n(id)])), tables,
    public: { ...(_creEl('cre-fo-pon').disabled ? {} : { enabled: _creEl('cre-fo-pon').checked }), findsMin: n('cre-fo-pfmin'), finds: n('cre-fo-pfinds'), seedChancePct: n('cre-fo-pseed'), seedGuarantee: n('cre-fo-psure'), tables: ptables,
      seedZones: Object.fromEntries([...document.querySelectorAll('#cre-fo-places [data-seed-zone]')].map(i => [i.dataset.seedZone, i.value.trim() === '' ? null : Number(i.value)])) } } }, 'Butins naturels enregistrés (les sorties en cours gardent leur butin).');
}
function creaturesAdminExploreSave() {
  const n = id => Number(_creEl(id).value);
  return _creSend('PUT', '/api/admin/creatures/explore', { test: { enabled: _creEl('cre-x-on').checked, durationMinutes: n('cre-x-dur'), staminaCost: n('cre-x-cost'),
    staminaRegenPerHour: n('cre-x-regen') }, go: _creEl('cre-x-go').value.trim(), note: _creEl('cre-x-note').value }, 'Exploration de recette enregistrée.');
}
function creaturesAdminExploreZones() {
  let zones;
  try { zones = JSON.parse(_creEl('cre-x-zones').value); } catch (e) { adMessage('cre-msg', `JSON illisible : ${e.message}`, false); return null; }
  const n = id => Number(_creEl(id).value);
  return _creSend('PUT', '/api/admin/creatures/explore', { zones, normal: { enabled: _creEl('cre-x-pub-on').checked, durationMinutes: n('cre-x-ndur'), staminaCost: n('cre-x-ncost'), staminaRegenPerHour: n('cre-x-nregen') },
    go: _creEl('cre-x-go').value.trim(), note: _creEl('cre-x-note').value }, 'Zones et barème public enregistrés (les explorations en cours gardent leurs paramètres).');
}
function creaturesAdminExploreReset() {
  if (!window.confirm('Annuler l\'exploration de recette en cours (sans butin) et remettre la stamina au maximum ? Rien n\'est supprimé.')) return null;
  return _creSend('POST', '/api/admin/creatures/explore/reset', { confirm: _creEl('cre-x-reset-confirm').value.trim() }, 'Exploration de recette remise à zéro.');
}
function creaturesAdminOwnerGrant() {
  const ot = _cre && _cre.ownerTest;
  return _creSend('POST', '/api/admin/creatures/owner-test/grant', { username: _creEl('cre-ot-user').value.trim(), confirm: _creEl('cre-ot-confirm').value.trim(),
    attempt: ot ? ot.attempts : undefined }, 'Œuf expérimental attribué au compte de recette.');
}
function creaturesAdminOwnerReset() {
  if (!window.confirm('Remettre à zéro le cycle de recette ? L\'œuf / la créature expérimentaux sont retirés de la vue du joueur (jamais supprimés), l\'incubateur est libéré et le charbon non brûlé est rendu.')) return null;
  return _creSend('POST', '/api/admin/creatures/owner-test/reset', { confirm: _creEl('cre-ot-reset-confirm').value.trim() }, 'Cycle de recette remis à zéro (rien supprimé).');
}
function creaturesAdminOwnerSave() {
  const n = id => Number(_creEl(id).value);
  return _creSend('PUT', '/api/admin/creatures/settings', { test: { durationHours: n('cre-ot-dur'), careIntervalMinutes: n('cre-ot-care'), fuelPerHour: n('cre-ot-fph'),
    reserveMax: n('cre-ot-res'), careExpired: _creEl('cre-ot-mode').value } }, 'Réglages de recette enregistrés (le prochain œuf mis en incubation les utilisera).');
}
function creaturesAdminReferralSave() {
  const n = id => Number(_creEl(id).value);
  return _creSend('PUT', '/api/admin/creatures/settings', { building: { enabled: _creEl('cre-bld-on').checked },
    referral: { enabled: _creEl('cre-ref-on').checked, referees: n('cre-ref-n'), depth: n('cre-ref-d'), minManualBlocks: n('cre-ref-m'), minAccountAgeHours: n('cre-ref-age') } },
  'Bâtiment et parrainage enregistrés.');
}

/** Visuels de l'espèce choisie : état, coûts, ouverture de la fiche dans l'atelier d'icônes (une image par clic). */
function _creVisuals(d, spId) {
  const sp = d.species.find(s => s.id === spId);
  const st = d.studio;
  _creEl('cre-studio').textContent = !st ? 'Atelier d\'icônes indisponible.'
    : !st.configured ? 'Atelier d\'icônes : API d\'images non configurée (aucune génération possible).'
    : `Coût estimé par image : ≈ ${Number(st.perImageUsd ?? 0).toFixed(3)} USD · plafond de dépense IA : ${st.capEnabled ? `${st.capUsd} USD (reste ${st.remainingUsd ?? '?'} USD)` : 'désactivé (⚙ Config → Budget IA)'}.`;
  const box = _creEl('cre-visuals');
  box.textContent = '';
  if (!sp) return;
  const v = (d.visuals || {})[sp.id] || {};
  for (const [which, label, url] of [['creature', `Créature (${sp.names.fr})`, sp.image], ['egg', 'Œuf fossilisé', sp.eggImage]]) {
    const x = v[which] || { key: which === 'egg' ? `creature:${sp.id}/oeuf` : `creature:${sp.id}`, proposals: 0, calls: 0, spentUsd: 0 };
    const card = document.createElement('div');
    card.style.cssText = 'border:1px solid #444;border-radius:8px;padding:8px;min-width:200px;max-width:260px';
    const h = document.createElement('strong'); h.textContent = label; card.appendChild(h);
    const art = document.createElement('div');
    art.style.cssText = 'width:96px;height:96px;display:grid;place-items:center;font-size:2.4rem;margin:6px 0';
    if (url) { const img = document.createElement('img'); img.src = url; img.alt = label; img.style.cssText = 'width:96px;height:96px;object-fit:contain'; art.appendChild(img); }
    else art.textContent = which === 'egg' ? '🥚' : (sp.icon || '🦎');
    card.appendChild(art);
    const p = document.createElement('p'); p.className = 'muted'; p.style.fontSize = '0.8rem';
    p.textContent = `${url ? 'Image appliquée au brouillon' : 'Aucune image appliquée'} · ${x.proposals} proposition(s) · ${x.calls} appel(s), ${Number(x.spentUsd).toFixed(3)} USD${x.validatedAt ? ` · 🔒 validée ${x.validatedAt}` : ''}`
      + (which === 'egg' && !sp.image ? ' · la créature d\'abord (référence visuelle)' : '');
    card.appendChild(p);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm'; b.textContent = '🎨 Ouvrir dans l\'atelier';
    b.addEventListener('click', () => {
      const tab = document.querySelector('.tab-btn[data-tab="icons"]');
      if (tab) tab.click();
      if (typeof icFocusOn === 'function') icFocusOn(x.key);
      if (typeof icOpen === 'function') icOpen(x.key);
    });
    card.appendChild(b);
    box.appendChild(card);
  }
  _creEl('cre-pub-state').textContent = sp.catalogStatus === 'published'
    ? `Fiche publiée le ${sp.publishedAt} UTC par ${sp.publishedBy || '?'} (visible en jeu : ${sp.published?.names?.fr || sp.id}${sp.published?.image ? ', image créature' : ''}${sp.published?.eggImage ? ', image œuf' : ''}). Une nouvelle publication remplace la fiche visible.`
    : 'Fiche en BROUILLON : rien n\'est visible en jeu, aucune édition ne peut être publiée ni aucun drop activé avec cette espèce.';
}

/** #259 — butin versé = registre = inventaire ? Lecture seule. */
async function creaturesAdminTripsCheck() {
  const sum = _creEl('cre-trips-sum'), b = _creEl('cre-trips-check'); b.disabled = true; sum.textContent = 'Vérification…';
  const r = await api('GET', '/api/admin/trips'); b.disabled = false;
  if (!r.ok) { sum.textContent = r.data?.error || 'Vérification impossible.'; return; }
  const d = r.data, x = k => `${d.bonus[k].n} (+${d.bonus[k].qty})`;
  sum.textContent = `${d.oddCount ? `⚠️ ${d.oddCount} écart(s)` : '✅ Aucun écart'} sur ${d.trips} retour(s) et ${d.lines} ligne(s) de butin. Bonus versés : sacoches ${x('bag')}, niveaux ${x('level')}, graines garanties ${x('sure')}. Détail des bonus indisponible : ${d.noDetail}. Formules : ${Object.entries(d.versions).map(([k, n]) => `${k} × ${n}`).join(', ') || 'aucune'}. Fiches non lues : ${d.unread}.`;
  const body = _creEl('cre-trips-rows'); body.textContent = ''; _creEl('cre-trips-table').hidden = !d.odd.length;
  for (const o of d.odd) { const tr = document.createElement('tr'); for (const v of [o.trip, o.version, o.item, o.credited, o.why]) mbCell(tr, String(v)); body.appendChild(tr); }
}
async function _creSend(method, path, body, okText) {
  const r = await api(method, path, body);
  if (!r.ok) { adMessage('cre-msg', r.data?.error || 'Erreur.', false); return false; }
  renderCreaturesAdmin(r.data);
  adMessage('cre-msg', okText, true);
  return true;
}

function creaturesAdminSaveIncubation() {
  const n = id => Number(_creEl(id).value);
  return _creSend('PUT', '/api/admin/creatures/settings', { incubation: { durationHours: n('cre-dur'), fuelItem: _creEl('cre-fuel-item').value, fuelPerHour: n('cre-fph'),
    reserveMax: n('cre-res'), careIntervalHours: n('cre-care'), careExpired: _creEl('cre-care-mode').value, slowPct: n('cre-slow'), sandboxTimeScale: n('cre-scale') } },
  'Incubation enregistrée (s\'applique aux prochaines mises en incubation).');
}
function creaturesAdminSaveDrop() {
  return _creSend('PUT', '/api/admin/creatures/settings', { drop: { enabled: _creEl('cre-drop-on').checked, chancePerMillion: Number(_creEl('cre-chance').value),
    maxPerPlayerPerEdition: Number(_creEl('cre-maxpp').value), editionId: _creEl('cre-drop-ed').value, audience: _creEl('cre-drop-aud').value, materialId: _creEl('cre-drop-mat').value || null, materialRarity: _creEl('cre-drop-rar').value || null,
    editionIds: [...document.querySelectorAll('#cre-drop-pool .cre-pool-cb:checked')].map(cb => cb.value) }, go: _creEl('cre-go').value.trim(), note: _creEl('cre-note').value }, 'Drop enregistré.');
}
function creaturesAdminSaveEdition(tr, id) {
  const key = id || tr.querySelector('.cre-ed-id').value.trim();
  const channels = {};
  for (const i of tr.querySelectorAll('.cre-ed-q')) channels[i.dataset.ch] = Number(i.value);
  const prev = id && _cre ? (_cre.editions.find(e => e.id === id)?.names || {}) : {};
  return _creSend('PUT', `/api/admin/creatures/editions/${encodeURIComponent(key)}`, { names: { ...prev, fr: tr.querySelector('.cre-ed-name').value.trim() },
    speciesId: tr.querySelector('.cre-ed-sp').value, cap: Number(tr.querySelector('.cre-ed-cap').value), minDepth: Number(tr.querySelector('.cre-ed-depth').value),
    category: tr.querySelector('.cre-ed-cat').value, status: tr.querySelector('.cre-ed-status').value, channels, go: _creEl('cre-ed-go').value.trim(), note: _creEl('cre-ed-note').value }, `Édition ${key} enregistrée.`);
}
/** #243 — avis sur le nom saisi : déjà pris (l'enregistrement sera refusé), trop proche, forme, finale dominante. N'enregistre rien. */
async function creaturesAdminNameCheck(id = _creEl('cre-sp-new').value.trim() || _creEl('cre-sp-sel').value) {
  const el = _creEl('cre-sp-name');
  let names;
  try { names = JSON.parse(_creEl('cre-sp-json').value).names; } catch (_) { el.textContent = ''; return; }
  if (!id || !names?.fr) { el.textContent = ''; return; }
  const r = await api('POST', `/api/admin/creatures/species/${encodeURIComponent(id)}/name-check`, { names });
  if (!r.ok) { el.textContent = ''; return; }
  const m = r.data.messages || [];
  el.textContent = m.length ? `⚠️ Nom « ${names.fr} » à revoir :\n${m.map(x => `• ${x}`).join('\n')}` : `✅ Nom « ${names.fr} » : libre, aucun nom proche.`;
}
function creaturesAdminSaveSpecies() {
  const id = _creEl('cre-sp-new').value.trim() || _creEl('cre-sp-sel').value;
  let body;
  try { body = JSON.parse(_creEl('cre-sp-json').value); } catch (e) { adMessage('cre-msg', `JSON illisible : ${e.message}`, false); return null; }
  return _creSend('PUT', `/api/admin/creatures/species/${encodeURIComponent(id)}`, body, `Espèce ${id} enregistrée.`).then(ok => { if (ok) _creEl('cre-sp-new').value = ''; });
}
function creaturesAdminPublishSpecies() {
  const id = _creEl('cre-sp-sel').value;
  return _creSend('POST', `/api/admin/creatures/species/${encodeURIComponent(id)}/publish`, { go: _creEl('cre-pub-go').value.trim(), note: _creEl('cre-pub-note').value,
    provisionalVisuals: _creEl('cre-pub-prov').checked }, `Fiche ${id} publiée.`);
}
function creaturesAdminTestEgg() {
  return _creSend('POST', '/api/admin/creatures/test-egg', { user: _creEl('cre-test-user').value.trim(), editionId: _creEl('cre-test-ed').value,
    fuel: Number(_creEl('cre-test-fuel').value) }, 'Œuf de TEST donné (bac à sable du compte, aucun quota réel).');
}

if (_creEl('cre-card')) {
  _creEl('cre-save-inc').addEventListener('click', creaturesAdminSaveIncubation);
  _creEl('cre-save-drop').addEventListener('click', creaturesAdminSaveDrop);
  _creEl('cre-sp-save').addEventListener('click', creaturesAdminSaveSpecies);
  for (const id of ['cre-sp-json', 'cre-sp-new']) _creEl(id).addEventListener('change', () => creaturesAdminNameCheck());   // #243
  _creEl('cre-test-go').addEventListener('click', creaturesAdminTestEgg);
  _creEl('cre-ot-grant').addEventListener('click', creaturesAdminOwnerGrant);
  _creEl('cre-ot-reset').addEventListener('click', creaturesAdminOwnerReset);
  _creEl('cre-ot-save').addEventListener('click', creaturesAdminOwnerSave);
  _creEl('cre-ref-save').addEventListener('click', creaturesAdminReferralSave);
  _creEl('cre-x-save').addEventListener('click', creaturesAdminExploreSave);
  _creEl('cre-anim-save').addEventListener('click', creaturesAdminAnimSave);
  _creEl('cre-x-save-zones').addEventListener('click', creaturesAdminExploreZones);
  _creEl('cre-x-reset').addEventListener('click', creaturesAdminExploreReset);
  _creEl('cre-trips-check').addEventListener('click', creaturesAdminTripsCheck);   // #259
  _creEl('cre-fo-save').addEventListener('click', creaturesAdminForageSave);
  _creEl('cre-fd-save')?.addEventListener('click', creaturesAdminFirstDaySave);   // #286
  _creEl('cre-hol-save')?.addEventListener('click', creaturesAdminHolidaySave);   // #168
  _creEl('cre-gv-save')?.addEventListener('click', creaturesAdminGivreSave);
  _creEl('cre-ref-scan').addEventListener('click', () => _creSend('POST', '/api/admin/creatures/referral-scan', {}, 'Parrainages réexaminés.'));
  _creEl('cre-sp-sel').addEventListener('change', () => { _creEl('cre-sp-name').textContent = ''; _creEl('cre-sp-json').value = _creSpeciesJson(_creEl('cre-sp-sel').value); if (_cre) { _creVisuals(_cre, _creEl('cre-sp-sel').value); _creSpMeta(_cre, _creEl('cre-sp-sel').value); } });
  // #163 — premier œuf, types, compatibilité, type et bestiaire de l'espèce
  _creEl('cre-st-save').addEventListener('click', creaturesAdminStarterSave);
  _creEl('cre-pg-save').addEventListener('click', creaturesAdminProgressSave);   // #206
  _creEl('cre-hd-save').addEventListener('click', creaturesAdminHiddenSave);   // #225
  for (const id of ['cre-cov-filter', 'cre-cov-diet']) _creEl(id).addEventListener('change', _creCoverage);
  _creEl('cre-rz-save').addEventListener('click', creaturesAdminResonanceSave);   // #215
  _creEl('cre-rz-sp').addEventListener('change', _creResonancePreview);
  _creEl('cre-nm-save')?.addEventListener('click', creaturesAdminNamingSave);
  for (const id of ['cre-st-base', 'cre-st-step', 'cre-st-g']) _creEl(id).addEventListener('input', _creStarterSim);
  _creEl('cre-compat-save').addEventListener('click', creaturesAdminCompatSave);
  _creEl('cre-sp-meta').addEventListener('click', creaturesAdminSpMetaSave);
  _creEl('cre-type-add').addEventListener('click', () => { _creEl('cre-types').appendChild(_creTypeRow({ names: {}, status: 'active', sort: 100 }, true)); });
  _creEl('cre-pub-btn').addEventListener('click', creaturesAdminPublishSpecies);
  _creEl('cre-ed-add').addEventListener('click', () => { if (_cre) _creEl('cre-eds').appendChild(_creEdRow({ names: {}, channels: {}, status: 'draft', cap: 0, speciesId: _cre.species[0]?.id }, _cre, true)); });
}
