/**
 * souvenir-trades-admin.js — Carte « 🔄 Échanges de souvenirs entre joueurs » de la rubrique ✨ Micro-bonus (#93, GO du
 * propriétaire du 17/12/2026). État (public / avant-première / arrêt d'urgence), conditions anti-abus (durcir : direct ;
 * assouplir : confirmation), audit des derniers échanges avec retour arrière d'un échange conclu, journal des exemplaires.
 * Utilise api(), adMessage(), admConfirm(), admAsk(), admPrompt(), mbCell() (admin.js).
 */
'use strict';

let _svt = null;
const SVT_STATUS = { pending: '⏳ en attente', completed: '✅ conclu', declined: '❌ refusé', cancelled: '↩️ annulé', expired: '⌛ expiré',
  countered: '🔁 contre-proposé', failed: '⚠️ échoué (rien transféré)', rolled_back: '↩️ annulé par l\'admin' };
const svtDate = v => (v ? new Date(v).toLocaleString('fr-BE', { timeZone: 'Europe/Brussels' }) : '—');
const svtCounts = o => Object.entries(o || {}).map(([k, n]) => `${SVT_STATUS[k] || k} ${n}`).join(', ') || 'aucun';

async function souvenirTradesAdminLoad() {
  if (!document.getElementById('st-card')) return;
  const r = await api('GET', '/api/admin/souvenirs/trades?limit=60');
  if (!r.ok) { adMessage('st-msg', r.data?.error || 'Erreur de chargement.', false); return; }
  renderSouvenirTradesAdmin(r.data);
}

function renderSouvenirTradesAdmin(d) {
  _svt = d;
  const s = d.settings;
  const pv = d.preview || { mode: 'off', privateNames: [], pilotNames: [] };
  const who = [...(pv.privateNames || []), ...(pv.mode === 'pilot' ? pv.pilotNames || [] : [])];
  const state = s.trades_stop === 1 ? '⛔ ARRÊT D\'URGENCE — aucun échange possible (public ni avant-première).'
    : s.trades_enabled === 1 ? '✅ OUVERTS À TOUS les joueurs inscrits qui remplissent les conditions.'
      : pv.mode !== 'off' ? `🧪 RECETTE PRIVÉE (avant-première « ${pv.mode} ») : échanges RÉELS entre ${who.length ? who.join(', ') : 'aucun compte'} seulement. Fermés au public.`
        : '🔒 FERMÉS — ni public, ni avant-première.';
  document.getElementById('st-status').textContent = state;
  const stop = document.getElementById('btn-st-stop');
  stop.textContent = s.trades_stop === 1 ? '▶️ Reprendre les échanges' : '⛔ Arrêt d\'urgence des échanges';
  stop.className = s.trades_stop === 1 ? 'btn btn-primary' : 'btn btn-danger';
  const pub = document.getElementById('btn-st-public');
  pub.textContent = s.trades_enabled === 1 ? '🔒 Fermer les échanges au public' : '🌍 Ouvrir les échanges à tous (GO)';
  document.getElementById('st-days').value = String(s.trade_min_account_days);
  document.getElementById('st-blocks').value = String(s.trade_min_blocks);
  document.getElementById('st-daily').value = String(s.trade_daily_max);
  document.getElementById('st-pending').value = String(s.trade_max_pending);
  document.getElementById('st-ttl').value = String(s.trade_ttl_hours);
  document.getElementById('st-rules').textContent = 'Règles (serveur) : 1 double contre 1 double d\'un AUTRE souvenir d\'événement mensuel public (archives comprises) ; jamais le dernier exemplaire ; '
    + 'jamais de pièces, matériaux, pioche, trophée, objet de la semaine ni marché (#124). Proposition = double réservé ; refus, annulation, expiration, fermeture ou arrêt = double libéré. '
    + 'Acceptation atomique revérifiée (propriété, réservation, version, conditions, plafond 24 h) ; double clic, rejeu et deux onglets ne transfèrent rien deux fois. '
    + 'Bonus des souvenirs : un par TYPE possédé (un double ne double rien ; un type reçu nouveau apporte son bonus). Les chances et le plafond des doubles ne changent pas.';
  document.getElementById('st-counts').textContent = `Comptes remplissant les conditions : ${d.eligibleAccounts ?? '?'} / ${d.accounts} · joueurs avec au moins un double : ${d.holders}`
    + ` · 24 h : ${svtCounts(d.counts.last24h)} · 7 j : ${svtCounts(d.counts.last7d)} · total : ${svtCounts(d.counts.total)}.`;
  const tb = document.getElementById('st-trades');
  tb.textContent = '';
  if (!d.trades.length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucun échange pour l\'instant.').colSpan = 9; tb.appendChild(tr); }
  for (const t of d.trades) {
    const tr = document.createElement('tr');
    mbCell(tr, String(t.id)); mbCell(tr, SVT_STATUS[t.status] || t.status); mbCell(tr, `${t.from} (#${t.fromId})`); mbCell(tr, t.toId ? `${t.to} (#${t.toId})` : (t.public ? "🌍 offre publique" : "—"));
    mbCell(tr, `${t.offerName} — ${t.offer}`); mbCell(tr, `${t.wantName} — ${t.want}`); mbCell(tr, svtDate(t.createdAt)); mbCell(tr, svtDate(t.updatedAt));
    const td = mbCell(tr, '');
    if (t.status === 'completed') {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn-outline btn-sm'; b.textContent = '↩️ Retour arrière';
      b.addEventListener('click', () => svtRollback(t));
      td.appendChild(b);
    }
    tb.appendChild(tr);
  }
  const lg = document.getElementById('st-log');
  lg.textContent = '';
  for (const l of d.log) {
    const tr = document.createElement('tr');
    mbCell(tr, l.at); mbCell(tr, String(l.copy_id ?? '')); mbCell(tr, l.action); mbCell(tr, l.from_user == null ? '' : `#${l.from_user}`);
    mbCell(tr, l.to_user == null ? '' : `#${l.to_user}`); mbCell(tr, l.trade_id == null ? '' : `#${l.trade_id}`);
    lg.appendChild(tr);
  }
}

