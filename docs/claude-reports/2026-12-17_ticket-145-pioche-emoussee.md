# Ticket #145 — [P0][BUG] Pioche émoussée : recharge à zéro et compte à rebours figé

Lien : https://github.com/ReC82/Dig/issues/145 · Branche : `fix/145-pioche-emoussee-regen`

## 1. État réel

**Statut : Déployé en production (SHA 93a87e5) — en attente de recette du propriétaire.**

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
