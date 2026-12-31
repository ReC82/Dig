/**
 * climate-admin.js — Carte « 🌡️ Climats et Pharmacie » de la rubrique 🥚 Diglings (#279) : arrêt du risque, chances, résistance, protection, calendrier à venir, types
 * fragiles, recettes et plafond des remèdes. Utilise api(), adMessage(), mbCell(), vilRecipeText(), vilParseRecipe().
 */
'use strict';

const _clmZone = typeof admZone === 'function' ? admZone(document.getElementById('clm-card')) : null;   // saisie protégée (#61)
const CLM_NUM = { basePct: 'basePct', healMinutes: 'healMinutes', newcomerTrips: 'newcomerTrips' }, CLM_RES = ['speciesSpread', 'ownSpread', 'perLevel', 'max'], CLM_PROF = ['equilibre', 'robuste', 'offensif', 'agile'];

async function climateAdminLoad() {
  if (!document.getElementById('clm-rows')) return;
  const r = await api('GET', '/api/admin/climate');
  if (!r.ok) { adMessage('clm-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderClimateAdmin(r.data, !(_clmZone && admZoneDirty(_clmZone)));
}

function renderClimateAdmin(d, form = true) {
  const $ = id => document.getElementById(id), s = d.settings, p = d.pharmacy, k = d.stats;
  $('clm-status').textContent = `Drapeau « climates » : ${String(d.feature).toUpperCase()} (🧪 Avant-premières ; OFF = ni climat, ni risque, ni blocage, stocks conservés). Tirages : ${k.rolls} · malades : ${k.sick} (attendus : ${k.expected}) · malades maintenant : ${k.now} · soignés par remède : ${k.remedy}. Pharmacies : ${p.stats.buildings} · remèdes préparés : ${p.stats.made} · en stock : ${p.stats.stock}.`;
  if (!form) return;
  const select = (cls, value, opts, label) => { const x = document.createElement('select'); x.className = cls; x.setAttribute('aria-label', label); for (const [v, t] of opts) { const o = document.createElement('option'); o.value = v; o.textContent = t; x.appendChild(o); } x.value = value; return x; };
  const row = (tb, cells) => { const tr = document.createElement('tr'); for (const c of cells) { if (typeof c === 'string') mbCell(tr, c); else { const td = document.createElement('td'); td.appendChild(c); tr.appendChild(td); } } tb.appendChild(tr); return tr; };
  $('clm-risk').checked = s.risk; for (const [id, key] of Object.entries(CLM_NUM)) $(`clm-${id}`).value = String(s[key]);
  for (const x of CLM_RES) $(`clm-${x}`).value = String(s.resist[x]); for (const x of CLM_PROF) $(`clm-p-${x}`).value = String(s.resist.profile[x]);
  $('clm-species').value = Object.entries(s.resist.species).map(([id, v]) => `${id}=${v}`).join('; '); $('clm-species').dataset.was = JSON.stringify(Object.keys(s.resist.species));
  // #283 — une ligne par effet, plus une ligne vide par climat
  $('clm-boons').checked = s.boons; $('clm-banes').checked = s.banes;
  const fx = d.effects, ACT = { '': '— aucun —', harvest: 'Récoltes', discovery: 'Découvertes', plants: 'Plantes', well: 'Puits' }, time = ms => { const m = Math.floor(ms / 60_000), x = Math.round(ms % 60_000 / 1000); return `${m >= 60 ? `${Math.floor(m / 60)} h ` : ''}${m % 60} min${x ? ` ${x} s` : ''}`; }, tb0 = $('clm-fx'); tb0.textContent = '';
  for (const c of d.climates) [...s.effects[c.id], null].forEach((e, i) => {
    const on = select('clm-on-fx', e?.on ?? '', Object.entries(ACT), `${c.name} : activité`), to = select('clm-to', e?.to ?? 'all', [['all', 'tous / toutes'], ...d.types.map(t => [t, `type ${t}`]), ...fx.families.map(f => [f.id, f.name])], `${c.name} : cible`), pct = document.createElement('input'), out = document.createElement('span');
    pct.type = 'number'; pct.className = 'clm-pct'; pct.min = String(-fx.limits.pct); pct.max = String(fx.limits.pct); pct.step = '1'; pct.style.width = '5em'; pct.value = e ? String(e.pct) : ''; pct.setAttribute('aria-label', `${c.name} : variation de durée en %`);
    const show = () => { const base = fx.samples[on.value], p = Number(pct.value); to.disabled = !on.value || on.value === 'well'; pct.disabled = !on.value; out.textContent = base && p ? `${time(base)} → ${time(Math.round(base * (100 + p) / 100_000) * 1000)}` : ''; };
    for (const x of [on, to, pct]) x.addEventListener('input', show); show();
    row(tb0, [i ? '' : c.name, on, to, pct, out]).dataset.climate = c.id;
  });
  const cal = $('clm-days'); cal.textContent = '';
  d.days.forEach((x, i) => { const c = d.climates.find(q => q.id === x.climate), t = `${c.name} (${c.type})`; if (!i) { row(cal, [x.day, `${t} — aujourd'hui, ne change plus`]); return; } const sel = select('clm-day', x.forced ? x.climate : '', [['', `Automatique${x.forced ? '' : ` : ${t}`}`], ...d.climates.map(q => [q.id, `${q.name} (${q.type})`])], `Climat du ${x.day}`); sel.dataset.day = x.day; sel.dataset.was = sel.value; row(cal, [x.day, sel]); });
  const aff = $('clm-aff'); aff.textContent = ''; for (const c of d.climates) { const sel = select('clm-type', c.type, d.types.map(t => [t, t]), `${c.name} : type fragile`); sel.dataset.climate = c.id; row(aff, [c.name, c.ill, sel]); }
  $('clm-maxOwned').value = String(p.settings.maxOwned); $('clm-ingredients').textContent = `${p.ingredients.join(', ')}.`;
  const tb = $('clm-rows'); tb.textContent = '';
  for (const r of p.remedies) {
    const x = p.settings.recipes[r.id], input = (type, cls, label, width, value) => { const i = document.createElement('input'); i.type = type; i.className = cls; if (width) i.style.width = width; i.setAttribute('aria-label', `${r.name} : ${label}`); if (type === 'checkbox') i.checked = value; else i.value = value; return i; };
    row(tb, [r.name, r.treats.join(', '), input('number', 'clm-min', 'minutes', '5em', String(x.minutes)), input('number', 'clm-out', 'remèdes par lot', '4em', String(x.output)), input('text', 'clm-recipe', 'ingrédients', '16em', vilRecipeText({ materials: x.materials }).replace('coins=0; ', '')), input('checkbox', 'clm-on', 'recette ouverte', '', x.enabled)]).dataset.remedy = r.id;
  }
  if (_clmZone) admZoneClean(_clmZone);
}

document.getElementById('clm-save')?.addEventListener('click', async () => {
  const $ = id => document.getElementById(id), n = id => Number($(id).value), climate = { risk: $('clm-risk').checked, resist: { profile: {}, species: {} }, affinity: {}, calendar: {}, boons: $('clm-boons').checked, banes: $('clm-banes').checked, effects: {} }, pharmacy = { maxOwned: n('clm-maxOwned'), recipes: {} };
  try {
    for (const [id, key] of Object.entries(CLM_NUM)) climate[key] = n(`clm-${id}`);
    for (const x of CLM_RES) climate.resist[x] = n(`clm-${x}`); for (const x of CLM_PROF) climate.resist.profile[x] = n(`clm-p-${x}`);
    for (const id of JSON.parse($('clm-species').dataset.was || '[]')) climate.resist.species[id] = null;
    for (const part of $('clm-species').value.split(/[;\n]/).map(t => t.trim()).filter(Boolean)) { const m = /^([a-z0-9_-]+)\s*=\s*(\d+(?:[.,]\d+)?)$/i.exec(part); if (!m) throw new Error(`Résistance par espèce : « ${part} » n'est pas de la forme espece=valeur.`); climate.resist.species[m[1]] = Number(m[2].replace(',', '.')); }
    for (const x of document.querySelectorAll('#clm-days .clm-day')) if (x.value !== x.dataset.was) climate.calendar[x.dataset.day] = x.value || null;
    for (const tr of document.querySelectorAll('#clm-fx tr')) { const l = climate.effects[tr.dataset.climate] ??= [], on = tr.querySelector('.clm-on-fx').value; if (on) l.push({ on, to: on === 'well' ? 'all' : tr.querySelector('.clm-to').value, pct: Number(tr.querySelector('.clm-pct').value) }); }
    for (const x of document.querySelectorAll('#clm-aff .clm-type')) climate.affinity[x.dataset.climate] = x.value;
    for (const tr of document.querySelectorAll('#clm-rows tr')) {
      const { materials = {}, ...money } = vilParseRecipe(tr.querySelector('.clm-recipe').value); if (Object.values(money).some(v => v)) throw new Error('Un remède ne coûte ni pièces, ni gemmes, ni fragments.');
      pharmacy.recipes[tr.dataset.remedy] = { minutes: Number(tr.querySelector('.clm-min').value), output: Number(tr.querySelector('.clm-out').value), enabled: tr.querySelector('.clm-on').checked, materials };
    }
  } catch (e) { adMessage('clm-msg', e.message, false); return; }
  const r = await api('PUT', '/api/admin/climate', { climate, pharmacy });
  if (!r.ok) { adMessage('clm-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('clm-msg', r.data.climate?.changed || r.data.pharmacy?.changed ? `Réglages enregistrés.${r.data.climate?.released ? ` ${r.data.climate.released} malade(s) guéri(s).` : ''}` : 'Aucun changement.', true);
  renderClimateAdmin(r.data.view);
});
