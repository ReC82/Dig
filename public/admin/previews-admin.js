/**
 * previews-admin.js — Rubrique « 🧪 Avant-premières » du panel (#131).
 * Mode OFF / privé / pilote / public (garde : « GO » + note), comptes listés (pseudo ou ID → ID stable côté
 * serveur), bacs à sable par compte : consultation, injection de ressources FICTIVES, réinitialisation
 * confirmée (retaper la clé) et journalisée. Utilise api(), adMessage(), admConfirm(), admPrompt(), mbCell().
 */
'use strict';

let _pv = null;
const PV_MODES = { off: '⛔ OFF — personne (routes fermées, 404)', private: '🔒 PRIVÉ — comptes « privés » seulement, bac à sable', pilot: '🧪 PILOTE — privés + pilotes, bac à sable', test: '🧪 TEST GRATUIT — tous les inscrits, bac à sable, aucun effet réel', public: '✅ BÊTA RÉELLE — tous les joueurs (GO du propriétaire)' };
const pvList = v => String(v || '').split(/[,;\s]+/).filter(Boolean);
const pvEl = (tag, attrs = {}, text) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
const pvBytes = n => (n == null ? '?' : n >= 1048576 ? `${(n / 1048576).toFixed(1)} Mo` : n >= 1024 ? `${(n / 1024).toFixed(1)} Ko` : `${n} o`);

