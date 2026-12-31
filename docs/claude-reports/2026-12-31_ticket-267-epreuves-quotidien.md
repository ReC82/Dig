# Ticket #267 — [P2][UX Quotidien] Épreuves et raccourcis du village

https://github.com/ReC82/Dig/issues/267 · Session DIGORCH du 31/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `07a98cb`. Classement : après lancement.

Déjà livré : les Épreuves s'ouvraient seulement par un bouton de l'écran Dig, et Quotidien montrait Jour et Semaine → Cette session : un troisième onglet **Épreuves** dans Quotidien, et un court rappel du village dans Jour.

## Test à faire en jeu (2 min)
1. **Quotidien → Épreuves** : quatre cartes. Chacune indique « Sans Digling » ou « Avec un Digling », la durée, si une partie est gratuite aujourd'hui et ce qu'il y a à gagner.
2. **Jouer** sur « Résonance des filons », pose un cristal, puis quitte. La carte affiche « Partie en cours » et **Reprendre**.
3. **Dig → bouton Épreuves → Résonance des filons** : c'est la même partie, sans nouveau droit utilisé.
4. **Quotidien → Jour** : si quelque chose est prêt au village (sortie rentrée, récolte, fabrication…), une ligne « Au village » y mène. Sinon, rien ne s'affiche.

Coût : la première partie du jour est gratuite pour chaque épreuve, comme avant. Facultatif : les essais isolés des quatre épreuves restent dans Paramètres → Bêta → Essais rapides.

![Épreuves à 320 px, partie à reprendre, rappel du village, PC](img/2026-12-31_ticket-267-epreuves.jpg)

## Ce qui change
**Onglet Épreuves**
- Résonance des filons, Galeries oubliées, Tour des mineurs et Épreuve des profondeurs, seulement si elles sont ouvertes au compte. Une future épreuve ajoutée au registre apparaît seule.
- Une carte = image existante, prérequis, durée, état, prochaine récompense réelle, un bouton. Ordre : partie en cours, jouable, Digling occupé, Digling manquant, limite du jour atteinte.
- « Jouer » ouvre **le même écran** que depuis Dig ou une salle enfouie : même partie, même droit gratuit, mêmes prix, records et récompenses. Aucun compteur en double.
- Limite du jour atteinte : le temps restant jusqu'à minuit (Bruxelles) est affiché, et la carte se met à jour à l'échéance.
- Le chiffre 🎟 de l'onglet compte les parties gratuites jouables maintenant.

**Sans Digling** : une phrase et la vraie étape suivante, selon le compte.

| Situation | Bouton |
|---|---|
| Aucun œuf | « Découvrir les Diglings » (bestiaire), avec la profondeur du prochain œuf garanti |
| Œuf en réserve | « Aller à l'incubateur » |
| Œuf en incubation ou prêt | « Voir mon œuf » |
| Digling fatigué, en sortie ou à l'entraînement | son état, le temps restant, « Voir mes Diglings » |
| Digling rentré | « Voir le retour » (fiche de butin existante) |

Aucun nom d'espèce n'est révélé. Un invité est invité à créer un compte.

**Rappel « Au village » (onglet Jour)** : retour de sortie, lieu découvert, œuf prêt, récolte, fabrication, entraînement fini. Chaque ligne ouvre l'écran existant ; rien ne se récolte depuis Quotidien. La pastille « Butin prêt » s'efface quand cette ligne la remplace.

**Fichiers** : `server/dailyHub.js` (lecture `GET /api/daily/hub`), `public/js/dailyHub.js`, `public/css/dailyHub.css`, `public/js/main.js`, petits ajouts dans `challenges.js`, `village.js` et `discover.js`.

