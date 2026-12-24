/**
 * bombs-admin.js — Carte « 💣 Bombes spécialisées » de la rubrique 🛒 Matériaux, runes & bombes (#146, #162).
 * Par bombe : prix (vide = barème provisoire ; toujours > revente du matériau compatible le plus cher, vérifié par le
 * serveur), en vente oui/non, matériaux compatibles (cases à cocher ; coffres et blocs festifs exclus). Surveillance des
 * achats et utilisations RÉELS, journal. Utilise api(), adMessage(), admZone(), mbCell().
 */
'use strict';

let _bm = null;
const _bmZone = typeof admZone === 'function' ? admZone(document.getElementById('bm-card')) : null;
const bmCoins = c => (Math.trunc(Number(c) || 0) / 100).toLocaleString('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function bombsAdminLoad({ force = false } = {}) {
  if (!document.getElementById('bm-card')) return;
  const r = await api('GET', '/api/admin/bombs');
  if (!r.ok) { adMessage('bm-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  if (!force && admZoneDirty(_bmZone)) { _bm = r.data; _bmInfo(r.data); return; }
  renderBombsAdmin(r.data);
}

function _bmInfo(d) {
  const t = d.telemetry;
  document.getElementById('bm-status').textContent = `Drapeau « bombs » : ${String(d.feature).toUpperCase()} (réel seulement en PUBLIC ; privé/pilote = bombes de TEST, bloc non détruit ; OFF = rayon et bouton masqués, stocks conservés).`;
  document.getElementById('bm-telemetry').textContent = `📊 Réel — 24 h : ${t.last24h.buys} achat(s), ${t.last24h.bombs} bombe(s), ${t.last24h.players} joueur(s), ${bmCoins(t.last24h.cents)} pièces, ${t.last24h.uses} explosion(s) · `
    + `total : ${t.total.buys} achat(s) / ${t.total.bombs} bombe(s) / ${bmCoins(t.total.cents)} pièces / ${t.total.uses} explosion(s) · blocs détruits : ${t.byBlock.length ? t.byBlock.map(x => `${x.blockId} ${x.n}`).join(' · ') : 'aucun'}`
    + (d.recent.length ? ` — derniers achats : ${d.recent.slice(0, 10).map(x => `${x.at} ${x.scope === 'real' ? '' : 'TEST '}${x.username} ${x.qty}× ${x.item} ${bmCoins(x.totalCents)}`).join(' · ')}` : '')
    + (d.recentUses.length ? ` — dernières explosions : ${d.recentUses.slice(0, 10).map(x => `${x.at} ${x.scope === 'real' ? '' : 'TEST '}${x.username} ${x.item} → ${x.blockId} à ${x.depth} m (${Math.ceil(x.hpLeft ?? 0)}/${Math.ceil(x.maxHp ?? 0)} PV)${x.credited ? ' ✓' : ''}`).join(' · ')}` : '');
  const au = document.getElementById('bm-audit');
  au.textContent = '';
  for (const a of d.audit) {
    const tr = document.createElement('tr');
    mbCell(tr, a.created_at); mbCell(tr, a.action); mbCell(tr, a.details ? JSON.stringify(a.details).slice(0, 500) : ''); mbCell(tr, a.actor || '');
    au.appendChild(tr);
  }
}

function renderBombsAdmin(d) {
  _bm = d;
  _bmInfo(d);
  const box = document.getElementById('bm-bombs');
  box.textContent = '';
  const mats = d.materials.slice().sort((a, b) => a.minDepth - b.minDepth || a.id.localeCompare(b.id));
  for (const b of d.bombs) {
    const fs = document.createElement('fieldset');
    fs.dataset.item = b.item;
    fs.style.margin = '8px 0';
    const lg = document.createElement('legend');
    lg.textContent = `${b.icon} ${b.names.fr} (${b.item}) — appliqué : ${b.enabled ? `${bmCoins(b.priceCents)} pièces` : '⏸ suspendue'} · barème ${bmCoins(b.defaultCents)} · min. ${bmCoins(b.floorCents)}`;
    fs.appendChild(lg);
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end';
    const lp = document.createElement('label'); lp.textContent = 'Prix propre (pièces, vide = barème) ';
    const inp = document.createElement('input');
    inp.type = 'number'; inp.min = '0.01'; inp.step = '0.01'; inp.style.width = '9em'; inp.className = 'bm-price';
    inp.placeholder = bmCoins(b.defaultCents);
    inp.value = b.source === 'custom' ? String(b.priceCents / 100) : '';
    lp.appendChild(inp);
    const le = document.createElement('label'); le.textContent = ' En vente ';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'bm-enabled'; cb.checked = !!b.enabled;
    le.appendChild(cb);
    row.append(lp, le);
    fs.appendChild(row);
    const p = document.createElement('p');
    p.className = 'muted'; p.style.fontSize = '0.85rem';
    p.textContent = `Matériaux détruits (${b.compatSource === 'custom' ? 'liste propre' : 'liste par défaut'}) :`;
    fs.appendChild(p);
    const grid = document.createElement('div');
    grid.style.cssText = 'display:flex;gap:4px 14px;flex-wrap:wrap;font-size:0.85rem';
    for (const m of mats) {
      const l = document.createElement('label');
      const c = document.createElement('input');
      c.type = 'checkbox'; c.className = 'bm-compat'; c.value = m.id; c.checked = b.compat.includes(m.id);
      l.append(c, ` ${m.name} (${m.rarity}, ≥ ${m.minDepth} m)`);
      grid.appendChild(l);
    }
    fs.appendChild(grid);
    box.appendChild(fs);
  }
  admZoneClean(_bmZone);
}

async function bombsAdminSave() {
  if (!_bm) return;
  const items = {};
  for (const fs of document.querySelectorAll('#bm-bombs fieldset[data-item]')) {
    const it = fs.dataset.item;
    const old = _bm.bombs.find(b => b.item === it);
    if (!old) continue;
    const raw = fs.querySelector('.bm-price').value.trim();
    const priceCents = raw === '' ? null : Math.round(Number(raw) * 100);
    const enabled = fs.querySelector('.bm-enabled').checked;
    const compat = [...fs.querySelectorAll('.bm-compat')].filter(c => c.checked).map(c => c.value).sort();
    const oldCustom = old.source === 'custom' ? old.priceCents : null;
    const cfg = {};
    if (priceCents !== oldCustom) cfg.priceCents = priceCents;
    if (enabled !== !!old.enabled) cfg.enabled = enabled;
    if (JSON.stringify(compat) !== JSON.stringify(old.compat.slice().sort())) cfg.compat = compat;
    if (Object.keys(cfg).length) items[it] = cfg;
  }
  const btn = document.getElementById('bm-save');
  btn.disabled = true;
  try {
    const r = await api('PUT', '/api/admin/bombs', { items });
    if (!r.ok) { adMessage('bm-msg', r.data?.error || 'Enregistrement refusé.', false); return; }
    renderBombsAdmin(r.data);
    adMessage('bm-msg', r.data.changed ? 'Bombes enregistrées (journalisé) : prix pour les prochains achats, compatibilités immédiates.' : 'Aucun changement.', true);
  } finally { btn.disabled = false; }
}

document.getElementById('bm-save')?.addEventListener('click', bombsAdminSave);
