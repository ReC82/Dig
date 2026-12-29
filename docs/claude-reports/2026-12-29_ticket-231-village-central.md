# Ticket #231 — Le village au centre, la Saison dans l'en-tête

https://github.com/ReC82/Dig/issues/231 · Session DIGORCH du 29/12/2026

## État réel
**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`1092548`, 29/12/2026 06:21), en attente de ta recette.**

Déjà livré : village et Saison complets, tous deux dans la barre du bas. Cette session : leur place change, pas leur contenu.

Classement : **Après lancement**.

## Résultat
- **Barre du bas à cinq entrées** : Dig, Amélios, Village, Collection, Quotidien. Le village est exactement au centre, avec une icône environ 1,5 fois plus grande sur un socle vert à liseré doré. Rien ne dépasse de la barre.
- **Actif et mis en valeur restent distincts** : le trait et le texte dorés sont réservés à l'entrée ouverte.
- **Trophée à gauche du Profil** : il ouvre directement la page Saison existante, avec classements, ligue, récompenses, historique et Duo. Un second appui ramène à l'écran d'où tu venais.
- **Indicateurs déplacés sur le trophée** : invitation de compagnie, annonce de saison et point « nouveau ».
- **Retour du téléphone** : Profil, Paramètres ou Boutique ouverts depuis la Saison ramènent à la Saison.
- **Textes ajustés** : l'aide et le tutoriel désignent le trophée, en cinq langues.

Le jeu démarre toujours sur Dig. Scores, calendrier, récompenses, économie et données sont inchangés.

**Visiteur sans compte** : le village demande un compte, comme avant. Il voit donc quatre entrées, et le trophée.

## Test à faire en jeu (1 min, téléphone)
1. Recharge le jeu. Attendu : le village au milieu de la barre, plus grand que ses voisins.
2. Touche-le, puis Retour. Attendu : ton village s'ouvre, puis tu reviens à l'écran précédent.
3. Touche le trophée en haut à droite, puis le Profil, puis Retour deux fois. Attendu : Saison, Profil, Saison, puis l'écran de départ.

## Captures
Serveur de test, comptes fictifs. L'image d'œuf manquante vient de ce serveur, qui n'a pas les images de production.

- Avant et après, 320 et 390 px : ![](captures-231/avant-apres.webp)
- Anglais, néerlandais, espagnol, italien à 320 px : ![](captures-231/langues-320.webp)
- PC avant et après, Saison et village à 390 px : ![](captures-231/pc-saison-village.webp)

## Vérifications
- **Tests locaux** : profil CRITIQUE, 339 fichiers sur 339, 2656/2656 verts en 16 min 59 s (arbre `2ac5b57a5315`). Preuve réutilisée pour develop et la version livrée, au contenu identique.
- **GitHub Actions** : branche https://github.com/ReC82/Dig/actions/runs/52453143134 : success ; develop https://github.com/ReC82/Dig/actions/runs/52455382902 : success ; main https://github.com/ReC82/Dig/actions/runs/52455736682 : success.
- **Version servie** : `1.0.0+1092548` sur les deux domaines.
- **Navigateur** (`test/e2e/nav-village-231.e2e.js`) : cinq langues à 320, 390 et 1280 px ; joueur neuf, joueur avec village, visiteur ; retours, clavier, pastilles, rechargement. Aucun texte coupé, bloc jamais masqué, aucun coup de pioche déclenché par la navigation.
- **Parcours existants** : en-tête (#194), Saison (#117) et navigation (#155) verts.
- **Base réelle** : copie de production démarrée avec cette version, puis base réelle comparée à la sauvegarde après le déploiement : comptes, parties, classements, saisons, ligues et suivi des coups identiques.

**Corrigé avant la mise en ligne** : à 320 px, les boutons de l'en-tête mordaient sur le bandeau bêta. Un premier passage de la CI était rouge (https://github.com/ReC82/Dig/actions/runs/52449586288, 13 tests) : un test attendait encore la Saison en bas, et un commentaire modifié servait de repère aux autres.

**Test aléatoire réparé** : un contrôle de #224 a échoué une fois en local. Il refusait qu'une expédition rapporte une graine, ce qui arrive dans 6,25 % des cas depuis #227. Il échouait donc environ une fois sur seize, sur toutes les versions. Son attente est corrigée ; le jeu, lui, était juste.

**Contrôles navigateur déjà en panne, hors de ce ticket** : `back-nav-196`, `tutorial`, `discovery-164`, `help` et `shop-ux` s'arrêtent au même endroit sur la version d'avant. `season-player-fold` demande un compte préparé et n'a pas été lancé. Le nouveau parcours couvre lui-même les retours, l'étape « classement » du tutoriel et la pastille du trophée.

**Non vérifié** : un téléphone réel.

## Déploiement
`1092548` sur `develop` et `main`. Branche `feature/231-village-central`. Sauvegarde vérifiée : `dig-20261229-062109-pre-deploy-1092548.sqlite`.

**Pour revenir en arrière** : version `aed67fe`, sans toucher à la base. Aucune migration, aucun drapeau modifié.

## Recette UX
Tenus : U1, U2, U4, U12, U13 (icônes existantes), U14, U15, U16, U17. Zones tactiles : 44 px, sauf les trois boutons de gauche, larges de 40 px sur petit écran comme avant.

## API IA
Aucun appel IA. Les textes italiens ont été relus par la session.

## Changelog joueur
`2026-12-29-village-au-centre` (nouveauté). Pas d'annonce Bientôt : la livraison est immédiate.

## Choix faits seuls
- **Logo réduit de 40 à 36 px de haut sous 340 px de large**, pour loger le trophée sans rétrécir les boutons.
- **Libellé « Village »** plutôt que « Mon village » : il tient dans toutes les langues.
- **Pas de bouton village pour les visiteurs** : la condition d'accès actuelle est conservée.

## Décisions demandées
Aucune décision utilisateur nécessaire.

## Reste à réaliser
Rien dans ce ticket. À prévoir ailleurs : remettre en état les anciens contrôles navigateur cités plus haut.

## Nettoyage
**Nettoyage fin de ticket #231** : 2 élément(s) supprimé(s) (357.8 Mo) · libre 20.13 Go → 20.47 Go · conservés 1 · échecs 0
- supprimé : dossier de session /tmp/dig-session-231-CGq1KR (22.7 Mo)
- supprimé : worktree de release /home/ubuntu/dig-worktrees/release-1092548 (335.1 Mo)
- conservé : /home/ubuntu/dig-worktrees/ticket-231 — worktree du ticket conservé (ajouter --remove-worktree une fois tout intégré)
- worktree du ticket : supprimé après l'intégration du rapport
