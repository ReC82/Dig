# #297 — Camp, Fonderie et Scierie : une place de plus par niveau, limitées par la Maison

Ticket : https://github.com/ReC82/Dig/issues/297 · Session DIGORCH du 02/01/2027 · Classement : après lancement

## 1. État réel

**EN LIGNE — BÊTA RÉELLE (tous), `c370f1b` (02/01/2027 14:21, heure de Bruxelles) — en attente de recette**

Déjà livré : Camp et Scierie sans niveau, Fonderie à 5 niveaux, toujours un seul travail à la fois → Cette session : ces trois bâtiments ont 10 niveaux, et chaque niveau ajoute un travail en même temps. Aucun bâtiment ne dépasse le niveau de la Maison.

## 2. Essai à faire dans le vrai jeu (téléphone)

1. Village → **Scierie** → **Améliorer au niveau 2** : 20 000 pièces, 10 bois, 20 pierres, 30 min de travaux réels (ta Maison est au niveau 3).
2. À la fin des travaux, la Scierie montre **deux postes**. Lance une planche dans le premier (2 bois, 10 min) ; le second est proposé aussitôt : lance-en deux.
3. Touche un poste : son temps restant et l'Autel du bois s'affichent. L'autel n'accélère **que ce poste**.
4. Quand les deux sont prêts : **Tout récupérer (2)**, ou un poste à la fois.
5. Facultatif : même chose au **Camp** (« Choisir plusieurs Diglings ») et à la **Fonderie** (un métal différent par ligne).
6. Village → **Puits** : « Maison niveau 4 requise » s'affiche, avec un bouton vers la Maison.

Un seul bâtiment s'améliore à la fois, comme avant.

## 3. Chiffres retenus

Camp
| Niveau | Places | Pièces | Matériaux | Travaux | Par jour : 3 visites / toutes les 30 min | Cumul pièces |
|--:|--:|--:|---|---|---|--:|
| 1 | 1 | 0 | — | — | 3 séances longues au plus | 0 |
| 2 | 2 | 20 000 | 10 bois, 15 gres | 30 min | 6 séances longues au plus | 20 000 |
| 3 | 3 | 100 000 | 12 bois, 20 gres, 3 quartz | 1 h | 9 séances longues au plus | 120 000 |
| 4 | 4 | 400 000 | 15 bois, 10 granite, 4 minerai_or | 2 h | 12 séances longues au plus | 520 000 |
| 5 | 5 | 1 000 000 | 18 bois, 30 gres, 6 quartz | 4 h | 15 séances longues au plus | 1 520 000 |
| 6 | 6 | 1 500 000 | 20 bois, 12 granite, 4 minerai_argent | 6 h | 18 séances longues au plus | 3 020 000 |
| 7 | 7 | 2 200 000 | 24 bois, 40 gres, 8 minerai_or | 8 h | 21 séances longues au plus | 5 220 000 |
| 8 | 8 | 3 200 000 | 28 bois, 15 granite, 10 quartz | 10 h | 24 séances longues au plus | 8 420 000 |
| 9 | 9 | 4 400 000 | 32 bois, 50 gres, 8 obsidienne | 12 h | 27 séances longues au plus | 12 820 000 |
| 10 | 10 | 6 000 000 | 36 bois, 20 granite, 10 minerai_or, 8 minerai_argent | 16 h | 30 séances longues au plus | 18 820 000 |

Fonderie
| Niveau | Places | Pièces | Matériaux | Travaux | Par jour : 3 visites / toutes les 30 min | Cumul pièces |
|--:|--:|--:|---|---|---|--:|
| 1 | 1 | 0 | — | — | 15 / 96 lingots (stock 5) | 0 |
| 2 | 2 | 20 000 | 10 granite, 15 charbon | 30 min | 60 / 192 lingots (stock 20) | 20 000 |
| 3 | 3 | 60 000 | 15 granite, 10 minerai_fer | 1 h | 90 / 288 lingots (stock 30) | 80 000 |
| 4 | 4 | 150 000 | 25 charbon, 20 minerai_fer | 2 h | 120 / 384 lingots (stock 40) | 230 000 |
| 5 | 5 | 350 000 | 30 minerai_fer, 5 minerai_or | 4 h | 150 / 600 lingots (stock 50) | 580 000 |
| 6 | 6 | 1 800 000 | 40 gres, 8 minerai_or | 6 h | 180 / 720 lingots (stock 60) | 2 380 000 |
| 7 | 7 | 2 600 000 | 15 granite, 10 quartz | 8 h | 210 / 840 lingots (stock 70) | 4 980 000 |
| 8 | 8 | 3 600 000 | 50 gres, 6 minerai_argent | 10 h | 240 / 960 lingots (stock 80) | 8 580 000 |
| 9 | 9 | 4 800 000 | 20 granite, 10 obsidienne | 12 h | 270 / 1080 lingots (stock 90) | 13 380 000 |
| 10 | 10 | 6 500 000 | 60 gres, 15 minerai_or, 8 minerai_argent | 16 h | 300 / 1200 lingots (stock 100) | 19 880 000 |

