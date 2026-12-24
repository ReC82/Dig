# Ticket #163 — [P1] Premier œuf accessible, types de créatures, incubateurs et bestiaire

Lien : https://github.com/ReC82/Dig/issues/163

---

## Reprise du 24/12/2026 (soir) — Diglings, fenêtre de découverte, finitions UX

### 1. État réel

**Déployé en production (SHA `12aa486`) le 24/12/2026 à 22:22 (Bruxelles) — en attente de recette.**
Branche `feature/163-diglings-ux` (commit `6d10440`), **develop `12aa486`**.

Retours pris en compte (commentaires du propriétaire du 24/12) : correction « Diglings » (13:33, annule Vapourylins),
relecture du rapport (14:21), recette mobile (14:29), premier œuf obtenu sans fenêtre (14:36) et complément (14:40).
Le drop fondateur « tous les légendaires » (commentaire de 13:28) est **déjà livré par #153** (`b71acf2`, la règle
s'affiche en jeu : « chaque bloc légendaire (Émeraude, Diamant, Fer météorique, Cristal ancien)… ») : rien refait ici.

### 2. Ce qui a changé pour les joueurs

- **Diglings** : « Créatures » devient **Digling / Diglings** partout côté joueur (onglet 🦎 Diglings, « Mes Diglings »,
  fiches, exploration, règles du parrainage, fenêtre de découverte) dans les 4 langues (+ italien pilote). Le terme est
  **centralisé** : réglage `naming` des créatures (panel 🥚 Diglings → 🌱 Premier œuf & types → « 🔤 Nom collectif »,
  singulier/pluriel × FR/EN/NL/ES) ; les textes écrivent `{DIGLING}` / `{DIGLINGS}`, remplacés par `public/js/naming.js`
  (dans `I18n.t` et `DigCreatures.tr`). Renommer = changer ce réglage : aucun identifiant technique, nom d'espèce
  (Lithor, Taupyre, Opalisse, Mousselin) ni donnée n'en dépend. Admin : rubrique « 🥚 Diglings (créatures) », domaine
  « Village & Diglings ». L'annonce Bientôt de l'exploration devient « Tes Diglings partent explorer » (décision unique
  `issue163-soon-text-diglings-exploration-2026-12-24`, appliquée en production sur l'annonce n° 121 ; jamais par-dessus
  un texte retouché dans le panel).
- **Fenêtre de découverte d'un œuf** (premier œuf, œuf fossile, œuf de parrainage) : vraie fenêtre volontaire (celle des
  souvenirs #56) — « 🎉 Bravo ! », visuel de l'œuf qui frémit dans un halo, nom, édition et numéro, histoire, rappel que
  le Digling reste secret jusqu'à l'éclosion ; boutons **« Génial ! »** et **« 🎒 Voir mon œuf »** (ouvre Collection →
  Inventaire → Objets spéciaux). Le fond ne ferme jamais la fenêtre ; les boutons ne réagissent qu'après **0,9 s**
  (un tap de minage en cours ne la ferme pas). L'entrée du journal est conservée.
- **Carte « 🌱 Ton premier œuf »** en tête des Objets spéciaux : visuel publié de l'œuf moussu, « Offert · 1 par compte »,
  compteur `43 / 150 blocs`, barre de progression, explication derrière « ⓘ Comment ça marche ? » (fermée). La règle de
  la chasse fondatrice limitée passe en dessous, en texte discret. Les règles d'incubation sont repliées (ⓘ) et
  n'apparaissent que s'il y a un œuf.
- **Bestiaire** : « Espèces découvertes : 0 / 3 », note « Ton Digling de recette n'entre pas dans le bestiaire » si tu en
  possèdes un (clarifie « 1 possédé / 0 sur 3 » sans changer les compteurs), cartes mystère au même gabarit (silhouette
  plus lisible dans un médaillon, nom « ? ? ? », type et rareté colorés), fiche avec titres de sections, retour
  « ← Bestiaire » en pastille Dig (plus de bouton gris natif). « Mes Diglings / Bestiaire » en contrôle segmenté léger.
- **Onglets de l'inventaire** sur une seule ligne en pastilles (défilement horizontal discret, onglet actif centré) au
  lieu de tuiles hautes sur deux lignes coupées à droite.

### 3. Pourquoi la fenêtre n'était pas apparue — audit

