/**
 * pvp-admin.js — Rubrique « ⚔ Duels PvP » du panel (#126).
 * Mode OFF / pilote / actif pour tous (garde : « GO » + note), barème appliqué aux nouveaux défis seulement,
 * diagnostic des duels récents et journal en ajout seul. Utilise api(), adMessage(), admConfirm() d'admin.js.
 */
'use strict';

let _pvp = null;
const PVP_MODES = { off: '⛔ OFF — personne ne voit les duels (API fermée)', pilot: '🧪 PILOTE — comptes listés seulement', on: '✅ ACTIF pour tous les comptes inscrits' };
const PVP_STATUS = { creator_play: 'manche du créateur', open: 'défi ouvert', opponent_play: 'manche de l\'adversaire', finished: 'terminé', expired: 'fermé/expiré' };
const PVP_RESULT = { win: 'victoire', tie: 'égalité', low_activity: 'trop peu de taps', void: 'sans résultat' };
const PVP_REASON = { creator_absent: 'créateur sans envoi', creator_invalid: 'manche du créateur refusée', creator_low_activity: 'créateur sous le minimum', not_accepted: 'sans adversaire', submitted: 'deux manches', deadline: 'adversaire absent' };
const pvpList = v => String(v || '').split(/[,;\s]+/).filter(Boolean);
const pvpInts = v => pvpList(v).map(Number);

function renderPvpAdmin(d) {
  _pvp = d;
  const s = d.settings;
  document.getElementById('pvp-status').textContent = `${PVP_MODES[s.mode] || s.mode}. `
    + (s.mode === 'pilot' ? `Pilotes : ${s.pilotAccounts.map(a => a.username).join(', ') || 'aucun'}. ` : '')
    + `Duels : ${d.totals.duels} (terminés ${d.totals.finished}, manches en cours ${d.totals.playing}, défis ouverts ${d.totals.open}, fermés/expirés ${d.totals.expired}, égalités ${d.totals.ties}) · `
    + `fragments gagnés ${d.fragments.total} (versés ${d.fragments.delivered}, en attente ${d.fragments.pending}) · journaux refusés ${d.fragments.invalid} · popup de lancement vue par ${d.introSeen} compte(s). Jour (Bruxelles) : ${d.today}.`;
  document.getElementById('pvp-mode').value = s.mode;
  document.getElementById('pvp-pilots').value = s.pilotAccounts.map(a => a.username).join(', ');
  document.getElementById('pvp-durations').value = s.durations.join(', ');
  document.getElementById('pvp-rewards').value = s.rewards.join(', ');
  document.getElementById('pvp-maxfrag').value = String(s.maxFragmentsPerDay);
  document.getElementById('pvp-minwin').value = String(s.minWinCps);
  document.getElementById('pvp-maxcps').value = String(s.maxCps);
  document.getElementById('pvp-burst').value = String(s.burstCps);
  document.getElementById('pvp-minblocks').value = String(s.minManualBlocks);
  document.getElementById('pvp-openttl').value = String(s.openTtlHours);
  const t = d.timings;
  document.getElementById('pvp-rules').textContent = `Règles ${d.version} (asynchrones) : ${s.durations.length} manches au plus par jour et par joueur (Europe/Brussels), durée au choix, chaque palier une fois par jour : `
    + s.durations.map((x, i) => `${x} s → ${s.rewards[i]} 🔮`).join(', ') + ` ; palier réservé au lancement (créateur) ou à l'acceptation (adversaire, même durée que le défi). `
    + `Chaque manche se joue hors ligne (compte à rebours local ${t.countdownMs / 1000} s) et s'envoie au plus ${t.roundSubmitMs / 3600000} h après sa réservation. `
    + `Le défi s'ouvre si le créateur atteint ${s.minWinCps} tap/s, pendant ${s.openTtlHours} h ; même suite de blocs et mêmes PV pour les deux, pioche standard ${t.arenaDamage} dégât/tap, aucun bonus ni gain ordinaire. `
    + `Recomptage serveur : taps < ${t.minIntervalMs} ms fusionnés (sans sanction), > ${t.hardTapsPerSec}/s rejeté, régularité < ${t.regularMaxStdevMs} ms d'écart-type = autoclicker, blocs/PV vérifiés par rejeu. `
    + `Un journal refusé = 0 point. Le score du créateur reste caché à l'adversaire jusqu'à la fin. Le barème est figé dans chaque défi à sa création.`;
  document.getElementById('pvp-days').textContent = d.byDay.length ? `Par jour : ${d.byDay.map(x => `${x.day} : ${x.rounds} manche(s), ${x.duels} duel(s), ${x.players} joueur(s), ${x.fragments} 🔮`).join(' · ')}` : 'Aucune manche pour l\'instant.';
  const tb = document.getElementById('pvp-recent');
  tb.textContent = '';
  if (!d.recent.length) { const tr = document.createElement('tr'); mbCell(tr, 'Aucun duel.').colSpan = 5; tb.appendChild(tr); }
  for (const r of d.recent) {
    const tr = document.createElement('tr');
    mbCell(tr, r.createdAt.replace('T', ' ').slice(0, 19));
    mbCell(tr, `${PVP_STATUS[r.status] || r.status}${r.endReason ? ` (${PVP_REASON[r.endReason] || r.endReason})` : ''}`);
    mbCell(tr, `${r.tier + 1} · ${r.durationS} s · ${r.reward} 🔮 · graine ${r.seed}`);
    mbCell(tr, r.participants.map(p => `${p.username} [${p.role === 'creator' ? 'créateur' : 'adversaire'}, ${p.day}] `
      + `${p.submittedAt ? `${p.score} (${p.tapsRaw} bruts, ${p.broken} blocs)` : '—'}${p.flags ? ` ⚠ ${p.flags.join('+')}` : ''}${p.outcome ? ` · ${p.outcome}` : ''}`
      + `${p.fragments ? ` · ${p.fragments} 🔮 ${p.fragmentsStatus === 'delivered' ? 'versé' : 'en attente'}` : ''}`).join(' | '));
    mbCell(tr, r.result ? `${PVP_RESULT[r.result] || r.result}${r.winner ? ` : ${r.winner}` : ''}` : '—');
    tb.appendChild(tr);
  }
  document.getElementById('pvp-log').textContent = d.log.map(l => `${l.createdAt} ${l.action}${l.actor ? ` (${l.actor})` : ''}${l.duelId ? ` ${l.duelId.slice(0, 8)}` : ''}${l.details ? ` ${JSON.stringify(l.details)}` : ''}`).join(' · ');
}