async function svtPut(body, okText) {
  const { ok, data } = await api('PUT', '/api/admin/souvenirs/settings', body);
  adMessage('st-msg', ok ? okText : (data.error || 'Erreur.'), ok);
  if (ok) souvenirTradesAdminLoad();
  return ok;
}

async function svtRollback(t) {
  const reason = await admPrompt({ title: `Annuler l'échange #${t.id} ?`, ok: 'Annuler l\'échange', label: 'Raison (journalisée)', placeholder: 'ex. abus constaté',
    text: `${t.from} récupère « ${t.offerName} », ${t.to} récupère « ${t.wantName} ». Refusé si l'un des exemplaires a déjà été redonné ou réservé : rien ne change alors.`,
    impact: ['Les deux joueurs sont prévenus par une notification.'] });
  if (reason == null) return;
  const { ok, data } = await api('POST', `/api/admin/souvenirs/trades/${t.id}/rollback`, { reason: reason.trim() });
  adMessage('st-msg', ok ? `Échange #${t.id} annulé : chaque souvenir est revenu à son propriétaire précédent.` : (data.error || 'Erreur.'), ok);
  if (ok) souvenirTradesAdminLoad();
}

document.getElementById('btn-st-stop')?.addEventListener('click', async () => {
  if (!_svt) return;
  if (_svt.settings.trades_stop === 1) {
    if (!await admAsk('Reprendre les échanges ?\nLes échanges redeviennent possibles selon le mode (public ou avant-première).')) return;
    svtPut({ settings: { trades_stop: 0 }, confirm: true }, 'Échanges repris.');
  } else {
    if (!await admConfirm({ title: 'Arrêt d\'urgence des échanges ?', ok: 'Arrêter', danger: true,
      text: 'Plus aucun échange (public et avant-première). Les propositions en attente sont fermées et leurs doubles libérés. Aucun souvenir n\'est supprimé.' })) return;
    svtPut({ settings: { trades_stop: 1 } }, 'Échanges ARRÊTÉS (arrêt d\'urgence).');
  }
});

document.getElementById('btn-st-public')?.addEventListener('click', async () => {
  if (!_svt) return;
  if (_svt.settings.trades_enabled === 1) {
    if (!await admConfirm({ title: 'Fermer les échanges au public ?', ok: 'Fermer', danger: true,
      text: 'Les propositions en attente sont fermées et leurs doubles libérés. Les comptes de l\'avant-première gardent leur accès.' })) return;
    svtPut({ settings: { trades_enabled: 0 } }, 'Échanges fermés au public.');
    return;
  }
  const go = await admPrompt({ title: 'Ouvrir les échanges à TOUS les joueurs ?', ok: 'Ouvrir', label: 'Tape GO pour confirmer', placeholder: 'GO',
    text: 'À faire seulement après la recette privée à deux comptes et le GO écrit du propriétaire (#93). Tout joueur inscrit remplissant les conditions verra l\'onglet 🔄 Échanges.',
    impact: ['Échanges réels de doubles entre joueurs.', 'Arrêt d\'urgence disponible à tout moment.'] });
  if (go == null) return;
  svtPut({ settings: { trades_enabled: 1 }, confirm: true, go: go.trim() }, 'Échanges OUVERTS à tous.');
});

document.getElementById('btn-st-save')?.addEventListener('click', async () => {
  if (!_svt) return;
  const s = _svt.settings;
  const next = {
    trade_min_account_days: Number(document.getElementById('st-days').value),
    trade_min_blocks: Number(document.getElementById('st-blocks').value),
    trade_daily_max: Number(document.getElementById('st-daily').value),
    trade_max_pending: Number(document.getElementById('st-pending').value),
    trade_ttl_hours: Number(document.getElementById('st-ttl').value),
  };
  const changed = Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== s[k]));
  if (!Object.keys(changed).length) { adMessage('st-msg', 'Aucun changement.', true); return; }
  const loosen = (changed.trade_min_account_days ?? Infinity) < s.trade_min_account_days || (changed.trade_min_blocks ?? Infinity) < s.trade_min_blocks
    || (changed.trade_daily_max ?? 0) > s.trade_daily_max || (changed.trade_max_pending ?? 0) > s.trade_max_pending || (changed.trade_ttl_hours ?? 0) > s.trade_ttl_hours;
  if (loosen && !await admAsk('Assouplir les conditions anti-abus ?\nDécision du propriétaire : ne pas assouplir sans son accord écrit (#93).')) return;
  svtPut({ settings: changed, confirm: loosen }, 'Conditions enregistrées (journalisées).');
});