## Validation
- **Tests locaux** : profil CRITIQUE, 389/389 fichiers, **3 114/3 114 verts**, 22 min 36 s (arbre `c625688358dc`). Preuve réutilisée pour `develop` et la mise en ligne, arbre identique.
- **GitHub Actions** : branche, success (https://github.com/ReC82/Dig/actions/runs/52913163457) ; `develop` au SHA livré, success (https://github.com/ReC82/Dig/actions/runs/52916007432) ; `main`, success (https://github.com/ReC82/Dig/actions/runs/52916010490).
- **Version servie** : `1.0.0+07a98cb` sur les deux adresses.
- **Parcours navigateur** : 109 contrôles sur 109 (320 FR et ES, 390 FR, NL et IT, PC EN) : sans Digling, avec œuf, Digling fatigué puis prêt, même partie depuis les deux entrées avec un seul droit compté, récolte et fabrication. Parcours Quotidien existant (#217) : 55 sur 55.
- **Corrigé après la première exécution** : boutons gris sans style, deux colonnes trop serrées sur PC, et quota de lecture partagé trop vite atteint par le parcours (la vue utilise maintenant celui des Épreuves). Trois contrôles du test lui-même étaient aussi trop larges.
- **Non testé** : téléphone réel ; passage de minuit observé en direct (l'état « limite du jour » est couvert par un test, pas par le parcours navigateur).

## Déploiement
- Mise en ligne le 31/12 à 07:28. SHA sur `develop` : `07a98cb`, branche `feature/267-epreuves-quotidien`. Sauvegarde vérifiée : `dig-20261231-072823-pre-deploy-07a98cb.sqlite`. Base réelle saine et sans perte, journal du service sans erreur.
- **Données** : aucune table, aucune migration, aucune écriture par cette vue. Sur la copie puis sur la base réelle, comptes, sauvegardes, classements et saisons sont identiques après démarrage ; seules s'ajoutent l'annonce du changelog et une ligne d'audit habituelle des trophées.
- **Temps de réponse** : 155 à 540 ms par ouverture de Quotidien, mesurés sur la copie pendant que la suite de tests tournait, donc à la hausse. À alléger si le nombre de joueurs augmente nettement.
- **Retour arrière** : revenir au code `0149035` ; aucune donnée à reprendre.

## Recette UX (captures relues : 320, 390, PC)
- **Tenus** : actions visibles, aucun défilement horizontal, trois onglets sans texte coupé, boutons de 44 px, cinq langues, noms accessibles, aucun badge bêta (U2, U15, U16).
- **U13** : images existantes des quatre épreuves. Les six petites icônes du rappel et le ticket 🎟 restent des emojis, comme les autres repères de Quotidien.
- **U14** : pas d'animation, l'écran ne fait que mener ailleurs.
- **Réserve** : à 320 px, une seule carte entière est visible avant de défiler, sous la carte de connexion du jour.

## API IA
Aucun appel IA.

## Changelog, Bientôt, drapeaux
- Changelog : `2026-12-31-epreuves-quotidien` (nouveauté, majeure, inscrits), publié après 10 min de service.
- Bientôt : rien, tout est livré dans la même session.
- Point « nouveau » : ajouté sur l'onglet Épreuves.
- Drapeaux : aucun changement ; l'onglet suit ceux des épreuves.

## Choix faits seul
- Pas de drapeau séparé : l'onglet disparaît si toutes les épreuves sont fermées.
- Durées indicatives : 1 à 5 min (réflexion), 3 à 5 min (Survie), durée réelle de l'étage pour la Tour.
- Un lieu découvert n'est rappelé qu'après la fiche de retour, qui le montre déjà.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à faire
Rien dans le ticket.

## Stockage
**Nettoyage fin de ticket #267** : 2 élément(s) supprimé(s) (13.3 Mo) · libre 18.11 Go → 18.12 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-267-6i07zp (12.4 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-267/server/data/test-trial-hub-269-277603.sqlite (940 Ko)
- conservé : /home/ubuntu/dig-worktrees/ticket-267 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- supprimés aussi : worktree de mise en ligne et copie de la base ; worktree `ticket-267` retiré après intégration
