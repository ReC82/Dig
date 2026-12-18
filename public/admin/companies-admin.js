/**
 * companies-admin.js — Rubrique « 👥 Compagnies (duos) » du panel (#82).
 * Mode OFF / actif, paramètres provisoires, classement provisoire + éligibilité au concours privé, anomalies,
 * palmarès figés, modération (renommer, retirer un membre), journal en ajout seul.
 * Utilise api(), adMessage(), admConfirm(), admPrompt(), mbCell() d'admin.js.
 */
'use strict';

let _co = null;
const CO_FIELDS = { seniorityHours: 'co-seniority', minSharePct: 'co-share', cooldownHours: 'co-cooldown', maxReplacements: 'co-repl', lockHours: 'co-lock', excludeAfterHours: 'co-exclude', inviteTtlHours: 'co-ttl' };
const CO_ANOM = { same_ip: 'même adresse IP', young_account: 'compte créé < 48 h avant l\'arrivée', antibot_challenge: 'vérification anti-bot en attente', antibot_suspended: 'suspension anti-bot active', late_departure: 'départ pendant le verrouillage', replacement: 'remplacement' };
const coAnom = list => (list || []).map(a => `${CO_ANOM[a.type] || a.type}${a.user ? ` (${a.user})` : ''}${a.users ? ` (${a.users.join(', ')})` : ''}${a.count ? ` ×${a.count}` : ''}`).join(' · ');
const coDate = iso => (iso ? iso.replace('T', ' ').slice(0, 16) : '—');
const coMember = m => `${m.username}${m.founder ? ' ★' : ''} : ${m.blocks} (${m.sharePct} %) · ${m.seniorityOk ? '✓' : '✗'} anc. · ${m.shareOk ? '✓' : '✗'} part${m.eligible ? ' → ÉLIGIBLE' : ''}`;

