# Ticket #222 — Historique d'XP et de niveaux dans la fiche de chaque Digling

**EN LIGNE — BÊTA RÉELLE (tous)** · SHA servi `e004de6` · en attente de recette

- Ticket : [#222](https://github.com/ReC82/Dig/issues/222) — [P2][Diglings] · classement : **Après lancement**
- Déjà livré : XP et niveaux gagnés en expédition, au camp (#214) et en grotte (#184) → Cette session : chaque fiche montre d'où vient cette XP.

## 1. Résultat

- **« Historique »** à côté du niveau, replié par défaut : la fiche ne s'allonge pas tant qu'on ne l'ouvre pas.
- **Chaque ligne** : image et nom du lieu, type de séance, ou grotte et étape ; date et heure locales ; gain exact ; « Niveau 2 atteint » quand c'est le cas.
- La plus récente est en haut, 8 lignes à la fois, puis « Voir plus ». Un filtre par source apparaît dès qu'il y en a deux.
- **Niviko et la créature d'essai** : « Ce Digling ne gagne pas d'XP », sans niveau affiché ni bouton.
- **Niveau maximum** : « il ne gagne plus d'XP » ; un dernier gain réduit par le plafond est signalé.

![Historique d'un Digling](img/ticket-222/historique.png)

**Gains passés inclus.** Le journal d'XP existe depuis l'ouverture des niveaux. En production, la somme de ses lignes est égale à l'XP de chaque Digling (0 écart). Rien n'a été reconstitué ni recrédité. Si un journal était un jour incomplet, la fiche dirait « Historique disponible à partir du … ».

Fichiers : `server/training.js` (lecture), `server/creatureRoutes.js` (`GET /api/creatures/:uuid/xp`), `server/creatureExplore.js` (nom des lieux), `server/creatures.js`, `public/js/creatures.js`, `public/css/creatures.css`.

## 2. Test à faire en jeu (moins d'une minute, sans attente)

1. Collection → **Diglings** → un Digling qui a déjà voyagé → **Historique**. Attendu : tes expéditions passées, +5 XP chacune, avec le lieu et la date.
2. Le Digling qui a gagné une vraie grotte : une ligne « Victoire en grotte », +10 XP, avec la grotte et l'étape.
3. La fiche de Niviko : « Ce Digling ne gagne pas d'XP ».

## 3. Vérifications

- **Tests locaux** : profil CRITIQUE (fichiers serveur communs), 331/331 fichiers, **2590/2590 verts** en 16 min 15 s (arbre `c051d9cb04d0`), preuve réutilisée pour `develop` et la release. Une première suite complète (2589/2589) avait validé la version d'avant correction, jamais déployée.
- **Nouveaux tests** : 9 (`test/xp-history-222.test.js`) : contexte de chaque source et de chaque lieu, réessai et second appareil, pages, filtre, plafond, journal incomplet, Niviko, grotte d'essai, accès, quatre langues.
- **Navigateur (Chromium)** : 27 contrôles verts à 320, 390 et PC, dont second appareil, autre joueur refusé et réseau coupé. Les données y sont préparées dans une base de test.
- **GitHub Actions** : branche `f5ad74e` success (https://github.com/ReC82/Dig/actions/runs/52378333496) ; `develop` `e004de6` success (https://github.com/ReC82/Dig/actions/runs/52381139271) ; `main` `e004de6` in_progress (https://github.com/ReC82/Dig/actions/runs/52381544212).
- **Version servie** : `1.0.0+e004de6` sur dig.lodygames.com et dig.lodylands.com, réponse 200 ; historique refusé sans connexion (401).
- **Copie de la base de production** : démarrage essayé sur une copie, supprimée ensuite. Comparaison de toutes les tables, sur la copie puis en production : seules s'ajoutent l'annonce préparée et deux lignes de journaux techniques. Comptes, sauvegardes, classements et Diglings identiques. `quick_check` ok.
- **Défaut trouvé avant livraison** : la première version oubliait le nom des Rives du lac, soit 14 des 24 lignes réelles. Corrigé, avec un test couvrant tous les lieux ; les 24 lignes ont maintenant leur contexte.
- **Non vérifié** : un vrai téléphone et ton propre compte.

## 4. Données, sécurité et retour arrière

- Lecture seule : aucune table, migration, écriture ni valeur d'XP modifiée. Une ligne est créée une seule fois, avec le crédit lui-même (#214).
- Seul le propriétaire du Digling lit son historique : 401 sans connexion, 404 pour un autre joueur.
- Sauvegarde avant déploiement : `dig-20261228-214221-pre-deploy-e004de6.sqlite`, vérifiée.
- Retour arrière : revenir à `ad31ff3`, sans précaution particulière.

## 5. Recette UX

U2, U15, U16 tenus : pas de mention bêta, aucun débordement horizontal, libellés entiers. Détails à un toucher, zones ≥ 44 px, noms accessibles et état ouvert/fermé annoncés. U13 tenu : images existantes des lieux, grottes et du camp. U14 : aucune animation ajoutée, la fiche anime déjà le gain. À 320 px, la petite horloge disparaît pour garder le libellé.

## 6. Choix faits seul

- Panneau dans la fiche plutôt que nouvelle fenêtre : pas d'écran de plus, le bouton Retour ne change pas.
- 8 lignes par page (`HISTORY_PAGE`) : environ un écran de téléphone.
- « Niveau 1 » retiré de la fiche des Diglings qui ne progressent pas, car il laissait croire à une progression.
- Pas d'essai accéléré (#219) : les gains passés s'affichent tout de suite.
- Quand Niviko progressera (#229), son historique apparaîtra sans changement ici.

## 7. Divers

- **API IA** : aucun appel.
- **Changelog joueur** : `2026-12-28-historique-xp-diglings`. **Bientôt** : aucune annonce, la fonction est livrée active directement. **Point rouge** : aucun, ce n'est ni un écran ni un onglet.
- **Drapeaux** : aucun changement.
- **Décisions demandées** : aucune. **Reste à faire** : la recette ci-dessus.

## 8. Nettoyage

Dossier de session et worktree du ticket supprimés en fin de session ; worktrees de release déjà supprimés ; serveurs de test arrêtés. Bilan exact dans le commentaire du ticket.
