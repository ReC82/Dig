# Ticket #243 — Noms des Diglings originaux, uniques et variés

**Statut : EN LIGNE, rien à essayer — d7f537e. Aucun changement de jeu : convention, outils et contrôle du panel admin.**

- Ticket : [#243](https://github.com/ReC82/Dig/issues/243), P1. Classement : **après lancement** (qualité des prochains lots).
- Déjà livré : règle « noms internationaux » (#206), sans contrôle ni règle de variété. → Cette session : règle permanente de variété et
  d'unicité, outil de contrôle, alerte au panel, garde-fou en CI et avant toute image payée.
- Branche `feature/243-noms-diglings` · SHA `develop` : `d7f537eb69b8b3a9f6567072c5f0866f089b4187` · SHA servi : `d7f537e`.
- Pas de test en jeu : aucun changement visible par les joueurs.

## Audit du bestiaire réel (29/12/2026)
Lecture seule de la base réelle, espèces masquées et brouillons compris. Le détail nominatif est dans l'annexe privée jointe à l'e-mail : ce
dépôt est public.

| Mesure | Résultat |
|---|---|
| Espèces | 48 |
| Finale sonore -o | **34 sur 48 (71 %)** |
| Finale -ik | 5 (10 %) |
| Autres finales (-in, -or, -al, -el, -ir, -is, -ol) | 9 au total, 1 ou 2 chacune |
| Finales écrites les plus fréquentes | -lo 14, -to 6, -ik 5, -ro 4 |
| Longueur | 6 lettres pour 25 noms, de 5 à 9 en tout |
| Initiales | variées : 5 noms au plus sur la même |
| Doublons entre espèces | **0** |
| Noms trop proches | 1 paire (2 lettres d'écart), conservée |
| Noms différents selon la langue | 4 anciens noms, conservés |

**Pour les prochains lots** : éviter -o et -ik, qui portent déjà 81 % des noms, et les noms de 6 lettres en série. Presque toutes les autres
finales sont libres.

## Ce qui change
- **Règle durable** : `CLAUDE.md` (section #206 complétée) et guide `docs/DIGLING-NAMES.md` (étapes, critères, confidentialité), cités par
  `docs/AI-API-POLICY.md` et `docs/CREATURE-ANIMATION.md`.
- **Outil** : `node scripts/digling-names.js audit` et `… check Nom1 Nom2`, en lecture seule sur le catalogue réel. Aucune liste de noms à tenir.
- **Panel → Diglings → Espèces** : l'avis s'affiche sous la fiche dès que la saisie est quittée. Un nom déjà pris est refusé à l'enregistrement ;
  un nom proche ou une finale dominante est signalé sans bloquer.
- **Visuels** : `tools/creatures/generate-visual.js` s'arrête avant l'appel payant si le nom d'une nouvelle espèce est à revoir.
- **CI** : toute espèce ajoutée dans le code doit avoir un nom unique, identique dans toutes les langues et assez différent des autres, sauf raison
  écrite. La diversité des finales y est une alerte affichée, jamais un échec.

## Exemple : doublon contre éditions
- « Kar-stó » proposé pour une **autre** espèce : refusé, c'est le nom de Karsto une fois l'accent et le tiret retirés.
- Deux **éditions** de Karsto : acceptées, c'est la même espèce.
- « Sleetoh » : enregistré avec une alerte, même prononciation que Sleeto.

## Exemples de noms libres
Non réservés, aucune espèce créée. L'outil ne trouve ni doublon ni nom proche, et la recherche web du 29/12 ne trouve ni créature, ni jeu, ni
marque de ce nom : **Quendark**, **Tovelm**, **Hoddrum**, **Velquis** (ce dernier est un pseudonyme GitHub). À revérifier au moment de les utiliser.
Écartés : Skarnith, créature d'une gamme de figurines ; Fendrix, marque de vaccin de mémoire, que la recherche n'a pas signalée.

## Vérifications
- **Tests locaux** : profil CRITIQUE (`server/creatures.js`), 344 fichiers sur 344, **2700/2700 verts** en 18 min 23 s, arbre `f0690ef604f1`. Preuve
  réutilisée pour `develop` et la version livrée, de contenu identique. 6 tests ajoutés.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52536040426), suite complète, success ·
  [develop](https://github.com/ReC82/Dig/actions/runs/52539455488) success (preuve réutilisée) · [main](https://github.com/ReC82/Dig/actions/runs/52539460302) success (preuve réutilisée).
- **Version servie** : `1.0.0+d7f537e` sur les deux domaines.
- Panel essayé dans un navigateur à 320, 390 et 1280 px sur un serveur de test : avis, refus, aucun débordement, aucune erreur. Route refusée sans
  session admin (401).
- Non vérifié : la proximité sonore est une approximation ; l'oreille humaine et la recherche web restent nécessaires. L'arrêt de
  `generate-visual.js` n'a pas été exécuté, faute de nouvelle espèce et pour n'engager aucun appel payant.

## Données des joueurs et déploiement
- Déployé le 29/12/2026 à 15:17. Aucune migration, aucun réglage changé. Démarrage sur copie de la base : 11 tables identiques, dont les 48 espèces
  et leurs éditions.
- Sauvegarde vérifiée : `dig-20261229-151728-pre-deploy-d7f537e.sqlite`. Après déploiement : base saine, aucune erreur au journal, espèces, éditions,
  œufs et créatures identiques. Seule une partie en cours a progressé (+1 bloc), aucune ligne perdue.
- Retour arrière : code `c8b240c`, sans effet sur les données.

## Choix faits seul
- **Refus** pour un nom identique, **alerte** pour un nom proche : l'unicité est stricte dans le ticket, la proximité demande un avis humain.
- Un nom déjà en place n'est jamais recontrôlé à l'enregistrement : les 48 fiches restent modifiables.
- Seuil « finale dominante » à 10 % du bestiaire ; un tiers au plus par finale dans un lot. Modifiable dans `server/diglingNames.js`.
- Les noms retirés ou propres à une langue comptent comme pris.

## Sections obligatoires
- **API IA** : aucun appel IA payant, aucune image.
- **Recette UX** : écran admin seulement, sans écran joueur modifié.
- **Changelog joueur** : aucun (convention interne et contrôle admin). **Bientôt** : aucune annonce, rien à venir pour les joueurs.
- **Drapeaux** : aucun changé.
- **Nettoyage** : base de test, dossier de session et worktrees de ce ticket supprimés en fin de session.

## Décisions demandées
Aucune décision utilisateur nécessaire. Les noms existants, dont la paire proche, restent tels quels sans GO spécifique.

## Reste à réaliser
Rien dans ce ticket. La règle s'appliquera au premier prochain lot de Diglings.
