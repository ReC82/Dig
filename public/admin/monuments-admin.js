/**
 * monuments-admin.js — Rubrique « 🎅 Monuments » du panel (#132).
 * Ajouter / modifier / archiver / supprimer (sans don réel) un monument : noms et textes FR/EN/NL/ES, recette en
 * matériaux du catalogue, dates, état, visibilité (public = « GO »), récompense AFFICHÉE (aucun bonus de jeu).
 * Images vues par les joueurs : stades illustrés (#132, 19/12), sinon image unique ou pictogramme. Image IA unique
 * facultative : une par clic et une à la fois, sans plafond obligatoire (#154, 24/12 ; plafond ⚙ Config facultatif), puis
 * validation à la main. Progression de TEST (bac à sable) et RÉELLE affichées séparément. Ajouter / Modifier ouvrent
 * la fiche dédiée #mon-dialog (#162). Utilise api(), adMessage(), admConfirm(), admPrompt(), mbCell(), admDialog*().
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
    + `Images vues en jeu : ${d.monuments.filter(m => (m.stagesResolved || []).some(x => x.url)).length}/${d.monuments.length} monument(s) avec stades illustrés. `
    + `Image IA unique (facultative) : ${ai.configured === false ? `API non configurée (${ai.reason || '?'})` : `possible — une image par clic, une à la fois, coût journalisé${ai.capEnabled ? ` ; plafond facultatif ${ai.capUsd} USD actif (⚙ Config → Budget IA)` : ' ; aucun plafond à saisir (crédits disponibles, #154)'}`}.`;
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
  // Stades illustrés (#132, 19/12) : image affichée aux joueurs selon la progression (décision serveur, 100 % = achevé seulement)
  const stBox = monEl('div', { 'data-mon-stages': String(m.id), style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:flex-end;margin:4px 0' });
  if (!(m.stagesResolved || []).length) stBox.appendChild(monEl('span', { class: 'muted', style: 'font-size:0.8rem' }, '🖼️ Aucun stade illustré : les joueurs voient l\'image unique ou le pictogramme.'));
  for (const s of m.stagesResolved || []) {
    const cur = m.scopes.real.stage?.at === s.at, curT = m.scopes.sandbox.stage?.at === s.at;
    const fig = monEl('figure', { style: `margin:0;text-align:center;font-size:0.72rem;${cur ? 'outline:2px solid #22d3ee;border-radius:6px' : ''}` });
    if (s.url) fig.appendChild(monEl('img', { src: s.url, alt: `${s.at} %`, width: '64', height: '64', loading: 'lazy', style: 'object-fit:cover;border-radius:6px;display:block' }));
    else fig.appendChild(monEl('span', { style: 'display:block;width:64px;height:64px;line-height:64px' }, '⚠️'));
    fig.appendChild(monEl('figcaption', {}, `${s.at} %${cur ? ' · réel' : ''}${curT ? ' · test' : ''}`));
    fig.title = s.url ? s.image : `${s.image} introuvable → repli`;
    stBox.appendChild(fig);
  }
  card.appendChild(stBox);
  const st = m.imageState;
  const imgLine = monEl('p', { style: 'font-size:0.8rem;margin:4px 0' },
    `${(m.stagesResolved || []).some(x => x.url) ? '🖼️ En jeu : stades illustrés' : m.image ? '🖼️ En jeu : image unique' : '🖼️ En jeu : pictogramme'} · `
    + (st?.status === 'pending' ? `🎨 Génération en cours depuis ${st.at}…` : st?.status === 'error' ? `🎨 Échec : ${st.error}` : st?.status === 'ok' ? `🎨 Image IA générée ${st.at}${st.costUsd != null ? ` (${st.costUsd} USD)` : ''}` : '🎨 aucune image IA demandée (facultatif).'));
  card.appendChild(imgLine);
  if (m.imageCandidate) {
    const c = monEl('div', { style: 'display:flex;gap:8px;align-items:center' });
    c.appendChild(monEl('img', { src: m.imageCandidate, alt: 'candidate', width: '96', height: '96', style: 'object-fit:contain;border:1px dashed #22d3ee;border-radius:8px' }));
    const v = monEl('button', { class: 'btn btn-sm btn-primary', type: 'button' }, '✓ Valider cette image');
    v.addEventListener('click', () => _monImageAction(m, 'validate'));
    const x = monEl('button', { class: 'btn btn-sm', type: 'button' }, '✕ Rejeter');
    x.addEventListener('click', () => _monImageAction(m, 'discard'));
    const asStage = monEl('button', { class: 'btn btn-sm', type: 'button' }, '🖼️ Utiliser comme stade…');
    asStage.addEventListener('click', () => _monCandidateAsStage(m));
    c.append(v, x, asStage);
    card.appendChild(c);
  }
  const row = monEl('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin-top:6px' });
  const edit = monEl('button', { class: 'btn btn-sm', type: 'button' }, '✎ Modifier');
  edit.addEventListener('click', e => _monForm(m, e.currentTarget));
  const gen = monEl('button', { class: 'btn btn-sm', type: 'button' }, '🎨 Générer UNE image IA');
  gen.disabled = st?.status === 'pending' || _mon.ai?.configured === false;
  gen.title = _mon.ai?.configured === false ? 'API IA non configurée.' : 'Une image low poly statique, avec la référence de style ; une à la fois, coût et modèle journalisés.';
  gen.addEventListener('click', () => _monGenerate(m));
  row.append(edit, gen);
  if (m.image) { const rm = monEl('button', { class: 'btn btn-sm', type: 'button' }, 'Retirer l\'image'); rm.addEventListener('click', () => _monImageAction(m, 'remove')); row.appendChild(rm); }
  const del = monEl('button', { class: 'btn btn-sm btn-danger', type: 'button' }, 'Supprimer');
  del.disabled = m.realContributions > 0;
  del.title = m.realContributions > 0 ? 'Des joueurs ont donné : archive-le plutôt.' : 'Possible tant qu\'aucun joueur réel n\'a donné.';
  del.addEventListener('click', () => _monDelete(m));
  row.appendChild(del);
  card.appendChild(row);
  return card;
}

/** Ajouter / Modifier : fiche dédiée (#162) — confirmation si on la ferme avec des saisies non enregistrées (#61). */
function _monForm(m, opener) {
  _monEdit = m ? m.id : 'new';
  const body = document.getElementById('mon-dialog-body');
  body.textContent = '';
  body.appendChild(_monFormEl(m));
  document.getElementById('mon-dialog-title').textContent = m ? `✎ Modifier « ${m.names.fr || m.slug} »` : '＋ Ajouter un monument';
  admDialogOpen('mon-dialog', opener, body.querySelector(m ? '[data-k="name_fr"]' : '[data-k="slug"]'));
}
function _monCloseForm(force = false) {
  const dlg = document.getElementById('mon-dialog');
  if (force) { dlg._admTrack?.clean(); dlg.close(); } else dlg._admRequestClose();   // « Continuer à modifier » : fiche gardée
}
document.getElementById('mon-dialog')?.addEventListener('close', () => { _monEdit = null; });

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
  const stages = monEl('textarea', { 'data-k': 'stages', rows: '5', style: 'width:100%;font-family:monospace', placeholder: '0 asset:mon-monument-0\n50 asset:mon-monument-50\n100 asset:mon-monument-100' });
  stages.value = (m?.stages ?? []).map(x => `${x.at} ${x.image}`).join('\n');
  field('Stades illustrés : une ligne « seuil image » (seuil 0–100 ; 100 = affiché seulement une fois achevé). Image : asset:<nom> (illustration livrée) ou sha:<empreinte> (image IA du panel). Vide = aucun stade.', stages);
  const assets = _mon.stageAssets || [];
  const helper = monEl('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:0.78rem' });
  const prefixes = [...new Set(assets.map(a => a.name.replace(/-\d{1,3}$/, '')).filter(n => assets.some(a => a.name === `${n}-0`)))];
  for (const pre of prefixes) {
    const b = monEl('button', { class: 'btn btn-sm', type: 'button' }, `↧ Stades de « ${pre} »`);
    b.title = 'Pré-remplit une ligne par illustration livrée de cette série (0, 25, 50, 75, 100…).';
    b.addEventListener('click', () => {
      stages.value = assets.filter(a => a.name.startsWith(`${pre}-`) && /^\d{1,3}$/.test(a.name.slice(pre.length + 1)))
        .map(a => [Number(a.name.slice(pre.length + 1)), a.name]).filter(([at]) => at <= 100).sort((x, y) => x[0] - y[0])
        .map(([at, n]) => `${at} asset:${n}`).join('\n');
    });
    helper.appendChild(b);
  }
  if (!prefixes.length) helper.appendChild(monEl('span', { class: 'muted' }, 'Aucune série d\'illustrations livrée (public/assets/monuments/v1, outil tools/monuments/).'));
  f.appendChild(helper);
  const row = monEl('div', { style: 'display:flex;gap:6px' });
  const save = monEl('button', { class: 'btn btn-primary', type: 'button' }, m ? 'Enregistrer' : 'Ajouter');
  const cancel = monEl('button', { class: 'btn', type: 'button' }, 'Annuler');
  cancel.addEventListener('click', () => _monCloseForm());
  save.addEventListener('click', async () => {
    const texts = p => Object.fromEntries(MON_LANGS.map(l => [l, f.querySelector(`[data-k="${p}_${l}"]`).value.trim()]));
    const body = {
      names: texts('name'), descriptions: texts('desc'), rewardNote: texts('rew'),
      recipe: recipe.value.split('\n').map(s => s.trim()).filter(Boolean).map(s => { const [item, qty] = s.split(/[\s:=×x]+/); return { item, qty: Number(qty) }; }),
      startsAt: starts.value.trim(), endsAt: ends.value.trim(), status: status.value, visibility: vis.value, icon: icon.value.trim(),
      sortOrder: Number(order.value) || 0, eventKey: ev.value.trim(),
      stages: _monParseStages(stages.value),
    };
    if (!m) body.slug = slug.value.trim();
    if (vis.value === 'public' && m?.visibility !== 'public') {
      const go = await admPrompt({ title: 'Rendre ce monument public ?', ok: 'Valider', label: 'Tape GO (décision écrite du propriétaire)', placeholder: 'GO',
        text: 'Visible par tous les joueurs dès que la fonctionnalité « inventaire et monuments » est elle-même publique.' });
      if (go == null) return;
      body.go = go.trim();
    }
    const r = m ? await api('PUT', `/api/admin/monuments/${m.id}`, body) : await api('POST', '/api/admin/monuments', body);
    adMessage(r.ok ? 'mon-msg' : 'mon-form-msg', r.ok ? (m ? 'Monument enregistré.' : 'Monument ajouté.') : (r.data.error || 'Erreur.'), r.ok);   // refus : affiché dans la fiche
    if (r.ok) { _monCloseForm(true); renderMonumentsAdmin(r.data); }
  });
  row.append(save, cancel);
  f.appendChild(monEl('p', { id: 'mon-form-msg', class: 'hidden' }));
  f.appendChild(row);
  return f;
}

