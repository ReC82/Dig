/**
 * seals-admin.js — Carte « 🔰 Sceaux de maîtrise » de 🥚 Diglings → 🕳️ Grottes (#232) : trouvailles, prix, niveau et effets de chaque sceau, suivi.
 * Utilise api(), adMessage(), mbCell().
 */
'use strict';

const _seaZone = typeof admZone === 'function' ? admZone(document.getElementById('sea-card')) : null;   // saisie protégée (#61)
const _SEA_KINDS = { intro: 'offert', mine: 'trouvé', learn: 'appris', sell: 'vendu' };
const _SEA_FX = { mult: 'coup ×', pierce: 'défense ignorée', ward: 'dégâts reçus ×', wardTurns: 'tours protégés', thorns: 'renvoi ×', thornsTurns: 'tours de renvoi', heal: 'soin %', first: 'attente au départ', cooldown: 'recharge', uses: 'usages' };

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
    $('sea-intro').checked = s.intro.enabled; $('sea-intro-depth').value = String(s.intro.depth); $('sea-drop').checked = s.drop.enabled; $('sea-daily').value = String(s.drop.dailyMax);
    $('sea-rarities').textContent = '';
    for (const r of d.rarities) {
      const tr = document.createElement('tr'); tr.dataset.rarity = r; mbCell(tr, r);
      input(tr, 'chance', s.drop.chances[r], d.limits.chance, `${r} : chances`); input(tr, 'depth', s.drop.minDepth[r], d.limits.minDepth, `${r} : profondeur`); input(tr, 'price', s.prices[r], d.limits.price, `${r} : prix`);
      $('sea-rarities').appendChild(tr);
    }
    $('sea-rows').textContent = '';
    for (const x of d.seals) {
      const v = s.seals[x.id], tr = document.createElement('tr'), on = document.createElement('td'), box = document.createElement('input'), fx = document.createElement('td'); tr.dataset.seal = x.id;
      mbCell(tr, `${x.name} (${x.rarity})`);
      box.type = 'checkbox'; box.checked = v.enabled; box.dataset.k = 'enabled'; box.setAttribute('aria-label', `${x.name} : actif`); on.appendChild(box); tr.appendChild(on);
      input(tr, 'minLevel', v.minLevel, d.limits.minLevel, `${x.name} : niveau`);
      const line = document.createElement('div'); line.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px 10px;min-width:22em;align-items:end'; fx.appendChild(line);
      for (const [k, n] of Object.entries(v.effect)) {
        const lab = document.createElement('label'), i = document.createElement('input'), [min, max] = d.limits.effect[k];
        i.type = 'number'; i.min = String(min); i.max = String(max); i.step = ['mult', 'pierce', 'ward', 'thorns'].includes(k) ? '0.05' : '1'; i.value = String(n); i.dataset.fx = k; i.style.width = '5em';
        lab.append(`${_SEA_FX[k] || k} `, i); line.appendChild(lab);
      }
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

document.getElementById('sea-save')?.addEventListener('click', async () => {
  const $ = id => document.getElementById(id), drop = { enabled: $('sea-drop').checked, dailyMax: Number($('sea-daily').value), chances: {}, minDepth: {} }, prices = {}, seals = {};
  for (const tr of document.querySelectorAll('#sea-rarities tr')) {
    const v = k => Number(tr.querySelector(`[data-k="${k}"]`).value), r = tr.dataset.rarity;
    drop.chances[r] = v('chance'); drop.minDepth[r] = v('depth'); prices[r] = v('price');
  }
  for (const tr of document.querySelectorAll('#sea-rows tr')) {
    seals[tr.dataset.seal] = { enabled: tr.querySelector('[data-k="enabled"]').checked, minLevel: Number(tr.querySelector('[data-k="minLevel"]').value), effect: Object.fromEntries([...tr.querySelectorAll('[data-fx]')].map(i => [i.dataset.fx, Number(i.value)])) };
  }
  const r = await api('PUT', '/api/admin/seals', { intro: { enabled: $('sea-intro').checked, depth: Number($('sea-intro-depth').value) }, drop, prices, seals });
  if (!r.ok) { adMessage('sea-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('sea-msg', r.data.changed ? 'Réglages enregistrés.' : 'Aucun changement.', true);
  renderSealsAdmin(r.data);
});
