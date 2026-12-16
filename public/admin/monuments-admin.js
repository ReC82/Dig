/**
 * monuments-admin.js — Rubrique « 🎅 Monuments » du panel (#132).
 * Ajouter / modifier / archiver / supprimer (sans don réel) un monument : noms et textes FR/EN/NL/ES, recette en
 * matériaux du catalogue, dates, état, visibilité (public = « GO »), récompense AFFICHÉE (aucun bonus de jeu).
 * Image IA low poly statique : une à la fois, refusée tant qu'aucun plafond de dépense n'est actif, puis validée
 * à la main. Progression de TEST (bac à sable) et RÉELLE affichées séparément. Utilise api(), adMessage(),
 * admConfirm(), admPrompt(), mbCell().
 */
'use strict';

let _mon = null, _monPoll = null, _monEdit = null;
const MON_LANGS = ['fr', 'en', 'nl', 'es'];
const MON_STATUS = { draft: '📝 Brouillon (invisible)', active: '✅ Actif', archived: '📦 Archivé (galerie / historique seulement)' };
const MON_VIS = { preview: '🧪 Avant-première (comptes listés seulement)', public: '🌍 Public (tous, si la fonctionnalité est publique)' };
const MON_PHASE = { open: 'en construction', upcoming: 'à venir', ended: 'fini (incomplet)', completed: 'achevé' };
const monEl = (tag, attrs = {}, text) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };

async function monumentsAdminLoad() {
  const r = await api('GET', '/api/admin/monuments');
  if (!r.ok) { adMessage('mon-msg', r.data.error || 'Erreur de chargement.', false); return; }
  renderMonumentsAdmin(r.data);
}

