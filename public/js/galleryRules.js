/**
 * galleryRules.js — « Les Galeries oubliées » (#251) : règles du parcours, écrites une seule fois pour l'écran et pour le serveur (server/galleryLogic.js).
 *
 * GRILLE { size, start, end, rocks: [case], beacons: [case, dans l'ordre], bridges: [case], steps } ; case = ligne × taille + colonne.
 * CHEMIN : liste de cases, l'entrée comprise. Un pas = une case voisine (jamais en diagonale), libre, jamais déjà traversée. Une balise ne se prend qu'à son
 * tour, une passerelle se traverse tout droit, la sortie termine le chemin. Réussi : sur la sortie, toutes les balises prises, exactement `steps` pas.
 */
const DigGalleryRules = (() => {
  'use strict';
  const near = (n, a, b) => (Math.abs(a - b) === n) || (Math.abs(a - b) === 1 && Math.floor(a / n) === Math.floor(b / n));
  const around = (n, i) => [i - n, i % n < n - 1 ? i + 1 : -1, i + n, i % n ? i - 1 : -1].filter(x => x >= 0 && x < n * n);
  const lit = (p, path) => p.beacons.filter(b => path.includes(b)).length;

  /** Pourquoi ce pas est refusé ; null = permis. */
  function refusal(p, path, to) {
    const n = p.size, at = path[path.length - 1];
    if (path.includes(to)) return 'seen';
    if (p.rocks.includes(to)) return 'rock';
    if (at === p.end) return 'ended';
    if (!near(n, at, to)) return 'far';
    if (path.length > p.steps) return 'spent';
    if (p.bridges.includes(at) && path.length > 1 && to - at !== at - path[path.length - 2]) return 'bridge';
    const b = p.beacons.indexOf(to);
    return b >= 0 && b !== lit(p, path) ? 'order' : null;
  }
  const moves = (p, path) => around(p.size, path[path.length - 1]).filter(x => !refusal(p, path, x));
  /** Où en est le chemin. `stuck` : plus aucun pas permis avant la sortie. */
  function state(p, path) {
    const steps = path.length - 1, beacons = lit(p, path), atEnd = path[path.length - 1] === p.end, solved = atEnd && steps === p.steps && beacons === p.beacons.length;
    return { steps, beacons, atEnd, solved, stuck: !atEnd && !moves(p, path).length, stepsLeft: p.steps - steps, beaconsLeft: p.beacons.length - beacons };
  }
  /** Chemin permis de bout en bout, fini ou non. */
  function legal(p, path) {
    if (!path.length || path[0] !== p.start) return false;
    for (let i = 1; i < path.length; i++) if (!Number.isInteger(path[i]) || path[i] < 0 || path[i] >= p.size ** 2 || refusal(p, path.slice(0, i), path[i])) return false;
    return true;
  }
  /** Écriture courte d'un chemin : un caractère par case. */
  const text = path => path.map(i => i.toString(36)).join(''), parse = s => [...String(s)].map(ch => parseInt(ch, 36));
  return { near, around, lit, refusal, moves, state, legal, text, parse };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DigGalleryRules;
