/**
 * player-xp-admin.js — Rubrique « ⭐ Niveau du joueur » (#160) : courbe, XP par source, compétences, remboursement, contrôle, journal.
 * Utilise api(), adMessage(), mbCell(), admZone*(). Aucune XP ni aucun point de joueur n'est modifiable à la main.
 */
'use strict';

const _pxpZone = typeof admZone === 'function' ? admZone(document.getElementById('pxp-card')) : null;   // saisie protégée (#61)
const PXP_CURVE = { base: 'XP du niveau 1 au 2', step: 'XP de plus par niveau', pointsPerLevel: 'Points par niveau' };
const PXP_SOURCES = { blocks: 'Bloc cassé à la main', species: 'Nouvelle espèce', place: 'Lieu découvert', collection: 'Collection terminée', build: 'Bâtiment construit', recipe: 'Première fabrication', challenge: 'Défi réussi' };
const PXP_SKILLS = { endurance: 'Endurance du mineur (% de réserve)', main_experte: 'Main experte (% de durée)', canalisation: 'Canalisation (mana)' };

async function playerXpAdminLoad() {
  const r = await api('GET', '/api/admin/player-xp');
  if (!r.ok) { adMessage('pxp-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderPlayerXpAdmin(r.data, !(_pxpZone && admZoneDirty(_pxpZone)));
}

function renderPlayerXpAdmin(d, form = true) {
  const $ = id => document.getElementById(id), n = v => Number(v || 0).toLocaleString('fr'), date = ms => new Date(ms).toLocaleString('fr-BE', { timeZone: 'Europe/Brussels' });
  const rows = (id, list) => { $(id).textContent = ''; for (const cells of list) { const tr = document.createElement('tr'); for (const v of cells) mbCell(tr, String(v ?? '')); $(id).appendChild(tr); } };
  $('pxp-status').textContent = `Drapeau « player_xp » : ${String(d.feature).toUpperCase()}. Barème version ${d.settings.version}. ${n(d.stats.players)} joueur(s), niveau moyen ${n(d.stats.average)}, plus haut niveau ${n(d.stats.top)}, points non dépensés : ${n(d.stats.points)}. Endurance du mineur : ${d.enduranceActive ? 'active cette saison' : `à partir d'une saison commencée le ${d.settings.enduranceFrom} ou après`}.`;
  rows('pxp-players', d.players.map(p => [p.username, n(p.level), n(p.xp), n(p.points), n(p.spent)]));
  rows('pxp-sources', d.bySource.map(s => [PXP_SOURCES[s.source] || s.source, n(s.n), n(s.xp)]));
  rows('pxp-log', d.audit.map(a => [date(a.at), a.actor, a.action === 'refund' ? 'points rendus' : 'réglages', a.details]));
  $('pxp-check').textContent = d.broken.length ? `⚠ Écart entre le solde et l'historique pour ${d.broken.length} compte(s) : n° ${d.broken.join(', ')}.` : '✓ XP et points correspondent à l\'historique pour tous les comptes.';
  const sel = $('pxp-skill'), kept = sel.value; sel.textContent = '';
  for (const [id, label] of Object.entries(PXP_SKILLS)) { const o = document.createElement('option'), s = d.skills[id]; o.value = id; o.textContent = `${label} — ${n(s.players)} joueur(s), ${n(s.points)} point(s)`; sel.appendChild(o); } if (kept) sel.value = kept;
  if (!form) return;
  const root = $('pxp-form'); root.textContent = '';
  const group = title => { const g = document.createElement('fieldset'), l = document.createElement('legend'); g.style.cssText = 'display:flex;gap:12px;flex-wrap:wrap;margin:8px 0;border:0;padding:0'; l.textContent = title; l.style.fontWeight = '700'; g.appendChild(l); root.appendChild(g); return g; };
  const field = (g, path, label, value, limits, start) => {
    const l = document.createElement('label'), i = document.createElement('input'); l.append(label, document.createElement('br'), i); i.dataset.pxp = path; if (start !== undefined) l.title = `Départ : ${start}`;
    if (typeof value === 'boolean') { i.type = 'checkbox'; i.checked = value; } else if (limits) { i.type = 'number'; [i.min, i.max] = limits.map(String); i.step = '1'; i.value = String(value); i.style.width = '7em'; } else { i.type = 'date'; i.value = value; }
    g.appendChild(l);
  };
  const s = d.settings, D = d.defaults, c = group('Courbe'); for (const [k, label] of Object.entries(PXP_CURVE)) field(c, k, label, s[k], d.limits[k], D[k]);
  const x = group('XP par source'); for (const k of d.sources) field(x, `xp.${k}`, PXP_SOURCES[k] || k, s.xp[k], d.limits.xp, D.xp[k]);
  for (const [id, label] of Object.entries(PXP_SKILLS)) {
    const g = group(label), v = s.skills[id]; field(g, `skills.${id}.enabled`, 'Ouverte', v.enabled); field(g, `skills.${id}.perRank`, 'Effet par rang', v.perRank, d.limits.perRank[id], D.skills[id].perRank); field(g, `skills.${id}.maxRank`, 'Rangs', v.maxRank, d.limits.maxRank, D.skills[id].maxRank);
    if (id === 'endurance') field(g, 'enduranceFrom', 'Saison commencée à partir du', s.enduranceFrom, null, D.enduranceFrom);
  }
  if (_pxpZone) admZoneClean(_pxpZone);
}

document.getElementById('pxp-save')?.addEventListener('click', async () => {
  const body = {};
  for (const i of document.querySelectorAll('#pxp-form [data-pxp]')) {
    const keys = i.dataset.pxp.split('.'), last = keys.pop(); let o = body; for (const k of keys) o = o[k] ??= {};
    o[last] = i.type === 'checkbox' ? i.checked : i.type === 'date' ? i.value : i.value === '' ? null : Number(i.value);
  }
  const r = await api('PUT', '/api/admin/player-xp', body);
  if (!r.ok) { adMessage('pxp-msg', r.data?.error || 'Erreur.', false); return; }
  adMessage('pxp-msg', r.data.changed ? 'Réglages enregistrés. XP, niveaux et points acquis ne changent pas.' : 'Aucun changement.', true);
  renderPlayerXpAdmin(r.data.view);
});
document.getElementById('pxp-refund')?.addEventListener('click', async () => {
  const sel = document.getElementById('pxp-skill'), id = sel.value;
  if (!id || !confirm(`Rendre à tous les joueurs les points dépensés dans « ${PXP_SKILLS[id]} » et remettre leur rang à 0 ?`)) return;
  const r = await api('POST', '/api/admin/player-xp/refund', { skill: id, confirm: true });
  if (!r.ok) { adMessage('pxp-rmsg', r.data?.error || 'Erreur.', false); return; }
  adMessage('pxp-rmsg', `${r.data.points} point(s) rendus à ${r.data.players} joueur(s).`, true);
  renderPlayerXpAdmin(r.data.view, false);
});