function renderMonumentsAdmin(d) {
  _mon = d;
  const ai = d.ai || {};
  const tm = d.telemetry || { inventory: {}, monuments: {} };
  const ti = tm.inventory, tmo = tm.monuments;
  document.getElementById('mon-status').textContent = `Drapeaux (rubrique 🧪 Avant-premières) : inventaire ${String(d.feature.inventory).toUpperCase()}, `
    + `monuments ${String(d.feature.monuments).toUpperCase()} (dons réels seulement si les deux sont PUBLIC). `
    + `Inventaire réel : ${d.realInventory.units} matériau(x) chez ${d.realInventory.players} joueur(s). `
    + `Images IA : ${ai.configured === false ? `non configurées (${ai.reason || '?'})` : ai.capEnabled ? `plafond ACTIF ${ai.capUsd} USD, ${ai.spentUsd ?? '?'} USD déjà dépensés` : 'AUCUN plafond actif → génération refusée (⚙ Config → Budget IA)'}.`;
  const tel = document.getElementById('mon-telemetry');
  if (tel) {
    const per = (tmo.byMonument || []).map(x => { const m = d.monuments.find(y => y.id === x.monumentId); return `${m ? m.names.fr : `#${x.monumentId}`} : ${x.players} joueur(s), ${x.gifts} don(s), ${x.units} u.`; });
    tel.textContent = `📊 Participation (réel uniquement) — collecteurs : ${ti.collectors ?? 0} · avec stock : ${ti.holders ?? 0} (${ti.unitsHeld ?? 0} u.) · `
      + `collecte 24 h : ${ti.mined24h?.players ?? 0} joueur(s) / ${ti.mined24h?.units ?? 0} u. · 7 j : ${ti.mined7d?.players ?? 0} / ${ti.mined7d?.units ?? 0} u. — `
      + `donateurs : ${tmo.contributors ?? 0} (${tmo.participationPct ?? 0} % des collecteurs), ${tmo.gifts ?? 0} don(s), ${tmo.units ?? 0} u. · `
      + `24 h : ${tmo.last24h?.players ?? 0} / ${tmo.last24h?.units ?? 0} u. · 7 j : ${tmo.last7d?.players ?? 0} / ${tmo.last7d?.units ?? 0} u.`
      + (per.length ? ` — ${per.join(' · ')}` : '');
  }
  const done = d.completions || [];
  if (tel) {
    tel.textContent += done.length
      ? ` — 🏁 Achevés (contributeurs figés pour une attribution future) : ${done.map(x => { const m = d.monuments.find(y => y.id === x.monumentId); return `${m ? m.names.fr : `#${x.monumentId}`} le ${x.completedAt} UTC, ${x.contributors.length} contributeur(s) [${x.contributors.slice(0, 5).map(c => `${c.rank}. ${c.username} ${c.units} u. (${c.share} %)`).join(', ')}${x.contributors.length > 5 ? ', …' : ''}]`; }).join(' · ')}`
      : ' — 🏁 Aucun monument achevé (la liste des contributeurs est figée à l\'achèvement).';
  }
  document.getElementById('mon-materials').textContent = d.materials.map(m => `${m.icon || ''} ${m.id} (${m.category}, ≥ ${m.minDepth} m)`).join(' · ');
  const host = document.getElementById('mon-list');
  host.textContent = '';
  if (_monEdit !== 'new') document.getElementById('mon-new').textContent = '';
  if (!d.monuments.length) host.appendChild(monEl('p', { class: 'muted' }, 'Aucun monument.'));
  for (const m of d.monuments) host.appendChild(_monCard(m));
  const tb = document.getElementById('mon-audit');
  tb.textContent = '';
  for (const a of d.audit) {
    const tr = document.createElement('tr');
    mbCell(tr, a.createdAt); mbCell(tr, a.monumentId ?? '—'); mbCell(tr, a.action); mbCell(tr, a.details ? JSON.stringify(a.details).slice(0, 400) : ''); mbCell(tr, a.actor || '');
    tb.appendChild(tr);
  }
  clearTimeout(_monPoll);
  if (d.monuments.some(m => m.imageState?.status === 'pending')) _monPoll = setTimeout(monumentsAdminLoad, 3000);
}

function _monProgress(s) {
  return `${s.progress.done}/${s.progress.need} (${s.progress.percent} %) · ${MON_PHASE[s.phase] || s.phase} · ${s.contributorCount} contributeur(s)`
    + (s.contributors.length ? ` — ${s.contributors.slice(0, 5).map(c => `${c.rank}. ${c.username} ${c.units}`).join(', ')}` : '');
}

function _monCard(m) {
  const card = monEl('div', { class: 'overview-card', 'data-monument': String(m.id) });
  const head = monEl('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' });
  if (m.image) head.appendChild(monEl('img', { src: m.image, alt: '', width: '64', height: '64', style: 'object-fit:contain' }));
  else head.appendChild(monEl('span', { style: 'font-size:2rem' }, m.icon || '🎅'));
  head.appendChild(monEl('h3', { class: 'overview-card-title', style: 'margin:0' }, `${m.names.fr || m.slug} — « ${m.slug} » (ID ${m.id})`));
  card.appendChild(head);
  card.appendChild(monEl('p', { class: 'contest-banner' }, `${MON_STATUS[m.status] || m.status} · ${MON_VIS[m.visibility] || m.visibility} · du ${m.startsAt} au ${m.endsAt} (UTC)`
    + `${m.eventKey ? ` · événement ${m.eventKey}` : ''}`));
  card.appendChild(monEl('p', { style: 'font-size:0.85rem;margin:4px 0' }, `Recette : ${m.recipe.map(x => `${x.qty} ${x.item}`).join(' + ')}`));
  card.appendChild(monEl('p', { class: 'muted', style: 'font-size:0.8rem;margin:2px 0' }, `TEST (bac à sable) : ${_monProgress(m.scopes.sandbox)}`));
  card.appendChild(monEl('p', { class: 'muted', style: 'font-size:0.8rem;margin:2px 0' }, `RÉEL : ${_monProgress(m.scopes.real)}`));
  if (m.rewardNote?.fr) card.appendChild(monEl('p', { class: 'muted', style: 'font-size:0.8rem;margin:2px 0' }, `Récompense affichée : ${m.rewardNote.fr}`));
  const st = m.imageState;
  const imgLine = monEl('p', { style: 'font-size:0.8rem;margin:4px 0' },
    st?.status === 'pending' ? `🎨 Génération en cours depuis ${st.at}…` : st?.status === 'error' ? `🎨 Échec : ${st.error}` : st?.status === 'ok' ? `🎨 Image générée ${st.at}${st.costUsd != null ? ` (${st.costUsd} USD)` : ''}` : '🎨 Aucune image IA demandée.');
  card.appendChild(imgLine);
  if (m.imageCandidate) {
    const c = monEl('div', { style: 'display:flex;gap:8px;align-items:center' });
    c.appendChild(monEl('img', { src: m.imageCandidate, alt: 'candidate', width: '96', height: '96', style: 'object-fit:contain;border:1px dashed #22d3ee;border-radius:8px' }));
    const v = monEl('button', { class: 'btn btn-sm btn-primary', type: 'button' }, '✓ Valider cette image');
    v.addEventListener('click', () => _monImageAction(m, 'validate'));
    const x = monEl('button', { class: 'btn btn-sm', type: 'button' }, '✕ Rejeter');
    x.addEventListener('click', () => _monImageAction(m, 'discard'));
    c.append(v, x);
    card.appendChild(c);
  }
  const row = monEl('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-top:6px' });
  const edit = monEl('button', { class: 'btn btn-sm', type: 'button' }, '✎ Modifier');
  edit.addEventListener('click', () => _monForm(m));
  const gen = monEl('button', { class: 'btn btn-sm', type: 'button' }, '🎨 Générer UNE image IA');
  gen.disabled = st?.status === 'pending' || !(_mon.ai?.capEnabled);
  gen.title = _mon.ai?.capEnabled ? 'Une image low poly statique, avec la référence de style ; coût journalisé.' : 'Active d\'abord un plafond de dépense (⚙ Config → Budget IA).';
  gen.addEventListener('click', () => _monGenerate(m));
  row.append(edit, gen);
  if (m.image) { const rm = monEl('button', { class: 'btn btn-sm', type: 'button' }, 'Retirer l\'image'); rm.addEventListener('click', () => _monImageAction(m, 'remove')); row.appendChild(rm); }
  const del = monEl('button', { class: 'btn btn-sm btn-danger', type: 'button' }, 'Supprimer');
  del.disabled = m.realContributions > 0;
  del.title = m.realContributions > 0 ? 'Des joueurs ont donné : archive-le plutôt.' : 'Possible tant qu\'aucun joueur réel n\'a donné.';
  del.addEventListener('click', () => _monDelete(m));
  row.appendChild(del);
  card.appendChild(row);
  if (_monEdit === m.id) card.appendChild(_monFormEl(m));
  return card;
}

