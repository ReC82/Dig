/**
 * charcoal-admin.js — Carte « 🔥 Four à charbon » de 🏡 Mon village → Niveaux & forge (#296) : recette, durée, taille de lot, usage. Utilise api(), adMessage(), admZone*().
 */
'use strict';

const _chaZone = typeof admZone === 'function' ? admZone(document.getElementById('cha-card')) : null;   // saisie protégée (#61)
const CHA_FIELDS = { enabled: 'Ouvert', bois: 'Bois par charbon', minutes: 'Durée par charbon (min)', maxQty: 'Charbon par lot au plus' };

async function charcoalAdminLoad() {
  if (!document.getElementById('cha-form')) return;
  const r = await api('GET', '/api/admin/charcoal');
  if (!r.ok) { adMessage('cha-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderCharcoalAdmin(r.data, !(_chaZone && admZoneDirty(_chaZone)));
}

function renderCharcoalAdmin(d, form = true) {
  const s = d.stats, n = v => Number(v || 0).toLocaleString('fr');
  document.getElementById('cha-status').textContent = `Drapeau « charcoal » : ${String(d.feature).toUpperCase()} (🧪 Avant-premières ; OFF = plus de nouveau lot, ceux déjà payés se récupèrent). Recette version ${d.settings.version}. Lots en cours : ${n(s.running)} · charbon fabriqué : ${n(s.made)} par ${n(s.players)} joueur(s), dont ${n(s.week)} dans les lots des 7 derniers jours · lots accélérés à l'autel : ${n(s.boosted)}.`;
  if (!form) return;
  const root = document.getElementById('cha-form'); root.textContent = ''; root.style.cssText = 'display:flex;gap:12px;flex-wrap:wrap;margin:8px 0';
  for (const [k, label] of Object.entries(CHA_FIELDS)) {
    const l = document.createElement('label'), i = document.createElement('input'), v = d.settings[k]; l.append(label, document.createElement('br'), i); i.dataset.cha = k;
    if (typeof v === 'boolean') { i.type = 'checkbox'; i.checked = v; } else { i.type = 'number'; [i.min, i.max] = d.limits[k].map(String); i.step = '1'; i.value = String(v); i.style.width = '7em'; l.title = `Départ : ${d.defaults[k]}`; }
    root.appendChild(l);
  }
  if (_chaZone) admZoneClean(_chaZone);
}

document.getElementById('cha-save')?.addEventListener('click', async () => {
  const body = {};
  for (const i of document.querySelectorAll('#cha-form [data-cha]')) body[i.dataset.cha] = i.type === 'checkbox' ? i.checked : i.value === '' ? null : Number(i.value);
  const r = await api('PUT', '/api/admin/charcoal', body);
  if (!r.ok) { adMessage('cha-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('cha-msg', r.data.changed ? 'Réglages enregistrés. Les lots en cours gardent leur coût et leur durée.' : 'Aucun changement.', true);
  renderCharcoalAdmin(r.data.view);
});
