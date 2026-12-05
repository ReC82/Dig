# Ticket #81 — Dégâts décimaux et PV précis : affichage arrondi par défaut, détails optionnels, futurs micro-bonus d'événements

Lien : https://github.com/ReC82/Dig/issues/81 — branche `feature/81-degats-decimaux`.

## 00000. Session du 06/12/2026 (~00 h 50, Bruxelles) — AUCUN plafond de cumul des bonus de souvenirs distincts

Traite la [décision prioritaire du propriétaire du 05/12 à 21 h 45](https://github.com/ReC82/Dig/issues/81#issuecomment-7445082106). Elle remplace les plafonds +0,02 dégât, +2 % de pièces et 3 % de charges économisées.

### État réel

**Déployé en production (SHA `4cd0243`) — en attente de recette.** Classement : **Après lancement**. C'est une règle de jeu voulue par le propriétaire, rien de bloquant pour le MVP.

### Audit des plafonds (avant changement)

| Endroit | Plafond trouvé | Après |
|---|---|---|
| `public/js/microBonus.js` `SOUVENIR_CAPS` | 0,02 / 2 / 3 | `null` (aucun plafond de collection) + `SAFETY_BOUNDS` techniques 10 000 / 1 000 000 / 100 |
| `MicroBonus.total()` | cumul toujours ≤ plafond « brouillons » (1 / 5 / 5) | ce plafond ne vaut plus que pour les **brouillons admin** ; les souvenirs passent la borne technique |
| `MicroBonus.chargeSaveStep()` | % limité à 5 | limité à **100 %** (borne mathématique) |
| `public/js/gameState.js` `setEventBonuses` | borne ≤ SOUVENIR_CAPS | borne ≤ SAFETY_BOUNDS |
| `server/antibot.js` `MAX_CLICK_DAMAGE` | 25 + 0,02 pour tous | 25 + **somme réelle des effets de dégâts du joueur** (`maxClickDamageFor`), dans le budget simple ET le calcul PV réels #77 |
| `server/pickaxeCharges.js` contrôle `charge_save` | 3 % pour tous | **somme réelle** de la pioche économe du joueur (≤ 100 %) |
| Résumé joueur, aide, admin | textes « plafonné à… » | supprimés ; la ligne de l'aide #56-Q disparaît d'elle-même (`null`) |

Conservé, comme demandé : la borne d'**un** effet (validation du barème), les seuils de vitesse anti-bot, la règle « un bonus par TYPE » (doubles #93), le contrôle des blocs classés #73, le plafond des brouillons admin.

### Changements visibles

- **Jeu** : chaque type distinct possédé donne tout son effet, et les effets s'additionnent d'un mois à l'autre. Exemple réel sur une copie de prod, compte possédant les 61 souvenirs (dimanche) : en-tête **1,16✨** sur la pierre, au lieu de 1,02. Totaux possédés : +0,42 dégât (jours et cibles confondus), +22,7 % de pièces, pioche économe 28,5 %.
- **Collection → ✨ Bonus de tes souvenirs** : la ligne « maintenant » est gardée. Nouveau bloc « Total de tes souvenirs, par effet » : une ligne par effet et par cible, avec la part « seulement certains jours ». La liste repliée est groupée **par événement / mois** et montre chaque souvenir et son état. La règle s'affiche sans plafond. Aucun « plafonné » ni « cap atteint ». Pas de gains flottants supplémentaires.
- **Pioche économe au-delà de 100 %** (pas atteint aujourd'hui) : à 100 %, chaque coup à pleine puissance est gratuit et la pioche ne s'use plus. Au-delà, il n'y a plus de charge à économiser. L'excédent reste affiché dans les diagnostics. Rien n'est retiré du total possédé.
- **Admin → ✨ Micro-bonus** :
  - le statut annonce « sans plafond » ;
  - simulation 1 / 10 / 30 / 61 / 100 souvenirs (100 = projection avec le même barème pour les mois futurs) ;
  - nouveau volet **🔎 Diagnostics (lecture seule)** : min / médiane / max par famille, top 10 par identifiant de compte, cumuls par famille, évolution sur 8 semaines ;
  - nouveau volet **📅 Effets à condition de jour**.

### Effets à condition de jour (point 4 de la décision) — rien modifié

25 effets publiés ont une condition de jour inscrite dans leur fiche depuis leur publication :
- 8 : le week-end ;
- 4 : le lundi ; 4 : le vendredi ;
- 2 chacun : le mardi, le mercredi, le jeudi, le dimanche ;
- 1 : le samedi.

Le souvenir et son effet sont **acquis à vie**. Rien n'expire avec l'événement, mais l'effet ne joue que ces jours-là. Aucun texte ni effet n'a été changé. Proposition : voir Décisions, question 1.

### Gains réels en production (lecture seule, 06/12 00 h 50)

4 joueurs possèdent des souvenirs dotés d'un effet (1 à 19 types, médiane 6). Avec la suppression des plafonds, le plus gros collectionneur passe :
- pièces : 2 % → **6,5 %** ;
- dégâts possédés : +0,08 au total, jours et cibles confondus (dont +0,01 permanent sur tous les blocs) ;
- pioche économe : 3 %, déjà au niveau de l'ancien plafond.

### Tests

- `npm test` : **1208/1208** sur la branche et sur le SHA exact de la release `4cd0243`.
- Nouveau `test/souvenir-uncapped-81.test.js` (6 tests) :
  - +0,5 + 0,2 = **+0,7 pierre**, rien sur la terre ;
  - borne anti-bot 25,7 pour ce joueur, 25 sans souvenir ;
  - ×3 = ×1 ; F5 / deux sessions identiques ;
  - pièces 2 → **5 %** ; pioche économe 3 → **4 %** ;
  - mois terminé puis archivé toujours acquis ;
  - 2 / 6 / 40 / 61 / 100 effets additionnés exactement ;
  - budget de dégâts crédité à la somme réelle ;
  - diagnostics sans écriture ; condition de jour listée.
- Suites adaptées : `souvenir-effects-81` et `souvenir-effects-v2-81` (contrôle serveur sur la somme réelle > 3 %, excès toujours signalé, 100 % / 250 % = pioche jamais usée), `antibot` et `monthly-events`.
- Italien : mémoire de traduction mise à jour, 100 %.
- e2e Chromium `test/e2e/souvenir-uncapped-81.e2e.js` sur une copie de prod (compte de test avec les 61 souvenirs), à 1280 / 390 / 320 :
  - bornes techniques reçues, en-tête 1,16✨ ;
  - 11 familles et 2 événements, 61 souvenirs listés ;
  - aucun plafond affiché, pas de défilement horizontal, 0 erreur JS.
- Volet admin : non testé dans le navigateur. `adminView()` / `diagnostics()` / `calendarEffects()` ont tourné sur la copie de prod ; `node --check` passe sur admin.js.
- **Trophées hebdomadaires #100** : ils n'existent pas encore (ticket ouvert). Le test « bonus mensuel + trophée hebdo » n'est donc pas possible. Quand #100 sera livré, ses bonus devront passer par ce même moteur, sans plafond.

### Déploiement

- SHA déployé `4cd0243` (develop = main). Sauvegarde : `dig-20261206-004546-pre-deploy-4cd0243.sqlite`.
- Copie de prod en `NODE_ENV=production` : empreintes identiques (aucun changement de schéma).
- Après déploiement :
  - les 2 domaines répondent 200 avec la version `1.0.0+4cd0243` ;
  - journal propre, `quick_check` ok, mode on ;
  - empreintes joueurs identiques à la sauvegarde ;
  - Chromium invité 1280 / 390 : 0 erreur JS.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep b0f6b10` + redémarrage. Aucune migration.
- Arrêt d'urgence inchangé : Admin → ✨ Micro-bonus → OFF.

### Changelog joueur

`server/content/changelog/2026-12-06-bonus-souvenirs-sans-plafond.json` (feature, major, inscrits, lien Collection, FR/EN/NL/ES). Publié automatiquement après 10 min de service.

### Test fonctionnel à faire par le propriétaire

1. Avec un compte qui possède plusieurs souvenirs, ouvre **Collection → ✨ Bonus de tes souvenirs**.
   - Attendu : « Total de tes souvenirs, par effet » avec les sommes (par exemple +x % de pièces sur tous les blocs au-delà de 2 %), aucun « plafonné ».
   - La liste « Voir le bonus de chaque souvenir » est groupée par mois (Novembre, Noël) et montre chaque souvenir.
2. Sur l'écran Dig, l'en-tête Dégâts montre base + bonus réel avec ✨ (peut dépasser +0,02 selon le jour et le bloc).
3. Mine 5–10 minutes normalement. Attendu : aucune suspension ni signalement anti-bot. Les pièces ✨ s'accumulent plus vite si le total dépasse 2 %.
4. Admin → ✨ Micro-bonus : statut « sans plafond ». Ouvre « 🔎 Diagnostics » et « 📅 Effets à condition de jour » (25 lignes).

### Choix techniques faits seul

- Bornes techniques **finies** plutôt que l'infini. JSON ne transporte pas l'infini, et un onglet resté ouvert avec l'ancien code garde ainsi son ancien plafond au lieu de perdre tout bonus. Au F5, il passe au nouveau code.
- Contrôles serveur sur la somme possédée **sans tenir compte du jour ni du mode** (borne haute). Un joueur honnête n'est jamais signalé, même juste après un arrêt d'urgence.
- Un joueur sans pioche économe n'a plus droit aux 3 % gratuits accordés à tous : seul l'arrondi (1 coup) est admis. C'est un signalement seulement, sans sanction.

### Décisions demandées au propriétaire

1. **(Non bloquant) Effets à condition de jour (25)**. Options :
   - A — les garder tels quels (recommandé pour l'instant : textes déjà publiés, aucun changement silencieux) ;
   - B — les rendre permanents à valeur réduite (valeur × jours actifs ÷ 7) ;
   - C — les rendre permanents à pleine valeur (renforcement). B ou C demandent une annonce aux joueurs.
2. (Toujours ouverte) Compensation en cas de nerf futur. Recommandé : badge cosmétique « Découverte originelle », sans monnaie.

La question sur les plafonds pendant la compétition est **close** : la décision du 05/12 les supprime.

### Reste à faire

- Fiches HUD cliquables des bonus : relève de #108 (ticket ouvert), qui doit lire `MicroBonus` / `playerTotals` sans plafond.
- Trophées hebdomadaires #100 : même moteur, sans plafond.
- Recharge accélérée par souvenirs : toujours différée.

## 0000. Session du 05/12/2026 (~17 h, Bruxelles) — audit d'état, V2 « pioche économe », décimales et ✨ unique

Cette session traite les trois commentaires du propriétaire du 05/12 :
- [12:06 — audit de statut + V2 de familles variées, à activer sans nouvelle validation](https://github.com/ReC82/Dig/issues/81#issuecomment-7437680359) ;
- [12:08 — bêta : effets ressentis, rééquilibrage assumé, compensation des nerfs importants](https://github.com/ReC82/Dig/issues/81#issuecomment-7437708323) ;
- [14:32 — UX : bonus dans la fenêtre de découverte, vraies décimales, une seule icône ✨](https://github.com/ReC82/Dig/issues/81#issuecomment-7439652608).

### État réel

**Déployé en production (SHA `0acfbdd`), en attente de recette.** Classement : **Après lancement** (amélioration de jeu, rien de bloquant pour le MVP), sauf le report des pièces au F5 (petite perte corrigée).

### 1. Audit d'état (lecture seule de la production, avant tout changement)

- `souvenir_bonus_mode` = **on** (admin_config). Aucun arrêt manuel depuis le 04/12.
- `souvenir_effects` : **61 effets**, tous en version `v1-2026-12-04` (Novembre 30, Noël 31) ; 36 « % de pièces », 25 « dégâts ».
- 4 joueurs possèdent au moins un souvenir public (types possédés : 17, 9, 3 et 1).
- Pioche à charges #71 : mode **on**, réserve 10 000, 1 charge toutes les 2 s.
- La fenêtre de découverte affiche déjà le bonus (« ✨ Bonus débloqué », double « ne multiplie pas l'effet ») : livré par #56-P (`a9e7b5e`) avec le même moteur. Cette session y ajoute seulement la ligne du second effet.

Conclusion : les 61 bonus étaient bien actifs ; rien n'a été réactivé ni dupliqué.

### 2. Comparatif des familles d'effets

| Famille | Statut | Coût technique | Risque | Décision |
|---|---|---|---|---|
| Dégâts au coup manuel (v1) | En jeu | — | Classement : plafond +0,02 | Conservée telle quelle |
| % de pièces (v1) | En jeu | — | Économie : plafond +2 % | Conservée ; fraction désormais sauvegardée |
| **Pioche économe** (nouveau) | **En jeu (v2)** | Moyen : moteur #71 + contrôle serveur | Classement indirect, borné (voir § 4) | **Activée** sur les rares, épiques, légendaires |
| Recharge accélérée | Différée | Élevé : recharge hors ligne calculée sur l'horodatage, contrôle serveur `fast_regen` à adapter, calendrier qui change pendant l'absence | Faux signalements anti-fraude si mal synchronisé | Après la pioche économe, comme le proposait le propriétaire |
| Dégâts conditionnels (jour, famille de blocs) | Déjà en jeu en v1 (ex. « +0,02 le lundi », « +0,01 sur Pierre ») | — | — | Rien de plus pendant la compétition |
| « +0,1 en clic manuel » | Refusé tel quel | — | +0,1 dégât dépasse le plafond d'équité (+4 % de blocs ou plus en début de saison) | Jamais de 0,1 ajouté au compteur de blocs classés (#73) |
| Confort (indices, sons…) | Non fait | Variable | — | À étudier plus tard |

### 3. Ce qui a changé

**A. Pioche économe (V2, active).**
- Nouvel effet `charge_save_pct` : une part des coups MANUELS à pleine puissance ne consomme pas de charge.
- Déterministe, sans hasard : 2 % = exactement 1 coup gratuit sur 50. Le report est sauvegardé (`pickaxe.saveCarry`), donc identique après F5 ou sur un autre appareil.
- Sans effet si la pioche à charges est inactive ou émoussée. Jamais de charge ajoutée, jamais de recharge accélérée, rien sur l'Auto-Dig.
- Barème v2 (`v2-2026-12-05`), **ajouté** en second effet : rare 0,5 %, épique 1 %, légendaire 2 %. Communs et peu communs gardent leur effet v1 de pièces ou de dégâts ciblés.
- Cumul plafonné à **3 %** (`SOUVENIR_CAPS.chargeSavePct`).
- 32 souvenirs reçoivent ce second effet (17 rares, 10 épiques, 5 légendaires). Les 61 effets v1 ne changent pas : personne ne perd rien.
- Mêmes règles : un effet par TYPE possédé (les doubles n'ajoutent rien), rien pour un objet non découvert, un événement test ou un invité ; arrêt d'urgence commun (Admin → ✨ Micro-bonus → OFF). Les futurs mois reçoivent v1 + v2 automatiquement.
- Contrôle serveur #71 : les coups gratuits déclarés (`pickaxe.saved`) sont retranchés des coups consommés, **dans la limite du plafond**. Un excès est signalé (`charge_save`) ; la sauvegarde n'est jamais modifiée (observation, comme avant). Colonne `saved` **ajoutée** à `pickaxe_charge_state`.
- Traçabilité : table `souvenir_effect_extras` (ajout seul), journal `sync_v2` dans `souvenir_effect_log`.

**B. Pièces des souvenirs : calcul vérifié, report sauvegardé.**
- Audit : le calcul était juste (base × Sac × boost × % ÷ 100, fraction reportée, jamais arrondie vers le haut). Mais le report restait en mémoire : **il était perdu au F5** (moins d'une pièce à chaque fois).
- Correction : le report est sauvegardé (`microCarry.coins`, toujours < 1) et relu au chargement. Ni le portefeuille ni l'économie ne changent : le solde reste entier.
- Exemple : base 10 pièces, +0,5 % → +0,05. Le joueur reçoit 10 pièces, 0,05 va en réserve ; la pièce est créditée quand la réserve atteint 1.

**C. Affichage pendant le minage.**
- **Une seule étiquette ✨** par bloc pour la somme des bonus de pièces des souvenirs, à côté du « +N 💰 » habituel (Sac et boosts restent dans ce dernier) : « ✨ +0,05 (réserve 0,95) », puis « ✨ +0,05 → +1 💰 » quand une pièce est créditée. Jamais « +0,00 » : « < 0,01 » sous le centième. Pas d'empilement sous une rafale de clics (une étiquette au plus toutes les 400 ms, sauf crédit d'une pièce).
- Coup gratuit : « ✨ charge économisée », au plus une fois par seconde.
- Dégâts et PV : **valeurs exactes par défaut**, au plus 2 décimales, sans zéros inutiles (« 10 », « 10,5 », « 10,05 »). L'option « Afficher les valeurs précises » reste dans Paramètres pour revenir à l'arrondi. Les compteurs entiers (blocs, coffres, quantités) ne changent pas.
- En-tête « Dégâts » : dégâts réels du prochain coup sur le bloc visé, bonus des souvenirs compris, avec ✨ quand un souvenir y contribue (ex. « 1,02✨ »). Il est rafraîchi dès le chargement des bonus.

**D. Fiches et récapitulatif.**
- Fiche d'un souvenir, fenêtre de découverte, liste « Voir le bonus de chaque souvenir » : chaque effet a **son propre état**. Exemple : « +0,02 dégât … — les lundis (Inactif — actif les lundis) + Pioche économe : 0,5 % … (Actif actuellement) ».
- « ✨ Bonus de tes souvenirs » : ligne pioche économe ; ligne « brut / plafonné » quand le plafond retient quelque chose (ex. « Dégâts : +0,12 au total, plafonnés à +0,02 ») ; charges déjà économisées et pièce en réserve.
- Admin → ✨ Micro-bonus : statut v1 + v2, plafond 3 %, règles et tableau des séances de la pioche économe.
- Textes FR/EN/NL/ES et IT (aperçu).

Fichiers : `public/js/microBonus.js`, `server/souvenirEffects.js`, `server/pickaxeCharges.js`, `server/index.js`, `server/monthlyEvents.js`, `public/js/pickaxeCharges.js`, `public/js/gameState.js`, `public/js/save.js`, `public/js/numFmt.js`, `public/js/main.js`, `public/js/i18n.js`, `i18n/it.json`, `public/js/locales/it.js`, `public/css/style.css`, `public/admin/admin.js`. Tests : `test/souvenir-effects-v2-81.test.js` (nouveau, 6), `test/e2e/souvenir-v2-81.e2e.js` (nouveau) ; six tests existants adaptés aux nouveaux plafonds, au retour de `hit` et au nouvel affichage par défaut.

### 4. Simulations (copie de la base de production, moteur réel)

**Dégâts et pièces (v1, inchangé)**, % de blocs détruits à la main en plus à nombre de coups égal (moyenne / jour le plus favorable) et % de pièces :

| Souvenirs possédés | Ordre | Débutant (15 m, pioche 1) | Moyen (60 m, pioche 3) | Haut niveau (150 m, pioche 10) | Pire cas (100 m, pioche 1) | Pièces |
|---|---|---|---|---|---|---|
| 1 | typique / le plus fort | 0 / +0,89 % | +0,18 / +0,40 % | 0 / +0,02 % | +0,87 / +1,93 % | 0 |
| 5 | typique / le plus fort | 0 / +0,89 % | +0,18 / +0,40 % | 0 / +0,02 % | +0,87 / +1,93 % | +0,7 / +2 % |
| 10 | typique / le plus fort | 0 / +0,89 % | +0,18 / +0,40 % | 0 / +0,02 % | +0,87 / +1,93 % | +0,9 / +2 % |
| 30 | typique / le plus fort | +0,85 / +0,89 % | +0,38 / +0,40 % | +0,02 % | +1,83 / +1,93 % | +1,9 / +2 % |
| 61 | tous | +0,89 % | +0,40 % | +0,02 % | +1,93 % | +2 % |

Pire écart : **+1,93 %** de blocs manuels (inchangé depuis le 04/12).

**Pioche économe (v2)**, réglages réels #71 (10 000 charges, 1 toutes les 2 s, reprise à 10 %), pioche de 3 dégâts contre 1 émoussée :

| Séance | 0,5 % | 1 % | 2 % | 3 % (plafond) |
|---|---|---|---|---|
| Joueur calme (2 coups/s, 30 min) : réserve jamais vide | 0 % | 0 % | 0 % | 0 % |
| Joueur actif (5 coups/s, 1 h) | +0,31 % | +0,62 % | +1,26 % | **+1,90 %** |
| Séance intensive (8 coups/s, 2 h) | +0,16 % | +0,33 % | +0,67 % | +1,01 % |

Lecture : ce sont des dégâts manuels en plus sur la séance (donc au plus autant de blocs). La pioche économe ne sert qu'aux joueurs qui vident leur réserve ; elle prolonge le temps à pleine puissance d'environ 2 points au plafond. Elle ne se cumule presque pas avec le pire cas des dégâts : ce pire cas concerne la pioche 1, et une pioche 1 émoussée fait déjà 1 dégât (rien à économiser). Écart combiné estimé ≤ 2,3 % : dans l'objectif de 2 à 3 % du propriétaire.

**Détenteurs actuels**, sommes brutes avant plafond : 17 types → dégâts +0,08, pièces +5,9 %, pioche économe 3 % (plafonds atteints : +0,02 / +2 % / 3 %) ; 9 types → +0,04 / +2,4 % / 1,5 % ; 3 types → +0,03 / +1 % / 2,5 % ; 1 type → +0,02 / 0 / 0,5 %.

**Compétition du 07 au 13/12** : plafonds de dégâts et de pièces inchangés ; seule la pioche économe s'ajoute, au plus +1,9 % sur une heure de minage intensif. Le compteur de blocs classés (#73) reste un entier validé par le serveur ; rien n'y est ajouté.

### 5. Vérifications

- `npm test` : 1132/1132 sur la branche (`59bda54`) et sur le SHA exact de la release `0acfbdd` sur la branche ; nouveau `test/souvenir-effects-v2-81.test.js` 6/6 (modèle déterministe, coups gratuits et sauvegarde, contrôle serveur, barème v2 en ajout seul, simulation ≤ 2 %, affichage et étiquette ✨).
- Essai navigateur sur une copie de la base de production (compte de test possédant les 61 souvenirs ; serveur local hors mode `production` car le cookie de session `secure` exige HTTPS) : `PW=… CHROME=… BASE=http://127.0.0.1:3122 USER=… PASS=… OUT=/tmp/x node test/e2e/souvenir-v2-81.e2e.js` → OK :
  - en-tête « 1,02✨ », étiquette « -1,02 » ;
  - 99 coups → 2 gratuits (3 %, déterministe) ; étiquettes « ✨ +0,02 (réserve 0,02) », « ✨ charge économisée » ;
  - après F5 : réserve de pièces et compteur de coups gratuits identiques ;
  - récapitulatif (brut/plafonné, pioche économe) et fiche d'un rare corrects à 1280, 390 et 320 px, sans défilement horizontal, 0 erreur JS.
- Constaté pendant l'essai : 25 clics au même pixel déclenchent bien la vérification anti-autoclic (#91). L'essai clique donc à des positions variées.
- Non vérifié : découverte réelle provoquée en production ; PWA installée ; deux appareils en même temps (le report suit la sauvegarde cloud, comme le reste de la partie).

### 6. Déploiement

- **Déployé : `0acfbdd`** (merge de `59bda54` dans `develop`), le 05/12 à 16:52 (Bruxelles), par `scripts/deploy.sh` de la release.
- Sauvegarde vérifiée avant déploiement : `~/backups/dig/dig-20261205-165246-pre-deploy-0acfbdd.sqlite`.
- Avant : copie de la base de production démarrée en `NODE_ENV=production` sur la release ; empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant et après démarrage ; seuls ajouts : la table `souvenir_effect_extras` (32 lignes) et la colonne `pickaxe_charge_state.saved`. Copie supprimée.
- Incident évité : une première installation de la release (`npm ci`) avait laissé le module SQLite natif incomplet (820 tests au lieu de 1132, sans échec signalé). Le nombre de tests ne correspondait pas : déploiement suspendu, release réinstallée, 1132/1132, puis seulement déploiement.
- Aucune génération IA en cours au moment du redémarrage (dernières lignes de l'atelier : 04/12).
- Après : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+0acfbdd` ; journal sans erreur ; `quick_check` ok ; `souvenir_bonus_mode` toujours **on** ; 32 effets v2 attribués (journal `sync_v2`) ; empreintes joueurs = sauvegarde pré-déploiement ; Chromium invité 1280/390 : 0 erreur JS, pas de défilement horizontal, valeurs exactes par défaut.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep a9e7b5e` puis `sudo systemctl restart dig` (aucune dépendance changée). Les ajouts en base (table, colonne) sont inertes pour l'ancienne version. Arrêt d'urgence sans redéploiement : Admin → ✨ Micro-bonus → OFF.
- Données joueurs : aucune suppression ni réécriture. Rien n'a été retiré à un détenteur.

**Test à faire dans le jeu (propriétaire, ~5 min) :**
1. Ouvrir le jeu connecté. L'en-tête « Dégâts » affiche les décimales et ✨ si un souvenir ajoute des dégâts sur ce bloc (ex. « 3,02✨ »). Les dégâts flottants montrent « -3,02 ».
2. Miner quelques blocs. À côté du « +N 💰 » apparaît **une seule** étiquette « ✨ +0,0x (réserve …) », puis « ✨ +0,0x → +1 💰 » quand une pièce est créditée.
3. F5 : Collection → Événements → « ✨ Bonus de tes souvenirs » : la pièce en réserve n'a pas disparu.
4. Avec un souvenir rare, épique ou légendaire : la fiche montre « + Pioche économe : … (Actif actuellement) ». Le récapitulatif montre la ligne « Pioche économe », puis après une série de coups « N charge(s) déjà économisée(s) ». En minant, « ✨ charge économisée » apparaît de temps en temps.
5. Paramètres → « Afficher les valeurs précises » décoché : retour aux entiers.
6. Admin → ✨ Micro-bonus : statut « v1 + v2 », plafond 3 %, tableau des séances ; le bouton OFF arrête tout, second effet compris.

### 7. Choix techniques faits seul

- **Second effet ajouté plutôt que redistribuer les 61 effets v1.** Redistribuer aurait retiré à certains détenteurs un effet déjà acquis (nerf silencieux). L'ajout ne dépossède personne et reste réversible (OFF global, ou retrait de la table v2 avec historique).
- **Pioche économe plutôt que recharge accélérée.** La recharge se calcule hors ligne sur un horodatage et le serveur contrôle sa vitesse ; un bonus qui suivrait un calendrier pendant l'absence aurait fait de faux signalements. C'est l'ordre que proposait le propriétaire.
- **Déterministe (1 coup sur 100/x) plutôt qu'aléatoire** : rien à truquer, identique sur tous les appareils, contrôlable par le serveur.
- **Plafond 3 %** : au plafond, +1,9 % de dégâts manuels pour l'heure la plus intensive simulée, dans l'objectif de 2 à 3 %. Valeurs par rareté nettement « ressenties » (2 % pour un légendaire = 1 coup sur 50) sans être 10× plus fortes.
- **Décimales par défaut** : demandé explicitement par le propriétaire (les +0,01/+0,02 étaient invisibles). L'arrondi reste disponible dans Paramètres.
- **Report des pièces dans la sauvegarde** (`microCarry`), pas dans le portefeuille : le solde reste entier, aucune conversion, aucune pièce gratuite.

### 8. Décisions demandées au propriétaire

Aucune décision bloquante. Points ouverts, non bloquants :
1. **Compensation en cas de nerf futur** : le mécanisme est prêt (détenteurs connus par `monthly_event_finds` + `souvenir_copies`, effets versionnés, journal). La forme reste à choisir. Recommandé : un badge cosmétique « Découverte originelle », sans monnaie. Aucun nerf n'est prévu aujourd'hui.
2. Plafonds +0,02 dégât et +2 % de pièces : recommandé de les garder pendant la compétition du 07 au 13/12, puis de réexaminer à la lumière des données.
3. Répartition des raretés des prochains mois (10/10/5/3/2 pour 30 jours, 11/10/5/3/2 pour 31) : notée comme consigne. Elle concerne la préparation des événements (#56), pas ce moteur ; Novembre et Décembre ne sont pas touchés.

### 9. Reste à faire

- Recharge accélérée (famille 2) : à faire seulement si la pioche économe ne suffit pas, avec une adaptation du contrôle `fast_regen` (Après lancement).
- Mécanisme de compensation (badge) le jour d'un nerf réel (Après lancement).

## 0001. Session du 04/12/2026 (17:40, Bruxelles) — micro-bonus des souvenirs ACTIFS EN JEU

Cette session applique la [décision ferme du propriétaire du 04/12](https://github.com/ReC82/Dig/issues/81#issuecomment-7415481547) et sa [précision sur les doubles](https://github.com/ReC82/Dig/issues/81#issuecomment-7415764104). Ces deux commentaires remplacent la [demande du 10/11](https://github.com/ReC82/Dig/issues/81#issuecomment-6767801844), qui prévoyait un barème « en brouillon, sans rien activer ».

La décision du propriétaire :
- les micro-bonus de chaque souvenir mensuel possédé sont actifs **tout de suite**, en bêta ;
- aucune nouvelle approbation n'est demandée, et les questions A/B/C ne sont pas reposées ;
- en cas de déséquilibre, on rééquilibre.

### État réel

**Déployé en production (SHA `7fd28df`), en attente de recette.**
- Les bonus des souvenirs sont **actifs**.
- 61 souvenirs sur 61 ont chacun un effet : 30 pour Novembre, 31 pour Noël.
- Aujourd'hui, 4 joueurs possèdent au moins un souvenir d'un événement public.

### Ce qui change

**Règles, vérifiées par des tests automatiques :**
- **Un seul bonus par TYPE de souvenir possédé.** Posséder ×1, ×2 ou ×20 exemplaires donne le même bonus.
  - Un exemplaire reçu d'un autre type (échange #93) ajoute son bonus.
  - La possession vient de `souvenirInventory.quantities`, déjà utilisé par #93. Rien n'est réimplémenté.
- **Pas de bonus** pour :
  - un objet non découvert : la carte « ? » n'affiche rien ;
  - un événement « test » ;
  - les collections hebdomadaires ;
  - un invité.
- **Deux effets seulement**, tous deux déjà gérés par le moteur :
  - `damage_flat` : dégâts ajoutés à un **coup manuel**. Ils ne s'appliquent ni à l'Auto-Dig ni à la pioche émoussée (#71).
  - `coins_pct` : % de pièces gagnées sur les blocs détruits. Les fractions de pièce sont reportées d'un bloc à l'autre et jamais arrondies vers le haut : +0,2 % de 5 pièces ne donne pas +1 pièce par bloc.
- **Aucun effet** sur les gemmes, les fragments, les coffres, les chances des souvenirs, les CAPTCHA, les suspensions, le mode de classement ni les achats. Aucun bonus n'est consommable ni limité à « 15 minutes ».
- **Plafonds globaux**, pour tous les souvenirs, futurs mois compris : **+0,02 dégât par coup** et **+2 % de pièces**. La puissance ne grandit donc plus avec les mois.
- **Barème figé par souvenir** : chaque effet est attaché à l'identifiant stable du souvenir (table `souvenir_effects`, ajout seul).
  - Ajouter un objet ou un mois ne change jamais l'effet d'un souvenir déjà attribué.
  - Les futurs événements mensuels publics reçoivent leurs effets automatiquement, au démarrage puis toutes les heures.
- **Interrupteur global** `souvenir_bonus_mode` :
  - Il est réglé sur ON par la décision `issue81-souvenir-bonus-on-2026-12-04`, appliquée une seule fois et journalisée dans `admin_config_decisions`.
  - **Arrêt d'urgence** : Admin → ✨ Micro-bonus → « ⛔ Arrêter tous les bonus de souvenirs ». L'action demande une confirmation et est journalisée dans `souvenir_effect_log`.
- Les **brouillons ✨** ne sont jamais transmis au jeu. Leur fiche le dit, et le test `souvenir-bonus-81` le vérifie.

**Barème v1, par rareté.** Les effets sont distincts au sein d'une rareté et attribués dans l'ordre d'affichage. La force moyenne augmente avec la rareté (vérifié par un test).

| Rareté | Effets possibles |
|---|---|
| Commun | +0,2 à +0,5 % de pièces : tous les blocs, une famille (terre, pierre, minerai, coffre), le week-end ou le mercredi |
| Peu commun | +0,3 à +0,8 % de pièces (tous les blocs, un jour, minerai, gemme) ou +0,01 dégât sur une famille (terre, pierre, minerai) |
| Rare | +0,02 dégât sur tous les blocs **un jour par semaine**, ou +0,5 % / +1 % (week-end) / +0,8 % (minerai) de pièces |
| Épique | +0,01 dégât permanent, +0,02 le week-end ou sur les minerais, ou +0,8 % / +1,5 % (week-end) de pièces |
| Légendaire | +0,02 dégât permanent (le plafond à lui seul), ou +1 % / +1,2 % de pièces |

**Côté joueur** (FR/EN/NL/ES/IT) : Collection → 🎉 Souvenirs du mois.
- Un encadré « ✨ Bonus de tes souvenirs » indique :
  - le nombre de souvenirs avec un bonus ;
  - ce qui s'applique **maintenant** (exemple : « +0,02 dégât par coup et +2 % de pièces ») ;
  - la règle « un bonus par type » et les plafonds ;
  - une liste repliable de chaque souvenir, avec son effet et « Actif actuellement » ou « Inactif — actif les samedis et dimanches ».
- ✨ sur chaque carte possédée qui a un bonus.
- Ligne « ✨ Bonus : … » dans la fiche du souvenir.
- Les bonus sont rechargés au démarrage, après chaque découverte et toutes les 10 minutes.

**Côté admin** : ✨ Micro-bonus → nouvelle carte « 🎁 Bonus des souvenirs d'événements — EN JEU ».
- Le statut réel, et le bouton d'arrêt ou de réactivation.
- Les règles et le pire écart simulé.
- La simulation complète, repliée.
- Le catalogue de 61 lignes, replié : effet, gain réel chiffré, détenteurs.
- Dans la fiche d'un souvenir (🎉 Événements), l'effet **EN JEU** s'affiche en tête. Les anciennes variantes A/B y sont marquées « études, jamais appliquées ».

**Sécurité :**
- `MAX_CLICK_DAMAGE` (budget anti-bot #25) passe de 25 à **25,02**, plafond de dégâts compris.
- Le jeu ne reçoit les bonus que par `GameState.setEventBonuses`. Cette fonction valide chaque effet et ramène les plafonds à `SOUVENIR_CAPS` au plus. Un test vérifie que c'est la seule entrée.

### Catalogue complet en vigueur et simulation

#### 🏛️ Novembre déterre l'Histoire (30 souvenirs)

| Souvenir | Rareté | Effet en jeu (FR) | EN | Gain réel seul : débutant 15 m pioche 1 / moyen 60 m pioche 3 / pire cas 100 m pioche 1 | Détenteurs |
|---|---|---|---|---|---|
| 🪜 L'échelle de Michel-Ange | Peu commun | +0,3 % de pièces sur tous les blocs | +0.3% coins on every block | +0,3 % pièces (≈ 3 / 1 000) · +0,3 % pièces (≈ 3 / 1 000) · +0,3 % pièces (≈ 3 / 1 000) | 0 |
| 🔩 Le boulon orbital | Rare | +0,02 dégât par coup sur tous les blocs — les lundis | +0.02 damage per hit on every block — on Mondays | +0,13 % blocs (jour actif +0,89 %) · +0,06 % blocs (jour actif +0,4 %) · +0,28 % blocs (jour actif +1,93 %) | 0 |
| 🎩 Le bicorne cabossé | Commun | +0,2 % de pièces sur tous les blocs | +0.2% coins on every block | +0,2 % pièces (≈ 2 / 1 000) · +0,2 % pièces (≈ 2 / 1 000) · +0,2 % pièces (≈ 2 / 1 000) | 1 |
| 🗳️ Le bulletin du changement | Peu commun | +0,01 dégât par coup sur les blocs de la catégorie « Terre » | +0.01 damage per hit on “Dirt” blocks | 0 % blocs (jour actif 0 %) · 0 % blocs (jour actif 0 %) · +0,02 % blocs (jour actif +0,02 %) | 1 |
| 🧨 La mèche de Fawkes | Peu commun | +0,6 % de pièces sur tous les blocs — les lundis | +0.6% coins on every block — on Mondays | +0,09 % pièces (≈ 0,9 / 1 000) · +0,09 % pièces (≈ 0,9 / 1 000) · +0,09 % pièces (≈ 0,9 / 1 000) | 0 |
| 🎼 La baguette de Tchaïkovski | Rare | +0,5 % de pièces sur tous les blocs | +0.5% coins on every block | +0,5 % pièces (≈ 5 / 1 000) · +0,5 % pièces (≈ 5 / 1 000) · +0,5 % pièces (≈ 5 / 1 000) | 1 |
| 🧪 Le tube de Marie Curie | Légendaire | +0,02 dégât par coup sur tous les blocs | +0.02 damage per hit on every block | +0,89 % blocs (jour actif +0,89 %) · +0,4 % blocs (jour actif +0,4 %) · +1,93 % blocs (jour actif +1,93 %) | 0 |
| 🖼️ Le cadre du Louvre lointain | Commun | +0,3 % de pièces sur les blocs de la catégorie « Terre » | +0.3% coins on “Dirt” blocks | +0,01 % pièces (≈ 0,1 / 1 000) · 0 % pièces (≈ 0 / 1 000) · 0 % pièces (≈ 0 / 1 000) | 0 |
| 🧱 La brique de la liberté | Épique | +0,01 dégât par coup sur tous les blocs | +0.01 damage per hit on every block | 0 % blocs (jour actif 0 %) · +0,18 % blocs (jour actif +0,18 %) · +0,87 % blocs (jour actif +0,87 %) | 0 |
| 🔬 Le microscope qui louche | Peu commun | +0,01 dégât par coup sur les blocs de la catégorie « Pierre » | +0.01 damage per hit on “Stone” blocks | 0 % blocs (jour actif 0 %) · +0,12 % blocs (jour actif +0,12 %) · +0,56 % blocs (jour actif +0,56 %) | 0 |
| 🌺 Le coquelicot de mémoire | Rare | +0,02 dégât par coup sur tous les blocs — les mercredis | +0.02 damage per hit on every block — on Wednesdays | +0,13 % blocs (jour actif +0,89 %) · +0,06 % blocs (jour actif +0,4 %) · +0,28 % blocs (jour actif +1,93 %) | 0 |
| 🪐 L'anneau de Saturne | Rare | +0,02 dégât par coup sur tous les blocs — les jeudis | +0.02 damage per hit on every block — on Thursdays | +0,13 % blocs (jour actif +0,89 %) · +0,06 % blocs (jour actif +0,4 %) · +0,28 % blocs (jour actif +1,93 %) | 2 |
| 🙂 Le sourire de secours | Commun | +0,3 % de pièces sur les blocs de la catégorie « Pierre » | +0.3% coins on “Stone” blocks | +0,09 % pièces (≈ 0,9 / 1 000) · +0,03 % pièces (≈ 0,3 / 1 000) · +0,03 % pièces (≈ 0,3 / 1 000) | 0 |
| 🦷 La dent du cachalot lettré | Rare | +1 % de pièces sur tous les blocs — les samedis et dimanches | +1% coins on every block — on Saturdays and Sundays | +0,29 % pièces (≈ 2,9 / 1 000) · +0,29 % pièces (≈ 2,9 / 1 000) · +0,29 % pièces (≈ 2,9 / 1 000) | 0 |
| 🧭 Le compas de Kepler | Épique | +0,8 % de pièces sur tous les blocs | +0.8% coins on every block | +0,8 % pièces (≈ 8 / 1 000) · +0,8 % pièces (≈ 8 / 1 000) · +0,8 % pièces (≈ 8 / 1 000) | 0 |
| 🏳️ Le drapeau du compromis | Commun | +0,4 % de pièces sur tous les blocs — les samedis et dimanches | +0.4% coins on every block — on Saturdays and Sundays | +0,11 % pièces (≈ 1,1 / 1 000) · +0,11 % pièces (≈ 1,1 / 1 000) · +0,11 % pièces (≈ 1,1 / 1 000) | 1 |
| 👑 La couronne d'Élisabeth | Épique | +0,02 dégât par coup sur tous les blocs — les samedis et dimanches | +0.02 damage per hit on every block — on Saturdays and Sundays | +0,26 % blocs (jour actif +0,89 %) · +0,11 % blocs (jour actif +0,4 %) · +0,55 % blocs (jour actif +1,93 %) | 0 |
| 🧁 La madeleine de Proust | Peu commun | +0,5 % de pièces sur les blocs de la catégorie « Minerai » | +0.5% coins on “Ore” blocks | +0,11 % pièces (≈ 1,1 / 1 000) · +0,12 % pièces (≈ 1,2 / 1 000) · +0,1 % pièces (≈ 1 / 1 000) | 0 |
| ☎️ Le combiné de Genève | Rare | +0,02 dégât par coup sur tous les blocs — les vendredis | +0.02 damage per hit on every block — on Fridays | +0,13 % blocs (jour actif +0,89 %) · +0,06 % blocs (jour actif +0,4 %) · +0,28 % blocs (jour actif +1,93 %) | 1 |
| 🪀 La toupie des enfants | Commun | +0,3 % de pièces sur les blocs de la catégorie « Minerai » | +0.3% coins on “Ore” blocks | +0,07 % pièces (≈ 0,7 / 1 000) · +0,07 % pièces (≈ 0,7 / 1 000) · +0,06 % pièces (≈ 0,6 / 1 000) | 0 |
| 🪶 La plume de Voltaire | Rare | +0,8 % de pièces sur les blocs de la catégorie « Minerai » | +0.8% coins on “Ore” blocks | +0,18 % pièces (≈ 1,8 / 1 000) · +0,2 % pièces (≈ 2 / 1 000) · +0,16 % pièces (≈ 1,6 / 1 000) | 0 |
| 🪖 Le képi gigantesque | Peu commun | +0,6 % de pièces sur tous les blocs — les vendredis | +0.6% coins on every block — on Fridays | +0,09 % pièces (≈ 0,9 / 1 000) · +0,09 % pièces (≈ 0,9 / 1 000) · +0,09 % pièces (≈ 0,9 / 1 000) | 1 |
| 🌌 La galaxie de poche | Légendaire | +1 % de pièces sur tous les blocs | +1% coins on every block | +1 % pièces (≈ 10 / 1 000) · +1 % pièces (≈ 10 / 1 000) · +1 % pièces (≈ 10 / 1 000) | 0 |
| 🔍 La lentille de Spinoza | Peu commun | +0,01 dégât par coup sur les blocs de la catégorie « Minerai » | +0.01 damage per hit on “Ore” blocks | 0 % blocs (jour actif 0 %) · +0,04 % blocs (jour actif +0,04 %) · +0,2 % blocs (jour actif +0,2 %) | 0 |
| 🖍️ La craie de la relativité | Épique | +1,5 % de pièces sur tous les blocs — les samedis et dimanches | +1.5% coins on every block — on Saturdays and Sundays | +0,43 % pièces (≈ 4,3 / 1 000) · +0,43 % pièces (≈ 4,3 / 1 000) · +0,43 % pièces (≈ 4,3 / 1 000) | 0 |
| 🗝️ La clé du pharaon enrhumé | Rare | +0,02 dégât par coup sur tous les blocs — les dimanches | +0.02 damage per hit on every block — on Sundays | +0,13 % blocs (jour actif +0,89 %) · +0,06 % blocs (jour actif +0,4 %) · +0,28 % blocs (jour actif +1,93 %) | 0 |
| 📜 Le testament d'Alfred | Rare | +0,02 dégât par coup sur tous les blocs — les samedis | +0.02 damage per hit on every block — on Saturdays | +0,13 % blocs (jour actif +0,89 %) · +0,06 % blocs (jour actif +0,4 %) · +0,28 % blocs (jour actif +1,93 %) | 0 |
| 🦅 L'aigle sur la roche | Peu commun | +0,8 % de pièces sur les blocs de la catégorie « Gemme » | +0.8% coins on “Gem” blocks | 0 % pièces (≈ 0 / 1 000) · +0,28 % pièces (≈ 2,8 / 1 000) · +0,4 % pièces (≈ 4 / 1 000) | 1 |
| ⚽ Le ballon de 1899 | Peu commun | +0,6 % de pièces sur tous les blocs — les mardis | +0.6% coins on every block — on Tuesdays | +0,09 % pièces (≈ 0,9 / 1 000) · +0,09 % pièces (≈ 0,9 / 1 000) · +0,09 % pièces (≈ 0,9 / 1 000) | 1 |
| 🎀 Le nœud papillon de Churchill | Épique | +0,02 dégât par coup sur les blocs de la catégorie « Minerai » | +0.02 damage per hit on “Ore” blocks | +0,11 % blocs (jour actif +0,11 %) · +0,09 % blocs (jour actif +0,09 %) · +0,43 % blocs (jour actif +0,43 %) | 0 |

#### 🎄 Noël sous la mine (31 souvenirs)

| Souvenir | Rareté | Effet en jeu (FR) | EN | Gain réel seul : débutant 15 m pioche 1 / moyen 60 m pioche 3 / pire cas 100 m pioche 1 | Détenteurs |
|---|---|---|---|---|---|
| 🪨 Charbon du Père Noël | Commun | +0,2 % de pièces sur tous les blocs | +0.2% coins on every block | +0,2 % pièces (≈ 2 / 1 000) · +0,2 % pièces (≈ 2 / 1 000) · +0,2 % pièces (≈ 2 / 1 000) | 0 |
| 🎀 Bout de guirlande souterraine | Peu commun | +0,3 % de pièces sur tous les blocs | +0.3% coins on every block | +0,3 % pièces (≈ 3 / 1 000) · +0,3 % pièces (≈ 3 / 1 000) · +0,3 % pièces (≈ 3 / 1 000) | 0 |
| 🔔 Clochette fêlée de renne | Rare | +0,02 dégât par coup sur tous les blocs — les lundis | +0.02 damage per hit on every block — on Mondays | +0,13 % blocs (jour actif +0,89 %) · +0,06 % blocs (jour actif +0,4 %) · +0,28 % blocs (jour actif +1,93 %) | 0 |
| 🔮 Boule à neige fossilisée | Épique | +0,01 dégât par coup sur tous les blocs | +0.01 damage per hit on every block | 0 % blocs (jour actif 0 %) · +0,18 % blocs (jour actif +0,18 %) · +0,87 % blocs (jour actif +0,87 %) | 0 |
| 🗺️ Itinéraire du traîneau (raturé) | Légendaire | +0,02 dégât par coup sur tous les blocs | +0.02 damage per hit on every block | +0,89 % blocs (jour actif +0,89 %) · +0,4 % blocs (jour actif +0,4 %) · +1,93 % blocs (jour actif +1,93 %) | 0 |
| 👑 Couronne de papier du pétard | Commun | +0,3 % de pièces sur les blocs de la catégorie « Terre » | +0.3% coins on “Dirt” blocks | +0,01 % pièces (≈ 0,1 / 1 000) · 0 % pièces (≈ 0 / 1 000) · 0 % pièces (≈ 0 / 1 000) | 0 |
| 🫀 Cœur en pain d'épice recollé | Peu commun | +0,01 dégât par coup sur les blocs de la catégorie « Terre » | +0.01 damage per hit on “Dirt” blocks | 0 % blocs (jour actif 0 %) · 0 % blocs (jour actif 0 %) · +0,02 % blocs (jour actif +0,02 %) | 1 |
| 🪔 Lampe de mineur de la Sainte-Barbe | Épique | +0,8 % de pièces sur tous les blocs | +0.8% coins on every block | +0,8 % pièces (≈ 8 / 1 000) · +0,8 % pièces (≈ 8 / 1 000) · +0,8 % pièces (≈ 8 / 1 000) | 0 |
| 🎶 Boîte à musique enrayée | Rare | +0,5 % de pièces sur tous les blocs | +0.5% coins on every block | +0,5 % pièces (≈ 5 / 1 000) · +0,5 % pièces (≈ 5 / 1 000) · +0,5 % pièces (≈ 5 / 1 000) | 0 |
| 🧦 Chaussette dépareillée de cheminée | Commun | +0,3 % de pièces sur les blocs de la catégorie « Pierre » | +0.3% coins on “Stone” blocks | +0,09 % pièces (≈ 0,9 / 1 000) · +0,03 % pièces (≈ 0,3 / 1 000) · +0,03 % pièces (≈ 0,3 / 1 000) | 1 |
| 🕯️ Lumignon tombé de la fenêtre | Peu commun | +0,6 % de pièces sur tous les blocs — les lundis | +0.6% coins on every block — on Mondays | +0,09 % pièces (≈ 0,9 / 1 000) · +0,09 % pièces (≈ 0,9 / 1 000) · +0,09 % pièces (≈ 0,9 / 1 000) | 0 |
| 🖱️ Souris du lutin informaticien | Rare | +0,02 dégât par coup sur tous les blocs — les mercredis | +0.02 damage per hit on every block — on Wednesdays | +0,13 % blocs (jour actif +0,89 %) · +0,06 % blocs (jour actif +0,4 %) · +0,28 % blocs (jour actif +1,93 %) | 0 |
| 🏅 Médaille en chocolat du meilleur lutin | Rare | +0,02 dégât par coup sur tous les blocs — les jeudis | +0.02 damage per hit on every block — on Thursdays | +0,13 % blocs (jour actif +0,89 %) · +0,06 % blocs (jour actif +0,4 %) · +0,28 % blocs (jour actif +1,93 %) | 1 |
| ✉️ Lettre au Père Noël tombée du sac | Peu commun | +0,01 dégât par coup sur les blocs de la catégorie « Pierre » | +0.01 damage per hit on “Stone” blocks | 0 % blocs (jour actif 0 %) · +0,12 % blocs (jour actif +0,12 %) · +0,56 % blocs (jour actif +0,56 %) | 1 |
| 📻 Talkie-walkie des rennes | Peu commun | +0,5 % de pièces sur les blocs de la catégorie « Minerai » | +0.5% coins on “Ore” blocks | +0,11 % pièces (≈ 1,1 / 1 000) · +0,12 % pièces (≈ 1,2 / 1 000) · +0,1 % pièces (≈ 1 / 1 000) | 0 |
| 🕯️ Couronne de bougies de sainte Lucie | Rare | +1 % de pièces sur tous les blocs — les samedis et dimanches | +1% coins on every block — on Saturdays and Sundays | +0,29 % pièces (≈ 2,9 / 1 000) · +0,29 % pièces (≈ 2,9 / 1 000) · +0,29 % pièces (≈ 2,9 / 1 000) | 0 |
| 🧭 Boussole qui cherche le pôle Nord | Épique | +0,02 dégât par coup sur tous les blocs — les samedis et dimanches | +0.02 damage per hit on every block — on Saturdays and Sundays | +0,26 % blocs (jour actif +0,89 %) · +0,11 % blocs (jour actif +0,4 %) · +0,55 % blocs (jour actif +1,93 %) | 0 |
| 📕 Dictionnaire lutin–humain | Peu commun | +0,6 % de pièces sur tous les blocs — les vendredis | +0.6% coins on every block — on Fridays | +0,09 % pièces (≈ 0,9 / 1 000) · +0,09 % pièces (≈ 0,9 / 1 000) · +0,09 % pièces (≈ 0,9 / 1 000) | 0 |
| 🎼 Partition de chant de Noël grignotée | Commun | +0,4 % de pièces sur tous les blocs — les samedis et dimanches | +0.4% coins on every block — on Saturdays and Sundays | +0,11 % pièces (≈ 1,1 / 1 000) · +0,11 % pièces (≈ 1,1 / 1 000) · +0,11 % pièces (≈ 1,1 / 1 000) | 0 |
| ✈️ Hélice de traîneau expérimental | Rare | +0,02 dégât par coup sur tous les blocs — les vendredis | +0.02 damage per hit on every block — on Fridays | +0,13 % blocs (jour actif +0,89 %) · +0,06 % blocs (jour actif +0,4 %) · +0,28 % blocs (jour actif +1,93 %) | 0 |
| 🧶 Pull de Noël qui gratte | Commun | +0,3 % de pièces sur les blocs de la catégorie « Minerai » | +0.3% coins on “Ore” blocks | +0,07 % pièces (≈ 0,7 / 1 000) · +0,07 % pièces (≈ 0,7 / 1 000) · +0,06 % pièces (≈ 0,6 / 1 000) | 1 |
| ⛓️ Chaîne du fantôme de Marley | Légendaire | +1 % de pièces sur tous les blocs | +1% coins on every block | +1 % pièces (≈ 10 / 1 000) · +1 % pièces (≈ 10 / 1 000) · +1 % pièces (≈ 10 / 1 000) | 1 |
| 🎅 Bonnet du Père Noël troué | Peu commun | +0,01 dégât par coup sur les blocs de la catégorie « Minerai » | +0.01 damage per hit on “Ore” blocks | 0 % blocs (jour actif 0 %) · +0,04 % blocs (jour actif +0,04 %) · +0,2 % blocs (jour actif +0,2 %) | 0 |
| 🪵 Bûche de Noël pétrifiée | Rare | +0,8 % de pièces sur les blocs de la catégorie « Minerai » | +0.8% coins on “Ore” blocks | +0,18 % pièces (≈ 1,8 / 1 000) · +0,2 % pièces (≈ 2 / 1 000) · +0,16 % pièces (≈ 1,6 / 1 000) | 0 |
| 🎁 Le paquet jamais livré | Légendaire | +1,2 % de pièces sur tous les blocs | +1.2% coins on every block | +1,2 % pièces (≈ 12 / 1 000) · +1,2 % pièces (≈ 12 / 1 000) · +1,2 % pièces (≈ 12 / 1 000) | 0 |
| 📦 Carton d'emballage vide | Commun | +0,5 % de pièces sur les blocs de la catégorie « Coffre » | +0.5% coins on “Chest” blocks | +0,22 % pièces (≈ 2,2 / 1 000) · +0,15 % pièces (≈ 1,5 / 1 000) · +0,1 % pièces (≈ 1 / 1 000) | 1 |
| 📓 Carnet sur l'évolution des rennes | Épique | +1,5 % de pièces sur tous les blocs — les samedis et dimanches | +1.5% coins on every block — on Saturdays and Sundays | +0,43 % pièces (≈ 4,3 / 1 000) · +0,43 % pièces (≈ 4,3 / 1 000) · +0,43 % pièces (≈ 4,3 / 1 000) | 0 |
| 🎞️ Bobine du film de la tournée | Rare | +0,02 dégât par coup sur tous les blocs — les dimanches | +0.02 damage per hit on every block — on Sundays | +0,13 % blocs (jour actif +0,89 %) · +0,06 % blocs (jour actif +0,4 %) · +0,28 % blocs (jour actif +1,93 %) | 0 |
| 🗝️ Clé universelle des cheminées | Épique | +0,02 dégât par coup sur les blocs de la catégorie « Minerai » | +0.02 damage per hit on “Ore” blocks | +0,11 % blocs (jour actif +0,11 %) · +0,09 % blocs (jour actif +0,09 %) · +0,43 % blocs (jour actif +0,43 %) | 0 |
| 🦴 Bréchet porte-bonheur du repas | Peu commun | +0,8 % de pièces sur les blocs de la catégorie « Gemme » | +0.8% coins on “Gem” blocks | 0 % pièces (≈ 0 / 1 000) · +0,28 % pièces (≈ 2,8 / 1 000) · +0,4 % pièces (≈ 4 / 1 000) | 0 |
| 🍾 Bouchon du réveillon | Peu commun | +0,6 % de pièces sur tous les blocs — les mardis | +0.6% coins on every block — on Tuesdays | +0,09 % pièces (≈ 0,9 / 1 000) · +0,09 % pièces (≈ 0,9 / 1 000) · +0,09 % pièces (≈ 0,9 / 1 000) | 0 |

#### Simulation (moteur réel, Chance incluse, PV et nature tirés séparément #32)

| Souvenirs possédés | Ordre | Somme brute | Débutant 15 m p1 | Moyen 60 m p3 | Haut niveau 150 m p10 | Pire cas 100 m p1 |
|---|---|---|---|---|---|---|
| 1 | typique | +0,01 dégât, +0 % pièces | blocs 0 % (max 0 %), pièces 0 % — sans plafond : 0 % / 0 % | blocs +0,18 % (max +0,18 %), pièces 0 % — sans plafond : +0,18 % / 0 % | blocs 0 % (max 0 %), pièces 0 % — sans plafond : 0 % / 0 % | blocs +0,87 % (max +0,87 %), pièces 0 % — sans plafond : +0,87 % / 0 % |
| 1 | le plus fort | +0,02 dégât, +0 % pièces | blocs +0,89 % (max +0,89 %), pièces 0 % — sans plafond : +0,89 % / 0 % | blocs +0,4 % (max +0,4 %), pièces 0 % — sans plafond : +0,4 % / 0 % | blocs +0,02 % (max +0,02 %), pièces 0 % — sans plafond : +0,02 % / 0 % | blocs +1,93 % (max +1,93 %), pièces 0 % — sans plafond : +1,93 % / 0 % |
| 5 | typique | +0,01 dégât, +1 % pièces | blocs 0 % (max 0 %), pièces +0,71 % — sans plafond : 0 % / +0,71 % | blocs +0,18 % (max +0,18 %), pièces +0,7 % — sans plafond : +0,18 % / +0,7 % | blocs 0 % (max 0 %), pièces +0,7 % — sans plafond : 0 % / +0,7 % | blocs +0,87 % (max +0,87 %), pièces +0,7 % — sans plafond : +0,87 % / +0,7 % |
| 5 | le plus fort | +0,04 dégât, +3,2 % pièces | blocs +0,89 % (max +0,89 %), pièces +2 % — sans plafond : +2,79 % / +3,2 % | blocs +0,4 % (max +0,4 %), pièces +2 % — sans plafond : +1,25 % / +3,2 % | blocs +0,02 % (max +0,02 %), pièces +2 % — sans plafond : +0,06 % / +3,2 % | blocs +1,93 % (max +1,93 %), pièces +2 % — sans plafond : +3,77 % / +3,2 % |
| 10 | typique | +0,01 dégât, +2,6 % pièces | blocs 0 % (max 0 %), pièces +1,09 % — sans plafond : 0 % / +1,09 % | blocs +0,18 % (max +0,18 %), pièces +0,95 % — sans plafond : +0,18 % / +0,95 % | blocs 0 % (max 0 %), pièces +0,89 % — sans plafond : 0 % / +0,89 % | blocs +0,87 % (max +0,87 %), pièces +0,93 % — sans plafond : +0,87 % / +0,93 % |
| 10 | le plus fort | +0,08 dégât, +4,8 % pièces | blocs +0,89 % (max +0,89 %), pièces +2 % — sans plafond : +4,57 % / +4,8 % | blocs +0,4 % (max +0,4 %), pièces +2 % — sans plafond : +2,19 % / +4,8 % | blocs +0,02 % (max +0,02 %), pièces +2 % — sans plafond : +0,17 % / +4,8 % | blocs +1,93 % (max +1,93 %), pièces +2 % — sans plafond : +6,29 % / +4,8 % |
| 30 | typique | +0,09 dégât, +9,7 % pièces | blocs +0,85 % (max +0,89 %), pièces +1,9 % — sans plafond : +1,5 % / +2,44 % | blocs +0,38 % (max +0,4 %), pièces +1,94 % — sans plafond : +0,82 % / +2,82 % | blocs +0,02 % (max +0,02 %), pièces +1,97 % — sans plafond : +0,03 % / +3,03 % | blocs +1,83 % (max +1,93 %), pièces +1,96 % — sans plafond : +2,95 % / +2,93 % |
| 30 | le plus fort | +0,32 dégât, +12,4 % pièces | blocs +0,89 % (max +0,89 %), pièces +2 % — sans plafond : +8,65 % / +5 % | blocs +0,4 % (max +0,4 %), pièces +2 % — sans plafond : +3,39 % / +5 % | blocs +0,02 % (max +0,02 %), pièces +2 % — sans plafond : +0,53 % / +5 % | blocs +1,93 % (max +1,93 %), pièces +2 % — sans plafond : +10,46 % / +5 % |
| 61 | typique | +0,42 dégât, +22,7 % pièces | blocs +0,89 % (max +0,89 %), pièces +2 % — sans plafond : +11,06 % / +5 % | blocs +0,4 % (max +0,4 %), pièces +2 % — sans plafond : +4,24 % / +5 % | blocs +0,02 % (max +0,02 %), pièces +2 % — sans plafond : +0,76 % / +5 % | blocs +1,93 % (max +1,93 %), pièces +2 % — sans plafond : +12,8 % / +5 % |
| 61 | le plus fort | +0,42 dégât, +22,7 % pièces | blocs +0,89 % (max +0,89 %), pièces +2 % — sans plafond : +11,06 % / +5 % | blocs +0,4 % (max +0,4 %), pièces +2 % — sans plafond : +4,24 % / +5 % | blocs +0,02 % (max +0,02 %), pièces +2 % — sans plafond : +0,76 % / +5 % | blocs +1,93 % (max +1,93 %), pièces +2 % — sans plafond : +12,8 % / +5 % |

Pire écart de blocs détruits à la main, tous profils et ensembles : **+1,93 %**.

**Lecture en langage courant**
- **Le pire écart possible** entre deux joueurs identiques, l'un sans souvenir et l'autre avec tous les souvenirs, est de **+1,93 % de blocs détruits à la main**. Ce cas extrême suppose une pioche de niveau 1 à 100 m de profondeur. Le propriétaire demandait au plus 2 à 3 % : la borne est respectée.
- **Autres profils** :
  - débutant : +0,89 % au plus ;
  - joueur moyen : +0,4 % ;
  - haut niveau (pioche 10) : +0,02 %.
- **Près de la surface**, +0,01 dégât ne retire souvent aucun coup, d'où les 0 % : les PV y sont de petits nombres entiers.
- **Sans plafond**, posséder les 61 souvenirs donnerait jusqu'à +12,2 % de blocs et +22,7 % de pièces (limitées à 5 % par le plafond technique). C'est pourquoi les plafonds sont bas.
- **Les plafonds sont vite atteints** : environ 2 souvenirs « dégâts » permanents et environ 6 souvenirs « pièces ». Au-delà, collectionner reste un plaisir de collection, sans gain de puissance.
- **Pièces** : +2 % au plus. Effet indirect : les améliorations s'achètent au plus environ 2 % plus tôt. Ce n'est pas un gain de blocs direct.
- **Effet réel aujourd'hui** sur les 4 détenteurs (anonymisés), calculé sur leur profondeur et leurs dégâts actuels :
  - blocs manuels : +0 % / +0,02 % / +0,06 % / +0 % en moyenne sur la semaine ;
  - pièces : +1,37 % / 0 % / +1 % / +0,16 %.
- **Compétition du 07 au 13/12** : l'avantage d'un détenteur au classement des blocs manuels (#73) est de l'ordre de 0,1 %. Le mode de classement n'est pas modifié. Les nouveaux joueurs de décembre peuvent trouver les souvenirs de Noël (un souvenir légendaire suffit à atteindre le plafond de dégâts). Les souvenirs de novembre ne sont plus trouvables.

### SHA, tests

- Branche `feature/81-degats-decimaux`, commit `24275cc` ; **`develop` = `7fd28df`**.
- `npm test` : **1095/1095** sur la branche, puis sur le SHA exact de la release `7fd28df`. Aucun nouveau passage n'a été nécessaire.
- Nouveau fichier `test/souvenir-effects-81.test.js` (6 tests). Il couvre :
  - l'effet « % de pièces », les cumuls par effet, les plafonds et les textes FR/EN/NL/ES ;
  - le barème : effets distincts, sous le plafond, force croissante avec la rareté ;
  - l'attribution : événements publics seulement, effets figés, sans changement à l'ajout d'un objet, idempotente ;
  - les bonus du joueur : un par type, doubles et exemplaires reçus (#93), aucun bonus pour invité, objet non possédé ou événement test ;
  - le mode : décision appliquée, arrêt et réactivation journalisés ;
  - la simulation (≤ 2 % pour tous les profils) ;
  - `MAX_CLICK_DAMAGE` = 25,02, l'entrée unique `setEventBonuses` et le report des fractions de pièces (25 pièces pour +0,5 % de 5 000).
- Tests adaptés au nouveau comportement :
  - `antibot` : borne et entrée unique ;
  - `incident-74` : la borne suit `MAX_CLICK_DAMAGE` ;
  - `monthly-events` : résumé `souvenirBonus` de `/api/events` ;
  - `souvenir-bonus-81` : statut réel en tête ;
  - Config : clé classée en lecture seule.
- **Italien** : 7 textes ajoutés dans `i18n/it.json`, `it.js` régénéré (942/942).
- **Navigateur (Chromium)**, serveur de test sur une copie de la production, avec un compte de test possédant 17 souvenirs, en PC 1280 et mobile 390 :
  - 17 bonus reçus, plafonds 0,02 / 2 ;
  - **coup réel : 3 PV → 1,98** (1 + 0,02) ;
  - encadré, liste et fiche affichés ;
  - aucun ✨ sur les cartes « ? » ;
  - carte admin « ✅ ACTIF EN JEU », catalogue de 61 lignes ;
  - 0 erreur JS, pas de défilement horizontal.

### Déploiement

- **Déployé `7fd28df`** (version précédente : `883ce2d`).
- Sauvegarde vérifiée : `~/backups/dig/dig-20261204-173310-pre-deploy-7fd28df.sqlite`.
- Aucune génération IA n'était en cours.
- **Copie de la production** en `NODE_ENV=production` :
  - empreintes identiques après démarrage pour `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`, ainsi que `monthly_event_finds`, `monthly_event_items` et `souvenir_copies` ;
  - seules 2 tables ont été **ajoutées** : `souvenir_effects` (61 lignes) et `souvenir_effect_log` ;
  - 1 réglage ajouté (`souvenir_bonus_mode`).
- **Après déploiement** :
  - les 2 domaines répondent 200, version `1.0.0+7fd28df` ;
  - journal sans erreur, avec la ligne de décision `souvenir_bonus_mode off → on` ;
  - `quick_check` ok ;
  - empreintes joueurs **identiques** à la sauvegarde ;
  - `/api/me/souvenir-bonuses` répond (invité : aucun bonus) ;
  - Chromium en production, PC et mobile en invité : 0 erreur JS.
- **Retour arrière** :
  - en un clic, sans redéploiement : Admin → ✨ Micro-bonus → « ⛔ Arrêter » ;
  - en code : `git -C /home/ubuntu/Dig reset --keep 883ce2d` puis `sudo systemctl restart dig`. Les 2 tables ajoutées restent, inertes. Aucune donnée joueur n'a été modifiée.
- **Impact sur les données** : aucun objet n'est attribué, aucune remise à zéro, aucun prix ni taux ne change. Les souvenirs, leurs chances, leurs images et les inventaires sont intacts.

### Test fonctionnel pour le propriétaire (3 minutes)

1. **En jeu**, avec un compte qui possède des souvenirs (F5) : Collection → 🎉 Souvenirs du mois.
   - **Attendu** : l'encadré « ✨ Bonus de tes souvenirs », avec par exemple « Maintenant, sur tous les blocs : +0,02 dégât par coup et +1,3 % de pièces ».
   - Dépliez « Voir le bonus de chaque souvenir » : chaque souvenir possédé y figure avec son effet et son état.
2. Touchez un souvenir possédé. **Attendu** : la ligne « ✨ Bonus : … (Actif actuellement) ». Une carte « ? » n'affiche aucun bonus.
3. Frappez un bloc après avoir activé « valeurs précises » (Paramètres). **Attendu** : le chiffre flottant affiche les dégâts avec le bonus (exemple : 12,02).
4. **Admin** (F5) → ✨ Micro-bonus. **Attendu** :
   - la carte « 🎁 … EN JEU » indique « ✅ ACTIF EN JEU — barème v1-2026-12-04 » ;
   - le catalogue compte 61 lignes ;
   - la simulation affiche un pire cas de +1,93 %.
5. (Facultatif) « ⛔ Arrêter… » puis confirmer. Après F5 en jeu, l'encadré disparaît. Réactivez ensuite avec « ✅ Réactiver ».

Classement : **Après lancement**. C'est une demande explicite du propriétaire ; les bonus ne bloquent pas le MVP.

### Choix techniques faits seul

- **Plafonds +0,02 dégât et +2 % de pièces**, plus prudents que le cadrage suggéré (+1 dégât, +5 %). La simulation montre que +1 dégât donnerait jusqu'à +100 % de blocs avec une pioche 1, et que +0,05 dépasse déjà 4 %. Le propriétaire avait fixé au plus 2 à 3 % de blocs manuels : +0,02 donne au plus 1,93 %.
- **Pas d'effet « confort / recharge de la pioche »**. Recharger la pioche (#71) augmente directement le nombre de coups, donc le classement. Cette famille d'effets demanderait une validation serveur dédiée ; elle est reportée (voir « Reste à faire »).
- **Barème déterministe en code, figé par souvenir en base** : il est stable, traçable et marche sans appel IA. Les futurs mois sont couverts sans action.
- **Le jeu applique le bonus, le serveur le calcule et le borne.** C'est le même principe que le reste des dégâts. La borne anti-bot inclut le plafond.
- **Le report des fractions de pièces n'est pas sauvegardé** : on perd au plus moins d'une pièce à chaque rechargement.

### Décisions demandées au propriétaire

Aucune décision n'est nécessaire pour que les bonus fonctionnent. Ajustements possibles plus tard, sans urgence :
1. Plafonds : +0,02 dégât et +2 % de pièces. *Recommandation : les garder pendant la compétition du 07 au 13/12, puis réexaminer.*
2. Famille « confort / recharge » de la pioche. *Recommandation : non pour l'instant, car elle influence directement le classement.*

### Reste à faire (Après lancement)

- Édition d'un effet souvenir par souvenir dans l'admin. Aujourd'hui, un rééquilibrage passe par une nouvelle version du barème, ou par l'arrêt d'urgence.
- Effets « confort », avec validation serveur, si le propriétaire le souhaite.
- Afficher le bonus de pièces dans le détail « récompense d'un bloc » de l'aide des améliorations.

## 000. Session du 10/11/2026 (11:55, Bruxelles) — recette #81-B bis : fiche Micro-bonus allégée

Prise en compte : [recette #81-B bis du propriétaire, 10/11](https://github.com/ReC82/Dig/issues/81#issuecomment-6764744893). Verdict : données et protections visibles OK, **ergonomie non validée** (« trop surchargé »). Il demande une fiche en trois niveaux, sans refaire la simulation déjà auditée.

### État réel

**Déployé en production (SHA `c1c9cdd`) — en attente de recette (lisibilité seulement).** Présentation de l'admin uniquement. Aucun changement serveur, de formule, de calcul, d'économie ou de bonus. Aucun bonus activé ou publié, aucun appel IA, aucune migration.

### Ce qui change (Admin → ✨ Micro-bonus → ＋ Ajouter ou clic sur un brouillon)

La fiche se lit maintenant de haut en bas, en trois niveaux :

0. **En tête, toujours visible : « 🔒 Brouillon — aucun effet en jeu ».** La phrase « serait actif s'il était publié » ne vient plus qu'en information secondaire, en petit, sous le résultat.
1. **« 1. Configurer le bonus »** :
   - les exemples (boutons) ;
   - les quatre champs essentiels : nom, dégâts ajoutés, cible, souvenir lié ;
   - **« 📅 Quand s'applique-t-il ? » replié par défaut** : dates, mois, jours, jours du mois. Un résumé reste visible sur la ligne repliée (« Toujours (aucune condition) », « lun. », « du 01/12/2026 au 30/12/2026 »…) ;
   - « 📝 Note interne » repliée. Elle s'ouvre seule si le brouillon a déjà une note.
2. **« 2. Résultat en bref »**, calculé dès l'ouverture puis **mis à jour seul** après chaque saisie (lecture seule, rien n'est enregistré). Le bouton « ↻ Recalculer » reste disponible.
   - Réglages : profondeur, **dégâts du joueur par coup** (nouveau choix : 1, 2, 5, 10, 15 ou 25, ce sont les lignes de la simulation existante), niveau de Chance.
   - **Trois tuiles** : *Dégâts en plus* (+0,25, par coup manuel · cible), *Coups en moins* (−6,09 %, ≈ 1 180 coups sur 100 blocs), *Blocs concernés* (30,9 % des blocs rencontrés à 50 m).
   - **Une phrase qui relie les chiffres** : « À 50 m, avec 1 dégât par coup, vous économiseriez environ 1 180 coups sur 100 blocs (−6,09 % de coups) : 182,12 coups par bloc en moyenne au lieu de 193,92. »
   - Un avertissement discret : « Estimation moyenne selon les blocs tirés. Ce sont des frappes, pas du temps : au même rythme de clics, environ +6,5 % de blocs cassés. »
   - Les avertissements existants (effet permanent…) suivent.
3. **« 🔍 Comprendre les détails » replié par défaut.** Il contient, **sans changement** : textes FR/EN, « Statut réel : brouillon », dates repères, tableau complet 6 lignes × 6 colonnes, « Comment lire cette simulation ? » (formules chiffrées, hypothèses) et la table des blocs possibles.
4. **Boutons en pied de fiche, toujours visibles** : Annuler · Archiver (brouillon existant) · **Enregistrer le brouillon**. Le bouton ✕ Fermer reste en haut.
5. **Smartphone (390 et 320 px)** : tuiles empilées, deux boutons côte à côte en pied, aucun débordement horizontal (même avec les détails ouverts).

La liste des brouillons, le journal, l'API, les formules et la fiche « Bonus du souvenir » (#81-E) ne changent pas. La fiche s'ouvre toujours au clic, rien n'est affiché avant.

### Fichiers

- `public/admin/index.html` : structure de la fiche `#mb-dialog` (tous les identifiants existants conservés).
- `public/admin/admin.js` : `mbBrief()` (tuiles et phrase), `mbWhenSummary()`, recalcul différé avec numéro de séquence (une réponse ancienne n'écrase jamais une plus récente), sections repliées à chaque ouverture.
- `public/admin/admin.css` : cartes, tuiles, pied de fiche, champs de date en thème sombre, règles 480 px.
- `test/micro-bonus-ux-81bbis.test.js` (nouveau, 3 tests) : bandeau avant les champs, ordre des trois niveaux, sections repliées par défaut, tous les champs et tableaux d'audit présents.
- `test/e2e/decimal-damage.e2e.js` : parcours admin mis à jour (+7 contrôles). Nouveau mode `DIG_E2E_ONLY=admin`.

### SHA et tests

- Branche `feature/81-degats-decimaux`, commit `ce9ee73`. Fusion dans `develop` : **`c1c9cdd`**.
- `npm test` : **1045/1045** dans le worktree du ticket, dans `develop` et dans la release `c1c9cdd`.
- Parcours navigateur (serveur de test port 3101, base `test-81.sqlite` supprimée ensuite) : `DIG_E2E_ONLY=admin … node test/e2e/decimal-damage.e2e.js` donne **16/16 OK**, sur deux passages. Il vérifie notamment :
  - le bandeau en tête, le calendrier et les détails fermés à l'ouverture, aucun texte « actif en jeu » ;
  - les tuiles +0,25 / −6,09 % / 30,9 % / ≈ 1 180, et la phrase exacte ;
  - à 2 dégâts, −3,38 % : la valeur change selon les dégâts ;
  - le recalcul automatique à 120 m puis 50 m, le choix des dégâts étant conservé ;
  - le calendrier : cocher lundi donne le résumé « lun. » et un aperçu « les lundis » ;
  - les chiffres audités inchangés (193,92 → 182,12, formule, 12 blocs) ;
  - l'enregistrement du brouillon, toujours « jamais appliqué » ;
  - 390 et 320 px sans débordement, avec « Enregistrer » visible ;
  - aucun bonus transmis au jeu, aucune erreur console.
- **Non vérifié cette session** : la partie « jeu » (A–C) de ce même e2e (frappes sur le bloc). Sur une base de test neuve, elle s'arrête au premier bloc (attente de destruction dépassée). Elle n'a pas de lien avec cette livraison : aucun fichier du jeu n'a changé. Il s'agit probablement des protections ajoutées depuis (#91, pioche à charges). À revoir dans une session de test du jeu.

### Déploiement

- Release `c1c9cdd` : `npm ci`, puis `npm test` 1045/1045.
- Copie de la base de production démarrée en `NODE_ENV=production` sur le port 3122 : `/health` ok, version `1.0.0+c1c9cdd`. Empreintes (`users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`) identiques avant et après le démarrage. Copie supprimée.
- Avant le redémarrage, contrôle de l'atelier d'icônes : le propriétaire y était actif. Sa dernière génération (11:48:51) était terminée à 11:49:32. Aucune génération n'était en cours au moment du déploiement, à 11:51:16.
- `main` avancé en avance rapide 611cf30 → c1c9cdd, puis `scripts/deploy.sh` de la release.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261110-115116-pre-deploy-c1c9cdd.sqlite`.
- Après déploiement :
  - les deux domaines répondent 200 avec `1.0.0+c1c9cdd`, et l'admin servi contient la nouvelle fiche ;
  - journal du service sans erreur ;
  - `pragma quick_check` = ok ;
  - empreintes joueurs identiques à la sauvegarde pré-déploiement.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 611cf30` + `sudo systemctl restart dig` (aucun changement de dépendances ni de base).

### Test propriétaire (1 à 2 minutes, lisibilité seulement)

1. Admin → ✨ Micro-bonus → **＋ Ajouter**. Attendu : en haut, « 🔒 Brouillon — aucun effet en jeu ». Le calendrier et les détails sont repliés. Le résultat en bref apparaît seul.
2. Cliquer sur l'exemple **« +0,25 sur la pierre »**. Attendu : trois tuiles +0,25 / −6,09 % / 30,9 %, puis la phrase « À 50 m, avec 1 dégât par coup, vous économiseriez environ 1 180 coups sur 100 blocs (−6,09 % de coups) : 182,12 coups par bloc en moyenne au lieu de 193,92. »
3. Choisir « Dégâts du joueur par coup » = 5. Attendu : les tuiles et la phrase changent tout de suite.
4. Ouvrir « 📅 Quand s'applique-t-il ? » puis cocher un jour. Attendu : le résumé de la ligne change.
5. (facultatif) Ouvrir « 🔍 Comprendre les détails » : tout l'audit précédent s'y trouve. Sur smartphone, même parcours.

Classement : **Après lancement** (outil d'administration, aucun bonus actif).

### Choix techniques faits seul

- **Choix des « dégâts du joueur »** parmi les lignes déjà calculées par le serveur, sans nouveau calcul : les chiffres restent identiques à ceux du tableau audité.
- **Recalcul automatique** après 0,4 s sans saisie, avec un numéro de séquence. L'aperçu est une lecture seule et se rafraîchit de lui-même ; le bouton « Aperçu » obligatoire disparaît.
- **« ≈ 1 180 coups »** : nombre entier à partir de 100 coups, une décimale en dessous, pour suivre le tableau.
- **« +6,5 % de blocs cassés »** = coups sans bonus ÷ coups avec bonus − 1 : c'est la même relation que dans l'aide existante, appliquée aux chiffres affichés.

### Décisions demandées au propriétaire

Aucune nouvelle décision pour cette livraison. Les questions déjà ouvertes (barème des bonus de souvenirs A/B/C, règle « un bonus par type », plafonds, préférence « valeurs précises » liée au compte) restent en attente et ne bloquent pas ce test.

### Reste à faire

- Recette de lisibilité #81-B bis par le propriétaire.
- (Après lancement) Remettre en état la partie « jeu » de l'e2e `decimal-damage` face aux protections actuelles.

## 00. Session du 08/11/2026 (22:45, Bruxelles) — bonus des souvenirs : fiche par souvenir, un bonus par type, doubles et échanges

Prise en compte : [demande du propriétaire du 08/11](https://github.com/ReC82/Dig/issues/81#issuecomment-6725198581). Elle reprend la décision ferme du 06/11 (#86) : un souvenir est possédé à vie, son bonus est faible, constant ou calendaire récurrent, jamais consommable ni limité à 15 minutes. Le tout reste **inactif en production**.

### État réel

**Déployé en production (SHA `8002219`) — en attente de recette.** Aucun bonus n'est créé, activé ni transmis au jeu. Aucun taux, prix ou réglage d'économie n'a changé. Aucune migration.

### Ce qui change (Admin → 🎉 Événements → un événement → un souvenir)

La section **« ✨ Bonus du souvenir (#81) — proposition, inactif en jeu »** remplace l'ancien texte fixe. Elle affiche :

1. **Le statut réel** : « 🔒 Aucun bonus défini — inactif en jeu », ou « 🔒 Brouillon — inactif en jeu (N brouillon(s) lié(s)) ».
2. **Les brouillons ✨ Micro-bonus liés** à ce souvenir, pour chacun :
   - l'effet (« +0,03 dégât par coup sur tous les blocs — les jeudis ») ;
   - le type (constant ou calendaire) et le calendrier, en heure de Bruxelles ;
   - « serait actif / inactif maintenant » et le prochain créneau ;
   - « Statut réel : brouillon — jamais appliqué » ;
   - le gain réel à 1, 10, 30, 50 et 100 m, avec une pioche de 1, 2 ou 5 dégâts.
3. **La proposition à arbitrer pour ce souvenir seul**, avec deux variantes (non enregistrées) et leur gain selon la profondeur :
   - **A — constante** : +0,01 tout le temps ;
   - **B — calendaire** : +0,03 le jeudi.
4. **L'effet cumulé de tous les souvenirs** : 30 Novembre + 31 Noël (dont 26 encore proposés) = **61**.
   - Tableau par nombre de souvenirs possédés (1, 5, 10, 30, 61) : bonus brut, bonus après plafond, gain à 10, 50 et 100 m, moyenne sur la semaine, et ce que donnerait l'absence de plafond.
   - Les plafonds anti-avantage des vétérans et les hypothèses sont listés en dessous.
5. **Les règles proposées** pour la possession, les doubles et les échanges (voir plus bas).
6. Un bouton **« ✨ Préparer un brouillon lié (inactif) »**. Il ouvre la fiche Micro-bonus par-dessus, déjà liée au souvenir, avec +0,01 sur tous les blocs. **Rien n'est enregistré sans clic sur « Enregistrer le brouillon »**, et un brouillon reste un brouillon (contrainte en base).

Le « gain » est la part de blocs détruits en plus pour le même nombre de coups. C'est ce qui compte au classement #73, qui compte les blocs détruits à la main.

### Chiffres (catalogue publié, sans Chance, simulateur #81 audité le 06/11)

**Un souvenir seul** (pioche 1 / 2 / 5 dégâts) :

| Profondeur | A : +0,01 toujours | B : +0,03 le jeudi |
|---|---|---|
| 1 m | 0 % / 0 % / 0 % (vrai zéro) | 0 % / 0 % / 0 % |
| 10 m | 0 % / 0 % / 0 % | +0,67 % / 0 % / 0 % (le jeudi) |
| 50 m | +0,67 % / +0,16 % / 0 % | +2,81 % / +1,38 % / +0,09 % (le jeudi) |
| 100 m | +0,87 % / +0,34 % / +0,06 % | +2,87 % / +1,29 % / +0,41 % (le jeudi) |

Pourquoi des zéros : près de la surface, les PV sont de petits entiers. +0,01 ne fait donc jamais tomber un coup.

**Cumul, pioche de 1 dégât, à 50 m** :

| Souvenirs possédés | A : brut → plafonné (+0,05) | A : gain | A sans plafond | B : brut → plafonné (+0,10) | B : gain le jeudi / moyenne semaine | B sans plafond |
|---|---|---|---|---|---|---|
| 1 | +0,01 | +0,67 % | +0,67 % | +0,03 | +2,81 % / +0,40 % | +2,81 % |
| 5 | +0,05 | +4,67 % | +4,67 % | +0,15 → +0,10 | +9,66 % / +1,38 % | +14,72 % |
| 30 (Novembre) | +0,30 → +0,05 | +4,67 % | +29,59 % | +0,90 → +0,10 | +9,66 % / +1,38 % | +89,29 % |
| 61 (Novembre + Noël) | +0,61 → +0,05 | +4,67 % | +60,45 % | +1,83 → +0,10 | +9,66 % / +1,38 % | +99,45 % (borné à +1) |

**Lecture**
- **Sans plafond, l'avantage des vétérans exploserait** : jusqu'à +60 % de blocs en A et +99 % le jeudi en B.
- **Avec les plafonds proposés**, l'écart maximal entre un vétéran et un nouveau joueur est de +4,7 % de blocs (A, en permanence), ou de +9,7 % le jeudi, soit +1,4 % sur la semaine (B).
- **Le plafond est atteint dès 5 souvenirs.** Au-delà, collectionner n'apporte plus aucun avantage : la collection devient honorifique.
- C'est voulu pour l'équité, mais cela réduit l'intérêt « bonus » de chaque souvenir. C'est à arbitrer (question 1).

### Règle « un seul bonus par TYPE de souvenir » et échanges (#93) — étude

Le module `server/souvenirBonus.js` est pur. Il n'écrit rien en base et n'est relié au jeu nulle part.
- `resolve(inventaire, bonus)` calcule le bonus d'un joueur.
  - Un type de souvenir possédé (1 ou 12 exemplaires) compte **une seule fois**.
  - Les bonus de types différents s'additionnent, puis le total est plafonné.
  - Le résultat ne dépend que de l'inventaire et de l'instant **actuels**. Il n'y a donc pas d'historique, et il n'y a **aucune rétroactivité** : les blocs déjà minés ne sont jamais recalculés.
- `transfer(donneur, receveur, souvenir)` modélise un échange.
  - Le donneur **garde** son bonus tant qu'il lui reste un exemplaire, et le **perd avec le dernier**.
  - Le receveur gagne le bonus **immédiatement**, sauf s'il possédait déjà ce type : dans ce cas, il ne gagne rien.
  - Un échange n'augmente jamais la puissance totale.
  - Transférer un exemplaire non possédé est refusé.
- **Réévaluation idempotente** : recalculer deux fois le même inventaire donne le même résultat. Le jour où un bonus sera actif, il suffira de recalculer après chaque changement d'inventaire (trouvaille, échange), côté serveur.
- Si deux brouillons sont liés au même souvenir, seul le plus ancien compte. La fiche le signale.
- Aujourd'hui, #56 garde « un exemplaire par joueur » (clé primaire `monthly_event_finds`). Les quantités arriveront avec #93. Le module accepte déjà des quantités.

### Tests

- `npm test` : **1013/1013** sur la branche, et sur le SHA exact de release `8002219`.
- `test/souvenir-bonus-81.test.js` (nouveau) : **7/7**. Il couvre :
  - doubles sans effet, quantités invalides, deux brouillons liés au même souvenir ;
  - plafond, et jeudi 00:00 ↔ mercredi 23:59 à Bruxelles ;
  - les transferts : un double, le dernier exemplaire, un receveur qui possède déjà le souvenir, les refus ;
  - l'idempotence et l'absence de rétroactivité ;
  - la fiche : chiffres identiques au simulateur audité, comptes 30 + 31 dont 26 proposés, aucune écriture en base ;
  - une seule route, admin et en lecture seule, et aucune référence dans le code du jeu.
- **e2e Chromium `test/e2e/souvenir-bonus-81.e2e.js`** (copie de la base de prod, PC 1280 et mobile 390) : **OK**.
  - La section s'affiche avec les variantes, le cumul 61 et les règles.
  - Les tableaux défilent à l'intérieur de la fiche.
  - Le brouillon lié s'ouvre par-dessus et se ferme sans rien enregistrer.
  - 0 erreur JS.
- **Non-régression e2e `decimal-damage`** : 31/31 sur un passage. 2 passages sur 3 ont expiré dans la partie joueur `strikes`, comme lors de la session du 06/11 (rythme du test ; code joueur non modifié).
- **Copie de prod en `NODE_ENV=production`** : empreintes des 6 tables identiques après démarrage, aucune table ajoutée.

### Déploiement

- **Déployé `8002219`** (précédent : `3681410`).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261108-224133-pre-deploy-8002219.sqlite`.
- Aucune génération IA n'était en cours (dernier appel à 17:00 UTC).
- Vérifié après déploiement :
  - les 2 domaines répondent 200, version `1.0.0+8002219` ;
  - journal sans erreur, `quick_check` ok ;
  - empreintes joueurs identiques à la sauvegarde ;
  - la nouvelle route répond 401 sans authentification ;
  - Chromium en production, PC et 390 px, jeu invité et admin : 0 erreur JS, pas de défilement horizontal.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 3681410` puis `sudo systemctl restart dig`. Il n'y a ni migration ni donnée à restaurer.

### Test à faire par le propriétaire (environ 3 min)

1. /admin/ (F5) → 🎉 Événements → « Novembre déterre l'Histoire » → cliquer sur un souvenir.
2. En bas de la fiche, section ✨ : **attendu** « 🔒 Aucun bonus défini — inactif en jeu », et la proposition ouverte avec les variantes A et B.
   - **Attendu à 50 m avec une pioche de 1 dégât** : +0,67 % en A et +2,81 % en B.
   - **Attendu à 1 m** : « 0 % (aucun) ».
3. Déplier « Effet cumulé… (30 … + 31 … dont 26 proposés = 61) ». **Attendu** :
   - en A, ligne 61 : « +0,61 », « +0,05 (plafonné) », +4,67 % à 50 m, +60,45 % sans plafond ;
   - en B, ligne 61 : « +1,83 », « +0,1 (plafonné) », +9,66 % le jeudi, +1,38 % sur la semaine.
4. Déplier « Règles proposées… » : la règle « un seul bonus par TYPE », les doubles et les échanges.
5. « ✨ Préparer un brouillon lié (inactif) » : la fiche Micro-bonus s'ouvre, le souvenir est déjà choisi. Fermer avec « ✕ Fermer » : rien n'est enregistré, rien ne change en jeu.

Classement : **Après lancement**. Aucun bonus n'est nécessaire au MVP, et le système reste inactif.

### Choix techniques faits seul

- **Variantes chiffrées** : ce sont celles du rapport #86 § 7.2, avec les plafonds globaux qui y étaient recommandés (+0,05 / +0,10). Aucun nouveau barème n'a été inventé. Elles sont calculées à l'affichage et ne sont jamais enregistrées.
- **Comptage des souvenirs** : les souvenirs proposés de Noël sont comptés dans le cumul (« futur 31 Noël »). Les événements de test sont exclus.
- **Fiche Micro-bonus** : elle est déplacée sous `<body>` quand on l'ouvre depuis un souvenir. Un `<dialog>` placé dans une rubrique masquée ne s'affiche pas.

### Remarque hors périmètre

- Sur mobile 390, la fiche d'un souvenir déborde déjà de 55 px en largeur, **sans la nouvelle section** (mesuré avec la section masquée : même valeur). Ce n'est pas corrigé ici. À signaler pour #86/#76.

### Décisions demandées au propriétaire

1. **Barème** :
   - (A) +0,01 constant par type, plafond +0,05 ;
   - (B) +0,03 le jeudi, plafond +0,10 ;
   - (C) aucun effet, souvenirs honorifiques.

   *Recommandation : C pour le lancement. Si un bonus est voulu : B, avec le départ de saison protégé.*
2. **Règle « un seul bonus par type de souvenir, quel que soit le nombre de doubles »** : à valider. *Recommandation : oui (modélisée et testée).*
3. **Plafond global** : +0,05 en permanence, ou +0,10 le jeudi. Il est atteint dès 5 souvenirs. *Recommandation : garder ces plafonds, car l'écart sans plafond est démesuré.*
4. (Toujours ouvertes) La préférence « valeurs précises » liée au compte : *pas avant le lancement*. Le bonus vise la nature visible du bloc : *garder*.

### Reste à faire (Après lancement, seulement après validation d'un barème)

- Transmettre côté serveur les bonus possédés (`resolve` après chaque trouvaille ou échange).
- Ajouter le plafond du cumul dans la borne anti-bot `MAX_CLICK_DAMAGE` (#25/#77).
- Rédiger les textes joueur en FR/EN/NL/ES/IT.
- Gérer les quantités et les échanges dans #93.

## 0. Session du 06/11/2026 (14:00, Bruxelles) — recette #81-B : simulateur expliqué et audité

### 0.1 État réel

**Déployé en production (SHA `8cf6674`), en attente de recette #81-B.**

- Recettes du propriétaire du 06/11 : #81-A ✅ (option persistante), #81-C ✅ (bloc et PV repris après F5), #81-D ✅ (brouillon impossible à activer).
- #81-B ⚠️ : la simulation s'affichait, mais elle était incompréhensible et ses chiffres devaient être audités. Cette session la corrige.
- **Aucun bonus n'est actif ni transmis au jeu.** Aucun taux, aucun équilibrage et aucune donnée de joueur n'ont été modifiés.
- Classement MVP : **Après lancement** (outil admin de préparation).

### 0.2 Demande du propriétaire (commentaire #81-B)

1. Des explications en français non technique : définition de chaque colonne, un exemple guidé, des aides ⓘ.
2. Un audit mathématique indépendant des chiffres 193,92 → 188,98, « +2,6 % », « 30,9 % » et des « 0 % ».
3. Un calendrier clair. La règle ET doit être expliquée, et le statut réel « brouillon » séparé de « serait actif ».
4. Le champ « Souvenir lié » doit être compréhensible.
5. Un tableau lisible sur PC et sur mobile.

### 0.3 Audit mathématique : une vraie erreur de modèle, corrigée

**Constat.**
- L'ancienne simulation reproduisait **exactement** les chiffres vus par le propriétaire : 193,92 → 188,98 ; 97,23 → 95,68 ; 39,2 → 38,89 ; 19,91 → 19,91.
- Son arithmétique était donc juste, mais **son modèle ne correspondait pas au moteur du jeu**.
- Elle supposait qu'un bloc « Pierre » a toujours les PV de la Pierre (83 PV à 50 m).
- Or, dans le jeu (`Blocks.spawn`, décision #32 option A), **la nature du bloc et sa résistance sont tirées séparément** :
  - la nature est ce que le joueur voit, et ce que vise le bonus. Elle est tirée avec la Chance ;
  - les PV sont tirés à part, sur le même tirage mais sans la Chance.
- Un bloc « Pierre » peut donc avoir les PV de n'importe quel bloc possible : 21, 83, 138, 262… jusqu'à 757 PV à 50 m.
- `main.js` applique le bonus selon `Blocks.current.type`, c'est-à-dire selon la nature du bloc.

**Conséquence.** L'ancienne simulation **sous-estimait le gain d'environ 2,5 fois**, et ses « 0 % » aux dégâts 10, 15 et 25 étaient faux.

**Chiffres corrigés** : 50 m, +0,25 sur la Pierre, sans Chance, catalogue publié v4.

| Dégâts de base | Coups/bloc sans | avec (ancien) | **avec (corrigé)** | Coups en moins | Blocs en plus | Coups économisés / 100 blocs |
|---|---|---|---|---|---|---|
| 1 | 193,92 | 188,98 | **182,12** | −6,09 % | +6,48 % | ≈ 1 180 |
| 2 | 97,23 | 95,68 | **93,94** | −3,38 % | +3,50 % | ≈ 328 |
| 5 | 39,20 | 38,89 | **38,62** | −1,48 % | +1,50 % | ≈ 58 |
| 10 | 19,91 | 19,91 (0 %) | **19,77** | −0,67 % | +0,67 % | ≈ 13 |
| 15 | 13,47 | 13,47 (0 %) | **13,43** | −0,32 % | +0,32 % | ≈ 4 |
| 25 | 8,30 | 8,30 (0 %) | **8,29** | −0,13 % | +0,13 % | ≈ 1 |

**Définitions vérifiées.**
- **Coups en moins** = 1 − (avec ÷ sans).
- **Blocs en plus pour le même nombre de coups** = (sans ÷ avec) − 1.
- L'ancien libellé « descente plus rapide +2,6 % » correspondait au second calcul. Ce libellé est remplacé : seul le nombre de frappes est modélisé, pas un temps chronométré.

**La part de 30,9 % est confirmée.** À 50 m, la Pierre a un poids de 60 sur un total de 194,45, soit 30,86 %.
- C'est la part des blocs Pierre réellement rencontrés **sans Chance**.
- Avec de la Chance, cette part baisse un peu : la Pierre est commune, et la Chance favorise les blocs rares. La simulation a désormais un champ « niveau de Chance » (0 à 12).

**Pourquoi le gain est faible, voire nul, à haut niveau de dégâts.**
- Un coup de moins n'est gagné que si `ceil(PV ÷ (base + bonus))` passe à l'entier inférieur.
- Exemple : 83 PV ÷ 25 = 3,32, soit 4 coups ; 83 ÷ 25,25 = 3,29, soit toujours 4 coups.
- À 25 dégâts, seuls 3,6 % des PV possibles franchissent ce seuil : le gain est faible mais réel.
- Le simulateur distingue désormais un **vrai 0 %** (aucun bloc ne gagne de coup) d'un gain **inférieur à 0,01 %**.

**Écart entre la moyenne et le hasard réel.**
- La moyenne exacte est de 1 180 coups économisés pour 100 blocs, avec 1 dégât de base.
- Sur 100 blocs réellement minés, le résultat varie environ **de 701 à 1 659 coups dans 95 % des cas**. Ce calcul utilise l'écart-type exact et une approximation normale.
- L'écart se resserre quand le nombre de blocs augmente.

**Vérifications indépendantes** (`test/micro-bonus-sim-81b.test.js`, 8 tests) :
1. **Calcul alternatif** : la table de blocs est recopiée à la main, et le test vérifie qu'elle est identique au catalogue d'origine. Le calcul n'appelle aucune fonction du moteur ni du serveur. Il donne les mêmes valeurs au centième, à 5, 12, 13, 30, 50, 75 et 149 m, et avec une Chance de 0, 5 et 12.
2. **Monte-Carlo sur le vrai `Blocks.spawn`** : 20 000 blocs, graine fixe, bonus appliqué selon la nature du bloc comme dans `main.js`. Les coups économisés concordent avec le simulateur à moins de 4 erreurs-types, à 1 et à 10 dégâts. L'ancien modèle (494 coups pour 100 blocs, 0 à 10 dégâts) est explicitement écarté.
3. **Bornes** :
   - vrai zéro : Pierre absente à 4 m, et aucun seuil franchi à 1 m avec 25 dégâts ;
   - dates repères : la veille du début à 23:59, le début à 00:00, la fin à 23:59 et le lendemain à 00:00, heure de Bruxelles ;
   - les changements d'heure sont couverts : 29/03/2026 et 25/10/2026, un jour unique en hiver.

### 0.4 Ce qui change dans l'admin (✨ Micro-bonus)

- **Tableau** :
  - colonnes renommées : « Dégâts par coup (sans bonus) », « Coups par bloc — moyenne sans / avec », « Coups en moins », « Coups économisés pour 100 blocs », « Blocs visés » ;
  - nombres en français (193,92 ; ≈ 1 180) ;
  - « 0 % (aucun) » et « < 0,01 % » sont distingués ;
  - lisible à 390 px : le tableau défile dans son cadre, la page ne déborde pas.
- **« Comment lire cette simulation ? »** (dépliable) :
  - définition de chaque colonne ;
  - exemple guidé : « 5 PV : 1 dégât → 5 coups ; 1,25 → 4 coups » ;
  - moyenne pondérée chiffrée : « 30,9 % × 155,68 + 69,1 % × 193,92 ≈ 182,12 » ;
  - raison d'un gain faible ou nul, et fourchette due au hasard ;
  - hypothèses affichées : PV sans relique, tirages séparés, niveau de Chance, coups manuels seulement.
  Tous les nombres de ces textes viennent de la simulation affichée : aucun n'est inventé.
- **« Blocs possibles à X m »** (dépliable) : chaque bloc avec sa chance d'apparition, ses PV et s'il est visé par le bonus.
- **Calendrier** :
  - encadré « aucun mois/jour coché = tous ; plusieurs conditions = toutes vraies (ET) » ;
  - aides ⓘ : jours entiers de 00:00 à 23:59 à Bruxelles, date de début et date de fin incluses ;
  - dates repères ajoutées pour les bornes « du / au ».
- **Statut** :
  - « 📅 Calendrier : aujourd'hui, ce bonus serait actif s'il était publié » est séparé de « 🔒 Statut réel : brouillon — jamais appliqué au jeu » ;
  - dans la liste, les colonnes deviennent « Calendrier aujourd'hui (si publié) » et « Statut réel » ;
  - le mot « Actif » n'apparaît plus seul pour un brouillon.
- **Souvenir lié** :
  - les deux champs d'identifiants internes sont remplacés par une liste lisible, « Noël sous la mine — Charbon du Père Noël » ;
  - une aide ⓘ explique que c'est un simple lien de préparation ;
  - un ancien lien vers un objet disparu est conservé et marqué « Introuvable ».
- Aides ⓘ également sur « Dégâts ajoutés », « Cible », « Profondeur » et « Chance ».

Fichiers modifiés :
- `server/microBonusDrafts.js` : `simulate`, `explain`, `hypotheses`, `stateSamples`, souvenirs ;
- `server/index.js` : paramètre `luck` de l'aperçu ;
- `public/admin/index.html`, `admin.js` et `admin.css` ;
- tests : `test/micro-bonus-sim-81b.test.js` (nouveau), `test/decimal-damage-81.test.js` et `test/e2e/decimal-damage.e2e.js`.

### 0.5 Tests et déploiement

- `npm test` : 841/841 sur la branche, sur `develop` et sur le SHA exact de release `8cf6674`.
- e2e Chromium `test/e2e/decimal-damage.e2e.js` : 31/31 contrôles (PC 1280, mobile 390, admin PC et admin 390), dont 7 nouveaux #81-B.
  - Limite connue : sur 4 passages, 2 ont expiré dans la partie **joueur** (`strikes`, attente de l'animation du bloc), un code que cette session n'a pas modifié. C'est une instabilité de rythme du test. Le passage complet suivant a réussi.
- Copie de la base de production en `NODE_ENV=production` : empreintes des 6 tables identiques, **aucune table ni colonne ajoutée** (pas de migration).
- Avant de déployer : aucun appel IA en cours (dernier appel à 11:52 UTC).
- **Déploiement `f84e594` → `8cf6674`** par `scripts/deploy.sh` (release) :
  - sauvegarde vérifiée : `~/backups/dig/dig-20261106-140106-pre-deploy-8cf6674.sqlite` ;
  - les 2 domaines répondent 200, version `1.0.0+8cf6674` ;
  - journal sans erreur, `quick_check` ok ;
  - empreintes de la production identiques à la sauvegarde pré-déploiement ;
  - essai invité dans Chromium en production (PC et 390) : dégâts « 1 », `eventBonuses` vide, pas de débordement, aucune erreur.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep f84e594` puis `sudo systemctl restart dig`. Il n'y a ni migration ni changement de `package-lock.json`.

### 0.6 Test fonctionnel #81-B à refaire (environ 4 min)

1. Ouvrir /admin/ (F5), puis ✨ Micro-bonus (brouillons) → ＋ Ajouter → exemple « +0,25 sur la pierre ». Laisser 50 m et Chance 0.
   - **Attendu** : deux lignes séparées, « 📅 … serait actif s'il était publié » et « 🔒 Statut réel : brouillon — jamais appliqué ».
2. **Lire le tableau.**
   - **Attendu**, ligne « 1 » : 193,92 → 182,12, −6,09 %, ≈ 1 180 coups pour 100 blocs, 30,9 % de blocs visés.
   - **Attendu**, lignes 10, 15 et 25 : −0,67 %, −0,32 % et −0,13 % (et non plus 0 %).
3. Déplier **« Comment lire cette simulation ? »**.
   - **Attendu** : l'exemple 5 PV → 4 coups, puis la moyenne « 30,9 % × 155,68 + 69,1 % × 193,92 ≈ 182,12 ».
   - Vérifier la concordance avec le tableau : 182,12 doit être identique.
4. **Calendrier** : cocher novembre et mardi.
   - **Attendu** : le texte devient « les mardis en novembre », et les dates repères indiquent « Serait inactif » le lundi 02/11 à 23:59 et « Serait actif » le mardi 03/11 à 00:00.
   - Décocher ensuite novembre et mardi, puis saisir « Du 24/12 au 24/12 ». **Attendu** : « Pas encore commencé » le 23/12 à 23:59, « Serait actif » le 24/12 à 00:00 et à 23:59, « Serait terminé » le 25/12 à 00:00.
5. **Souvenir lié** : la liste propose « Noël sous la mine — … ». Cliquer sur les ⓘ.
6. Ne pas enregistrer, ou enregistrer : la ligne indique « 🔒 Brouillon — jamais appliqué », et rien ne change en jeu.

### 0.7 Choix techniques faits seul

- **Le simulateur suit le moteur tel qu'il est** : PV tirés séparément de la nature (#32). La règle du moteur ne change pas, et aucun taux n'est modifié.
- **Calcul exact plutôt que tirage aléatoire** dans l'admin : résultat reproductible et sans bruit. Le Monte-Carlo sert uniquement de contrôle dans les tests.
- Champ **Chance** dans la simulation : il fallait répondre à la question « 30,9 % correspond-il aux blocs réellement rencontrés ? ». Plafond : 12, le niveau max de l'amélioration, sans les reliques de Chance.
- Fourchette « 95 % des cas » : écart-type exact et approximation normale, avec le mot « environ ».
- Les textes d'explication sont générés côté serveur, en français seulement : l'admin n'existe qu'en français.

### 0.8 Décisions demandées au propriétaire

Il n'y a aucune nouvelle décision bloquante. Les 3 questions du 05/11 restent ouvertes et non bloquantes (§ 9). Un point est ajouté pour information :

4. **Le bonus vise la nature visible du bloc, pas sa résistance** (conséquence de #32). Un « +0,25 sur la Pierre » joue donc aussi sur une Pierre qui a les PV d'un minerai. Recommandation : garder ce comportement. C'est ce que le joueur voit, et cela ne change pas le moteur.

### 0.9 Reste à faire

- Recette #81-B par le propriétaire.
- Inchangé : activer un vrai bonus (développement dédié, `STACK_CAP` dans le plafond anti-bot, textes NL/ES/IT). Classement : Après lancement.
- À signaler : le test e2e joueur `strikes` est instable (rythme de 150 ms). Ce n'est pas un défaut du jeu. Il faudrait le corriger dans un ticket de robustesse des tests.

---

## 1. État réel — session du 05/11/2026 (20:15, Bruxelles)

**Déployé en production (SHA `5756328`), en attente de recette.**

- Pour les joueurs, rien ne change : tous les dégâts et tous les PV en jeu sont encore des entiers, et l'affichage est le même qu'avant.
- La nouvelle option « Afficher les valeurs précises » est désactivée par défaut.
- **Aucun bonus n'est actif ni transmis au jeu.** Aucune récompense, aucun coût, aucun drop et aucune donnée de joueur n'a été modifié.

Classement MVP : **Après lancement.** C'est une fondation technique sans effet visible tant qu'aucun bonus n'existe. Elle n'est pas bloquante pour partager le MVP.

## 2. Étape A — audit des nombres et des calculs

| Surface | Avant #81 | Constat |
|---|---|---|
| Dégâts par clic (`GameState.damage`) | niveau de pioche + relique « Œil du mineur » (`damage_flat`), entiers | JS `Number` (flottant binaire). Des valeurs fractionnaires ajoutées naïvement donnent des résidus : 1 + 0,1 + 0,2 = 1,3000000000000003. |
| PV max d'un bloc | `ceil(hpBase × (1 + 0,12 (prof − 1)) × (1 − réduction))` | Toujours entier. **Inchangé** : la dureté, le rythme et le calcul serveur des PV réels (#77) restent les mêmes. |
| PV restants (`Blocks.hit`) | `max(0, hp − dégâts)`, destruction si `=== 0` | Avec des flottants, 0,1 × 10 laisse 1,4e-16 PV : il faudrait un 11e coup. Le seuil n'était donc pas fiable avec des décimales. |
| Auto-Dig | `Blocks.hit(niveau + bonus)` toutes les secondes | Même moteur que le clic. Les gains hors ligne sont calculés en `floor` sur des pièces, sans effet sur les PV. |
| Pioche à charges (#71) | coup plein = dégâts, émoussée = 1 | Inchangé. Un futur bonus ne s'appliquerait pas à un coup émoussé. |
| Sauvegarde / reprise (#35) | `block.hp` enregistré, contrôlé par `Number.isFinite` | Ce format accepte déjà des décimales. Côté serveur, `seasons._claimedBlock` ne lit que `hp > 0` et `maxHp`, qui reste entier. |
| Anti-bot (#25 budget, #77 PV réels) | `MAX_CLICK_DAMAGE = 25`, `MAX_AUTODIG_DPS = 20` ; PV réels recalculés | Rien ne change tant qu'aucun bonus n'est actif. **Le jour où un bonus est activé, il faudra ajouter `STACK_CAP` à `MAX_CLICK_DAMAGE`.** Un test l'impose déjà : `GameState.eventBonuses` ne doit jamais être rempli par le code du jeu. |
| Admin des reliques (#64) | `damage_flat` et `autodig_bonus` imposés entiers | **Laissé tel quel.** Autoriser des valeurs décimales pour les reliques est une décision d'économie (#49). |
| Missions (#68), statistiques, saison et classement | comptent des blocs, des clics et la profondeur | Ils ne dépendent pas de la valeur des dégâts : aucun impact. |

Mini plan d'équilibrage :
- ~~Un bonus de +0,25 sur la pierre, avec 1 dégât de base à 50 m, rend la descente environ **2,6 %** plus rapide.~~ **Corrigé le 06/11 (§ 0.3) : −6,09 % de coups** (soit +6,48 % de blocs pour le même nombre de coups). La pierre représente environ 31 % des blocs à cette profondeur.
- Le même bonus ne donne plus que +0,8 % avec 5 dégâts de base, et presque rien au-delà. Ces chiffres viennent du simulateur du panel.
- Un micro-bonus pèse donc surtout en **début de partie**. C'est là que l'avantage au classement serait le plus visible.

## 3. Étape B — ce qui a été livré

**Moteur, calcul en centièmes entiers :**
- `Blocks.hit` calcule PV restants et dégâts en centièmes.
  - Le bloc est détruit quand il ne reste plus aucun centième : le seuil est exact et il ne reste pas de résidu.
  - Des dégâts négatifs, invalides ou inférieurs à 0,005 n'ont aucun effet.
  - Avec des entiers, le résultat est **identique** à avant. Un test le vérifie sur 342 combinaisons.
- `Blocks.hitsToBreak(hp, dmg)` donne le nombre de coups nécessaires.
- `GameState.toCents`, `fromCents` et `normAmount` sont utilisés par les reliques et les améliorations : les dégâts calculés sont ramenés au centième.
- `Blocks.resume` reprend des PV fractionnaires. Les anciennes sauvegardes, avec des PV entiers, sont reprises sans changement.

**Affichage (`public/js/numFmt.js`) :**
- Par défaut, les dégâts sont arrondis à l'entier le plus proche (1,25 → « 1 »).
- Les PV sont arrondis à l'entier supérieur : un bloc encore debout n'affiche jamais « 0 PV ».
- Une valeur positive inférieure à 1 garde ses décimales (0,5 → « 0,5 »).

**Nouvelle option dans Paramètres :**
- Section « Affichage » → « **Afficher les valeurs précises** », désactivée par défaut et mémorisée sur l'appareil (`dig.precise`).
- Elle affiche jusqu'à 2 décimales, sans zéros inutiles, avec le séparateur de la langue (FR 1,25 ; EN 1.25).
- Textes traduits en FR, EN, NL, ES et IT.

**Valeurs exactes dans les détails :**
- La description de la pioche et de l'Auto-Dig, l'aperçu « avant → après » et les bonus des reliques affichent toujours la valeur exacte au centième.
- Un petit bonus reste donc visible même si le minage l'arrondit.

**Point d'entrée des futurs bonus :**
- Le coup manuel passe par `MicroBonus.clickDamage(GameState.damage, GameState.eventBonuses, { block })`.
- `eventBonuses` est toujours vide, n'est pas sauvegardé et n'est jamais transmis par le serveur.
- L'Auto-Dig n'est volontairement pas concerné.

## 4. Étape C — micro-bonus en brouillon seulement

**Modèle déclaratif (`public/js/microBonus.js`, partagé entre le jeu et le serveur) :**
- Type : `damage_flat`.
- Intensité : de 0,01 à 1, au plus 2 décimales. Une valeur hors bornes est **refusée**, jamais tronquée en silence.
- Cible : tous les blocs, une catégorie ou un bloc.
- Calendrier : dates de début et de fin incluses, mois, jours de la semaine. Toutes les conditions se cumulent (ET) et s'évaluent sur la date civile **Europe/Brussels**.
- Cumul : addition des bonus actifs, total plafonné à `STACK_CAP = 1`.
- Un souvenir d'événement peut être lié (`source`) sans modifier l'objet.
- Textes et états disponibles en FR et EN : « +0,25 dégât par coup sur le bloc « Pierre » — les lundis », « Actif actuellement », « Inactif — actif les lundis », « Terminé le … », « Commence le … ».

**Panel admin, nouvelle rubrique « ✨ Micro-bonus (brouillons) » (Contenu & événements, `#microbonus`) :**
- Liste compacte, et fiche modale protégée contre la perte de saisie (#61).
- 4 exemples fictifs non validés, chargeables en un clic : +0,25 sur la pierre, +0,1 le lundi, +0,2 en novembre, +0,15 sur les minerais pendant 30 jours.
- « Aperçu et simulation » affiche :
  - le texte FR/EN de l'effet ;
  - l'état qu'aurait le bonus aujourd'hui s'il était activé ;
  - son état à des dates repères : lundi 23:59 ↔ mardi 00:00, 31/10 ↔ 01/11 ;
  - une simulation des coups moyens par bloc pour 1 à 25 dégâts de base ;
  - des avertissements, par exemple « effet permanent : avantage durable au classement ».
- Enregistrer, archiver et désarchiver sont possibles ; chaque écriture est journalisée.

**Garde-fous en base et côté serveur :**
- Table `micro_bonus_drafts`, avec `CHECK (status = 'draft')`, et table `micro_bonus_draft_log`. Ce sont des **ajouts seuls**.
- L'API refuse tout autre statut : « Activation impossible… ».
- Seules les routes `/api/admin/micro-bonuses*` existent, toutes protégées par `requireAdmin`. Aucune route joueur ne lit ces tables.

## 5. Équité — alternatives au bonus permanent (à arbitrer)

1. **Bonus temporaire** (dates ou mois) : actif seulement pendant l'événement, puis le souvenir reste en collection sans effet. Pas d'avantage durable. **Recommandé.**
2. **Bonus plafonné au cumul** : `STACK_CAP` à 0,25 ou 0,5 au lieu de 1. L'écart maximal entre joueurs reste ainsi borné.
3. **Bonus de confort, sans effet au classement** : par exemple un bonus limité à certaines catégories comme les coffres, ou désactivé pendant la saison compétitive.
4. **Rattrapage par le jeu** : un joueur qui a raté l'événement peut obtenir plus tard le même effet (mission, collection), sans paiement.

Le pay-to-win est exclu : aucun bonus n'est lié à un achat.

## 6. Tests et vérifications

**Automatisés :**
- `test/decimal-damage-81.test.js` : 12 tests.
  - Les entiers donnent exactement le même résultat qu'avant.
  - 0,1 × 10 = 1 coup sur 10 ; 5 PV en 4 coups de 1,25 ; 12 PV en 10 coups de 1,3 ; dégâts négatifs et NaN sans effet.
  - 3 + 0,1 + 0,2 = 3,3 pour les reliques.
  - Sauvegarde et reprise de PV fractionnaires, y compris les anciennes sauvegardes entières.
  - Affichage FR et EN.
  - Validation des bonus.
  - Calendrier : lundi↔mardi, 31/10↔01/11, 30/11↔01/12, passage à l'heure d'été du 29/03.
  - Ciblage et cumul plafonné.
  - Brouillons : la contrainte CHECK refuse un statut `active` posé directement en SQL.
  - Aucune route joueur.
- Tests existants adaptés : anti-bot (le coup passe par MicroBonus, `eventBonuses` n'est jamais rempli), pioche à charges, navigation admin.
- **Suite complète : 820/820** sur la branche et **820/820** sur le SHA exact de la release `5756328`.

**Navigateur :**
- Chromium, serveur de test port 3101, base `test-81.sqlite` supprimée ensuite : `test/e2e/decimal-damage.e2e.js`, **26/26** sur PC 1280×900, mobile 390×844 et admin.
- Valeurs entières par défaut :
  - 1,25 affiché « 1 » ;
  - 3,75 PV affichés « 4 / 5 HP » ;
  - un bloc de 5 PV détruit en 4 coups.
- Avec l'option précise :
  - « 1,25 » et « 3,75 / 5 HP » ;
  - après F5, l'option est conservée et les PV 3,75 sont repris.
- Exemple +0,25 **actif seulement dans la page de test** : 5 PV détruits en 4 coups.
- Admin : aperçu, brouillon enregistré, rien transmis au jeu.
- Aucune erreur console, aucun débordement horizontal.

**Non vérifié :**
- Le rendu sur un vrai téléphone.
- Les textes d'effet en NL et ES : ils ne servent qu'au moment d'une activation.

**Données des joueurs :** aucune réécriture. Seules 2 tables vides ont été ajoutées.

## 7. Déploiement

**Release `5756328`** (develop = merge `5756328` du code `1f8df1d`) :
- `npm ci` ; tests 820/820.
- Copie de la base de production démarrée en `NODE_ENV=production` sur le port 3122 :
  - `/health` OK ;
  - version `1.0.0+5756328` ;
  - **empreintes des 6 tables joueurs identiques** ;
  - `micro_bonus_drafts` vide ;
  - `quick_check` ok ;
  - copie supprimée.

**Mise en ligne :**
- Avance rapide de `main` : `326b31d` → `5756328`.
- `scripts/deploy.sh` (script de la release) : sauvegarde vérifiée `~/backups/dig/dig-20261105-201320-pre-deploy-5756328.sqlite`, puis service vérifié.

**Après déploiement :**
- dig.lodygames.com et dig.lodylands.com répondent 200, `/api/version` = `1.0.0+5756328`.
- `/api/admin/micro-bonuses` sans authentification renvoie 401.
- Journal du service sans erreur ; `quick_check` ok.
- Empreintes des tables joueurs : seule la sauvegarde d'un joueur en train de jouer a avancé (révision +1). C'est une progression, sans aucune perte.
- Chromium en invité sur la production (PC et 390 px) : dégâts « 1 », PV entiers, `eventBonuses` vide, aucune erreur.

**Retour arrière :** `git -C /home/ubuntu/Dig reset --keep 326b31d` puis `sudo systemctl restart dig`. Aucune modification de dépendance. Les tables ajoutées peuvent rester en place.

### Recette courte pour le propriétaire (environ 4 minutes)

1. **Niveau entier par défaut** : jouer normalement. Les dégâts en haut de l'écran et les PV du bloc s'affichent comme avant (entiers) et les blocs cassent au même rythme.
2. **Valeurs précises** : ⚙ Paramètres → « Affichage » → cocher « Afficher les valeurs précises ».
   - Les valeurs restent entières aujourd'hui, car aucun bonus fractionnaire n'existe. Par exemple « 1 », « 12 / 12 HP ».
   - Après F5, la case est toujours cochée.
   - La décocher remet l'affichage par défaut.
3. **Coups fractionnaires** : à vérifier dans l'admin, sans rien toucher en jeu.
   - Ouvrir /admin/ (F5) → Contenu & événements → ✨ Micro-bonus (brouillons) → « ＋ Ajouter » → exemple « +0,25 sur la pierre ».
   - Le tableau de simulation montre moins de coups par bloc avec le bonus (par exemple 193,92 → ~~188,98~~ 182,12 à 50 m avec 1 dégât — corrigé le 06/11, § 0.3).
   - Le calcul réel du jeu a été vérifié dans le parcours automatique : 5 PV détruits en 4 coups de 1,25.
4. **Sauvegarde / F5** : recharger la page en plein minage. Le bloc reprend avec les mêmes PV.
5. **Bonus en brouillon seulement** :
   - Enregistrer l'exemple : la ligne affiche « … — brouillon, inactif en jeu ».
   - Dans le jeu, rien ne change.
   - L'archiver ensuite si vous le souhaitez ; rien n'est supprimé.

## 8. Choix techniques faits seul

- **Centièmes entiers (virgule fixe) plutôt que flottants accumulés.**
  - Les PV restants sont stockés au centième, par exemple `8.75`, et non en nombre de centièmes. La sauvegarde reste donc lisible et compatible avec les anciens clients et le serveur.
  - Chaque coup recalcule en entiers : il n'y a pas d'accumulation d'erreurs.
- **PV max des blocs toujours entiers (`ceil`)** : la dureté et le calcul serveur #77 restent inchangés. Seuls les dégâts et les PV restants deviennent fractionnaires.
- **Affichage arrondi** : dégâts à l'entier le plus proche, PV à l'entier supérieur (pour ne jamais afficher « 0 PV » sur un bloc encore debout).
- **Option mémorisée sur l'appareil** (`localStorage`), comme le consentement publicitaire. Il n'existe pas aujourd'hui de préférences de compte côté serveur.
- **Bonus limités aux coups manuels** : pas l'Auto-Dig, pour ne pas amplifier le jeu inactif, et pas la pioche émoussée (#71).
- **Brouillons dans une table dédiée, pas dans `monthly_event_items`** :
  - un événement planifié est figé (#56) ;
  - lier un bonus ne doit modifier ni l'objet, ni son historique, ni ses chances.
- **Reliques laissées en valeurs entières** : passer à des valeurs décimales relève de #49.

## 9. Décisions demandées au propriétaire

Aucune n'est bloquante. Ces décisions ne seront utiles qu'au moment d'activer un premier bonus.

1. **Forme d'un premier bonus d'événement** :
   - (a) temporaire, actif pendant l'événement seulement ;
   - (b) permanent mais plafonné ;
   - (c) confort, hors classement.

   Recommandation : **(a)**, avec un plafond de cumul de 0,5.
2. **Plafond de cumul `STACK_CAP`** : 1 dégât aujourd'hui (borne technique). Recommandation : 0,5 si des effets permanents sont envisagés.
3. **Préférence « valeurs précises »** : mémorisée par appareil aujourd'hui. Souhaitez-vous qu'elle suive le compte ? Recommandation : pas avant le lancement.

## 10. Reste à faire (Après lancement)

- **Activation réelle d'un bonus**, sur décision du propriétaire :
  - transmission serveur des bonus d'objets possédés, jamais pris au client ;
  - `MAX_CLICK_DAMAGE += STACK_CAP` dans l'anti-bot ;
  - contrôle par #77 ;
  - texte de la fiche objet du joueur traduit en NL, ES et IT ;
  - coordination avec #56, #39 et #49.
- Éventuelles valeurs décimales pour les reliques (#64/#49), si l'économie le décide.
