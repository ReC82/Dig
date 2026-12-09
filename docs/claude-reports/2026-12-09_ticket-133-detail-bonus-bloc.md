# Ticket #133 — [P1][UX Minage] Détail exhaustif des bonus actifs et calcul réel par bloc

Lien : https://github.com/ReC82/Dig/issues/133 · Branche `feature/133-detail-bonus-bloc` · Session DIGORCH du 09/12/2026

## 1. État réel

**Déployé en production (SHA `6dea225`) — en attente de recette du propriétaire.** · Classement : **Après lancement** (confort et transparence, aucune donnée ni règle touchée).

## 2. Ce qui change pour le joueur

- **Sous le bloc**, l'ancien calcul « 💰 154 × 🎒 2,2 × 💛 1,3 × ⚡ 2 × 🎁 1,1 = 969 » est remplacé par **deux
  lignes courtes et cliquables** :
  - `⚔️ 8,56 / coup +2,56` : dégâts réels du prochain coup à la main sur CE bloc, et le gain par rapport aux
    dégâts du seul niveau de pioche (🪫 `1` si la pioche est émoussée) ;
  - `💰 978,68 / bloc +824,68 ⚡🎁✨` : pièces réellement créditées par CE bloc (au centime), gain par rapport aux
    pièces du bloc sans bonus, et rappel des boosts actifs (⚡ boost, 🎁 bonus du jour, ✨ bonus de collection).
    Coffre : ses récompenses tirées au sort (aucun calcul de pièces inventé). Gemme : 💎.
- **Toucher une ligne** ouvre la fiche **« 🔎 Détail du bloc »** (téléphone et PC ; la ligne pièces l'ouvre
  directement sur la section pièces) :
  - bloc, profondeur, PV restants / max, **coups à la main nécessaires** (exact ; « ≈ » si la réserve de charges
    s'épuise avant la fin du bloc), temps de l'Auto-Dig seul ;
  - **dégâts, dans l'ordre du moteur** (groupe additif) : niveau de pioche (effet suspendu signalé), chaque relique,
    = dégâts de la pioche, puis chaque souvenir (nom exact, **mois**, **image publiée** sinon son emoji),
    chaque trophée hebdomadaire, le bonus Pionnier, = total du coup ; pioche émoussée = coup réel 1 ;
    « N bonus pas appliqués ici » avec la raison (« Terre seulement », « les jeudis », terminé…) ;
  - **Auto-Dig à part** (niveau + relique, aucun bonus de collection, jamais sur un bloc festif) ;
  - **pièces** : pièces du bloc → multiplicateurs dans l'ordre (Sac, reliques et leur détail, réglage de saison,
    boost avec durée restante, bonus du jour avec durée restante ; inactifs grisés « aucun ») → montant brut
    → pièces principales arrondies au supérieur → bonus de collection en % (chaque source avec sa part
    exacte en pièces, le groupe % étant additif) → **récompense prévue** (exacte, 4 décimales tronquées)
    et **crédit final** (centimes ajoutés maintenant ; une part < 0,01 est gardée). Les multiplicateurs n'ont
    volontairement **pas** de part additive en pièces (ils agissent les uns sur les autres ; aide « ? »).
  - La fiche suit en direct : bloc suivant, PV, fin d'un boost ou du bonus du jour, amélioration. Aucune
    requête réseau par coup ni par seconde ; les bonus viennent du serveur comme avant (toutes les 10 min).

Captures (Chromium, serveur de test) : `docs/claude-reports/img/2026-12-09_ticket-133-mob-1-lignes.png`,
`…-mob-2-fiche.png`, `…-mob-3-pieces.png`, `…-pc-2-fiche.png`.

## 3. Fichiers

