# Ticket #186 — [P2][Diglings] Expéditions : progression visuelle et sens de marche

https://github.com/ReC82/Dig/issues/186 · Sessions DIGORCH du 26/12/2026 et du 28/12/2026

# Reprise du 28/12/2026 — aller-retour continu

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`a52b210`, 28/12/2026 12:24), en attente de ta recette.**
Classement : **Après lancement** (visuel, non bloquant pour le MVP).

Déjà livré : Diglings orientés tête vers leur destination → Cette session : trajet continu, au bout du décor à la moitié du temps.

## Résultat
Le Digling avance maintenant à vitesse constante : il atteint la droite du décor **à la moitié du temps**, fait demi-tour, puis revient à son
point de départ **pile à la fin**.

| Expédition de 30 min | Temps écoulé (barre) | Avant | Maintenant |
|---|---|---|---|
| Retour dans 24 min | 20 % | 60 % du chemin | **40 %** |
| Retour dans 22 min 30 | 25 % | 75 % | **50 %** |
| Retour dans 15 min | 50 % | au bout, à l'arrêt | **au bout, demi-tour** |
| Retour dans 7 min 30 | 75 % | 75 % | **50 %, sur le retour** |
| Retour dans 3 min | 90 % | 30 % | **20 %, sur le retour** |
| Fin | 100 % | point de départ | point de départ |

- **Texte** : « En chemin… », puis « Explore … » autour de la moitié (45 à 55 % du temps), puis « Sur le retour… ». Le Digling ne s'arrête pas
  pendant « Explore ».
- **Même règle partout** : expéditions réelles et d'essai, sorties hivernales de Niviko, aventures d'essai, démonstration animée.
- **Rien ne change** dans les durées, les butins, la stamina, l'XP ni les accès.

