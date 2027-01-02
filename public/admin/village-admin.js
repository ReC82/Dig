/**
 * village-admin.js — Rubrique « 🏡 Mon village » (#136 ; rubrique propre depuis #162, sous-rubriques Terrain, Bâtiments, Niveaux, Journaux).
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
  const stTd = td();
  _vilOpt(stTd.appendChild(document.createElement('select')), d.statuses, c.status || 'hidden').className = 'vil-status';
  // #162 : état réellement vu par un joueur inscrit (diffère du statut saisi pour un type à porte, ex. l'incubateur)
  const eff = !isNew && d.catalogEffective?.[c.id];
  if (eff) {
    const note = document.createElement('div');
    note.className = 'vil-eff muted';
    note.style.cssText = 'font-size:0.74rem;margin-top:2px';
    note.textContent = `en jeu : ${eff.status}${eff.gated ? ' (piloté par 🥚 Diglings → Incubateur & parrainage)' : ''}`;
    if (eff.test) note.textContent += ' (recette : drapeau crops, coût non débité)';
    if (eff.status !== c.status) note.style.color = 'var(--gold)';
    stTd.appendChild(note);
  }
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

/** Barème par extension (#199) : une ligne par rang, la dernière seule peut être retirée (rangs contigus). */
function _vilRanks(list) {
  const tb = document.getElementById('vil-ranks');
  tb.textContent = '';
  list.forEach((r, i) => {
    const tr = document.createElement('tr');
    const cell = x => { const td = document.createElement('td'); td.append(x); tr.appendChild(td); };
    const input = (k, type, value, label, css) => { const e = document.createElement('input'); e.type = type; e.dataset.k = k; e.value = value; e.style.cssText = css; e.setAttribute('aria-label', `Extension ${i + 1} : ${label}`); return e; };
    cell(String(i + 1));
    cell(input('materials', 'text', Object.entries(r.materials).map(([k, q]) => `${k}=${q}`).join('; '), 'matériaux', 'width:22em'));
    cell(input('minutes', 'number', String(r.durationSec / 60), 'durée en minutes', 'width:6em'));
    cell(input('house', 'number', String(r.houseLevel), 'niveau de maison', 'width:4em'));
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'btn btn-secondary'; del.textContent = '✕'; del.title = 'Retirer ce rang'; del.hidden = i !== list.length - 1;
    del.addEventListener('click', () => _vilRanksEdit(l => l.slice(0, -1)));
    cell(del);
    tb.appendChild(tr);
  });
}
function _vilRanksRead() {
  return [...document.querySelectorAll('#vil-ranks tr')].map(tr => {
    const v = k => tr.querySelector(`[data-k="${k}"]`).value;
    const rec = vilParseRecipe(v('materials'));
    if (rec.coins || rec.gems || rec.fragments) throw new Error('Extensions : matériaux seulement dans le tableau (pièces et fragments : listes au-dessus).');
    return { materials: rec.materials, durationSec: Math.round(Number(v('minutes')) * 60), houseLevel: Number(v('house')) };
  });
}
function _vilRanksEdit(fn) {
  try { _vilRanks(fn(_vilRanksRead())); } catch (e) { adMessage('vil-msg', e.message, false); return; }
  document.getElementById('vil-ranks').dispatchEvent(new Event('input', { bubbles: true }));   // saisie protégée (#61)
}
document.getElementById('vil-rank-add')?.addEventListener('click', () => _vilRanksEdit(l => [...l, l.length ? structuredClone(l[l.length - 1]) : { materials: { pierre: 20 }, durationSec: 900, houseLevel: 1 }]));
document.getElementById('vil-rank-default')?.addEventListener('click', () => _vilRanksEdit(() => (_vil ? _vil.proposedParcelRanks : [])));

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
  const pc = document.getElementById('vil-pcoins');
  if (pc) { pc.value = (s.parcelCoins || []).join(', '); pc.placeholder = `vide = barème actuel · proposé : ${(d.proposedParcelCoins || []).join(', ')}`; }
  const fr = document.getElementById('vil-pfrag');
  if (fr) { fr.value = (s.parcelFragments || []).join(', '); fr.placeholder = `vide = aucun · proposé : ${(d.proposedParcelFragments || []).join(', ')}`; }
  document.getElementById('vil-lp').value = s.longPressMs;
  document.getElementById('vil-land').value = vilRecipeText(s.landRecipe);
  document.getElementById('vil-parcel').value = vilRecipeText(s.parcelRecipe);
  _vilRanks(s.parcelRanks || []);
  document.getElementById('vil-slots').value = s.workSlots ?? 1;
  document.getElementById('vil-housecap').checked = s.houseCap !== 0;   // #297
  document.getElementById('vil-pilots').value = (d.levelsPilots || []).map(p => p.username).join(', ');
  _vilLevels(d);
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
      ...(document.getElementById('vil-pcoins') ? { parcelCoins: document.getElementById('vil-pcoins').value } : {}),
      ...(document.getElementById('vil-pfrag') ? { parcelFragments: document.getElementById('vil-pfrag').value } : {}),
      longPressMs: Number(document.getElementById('vil-lp').value),
      landRecipe: vilParseRecipe(document.getElementById('vil-land').value),
      parcelRecipe: vilParseRecipe(document.getElementById('vil-parcel').value),
      parcelRanks: _vilRanksRead(),
      workSlots: Number(document.getElementById('vil-slots').value),
      houseCap: document.getElementById('vil-housecap').checked ? 1 : 0,
      levelsPilots: document.getElementById('vil-pilots').value,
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