function renderPreviewsAdmin(d) {
  _pv = d;
  document.getElementById('pv-disk').textContent = `Base complète : ${pvBytes(d.disk.dbBytes)}. Bornes par compte et fonctionnalité : ${d.limits.maxItems} articles, `
    + `${d.limits.maxEvents} lignes de journal de test (les plus anciennes sont élaguées), état ${pvBytes(d.limits.maxStateBytes)}. Listes : ${d.limits.maxList} comptes au plus.`;
  const host = document.getElementById('pv-features');
  host.textContent = '';
  for (const f of d.features) host.appendChild(_pvCard(f));
  document.getElementById('pv-external').textContent = d.external.length
    ? d.external.map(x => `${x.label} (#${x.ticket}) : mode ${x.mode}${x.pilots.length ? `, pilotes ${x.pilots.join(', ')}` : ''}. ${x.note}`).join(' · ')
    : 'Aucun.';
  const tb = document.getElementById('pv-audit');
  tb.textContent = '';
  if (!d.audit.length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucune action.').colSpan = 6; tb.appendChild(tr); }
  for (const a of d.audit) {
    const tr = document.createElement('tr');
    mbCell(tr, a.createdAt); mbCell(tr, a.feature); mbCell(tr, a.action);
    mbCell(tr, a.userId == null ? '—' : `${a.username} (ID ${a.userId})`);
    mbCell(tr, a.details ? JSON.stringify(a.details) : ''); mbCell(tr, a.actor || '');
    tb.appendChild(tr);
  }
}

function _pvCard(f) {
  const s = f.settings;
  const card = pvEl('div', { class: 'overview-card', 'data-feature': f.key });
  card.appendChild(pvEl('h3', { class: 'overview-card-title' }, `${f.label} — clé « ${f.key} » (#${f.ticket})`));
  card.appendChild(pvEl('p', { class: 'muted', style: 'font-size:0.8rem' }, f.description));
  card.appendChild(pvEl('p', { class: 'contest-banner' }, `${PV_MODES[s.mode] || s.mode}. Privés : ${s.privateAccounts.map(a => `${a.username} (ID ${a.id})`).join(', ') || 'aucun'}. `
    + `Pilotes : ${s.pilotAccounts.map(a => `${a.username} (ID ${a.id})`).join(', ') || 'aucun'}.${s.updatedAt ? ` Modifié ${s.updatedAt} par ${s.updatedBy || '?'}${s.note ? ` — « ${s.note} »` : ''}.` : ''}`));
  const row = pvEl('div', { class: 'form-row', style: 'display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end' });
  const sel = pvEl('select', { 'data-f': 'mode' });
  for (const m of _pv.modes) { const o = pvEl('option', { value: m }, PV_MODES[m] || m); if (m === s.mode) o.selected = true; if (m === 'test' && !f.testReady && s.mode !== 'test') { o.disabled = true; o.textContent = '🧪 TEST GRATUIT — indisponible : isolation à livrer'; } sel.appendChild(o); }
  const lab = (t, input) => { const l = pvEl('label', {}, t); l.appendChild(document.createElement('br')); l.appendChild(input); return l; };
  const priv = pvEl('input', { type: 'text', 'data-f': 'private', style: 'min-width:12em', autocomplete: 'off', placeholder: 'lody' }); priv.value = s.privateAccounts.map(a => a.username).join(', ');
  const pil = pvEl('input', { type: 'text', 'data-f': 'pilots', style: 'min-width:12em', autocomplete: 'off' }); pil.value = s.pilotAccounts.map(a => a.username).join(', ');
  const note = pvEl('input', { type: 'text', 'data-f': 'note', maxlength: '300', style: 'min-width:14em', autocomplete: 'off' });
  const apply = pvEl('button', { class: 'btn btn-primary', type: 'button' }, 'Appliquer');
  apply.addEventListener('click', () => _pvApply(f, { mode: sel.value, privateAccounts: pvList(priv.value), pilotAccounts: pvList(pil.value), note: note.value.trim() }));
  row.append(lab('Mode', sel), lab('Comptes privés (pseudo ou ID)', priv), lab('Comptes pilotes', pil), lab('Note (décision)', note), apply);
  card.appendChild(row);

  // Bacs à sable
  card.appendChild(pvEl('h4', { style: 'margin:12px 0 4px' }, `Bacs à sable — ${f.totals.items} article(s), ${f.totals.units} unité(s), ${f.totals.events} ligne(s) de journal, ≈ ${pvBytes(f.totals.approxBytes)}`
    + (f.sandboxOpen ? '' : ' · FERMÉS (ni privé, ni pilote, ni test) : injection impossible')
    + (f.sandboxesHidden ? ` · ${f.sandboxesHidden} autre(s) compte(s) non affiché(s)` : '')));
  const wrap = pvEl('div', { style: 'overflow-x:auto' });
  const table = pvEl('table');
  const thr = pvEl('tr');
  for (const h of ['Compte', 'Accès', 'Stock de test', 'Journal', 'Actions']) thr.appendChild(pvEl('th', {}, h));
  table.appendChild(pvEl('thead')).appendChild(thr);
  const tb = pvEl('tbody');
  const rows = [...f.sandboxes];
  if (!rows.some(x => x.userId === 0)) rows.push({ userId: 0, username: '(partagé)', listed: true, items: 0, units: 0, events: 0, stock: [] });
  for (const sb of rows) {
    const tr = document.createElement('tr');
    mbCell(tr, sb.userId === 0 ? '(état partagé, ID 0)' : `${sb.username} (ID ${sb.userId})`);
    mbCell(tr, sb.userId === 0 ? '—' : sb.listed ? 'oui' : 'non (pas d\'accès dans ce mode)');
    mbCell(tr, sb.stock.length ? sb.stock.map(x => `${x.icon || ''}${x.item} ×${x.qty}`).join(', ') : '—');
    mbCell(tr, `${sb.events}`);
    const td = mbCell(tr, '');
    const view = pvEl('button', { class: 'btn btn-sm', type: 'button' }, 'Détail');
    view.addEventListener('click', () => _pvDetail(f, sb.userId));
    const add = pvEl('button', { class: 'btn btn-sm', type: 'button' }, '+ Injecter');
    add.disabled = !f.sandboxOpen || (!sb.listed && sb.userId !== 0);
    add.addEventListener('click', () => _pvInject(f, sb));
    const reset = pvEl('button', { class: 'btn btn-sm btn-danger', type: 'button' }, 'Réinitialiser');
    reset.disabled = !(sb.items || sb.events || sb.states || sb.extra);
    reset.addEventListener('click', () => _pvReset(f, sb));
    td.append(view, ' ', add, ' ', reset);
    tb.appendChild(tr);
  }
  table.appendChild(tb); wrap.appendChild(table); card.appendChild(wrap);
  card.appendChild(pvEl('pre', { class: 'muted', 'data-f': 'detail', style: 'font-size:0.75rem;white-space:pre-wrap;max-height:22em;overflow:auto', hidden: '' }));
  return card;
}

async function previewsAdminLoad() {
  const r = await api('GET', '/api/admin/previews');
  if (r.ok) renderPreviewsAdmin(r.data); else adMessage('pv-msg', r.data.error || 'Erreur lors du chargement.', false);
}

async function _pvApply(f, body) {
  const cur = f.settings.mode;
  if (body.mode === 'public' && cur !== 'public') {
    const go = await admPrompt({ title: `Ouvrir « ${f.label} » à TOUS les joueurs ?`, ok: 'Ouvrir', label: 'Tape GO pour confirmer', placeholder: 'GO',
      text: 'Seulement après le GO écrit du propriétaire. Le bac à sable n\'est plus utilisé : la fonctionnalité agit sur les vraies parties.',
      impact: ['Visible par tous les comptes inscrits.', 'Repasser en privé ou OFF la masque de nouveau tout de suite.'] });
    if (go == null) return;
    body.go = go.trim();
  } else if (body.mode !== cur && !await admConfirm({ title: `Passer « ${f.label} » en ${body.mode} ?`, ok: 'Appliquer',
    text: PV_MODES[body.mode] || body.mode, impact: ['Aucune donnée réelle ni de test n\'est effacée par un changement de mode.'] })) return;
  const { ok, data } = await api('PUT', `/api/admin/previews/${encodeURIComponent(f.key)}`, body);
  if (ok) renderPreviewsAdmin(data);
  adMessage('pv-msg', ok ? 'Réglages enregistrés.' : (data.error || 'Erreur.'), ok);
}

async function _pvDetail(f, userId) {
  const r = await api('GET', `/api/admin/previews/${encodeURIComponent(f.key)}/sandbox/${userId}`);
  const pre = document.querySelector(`[data-feature="${f.key}"] [data-f="detail"]`);
  if (!pre) return;
  pre.hidden = false;
  pre.textContent = r.ok ? JSON.stringify(r.data, null, 2) : (r.data.error || 'Erreur.');
}

async function _pvInject(f, sb) {
  const item = await admPrompt({ title: `Injecter des ressources FICTIVES — ${sb.username}`, ok: 'Suivant', label: f.items === 'block' ? 'Identifiant du bloc (ex. granite, minerai_fer, minerai_or)' : 'Article',
    text: 'Uniquement dans le bac à sable de test : la vraie sauvegarde, le classement et la monnaie ne changent pas.' });
  if (item == null || !item.trim()) return;
  const qty = await admPrompt({ title: `Quantité de « ${item.trim()} »`, ok: 'Injecter', label: 'Entier (négatif pour retirer)', type: 'number', value: '10' });
  if (qty == null) return;
  const { ok, data } = await api('POST', `/api/admin/previews/${encodeURIComponent(f.key)}/sandbox/${sb.userId}/inject`, { item: item.trim(), qty: Number(qty), note: 'injection admin' });
  adMessage('pv-msg', ok ? `Stock de test : ${item.trim()} = ${data.qty}.` : (data.error || 'Erreur.'), ok);
  if (ok) previewsAdminLoad();
}

async function _pvReset(f, sb) {
  const typed = await admPrompt({ title: `Réinitialiser le bac à sable de ${sb.username} ?`, ok: 'Réinitialiser', label: `Retape la clé « ${f.key} »`, placeholder: f.key,
    text: `Efface seulement les données de TEST de « ${f.label} » pour ce compte (${sb.items} article(s), ${sb.events} ligne(s)).`,
    impact: ['Vraie sauvegarde, classement, monnaie, autres comptes : intacts.', 'Action journalisée (compteurs d\'avant conservés).'] });
  if (typed == null) return;
  const { ok, data } = await api('POST', `/api/admin/previews/${encodeURIComponent(f.key)}/sandbox/${sb.userId}/reset`, { confirm: typed.trim() });
  adMessage('pv-msg', ok ? `Bac à sable réinitialisé (${data.deleted} ligne(s)).` : (data.error || 'Erreur.'), ok);
  if (ok) previewsAdminLoad();
}
