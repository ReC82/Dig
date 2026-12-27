/**
 * backNav.js — bouton / geste Retour du téléphone et du navigateur (#196).
 *
 * Un seul gestionnaire d'historique pour tout le jeu : une entrée par niveau RÉELLEMENT ouvert au-dessus de l'écran de
 * minage (vue, sous-écran, fiche, confirmation). Les niveaux sont relus dans l'état du jeu (`setLayers`), jamais
 * mémorisés à part : fermer avec la croix, l'arrière-plan ou Échap retire l'entrée correspondante.
 *
 *  - Retour : ferme le niveau du dessus avec sa propre fonction d'annulation ou de retour (jamais une validation).
 *  - À la racine : aucune entrée ajoutée, Retour quitte donc normalement le jeu ou revient au site précédent.
 *  - Une entrée PAR niveau, et non une seule entrée reposée après chaque retour : Chrome Android saute les entrées
 *    ajoutées sans geste du joueur, deux retours de suite quitteraient le jeu.
 *  - Rien n'est rechargé ni enregistré : la partie continue.
 */
const DigBack = (() => {
  const KEY = 'digNav';
  let _pos = 0;            // rang de l'entrée d'historique courante (0 = racine)
  let _layers = () => [];  // niveaux ouverts, du plus bas au plus haut : [{ id, back() }]
  let _going = null;       // retrait d'entrées demandé par le jeu, popstate attendu (minuterie de secours)
  let _queued = false;
  let _on = false;

  const _rank = () => { const s = history.state; return s && Number.isSafeInteger(s[KEY]) && s[KEY] > 0 ? s[KEY] : 0; };
  function _list() { try { return _layers() || []; } catch (e) { console.error('[retour]', e); return []; } }

  /** Aligne l'historique sur les niveaux ouverts. */
  function _reconcile() {
    if (!_on || _going) return;
    const want = _list().length;
    try {
      while (_pos < want) { history.pushState({ [KEY]: _pos + 1 }, ''); _pos += 1; }
      if (_pos > want) {
        // Secours : sans popstate (navigation refusée), l'état réel est relu ; nouvel essai à la prochaine action
        _going = setTimeout(() => { _going = null; _pos = _rank(); }, 1000);
        history.go(want - _pos);
      }
    } catch (_) { clearTimeout(_going); _going = null; }
  }

  /** À appeler après un changement d'écran ; plusieurs appels dans le même tour n'en font qu'un. */
  function sync() {
    if (!_on || _queued) return;
    _queued = true;
    setTimeout(() => { _queued = false; _reconcile(); }, 0);
  }

  function _onPop() {
    const before = _pos;
    _pos = _rank();
    if (_going) { clearTimeout(_going); _going = null; _reconcile(); return; }   // retrait fait par le jeu : rien à fermer
    // Retour du joueur : un niveau par entrée quittée. « Suivant » (PC) : l'entrée est vide, elle est retirée.
    for (let n = before - _pos; n > 0; n--) {
      const open = _list();
      if (!open.length) break;
      try { open[open.length - 1].back(); } catch (e) { console.error('[retour]', e); break; }
      if (_list().length >= open.length) break;   // niveau qui refuse de se fermer (saisie en cours) : on s'arrête là
    }
    _reconcile();
  }

  function setLayers(fn) { _layers = fn; }

  function init() {
    if (_on) return;
    _on = true;
    _pos = _rank();   // page rechargée depuis un sous-écran : ses anciennes entrées sont retirées
    window.addEventListener('popstate', _onPop);
    window.addEventListener('pageshow', e => { if (e.persisted) { _pos = _rank(); sync(); } });
    // Clic et clavier : les gestionnaires du jeu ont fini quand sync() s'exécute (tour suivant)
    document.addEventListener('click', sync, true);
    document.addEventListener('keyup', sync, true);
    // Ouvertures et fermetures sans geste (réponse du serveur, découverte…) : vues et fenêtres
    const seen = new WeakSet();
    const attrs = new MutationObserver(sync);
    const watch = el => {
      if (el.nodeType !== 1 || seen.has(el) || !el.matches('.view, [role="dialog"]')) return;
      seen.add(el);
      attrs.observe(el, { attributes: true, attributeFilter: ['hidden', 'class'] });
    };
    document.querySelectorAll('.view, body > [role="dialog"]').forEach(watch);
    new MutationObserver(list => {
      for (const m of list) m.addedNodes.forEach(watch);
      sync();
    }).observe(document.body, { childList: true });
    sync();
  }

  return { init, sync, setLayers, _pos: () => _pos };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigBack;