function _monForm(m) { _monEdit = m ? m.id : 'new'; renderMonumentsAdmin(_mon); const f = document.querySelector('[data-mon-form]'); if (f) f.scrollIntoView({ block: 'center' }); }

function _monFormEl(m) {
  const f = monEl('div', { 'data-mon-form': '1', style: 'border-top:1px solid var(--border);margin-top:8px;padding-top:8px;display:grid;gap:6px' });
  const field = (label, input) => { const l = monEl('label', { style: 'font-size:0.8rem' }, label); l.appendChild(document.createElement('br')); l.appendChild(input); f.appendChild(l); return input; };
  const inp = (key, value, attrs = {}) => { const i = monEl('input', { type: 'text', 'data-k': key, autocomplete: 'off', style: 'width:100%', ...attrs }); i.value = value ?? ''; return i; };
  const slug = field('Identifiant (a-z, 0-9, tiret ; non modifiable ensuite)', inp('slug', m?.slug, m ? { disabled: '' } : { placeholder: 'noel-2027-sapin' }));
  for (const l of MON_LANGS) field(`Nom ${l.toUpperCase()}${l === 'fr' ? ' (obligatoire)' : ''}`, inp(`name_${l}`, m?.names?.[l], { maxlength: '60' }));
  for (const l of MON_LANGS) field(`Description ${l.toUpperCase()}`, inp(`desc_${l}`, m?.descriptions?.[l], { maxlength: '280' }));
  for (const l of MON_LANGS) field(`Récompense affichée ${l.toUpperCase()} (aucun bonus de jeu)`, inp(`rew_${l}`, m?.rewardNote?.[l], { maxlength: '200' }));
  const recipe = monEl('textarea', { 'data-k': 'recipe', rows: '4', style: 'width:100%' });
  recipe.value = (m?.recipe ?? []).map(x => `${x.item} ${x.qty}`).join('\n');
  field('Recette : une ligne « identifiant quantité » (ex. pierre 140)', recipe);
  const starts = field('Début (UTC ISO, ex. 2026-12-01T00:00:00Z)', inp('startsAt', m?.startsAt));
  const ends = field('Fin (UTC ISO ; 2026-12-31T23:00:00Z = 1er janvier 00:00 Bruxelles)', inp('endsAt', m?.endsAt));
  const status = monEl('select', { 'data-k': 'status' });
  for (const [k, v] of Object.entries(MON_STATUS)) { const o = monEl('option', { value: k }, v); if ((m?.status ?? 'draft') === k) o.selected = true; status.appendChild(o); }
  field('État', status);
  const vis = monEl('select', { 'data-k': 'visibility' });
  for (const [k, v] of Object.entries(MON_VIS)) { const o = monEl('option', { value: k }, v); if ((m?.visibility ?? 'preview') === k) o.selected = true; vis.appendChild(o); }
  field('Visibilité', vis);
  const icon = field('Pictogramme (si pas d\'image)', inp('icon', m?.icon ?? '🎅', { maxlength: '8' }));
  const order = field('Ordre', inp('sortOrder', String(m?.sortOrder ?? 0), { type: 'number' }));
  const ev = field('Événement (clé libre, ex. noel-2026)', inp('eventKey', m?.eventKey ?? ''));
  const row = monEl('div', { style: 'display:flex;gap:6px' });
  const save = monEl('button', { class: 'btn btn-primary', type: 'button' }, m ? 'Enregistrer' : 'Ajouter');
  const cancel = monEl('button', { class: 'btn', type: 'button' }, 'Annuler');
  cancel.addEventListener('click', () => { _monEdit = null; renderMonumentsAdmin(_mon); });
  save.addEventListener('click', async () => {
    const texts = p => Object.fromEntries(MON_LANGS.map(l => [l, f.querySelector(`[data-k="${p}_${l}"]`).value.trim()]));
    const body = {
      names: texts('name'), descriptions: texts('desc'), rewardNote: texts('rew'),
      recipe: recipe.value.split('\n').map(s => s.trim()).filter(Boolean).map(s => { const [item, qty] = s.split(/[\s:=×x]+/); return { item, qty: Number(qty) }; }),
      startsAt: starts.value.trim(), endsAt: ends.value.trim(), status: status.value, visibility: vis.value, icon: icon.value.trim(),
      sortOrder: Number(order.value) || 0, eventKey: ev.value.trim(),
    };
    if (!m) body.slug = slug.value.trim();
    if (vis.value === 'public' && m?.visibility !== 'public') {
      const go = await admPrompt({ title: 'Rendre ce monument public ?', ok: 'Valider', label: 'Tape GO (décision écrite du propriétaire)', placeholder: 'GO',
        text: 'Visible par tous les joueurs dès que la fonctionnalité « inventaire et monuments » est elle-même publique.' });
      if (go == null) return;
      body.go = go.trim();
    }
    const r = m ? await api('PUT', `/api/admin/monuments/${m.id}`, body) : await api('POST', '/api/admin/monuments', body);
    adMessage('mon-msg', r.ok ? (m ? 'Monument enregistré.' : 'Monument ajouté.') : (r.data.error || 'Erreur.'), r.ok);
    if (r.ok) { _monEdit = null; renderMonumentsAdmin(r.data); }
  });
  row.append(save, cancel);
  f.appendChild(row);
  return f;
}

