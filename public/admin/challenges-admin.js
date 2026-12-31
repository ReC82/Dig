/**
 * challenges-admin.js — Rubrique « 🧩 Épreuves » : Résonance des filons (#159), Les Galeries oubliées (#251), Épreuve des profondeurs (#245), Tour des mineurs (#246) et salles enfouies (#249), barèmes et suivi ; parties du jour communes (#260).
 * Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _FIL_ITEMS = { bois: 'Bois', pierre: 'Pierre', charbon: 'Charbon', herbes: 'Herbes', roseau: 'Roseaux', baies: 'Baies', rune: 'Rune commune' };
const _FIL_SPECS = { initiation: 'Initiation', facile: 'Facile', moyen: 'Moyen', avance: 'Avancé', expert: 'Expert' };

/** Solution d'une grille, en texte : valeurs et totaux des filons ; numéro du pas de chaque case pour les galeries. */
const _filText = l => Array.from({ length: l.size }, (_, r) => `${l.solution.slice(r * l.size, r * l.size + l.size).join(' ')}  = ${l.rows[r]}`).join('\n');
function _galText(l) {
  const g = l.grid, cell = i => { const k = l.solution.indexOf(i), b = g.beacons.indexOf(i); return `${k >= 0 ? k : g.rocks.includes(i) ? '■' : '·'}${b >= 0 ? `(${b + 1})` : g.bridges.includes(i) ? '=' : ''}`.padStart(6); };
  return Array.from({ length: l.size }, (_, r) => Array.from({ length: l.size }, (_, c) => cell(r * l.size + c)).join('')).join('\n');
}
/** Jeux de réflexion (logicGame.js) : même panneau, préfixe `p` des éléments. */
function _logicAdmin({ p, path, flag, day, text }) {
  const $ = id => document.getElementById(`${p}-${id}`), zone = typeof admZone === 'function' ? admZone($('card')) : null;   // saisie protégée (#61)
  const make = (tag, t) => { const e = document.createElement(tag); if (t != null) e.textContent = t; return e; };
  function render(d, form = true) {
    $('status').textContent = `Drapeau « ${flag} » : ${String(d.feature).toUpperCase()} — ${d.players} joueur(s) ont commencé.`;
    const lines = [...d.levels.map((l, i) => ({ ...l, label: `Niveau ${i + 1}`, reward: d.settings.levels[i] })), { ...d.daily, label: `${day} (${d.daily.slot.slice(2)})`, reward: d.settings.daily.reward }];
    if (form) {
      $('head').textContent = ''; for (const h of ['Grille', 'Difficulté', ...d.rewardItems.map(k => _FIL_ITEMS[k] || k), 'En cours', 'Réussites', 'Rejouées']) $('head').appendChild(make('th', h));
      $('rows').textContent = ''; $('daily').checked = d.settings.daily.enabled;
      for (const l of lines) {
        const tr = make('tr'); mbCell(tr, l.label); mbCell(tr, `${_FIL_SPECS[l.spec] || l.spec} ${l.size} × ${l.size}`);
        for (const k of d.rewardItems) {
          const td = make('td'), i = make('input'); i.type = 'number'; i.min = '0'; i.max = String(d.maxQty[k]); i.step = '1'; i.value = String(l.reward[k] ?? 0); i.dataset.k = k; i.style.width = '5em'; i.setAttribute('aria-label', `${l.label} : ${_FIL_ITEMS[k] || k}`);
          td.appendChild(i); tr.appendChild(td);
        }
        for (const v of [l.started, l.solved, l.replays]) mbCell(tr, String(v));
        $('rows').appendChild(tr);
      }
      if (zone) admZoneClean(zone);
    }
    $('solutions').textContent = '';
    for (const l of lines) { const box = make('div'), pre = make('pre', text(l)); pre.style.margin = '4px 0'; box.append(make('strong', l.label), pre); $('solutions').appendChild(box); }
    $('days').textContent = '';
    for (const x of d.days) { const tr = make('tr'); for (const v of [x.day, _FIL_SPECS[x.spec] || x.spec, x.source === 'generated' ? 'générée' : 'secours', String(x.solved)]) mbCell(tr, v); $('days').appendChild(tr); }
  }
  $('save')?.addEventListener('click', async () => {
    const rows = [...$('rows').querySelectorAll('tr')].map(tr => Object.fromEntries([...tr.querySelectorAll('[data-k]')].map(i => [i.dataset.k, Number(i.value)])));
    const r = await api('PUT', path, { levels: rows.slice(0, -1), daily: { enabled: $('daily').checked, reward: rows[rows.length - 1] } });
    if (!r.ok) { adMessage(`${p}-msg`, r.data?.error || 'Erreur.', false); return; }
    adMessage(`${p}-msg`, r.data.changed ? 'Barème enregistré.' : 'Aucun changement.', true);
    render(r.data);
  });
  return async () => {
    const r = await api('GET', path);
    if (!r.ok) { adMessage(`${p}-msg`, r.data?.error || 'Erreur de chargement.', false); return; }
    render(r.data, !(zone && admZoneDirty(zone)));
  };
}
const filonsAdminLoad = _logicAdmin({ p: 'fil', path: '/api/admin/challenges/filons', flag: 'filons', day: 'Filon du jour', text: _filText });
const galleriesAdminLoad = _logicAdmin({ p: 'gal', path: '/api/admin/challenges/galleries', flag: 'galleries', day: 'Galerie du jour', text: _galText });   // #251

