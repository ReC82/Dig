# Ticket #260 : une partie gratuite par jour et par épreuve, puis en gemmes

**EN LIGNE — BÊTA RÉELLE (tous)** ; essai rapide **EN LIGNE — TEST GRATUIT (tous)**. SHA servi : **`54018f9`**

Déjà livré : quatre épreuves jouables sans limite et sans coût → Cette session : une partie gratuite par jour dans chacune, puis 1, 2, 4, 8… gemmes, avec prix affiché et confirmation avant chaque dépense.

## 1. Ticket

[#260, [P1][Épreuves] Une partie gratuite par jour et coût progressif](https://github.com/ReC82/Dig/issues/260). GO écrit du propriétaire du 29/12/2026.

## 2. État réel avant

- Résonance des filons, Galeries oubliées et Tour des mineurs : parties gratuites et illimitées.
- Épreuve des profondeurs (Survie) : 15 d'énergie du Digling par partie, rien d'autre.
- Aucun compteur commun entre ces épreuves.

## 3. Ce que le joueur voit

- **Page Épreuves** : une étiquette par épreuve, « Gratuit », puis « 1 💎 », « 2 💎 »… ou « Demain » quand la limite est atteinte.
- **Dans une épreuve** : « 1 partie gratuite aujourd'hui », puis le temps restant avant la prochaine gratuite et le solde.
- **Avant une partie payante** : le prix, le solde qui restera, l'heure du retour gratuit, et « Récompense déjà reçue » si rejouer ne rapporte plus rien. « Retour » ne coûte rien.
- **Reprendre** une grille, une Survie en pause ou une partie après un rechargement : gratuit, sur le même appareil ou un autre.
- **Abandonner** : la partie reste comptée. C'est écrit avant de lancer.
- **Depuis une salle enfouie ou la fiche d'un Digling** : même épreuve, même compteur. Ouvrir une épreuve, lire ses règles ou ses niveaux ne compte pas.

## 4. SHA et procédure de test

SHA intégré à `develop` : `54018f95d8ee98638d326b26e04165fa7608bf91`. Branche `feature/260-parties-gratuites`. Tests : `node scripts/validate.js`. Navigateur : `test/e2e/plays-260.e2e.js`.

Fichiers principaux : `server/challengePlays.js` (compteur, prix, débit), `server/logicGame.js`, `server/tower.js`, `server/survival.js` (départ), `server/playsTrial.js` (essai), `public/js/plays.js` (affichage et confirmation), `public/admin/challenges-admin.js` (panel).

## 5. Barème en ligne

Identique pour les quatre épreuves, compté séparément dans chacune. La journée va de minuit à minuit, heure de Bruxelles.

| Partie du jour | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|
| Prix | gratuit | 1 💎 | 2 💎 | 4 💎 | 8 💎 | 16 💎 | 32 💎 | 64 💎 | fermé jusqu'à minuit |
| Total dépensé | 0 | 1 | 3 | 7 | 15 | 31 | 63 | 127 | |

**Pour changer une valeur** : panel → 🧩 Épreuves → « Parties du jour ». Par épreuve : règle active, nombre de gratuites, prix de base, multiplicateur, maximum. Le panel montre aussi les prix obtenus, les parties et gemmes du jour et de la semaine, les dernières parties, et permet de remettre à zéro le compteur du jour d'un joueur, sans rendre de gemme.

### Ce qu'une gemme rapporte vraiment

- **Niveaux et étages** : chaque récompense tombe une seule fois par compte. Payer permet de l'avoir plus tôt, jamais deux fois.
- **Tour finie en un jour** (six étages, puis le défi du jour) : 7 parties, 63 gemmes. Sans payer, un étage par jour : 0 gemme en 7 jours. Le dernier étage donne 8 bois, 4 herbes et 1 rune pour 16 gemmes.
- **Filons et Galeries** : même calcul, six niveaux et une grille du jour.
- **Une fois tout réussi** : seul le défi du jour rapporte encore, et la partie gratuite suffit. Une gemme de plus rapporte alors 0.
- **Survie** : chaque palier paie une fois par jour. Une deuxième partie ne paie que les paliers pas encore atteints, et coûte 15 d'énergie en plus de la gemme.
- **Classement, XP de compte, duels** : aucun effet.
- **Solde des joueurs aujourd'hui** (7 comptes) : médiane 3 gemmes, un quart en a 6 ou plus. La connexion quotidienne a donné 20 gemmes en 34 jours de connexion. La plupart pourront payer une ou deux parties, pas plus. Le barème pousse donc à revenir le lendemain plutôt qu'à dépenser.

## 6. Contrôles et limites

### Vérifié automatiquement

- **Tests locaux** : profil CRITIQUE, 362/362 fichiers, 2876/2876 tests verts en 19 min 12 s (arbre `df32f86a5666`). Preuve réutilisée pour `develop` et la release, même contenu.
- **GitHub Actions** : succès sur la [branche](https://github.com/ReC82/Dig/actions/runs/52667478659), [develop](https://github.com/ReC82/Dig/actions/runs/52670152018) et [main](https://github.com/ReC82/Dig/actions/runs/52670475331).
- **Version servie** : `1.0.0+54018f9` sur `dig.lodygames.com` et `dig.lodylands.com`.
- **Tests ajoutés (19)**, `test/challenge-plays-260.test.js` et `test/challenge-plays-http-260.test.js` : prix jusqu'à la limite, solde trop court, prix périmé, double clic, deux appareils au même instant, panne à l'ouverture (rien n'est débité), Digling sans énergie (rien n'est débité), reprise le lendemain, grille commencée avant la règle, minuit en hiver, en été et au changement d'heure, défi du jour commencé avant minuit, récompense unique, réglages, essai isolé pour un compte standard et pour `lody`.
- **Navigateur** (serveur de test) : tous les contrôles du parcours sont verts à 320 px en français, 390 px en néerlandais, PC en anglais, plus le panel. Dernier passage complet : 132 sur 133, l'échec venant d'un numéro d'œuf en double créé par le script ; corrigé, puis ce morceau repassé seul, vert.
- **Anciens parcours des épreuves**, règle coupée : Filons 120/120, Galeries 121/121, Tour 93/93, Survie 102/102, Salles 84/84. Un premier passage de Survie, Tour et Salles avait échoué : deux navigateurs à la fois saturaient la machine, et le script de la Survie cherchait une tuile déplacée par #252. Script corrigé.

### Recette accélérée (#219)

Paramètres → Bêta → « Essayer les parties gratuites et payantes » : 7 gemmes d'essai, une partie gratuite, puis 1, 2 et 4 gemmes, puis un solde trop court, puis « Passer minuit ». 20 à 25 secondes mesurées dans le navigateur, environ une minute à la main. Le prix, le devis et la remise à zéro viennent du vrai moteur ; la partie elle-même est remplacée par deux boutons, « Réussir » et « Abandonner ». Rien de réel n'est utilisé ni gagné.

### Recette UX

- **Tenus** : prix visible avant de lancer, bouton principal visible sans défiler dans la Tour, la Survie et la confirmation, rien de coupé ni de défilement horizontal à 320, 390 et PC, règles repliées, aucun mot de développement, boutons d'au moins 44 px, bouton Retour (U1–U12, U15–U17).
- **U13 (visuels)** : aucun nouvel objet de jeu, images existantes. Les gemmes gardent le symbole 💎 utilisé partout.
- **U14 (animations)** : aucune ajoutée. Le bouton de paiement s'active après une demi-seconde, pour qu'un double appui n'achète rien.

### Limites

- **Réponse perdue juste après un paiement** (coupure réseau) : comme pour les achats du village, l'ancienne sauvegarde de l'appareil peut être renvoyée et rendre la gemme. L'erreur est toujours en faveur du joueur.
- **Survie commencée avant minuit et finie après** : la partie compte pour le jour du départ, les paliers pour le jour de l'arrivée, comme avant.
- Pas testé sur un vrai téléphone.

### À observer à l'usage, sans bloquer

Combien de joueurs paient une deuxième partie, et si la limite de 8 est un jour atteinte.

## 7. Déploiement et essai du propriétaire

En production depuis le 30/12/2026 à 04:23 (Bruxelles), `c8b6bea → 54018f9`. Sauvegarde vérifiée avant : `dig-20261230-042302-pre-deploy-54018f9.sqlite`. Répétition préalable sur une copie de la base : empreintes identiques, copie supprimée. Après : journal sans erreur, base saine ; comptes, sauvegardes, classements, inventaires, Diglings et parties d'épreuves identiques à la sauvegarde. La page d'accueil s'ouvre sans erreur sur téléphone et PC. Aucune vraie partie n'a été lancée en production.

**Migration** : deux tables ajoutées, aucune ligne de joueur modifiée. Les compteurs partent de zéro à la mise en ligne ; les parties d'avant ne sont pas facturées et une grille déjà commencée se termine gratuitement.

**Retour arrière** : panel → 🧩 Épreuves → Parties du jour → décocher « Règle active ». Les épreuves redeviennent libres aussitôt. Puis le code `c8b6bea` si besoin. Ne pas restaurer la base.

**Essai (2 min)**

1. Paramètres → Bêta → « Essayer les parties gratuites et payantes » → jouer la gratuite, puis payer 1, 2 et 4 gemmes d'essai → lire « Il te manque » → « Passer minuit ».
2. En vrai : Mine → Épreuves → Tour des mineurs → Commencer · Gratuit → abandonner. Le bouton affiche « 1 💎 ».
3. Toucher ce bouton, lire la confirmation, puis « Retour » : le solde n'a pas bougé.

**Classement** : Après lancement.

## 8. Choix faits seul

- **Limite de 8 parties par jour** : valeur du ticket. La huitième coûte déjà 64 gemmes.
- **Partie gratuite** : la Tour et la Survie partent dès le premier appui, le bouton disant « Gratuit ». Filons et Galeries demandent confirmation, car toucher un niveau sert aussi à le regarder.
- **Coupure d'urgence** : « Règle active » au panel, plutôt qu'un drapeau de plus.
- **Texte de la Tour** : « Essais illimités et gratuits » retiré, devenu faux.
- **Changelog** : `2026-12-30-epreuves-parties-du-jour` (nouveauté). **Bientôt** : aucune annonce n'existait, livraison directe. **Point rouge** : aucun, ce n'est pas une nouvelle zone.
- **Drapeaux** : `plays_trial` créé, ouvert en essai gratuit pour tous. Aucune fonction restreinte avant comme après.

### API IA

Aucun appel IA.

## 9. Décisions demandées

Aucune décision utilisateur nécessaire.

## 10. Reste à faire

- Rien pour #260.

**Nettoyage de fin de ticket** : dossier de session (189,2 Mo), worktree de release (349,9 Mo) et worktree du ticket supprimés ; branche conservée ; aucun échec.
