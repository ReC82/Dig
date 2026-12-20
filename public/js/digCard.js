/**
 * digCard.js — Carte à collectionner Dig (#137, GO du propriétaire du 17/12/2026).
 *
 * Un seul composant pour la fiche d'un objet de collection (objet de la semaine, souvenir du mois, archives) et pour la
 * prévisualisation d'un échange (#93, version compacte). Identité Dig originale : cadre « filon » coloré par la rareté,
 * fenêtre d'illustration sur fond de strates, pépites de rareté (1 à 5, la forme ET le texte, jamais la couleur seule),
 * ligne de collection et numéro, histoire, effets EXACTS fournis par l'appelant (moteur MicroBonus), exemplaires.
 *
 * Règles : rien n'est inventé ici. Un objet non trouvé = dos de carte (« ? », rareté seulement si l'appelant la donne :
 * elle est publique, décision du 05/12) ; aucun nom, image, histoire, numéro ni effet. Pas d'effet → pas de bloc
 * d'effets. Les textes viennent de l'appelant (déjà traduits) ou du petit dictionnaire ci-dessous (FR/EN/NL/ES/IT).
 * Sortie : chaîne HTML échappée (aucune donnée n'est insérée sans échappement). Aucune dépendance (testable sous Node).
 */
(function (root) {
  'use strict';

  const RARITIES = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];

  const TXT = {
    fr: {
      kind_weekly: 'Objet de la semaine', kind_monthly: 'Souvenir du mois', kind_archive: 'Objet de collection',
      no: 'N° {n}/{t}', no_short: 'N° {n}', effects: 'Effets en jeu', permanent: 'Effet permanent', unknown_back: 'Carte à découvrir',
      owned: 'Possédé ×{n}', doubles: '{n} double(s) échangeable(s)', unique: 'Un seul exemplaire par joueur',
      st_active: 'Actif', st_inactive: 'Inactif', st_ended: 'Terminé', st_upcoming: 'À venir', st_suspended: 'Suspendu',
      suspended: 'Les bonus des souvenirs sont suspendus pour le moment : rien ne s\'applique tant qu\'ils ne sont pas rétablis.',
      trade: '🔄 Échanger un double', card_aria: 'Carte {name}', pips: 'Rareté : {r}',
    },
    en: {
      kind_weekly: 'Item of the week', kind_monthly: 'Souvenir of the month', kind_archive: 'Collection item',
      no: 'No. {n}/{t}', no_short: 'No. {n}', effects: 'In-game effects', permanent: 'Permanent effect', unknown_back: 'Card to discover',
      owned: 'Owned ×{n}', doubles: '{n} tradeable duplicate(s)', unique: 'One copy per player',
      st_active: 'Active', st_inactive: 'Inactive', st_ended: 'Ended', st_upcoming: 'Upcoming', st_suspended: 'Suspended',
      suspended: 'Souvenir bonuses are paused for now: nothing applies until they are back.',
      trade: '🔄 Trade a duplicate', card_aria: 'Card {name}', pips: 'Rarity: {r}',
    },
    nl: {
      kind_weekly: 'Voorwerp van de week', kind_monthly: 'Souvenir van de maand', kind_archive: 'Verzamelvoorwerp',
      no: 'Nr. {n}/{t}', no_short: 'Nr. {n}', effects: 'Effecten in het spel', permanent: 'Blijvend effect', unknown_back: 'Kaart om te ontdekken',
      owned: 'In bezit ×{n}', doubles: '{n} ruilbare dubbele(n)', unique: 'Eén exemplaar per speler',
      st_active: 'Actief', st_inactive: 'Inactief', st_ended: 'Beëindigd', st_upcoming: 'Binnenkort', st_suspended: 'Gepauzeerd',
      suspended: 'De bonussen van souvenirs zijn voorlopig gepauzeerd: niets telt mee tot ze terug zijn.',
      trade: '🔄 Een dubbele ruilen', card_aria: 'Kaart {name}', pips: 'Zeldzaamheid: {r}',
    },
    es: {
      kind_weekly: 'Objeto de la semana', kind_monthly: 'Recuerdo del mes', kind_archive: 'Objeto de colección',
      no: 'N.º {n}/{t}', no_short: 'N.º {n}', effects: 'Efectos en el juego', permanent: 'Efecto permanente', unknown_back: 'Carta por descubrir',
      owned: 'Tienes ×{n}', doubles: '{n} repetido(s) intercambiable(s)', unique: 'Un solo ejemplar por jugador',
      st_active: 'Activo', st_inactive: 'Inactivo', st_ended: 'Terminado', st_upcoming: 'Próximamente', st_suspended: 'En pausa',
      suspended: 'Los bonus de los recuerdos están en pausa por ahora: no se aplica nada hasta que vuelvan.',
      trade: '🔄 Intercambiar un repetido', card_aria: 'Carta {name}', pips: 'Rareza: {r}',
    },
    it: {
      kind_weekly: 'Oggetto della settimana', kind_monthly: 'Ricordo del mese', kind_archive: 'Oggetto da collezione',
      no: 'N. {n}/{t}', no_short: 'N. {n}', effects: 'Effetti in gioco', permanent: 'Effetto permanente', unknown_back: 'Carta da scoprire',
      owned: 'Posseduto ×{n}', doubles: '{n} doppione/i scambiabile/i', unique: 'Un solo esemplare per giocatore',
      st_active: 'Attivo', st_inactive: 'Inattivo', st_ended: 'Terminato', st_upcoming: 'In arrivo', st_suspended: 'Sospeso',
      suspended: 'I bonus dei ricordi sono sospesi per ora: nulla si applica finché non tornano.',
      trade: '🔄 Scambia un doppione', card_aria: 'Carta {name}', pips: 'Rarità: {r}',
    },
  };

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ESC[c]);

  /** Texte traduit (langue absente → anglais, clé absente → français). */
  function tr(key, vars = {}, lang = 'fr') {
    const d = TXT[lang] || TXT.en;
    const s = d[key] ?? TXT.fr[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  }

  const normRarity = r => (RARITIES.includes(r) ? r : null);
  /** Nombre de pépites (1 à 5) d'une rareté ; 0 si inconnue. */
  const pips = r => RARITIES.indexOf(normRarity(r)) + 1;
  /** Image acceptée : chemin du site ou https (jamais javascript:, data: ni autre schéma). */
  const safeImage = u => (typeof u === 'string' && /^(\/(?!\/)|https:\/\/)[^\s"'<>]+$/.test(u) ? u : null);

  /**
   * Modèle normalisé d'une carte. `o` :
   *   found, kind ('weekly'|'monthly'|'archive'), rarity (null = non affichée), rarityLabel (texte traduit),
   *   name, image, icon, setIcon, setName, no, total, story, meta[] (lignes courtes déjà traduites : date, saison…),
   *   effects[] { text, state: active|inactive|ended|upcoming|suspended, stateText, permanent },
   *   suspended (bonus coupés globalement), qty (souvenirs du mois uniquement), doubles, titleId, compact, lang.
   * Un objet non trouvé perd tout sauf : kind, rareté publique, nom générique (« À découvrir »), histoire générique.
   */
  function model(o = {}) {
    const found = !!o.found;
    const lang = o.lang || 'fr';
    const kind = ['weekly', 'monthly', 'archive'].includes(o.kind) ? o.kind : 'weekly';
    const rarity = normRarity(o.rarity);
    const m = {
      found, lang, kind, rarity, rarityLabel: rarity ? String(o.rarityLabel || rarity) : '',
      name: String(o.name || ''), story: String(o.story || ''),
      titleId: typeof o.titleId === 'string' && /^[A-Za-z][\w-]{0,40}$/.test(o.titleId) ? o.titleId : null,
      compact: !!o.compact,
      setIcon: '', setName: '', no: null, total: null, image: null, icon: '', meta: [], effects: [], suspended: false, qty: null, doubles: 0,
    };
    if (!found) return m;
    m.image = safeImage(o.image);
    m.icon = String(o.icon || '🎁');
    m.setIcon = String(o.setIcon || '');
    m.setName = String(o.setName || '');
    if (Number.isInteger(o.no) && o.no > 0) {
      m.no = o.no;
      if (Number.isInteger(o.total) && o.total >= o.no) m.total = o.total;
    }
    m.meta = (Array.isArray(o.meta) ? o.meta : []).filter(x => typeof x === 'string' && x.trim()).slice(0, 4);
    m.suspended = !!o.suspended;
    m.effects = (Array.isArray(o.effects) ? o.effects : []).filter(e => e && typeof e.text === 'string' && e.text.trim()).slice(0, 4).map(e => ({
      text: e.text,
      state: m.suspended ? 'suspended' : (['active', 'inactive', 'ended', 'upcoming'].includes(e.state) ? e.state : 'active'),
      stateText: m.suspended ? '' : String(e.stateText || ''),
      permanent: !!e.permanent,
    }));
    if (Number.isInteger(o.qty)) {   // souvenirs du mois seulement (un objet de collection n'a qu'un exemplaire)
      m.qty = Math.max(1, o.qty);
      m.doubles = Math.max(0, Math.min(m.qty - 1, Number.isInteger(o.doubles) ? o.doubles : m.qty - 1));
    }
    return m;
  }

  const KIND_ICON = { weekly: '📅', monthly: '🎉', archive: '🏛️' };

  /** HTML de la carte (modèle de `model()` ou objet brut). */
  function html(input) {
    const m = input && input._digCard ? input : model(input);
    const L = (k, v) => esc(tr(k, v, m.lang));
    const rar = m.rarity || 'none';
    const cls = `dig-card dc-rar-${rar}${m.found ? '' : ' dc-back'}${m.compact ? ' dc-compact' : ''}`;
    const nameAttr = m.titleId ? ` id="${esc(m.titleId)}"` : '';
    const label = esc(tr('card_aria', { name: m.name }, m.lang));
    const gem = m.rarity
      ? `<span class="dc-pips" role="img" aria-label="${esc(tr('pips', { r: m.rarityLabel }, m.lang))}">${'◆'.repeat(pips(m.rarity))}</span>` : '';
    let out = `<article class="${cls}" aria-label="${label}">`;
    out += `<header class="dc-head"><h2 class="dc-name"${nameAttr}>${esc(m.name)}</h2>${gem}</header>`;
    // Illustration (image publiée, sinon emoji) ; dos de carte : « ? » sur les strates
    out += '<div class="dc-art" aria-hidden="true">';
    if (!m.found) out += '<span class="dc-back-mark">?</span><span class="dc-back-logo">DIG!</span>';
    else if (m.image) out += `<img src="${esc(m.image)}" alt="" loading="lazy" data-fallback="${esc(m.icon)}">`;
    else out += `<span class="dc-emoji">${esc(m.icon)}</span>`;
    out += '</div>';
    // Ligne de type : nature de l'objet + rareté en toutes lettres
    out += `<div class="dc-type"><span>${KIND_ICON[m.kind]} ${L(`kind_${m.kind}`)}</span>`
      + (m.rarity ? `<span class="dc-rar-label">${esc(m.rarityLabel)}</span>` : '') + '</div>';
    if (m.found && (m.setName || m.no)) {
      const no = m.no ? (m.total ? L('no', { n: m.no, t: m.total }) : L('no_short', { n: m.no })) : '';
      out += `<div class="dc-set">${m.setName ? `<span class="dc-set-name">${esc(`${m.setIcon} ${m.setName}`.trim())}</span>` : ''}`
        + (no ? `<span class="dc-no">${no}</span>` : '') + '</div>';
    }
    if (!m.compact && (m.story || !m.found)) {
      out += `<div class="dc-text">${m.found ? '' : `<p class="dc-back-title">${L('unknown_back')}</p>`}<p class="dc-story">${esc(m.story)}</p></div>`;
    }
    if (m.found && m.effects.length && !m.compact) {
      out += `<section class="dc-fx" aria-label="${L('effects')}"><h3 class="dc-fx-title">✨ ${L('effects')}</h3><ul>`;
      for (const e of m.effects) {
        out += `<li class="dc-fx-row"><span class="dc-fx-text">${esc(e.text)}</span><span class="dc-fx-tags">`
          + `<span class="dc-state dc-state-${e.state}">${(e.state === 'ended' || e.state === 'upcoming') && e.stateText ? esc(e.stateText)
            : `${L(`st_${e.state}`)}${e.stateText ? ` · ${esc(e.stateText)}` : ''}`}</span>`
          + (e.permanent && e.state !== 'ended' ? `<span class="dc-perm">♾️ ${L('permanent')}</span>` : '') + '</span></li>';
      }
      out += '</ul>';
      if (m.suspended) out += `<p class="dc-fx-note">${L('suspended')}</p>`;
      out += '</section>';
    }
    if (m.found) {
      const foot = [...(m.compact ? [] : m.meta.map(esc))];
      if (m.qty != null) {
        foot.push(`<b>${L('owned', { n: m.qty })}</b>`);
        if (m.doubles > 0) foot.push(L('doubles', { n: m.doubles }));
      } else if (m.kind !== 'monthly' && !m.compact) foot.push(L('unique'));   // objet de collection : un seul exemplaire
      if (foot.length) out += `<footer class="dc-foot">${foot.map(x => `<span>${x}</span>`).join('')}</footer>`;
    }
    return `${out}</article>`;
  }

  /** Repli emoji si l'image ne charge pas (à appeler après insertion dans le DOM). */
  function bindFallbacks(container) {
    if (!container || !container.querySelectorAll) return;
    for (const img of container.querySelectorAll('.dig-card .dc-art img[data-fallback]')) {
      img.addEventListener('error', () => {
        const span = img.ownerDocument.createElement('span');
        span.className = 'dc-emoji';
        span.textContent = img.dataset.fallback || '🎁';
        img.replaceWith(span);
      }, { once: true });
    }
  }

  /** Insère la carte dans `container` (chaîne de html(), où chaque donnée est échappée) et branche le repli emoji. */
  function mount(container, input) {
    container.innerHTML = html(input);
    bindFallbacks(container);
    return container.firstElementChild;
  }

  // Interrupteur d'affichage (avant-premières #131, clé collection_cards) : fixé par le jeu d'après le serveur
  let enabled = false;
  const DigCard = {
    RARITIES, TXT, tr, model: o => Object.assign(model(o), { _digCard: true }), html, mount, bindFallbacks, pips, safeImage,
    isEnabled: () => enabled, setEnabled: v => { enabled = !!v; },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DigCard;
  else root.DigCard = DigCard;
})(typeof window !== 'undefined' ? window : this);
