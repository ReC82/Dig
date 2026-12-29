# Ticket #251 — [P1][Épreuves] Les Galeries oubliées

https://github.com/ReC82/Dig/issues/251

**EN LIGNE — BÊTA RÉELLE (tous)**, essai **EN LIGNE — TEST GRATUIT (tous)** — SHA servi `e15e126`.

Déjà livré : trois épreuves et les salles enfouies qui y mènent (#159, #245, #246, #249) → Cette session : une quatrième épreuve, un puzzle de chemin en six niveaux avec une galerie par jour.

## 1. État réel

Déployé en production (SHA `e15e126e4307382851beeddba87e23bb8cdb49e2`), en attente de recette. Classement : **après lancement**.

## 2. Ce que voit le joueur

- Écran Dig → « Épreuves » → « Les Galeries oubliées ».
- On guide le mineur de l'entrée à la sortie, case par case. Il faut allumer les balises dans l'ordre et arriver en un nombre exact de pas. Une case ne se traverse qu'une fois, sans diagonale. Les rochers bloquent ; une passerelle se traverse tout droit.
- Aucun chrono, aucune limite d'essais. « Annuler », « Recommencer » et « Indice » sont toujours là.
- Chaque refus dit pourquoi : rocher, case déjà prise, balise dans le mauvais ordre, pas épuisés, sortie atteinte trop tôt.
- L'indice barre une mauvaise case ou montre où revenir. Il ne donne jamais la bonne case.
- La partie en cours est gardée et se reprend sur un autre appareil.
- Une nouvelle salle enfouie, la « Galerie des balises », peut aussi y mener. La progression et les gains sont les mêmes par les deux chemins.

## 3. Récompenses choisies (réglables : panel → 🧩 Épreuves → Les Galeries oubliées)

| Galerie | Grille | Pas | Récompense, une seule fois |
|---|---|---|---|
| Niveau 1 | 3 × 3 | 4 | 2 bois, 5 pierre |
| Niveau 2 | 3 × 3 | 5 | 3 bois, 2 herbes |
| Niveau 3 | 4 × 4 | 9 | 4 bois, 3 charbon, 1 herbe |
| Niveau 4 | 4 × 4 | 11 | 5 bois, 10 pierre, 1 roseau |
| Niveau 5 | 5 × 5 | 15 | 6 bois, 5 charbon, 2 herbes |
| Niveau 6 | 5 × 5 | 19 | 8 bois, 2 roseaux, 1 rune (5 bois en plus si le joueur ne peut pas encore utiliser de rune) |
| Du jour | selon le jour | selon le jour | 2 bois, 1 herbe |

Même ordre de grandeur que la Résonance des filons. Jamais d'XP, de gemmes, de fragments ni d'œufs. Rejouer un niveau est libre mais ne rapporte rien de plus. Les niveaux s'ouvrent l'un après l'autre ; la galerie du jour est accessible tout de suite.

## 4. Technique

- `public/js/galleryRules.js` : règles uniques, partagées par l'écran et le serveur. Le serveur rejoue le chemin complet avant de payer.
- `server/galleryLogic.js` : solveur, indice et générateur. Chaque grille a **un seul** chemin gagnant.
- Galerie du jour : tirée de la date (Bruxelles), identique pour tous, figée en base. Trois grilles de secours si le générateur échoue.
- `server/logicGame.js` et `public/js/logicGame.js` : socle commun aux puzzles, extrait de la Résonance des filons, qui l'utilise maintenant aussi. Un prochain puzzle n'apporte que ses règles et son plateau.
- Tables ajoutées : `gallery_settings`, `gallery_daily`, `gallery_drafts`, `gallery_solves`. Aucune table existante modifiée.
- Le navigateur ne reçoit jamais le chemin gagnant. Le panel l'affiche, pour contrôle.
- #260 (une partie gratuite par jour, puis en gemmes) : pas encore disponible, donc non branché. Le comptage se fera à un seul endroit, dans le socle commun, pour l'accès direct comme pour les salles.

## 5. Vérifications

- **Vérifié automatiquement** : 17 tests de règles (`test/galleries-251.test.js`) : chemin unique confirmé par un second calcul indépendant, 366 jours de galeries, chemins faux refusés, récompense unique, appareil en retard, essai sans aucune donnée réelle, cinq langues complètes.
- **Navigateur réel (Chromium)** : Galeries 121/121 en 320 FR, 390 NL et PC EN, panel compris. Filons 120/120 après l'extraction du socle. Salles 83/83.
- **Tests locaux** : profil CRITIQUE, suite complète 2807/2807 (355 fichiers sur 355, 18 min 42 s, HOME isolé, arbre `70d23180e913`), exécutée une fois sur la branche ; preuve réutilisée pour `develop` et la release (même arbre).
- **GitHub Actions** : branche `748ce2a` : success, suite complète en 4 parts ([run](https://github.com/ReC82/Dig/actions/runs/52610193570)). `develop` `e15e126` ([run](https://github.com/ReC82/Dig/actions/runs/52613474577)) et `main` `e15e126` ([run](https://github.com/ReC82/Dig/actions/runs/52613877356)) : success.
- **Version servie** : `1.0.0+e15e126` sur les deux domaines, page d'accueil 200.
- **Non vérifié** : téléphone réel ; difficulté ressentie par de vrais joueurs.

Le parcours automatique des Salles échouait par moments. Causes : il ne reconnaissait ni la fenêtre d'une caisse trouvée en minant, ni celle des nouveautés. Le défaut était dans le test, pas dans le jeu ; il est corrigé.

## 6. Déploiement

Mis en service le 29/12/2026 à 22:06 (Bruxelles) par `scripts/deploy.sh`, depuis `bd2f969`. Essai préalable sur une copie de la base réelle : démarrage sain, empreintes des 6 tables joueurs identiques ; copie supprimée. Sauvegarde vérifiée avant mise en service : `dig-20261229-220642-pre-deploy-e15e126.sqlite`. Après : empreintes identiques à la sauvegarde, `quick_check` ok, aucune erreur au journal. Les deux ouvertures (`issue251-…`) sont appliquées une seule fois ; un OFF du panel ne sera pas rejoué.

Retour arrière : panel → 🧪 Accès aux fonctions → `galleries` sur OFF (progression conservée), puis si besoin code précédent `bd2f969`. L'ancien code ignore les nouvelles tables.

Drapeaux : `galleries` absent → public ; `galleries_trial` absent → test. Audit : 68 lignes, 0 restreinte, 0 à examiner.

## 7. Essai à faire (1 à 2 min)

1. Recharger → Profil → Paramètres → Bêta → « Essayer Les Galeries oubliées ».
2. Toucher les cases claires : allumer la balise, puis rejoindre la sortie avec le nombre de pas exact.
3. Essayer aussi la sortie trop tôt, puis « Indice ».

Attendu : un message clair à chaque erreur, puis « Sortie trouvée ! ». Rien n'est gagné ni dépensé. Deux grilles, données d'essai isolées, remise à zéro possible.

Pour de vrai : Dig → Épreuves → Les Galeries oubliées → Niveau 1 (4 pas, moins d'une minute). Attendu : 2 bois et 5 pierre dans l'inventaire, niveau 2 ouvert.

## 8. Recette UX

U2, U13, U14, U15, U16 et U17 tenus : pas de mot « bêta » dans les écrans, éléments illustrés, retour visuel à chaque pas (réduit si l'appareil le demande), aucun défilement horizontal, plateau et boutons visibles sans défiler en 320 × 640, clavier et lecteur d'écran pris en charge, essai sous 3 min. L'entrée de l'essai est seulement dans Paramètres → Bêta. Aucun placeholder restant. Captures, sans chemin complet : `docs/claude-reports/ticket-251/`.

## 9. API IA

6 images créées (carte, mineur, rocher, entrée, sortie, passerelle), 7 appels `gpt-image-2.5-flare`, aucun échec, environ 0,50 USD. La passerelle a été refaite une fois : la première ressemblait à une trappe. Les cristaux de la Résonance des filons servent de balises.

## 10. Annonces

- Changelog : `2026-12-29-galeries-oubliees` (nouveauté).
- Bientôt : aucune annonce n'existait, livraison directe.
- Point « nouveau » (#164) : ajouté pour la nouvelle épreuve.

## 11. Choix faits seul

- Barème ci-dessus, modifiable dans le panel.
- Un indice qui écarte une erreur plutôt que de montrer le chemin.
- Galerie du jour ouverte sans niveau préalable.
- Un seul socle pour les deux puzzles, plutôt qu'une copie.

## 12. Décisions demandées

Aucune décision utilisateur nécessaire.

## 13. Reste

Observer la difficulté à l'usage. Parties en gemmes : #260.

## 14. Nettoyage

**Nettoyage fin de ticket #251** : 3 élément(s) supprimé(s) (386.1 Mo) · libre 19.47 Go → 19.84 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-251-xVdbLc (32.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-251/server/data/test-251.sqlite (9.5 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-e15e126 (344.2 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-251 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Mes scripts temporaires à la racine de `/tmp` et la copie de la base ont aussi été supprimés. Le worktree du ticket est retiré juste après l'intégration de ce rapport.
