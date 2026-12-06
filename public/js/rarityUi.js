/**
 * rarityUi.js — Rareté publique des cases de collection (#39, décision du propriétaire du 05/12/2026).
 *
 * Partagé par la collection de la semaine (#39) et prévu pour l'événement mensuel (#56, même
 * décision du 05/12) afin d'éviter deux rendus divergents : mêmes classes CSS `.has-rar.rar-<rareté>`
 * (palette de `.rarity-badge`), même libellé accessible, mêmes pastilles compactes « • trouvés/total » (06/12).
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
   * Pastilles compactes (retour du propriétaire du 06/12) : une pastille par rareté PRÉSENTE dans la série,
   * « point coloré + trouvés/total » sans libellé visible ; le nom de la rareté reste dans l'intitulé accessible
   * (« Commun : 3 trouvé(s) sur 3 ») et dans la petite bulle ouverte au toucher (popoverHtml). Une rareté
   * absente de la série n'est pas affichée. `t(key, vars)` traduit, `esc` échappe le HTML. Renvoie du HTML.
   */
  function summaryHtml(items, t, esc) {
    const chips = counts(items).filter(c => c.total > 0).map(c => {
      const aria = t('collection.rarity_count_aria', { rarity: t(i18nKey(c.rarity)), found: c.found, total: c.total });
      return `<li><button type="button" class="rar-chip has-rar rar-${c.rarity}${c.found >= c.total ? ' rar-full' : ''}"`
        + ` data-rarity="${c.rarity}" data-found="${c.found}" data-total="${c.total}" aria-expanded="false" aria-label="${esc(aria)}">`
        + `<span class="rar-pill" aria-hidden="true"><span class="rar-dot"></span><b>${c.found}/${c.total}</b></span></button></li>`;
    }).join('');
    return `<ul class="rarity-summary" aria-label="${esc(t('collection.rarity_summary'))}">${chips}</ul>`;
  }

  /** Définition brève de chaque rareté (clés littérales : contrôlées par les tests i18n). */
  const DEF_KEYS = { commun: 'collection.rarity_def_commun', 'peu-commun': 'collection.rarity_def_peu_commun',
    rare: 'collection.rarity_def_rare', epique: 'collection.rarity_def_epique', legendaire: 'collection.rarity_def_legendaire' };

  /** Contenu de la petite bulle d'une pastille : nom de la rareté, trouvés / total, définition brève. */
  function popoverHtml(rarity, found, total, t, esc) {
    const r = normalize(rarity);
    return `<div class="rar-pop-head has-rar rar-${r}"><span class="rar-dot" aria-hidden="true"></span>`
      + `<strong>${esc(t(i18nKey(r)))}</strong> <span class="rar-pop-count">${esc(t('collection.rarity_pop_count', { found, total }))}</span></div>`
      + `<p class="rar-pop-def">${esc(t(DEF_KEYS[r]))}</p>`;
  }

  /** Libellé accessible d'une carte : « À découvrir — rareté : Rare ». */
  function cardLabel(name, r, t) { return t('collection.rarity_aria', { name, rarity: t(i18nKey(r)) }); }

  const RarityUi = { ORDER, normalize, i18nKey, cardClass, counts, summaryHtml, popoverHtml, cardLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = RarityUi;
  else root.RarityUi = RarityUi;
})(typeof window !== 'undefined' ? window : this);
