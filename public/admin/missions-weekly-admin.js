/**
 * missions-weekly-admin.js — Carte « 📅 Missions de la semaine » de 🎯 Missions (#217) : réglages, modèles, simulation et bilan.
 * Même brouillon et même publication que les missions du jour (« Publier… » en haut de la page). Utilise api(), aiEl(), addCell(),
 * ptMessage(), admZone() et l'état `_mq` de admin.js (appelé par loadMissions()).
 */
'use strict';

const _mwZone = admZone(document.getElementById('mq-week'));   // saisie protégée (#61)
let _mw = null;      // section en cours de saisie
let _mwCur = null;   // identifiant du modèle ouvert
const _mwId = id => document.getElementById(id);
const _mwItem = r => (r.item ? `${r.item} ` : '');
const mwRewardText = list => (list ?? []).map(r => `${_mq.week.rewardKinds[r.kind]?.label ?? r.kind} ${_mwItem(r)}×${r.qty}`).join(' + ') || '—';
const mwBandText = b => `dès ${b.fromDepth} m : ${b.target} → ${mwRewardText(b.reward)}`;
const mwFieldText = (f, v) => (v == null ? '—' : f === 'completion' ? mwRewardText(v) : f === 'missions' ? v.map(m => `${m.active ? '' : '(archivée) '}${m.names.fr} [${m.bands.map(mwBandText).join(' ; ')}]`).join(' · ')
  : typeof v === 'boolean' ? (v ? 'oui' : 'non') : String(v));
const MW_FIELDS = { enabled: 'Ouvertes', count: 'Missions par semaine', refBlocks: 'Blocs de référence', missions: 'Modèles', completion: 'Récompense finale' };

const _mwOpts = (list, value) => list.map(([v, label]) => { const o = aiEl('option', { value: v }, label); o.selected = v === value; return o; });
/** Une récompense modifiable : nature, objet autorisé, quantité. */
function _mwRewardInputs(list, label) {
  const r = list[0] ?? null, box = aiEl('span', { class: 'mw-reward' });
  const kind = aiEl('select', { 'aria-label': `${label} : nature`, 'data-k': 'kind' }), item = aiEl('select', { 'aria-label': `${label} : objet`, 'data-k': 'item' });
  const qty = aiEl('input', { type: 'number', min: '1', step: '1', 'aria-label': `${label} : quantité`, 'data-k': 'qty', style: 'width:6em' });
  kind.append(..._mwOpts([['', 'Aucune'], ...Object.entries(_mq.week.rewardKinds).map(([k, d]) => [k, `${d.label} (max ${d.max})`])], r?.kind ?? ''));
  const sync = () => {
    const items = _mq.week.items[kind.value];
    item.textContent = '';
    item.append(..._mwOpts((items ?? []).map(i => [i, i]), r?.item));
    item.hidden = !items; qty.hidden = !kind.value;
  };
  kind.addEventListener('change', sync);
  qty.value = String(r?.qty ?? 1);
  sync();
  box.append(kind, item, qty);
  return box;
}
const _mwReadReward = box => {
  const v = k => box.querySelector(`[data-k="${k}"]`), kind = v('kind').value;
  return kind ? [{ kind, ...(v('item').hidden ? {} : { item: v('item').value }), qty: Number(v('qty').value) }] : [];
};

function mwRender() {
  const src = _mq.draft?.weekly ?? _mq.published.weekly;
  if (_mw && admZoneDirty(_mwZone)) return;
  _mw = JSON.parse(JSON.stringify(src));
  _mwId('mw-src').textContent = _mq.draft?.changes?.some(c => c.kind === 'weekly') ? '— brouillon (non publié)' : `— version ${_mq.published.version} en vigueur`;
  _mwId('mw-enabled').checked = _mw.enabled;
  _mwId('mw-count').value = String(_mw.count);
  _mwId('mw-ref').value = String(_mw.refBlocks);
  const fin = _mwId('mw-final');
  fin.textContent = '';
  fin.appendChild(_mwRewardInputs(_mw.completion, 'Récompense finale'));
  const caps = _mq.week.caps;
  _mwId('mw-caps').textContent = `Plafonds par joueur et par semaine : ${caps.gems} gemmes, ${caps.fragments} fragment. Jamais d'œuf ni d'objet rare.`;
  const add = _mwId('mw-add-type');
  if (!add.options.length) add.append(..._mwOpts(Object.entries(_mq.week.types).map(([k, d]) => [k, d.label]), ''));
  mwRenderList();
  mwEdit(null);
  admZoneClean(_mwZone);
  mwLoadStats();
}

