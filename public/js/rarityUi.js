/**
 * rarityUi.js — Rareté publique des cases de collection (#39, décision du propriétaire du 05/12/2026).
 *
 * Partagé par la collection de la semaine (#39) et prévu pour l'événement mensuel (#56, même
 * décision du 05/12) afin d'éviter deux rendus divergents : mêmes classes CSS `.has-rar.rar-<rareté>`
 * (palette de `.rarity-badge`), même libellé accessible, même légende « trouvés / total ».
 *
 * Règle : la RARETÉ d'un objet publié est publique, même pour une case « ? ». Rien d'autre n'est
 * révélé (nom, image, description, probabilité, conditions). Les totaux viennent de la VRAIE liste
 * d'objets publiés fournie par l'appelant ; rien n'est codé en dur. Aucune dépendance (testable sous Node).
 */
(function (root) {
  'use strict';

  /** Ordre d'affichage (du plus courant au plus rare) — mêmes clés que le catalogue et `.rarity-*`. */
  const ORDER = ['commun', 'peu-commun', 'rare', 'epique', 'legendaire'];

  /** Rareté connue, sinon « commun » (même repli que public/js/collection.js). */
  function normalize(r) { return ORDER.includes(r) ? r : 'commun'; }

  /** Clé i18n du libellé (« rarity.peu_commun »…). */
  function i18nKey(r) { return 'rarity.' + normalize(r).replace('-', '_'); }

  /** Classes d'une carte : bordure/teinte de rareté, que l'objet soit trouvé ou non. */
  function cardClass(r) { return `has-rar rar-${normalize(r)}`; }

  /**
   * Compte par rareté : [{ rarity, found, total }] dans l'ordre ORDER, les 5 raretés toujours présentes
   * (total 0 si absente). `items` = [{ rarity, found }] — un élément par TYPE d'objet publié
   * (les doubles ne comptent pas deux fois : c'est à l'appelant de passer un type une seule fois).
   */
  function counts(items) {
    const by = Object.fromEntries(ORDER.map(r => [r, { rarity: r, found: 0, total: 0 }]));
    for (const it of items || []) {
      const c = by[normalize(it && it.rarity)];
      c.total += 1;
      if (it.found) c.found += 1;
    }
    return ORDER.map(r => by[r]);
  }

  /**
   * Légende + mini-compte : une pastille par rareté « Rare 0/1 » (couleur ET texte), les raretés
   * absentes de la série restent dans la légende, grisées, avec « — ».
   * `t(key, vars)` traduit, `esc` échappe le HTML. Renvoie une chaîne HTML.
   */
  function summaryHtml(items, t, esc) {
    const rows = counts(items);
    const chips = rows.map(c => {
      const label = t(i18nKey(c.rarity));
      const absent = c.total === 0;
      const aria = absent ? t('collection.rarity_none_aria', { rarity: label })
        : t('collection.rarity_count_aria', { rarity: label, found: c.found, total: c.total });
      return `<li class="rar-chip has-rar rar-${c.rarity}${absent ? ' rar-absent' : ''}" aria-label="${esc(aria)}" title="${esc(aria)}">`
        + `<span class="rar-dot" aria-hidden="true"></span><span aria-hidden="true">${esc(label)} `
        + `<b>${absent ? '—' : `${c.found}/${c.total}`}</b></span></li>`;
    }).join('');
    return `<ul class="rarity-summary" aria-label="${esc(t('collection.rarity_summary'))}">${chips}</ul>`;
  }

  /** Libellé accessible d'une carte : « À découvrir — rareté : Rare ». */
  function cardLabel(name, r, t) { return t('collection.rarity_aria', { name, rarity: t(i18nKey(r)) }); }

  const RarityUi = { ORDER, normalize, i18nKey, cardClass, counts, summaryHtml, cardLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = RarityUi;
  else root.RarityUi = RarityUi;
})(typeof window !== 'undefined' ? window : this);
