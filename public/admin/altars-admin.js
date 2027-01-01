/**
 * altars-admin.js — Carte « 🗿 Autels des artisans » de 🏡 Mon village → Niveaux & forge (#295) : prix et fabrications ouvertes par autel, usage. Utilise api(), adMessage(), admZone*().
 */
'use strict';

const _altZone = typeof admZone === 'function' ? admZone(document.getElementById('alt-card')) : null;   // saisie protégée (#61)
const _altMin = ms => `${(ms / 60_000).toLocaleString('fr', { maximumFractionDigits: 1 })} min`;

async function altarsAdminLoad() {
  if (!document.getElementById('alt-form')) return;
  const r = await api('GET', '/api/admin/altars');
  if (!r.ok) { adMessage('alt-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderAltarsAdmin(r.data, !(_altZone && admZoneDirty(_altZone)));
}

function renderAltarsAdmin(d, form = true) {
  const n = v => Number(v || 0).toLocaleString('fr');
  document.getElementById('alt-status').textContent = `Drapeau « altars » : ${String(d.feature).toUpperCase()} (🧪 Avant-premières ; OFF = ni construction ni accélération, tout est conservé). Barème version ${d.settings.version}. ${d.altars.map(a => `${a.name} : ${n(a.built)} construit(s), ${n(a.stats.n)} accélération(s) par ${n(a.stats.players)} joueur(s), ${n(a.stats.coins)} pièces dépensées, ${_altMin(a.stats.ms)} gagnées ; 7 derniers jours : ${n(a.stats.week)} pour ${n(a.stats.weekCoins)} pièces`).join(' · ')}.`;
  const rows = document.getElementById('alt-recent'); rows.textContent = '';
  for (const x of d.recent) {
    const tr = document.createElement('tr');
    for (const v of [x.at, x.player || '—', `${x.qty} × ${d.names[x.item] || x.item}`, x.mode === 'half' ? 'moitié' : 'fin', _altMin(x.savedMs), n(x.price), `v${x.version}`]) { const td = document.createElement('td'); td.textContent = v; tr.appendChild(td); }
    rows.appendChild(tr);
  }
  if (!form) return;
  const root = document.getElementById('alt-form'); root.textContent = '';
  for (const a of d.altars) {
    const f = document.createElement('fieldset'), l = document.createElement('legend'), x = d.settings.altars[a.id], def = d.defaults[a.id]; l.textContent = a.name; f.appendChild(l);
    f.style.cssText = 'display:flex;gap:12px;flex-wrap:wrap;margin:8px 0;border:1px solid rgba(128,128,128,.4);border-radius:8px;padding:6px 10px';
    const field = (key, label, value, lim, hint) => {
      const b = document.createElement('label'), i = document.createElement('input'); b.append(label, document.createElement('br'), i); i.dataset.alt = `${a.id}.${key}`;
      if (typeof value === 'boolean') { i.type = 'checkbox'; i.checked = value; } else { i.type = 'number'; i.min = String(lim[0]); i.max = String(lim[1]); i.step = '1'; i.value = String(value); i.style.width = '9em'; b.title = `Départ : ${hint}`; }
      f.appendChild(b);
    };
    field('flat', 'Forfait (pièces)', x.flat, d.limits.flat, def.flat); field('perMinute', 'Par minute gagnée (pièces)', x.perMinute, d.limits.perMinute, def.perMinute);
    for (const [i, on] of Object.entries(x.items)) field(`items.${i}`, `Accélère : ${d.names[i] || i}`, on);
    root.appendChild(f);
  }
  if (_altZone) admZoneClean(_altZone);
}

document.getElementById('alt-save')?.addEventListener('click', async () => {
  const altars = {};
  for (const i of document.querySelectorAll('#alt-form [data-alt]')) {
    const path = i.dataset.alt.split('.'), last = path.pop(); let o = altars; for (const k of path) o = o[k] ??= {};
    o[last] = i.type === 'checkbox' ? i.checked : i.value === '' ? null : Number(i.value);
  }
  const r = await api('PUT', '/api/admin/altars', { altars });
  if (!r.ok) { adMessage('alt-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('alt-msg', r.data.changed ? 'Réglages enregistrés : nouveaux prix dès la prochaine accélération.' : 'Aucun changement.', true);
  renderAltarsAdmin(r.data.view);
});