function mwRenderList() {
  const body = _mwId('mw-body');
  body.textContent = '';
  for (const m of _mw.missions) {
    const tr = body.insertRow();
    addCell(tr, `${m.icon} ${m.names.fr || m.id}`);
    addCell(tr, _mq.week.types[m.type].label);
    addCell(tr, m.bands.map(mwBandText).join(' · '));
    addCell(tr, !m.active ? 'archivée' : m.always ? 'chaque semaine' : `tirée (poids ${m.weight})`);
    const b = aiEl('button', { type: 'button', class: 'btn btn-outline', 'aria-label': `Modifier ${m.names.fr || m.id}` }, 'Modifier');
    b.addEventListener('click', () => { if (mwApplyEdit()) mwEdit(m.id); });
    tr.insertCell().appendChild(b);
  }
  if (!_mw.missions.length) { const tr = body.insertRow(); addCell(tr, 'Aucun modèle : chargez la proposition ou ajoutez-en un.'); tr.cells[0].colSpan = 5; }
}

function mwEdit(id) {
  const box = _mwId('mw-edit'), m = _mw.missions.find(x => x.id === id);
  _mwCur = m ? id : null;
  box.textContent = '';
  box.classList.toggle('hidden', !m);
  if (!m) return;
  const type = _mq.week.types[m.type];
  box.appendChild(aiEl('h4', {}, `${m.icon} ${m.names.fr || m.id} — ${type.label}`));
  box.appendChild(aiEl('p', { class: 'muted' }, `Compteur : ${type.source} Objectif maximum : ${type.cap}.`));
  const flags = aiEl('div', { class: 'nw-opts-grid' });
  const check = (k, label) => { const l = aiEl('label', { class: 'adm-check' }), i = aiEl('input', { type: 'checkbox', 'data-f': k }); i.checked = m[k]; l.append(i, ` ${label}`); return l; };
  const field = (k, label, value, attrs = {}) => { const l = aiEl('label', {}, label), i = aiEl('input', { 'data-f': k, ...attrs }); i.value = value ?? ''; l.appendChild(i); return l; };
  flags.append(check('active', 'Active'), check('always', 'Présente chaque semaine'), field('weight', 'Poids du tirage', m.weight, { type: 'number', min: '1', max: '100' }),
    field('icon', 'Emoji de secours', m.icon, { maxlength: '8' }), field('image', 'Image (chemin du jeu ou de l\'atelier)', m.image));
  box.appendChild(flags);
  const texts = aiEl('details', {});
  texts.appendChild(aiEl('summary', {}, 'Textes ({t} = objectif, {s} = pluriel)'));
  const grid = aiEl('div', { class: 'nw-opts-grid' });
  for (const l of MQ_LANGS) grid.append(field(`names.${l}`, `Nom ${l.toUpperCase()}`, m.names[l], { maxlength: '40' }), field(`descs.${l}`, `Texte ${l.toUpperCase()}`, m.descs[l], { maxlength: '120' }));
  texts.appendChild(grid);
  box.appendChild(texts);
  const table = aiEl('table', { class: 'bk-table' }), wrap = aiEl('div', { class: 'bk-table-wrap' });
  table.innerHTML = '<thead><tr><th>À partir de (m)</th><th>Objectif</th><th>Récompense</th><th></th></tr></thead><tbody></tbody>';
  const row = b => {
    const tr = table.tBodies[0].insertRow(), num = (k, v, max) => { const i = aiEl('input', { type: 'number', min: '1', max: String(max), 'data-b': k, 'aria-label': k === 'fromDepth' ? 'À partir de (m)' : 'Objectif', style: 'width:6em' }); i.value = String(v); return i; };
    tr.insertCell().appendChild(num('fromDepth', b.fromDepth, 100000));
    tr.insertCell().appendChild(num('target', b.target, type.cap));
    tr.insertCell().appendChild(_mwRewardInputs(b.reward, `Dès ${b.fromDepth} m`));
    const del = aiEl('button', { type: 'button', class: 'btn btn-outline', 'aria-label': 'Retirer cette tranche' }, '✕');
    del.addEventListener('click', () => tr.remove());
    tr.insertCell().appendChild(del);
  };
  m.bands.forEach(row);
  wrap.appendChild(table);
  box.appendChild(wrap);
  const more = aiEl('button', { type: 'button', class: 'btn btn-outline' }, '＋ Tranche');
  more.addEventListener('click', () => row({ ...m.bands[m.bands.length - 1], fromDepth: m.bands[m.bands.length - 1].fromDepth + 100 }));
  box.appendChild(more);
  box.scrollIntoView({ block: 'nearest' });
}

/** Reporte la fiche ouverte dans la section en cours (contrôles définitifs : serveur). */
function mwApplyEdit() {
  const m = _mw.missions.find(x => x.id === _mwCur), box = _mwId('mw-edit');
  if (!m) return true;
  for (const i of box.querySelectorAll('[data-f]')) {
    const [k, l] = i.dataset.f.split('.');
    if (l) m[k][l] = i.value; else m[k] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? Number(i.value) : i.value || null;
  }
  const bands = [...box.querySelectorAll('tbody tr')].map(tr => ({ fromDepth: Number(tr.querySelector('[data-b="fromDepth"]').value), target: Number(tr.querySelector('[data-b="target"]').value), reward: _mwReadReward(tr.querySelector('.mw-reward')) }));
  if (!bands.length) { ptMessage('mw-msg', 'Gardez au moins une tranche de profondeur.', false); return false; }
  m.bands = bands;
  return true;
}
function mwRead() {
  if (!mwApplyEdit()) return null;
  return { ..._mw, enabled: _mwId('mw-enabled').checked, count: Number(_mwId('mw-count').value), refBlocks: Number(_mwId('mw-ref').value), completion: _mwReadReward(_mwId('mw-final')) };
}