| Fichier | Changement |
|---|---|
| `public/js/blockTrace.js` (nouveau) | `BlockTrace.coins` (pur) et `coinsNow` (état du jeu) : **le** calcul des pièces d'un bloc détruit, ordre exact du moteur ; `hitsToBreak`. |
| `public/js/main.js` | `_blockCoins` remplace `_souvenirCoins` + l'expression du gain principal : la destruction d'un bloc crédite avec `BlockTrace.coinsNow` (mêmes nombres qu'avant). Lignes sous le bloc (`HudSheets.blockLinesHtml`), ouverture de la fiche, rafraîchissement. |
| `public/js/hudSheets.js` | `blockModel` (trace structurée), `blockHtml`, `blockLinesHtml`, fiche `block` ; la fiche Pièces #108 utilise aussi `BlockTrace` ; image/mois des souvenirs, nom « Pionnier » au lieu de « Souvenir ». |
| `public/js/gameState.js` | `getCoinBoostMultiplier(now)` : instant facultatif (même résultat par défaut). |
| `server/souvenirEffects.js` | `labelsFor` ajoute `month` (mois civil à Bruxelles, ex. Noël 2026 commence 2026-11-30T23:01Z → « 2026-12 ») et `image` (image **publiée** #65, chemin validé), uniquement pour les souvenirs possédés. |
| `public/js/i18n.js`, `i18n/it.json`, `public/js/locales/it.js` | 34 textes `blk.*` FR/EN/NL/ES ; pilote italien complété à la main (aucun appel d'IA externe). |
| `public/css/style.css`, `public/index.html` | Lignes en pastilles (≥ 32 px, retour à la ligne entre les deux), image des objets dans la fiche ; script `blockTrace.js` chargé avant la fiche et `main.js`. |
| `server/content/changelog/2026-12-09-detail-du-bloc.json` | Entrée joueur (✨ nouveauté, mineure, tous, écran Dig). |

## 4. SHA, procédure de test

- Commit fonctionnel `6c793fe` sur la branche ; intégration **`develop` = `6dea225`** (merge `--no-ff`).
- Tests automatisés : `npm test -- test/block-trace-133.test.js` (8 tests) — combinaison complète (pioche 6,
  2 reliques, Sac 4, réglage ×1,5, boost ×2, bonus du jour +10 %, souvenirs actifs/inactifs par famille et par jour,
  trophée, Pionnier) : dégâts de la trace = `MicroBonus.clickDamage` ; **crédit réel exécuté avec le vrai code
  de `main.js` = crédit final de la trace au centime**, fraction en réserve comprise ; ordre et produit des
  multiplicateurs ; somme des parts % = part ; expiration du boost/bonus du jour ; pioche à charges (émoussée,
  réserve insuffisante → coups estimés) ; coffre ; Auto-Dig et bloc festif ; 4 langues sans clé brute ;
  aucun `fetch` dans la fiche. Test serveur `souvenir-effects-81` : mois Bruxelles, image publiée, chemin invalide refusé.
- Parcours navigateur : `DB_FILE=test-133.sqlite PORT=3133 node server/index.js` puis
  `DIG_E2E_BASE=http://127.0.0.1:3133 NODE_PATH=<playwright-core> node test/e2e/block-detail-133.e2e.js` →
  **81/81** (PC 1280×900, 390×844, 320×640, et 390×844 en EN/NL/ES) : 2 lignes sans débordement, valeurs =
  moteur, ouverture sur la bonne section, boost expiré pendant que la fiche est ouverte, **bloc cassé à la main :
  crédit du bloc 48 984 centimes = trace 48 984** (les 30 pièces d'un objectif terminé par le même bloc sont
  créditées à part), bloc suivant suivi, aucune requête `/api` pendant l'affichage, aucune erreur JS.

## 5. Vérifications, limites, impact joueurs

- Suite complète : branche **1 473/1 474** au premier passage (le seul échec était le pilote italien
  incomplet, corrigé) ; `develop` (SHA exact `6dea225`) : **1 474/1 474** ; release `6dea225` lancée sans le fichier de
  clé IA (`HOME=$(mktemp -d) npm test`) : **1 474/1 474**. GitHub Actions : branche `6c793fe` **success**
  (https://github.com/ReC82/Dig/actions/runs/48417330442) ; `develop` `6dea225` **success**
  (https://github.com/ReC82/Dig/actions/runs/48420107820) ; `main` `6dea225` : run 48423243248 (résultat dans le commentaire du ticket).
- Parcours #108 rejoué : ses échecs « C trophée % + réserve » (texte « Réserve en attente » retiré par #113) et
  « D une seule fiche » (coffre tiré au hasard) existent **déjà sur `develop`** sans ce ticket ; l'échec
  intermittent « E fin atteignable » venait de l'Auto-Dig qui cassait le bloc pendant la mesure : test stabilisé.
- **Aucune donnée joueur modifiée**, aucune migration, aucune règle ni formule économique changée : la
  destruction d'un bloc produit les mêmes nombres qu'avant (même expression, même ordre des facteurs, mêmes
  arrondis), vérifié par les tests #81/#113/#68 existants et le nouveau test.
- **Limite assumée — « calcul serveur autoritaire »** : dans Dig, le calcul par coup et par bloc est fait par le
  moteur du jeu (navigateur), le serveur fournissant les sources (bonus des souvenirs/trophées/Pionnier, bonus du
  jour, catalogues, réglages) et des bornes de contrôle (anti-bot, `playerTotals`). La trace est donc produite par
  **le moteur unique** (le même code crédite et affiche), à partir des sources reçues du serveur. Recalculer chaque
  bloc côté serveur relève de #77 (mode ombre) : non fait ici. Aucune donnée anti-fraude n'est exposée.
- Mois/image des souvenirs : apparaissent après le prochain chargement des bonus (au démarrage ou toutes les 10 min).
- Souvenirs à second effet (« pioche économe ») : listés avec la réserve de charges seulement (ils ne changent ni les
  dégâts ni les pièces).

## 6. Déploiement

- SHA déployé : **`6dea225`** (`main` avancé en avance rapide depuis `7232a56`), `scripts/deploy.sh` de la release :
  « OK : 6dea225 en service, santé et version vérifiées », sans `npm ci` (lock inchangé).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261209-234329-pre-deploy-6dea225.sqlite`.
- Avant : copie de la base de production démarrée avec la release (port 3122, `NODE_ENV=production`) : `/health` ok,
  `/api/version` = `1.0.0+6dea225`, empreintes (lignes + hachage) de `users`, `user_saves`, `season_rankings`,
  `seasons`, `leagues`, `player_click_tracking` **identiques** après démarrage ; copie supprimée.
- Après : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+6dea225`,
  `/js/blockTrace.js` 200 ; `journalctl -u dig` sans erreur ; `pragma quick_check` = ok ; empreintes joueurs
  identiques à la sauvegarde pré-déploiement ; visite invitée Chromium (390×844 et 1280×900, sans miner) :
  lignes affichées (`⚔️ 1 / coup`, coffre « Contenu aléatoire »), fiche « Détail du bloc » ouverte, aucune erreur JS.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 7232a56` + `sudo systemctl restart dig` (aucune migration,
  aucune donnée à restaurer).
- Changelog joueur `2026-12-09-detail-du-bloc` : publié par le jeu 10 min après la mise en service.

**Test fonctionnel à faire par le propriétaire (téléphone puis PC)**

1. Ouvrir Dig : sous le bloc, deux pastilles `⚔️ X / coup +Y` et `💰 Z / bloc +W` (plus de longue formule).
2. Toucher `⚔️` : la fiche « 🔎 Détail du bloc » s'ouvre ; vérifier niveau de pioche, reliques, puis tes
   souvenirs de Noël/novembre avec leur nom, leur mois et leur image (ou emoji), le trophée, le bonus Pionnier ;
   « N bonus pas appliqués ici » liste ceux qui ne comptent pas sur ce bloc avec la raison.
3. Donner un coup : les PV et « Coups à la main pour le casser » baissent dans la fiche ouverte.
4. Fermer, toucher `💰` : la fiche s'ouvre sur « Pièces de ce bloc » ; noter « Crédit final », casser le bloc à la
   main : ton solde (fiche 💰 en haut) augmente exactement de ce montant (hors récompense d'un objectif terminé au
   même moment).
5. Avec un boost ⚡ actif : laisser la fiche ouverte jusqu'à sa fin → la ligne passe à « Boost temporaire : aucun ».
6. Changer de langue (EN/NL/ES) : textes traduits, rien ne déborde.

## 7. Choix techniques faits seul

- **Un seul calcul** (`BlockTrace`) utilisé par la destruction du bloc ET par l'affichage, plutôt qu'un modèle
  d'affichage qui « recopie » la formule : la fiche ne peut plus diverger du crédit. La fiche Pièces #108 multipliait
  les facteurs dans un autre ordre (`reward × (rm × boost × jour)`), ce qui peut changer un arrondi au supérieur
  flottant : elle passe aussi par `BlockTrace`.
- « Gain vs base » : dégâts = total − dégâts du niveau de pioche ; pièces = crédit − pièces du bloc sans bonus.
- Montants bruts affichés **tronqués** à 4 décimales : un arrondi classique montrait « 978,69 prévu » pour un
  crédit de 978,68 + 0,0097 en réserve.
- Lignes recalculées à chaque rendu du bloc mais réécrites seulement si leur texte change (focus clavier conservé) ;
  la version « lignes » ne décrit pas chaque source (coût minimal par coup).
- `labelsFor` calcule le mois à Bruxelles (les dates d'événement sont en UTC : `2026-11-30T23:01Z` = décembre).

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

Anomalie signalée à #129 (formule **non modifiée** ici) : l'arrondi au supérieur porte sur un produit flottant ; ex.
Sac niv. 4 (×2,2) sur un bloc à 25 pièces → 25 × 2,2 = 55,000…01 → **56** crédité au lieu de 55 (environ 0,7 % des
couples Sac/pièces de bloc testés, toujours +1 pièce au profit du joueur). La fiche affiche fidèlement « 55 → 56 ».

## 9. Reste à faire

- Recette du propriétaire (section 6).
- Éventuellement (#77) : recalcul serveur par bloc en mode ombre, si le propriétaire veut une trace côté serveur.
- Correction éventuelle de l'arrondi flottant : décision économique dans #129.
