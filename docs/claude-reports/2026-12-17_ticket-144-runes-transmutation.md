# Ticket #144 — Runes de transmutation — consommables de minage et futur atelier runique

Lien : https://github.com/ReC82/Dig/issues/144 · branche `feature/144-runes-transmutation`

---

# 18/12/2026 (midi) — Runes accessibles depuis le minage + prix ×10

## 1. État réel

**Déployé en production (SHA `95ffd82`, 18/12 12:58) — en attente de recette.** Branche
`feature/144-runes-transmutation` (`903f4ff`), develop `95ffd82`. Sauvegarde vérifiée avant déploiement :
`dig-20261218-125851-pre-deploy-95ffd82.sqlite`. Retour arrière du code : `git -C /home/ubuntu/Dig reset --keep 0c1064b`
+ redémarrage (aucune migration de schéma). Les prix ×10 restent réglables à tout moment dans le panel
(🎅 Monuments → 🔮 Runes : coefficient 44 720 → 4 472 et plancher 250 → 25 pour revenir en arrière).

Deux commentaires du propriétaire (18/12) traités :
- 09:22 — « multiplier exactement par 10 les prix de vente de toutes les runes tarifées (Pierre 10k→100k, Diamant
  1,1M→11M), une seule fois, conserver stocks et effets actifs, paramètres admin et tests, ne pas activer les runes
  spéciales, déployer après tests #139 » ;
- 10:50 — « GO UX : runes directement accessibles depuis l'écran de minage, comme les bombes » (icône ronde, compteur,
  sélecteur compact, confirmation, icône grisée → rayon Runes, effet actif affiché sans remplacement possible, mobile/PC,
  4 langues, tests stock/activation/multisession/retour minage).

## 2. Ce qui change pour le joueur

**Icône 🔮 à droite du bloc** (symétrique de l'icône 💣 à gauche), visible pour tout compte qui a accès aux runes :
- **pastille** = nombre total de runes en stock ;
- **sans rune** : icône grisée ; un toucher ouvre la **Boutique → 🔮 Runes** (le bouton 🛒 ramène au minage) ;
- **avec des runes** : un toucher ouvre **un seul petit sélecteur** sous l'icône : chaque rune possédée (icône du
  matériau, nom, ×quantité, bouton « Activer ») ; « Activer » remplace la ligne par une **confirmation compacte**
  (« 10 prochains blocs en Pierre. Activer ? » · Activer · Annuler). Confirmer active la rune **sans quitter le minage** :
  le sélecteur se ferme, toast « Rune Pierre active », bloc affiché intact transformé, pastille = 10 ;
- **rune active** : icône entourée de violet, pastille = blocs restants ; le sélecteur affiche « Pierre · encore 7 / 10
  blocs » + « Une seule rune à la fois » et **tous les boutons Activer sont désactivés** (aucune consommation par
  erreur ; le serveur refuse de toute façon une 2e activation, 409 `already_active`) ;
- le stock est **rechargé depuis le serveur à chaque ouverture** (achat ou activation faits sur un autre appareil) ;
  Échap, ✕ ou un toucher ailleurs ferme le sélecteur ; lien « Boutique → Runes » en bas.
- Textes FR/EN/NL/ES (tutoiement). Le compteur texte sous le bloc (« 🔮 Pierre · 7 ») reste.

**Prix ×10 (décision unique `issue144-rune-prices-x10-2026-12-18`)** — exact pour chaque rune, constaté sur la copie de
production puis en production (pièces) :

| Rune | Avant | Après |
|---|---:|---:|
| Terre meuble | 4 500 | 45 000 |
| Argile | 6 300 | 63 000 |
| Pierre | 10 000 | 100 000 |
| Grès | 13 000 | 130 000 |
| Granite | 27 000 | 270 000 |
| Charbon | 31 000 | 310 000 |
| Obsidienne | 42 000 | 420 000 |
| Minerai de fer | 47 000 | 470 000 |
| Quartz | 56 000 | 560 000 |
| Minerai d'or | 140 000 | 1 400 000 |
| Minerai d'argent | 220 000 | 2 200 000 |
| Minerai de platine | 310 000 | 3 100 000 |
| Rubis | 510 000 | 5 100 000 |
| Émeraude | 750 000 | 7 500 000 |
| Saphir | 880 000 | 8 800 000 |
| Améthyste | 1 000 000 | 10 000 000 |
| Diamant | 1 100 000 | 11 000 000 |
| (fer météorique, cristal ancien — **toujours désactivées**) | 1 500 000 / 1 900 000 | 15 000 000 / 19 000 000 |

Runes déjà achetées (stocks) et effet actif en production : **inchangés** (vérifié avant/après). Achats passés au prix
d'alors : inchangés.

## 3. Changements techniques

- `server/runes.js` : `scalePrices(factor)` — multiplie la courbe (coefficient 4 472 → 44 720) ou le % linéaire, le
  plancher (25 → 250 pièces) et les prix propres du panel ; si un arrondi/plancher empêchait l'exact ×10, le prix exact
  est fixé en prix propre (aucun cas en production : `fixed: []`). Nouvelle entrée `OWNER_DECISIONS` de type `scale`,
  appliquée une fois au démarrage via `admin_config_decisions`, tracée dans `rune_audit`. L'activation des runes
  (spéciales comprises) n'est jamais touchée.
- `public/js/runes.js` : `renderQuick`, `onQuick`, `closeQuick`, `quickState`, `ownedTotal` + 10 textes × 4 langues.
- `public/js/main.js` : rendu/placement de l'icône (`_placeRuneQuick`, à droite du bloc, recalé au redimensionnement),
  ouverture, Échap / toucher ailleurs ; activation par le même chemin que la Boutique (`_activateRune` : sauvegarde,
  main de jeu, bloc intact transformé).
