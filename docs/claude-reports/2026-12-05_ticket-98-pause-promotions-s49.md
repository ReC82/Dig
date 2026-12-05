# Ticket #98 — S49 (clôture 7 décembre) : suspendre UNE FOIS les promotions avant le test S50

Lien : https://github.com/ReC82/Dig/issues/98 — rapport du 05/12/2026 (session DIGORCH autonome).

## 1. État réel

**Déployé en production (SHA `f7090c6`, 05/12/2026 20:29 Bruxelles) — en attente de recette.**
Le vrai test a lieu à la clôture automatique de S49, lundi 07/12/2026 vers 01:00 (Bruxelles).

## 2. Résultat et changements

Demande du propriétaire (rectificatif du 05/12) : à la clôture de **S49 « Saint-Nicolas »**, ne déplacer
personne de ligue (zéro promotion, zéro relégation), pour que tout le monde commence le test entre
collègues de **S50 « Grottes et dés »** dans sa ligue actuelle. Tout le reste de la clôture reste normal,
et la clôture de S50 (14/12) applique de nouveau les promotions #19.

Pourquoi c'était nécessaire : en production, S49 compte **3 joueurs actifs dans Mimosa**, et le seuil
est de **3**. Une répétition de la clôture sur une copie de la base de production avec le code d'avant
le correctif **promouvait 1 joueur sur 3 vers Bronze**. Avec le correctif : 0 promu, ligues identiques.

Fichiers :
- `server/seasons.js` : liste figée `PROMOTION_PAUSES`, qui contient **une seule** entrée
  (`issue98-s49-2026-no-promotion`), liée à la saison **id 12 + nom « Saison 49-2026 » + début
  « 2026-11-30 00:00:00 »**. Les trois doivent correspondre : aucune autre saison n'est concernée, pas
  même une base de test créée cette semaine (autre id). `getPromotionPause(season)` renvoie
  l'entrée ou `null`. À la clôture de cette saison, `_applyPromotions` liste chaque ligue non vide
  (avec ses joueurs actifs) en `promoted: 0, reason: 'promotion_pause'`, sans appeler `setUserLeague`.
  Le rapport de clôture (`seasons.config`) contient `promotionApplied: false` et une trace d'audit
  `promotionPause { key, ticket, seasonId, seasonName, reason, appliedAt }`. Le journal du service
  contient aussi la ligne « Pause des promotions #98 appliquée à Saison 49-2026 (id=12) ».