async function pvpAdminLoad() {
  const r = await api('GET', '/api/admin/pvp');
  if (r.ok) renderPvpAdmin(r.data); else adMessage('pvp-msg', r.data.error || 'Erreur lors du chargement.', false);
}

async function pvpPut(body, okText) {
  const { ok, data } = await api('PUT', '/api/admin/pvp/settings', body);
  if (ok) renderPvpAdmin(data);
  adMessage('pvp-msg', ok ? okText : (data.error || 'Erreur.'), ok);
  return ok;
}

document.getElementById('btn-pvp-mode').addEventListener('click', async () => {
  if (!_pvp) return;
  const mode = document.getElementById('pvp-mode').value;
  const note = document.getElementById('pvp-note').value.trim();
  const body = { mode, note, pilots: pvpList(document.getElementById('pvp-pilots').value) };
  if (mode === 'on' && _pvp.settings.mode !== 'on') {
    const go = await admPrompt({ title: 'Activer les duels PvP pour TOUS les joueurs ?', ok: 'Activer', label: 'Tape GO pour confirmer', placeholder: 'GO',
      text: 'À faire seulement après le GO écrit du propriétaire (#126). Les joueurs inscrits verront le bouton ⚔️ Duels et pourront gagner jusqu\'à 6 fragments par jour.',
      impact: ['Distribution réelle de fragments.', 'Repasser sur OFF coupe tout de suite les défis, combats et versements.'] });
    if (go == null) return;
    body.go = go.trim();
  } else if (mode === 'off' && _pvp.settings.mode !== 'off') {
    if (!await admConfirm({ title: 'Couper les duels PvP ?', ok: 'Couper', danger: true,
      text: 'Plus aucun défi, manche ni versement. Les manches en cours ne peuvent plus être envoyées tant que c\'est OFF ; les gains en attente restent en attente.' })) return;
  }
  pvpPut(body, `Mode appliqué : ${mode}.`);
});

document.getElementById('btn-pvp-save').addEventListener('click', () => {
  pvpPut({
    durations: pvpInts(document.getElementById('pvp-durations').value),
    rewards: pvpInts(document.getElementById('pvp-rewards').value),
    maxFragmentsPerDay: Number(document.getElementById('pvp-maxfrag').value),
    minWinCps: Number(document.getElementById('pvp-minwin').value),
    maxCps: Number(document.getElementById('pvp-maxcps').value),
    burstCps: Number(document.getElementById('pvp-burst').value),
    minManualBlocks: Number(document.getElementById('pvp-minblocks').value),
    openTtlHours: Number(document.getElementById('pvp-openttl').value),
  }, 'Barème enregistré (nouveaux défis seulement).');
});