![Du départ à l'arrivée, cinq Diglings](img/2026-12-28_ticket-186-aller-retour.webp)

(Colonnes : Opalisse d'essai 30 min, Niviko 2 h, Nacrelle 2 h, Pebbo réel 30 min, Mousselin réel 4 h. Lignes : départ, 20 %, 25 %, 50 %, 75 %, 90 %, arrivée.)

## Cause
Le trajet était découpé en trois tiers (aller, sur place, retour). Le Digling parcourait donc tout l'aller en un tiers du temps, ce qui le
montrait trop loin par rapport à la barre. Pebbo et Opalisse utilisent le même affichage : aucune différence entre réel et essai n'a été trouvée, et
les 21 illustrations de Diglings, œufs de progression compris, ont été relues : leur sens est correct.

## Fichiers
- `public/js/creatures.js` : place calculée sur le seul temps écoulé, sans pause ; marche animée tant que le Digling avance.
- `public/css/creatures.css` : mouvement « renifle sur place » retiré, il n'y a plus d'arrêt.
- `server/creatureExplore.js` : bornes des textes à 45 % et 55 % (affichage seul).
- Tests : `test/expedition-walk-186.test.js`, `test/creatures-explore-158.test.js`, parcours navigateur #186, #185 et #158.

## Vérifications
- **Tests locaux** : profil CRITIQUE, 320/320 fichiers, 2496/2496 verts en 16 min 06 s (arbre `0d5610ad136e`). Preuve réutilisée pour `develop` et la release, au contenu identique.
- **GitHub Actions** : branche `5e5b78e` success (https://github.com/ReC82/Dig/actions/runs/52281548421) ; develop `a52b210` success (https://github.com/ReC82/Dig/actions/runs/52284446743) ; main `a52b210` success (https://github.com/ReC82/Dig/actions/runs/52284809787).
- **Parcours Chromium #186 : 83/83.** Cinq Diglings, réels et d'essai, à neuf moments du trajet ; réouverture de l'onglet, rechargement,
  échéance atteinte page ouverte, 320 / 390 / PC, mouvement réduit.
- **Trajet complet en temps réel** (40 s, horloge non simulée, base de test) : 39 relevés par Digling, un par seconde. Vitesse constante, aucun saut,
  écart maximal de 1,2 % du chemin (glissement d'une seconde de l'affichage compris).
- **Écrans qui partagent la scène** : démonstration animée 23/23, aventures 48/48.
- Tests unitaires : 15 min, 30 min, 2 h et 4 h contrôlés seconde par seconde.
- **Non vérifié** : téléphone réel ; vidéo (captures et relevés successifs à la place). Le parcours `explore-158.e2e.js` a été mis à jour
  mais pas relancé : il attend encore une ancienne présentation des lieux.

## Déploiement
- Branche `fix/186-expedition-progression` ; SHA `develop` et déployé : **`a52b210`**.
- Version servie : `1.0.0+a52b210` sur dig.lodygames.com et dig.lodylands.com.
- Copie de la base de production démarrée sur la release : santé correcte, données joueurs identiques. Aucune migration.
- Après déploiement : contrôle de la base correct, aucune erreur au journal, données joueurs identiques à la sauvegarde.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261228-122404-pre-deploy-a52b210.sqlite`.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 44b48e4` puis `sudo systemctl restart dig`.

## Test à faire dans le jeu (1 min)
1. Recharger la page, puis Collection → Diglings.
2. Lancer une expédition de 30 min, ou en ouvrir une en cours.
3. Attendu : à « Retour dans 24 min », le Digling n'est pas encore au milieu du décor. À « Retour dans 15 min », il est tout à droite et se
   retourne. À « Retour dans 3 min », il est près de son point de départ, tête à gauche.

Pour voir un trajet complet sans attendre : même onglet, ouvrir la démonstration animée d'Opalisse (18 s en boucle).

## Choix faits seul
- **« Explore » entre 45 et 55 % du temps** : assez pour être lu, sans pause du Digling. Deux valeurs à changer ensemble (`PHASE_DEPART` et
  `PHASE_RETURN` côté serveur, `TRIP` côté écran), sans effet sur le jeu.
- **Aventures et démonstration alignées** : elles utilisent la même scène ; deux trajets différents auraient été incohérents.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Suivi
- **Changelog joueur** : `2026-12-28-diglings-aller-retour` (correction, mineure). **Onglet Bientôt** : rien, c'est une correction. **Drapeaux** : aucun touché.
- **API IA** : aucun appel IA.
- **Recette UX** : captures 320 / 390 / PC relues ; aucun débordement, mouvement réduit respecté (U13, U14, U15 tenus). À 320 px, le texte et le temps
  restant passent sur deux lignes, comme avant.
- **Nettoyage** : dossier de session (37 Mo) et dossier de release supprimés, dossier de travail du ticket retiré ; branche conservée.
- **Reste à faire** : rien dans ce ticket.

---

# Session du 26/12/2026 (historique : trajet en trois tiers, remplacé le 28/12)

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`407ddac`, 26/12/2026 19:47), en attente de ta recette.**
Classement : **Après lancement** (visuel, non bloquant pour le MVP).

## Résultat
Les Diglings partent et reviennent maintenant **tête en avant**, et leur place dans le paysage suit le temps restant.

- **Trajet en trois tiers égaux** : aller, exploration sur place, retour. Avant, le retour tenait dans les 10 derniers % du temps.
- **À 1 minute de la fin d'une expédition de 30 min**, Opalisse est presque rentrée (10 % du chemin à faire). Elle atteint
  son point de départ quand le compte à rebours arrive à zéro, pas avant.
- **Position, étape, barre et temps restant** viennent des mêmes dates de départ et de fin, envoyées par le serveur. Aucun saut
  entre les étapes ; après un rechargement, tout reprend au même endroit.
- **L'étape « Départ… » s'appelle « En chemin… »**, car elle dure maintenant un tiers du trajet (4 langues).

![Opalisse 30 min, Niviko 2 h, Nacrelle 2 h : du départ à l'arrivée](img/2026-12-26_ticket-186-trajet.webp)

(Colonnes : Opalisse 30 min, Niviko 2 h, Nacrelle 2 h. Lignes : départ, 20 %, 50 %, 68 %, 85 %, 1 min restante, arrivée.)

**Rien ne change** dans les durées, les butins, la stamina, les règles ni les accès. Le calcul du temps par le serveur était juste :
seule la mise en scène était en cause.

## Cause
1. L'image était retournée au retour sans tenir compte du côté vers lequel l'espèce regarde. Sur les 14 espèces illustrées, 11 regardent
   à gauche (dont Opalisse et Niviko) et 3 à droite (Aerolo, Nacrelle, Prismalo) : la plupart marchaient à reculons.
2. Le Digling avançait vers le lieu pendant 90 % du temps, puis revenait en 10 %.

## Fichiers
- `server/creatureFacing.js` (nouveau) : orientation de chaque illustration. `server/creatures.js` l'envoie avec la fiche.
- `server/creatureExplore.js` : bornes d'affichage des étapes (1/3 et 2/3), envoyées à l'écran.
- `public/js/creatures.js`, `public/css/creatures.css` : place, sens, pause des animations hors écran.
- Tests : `test/expedition-walk-186.test.js`, `test/e2e/expedition-walk-186.e2e.js`.

## Vérifications
- **Tests locaux** : profil CRITIQUE, 289/289 fichiers, 2219/2219 verts en 14 min 44 s (arbre `3d9945e81540`). Preuve réutilisée pour `develop` et la release, au contenu identique.
- **GitHub Actions** : branche `e13e386` success (https://github.com/ReC82/Dig/actions/runs/51989931654) ; develop `407ddac` success (https://github.com/ReC82/Dig/actions/runs/51991743167) ; main `407ddac` success (https://github.com/ReC82/Dig/actions/runs/51992240803).
- **Parcours Chromium** : 47/47, horloge simulée. Opalisse 30 min, Niviko 2 h et Nacrelle 2 h à 1, 20, 50, 66, 68 et 85 % du temps,
  à 1 min et à zéro ; échéance atteinte page ouverte ; rechargement ; 320 / 390 / PC ; pause hors écran ; mouvement réduit.
- Test unitaire : trajet contrôlé seconde par seconde pour 30 min, 2 h et 4 h.
- **Non vérifié** : téléphone réel, vidéo (les preuves sont des captures), et les 11 autres espèces en mouvement (leur orientation a été relevée
  à l'œil sur l'illustration). Le parcours `explore-158.e2e.js` a reçu le nouveau libellé mais n'a pas été relancé : il attend encore
  l'ancienne « Vieille carrière », retirée le 25/12.

## Déploiement
- Branche `fix/186-expedition-progression`, SHA `develop` et déployé : **`407ddac`**. Version servie : `1.0.0+407ddac` sur dig.lodygames.com et dig.lodylands.com.
- Copie de la base de production démarrée sur la release : santé correcte, données joueurs identiques. Aucune migration.
- Après déploiement : contrôle de la base correct, aucune erreur au journal, données joueurs identiques à la sauvegarde.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261226-194743-pre-deploy-407ddac.sqlite`.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 1f71159` puis `sudo systemctl restart dig`.

## Test à faire dans le jeu (1 min)
1. Recharger la page, puis Collection → Inventaire → Diglings.
2. Ouvrir une expédition en cours, ou en lancer une.
3. Attendu : premier tiers, le Digling va vers la droite, tête à droite. Dernier tiers, il revient vers la gauche, tête à gauche.
   À « Retour dans 1 min », il est tout près de son point de départ.

## Choix faits seul
- **Trois tiers égaux** : le plus simple à lire. Réglable en une ligne (`PHASE_DEPART`, `PHASE_RETURN`), sans effet sur le jeu.
- **Orientation liée à l'image, pas à l'espèce** : une nouvelle illustration peut regarder ailleurs. Une image inconnue est supposée
  regarder à gauche. Un test échoue si une illustration ajoutée au dépôt n'est pas renseignée ; **une image appliquée
  seulement depuis l'atelier du panel n'est pas couverte par ce test**.
- **Paysage qui défile et marche à plusieurs poses : non faits.** Le ticket demandait d'attendre le prototype d'animation #185, encore bloqué.
  À la reprise de #185, sa gestion du sens de marche devra se brancher sur celle-ci (conflit de code prévisible dans `creatures.js`).

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Suivi
- **Changelog joueur** : `2026-12-26-diglings-marche-expedition` (correction, mineure).
- **Onglet Bientôt** : rien, c'est une correction. **Drapeaux** : aucun touché.
- **API IA** : aucun appel IA.
- **Recette UX** : captures 320 / 390 / PC relues ; pas de débordement, actions visibles, mouvement réduit respecté (U13, U14 tenus).
  À 320 px, l'étape et le temps restant passent sur deux lignes, comme avant.
- **Nettoyage** : dossier de session (15,8 Mo) et dossier de release (256 Mo) supprimés, dossier de travail du ticket retiré ; branche conservée.
- **Reste à faire** : rien dans ce ticket.