Scierie
| Niveau | Places | Pièces | Matériaux | Travaux | Par jour : 3 visites / toutes les 30 min | Cumul pièces |
|--:|--:|--:|---|---|---|--:|
| 1 | 1 | 0 | — | — | 15 / 120 planches (240 bois au plus) | 0 |
| 2 | 2 | 20 000 | 10 bois, 20 pierre | 30 min | 30 / 240 planches (480 bois au plus) | 20 000 |
| 3 | 3 | 90 000 | 16 bois, 20 gres | 1 h | 45 / 360 planches (720 bois au plus) | 110 000 |
| 4 | 4 | 350 000 | 22 bois, 25 gres, 3 minerai_or | 2 h | 60 / 480 planches (960 bois au plus) | 460 000 |
| 5 | 5 | 900 000 | 28 bois, 12 granite, 5 quartz | 4 h | 75 / 600 planches (1200 bois au plus) | 1 360 000 |
| 6 | 6 | 1 400 000 | 34 bois, 35 gres, 6 minerai_or | 6 h | 90 / 720 planches (1440 bois au plus) | 2 760 000 |
| 7 | 7 | 2 000 000 | 40 bois, 15 granite, 4 minerai_argent | 8 h | 105 / 840 planches (1680 bois au plus) | 4 760 000 |
| 8 | 8 | 3 000 000 | 46 bois, 45 gres, 10 quartz | 10 h | 120 / 960 planches (1920 bois au plus) | 7 760 000 |
| 9 | 9 | 4 000 000 | 52 bois, 18 granite, 8 obsidienne | 12 h | 135 / 1080 planches (2160 bois au plus) | 11 760 000 |
| 10 | 10 | 5 500 000 | 60 bois, 60 gres, 10 minerai_or, 6 minerai_argent | 16 h | 150 / 1200 planches (2400 bois au plus) | 17 260 000 |

Recettes inchangées — fer : 15 min et 3 minerai_fer, 1 charbon par lingot ; planche : 10 min et 2 bois.

