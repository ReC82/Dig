/**
 * friends-admin.js — Rubrique « 🤝 Amis et coups de main » du panel (#247) : état, limites, types aidables, dernières aides, signal « même adresse », journal.
 * L'ouverture elle-même se règle dans 🧪 Accès aux fonctions (`friends`). Aucune sanction automatique. Utilise api(), adMessage(), admConfirm(), mbCell() d'admin.js.
 */
'use strict';

let _frAdm = null;
const FR_FIELDS = [['maxFriends', 'Amis max. par joueur'], ['requestsPerDay', 'Demandes par jour'], ['maxPendingOut', 'Demandes envoyées en attente'], ['maxPendingIn', 'Demandes reçues en attente'], ['retryDays', 'Délai après un refus (jours)'],
  ['pct', 'Gain (% de la durée initiale)'], ['capMin', 'Gain maximum (min)'], ['perSite', 'Aides par chantier'], ['receivedPerDay', 'Aides reçues par jour'], ['givenPerDay', 'Aides données par jour'], ['minHelperBlocks', 'Blocs manuels requis pour aider']];
const FR_KINDS = { build: 'Constructions', upgrade: 'Améliorations de bâtiments', parcel: 'Extensions de terrain' };
const frDate = ms => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
const frMin = ms => `${Math.round(ms / 6000) / 10} min`;

function renderFriendsAdmin(d) {
  _frAdm = d;
  const s = d.settings, tt = d.totals;
  document.getElementById('fr-status').textContent = `${d.feature === 'public' ? '✅ Ouvert à tous les inscrits' : `⛔ Fermé aux joueurs (${d.feature})`} · ${tt.friendships} amitié(s), ${tt.pending} demande(s) en attente, ${tt.blocks} blocage(s), `
    + `${tt.closed} village(s) fermé(s) aux visites · ${tt.helps} aide(s) dont ${tt.helpsToday} aujourd'hui, ${tt.savedMin} min gagnées.`;
  const f = document.getElementById('fr-fields'); f.textContent = '';
  const field = (label, input) => { const l = document.createElement('label'); l.append(label, document.createElement('br'), input); f.appendChild(l); };
  for (const [k, label] of FR_FIELDS) { const i = document.createElement('input'); i.type = 'number'; i.id = `fr-${k}`; [i.min, i.max] = d.limits[k]; i.step = 1; i.value = s[k]; i.style.width = '6em'; field(`${label} (${d.limits[k].join(' à ')})`, i); }
  const check = (id, label, on) => { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; i.id = id; i.checked = on; i.style.width = 'auto'; l.style.cssText = 'display:flex;flex-direction:row;align-items:center;gap:8px'; l.append(i, label); f.appendChild(l); };
  check('fr-visits', 'Visites ouvertes', s.visits); check('fr-helps', 'Coups de main ouverts', s.helps);
  for (const k of d.kinds) check(`fr-kind-${k}`, FR_KINDS[k] || k, s.kinds[k]);

  const fill = (id, rows, cells, none) => {
    const tb = document.getElementById(id); tb.textContent = '';
    if (!rows.length) { const tr = document.createElement('tr'); mbCell(tr, none).colSpan = cells(null).length; tb.appendChild(tr); return; }
    for (const r of rows) { const tr = document.createElement('tr'); for (const c of cells(r)) mbCell(tr, c); tb.appendChild(tr); }
  };
  fill('fr-helps-list', d.helps, r => (r ? [frDate(r.at), r.from, r.to, `${FR_KINDS[r.kind] || r.kind}${r.type ? ` · ${r.type}` : ''}${r.kind === 'upgrade' ? ` → ${r.target}` : ''}`, frMin(r.planned_ms), frMin(r.saved_ms), `${frDate(r.before_ms)} → ${frDate(r.after_ms)}`] : Array(7)), 'Aucune aide pour l\'instant.');
  fill('fr-same', d.sameAddress, r => (r ? [r.from, r.to, String(r.n)] : Array(3)), 'Rien à signaler.');
  document.getElementById('fr-log').textContent = d.log.map(l => `${frDate(l.at)} ${l.action}${l.from ? ` ${l.from}` : ''}${l.to ? ` → ${l.to}` : ''}${l.actor ? ` (${l.actor})` : ''}${l.details ? ` ${l.details}` : ''}`).join('\n') || 'Vide.';
}

async function friendsAdminLoad() {
  const r = await api('GET', '/api/admin/friends');
  if (r.ok) renderFriendsAdmin(r.data); else adMessage('fr-msg', r.data.error || 'Erreur lors du chargement.', false);
}

document.getElementById('btn-fr-save').addEventListener('click', async () => {
  if (!_frAdm) return;
  const on = id => document.getElementById(id).checked, body = { visits: on('fr-visits'), helps: on('fr-helps'), kinds: Object.fromEntries(_frAdm.kinds.map(k => [k, on(`fr-kind-${k}`)])) };
  for (const [k] of FR_FIELDS) body[k] = Number(document.getElementById(`fr-${k}`).value);
  if ((_frAdm.settings.helps && !body.helps) || (_frAdm.settings.visits && !body.visits)) {
    if (!await admConfirm({ title: 'Mettre en pause ?', ok: 'Mettre en pause', danger: true, text: 'Les joueurs ne pourront plus visiter ou aider. Les amitiés et le temps déjà gagné sont conservés.' })) return;
  }
  const { ok, data } = await api('PUT', '/api/admin/friends', body);
  if (ok) await friendsAdminLoad();
  adMessage('fr-msg', ok ? 'Réglages enregistrés.' : (data.error || 'Erreur.'), ok);
});