/** Tables des niveaux (une par type ayant des niveaux, + la maison) : mode, lignes éditables, ajout de ligne. */
function _vilLevels(d) {
  const box = document.getElementById('vil-levels');
  if (!box) return;
  box.textContent = '';
  const tables = [...(d.levelTables || [])];
  let newTracks = null;
  const sel = document.createElement('select');
  for (const c of d.catalog) if (!tables.some(t => t.type === c.id)) { const o = document.createElement('option'); o.value = c.id; o.textContent = c.id; sel.appendChild(o); }
  for (const t of tables) {
    const wrap = document.createElement('div');
    wrap.className = 'vil-lv-table'; wrap.dataset.type = t.type; wrap.dataset.kind = t.kind;
    wrap.style.margin = '10px 0';
    const head = document.createElement('div');
    const titleEl = document.createElement('strong'); titleEl.textContent = `${t.type} (${t.kind}) — mode `;
    head.appendChild(titleEl);
    const mode = _vilOpt(document.createElement('select'), d.levelModes || ['off', 'pilot', 'on'], t.mode);
    mode.className = 'vil-lv-mode';
    head.appendChild(mode);
    const track = t.kind === 'forge_track';
    const used = track ? (d.stats.forge || []).filter(x => `${t.sharedModeWith}.${x.track}` === t.type).map(x => `niv. ${x.level} : ${x.n}${x.working ? ` (${x.working} en travaux)` : ''}`).join(', ')
      : (d.stats.levels || []).filter(x => x.type === t.type).map(x => `niv. ${x.level} : ${x.n}`).join(', ');
    head.appendChild(document.createTextNode(track ? ` · branche Forge (${t.material}${t.rarity ? `, ${t.rarity}, palier ${t.tier}` : ''}${t.legacy ? ', historique' : ''}), mode commun à toutes les branches · joueurs réels : ${used || 'aucun'}`
      : t.tiers ? ` · niveaux du BÂTIMENT Forge (#180) : chaque niveau ouvre les branches d'une rareté ; mode PROPRE aux paliers (off = seulement Pierre/Charbon) · bâtiments réels : ${used || 'aucun'}`
      : ` · bâtiments réels : ${used || 'aucun'}`));
    wrap.appendChild(head);
    const eff = Object.keys((d.levelEffects || {})[t.kind] || {});
    const table = document.createElement('table');
    table.innerHTML = '<thead><tr><th>Niveau</th><th>Recette (coins=…; gems=…; matériau=…)</th><th>Durée (h)</th></tr></thead>';
    const hr = table.querySelector('tr');
    for (const k of eff) { const th = document.createElement('th'); th.textContent = (d.levelEffects[t.kind][k] || {}).label || k; hr.appendChild(th); }
    const tb = document.createElement('tbody');
    const addRow = r => {
      const tr = document.createElement('tr');
      const lv = tb.children.length + 1;
      tr.dataset.level = String(lv);
      mbCell(tr, String(lv));
      const rc = document.createElement('td');
      const first = lv === 1 && t.kind !== 'forge_track';   // branche de Forge : le niveau 1 est une amélioration payante
      rc.appendChild(first ? Object.assign(document.createElement('span'), { textContent: 'construction (recette du catalogue)', className: 'muted' })
        : _vilInput('text', vilRecipeText(r.recipe || { coins: 0 }), { class: 'vil-lv-recipe', style: 'width:22em' }));
      tr.appendChild(rc);
      const du = document.createElement('td');
      du.appendChild(first ? document.createTextNode('—') : _vilInput('number', Math.round(((r.durationSec || 0) / 3600) * 100) / 100, { class: 'vil-lv-dur', min: 0, max: 2160, step: 0.25, style: 'width:6em' }));
      tr.appendChild(du);
      for (const k of eff) { const td = document.createElement('td'); td.appendChild(_vilInput('number', r.effects?.[k] ?? 0, { 'data-eff': k, class: 'vil-lv-eff', style: 'width:5em' })); tr.appendChild(td); }
      tb.appendChild(tr);
    };
    if (t.lands) { const p = document.createElement('p'); p.className = 'muted vil-lands'; p.textContent = `Parcelles possibles par niveau (selon le tableau des extensions, la couronne et le maximum) : ${t.lands.map(([l, n]) => `niv. ${l} = ${n}`).join(' · ')}. Pour en ouvrir, demande ce niveau de maison dans de nouvelles lignes d'extension.`; wrap.appendChild(p); }   // #258
    for (const r of (t.levels.length ? t.levels : [{ level: 1, effects: {} }])) addRow(r);
    table.appendChild(tb);
    const sc = document.createElement('div'); sc.style.overflowX = 'auto'; sc.appendChild(table);
    wrap.appendChild(sc);
    const add = document.createElement('button'); add.type = 'button'; add.className = 'btn btn-sm'; add.textContent = '＋ Niveau';
    add.addEventListener('click', () => { const last = tb.lastElementChild, effects = {}; if (last) for (const i of last.querySelectorAll('.vil-lv-eff')) effects[i.dataset.eff] = Number(i.value); addRow({ recipe: { coins: 0 }, durationSec: 0, effects }); });
    const del = document.createElement('button'); del.type = 'button'; del.className = 'btn btn-sm'; del.textContent = '− Dernier niveau';
    del.addEventListener('click', () => { if (tb.children.length > 1) tb.lastElementChild.remove(); });
    const save = document.createElement('button'); save.type = 'button'; save.className = 'btn btn-primary btn-sm'; save.textContent = `Enregistrer les niveaux de ${t.type}`;
    save.addEventListener('click', () => villageAdminSaveLevels(wrap));
    wrap.append(add, ' ', del, ' ', save);
    if (track && !t.legacy) {
      if (!newTracks) {
        newTracks = document.createElement('details');
        const sm = document.createElement('summary');
        sm.textContent = `Nouvelles branches de la Forge (#180) — visibles seulement si les paliers du bâtiment sont ouverts`;
        newTracks.appendChild(sm);
        box.appendChild(newTracks);
      }
      newTracks.appendChild(wrap);
    } else box.appendChild(wrap);
  }
  _vilForgeSets(d, box);
  if (sel.options.length) {
    const row = document.createElement('p');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm'; b.textContent = '＋ Table de niveaux pour';
    b.addEventListener('click', () => {
      const c = d.catalog.find(x => x.id === sel.value);
      if (c) _vilLevels({ ...d, levelTables: [...tables, { type: c.id, kind: c.kind, mode: 'off', levels: [] }] });
    });
    row.append(b, ' ', sel);
    box.appendChild(row);
  }
}