_mwId('mw-save').addEventListener('click', async () => {
  const weekly = mwRead();
  if (!weekly) return;
  const { ok, data } = await api('PUT', '/api/admin/missions/draft/weekly', { weekly });
  if (!ok) { ptMessage('mw-msg', data?.error || 'Erreur.', false); return; }
  admZoneClean(_mwZone);
  ptMessage('mw-msg', data.draftDropped ? 'Aucun changement par rapport à la version en vigueur.' : 'Brouillon enregistré. Rien ne change en jeu avant « Publier… » ; les semaines déjà attribuées ne changent jamais.', true);
  loadMissions();
});
_mwId('mw-proposal').addEventListener('click', async () => {
  if (admZoneDirty(_mwZone) && !await admConfirm({ title: 'Remplacer la saisie par la proposition ?', text: 'Les modifications non enregistrées de cette carte sont perdues.', impact: ['Rien ne change pour les joueurs.'], ok: 'Remplacer' })) return;
  const { ok, data } = await api('PUT', '/api/admin/missions/draft/weekly', { weekly: _mq.week.proposal });
  ptMessage('mw-msg', ok ? 'Proposition chargée dans le brouillon.' : (data?.error || 'Erreur.'), ok);
  admZoneClean(_mwZone);
  if (ok) loadMissions();
});
_mwId('mw-add').addEventListener('click', () => {
  if (!mwApplyEdit()) return;
  const type = _mwId('mw-add-type').value;
  let id = type, n = 2;
  while (_mw.missions.some(m => m.id === id)) id = `${type}_${n++}`;
  _mw.missions.push({ id, type, active: true, always: false, weight: 10, icon: '🎯', image: null, names: { fr: '', en: '', nl: '', es: '' }, descs: { fr: '{t}', en: '{t}', nl: '{t}', es: '{t}' },
    bands: [{ fromDepth: 1, target: 1, reward: [{ kind: 'material', item: 'bois', qty: 1 }] }] });
  mwRenderList();
  mwEdit(id);
});
_mwId('mw-simulate').addEventListener('click', async () => {
  const out = _mwId('mw-sim-out'), weekly = mwRead();
  if (!weekly) return;
  out.textContent = 'Calcul…';
  const { ok, data } = await api('POST', '/api/admin/missions/weekly/simulate', { weekly, weeks: 4 });
  out.textContent = '';
  if (!ok) { out.appendChild(aiEl('p', { class: 'error' }, data?.error || 'Erreur.')); return; }
  for (const p of data.profiles) {
    const d = aiEl('details');
    d.appendChild(aiEl('summary', {}, `${p.label} — ${p.level} m`));
    for (const w of p.plans) {
      d.appendChild(aiEl('p', { class: 'mw-sim-week' }, `Semaine ${w.week} : ${w.missions.map(m => `${m.name} ${m.target} (${mwRewardText(m.reward)})`).join(' · ')}`));
    }
    const off = p.plans[0]?.excluded ?? [];
    if (off.length) d.appendChild(aiEl('p', { class: 'muted' }, `Écartées : ${off.map(x => `${x.id} (${x.reason})`).join(' · ')}`));
    out.appendChild(d);
  }
});

async function mwLoadStats() {
  const { ok, data } = await api('GET', '/api/admin/missions/weekly/stats');
  const body = _mwId('mw-stats');
  body.textContent = '';
  for (const w of (ok ? data.weeks : [])) {
    const tr = body.insertRow();
    for (const v of [w.name ?? `Saison ${w.seasonId}`, w.players, `${w.claimed}/${w.missions}`, w.completed]) addCell(tr, String(v));
  }
  if (!body.rows.length) { const tr = body.insertRow(); addCell(tr, 'Aucune semaine attribuée.'); tr.cells[0].colSpan = 4; }
}

/** Semaine d'un joueur, sous ses missions du jour (lecture seule). */
function mwInspect(week) {
  const box = aiEl('div', { class: 'mq-insp-week' });
  box.appendChild(aiEl('h4', {}, '📅 Semaine'));
  if (!week) { box.appendChild(aiEl('p', { class: 'muted' }, 'Aucune mission de la semaine attribuée pour la saison en cours.')); return box; }
  box.appendChild(aiEl('p', { class: 'muted' }, `Catalogue v${week.catalogVersion} · profondeur de référence ${week.profile.level} m · ${week.completion.claimed}/${week.completion.total} réclamées`));
  const ul = aiEl('ul');
  for (const m of week.missions) ul.appendChild(aiEl('li', {}, `${m.claimed ? '✓ ' : ''}${mqFill(m.descs.fr, m.target)} — ${m.progress}/${m.target} — ${mwRewardText(m.reward)}`));
  box.appendChild(ul);
  return box;
}
