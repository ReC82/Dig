/**
 * brotherhood-admin.js — Rubrique « 🏮 Confréries » du panel (#248) : état, barème borné, simulation, groupes (renommer, dissoudre), lots remis, journal.
 * L'ouverture elle-même se règle dans 🧪 Accès aux fonctions (`brotherhoods`). Utilise api(), adMessage(), admConfirm(), mbCell() d'admin.js.
 */
'use strict';

let _bhAdm = null;
const BH_FIELDS = [['maxMembers', 'Membres max.'], ['invitesPerDay', 'Invitations par jour'], ['maxPendingIn', 'Invitations reçues en attente'], ['retryDays', 'Délai après un refus (jours)'], ['createPerWeek', 'Créations par joueur et semaine'], ['launchWaitHours', 'Lancement ouvert à tous après (h)'],
  ['perDay', 'Points par jour'], ['perWeek', 'Points par semaine'], ['blocks', 'Objectif de blocs 1'], ['blocks2', 'Objectif de blocs 2']];
const BH_TIERS = [['team', 'Paliers en équipe (× participants)'], ['mins', 'Minimum personnel en équipe'], ['solo', 'Paliers seul ou rattrapage']];
const BH_ACTIONS = { blocks2: 'Second objectif de blocs', trip: 'Expédition récupérée', harvest: 'Culture récoltée', challenge: 'Nouvelle épreuve réussie' };
const bhEl = id => document.getElementById(id), bhDate = ms => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');

