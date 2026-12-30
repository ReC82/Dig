# Ticket #271 — Premier terrain et maison niveau 1 bien moins chers

https://github.com/ReC82/Dig/issues/271 — session du 30/12/2026

## 1. État réel

**EN LIGNE — BÊTA RÉELLE (tous) — déployé en production (`9eb147c`, 30/12/2026 10:31), en attente de recette**

Déjà livré : le village, mais il fallait environ 2 h 30 de minage à un nouveau joueur pour avoir sa maison → Cette session : terrain et maison demandent environ
20 minutes de minage. Classement : **Bloquant MVP public** (première impression d'un nouveau joueur).

## 2. Coûts, avant et après

| Étape | Avant | Maintenant |
|---|---|---|
| Premier terrain | 5 000 pièces, 40 pierre, 25 grès, 10 charbon | **1 200 pièces, 10 pierre, 6 grès, 2 charbon** |
| Maison niveau 1 | 8 000 pièces, 60 pierre, 30 granite, 15 fer | **2 000 pièces, 15 pierre, 8 grès, 4 granite** |

La maison était un second mur, plus haut que le premier : avec ta proposition pour le terrain seul (1 500 / 12 / 8 / 3), il fallait encore environ 1 h 35 au total.
Le fer est retiré de la maison (8 % des blocs seulement). Tous ces matériaux se trouvent en minant avant 26 m, sans boutique, Digling, gemme ni fragment. La
construction reste immédiate.

## 3. Temps de jeu

**Simulation** (`node tools/balance/village-start-271-sim.js`, 4 000 comptes neufs par ligne, vrai tirage du jeu). Minutes de jeu actif : médiane (P10–P90).

| Joueur | Terrain avant | Terrain maintenant | Terrain + maison avant | Terrain + maison maintenant | Écart type, avant → maintenant |
|---|---|---|---|---|---|
| Calme (2,5 coups/s) | 54,4 (43,8–68,7) | 12,7 (8,9–17,7) | 232,5 (186,8–287,9) | **29,6 (23,3–38,1)** | 39,6 → 5,9 |
| Typique (4 coups/s) | 35,9 (28,9–45,2) | 8,2 (5,8–11,4) | 151,3 (121,7–187,0) | **19,4 (15,3–24,9)** | 25,5 → 3,8 |
| Rapide (5,5 coups/s) | 27,1 (21,9–34,1) | 6,2 (4,4–8,5) | 112,8 (90,9–139,2) | **14,7 (11,6–18,7)** | 18,9 → 2,9 |

Nombre de blocs (médiane) : 393 avant, 94 maintenant. Hors modèle : Rage, missions, cadeau de connexion et publicité, qui font gagner du temps. Un joueur calme
dépasse la cible de 20 minutes.

**Comparaison avec ta partie LODYNOOB du 29/12** (journal des matériaux, lecture seule) : premier bloc à 17:35:34. Les matériaux du nouveau terrain étaient réunis à
17:43:39 (**8 min**), ceux de la maison à 17:55:35 (**20 min**) avec le minage seul. Les pièces n'ont pas été reconstituées minute par minute.

## 4. Écrans

- **« Ton futur terrain »** : image de la maison à venir (sauf petit téléphone, faute de place), stocks exacts, progression, bouton éteint avec sa raison et, à côté, **« Aller à la mine »**.
  Les boutons « Trouver : Pierre » ont disparu avant la maison : ils menaient aux aventures, qui demandent un Digling.
- **Maison** : le coût se lit dès l'achat du terrain, avant le placement, avec le même bouton éteint et le même chemin vers la mine.

![Terrain et maison sur téléphone](ticket-271/terrain-et-maison.webp)

## 5. Ce qui ne change pas

Extensions (#199, #233), maison niveau 2 et suivants, Forge, autres bâtiments, classement, récompenses, stocks et villages existants. Aucun remboursement ni cadeau. Un
joueur qui a déjà payé son terrain à l'ancien prix paie sa maison au nouveau. Même coût pour tous, LODYNOOB compris.

**À savoir** : la maison occupe tout le premier terrain. Le premier autre bâtiment demande donc toujours une extension (25 000 pièces, 20 pierre, 10 argile, 15 min).
C'est hors de ce ticket ; à regarder avec #258 si cette étape te paraît longue.

## 6. Réalisation

Décision appliquée une fois au démarrage (`issue271-first-land-house-2026-12-30`), seulement sur un coût encore d'origine ; journalisée dans l'historique du village.
Fichiers : `server/village.js`, `public/js/village.js`, `public/css/village.css`, `test/village-start-271.test.js`, `test/e2e/village-start-271.e2e.js`,
`tools/balance/village-start-271-sim.js`.

**Retour arrière du barème** : panel → Mon village → Terrain & réglages (terrain) et catalogue → Maison principale ; ressaisir les anciens coûts du tableau. La
décision ne revient jamais par-dessus. Remettre l'ancien code seul ne rétablit pas les anciens prix.

Branche `feature/271-premier-terrain-accessible` · `develop` : `9eb147c21043f6c2a74902bad7ab62ec2b9dac56`

## 7. Vérifications

- **Tests locaux** : profil CRITIQUE, 367/367 fichiers, 2913/2913 verts en 19 min 55 s (arbre `1fbfda492e2e`) ; preuve réutilisée pour `develop` et la release, au contenu identique.
- **GitHub Actions** : success sur la [branche](https://github.com/ReC82/Dig/actions/runs/52717831122), sur [develop](https://github.com/ReC82/Dig/actions/runs/52721394996) et sur [main](https://github.com/ReC82/Dig/actions/runs/52721768640).
- **Version servie** : `1.0.0+9eb147c` sur les deux domaines.
- **Nouveaux tests** (4) : décision unique, acquis et autres barèmes identiques, terrain payé sans maison, une seule unité manquante refusée sans débit, demande
  rejouée débitée une fois, retour arrière au panel.
- **Navigateur** (serveur de test, 320 / 390 / tablette 820 / PC) : compte neuf → terrain refusé → mine → terrain → maison refusée → mine → maison → rechargement ;
  débits exacts en base ; français, anglais, néerlandais, espagnol et italien mesurés à 320. Pièces et matériaux posés dans la base de test.
- **Non vérifié** : tablette ou téléphone réel ; partie complète jouée à la main depuis l'inscription ; parcours connecté en production.

**Recette UX** : U1, U2, U15, U16 tenus (action visible sans défiler, aucun débordement, cinq langues). U13 : image existante à la place de l'emoji. U14 : aucune
animation nécessaire. U17 : pas d'essai rapide, la construction est immédiate.

**API IA** : aucun appel IA. **Changelog** : `2026-12-30-premier-terrain-accessible`. **Bientôt** : aucune annonce, le changement est livré actif. **Drapeaux** : aucun changé.

## 8. Déploiement

- `8234c83` → `9eb147c`, sans `npm ci`. Sauvegarde vérifiée : `dig-20261230-103115-pre-deploy-9eb147c.sqlite`.
- Copie de la base démarrée avant la mise en ligne : 12 tables (joueurs, classement, villages, stocks, niveaux), extensions et autres bâtiments identiques ; seuls les deux
  coûts changent.
- Après la mise en ligne : nouveaux coûts en base, `quick_check` ok, aucune erreur au journal. 9 des 12 tables identiques à la sauvegarde ; les 3 autres ne diffèrent que
  par l'enregistrement automatique d'une page ouverte (mêmes profondeur, blocs, pièces et gemmes).
- **Retour arrière** : barème au panel (section 6) ; code : `git -C /home/ubuntu/Dig reset --keep 8234c83`, puis `sudo systemctl restart dig`.

## 9. Essai à faire (1 minute, puis en jouant)

1. Village → « Ton futur terrain » : 1 200 pièces, 10 pierre, 6 grès, 2 charbon.
2. Avec LODYNOOB, si tu as ces ressources : « Acheter le terrain » → le coût de la maison s'affiche (2 000 pièces, 15 pierre, 8 grès, 4 granite) → « Construire la maison ».
3. Pour juger le rythme : repartir de zéro avec LODYNOOB et regarder combien de temps il faut. Sans urgence, cela ne bloque rien.

## 10. Décisions

Aucune décision utilisateur nécessaire. Choix faits seul : prix du terrain sous ta proposition, pour que terrain **et** maison tiennent autour de 20 minutes.

## 11. Reste à réaliser

Rien dans ce ticket.

## 12. Nettoyage de fin de ticket

**Nettoyage fin de ticket #271** : 3 élément(s) supprimé(s) (373.0 Mo) · libre 19.25 Go → 19.61 Go · conservés 0 · échecs 0
- supprimé : dossier de session /tmp/dig-session-271-49Jbxs (18.8 Mo)
- supprimé : base de test du worktree /home/ubuntu/dig-worktrees/ticket-271/server/data/test-trial-hub-269-3789817.sqlite (912 Ko)
- supprimé : worktree du ticket /home/ubuntu/dig-worktrees/ticket-271 (353.3 Mo)