/**
 * Barèmes versionnés de la Forge (#180) : comparaison par branche (matériau cible par niveau, jeu actif reconnu) et
 * application EXPLICITE d'un jeu à toutes les branches. Les acquis, stocks et travaux en cours ne changent pas.
 */
function _vilForgeSets(d, box) {
  const fs = d.forgeRecipeSets;
  if (!fs || !fs.tracks) return;
  const det = document.createElement('details');
  det.style.margin = '10px 0';
  const sm = document.createElement('summary');
  const counts = {};
  for (const t of fs.tracks) counts[t.matches || 'personnalisé'] = (counts[t.matches || 'personnalisé'] || 0) + 1;
  sm.textContent = `Barèmes versionnés de la Forge (#180) — actif : ${Object.entries(counts).map(([k, n]) => `${k} × ${n}`).join(', ')}`;
  det.appendChild(sm);
  const p = document.createElement('p'); p.className = 'muted';
  p.textContent = 'Matériau cible par niveau (+1 … +5). v2 : pièces, fragments et durées identiques à v1 ; combustible charbon, métal fer, or aux niveaux 3+ ; un rôle déjà tenu par la cible = une seule ligne. v3 (#183) : n pierres d\'affinité au niveau n, applicable seulement quand le Sanctuaire est ouvert à tous. Appliquer un jeu ne refacture rien et ne touche ni niveaux acquis ni travaux en cours.';
  det.appendChild(p);
  const table = document.createElement('table');
  const th = ['Branche', 'Rareté', 'Actif'];
  for (const s of fs.sets) th.push(`${s.id} (cible)`);
  table.innerHTML = `<thead><tr>${th.map(x => `<th>${x}</th>`).join('')}</tr></thead>`;
  const tb = document.createElement('tbody');
  for (const t of fs.tracks) {
    const tr = document.createElement('tr');
    mbCell(tr, `${t.material}${t.legacy ? ' (historique)' : ''}`);
    mbCell(tr, `${t.rarity || '?'} · palier ${t.tier}`);
    mbCell(tr, t.matches || 'personnalisé');
    for (const s of fs.sets) {
      const rows = t.sets[s.id] || [];
      const key = s.id.startsWith('v3') ? `affinite_${t.material}` : t.material;
      mbCell(tr, rows.map(r => r.recipe.materials[key] ?? 0).join(' / '));
    }
    tb.appendChild(tr);
  }
  table.appendChild(tb);
  const sc = document.createElement('div'); sc.style.overflowX = 'auto'; sc.appendChild(table);
  det.appendChild(sc);
  const row = document.createElement('p');
  for (const s of fs.sets.filter(x => x.applicable)) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm'; b.textContent = `Appliquer ${s.id} à toutes les branches`;
    b.addEventListener('click', async () => {
      if (!confirm(`Appliquer le barème ${s.label} à TOUTES les branches de la Forge ? Les prochaines améliorations des joueurs utiliseront ce barème (journalisé, version +1). Rien n'est refacturé ni remboursé.`)) return;
      const r = await api('POST', '/api/admin/village/forge-recipes', { set: s.id });
      if (!r.ok) { adMessage('vil-lv-msg', r.data?.error || 'Application refusée.', false); return; }
      renderVillageAdmin(r.data);
      adMessage('vil-lv-msg', `Barème ${s.id} appliqué : ${(r.data.applied?.changed || []).length} branche(s) modifiée(s).`, true);
    });
    row.append(b, ' ');
  }
  det.appendChild(row);
  box.appendChild(det);
}

