/**
 * chestKeys.js — Clés des coffres de la mine (#182) : bouton contextuel à côté du bloc et textes. Aucune décision ici : le serveur
 * (server/chestKeys.js) vérifie le coffre visé et débite ; l'ouverture elle-même est dans main.js (_useKey).
 */
const DigKeys = (() => {
  'use strict';
  const TXT = {
    fr: {
      title: 'Ouvrir ce coffre avec une clé ?', open: 'Ouvrir', back: 'Garder la clé',
      note: 'Même contenu qu\'en le cassant. Ce bloc ne comptera pas pour le classement.',
      note_test: '🧪 Clé de test : tu verras le contenu, mais rien n\'est crédité et le coffre reste en place.',
      test_result: '🧪 essai, rien n\'est crédité', use_aria: '{k} ×{n} : ouvrir ce coffre', none_aria: 'Aucune {k} : aller à l\'atelier d\'artisanat',
      e_net: 'Réseau indisponible : réessaie, rien n\'est débité deux fois.', e_no_key: 'Tu n\'as pas cette clé.', e_incompatible: 'Cette clé n\'ouvre pas ce bloc. Rien n\'a été débité.',
      e_block_mismatch: 'Le bloc a changé. Rien n\'a été débité.', e_already_opened: 'Ce coffre est déjà ouvert.', e_pvp_busy: 'Duel en cours : les clés attendent la fin de ta manche.',
      e_antibot_hold: 'Vérification en cours : les clés attendent.', err: 'L\'ouverture a échoué. Rien n\'a été débité.',
    },
    en: {
      title: 'Open this chest with a key?', open: 'Open', back: 'Keep the key',
      note: 'Same contents as breaking it. This block won\'t count for the ranking.',
      note_test: '🧪 Test key: you\'ll see the contents, but nothing is credited and the chest stays in place.',
      test_result: '🧪 trial, nothing credited', use_aria: '{k} ×{n}: open this chest', none_aria: 'No {k}: go to the craft workshop',
      e_net: 'Network unavailable: try again, nothing is charged twice.', e_no_key: 'You don\'t have this key.', e_incompatible: 'This key doesn\'t open this block. Nothing was charged.',
      e_block_mismatch: 'The block has changed. Nothing was charged.', e_already_opened: 'This chest is already open.', e_pvp_busy: 'Duel in progress: keys wait until your round ends.',
      e_antibot_hold: 'Check in progress: keys have to wait.', err: 'Opening failed. Nothing was charged.',
    },
    nl: {
      title: 'Deze kist met een sleutel openen?', open: 'Openen', back: 'Sleutel houden',
      note: 'Dezelfde inhoud als wanneer je ze breekt. Dit blok telt niet mee voor de ranglijst.',
      note_test: '🧪 Testsleutel: je ziet de inhoud, maar er wordt niets bijgeschreven en de kist blijft staan.',
      test_result: '🧪 proef, niets bijgeschreven', use_aria: '{k} ×{n}: deze kist openen', none_aria: 'Geen {k}: naar de ambachtswerkplaats',
      e_net: 'Netwerk niet beschikbaar: probeer opnieuw, niets wordt dubbel aangerekend.', e_no_key: 'Je hebt deze sleutel niet.', e_incompatible: 'Deze sleutel opent dit blok niet. Er is niets aangerekend.',
      e_block_mismatch: 'Het blok is veranderd. Er is niets aangerekend.', e_already_opened: 'Deze kist is al open.', e_pvp_busy: 'Duel bezig: sleutels wachten tot je ronde voorbij is.',
      e_antibot_hold: 'Controle bezig: sleutels moeten wachten.', err: 'Openen is mislukt. Er is niets aangerekend.',
    },
    es: {
      title: '¿Abrir este cofre con una llave?', open: 'Abrir', back: 'Guardar la llave',
      note: 'El mismo contenido que al romperlo. Este bloque no contará para la clasificación.',
      note_test: '🧪 Llave de prueba: verás el contenido, pero no se abona nada y el cofre sigue en su sitio.',
      test_result: '🧪 prueba, no se abona nada', use_aria: '{k} ×{n}: abrir este cofre', none_aria: 'Sin {k}: ir al taller de artesanía',
      e_net: 'Red no disponible: vuelve a intentarlo, nada se cobra dos veces.', e_no_key: 'No tienes esta llave.', e_incompatible: 'Esta llave no abre este bloque. No se ha cobrado nada.',
      e_block_mismatch: 'El bloque ha cambiado. No se ha cobrado nada.', e_already_opened: 'Este cofre ya está abierto.', e_pvp_busy: 'Duelo en curso: las llaves esperan al final de tu ronda.',
      e_antibot_hold: 'Comprobación en curso: las llaves esperan.', err: 'No se pudo abrir. No se ha cobrado nada.',
    },
  };
  const _lang = () => { try { return I18n.getCurrent(); } catch (_) { return 'fr'; } };
  const tr = (key, vars = {}) => ((TXT[_lang()] || TXT.en)[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

  let api = null, onChange = () => {}, data = null, pendingReq = null;
  function setDeps(d) { api = d.api || api; onChange = d.onChange || onChange; }
  async function load() {
    if (!api) return;
    let r = null;
    try { r = await api('GET', '/api/chest-keys'); } catch (_) { r = null; }
    if (r && r.ok && r.data) data = r.data;
    else if (r && (r.status === 404 || r.status === 401)) data = null;   // fermé pour ce compte
    onChange();
  }
  function reset() { data = null; pendingReq = null; onChange(); }

  const name = k => k.names[_lang()] || k.names.fr;
  const isTest = () => !!data && data.sandbox;
  const workshop = () => (data ? data.workshop : '');
  /** Clé du coffre affiché, ou null (autre bloc, bloc festif, clés fermées). */
  function forBlock(block) {
    if (!data || !block || !block.type || !block.type.isChest || block.festiveId) return null;
    const id = Blocks.idOf(block.type);
    return data.items.find(k => k.blockId === id) || null;
  }
  const pendingUse = () => (data ? data.pending : null);
  function clearPending() { if (data) data.pending = null; }

  /** Demande d'ouverture. Même clé de requête si la réponse s'est perdue : jamais deux débits pour un même coffre. */
  async function use(key, block, controllerId) {
    if (!pendingReq || pendingReq.seq !== block.seq || pendingReq.item !== key.id) {
      pendingReq = { seq: block.seq, item: key.id, id: crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}` };
    }
    let r = null;
    try { r = await api('POST', '/api/chest-keys/use', { item: key.id, seq: block.seq, depth: block.depth, requestId: pendingReq.id, controllerId }); } catch (_) { r = null; }
    if (r && r.status) pendingReq = null;
    if (r && r.ok) key.owned = r.data.owned;
    else if (r && r.status === 409) load();
    return r || { ok: false, status: 0, data: null };
  }
  function errorText(r) {
    if (!r.status) return tr('e_net');
    const k = `e_${r.data && r.data.code}`;
    return tr(TXT.fr[k] ? k : 'err');
  }

  /** Bouton à côté du bloc ; vrai s'il est affiché. Sans clé en stock il reste visible et mène à l'atelier. */
  function renderQuick(btn, block) {
    const k = forBlock(block);
    btn.hidden = !k;
    if (!k) return false;
    btn.classList.toggle('is-off', !k.owned);
    btn.setAttribute('aria-label', tr(k.owned ? 'use_aria' : 'none_aria', { k: name(k), n: k.owned }));
    if (btn.dataset.key !== k.id) {
      btn.dataset.key = k.id;
      btn.innerHTML = '<img alt="" width="40" height="40"><span class="bomb-quick-n" aria-hidden="true"></span>';
      btn.firstChild.src = k.image;
    }
    btn.lastChild.textContent = String(k.owned);
    return true;
  }

  return { TXT, tr, setDeps, load, reset, name, isTest, workshop, forBlock, pendingUse, clearPending, use, errorText, renderQuick };
})();
if (typeof module !== 'undefined') module.exports = DigKeys;
