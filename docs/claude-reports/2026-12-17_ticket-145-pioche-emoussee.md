# Ticket #145 — [P0][BUG] Pioche émoussée : recharge à zéro et compte à rebours figé

Lien : https://github.com/ReC82/Dig/issues/145 · Branche : `fix/145-pioche-emoussee-regen`

## 1. État réel

**Statut (19/12/2026, soir) : réserve sur une seule ligne déployée en production (SHA de19ae2) — en attente de recette du propriétaire.** Voir la section « Livraison du 19/12/2026 (soir) » en fin de rapport. Seuil 0 (option b, b3e1852) validé en jeu le 19/12. Correctif d'affichage précédent : 93a87e5 (toujours en production).

## 2. Diagnostic : bug d'affichage, recharge réelle correcte, règle voulue

Le cas a été reproduit sur une **copie isolée** de la base, en lecture seule et supprimée ensuite. Aucune donnée n'a été modifiée, aucun crédit n'a été accordé. On a ensuite rejoué le cas avec le vrai moteur du navigateur.

| Point demandé | Constat |
|---|---|
| Réglages effectifs | Base 5 000 coups / +1 toutes les 10 s, seuil de reprise 10 % (décision #71 du 05/12, inchangée). Le compte du propriétaire a les niveaux **capacité 2 (×2,25)** et **vitesse 2 (×0,8)**, soit **11 250 coups, +1 toutes les 8 s** : l'hypothèse du ticket est confirmée. |
| « 2 h 30 » | Seuil = 10 % × 11 250 = **1 125 coups**, et 1 125 × 8 s = **9 000 s = 2 h 30 exactement**. C'est la **règle voulue**, pas une erreur de calcul. |
| Recharge réelle | Elle fonctionne : +7,5 coups par minute au premier plan, en arrière-plan, hors ligne et après F5 (calcul à partir de l'horodatage sauvegardé). Les sauvegardes du compte propriétaire le confirment : par exemple 4 049 → 4 184 en 16 min. |
| Consommation pendant la panne | Les coups émoussés font 1 dégât et **ne consomment rien**. Test : 500 clics en panne, et la réserve vaut exactement temps écoulé / 8 s. |
| Seuil et zéro | 1 seconde avant le seuil, la pioche est encore émoussée. Au seuil, elle retrouve sa pleine puissance et le premier coup coûte 1 charge. |
| Auto-Dig | Non concerné : il ne passe jamais par la réserve. |
| Recharge en pièces | « +10 % » ajoute 1 125 coups et fait **sortir de la panne immédiatement**. Le bouton était déjà visible pendant la panne. |
| Plusieurs onglets ou appareils | Le moteur ne change pas. Un onglet en arrière-plan envoyait une réserve **en retard** (minuteries ralenties par le navigateur). Le contrôle du serveur voyait ensuite la recharge « rattrapée » d'un coup, d'où de **faux écarts `fast_regen`** dans l'admin (191 sur le compte propriétaire, dont des séries « +15 en 60 s »). Le joueur n'y perdait ni ne gagnait rien. |

**Pourquoi le compte à rebours semblait figé (défauts prouvés, tous d'affichage) :**
1. Pendant la panne, la jauge montrait la réserve entre 0 et 10 % de la capacité. Elle bougeait d'environ 0,07 % par minute, ce qui est invisible à l'œil.
2. Le texte cachait la réserve réelle : impossible de voir « +1 toutes les 8 s ».
3. Le délai était arrondi à la minute : « 2 h 30 min » restait affiché pendant 60 s.

## 3. Changements réalisés (comportement visible)

- **Sous le bloc, pendant la panne**, deux lignes :
  - « 🪫 Pioche émoussée (1 dégât par coup) · réserve 37 / 1 125 »
  - « +1 coup dans 5 s · puissance normale dans 2 h 25 min 1 s »

  Le délai baisse **chaque seconde**. La jauge montre maintenant la remontée **vers le seuil de reprise**, de 0 à 100 %.
- Le bouton devient « **🪙 Recharger maintenant** » pendant la panne et ouvre la section de recharge de la boutique.
- **Boutique** : « Pioche émoussée : réserve n / 1 125 coups · puissance normale dans h min s. Une recharge en pièces la rend tout de suite. »
- **Fiche HUD Pioche** : nouvelle ligne « Charges avant la puissance normale : n / 1 125 ».
- **Sauvegarde** : la réserve est recalculée au moment d'écrire, avec la même formule et sans aucun gain. Les faux écarts `fast_regen` disparaissent.
- Textes en FR, EN, NL, ES et IT (italien rédigé et relu dans la session, sans appel payant).

Fichiers modifiés :
- `public/js/pickaxeCharges.js` (`msUntilNextCharge`, `bluntStatus`)
- `public/js/main.js`
- `public/js/save.js`
- `public/js/hudSheets.js`
- `public/index.html`
- `public/css/style.css`
- `public/js/i18n.js`
- `i18n/it.json`
- `public/js/locales/it.js`

Nouveau test : `test/pickaxe-blunt-145.test.js` (6 tests).

**Aucun réglage modifié** : seuil, prix, vitesse et capacité restent identiques.

Changelog joueur : `server/content/changelog/2026-12-17-pioche-emoussee-visible.json` (correction, mineure, écran Mine, tous les joueurs).

## 4. SHA et procédure de test

- Branche : `f6be304`. `develop` : `93a87e5` (fusion).
- Commandes : `npm test` et `node --test test/pickaxe-blunt-145.test.js`.

## 5. Vérifications

- `npm test` dans le worktree : **1 539 / 1 539 réussis**.
- Release `93a87e5` avec `HOME` vide (sans fichier de clé IA) : **1 539 / 1 539 réussis**.
- Navigateur Chromium sans interface, sur ordinateur (1280×900) et smartphone (390×844), avec un serveur de test (port 3101, base de test) : le texte passe de « +1 coup dans 5 s · … 2 h 25 min 1 s » à « … 2 s · … 2 h 24 min 58 s » en 3 s. Aucune erreur de page. Rendu mobile lisible.
- Régressions anti-bot et classement : couvertes par la suite complète (pioche à charges #71, #91, #92, #118, classement).
- **Données joueurs** : aucune migration, aucune écriture serveur nouvelle, aucun crédit ni reset.

## 6. Déploiement

- SHA déployé : **93a87e5** (avant : a2fcd33), 17/12/2026 17:45 (heure de Bruxelles), via `scripts/deploy.sh` de la release.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261217-174556-pre-deploy-93a87e5.sqlite`.
- Copie de production démarrée en mode production sur le port 3122 : `/health` ok, version `1.0.0+93a87e5`. Les empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` sont **identiques** avant et après le démarrage. La copie a été supprimée ensuite.
- Après le déploiement :
  - dig.lodygames.com et dig.lodylands.com répondent 200, version `1.0.0+93a87e5` ;
  - aucune erreur dans `journalctl` ;
  - `quick_check` ok ;
  - comptes : 8 utilisateurs, 8 sauvegardes, 20 classements, comme avant.
- Tests locaux : 1 539 / 1 539.
- GitHub Actions : `develop` [success](https://github.com/ReC82/Dig/actions/runs/50102305366), `main` [success](https://github.com/ReC82/Dig/actions/runs/50105069116).
- Version servie : `/api/version` = `1.0.0+93a87e5`.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep a2fcd33` puis `sudo systemctl restart dig`. Aucune migration, donc aucun impact sur la base.

**Test à faire en jeu par le propriétaire (ordinateur et téléphone) :**
1. Ouvre Dig. Si la pioche est émoussée, vérifie sous le bloc la ligne « réserve n / 1 125 », puis « +1 coup dans … », qui revient à 8 s, et « puissance normale dans … », qui baisse chaque seconde.
2. Attends 8 s : la réserve gagne 1 et la jauge avance un peu.
3. Fais F5 ou reviens après quelques minutes : la réserve a augmenté d'environ 7,5 par minute écoulée.
4. Touche « 🪙 Recharger maintenant » puis achète « +10 % » : la pioche retrouve aussitôt toute sa puissance.
5. Si la pioche n'est pas émoussée, rien ne change à l'affichage habituel.

Classement : **Bloquant MVP public** (incompréhension d'une règle centrale du minage).

## 7. Choix techniques faits seul

- Jauge de panne = progression vers le seuil, et non vers la capacité. C'est la seule échelle sur laquelle la recharge se voit.
- Délai exact à la seconde (format « h min s ») pendant la panne. Le reste du jeu garde l'arrondi habituel.
- Synchronisation de la réserve à chaque sérialisation de la sauvegarde. Le calcul est le même que celui de l'affichage chaque seconde, donc rien ne change pour le joueur. En revanche, le contrôle serveur ne voit plus de rattrapages.

## 8. Décisions demandées au propriétaire (règle, non modifiée)

**Constat important : le seuil de 10 % est proportionnel à la capacité.** Acheter de la capacité en gemmes **allonge** donc l'attente en panne. Effet probablement involontaire.

Temps d'attente en panne selon le seuil :

| Seuil de reprise | Base (5 000 / 10 s) | Niveaux 2/2 (11 250 / 8 s) | Niveaux max (75 000 / 3 s) |
|---|---|---|---|
| 10 % (actuel) | 500 coups → 1 h 23 min | 1 125 → **2 h 30** | 7 500 → 6 h 15 |
| 5 % | 250 → 42 min | 563 → 1 h 15 | 3 750 → 3 h 08 |
| 2 % | 100 → 17 min | 225 → 30 min | 1 500 → 1 h 15 |
| 0 (dès 1 coup) | 10 s | 8 s | 3 s |

Stratégie du « dernier coup » : aujourd'hui, un joueur attentif s'arrête à 1 charge pour éviter le seuil, et c'est le joueur occasionnel qui subit la pénalité.

1. **Seuil de reprise.** Options :
   - (a) garder 10 % ;
   - (b) **seuil 0 : la puissance revient dès 1 charge** (recommandé) ;
   - (c) 2 % ;
   - (d) seuil plafonné en temps, par exemple au plus 15 min de recharge, quel que soit le niveau ;
   - (e) puissance progressive pendant la panne, de 1 dégât à la pleine puissance selon la remontée.

   La recommandation (b) supprime la stratégie du dernier coup et la pénalité des joueurs occasionnels. Le frein anti-bot reste quasi identique : un bot à vide ne gagne qu'un coup plein toutes les 8 à 10 s. À coordonner avec le rééquilibrage #129.

Aucune autre décision nécessaire pour ce correctif.

## 9. Reste à faire

- Décision 1 ci-dessus, puis réglage du panel (🔋 Pioche à charges → Seuil de reprise), sans code. Classement : Après lancement si l'affichage suffit, sinon à trancher avant le MVP.
- Signalé hors périmètre : sur une première visite sans langue choisie, `init()` s'arrête au choix de la langue, et les minuteries du jeu ne démarrent qu'ensuite. C'est voulu, mais à connaître pour les tests automatisés.

---

## Mise à jour du 17/12/2026 (soir) — décision du propriétaire reçue

**État réel** : correctif d'affichage déployé en production (93a87e5) — **toujours en attente de recette**. Option (b) **validée mais planifiée plus tard**, rien de modifié dans cette session.

Décision du propriétaire (commentaire du 17/12, 16:59 UTC) : **option (b), puissance normale dès 1 charge disponible**, à traiter en **priorité secondaire**, après la boutique #134, les runes #144, les bombes #146 et les premiers œufs #135, sans interrompre ces chantiers. À livrer avec : réglage du panel, tests zéro charge / 1 charge, hors ligne, automatique / manuel, recharges en pièces, non-régression anti-bot, coordination avec #129, déploiement après tests complets.

Conséquence : ticket remis en file avec dépendances `134,144,146,135`. Aucun code, aucun réglage, aucune donnée modifiés dans cette session.

Préparation (constat technique pour la session suivante) :
- Le panel accepte déjà `resumeThreshold = 0` (bornes `[0, 0.5]`, `server/pickaxeCharges.js`).
- Le seuil réel est calculé avec `Math.max(1, Math.ceil(seuil × capacité))` (par exemple `server/souvenirEffects.js`, simulateur) : un seuil 0 donne donc « dès 1 charge ». Il faudra vérifier que **tous** les calculs (serveur, client, fiche HUD, compte à rebours, boutique) suivent la même règle, puis ajouter les tests demandés avant de passer le réglage à 0 en production.
- Le changement sera visible par les joueurs : il faudra une entrée de changelog joueur (`kind: "fix"` ou `"feature"`) au moment de l'activation. Pas d'annonce « Bientôt » pour l'instant : le chantier n'a pas démarré (à ajouter quand il démarre).

Classement : **Après lancement** (l'affichage corrigé suffit pour jouer ; la règle change ensuite).

Décisions demandées au propriétaire : aucune.

---

## Mise à jour du 18/12/2026 (nuit) — option (b) livrée : puissance normale dès 1 charge

### État réel

**Déployé en production (SHA `b3e1852`) — en attente de recette.** Les dépendances demandées par le propriétaire sont livrées et en production (#134 boutique, #144 runes, #146 bombes 71d40ac, #135 découverte des œufs).

### Résultat et changements

- **Règle** : seuil de reprise **10 % → 0**, appliqué par une **décision journalisée une seule fois** au démarrage (`issue145-resume-threshold-0-2026-12-17`, même mécanisme que les décisions #71) : `admin_config_decisions` + journal 🔋 de la pioche. Elle ne s'applique que si le seuil vaut encore 10 %. Un autre seuil réglé dans le panel l'emporte, un arrêt d'urgence OFF reste OFF, et la décision n'est jamais rejouée. **Seul le seuil change** : capacité 5 000, recharge 10 s, arbres, prix, recharges en pièces et mode sont identiques. Aucune charge offerte.
- **Effet joueur** : avec la réserve vide, la pioche reste émoussée jusqu'à la prochaine charge seulement : **10 s** à la base, **8 s** aux niveaux 2/2 (avant : 1 h 23 / 2 h 30 / 6 h 15). Chaque charge rechargée redonne aussitôt un coup à pleine puissance. Une panne en cours sous l'ancien seuil se termine dès le chargement de la nouvelle configuration (F5 ou rafraîchissement de la configuration), sans aucune charge ajoutée.
- **Annonces** (`public/js/main.js`) : sans ce garde-fou, un joueur à réserve vide aurait vu « émoussée » puis « affûtée » toutes les 8 à 10 s. Désormais, l'annonce de panne s'affiche **au plus une fois toutes les 10 min**. L'annonce « Pioche affûtée » ne s'affiche qu'après **au moins 1 min** de panne. Nouveau texte « jusqu'à la prochaine charge, dans 10 s. Elle se recharge toute seule. » (`pickaxe.emptied_toast_next`, FR/EN/NL/ES + IT relu).
- **Panel** : le résumé 🔋 affiche « puissance normale dès 1 charge (seuil 0, #145) ». Le libellé du champ indique « 0 = dès 1 charge ».
- **Même règle partout**, vérifiée : moteur du navigateur `PickaxeCharges.resumeAt()` = `max(1, ⌈seuil × capacité⌉)` = 1. La ligne sous le bloc, la jauge, la boutique et la fiche Pioche du HUD lisent toutes `resumeAt()`. Le simulateur des souvenirs (#129, `chargeSession`) applique la même formule. Le serveur ne fait pas de calcul propre au seuil : son contrôle `full_hits` compare les coups pleins aux charges disponibles, et il est inchangé.
- **Changelog joueur** : `server/content/changelog/2026-12-18-pioche-puissance-1-charge.json` (✨ feature, major, tous les joueurs, lien `dig`). Pas d'annonce Bientôt à retirer, car aucune n'existait pour ce changement livré directement.

### SHA et procédure de test

- Branche `fix/145-pioche-emoussee-regen` : `4745dbb` (code + tests) et `fba59d8` (italien). Intégration dans `develop` : **`b3e1852`**. Déployé : **`b3e1852`**.
- Tests ajoutés : `test/pickaxe-resume-0-145.test.js` (10 tests).
  - Zéro / 1 charge : panne de 8 s au plus, reprise exacte à 1 charge, coups émoussés sans consommation.
  - Panne en cours avec 10 % : terminée sans charge offerte.
  - Hors ligne / F5 ; recharges en pièces (offres et prix identiques).
  - Auto-Dig : il n'appelle jamais la réserve.
  - Anti-bot côté client : un bot à 8 clics/s pendant 8 h obtient 3 600 coups pleins, soit le débit de recharge.
  - Anti-bot côté serveur : `full_hits` toujours signalé.
  - #129 : simulation des souvenirs ; même formule dans tous les écrans.
- `test/pickaxe-charges.test.js` : la décision s'applique une fois, le panel et l'arrêt OFF sont respectés, jamais rejouée.
- Commandes : `npm test` ; `node --test test/pickaxe-resume-0-145.test.js`.

### Vérifications effectuées

| Contrôle | Résultat |
|---|---|
| Tests locaux (worktree du ticket) | 1596/1597 au premier passage : traduction italienne manquante, corrigée par `fba59d8` |
| `develop` b3e1852, sans fichier de clé IA (`HOME=$(mktemp -d)`) | **1597/1597** |
| Release b3e1852 (SHA exact) | **1597/1597** |
| Changelog joueur | `node scripts/check-player-changelog.js` OK (54 entrées) |
| Copie de la base de production | Décision appliquée (`{"resumeThreshold":0.1} → {"resumeThreshold":0}`), `/api/pickaxe/config` → `resumeThreshold: 0`, empreintes des 6 tables joueurs **identiques** |
| Navigateur (Chromium, copie, invité, 1280×900 et 390×844) | Réserve 1 → un coup → « réserve 0 / 1 · +1 coup dans 10 s · puissance normale dans 10 s ». Puissance pleine après 10 s. Une seule annonce de panne, aucune annonce « affûtée » pour 10 s de panne, pas de 2e annonce à la panne suivante |
| GitHub Actions | develop [success](https://github.com/ReC82/Dig/actions/runs/50202518070) · main [success](https://github.com/ReC82/Dig/actions/runs/50204482308) |

Non vérifié : un compte réellement en panne longue sous l'ancien seuil n'a pas été ouvert dans le navigateur. Le cas est couvert par un test du moteur (sauvegarde rechargée avec la nouvelle configuration).

### Déploiement

- Sauvegarde vérifiée : `~/backups/dig/dig-20261218-025026-pre-deploy-b3e1852.sqlite`. `main` avancé en avance rapide 71d40ac → b3e1852.
- `scripts/deploy.sh` (script de la release) : santé et version OK. Les deux domaines répondent 200 avec `/api/version` = `1.0.0+b3e1852`.
- Production : le journal montre `Décision issue145-resume-threshold-0-2026-12-17 : {"resumeThreshold":0.1} → {"resumeThreshold":0}`. `quick_check` = ok. Empreintes joueurs identiques avant et après le déploiement. Aucune erreur dans `journalctl`.
- **Impact sur les données** : un seul réglage modifié (journalisé). Aucune sauvegarde, réserve, monnaie ni classement touché.
- **Retour arrière** : sans redéploiement, panel 🔋 Pioche à charges → Seuil de reprise **10**, enregistrer. Code : retour à 71d40ac possible ; la décision étant journalisée, elle ne sera pas rejouée.

### Test fonctionnel à faire par le propriétaire (ordinateur et téléphone)

1. Recharge la page (F5). Si ta pioche était émoussée, elle doit retrouver sa pleine puissance tout de suite, sans charge ajoutée.
2. Vide la réserve (ou attends d'être à 0). Sous le bloc, tu dois voir « réserve 0 / 1 · +1 coup dans 8 s · puissance normale dans 8 s » (8 s avec tes niveaux 2/2).
3. Continue de cliquer : 1 dégât par coup, puis un coup à pleine puissance toutes les 8 s. Une seule annonce « Réserve de coups vide », sans annonce « Pioche affûtée » toutes les 8 s.
4. Boutique → « 🪙 Recharger maintenant » puis +10 % : les prix sont inchangés et la pleine puissance revient aussitôt.
5. Panel 🔋 Pioche à charges : le seuil vaut 0 et le résumé indique « puissance normale dès 1 charge ».
6. Cloche 📰 → Nouveautés : « Pioche émoussée : la puissance revient dès 1 charge » (publiée 10 min après la mise en service).

Classement : **Après lancement** (amélioration de règle ; non bloquant pour le MVP).

### Choix techniques faits seul

- Changement par décision journalisée au démarrage plutôt qu'en écrivant directement dans la base de production : c'est le seul moyen autorisé hors `deploy.sh`. Le mécanisme est déjà éprouvé (#71), il est réversible depuis le panel et n'est jamais rejoué.
- `DEFAULTS.resumeThreshold` reste à 0,1 dans le code. Une base neuve reçoit la même décision au démarrage, ce qui évite de réécrire les tests historiques des décisions #71.
- Limitation des annonces : 10 min entre deux annonces de panne, 1 min minimum de panne pour annoncer le retour. Sinon, au rythme d'une charge toutes les 8 à 10 s, deux annonces par charge auraient rempli l'historique des messages (#106).

### Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### Reste à faire

- Recette du propriétaire : affichage (93a87e5) et seuil 0 (b3e1852).
- #129 (rééquilibrage) : les simulations utilisent désormais le seuil réel, qui vaut 0. Avec un bot à 8 clics/s pendant 10 h, la part de coups pleins passe de 2,84 % à 2,99 % (frein anti-bot quasi identique).

---

## Session du 19/12/2026 — recette du propriétaire et retour d'affichage

**État réel** : seuil 0 déployé (b3e1852) et **recharge validée par le propriétaire** (réserve 11 243 / 11 250, +1/8 s). Le compactage de l'affichage demandé n'est **pas encore réalisé** : il est reporté, comme le propriétaire l'a demandé, après les urgences (#152 ligue unique S52, #153 œufs fondateurs avant S52).

### Commentaire du propriétaire (19/12, 13:04 UTC)

> Recharge validée. Retour UX : le texte de la réserve tient sur deux lignes en portrait. Le compacter sur une seule ligne, par exemple « ⛏ 11 243 / 11 250 · +1/8 s », en gardant l'accessibilité et une explication détaillée si nécessaire. Tester en 320 et 390 px de large, dans 4 langues, sans changement de mécanique. GO correction après les urgences, déployer après tests.

### Ce qui a été fait dans cette session

Aucun code, réglage ni donnée modifiés. Le travail est replanifié derrière #152 et #153 (`deps`).

### Plan prévu pour la correction (affichage seul)

1. La ligne sous le bloc utilise `pickaxe.gauge` (`public/js/i18n.js`, « ⛏ Réserve : {n} / {cap} coups · +1 toutes les {sec} s »), ainsi que ses variantes `gauge_full`, `gauge_over` et `blunt_reserve`. Il faut créer une forme courte sans mots : « ⛏ 11 243 / 11 250 · +1/8 s », avec des nombres formatés selon la langue.
2. Garder la phrase complète dans `aria-label` et dans `title`. L'explication détaillée reste dans la fiche HUD et la boutique.
3. Empêcher le retour à la ligne (`white-space: nowrap`, troncature de sécurité). Vérifier dans Chromium en 320×640, 390×844 et 1280×900, en FR, EN, NL et ES (et en IT, si possible). Lancer un test automatique des clés.
4. Changelog joueur : une petite entrée « fix » ou « feature » de rang `minor` (changement visible), sans `replacesSoon`.

Classement : **Après lancement** (cosmétique).

### Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.


## Livraison du 19/12/2026 (soir) — réserve de la pioche sur une seule ligne

**État réel : déployé en production (SHA de19ae2) — en attente de recette du propriétaire.** Les dépendances #152 et #153 étaient livrées (64316eb en production), donc le GO du 19/12 13:04 s'appliquait.

### Changements (affichage seul, aucune mécanique modifiée)

| État | Avant | Maintenant (FR, 11 250 coups, niveaux 2/2) |
|---|---|---|
| En recharge | ⛏ Réserve : 11 243 / 11 250 coups · +1 toutes les 8 s (2 lignes en portrait) | **⛏ 11 243 / 11 250 · +1/8 s** |
| Pleine | ⛏ Réserve pleine : 11 250 coups | **⛏ 11 250 / 11 250 · pleine** |
| Au-dessus du max | ⛏ Réserve : 11 290 coups (max 11 250, recharge en pause) | **⛏ 11 290 / 11 250 · ⏸** |
| Émoussée | 🪫 Pioche émoussée (1 dégât par coup) · réserve 0 / 1 | **🪫 0 / 1 · 1 dégât/coup** (la ligne de détail « +1 coup dans … · puissance normale dans … » reste dessous) |

- Fichiers : `public/js/i18n.js` (clés `pickaxe.gauge_short`, `gauge_full_short`, `gauge_over_short`, `blunt_short` en FR/EN/NL/ES), `i18n/it.json` + `public/js/locales/it.js` (IT), `public/js/main.js` (`_pickGaugeKeys`, `renderCharges`), `public/index.html`, `public/css/style.css`.
- **Accessibilité** : le texte court est `aria-hidden`. La phrase complète est lue par les lecteurs d'écran (`#pick-charges-sr`, classe `sr-only`) et s'affiche au survol (`title`). L'explication détaillée reste dans la fiche HUD de la pioche et la boutique.
- `white-space: nowrap` + troncature de sécurité sur la ligne ; jauge de 240 px (au lieu de 220 px) pour que la réserve et le bouton « Recharger » tiennent sur la même ligne.
- Nombres au format de la langue (11 243 / 11,243 / 11.243).

### Vérifications

- **Chromium** (serveur de test, port 3145, base de test) : 320×640, 390×844 et 1280×900 × FR/EN/NL/ES/IT × 4 états = **60 cas**. La ligne de réserve fait **une seule ligne** dans tous les cas, sans débordement ni défilement horizontal. En recharge, la réserve et « Recharger » partagent une ligne, même en 320 px.
- Test automatique `test/pickaxe-gauge-line-145.test.js` : formes courtes présentes dans les 5 langues, ≤ 30 caractères avec 11 243 / 11 250, choix de la forme selon l'état, accessibilité (aria-hidden, sr-only, title, nowrap).
- `npm test` : **1 713 / 1 713** sur la branche ; **1 713 / 1 713** sur la release de19ae2 **sans fichier de clé IA** (`HOME` temporaire). `check-player-changelog` : 66 entrées valides. Contrôle `i18n check it` : 0 erreur, couverture 100 %.
- GitHub Actions : develop de19ae2 **success** (https://github.com/ReC82/Dig/actions/runs/50512116149) ; main de19ae2 en cours au moment du rapport (https://github.com/ReC82/Dig/actions/runs/50514763452).

### Déploiement

- Copie de la base de production démarrée avec de19ae2 (port 3122) : `/health` ok, version `1.0.0+de19ae2`, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` **identiques** avant et après. Copie supprimée.
- `main` avancé 64316eb → de19ae2 (avance rapide). `scripts/deploy.sh` : sauvegarde vérifiée `~/backups/dig/dig-20261219-180326-pre-deploy-de19ae2.sqlite`, santé + version OK.
- Après le déploiement : dig.lodygames.com et dig.lodylands.com → 200, `1.0.0+de19ae2` ; journal sans erreur ; `quick_check` ok ; empreintes joueurs identiques à la sauvegarde pré-déploiement ; `index.html` et `i18n.js` servis contiennent les nouvelles clés.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep 64316eb` + redémarrage (aucune migration, aucune donnée touchée).
- Données des joueurs : aucune modification (affichage seul).

### Test à faire en jeu (propriétaire)

1. Sur ton téléphone en portrait, ouvre Dig et rafraîchis la page (F5 ou glisser vers le bas) pour charger la nouvelle version.
2. Sous le bloc, la réserve doit tenir sur **une ligne** : « ⛏ 11 2xx / 11 250 · +1/8 s », avec le bouton « Recharger » à côté.
3. Sur ordinateur, survole la ligne : la phrase complète « Réserve : … coups · +1 toutes les 8 s » apparaît.
4. Change de langue (EN/NL/ES) : toujours une seule ligne.

Classement : **Après lancement** (cosmétique).

### Changelog joueur et Bientôt

- Entrée `server/content/changelog/2026-12-19-reserve-pioche-une-ligne.json` (`fix`, `minor`, public `all`, écran `dig`).
- Bientôt : aucune annonce. Il s'agit d'une correction d'une fonctionnalité déjà active, pas d'un chantier annoncé.

### Choix techniques faits seul

- Forme courte sans mots pour la recharge, comme l'exemple du propriétaire. Un mot court (« pleine », « full », « vol », « llena ») sert pour l'état plein, et ⏸ pour l'état au-dessus du max.
- Phrase complète gardée dans un élément `sr-only` plutôt que dans un `aria-label` sur un `span` (mal pris en charge sans rôle), et sans `aria-live` (pas d'annonce toutes les 8 s).
- Jauge élargie à 240 px, au lieu d'une largeur automatique qui étalait l'état émoussé jusqu'à 406 px sur ordinateur.

### Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### Reste à faire

Recette du propriétaire, puis clôture du ticket.
