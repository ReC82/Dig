# Ticket #163 — [P1] Premier œuf accessible, types de créatures, incubateurs et bestiaire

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