- `public/index.html` (`#rune-quick`, `#rune-pick`), `public/css/style.css` (icône violette, sélecteur ≥ 40 px tactiles).
- Tests : `test/runes-144.test.js` (+2 : ×10 exact une fois, stock/effet/activation intacts, prix propre ×10 ; états de
  l'icône stock/actif/grisé/fermé), `test/e2e/runes-144-quick.e2e.js` (nouveau parcours Chromium).
- Changelog joueur : `server/content/changelog/2026-12-18-runes-acces-rapide.json` (feature, major, lien minage,
  mentionne aussi la hausse ×10). Pas d'annonce Bientôt (la soonKey `runes` est déjà archivée depuis la livraison du 17/12).

## 4. Tests et vérifications

- Local : `npm test` **1665/1665** sur la branche et sur le **SHA exact `95ffd82`** (release, `HOME` temporaire sans clé IA).
- `test/runes-144.test.js` 12/12 ; `node scripts/check-player-changelog.js` : 59 entrées valides.
- e2e Chromium sur serveur de test (PC 1280×900 + mobile 390×844) : **51/51 OK** — prix 100 000 / 11 000 000 ; icône
  grisée → Boutique → Runes → 🛒 retour au minage ; pastille 3 ; sélecteur Pierre ×2 / Charbon ×1 entièrement visible ;
  Annuler ne consomme rien ; Confirmer active sans quitter le minage (bloc intact → Pierre, pastille 10, stock serveur 1) ;
  rune active : boutons désactivés, 2e activation serveur 409 ; achat « autre appareil » visible à la réouverture ;
  Échap / toucher ailleurs ferment ; aucun débordement ; aucune erreur console. Captures vérifiées.
- GitHub Actions : branche `903f4ff` **success** (https://github.com/ReC82/Dig/actions/runs/50288391753),
  develop `95ffd82` **success** (https://github.com/ReC82/Dig/actions/runs/50288407794).
- Copie de production démarrée en `NODE_ENV=production` : décision ×10 appliquée (19 runes, toutes exactement ×10),
  empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques,
  stocks de runes et effet actif identiques ; copie supprimée.
- Après déploiement : 2 domaines 200 + `1.0.0+95ffd82` ; journal sans erreur (décision appliquée une fois) ;
  `quick_check` ok ; empreintes identiques à la sauvegarde pré-déploiement ; `runes.js` servi à jour ; Chromium
  production PC/mobile sans erreur JS (icône masquée pour un visiteur invité, comme prévu).
- Non vérifié : parcours avec un vrai compte en production (recette du propriétaire).
- GitHub Actions après déploiement : main `95ffd82` **success** (https://github.com/ReC82/Dig/actions/runs/50290584104),
  develop rapport `3d041a1` **success** (https://github.com/ReC82/Dig/actions/runs/50290850086).
- **Nettoyage fin de ticket #144** : 2 élément(s) supprimé(s) (135.9 Mo) · libre 25.72 Go → 25.85 Go · conservés 0 ·
  échecs 0 (dossier de session `/tmp/dig-session-144-*`, worktree du ticket ; worktree de release supprimé avant ;
  serveur de test arrêté, base de test supprimée).

## 5. Test fonctionnel à faire en jeu (propriétaire)

1. Écran de minage : à droite du bloc, l'icône 🔮 ; pastille = tes runes en stock (ex. 14 Pierre + 7 Granite… si l'effet
   Granite est fini). Sans rune : icône grise → touche → Boutique → Runes ; 🛒 ramène au minage.
2. Boutique → Runes : Pierre affichée **100 000** pièces, Diamant **11 000 000** ; tes runes achetées sont toujours là.
3. Touche 🔮 → sélecteur : matériau + ×quantité ; « Activer » → « 10 prochains blocs en Pierre. Activer ? » → Annuler
   (rien consommé) puis Activer : toast, tu restes au minage, bloc intact → Pierre, pastille 10.
4. Touche 🔮 pendant l'effet : « Pierre · encore x / 10 blocs », boutons Activer grisés.
5. Mobile portrait et PC ; une autre langue (EN/NL/ES).

Classement : **Après lancement** (confort et économie bêta).

## 6. Choix techniques faits seul

- Icône à **droite** du bloc (la bombe occupe la gauche) ; même taille/forme que 💣, couleur violette des runes, icône 🔮
  déjà utilisée par le rayon Runes.
- Sélecteur ancré sous l'icône, centré dans la zone de minage (largeur ≤ 340 px) plutôt qu'une fenêtre plein écran :
  un seul niveau, pas de menus multiples.
- Pastille en effet actif = **blocs restants** (l'information utile à ce moment-là) ; le stock reste visible dans le
  sélecteur.
- Hausse ×10 appliquée par la **courbe et le plancher** (et non par 19 prix figés) : les réglages du panel restent
  vivants ; contrôle d'exactitude par rune avec repli en prix propre.
- Une seule entrée de changelog (feature) qui mentionne aussi la hausse de prix, pour que les joueurs ne la découvrent
  pas par surprise.

## 7. Décisions demandées au propriétaire

Aucune nouvelle décision nécessaire. Restent ouvertes (inchangées) : nom « Rune de transmutation » définitif ? Runes du
fer météorique / cristal ancien : laisser désactivées (recommandé) ?

## 8. Reste à faire

- Atelier runique (#136) : étude seulement (voir plus bas), sur décision du propriétaire.

---

# 2e correction du 18/12/2026 — « aucun saphir, aucun autre minerai, même rare »

## 1. État réel

**Déployé en production (SHA `855403e`, 18/12 01:03) — en attente de recette.** Branche `feature/144-runes-transmutation`
(`f90be11`), develop `855403e`. Sauvegarde vérifiée avant déploiement :
`dig-20261218-010346-pre-deploy-855403e.sqlite`. Retour arrière : `git -C /home/ubuntu/Dig reset --keep 069fee3` +
redémarrage (aucune migration dans cette correction), ou 🧪 Avant-premières → `runes` OFF.

Retour du propriétaire (17/12 23:38) : « la rune garantit strictement les 10 prochains blocs ordinaires du matériau
demandé, aucun saphir/quartz/granite/argile/autre minerai même rare. Coffres possibles sans consommer de charge ;
préserver les exclusions spéciales déjà convenues. Bug toujours constaté ; tests toutes voies dont bombe. »

## 2. Cause tracée sur la vraie partie (avant toute correction)

Rejeu **exact** de la partie du propriétaire avec le vrai code client : même graine de blocs (lue en lecture seule dans la
base), catalogue publié au format 2 (atténuation des terres en profondeur), Chance 12 + 20 %, relique −10 % PV. Contrôle
du rejeu : les PV tirés sont **identiques au point près** aux PV enregistrés par le serveur pour ses 9 bombes contrôlées
(3 333, 6 679, 3 068, 671, 6 241, 3 431, 3 151, 3 482, 3 216). Le rejeu de la rune Granite (effet 5) redonne **exactement**
les 10 conversions enregistrées par le serveur (charbon, pierre, quartz, grès, fer, fer, pierre, pierre, pierre, argent).

La correction 03d9b1b fonctionnait comme spécifiée, mais la spécification excluait volontairement deux cas que le
propriétaire refuse :

1. **Gemmes et légendaires laissés tels quels** : dans le catalogue publié, le **Saphir** (comme Rubis, Émeraude,
   Diamant, Améthyste, Cristal ancien) est de catégorie « gemme » → jamais remplacé. Rune Granite : Saphir (n° 2079),
   Rubis (2080), Saphir (2089) affichés ; rune Pierre : Émeraude (2032), Saphir (2033).
2. **Bloc affiché à l'activation jamais transformé** : Quartz (n° 2027, rune Pierre) et Saphir (n° 2079, rune Granite)
   restaient affichés juste après l'activation, alors qu'ils n'étaient pas entamés.

Le reste était correct : 6 effets × 10 blocs comptés exactement, natures converties une seule fois, bombes comptées.

## 3. Correction

- **Tout matériau** qui apparaît pendant l'effet est remplacé par le matériau choisi, **même rare** : gemmes (saphir,
  rubis, émeraude, diamant, améthyste, cristal ancien) et minerais légendaires compris — client (`public/js/runes.js`
  → `eligible`) et serveur (`server/runes.js` → `eligibleNature`, même règle).
- **Bloc affiché intact** (PV pleins, aucun coup, ni festif ni coffre) : transformé lui aussi à l'activation, au
  chargement (F5, autre appareil) — `DigRunes.applyToCurrent`, puis redessiné et sauvegardé. Un bloc **déjà entamé**
  n'est jamais transformé (exclusion convenue).
- Inchangé (exclusions convenues) : **coffres** possibles, sans consommer ; blocs festifs ; trouvailles (souvenirs,
  collections, œufs) indépendantes ; rien en duel PvP ; le matériau choisi lui-même tombé naturellement ne consomme rien.
- PV, pièces, gemmes 💎, trouvailles et validation serveur restent ceux du bloc tiré (un Saphir transformé donne les
  pièces du Saphir) : aucune perte pour le joueur, aucun arbitrage. L'inventaire reçoit le matériau choisi **au lieu** du
  matériau tiré (un Saphir transformé en Pierre donne 1 Pierre, pas 1 Saphir) — c'est la demande du propriétaire.
- Textes de confirmation d'activation FR/EN/NL/ES mis à jour.
- Changelog joueur : `server/content/changelog/2026-12-18-runes-tous-minerais.json` (fix). Bientôt : rien (annonce
  « runes » déjà livrée).

## 4. Tests

- Nouveau `test/runes-144-owner-replay.test.js` (5 tests) : rejeu fidèle (PV = PV serveur), rune Granite sur Saphir
  affiché (10 blocs Granite, saphir/rubis transformés, coffres inchangés sans consommer), rune Pierre sur Quartz affiché
  (émeraude et saphir transformés), bloc entamé jamais transformé + F5 + bloc festif, câblage du code de production.
  **4 de ces 5 tests échouent sur l'ancien code** (vérifié) et passent après correction.
- `test/runes-144-generation.test.js` et `test/runes-144.test.js` mis à jour (gemmes/légendaires désormais convertis ;
  nouveau test serveur : rubis, diamant, fer météorique → pierre, coffre ni crédité ni consommé, exactement 3 consommés).
- `npm test` **1585/1585** sur le SHA exact `855403e` (release, HOME temporaire sans clé IA) ; identique sur la branche.
- Parcours Chromium réel (`test/e2e/runes-144.e2e.js`, serveur de test 3101, base de test) PC 1280×900 et smartphone
  390×844 : **38/38 OK** — bloc affiché intact à l'activation devenu Pierre (même n°), 10 blocs « Pierre » avec contour,
  compteur 10 → 1, **2 bombes de roche sur des blocs transformés** (−1 chacune, bloc suivant encore Pierre), F5 au
  milieu identique, aucun autre matériau (coffres seulement), serveur : effet terminé, exactement 10 pierres converties,
  aucune erreur console, aucun débordement. (Harnais corrigé : fenêtre de trouvaille refermée, clé de bombe valide.)
- `node scripts/check-player-changelog.js` : 52 entrées valides.
- Copie de production démarrée (port 3122) : `/health` ok, version `855403e`, empreintes joueurs identiques avant/après.
- GitHub Actions ✅ branche `f90be11` (https://github.com/ReC82/Dig/actions/runs/50186762371), develop `855403e`
  (https://github.com/ReC82/Dig/actions/runs/50186783286), main `855403e`
  (https://github.com/ReC82/Dig/actions/runs/50188828594).
- Après déploiement : 2 domaines 200 + `1.0.0+855403e`, journal sans erreur, `quick_check` ok, empreintes joueurs
  identiques à la sauvegarde pré-déploiement, `runes.js` servi contient la correction, Chromium prod 1280/390 sans
  erreur JS.

## 5. Test fonctionnel à faire en jeu (propriétaire)

1. Boutique → 🔮 Runes → activer une rune (ex. Granite) **sans toucher** le bloc affiché : il devient Granite
   immédiatement (contour violet), compteur « 🔮 Granite · 10 ».
2. Miner (main, Auto-Dig, bombe) : **chaque** bloc est Granite (plus aucun Saphir, Rubis, Quartz, Argile…). Seul un
   coffre peut apparaître : il ne fait pas baisser le compteur.
3. Le compteur baisse de 1 par bloc Granite cassé (aussi à la bombe) ; F5 au milieu → même bloc, même compteur.
4. Activer une rune sur un bloc **déjà entamé** : ce bloc reste tel quel, le suivant est Granite.
5. À la fin : « Rune terminée », 🎒 Inventaire +10 Granite (moins les granites naturels, qui ne consomment rien).

Classement : **Après lancement** (fonction bêta active, correction prioritaire demandée par le propriétaire).

## 6. Choix techniques faits seul

- Le bloc affiché intact est transformé (plutôt qu'ignoré) : seule lecture fidèle de « strictement les 10 prochains
  blocs » compatible avec l'exclusion convenue « jamais un bloc déjà entamé ». Sans risque de relance : sa nature, ses
  PV et ses gains sont inchangés.
- Gemmes transformées : la récompense 💎 éventuelle du bloc tiré est conservée (comme les pièces) pour ne jamais
  pénaliser le joueur qui utilise une rune ; seul le matériau d'inventaire change.

## 7. Décisions demandées au propriétaire

Aucune décision nouvelle nécessaire. Restent ouvertes, non bloquantes : 1) barème (courbe 4 472 × récompense^0,5 ×
rareté) ; 2) pièces du bloc tiré (recommandé) ; 3) runes fer météorique / cristal ancien désactivées (recommandé) ;
4) nom définitif.

## 8. Reste à faire

Recette du propriétaire. Atelier runique (#136) : étude seulement.

---

# Correction du 17/12/2026 (soir) — retour de recette du propriétaire

## 1. État réel

**Déployé en production (SHA `03d9b1b`) — en attente de recette.** Correction du bug P0 signalé à 21:28 et
rééquilibrage des prix (GO du propriétaire, même commentaire).

## 2. Le bug et sa cause (tracée, puis reproduite)

Retour : « rune active mais d'autres minerais ordinaires apparaissent (argile après une bombe) » ; captures 21:25
(493 m, Granite, rune Pierre · 7) et 21:29 (494 m, Quartz, Pierre · 6) ; « le compteur baisse malgré le matériau
affiché incorrect ».

Trace sur la production (lecture seule) : effet n° 1 (Pierre, 10) activé 20:23 UTC, 4 conversions serveur
(granite, granite, platine, granite → 4 pierres dans l'inventaire), restant 6. **Le serveur a bien rangé des pierres
dans l'inventaire, mais le bloc généré et affiché restait la nature tirée** (Granite, Quartz, Argile…) : la première
livraison ne transformait que le matériau crédité à la sauvegarde, jamais la génération du bloc (choix documenté
« seule la nature du matériau rangé change »). Ce n'était pas ce que le propriétaire attend : « les 10 prochains blocs
ordinaires **générés** du matériau choisi ». La bombe n'interrompait rien : après l'explosion, le bloc suivant était
simplement tiré normalement (argile).

Reproduction : `test/runes-144-generation.test.js` charge le vrai code client (gameState, blocks, save, runes) dans
un contexte isolé, graine fixe, 493 m : sans rune la suite contient Granite/Quartz ; le test échoue sur l'ancien
code (aucun bloc n'apparaît en Pierre) et passe sur le nouveau.

## 3. Correction (ce qui change pour le joueur)

- Pendant une rune active, **chaque bloc ordinaire qui apparaît est un bloc du matériau choisi** (nom, image, rareté,
  contour violet), à la main, à l'Auto-Dig comme après une bombe. Pastille « 🔮 Pierre · n » : n = blocs restants, y
  compris le bloc transformé affiché ; **−1 exactement par bloc transformé cassé** (main, Auto-Dig ou bombe).
- **Jamais remplacés ni consommés** : coffres, gemmes (elles donnent 💎), matériaux légendaires, blocs festifs, le
  matériau choisi lui-même (une Pierre naturelle reste une Pierre sans consommer), et **le bloc déjà affiché/entamé à
  l'activation**. Œufs, souvenirs d'événement et objets de collection sont des trouvailles indépendantes du bloc :
  ni remplacées ni consommées.
- **PV, pièces, gemme, trouvailles, profondeur, classement** : ceux du bloc tiré (la rune ne crée aucune pièce : pas
  d'arbitrage « miner des diamants pour leurs pièces »). La fiche « bloc » affiche le matériau choisi, les calculs
  restent ceux de la nature tirée.
- **F5, hors ligne, autre appareil** : le bloc transformé (nature d'origine, n° d'effet) et le compte sont dans la
  sauvegarde ; repris à l'identique, sans double compte ; aucune minuterie.
- Serveur : à chaque sauvegarde, il convertit dans l'inventaire **exactement les blocs transformés déclarés** et pas
  encore pris en compte (`acked` par nature), dans la même transaction, bornés par les blocs validés et par le
  restant ; jamais deux fois. Plus aucune conversion « au hasard » des prochains blocs validés.
- Effet n° 1 du propriétaire (Pierre, 6 restants) : continue avec le nouveau comportement (6 prochains blocs
  ordinaires en Pierre). Ses 9 runes Pierre achetées à 50 pièces sont **conservées** (aucun retrait rétroactif).

## 4. Prix : avant / après (barème provisoire, réglable dans le panel)

Nouvelle formule configurable (panel 🎅 Monuments → 🔮 Runes : « Courbe : coefficient / exposant », vides = ancien
barème linéaire) : **prix = 4 472 × récompense de base ^ 0,5 × rareté** (commun ×1, peu commun ×1,5, rare ×3,
épique ×4,5, légendaire ×4,5), arrondi à 2 chiffres, appliquée une fois par la décision
`issue144-rune-prices-2026-12-17` (journalisée ; un réglage ultérieur du panel n'est jamais écrasé).

| Rune | Avant | Après | Exemple propriétaire |
|---|---:|---:|---:|
| Terre meuble | 25 | 4 500 | — |
| Argile | 25 | 6 300 | — |
| Pierre | 50 | **10 000** | 10 k |
| Grès | 80 | 13 000 | 15 k |
| Granite | 240 | 27 000 | — |
| Charbon | 330 | 31 000 | 25 k |
| Obsidienne | 600 | 42 000 | — |
| Fer | 750 | 47 000 | 50 k |
| Quartz | 1 050 | 56 000 | — |
| Or | 2 200 | 140 000 | 150 k |
| Argent | 5 200 | 220 000 | — |
| Platine | 10 400 | 310 000 | — |
| Rubis | 19 500 | 510 000 | 500 k |
| Émeraude | 56 000 | 750 000 | — |
| Saphir | 57 000 | 880 000 | — |
| Améthyste | 78 000 | 1 000 000 | — |
| Diamant | 128 000 | **1 100 000** | 1 M |
| Fer météorique / Cristal ancien | désactivées | désactivées (1,5 M / 1,9 M si activées) | — |

Simulation (catalogue de production, gains de base sans bonus, `/tmp` non commité) :

| Profil | Pièces / bloc | Rune Pierre | Rune Or | Rune Diamant |
|---|---:|---:|---:|---:|
| 50 m | ~143 | ≈ 70 blocs de minage | ≈ 980 blocs | ≈ 7 700 blocs |
| 200 m | ~753 | ≈ 13 blocs | ≈ 190 blocs | ≈ 1 460 blocs |
| 494 m (profil propriétaire) | ~2 629 | ≈ 4 blocs | ≈ 53 blocs | ≈ 420 blocs |

Gain net « acheter une rune puis revendre ses 10 matériaux » (revente #134 = 2 % de la récompense) : toujours très
négatif (Pierre −9 999, Diamant −1 099 360) ; la rune ne donne aucune pièce. **Aucun arbitrage.** À 494 m, avec des
bonus de pièces, la rune Pierre reste abordable (≈ 4 blocs de minage) : c'est voulu par les exemples du propriétaire ;
le coefficient se relève dans le panel si besoin.

## 5. SHA, tests, vérifications

- Branche `feature/144-runes-transmutation` : `90cad7c` · develop : `03d9b1b` · déployé : `03d9b1b`.
- Tests locaux : `npm test` complet sur la branche (HOME temporaire sans clé IA) : 1576/1577, seul échec un test
  statique d'antibot qui vérifiait la ligne exacte `{ block: Blocks.current.type }` → mis à jour (`natureOf`), 26/26 ;
  puis `npm test` complet sur le SHA exact de release : **1577/1577** (release `03d9b1b`, HOME temporaire sans clé IA).
- `test/runes-144-generation.test.js` 4/4 (reproduction 493 m, exclusions, F5 + autre appareil + sauvegarde locale
  perdue, bombe/Auto-Dig) ; `test/runes-144.test.js` 9/9 (conversion exacte des blocs déclarés, rejeu sans double,
  déclarations invalides ignorées, validation en retard, OFF = pause, saison, TEST, courbe de prix + décision unique,
  achats passés conservés, HTTP parallèle).
- Navigateur réel (Chromium, serveur de test port 3101, base de test supprimée ensuite) 1280×900 et 390×844 :
  `test/e2e/runes-144.e2e.js` 28/28 — achat 10 000, bloc affiché inchangé à l'activation, 10 blocs « Pierre »
  (natures terre/argile/grès/charbon), compteur 10→1, F5 au milieu (même bloc, même compteur), serveur : effet
  terminé, exactement 10 pierres converties, aucune erreur console, pas de débordement.
- `node scripts/check-player-changelog.js` : 49 entrées OK.
- GitHub Actions : branche `90cad7c` ✅ success (https://github.com/ReC82/Dig/actions/runs/50164259586) · develop `03d9b1b` ✅ success (https://github.com/ReC82/Dig/actions/runs/50164282612) · main `03d9b1b` : ✅ success (https://github.com/ReC82/Dig/actions/runs/50166834481).
- Données joueurs : colonnes AJOUTÉES (`rune_effects.acked`, `rune_settings.coef`, `rune_settings.exponent`),
  aucune réécriture ; copie de prod : empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant/après démarrage, `quick_check` ok, décision de prix appliquée une fois, effet n° 1 intact (Pierre, 6 restants) ; copie supprimée.

## 6. Déploiement

- `main` avancé en avance rapide `8de77ec → 03d9b1b`, `scripts/deploy.sh` de la release : sauvegarde vérifiée
  `dig-20261217-225431-pre-deploy-03d9b1b.sqlite`, redémarrage, santé + version OK (22:54 Bruxelles).
- Après : dig.lodygames.com et dig.lodylands.com → 200 et `1.0.0+03d9b1b` ; journal sans erreur, une ligne
  « Décision issue144-rune-prices-2026-12-17 appliquée » ; `quick_check` ok ; empreintes joueurs identiques à la
  sauvegarde pré-déploiement ; `rune_settings` coef 4472 / exposant 0,5 ; effet n° 1 du propriétaire actif (6).
- Chromium sur la production (visiteur, 1280 et 390) : nouveau code servi (`Blocks.natureOf`, crochet runes),
  aucune erreur JS.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 8de77ec` + `sudo systemctl restart dig` (aucun
  changement de dépendances) ; colonnes ajoutées inoffensives pour l'ancien code.

## 7. Test fonctionnel à faire en jeu (propriétaire)

1. Ta rune Pierre active (6 restants) : mine quelques blocs → **chaque bloc ordinaire qui apparaît s'affiche
   « Pierre »** avec contour violet ; la pastille descend de 1 à chaque bloc Pierre cassé (Granite/Quartz ne doivent
   plus apparaître ; un coffre ou une gemme peut apparaître sans faire baisser le compteur).
2. Casse un bloc Pierre transformé avec une **bombe** → compteur −1, le bloc suivant est encore en Pierre.
3. F5 au milieu → même bloc, même compteur.
4. À la fin : « Rune Pierre terminée », 🎒 Inventaire ≈ +6 Pierre (en plus des pierres naturelles).
5. 🛒 → 🔮 Runes : nouveaux prix (Pierre 10 000, Or 140 000, Diamant 1 100 000) ; tes 9 runes Pierre sont toujours
   là. Panel 🎅 Monuments → 🔮 Runes : « Courbe : coefficient 4472 / exposant 0,5 ».

Classement : **Bloquant MVP public** (bug P0 sur une fonctionnalité publique payée en pièces).

## 8. Choix techniques faits seul

- Génération côté client (là où le bloc est tiré), comptage dans la sauvegarde, conversion autoritaire côté serveur
  bornée par les blocs validés : seul moyen d'afficher le bon matériau sans modifier la validation des PV (#77).
- Pièces/gemme/trouvailles de la nature tirée (anti-arbitrage) ; gemmes et légendaires naturels jamais remplacés.
- Si la validation d'une nature déclarée est en retard, le serveur prend une autre nature éligible validée de la même
  sauvegarde (jamais plus que le nombre de blocs transformés déclarés) : évite un effet bloqué « actif ».
- Rarities de la courbe (rare ×3, épique ×4,5) choisies pour coller aux exemples (Or 140 k, Rubis 510 k).
- Bientôt : rien à ajouter ni archiver (l'annonce « runes » a été remplacée à la première livraison).

## 9. Décisions demandées au propriétaire

1. Barème : garder la courbe (Pierre 10 000 … Diamant 1 100 000) ? *(recommandé : oui, ajustable dans le panel)*
2. Pièces d'un bloc transformé : garder celles du bloc tiré (anti-arbitrage) ou payer celles du matériau choisi ?
   *(recommandé : bloc tiré)*
3. Fer météorique / cristal ancien : laisser désactivées ? *(recommandé : oui)*
4. Nom « Rune de transmutation » définitif ?

## 10. Reste à faire

- Atelier runique (#136) : proposition seulement (inchangée).
- Limite connue : badges « blocs minés par type » et missions comptent la nature tirée (un bloc Granite affiché
  « Pierre » compte comme Granite), comme la validation serveur ; l'inventaire, lui, reçoit bien la Pierre.

---


# Livraison du 17/12/2026

## 1. État réel

**Déployé en production (SHA `4af7c92`, 17/12 19:58 Bruxelles) — runes ACTIVES pour tous les inscrits (drapeau `runes` public, décision appliquée une fois) — en attente de recette.**

Base : GO du propriétaire du 17/12 (corps du ticket) + priorité renforcée du 17/12 16:24 (« joueur bloqué par manque
de ~80 pierres malgré ~4 M de pièces » ; activer pour tous les inscrits après tests #139, pas d'avant-première
lody seule ; barèmes provisoires documentés ; aucune dépense IA).

## 2. Ce qui change pour le joueur

- **🛒 Boutique → rayon 🔮 Runes** (nouvelle ancre en haut de la Boutique, à côté de 🧱 Matériaux) : une ligne par
  matériau — « Rune : Pierre · Prix 50,00 · Tu en as 3 » avec **Acheter** et, si tu en as, **Activer**.
  - Matériau jamais miné : ligne grisée « 🔒 Mine d'abord au moins un bloc de ce matériau (dès N m) ».
  - **Acheter** : quantité (champ + 1 / 5 / 10), total, solde et nombre de runes après l'achat, **Confirmer
    l'achat** / Annuler. Rien n'est acheté sans confirmation.
  - **Activer** : « Activer la rune Diamant ? Les 10 prochains blocs ordinaires que tu casses deviendront du Diamant
    dans ton inventaire. Le bloc en cours n'est pas transformé. Coffres, blocs festifs et trouvailles ne sont jamais
    remplacés. » → **Activer** / Annuler. Une seule rune active à la fois (bouton désactivé sinon).
  - Encadré « 🔮 Rune active : Diamant — encore 7 / 10 blocs » et « Mes derniers achats » repliable.
- **Sous le bloc** : pastille violette « 🔮 Diamant · 7 » (cliquable → Boutique sur le rayon Runes) ; le bloc qui
  sera transformé est entouré de violet. À la fin : « 🔮 Rune Diamant terminée : 10 blocs transformés. »
- Le bloc garde **ses PV, ses pièces, sa profondeur et son classement** : seule la nature du matériau rangé dans
  l'inventaire change (le bloc « Pierre » cassé rapporte ses pièces de pierre, mais 1 Diamant entre dans
  l'inventaire au lieu d'1 Pierre).
- FR/EN/NL/ES, icônes existantes des blocs avec un petit 🔮 (aucune image nouvelle, aucun appel IA).

## 3. Règles serveur (`server/runes.js`, routes `server/runeRoutes.js`)

- **Décompte serveur persistant, multi-session** : l'effet actif est une ligne `rune_effects` (une seule active par
  compte : index unique partiel). Il avance **uniquement** quand l'inventaire (#132, `monuments.processSave`) crédite
  des blocs détruits **validés par le serveur**, **dans la même transaction** (point de sauvegarde : une erreur de
  rune n'empêche jamais le crédit ordinaire). Un bloc converti = 1 matériau choisi **au lieu** du matériau d'origine,
  jamais les deux. Aucune minuterie : rien n'expire, **aucune perte hors ligne**, F5, autre appareil ou nouvelle
  saison (compteurs de blocs jamais remis à zéro).
- **Éligible** : bloc ordinaire crédité à l'inventaire, autre que le matériau choisi ; manuel, Auto-Dig et mixte
  comptent comme pour l'inventaire. **Jamais** : coffres, blocs festifs (#103), objets d'événement (#56), collections
  (#39), œufs (#135), PvP (#126, ne crédite rien), ni le bloc affiché au moment de l'activation (`skipCurrent`, au plus
  1, recalculé par le client : seulement si ce bloc est lui-même éligible). Conversion des moins précieux d'abord.
- **Achat** `POST /api/runes/buy {item, qty ≤ 100, unitCents, requestId, controllerId}` — UNE transaction : main de
  jeu (#35) → doublon (même clé = même résultat, aucun second débit) → rune activée au barème → matériau découvert →
  prix revérifié (`price_changed`) → pièces suffisantes → stock de runes + journal `rune_ledger` → débit au centime
  (#113, nouvelle révision) → `rune_buys` (ajout seul) + `user_events`.
- **Activation** `POST /api/runes/activate {item, requestId, skipCurrent, controllerId}` — UNE transaction : main de
  jeu → doublon → aucun effet actif (`already_active`) → rune possédée → −1 rune + effet de 10 blocs. Client :
  sauvegarde envoyée **avant** l'achat et l'activation (aucun bloc déjà cassé n'est transformé après coup).
- `GET /api/runes` (barème, découvertes, mes runes, effet actif, derniers achats) ; la réponse de
  `POST /api/me/save` contient `runes: { active, lastDone }` pour recaler le compteur du client.
- **Pas de revente ni d'échange de runes.** Journaux `rune_ledger`, `rune_buys`, `rune_conversions`, `rune_audit` en
  ajout seul (triggers) ; effets réels non supprimables.
- **Portées** (drapeau `runes` de #131, exige l'inventaire) : OFF → 404 et **conversion en pause** (effet conservé, il
  reprend à la réouverture) ; privé/pilote → **runes de TEST** (aucune pièce, matériaux transformés versés dans un stock
  de TEST, l'inventaire réel ne bouge jamais) ; réel seulement si inventaire ET runes sont publics. Reset du bac à sable
  = runes de TEST effacées.
- **Activation bêta** : décision `issue144-public-runes-2026-12-17` appliquée **une fois** au démarrage (drapeau public
  seulement s'il n'a jamais été touché dans le panel). Retour arrière : 🧪 Avant-premières → `runes` OFF (immédiat).

## 4. Barème provisoire bêta (non définitif, panel 🎅 Monuments → 🔮 Runes)

Prix d'une rune = **10 blocs × récompense de base × 100 % × multiplicateur de rareté** (commun ×1, peu commun ×1,5,
rare ×2, épique ×3, légendaire ×4), **au moins 25 pièces**, et **toujours > valeur de revente des 10 matériaux
obtenus** (vérifié par le serveur au calcul ET à l'enregistrement d'un prix propre).

| Matériau | Rareté | Rune (10 blocs) | Revente des 10 (#134, 2 %) | Achat de 10 au stock commun (50 %) |
|---|---|---|---|---|
| Terre meuble | commun | 25 | 0,20 | 5 |
| Pierre | commun | **50** | 1,00 | 25 |
| Grès | commun | 80 | 1,60 | 40 |
| Granite | peu commun | 240 | 3,20 | 80 |
| Charbon | peu commun | 330 | 4,40 | 110 |
| Minerai de fer | peu commun | 750 | 10 | 250 |
| Minerai d'or | rare | 2 200 | 22 | 550 |
| Minerai de platine | rare | 10 400 | 104 | 2 600 |
| Rubis | épique | 19 500 | 130 | 3 250 |
| Améthyste | épique | 78 000 | 520 | 13 000 |
| Émeraude | légendaire | 56 000 | 280 | 7 000 |
| Diamant | légendaire | 128 000 | 640 | 16 000 |
| Fer météorique / Cristal ancien | légendaire | 208 000 / 360 000 | — | **désactivées par défaut** (matériaux spéciaux non validés) |

- **Arbitrage impossible** : la rune ne crée aucune pièce (pièces du bloc inchangées) ; acheter une rune puis revendre
  ses 10 matériaux rend au mieux 1/20 du prix (diamant 640 / 128 000 ; pierre 1 / 50).
- **Cas du propriétaire** : 80 pierres manquantes = 8 runes Pierre = **400 pièces** et 80 blocs cassés (le stock commun
  de #134 est vide tant que personne ne vend).
- **Inflation (#129)** : la rune est un **puits de pièces** (les pièces payées disparaissent) ; elle crée des matériaux
  mais seulement au rythme du minage du joueur (10 blocs par rune, un effet à la fois) : aucune production hors minage.
- Rune plus chère par unité que l'achat au stock commun (×2 pour la pierre, ×8 pour le diamant) : le stock commun reste
  la voie bon marché quand il est garni ; la rune est la voie garantie. Réglable par % global, multiplicateurs de
  rareté, plancher, prix propre ou suspension par matériau.
- Matériau à **découvrir** d'abord (au moins un bloc validé de ce type, toutes saisons) : pas de diamants dès 1 m
  pour un nouveau compte.

## 5. Panel admin (🎅 Monuments → carte 🔮 Runes de transmutation)

% de la récompense de base, plancher, blocs par rune (nouveaux effets seulement), multiplicateurs de rareté, et par
matériau : prix barème, prix propre, « En vente », prix appliqué (minimum = revente + 0,01). Bandeau : drapeau, achats
réels 24 h / total, matériaux transformés, **effets actifs** (joueur, matériau, reste), derniers achats. Journal des
réglages (ajout seul). Saisie protégée contre la perte (#61).

## 6. SHA, tests, procédure

- Branche `feature/144-runes-transmutation`, commit `4d10dec` ; **develop `4af7c92`**.
- `test/runes-144.test.js` (8 tests) : barème (rareté, plancher, > revente, spéciaux OFF, validations admin, journal
  en ajout seul) ; achat réel (pièces au centime, révision, gemmes intactes, renvoi idempotent, clé réutilisée
  refusée) ; refus sans aucun effet (non découvert, pièces, prix changé, quantité, coffre, clé, main de jeu, suspendu) ;
  activation + conversion sur 4 sauvegardes (bloc entamé non transformé, diamant naturel non compté, coffre exclu,
  moins précieux d'abord, effet terminé à 10, plus rien ensuite, total crédité = blocs validés) ; **pas de perte** :
  OFF = pause, nouvelle saison, reprise ; **runes de TEST** (aucune pièce, inventaire réel inchangé, stock de TEST,
  autre compte 404, reset) ; décision unique ; **HTTP réel** : 6 achats parallèles → 5 réussis, pièces exactes ; même
  clé ×5 → 1 débit ; **5 activations parallèles → 1 effet, 1 rune débitée** ; état renvoyé par `/api/me/save` ;
  barème admin (prix < revente refusé, % modifié → `price_changed` côté joueur) ; textes FR/EN/NL/ES complets.
- Tests de non-régression ciblés : #134 (vente, boutique), #131 (avant-premières), #132 (monuments) : 32/32.
- **`npm test` complet 1561/1561 sur la branche sans clé IA** (`HOME` temporaire) ; **1561/1561 sur le SHA exact `4af7c92`** dans le worktree de release, sans clé IA.
- `node scripts/check-player-changelog.js` : 47 entrées valides.
- **Navigateur** (serveur de test port 3101, base de test, décisions appliquées au démarrage), Chromium headless
  390×844 et 1280×900 : rayon 🔮 Runes visible, lignes verrouillées « 🔒 … (dès 4 m) », achat d'une rune Diamant
  (128 000 pièces, solde 300 K → 172 K), activation confirmée, pastille « 🔮 Diamant · 10 », bloc affiché non entouré
  (bloc entamé), puis minage : pastille 7 → 6, blocs suivants entourés ; **serveur** : effet `remaining 6`, conversions
  `terre_meuble ×3` et `pierre ×1` → +4 diamants dans l'inventaire, compteur du client = serveur après sauvegarde ;
  **aucune erreur JavaScript**.

## 7. Déploiement

- **Copie de la production** démarrée avec `4af7c92` (port 3122, `NODE_ENV=production`) : `/health` OK, version
  `1.0.0+4af7c92`, décision `issue144-public-runes-2026-12-17` appliquée, **seules des tables AJOUTÉES** (`rune_settings`,
  `rune_prices`, `rune_stock`, `rune_ledger`, `rune_buys`, `rune_effects`, `rune_conversions`, `rune_audit`), aucune
  colonne modifiée ; **empreintes identiques** avant/après (users, user_saves, season_rankings, seasons, leagues,
  player_click_tracking, inventory_stock) ; `quick_check` ok ; copie supprimée.
- `main` avancé en avance rapide `b49cf4d → 4af7c92` ; `scripts/deploy.sh` (script de la release) : sauvegarde vérifiée
  `~/backups/dig/dig-20261217-195837-pre-deploy-4af7c92.sqlite`, en service 19:58:40.
- Après : dig.lodygames.com et dig.lodylands.com → 200 et `1.0.0+4af7c92` ; journal sans erreur ; `quick_check` ok ;
  drapeau `runes` = public ; **empreintes joueurs identiques** à la sauvegarde pré-déploiement ; production en
  navigateur (390 et 1280 px, invité) : module chargé, pastille masquée sans rune, aucune erreur JavaScript.
- **GitHub Actions** : branche `4d10dec` ✅ success (https://github.com/ReC82/Dig/actions/runs/50129797755) · develop
  `4af7c92` ✅ success (https://github.com/ReC82/Dig/actions/runs/50129827684) · main `4af7c92` ✅ success
  (https://github.com/ReC82/Dig/actions/runs/50132439000). Version servie : `1.0.0+4af7c92` sur les deux domaines.
- **Retour arrière** : 🧪 Avant-premières → `runes` OFF (immédiat ; effets conservés, conversion en pause, aucune
  rune ni pièce perdue) ; ou code `git -C /home/ubuntu/Dig reset --keep b49cf4d` + redémarrage (tables ajoutées inertes ;
  sans le code, un effet actif ne convertit plus rien et l'inventaire reçoit les matériaux ordinaires).
- **Changelog joueur** : `server/content/changelog/2026-12-17-runes-transmutation.json` (feature, major, inscrits, lien
  Boutique), publié 10 min après la mise en service ; `"replacesSoon": "runes"` → l'annonce 🔜 Bientôt « Des runes pour
  orienter ton minage » est archivée à la publication. Bombes (#146), œufs/créatures et évolutions du village gardent
  leurs annonces Bientôt.
- Données joueurs : **ajout seul** ; seule une action confirmée par le joueur (achat, activation) modifie ses pièces ou
  ses runes ; la conversion ne change que la nature des matériaux crédités pendant un effet actif.

## 8. Test fonctionnel à faire par le propriétaire (en jeu)

1. 🛒 Boutique → **🔮 Runes** : les matériaux que tu as déjà minés ont un prix (Pierre 50) ; les autres sont 🔒.
2. **Acheter** une rune Pierre → 1 → Confirmer : solde −50, « Tu en as 1 ».
3. **Activer** → lire la fenêtre → Activer : encadré « 🔮 Rune active : Pierre — encore 10 / 10 blocs ».
4. Retour au minage : pastille violette **« 🔮 Pierre · 10 »** sous le bloc ; le bloc déjà affiché n'est pas entouré,
   les suivants (s'ils ne sont pas déjà de la pierre, ni des coffres) sont entourés de violet.
5. Casse 10 blocs ordinaires (quelques secondes pour la sauvegarde) : la pastille descend jusqu'à 0, message
   « Rune Pierre terminée : 10 blocs transformés ». Collection → 🎒 Inventaire : **+10 Pierre** environ (en plus des
   pierres naturelles), les autres matériaux de ces blocs ne sont pas ajoutés.
6. Pendant qu'une rune est active, « Activer » est grisé pour les autres runes.
7. Panel 🎅 Monuments → 🔮 Runes : ton achat, ton effet actif puis les matériaux transformés ; prix modifiables.

Classement : **Après lancement** (économie bêta), priorité P1 renforcée par le propriétaire.

## 9. Choix techniques faits seul

- **Conversion côté serveur, sur l'inventaire** (et non changement du type du bloc côté client) : le type des blocs est
  déclaré par le client (#38) ; le faire décider par le serveur sur les blocs **validés** rend la rune infalsifiable,
  atomique avec le crédit, et sans effet sur PV, pièces, profondeur, classement, anti-bot, événements, collections.
  Le client n'affiche qu'une **prévision** (pastille, contour), recalée à chaque sauvegarde.
- Blocs **manuels et Auto-Dig** comptent (même règle que l'inventaire) : rien n'est perdu si l'Auto-Dig casse les
  blocs ; le joueur choisit le moment d'activer.
- Un bloc déjà du matériau choisi ne consomme pas la rune (sinon une rune Pierre à 5 m serait gâchée).
- Matériau à découvrir : garde-fou simple contre l'achat de diamants par un compte neuf.
- Rune activable/désactivable par matériau ; fer météorique et cristal ancien désactivés par défaut (« exclure
  matériaux spéciaux non validés »).
- Drapeau séparé `runes` (#131) : coupure immédiate sans couper l'inventaire, la vente ni la boutique.

## 10. Futur atelier runique (#136) — étude seulement, rien développé

Proposition à valider plus tard : bâtiment « Atelier runique » du village (recette pierre/granite/obsidienne + pièces),
qui **fabrique** des runes à partir de matériaux (ex. 30 matériaux communs + pièces → 1 rune du palier supérieur,
éventuellement gemmes/fragments pour les runes légendaires), durée de fabrication par niveau d'atelier (1 h → 15 min),
1 fabrication à la fois au niveau 1. Les runes fabriquées iraient dans le même stock (`rune_stock`, `kind` « craft »).
Aucune table ni écran créé.

## 11. Décisions demandées au propriétaire

1. **Barème** : garder **10 blocs × récompense de base × rareté (×1 → ×4), plancher 25** (Pierre 50, Diamant 128 000)
   pendant la bêta (recommandé : puits de pièces, ≥ 20× la revente), ou l'ajuster dans le panel ?
2. **Auto-Dig** : garder la conversion des blocs **manuels ET Auto-Dig** (recommandé, comme l'inventaire) ou réserver
   les runes aux blocs cassés à la main ?
3. **Matériaux spéciaux** (fer météorique, cristal ancien) : laisser leurs runes désactivées (recommandé) ?
4. **Nom** « Rune de transmutation » : définitif ?

## 12. Reste à faire

- Atelier runique (#136) après décision (section 10).
- Coordination bombes spécialisées (#146) : même rayon de Boutique (ancre prête), même modèle d'achat idempotent.
- Si besoin : limite d'achat de runes par jour (non demandée).
