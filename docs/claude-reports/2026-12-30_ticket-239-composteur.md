# #239 — Composteur : fabriquer de l'engrais et accélérer une culture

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