- `server/seasonMail.js` : dans l'e-mail de fin #94, la section « Promotions de ligue à la clôture »
  affiche « Mimosa : 3 joueur(s) actif(s), pas de promotion (promotions suspendues pour cette clôture,
  chacun reste dans sa ligue (#98)) ». Le classement intégral et le CSV sont inchangés.
- `test/promotion-pause-98.test.js` (nouveau, 3 tests).

Inchangés : le classement figé (#29) et la règle #73 (blocs manuels), les points de récompense (#33),
l'anti-triche, la rotation, la collection S50, les réglages de ligue (seuil 3, taux 0,5, coefficient
0,45). Il n'y a aucun réglage à remettre à OFF.

## 3. SHA et procédure de test

- Branche `fix/98-pause-promotions-s49`, commit `05cc80b`. **`develop` = `f7090c6`** (fusion
  `--no-ff`). Le commit du rapport suit sur la même branche et dans `develop`, sans nouveau déploiement.
- Tests : `npm test` (fichier dédié : `node --test test/promotion-pause-98.test.js`).
  - Simulation **S48 → S49 → S50 → S51** avec les mêmes id qu'en production (11/12/13). Effectifs
    par ligue : **100 / 10 / 3 / 1 / 0**, ex æquo parfaits en tête de chaque ligue.
  - **S48** est clôturée normalement (2 promus sur 4), ce qui prouve que le moteur reste actif.
  - **Crash** au milieu de la clôture S49 (l'ouverture de S50 est forcée en échec) : tout est annulé,
    S49 reste active et les ligues sont inchangées. La **reprise** par le planificateur se fait deux
    fois de suite (idempotente) : S49 est close avec zéro changement de ligue, rapport
    `promotion_pause` exact par ligue, classement figé, points attribués et audit OK. L'e-mail
    contient le classement intégral et la mention de la pause. Le joueur promu en S48 n'est pas
    rétrogradé.
  - **S50** (07/12 → 13/12) est active, sans pause. Sa clôture le 14/12 applique la formule #19 :
    100 joueurs → 50 promus, 10 → 3, 3 → 1 (ordre du classement, égalité au premier arrivé) ;
    1 joueur → `not_enough_players` ; ligue vide ignorée ; aucune relégation. L'e-mail mentionne
    « promu(s) ».
  - **S51** s'ouvre ensuite. Les comptes et les sauvegardes ne sont jamais réécrits, et une seule
    saison est active.
  - Une double clôture de S49 est refusée.
  - Contrôle de mutation : en désactivant la pause dans le code, le test échoue bien sur
    « S49 : ZÉRO promotion ».

## 4. Vérifications effectuées

- `npm test` : **1160/1160** sur la branche, sur `develop` et sur la release du SHA exact `f7090c6`.
  `server/test-season.js` : 62/62.
- **Répétition sur une copie de la base de production** (supprimée ensuite) : clôture simulée au
  07/12 00:00:20 UTC.
  - Avec le correctif : la saison active est id 12 « Saison 49-2026 » (30/11 → 06/12 23:59:59 UTC),
    la pause est trouvée, 0 promu, ligues identiques, classement figé (3/3), points attribués et audit
    OK, S50 id 13 ouverte du 07/12 au 13/12 sans pause, e-mail avec 3 classés et la ligne de pause.
  - Avec le code d'avant : 1 promu sur 3 vers Bronze.
- Copie de production démarrée en mode production (port 3122) : `/health` OK, `/api/version` =
  `1.0.0+f7090c6`. Empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et
  `player_click_tracking` identiques avant et après le démarrage. Aucune migration.
- Non effectué : essai dans le navigateur. Le changement est uniquement côté serveur et ne joue qu'à
  la clôture, donc il n'y a rien de visible en jeu avant lundi.

Impact sur les données des joueurs : aucun. Aucune colonne, table ou réglage n'a été ajouté ni modifié.

## 5. Déploiement

- SHA déployé : **`f7090c6`** (précédent : `433b9ba`), par `scripts/deploy.sh` de la release.
- Sauvegarde vérifiée avant le déploiement : `~/backups/dig/dig-20261205-202901-pre-deploy-f7090c6.sqlite`.
- Après le déploiement :
  - `https://dig.lodygames.com` et `https://dig.lodylands.com` répondent 200 avec la version
    `1.0.0+f7090c6` ;
  - le journal de `dig` ne contient pas d'erreur et `quick_check` = ok ;
  - les empreintes des joueurs en production sont identiques à la sauvegarde ;
  - le module en service reconnaît la pause pour la saison id 12, toujours active
    (fin 2026-12-06 23:59:59 UTC).
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 433b9ba` puis redémarrage. Cela n'a d'effet
  que **avant** la clôture de lundi 01:00. Après la clôture, il n'y a rien à annuler : aucune ligue
  n'aura bougé.

### Test fonctionnel à faire par le propriétaire (lundi 07/12 après 01:05, ≈ 2 min)

1. Ouvrir l'e-mail « [DIG!] Fin de saison — Saison 49-2026 … classement intégral ». Il contient le
   classement complet, puis, dans « Promotions de ligue à la clôture » : « Mimosa : N joueur(s)
   actif(s), pas de promotion (promotions suspendues pour cette clôture, chacun reste dans sa ligue
   (#98)) ».
2. Jeu → Saison/Ligues : chaque joueur est toujours dans sa ligue (Mimosa) et aucune ligue
   « Bronze » n'a été créée. Le classement final S49 est visible, et S50 « Grottes et dés » est en
   cours.
3. Admin → Ligues & Saisons → saison 49 close. Son rapport indique « promotions suspendues ».
4. Lundi 14/12 après 01:05 : l'e-mail de fin de S50 doit montrer des **promotions normales**
   (« Mimosa → Bronze : n/N promu(s) » si au moins 3 joueurs actifs).

Classement : **Bloquant MVP public** (conditions du test entre collègues de S50).

## 6. Choix techniques faits seul

- **Liste figée dans le code plutôt qu'un réglage admin** : le ticket interdit une bascule globale qui
  resterait active. Une entrée liée à une seule saison expire d'elle-même, et rien n'est à remettre à
  OFF avant le 14/12.
- **Triple correspondance id + nom + début** : l'id exact demandé (12) ne suffit pas, car il pourrait
  désigner une autre saison dans une base de test. Le nom et le début seuls feraient aussi matcher les
  bases de test créées cette semaine (constaté : 4 tests existants touchés avant l'ajout de l'id).
- **Ligues listées dans le rapport avec `promoted: 0`** au lieu d'un rapport vide : la preuve est
  lisible dans l'admin, dans l'e-mail #94 et dans `seasons.config`.
- **Aucune relégation** : le moteur #19 n'en fait aucune, et rien n'a été ajouté.

## 7. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

## 8. Reste à réaliser

- Vérifier lundi 07/12 après 01:05 que l'outbox #94 contient `end:12` envoyé et que S49 contient
  `promotionPause` (session suivante ou propriétaire).
- Vérifier le 14/12 que la clôture de S50 a bien appliqué les promotions.
- Plus tard (après lancement), facultatif : retirer l'entrée `PROMOTION_PAUSES` devenue inerte.
