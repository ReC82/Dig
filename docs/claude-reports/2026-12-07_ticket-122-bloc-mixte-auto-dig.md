# Ticket #122 — [P0][Minage] Bloc mixte manuel + Auto-Dig non comptabilisé — profondeur et classement

Lien : https://github.com/ReC82/Dig/issues/122 · Branche : `fix/122-bloc-mixte-auto-dig`

## Session du 07/12/2026 (après-midi) — activation `any_hit` (GO du propriétaire)

### 1. État réel

**Déployé en production (SHA `0316ed7`) — en attente de recette.** Ta décision du 07/12 à 14:11 (Bruxelles) est appliquée :
la règle des blocs mixtes est passée de `last_hit` à **`any_hit`** à 15:31:40 (Bruxelles).

Règle effective depuis cette heure :
- un bloc détruit qui a reçu **au moins un coup à la main validé et non suspect** compte **une seule fois** au classement
  manuel, même si l'Auto-Dig donne le dernier coup ;
- un bloc cassé **uniquement par l'Auto-Dig** ne compte jamais ;
- un coup « suspect » (règle anti-bot #74, plus de 8 coups effectifs/s pendant 3 s) ne rend pas le bloc manuel ;
- **aucun recalcul rétroactif** : les blocs cassés avant 15:31:40 gardent leur classement d'avant. Le classement
  serveur n'a pas bougé au redémarrage (empreintes identiques à la sauvegarde d'avant le déploiement).

### 2. Changements

| Fichier | Changement |
|---|---|
| `server/db.js` | décision unique `issue122-any-hit-2026-12-07` : `manual_block_rule` `last_hit` → `any_hit`. Appliquée une seule fois au démarrage et journalisée (`admin_config_decisions`). Elle n'est jamais rejouée et elle est sautée si le panel a changé la valeur. |
| `public/js/i18n.js`, `i18n/it.json`, `public/js/locales/it.js` | aide joueur (Auto-Dig + FAQ « L'Auto-Dig m'aide-t-il au classement ? ») en FR/EN/NL/ES/IT : « seul, non ; un bloc frappé à la main compte une fois ». L'italien est rédigé par la session, sans appel d'IA payant. |
| `server/content/changelog/2026-12-07-blocs-mixtes-classement.json` | annonce **Actualités** (nouveauté, importance *critical*, lien Saison, tous les joueurs), en 4 langues. Elle est publiée automatiquement après 10 minutes de service. |
| `test/manual-block-rule-118.test.js` | une base neuve reçoit la décision, journalisée `applied`. |

