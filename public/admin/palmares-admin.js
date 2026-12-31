/**
 * palmares-admin.js — carte « Palmarès par activité » de 🏆 Classement (#250) : mesures affichées, sources, contrôle du calcul, journal.
 * Utilise api(), adMessage(), mbCell(). Aucun résultat de joueur n'est modifiable.
 */
'use strict';

const _palZone = typeof admZone === 'function' ? admZone(document.getElementById('pal-card')) : null;   // saisie protégée (#61)
const _PAL_NAMES = { ore: 'Blocs minés, par matériau', depth: 'Profondeur', species: 'Espèces écloses', expeditions: 'Voyages terminés', puzzles: 'Énigmes réussies', tower: 'Tour des mineurs', survival: 'Survie', harvests: 'Récoltes', collections: 'Collections de la semaine' };
const _PAL_PERIODS = { season: 'saison', all: 'depuis le départ' };

async function palmaresAdminLoad() {
  const r = await api('GET', '/api/admin/palmares');
  if (!r.ok) { adMessage('pal-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderPalmaresAdmin(r.data, !(_palZone && admZoneDirty(_palZone)));
}
function renderPalmaresAdmin(d, form = true) {
  const $ = id => document.getElementById(id), date = ms => new Date(ms).toLocaleString('fr-BE', { timeZone: 'Europe/Brussels' });
  $('pal-status').textContent = `Drapeau « palmares » : ${String(d.feature).toUpperCase()} — ${d.hiddenPlayers} joueur(s) ont choisi de ne pas apparaître.`;
  if (form) {
    $('pal-rows').textContent = '';
    for (const m of d.measures) {
      const tr = document.createElement('tr'), td = document.createElement('td'), i = document.createElement('input');
      i.type = 'checkbox'; i.checked = m.on; i.dataset.palKey = m.key; i.setAttribute('aria-label', `Afficher : ${_PAL_NAMES[m.key] || m.key}`); td.appendChild(i); tr.appendChild(td);
      for (const v of [`${_PAL_NAMES[m.key] || m.key}${m.open ? '' : ' (activité fermée)'}`, m.periods.map(p => _PAL_PERIODS[p]).join(', '), m.since ? date(m.since) : 'complet', m.error ? `erreur : ${m.error}` : m.players, m.source]) mbCell(tr, String(v));
      $('pal-rows').appendChild(tr);
    }
    if (_palZone) admZoneClean(_palZone);
  }
  $('pal-log').textContent = '';
  for (const l of d.log) { const tr = document.createElement('tr'); for (const v of [date(l.at), l.actor, l.action, l.details]) mbCell(tr, String(v ?? '')); $('pal-log').appendChild(tr); }
}
document.getElementById('pal-save')?.addEventListener('click', async () => {
  const r = await api('PUT', '/api/admin/palmares', { off: [...document.querySelectorAll('[data-pal-key]')].filter(i => !i.checked).map(i => i.dataset.palKey) });
  if (!r.ok) { adMessage('pal-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('pal-msg', r.data.changed ? 'Mesures enregistrées.' : 'Aucun changement.', true);
  renderPalmaresAdmin(r.data);
});
document.getElementById('pal-verify')?.addEventListener('click', async () => {
  const r = await api('POST', '/api/admin/palmares/verify', {});
  if (!r.ok) { adMessage('pal-msg', r.data?.error || 'Erreur.', false); return; }
  const { checks, failed, over } = r.data.result, ok = !failed.length && !over.length;
  adMessage('pal-msg', ok ? `Calcul vérifié : ${checks} tableaux cohérents.` : `Écarts : ${failed.map(f => `${_PAL_NAMES[f.key]} (${f.error || 'incohérent'})`).concat(over.slice(0, 10).map(o => `joueur ${o.user_id}, ${o.item} : ${o.counted} comptés pour ${o.validated} validés`), over.length > 10 ? [`et ${over.length - 10} autres`] : []).join(' ; ')}`, ok);
  renderPalmaresAdmin(r.data, !(_palZone && admZoneDirty(_palZone)));
});
