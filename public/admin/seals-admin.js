/**
 * seals-admin.js — Carte « 🔰 Sceaux de maîtrise » de 🥚 Diglings → 🕳️ Grottes (#232) : trouvailles, prix, niveau et effets de chaque sceau, suivi.
 * Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _seaZone = typeof admZone === 'function' ? admZone(document.getElementById('sea-card')) : null;   // saisie protégée (#61)
const _SEA_KINDS = { intro: 'offert', mine: 'trouvé', learn: 'appris', sell: 'vendu' };
const _SEA_FX = { mult: 'coup ×', pierce: 'défense ignorée', ward: 'dégâts reçus ×', wardTurns: 'tours protégés', thorns: 'renvoi ×', thornsTurns: 'tours de renvoi', heal: 'soin %', first: 'attente au départ', cooldown: 'recharge', uses: 'usages', windup: 'coup × (élan)', low: 'coup × (PV bas)', finish: 'coup × (achever)', breach: 'ignore bouclier (0/1)', shield: 'bouclier % PV', focus: 'prochain coup ×', swift: 'tours en premier', recharge: 'avance recharges' };
const _SEA_FAMILY = { attack: 'attaque', guard: 'protection', support: 'soutien' }, _SEA_FOE = { strike: 'coup', gather: 'élan', smash: 'coup puissant', shell: 'carapace' };
/** Aperçu chiffré du serveur, une ligne par geste adverse. */
function _seaPreview(cell, list) {
  cell.textContent = '';
  for (const p of list || []) {
    const out = [p.damage && `${p.damage} dégâts`, p.before && `reçus ${p.before} → ${p.incoming}`, p.heal && `+${p.heal} PV`, p.shield && `bouclier +${p.shield}`, p.thorns && `renvoi ${p.thorns}`, p.focus && `prochain ×${p.focus}`, p.first === 'me' && 'premier'].filter(Boolean), d = document.createElement('div');
    d.style.whiteSpace = 'nowrap'; d.textContent = `${_SEA_FOE[p.intent]} : ${out.join(', ') || 'rien'}`; cell.appendChild(d);
  }
}

