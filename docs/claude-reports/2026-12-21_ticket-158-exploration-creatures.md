# Ticket #158 — [P1] Exploration des créatures — recette administrateur 30 minutes après éclosion

https://github.com/ReC82/Dig/issues/158 · Session DIGORCH du 21/12/2026 · GO de préparation du propriétaire du 21/12
(dépendance #157 : « ne pas activer l'exploration, même de test, avant le GO éclosion »).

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
