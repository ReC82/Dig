# #279 — Climats du jour, maladies et Pharmacie des Diglings

Ticket : [#279 — [P2][Village/Diglings] Climats quotidiens, résistance aux maladies et pharmacie de soins](https://github.com/ReC82/Dig/issues/279)

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, essai **EN LIGNE — TEST GRATUIT (tous)**. Version servie : `5448808` (31/12/2026, 10:27, heure de Bruxelles).

Déjà livré : l'exploration des Diglings, le bilan de retour et les ateliers du village → Cette session : un climat différent chaque jour, une maladie bénigne possible au retour et une Pharmacie pour la soigner.

Classement : **Après lancement**.

## Ce qui change pour les joueurs

- **Climat du jour** : le même pour tous, changé à minuit (heure de Bruxelles). Il fragilise un seul type de Digling. On le voit dans Exploration, Mes Diglings, Quotidien et la Pharmacie ; un appui montre l'explication, le climat de demain et le temps restant.
- **Risque** : un Digling du type fragile peut rentrer malade d'une récolte ordinaire ou d'une découverte. Le pourcentage est affiché avant l'envoi, dans la liste et au-dessus du bouton. Les autres types ne risquent rien.
- **Rien n'est perdu** : butin, graines, XP et énergie sont identiques, malade ou non.
- **Pendant la maladie** : pas de nouvelle récolte, découverte, grotte, survie ni entraînement. Une activité déjà lancée va à son terme.
- **Guérison** : seule en 2 h, même hors ligne, ou aussitôt avec le bon remède. Aucune contagion, une maladie au plus par Digling et par jour.
- **Nouveaux joueurs** : les trois premières sorties du compte sont sans risque.
- **Résistance aux maladies** : visible sur la fiche, avec son détail (espèce, individu, niveau). La rareté n'y entre pas.
- **Pharmacie** : petit bâtiment du village. Un remède à la fois, préparable d'avance, trois remèdes pour neuf maladies.
- **Sans effet** sur les blocs, les pièces, le classement, les cultures, les œufs, les épreuves et les sorties d'événement.

| Climat | Type fragile | Remède |
|---|---|---|
| Fournaise du noyau | Glace | Baume tempéré |
| Gel des cavernes | Feu | Baume tempéré |
| Brouillard conducteur | Foudre | Baume tempéré |
| Cendres du crépuscule | Nature | Sirop de rosée |
| Sécheresse des filons | Eau | Sirop de rosée |
| Calme des abysses | Air | Sirop de rosée |
| Marée des profondeurs | Terre | Onguent de pierre |
| Brumes corrosives | Roche | Onguent de pierre |
| Frémissement tectonique | Cristal | Onguent de pierre |

## Barème de départ (réversible)

| Réglage | Valeur | Raison |
|---|---|---|
| Risque de base | 6 % × (1 − résistance / 100) | Demandé par le ticket |
| Résistance | 9 à 18 selon le profil, 0 à 6 selon l'espèce, ± 3 par individu, + 1 par niveau, 40 au plus | Fourchette 0 à 40 du ticket ; aucun avantage de rareté |
| Guérison seule | 2 h | Demandée par le ticket |
| Premières sorties protégées | 3 | Demandées par le ticket |
| Pharmacie | 2 500 pièces, 6 bois, 15 pierre | Petit bâtiment, ressources ordinaires |
| Baume tempéré | 2 herbes + 2 argile, 10 min | Milieu de la fourchette de 5 à 15 min |
| Sirop de rosée | 2 roseaux + 2 charbon, 10 min | Idem |
| Onguent de pierre | 2 baies + 3 argile, 10 min | Idem |
| Stock | 5 de chaque remède | Prévoir sans accumuler |

**Où changer** : panel → Diglings → Climats et Pharmacie (risque, durée, résistances, calendrier à partir de demain, types fragiles, recettes). Le coût du bâtiment est dans l'onglet Bâtiments. Le panel refuse graine, ressource exclusive, gemme et monnaie dans une recette.

**Arrêt d'urgence** : décocher « Risque de maladie actif » guérit tous les malades aussitôt et garde les remèdes. Le drapeau `climates` sur OFF retire en plus le climat et la Pharmacie des écrans, sans effacer les stocks.

**Simulation** (`node tools/balance/climate-279-sim.js`, 90 jours, niveau 1) :

| Joueur | Diglings | Malades par jour | Un Digling malade tous les | Sorties perdues sans aucun soin |
|---|---|---|---|---|
| 3 visites par jour | 1 | 0,01 | 90 jours | 0 % |
| 3 visites par jour | 5 | 0,08 | 64 jours | 0 % |
| 3 visites par jour | 20 | 0,28 | 72 jours | 0 % |
| 3 visites par jour | 200 | 3,11 | 64 jours | 0 % |
| Toutes les 30 min, 8 h à 22 h | 1 | 0,09 | 11 jours | 1,2 % |
| Toutes les 30 min, 8 h à 22 h | 5 | 0,42 | 12 jours | 1,1 % |
| Toutes les 30 min, 8 h à 22 h | 20 | 1,67 | 12 jours | 1,1 % |
| Toutes les 30 min, 8 h à 22 h | 200 | 17,2 (pire jour : 22) | 12 jours | 1,1 % |

- Le niveau 10 change peu ces chiffres. Chaque type est fragile 10 jours sur 90.
- **À savoir** : pour un joueur occasionnel, la maladie est rare et guérit souvent avant son retour. La Pharmacie sert surtout aux joueurs actifs.
- Limite : ces chiffres viennent d'un calcul, pas de parties réelles.

## Choix techniques

- `server/climate.js` : calendrier calculé (neuf climats par cycle, jamais deux fois le même de suite), sauf jour imposé au panel. Aucune météo ni API externe.
- Climat, risque et durée sont **figés au départ**. Le tirage est fait une seule fois, par le serveur, quand le joueur récupère la sortie. Les sorties parties avant la mise en ligne n'ont aucun risque.
- La maladie commence à **l'heure de retour**, pas à l'ouverture du jeu : l'absence compte dans la guérison.
- `server/pharmacy.js` : débit et préparation ensemble ou pas du tout ; un envoi répété ou un second appareil ne donne ni deux remèdes, ni deux soins.
- Quatre tables ajoutées, aucune donnée existante réécrite.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 392 fichiers sur 392, 3 143 tests sur 3 143 verts, 21 min 27 s (arbre `b5a2885a0037`). Preuve réutilisée pour `develop` et pour la release, au contenu identique.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52936225832), [develop](https://github.com/ReC82/Dig/actions/runs/52939297759) et [main](https://github.com/ReC82/Dig/actions/runs/52939635772), success. Les trois premiers runs de la branche étaient rouges : rubrique absente du plan du panel et table des maladies non créée quand l'exploration démarre seule. Corrigé dans le ticket.
- **Version réellement servie** : `1.0.0+5448808` sur les deux domaines.
- **Copie de la base** : deux démarrages sur copie, 15 tables comparées identiques, contrôle d'intégrité correct, décisions appliquées une seule fois. Copie supprimée.
- **Tests ajoutés** : `test/climate-279.test.js` (11) : minuit et changement d'heure, rotation, risque affiché = risque tiré, sorties anciennes, double récupération et double soin, hors ligne, protection des débutants, arrêt d'urgence, recettes refusées, 200 Diglings.
- **Navigateur** : `test/e2e/climate-279.e2e.js`, 93 contrôles verts en 320, 390, tablette et PC, cinq langues, panel compris. La maladie et les attentes y sont provoquées dans une base de test.
- **Non vérifié** : téléphone réel, et une vraie maladie chez un joueur en production.

## Déploiement

- `6234cfc` → `5448808`, sauvegarde vérifiée juste avant (`dig-20261231-102732-pre-deploy-5448808.sqlite`).
- Après la mise en ligne : 13 tables comparées avec la sauvegarde, toutes identiques. Journal du service sans erreur, page d'accueil sans erreur dans un navigateur, images servies.
- Retour arrière : drapeau `climates` sur OFF (stocks conservés) **avant** tout retour à une version précédente.

## Test à faire dans le jeu

1. **Collection → Diglings → Exploration** : le climat du jour est en haut. Appuie dessus : type fragile, climat de demain, temps restant.
2. **Récolte → un lieu → Choisir un Digling** : un Digling du type fragile montre son risque (environ 4 à 5 %), les autres non. Envoie-le (30 min au plus, ⚡10).
3. **Village → Construire → Pharmacie** : 2 500 pièces, 6 bois, 15 pierre. Prépare un remède (10 min), puis récupère-le.
4. Si un Digling rentre malade : sa fiche dit la cause et le temps restant → **Soigner**. C'est rare, inutile de l'attendre.

Facultatif, essai rapide : Paramètres → Bêta → Essais rapides → **Climats et Pharmacie**, environ une minute, maladie et soin compris.

## Recette UX

Captures relues en 320, 390, tablette et PC ; anglais, néerlandais, espagnol et italien à 320.

- Tenus : climat sur une ligne, explication repliée (U2), envoi et préparation visibles sans défiler, aucun débordement horizontal (U15, U16), aucun mot « bêta », illustrations définitives (U13).
- Animation (U14) : guérison et remède prêt, courtes, coupées si le téléphone demande moins d'animations.
- Corrigé pendant la relecture : bouton « Préparer un remède » sans style, état « Malade » encore affiché pendant la guérison, types en anglais dans la version italienne.
- Non tenus, déjà connus : à 320, titre coupé dans l'en-tête commun du village ; en italien, la description des bâtiments reste en anglais.
- File graphique : aucun placeholder pour la Pharmacie, les remèdes et les climats. L'état « Malade » garde un pictogramme 🤒.

## Changelog, Bientôt, drapeaux, API IA

- Changelog joueur : `2026-12-31-climats-pharmacie` (nouveauté).
- Bientôt : aucune annonce, la nouveauté est active dès la livraison.
- Drapeaux : `climates` absent → ouvert à tous ; `climate_trial` absent → essai gratuit pour tous. Audit après la mise en ligne : 91 lignes, une seule restreinte (exception documentée), aucune à examiner.
- API IA : 5 appels (`gpt-image-2.5-sunburst` 1, `gpt-image-2.5-flare` 4), environ 0,37 USD estimé, toutes les images gardées au premier essai. Total de décembre : 769 appels, environ 47,77 USD estimés ; crédits non épuisés.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket.

## Nettoyage

**Nettoyage fin de ticket #279** : 4 élément(s) supprimé(s) (450.3 Mo) · libre 17.49 Go → 17.93 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-279-3BSVsN (32.7 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-279/server/data/test-trial-hub-269-342221.sqlite (940 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-279/server/data/test-trial-hub-269-369471.sqlite (940 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-5448808 (415.7 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-279 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport ; la branche est conservée.