async function sealsAdminLoad() {
  if (!document.getElementById('sea-rows')) return;
  const r = await api('GET', '/api/admin/seals');
  if (!r.ok) { adMessage('sea-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderSealsAdmin(r.data, !(_seaZone && admZoneDirty(_seaZone)));
}

function renderSealsAdmin(d, form = true) {
  const s = d.settings, $ = id => document.getElementById(id);
  $('sea-status').textContent = `Drapeau « seals » : ${String(d.feature).toUpperCase()} — ${Number(d.blocks).toLocaleString('fr')} blocs tirés au sort.`;
  const input = (tr, k, value, [min, max], label, step = 1) => {
    const td = document.createElement('td'), i = document.createElement('input');
    i.type = 'number'; i.min = String(min); i.max = String(max); i.step = String(step); i.value = String(value); i.dataset.k = k; i.style.width = '6em'; i.setAttribute('aria-label', label);
    td.appendChild(i); tr.appendChild(td);
  };
  if (form) {
    $('sea-intro').checked = s.intro.enabled; $('sea-intro-depth').value = String(s.intro.depth); $('sea-drop').checked = s.drop.enabled; $('sea-daily').value = String(s.drop.dailyMax); $('sea-fit').value = String(s.drop.fitBoost);
    $('sea-rarities').textContent = '';
    for (const r of d.rarities) {
      const tr = document.createElement('tr'); tr.dataset.rarity = r; mbCell(tr, r);
      input(tr, 'chance', s.drop.chances[r], d.limits.chance, `${r} : chances`); input(tr, 'depth', s.drop.minDepth[r], d.limits.minDepth, `${r} : profondeur`); input(tr, 'price', s.prices[r], d.limits.price, `${r} : prix`);
      $('sea-rarities').appendChild(tr);
    }
    $('sea-rows').textContent = '';
    for (const x of d.seals) {
      const v = s.seals[x.id], tr = document.createElement('tr'), on = document.createElement('td'), box = document.createElement('input'), fx = document.createElement('td'); tr.dataset.seal = x.id;
      mbCell(tr, `${x.name} (${_SEA_FAMILY[x.kind]})`);
      box.type = 'checkbox'; box.checked = v.enabled; box.dataset.k = 'enabled'; box.setAttribute('aria-label', `${x.name} : actif`); on.appendChild(box); tr.appendChild(on);
      const rt = document.createElement('td'), sel = document.createElement('select'); sel.dataset.k = 'rarity'; sel.setAttribute('aria-label', `${x.name} : rareté`);
      for (const q of d.rarities) { const o = document.createElement('option'); o.value = q; o.textContent = q; o.selected = q === v.rarity; sel.appendChild(o); } rt.appendChild(sel); tr.appendChild(rt);
      input(tr, 'weight', v.weight, d.limits.weight, `${x.name} : poids`, 0.5);
      input(tr, 'minLevel', v.minLevel, d.limits.minLevel, `${x.name} : niveau`);
      const ty = document.createElement('td'), tl = document.createElement('div'); tl.style.cssText = 'display:flex;flex-wrap:wrap;gap:2px 8px;min-width:11em';
      for (const t of d.types) { const lab = document.createElement('label'), i = document.createElement('input'); lab.style.cssText = 'display:inline-flex;gap:3px;align-items:center'; i.type = 'checkbox'; i.dataset.type = t.id; i.checked = !!v.types && v.types.includes(t.id); lab.append(i, ` ${t.name}`); tl.appendChild(lab); } ty.appendChild(tl); tr.appendChild(ty);
      const line = document.createElement('div'); line.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px 10px;min-width:18em;align-items:end'; fx.appendChild(line);
      for (const [k, n] of Object.entries(v.effect)) {
        const lab = document.createElement('label'), i = document.createElement('input'), [min, max] = d.limits.effect[k];
        i.type = 'number'; i.min = String(min); i.max = String(max); i.step = d.decimals.includes(k) ? '0.05' : '1'; i.value = String(n); i.dataset.fx = k; i.style.width = '5em';
        lab.append(`${_SEA_FX[k] || k} `, i); line.appendChild(lab);
      }
      const pv = document.createElement('div'); pv.dataset.preview = '1'; pv.style.cssText = 'margin-top:6px;max-width:26em'; _seaPreview(pv, d.preview[x.id]); fx.appendChild(pv);
      tr.appendChild(fx);
      for (const k of ['intro', 'mine', 'learned', 'sold', 'stock']) mbCell(tr, String(x.stats[k]));
      $('sea-rows').appendChild(tr);
    }
    if (_seaZone) admZoneClean(_seaZone);
  }
  $('sea-recent').textContent = '';
  for (const m of d.recent) {
    const tr = document.createElement('tr');
    for (const v of [m.at.slice(0, 16).replace('T', ' '), m.username, m.seal, `${_SEA_KINDS[m.kind] || m.kind} (${m.delta > 0 ? '+' : ''}${m.delta})`]) mbCell(tr, v);
    $('sea-recent').appendChild(tr);
  }
}

function _seaBody() {
  const $ = id => document.getElementById(id), drop = { enabled: $('sea-drop').checked, dailyMax: Number($('sea-daily').value), fitBoost: Number($('sea-fit').value), chances: {}, minDepth: {} }, prices = {}, seals = {};
  for (const tr of document.querySelectorAll('#sea-rarities tr')) {
    const v = k => Number(tr.querySelector(`[data-k="${k}"]`).value), r = tr.dataset.rarity;
    drop.chances[r] = v('chance'); drop.minDepth[r] = v('depth'); prices[r] = v('price');
  }
  for (const tr of document.querySelectorAll('#sea-rows tr')) {
    seals[tr.dataset.seal] = { enabled: tr.querySelector('[data-k="enabled"]').checked, minLevel: Number(tr.querySelector('[data-k="minLevel"]').value), rarity: tr.querySelector('[data-k="rarity"]').value, weight: Number(tr.querySelector('[data-k="weight"]').value), types: (t => (t.length ? t : null))([...tr.querySelectorAll('[data-type]:checked')].map(i => i.dataset.type)), effect: Object.fromEntries([...tr.querySelectorAll('[data-fx]')].map(i => [i.dataset.fx, Number(i.value)])) };
  }
  return { intro: { enabled: $('sea-intro').checked, depth: Number($('sea-intro-depth').value) }, drop, prices, seals };
}
document.getElementById('sea-preview')?.addEventListener('click', async () => {
  const r = await api('PUT', '/api/admin/seals', { ..._seaBody(), dryRun: true });
  if (!r.ok) { adMessage('sea-msg', r.data?.error || 'Erreur.', false); return; }
  for (const tr of document.querySelectorAll('#sea-rows tr')) _seaPreview(tr.querySelector('[data-preview]'), r.data.preview[tr.dataset.seal]);
  adMessage('sea-msg', 'Aperçu calculé, rien n\'est enregistré.', true);
});
document.getElementById('sea-save')?.addEventListener('click', async () => {
  const r = await api('PUT', '/api/admin/seals', _seaBody());
  if (!r.ok) { adMessage('sea-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('sea-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderSealsAdmin(r.data);
});
