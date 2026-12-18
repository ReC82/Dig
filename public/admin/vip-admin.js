/**
 * vip-admin.js — Rubrique « 👑 Pass VIP » du panel (#130).
 * Architecture seulement : aucun paiement, aucun avantage branché. Visibilité par l'avant-première « vip_pass »
 * (🧪 Avant-premières). Attributions manuelles (TEST en privé/pilote ; réelles en public avec GO), révocation,
 * réglages de la récompense VIP du parrainage (OFF ; activation = GO + note + avant-première publique),
 * aperçu rétroactif sans écriture, catalogue d'étude des avantages, journal en ajout seul.
 * Utilise api(), adMessage(), admPrompt(), mbCell() d'admin.js.
 */
'use strict';

let _vip = null;
const VIP_STATUS = { proposed: 'proposé', later: 'plus tard (après #129)', excluded: '⛔ exclu' };
const VIP_PV = { off: '⛔ OFF — personne', private: '🔒 PRIVÉ — droits de TEST', pilot: '🧪 PILOTE — droits de TEST', public: '✅ PUBLIC — droits réels' };

function renderVipAdmin(d) {
  _vip = d;
  const s = d.settings, t = d.totals, rp = d.retro;
  document.getElementById('vip-status').textContent = `Avant-première « ${d.feature} » : ${VIP_PV[d.preview.mode] || d.preview.mode}. `
    + `Paiement : aucun (non branché). Attributions : ${t.grants} (${t.sandbox} de test, ${t.revoked} révoquée(s)), ${t.days} jour(s) au total ; `
    + `VIP actifs maintenant : ${t.activeReal} réel(s), ${t.activeSandbox} de test. Aucun avantage de jeu n'est branché.`;
  document.getElementById('vip-ref-enabled').textContent = s.referralVipEnabled
    ? `✅ Récompense VIP du parrainage ACTIVE depuis ${s.referralSince} (UTC).`
    : '⛔ Récompense VIP du parrainage OFF (défaut). Les fragments du parrainage #99 ne changent pas.'
    + (s.eggChannelEnabled ? ` · ✅ Canal d'œufs VIP ACTIF (${s.eggPerEdition} œuf(s) par joueur et par édition, dans le quota « vip » de l'édition).`
      : ' · ⛔ Canal d\'œufs VIP OFF (défaut, aucune distribution autorisée).');
  for (const [id, v] of [['vip-referrer-days', s.referrerDays], ['vip-referee-days', s.refereeDays], ['vip-max-rewarded', s.maxRewarded],
    ['vip-activation', s.activationBlocks], ['vip-max-banked', s.maxBankedDays], ['vip-max-grant', s.maxGrantDays]]) document.getElementById(id).value = String(v);
  document.getElementById('vip-retro').textContent = `Aperçu rétroactif (aucune écriture) : ${rp.referrals} parrainage(s) existant(s), ${rp.eligible} filleul(s) à ≥ ${rp.threshold} blocs manuels validés, `
    + `${rp.referrers} parrain(s) concerné(s), ${rp.capped} au-delà du plafond ; si appliqué : ${rp.referrerDays} jour(s) aux parrains, ${rp.refereeDays} aux filleuls. `
    + `Décisions déjà prises : ${Object.entries(d.referral).map(([k, n]) => `${k} ${n}`).join(', ') || 'aucune'}.`;
  const bt = document.getElementById('vip-benefits');
  bt.textContent = '';
  for (const b of d.benefits) {
    const tr = document.createElement('tr');
    mbCell(tr, b.key); mbCell(tr, VIP_STATUS[b.status] || b.status); mbCell(tr, b.competitive ? 'oui' : 'non'); mbCell(tr, b.wired ? 'oui' : 'non'); mbCell(tr, b.note);
    bt.appendChild(tr);
  }
  const tb = document.getElementById('vip-grants');
  tb.textContent = '';
  if (!d.recent.length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucune attribution.').colSpan = 6; tb.appendChild(tr); }
  for (const g of d.recent) {
    const tr = document.createElement('tr');
    mbCell(tr, g.grantedAt); mbCell(tr, `${g.username ?? '?'} (ID ${g.userId})`);
    mbCell(tr, `${(d.sources[g.source] || {}).label || g.source}${g.sandbox ? ' · TEST' : ''}`); mbCell(tr, `${g.days} j`);
    mbCell(tr, `${g.note || ''}${g.actor ? ` — ${g.actor}` : ''}`);
    const td = mbCell(tr, g.revokedAt ? `révoquée ${g.revokedAt}` : '');
    if (!g.revokedAt) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-secondary'; b.textContent = 'Révoquer';
      b.addEventListener('click', () => vipRevoke(g.id)); td.appendChild(b);
    }
    tb.appendChild(tr);
  }
  document.getElementById('vip-audit').textContent = d.audit.map(a => `${a.createdAt} ${a.action}${a.userId ? ` #${a.userId}` : ''}${a.actor ? ` (${a.actor})` : ''}${a.details ? ` ${JSON.stringify(a.details)}` : ''}`).join(' · ') || 'Aucune action.';
}

async function vipAdminLoad() {
  const r = await api('GET', '/api/admin/vip');
  if (r.ok) renderVipAdmin(r.data); else adMessage('vip-msg', r.data.error || 'Erreur lors du chargement.', false);
}

async function vipSaveSettings() {
  const n = id => Number(document.getElementById(id).value);
  const body = { referrerDays: n('vip-referrer-days'), refereeDays: n('vip-referee-days'), maxRewarded: n('vip-max-rewarded'),
    activationBlocks: n('vip-activation'), maxBankedDays: n('vip-max-banked'), maxGrantDays: n('vip-max-grant') };
  const want = document.getElementById('vip-ref-toggle').value;
  if (want === 'on') { body.referralVipEnabled = true; body.go = document.getElementById('vip-go').value.trim(); body.note = document.getElementById('vip-note').value.trim(); }
  if (want === 'off') body.referralVipEnabled = false;
  const r = await api('PUT', '/api/admin/vip/settings', body);
  adMessage('vip-msg', r.ok ? 'Réglages enregistrés.' : (r.data.error || 'Erreur.'), r.ok);
  if (r.ok) vipAdminLoad();
}

async function vipGrant() {
  const body = { userId: Number(document.getElementById('vip-grant-user').value), days: Number(document.getElementById('vip-grant-days').value),
    source: document.getElementById('vip-grant-source').value, note: document.getElementById('vip-grant-note').value.trim(),
    go: document.getElementById('vip-grant-go').value.trim(), requestId: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())).replace(/[^A-Za-z0-9_-]/g, '') };
  const r = await api('POST', '/api/admin/vip/grants', body);
  adMessage('vip-msg', r.ok ? `Attribué (${r.data.sandbox ? 'TEST' : 'réel'}) : actif jusqu'au ${r.data.status.until || '—'}.` : (r.data.error || 'Erreur.'), r.ok);
  if (r.ok) vipAdminLoad();
}

async function vipRevoke(id) {
  const reason = await admPrompt({ title: 'Révoquer cette attribution VIP ?', ok: 'Révoquer', label: 'Raison (journalisée)',
    text: 'Ses jours sont retirés ; les attributions suivantes du compte sont recalculées. Aucune donnée de jeu n\'est touchée.' });
  if (reason == null) return;
  const r = await api('POST', `/api/admin/vip/grants/${id}/revoke`, { reason });
  adMessage('vip-msg', r.ok ? 'Attribution révoquée.' : (r.data.error || 'Erreur.'), r.ok);
  if (r.ok) vipAdminLoad();
}

document.getElementById('vip-save').addEventListener('click', vipSaveSettings);
document.getElementById('vip-grant-btn').addEventListener('click', vipGrant);