function renderBrotherhoodAdmin(d) {
  _bhAdm = d;
  const s = d.settings, tt = d.totals, f = bhEl('bh-fields'); f.textContent = '';
  bhEl('bh-status').textContent = `${d.feature === 'public' ? '✅ Ouvert à tous les inscrits' : `⛔ Fermé aux joueurs (${d.feature})`} · ${tt.groups} confrérie(s), ${tt.members} membre(s), ${tt.pending} invitation(s) en attente · Semaine du ${d.week} : ${tt.sites} chantier(s) commun(s), ${tt.solo} voie(s) seule(s), ${tt.points} point(s), ${tt.lots} lot(s).`;
  const field = (label, id, value, more = {}) => { const l = document.createElement('label'), i = Object.assign(document.createElement('input'), { type: 'text', ...more }); i.id = id; i.value = value; i.style.width = '7em'; l.append(label, document.createElement('br'), i); f.appendChild(l); };
  for (const [k, label] of BH_FIELDS) field(`${label} (${d.limits[k].join(' à ')})`, `bh-${k}`, s[k], { type: 'number', min: d.limits[k][0], max: d.limits[k][1], step: 1 });
  for (const [k, label] of BH_TIERS) field(label, `bh-${k}`, s[k].join(' / '));
  for (const it of d.lotItems) field(`Lot ${it} (0 = absent)`, `bh-lot-${it}`, s.lots.find(l => l.item === it)?.qty ?? 0, { type: 'number', min: 0, max: d.maxLot, step: 1 });
  for (const k of d.actions) { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; i.style.width = 'auto'; l.style.cssText = 'display:flex;align-items:center;gap:6px'; i.id = `bh-act-${k}`; i.checked = s.actions[k]; l.append(i, ` ${BH_ACTIONS[k] || k}`); f.appendChild(l); }
  const fill = (id, rows, cells, n, none) => { const tb = bhEl(id); tb.textContent = ''; if (!rows.length) { const tr = document.createElement('tr'); mbCell(tr, none).colSpan = n; tb.appendChild(tr); } for (const r of rows) { const tr = document.createElement('tr'); for (const c of cells(r)) mbCell(tr, c); tb.appendChild(tr); } return tb; };
  const tb = fill('bh-groups', d.groups, g => [g.name, g.chief, g.members.join(', '), g.site ? `${g.site.points} / ${g.site.goal} points à ${g.site.n}` : 'Pas lancé', ''], 5, 'Aucune confrérie.');
  d.groups.forEach((g, i) => {
    const td = tb.rows[i].cells[4], b = (text, fn) => { const x = document.createElement('button'); x.type = 'button'; x.className = 'btn'; x.textContent = text; x.addEventListener('click', fn); td.append(x, ' '); };
    b('Renommer', async () => { const name = window.prompt(`Nouveau nom de « ${g.name} »`, g.name); if (name && name !== g.name) bhGroup({ id: g.id, name }); });
    b('Dissoudre', async () => { if (await admConfirm({ title: `Dissoudre « ${g.name} » ?`, ok: 'Dissoudre', danger: true, text: 'Chaque membre garde ses points et ses lots et continue seul cette semaine.' })) bhGroup({ id: g.id, dissolve: true }); });
  });
  fill('bh-given', d.given, r => [r.week, r.item, String(r.qty), String(r.lots), String(r.players)], 5, 'Aucun lot remis.');
  bhEl('bh-same').textContent = d.sameAddress.length ? `Comptes vus sur la même adresse dans un groupe (famille, bureau et école compris, rien n'est bloqué) : ${d.sameAddress.map(x => `${x.name} (${x.n})`).join(', ')}.` : '';
  bhEl('bh-log').textContent = d.log.map(l => `${bhDate(l.at)} ${l.action}${l.group_id ? ` #${l.group_id}` : ''}${l.from ? ` ${l.from}` : ''}${l.to ? ` → ${l.to}` : ''}${l.actor ? ` (${l.actor})` : ''}${l.details ? ` ${l.details}` : ''}`).join('\n') || 'Vide.';
}
/** Barème saisi à l'écran. */
function bhForm() {
  const b = { actions: Object.fromEntries(_bhAdm.actions.map(k => [k, bhEl(`bh-act-${k}`).checked])), lots: _bhAdm.lotItems.map(item => ({ item, qty: Number(bhEl(`bh-lot-${item}`).value) })).filter(l => l.qty !== 0) };
  for (const [k] of BH_FIELDS) b[k] = Number(bhEl(`bh-${k}`).value);
  for (const [k] of BH_TIERS) b[k] = bhEl(`bh-${k}`).value.split('/').map(x => Number(x.trim()));
  return b;
}
async function bhGroup(body) { const { ok, data } = await api('POST', '/api/admin/brotherhoods/group', body); if (ok) renderBrotherhoodAdmin(data); adMessage('bh-msg', ok ? 'Confrérie mise à jour.' : (data.error || 'Erreur.'), ok); }
async function brotherhoodAdminLoad() {
  const r = await api('GET', '/api/admin/brotherhoods');
  if (r.ok) renderBrotherhoodAdmin(r.data); else adMessage('bh-msg', r.data.error || 'Erreur lors du chargement.', false);
}
bhEl('btn-bh-save').addEventListener('click', async () => {
  if (!_bhAdm) return;
  const { ok, data } = await api('PUT', '/api/admin/brotherhoods', bhForm()); if (ok) renderBrotherhoodAdmin(data);
  adMessage('bh-msg', ok ? 'Barème enregistré. Les chantiers déjà lancés gardent le leur.' : (data.error || 'Erreur.'), ok);
});
bhEl('btn-bh-sim').addEventListener('click', async () => {
  if (!_bhAdm) return;
  const { ok, data } = await api('POST', '/api/admin/brotherhoods/simulate', { settings: bhForm(), points: bhEl('bh-sim').value.split(/[,;\s]+/).filter(Boolean).map(Number) });
  bhEl('bh-sim-out').textContent = ok ? `Total ${data.total} points, paliers ${data.goals.join(' / ')} : étape ${data.stage} sur 3.\n${data.players.map((p, i) => `Joueur ${i + 1} : ${p.points} points → ${p.lots} lot(s), dont ${p.byTeam} grâce à l'équipe ; seul il en aurait ${p.alone}.`).join('\n')}` : (data.error || 'Erreur.');
});