- Avant : à la découverte, le client ouvrait la **fiche d'objet** (`find-modal`), qui se ferme sur un tap à côté, et
  **acquittait l'œuf (`seen_at`) dès l'ouverture**. En production, l'œuf du propriétaire a `seen_at` = `found_at` à la
  seconde (14:33:41 UTC) : la fiche s'est ouverte puis a été refermée par les taps de minage, et n'est jamais revenue.
- Maintenant : acquittement **seulement à la fermeture volontaire** ; si la page se ferme avant (F5, reconnexion, coupure),
  la fenêtre revient au chargement suivant ; une seule fenêtre par œuf et par page (clé `egg:<uuid>`). L'attribution
  reste 100 % serveur (clé d'émission unique `starter:<id>`, aucun doublon, aucun œuf réinitialisé).

### 4. Vérification du déclenchement (traces de production, lecture seule)

- Œuf du compte propriétaire : provenance `{"source":"starter","blocks":63,"guarantee":150,"manualBlocks":1865}` →
  tiré au **63e bloc éligible** (chance de ce bloc : 0,3 % + 62 × 0,03 % = 2,16 % ; probabilité cumulée d'avoir l'œuf
  avant ou au 63e bloc ≈ 54 %). Une obtention avant 150 est donc normale : 150 est la garantie maximale.
- Blocs éligibles = min(blocs **manuels validés par le serveur**, blocs **finis d'un coup manuel** `handFinalBlocks`).
  Les bombes et charges à minerai (`_bombDestroy`) n'incrémentent **ni** `manualBlocks` **ni** `handFinalBlocks` ;
  l'Auto-Dig (même bloc mixte) n'incrémente pas `handFinalBlocks` ; un coup sur un bloc non détruit n'incrémente rien.
  Les bombes vues dans le journal juste avant n'ont donc pas pu compter.
- **Runes** (sémantique actuelle, inchangée) : un bloc transmuté par une rune et **fini à la main** compte pour le premier
  œuf (il compte comme bloc manuel) ; il ne compte pas pour l'œuf fossile légendaire (#153, matériau naturel exigé).
- **Délai d'affichage** : le tirage a lieu à la sauvegarde cloud (toutes les 12 s) sur les blocs finis depuis la
  précédente. L'œuf apparu pendant le minage du bloc d'argent à 624 m venait d'un bloc **déjà terminé** dans les 12 s
  précédentes — jamais d'un coup sur le bloc en cours. Cadence non modifiée (autorité serveur, anti-bot, charge).
- Limite honnête : on connaît le rang du bloc gagnant (63e bloc éligible depuis l'activation), **pas** l'identité ni la
  profondeur exacte de ce bloc (non journalisées).
- Tests ajoutés : coup sur bloc non fini / bombes / Auto-Dig → ni comptage ni tirage ; gagnant au 1er bloc éligible ;
  acquittement idempotent ; (déjà couverts : garantie au 150e, une fois par compte, anti-bot, invité).

### 5. Tests et vérifications

- `npm test` : **1867/1867** sur la branche sans clé IA (`HOME` temporaire) et sur la release `12aa486` (HOME normal).
- `test/creatures-163.test.js` 14/14 (2 nouveaux), `test/diglings-ui-163.test.js` 4/4 (nouveau).
- Parcours Chromium `test/e2e/diglings-163.e2e.js` (serveur de test 3101, base neuve) : **33/33 OK** — carte 43/150,
  barre 29 %, visuel, aide fermée ; onglet Diglings ; segmenté + compteur d'espèces ; fiche mystère + retour stylé ;
  EN/NL/ES (« My / Mijn / Mis Diglings ») ; fenêtre au chargement, taps immédiats et taps sur le fond ignorés, pas
  d'acquittement avant fermeture, « Génial ! » ferme et acquitte, pas de nouvelle fenêtre après F5 ; « Voir mon œuf »
  ouvre l'œuf moussu ; aucun débordement 320/390/1280 ; aucune erreur JS.
- Copie de la base de production démarrée avec la release (3122) : santé + version OK, empreintes de `users`,
  `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** ; seule l'annonce n° 121
  change de texte. `node scripts/check-player-changelog.js` : 88 entrées valides.
- GitHub Actions : develop `12aa486` **success** (https://github.com/ReC82/Dig/actions/runs/51666868261) ; main `12aa486` **success** (https://github.com/ReC82/Dig/actions/runs/51669320292). Version servie : `1.0.0+12aa486` sur les deux domaines.

### 6. Déploiement

- `12aa486` déployé le 24/12 à 22:22 (6250788 → 12aa486, `npm ci` non requis) ; sauvegarde vérifiée
  `~/backups/dig/dig-20261224-222234-pre-deploy-12aa486.sqlite`.
- Après : les deux domaines → 200 et `1.0.0+12aa486` ; journal sans erreur (décision Bientôt appliquée) ;
  `pragma quick_check` = ok ; nombres de lignes des tables joueurs identiques à la sauvegarde ; Chromium sur la
  production (390 et 1280) : `naming.js` chargé, règle du parrainage « œuf de Digling », 0 erreur JS.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 6250788` + `sudo systemctl restart dig` (aucune migration de
  schéma ; le réglage `naming` absent = défaut).

**Test à faire en jeu (propriétaire)** — classement : *Après lancement* (finition) :
1. Collection → 🎒 Inventaire : les onglets tiennent sur une ligne ; « 🦎 Diglings » à la place de « Créatures ».
2. Avec un compte sans premier œuf : 🥚 Objets spéciaux → carte « 🌱 Ton premier œuf » avec visuel, compteur et barre ;
   « ⓘ Comment ça marche ? » s'ouvre au toucher.
3. 🦎 Diglings → Bestiaire : « Espèces découvertes : 0 / 3 » et, sur ton compte, la note sur ton Digling de recette ;
   ouvre une carte mystère puis « ← Bestiaire ».
4. Premier œuf (nouveau compte, ou futur œuf fossile) : la fenêtre « 🎉 Bravo ! » doit rester affichée malgré tes taps
   de minage, jusqu'à « Génial ! » ou « 🎒 Voir mon œuf ». Si tu fermes l'onglet avant, elle revient à la prochaine visite.
5. Panel → 🥚 Diglings (créatures) → 🌱 Premier œuf & types → « 🔤 Nom collectif » : les 8 champs Digling/Diglings.
   (Ton propre œuf a déjà été acquitté avant ce correctif : la fenêtre ne te sera pas reproposée.)

### 7. Choix techniques faits seul

- Réutilisation de la fenêtre de découverte des souvenirs (#56) plutôt qu'une nouvelle (consigne « corriger l'existant ») ;
  armement 0,9 s **réservé aux œufs** (comportement des souvenirs/collection inchangé, tests #56/#120 intacts).
- Terme collectif dans le réglage des créatures (servi avec `GET /api/creatures`) + défaut client « Digling/Diglings » :
  aucun appel réseau supplémentaire ; un renommage s'applique au chargement suivant. Les annonces déjà publiées (news)
  sont du texte figé : un futur renommage s'y fait dans 📰 Actualités.
- Ancien changelog publié (« Collection → Inventaire → Créatures ») non réécrit (texte déjà publié).

### 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire.

### 9. Restes / suites

- Le drop fondateur légendaire relève de #153 (livré). L'éclosion publique de #157 et l'exploration de #158 sont
  inchangées. Les popups illustrées des nouveautés (#164) pourront réutiliser `{DIGLING}`/`DigNaming`.
- « Pas très beau visuellement » ailleurs dans les créatures (cartes de créatures, incubateur) : hors de cette passe.

### Changelog joueur · Bientôt · API IA · Recette UX

- Changelog : `server/content/changelog/2026-12-24-diglings-decouverte-oeuf.json` (feature, minor, inscrits, lien
  Collection, vignette de l'œuf moussu existante). Bientôt : aucune annonce ajoutée ni livrée (l'exploration reste en
  chantier) ; texte de l'annonce existante renommé « Diglings ».
- API IA : **aucun appel IA** (visuel de l'œuf moussu réutilisé). `node tools/icons/ai-usage.js` : « 2026-12 : 11.46 USD
  estimés — aucun garde-fou mensuel local · aucun refus insufficient_quota en cours » (inchangé).
- Recette UX (U1–U14) — tenus : essentiels visibles 320/390/PC sans débordement ; textes longs repliés (ⓘ) ; cibles
  ≥ 36–44 px ; contraste des silhouettes renforcé ; visuel IA existant réutilisé (U13) ; animation courte et contextuelle
  (œuf qui frémit, halo, respiration de la carte) avec `prefers-reduced-motion` (U14) ; fenêtre volontaire pour une
  découverte importante ; 4 langues vérifiées. Non tenus / limites : sur 320 px, « Mes Diglings (0) » est en petite
  police ; la règle de la chasse fondatrice reste un paragraphe (discret) sous la carte.

---

## Livraison initiale du 24/12/2026 (après-midi)
Lien : https://github.com/ReC82/Dig/issues/163 · session DIGORCH du 24/12/2026 · demande du propriétaire du 24/12
(« GO développement/déploiement actif après tests pour découverte, incubation publique reste fermée »).

## 1. État réel

**Déployé en production (SHA `2bc0862`) le 24/12/2026 à 15:07 (Bruxelles) — en attente de recette.**

- **Premier œuf : ACTIF pour tous les comptes inscrits** (décision unique `issue163-starter-egg-types-2026-12-24`).
  Une fois par compte, en cassant des blocs **à la main** ; au plus tard au **150e** bloc compté. Comptes existants
  éligibles **sans attribution automatique** : le compteur part de leur première sauvegarde après la mise en ligne.
- **Bestiaire : visible** (Collection → 🎒 Inventaire → 🦎 Créatures → 📖 Bestiaire) pour tous les inscrits.
- **Incubation publique : toujours FERMÉE** (drapeau `creatures` OFF, inchangé). Ton cycle de recette Opalisse en cours
  n'est pas touché (aucune remise à zéro, aucune réattribution ; la vérification de compatibilité ne joue qu'au
  placement d'un œuf, l'incubateur actuel reste universel).
- Lithor (20 œufs, diamant ≥ 250 m, 10 %) et l'œuf de parrainage Taupyre : **inchangés, aucun quota consommé**.

## 2. Ce qui a été livré

**Audit #153 / #157 (avant de coder).** En production au 24/12 : 0 / 20 Lithor émis, 0 œuf de parrainage, 1 œuf de recette
(Opalisse, compte lody, en incubation), 8 comptes. Le seul accès réel à un œuf était le diamant ≥ 250 m (très rare pour
un nouveau joueur) : d'où la source « premier œuf » distincte.

**Source « premier œuf » (`server/creatures.js` : `processStarter`, appelée après chaque sauvegarde acceptée)**
- Nouvelle espèce **Mousselin** (EN Mossykin · NL Mousselin · ES Musgolín) : petite boule de mousse, type **Nature**,
  rareté commune ; œuf « moussu ». Visuels IA créature + œuf (`art/creatures/mousselin/`).
- Édition propre **Premiers pas** (canal `starter`, plafond 1 000 000, numérotation propre, affichée « n° 12 » sans
  plafond) : ne touche ni l'Édition fondatrice ni l'Édition des Parrains.
- Blocs comptés = min(blocs **manuels validés par le serveur**, blocs **finis d'un coup manuel**) — jamais l'Auto-Dig,
  même en bloc mixte ; aucun palier de profondeur ; retenue anti-bot = blocs ignorés ; saut aberrant (> 500 blocs entre
  deux sauvegardes) ignoré ; ancien client sans compteur = rien.
- Chance **progressive** du bloc n° k = 0,3 % + 0,03 % × (k − 1), **garantie au bloc 150** (≈ 41 % à 50 blocs, ≈ 83 % à
  100, médiane ≈ 70 blocs). Une seule fois par compte : clé d'émission `starter:<id>` (index unique) dans la même
  transaction que le tirage → aucun doublon même en concurrence. Aucun paiement.
- Joueur : ligne « 🌱 Premier œuf : 37 / 150 blocs cassés à la main… » dans 🥚 Objets spéciaux, message « Tu as trouvé
  ton premier œuf ! », fenêtre de découverte dédiée (« Ton premier œuf ! »), œuf rangé dans les Objets spéciaux.

**Types d'espèces (modèle extensible, purement descriptif)**
- Table `creature_types` : Roche 🪨, Feu 🔥, Nature 🌿, Eau 💧, Cristal 💎, Terre 🟤 (noms FR/EN/NL/ES, couleur, ordre),
  ajout/modification au panel, jamais supprimés (statut « masqué »). Aucun combat, aucune table d'affinités, aucun effet.
- Types posés une seule fois : Lithor = Roche, Taupyre = Feu, Opalisse = Cristal, Ambrelin = Roche, Mousselin = Nature
  (jamais par-dessus un choix du panel).

**Compatibilité des incubateurs (configurable, rien d'imposé)**
- Réglage `compat` : id du catalogue du village → types acceptés ou « * ». L'incubateur actuel reste **universel** ; un
  incubateur sans réglage est universel. Vérifiée au placement d'un œuf (`incubator_incompatible` sinon). Aucun nouveau
  bâtiment, aucun barème activé : un incubateur spécialisé s'ajoutera au catalogue du village quand ce sera décidé.

**Bestiaire joueur (mobile d'abord)**
- Deux vues dans 🦎 Créatures : « Mes créatures (n) » et « 📖 Bestiaire d/t » (ouvert par défaut sans créature).
- Grille compacte (3 colonnes à 320 px) : espèce non découverte = **silhouette mystère** générée par le serveur (image
  noircie, clé opaque — jamais l'image ni le nom d'origine dans la réponse), « ??? », type, rareté ; 🥚 si tu en as un œuf.
- Fiche d'espèce : nom/description seulement après éclosion, type, rareté, **sources publiques actives** (minage diamant
  ≥ 250 m avec œufs restants, parrainage 5 filleuls à 100 m, premier œuf) — jamais une probabilité ; « Tes créatures »
  (fiches individuelles complètes).
- Liste : espèces publiées avec une source active ou déjà possédées (réglage par espèce : auto / toujours / masquée) ;
  l'espèce de recette n'apparaît jamais.

**Numéro public individuel #0001, #0002…**
- Colonne `creatures.public_no` (index unique) + compteur monotone `creature_public_counter` (un déclencheur interdit de le
  faire reculer) : attribué **dans la transaction de l'éclosion**, jamais réutilisé, immuable (déclencheur), distinct de
  l'identifiant d'espèce et du numéro d'œuf. Série **publique seulement** : œufs de recette, synthétiques et bac à sable
  n'en reçoivent jamais. Migration idempotente des créatures publiques existantes (aucune en production : 0 renuméroté).
- Affiché en tête de la fiche : « #0002 · n° 1 / 1000 ». Aucune donnée privée (ni pseudo, ni autre joueur).

**Panel (#162, sans nouvelle entrée principale)** : 🥚 Créatures → **🌱 Premier œuf & types** (activation, chance de base,
pas, garantie, édition, simulation exacte « trouvé après 25/50/100 blocs, médiane » ; tableau des types ; compatibilité
par incubateur) ; 🥚 Créatures → Espèces & visuels : **Type** et **Bestiaire** de l'espèce. Action rapide
« Régler le premier œuf ». Audit `beta-flags-audit.js` : nouvelle ligne « Premier œuf (#163) ».

Fichiers : `server/creatures.js`, `server/creatureRoutes.js`, `server/index.js`, `public/js/creatures.js`,
`public/js/main.js`, `public/css/creatures.css`, `public/admin/{index.html,admin.js,creatures-admin.js}`,
`scripts/beta-flags-audit.js`, `tools/creatures/generate-visual.js` (ticket paramétrable), `art/creatures/mousselin/`,
`public/assets/creatures/v1/oeuf-premier-256.webp`, `server/content/changelog/2026-12-24-premier-oeuf-bestiaire.json`,
`docs/admin-navigation.md`, tests `test/creatures-163.test.js` (+ attentes de canaux dans 135/153, registre #162).

## 3. SHA, branche, procédure de test

- Branche `feature/163-premier-oeuf-bestiaire` · commits `ff449d3`, `08e2a01` · **develop `2bc0862`**.
- `npm test` (1842 tests) ; `node --test test/creatures-163.test.js` (12 tests : décision unique, chance/garantie,
  comptes existants, Auto-Dig exclu, une fois par compte, quotas intacts, invité, OFF/ON, types, compatibilité,
  numéro public + migration + immutabilité, bestiaire sans indice nominatif, silhouette sombre, HTTP admin/joueur).

## 4. Vérifications

- Tests locaux : `npm test` 1842/1842 sur la branche puis sur le SHA exact de la release ; tests créatures sans clé IA
  (`HOME` temporaire) 30/30.
- Serveur de test (base neuve, décisions appliquées) : décision #163 appliquée une fois (types, fiche publiée avec visuels
  définitifs, édition active, premier œuf ON). Captures réelles 320 / 390 / 1280 : aucun débordement horizontal, aucune
  erreur JS, tuiles 111 px.
- Copie de la base de production démarrée avec la release (port 3122) : santé + version OK, décision #163 appliquée
  (types posés sur Lithor/Ambrelin/Taupyre/Opalisse, Mousselin publié avec ses visuels, édition active, premier œuf ON) ;
  empreintes (lignes + hachage des colonnes existantes) **identiques** pour `users`, `user_saves`, `season_rankings`,
  `seasons`, `leagues`, `player_click_tracking`, `creature_eggs`, `creature_incubations` ; seules des lignes AJOUTÉES
  (canal `starter`, édition Premiers pas, espèce Mousselin) ; 0 numéro public attribué (aucune créature publique).
- Constaté pendant la session : ta créature de recette **Opalisse a éclos** à 13:47 UTC (avant le déploiement). Créature de
  recette → hors série publique (aucun numéro #, comme demandé), rien d'autre de modifié.
- Non vérifié : une éclosion publique réelle (incubation publique fermée) — testée seulement en base de test.
- Données joueurs : aucune réécrite ; ajouts seuls (colonnes `type_id`, `public_no`, tables `creature_types`,
  `creature_public_counter`, `creature_starter_cursors`).

## 5. Déploiement

- **SHA déployé `2bc0862`** (main avancé en avance rapide `038d1b5 → 2bc0862`, `scripts/deploy.sh` de la release).
- Sauvegarde vérifiée avant déploiement : `~/backups/dig/dig-20261224-150708-pre-deploy-2bc0862.sqlite`.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+2bc0862` ; journal sans
  erreur (décision #163 appliquée une fois) ; `pragma quick_check` = ok ; empreintes joueurs cohérentes (seule ta partie
  en cours a progressé : `user_saves` version 28431 → 28433, un compteur de `season_rankings` en hausse) ; silhouette
  inconnue → 404, vignette et visuel de l'œuf → 200. Ton compteur de premier œuf a démarré (0 / 150).
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 038d1b5` + `sudo systemctl restart dig` (aucun changement de
  dépendances). Les ajouts de schéma restent inertes avec l'ancien code. OFF d'urgence : panel → 🌱 Premier œuf & types.
- Tests locaux : 1842/1842 (branche) et 1842/1842 (release `2bc0862`) · GitHub Actions : develop `2bc0862` **success**
  (https://github.com/ReC82/Dig/actions/runs/51597585994) · main `2bc0862` : **success** (https://github.com/ReC82/Dig/actions/runs/51601161366) · version servie : `1.0.0+2bc0862`.
- Audit des drapeaux (`beta-flags-audit.js`) : avant = « Premier œuf (#163) » inexistant/OFF ; après = ✅ public
  (tous les inscrits), 0 restreint, 0 « lody seul », drapeau `creatures` toujours OFF (exception éclosion).

**Test fonctionnel à faire par le propriétaire (dans le jeu, compte quelconque) :**
1. Collection → 🎒 Inventaire → 🥚 Objets spéciaux : la ligne « 🌱 Premier œuf : 0 / 150 blocs cassés à la main… »
   apparaît (elle compte à partir de ta prochaine sauvegarde).
2. Casse des blocs à la main (pas d'Auto-Dig) : le compteur monte à chaque sauvegarde ; au plus tard au 150e bloc,
   message « Tu as trouvé ton premier œuf ! », fenêtre « Ton premier œuf ! », carte « Œuf moussu · n° 1 ».
3. 🦎 Créatures → 📖 Bestiaire : 3 silhouettes « ??? » (🪨 Légendaire, 🔥 Épique, 🌿 Commune ; 🥚 sur la Nature après
   l'étape 2) ; touche une tuile → sources publiques, description cachée.
4. Panel : 🥚 Créatures → 🌱 Premier œuf & types → état, simulation, types, compatibilité « tous les types ».
5. Ton œuf Opalisse : toujours en incubation au même pourcentage.

Classement : **Après lancement** (contenu de rétention ; ne bloque pas le MVP public).

## 6. Choix techniques faits seul (réversibles, réglables au panel)

- **Barème** 3 000 + 300 / million par bloc, garantie 150 : à 10–60 blocs manuels par session observés en S12–S15, un
  nouveau joueur l'obtient en 1 à 3 sessions, un joueur actif dans la journée. Panel → 🌱 Premier œuf & types.
- **Blocs comptés** : mêmes garde-fous que Lithor (manuels validés ∩ finis à la main) mais **sans palier** de profondeur
  (la profondeur peut redescendre après une remise à zéro joueur : la garantie doit rester tenue).
- **Une espèce de départ** (Mousselin) plutôt qu'un tirage entre plusieurs : une édition = une espèce dans le modèle
  actuel ; un pool d'espèces de départ pourra venir plus tard.
- **Indépendant des autres œufs** : un joueur qui a déjà un Lithor ou un Taupyre reçoit quand même son premier œuf
  (une fois par compte).
- **Bestiaire** : nom et description cachés avant éclosion, type/rareté/sources visibles ; silhouette produite par le
  serveur (et non un filtre CSS) pour ne jamais exposer l'image d'origine.
- **Numéro public** : compteur dédié plutôt que MAX+1 (jamais réutilisé, même si une créature était un jour retirée).
- Pas d'annonce 🔜 Bientôt : la fonctionnalité est livrée **active** ; aucune annonce Bientôt existante ne la couvrait
  (« oeufs-creatures » est déjà archivée) → changelog sans `replacesSoon`. Les incubateurs spécialisés et effets de types
  ne sont **pas** autorisés en développement (« à étudier ») : non annoncés.

## 7. Décisions demandées au propriétaire

Aucune décision bloquante. Pour la suite (non urgent) :
1. Garder le barème 0,3 % + 0,03 %/bloc, garantie 150 ? (recommandation : oui, ajuster au panel après une semaine).
2. Faut-il, plus tard, un **pool** de plusieurs espèces de départ (une par type) ? (recommandation : quand l'éclosion
   publique sera ouverte).

## 8. Restant à réaliser

- Éclosion publique (après ta confirmation de la recette Opalisse + GO, #157) : le numéro public sera alors attribué.
- Étude (non autorisée en développement) : incubateurs spécialisés par type et effets éventuels des types.

## Changelog joueur et Bientôt

- Ajouté : `server/content/changelog/2026-12-24-premier-oeuf-bestiaire.json` (nouveauté majeure, inscrits, lien
  Collection, vignette de l'œuf moussu). Bientôt : aucune annonce ajoutée ni livrée (voir §6).

## API IA

- 2 appels image (une image par appel, créature puis œuf avec la créature comme référence, aucun nouvel essai) :
  `gpt-image-2.5-sunburst`, 0,0823 + 0,0744 = **0,157 USD** estimés (`art/creatures/mousselin/provenance.json`).
  Aucun appel texte. `node tools/icons/ai-usage.js` après la session : « API IA de Dig — 2026-12 : 11.46 USD estimés —
  aucun garde-fou mensuel local (limite = crédits prépayés) · Crédits : aucun refus « insufficient_quota » en cours »
  (11.31 USD avant la session).

## Recette UX (critères `docs/UX-MOBILE.md`)

- Tenus : actions et informations essentielles visibles sans défilement (320/390/PC) ; aucun long texte par défaut
  (règle du premier œuf en une ligne, règles détaillées au panel) ; cibles tactiles ≥ 40 px (puces, retour) et tuiles
  111 px ; contraste des silhouettes renforcé (liseré clair) ; illustrations IA cohérentes avec Lithor/Taupyre
  (low-poly, même référence) ; aucune erreur JS ; aucun débordement.
- Non tenus / limites : la barre d'onglets de l'inventaire (préexistante) coupe « Créatures » à droite sur 390/PC (elle
  défile horizontalement) ; le texte de règles d'incubation des œufs fossilisés reste affiché sous la liste (préexistant).

## Nettoyage (#138)

`node scripts/storage-hygiene.js end-ticket 163 --apply` : **1 élément supprimé (14.2 Mo)** · libre 23.74 Go → 23.75 Go ·
conservés 1 · échecs 0 — supprimé : dossier de session `/tmp/dig-session-163-eVSWI5` ; conservé : worktree du ticket
(retiré avec `--remove-worktree` après l'intégration de ce rapport). Worktree de release `release-2bc0862` retiré après
le déploiement ; serveurs de test (3101, 3122) arrêtés.
