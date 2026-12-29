/**
 * challenges-admin.js — Rubrique « 🧩 Épreuves » : Résonance des filons (#159) et Épreuve des profondeurs (#245), barèmes et suivi.
 * Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _filZone = typeof admZone === 'function' ? admZone(document.getElementById('fil-card')) : null;   // saisie protégée (#61)
const _FIL_ITEMS = { bois: 'Bois', pierre: 'Pierre', herbes: 'Herbes', baies: 'Baies', rune: 'Rune commune' };
const _FIL_SPECS = { initiation: 'Initiation', facile: 'Facile', moyen: 'Moyen', avance: 'Avancé', expert: 'Expert' };

async function filonsAdminLoad() {
  const r = await api('GET', '/api/admin/challenges/filons');
  if (!r.ok) { adMessage('fil-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderFilonsAdmin(r.data, !(_filZone && admZoneDirty(_filZone)));
}

function renderFilonsAdmin(d, form = true) {
  const $ = id => document.getElementById(id), make = (tag, text) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; };
  $('fil-status').textContent = `Drapeau « filons » : ${String(d.feature).toUpperCase()} — ${d.players} joueur(s) ont commencé.`;
  const lines = [...d.levels.map((l, i) => ({ ...l, label: `Niveau ${i + 1}`, reward: d.settings.levels[i] })), { ...d.daily, label: `Filon du jour (${d.daily.slot.slice(2)})`, reward: d.settings.daily.reward }];
  if (form) {
    $('fil-head').textContent = ''; for (const h of ['Grille', 'Difficulté', ...d.rewardItems.map(k => _FIL_ITEMS[k] || k), 'En cours', 'Réussites', 'Rejouées']) $('fil-head').appendChild(make('th', h));
    $('fil-rows').textContent = ''; $('fil-daily').checked = d.settings.daily.enabled;
    for (const l of lines) {
      const tr = make('tr'); mbCell(tr, l.label); mbCell(tr, `${_FIL_SPECS[l.spec] || l.spec} ${l.size} × ${l.size}`);
      for (const k of d.rewardItems) {
        const td = make('td'), i = make('input'); i.type = 'number'; i.min = '0'; i.max = String(d.maxQty[k]); i.step = '1'; i.value = String(l.reward[k] ?? 0); i.dataset.k = k; i.style.width = '5em'; i.setAttribute('aria-label', `${l.label} : ${_FIL_ITEMS[k] || k}`);
        td.appendChild(i); tr.appendChild(td);
      }
      for (const v of [l.started, l.solved, l.replays]) mbCell(tr, String(v));
      $('fil-rows').appendChild(tr);
    }
    if (_filZone) admZoneClean(_filZone);
  }
  $('fil-solutions').textContent = '';
  for (const l of lines) {
    const box = make('div'), pre = make('pre', Array.from({ length: l.size }, (_, r) => `${l.solution.slice(r * l.size, r * l.size + l.size).join(' ')}  = ${l.rows[r]}`).join('\n')); pre.style.margin = '4px 0'; box.append(make('strong', l.label), pre); $('fil-solutions').appendChild(box);
  }
  $('fil-days').textContent = '';
  for (const x of d.days) { const tr = make('tr'); for (const v of [x.day, _FIL_SPECS[x.spec] || x.spec, x.source === 'generated' ? 'générée' : 'secours', String(x.solved)]) mbCell(tr, v); $('fil-days').appendChild(tr); }
}

document.getElementById('fil-save')?.addEventListener('click', async () => {
  const rows = [...document.querySelectorAll('#fil-rows tr')].map(tr => Object.fromEntries([...tr.querySelectorAll('[data-k]')].map(i => [i.dataset.k, Number(i.value)])));
  const r = await api('PUT', '/api/admin/challenges/filons', { levels: rows.slice(0, -1), daily: { enabled: document.getElementById('fil-daily').checked, reward: rows[rows.length - 1] } });
  if (!r.ok) { adMessage('fil-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('fil-msg', r.data.changed ? 'Barème enregistré.' : 'Aucun changement.', true);
  renderFilonsAdmin(r.data);
});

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
