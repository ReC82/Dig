# Ticket #232 : sceaux de maîtrise, compétences apprises

Ticket : [#232, [P1][Diglings] Sceaux de maîtrise](https://github.com/ReC82/Dig/issues/232)

**EN LIGNE — BÊTA RÉELLE (tous)** pour les sceaux, **EN LIGNE — TEST GRATUIT (tous)** pour l'essai rapide. SHA servi : `49f25d4`.

Déjà livré : combats de grotte avec le seul talent natal de chaque Digling (#184) → Cette session : six compétences à trouver dans la mine, à enseigner et à choisir avant le combat.

## Résultat

- **Trouver** : un tirage par bloc ordinaire cassé à la main. Le premier sceau est garanti une fois par compte à 40 m, aussi pour les joueurs déjà plus profonds, à leur prochaine sauvegarde.
- **Découvrir** : une fenêtre à la première trouvaille de chaque sceau, une simple ligne au journal pour les doubles. Sans Digling, elle indique la profondeur du prochain œuf.
- **Enseigner** : depuis la fiche du Digling ou celle du sceau, après confirmation. Un sceau est utilisé, la compétence est acquise pour toujours.
- **Choisir** : talent natal ou compétence apprise, gratuitement, hors combat, expédition et camp. Le choix est figé au début du combat.
- **Combattre** : toujours trois boutons. Le troisième montre la capacité choisie et son effet réel pour ce tour.
- **Doubles** : gardés, enseignés à un autre Digling ou revendus contre des pièces.

| Sceau | Rareté | Effet | Types | Niveau |
|---|---|---|---|---|
| Frappe fissurante | Commun | Coup ×1,5, traverse la carapace, ignore 60 % de la défense, tous les 3 tours | Tous | 1 |
| Voile minéral | Peu commun | Coup ×1,2, dégâts reçus −65 % ce tour, tous les 3 tours | Roche, Terre, Cristal, Glace | 1 |
| Ronce vive | Rare | Coup ×0,8, rend chaque coup reçu pendant 3 tours, tous les 4 tours | Nature, Terre, Eau, Air | 2 |
| Second souffle | Rare | Rend 35 % des PV, une fois par combat | Tous | 3 |
| Élan cristallin | Épique | Coup ×3, prêt au tour 4, tous les 5 tours | Cristal, Feu, Foudre, Glace, Air | 3 |
| Rempart astral | Légendaire | Coup ×1, dégâts reçus −75 % pendant 3 tours, tous les 5 tours | Tous | 4 |

## Barèmes choisis, réglables

Panel → 🥚 Diglings → 🕳️ Grottes → « Sceaux de maîtrise ».

| Rareté | Chance par bloc | À partir de | Revente |
|---|---|---|---|
| Commun | 1,2 % | 20 m | 300 pièces |
| Peu commun | 0,7 % | 60 m | 800 pièces |
| Rare | 0,4 % | 150 m | 2 500 pièces |
| Épique | 0,12 % | 300 m | 8 000 pièces |
| Légendaire | 0,04 % | 450 m | 25 000 pièces |

- Au plus 4 sceaux trouvés par jour.
- **Trouvailles simulées** : de 1,5 sceau par semaine (100 blocs manuels) à 8,9 (400 blocs jusqu'à 700 m). À ce rythme, un épique demande environ 4 semaines et un légendaire environ 17.
- **Pièces simulées** : au plus 10 200 par semaine en revendant tout.
- **Combats simulés** : 7 Diglings, grottes de niveaux 1 et 2. Chaque compétence gagne les 5 étapes. Le résultat reste proche du talent natal ; le Rempart astral fait le mieux, avec jusqu'à 14 points de PV restants en plus.

## Données des joueurs

- Tables ajoutées seulement (`seal_*`). Aucune table existante modifiée.
- Le registre garde l'origine de chaque sceau, pour le futur #244. Une récompense du mode Survie (#245) pourra donner un sceau par la même fonction.
- Aucun changement des œufs, fossiles, coffres ni du classement.

## Vérifications

**Tests locaux** : profil CRITIQUE, 342/342 fichiers, 2681/2681 tests verts en 17 min 01 s (arbre `06c1183ea34a`). Preuve réutilisée sur `develop` et sur la release, au contenu identique. Une première suite complète avait 1 échec : la ligne qui ouvre la fenêtre des œufs avait changé. Je l'ai rétablie, sans toucher au test.

**GitHub Actions** : succès sur le code livré. [Branche `da3bcc0`](https://github.com/ReC82/Dig/actions/runs/52522000017), [develop `49f25d4`](https://github.com/ReC82/Dig/actions/runs/52525521951), [main `49f25d4`](https://github.com/ReC82/Dig/actions/runs/52525922704). L'envoi précédent de la branche, `39d1091`, est [rouge](https://github.com/ReC82/Dig/actions/runs/52519113740) : suite complète 3/4 en échec, sur un code remplacé depuis.

**Version servie** : `1.0.0+49f25d4`

- **Vérifié automatiquement** (`test/seals-232.test.js`, 11 tests) : un tirage par bloc, blocs non éligibles, premier sceau unique et rétroactif, refus sans débit, double envoi, revente, combat figé, coupure du drapeau, isolation de l'essai sur toute la base.
- **Navigateur** (`test/e2e/seals-232.e2e.js`) : 75 contrôles réussis en 320 px FR, 390 px ES et PC EN, sur le code livré. Deux attentes fixes du script, trop courtes, ont été corrigées après la livraison (script seul, 76 tests ciblés verts). Le néerlandais est vérifié par les tests de textes, pas à l'écran.
- **Recette accélérée** : l'essai rapide, joué en 20 s par le script. Données isolées, Digling prêté, adversaire d'entraînement. Il montre la Frappe fissurante, pas les cinq autres.
- **À observer à l'usage** : fréquence réelle des sceaux rares, épiques et légendaires. Second souffle, Élan cristallin et Rempart astral demandent un Digling de niveau 3 ou 4. Aucun joueur n'en avait au début de cette session.

## Déploiement

- Déployé le 29/12/2026 à 14:00 (Bruxelles) : `fdc4949` → `49f25d4`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261229-140017-pre-deploy-49f25d4.sqlite`.
- Copie de la base de production : deux démarrages corrects, `quick_check` = ok.
- Production après déploiement : 321 tables identiques. Les 7 autres sont des réglages, annonces et journaux de démarrage. `quick_check` = ok, les deux domaines répondent 200, aucune erreur au journal.
- Au moment du contrôle, aucun joueur n'avait encore reçu de sceau en production.

Retour arrière : panel → 🧪 Avant-premières → `seals` sur OFF (stock et compétences conservés). Pour le code : le drapeau d'abord, puis `git -C /home/ubuntu/Dig reset --keep fdc4949` et redémarrage de `dig`. La base n'est jamais restaurée.

## Recette UX

- Captures relues : 320 px FR, 390 px ES, PC EN, panel.
- U1–U17 : pas de débordement ni de défilement horizontal, boutons d'au moins 44 px, un seul niveau de texte, aucune étiquette de bêta. Effets en une ligne, raison affichée quand un sceau ne peut pas être appris.
- U13 (visuels) tenu : six illustrations créées, aucun placeholder. Le talent natal garde l'icône de compétence existante.
- U14 (animations) tenu : soin, protection, épines et projectiles ont leur geste, supprimé si le mouvement réduit est demandé. Seul le geste de la Frappe fissurante a été relu à l'image.

## API IA

6 appels `gpt-image-2.5-flare`, 0 échec, un seul essai par image, environ 0,43 USD. Outil : `tools/creatures/generate-seal.js`.

## Annonces

- Changelog : `2026-12-29-sceaux-maitrise` (nouveauté, majeure).
- Onglet Bientôt : rien ajouté, la fonctionnalité est livrée active dans la même session.
- Point « nouveau » : tuile des sceaux dans Collection → Diglings, dès le premier sceau trouvé.
- Drapeaux : `seals` absent → public, `seals_trial` absent → test.

## Test à faire dans le jeu

1. **Essai, environ 1 min** : Collection → Diglings → Sceaux de maîtrise → « Essayer un sceau (1 min) ». Casse le bloc, enseigne le sceau, puis joue un combat avec chaque capacité. Attendu : les deux résultats côte à côte, avec moins de tours pour la Frappe fissurante.
2. **Réel** : casse un bloc à la main et attends la sauvegarde. Attendu : la fenêtre « Nouveau sceau ! ». Enseigne-le depuis la fiche d'un Digling, choisis-le, puis entre dans une grotte.

## Reste

- Échange de sceaux entre joueurs : lot séparé, autorisé dans le principe, non commencé.

## Nettoyage

Dossier de session (25 Mo) et worktree du ticket supprimés en fin de session, worktree de release déjà retiré, copie de la base supprimée. Aucun échec à signaler au moment de la simulation.
