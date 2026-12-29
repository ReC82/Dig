# Noms des Diglings : originaux, uniques et variés (#243)

Règle permanente du propriétaire du 29/12/2026. Elle complète #206 (noms internationaux) et vaut pour toute nouvelle espèce et tout œuf nommé :
événement, grotte, récompense, parrainage, Œufs cachés, reproduction future. Les noms existants ne changent pas sans GO spécifique.

## Étapes, dans l'ordre
1. **Voir l'existant** : `node scripts/digling-names.js audit` lit le catalogue réel (publiques, masquées, brouillons, anciens noms, autres
   langues, identifiants) et donne les finales déjà trop présentes.
2. **Proposer** des noms qui évoquent l'allure et la biologie de l'espèce, sans décalquer son type.
3. **Contrôler le lot entier** : `node scripts/digling-names.js check Nom1 Nom2 Nom3`.
4. **Chercher à la main**, sans citer Dig dans la requête : créature, personnage, jeu ou marque de même nom ou confondable ; sens fâcheux en
   FR/EN/NL/ES/IT ; nom propre déjà employé dans le jeu (`grep -ri <nom> server public/js`).
   Une recherche sans résultat ne prouve rien : au moindre souvenir d'une marque ou d'un personnage, prendre un autre nom.
5. **Retenir le nom**, puis seulement créer la fiche et les visuels. `generate-visual.js` refuse un nom à revoir.

## Critères
| Critère | Règle | Si non tenu |
|---|---|---|
| Unicité | Différent de tout nom existant, sans tenir compte de la casse, des accents, des espaces et de la ponctuation | Refusé (panel, CI) |
| Proximité | Pas la même prononciation, ni 1 lettre d'écart (2 pour un nom de 7 lettres ou plus), ni le même début avec la même finale | Autre nom, ou `nameException: '<raison>'` dans la fiche |
| Forme | Identique dans toutes les langues, une majuscule puis 3 à 9 lettres, sans accent | Refusé en CI pour une nouvelle fiche, signalé au panel |
| Variété d'un lot | 3 à 6 espèces : au moins 3 finales sonores, un tiers au plus sur la même, initiales variées | Alerte, à corriger ou justifier |
| Ajout seul | Finale portée par moins de 10 % du bestiaire | Alerte, à corriger ou justifier |

Une **finale sonore** est la dernière voyelle prononcée et ce qui la suit : « Karsto » → -o, « Nacrelle » → -el. Des familles comme -en, -yn, -is,
-el, -ark, -um, -ix, -th ou -or sont des pistes, pas une liste à suivre : passer toute une série de -o à -ix referait le même défaut. Varier aussi la
longueur, le rythme et les consonnes.

**Éditions** : plusieurs éditions d'une même espèce portent son nom sans être un doublon. Seules deux espèces distinctes sont comparées.

## Où c'est contrôlé
- `server/diglingNames.js` : calculs communs, sans liste de noms à tenir. `LEGACY_IDS` est figé et ne reçoit jamais de nouvelle espèce.
- Panel → Créatures : avis sous la fiche dès la saisie ; un nom déjà pris est refusé à l'enregistrement, un nom proche est signalé.
- CI : `test/digling-names-243.test.js` contrôle les fiches ajoutées dans le code ; la variété y est une alerte affichée, jamais un échec.

## Confidentialité et rapport
La sortie de l'outil nomme des espèces secrètes et le dépôt est public : elle va dans l'annexe privée du propriétaire, jamais dans un rapport du
dépôt, un commentaire GitHub ou une route joueur. Le rapport du ticket cite en quelques lignes les noms retenus (déjà révélés, ou en annexe
privée), l'unicité, les finales du lot et la vérification multilingue.
