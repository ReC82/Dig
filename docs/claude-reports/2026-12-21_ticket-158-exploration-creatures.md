# Ticket #158 — [P1] Exploration des créatures — recette administrateur 30 minutes après éclosion

https://github.com/ReC82/Dig/issues/158 · Session DIGORCH du 21/12/2026 · GO de préparation du propriétaire du 21/12
(dépendance #157 : « ne pas activer l'exploration, même de test, avant le GO éclosion »).


## Reprise du 25/12/2026 — plus aucune ressource minière rapportée par les Diglings (ton retour de recette)

**État réel : Déployé en production (SHA `9044831`) — en attente de ta recette.** Recette toujours ouverte (créature de
recette seule), **exploration publique toujours fermée**.

- **Déclencheur** : ton retour de recette du 25/12 14:59 (commentaire 8068279053) — parcours validé, mais **décision
  ferme : aucun Digling ne rapporte une ressource déjà obtenable au minage** (pierre, charbon, minerais ; les runes ciblent
  déjà les matériaux) ; exception : expéditions hivernales Niviko #168 (Glace antique, Éclat d'étoile de Noël).
  Coordination #186 / #188 respectée : moteur, durée, recette inchangés, aucun mode « Aventure » ajouté ici.
- **Changement** (`server/creatureExplore.js`) :
  1. **Zones par défaut** : Lisière des bois = **bois 3–6 seul** (texte FR/EN/NL/ES sans « pierres ») ; **Vieille carrière
     retirée** (ses images restent dans `public/assets`, inutilisées).
  2. **Garde-fou d'enregistrement** : toute récompense qui est un matériau du minage (catalogue des blocs publié,
     `monuments.materials()` / source « mining ») est refusée par le panel et l'API admin (`mining_item`), même mêlée à
     du bois ou dans une zone cachée — valable aussi pour les futures tables publiques (même liste de zones).
  3. **Garde-fou de lecture** : `settings()` filtre toute ressource minière d'une configuration enregistrée (ou injectée
     en base) ; une zone sans récompense autorisée disparaît. Départ, tirage, aperçu des gains (`rewards` des zones) et
     objets affichés (`exploreItems`) passent tous par ce filtre. Objet inconnu = refusé ; catalogue illisible = seuls
     bois et ressources #168 admis.
  4. **Décision unique** `issue158-no-mining-loot-2026-12-25` (appliquée au démarrage, jamais rejouée) : nettoie la
     configuration enregistrée en production (Lisière bois + pierre → bois ; carrière retirée ; texte mis à jour). Elle
     n'ouvre rien et n'écrit rien si le catalogue est illisible (retentée au démarrage suivant).
  5. Textes joueur des règles : « matériaux seulement » → « ressources hors mine seulement » (4 langues) ; aide du panel.
