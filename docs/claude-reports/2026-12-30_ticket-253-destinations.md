# Ticket #253 : Exploration, expéditions par destination

**EN LIGNE — BÊTA RÉELLE (tous)**. SHA servi : **`ab3f929`**

Déjà livré : expéditions choisies depuis la fiche d'un Digling, fenêtre « Aventures » à part → Cette session : une vue Exploration où l'on choisit d'abord le lieu, avec tout ce qu'il contient et les vraies chances, puis qui envoyer.

## 1. Ticket

[#253, [P1][Diglings/Exploration] Expéditions par destination](https://github.com/ReC82/Dig/issues/253). GO écrit du propriétaire du 29/12/2026, complété par ses commentaires de 14:22 (expédition ≠ aventure), 14:32 (durées de #254 et #256) et 16:10 UTC (graines, #227).

## 2. État réel avant

- Pour savoir où trouver des roseaux, il fallait ouvrir la fiche d'un Digling, puis chaque lieu. Aucune recherche par ressource, aucune chance affichée hors graines.
- Les roseaux n'étaient rapportés que par les herbivores et les omnivores.
- La chance de graine était la même partout : 6,25 %. En production, 2 graines pour 47 expéditions parties.

## 3. Ce que le joueur peut faire

- **Ouvrir Exploration** depuis Mes Diglings, la fiche d'un Digling, la maison ou un atelier. Trois onglets : 🧺 Expéditions, 🧭 Aventures, ⏱️ En cours.
- **Chercher une ressource** : seuls les lieux qui en ont restent, avec la chance et le nombre de ses Diglings capables. « Toutes les graines » les montre toutes.
- **Lire la fiche d'un lieu** : tout ce qu'il contient, rangé en Toujours, Construction, Récoltes, Chasse et pêche, Graines. Chaque ligne donne quantité, vraie chance et régime demandé.
- **Choisir un ou plusieurs Diglings** : disponibles d'abord, les autres grisés avec la raison et le temps. L'écran montre le butin possible avant de confirmer.
- **Envoyer un groupe** : chacun a son résultat. Un Digling fatigué ne bloque pas les autres, et l'écran dit pourquoi il est resté.
- **Rester sur le lieu** après le départ, suivre les retours et récupérer sur place, un par un ou tous ensemble.
- **Partir du manque** : dans un atelier, « 🧭 Trouver : Roseaux » ouvre directement les bons lieux. Même chose pour les graines, depuis les cultures.
- **Lieux exclusifs de Niviko** : à part, avec leur limite du jour (2 par compte, inchangée). Lieux inconnus : seulement leur nombre.

Fichiers principaux : `public/js/adventures.js`, `public/css/adventures.css`, `server/creatureForage.js`, `server/creatureExplore.js`, `server/adventures.js`, `server/adventureRoutes.js`, `public/js/village.js`.

## 4. SHA et procédure de test

SHA intégré à `develop` : `ab3f929291f901b1a73e9b275264687da36dbf6a`. Tests : `node scripts/validate.js`. Parcours navigateur : `test/e2e/destinations-253.e2e.js`.

## 5. Règles : le lieu décide

Une seule table par lieu sert à l'écran, à la simulation et au tirage. Le nombre de trouvailles par sortie ne change pas (1 ou 2).

| Règle | Avant | Après |
|---|---|---|
| Chance de graine, 7 lieux à culture ordinaire | 6,25 % | 12,5 % |
| Chance de graine, 3 lieux à graine rare seule | 6,25 % | 6,25 % |
| Rives du lac : blé / lampiole | 3,13 % / 3,13 % | 9,38 % / 3,13 % |
| Bonus de niveau sur la graine | +0,25 point par niveau, +2,25 au plus | inchangé |
| Roseaux, saxifrages | herbivore, omnivore | tous les régimes |
| Viande, cuir, croc, corne, plumes, poisson, baies… | selon le régime | inchangé |

Simulation avec le vrai code des deux versions, 20 000 sorties par ligne :

| Rives du lac | Graine avant → après | Roseaux avant → après |
|---|---|---|
| Herbivore | 6,2 → 12,4 % | 40,0 → 40,0 % |
| Omnivore | 6,3 → 12,8 % | 17,6 → 17,6 % |
| Carnivore | 6,2 → 12,3 % | 0 → 24,2 % |
| Insectivore | 6,5 → 12,4 % | 0 → 40,1 % |
| Piscivore | 6,1 → 12,3 % | 0 → 40,0 % |

| Diglings envoyés une fois en Lisière | Au moins une graine, avant → après | Graines en moyenne, avant → après |
|---|---|---|
| 1 | 6,3 → 13,6 % | 0,06 → 0,14 |
| 5 | 27,5 → 49,2 % | 0,31 → 0,64 |
| 20 | 72,9 → 92,7 % | 1,25 → 2,50 |
| 200 | 100 → 100 % | 12,5 → 25,1 |

**Contrepartie à connaître** : le nombre de trouvailles étant fixe, un roseau prend parfois la place d'une prise. Aux Rives du lac, un piscivore rapporte en moyenne 1,58 poisson au lieu de 2,25, plus 0,45 roseau. Cela ne concerne que les carnivores, insectivores et piscivores. Herbivores et omnivores : aucun changement dans aucun lieu, vérifié par un test.

**Pour changer une chance** : panel → Diglings → Tests admin → « Régimes et butins naturels » → « Chaque lieu ». Le panel montre l'effet réel et journalise. Vider la case rend le taux commun (6,25 %).

## 6. Contrôles et limites

### Vérifié automatiquement

- **Tests locaux** : profil CRITIQUE, 357/357 fichiers, 2823/2823 tests verts en 18 min 31 s (arbre `2b3792670de2`). Preuve réutilisée pour `develop` et la release, même contenu.
- **GitHub Actions** : succès sur la [branche](https://github.com/ReC82/Dig/actions/runs/52636734517), sur [develop](https://github.com/ReC82/Dig/actions/runs/52639838797) et sur [main](https://github.com/ReC82/Dig/actions/runs/52640241721).
- **Version servie** : `1.0.0+ab3f929` sur `dig.lodygames.com` et `dig.lodylands.com`.
- **Chances affichées** : comparées à 3 000 tirages pour chacun des 10 lieux et des 5 régimes, écart dans la marge statistique.
- **Tests ajoutés (9)** : table unique, même graine pour tous les régimes, lieu sans graine, pas de cuir au lac, niveau, envoi partiel sans double débit, retour d'un lieu, anciens départs intacts, lieux inconnus tus, panel, essai isolé.
- **Navigateur** (serveur de test) : 74/74 contrôles du parcours principal, plus l'essai accéléré. Double appui, F5, second passage, coupure de réseau, Retour du téléphone, cinq langues à 320 px.
- **Anciens parcours adaptés et relancés** : aventures 104/104, expédition ≠ aventure de #252 14/14, Niviko (#229) vert. Ce dernier échoue s'il est lancé dans l'heure après minuit : son script recule les départs d'une heure, donc à la veille, et le compteur du jour repart. Rejoué en restant dans la même journée, il passe entièrement ; le jeu n'est pas en cause, le script versionné reste à corriger.
- **200 Diglings et 8 lieux** : fenêtre ouverte en 0,85 s environ sur une machine au repos (2,6 à 8 s quand plusieurs navigateurs de test tournaient en même temps) ; calcul du serveur 0,24 s (0,18 s avant, avec moins d'informations).

### Limites

- **Italien** : les textes de la fenêtre sont traduits, mais les noms des lieux et du bois s'affichent en anglais, comme ailleurs dans le jeu.
- **Favoris et tri des lieux** : gardés sur l'appareil.
- **Durée propre à chaque Digling** : le sélecteur affiche déjà la durée calculée par le serveur ; elle deviendra différente d'un Digling à l'autre avec #254 et #256.
- **#227 n'est pas terminé** : ce ticket applique seulement les 12,5 %. Le contrôle des vrais tirages et la garantie au dixième retour restent à faire dans #227. Son état chez le superviseur est « en attente du propriétaire », alors que tu l'as relancé : il faut le remettre en file.

### Recette accélérée (#219)

Paramètres → Bêta → « 🧺 Essayer les destinations (1 min) ». Deux Diglings prêtés, deux lieux, 3 secondes par sortie. Joué en 13 secondes pour trois sorties. Attendu : même chance de graine pour les deux Diglings, prises différentes selon le régime, roseaux possibles pour les deux au lac. Rien de réel n'est utilisé ni gagné. Ouvert à tous, même sans village.

### À observer à l'usage, sans bloquer

Le rythme réel des graines sur plusieurs jours.

## 7. Déploiement et essai du propriétaire

En production depuis le 30/12/2026 à 00:50 (Bruxelles), `cdd8497 → ab3f929`. Sauvegarde vérifiée avant : `dig-20261230-005015-pre-deploy-ab3f929.sqlite`. Répétition préalable sur une copie de la base : empreintes identiques, copie supprimée. Après : journal sans erreur, base saine, comptes, classements clos, ligues, Diglings et expéditions identiques à la sauvegarde. La page d'accueil s'ouvre sans erreur ; les écrans connectés ont été vus sur le serveur de test, pas avec un compte de production ni sur un vrai téléphone.

**Retour arrière** : redéployer `cdd8497`. Aucune migration. L'ancienne version ignore les chances par lieu et retrouve 6,25 % ; les sorties en cours gardent leur butin.

**Essai (2 min)**

1. Collection → Diglings → Exploration.
2. Dans « Que cherches-tu ? », choisis Roseaux, puis touche Rives du lac.
3. Touche « Choisir un Digling », prends-en deux, lis le butin possible et confirme.
4. L'onglet « En cours » les montre avec leur temps de retour.
5. Pour voir un retour sans attendre : Paramètres → Bêta → « Essayer les destinations ».

**Classement** : Après lancement.

## 8. Choix faits, réglables

- **12,5 %** : ton chiffre du 29/12 pour les graines ordinaires, appliqué par lieu.
- **Graines rares** (lampiole, racine dorée, airelle) : gardées à leur chance d'avant, car leurs cultures durent 24 h.
- **60 Diglings au plus par envoi**, comme « Tout récupérer ».
- **Aventure** : un seul Digling à la fois, règles inchangées.
- **Trouvaille vide** : quand rien dans un lieu ne convient au régime d'un Digling, une récolte ouverte à tous garde une chance normale au lieu de devenir certaine.

## 9. Recette UX, API IA, annonces

- **Recette UX** : U1 à U17 tenus sur les captures à 320, 390 et PC. Action principale visible sans défiler, aucun défilement horizontal, cibles d'au moins 44 px, aucun mot « bêta » dans la fenêtre. U13 : les images des lieux et des ressources sont celles du jeu ; les pictogrammes des onglets restent des emoji (lot graphique #167).
- **API IA** : aucun appel IA.
- **Changelog joueur** : `2026-12-29-expeditions-destinations` (nouveauté).
- **Onglet Bientôt** : aucune annonce n'existait ; la fonction est livrée directement.
- **Drapeaux** : `places_trial` ajouté, OFF → TEST gratuit pour tous. Inventaire après : 69 lignes, aucune restriction, rien à examiner.
- **Point « nouveau »** : aucun, la zone était déjà signalée sous Aventures.

## 10. Nettoyage

**Nettoyage fin de ticket #253** : 3 élément(s) supprimé(s) (778.1 Mo) · libre 19.30 Go → 20.05 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-253-2FhSqB (88.8 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-ab3f929 (344.5 Mo)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-253 (344.7 Mo)

Conservées hors dépôt : dix captures, dans `~/.local/state/dig-orch/reports/ticket-253-captures`.
