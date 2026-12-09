# Ticket #126 — Duels PvP quotidiens 1/2/3 minutes — comptage local, fragments et annonce Bientôt

Lien : https://github.com/ReC82/Dig/issues/126 · Session DIGORCH du 08/12/2026 (soir).

## 1. État réel

Le ticket est en deux parties, livrées séparément comme tu l'as demandé :

| Partie | État |
|---|---|
| **Annonce Bientôt « Duels PvP »** (seule, sans code PvP) | **Déployée en production (SHA `128a7a0`)**, en attente de ta recette |
| **Duels PvP** (serveur, arène, panel) | **Développés et testés sur la branche `feature/126-duels-pvp` (PR brouillon #127). NON intégrés dans `develop`, NON déployés.** Ils attendent ton GO écrit. |

Pourquoi le PvP n'est pas dans `develop` : tout ce qui entre dans `develop` part en production au prochain déploiement d'un autre ticket. Ta consigne est « ne pas laisser DIGORCH déployer automatiquement cette fonctionnalité ». Même avec le drapeau OFF, le code resterait donc à l'écart jusqu'à ton GO.

Classement : **Après lancement** (nouvelle fonctionnalité, P1). Rien ne bloque le MVP.

## 2. Ce qui a changé

### 2.1 Annonce Bientôt (en production)
- Onglet 🔔 → **🔜 Bientôt** : « ⚔️ **Duels PvP** », en **deuxième position**, après « Inventaire et monuments historiques ».
  - Phrase : « Les duels PvP arrivent ! »
  - « Lire la suite » : « Défie un autre joueur, participe à trois combats quotidiens de 1, 2 et 3 minutes et remporte jusqu'à 6 fragments par jour. »
  - Traduite en EN, NL et ES.
- Ton texte est repris au **tutoiement**, comme le reste du jeu et comme l'annonce #121. Tu peux le remettre au « vous » avec « Modifier » dans le panel (fiche Bientôt).
- **Aucune date**. Pas de pastille sur la cloche, pas de fenêtre : une annonce Bientôt n'est jamais intrusive (#121).
- Elle est publiée **une seule fois**, au démarrage du service. La décision est inscrite dans `admin_config_decisions` (`issue126-soon-duels-pvp-2026-12-08`). Si tu l'archives, elle ne revient jamais.
- **Aucun code PvP** n'est livré avec cette annonce : l'annonce est isolée, comme tu l'autorisais.

### 2.2 Correction préexistante (en production, sans effet en jeu)
- `test/missions-recalibration-68.test.js` lisait l'**horloge réelle**. Depuis le **08/12 à 00:00 (Bruxelles)**, 2 tests échouaient sur `develop`, et cela bloquait **tout** déploiement.
- Correction : un paramètre d'horloge facultatif (`nowMs`, valeur par défaut = maintenant) dans `adminSettings`, `sourceFor` et `isLive`. Le comportement en production est **inchangé**.

### 2.3 Duels PvP (branche `feature/126-duels-pvp`, PR #127, NON déployés)
Aucun ticket, spec ou code Battle/PvP n'existait (recherche dans le code, les tickets et les rapports) : tout est nouveau, mais réutilise l'existant :
- le jour de Bruxelles des missions #68 ;
- le parcours de versement de fragments des #100, #103 et #104 ;
- les contrôles anti-bot de #25 et #91 ;
- le modèle OFF / pilote / tous des #68 et #71.

**Côté joueur** (visible seulement si le serveur ouvre le PvP à ce compte)
- Un bouton **⚔️ Duels** en haut à gauche du bloc. Il est **invisible** tant que le drapeau est OFF, ou pour un compte non pilote.
- **Fenêtre Duels** :
  - « Combats du jour x/3 » et « Fragments gagnés aujourd'hui x/6 » ;
  - les trois paliers (1 min · 1 🔮, 2 min · 2 🔮, 3 min · 3 🔮), le prochain mis en avant ;
  - les boutons « Lancer un défi » et « Accepter », et la liste des défis ouverts **à ton palier** ;
  - « Je suis prêt » / « Refuser » ;
  - l'historique des 10 derniers combats (issue, scores, fragments) et les règles (repliées).
- **Notification** : quand quelqu'un accepte ton défi, un message s'affiche (« X a accepté ton défi ! ») et le bouton reçoit une pastille.
- **Arène** :
  - grand bouton « TAPE ! », chronomètre, nombre de taps, compte à rebours commun de 5 s ;
  - un tap manuel = 1 point. Aucun bonus (pioche, VIP, relique, collection, Auto-Dig) et aucune consommation de pioche : l'arène est hors du bloc ;
  - aucun score adverse en direct.
- **Résultat** :
  - « Victoire ! 30 contre 15 — +1 🔮 » ;
  - « Défaite : rien de perdu » ;
  - « Égalité : combat comptabilisé, sans récompense » ;
  - absent, journal non validé ou trop peu de taps : message dédié.
- Les fragments gagnés sont versés dans la sauvegarde (HUD 🔮 mis à jour), avec un message « Duel gagné : +1 🔮 ».
- Textes FR, EN, NL et ES, tutoiement.

**Règles appliquées par le serveur** (seul juge)
| Règle | Valeur |
|---|---|
| Combats par joueur et par jour | 3, initiateur ou accepteur confondus, jour de **Bruxelles** (même convention que les missions) |
| Ordre obligatoire | 60 s → 1 🔮, 120 s → 2 🔮, 180 s → 3 🔮 ; 6 🔮/jour au plus |
| Appariement | même palier quotidien seulement (défi d'un autre palier invisible et refusé) |
| Quota | **réservé au départ** (les deux joueurs prêts), dans une transaction. Une invitation, un refus, une annulation ou une expiration ne consomment rien |
| Combats simultanés | impossibles : un seul défi ou duel non terminé par joueur |
| Délais | défi ouvert 10 min · prêts 90 s · compte à rebours 5 s · envoi jusqu'à 15 min après la fin |
| Défaite / égalité | aucune récompense, aucune perte ; l'égalité compte comme un combat |
| Absent (rien envoyé dans les 15 min) | l'autre gagne s'il a assez joué |
| Victoire | il faut au moins 1 tap/s en moyenne (60 taps sur 1 min), contre l'AFK et la collusion facile ; sinon « trop peu de taps », sans gagnant |
| Barème | **figé dans chaque défi** à sa création : un réglage modifié ensuite ne change jamais un duel existant |
| Reset | minuit à Bruxelles ; le jour est celui du **serveur au départ**. Un défi lancé à 23:59 et démarré après minuit compte pour le nouveau jour, au palier recalculé |

**Comptage local et reprise** (client)
- Chronomètre **monotone** (`performance.now`) calé sur l'heure de départ du **serveur**. **Aucun appel réseau par tap.**
- Un rechargement, une mise en arrière-plan ou un changement d'horloge ne rendent **jamais** de temps : la fin reste « départ serveur + durée ».
- **Journal persistant** (IndexedDB, sinon localStorage) : il garde l'instant de chaque tap.
- Envoi **une fois** à la fin. Après une coupure, le **même** journal est renvoyé automatiquement (au retour en ligne, puis toutes les 2 à 30 s), jusqu'à 15 min après la fin.
  - Côté serveur, c'est idempotent : le même journal donne le même état, un journal différent est refusé.

**Contrôles du serveur** (ne lit jamais un score envoyé par le client)
- Il **recompte** le journal :
  - instants entiers, dans l'ordre, entre 0 et la durée + 300 ms ;
  - deux taps à moins de 35 ms comptent pour un seul (rebond, double événement). **Ce n'est pas une sanction.**
- **Journal refusé** (0 point, forfait), quand :
  - il dépasse 25 taps/s (impossible pour un humain) ;
  - la **moyenne dépasse 15 taps/s** ;
  - une **rafale dépasse 20 taps/s sur 5 s** ;
  - la **régularité est robotique** : écart-type des intervalles < 4 ms sur au moins 120 taps (un doigt varie de 15 à 40 ms).
- Pas de faux positif pour un tap rapide : **12 taps/s pendant 1 minute passe** (testé).
- **Anti-bot existant** : un joueur en vérification anti-bot ou suspendu ne peut ni lancer, ni accepter, ni démarrer un duel, et ses fragments **attendent**.
- Envoi trop tôt (plus de 3 s avant la fin) : refusé. Trop tard : refusé.

**Panel → ⚔ Duels PvP** (Jeu & progression)
- **Mode** :
  - ⛔ OFF (par défaut) : personne ne voit rien, **API joueur fermée (404)**, aucun versement ;
  - 🧪 Pilote : comptes listés seulement (les deux joueurs doivent l'être) ;
  - ✅ Actif pour tous : il faut **taper GO** et une note, sinon c'est refusé.
- **Barème** (durées, fragments, plafond par jour, taps/s minimum pour gagner, cadence, rafale, blocs manuels requis) : valeurs demandées par défaut, appliquées aux **nouveaux** défis seulement.
- **Diagnostic** : duels récents (état, palier, scores bruts et recomptés, drapeaux, issue, fragments versés ou en attente) et totaux par jour. **Journal en ajout seul** (`pvp_log`, déclencheurs anti-modification).
- Aucun classement PvP, aucun mode à plusieurs.

## 3. SHA, branches et tests
- **Annonce** :
  - branche `feature/126-annonce-bientot-pvp` (commits `3adfa4c` + `98478b3`) ;
  - **SHA sur `develop` = SHA déployé : `128a7a0`** (merge `128a7a0`).
- **PvP** : branche `feature/126-duels-pvp` (commits `9194a72`, `469c241`, `cb46f93`), PR brouillon https://github.com/ReC82/Dig/pull/127. **Non fusionnée.**
- **Tests ajoutés** :
  - `test/news-soon-pvp-126.test.js` : annonce publiée une fois, après l'inventaire, 4 langues, sans date, jamais recréée après archivage ;
  - `test/pvp-duels-126.test.js` (12 tests) :
    - OFF par défaut, garde GO, pilote ;
    - acceptation atomique : un seul accepteur ;
    - quota réservé au départ seulement ; refus, annulation et expirations sans quota ;
    - 3 combats dans l'ordre 60/120/180 s et 1/2/3 🔮, 6 au plus, 4e refusé pour les deux joueurs ;
    - reset à minuit Bruxelles ; défi à 23:59 démarré après minuit ;
    - paliers différents ;
    - égalité, absent, faible activité ;
    - **score falsifié** (journal robot à 24/s, journal hors bornes, désordonné, gonflé, régulier) ;
    - pas de faux positif à 12/s ;
    - rejeu idempotent ;
    - crédit unique ;
    - anti-bot ;
    - OFF = aucun versement ;
    - barème figé ;
    - journal en ajout seul ;
  - `test/pvp-http-126.test.js` :
    - OFF = toutes les routes joueur en 404, admin protégé ;
    - puis un **duel complet en HTTP** entre deux comptes pilotes (durée de test 10 s) : envoi trop tôt refusé, journal recompté (le « score » envoyé est ignoré), attente de l'adversaire, renvoi identique accepté, journal différent refusé, résultat, fragment versé **une seule fois**, retour à OFF ;
    - interface : script, style, 4 langues complètes, bouton caché par défaut, rubrique du panel.
- **Suite complète** :
  - annonce : **1422/1422** sur `develop` (`HOME=$(mktemp -d) npm test`, sans clé IA), puis **1422/1422** dans la release au SHA exact `128a7a0` (sans clé IA) dans la release au SHA exact ;
  - branche PvP :
    - au SHA `469c241` : **1435/1436** sans clé IA ;
    - le seul échec, l'aide « À quoi sert cet écran ? » de la nouvelle rubrique, est corrigé dans `cb46f93` (tests admin rejoués : 17/17) ;
    - la CI GitHub de la PR #127 rejoue la suite complète sur `cb46f93`.
- **Essais navigateur réels** (Chromium headless, serveur de test isolé sur le port 3126, base jetable, mode pilote, durées de 10 et 20 s), PC 1280×900 contre mobile tactile 390×844 :
  1. Parcours complet : défi, liste au même palier, acceptation, notification au créateur, prêts, compte à rebours, arène, résultat « Victoire ! 30 contre 15 — +1 🔮 » / « Défaite ». Le fragment est versé (HUD 🔮 1), le panel affiche le diagnostic. **Aucune erreur console.**
  2. **Rechargement en plein duel** (PC, à 6 s sur 20) : l'arène revient avec les **20 taps conservés** et **0:12** restantes à 7,9 s écoulées, donc **aucun temps ajouté**.
  3. **Coupure réseau** (mobile, avant la fin jusqu'à 4 s après) : « Hors ligne : ton résultat sera renvoyé automatiquement ». Au retour du réseau, le journal est envoyé et le résultat est calculé.
  4. **Égalité** 51–51 : comptabilisée, sans récompense.
  5. Panel : rubrique, état pilote, garde GO (« Activation pour tous : tape « GO » » si le mot est faux).
- **Non fait** : essai sur de vrais téléphones (latence 4G réelle, Safari iOS) et avec de vrais doigts (cadence humaine réelle). C'est l'objet de ta recette en mode pilote.

## 4. Données des joueurs
- **Annonce** : une ligne dans `news_items` et une dans `admin_config_decisions`. Rien d'autre.
- **PvP** (au déploiement futur) : **4 tables ajoutées** (`pvp_duels`, `pvp_participants`, `pvp_quota`, `pvp_log`, `CREATE TABLE IF NOT EXISTS`) et des réglages `pvp_*` dans `admin_config`. Aucune table existante n'est modifiée. Les fragments ne s'ajoutent à `relicFragments` de la sauvegarde **que** par « Récupérer », drapeau actif.

## 5. Déploiement (annonce seule)
- `1c2ac39` → **`128a7a0`**, le 08/12 à 22:23 (Bruxelles), avec `scripts/deploy.sh` (script de la release, sans `npm ci` : dépendances inchangées).
- Sauvegarde vérifiée avant déploiement : `~/backups/dig/dig-20261208-222343-pre-deploy-128a7a0.sqlite`.
- **Copie de la base de production**, démarrée en production sur le port 3122 :
  - l'annonce n° 59 est publiée en 2e position ;
  - les empreintes (lignes + hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` sont **identiques** avant et après le démarrage ;
  - `quick_check` = ok ;
  - la copie a été supprimée.
- **Après le déploiement** :
  - dig.lodygames.com et dig.lodylands.com répondent **200**, version `1.0.0+128a7a0` ;
  - le journal contient « Décision issue126-soon-duels-pvp-2026-12-08 : annonce Bientôt n° 59 publiée », sans aucune erreur ;
  - `quick_check` = ok ;
  - les empreintes joueurs sont identiques à la sauvegarde ;
  - navigateur en production : FR mobile « 🔜 Bientôt (2) », NL PC « Op komst (2) » avec « ⚔️ PvP-duels » sous l'inventaire. Aucun script PvP n'est servi.
- **GitHub Actions** : `develop` 128a7a0 **success** (https://github.com/ReC82/Dig/actions/runs/48161499384). `main` 128a7a0 **success** (https://github.com/ReC82/Dig/actions/runs/48164697466).
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 1c2ac39` puis `sudo systemctl restart dig`.
  - L'annonce n° 59 resterait dans la base. Sur l'ancien code, elle est servie dans Bientôt de la même façon (la catégorie existe depuis #121).
  - Pour la retirer : panel → Actualités → archiver.
- Changelog joueur : **aucun** (annonce d'une fonctionnalité future, pas une nouveauté ; commit « Changelog-joueur: aucun »).

### Test fonctionnel à faire (annonce, ≈ 1 min)
1. Dans le jeu (Ctrl+F5) : 🔔 → **🔜 Bientôt**. Attendu : « ⚔️ Duels PvP » **sous** « Inventaire et monuments historiques ». « Lire la suite » affiche ta phrase (tutoiement), sans date. La pastille de la cloche ne compte pas cette annonce.
2. Change la langue (EN, NL, ES) : le texte est traduit.

### Recette du PvP (après ton GO pour la mise en ligne en mode pilote, ≈ 15 min, deux comptes)
1. Panel → ⚔ Duels PvP : mode **🧪 Pilote**, pilotes = ton compte et un compte de test → « Appliquer le mode ».
2. Joueur A (PC) : bouton ⚔️ **Duels** → « Lancer un défi ».
3. Joueur B (téléphone) : ⚔️ Duels → le défi apparaît → « Accepter ».
   - Attendu chez A : le message « B a accepté ton défi ! ».
4. Les deux : « Je suis prêt ». Attendu : compte à rebours de 5 s, puis 1 minute de taps.
5. Pendant le duel, recharge la page d'un joueur. Attendu : le temps ne repart pas et les taps sont conservés.
6. Coupe le Wi-Fi de B avant la fin et rallume-le après. Attendu : le résultat est envoyé automatiquement.
7. Fin : victoire, défaite ou égalité. Le gagnant reçoit **+1 🔮** (HUD).
8. « Combats du jour : 1/3 » ; prochain combat **2 min · 2 🔮**.
9. Refais 2 combats. Attendu : un 4e défi est refusé, 6 🔮 au plus. Le panel montre les duels, scores et fragments.
10. Remets **OFF**. Attendu : le bouton ⚔️ disparaît au prochain rafraîchissement.

## 6. Choix techniques faits seul
- **Deux branches** : l'annonce seule déployée, le PvP gardé hors de `develop` (voir §1).
- **Pas de recomptage par tap côté réseau** : le serveur reçoit le journal complet une fois (demandé). Il recompte et contrôle la cadence et la régularité à partir des instants.
- **Journal invalide = 0 point (forfait)**, plutôt qu'un score plafonné : un tricheur ne peut pas « viser » le plafond.
- **Seuils de cadence prudents** (15/s en moyenne, 20/s sur 5 s), pour éviter les faux positifs sur mobile. Ils se règlent dans le panel.
- **Barème figé par défi**, pour qu'aucune modification ne soit rétroactive.
- **Quota par (joueur, jour, palier)** en clé primaire : un double départ est impossible, même en cas de requêtes simultanées.
- **Versement par « Récupérer »** (même parcours que #100, #103 et #104). Les fragments ne sont jamais écrits par l'arène.
- **Éligibilité : 100 blocs manuels validés** (classement #73), contre les comptes jetables créés pour faire gagner un compte principal. Réglable, 0 = aucun seuil. Voir la question 2.
- **Textes du PvP dans `pvp.js`** (FR/EN/NL/ES) plutôt que dans `i18n.js` : la branche reste facile à garder à jour tant qu'elle attend ton GO.
- **Pas d'entrée de changelog joueur** pour le PvP maintenant (rien n'est en jeu). À l'activation pour tous, l'annonce se fait depuis le panel (📰 Actualités → « Livré → Nouveautés » sur la fiche Bientôt), comme le prévoit la règle #102.

## 7. Risque résiduel et triche (à lire avant le GO)
- **Un journal client reste falsifiable.** Un script peut produire des instants « humains » (8 à 12 taps/s, irréguliers) sans être détecté. Le serveur ne peut pas distinguer cela d'un excellent joueur.
- **Gain maximal d'un tricheur** : 6 🔮 par compte et par jour, c'est-à-dire ce qu'un bon joueur honnête gagne.
- **Collusion et multicomptes** : deux comptes complices peuvent se « laisser gagner » à tour de rôle. Chaque duel a de toute façon un gagnant, donc ils obtiennent au plus 6 🔮 par jour à deux. Ce qui limite :
  - le seuil de blocs manuels validés (100) ;
  - le minimum d'1 tap/s pour gagner ;
  - le plafond de 6 🔮 par jour ;
  - le diagnostic du panel, où l'on voit qui affronte qui.
- **Économie** : 6 🔮 par jour et par joueur actif s'ajoutent aux autres sources (festif, trophées, Discord…). Je n'ai pas fait de simulation économique (#49/#123). Je recommande un **pilote de quelques jours** avant « Actif pour tous ».
- **Mesures possibles plus tard** (non faites, hors périmètre) :
  - au plus 1 duel par jour contre le même adversaire ;
  - journal anti-bot `security_events` pour les journaux refusés ;
  - signature des taps par la position du doigt (#91).

## 8. Décisions demandées au propriétaire
1. **GO de mise en ligne du code PvP en mode OFF puis pilote ?**
   - Options : (a) GO, je fusionne la PR #127 dans `develop` et je déploie avec le drapeau **OFF**, puis tu passes toi-même en Pilote dans le panel ; (b) attendre.
   - **Recommandation : (a)**, puis un pilote de 2 à 3 jours avec 2 à 4 comptes avant « Actif pour tous ».
2. **Seuil d'éligibilité** : 100 blocs manuels validés.
   - Options : 0, 100 ou 500.
   - **Recommandation : 100.**
3. **Minimum pour gagner** : 1 tap/s en moyenne (60 taps sur 1 min).
   - Options : 0, 1 ou 2.
   - **Recommandation : 1.**
4. **Texte de l'annonce** : tutoiement appliqué, comme dans tout le jeu.
   - **Recommandation : garder le tutoiement.**

## 9. Reste à réaliser
- Après ton GO : fusion de la PR #127 dans `develop`, déploiement avec le drapeau OFF, puis ta recette en mode pilote.
- À l'activation pour tous : « Livré → Nouveautés » sur l'annonce Bientôt, depuis le panel.
- Suites possibles (Après lancement) : la limite par adversaire et le journal anti-bot des journaux refusés (§7).
