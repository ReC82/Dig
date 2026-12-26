# Ticket #196 — Bouton Retour du téléphone : navigation interne sans quitter DIG!

- **Ticket** : [#196 — [P1][UX Mobile] Bouton Retour Android](https://github.com/ReC82/Dig/issues/196)
- **État réel** : **Déployé en production (`cb300ca`, 26/12/2026 02:55 Bruxelles) — en attente de recette sur téléphone**
- **Classement** : Après lancement (gêne fréquente, aucune perte de données)

## 1. Cause

Seuls quatre endroits géraient l'historique du navigateur, chacun de son côté : mois de Collection, fiches de la barre du
haut, Saison et Profil. Village, Boutique, onglets et la plupart des fenêtres n'y ajoutaient rien : pour Android, le jeu
n'avait qu'une page, donc Retour le fermait.

## 2. Résultat visible

- **Village → Retour = mine**, sans rechargement, même bloc et mêmes PV.
- **Fiche Digling → Mes Diglings → Maison → carte → mine** : un niveau par retour.
- Une **fenêtre, une bulle « ? », une confirmation, un placement de bâtiment ou un achat en cours de saisie** se ferme
  d'abord. Retour n'achète, n'envoie et ne refuse jamais rien.
- Boutique, Profil ou Paramètres ouverts par-dessus un écran y ramènent (onglet de Collection conservé). La flèche « ← » du
  village et les boutons « Retour » internes suivent la même règle.
- **Depuis la mine, Retour quitte normalement** : aucune entrée artificielle, aucune question de sortie.
- PC : même comportement avec Retour. « Suivant » ne rouvre pas l'écran fermé.

## 3. Changements

- `public/js/backNav.js` (nouveau) : gestionnaire unique, une entrée d'historique par niveau réellement ouvert.
- `public/js/main.js` : liste des niveaux ouverts (`_backLayers`) ; les quatre anciennes gestions sont supprimées.
- `village.js` (`backDepth`, `goUp`), `hudSheets.js` ; boutons « ← » et « Annuler » marqués `data-nav-back` dans `bombs`,
  `creatures`, `materialShop`, `monuments`, `runes`, `trades`.
- `docs/UX-MOBILE.md` (U12) : règle pour les prochains écrans.
- Aucun changement serveur, base, économie ou règle de jeu.

## 4. SHA et procédure de test

- Branche `fix/196-retour-android` ; `develop` = `main` = `cb300ca` au déploiement.
- `node --test test/back-nav-196.test.js` : 9 tests, dont « Retour ne valide ni ne refuse jamais ».
- `test/e2e/back-nav-196.e2e.js` : parcours navigateur (commande en tête du fichier).

## 5. Vérifications

| Contrôle | Résultat |
|---|---|
| Tests locaux (profil STANDARD, 207/267 fichiers) | 1657/1657 verts, 12 min 01 s, arbre `cec38afa012f` ; preuve réutilisée pour develop et la release |
| GitHub Actions sur `cb300ca` | [succès](https://github.com/ReC82/Dig/actions/runs/51880263735) |
| Parcours #196, Chromium, 390 mobile émulé et PC 1280 | tout vert, aucune erreur JavaScript |
| Parcours Profil #115 et Saison #117 | verts |
| Parcours HUD #108 (5 tailles) | Retour vert ; 1 échec « C trophée % + réserve », **identique sur develop avant ce ticket** |
| Parcours Diglings #136 | interrompu par la fenêtre « œuf découvert » de la base neuve ; non mené au bout, mêmes écrans couverts par le parcours #196 |
| Production (invité, 390 et PC) | Collection → Boutique → Retour → Retour = mine, aucune erreur |

Dans le parcours #108, une pause de 60 ms a été ajoutée avant Retour : le script fermait, rouvrait et revenait en quelques
millisecondes, avant que le navigateur ait retiré l'ancienne entrée. Dans ce cas extrême, Retour quittait la page.

**Non testé** : aucun téléphone Android physique, ni application installée, ni geste Retour réel. Les essais demandent un
retour au navigateur, ce qui déclenche le même événement mais pas la protection décrite ci-dessous.

**Limites connues**
- Chrome Android peut ignorer les entrées créées sans que le joueur ait touché l'écran. Une fenêtre qui s'ouvre toute seule
  dès le lancement, avant tout toucher, peut donc laisser Retour quitter le jeu.
- Signalement de bug commencé : Retour demande d'abord « continuer ou abandonner ». Un second Retour immédiat, sans toucher
  l'écran, peut quitter sur Chrome Android.
- Choix de langue, consentement publicitaire et « jeu ouvert dans un autre onglet » ne sont pas fermés par Retour.
- « Pendant ton absence » et coffre trouvé : Retour équivaut au seul bouton « Récupérer », pour ne pas perdre le gain.

## 6. Déploiement

- `72ac8c0` → **`cb300ca`** ; sauvegarde vérifiée `dig-20261226-025548-pre-deploy-cb300ca.sqlite`.
- Essai préalable sur copie de la base : démarrage correct, empreintes identiques. Après déploiement : les deux domaines en
  200, version `1.0.0+cb300ca`, base `ok`, aucune erreur au journal, données joueurs identiques à la sauvegarde.
- Retour arrière : code seul, revenir à `72ac8c0` (aucune migration).

### Test à faire par le propriétaire (téléphone Android, 3 min)

Ferme puis rouvre DIG! une fois pour charger la nouvelle version.
1. Mine → Village → **Retour** : tu es à la mine, même bloc, sans rechargement.
2. Village → Maison → Mes Diglings → une fiche → **Retour** quatre fois : liste, maison, carte, mine.
3. Village → Maison → « Déplacer sur la carte » → **Retour** : placement annulé, rien n'a bougé.
4. Boutique → « Acheter » sur une bombe → **Retour** : achat annulé, pièces intactes.
5. Aide « ? » → **Retour** : l'aide se ferme.
6. Mine → **Retour** : le jeu se quitte normalement.

Refais le point 2 avec le geste Retour si ton téléphone l'utilise, et indique si DIG! est installé ou ouvert dans Chrome.

## 7. Choix techniques

- **Une entrée par niveau**, et non une seule reposée après chaque retour : Chrome Android peut sauter la seconde, et deux
  retours de suite auraient quitté le jeu.
- **Niveaux relus dans l'état réel du jeu** : fermer avec la croix ou Échap retire l'entrée, sans double retour.
- **Pas de confirmation de sortie** : non nécessaire, et le ticket demande de l'éviter.
- **Onglets de Collection** : changer d'onglet n'ajoute pas de niveau ; Retour ramène à la mine.

## 8. Décisions demandées

Aucune décision utilisateur nécessaire.

## 9. Divers

- **Changelog joueur** : `2026-12-26-bouton-retour` (correction, mineure, tous).
- **Bientôt** : aucune annonce, c'est une correction. **API IA** : aucun appel IA. **Drapeaux** : aucun changé.
- **Recette UX** : U11 et U12 tenus ; aucun élément visuel ajouté ni modifié, donc U13/U14 sans objet et pas de revue visuelle.
- **À signaler, hors périmètre** : le contrôle du changelog refuse le mot « précédent » (il y lit « PR » devant le « é ») ;
  contrôle « C trophée » du parcours #108 à mettre à jour.
- **Reste à faire** : recette sur téléphone réel.