// ── Épreuve des profondeurs (#245) ──
const _svvZone = typeof admZone === 'function' ? admZone(document.getElementById('svv-card')) : null;
const _SVV_RULES = { staminaCost: 'Énergie au départ', levelPct: 'PV et attaque par niveau du Digling (%)', choiceEvery: 'Un choix toutes les … vagues', healPct: 'Soin (% des PV)', shieldPct: 'Bouclier (% des PV)', bossEvery: 'Un gardien toutes les … vagues', maxWaves: 'Dernière vague possible' };
const _SVV_STATS = { hp: 'PV', atk: 'Attaque', def: 'Défense', shield: 'Bouclier', speed: 'Vitesse' };
const _SVV_ITEMS = { bois: 'Bois', herbes: 'Herbes', baies: 'Baies', roseau: 'Roseaux', insectes: 'Insectes', viande: 'Viande', cuir: 'Cuir', croc: 'Croc' };
const _SVV_STATE = { active: 'en cours', lost: 'défaite', left: 'arrêtée', capped: 'terminée', cancelled: 'annulée' };

async function survivalAdminLoad() {
  const r = await api('GET', '/api/admin/challenges/survival');
  if (!r.ok) { adMessage('svv-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderSurvivalAdmin(r.data, !(_svvZone && admZoneDirty(_svvZone)));
}
function renderSurvivalAdmin(d, form = true) {
  const $ = id => document.getElementById(id), make = (tag, text) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; };
  const num = (v, label, set, [lo, hi], step = 1) => { const i = make('input'); i.type = 'number'; i.min = String(lo); i.max = String(hi); i.step = String(step); i.value = String(v); i.style.width = '5.5em'; i.setAttribute('aria-label', label); Object.assign(i.dataset, set); return i; };
  const row = (tr, x) => { const td = make('td'); td.appendChild(x); tr.appendChild(td); };
  $('svv-status').textContent = `Drapeau « survival » : ${String(d.feature).toUpperCase()} — ${d.stats.players} joueur(s), ${d.stats.runs} épreuve(s), ${d.stats.active} en cours. Barème version ${d.settings.version}.`;
  if (form) {
    const s = d.settings, L = d.limits;
    $('svv-rules').textContent = '';
    for (const [k, t] of Object.entries(_SVV_RULES)) { const l = make('label', `${t} `); l.appendChild(num(k === 'staminaCost' ? s.staminaCost : s.rules[k], t, { rule: k }, k === 'staminaCost' ? L.staminaCost : L.rules[k])); $('svv-rules').appendChild(l); }
    for (const [k, t] of [['hp', 'Gardien : PV ×'], ['atk', 'Gardien : attaque ×']]) { const l = make('label', `${t} `); l.appendChild(num(s.rules.boss[k], t, { boss: k }, L.boss[k], 0.05)); $('svv-rules').appendChild(l); }
    $('svv-foe-head').textContent = ''; for (const h of ['Adversaire', 'Vague 1', 'En plus par vague']) $('svv-foe-head').appendChild(make('th', h));
    $('svv-foe').textContent = '';
    for (const [k, t] of Object.entries(_SVV_STATS)) { const tr = make('tr'); mbCell(tr, t); [0, 1].forEach(i => row(tr, num(s.rules.foe[k][i], `${t}, ${i ? 'par vague' : 'vague 1'}`, { foe: k, i }, L.foe[k][i], 0.1))); $('svv-foe').appendChild(tr); }
    $('svv-head').textContent = ''; for (const h of ['Palier du jour, vague', 'XP', ...d.rewardItems.map(k => _SVV_ITEMS[k] || k), 'Joueurs arrivés', 'Fois payé']) $('svv-head').appendChild(make('th', h));
    $('svv-tiers').textContent = '';
    s.tiers.forEach((t, n) => { const tr = make('tr'); row(tr, num(t.wave, 'Vague', { k: 'wave' }, L.wave)); row(tr, num(t.xp, 'XP', { k: 'xp' }, L.xp)); for (const k of d.rewardItems) row(tr, num(t.items[k] ?? 0, `Vague ${t.wave} : ${_SVV_ITEMS[k] || k}`, { item: k }, L.qty)); mbCell(tr, String(d.reached[n].players)); mbCell(tr, String(d.reached[n].paid)); $('svv-tiers').appendChild(tr); });
    $('svv-firsts').textContent = '';
    for (const f of s.firsts) { const tr = make('tr'), sel = make('select'); sel.setAttribute('aria-label', `Sceau de la vague ${f.wave}`); for (const x of d.seals) { const o = make('option', `${x.name} (${x.rarity})`); o.value = x.id; o.selected = x.id === f.sealId; sel.appendChild(o); } row(tr, num(f.wave, 'Première victoire, vague', { k: 'wave' }, L.wave)); row(tr, sel); $('svv-firsts').appendChild(tr); }
    if (_svvZone) admZoneClean(_svvZone);
  }
  $('svv-recent').textContent = '';
  for (const x of d.recent) { const tr = make('tr'); for (const v of [new Date(x.startedAt).toLocaleString('fr-BE'), x.username, `${x.species} niv. ${x.level}`, d.seals.find(q => q.id === x.seal)?.name ?? 'natale', String(x.waves), _SVV_STATE[x.status] || x.status, String(x.version)]) mbCell(tr, v); $('svv-recent').appendChild(tr); }
}
document.getElementById('svv-save')?.addEventListener('click', async () => {
  const all = s => [...document.querySelectorAll(s)], val = i => Number(i.value), body = { rules: { foe: {}, boss: {} } };
  for (const i of all('#svv-rules [data-rule]')) if (i.dataset.rule === 'staminaCost') body.staminaCost = val(i); else body.rules[i.dataset.rule] = val(i);
  for (const i of all('#svv-rules [data-boss]')) body.rules.boss[i.dataset.boss] = val(i);
  for (const i of all('#svv-foe [data-foe]')) (body.rules.foe[i.dataset.foe] ??= [])[Number(i.dataset.i)] = val(i);
  body.tiers = all('#svv-tiers tr').map(tr => ({ wave: val(tr.querySelector('[data-k="wave"]')), xp: val(tr.querySelector('[data-k="xp"]')), items: Object.fromEntries([...tr.querySelectorAll('[data-item]')].map(i => [i.dataset.item, val(i)])) }));
  body.firsts = all('#svv-firsts tr').map(tr => ({ wave: val(tr.querySelector('[data-k="wave"]')), sealId: tr.querySelector('select').value }));
  const r = await api('PUT', '/api/admin/challenges/survival', body);
  if (!r.ok) { adMessage('svv-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('svv-msg', r.data.changed ? 'Barème enregistré.' : 'Aucun changement.', true);
  renderSurvivalAdmin(r.data);
});

// ── Tour des mineurs (#246) ──
const _towZone = typeof admZone === 'function' ? admZone(document.getElementById('tow-card')) : null;
const _TOW_STATE = { open: 'en cours ou quitté', won: 'réussi', lost: 'raté', invalid: 'non validé', left: 'abandonné' }, _TOW_INPUT = { touch: 'Doigt', mouse: 'Souris', key: 'Clavier' };
const _towSlot = s => (s[0] === 'e' ? `Étage ${s.slice(1)}` : `Défi ${s.slice(2)}`);

async function towerAdminLoad() {
  const r = await api('GET', '/api/admin/challenges/tower');
  if (!r.ok) { adMessage('tow-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderTowerAdmin(r.data, !(_towZone && admZoneDirty(_towZone)));
}
function renderTowerAdmin(d, form = true) {
  const $ = id => document.getElementById(id), make = (tag, text) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; };
  $('tow-status').textContent = `Drapeau « tower » : ${String(d.feature).toUpperCase()} — ${d.players} joueur(s). Barème version ${d.settings.version}.`;
  if (form) {
    $('tow-head').textContent = ''; for (const h of ['Étage', 'Frappes', 'Secondes', ...d.rewardItems.map(k => _FIL_ITEMS[k] || k), 'Joueurs', 'Essais', 'Réussis', 'Frappes par s']) $('tow-head').appendChild(make('th', h));
    $('tow-rows').textContent = ''; $('tow-daily').checked = d.settings.daily.enabled;
    for (const x of [...d.settings.stages.map((s, i) => ({ ...s, slot: `e${i + 1}`, label: `Étage ${i + 1}` })), { ...d.settings.daily, slot: 'jour', label: 'Défi du jour' }]) {
      const tr = make('tr'), st = d.stats[x.slot]; mbCell(tr, x.label);
      const num = (v, label, set, lo, hi) => { const td = make('td'), i = make('input'); i.type = 'number'; i.min = String(lo); i.max = String(hi); i.step = '1'; i.value = String(v); i.style.width = '5em'; i.setAttribute('aria-label', `${x.label} : ${label}`); Object.assign(i.dataset, set); td.appendChild(i); tr.appendChild(td); };
      if (x.target) { num(x.target, 'frappes', { f: 'target' }, ...d.limits.target); num(x.seconds, 'secondes', { f: 'seconds' }, ...d.limits.seconds); } else { mbCell(tr, 'selon le joueur'); mbCell(tr, '30 à 60'); }
      for (const k of d.rewardItems) num(x.reward[k] ?? 0, _FIL_ITEMS[k] || k, { k }, 0, d.maxQty[k]);
      for (const v of [st?.players ?? 0, st?.attempts ?? 0, st?.won ?? 0, st?.pace ?? '—']) mbCell(tr, String(v));
      $('tow-rows').appendChild(tr);
    }
    if (_towZone) admZoneClean(_towZone);
  }
  const fill = (id, rows) => { $(id).textContent = ''; for (const r of rows) { const tr = make('tr'); for (const v of r) mbCell(tr, String(v)); $(id).appendChild(tr); } };
  fill('tow-inputs', d.inputs.map(x => [_TOW_INPUT[x.input] || 'Inconnu', x.attempts, x.won, x.invalid]));
  fill('tow-recent', d.recent.map(x => [new Date(x.startedAt).toLocaleString('fr-BE'), x.username ?? '—', _towSlot(x.slot), _TOW_STATE[x.status] || x.status, `${x.score ?? '—'} / ${x.target} en ${x.seconds} s`, x.reachedMs == null ? '—' : `${(x.reachedMs / 1000).toFixed(1)} s`, _TOW_INPUT[x.input] || '—', x.flags.join(', ')]));
}
document.getElementById('tow-save')?.addEventListener('click', async () => {
  const rows = [...document.querySelectorAll('#tow-rows tr')].map(tr => ({ ...Object.fromEntries([...tr.querySelectorAll('[data-f]')].map(i => [i.dataset.f, Number(i.value)])), reward: Object.fromEntries([...tr.querySelectorAll('[data-k]')].map(i => [i.dataset.k, Number(i.value)])) }));
  const r = await api('PUT', '/api/admin/challenges/tower', { stages: rows.slice(0, -1), daily: { enabled: document.getElementById('tow-daily').checked, reward: rows[rows.length - 1].reward } });
  if (!r.ok) { adMessage('tow-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('tow-msg', r.data.changed ? 'Barème enregistré.' : 'Aucun changement.', true);
  renderTowerAdmin(r.data);
});

// ── Salles enfouies (#249) ──
const _brmZone = typeof admZone === 'function' ? admZone(document.getElementById('brm-card')) : null;
const _BRM_FIELDS = { introMin: 'Première porte, au plus tôt (blocs)', introMax: 'Première porte, au plus tard (blocs)', odds: 'Ensuite, une chance sur (blocs)', pity: 'Garantie après (blocs)', dailyMax: 'Portes par jour au plus', taps: 'Coups pour dégager' };
const _BRM_SOURCE = { intro: 'première', roll: 'hasard', pity: 'garantie' };

async function roomsAdminLoad() {
  const r = await api('GET', '/api/admin/rooms');
  if (!r.ok) { adMessage('brm-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderRoomsAdmin(r.data, !(_brmZone && admZoneDirty(_brmZone)));
}
function renderRoomsAdmin(d, form = true) {
  const $ = id => document.getElementById(id), make = (tag, text) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; }, name = Object.fromEntries(d.rooms.map(r => [r.id, r.label]));
  $('brm-status').textContent = `Drapeau « buried_rooms » : ${String(d.feature).toUpperCase()} — ${d.totals.players} joueur(s) suivis, ${d.totals.blocks} bloc(s) comptés. ${d.sources.map(s => `${_BRM_SOURCE[s.source]} : ${s.n} porte(s), ${s.blocks} blocs en moyenne`).join(' ; ')}`;
  if (form) {
    $('brm-fields').textContent = '';
    for (const [k, t] of Object.entries(_BRM_FIELDS)) { const l = make('label', `${t} `), i = make('input'); i.type = 'number'; [i.min, i.max] = d.limits[k].map(String); i.step = '1'; i.value = String(d.settings[k]); i.dataset.k = k; i.style.width = '6em'; l.appendChild(i); $('brm-fields').appendChild(l); }
    $('brm-rooms').textContent = '';
    for (const r of d.rooms) { const tr = make('tr'), td = make('td'), i = make('input'); mbCell(tr, r.label); i.type = 'checkbox'; i.checked = d.settings.rooms[r.id]; i.dataset.room = r.id; i.setAttribute('aria-label', `${r.label} ouverte`); td.appendChild(i); tr.appendChild(td); for (const v of [r.found, r.players, r.started, r.opened, r.visits, r.visitors]) mbCell(tr, String(v)); $('brm-rooms').appendChild(tr); }
    if (_brmZone) admZoneClean(_brmZone);
  }
  $('brm-recent').textContent = '';
  for (const x of d.recent) { const tr = make('tr'); for (const v of [new Date(x.foundAt).toLocaleString('fr-BE'), x.username ?? '?', name[x.room] || x.room, _BRM_SOURCE[x.source], `${x.depth} m`, x.block, x.waited, x.openedAt ? 'dégagée' : `${x.hits} / ${x.need}`]) mbCell(tr, String(v)); $('brm-recent').appendChild(tr); }
}
document.getElementById('brm-save')?.addEventListener('click', async () => {
  const body = { rooms: Object.fromEntries([...document.querySelectorAll('#brm-rooms [data-room]')].map(i => [i.dataset.room, i.checked])) };
  for (const i of document.querySelectorAll('#brm-fields [data-k]')) body[i.dataset.k] = Number(i.value);
  const r = await api('PUT', '/api/admin/rooms', body);
  if (!r.ok) { adMessage('brm-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('brm-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderRoomsAdmin(r.data);
});

// ── Grimoire des voiles (#292) ──
const _griZone = typeof admZone === 'function' ? admZone(document.getElementById('gri-card')) : null;
const _GRI_FIELDS = { dailyMax: 'Morceaux par jour au plus', altBlocks: 'Voie de secours : blocs par morceau', mineDepth: 'Minage : profondeur minimale (m)' };
const _GRI_SRC = { mine: 'Minage à la main (blocs)', challenge: 'Épreuves (premières réussites, Survie)', trip: 'Récoltes récupérées', discovery: 'Découvertes récupérées', harvest: 'Cultures et fruits récoltés' };
const _GRI_VIA = { luck: 'chance', sure: 'garantie', alt: 'voie de secours' };

async function grimoireAdminLoad() {
  const r = await api('GET', '/api/admin/grimoire');
  if (!r.ok) { adMessage('gri-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderGrimoireAdmin(r.data, !(_griZone && admZoneDirty(_griZone)));
}
function renderGrimoireAdmin(d, form = true) {
  const $ = id => document.getElementById(id), make = (tag, text) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; };
  const input = (v, [lo, hi], step, label) => { const i = make('input'); i.type = 'number'; i.min = String(lo); i.max = String(hi); i.step = step; i.value = String(v); i.style.width = '6em'; if (label) i.setAttribute('aria-label', label); return i; };
  $('gri-status').textContent = `Drapeau « grimoire » : ${String(d.feature).toUpperCase()} — ${d.pages.map(p => `${p.name} : ${p.seekers} joueur(s) en recherche, ${p.steps.map(x => `${x.players} à ${x.found}/5`).join(', ') || 'aucun morceau'} ; ${p.assembled} page(s) assemblée(s), ${p.done} incantation(s)`).join(' ; ')}`;
  if (form) {
    $('gri-fields').textContent = '';
    for (const [k, t] of Object.entries(_GRI_FIELDS)) { const l = make('label', `${t} `), i = input(d.settings[k], d.limits[k], '1'); i.dataset.k = k; l.appendChild(i); $('gri-fields').appendChild(l); }
    $('gri-sources').textContent = '';
    for (const k of d.sourceIds) {
      const tr = make('tr'); tr.dataset.source = k; mbCell(tr, _GRI_SRC[k] || k);
      for (const [f, step] of [['pct', '0.1'], ['max', '1']]) { const td = make('td'), i = input(d.settings.sources[k][f], d.limits[f], step, `${_GRI_SRC[k]}, ${f === 'pct' ? 'chance' : 'garantie'}`); i.dataset.f = f; td.appendChild(i); tr.appendChild(td); }
      mbCell(tr, d.found.filter(x => x.source === k).map(x => `${x.n} (${_GRI_VIA[x.via]}, ${x.tries} en moyenne)`).join(' ; ') || '0'); $('gri-sources').appendChild(tr);
    }
    if (_griZone) admZoneClean(_griZone);
  }
  $('gri-recent').textContent = '';
  for (const x of d.recent) { const tr = make('tr'); for (const v of [new Date(x.foundAt).toLocaleString('fr-BE'), x.username ?? '?', x.piece, _GRI_SRC[x.source] || x.source, _GRI_VIA[x.via], x.tries, x.depth ? `${x.depth} m` : '']) mbCell(tr, String(v)); $('gri-recent').appendChild(tr); }
}
document.getElementById('gri-save')?.addEventListener('click', async () => {
  const body = { sources: Object.fromEntries([...document.querySelectorAll('#gri-sources [data-source]')].map(tr => [tr.dataset.source, Object.fromEntries([...tr.querySelectorAll('[data-f]')].map(i => [i.dataset.f, Number(i.value)]))])) };
  for (const i of document.querySelectorAll('#gri-fields [data-k]')) body[i.dataset.k] = Number(i.value);
  const r = await api('PUT', '/api/admin/grimoire', body);
  if (!r.ok) { adMessage('gri-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('gri-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderGrimoireAdmin(r.data);
});

// ── Parties du jour (#260) ──
const _plaZone = typeof admZone === 'function' ? admZone(document.getElementById('pla-card')) : null;
const _PLA_FIELDS = { free: 'parties gratuites', base: 'prix de base', mult: 'multiplicateur', max: 'maximum par jour' };

async function playsAdminLoad() {
  const r = await api('GET', '/api/admin/challenges/plays');
  if (!r.ok) { adMessage('pla-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderPlaysAdmin(r.data, !(_plaZone && admZoneDirty(_plaZone)));
}
function renderPlaysAdmin(d, form = true) {
  const $ = id => document.getElementById(id), make = (tag, text) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; }, name = Object.fromEntries(d.disciplines.map(x => [x.id, x.label]));
  const sum = x => `${x.plays} partie(s), ${x.players} joueur(s), ${x.paid} payée(s), ${x.gems} 💎`;
  $('pla-status').textContent = `Journée du ${d.day}. Règles version ${d.settings.version}${d.settings.updatedAt ? `, modifiées le ${d.settings.updatedAt} UTC par ${d.settings.updatedBy}` : ' (réglages de départ)'}.`;
  if (form) {
    $('pla-rows').textContent = '';
    for (const x of d.disciplines) {
      const tr = make('tr'), s = d.settings.rules[x.id], on = make('input'), td = make('td'); tr.dataset.id = x.id; mbCell(tr, x.label);
      on.type = 'checkbox'; on.checked = s.enabled; on.dataset.f = 'enabled'; on.setAttribute('aria-label', `${x.label} : règle active`); td.appendChild(on); tr.appendChild(td);
      for (const [k, t] of Object.entries(_PLA_FIELDS)) { const c = make('td'), i = make('input'); i.type = 'number'; [i.min, i.max] = d.limits[k].map(String); i.step = '1'; i.value = String(s[k]); i.dataset.f = k; i.style.width = '5em'; i.setAttribute('aria-label', `${x.label} : ${t}`); c.appendChild(i); tr.appendChild(c); }
      mbCell(tr, x.prices.join(', ')); mbCell(tr, sum(x.today)); mbCell(tr, sum(x.week)); $('pla-rows').appendChild(tr);
    }
    const keep = $('pla-disc').value; $('pla-disc').textContent = ''; for (const x of d.disciplines) { const o = make('option', x.label); o.value = x.id; $('pla-disc').appendChild(o); } if (keep) $('pla-disc').value = keep;
    if (_plaZone) admZoneClean(_plaZone);
  }
  $('pla-recent').textContent = '';
  for (const p of d.recent) { const tr = make('tr'); for (const v of [new Date(p.startedAt).toLocaleString('fr-BE'), p.username ?? '—', name[p.discipline] || p.discipline, p.discipline === 'survival' ? '—' : p.slot ?? '—', p.n, p.price ? `${p.price} 💎` : 'gratuite', p.price ? `${p.gemsBefore} → ${p.gemsAfter}` : '—', p.voided ? 'remis à zéro' : 'compté']) mbCell(tr, String(v)); $('pla-recent').appendChild(tr); }
}
document.getElementById('pla-save')?.addEventListener('click', async () => {
  const body = Object.fromEntries([...document.querySelectorAll('#pla-rows tr')].map(tr => [tr.dataset.id, Object.fromEntries([...tr.querySelectorAll('[data-f]')].map(i => [i.dataset.f, i.type === 'checkbox' ? i.checked : Number(i.value)]))]));
  const r = await api('PUT', '/api/admin/challenges/plays', body);
  if (!r.ok) { adMessage('pla-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('pla-msg', r.data.changed ? 'Règles enregistrées.' : 'Aucun changement.', true);
  renderPlaysAdmin(r.data);
});
document.getElementById('pla-reset')?.addEventListener('click', async () => {
  const r = await api('POST', '/api/admin/challenges/plays/reset', { username: document.getElementById('pla-user').value, discipline: document.getElementById('pla-disc').value });
  if (!r.ok) { adMessage('pla-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('pla-msg', `Compteur remis à zéro : ${r.data.reset} partie(s) retirée(s) du décompte du jour.`, true);
  renderPlaysAdmin(r.data, false);
});
