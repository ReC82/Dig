# #281 — Scierie, planches déplacées et première carriole de récolte

Ticket : [#281 — [P2][Village/Bois/Diglings] Scierie — déplacer les planches et fabriquer une première carriole de récolte](https://github.com/ReC82/Dig/issues/281)

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, essai **EN LIGNE — TEST GRATUIT (tous)**. Version servie : `9097c08` (31/12/2026, 12:39, heure de Bruxelles).

Déjà livré : planches à l'Atelier d'artisanat, récoltes de 30 min, deux sacoches par Digling → Cette session : la Scierie, une carriole réutilisable et la récolte longue de 2 h.

Classement : **Après lancement**.

## Ce qui change pour les joueurs

- **Scierie** : petit bâtiment du village (2 cases sur 1), sans niveau. Son prix ne demande ni planche, ni lingot, ni niveau de maison. Elle est **offerte une fois** si l'Atelier d'artisanat était déjà construit.
- **Planches** : elles se fabriquent maintenant à la Scierie, avec le même coût, la même durée et le même stock. Un lot déjà lancé à l'Atelier s'y récupère normalement. L'Atelier affiche un renvoi vers la Scierie.
- **Carriole** : objet permanent, sans usure. Une par Digling, en plus de ses deux sacoches. On la retire et on la confie à un autre Digling quand il est rentré.
- **Récolte longue** : deux boutons, « Récolte normale » et « Récolte longue », sur la fiche d'un lieu et au moment de choisir le Digling. La fiche d'un Digling propose aussi les deux départs. Durée, énergie, butin possible et XP sont affichés avant l'envoi.
- **Retour et historique** : la part due à la carriole est écrite sur chaque ressource (« 🛒 +10 carriole »).
- **Inchangé** : récolte normale, découvertes, lieux d'événement, sacoches, niveaux.

## Chiffres retenus (réglables)

| Réglage | Valeur | Raison |
|---|---|---|
| Scierie | 2 000 pièces, 4 bois, 15 pierre | Accessible tôt, sans dépendre des planches |
| Planche | 2 bois, 10 min, 5 par lot | Inchangé |
| Carriole | 4 planches, 6 bois, 2 lingots de fer, 1 000 pièces, 15 min | Proposition du ticket, milieu de la fourchette 10 à 20 min |
| Récolte longue | 2 h, ⚡36 | 40 pour quatre récoltes normales ; fourchette 35 à 40 du ticket |
| Butin courant | 4 récoltes ordinaires tirées à la suite | Objectif du ticket |
| XP | 2 fois celle d'une récolte | Quatre fois aurait fait de la récolte longue la meilleure source d'XP sans y revenir |

- **Durée réelle** : la vitesse du Digling la réduit, la charge des sacoches l'allonge, comme pour une récolte normale. De 1 h 40 (vitesse +20 %, sans charge) à 2 h 14 (charge maximale, sans vitesse).
- **Sacoches et niveau** : leur bonus compte à chacune des quatre récoltes, jamais plus. C'est ce que donneraient quatre départs séparés.
- **Comptés une seule fois** : la chance de graine, les trouvailles rares, l'avancée vers la graine garantie, le risque de maladie et la mission de la semaine.
- **Énergie** : débitée au départ, rien n'est regagné pendant le trajet.

**Simulation** (`node tools/balance/cart-281-sim.js`, vrai moteur, 400 tirages par cas, une longue comparée à quatre courtes) :

| Digling, lieu | Bois | Construction | Autres ressources courantes | Graines |
|---|---|---|---|---|
| Mousselin, rives du lac, sans sacoche | 11,83 contre 11,87 | 6,05 contre 6,11 | 8,11 contre 8,07 | 0,12 contre 0,46 |
| Mousselin, rives du lac, deux sacoches | 20,00 contre 20,03 | 6,06 contre 5,97 | 16,12 contre 15,84 | 0,12 contre 0,59 |
| Sleeto, ravin, sans sacoche | 11,91 contre 12,03 | 5,89 contre 6,02 | 8,13 contre 8,19 | 0,07 contre 0,28 |

- Énergie comprise, la longue est environ 5 % plus rapide que quatre courtes. Son vrai avantage est de n'avoir qu'un seul retour à faire.
- **À savoir** : pour chercher des graines, quatre récoltes normales restent nettement meilleures.
- Limite : ces chiffres viennent d'un calcul, pas de parties réelles.

**Où changer** : panel → Mon village → Niveaux & forge → « 🪚 Scierie et carriole ». Le coût du bâtiment est dans l'onglet Bâtiments.

**Arrêt d'urgence** : drapeau `sawmill` sur OFF. Les planches reviennent à l'Atelier, les départs longs se ferment, les carrioles et les sorties en cours sont conservées.

## Choix techniques

- `server/sawmill.js` : bâtiment, fabrication, attelage et règles. Une carriole de plus = une ligne de catalogue, une de réglage et une image.
- La recette des planches garde son réglage unique. Rien n'est dupliqué ni converti.
- Les règles d'une récolte longue sont **figées au départ** : un changement au panel ne touche pas une sortie en cours.
- La base refuse elle-même deux carrioles sur un Digling et une carriole sur deux Diglings.
- Quatre tables ajoutées, aucune donnée existante réécrite. L'Atelier perd seulement la mention des planches dans sa description.

## Vérifications

- **Tests locaux** : profil CRITIQUE, 394 fichiers sur 394, 3165 tests sur 3165 verts en 21 min 55 s (arbre `4cdd4ac45dc9`). Preuve réutilisée sur `develop` et sur la release, même contenu.
- **GitHub Actions** : [branche](https://github.com/ReC82/Dig/actions/runs/52953458890) success (suite complète) ; [develop](https://github.com/ReC82/Dig/actions/runs/52957568836) et [main](https://github.com/ReC82/Dig/actions/runs/52957992385) success, verdict CRITIQUE, preuve réutilisée de `0c2a2a9`.
- **Version réellement servie** : `1.0.0+9097c08` sur dig.lodygames.com et dig.lodylands.com.
- **Copie de la base** : deux démarrages, décisions appliquées une seule fois, base saine. 400 tables sur 408 identiques ; les 8 autres sont des réglages, des actualités et des journaux. Comptes, sauvegardes, classements et inventaires inchangés. Copie supprimée.
- **Tests ajoutés** : `test/sawmill-281.test.js` (13) : ancien lot de planches, Scierie offerte une fois, construction sans planche, attelage, refus sans débit, retour hors ligne et double récupération, graines, garantie, drapeau fermé en route, réglages, essai isolé, textes et chances affichées.
- **Navigateur** : `test/e2e/sawmill-281.e2e.js`, 82 contrôles verts en 320, 390 et PC, quatre langues, panel compris. Rejoué sur la version livrée. Les attentes y sont avancées dans une base de test.
- **Trouvé en route** : une première suite complète avait 3 échecs, tous dus à des clés de texte au même préfixe que la fonte. Corrigé, puis suite complète relancée.
- **Non vérifié** : téléphone réel, et une vraie attente de 2 h en production.

## Déploiement

- En ligne le 31/12/2026 à 12:39 (`07c2d92` → `9097c08`), par `scripts/deploy.sh`. Sauvegarde vérifiée avant : `dig-20261231-123956-pre-deploy-9097c08.sqlite`.
- Après : santé correcte sur les deux domaines, base saine, mêmes 400 tables identiques qu'avant, aucune erreur au journal du serveur.
- Navigateur, sans compte connecté : page d'accueil chargée en 390×844 et 1280×900, sans erreur de script ; modules et quatre images de la Scierie et de la carriole servis.
- **Retour arrière** : d'abord `sawmill` sur OFF au panel, ensuite seulement le code `07c2d92`. Jamais la base.

## Test à faire dans le jeu

1. **Village → Construire → Scierie** : offerte si tu as déjà l'Atelier d'artisanat, sinon 2 000 pièces, 4 bois, 15 pierre. Pose-la.
2. **Scierie → Planche** : fabrique ce qui manque (2 bois et 10 min par planche). Puis **Carriole** : 4 planches, 6 bois, 2 lingots de fer, 1 000 pièces, 15 min.
3. **Collection → Diglings → Exploration → un lieu → Récolte longue → Choisir un Digling → Envoyer** : 2 h environ, ⚡36. Il prend la carriole en partant.
4. Au retour : la fiche dit ce que la carriole a ajouté, une ressource à la fois.

Facultatif, essai rapide : Paramètres → Bêta → Essais rapides → **Carriole et récolte longue**, moins d'une minute.

## Recette UX

Captures relues en 320, 390 et PC.

- Tenus : choix normale ou longue visible sans défiler, bouton Fabriquer visible à 320 (U2), aucun débordement horizontal (U15, U16), règles derrière ⓘ, aucun mot « bêta », illustrations définitives (U13).
- Animation (U14) : objet récupéré, courte, coupée si le téléphone demande moins d'animations.
- Corrigé pendant la relecture : bouton « Récolte longue » trop étroit sur la fiche, mot néerlandais coupé, icône sur le texte, bouton Fabriquer trop bas, bouton « Partir » porté à 44 px.
- Non tenu, déjà connu : à 320, titre coupé dans l'en-tête commun du village.
- File graphique : aucun placeholder pour la Scierie et la carriole. Les statuts gardent des pictogrammes (🛒, 🧺).

## Changelog, Bientôt, drapeaux, API IA

- Changelog joueur : `2026-12-31-scierie-carriole` (nouveauté).
- Bientôt : aucune annonce, la nouveauté est active dès la livraison.
- Drapeaux : `sawmill` absent → ouvert à tous ; `cart_trial` absent → essai gratuit pour tous. Audit : 93 lignes, 1 restreinte (magie du mineur, exception documentée), 0 à examiner ; mêmes totaux qu'avant.
- API IA : 2 appels, environ 0,15 USD estimé, les deux images gardées au premier essai. Total de décembre : 771 appels, environ 47,92 USD estimés ; crédits non épuisés.

## Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket. Les carrioles supérieures et l'amélioration de la Scierie n'y étaient pas demandées.

## Nettoyage

**Nettoyage fin de ticket #281** : 5 élément(s) supprimé(s) (439.9 Mo) · libre 17.40 Go → 17.82 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-281-b5zMuP (18.7 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-281/server/data/test-trial-hub-269-405196.sqlite (940 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-281/server/data/test-trial-hub-269-418069.sqlite (940 Ko)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-281/server/data/test-trial-hub-269-433130.sqlite (940 Ko)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-9097c08 (418.4 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-281 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)

Le worktree du ticket est retiré après l'intégration de ce rapport.
