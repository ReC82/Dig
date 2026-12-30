# #239 — Composteur : engrais cumulables

Ticket : [#239 — [P2][Agriculture] Composteur — engrais cumulables, −20 % du temps restant à chaque application](https://github.com/ReC82/Dig/issues/239)

> Section du 30/12/2026 (soir) : suite au GO du propriétaire de 17:54. La première livraison (composteur, une fois par culture) est décrite plus bas ; sa règle « une fois par culture » est remplacée.

## État réel

**Engrais cumulables : EN LIGNE — BÊTA RÉELLE (tous). Essai rapide : EN LIGNE — TEST GRATUIT (tous).** Version servie `020bd64`, depuis le 30/12/2026 à 21:28 (Bruxelles). En attente de recette.

- SHA sur `develop` et `main` : `020bd6492c4ebcea2e28fe322cd9bc207067fd07`
- Branche : `feature/239-composteur`

Déjà livré : le composteur, ses deux recettes et l'engrais utilisable une fois par culture → Cette session : on peut mettre autant d'engrais qu'on veut sur la même culture.

Classement : **Après lancement**.

## Ce qui change pour les joueurs

- Chaque engrais retire **20 % du temps qu'il reste à ce moment-là**, et coûte un engrais. Un blé tout juste arrosé : 4 h → 3 h 12 → 2 h 33 min 36 s → 2 h 02 min 52,8 s. Aucun maximum par culture, aucun délai entre deux.
- La fiche de la culture montre les engrais déjà posés, la réduction totale, et le gain du **prochain** engrais avec l'heure de maturité. Ces valeurs suivent l'horloge. L'heure n'est affichée que si l'eau déjà versée suffit et si la récolte a lieu dans les 24 h.
- La confirmation donne le temps exact avant et après, à la seconde.
- Les cultures qui avaient déjà un engrais avant la mise en ligne peuvent en recevoir d'autres. Leur temps restant n'a pas été recalculé.
- Inchangés : recettes, 20 min de fabrication, un lot à la fois, 10 engrais au plus, eau, récolte, graine rendue, Ferme.

Refus sans rien débiter : culture sèche, mûre, stock vide, ou gain de moins d'une seconde (il reste alors environ 5 s de pousse).

## Équilibre (aucune valeur modifiée)

`node tools/balance/compost-239-sim.js` : 28 jours simulés, 1, 3 ou 6 champs, trois rythmes de visite.

| Engrais posés d'affilée sur un blé de 4 h | Temps restant | Gain de cet engrais |
|---|---|---|
| 1 | 3 h 12 | 48 min |
| 2 | 2 h 34 | 38 min |
| 3 | 2 h 03 | 31 min |
| 4 | 1 h 38 | 25 min |
| 5 | 1 h 19 | 20 min |
| 10 (stock plein) | 26 min | 6 min |

- Fabriquer un engrais prend 20 min : **à partir du 5ᵉ**, il fait gagner moins de temps qu'il n'en a demandé (19,7 min). Préparer du stock à l'avance reste utile, car la fabrication continue hors ligne.
- Le cumul n'augmente les récoltes que pour un joueur qui passe souvent et a peu de champs : +25 % sur un champ de blé, +51 % sur un roncier, +104 % sur une lampiole, avec une visite par heure. Avec trois visites par jour, ou avec six champs de blé, le gain est nul.
- La limite naturelle est la fabrication : un lot par visite, donc 15 engrais par jour au plus dans la simulation (45 herbes et 30 baies).
- Limites du modèle : visites à heures fixes, un seul lot lancé par visite, eau et graines supposées suffisantes.

## Choix techniques

- Une seule formule (`VillageGrid.fertilized`) pour le serveur, l'écran et l'essai rapide.
- Base : une colonne ajoutée, `boost_count` (nombre d'engrais posés). Rien de réécrit : une culture traitée avant cette version compte pour un engrais.
- Déterrer une culture rend **tous** les engrais posés, dans la continuité de la règle existante.
- Le pourcentage est celui du panel au moment où l'engrais est posé ; un changement ne touche pas les engrais déjà posés.
- Un double appui ou un second appareil ne débite qu'un engrais : clé de requête et numéro de version du village, comme avant.
- Seuil d'une seconde pour « effet mesurable » : c'est la plus petite durée affichée.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 378 fichiers sur 378, 3011/3011 verts en 21 min 21 s (arbre `eb3232b51ba8`). Preuve réutilisée pour develop et la release, au contenu identique.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52830048028), [develop](https://github.com/ReC82/Dig/actions/runs/52833716977) et [main](https://github.com/ReC82/Dig/actions/runs/52833717623), tous « success ».
- **Version servie** : `1.0.0+020bd64` sur les deux domaines.

- **Tests ajoutés ou adaptés** (`test/compost-239.test.js`, `test/activity-trials-219.test.js`) : 80 %, 64 % et 51,2 % exacts, temps réel passé entre deux engrais, cas proche de zéro (jamais prolongée), stock épuisé, double envoi, second appareil, anciennes cultures, récolte inchangée, engrais rendus en déterrant, arrêt d'urgence.
- **Navigateur** (`test/e2e/compost-239.e2e.js`) : 87 contrôles verts en 320, 390 et PC, dont deux engrais à la suite, un double appui sur la confirmation, l'essai rapide complet (27 s) et la carte du panel. Au premier passage, la partie panel avait échoué parce que mon secret de test était trop court ; relancé en entier avec un secret valable.
- **Non vérifié** : téléphone réel.

## Déploiement

- Répétition sur une copie de la vraie base : démarrage correct, neuf tables identiques (comptes, sauvegardes, classements, saisons, ligues, clics, cultures, compost, inventaire), copie supprimée.
- Sauvegarde : `~/backups/dig/dig-20261230-212814-pre-deploy-020bd64.sqlite`.
- Après la mise en ligne : deux domaines en 200, `quick_check` ok, les neuf mêmes tables identiques à la sauvegarde, aucune erreur dans le journal. Trois cultures avaient déjà un engrais en cours : durée conservée.
- Retour arrière : version précédente `108ca92`. Elle lit correctement les cultures à plusieurs engrais, mais n'en rendrait qu'un en déterrant. Arrêt d'urgence : drapeau `compost` sur OFF.

## Test à faire dans le jeu

1. Village → un champ avec une culture **arrosée** → « 🌱 Engrais ». Coût : 1 engrais par application (3 herbes + 2 baies, ou 2 blés + 2 herbes, 20 min au composteur).
2. Lis le temps avant et après, confirme, puis recommence sur la même culture.
3. Attendu : chaque engrais retire 20 % du temps restant, le compteur « Engrais posés » monte, et la récolte est la même.

Facultatif, essai rapide (30 s) : Paramètres → Bêta → « Essais rapides » → **Composteur**. Tu as trois engrais pour le champ de gauche, celui de droite sert de témoin.

## Recette UX

Captures relues en 320, 390 et PC.

- Tenus : bouton visible sans défiler, aucun débordement horizontal, confirmation avant dépense, durées jamais coupées, aucun mot « bêta » dans les écrans, illustrations existantes réutilisées (U13).
- Animation (U14) : aucune ajoutée ; le message « Gagné : … » confirme chaque engrais.
- Non tenu, déjà signalé : sur téléphone, le titre est coupé dans l'en-tête commun du village.

## Changelog, Bientôt, drapeaux, API IA

- Changelog joueur : `2026-12-30-engrais-cumulables` (nouveauté, mineure).
- Bientôt : aucune annonce, la règle est active dès la livraison.
- Drapeaux : aucun changé (`compost` et `compost_trial` restent ouverts à tous).
- API IA : aucun appel IA.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket.

## Nettoyage

**Nettoyage fin de ticket #239** : 2 élément(s) supprimé(s) (46.9 Mo) · libre 18.74 Go → 18.78 Go · conservés 3 · échecs 0
- supprimé : dossier de session /tmp/dig-session-239-kWrI4h (46.0 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-239/server/data/test-trial-hub-269-4148471.sqlite (912 Ko)
- conservé : /tmp/dig-session-239-bilan.txt — pas un dossier ordinaire
- conservé : /tmp/dig-session-239-section.md — pas un dossier ordinaire
- conservé : /home/ubuntu/dig-worktrees/ticket-239 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- worktree de release `release-020bd64` supprimé ; worktree du ticket supprimé après intégration de ce rapport

---

# Première livraison (30/12/2026, 17:15) — fabriquer de l'engrais et accélérer une culture

Ticket : [#239 — [P2][Agriculture] Composteur — fabriquer de l'engrais pour accélérer une culture](https://github.com/ReC82/Dig/issues/239)

## État réel

**Composteur et engrais : EN LIGNE — BÊTA RÉELLE (tous). Essai rapide : EN LIGNE — TEST GRATUIT (tous).** Version servie `e7ae735`, depuis le 30/12/2026 à 17:15 (Bruxelles). En attente de recette.

- SHA sur `develop` et `main` : `e7ae735809f3ec0fdfe5a2429c1916c4f8712afe`

- Branche : `feature/239-composteur`

Déjà livré : le puits à cinq niveaux, les cultures, le champ conservé et la Ferme → Cette session : un composteur qui fait de l'engrais, et l'engrais qui raccourcit la pousse d'une culture.

Classement : **Après lancement**.

## Ce qui change pour les joueurs

- Village → Bâtiments → Cultures propose un **composteur** (2×1 cases, un seul par village, construction immédiate).
- Il change des végétaux en **engrais** : un lot à la fois, 20 min, même hors ligne. L'engrais prêt attend sans limite de temps, avec une pastille 🌱 sur la carte.
- Sur une culture **arrosée qui pousse**, le bouton « 🌱 Engrais » montre le temps avant et après, puis demande confirmation. Le temps **restant** baisse de 20 %, une fois par culture : un blé tout juste arrosé passe de 4 h à 3 h 12.
- L'engrais est facultatif. Il ne remplace pas l'eau et ne change ni la récolte ni la chance de graine. Déterrer une culture le rend.
- Refus sans rien débiter : culture sèche, mûre ou déjà traitée, stock vide, maximum atteint, second lot.

## Barèmes choisis (réversibles)

| Réglage | Valeur | Raison | Où le changer |
|---|---|---|---|
| Construction | 2 000 pièces, 6 bois, 10 pierres, 5 terres meubles | ressources ordinaires, sans Ferme ni culture préalable | Mon village → Bâtiments → `composteur` |
| Recette « Herbes et baies » | 3 herbes + 2 baies → 1 engrais, 20 min | proposition du ticket ; ne demande aucune culture | Mon village → Cultures → carte 🌱 |
| Recette « Paille de blé » | 2 blés + 2 herbes → 1 engrais, 20 min | proposition du ticket | idem |
| Effet | −20 % du temps restant | proposition du ticket | idem (1 à 50 %) |
| Stock maximum | 10 engrais, lot en cours compris | pas de réserve sans fin | idem (1 à 100) |

Le panel refuse une graine, une monnaie ou un matériau de la mine comme ingrédient.

**Simulation** (`node tools/balance/compost-239-sim.js`, 28 jours, 1, 3 ou 6 champs, trois rythmes de visite) :

- L'engrais fait surtout **gagner du temps d'attente**. Les récoltes par jour n'augmentent que si le joueur revient au bon moment.
- Gain nul dans 24 cas sur 27. Le seul rythme gagnant est six visites par jour avec des ronciers : +34 % avec 1 ou 3 champs, +23 % avec 6.
- Un lot par visite coûte au plus 45 herbes et 30 baies par jour, pour un joueur qui passe toutes les heures.
- Limites du modèle : heures de visite fixes, eau et graines supposées suffisantes. À revoir avec l'usage réel.

## Choix techniques

- **Vitesse plutôt que durée** : l'engrais fait pousser 1,25 fois plus vite. Le temps restant baisse d'exactement 20 % et les moments où la plante a soif restent au même stade.
- Coût, durée et quantité sont figés au lancement du lot, et le pourcentage au moment où l'engrais est posé. Un réglage du panel ne change rien d'en cours.
- Chaque action suit le moteur du village : transaction, protection contre le double envoi, un seul appareil à la main, heure du serveur.
- Base : deux tables et une colonne ajoutées, rien de modifié ni de supprimé.
- Arrêt d'urgence : drapeau `compost` sur OFF. Lots, stock et cultures accélérées sont conservés. À préférer à un retour arrière du code.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 374 fichiers sur 374, 2978/2978 verts en 20 min 23 s (arbre `ad8651ffc989`). Preuve réutilisée pour develop et la release, au contenu identique.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52785132691), [develop](https://github.com/ReC82/Dig/actions/runs/52788862333) et [main](https://github.com/ReC82/Dig/actions/runs/52789344728), tous « success ».
- **Version servie** : `1.0.0+e7ae735` sur les deux domaines.
- **Nouveaux tests** (`test/compost-239.test.js`) : débit exact, double envoi, deux appareils, refus une milliseconde avant l'échéance, récupération unique, −20 % sur toutes les cultures du catalogue, seuils de soif inchangés, engrais rendu en déterrant, arrêt d'urgence sans perte.
- **Navigateur** (`test/e2e/compost-239.e2e.js`) : 73 contrôles verts en 320, 390 et PC : composter, récupérer, poser l'engrais, essai complet en 26 s sans rien de réel, carte du panel. Dans ce parcours, le bâtiment est posé directement en base ; sa construction est couverte par les tests serveur.

Tester `develop` : `DB_FILE=test-239.sqlite PORT=3139 node server/index.js`, puis http://127.0.0.1:3139.

## Déploiement

- Répétition sur une copie de la vraie base : démarrage correct, six tables sensibles identiques, copie supprimée.
- Sauvegarde : `~/backups/dig/dig-20261230-171458-pre-deploy-e7ae735.sqlite`.
- Après la mise en ligne : deux domaines en 200, `quick_check` ok, six tables identiques à la sauvegarde, aucune erreur dans le journal.
- Retour arrière : d'abord drapeau `compost` sur OFF ; version précédente `fb388e9`.

## Test à faire dans le jeu

**Essai rapide (30 s)** : Paramètres → Bêta → « Essais rapides » → **Composteur**.

1. Composte, récupère l'engrais, sème les deux champs.
2. Mets l'engrais sur le champ de gauche.
3. Attendu : il mûrit en 16 s, contre 20 s à droite, et les deux donnent la même récolte.

Cet essai n'utilise et ne donne rien de réel. Il utilise les vrais barèmes, avec des durées raccourcies. Le puits et l'arrosage n'y sont pas rejoués.

**À l'usage, sans bloquer le ticket** : construire le vrai composteur, attendre 20 min et poser un engrais sur une vraie culture.

## Recette UX

Captures relues en 320, 390 et PC, en français ; en 320 pour l'anglais, le néerlandais, l'espagnol et l'italien.

- Tenus : action principale visible sans défiler, aucun débordement horizontal, aide fermée par défaut derrière ⓘ, confirmation avant dépense, ingrédients manquants avec leur source, aucun mot « bêta » dans les écrans, illustrations définitives (U13).
- Animation (U14) : apparition de l'engrais récupéré ; elle respecte le réglage « mouvement réduit ».
- Non tenu : sur téléphone, le titre « Composteur » est coupé dans l'en-tête, à côté des monnaies. Cet en-tête est commun à tous les bâtiments ; l'écart est signalé ici, pas corrigé dans ce ticket.
- Non vérifié sur un téléphone réel.

## Changelog, Bientôt, drapeaux, API IA

- Changelog joueur : `2026-12-30-composteur` (nouveauté, majeure).
- Point « nouveau » : ajouté pour le composteur.
- Bientôt : aucune annonce, car la fonction est livrée active dans la même session. Aucune annonce existante à remplacer.
- Drapeaux : `compost` absent → ouvert à tous ; `compost_trial` absent → essai gratuit pour tous. Audit `beta-flags-audit.js --strict` : 77 lignes avant, 79 après, 0 restreinte, 0 à examiner.
- API IA : 2 appels, 2 images (`compost-1`, `fertilizer`, `gpt-image-2.5-sunburst`), 0,16 USD estimé, gardées au premier essai. Total de décembre : 42,86 USD estimés, aucun refus pour crédits épuisés en cours. Lot séparé `village-239.jsonl`.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket.

À savoir, hors ticket : pendant la période de Noël, un compte de test remis à zéro ne retrouve pas son œuf de Noël tout de suite (probablement une liste gardée en mémoire jusqu’au redémarrage du serveur ; non creusé). Repéré en lançant le test #270 hors du lanceur officiel ; sans effet pour les joueurs.

## Nettoyage

**Nettoyage fin de ticket #239** : 5 élément(s) supprimé(s) (402.9 Mo) · libre 18.87 Go → 19.26 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-239-ujtp1U (33.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-239/server/data/test-239.sqlite (9.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-239/server/data/test-trial-hub-269-3996863.sqlite (912 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-239/server/data/test-trial-hub-269-4011871.sqlite (912 Ko)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-239 (358.2 Mo)
- supprimé auparavant : worktree de release `release-e7ae735`