async function villageAdminSaveLevels(wrap) {
  const type = wrap.dataset.type;
  let levels;
  try {
    levels = [...wrap.querySelectorAll('tbody tr')].map(tr => {
      const level = Number(tr.dataset.level);
      const effects = {};
      for (const i of tr.querySelectorAll('.vil-lv-eff')) effects[i.dataset.eff] = Number(i.value);
      const rec = tr.querySelector('.vil-lv-recipe');
      const dur = tr.querySelector('.vil-lv-dur');
      return { level, effects, recipe: rec ? vilParseRecipe(rec.value) : undefined, durationSec: dur ? Math.round(Number(dur.value) * 3600) : 0 };
    });
  } catch (e) { adMessage('vil-lv-msg', e.message, false); return; }
  const mode = wrap.querySelector('.vil-lv-mode').value;
  if (mode !== 'off' && !confirm(`Mode « ${mode} » pour ${type} : ${mode === 'on' ? 'TOUS les inscrits' : 'les comptes pilotes'} verront les niveaux et le plafond s'appliquera (pièces et matériaux réels). Continuer ?`)) return;
  const r = await api('PUT', `/api/admin/village/levels/${encodeURIComponent(type)}`, { mode, levels });
  if (!r.ok) { adMessage('vil-lv-msg', r.data?.error || 'Enregistrement refusé.', false); return; }
  renderVillageAdmin(r.data);
  adMessage('vil-lv-msg', r.data.saved?.changed ? `Niveaux de « ${type} » enregistrés (journalisés).` : 'Aucun changement.', true);
}

document.getElementById('vil-save')?.addEventListener('click', villageAdminSave);
document.getElementById('vil-add')?.addEventListener('click', () => {
  if (!_vil) return;
  document.getElementById('vil-cat').appendChild(_vilCatRow({ status: 'hidden', kind: 'decoration', w: 2, h: 2, maxCount: 0, sort: 100, recipe: { coins: 0 } }, _vil, true));
});
