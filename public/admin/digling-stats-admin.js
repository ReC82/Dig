/**
 * digling-stats-admin.js — Carte « 📈 Statistiques des Diglings » de 🏡 Mon village → Niveaux & forge (#254) : progression par profil, initiative, vitesse
 * d'expédition, exceptions par espèce, tableau comparatif et journal. Les valeurs simulées viennent du serveur (diglingStats.js). Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _dsZone = typeof admZone === 'function' ? admZone(document.getElementById('dst-card')) : null;   // saisie protégée (#61)
const _DS_PROFILE = { equilibre: 'Équilibré', robuste: 'Robuste', offensif: 'Offensif', agile: 'Agile' };
const _dsNum = n => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const _dsTime = ms => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`; };

async function diglingStatsAdminLoad() {
  if (!document.getElementById('dst-growth')) return;
  const r = await api('GET', '/api/admin/digling-stats');
  if (!r.ok) { adMessage('dst-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderDiglingStatsAdmin(r.data, !(_dsZone && admZoneDirty(_dsZone)));
}

function _dsInput(value, lim, label, data) {
  const i = document.createElement('input'); i.type = 'number'; i.step = 'any'; [i.min, i.max] = lim.map(String); i.style.width = '5.5em';
  i.value = value == null ? '' : String(value); i.setAttribute('aria-label', label); Object.assign(i.dataset, data); return i;
}

function renderDiglingStatsAdmin(d, form = true) {
  const s = d.settings, L = d.limits;
  document.getElementById('dst-status').textContent = `${s.enabled ? 'Progression active' : 'Progression coupée : statistiques de naissance et durée de base'} · version ${s.version}${s.updatedAt ? ` (${s.updatedAt} UTC, ${s.updatedBy})` : ' (valeurs de départ)'} · récolte ordinaire : ${_dsTime(d.baseMs)}, jamais sous ${_dsTime(d.floorMs)}.`;
  if (form) {
    document.getElementById('dst-enabled').checked = s.enabled;
    const g = document.getElementById('dst-growth'); g.textContent = '';
    for (const p of d.profiles) {
      const tr = document.createElement('tr'); mbCell(tr, _DS_PROFILE[p]);
      for (const k of ['hp', 'atk', 'def']) { const td = document.createElement('td'); td.appendChild(_dsInput(s.growth[p][k], L.growth[k], `${_DS_PROFILE[p]} : ${k}`, { p, k })); tr.appendChild(td); }
      g.appendChild(tr);
    }
    const f = document.getElementById('dst-fields'); f.textContent = '';
    const line = (label, value, lim, data) => { const l = document.createElement('label'); l.style.cssText = 'display:flex;justify-content:space-between;gap:10px;align-items:center;margin:4px 0'; l.append(label, _dsInput(value, lim, label, data)); f.appendChild(l); };
    line('Initiative gagnée par niveau (points)', s.initiative, L.initiative, { f: 'initiative' });
    line('Vitesse d\'expédition gagnée par niveau (points de %)', s.trip.perLevel, L.perLevel, { f: 'perLevel' });
    line('Vitesse d\'expédition maximale (%)', s.trip.max, L.max, { f: 'max' });
    for (const t of d.types) line(`Vitesse au niveau 1, type ${t} (%)`, s.trip.base[t], L.base, { t });
  }
  const b = document.getElementById('dst-rows'), cell = (tr, v) => mbCell(tr, v); b.textContent = '';
  document.getElementById('dst-head').textContent = `PV / attaque / défense / initiative, puis durée d'une récolte, aux niveaux ${d.levels.join(', ')}. Valeurs moyennes de l'espèce, avant l'écart individuel de naissance.`;
  for (const x of d.species) {
    const tr = document.createElement('tr'); tr.dataset.species = x.id; cell(tr, `${x.name} (${x.rarity}, ${x.type})`);
    const td = document.createElement('td'), sel = document.createElement('select'); sel.setAttribute('aria-label', `${x.name} : profil`);
    for (const [v, t] of [['', `Automatique (${_DS_PROFILE[x.auto]})`], ...Object.entries(_DS_PROFILE)]) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); }
    sel.value = x.forced?.profile ?? ''; td.appendChild(sel); tr.appendChild(td);
    const tv = document.createElement('td'), inp = _dsInput(x.forced?.trip, L.base, `${x.name} : vitesse au niveau 1`, {}); inp.placeholder = 'type'; tv.appendChild(inp); tr.appendChild(tv);
    for (const a of x.at) cell(tr, `${_dsNum(a.hp)} / ${_dsNum(a.atk)} / ${_dsNum(a.def)} / ${_dsNum(a.speed)} · ${_dsTime(a.tripMs)}`);
    const ts = document.createElement('td'), btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn btn-secondary'; btn.textContent = 'Appliquer';
    btn.addEventListener('click', () => _dsSave({ species: { [x.id]: { profile: sel.value || null, trip: inp.value === '' ? null : Number(inp.value) } } })); ts.appendChild(btn); tr.appendChild(ts); b.appendChild(tr);
  }
  const log = document.getElementById('dst-recent'); log.textContent = '';
  for (const r of d.recent) {
    const tr = document.createElement('tr'), { from, to } = JSON.parse(r.details), diff = [];
    const walk = (a, z, path) => { for (const k of new Set([...Object.keys(a ?? {}), ...Object.keys(z ?? {})])) { const x = a?.[k], y = z?.[k]; if (JSON.stringify(x) === JSON.stringify(y)) continue; if (x && y && typeof x === 'object' && typeof y === 'object') walk(x, y, [...path, k]); else diff.push(`${[...path, k].join('.')} : ${JSON.stringify(x) ?? '—'} → ${JSON.stringify(y) ?? '—'}`); } };
    walk(from, to, []); cell(tr, r.at); cell(tr, r.actor); cell(tr, diff.join(' ; ')); log.appendChild(tr);
  }
  if (form && _dsZone) admZoneClean(_dsZone);
}

async function _dsSave(body) {
  const r = await api('PUT', '/api/admin/digling-stats', body);
  if (!r.ok) { adMessage('dst-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('dst-msg', r.data.changed ? 'Réglages enregistrés : valables pour les prochains combats et départs.' : 'Aucun changement.', true);
  renderDiglingStatsAdmin(r.data);
}

document.getElementById('dst-save')?.addEventListener('click', () => {
  const n = i => (i.value === '' ? null : Number(i.value)), body = { enabled: document.getElementById('dst-enabled').checked, growth: {}, trip: { base: {} } };
  for (const i of document.querySelectorAll('#dst-growth input')) (body.growth[i.dataset.p] ??= {})[i.dataset.k] = n(i);
  for (const i of document.querySelectorAll('#dst-fields input')) { if (i.dataset.t) body.trip.base[i.dataset.t] = n(i); else if (i.dataset.f === 'initiative') body.initiative = n(i); else body.trip[i.dataset.f] = n(i); }
  _dsSave(body);
});