- **Rien de rétroactif** : explorations déjà engagées (butin figé au départ, ex. `bois 4 + pierre 1`), journaux et butin
  de recette déjà enregistré (bois 14, pierre 3 — isolé, jamais crédité) **inchangés**. Recette 30 min / ⚡30 / +60/h,
  stamina, idempotence, RESET et séparation du butin de test **inchangés**. Expéditions Niviko #168 **inchangées**
  (une expédition « givre » d'un joueur était en cours au déploiement : intacte).
- **Tests** : nouveau `test/creatures-explore-no-mining-158.test.js` (configuration de production reproduite : filtrage
  avant décision, décision unique, autres réglages intacts, exploration engagée et butin intacts, refus panel, injection
  en base jamais tirée) ; `creatures-explore-158` et `creatures-explore-decision-158` mis à jour (1 zone, butin bois seul,
  refus pierre/charbon/minerai_fer/grès, `exclusive_item` #168 conservé).

### Validation, déploiement (25/12/2026 21:09 Bruxelles)

- **Profil CRITIQUE** (`server/creatureExplore.js` = économie/inventaire) : suite complète **1958/1958 verts**, 260/260
  fichiers, 13 min 45 s, HOME isolé, arbre `67960cc65bc0` (branche `8f626f2`). develop `9044831` et release : **même
  arbre → preuve réutilisée**, aucun test relancé.
- Branche `feature/158-exploration-creatures` `8f626f2` → develop **`9044831`** → main (avance rapide `72700e8..9044831`) →
  déployé **`9044831`** par `scripts/deploy.sh` de la release (`npm ci` inutile, lock inchangé).
- **Copie de la base de production** (release, port 3122) : santé ok, version `9044831`, décision appliquée (Lisière bois
  + pierre → bois, carrière retirée), recette et Niviko ON, explorations engagées intactes ; empreintes des 6 tables
  joueurs **identiques** ; copie supprimée.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261225-210950-pre-deploy-9044831.sqlite`.
- **Production** : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+9044831` ; journal : décision
  appliquée, aucune erreur ; `quick_check` ok ; empreintes joueurs = sauvegarde pré-déploiement.
- **GitHub Actions** : voir le commentaire du ticket (statut du check « Verdict » de `9044831`).
- Non fait : essai navigateur (seuls un texte de règles et les données de zone changent ; vérifié par l'API sur la copie).
- **Retour arrière** : code `git -C /home/ubuntu/Dig reset --keep 72700e8` + `sudo systemctl restart dig` (la configuration
  nettoyée reste bois seul : c'est voulu) ; aucune donnée joueur touchée.
- **Changelog joueur** : aucun (recette administrateur ; exploration publique fermée ; #168 inchangé) —
  `Changelog-joueur: aucun` dans le commit. **Bientôt** : « exploration-creatures » conservée. **Drapeaux #139** : aucun
  touché. **API IA** : aucun appel. **Recette UX** : aucun écran nouveau ; la fiche montre désormais 1 zone (U13 : zone
  illustrée IA existante ; U14 : animation du trajet inchangée).
- **Classement** : Après lancement.

### Ta recette

1. Jeu (compte de recette) → **Collection → 🎒 Inventaire → 🦎 Créatures → Opalisse → 🧭 Exploration** : une seule
   destination, **Lisière des bois**, aperçu « 🪵 Bois 3–6 », plus aucune pierre ni « Vieille carrière ».
2. **Partir** (30 min, ⚡30) → au retour **Récupérer le butin** : bois seul, « Butin de recette (non crédité) ».
   (Une sortie partie avant 21:09 garde son butin tiré au départ.)
3. Panel → 🏘️ Village → 🥚 Créatures → 🧪 Tests admin → 🧭 Exploration → JSON des zones : ajouter
   `{ "item": "pierre", "min": 1, "max": 2 }` → **refus** « pierre s'obtient au minage… ».
4. Niviko (#168) : Grotte du givre / Clairière des étoiles toujours disponibles, inchangées.

### Décisions demandées

1. Après cette recette : **ouverture publique** de l'exploration ? Recommandation inchangée : 4 h / ⚡40 / +10 par heure,
   butin réel (bois) dans l'inventaire, quantités ≈ ×2. Rien n'est ouvert sans ta décision.
2. Une seule destination bois en recette pour l'instant (ta consigne) ; nouvelles ressources/destinations = lots #170 /
   #188 (non préemptés ici).

---

## Reprise du 24/12/2026 — ouverture de la recette (GO du propriétaire)

**État réel : Déployé en production (SHA `6250788`) — exploration de recette ACTIVE, en attente de ta recette.** Exploration de **recette OUVERTE** (créature de recette
uniquement) ; **exploration publique toujours fermée** jusqu'à ta recette.

- **Déclencheur** : ton commentaire du 24/12 (8035052225 : « Éclosion #157 validée… GO activation du parcours exploration
  expérimental… sans activation publique ») et la remise en file (8035413595 : recette seule, sans reset ni réattribution
  d'œuf, butin isolé, 30 min, ⚡30, note GO).
- **État réel vérifié avant (base de production, lecture seule)** : version `57df526` ; Opalisse de recette **éclose le
  24/12 à 13:47 UTC** (compte de recette, stamina 100/100, non retirée) ; réglage « Exploration de recette ouverte » =
  **OFF** (jamais touché depuis le 21/12) ; 0 exploration, 0 butin. Aucune autre créature éclose.
- **Changement** : décision appliquée **une seule fois** au démarrage, `issue158-explore-test-open-2026-12-24`
  (`server/creatureExplore.js` → `applyOwnerDecisions`, appelée par `server/index.js`), note citant ton GO. Elle ne fait
  que passer `test.enabled` OFF → ON, **seulement si le panel n'a jamais touché ces réglages** ; jamais rejouée (un OFF
  du panel est respecté). Barème de recette inchangé : **30 min, ⚡30 sur 100, récupération 60/h**, zones Lisière des
  bois / Vieille carrière. Butin de recette **isolé** (registre `creature_explore_loot`, jamais crédité dans l'inventaire
  réel). Aucun reset, aucun œuf attribué ni réattribué, aucune donnée joueur modifiée.
- **Exploration publique** : non ouverte — les créatures non-recette (premier œuf Mousselin, incubation publique #157…)
  reçoivent toujours « bientôt » (`explore_soon`). L'annonce 🔜 Bientôt « exploration-creatures » reste en place.
- **Test** : `test/creatures-explore-decision-158.test.js` (2 tests) — ouverture une fois, barème/zones inchangés,
  rejouée = rien, OFF du panel jamais annulé, liste limitée à la recette. Tests du 21/12 inchangés et verts.

### Accès et procédure de recette (chemins #162)

1. **Panel** → domaine 🏘️ Village → **🥚 Créatures → 🧪 Tests admin → 🧭 Exploration des créatures (#158) — recette** :
   attendu « ouverte », créature de recette Opalisse (stamina 100), 0 exploration. (Recherche du panel : « exploration ».)
2. **Jeu** (compte de recette) → **Collection → 🎒 Inventaire → 🦎 Créatures** → fiche de l'Opalisse → bloc
   **🧭 Exploration** : 2 zones illustrées ; « Partir · 30 min · ⚡30 » vers la **Lisière des bois**.
   Attendu : stamina 100 → 70, scène animée (départ → exploration → retour), compte à rebours 30 min.
3. Fermer l'app / changer d'appareil : l'exploration continue côté serveur. Au retour : **🎒 Récupérer le butin** →
   bois 3–6 (+ pierre 0–2), affiché « 🧪 Butin de recette (non crédité) » ; ton inventaire réel ne change pas ; un
   second clic ou l'autre appareil ne donne rien de plus.
4. Repartir vers la **Vieille carrière** (pierre 4–8 + charbon 1–3) ; après 3 sorties d'affilée : « Repos : encore X min ».
5. Recommencer à volonté : panel → même section → `RESET` (exploration en cours annulée sans butin, stamina pleine).
6. Pour refermer : décocher « Exploration de recette ouverte » → Enregistrer (jamais rouvert automatiquement).

**Changelog joueur** : aucune entrée (recette administrateur sur la créature de recette, rien de nouveau pour les
joueurs ; `Changelog-joueur: aucun` dans le commit). L'entrée viendra à l'ouverture publique (`replacesSoon`).
**Bientôt** : annonce « exploration-creatures » conservée (fonctionnalité encore en chantier côté public).
**Drapeaux (#139)** : aucun drapeau `previews` touché ; `beta-flags-audit.js` avant : 18 lignes, 0 restreinte,
0 « lody seul ». La restriction « créature de recette seule » est voulue par ton GO (pas d'ouverture publique avant recette).
**API IA** : aucun appel (visuels des zones du 21/12 réutilisés). **Recette UX** : aucun écran modifié (captures du 21/12
toujours valables, U13/U14 tenus : zones illustrées IA + animation du trajet).

### Déploiement (24/12/2026 20:57 Bruxelles)

- Branche `feature/158-exploration-creatures` (`373f03b`), develop **`6250788`**, déployé **`6250788`** (avant : `57df526`)
  par `scripts/deploy.sh` de la release ; `npm ci` non nécessaire (lock inchangé).
- Sauvegarde vérifiée : `~/backups/dig/dig-20261224-205705-pre-deploy-6250788.sqlite`.
- **Tests locaux** : branche 1861/1861 (sans fichier de clé IA, `HOME` temporaire) ; develop = arbre identique à la
  branche testée ; release `6250788` (`npm ci`, sans clé IA) 1861/1861.
- **GitHub Actions** : develop `6250788` → **success** (https://github.com/ReC82/Dig/actions/runs/51654375662) ;
  main `6250788` → https://github.com/ReC82/Dig/actions/runs/51657091049 (en cours à l'écriture, conclusion dans le
  commentaire du ticket).
- **Copie de la base de production** (release, port 3122) : santé ok, version `6250788`, décision appliquée
  (`false → true`), fiche de l'Opalisse = mode recette, ⚡100, 2 zones ; empreintes des 6 tables joueurs **identiques** ;
  copie supprimée.
- **Version servie** : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+6250788`.
- Après déploiement : journal « Décision issue158-explore-test-open-2026-12-24 appliquée : test.enabled false → true »,
  aucune erreur ; `quick_check` ok ; réglage recette ON (30 min, ⚡30, +60/h) ; 0 exploration ; Opalisse intacte (⚡100,
  non retirée) ; empreintes joueurs = sauvegarde pré-déploiement.
- Retour arrière : panel → décocher « Exploration de recette ouverte » (immédiat) ; code :
  `git -C /home/ubuntu/Dig reset --keep 57df526` + `sudo systemctl restart dig` (la décision reste inscrite, inerte).
- **Classement** : Après lancement (P1 créatures, aucune incidence sur le MVP public).

### Décisions demandées

1. Après ta recette : **ouverture publique** de l'exploration ? Recommandation : barème normal 4 h / ⚡40 / +10 par heure,
   butin réel dans l'inventaire, quantités ≈ ×2 pour 4 h. Rien n'est ouvert sans ta décision.
2. Butin de recette : rester isolé (recommandé) — aucune action si d'accord.

---

## Rapport initial du 21/12/2026

## 1. État réel

**Déployé en production (SHA `306d935`) — exploration de recette prête mais FERMÉE**, en attente de ta confirmation de
l'éclosion (#157), puis de ta recette.

- Rien n'est actif pour les joueurs : le réglage « Exploration de recette ouverte » est **OFF** ; l'ouvrir exige « GO » + une
  note dans le panel. Aucune créature n'est éclose en production (0 œuf de recette attribué à ce jour).
- **Exploration publique : non branchée** (aucune créature hors recette ne peut partir, message « bientôt »).
- Annonce **🔜 Bientôt** ajoutée : « Tes créatures partent explorer » (clé `exploration-creatures`, vignette de la zone).

## 2. Ce qui a été livré

**Moteur serveur** (`server/creatureExplore.js`, nouveau)
- Zones (réglables dans le panel, JSON contrôlé) :
  - 🌲 **Lisière des bois** : 🪵 **bois 3–6** (ressource non minière, nouvelle source « exploration » du catalogue des
    ressources) · pierre 0–2 ;
  - ⛰️ **Vieille carrière** : pierre 4–8 · charbon 1–3.
  Matériaux seulement : ni pièces, ni rang, ni œufs, ni gemmes (le serveur refuse tout autre objet ; 0 ≤ min ≤ max ≤ 50).
- **Durée de recette 30 min** (réglable 1–1 440 min), calculée par le serveur, hors ligne compris ; phases visibles :
  départ (0–10 %) → exploration → retour (90–100 %) → rentrée (butin à récupérer).
- **Stamina** : coût **30** au départ (sur 100), récupération **60 / h à la maison** (≈ 30 min de repos), aucune
  récupération pendant le trajet, **aucune pénalité d'absence** (rien ne baisse, rien n'expire, plafonné au maximum).
- **Une exploration à la fois par créature** (index unique) ; butin **tiré et figé au départ** (caché jusqu'au retour) ;
  récupération **atomique** (transition conditionnelle « en route → récupérée ») et **idempotente** (clé de requête,
  journal `creature_ops` en ajout seul) : F5, double clic, second appareil → jamais deux butins.
- **Butin de recette isolé** : approche retenue = registre séparé `creature_explore_loot` marqué `test`, **jamais crédité
  dans l'inventaire réel** (donc ni revente, ni monuments, ni village) — aucun effet économique, ton inventaire réel est
  préservé. Il est affiché sur la fiche « 🧪 Butin de recette (non crédité) ». Le chemin « butin réel → inventaire » existe
  pour l'ouverture publique future mais n'est atteignable par aucune créature aujourd'hui.
- Explorations et butin en ajout seul (déclencheurs : pas de suppression, paramètres figés au départ).
- **Recette répétable** : panel « ♻️ Annuler l'exploration en cours + stamina pleine » (`RESET`) ; la remise à zéro de
  la recette #157 annule aussi une exploration en cours (sans butin, rien supprimé).

**Joueur** (fiche de la créature : Collection → 🎒 Inventaire → 🦎 Créatures) — FR/EN/NL/ES
- Bloc compact « 🧭 Exploration » : 2 tuiles de zone illustrées (vignette, butin possible, bouton « Partir · 30 min · ⚡30 ») ;
  en route : grande illustration de la zone, la créature parcourt le chemin (aller, flair, retour, sac 🎒 à l'arrivée),
  état + compte à rebours + barre ; à la rentrée le bouton « 🎒 Récupérer le butin » apparaît seul (relecture serveur) ;
  fatigue : « Repos : encore X min », bouton désactivé ; règles derrière ⓘ. Animations coupées avec
  `prefers-reduced-motion`. La stamina affichée est celle calculée par le serveur.

**Panel** (🎅 Monuments → 🥚 Œufs fossilisés → section « 🧭 Exploration des créatures (#158) — recette »)
- État (ouverte/fermée, créature de recette et stamina, compteurs, butin de recette cumulé), interrupteur + GO + note,
  durée / coût / récupération, zones JSON + barème normal proposé (inactif), remise à zéro, explorations récentes.

**Illustrations IA** : 2 images (une par appel, aucun refus) — `art/creatures/zones/source/*.png`,
`public/assets/creatures/zones/v1/{lisiere,carriere}-{640,320}.webp` (outils `tools/creatures/generate-zone.js` et
`process-zones.js`).

## 3. Fichiers

`server/creatureExplore.js` (nouveau), `server/creatures.js` (fiche joueur, remise à zéro, vue admin),
`server/creatureRoutes.js`, `server/index.js`, `server/news.js` (annonce Bientôt + vignette), `public/js/creatures.js`,
`public/css/creatures.css`, `public/admin/index.html`, `public/admin/creatures-admin.js`, tests
`test/creatures-explore-158.test.js`, `test/e2e/explore-158.e2e.js`, outils et images ci-dessus.

## 4. SHA, procédure de test

- Branche `feature/158-exploration-creatures` (`69e91a6`), develop **`306d935`**, déployé **`306d935`**.
- `test/creatures-explore-158.test.js` (7 tests) : fermé par défaut, GO + note, créature publique refusée
  (`explore_soon`) ; vraie chaîne #157 (œuf de recette → incubateur → éclosion) puis départ, phases, `not_back`, double
  clic, deux appareils, récupération idempotente, butin isolé (inventaire réel identique, aucune ligne d'inventaire
  « exploration »), journaux en ajout seul ; stamina (pure + fatigue + longue absence) ; remises à zéro ; réglages bornés
  (pièces/œufs refusés, quantités) ; textes 4 langues ; **HTTP réel** : droits admin, départs simultanés PC + téléphone
  → 1 seule exploration, récupérations simultanées → 1 seul butin.
- **E2E Chromium** (serveur de test port 3101, base neuve) : **16/16** — fermé avant GO, ouverture panel, zones illustrées,
  double clic « Partir » → 1 exploration, départ/exploration/retour animés, rentrée détectée sans recharger, double clic
  « Récupérer » → 1 butin, inventaire réel intact, fatigue, anglais, aucune erreur JS ; captures 320 / 390 / PC.

## 5. Vérifications, limites, données joueurs

- Migration **additive et idempotente** : 3 tables (`creature_explore_settings`, `creature_explorations`,
  `creature_explore_loot`) + colonne `creatures.stamina_ms`. Copie de la base de production démarrée sur la release :
  santé ok, version `306d935`, réglage recette OFF, images servies (200), empreintes des 6 tables joueurs **identiques**.
- Limites : les tests de passage du temps reculent l'horloge dans une base de TEST (aucun raccourci en production :
  ta recette dure vraiment 30 min). La créature de recette doit d'abord éclore (#157, ≈ 2 h).

## 6. Déploiement

- `306d935` déployé le 21/12/2026 à 19:56 (Bruxelles) par `scripts/deploy.sh` de la release ; avant : `d6e53e8`.
- Sauvegarde vérifiée : `~/backups/dig/dig-20261221-195620-pre-deploy-306d935.sqlite`.
- **Tests locaux** : branche 1821/1821 ; develop 1821/1821 (sans fichier de clé IA) ; release `306d935` (`npm ci`, sans
  clé IA) 1821/1821.
- **GitHub Actions** : develop `306d935` → success (https://github.com/ReC82/Dig/actions/runs/50871703123) ; main
  `306d935` → https://github.com/ReC82/Dig/actions/runs/50874717844 (voir le commentaire du ticket pour la conclusion).
- **Version servie** : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+306d935`.
- Après déploiement : journal sans erreur (annonce Bientôt n° 121 publiée + vignette), `quick_check` ok, réglage recette
  OFF, empreintes joueurs = sauvegarde pré-déploiement.
- Drapeaux (#139) : aucun drapeau touché ; audit avant = 17 lignes, 0 restreinte, 0 « lody seul ».
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep d6e53e8` + `sudo systemctl restart dig` (tables ajoutées inertes).
- **Changelog joueur** : aucune entrée (rien d'actif pour les joueurs ; `Changelog-joueur: aucun` dans le commit). L'entrée
  viendra à l'ouverture publique avec `"replacesSoon": "exploration-creatures"`.

**Recette propriétaire (après l'éclosion #157)**
1. Faire éclore l'Opalisse de recette (#157) et **confirmer l'éclosion dans le ticket #157**.
2. Panel → 🎅 Monuments → 🥚 Œufs fossilisés → **🧭 Exploration (#158)** : cocher « ouverte », taper `GO`, note
   (ex. « éclosion confirmée le … ») → Enregistrer.
3. Jeu → Collection → 🎒 Inventaire → 🦎 Créatures → bloc 🧭 Exploration : « Partir » vers la Lisière des bois.
   Attendu : stamina 100 → 70, scène animée « Départ… », retour dans 30 min.
4. Fermer l'app / changer d'appareil : l'exploration continue ; au retour « 🎒 Récupérer le butin » → bois 3–6
   (+ pierre 0–2), affiché « Butin de recette (non crédité) » ; ton inventaire réel ne change pas. Un 2e clic / l'autre
   appareil ne donne rien de plus.
5. Repartir (Vieille carrière : pierre + charbon) ; après 3 sorties d'affilée « Repos : encore X min ».
6. Recommencer à volonté : panel → `RESET` (exploration annulée sans butin, stamina pleine).

**Classement** : Après lancement (P1 créatures, aucune incidence sur le MVP public).

## 7. Choix techniques faits seul (barèmes raisonnables et réversibles, réglables dans le panel)

- Butin isolé par **registre séparé** plutôt qu'un stock de test : impossible à vendre/donner par construction.
- Quantités : ≈ ce que rapportent quelques minutes de minage à la main ; jamais de monnaie.
- Stamina 30 / 100 et 60 / h en recette pour pouvoir enchaîner 3 sorties puis tester la fatigue dans la soirée.
- Barème **normal proposé (inactif)** pour l'ouverture publique : 4 h, ⚡40, récupération 10 / h (≈ 4 h de repos).
- Pas de nouveau bâtiment : départ depuis la fiche (le ticket l'autorise).
- 2 zones seulement pour la recette (bois / pierre-charbon), comme demandé ; d'autres zones = JSON du panel.

## 8. Décisions demandées au propriétaire

1. **Confirmer l'éclosion (#157)** puis ouvrir l'exploration de recette (GO + note dans le panel) — condition fixée par toi.
2. Après ta recette : **ouverture publique** ? Recommandation : barème normal 4 h / ⚡40 / +10 par heure, butin réel dans
   l'inventaire, mêmes zones et quantités ×2 environ pour 4 h. (Rien n'est activé sans ta décision.)
3. Butin de recette : le garder isolé tel quel (recommandé) — aucune action si d'accord.

## 9. Reste à faire

- Ouverture publique (décision 2), avec entrée de changelog `replacesSoon: exploration-creatures`.
- Éventuellement : XP/niveau de la créature par exploration (lié à #160, non demandé ici).

## Recette UX (docs/UX-MOBILE.md)

Captures réelles 320 / 390 / PC de chaque état (fermé, zones, départ, exploration, retour, rentrée, butin, fatigue +
règles), revues. Tenus : actions visibles sans long texte (une ligne de butin par zone, bouton avec durée et coût),
illustrations IA cohérentes avec le village (low-poly), état en une ligne + compte à rebours, règles derrière ⓘ,
recette signalée par l'étiquette « 🧪 Recette », contraste des boutons (style local ajouté : le volet Collection n'a pas
le style commun des boutons), 4 langues, mouvement réduit respecté. Non tenus (préexistants) : la fiche créature ne
prend pas toute la largeur à 390 px ; à 320 px l'en-tête du jeu masque le haut de la fiche lors du défilement.

## API IA

2 appels image `gpt-image-2.5-flare` (1536×1024, fond opaque, une image par appel, aucun refus, aucun 2e essai) :
lisière 0,0561 + carrière 0,0561 → **≈ 0,11 USD** (journal `explore-158.jsonl` + journal commun). Aucun appel texte.

```
API IA de Dig — 2026-12 : 11.31 USD estimés — aucun garde-fou mensuel local (limite = crédits prépayés)
Crédits : aucun refus « insufficient_quota » en cours
- 2026-12 : 223 appels (37 échecs), 11.31 USD
    sources : admin-icons 192× 8.96 · village-149 8× 0.63 · news-121 6× 0.41 · monuments-132 15× 1.20 · explore-158 2× 0.11
```