function renderCompaniesAdmin(d) {
  _co = d;
  const s = d.settings;
  document.getElementById('co-status').textContent = `${s.mode === 'on' ? '✅ ACTIF pour tous les comptes inscrits' : '⛔ OFF — bouton caché, API fermée, aucun crédit'}. `
    + `Compagnies actives ${d.totals.active} (complètes ${d.totals.complete}), dissoutes ${d.totals.dissolved}, classées cette saison ${d.totals.ranked}. `
    + (d.season ? `Saison : ${d.season.name} (${coDate(d.season.startsAt)} → ${coDate(d.season.endsAt)} UTC), verrouillage ${coDate(d.season.lockAt)} UTC.` : 'Aucune saison en cours.');
  document.getElementById('co-mode').value = s.mode;
  for (const [k, id] of Object.entries(CO_FIELDS)) document.getElementById(id).value = String(s[k]);
  document.getElementById('co-rules').textContent = `Règles ${d.version} : 2 membres exactement ; score = blocs manuels validés pendant l'appartenance (repère à l'arrivée, aucun transfert, plus haut niveau) ; `
    + `éligible = présent à la clôture, ancienneté ≥ ${s.seniorityHours} h, part ≥ ${s.minSharePct} % ; égalité → premier à atteindre le score ; délai ${s.cooldownHours} h après départ ; `
    + `${s.maxReplacements} remplacement(s)/saison ; ni remplacement ni exclusion pendant les ${s.lockHours} dernières heures ; exclusion après ${s.excludeAfterHours} h ; invitations ${s.inviteTtlHours} h. `
    + 'Un changement de paramètre s\'applique au classement en cours ; un palmarès figé n\'est jamais recalculé.';

  const live = document.getElementById('co-live');
  live.textContent = '';
  if (!d.live.length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucune compagnie classée.').colSpan = 6; live.appendChild(tr); }
  for (const r of d.live) {
    const tr = document.createElement('tr');
    mbCell(tr, String(r.rank));
    mbCell(tr, `${r.name} (#${r.companyId})${r.dissolved ? ' — dissoute' : r.complete ? '' : ' — incomplète'}`);
    mbCell(tr, String(r.score));
    mbCell(tr, r.members.map(coMember).join(' | ') || '—');
    mbCell(tr, r.former.map(f => `${f.username} ${f.blocks} (${f.sharePct} %)`).join(', ') || '—');
    mbCell(tr, coAnom(r.anomalies) || '—');
    live.appendChild(tr);
  }

  const fz = document.getElementById('co-frozen');
  fz.textContent = '';
  if (!d.frozen.length) fz.textContent = 'Aucun palmarès figé pour l\'instant (figé automatiquement à la clôture de chaque saison).';
  for (const f of d.frozen) {
    const det = document.createElement('details');
    det.className = 'mb-fold';
    const sum = document.createElement('summary');
    sum.textContent = `${f.seasonName || `Saison ${f.seasonId}`} — figé le ${coDate(f.frozenAt)} UTC — ${f.rows.length} compagnie(s) — règles : ancienneté ${f.rules.seniorityHours} h, part ${f.rules.minSharePct} %`;
    det.appendChild(sum);
    const ul = document.createElement('ol');
    for (const r of f.rows) {
      const li = document.createElement('li');
      li.textContent = `${r.name} (#${r.companyId}) — ${r.score} blocs — éligibles : ${r.eligibleMembers}${r.complete ? '' : ' (incomplète)'} — ${r.members.map(coMember).join(' | ') || 'aucun membre présent'}`
        + `${r.former.length ? ` — anciens : ${r.former.map(x => `${x.username} ${x.blocks}`).join(', ')}` : ''}${r.anomalies.length ? ` — ⚠ ${coAnom(r.anomalies)}` : ''}`;
      ul.appendChild(li);
    }
    det.appendChild(ul);
    fz.appendChild(det);
  }

  const list = document.getElementById('co-list');
  list.textContent = '';
  if (!d.companies.length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucune compagnie.').colSpan = 7; list.appendChild(tr); }
  for (const c of d.companies) {
    const tr = document.createElement('tr');
    mbCell(tr, String(c.id));
    mbCell(tr, c.name);
    mbCell(tr, c.status === 'active' ? 'active' : 'dissoute');
    mbCell(tr, c.members.map(m => `${m.username}${m.username === c.founder ? ' ★' : ''} (depuis ${coDate(m.joinedAt)})`).join(', ') || '—');
    mbCell(tr, coDate(c.createdAt));
    mbCell(tr, coAnom(c.anomalies) || '—');
    const td = mbCell(tr, '');
    if (c.status === 'active') {
      const rn = document.createElement('button'); rn.type = 'button'; rn.className = 'btn btn-outline btn-sm'; rn.textContent = 'Renommer';
      rn.addEventListener('click', async () => {
        const name = await admPrompt({ title: `Renommer « ${c.name} »`, label: 'Nouveau nom (3 à 24 caractères)', value: c.name, ok: 'Renommer',
          text: 'Modération d\'un nom inapproprié. Les membres voient le changement dans leur journal.' });
        if (name == null) return;
        coPost(`/api/admin/companies/${c.id}/rename`, { name }, 'Nom changé.');
      });
      td.appendChild(rn);
      for (const m of c.members) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-outline btn-sm'; b.textContent = `Retirer ${m.username}`;
        b.addEventListener('click', async () => {
          if (!await admConfirm({ title: `Retirer ${m.username} de « ${c.name} » ?`, ok: 'Retirer', danger: true,
            text: 'Ses blocs de la saison restent à la compagnie ; il devra attendre le délai avant une autre compagnie. Dernier membre retiré = compagnie dissoute.' })) return;
          coPost(`/api/admin/companies/${c.id}/remove`, { userId: m.userId }, `${m.username} retiré.`);
        });
        td.appendChild(b);
      }
    }
    list.appendChild(tr);
  }
  document.getElementById('co-log').textContent = d.log.map(l => `${coDate(l.at)} ${l.action}${l.companyId ? ` #${l.companyId}` : ''}${l.user ? ` ${l.user}` : ''}${l.actor ? ` (${l.actor})` : ''}${l.details ? ` ${JSON.stringify(l.details)}` : ''}`).join(' · ');
}

async function companiesAdminLoad() {
  const r = await api('GET', '/api/admin/companies');
  if (r.ok) renderCompaniesAdmin(r.data); else adMessage('co-msg', r.data.error || 'Erreur lors du chargement.', false);
}
async function coPost(url, body, okText) {
  const { ok, data } = await api('POST', url, body);
  if (ok) renderCompaniesAdmin(data);
  adMessage('co-msg', ok ? okText : (data.error || 'Erreur.'), ok);
}

document.getElementById('btn-co-refresh').addEventListener('click', () => companiesAdminLoad());
document.getElementById('btn-co-save').addEventListener('click', async () => {
  if (!_co) return;
  const body = { mode: document.getElementById('co-mode').value, note: document.getElementById('co-note').value.trim() };
  for (const [k, id] of Object.entries(CO_FIELDS)) body[k] = Number(document.getElementById(id).value);
  if (body.mode === 'off' && _co.settings.mode !== 'off') {
    if (!await admConfirm({ title: 'Couper les Compagnies ?', ok: 'Couper', danger: true,
      text: 'Le bouton disparaît pour tous, plus aucune action ni aucun crédit de blocs tant que c\'est OFF. Les compagnies, scores et journaux sont conservés.' })) return;
  }
  const { ok, data } = await api('PUT', '/api/admin/companies/settings', body);
  if (ok) renderCompaniesAdmin(data);
  adMessage('co-msg', ok ? 'Paramètres enregistrés.' : (data.error || 'Erreur.'), ok);
});
