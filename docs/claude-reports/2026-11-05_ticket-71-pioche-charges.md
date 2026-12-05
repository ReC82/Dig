# Ticket #71 — Pioche à charges : implémentation bêta et remplacement des skins en boutique

- Ticket : [#71 — [P1] Pioche à charges — implémentation bêta et remplacement des skins en boutique](https://github.com/ReC82/Dig/issues/71)
- Session : 05/11/2026 (nuit), branche `feature/71-pioche-charges`
- Classement : **Après lancement** (mécanique d'économie nouvelle, livrée désactivée ; ne bloque pas le MVP public)

## 1. État réel

**Déployé en production (SHA `497b52a`) — en attente de recette.**

La mécanique est en production **désactivée (drapeau OFF)** : pour les joueurs, le seul changement visible est la
disparition de la section « Skins de pioche » de la boutique (articles jamais achetables : aucun paiement branché,
aucun skin possédé en base). La recette se fait en activant le mode **« Testeurs seulement »** pour ton compte.

## 2. Ce qui a été fait

### Étude avant de coder (demandée par le ticket)

Outil : `tools/balance/pickaxe-charges-sim.js` (réutilise le simulateur de saisons de #49 : vrai code du jeu, catalogue
de blocs publié, achats d'améliorations, gains hors ligne, profils de joueurs). Médianes sur 200 saisons de 7 jours,
nouveau joueur. Commande : `node tools/balance/pickaxe-charges-sim.js --runs 200`.

**Constat principal : un clicker se joue à 2–6 coups par seconde.** Une réserve de 100 coups dure donc 20 à 50
secondes de jeu actif, alors que la recharge à 10 s/coup ne rend que 6 coups par minute. Avec les chiffres
exploratoires (100 coups, 10 s/coup), la pioche est émoussée **95 % du temps** pour tous les profils actifs et la
profondeur de saison baisse de **50 à 60 %**.

| Profil (profondeur de saison au jeu actuel) | Exploratoire 100 / 10 s | **Bêta 1 500 / 3 s (défaut)** | 3 000 / 2 s | 5 000 / 1 s |
|---|---|---|---|---|
| Occasionnel lent, 20 min/j à 2 clics/s (211 m ≈ ton rythme) | −52 %, 1re panne après 0,9 min | **−12 %, 1re panne après 15 min** | 0 % | 0 % |
| Débutant, 20 min/j à 4 clics/s (309 m) | −58 %, panne après 0,5 min | **−34 %, panne après 7 min** | −13 % | 0 % |
| Régulier, 1 h/j (991 m) | −60 % | **−43 %** | −31 % | −13 % |
| Assidu, 3 h/j (2 054 m) | −63 % | **−54 %** | −47 % | −34 % |
| Automatique, 15 min/j + 8 h d'Auto-Dig (693 m) | −21 % | **0 %** | 0 % | 0 % |

Lecture : plus un joueur clique longtemps d'affilée, plus il est freiné ; l'Auto-Dig n'étant pas concerné, le profil
« automatique » n'est presque pas touché. Tableau complet (9 réglages × 5 profils, part des coups à pleine
puissance, pannes par jour) : sortie de la commande ci-dessus. Une usure en blocs n'a pas été étudiée (rejetée par le
ticket).

**Valeurs de départ retenues (prudentes, NON validées, toutes réglables dans l'admin)** : 1 500 coups, recharge
3 s/coup (réserve pleine en 75 min), bonus de retour à 10 % de la réserve. Pour ton rythme, la panne arrive après
~15 min de clics continus : la mécanique se voit pendant la recette sans casser la partie. Les arbres reprennent les
**ratios** de l'étude exploratoire (capacité ×1 → ×15, recharge ×1 → ×0,3), avec des prix en gemmes prudents
5/10/20/40/80/150/300 (605 💎 par arbre au total ; un joueur régulier gagne ~25 💎 par saison d'après #49). Recharge
en pièces : 3 pièces par charge à 1 m, indexé comme la récompense des blocs (+5 %/m) — à 100 m, +50 % de 1 500 coups
= 750 coups pour 13 388 pièces.

### Règles implémentées

- **Chaque frappe manuelle à pleine puissance consomme 1 charge**, quels que soient les PV du bloc ou la profondeur.
- **À 0 charge : pioche émoussée**, 1 dégât par coup, bonus de la pioche désactivés (niveau de pioche et relique
  Œil du mineur), améliorations conservées. Pendant la panne, les coups ne consomment rien et la réserve se recharge ;
  les bonus reviennent au **seuil de reprise** (10 % par défaut) — pas de yo-yo « 1 charge / 1 gros coup ».
- **Recharge automatique continue, y compris hors ligne** (calculée sur l'horodatage de la réserve).
- **Non concernés** : Auto-Dig (pas de clic manuel), bonus de pièces (Sac, reliques, boosts), Chance. Il n'existe pas
  de bombe dans le jeu (rien à exclure).
- **Aucun blocage, aucun achat imposé, aucun achat automatique**, aucune gemme dépensée sans confirmation.

### Boutique — « Pioche et entretien » remplace « Skins de pioche »

- Audit : les skins (Pioche dorée / diamant) étaient des articles en euros, **jamais achetables** (#11 : aucun
  paiement branché) ; en production, **0 sauvegarde** avec un skin et **0 achat** dans `gem_shop_purchases`. Rien à
  migrer. Le code d'affichage d'un skin possédé est conservé (aucun droit retiré), ainsi que les articles « skin » de
  la boutique en gemmes de #49 (fermée, non touchée).
- Section visible seulement quand la mécanique est active pour le joueur : état de la réserve, **deux améliorations
  permanentes en gemmes** (niveau, valeur actuelle → suivante, prix ; confirmation avec avant/après, prix et solde
  restant), **recharges +10/25/50 %** (charges réellement ajoutées et coût affichés sur la carte ; jamais de
  surfacturation près du maximum ; réserve pleine = rien à vendre).
- Sous le bloc : jauge bleue « ⛏ Réserve : n / cap coups · +1 toutes les 3 s », grise et orange en panne
  « 🪫 Pioche émoussée… bonus de retour dans … » avec un bouton « Recharger » vers la boutique ; la statistique
  « Dégâts » affiche « 1 🪫 » ; messages à la panne et au retour des bonus.

### Persistance, multi-appareils, saisons

- État dans la sauvegarde (`pickaxe` : réserve, horodatage, panne, niveaux, compteurs) — champ facultatif, sans
  changement de version ; une ancienne sauvegarde démarre réserve pleine.
- **Conservé** par le bouton reset du joueur, le changement de saison, le reset admin partiel et le changement
  d'appareil (sauvegarde cloud ; vérifié en navigateur : réserve reprise sur un 2e appareil). Remis à neuf par la
  déconnexion (comme toute la progression locale) et par le **reset complet de test #75** (nouveau personnage, gemmes
  à 0 : niveaux à 0 aussi ; la restauration d'un essai les rend).
- Registre de gemmes (#49) : la montée des niveaux est déduite comme une dépense (comme l'Auto-Dig), jamais deux fois,
  sans fausse « perte client » ; colonne `gem_accounts.ref_pickaxe` ajoutée (registre en mode OFF en production).

### Admin — Jeu & progression → 🔋 Pioche à charges

- **Drapeau** : OFF (défaut, arrêt d'urgence en moins d'une minute, rien n'est effacé) / **Testeurs seulement**
  (pseudos) / Tous (double confirmation).
- **Réglages** journalisés (ancienne valeur conservée, journal en ajout seul) : capacité, recharge, seuil, prix d'une
  charge, arbres (multiplicateurs et prix), formules de recharge, recharges proposées ou non ; validation lisible côté
  serveur ; saisies protégées (#61). Aperçu des niveaux, prix et recharges à 100 m.
- **Anti-fraude (observation)** : à chaque sauvegarde, sur le temps du **serveur** : réserve au-dessus de la capacité,
  recharge trop rapide, coups pleins au-delà des charges disponibles, niveau hors barème. Écarts listés dans l'admin
  (au plus un par type et par minute), **sauvegarde jamais modifiée, aucune sanction automatique**. Joueurs observés
  listés.

### Fichiers

`server/pickaxeCharges.js` (nouveau), `server/index.js` (routes `GET /api/pickaxe/config`, `GET /api/admin/pickaxe`,
`PUT /api/admin/pickaxe/settings`, observation à la sauvegarde), `server/gemLedger.js` (dépenses des arbres),
`public/js/pickaxeCharges.js` (nouveau, moteur), `public/js/main.js`, `gameState.js`, `save.js`, `index.html`,
`css/style.css`, `i18n.js` (FR/EN/NL/ES) + `i18n/it.json` et `locales/it.js` (italien 100 %), admin
(`index.html`, `admin.js`), `tools/balance/economy-sim.js` (option `charges`, résultats existants inchangés),
`tools/balance/pickaxe-charges-sim.js` (nouveau), `test/pickaxe-charges.test.js` (nouveau), `test/antibot.test.js`.

## 3. Base de données (migration)

Uniquement des **ajouts** idempotents : tables `pickaxe_charge_settings`, `pickaxe_charge_audit` (ajout seul),
`pickaxe_charge_state`, `pickaxe_charge_anomalies`, colonne `gem_accounts.ref_pickaxe` (défaut `'{}'`). Aucune
donnée joueur réécrite. Testé sur une copie de la base de production (voir Déploiement).

## 4. SHA, branche, procédure de test

- Branche `feature/71-pioche-charges` (commit `9261c1a`), **`develop` = `497b52a`** (merge, arbre identique au
  commit testé).
- Automatique : `npm test` → **730/730** sur la branche ; release `497b52a` : **730/730**.
- `node --test test/pickaxe-charges.test.js` (11 tests : réglages, drapeau, moteur, recharges, arbres, sauvegarde,
  anti-fraude, registre de gemmes, boutique, simulation, HTTP de bout en bout).
- Navigateur (Chromium, serveur de test port 3101, base de test) : PC 1280×900 et mobile 390×844 — jauge, panne à
  1 dégât, « Dégâts 1 🪫 », bouton Recharger → section boutique, plus de skins, réserve reprise sur le 2e appareil,
  aucune erreur JavaScript ; admin : bandeau, réglages, refus lisible d'un barème invalide, joueur observé, 0 écart
  sur un jeu normal.

## 5. Vérifications, limites, impact joueurs

- Drapeau OFF : configuration publique `{ enabled: false }`, jeu strictement inchangé (hors section skins retirée).
- **Limites connues** : le moteur reste côté navigateur comme tout le jeu ; l'anti-fraude observe et signale, il ne
  corrige ni ne sanctionne (décision à prendre plus tard). Les prix des recharges et des arbres ne sont pas dans les
  « règles économiques » de #49 (réglages propres à la pioche, en attendant la décision #49). Le registre de gemmes
  déduit les dépenses aux prix en vigueur au moment du relevé (si tu changes un prix entre l'achat et la sauvegarde,
  le registre utilise le nouveau prix ; registre OFF en production).
- Impact joueurs : aucune donnée existante modifiée ; mode OFF par défaut.

## 6. Déploiement

- SHA déployé : **`497b52a`** (`main` avancé en avance rapide depuis `7b70f6e`), le 05/11/2026 à 02:47 (Bruxelles),
  par `scripts/deploy.sh` de la release ; `npm ci` non nécessaire (dépendances inchangées).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261105-024739-pre-deploy-497b52a.sqlite`.
- Avant : tests complets 730/730 sur le SHA exact ; copie de la base de production démarrée en mode production
  (port 3122) : `/health` et `/api/version` OK, empreintes (lignes + hachage des colonnes) de `users`, `user_saves`,
  `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après, seules des tables et une
  colonne ajoutées, `quick_check` ok ; copie supprimée. Aucune génération IA en cours au moment du redémarrage.
- Après : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+497b52a`,
  `/api/pickaxe/config` = `{"enabled":false}` ; journal du service sans erreur ; `pragma quick_check` = ok ;
  empreintes joueurs identiques à la sauvegarde pré-déploiement ; Chromium PC et mobile (invité) : jeu chargé, jauge
  absente, plus de skins en boutique, aucune erreur JavaScript.
- Retour arrière immédiat possible : `git -C /home/ubuntu/Dig reset --keep 7b70f6e` puis `sudo systemctl restart dig`
  (aucun `npm ci` nécessaire). Plus simplement, le drapeau reste OFF : rien n'est actif pour les joueurs.

### Test fonctionnel à faire par le propriétaire

1. Admin → **Jeu & progression → 🔋 Pioche à charges** : Mode « Testeurs seulement », Testeurs = ton pseudo,
   « Appliquer l'activation ». (Pour voir la panne vite : Capacité de base = 30, Enregistrer ; remets 1 500 ensuite.)
2. Dans le jeu (attendre ≤ 1 min ou recharger la page) : sous le bloc, « ⛏ Réserve pleine : 1 500 coups ».
3. Mine : la réserve baisse d'1 par coup. À 0 : jauge grise, « 🪫 Pioche émoussée : 1 dégât par coup — bonus de
   retour dans … », « Dégâts 1 🪫 », message. Tu continues à miner. Au seuil : message « Pioche affûtée ».
4. **Boutique** : plus de « Skins de pioche » ; section « ⛏ Pioche et entretien » : améliore la capacité (5 💎,
   confirmation avec avant/après) ; recharge +10 % en pièces (coût et coups ajoutés affichés).
5. Ferme le jeu quelques minutes puis rouvre : la réserve a remonté (recharge hors ligne). Ouvre sur ton téléphone :
   même réserve, mêmes niveaux.
6. Arrêt d'urgence : Mode OFF → la jauge et la section disparaissent en moins d'une minute.

Résultat attendu : minage jamais bloqué, panne lisible, achats affichés avant paiement, niveaux conservés.

## 7. Choix techniques faits seul

- **Valeurs de départ 1 500 / 3 s / 10 %** au lieu de 100 / 10 s : les chiffres exploratoires rendent la pioche
  émoussée 95 % du temps (étude ci-dessus) ; le ticket demande des valeurs prudentes et ajustables.
- **Pendant la panne, les coups ne consomment rien** ; reprise des bonus au seuil (le ticket suggérait 10 %).
- « Bonus propres de la pioche » = niveau de pioche + relique Œil du mineur (dégâts par clic) ; Sac, reliques de
  pièces, boosts, Chance et Auto-Dig **non** concernés.
- Arbres = multiplicateurs de la base (les ratios de l'étude) pour garder la cohérence si la base change.
- Prix d'une recharge indexé sur la profondeur (+5 %/m, comme la récompense des blocs) : un prix fixe serait trop
  cher en surface et négligeable en profondeur.
- Drapeau à 3 positions avec **mode testeurs** : recette possible en production sans toucher les autres joueurs.
- Anti-fraude en **observation** (même principe que le registre de gemmes #49) ; contrôles sur le temps serveur pour
  ne pas dépendre de l'horloge du navigateur.
- Recharge en pièces sans confirmation (achat récurrent, coût affiché sur le bouton) ; achat en gemmes avec
  confirmation.

## 8. Décisions demandées au propriétaire

1. **Valeurs de la bêta** (après ta recette) : garder 1 500 coups / 3 s (recommandé pour commencer), ou plus
   doux (3 000 / 2 s : quasi invisible pour un joueur occasionnel), ou plus dur ? La règle « 1 charge par coup »
   freine fortement les longues sessions de clics quelle que soit la valeur (voir tableau).
2. **Activation pour tous** : quand et avec quels prix (gemmes des arbres, pièces par charge) ? Recommandation :
   après la recette et la décision #49 sur l'économie des gemmes.
3. **Anti-fraude** : les écarts doivent-ils un jour avoir une conséquence (coups comptés « suspects » pour le
   classement, comme #74) ? Recommandation : observer d'abord pendant la bêta.

## 9. Reste à réaliser

- Selon tes réponses : valeurs définitives, activation générale, éventuelle conséquence des écarts.
- Après lancement : intégrer les prix de la pioche aux règles économiques versionnées de #49 si tu le souhaites.

---

# Session du 08/11/2026 — activation pour tous (décision du propriétaire)

- Ticket : [#71 — Pioche à charges](https://github.com/ReC82/Dig/issues/71) — commentaires du propriétaire
  [6722089054](https://github.com/ReC82/Dig/issues/71#issuecomment-6722089054) et
  [6722135142](https://github.com/ReC82/Dig/issues/71#issuecomment-6722135142).
- Classement : **Bloquant MVP public** (le propriétaire en fait une protection P0 pour la bêta collègues du 09/11).

## 1. État réel

**Déployé en production (SHA `edf25f2`) et ACTIF POUR TOUS — en attente de recette.**
Configuration effective constatée en production : mode **Tous**, **5 000 coups**, **+1 toutes les 2 s**, reprise
des bonus à 10 % ; arbres en gemmes et recharges en pièces **inchangés** (tels que développés le 05/11). La jauge
« ⛏ Réserve pleine : 5 000 coups » s'affiche dans le jeu (constaté en production, PC 1280×900 et mobile 390×844).

## 2. Ce qui a été fait

### Simulation demandée avant activation

Outil ajouté : `tools/balance/pickaxe-night-sim.js` (simulateur de saisons de #49, vrai code du jeu). Ajouts :
profil **bot nocturne** (8 clics/s pendant 8 h, toutes les nuits), **recharges en pièces** (la formule +50 % est
achetée dès la panne si elle est payable, au prix réel du jeu), **arbres en gemmes au maximum**. Mesure principale :
**blocs détruits au clic** (critère du classement, #73). Médianes sur 100 saisons de 7 jours, nouveau joueur.
Commande : `node tools/balance/pickaxe-night-sim.js --runs 100`.

#### Occasionnel lent (20 min/j à 2 clics/s, 4 j/7)

| Réglage | Profondeur (m) | Perte | Blocs au clic (#73) | Perte | Coups à pleine puissance | Recharges achetées | Pièces en recharges |
|---|---|---|---|---|---|---|---|
| jeu actuel (OFF) | 210 | — | 209 | — | — | — | — |
| 1 500/3 s | 186 | 11 % | 185 | 11 % | 72 % | 0 | 0 |
| 1 500/3 s + recharges +50 % | 194 | 8 % | 193 | 8 % | 79 % | 1 | 22 838 |
| 5 000/2 s (activé) | 210 | 0 % | 209 | 0 % | 100 % | 0 | 0 |
| 5 000/2 s + recharges +50 % | 210 | 0 % | 209 | 0 % | 100 % | 0 | 0 |
| 5 000/2 s, arbres au max (75 000/0,6 s) | 210 | 0 % | 209 | 0 % | 100 % | 0 | 0 |
| arbres au max + recharges +50 % | 210 | 0 % | 209 | 0 % | 100 % | 0 | 0 |

#### Débutant (20 min/j, 4 j/7)

| Réglage | Profondeur (m) | Perte | Blocs au clic (#73) | Perte | Coups à pleine puissance | Recharges achetées | Pièces en recharges |
|---|---|---|---|---|---|---|---|
| jeu actuel (OFF) | 309 | — | 308 | — | — | — | — |
| 1 500/3 s | 203 | 34 % | 202 | 34 % | 37 % | 0 | 0 |
| 1 500/3 s + recharges +50 % | 236 | 24 % | 235 | 24 % | 53 % | 5 | 109 915 |
| 5 000/2 s (activé) | 309 | 0 % | 308 | 0 % | 100 % | 0 | 0 |
| 5 000/2 s + recharges +50 % | 309 | 0 % | 308 | 0 % | 100 % | 0 | 0 |
| 5 000/2 s, arbres au max (75 000/0,6 s) | 309 | 0 % | 308 | 0 % | 100 % | 0 | 0 |
| arbres au max + recharges +50 % | 309 | 0 % | 308 | 0 % | 100 % | 0 | 0 |

#### Régulier (1 h/j, 7 j/7, bonus pub)

| Réglage | Profondeur (m) | Perte | Blocs au clic (#73) | Perte | Coups à pleine puissance | Recharges achetées | Pièces en recharges |
|---|---|---|---|---|---|---|---|
| jeu actuel (OFF) | 989 | — | 948 | — | — | — | — |
| 1 500/3 s | 565 | 43 % | 499 | 47 % | 22 % | 0 | 0 |
| 1 500/3 s + recharges +50 % | 924 | 7 % | 873 | 8 % | 84 % | 111 | 8 131 599 |
| 5 000/2 s (activé) | 813 | 18 % | 762 | 20 % | 57 % | 0 | 0 |
| 5 000/2 s + recharges +50 % | 957 | 3 % | 915 | 4 % | 91 % | 22 | 5 914 506 |
| 5 000/2 s, arbres au max (75 000/0,6 s) | 989 | 0 % | 948 | 0 % | 100 % | 0 | 0 |
| arbres au max + recharges +50 % | 989 | 0 % | 948 | 0 % | 100 % | 0 | 0 |

#### Assidu (3 h/j + 4 h onglet ouvert)

| Réglage | Profondeur (m) | Perte | Blocs au clic (#73) | Perte | Coups à pleine puissance | Recharges achetées | Pièces en recharges |
|---|---|---|---|---|---|---|---|
| jeu actuel (OFF) | 2 057 | — | 1 958 | — | — | — | — |
| 1 500/3 s | 943 | 54 % | 775 | 60 % | 12 % | 0 | 0 |
| 1 500/3 s + recharges +50 % | 1 967 | 4 % | 1 841 | 6 % | 92 % | 492 | 72 052 623 |
| 5 000/2 s (activé) | 1 225 | 40 % | 1 085 | 45 % | 29 % | 0 | 0 |
| 5 000/2 s + recharges +50 % | 1 984 | 4 % | 1 870 | 5 % | 93 % | 118 | 58 809 241 |
| 5 000/2 s, arbres au max (75 000/0,6 s) | 2 057 | 0 % | 1 958 | 0 % | 100 % | 0 | 0 |
| arbres au max + recharges +50 % | 2 057 | 0 % | 1 958 | 0 % | 100 % | 0 | 0 |

#### Automatique (15 min/j + 8 h onglet)

| Réglage | Profondeur (m) | Perte | Blocs au clic (#73) | Perte | Coups à pleine puissance | Recharges achetées | Pièces en recharges |
|---|---|---|---|---|---|---|---|
| jeu actuel (OFF) | 692 | — | 279 | — | — | — | — |
| 1 500/3 s | 692 | 0 % | 279 | 0 % | 99 % | 0 | 0 |
| 1 500/3 s + recharges +50 % | 692 | 0 % | 279 | 0 % | 100 % | 1 | 11 250 |
| 5 000/2 s (activé) | 692 | 0 % | 279 | 0 % | 100 % | 0 | 0 |
| 5 000/2 s + recharges +50 % | 692 | 0 % | 279 | 0 % | 100 % | 0 | 0 |
| 5 000/2 s, arbres au max (75 000/0,6 s) | 692 | 0 % | 279 | 0 % | 100 % | 0 | 0 |
| arbres au max + recharges +50 % | 692 | 0 % | 279 | 0 % | 100 % | 0 | 0 |

#### Bot nocturne (8 clics/s pendant 8 h, 7 nuits/7)

| Réglage | Profondeur (m) | Perte | Blocs au clic (#73) | Perte | Coups à pleine puissance | Recharges achetées | Pièces en recharges |
|---|---|---|---|---|---|---|---|
| jeu actuel (OFF) | 4 075 | — | 4 074 | — | — | — | — |
| 1 500/3 s | 1 273 | 69 % | 1 272 | 69 % | 5 % | 0 | 0 |
| 1 500/3 s + recharges +50 % | 3 900 | 4 % | 3 899 | 4 % | 92 % | 1 874 | 528 427 427 |
| 5 000/2 s (activé) | 1 437 | 65 % | 1 436 | 65 % | 8 % | 0 | 0 |
| 5 000/2 s + recharges +50 % | 3 851 | 5 % | 3 850 | 5 % | 91 % | 529 | 494 567 065 |
| 5 000/2 s, arbres au max (75 000/0,6 s) | 2 935 | 28 % | 2 934 | 28 % | 53 % | 0 | 0 |
| arbres au max + recharges +50 % | 4 075 | 0 % | 4 074 | 0 % | 100 % | 21 | 315 742 509 |


### Ce que montrent les chiffres

1. **Incompatibilité vérifiée de 1 500 coups / 3 s** : un débutant (20 min/jour à 4 clics/s) perdrait **34 %** de
   ses blocs, avec une première panne après ~7 min de clics, donc dès la première partie des collègues. Ton commentaire
   autorisait « un réglage plus doux avec rapport explicite » dans ce cas : **5 000 coups / 2 s** a été activé.
   - Joueur occasionnel et débutant : **0 % de perte** (contre 11 % et 34 %).
   - Bot nocturne sans recharge : **−65 %** de blocs (contre −69 %) : le frein reste presque intact.
   - Joueur régulier 1 h/j : −20 % sans recharge, **−4 %** s'il achète des recharges en pièces. Assidu 3 h/j : −45 %
     sans recharge, −5 % avec.
   - Auto-Dig (onglet ouvert) : 0 % (non concerné, comme prévu).
2. **Les pièces abondantes permettent des recharges quasi illimitées** : un bot qui achète la recharge dès la panne ne
   perd plus que **~5 %** (il gagne plus de pièces à pleine puissance qu'il n'en dépense : 495 M dépensées en
   recharges pour ~890 M gagnées par saison). Il n'y a pas de « profit » au sens strict (une recharge ne rapporte pas
   de pièces), mais elle s'autofinance. **Le frein ne vaut donc que contre un autocliqueur simple** (clic toujours au
   même endroit, qui n'ouvre pas la boutique), pas contre un script qui clique aussi sur « Recharger ». Rien n'a été
   changé aux prix (tu n'as pas validé de nouveau coût) ; décision demandée ci-dessous.
3. **Gemmes / pay-to-win** : les deux arbres coûtent 605 💎 chacun au total ; aucune gemme ne s'achète en euros
   (achats réels désactivés, #11 ; lot de fragments #85 désactivé). Arbres au maximum = plus aucune perte pour un
   humain. Un bot aux arbres maximaux perd encore 28 % sans recharge. Pas de pay-to-win en argent réel ; c'est un
   avantage de progression en gemmes du jeu.
4. **Deux appareils, hors ligne, état 0** : déjà couverts par les tests automatiques (recharge sur l'horodatage,
   réserve dans la sauvegarde cloud, pioche émoussée à 1 dégât, jamais de blocage). Vérifié à nouveau : 13/13.
5. **Joueur réel ou testeur** : le mode « Tous » s'applique à chaque compte et aux invités, sans distinction ; le mode
   « Testeurs » reste disponible dans l'admin pour revenir à une recette ciblée.
6. **Ce n'est pas une preuve de triche** : aucune sanction n'est liée à la pioche. Les écarts anti-fraude restent en
   observation (admin 🔋, liste des écarts) ; l'anti-bot (#25 « Appliqué », #91) reste indépendant et inchangé.
   Récompenses des coffres (#49/#88) non touchées.

### Activation par un chemin autorisé

Les sessions n'ont pas accès au panel. L'activation passe par une **décision écrite du propriétaire appliquée une
seule fois au démarrage**, comme #19 et #25 : `server/pickaxeCharges.js` → `OWNER_DECISIONS`
(`issue71-global-on-2026-11-08`). Elle passe le mode à « Tous » et règle 5 000 / 2 s **seulement si** les réglages
étaient encore ceux d'origine (OFF, 1 500, 3 s). Elle est journalisée dans `admin_config_decisions` et dans le journal
de la pioche (visible dans l'admin), et n'est **jamais rejouée** : si tu repasses en OFF, un redémarrage ne réactive
rien. Aucune donnée joueur n'est touchée.

### Fichiers

`server/pickaxeCharges.js` (décision unique), `tools/balance/economy-sim.js` (option `refillPct`, résultats existants
inchangés), `tools/balance/pickaxe-night-sim.js` (nouveau), `test/pickaxe-charges.test.js` (décision : appliquée une
fois, arrêt d'urgence respecté, ignorée si le panel a changé ; simulation du bot).

## 3. SHA et tests

- Branche `feature/71-pioche-charges` (commit `29a6543`), **`develop` = `edf25f2`** (merge, arbre identique).
- `npm test` : **957/957** sur la branche et sur la release `edf25f2`.
- Serveur de test (port 3101, base de test neuve) : décision appliquée au démarrage ; Chromium PC et mobile :
  jauge 5 000, réserve qui baisse d'1 par coup (« 4 984 / 5 000 · +1 toutes les 2 s »), section « Pioche et
  entretien » (arbres en gemmes, recharges +10/25/50 % sans surfacturation près du maximum), plus de skins, 0 erreur JS.

## 4. Déploiement

- **SHA déployé : `edf25f2`** (`main` avancé de `fdf90ee` en avance rapide), 08/11/2026 16:36 (Bruxelles),
  `scripts/deploy.sh` de la release, `npm ci` non nécessaire.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261108-163632-pre-deploy-edf25f2.sqlite`.
- Avant : copie de la base de production démarrée en mode production (port 3122) : `/health`, `/api/version` OK,
  décision appliquée, empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`,
  `player_click_tracking` **identiques**, aucune table nouvelle, `quick_check` ok ; copie supprimée. Aucune génération
  IA en cours.
- Après : 2 domaines → 200, `/api/version` = `1.0.0+edf25f2`, `/api/pickaxe/config` = activé 5 000 / 2 s, journal :
  décision appliquée, aucune erreur ; `quick_check` ok ; empreintes joueurs = sauvegarde pré-déploiement ; Chromium
  en production (invité) PC et mobile : jauge affichée, 0 erreur JS.
- **Arrêt d'urgence (sans redéploiement)** : Admin → Jeu & progression → 🔋 Pioche à charges → Mode **OFF** : la
  jauge disparaît chez les joueurs en moins d'une minute (relecture de la config toutes les 60 s), rien n'est effacé.
  Retour au code précédent si besoin : `git -C /home/ubuntu/Dig reset --keep fdf90ee` + redémarrage (le réglage
  resterait « Tous » : utiliser plutôt le bouton OFF).

### Test fonctionnel à faire par le propriétaire

1. Ouvre le jeu (PC puis téléphone) : sous le bloc, « ⛏ Réserve pleine : 5 000 coups ».
2. Mine : la réserve baisse d'1 par coup ; « +1 toutes les 2 s ».
3. Admin → 🔋 Pioche à charges : Mode = Tous, 5 000 / 2 s, journal « Décision du propriétaire #71 ». Pour voir la
   panne vite : Capacité = 50, Enregistrer → mine 50 coups → « 🪫 Pioche émoussée », 1 dégât par coup, jamais bloqué,
   bonus de retour à 10 %. Remets 5 000 ensuite.
4. Boutique → « Pioche et entretien » : achète une recharge +10 % en pièces (coût affiché avant achat).
5. Ferme le jeu quelques minutes, rouvre sur l'autre appareil : la réserve a remonté et est la même.
6. Arrêt d'urgence : Mode OFF → la jauge disparaît en moins d'une minute ; remets « Tous » après l'essai.

Attendu : jeu jamais bloqué, débutants non gênés, frein visible seulement après ~20 min de clics continus.

## 5. Choix techniques faits seul

- **5 000 / 2 s au lieu de 1 500 / 3 s** : incompatibilité vérifiée pour les débutants (−34 %), frein anti-bot
  presque identique (voir tableau). Une case dans l'admin pour revenir à 1 500 / 3 s.
- Recharges en pièces **laissées actives** et prix **inchangés** : sans elles, un joueur régulier perd 20 % et un
  assidu 45 % ; les couper ou changer le prix est une décision économique (question 1).
- Décision appliquée une seule fois et ignorée si le panel a changé : ton arrêt d'urgence n'est jamais écrasé.

## 6. Décisions demandées au propriétaire

1. **Recharges en pièces vs bots scriptés** : elles s'autofinancent et lèvent le frein (bot −65 % → −5 %).
   Options : (a) garder tel quel (frein efficace seulement contre les autocliqueurs simples) ; (b) **limite de
   recharges par jour**, par exemple 3/jour (recommandé : ne gêne presque pas un humain, un régulier en achète ~3 par
   jour d'après la simulation) ; (c) prix croissant à chaque recharge de la journée ; (d) couper les recharges (admin,
   « Recharges proposées » : non) — pénalise les joueurs réguliers et assidus.
2. **Valeurs** : garder 5 000 / 2 s (recommandé pour la bêta) ou revenir à 1 500 / 3 s malgré la perte des
   débutants ? Ajustable dans l'admin à tout moment selon les retours des collègues.
3. **Écarts anti-fraude de la pioche** : rester en observation pendant la bêta (recommandé) ou les remonter un jour
   dans #91 comme signal faible ?

## 7. Reste à réaliser

- Selon la question 1 : limite journalière des recharges (Bloquant MVP si tu veux un frein contre les scripts,
  sinon Après lancement).
- Après lancement : prix de la pioche dans les règles économiques versionnées de #49.

---

# Section du 04/12/2026 — capacité de base 10 000 charges (décision du propriétaire)

## 1. Ticket

#71 — [P1] Pioche à charges — implémentation bêta et remplacement des skins en boutique —
https://github.com/ReC82/Dig/issues/71 — décision du propriétaire du 04/12 15:11 UTC :
https://github.com/ReC82/Dig/issues/71#issuecomment-7415480318

## 2. État réel

**Déployé en production (SHA `883ce2d`, 04/12 16:41 Bruxelles) — en attente de recette.**

## 3. Résultat et changements

Retour de bêta-testeurs : la réserve de 5 000 s'épuisait trop vite. La **capacité de base passe à 10 000 coups**.
Tout le reste est inchangé : +1 charge / 2 s, seuil de reprise 10 % (= 1 000 désormais), mode Tous, 1 dégât quand
la pioche est émoussée, jamais bloquée, Auto-Dig, arbres et prix en gemmes, recharges 10/25/50 % et prix par charge,
boutique, plafond des boosts, règles anti-bot.

- `server/pickaxeCharges.js` : nouvelle décision unique au démarrage `issue71-capacity-10000-2026-12-04`
  (même mécanisme que `issue71-global-on-2026-11-08`). Appliquée seulement si la pioche est **active pour tous à
  5 000 / 2 s** ; ignorée si l'arrêt d'urgence (Mode OFF) est actif ou si le panel a fixé une autre capacité.
  Journalisée dans `admin_config_decisions` et dans le journal de la pioche, jamais rejouée.
- `test/pickaxe-charges.test.js` : enchaînement des deux décisions, cas production (D1 déjà appliquée), OFF
  respecté, réglage du panel respecté, jamais rejouée ; nouveau test « capacité 10 000 » (voir § 5).
- `tools/balance/pickaxe-night-sim.js` : ajout des réglages 10 000 / 2 s (avec ou sans recharges, acheteur niveau 1).

**Capacité = valeur de base, les achats en gemmes sont des multiplicateurs** (vérifié dans le code serveur et
navigateur) : niveau 1 ×1,5 → 15 000 (au lieu de 7 500), niveau 2 → 22 500, niveau max ×15 → 150 000. L'avantage
réel des acheteurs est conservé, jamais ramené à 10 000. En production, au 04/12, aucun compte n'a encore acheté de
niveau (5 réserves observées, toutes niveau 0, max 5 000).

**Aucune charge offerte** : la réserve actuelle de chaque joueur est conservée telle quelle et remonte par la
recharge normale (+1 / 2 s) jusqu'au nouveau maximum (5 000 → 10 000 en ≈ 2 h 47, y compris hors ligne).

## 4. SHA et procédure de test

- Branche `feature/71-pioche-charges` (`28fefdc`), **develop `883ce2d`**.
- `npm test` : 1089/1089 sur le SHA exact ; `node --test test/pickaxe-charges.test.js` : 14/14.
- `node tools/balance/pickaxe-night-sim.js --runs 60` pour les tableaux ci-dessous.

## 5. Vérifications effectuées

Tests automatisés (moteur du navigateur + serveur) :
- réserve sauvegardée 5 000 → reste 5 000 au passage à 10 000 (aucun ajout), +300 en 10 min hors ligne,
  plafonnée à 10 000 après 24 h ; seuil de reprise 1 000 ; pioche émoussée = 1 dégât, jamais bloquée ;
- recharges 10/25/50 % = 1 000 / 2 500 / 5 000 charges, **même prix par charge** (le prix d'une formule double
  parce qu'elle ajoute deux fois plus de charges) ;
- observation anti-fraude : une réserve ≤ 5 000 n'est pas signalée, la recharge normale non plus ; un remplissage
  soudain l'est toujours (`fast_regen`) ;
- stockage multi-appareils : inchangé (réserve dans la sauvegarde cloud, même compte partout).

Simulation (médianes, 60 saisons de 7 jours, nouveau joueur ; blocs détruits au clic = critère du classement) :

| Profil | 5 000 / 2 s (avant) | **10 000 / 2 s** | 10 000 + recharges +50 % | Acheteur niv. 1 (15 000) |
|---|---|---|---|---|
| Occasionnel / débutant | 0 % | **0 %** | 0 % | 0 % |
| Régulier (1 h/j) | −20 % | **0 %** | 0 % | 0 % |
| Assidu (3 h/j + 4 h onglet) | −45 % | **−30 %** | −4 % | −19 % |
| Automatique (Auto-Dig) | 0 % | **0 %** | 0 % | 0 % |
| Bot nocturne 8 clics/s, 8 h | −65 % | **−63 %** | −6 % | −60 % |

Le frein contre l'autoclicker nocturne reste presque identique (−63 %), le joueur régulier ne perd plus rien.
Le constat déjà signalé demeure : un bot qui achète des recharges en pièces lève le frein (question 1 du 08/11).

Copie de la base de production : décision appliquée (`{"capacity":5000} → {"capacity":10000}`), empreintes
`users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant/après
démarrage ; copie supprimée.

Non vérifié humainement : achats réels de recharges en jeu, deux appareils simultanés (couverts par tests).

## 6. Déploiement

- SHA déployé **`883ce2d`** (avance rapide de `main` depuis `63c84ee`), sauvegarde pré-déploiement vérifiée
  `dig-20261204-164145-pre-deploy-883ce2d.sqlite`.
- Après déploiement : 2 domaines 200, `/api/version` = `1.0.0+883ce2d`, journal sans erreur, `quick_check` ok,
  empreintes joueurs identiques à la sauvegarde, `/api/pickaxe/config` = capacité 10 000.
- **Configuration exacte en production après déploiement** (`pickaxe_charge_settings`, 04/12 15:41:45 UTC) :
  `{"mode":"on","testers":[],"capacity":10000,"regenSeconds":2,"resumeThreshold":0.1,"capacityMult":[1,1.5,2.25,3.25,4.75,7,10,15],"capacityPrices":[5,10,20,40,80,150,300],"speedMult":[1,0.9,0.8,0.7,0.6,0.5,0.4,0.3],"speedPrices":[5,10,20,40,80,150,300],"refillPacks":[10,25,50],"refillCoinsPerCharge":3,"refillEnabled":true}`
  — décision `issue71-capacity-10000-2026-12-04` = `applied`, journal n° 2.
- Chromium en production (invité), 1280×900 et 390×844 : « ⛏ Réserve pleine : 10 000 coups », 0 erreur JS.
- **Retour arrière** : sans redéploiement, admin → Jeu & progression → 🔋 Pioche à charges → Capacité 5 000 →
  Enregistrer (journalisé ; la décision n'est jamais rejouée). Arrêt d'urgence : Mode OFF. Code : SHA précédent `63c84ee`.

**Test fonctionnel à faire par le propriétaire (≈ 2 min)** :
1. Jeu (téléphone puis PC, recharger) : sous le bloc, la jauge indique « x / 10 000 » ; un compte qui était plein
   à 5 000 affiche ≈ 5 000 + ce qui s'est rechargé depuis (pas 10 000 d'un coup) et remonte de +1 / 2 s.
2. Mine quelques coups : −1 par coup.
3. Boutique → « Pioche et entretien » : la recharge +10 % propose 1 000 charges (prix par charge inchangé).
4. Admin → 🔋 Pioche à charges : Mode Tous, Capacité 10 000, journal « Décision du propriétaire #71 (04/12/2026) ».

Classement : **Bloquant MVP public** (confort des bêta-testeurs pendant la bêta du 07–13/12).

## 7. Choix techniques faits seul

- Décision au démarrage plutôt qu'un clic dans le panel (demandé) ; conditionnée à « Tous, 5 000 / 2 s » pour ne
  jamais réactiver une pioche coupée en urgence ni écraser un autre réglage du panel.
- Seule la valeur de base change : les multiplicateurs d'achats restent, ce qui double le maximum des acheteurs
  (préservation de l'avantage réel demandée), sans toucher aux prix en gemmes.
- Aucune réserve de joueur modifiée en base ou dans les sauvegardes : remontée par la recharge existante.

## 8. Décisions demandées au propriétaire

Aucune nouvelle décision nécessaire. Restent ouvertes (non bloquantes, du 08/11) : limite journalière des
recharges en pièces (reco : 3/jour), écarts anti-fraude en observation (reco : oui).

## 9. Reste à réaliser

- Selon la décision sur les recharges : limite journalière (Après lancement pour la bêta entre collègues).

---

# Section du 05/12/2026 — DÉCISION FINALE : base 5 000 charges, +1 toutes les 10 s

## 1. Ticket

#71 — [P1] Pioche à charges — implémentation bêta et remplacement des skins en boutique —
https://github.com/ReC82/Dig/issues/71 — décision finale du propriétaire du 05/12 20:47 UTC (annule celle du 04/12) :
https://github.com/ReC82/Dig/issues/71#issuecomment-7445107015

## 2. État réel

**Déployé en production (SHA `b0f6b10`, 05/12/2026 23:57 Bruxelles = 22:57 UTC) — en attente de recette.** Configuration réellement active : capacité de base 5 000, recharge 10 s.

## 3. Résultat et changements

**Réglage actif après mise en service : capacité de BASE 5 000 charges, recharge de BASE +1 charge / 10 s**, y compris
hors ligne. Pioche de base vide → pleine : 5 000 × 10 s = **50 000 s = 13 h 53 min 20 s** (sans amélioration ni
dépense). Seuil de reprise 10 % = **500** charges (1 h 23 min 20 s depuis vide). Inchangés : mode Tous, pioche jamais
bloquée, 1 dégât par coup quand émoussée, Auto-Dig, arbres de capacité/vitesse (multiplicateurs, prix en gemmes,
niveaux achetés), recharges 10/25/50 % et prix par charge, pioche économe des souvenirs (#81, cumul), anti-bot,
classements. Aucune valeur de 2 s/3 s réintroduite.

- `server/pickaxeCharges.js` : décision unique au démarrage **`issue71-base-5000-10s-2026-12-05`**
  (`{capacity:10000, regenSeconds:2}` → `{capacity:5000, regenSeconds:10}`), même mécanisme journalisé que les
  décisions du 08/11 et du 04/12 (`admin_config_decisions` + journal de la pioche, jamais rejouée). Appliquée si la
  base est encore 10 000 / 2 s **quel que soit le mode** (un arrêt d'urgence OFF reste OFF mais prend la nouvelle base) ;
  ignorée si le panel a fixé une autre base entre-temps. La décision 10 000 / 2 s du 04/12 est déjà journalisée en
  production (`applied`) : elle ne peut jamais revenir écraser le nouveau choix au redémarrage.
- Contrôle serveur (`observeSave`) : suit les valeurs réelles (5 000 × niveau, 10 s × niveau) ; tolère un surplus
  existant (voir § migration) tant qu'il ne grandit pas ; écart `over_capacity` sinon.
- `public/js/pickaxeCharges.js` : surplus conservé (pas de rognage), aucune recharge au-dessus du maximum ;
  `surplus()`, `fullRefillSeconds()`.
- `public/js/main.js` + textes FR/EN/NL/ES (+ IT par la mémoire de traduction) : jauge « ⛏ Réserve : 8 020 coups
  (max 5 000, recharge en pause) » ; boutique « Pioche et entretien » : « Recharge : +1 coup toutes les 10 s, même hors
  ligne. Réserve vide → pleine (5 000 coups) : 13 h 53 min 20 s. » — les gains, temps et prix sont calculés depuis la
  configuration active (niveaux : 5 000 → 7 500 coups ; 1 coup / 10 s → 1 coup / 9 s ; recharges +500 / +1 250 /
  +2 500 coups pour 1 500 / 3 750 / 7 500 pièces à 1 m).
- **Garde-fou double achat** des recharges en pièces : un second toucher dans la seconde est ignoré.
- `server/content/changelog/2026-12-05-pioche-5000-10-secondes.json` : annonce joueur (feature, major, lien Boutique),
  publiée 10 min après la mise en service.
- `tools/balance/pickaxe-night-sim.js` : réglages 5 000 / 10 s ajoutés.

### Stratégie de migration (comptes au-dessus du nouveau maximum)

Constat en production avant déploiement (lecture seule, 5 réserves observées) : **aucun niveau de capacité ni de
vitesse acheté** (tous niveau 0/0) ; 2 réserves au-dessus de 5 000 (≈ 8 020 et ≈ 9 355), dont une qui a acheté des
recharges en pièces par le passé.

Règle choisie (équitable, sans perte ni exploit) : **rien n'est modifié en base ni dans les sauvegardes**. Une réserve
au-dessus du nouveau maximum est **conservée intégralement** (« surplus ») et se consomme normalement coup par coup ;
tant qu'elle dépasse le maximum, **pas de recharge automatique et aucune recharge achetable** (offre à 0). Dès qu'elle
repasse sous le maximum, la recharge normale (+1 / 10 s) reprend jusqu'au maximum, jamais au-delà. Le serveur n'admet
un surplus que s'il ne dépasse pas la dernière réserve observée : il ne peut que diminuer (sinon `over_capacity` +
`fast_regen`). Aucune charge offerte, aucun droit acquis supprimé, niveaux achetés intacts (multiplicateurs de la base).

## 4. SHA et procédure de test

- Branche `feature/71-pioche-charges` (`b8c32b6`), **develop `b0f6b10`**.
- `npm test` complet : 1202/1202 sur le SHA exact `b0f6b10` (worktree de release) ; `node --test test/pickaxe-charges.test.js` : 20/20 (3 nouveaux tests).
- Nouveaux tests : chaîne des décisions depuis l'état réel de la prod (10 000 / 2 s → 5 000 / 10 s), OFF respecté,
  réglage du panel respecté, jamais rejouée ; joueur sans amélioration 5 000 / 10 s ; capacité niveau 1 = 7 500 et
  seuil 750 ; vitesse niveau 1 = 9 s, max = 3 s ; recharges 10/25/50 % = 500/1 250/2 500 (prix par charge inchangé),
  partielle plafonnée par la place libre ; hors ligne 10 s (+1), 100 s (+10), 50 000 s (pleine, jamais au-delà) ;
  réserve pleine/partielle/0 ; seuil 500 ; coup émoussé = 1 dégât ; rechargement F5 (réserve relue + recharge 10 s) ;
  surplus conservé, consommé, sans recharge ; serveur : surplus admis, surplus qui grandit signalé, recharge 10 s
  admise et recharge plus rapide signalée. Deux appareils / anti-fraude / pioche économe : tests existants verts.
- Essai navigateur (serveur de test, port 3101, base de test) 1280×900 et 390×844 : « ⛏ Réserve pleine : 5 000
  coups », surplus « ⛏ Réserve : 8 020 coups (max 5 000, recharge en pause) » avec bouton Recharger masqué, partielle
  « 1 200 / 5 000 coups · +1 toutes les 10 s », boutique « pleine dans 10 h 34 min » et « 13 h 53 min 20 s », 0 erreur JS.

### Équilibrage (simulation, médianes 40 saisons de 7 jours, perte de blocs détruits au clic vs pioche OFF)

| Profil | 5 000 / 2 s (08/11) | 10 000 / 2 s (04/12) | **5 000 / 10 s (05/12)** | 5 000 / 10 s + recharges +50 % | vitesse niv. 1 (9 s) | arbres au max (75 000 / 3 s) |
|---|---|---|---|---|---|---|
| Occasionnel / débutant (20 min/j) | 0 % | 0 % | **0 %** | 0 % | 0 % | 0 % |
| Régulier (1 h/j) | −20 % | 0 % | **−28 %** | −6 % | −25 % | 0 % |
| Assidu (3 h/j + onglet) | −44 % | −29 % | **−59 %** | −7 % | −58 % | −23 % |
| Automatique (Auto-Dig) | 0 % | 0 % | **0 %** | 0 % | 0 % | 0 % |
| Bot nocturne 8 clics/s, 8 h | −65 % | −63 % | **−70 %** | −7 % | −70 % | −57 % |

Lecture : 10 s ralentit nettement le joueur régulier et assidu (choix explicite du propriétaire pour la bêta, appliqué
tel quel) et freine davantage l'autoclicker nocturne. **Risque connu, inchangé** : un script qui achète des recharges
en pièces lève presque tout le frein (−70 % → −7 %) — prix et limites non modifiés sans décision (question 1).

## 5. Vérifications, limites, impact joueurs

- Aucune donnée joueur supprimée ni réécrite : seule la ligne de réglages `pickaxe_charge_settings` change (journalisée).
- Non vérifié humainement : achat réel d'une recharge en jeu après la baisse, deux appareils simultanés (tests auto).
- Le panel admin affiche toujours « plein en N min » (833 min) ; le temps exact est dans la boutique joueur.

## 6. Déploiement

- SHA déployé **`b0f6b10`** (avance rapide de `main` depuis `0664467`), mise en service **05/12/2026 22:57:28 UTC**.
  Sauvegarde pré-déploiement vérifiée `dig-20261205-235727-pre-deploy-b0f6b10.sqlite`.
- Avant : copie de la base de production démarrée sur le SHA exact (port 3122) → décision appliquée, empreintes
  `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant/après,
  réserves des joueurs inchangées (surplus conservés) ; copie supprimée.
- Après : 2 domaines 200, `/api/version` = `1.0.0+b0f6b10`, journal sans erreur (« Décision issue71-base-5000-10s-2026-12-05 :
  {"capacity":10000,"regenSeconds":2} → {"capacity":5000,"regenSeconds":10} »), `quick_check` ok, empreintes joueurs
  identiques à la sauvegarde pré-déploiement, `/api/pickaxe/config` public = 5 000 / 10 s.
- **Configuration réellement active** (`pickaxe_charge_settings`, journal n° 3, 22:57:28 UTC) :
  `{"mode":"on","testers":[],"capacity":5000,"regenSeconds":10,"resumeThreshold":0.1,"capacityMult":[1,1.5,2.25,3.25,4.75,7,10,15],"capacityPrices":[5,10,20,40,80,150,300],"speedMult":[1,0.9,0.8,0.7,0.6,0.5,0.4,0.3],"speedPrices":[5,10,20,40,80,150,300],"refillPacks":[10,25,50],"refillCoinsPerCharge":3,"refillEnabled":true}`
- Chromium en production (invité, lecture seule) 1280×900 et 390×844 : « ⛏ Réserve pleine : 5 000 coups », boutique
  « Recharge : +1 coup toutes les 10 s, même hors ligne. Réserve vide → pleine (5 000 coups) : 13 h 53 min 20 s. »,
  0 erreur JS.
- **Retour arrière** : réglage sans redéploiement dans admin → 🔋 Pioche à charges (capacité / recharge, journalisé ;
  aucune décision ne sera rejouée) ; arrêt d'urgence Mode OFF ; code : SHA précédent `0664467`.
- Annonce joueur « Pioche : 5 000 coups, +1 coup toutes les 10 secondes » publiée automatiquement après 10 min de service.

**Test fonctionnel à faire par le propriétaire (téléphone, ≈ 1 min)** :
1. Ouvre le jeu : sous le bloc, la jauge indique « x / 5 000 coups · +1 toutes les 10 s » (ou « Réserve : N coups
   (max 5 000, recharge en pause) » si ta réserve dépassait 5 000 : tu gardes ces coups).
2. Boutique → « Pioche et entretien » : « +1 coup toutes les 10 s … vide → pleine (5 000 coups) : 13 h 53 min 20 s » ;
   améliorations « 5 000 → 7 500 coups » et « 1 coup / 10 s → 1 coup / 9 s ».

Classement : **Bloquant MVP public** (règle active pour tous pendant la bêta).

## 7. Choix techniques faits seul

- Décision au démarrage (chemin officiel déjà utilisé 2 fois, journalisé, rejouable nulle part) plutôt qu'un clic
  dans le panel, que les sessions ne peuvent pas faire.
- Condition sur la base seule (10 000 / 2 s), pas sur le mode : la consigne est de mettre la base en service ; un OFF
  d'urgence reste OFF.
- Surplus conservé plutôt que rogné : la consigne interdit la perte silencieuse de charges (dont achetées) et le
  dépassement exploitable ; le surplus ne fait que diminuer et bloque recharge et achat tant qu'il existe.
- Garde-fou double achat côté client (1 s) : les recharges sont locales à la sauvegarde ; aucun prix ni limite changé.

## 8. Décisions demandées au propriétaire

Aucune nouvelle décision nécessaire pour cette livraison. Restent ouvertes (non bloquantes) :
1. Recharges en pièces face aux bots scriptés (frein −70 % → −7 %) : (a) garder, (b) 3 recharges / jour (recommandé),
   (c) prix croissant dans la journée, (d) couper les recharges ?
2. Écarts anti-fraude de la pioche : rester en observation pendant la bêta (recommandé) ?
3. (plus tard, à ta demande) progression et coûts des améliorations de capacité/vitesse avec la base 10 s.

## 9. Reste à réaliser

- Selon les réponses 1–3 (Après lancement pour la bêta).
