# Ticket #186 — [P2][Diglings] Expéditions : progression visuelle et sens de marche

https://github.com/ReC82/Dig/issues/186 · Session DIGORCH du 26/12/2026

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
