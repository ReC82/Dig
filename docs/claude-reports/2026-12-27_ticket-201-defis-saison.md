# #201 — Défis PvP ouverts jusqu'à la fin de la saison

**Ticket** : [#201 [P2][PvP] Défis asynchrones ouverts jusqu'à la fin de la saison](https://github.com/ReC82/Dig/issues/201)

## État réel

**EN LIGNE — BÊTA RÉELLE (tous)**, SHA servi `66c0a51` (27/12/2026 19:35, Bruxelles). En attente de recette. Après lancement (non bloquant pour le MVP).

Déjà livré : duels de 1, 2 et 3 minutes ouverts à tous depuis le 16/12 (#126) → Cette session : un défi sans adversaire n'expire plus après 24 h, il attend la fin de la saison.

## Ce qui change

- **Défi en attente** : ouvert jusqu'à la fin réelle de la saison dans laquelle il a été lancé. Si la date de fin est modifiée dans le panel, ou la saison clôturée plus tôt, le défi suit.
- **Fin de saison** : le défi se ferme sans gain ni perte et reste dans « Derniers duels » avec « Expiré – saison terminée ». Il ne peut plus être accepté dès l'instant de la fin, même si la rotation (chaque minute) n'est pas encore passée.
- **Un seul défi en attente par joueur et par durée**, même après minuit. Le bouton de cette durée est remplacé par « Ton défi de 1 min attend déjà un adversaire. » ; le refus ne consomme aucune manche.
- **Manche commencée avant la fin de saison** : la fenêtre d'envoi de 2 h ne change pas. L'adversaire qui a accepté à temps peut finir, avec un seul résultat et un seul gain. Si c'est le créateur qui finit trop tard, sa manche est enregistrée mais son défi n'est pas publié.
- **Écran** : « En attente d'un adversaire · jusqu'à la fin de la saison (2 j 5 h) », même décompte que l'écran Saison. Règles à jour en FR/EN/NL/ES.
- **Panel** : le réglage « Défi ouvert pendant (h) » est retiré, il n'avait plus d'effet.
- Inchangés : durées, une fois par jour et par durée, arène, 1/2/3 fragments, 6 par jour au plus, anti-triche, interrupteur OFF.

Fichiers : `server/pvpDuels.js`, `public/js/pvp.js`, `public/admin/pvp-admin.js`, `public/admin/index.html`, `docs/admin-navigation.md`, tests `test/pvp-season-201.test.js`, `test/pvp-duels-126.test.js`, `test/e2e/pvp-season-201.e2e.js`.

## Défis existants

4 duels en base au moment de la mise en ligne, tous déjà fermés (3 sans adversaire, 1 avec trop peu de taps) : aucun n'a été modifié ni rouvert. **Aucun défi en attente n'était concerné.** La migration ajoute une seule colonne (`pvp_matches.season_id`) et ne traite que les défis encore en cours.

## Validation

- **Tests locaux** : profil CRITIQUE, 307/307 fichiers, 2349/2349 verts en 15 min 09 s (arbre `d07bd1f297a3`) ; preuve réutilisée pour develop et la release (contenu identique).
- **GitHub Actions** : [branche `8b35a59`](https://github.com/ReC82/Dig/actions/runs/52151152955) success ; [develop `66c0a51`](https://github.com/ReC82/Dig/actions/runs/52153068874) success.
- **Tests ajoutés (9)** : défi valable après 5 jours ; borne exacte ; rotation puis acceptation et l'inverse ; résultat après rotation ; adversaire absent ; créateur trop tard ; doublon après minuit ; date de fin déplacée ou anticipée ; migration.
- **Copie de la base réelle** : données identiques après démarrage ; un défi simulé de l'ancienne version est bien prolongé jusqu'à la fin de la saison.
- **Navigateur (Chromium)** : 25 contrôles verts, 4 langues, 320 / 390 / 1280 px.
- **Non vérifié** : téléphone réel ; passage réel de saison en production (le premier a lieu le 28/12 à 01:00, sans défi en attente à ce jour) ; envoi de manche à travers une vraie coupure réseau (inchangé).

## Déploiement

Sauvegarde vérifiée `dig-20261227-193515-pre-deploy-66c0a51.sqlite`. Les deux domaines répondent 200 avec `1.0.0+66c0a51`, base `ok`, mêmes comptes, sauvegardes, manches et blocs manuels qu'avant.
Retour arrière : `fe14c7d` (la colonne ajoutée est ignorée ; les défis ouverts gardent leur date de fin de saison).

## Test à faire en jeu (2 min, puis le lendemain)

1. Recharger Dig → bouton **Duel** → « Lancer un défi de 1 min » → jouer la manche (au moins 60 taps).
2. Fermer l'arène : « Mes défis en attente » affiche « jusqu'à la fin de la saison » et le temps restant.
3. Le lendemain, si personne ne l'a relevé : le défi est toujours là et le bouton « 1 min » est remplacé par « attend déjà un adversaire ».

La saison 52 finit le 28/12 à 01:00 : lancer le défi après cette heure pour voir une durée de plusieurs jours.

## Recette UX

U2, U15 et U16 tenus : rien ne déborde à 320, 390 et 1280 px, aucun défilement horizontal, aucun badge bêta, règles repliées. U13/U14 : aucun nouvel élément de jeu, aucune image ni animation nécessaire. Non tenu : rien de nouveau ; le texte gris de la fenêtre des duels est peu contrasté, comme avant ce ticket.

## API IA

Aucun appel IA.

## Changelog et Bientôt

Entrée `2026-12-27-defis-duels-saison`. Pas d'annonce Bientôt : l'amélioration est livrée directement. Drapeaux : inchangés (`pvp_mode` on → on), 0 restriction à examiner.

## Choix techniques faits seul

- **Saison de rattachement = celle du lancement du défi**, pas celle de l'envoi : c'est la lecture la plus stricte de « aucun défi de saison terminée ne doit devenir visible ».
- **Fragments comptés sur le jour de chaque manche**, comme avant : un défi gagné cinq jours plus tard compte dans le plafond du jour où le créateur a joué.
- **Relever le défi d'un autre** à la même durée reste possible quand on a soi-même un défi en attente.
- L'historique est trié par date de fin, pour qu'un vieux défi relevé tard apparaisse bien en tête.

## Décisions demandées

Aucune décision utilisateur nécessaire.

## Reste à réaliser

Rien dans ce ticket.

## Nettoyage

**Nettoyage fin de ticket #201** : 2 élément(s) supprimé(s) (287.7 Mo) · libre 21.98 Go → 22.26 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-201-zZxZC5 (496 Ko)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-201 (287.2 Mo)