/** « 25 asset:nom » / « 100 sha:0123… » par ligne → [{ at, image }] (validation complète côté serveur). */
function _monParseStages(text) {
  return String(text || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [at, ...rest] = l.split(/\s+/);
    return { at: Number(String(at).replace('%', '')), image: rest.join(' ') };
  });
}

/** L'image IA candidate devient (ou remplace) l'illustration d'un stade ; les autres stades sont conservés. */
async function _monCandidateAsStage(m) {
  const sha = (m.imageCandidate || '').match(/([a-f0-9]{16})\.webp$/)?.[1];
  if (!sha) return;
  const at = await admPrompt({ title: 'Utiliser l\'image candidate comme stade', ok: 'Enregistrer', label: 'Seuil du stade (0–100 %)', placeholder: '50',
    text: 'L\'image remplace celle de ce seuil (ou ajoute le stade). 100 % n\'est montré aux joueurs qu\'une fois le monument achevé.' });
  if (at == null) return;
  const n = Number(String(at).replace('%', '').trim());
  const list = (m.stages || []).filter(x => x.at !== n).concat([{ at: n, image: `sha:${sha}` }]);
  const r = await api('PUT', `/api/admin/monuments/${m.id}`, { stages: list });
  adMessage('mon-msg', r.ok ? `Stade ${n} % enregistré.` : (r.data.error || 'Erreur.'), r.ok);
  if (r.ok) renderMonumentsAdmin(r.data);
}

async function _monGenerate(m) {
  if (!await admConfirm({ title: `Générer UNE image IA pour « ${m.names.fr || m.slug} » ?`, ok: 'Générer',
    text: 'Statue low poly statique, référence de style jointe. Appel payant unique dans les crédits disponibles, coût et modèle journalisés (plafond ⚙ Config appliqué s\'il est activé).',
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

function monumentsAdminAdd(e) { _monForm(null, e?.currentTarget); }
document.getElementById('mon-add')?.addEventListener('click', monumentsAdminAdd);