async function _monGenerate(m) {
  if (!await admConfirm({ title: `Générer UNE image IA pour « ${m.names.fr || m.slug} » ?`, ok: 'Générer',
    text: 'Statue low poly statique, référence de style jointe. Appel payant unique, coût journalisé et compté dans le plafond.',
    impact: ['L\'image arrive comme CANDIDATE : rien ne change dans le jeu avant « ✓ Valider ».', 'Une seule génération à la fois.'] })) return;
  const r = await api('POST', `/api/admin/monuments/${m.id}/image`, {});
  adMessage('mon-msg', r.ok ? 'Génération lancée : la fiche se met à jour toute seule.' : (r.data.error || 'Erreur.'), r.ok);
  if (r.ok) renderMonumentsAdmin(r.data);
}

async function _monImageAction(m, action) {
  const r = await api('POST', `/api/admin/monuments/${m.id}/image/${action}`, {});
  adMessage('mon-msg', r.ok ? 'Image mise à jour.' : (r.data.error || 'Erreur.'), r.ok);
  if (r.ok) renderMonumentsAdmin(r.data);
}

async function _monDelete(m) {
  if (!await admConfirm({ title: `Supprimer « ${m.names.fr || m.slug} » ?`, ok: 'Supprimer', danger: true,
    text: 'Possible seulement sans don réel. Les dons de TEST de ce monument sont effacés avec lui.', impact: ['Action journalisée.'] })) return;
  const r = await api('DELETE', `/api/admin/monuments/${m.id}`);
  adMessage('mon-msg', r.ok ? 'Monument supprimé.' : (r.data.error || 'Erreur.'), r.ok);
  if (r.ok) renderMonumentsAdmin(r.data);
}

function monumentsAdminAdd() {
  _monEdit = 'new';
  const host = document.getElementById('mon-new');
  host.textContent = '';
  host.appendChild(_monFormEl(null));
  host.querySelector('[data-k="slug"]').focus();
}
document.getElementById('mon-add')?.addEventListener('click', monumentsAdminAdd);