- Les colonnes « par jour » sont des plafonds, jamais un gain automatique : chaque lot est payé au départ.
- **Coûts des niveaux 2 à 5 de la Fonderie : inchangés** ce soir. Au 04/01, la hausse déjà décidée (#276) s'applique : 120 000, 450 000 et 1 200 000 pièces pour les niveaux 3, 4 et 5.
- **Pourquoi ces prix** : niveau 2 au prix de l'Incubateur, donc accessible ; ensuite surtout des pièces, et des matériaux qui s'accumulent. Ni planche ni lingot, pour ne jamais devoir produire dans le bâtiment qu'on améliore.
- **Matières et XP par unité : inchangées.** Un lingot de fer coûte toujours 3 minerais et 1 charbon, une planche 2 bois et 10 min, une séance d'une heure 500 pièces et 10 XP.
- **Fonderie** : le gain de temps par lingot reste plafonné à 3 min, comme au niveau 5. Les niveaux 6 à 10 n'ajoutent que des lignes et du stock. Ce qui limite, c'est le minerai.
- **Régler** : panel → Mon village → Niveaux (coût, travaux, places, stock) ; la règle de la Maison se coupe dans Réglages.

## 4. Ce qui a changé

- **Règle de la Maison** : vérifiée par le serveur au moment de payer, pour tous les bâtiments à niveaux. Une Maison en travaux compte pour son niveau actuel. Rien ne s'améliore tout seul.
- **Niveaux déjà acquis** : gardés, avec leurs effets et leurs travaux en cours. Seule l'amélioration suivante attend la Maison.
- **Camp** : une séance par place, lancée seule ou pour plusieurs Diglings libres. Coût et XP normaux pour chacun, historique d'XP inchangé.
- **Fonderie** : chaque ligne a son métal et ses heures. Les lingots vont dans un stock commun : 5 au niveau 1, puis 10 par ligne. Stock plein : les lignes attendent sans rien perdre. On peut reprendre un seul métal.
- **Scierie** : un lot de 5 planches au plus, ou une carriole, par poste. Le four à charbon garde sa propre file.
- **Migration** : colonne ajoutée, aucune ligne réécrite. Le travail en cours devient la place 1, avec les mêmes heures.
- Fichiers : `server/workSlots.js` (commun), `server/smeltQueue.js`, `server/smelting.js`, `server/training.js`, `server/sawmill.js`, `server/altars.js`, `server/village.js`, `public/js/workSlots.js`, `public/js/village.js`.

### Exceptions à la règle « un effet par niveau » et reste pour #298

| Bâtiment | Niveaux | Règle de la Maison | Suite |
|---|---|---|---|
| Camp, Fonderie, Scierie | 10 | oui | fait ici |
| Forge, Incubateur, Puits, Sanctuaire, Ferme | 5 | oui | #298 : suite utile ou plafond assumé (Puits : 5 seaux) |
| Artisanat, Maroquinerie | 3 | oui | #298 |
| Alchimie, Composteur, Arcanes, Pharmacie, Mécanique, Autel du bois | aucun | sans objet | #298 |
| Citerne | aucun | sans objet | #237 |
| Décorations, statues, Entrepôt, Atelier, Champ | aucun | sans objet | aucun effet à inventer |

Les améliorations par matériau de la Forge (puissance, rendement) ne sont pas des niveaux de bâtiment : elles gardent leurs propres limites.

## 5. Vérifications

- **Tests locaux** : profil CRITIQUE, 412/412 fichiers, 3320/3320 verts, 23 min 21 s (arbre `fd2a851e8478`). Preuve réutilisée pour `develop` et la release, contenu identique. Un premier passage avait montré 5 échecs d'une même cause (minuterie du village dépendante d'un script pas encore chargé) : corrigée, puis suite complète relancée sur le nouveau contenu.
- **GitHub Actions** : branche [success](https://github.com/ReC82/Dig/actions/runs/53299965879), `develop` [success](https://github.com/ReC82/Dig/actions/runs/53302923949), `main` [success](https://github.com/ReC82/Dig/actions/runs/53303195439).
- **Nouveaux tests** `test/building-levels-297.test.js` (15) : niveaux 1, 2, 3 et 10 des trois bâtiments, refus du niveau au-dessus de la Maison sans débit, Maison en travaux, niveaux acquis, deux appareils et double envoi, stock plein, un seul poste accéléré, niveau qui change pendant une production, migration.
- **Navigateur** (serveur de test, attentes avancées) : `test/e2e/building-levels-297.e2e.js`, 0 échec en 320 FR, 320 NL, 390 ES, PC EN et au panel.
- **Copie de la production** : empreintes identiques, lots en cours inchangés (une planche et une fonte), et bascule de prix du 04/01 essayée avec succès.
- **Non vérifié** : téléphone réel, et de vraies attentes en production.

## 6. Déploiement

- SHA déployé et servi : `c370f1b` sur les deux domaines (200), journal sans erreur, `quick_check` ok. Page d'accueil chargée en 390 et 1280 px sans erreur de script (sans compte connecté).
- Copie de la base avant déploiement, deux démarrages : comptes, parties, classements, inventaires, bâtiments et travaux en cours identiques.
- Après mise en ligne : seule différence, la sauvegarde automatique d'un joueur connecté. La planche en cours garde son heure de fin (place 1).
- Sauvegarde vérifiée : `dig-20270102-142152-pre-deploy-c370f1b.sqlite`. Version précédente : `8f09727`.

**Retour arrière** : d'abord le panel (places à 1, règle de la Maison décochée). Revenir au code précédent reste possible sans perte, mais l'ancien code ne saurait plus enregistrer les niveaux de la Fonderie : la hausse du 04/01 échouerait. Après cette date, corriger plutôt que revenir.

## 7. Recette UX

- U2, U15, U16 tenus : actions visibles sans défiler (jusqu'à 3 places à 320 px), aucun défilement horizontal, cibles de 44 px au moins. Au niveau 10, les dix cases prennent plusieurs rangées à 320 px : il faut défiler un peu pour atteindre le bouton.
- Au niveau 1, les écrans ne changent presque pas : aucune case affichée.
- Défauts trouvés sur les captures et corrigés : temps trop long dans les cases, nom des pièces coupé à 320 px, bouton de la Scierie sous le premier écran à 320 px.
- U13 : images existantes, aucun placeholder. U14 : animations déjà en place (fourneau, récupération), aucune nouvelle. Français, anglais, néerlandais, espagnol et italien.

## 8. API IA

Aucun appel IA.

## 9. Annonces et drapeaux

- Changelog joueur : `2027-01-02-batiments-emplacements` (nouveauté). Bientôt : aucune annonce n'existait, la fonction est livrée active.
- Point « nouveau » : aucun, ce ne sont pas de nouvelles zones.
- Drapeaux : aucun changé. Audit : 101 lignes, 1 restreinte (exception documentée), 0 à examiner.

## 10. Choix faits seul

- **Forge comprise** dans la règle de la Maison, mais pas ses améliorations par matériau.
- **Stock de la Fonderie** relevé dès le niveau 2 (8 → 20), sinon deux lignes se bloqueraient l'une l'autre.
- **Un travail fini garde sa place** jusqu'à la récupération, au Camp et à la Scierie.

## 11. Décisions demandées

Aucune décision utilisateur nécessaire.

## 12. Reste à réaliser

Rien dans ce ticket. Les autres bâtiments sont prévus dans #298.

## 13. Nettoyage

**Nettoyage fin de ticket #297** : 5 élément(s) supprimé(s) (910.7 Mo) · libre 16.80 Go → 17.68 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-297-fGOgFJ (21.3 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-297/server/data/test-trial-hub-269-1408765.sqlite (968 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-297/server/data/test-trial-hub-269-1422750.sqlite (968 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-c370f1b (443.7 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-297 (443.7 Mo)
