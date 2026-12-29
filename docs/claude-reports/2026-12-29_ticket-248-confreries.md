# Ticket #248 : confréries et chantier de la semaine

**EN LIGNE — BÊTA RÉELLE (tous)** pour les confréries, **EN LIGNE — TEST GRATUIT (tous)** pour l'essai. SHA servi : **`81b0e9c`**

Déjà livré : les amis et les visites (#247) → Cette session : petits groupes de 2 à 6 et un ouvrage commun chaque semaine, faisable aussi seul.

## 1. Ticket

[#248, [P1][Social] Confréries](https://github.com/ReC82/Dig/issues/248). GO écrit du propriétaire du 29/12/2026.

## 2. État réel avant

Deux liens entre joueurs existaient : les Compagnies (duos de saison) et les amis. Aucun des deux ne change.

## 3. Ce que le joueur peut faire

- **Créer une confrérie** gratuitement, avec un nom unique contrôlé, puis inviter par pseudo avec suggestions. Une seule confrérie par joueur.
- **La gérer** : accepter, refuser, annuler, exclure, passer le rôle de chef, quitter, dissoudre. Chaque geste sensible demande confirmation. Si le compte du chef disparaît, le plus ancien membre le remplace.
- **Participer au chantier de la semaine**, seulement après avoir touché « Je participe ». Le chef lance ; après 24 h, tout participant prêt le peut.
- **Avancer par des actions habituelles** : 10 blocs cassés à la main, 30 blocs, butin d'expédition ou d'aventure, récolte, nouvelle épreuve réussie. Chacune vaut 1 point, une fois par jour.
- **Prendre jusqu'à 3 lots par semaine**, au choix : 3 bois, 3 pierre ou 1 roseau. L'ouvrage grandit en trois étapes illustrées et reste compté comme trophée.
- **Avancer seul**, avec ou sans confrérie, pour les mêmes lots.

Fichiers principaux : `server/brotherhoodCore.js` (règles), `server/brotherhoods.js`, `server/brotherhoodTrial.js`, `public/js/brotherhood.js`, `public/admin/brotherhood-admin.js`.

## 4. SHA et procédure de test

SHA intégré à `develop` : `81b0e9c101a6bb2dd8e2fa3c38fb610274192bce`. Tests : `node scripts/validate.js`. Parcours navigateur : `test/e2e/brotherhoods-248.e2e.js`.

## 5. Contrôles et limites

### Vérifié automatiquement

- **Tests locaux** : profil CRITIQUE, suite complète de 352 fichiers, 2778 tests sur 2778 verts en 18 min 05 s (arbre `604a876befb5`). Preuve réutilisée pour `develop` et la release, au contenu identique.
- **GitHub Actions** : succès sur [la branche `d3c2018`](https://github.com/ReC82/Dig/actions/runs/52595454781), [develop `81b0e9c`](https://github.com/ReC82/Dig/actions/runs/52596796580) et [main `81b0e9c`](https://github.com/ReC82/Dig/actions/runs/52597207148).
- **Version servie** : `1.0.0+81b0e9c` sur les deux domaines (réponse 200), page chargée sans erreur dans un navigateur.
- **Tests ajoutés (22)** : groupes de 2 à 6, voie seule, invitations, blocage, exclusion, transfert, dissolution, compte suspendu, changement de semaine, plafonds, plusieurs appareils, membre inactif, rattrapage, double lot refusé, classement et Compagnie inchangés, routes HTTP.
- **Navigateur** (serveur de test, deux comptes) : invitation → acceptation → lancement à 2 → lot → ouvrage achevé → départ, voie seule et panel. Captures à 320 (cinq langues), 390 et PC, sans erreur.

### Recette accélérée (#219)

- **Chemin** : Profil → Paramètres → Bêta → « Essayer une semaine de confrérie (1 min) ». Ouvert à tout inscrit, même sans village.
- **Durée** : 9 s mesurées par la session à 4 ; compter 1 min à la main.
- **Attendu à 4** : après le jour 7, équipe 36 / 36, toi 12, trois lots « reçus ». Seul ou à 2 : même principe.
- **Isolé** : coéquipiers simulés, mêmes règles que le vrai jeu, aucun lot réel crédité.
- **Limite** : l'invitation d'un vrai joueur n'est pas simulée.

### À observer à l'usage, sans bloquer

De vrais comptes consentants, un vrai téléphone, et un vrai passage du lundi à minuit.

## 6. Déploiement et essai du propriétaire

- **Mise en ligne** : 29/12/2026 à 20:31 (Bruxelles), `10e22ad` → `81b0e9c`. Sauvegarde vérifiée : `~/backups/dig/dig-20261229-203138-pre-deploy-81b0e9c.sqlite`. Après : `quick_check` = ok, aucune erreur au journal.
- **Base** : douze tables ajoutées, aucune table existante modifiée. Six tables de joueurs identiques avant et après, sur une copie de la production puis en production.

**Retour arrière** : couper `brotherhoods` dans le panel suffit ; l'écran disparaît, points et lots dus sont gardés. Le couper aussi avant de revenir au code `10e22ad`.

**Essai réel à deux comptes**

1. Compte A : Profil → Ma confrérie → Créer une confrérie → pseudo de B → Inviter → « Je participe ».
2. Compte B : Profil → Ma confrérie → Accepter → « Je participe ».
3. Compte A : « Lancer à 2 » → Confirmer. Objectifs affichés : 6, 12 et 18 points ensemble.
4. Chacun casse 10 puis 30 blocs à la main : « Équipe : 4 / 6 ».
5. Le lendemain, une action chacun : 6 points, premier lot à prendre des deux côtés.

**À quatre** : même chose, « Lancer à 4 », objectifs 12, 24 et 36. **Seul** : « Avancer seul cette semaine », objectifs 3, 6 et 9.

**Classement** : Après lancement.

## 7. Barème et chiffres

Tout se règle dans le panel → 🏮 Confréries, avec des bornes et une simulation. Un chantier lancé garde le barème de son lancement.

| Réglage | Valeur | Origine |
|---|---|---|
| Membres | 2 à 6 | ticket |
| Points par jour / par semaine | 2 / 12 | ticket |
| Paliers en équipe | 3, 6, 9 points × participants | ticket |
| Minimum personnel en équipe | 2, 4, 6 | ticket |
| Paliers seul ou en rattrapage | 3, 6, 9 | ticket |
| Lot au choix | 3 bois, 3 pierre ou 1 roseau | choix de la session |
| Objectifs de blocs | 10 et 30 par jour | choix de la session |
| Lancement ouvert aux autres participants | après 24 h | choix de la session |
| Invitations par jour / reçues en attente | 10 / 20 | choix de la session, contre le spam |
| Nouvelle invitation après un refus | 7 jours | choix de la session |
| Créations par joueur | 2 par semaine | choix de la session |

**Résultats de la simulation**

| Points de chacun | Paliers | Lots de chacun | S'ils étaient seuls |
|---|---|---|---|
| 9 (seul) | 3 / 6 / 9 | 3 | 3 |
| 12, 12 | 6 / 12 / 18 | 3, 3 | 3, 3 |
| 12, 0 | 6 / 12 / 18 | 3, 0 | 3, 0 |
| 12, 10, 8, 6 | 12 / 24 / 36 | 3, 3, 3, 3 | 3, 3, 2, 2 |
| 12, 12, 12, 2 | 12 / 24 / 36 | 3, 3, 3, 1 | 3, 3, 3, 0 |
| 12, 12, 0 | 9 / 18 / 27 | 3, 3, 0 | 3, 3, 0 |

L'équipe aide les joueurs un peu moins présents, un membre inactif ne reçoit rien et ne bloque personne, et le maximum reste de 3 lots.

**Poids dans l'économie** (production lue le 29/12, 7 comptes) :

- **Maximum par joueur et par semaine** : 9 bois, 9 pierre ou 3 roseaux.
- **Bois** : 151 unités sont venues de 47 lignes d'expédition en trois jours, soit environ 3 par ligne. Le maximum hebdomadaire vaut donc à peu près trois expéditions.
- **Pierre** : 510 unités minées depuis le 16/12, tous joueurs confondus. 9 par semaine reste marginal.
- **Roseau** : 5 unités en 4 lignes ; c'est le lot le plus utile, d'où une seule unité.
- **Réserve** : 7 comptes et trois jours d'expéditions font un petit échantillon. À relire dans le panel (« Lots remis par semaine ») après deux ou trois semaines.

**Autres choix**

- **Actions sans village** : les deux objectifs de blocs suffisent pour les 2 points du jour, donc un nouveau joueur peut tout obtenir.
- **Départ ou exclusion** : les points donnés restent à l'équipe, les lots gagnés restent au joueur, et il continue seul.
- **Lots oubliés** : récupérables pendant 12 semaines.
- **Même adresse IP** : simple signal dans le panel, aucun blocage. Une famille ou une école partage la même.
- **Être membre ne donne pas de droit de visite** : seule l'amitié le donne.
- **Pas de notification téléphone** : la cloche signale les invitations et les lots.

## 8. Décisions demandées

Aucune décision utilisateur nécessaire.

## 9. Reste

Rien dans le périmètre du ticket. Les noms de matériaux restent en anglais dans la version italienne, comme ailleurs dans le jeu.

## API IA

Quatre appels image `gpt-image-2.5-flare`, un essai chacun : icône de la confrérie et trois étapes de l'ouvrage. Coût estimé : 0,28 USD. Cumul de décembre selon `ai-usage.js` : 39,61 USD.

## Recette UX

Tenus sur captures 320, 390 et PC : aucun défilement horizontal, aucun texte coupé, action principale visible sans défiler, règles derrière ⓘ, boutons d'au moins 44 px, Retour et Échap, mouvement réduit, aucun mot de bêta dans les écrans, illustrations propres (U13), animation courte à chaque étape (U14). Corrigé à la relecture : boutons de l'essai collés au bord, champs du panel mal alignés. Non testé sur un vrai téléphone.

## Drapeaux, changelog, Bientôt

- **Drapeaux** : `brotherhoods` absent → public ; `brotherhoods_trial` absent → test gratuit. Audit : 0 restreint, 0 à examiner.
- **Changelog joueur** : `2026-12-29-confreries` (nouveauté). **Point « nouveau »** : Profil › Ma confrérie.
- **Bientôt** : aucune annonce n'existait pour cette fonction et elle est livrée ouverte, donc rien à ajouter ni à remplacer.

## Nettoyage

Serveurs de test arrêtés, bases de test et copie de la production supprimées, worktree de release retiré. Le worktree du ticket est retiré après l'intégration de ce rapport.

**Nettoyage fin de ticket #248** : 1 élément(s) supprimé(s) (5.2 Mo) · libre 19.92 Go → 19.93 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-248-TOFcmF (5.2 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-248 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