Le code `any_hit` existait déjà (#118, `2edd9e0`) et était testé. Ce ticket ne fait que l'activer.

### 3. SHA et tests

- Branche `fix/122-bloc-mixte-auto-dig` : `8fe6d70` · **develop : `0316ed7`** · **production : `1.0.0+0316ed7`**.
- **Tests locaux.** `npm test` sans fichier de clé IA (`HOME` vide) donne **1404/1404**, sur la branche, sur `develop` et
  sur la release `0316ed7`.
- **GitHub Actions.** Voir le commentaire du ticket pour la conclusion finale.
  `develop` `0316ed7` → **success** (https://github.com/ReC82/Dig/actions/runs/47840516029).
- **Essai réel sur une copie de la base de production.** Le serveur `0316ed7` journalise la décision appliquée
  (`last_hit → any_hit`), et `/api/seasons/current` → `manualBlockRule: any_hit`.
  L'essai e2e `test/e2e/mixed-block-122.e2e.js` a été lancé avec `RULE=any_hit`, en smartphone tactile 390×844,
  avec le vrai minuteur Auto-Dig :

| Scénario | Clics | Manuels | Auto | Profondeur |
|---|---|---|---|---|
| M : manuel seul | +2 | +1 | 0 | +1 m |
| A : Auto-Dig seul | 0 | 0 | +1 | +1 m |
| MA : 1 appui puis Auto-Dig termine | +1 | **+1** | 0 | +1 m |
| AM : Auto-Dig entame, appui final | +1 | +1 | 0 | +1 m |
| X : appui pendant la casse Auto-Dig (concurrence) | 0 | 0 | +1 | +1 m (aucun double crédit) |
| F : appui, F5, Auto-Dig termine | — | **+1** | 0 | +1 m (persistance du coup manuel) |
| Serveur (classement) | 5 | **4 déclarés / 4 validés** | 2 | 7 m = jeu |

- **Retour arrière depuis le panel.** L'essai remet la copie en `last_hit` par le panel, puis le serveur est redémarré.
  La valeur reste `last_hit` et la décision n'est pas rejouée (une seule ligne dans le journal).
- **Démarrage sur copie de prod.** Empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` identiques avant et après démarrage.

### 4. Déploiement

- Sauvegarde vérifiée : `~/backups/dig/dig-20261207-153139-pre-deploy-0316ed7.sqlite`.
- `main` avancé `bf86ae0 → 0316ed7` (avance rapide), `deploy.sh` OK (santé + version).
- Après déploiement :
  - dig.lodygames.com et dig.lodylands.com → 200, `1.0.0+0316ed7` ;
  - config servie `manualBlockRule: any_hit` ;
  - `quick_check` ok ;
  - décision journalisée `applied`, aucune erreur au journal ;
  - empreintes joueurs **identiques** à la sauvegarde pré-déploiement.
- Retour arrière immédiat **sans redéploiement** : panel → Config → `manual_block_rule` = `last_hit`. Le changement
  est pris en compte au prochain chargement de la saison côté jeu, et le serveur ne réapplique pas la décision.
  Retour arrière du code (`bf86ae0`) possible, mais il ne remet pas la règle à `last_hit` : passer d'abord par le panel.

**Test fonctionnel à faire (2 minutes, téléphone).**
1. Recharge le jeu (F5) avec l'Auto-Dig actif.
2. Sur un bloc neuf, donne **un seul** coup de pioche, puis laisse l'Auto-Dig le finir.
3. Attendu :
   - le compteur de blocs manuels de saison fait **+1** et la profondeur **+1 m** ;
   - après la sauvegarde (≤ 1 min), ta ligne au classement Saison gagne **+1 bloc** ;
   - un bloc fini sans aucun coup de ta part ne change pas ton score.
4. Dans 🔔 Actualités, l'annonce « Classement : un bloc frappé à la main compte, même si l'Auto-Dig le termine »
   apparaît (publiée ~10 min après la mise en service).

Classement MVP : **Bloquant MVP public** (règle compétitive visible, équité du classement).

### 5. Choix techniques faits seul

- **Décision unique en base plutôt qu'un changement de défaut.** C'est le même mécanisme que #19, #25, #81 et #92 : traçable, jamais rejoué,
  et il respecte un retour arrière fait dans le panel.
- **Textes d'aide mis à jour en dur.** Ils décrivent la règle en service. Si tu repasses en `last_hit`, ces 2 phrases d'aide
  seront à ajuster.
- **L'annonce précise qu'il n'y a pas d'effet rétroactif.** C'est ta consigne « aucun recalcul rétroactif ».

### 6. Décisions demandées

Aucune décision utilisateur nécessaire. Reste ouverte, hors de ce ticket : la question #118 de relever
`max_effective_cps` de 8 à 10.

### 7. Reste à faire

Ta recette en jeu (ci-dessus). Publication de l'annonce : vérifiée par la session si le délai de 10 min est écoulé,
voir le commentaire du ticket.

## Session du 07/12/2026 (midi)

### 1. État réel

**Diagnostic fait, aucune perte de comptage. Aucun changement du jeu, donc rien à déployer.** La version servie
(`1.0.0+b942079`) est inchangée. Seul ajout : un essai navigateur réutilisable et ce rapport, intégrés dans `develop`.

Le cas signalé s'explique entièrement par la **règle de classement en service** pour les blocs mixtes :
**le dernier coup décide** (`manual_block_rule = last_hit`, règle #73). Un bloc frappé à la main puis fini par
l'Auto-Dig compte « Auto-Dig », donc **pas** au classement. La profondeur et les clics manuels, eux, sont bien
enregistrés. Passer à « un coup manuel suffit » (`any_hit`) est prêt depuis #118. C'est un réglage du panel,
sans redéploiement. Il attend **ta décision** (question 1).

### 2. Cause, avec les données réelles (lecture seule de la production)

Échantillons de sauvegarde (`antibot_save_samples`) de ton compte, saison S50, 07/12 (heures de Bruxelles) :

| Heure | Profondeur | Clics manuels | Blocs manuels | Blocs Auto-Dig | Lecture |
|---|---|---|---|---|---|
| 11:17:15 | 131 m | 1 351 | 101 | 29 | — |
| **11:17:27** | **132 m** | **1 364 (+13)** | **101 (+0)** | **30 (+1)** | **bloc mixte : 13 coups à la main, l'Auto-Dig le finit** |
| 11:18:10 | 144 m | 1 570 | 113 | 30 | blocs manuels comptés normalement |
| 12:00 → 12:03 | 144 m | 1 570 | 113 | 30 | jeu ouvert sur le téléphone, **aucun coup reçu** (télémétrie vide) |
| **12:20:59** | **145 m** | 1 570 | 113 | **31 (+1)** | bloc fini par l'Auto-Dig, aucun coup reçu sur ce bloc |
| 12:23 / 12:27 | 145 m | 1 570 | 113 | 31 | consultation du classement |

- **Profondeur** : +1 m à **chaque** bloc détruit, quel que soit le compteur. Serveur : profondeur acceptée = profondeur du jeu (145 m) ;
  aucune réduction, aucune alerte anti-bot sur ton compte aujourd'hui.
- **Clics manuels** : chaque coup reçu est compté une fois (11:17:27 : +13), même si l'Auto-Dig finit le bloc.
- **Bloc** : compté « Auto-Dig » parce que le dernier coup vient de l'Auto-Dig. C'est la règle #73 (« un bloc compte une fois à
  sa destruction **manuelle** ; l'Auto-Dig n'ajoute rien »), toujours en service.
- Entre 12:00 et 12:28, aucun coup n'est arrivé au jeu : sauvegardes sans aucune télémétrie de clic. Rien n'a non plus été refusé ou
  bridé : 0 coup bridé, 0 suspect, pas de vérification anti-bot, pas d'extension détectée. J'ai rejoué ce moment avec **une copie exacte
  de ta sauvegarde** (même pioche, mêmes reliques, Auto-Dig 2/s de la relique, Pionnier) dans le vrai jeu en mode smartphone :
  rien ne masque le bloc et chaque appui est compté. Je n'ai donc **pas de défaut reproduit** pour cette période. Le plus probable :
  pas d'appui sur le bloc pendant ces minutes (l'appli était surtout en arrière-plan). S'il y avait eu des appuis, ils auraient été
  perdus **avant** le jeu (geste du téléphone, écran verrouillé), et l'Auto-Dig a cassé le bloc de 12:20 seul.

### 3. Règle effective (inchangée)

| Situation | Clics manuels | Bloc compté | Profondeur | Classement |
|---|---|---|---|---|
| Bloc 100 % à la main | +1 par coup | manuel | +1 m | **+1** |
| Bloc 100 % Auto-Dig | 0 | Auto-Dig | +1 m | 0 |
| Coup(s) à la main puis l'Auto-Dig finit | +1 par coup | **Auto-Dig** (`last_hit`) · manuel une fois (`any_hit`) | +1 m | **0** (`last_hit`) · **+1** (`any_hit`) |
| Auto-Dig entame puis coup final à la main | +1 par coup | manuel | +1 m | +1 |
| Coup jugé « suspect » (> 8 coups/s, #74) qui casse | +1 | suspect | +1 m | 0 |
| Joué en invité avant inscription (#95) | — | — | conservée | 0 |

Le classement, les missions, les badges et la fiche publique lisent tous la même valeur serveur (`effective_manual_blocks`).

### 4. Vérifications (serveur de test, port 3122, base jetable ou copie de la production, arrêté et supprimé ensuite)

Nouvel essai `test/e2e/mixed-block-122.e2e.js`, plus réaliste que celui de #118 : **smartphone tactile** (390×844), **vrais appuis
aux coordonnées du bloc** (un calque posé dessus serait détecté), **vrai minuteur Auto-Dig** (niveau 1, aucune fonction du jeu
remplacée), lecture du **HUD** et de la **ligne de classement serveur**. Lancé sur une **copie de la base de production** (vrais
réglages S50), dans les deux règles :

| Scénario | `last_hit` (en service) | `any_hit` |
|---|---|---|
| M manuel seul (2 appuis) | clics +2, manuel +1, 1→2 m | idem |
| A Auto-Dig seul | auto +1, profondeur +1 | idem |
| **MA 1 appui puis l'Auto-Dig finit** | clics +1, **auto +1**, profondeur +1, HUD à jour | clics +1, **manuel +1**, profondeur +1 |
| AM Auto-Dig entame, appui final | manuel +1 | manuel +1 |
| X 3 appuis pendant la casse par l'Auto-Dig (concurrence) | auto +1, 0 clic, **aucun double crédit** | idem |
| F appui, F5, l'Auto-Dig finit le même bloc | auto +1 | manuel +1 (une seule fois) |
| Serveur après sauvegarde | 2 déclarés / 2 validés, 4 auto, 5 clics, 7 m = jeu | 4 / 4, 2 auto, 5 clics, 7 m = jeu |

Et avec **ta sauvegarde copiée** (compte de test sur la copie) : 1 appui (+1 clic, 20,5 dégâts) puis l'Auto-Dig de la relique finit
→ profondeur 145 → 146 m (HUD et serveur), clics 1 572, blocs manuels 113 (inchangé), Auto-Dig 32.

Frontières : **F5 / autre appareil** : la contribution manuelle du bloc est conservée dans la sauvegarde (#118). **Changement de saison** :
le jeu crée un bloc neuf, sans contribution reportée. **Multi-appareils** : seul l'appareil qui a « la main » mine et compte (#35).
**Pas de double crédit** : un bloc ne passe qu'une fois par la destruction, et les coups reçus pendant l'animation sont ignorés.

`npm test` complet sur `develop` `909150d` sans fichier de clé IA (`HOME` vide) : **1399/1399**. GitHub Actions `develop` `909150d` : **success** (https://github.com/ReC82/Dig/actions/runs/47817310800). Version servie : `1.0.0+b942079` (inchangée). **Non vérifié** : un vrai téléphone (tactile émulé par Chromium).

**Impact sur les données des joueurs : aucun.** Rien n'a été écrit en production, aucun score n'a été réattribué. Copie de la base supprimée.

### 5. Déploiement

**SHA sur `develop` : `909150d`** (merge de `e7a991e`). **Aucun déploiement** : ni le jeu ni le serveur ne changent (seulement un essai hors `npm test` et ce rapport).
La production reste `1.0.0+b942079`. Le changement de règle éventuel se fait dans le panel, sans déploiement.

### 6. Test fonctionnel à faire par le propriétaire (3 min)

1. Saison : note tes « Blocs manuels » et ta profondeur.
2. Tape **une fois** un bloc et laisse l'Auto-Dig le finir. Attendu **aujourd'hui** (`last_hit`) : profondeur +1 m,
   blocs manuels **inchangés** (bloc compté Auto-Dig).
3. Casse un bloc **entièrement à la main** : blocs manuels **+1** après la sauvegarde suivante (quelques secondes).
4. Si tu choisis `any_hit` (question 1) : panel → Config → **Ligues & saisons** → « Blocs mixtes (main puis Auto-Dig) » =
   `any_hit`, F5 dans le jeu, refais l'étape 2 → blocs manuels **+1, une seule fois**.

Classement : **Bloquant MVP public** (règle de compétition visible par tous les joueurs).

### 7. Choix techniques faits seul

- **Pas de bascule de règle** : #122 demande d'« appliquer la règle propriétaire existante […] sans inventer de règle ».
  La règle écrite en vigueur est #73 (dernier coup). Ton attente « un coup manuel suffit » (#118, #122) change la définition du
  classement en cours de saison, ce que #118 m'interdit sans ton arbitrage écrit.
- **Aucune correction rétroactive** : ton bloc mixte de 11:17 reste « Auto-Dig » (le ticket l'interdit sans preuve et accord).
- Essai navigateur ajouté plutôt qu'un test unitaire : la logique est déjà couverte par les 11 tests de #118 ; ce qui manquait,
  c'était la preuve en conditions réelles (tactile, vrai minuteur, HUD, serveur).

### 8. Décisions demandées au propriétaire

1. **Blocs mixtes au classement** (réglage `manual_block_rule`, effet immédiat, rien de rétroactif) :
   a) garder `last_hit` (le dernier coup décide) ;
   b) **`any_hit`** : au moins un coup manuel non suspect → le bloc compte **une fois** comme manuel, même si l'Auto-Dig le finit ;
   les blocs 100 % Auto-Dig ne comptent jamais.
   **Recommandation : b)**, car c'est ce que tu attends (#118, #122). Annonce-le dans 📰 Actualités → Type au moment de l'activer.
   Effet sur l'équité : un appui par bloc plus l'Auto-Dig suffit, donc l'Auto-Dig devient une aide au classement.
   Tu peux l'activer toi-même dans le panel, ou répondre « any_hit » sur le ticket et la prochaine session le fera, avec l'annonce.
2. (Rappel #118, toujours ouvert) Seuil « suspect » `max_effective_cps` 8 → 10 coups/s : recommandé, indépendant de ce ticket.

### 9. Restant

- Ta décision 1 (puis annonce joueur si `any_hit`).
- Suggestion « Après lancement » (non faite, hors périmètre) : dans le journal de minage, une ligne discrète « Bloc fini par
  l'Auto-Dig : non classé » sous `last_hit`, pour éviter la même incompréhension chez les joueurs.

Changelog joueur : aucun (diagnostic, essai et rapport ; rien de visible ne change).
