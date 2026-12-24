# Ticket #157 — [P1 urgent] Créatures — incubateur jouable, œuf administrateur et récompense parrainage avant 28/12

Session DIGORCH du 21/12/2026. GO du propriétaire dans le ticket (21/12) + commentaire du 21/12 11:24 (recette
répétable depuis le panel, réattribution sur confirmation explicite, reset ciblé sans suppression).

## 1. État réel

- **Incubateur (bâtiment)** : constructible par **tous les inscrits** dès la maison niv. 1 (capacité 1), coût inchangé
  (voir §8). Écran dédié illustré : chambre avec l'œuf, état, barre de progression, jauge de chaleur (charbon de
  l'inventaire réel, +1 / Remplir), jauge de soins (Caresser, cœurs animés), règles derrière ⓘ, éclosion animée
  (tremblement → éclat → grande image de la créature + fiche).
- **Incubation publique des œufs fossilisés : FERMÉE** (drapeau `creatures` OFF, inchangé). L'écran l'explique
  (« 🔒 L'incubation des œufs fossilisés ouvre bientôt… »). Elle ne sera ouverte qu'après ta confirmation de
  l'éclosion de recette + GO.
- **Œuf expérimental de recette** : espèce **Opalisse** (sans source publique), attribuable au seul compte `lody`
  (ID 1, pseudo vérifié) depuis le panel, **répétable** (réattribution avec confirmation `REATTRIBUER`), reset ciblé
  sans suppression. Aucun œuf attribué en production : c'est toi qui lances la recette (§4 « Recette propriétaire »).
- **Récompense de parrainage** : **active** — 5 filleuls distincts à 100 m validés serveur → un œuf **Taupyre**
  (édition « Parrains »), une fois par parrain. Rétroactif appliqué au démarrage : le seul filleul existant
  (≥ 100 m) est compté, lody est à **1 / 5** → aucun œuf distribué.
- Lithor édition 20 et le drop actuel (diamant ≥ 250 m, 10 %) : **inchangés**.

## 2. Ce qui a été livré

**Deux nouvelles espèces (visuels IA, créature puis œuf assorti)**
- **Taupyre** (EN Embermole · NL Gloeimol · ES Topascua) — taupe de braise, épique, 🔥 ; compétences Griffe de braise,
  Tunnel éclair ; passifs Fourrure fumée, Flair du filon ; variantes normale / cendrée. Œuf de la récompense de
  parrainage (édition « Parrains », 1 000 max).
- **Opalisse** (Opaline · Opalijn · Opalina) — pangolin d'opale, rare, 🦔. Espèce de recette (édition « Recette »,
  cap 0, fermée, aucun quota).

**Incubateur** (`server/creatures.js`, `public/js/creatures.js` `mountIncubator`, `public/js/village.js`)
- Bâtiment ouvert par un réglage `building.enabled` (panel, interrupteur) ; illustration IA `incubator-1`.
- Chaleur : le charbon est débité de l'**inventaire réel** (journal), réserve limitée ; soins : caresse.
- **Pause sans perte** quand la chaleur ou les soins manquent, reprise automatique dès qu'on recharge / caresse.
- Progression hors ligne calculée par le serveur (calcul pur `advance()`), projection locale à la seconde,
  rechargement aux seuils ; opérations idempotentes (`requestId`), journal `creature_ops` append-only, multi-appareil
  atomique ; aucun reset de saison ; aucun paiement réel.
- Fiche de créature persistante (Collection → 🎒 Inventaire → 🦎 Créatures). Ni reproduction, ni combat, ni expédition.

**Œuf expérimental (recette propriétaire)** — panel 🎅 Monuments → 🥚 Œufs fossilisés → 🧪 Recette
- Identité : ID 1 **et** pseudo `lody` à retaper ; 1re attribution confirmée par `GO`, suivantes par `REATTRIBUER`
  (garde anti-doublon : double clic / même tentative → aucun second œuf ; refus si un œuf ou une créature de recette
  est encore actif).
- Paramètres de recette (configurables dans le panel) : **2 h** (2–4 h), soin toutes les **30 min**, 4 charbons/h ×
  réserve 3 = **45 min** de chaleur, soin manqué = **pause** → les deux pauses se testent dans les 2 h.
- Œuf réel marqué `test` (synthétique, numérotation à part) : sans effet sur classement ni bonus, non échangeable,
  aucun quota Lithor ni plafond d'édition consommé, exclu des statistiques réelles.
- **Reset ciblé** (`RESET`) : œuf / créature / cycle retirés (`retired_at`, **aucune suppression**), charbon non
  brûlé remboursé à l'inventaire, journalisé ; prêt pour une nouvelle attribution.
- La source est fermée après chaque attribution (pas de source publique, attribution manuelle seulement).

**Récompense de parrainage** (`server/referralEgg.js`)
- Qualification d'un filleul vérifiée serveur : parrainage non révoqué, profondeur max validée ≥ 100 m (toutes
  saisons, **persiste d'une saison à l'autre**), ≥ 50 blocs minés à la main validés, compte ≥ 24 h, parrain et filleul
  non bloqués, pas de retenue antibot. Pas d'IP. Auto-parrainage déjà refusé par #99 (rattachement seulement à la
  création du compte).
- Qualification append-only (`referral_egg_qualifications`) ; attribution atomique et idempotente (clé unique
  `referral:<édition>:<parrain>`) ; audit `egg_qualified` / `egg_awarded`.
- Seuils configurables dans le panel (filleuls, profondeur, blocs à la main, âge du compte, interrupteur, scan
  rétroactif manuel). Aucune autre récompense de parrainage modifiée.
- Affichage compact dans Profil → Compte → Inviter des amis : « 🥚 Œuf de parrainage 0 / 5 amis à 100 m », règles
  derrière ⓘ.

**Activation** : décision unique `issue157-incubator-referral-test-2026-12-21` (`admin_config_decisions`) appliquée au
démarrage : visuels importés et espèces publiées, paramètres normaux proposés sur Lithor (inactifs), édition Parrains
active, `building.enabled` et `referral.enabled` mis à ON **seulement s'ils sont OFF** (jamais rejouée après un OFF du
panel).

## 3. Fichiers principaux

`server/creatures.js`, `server/referralEgg.js` (nouveau), `server/creatureRoutes.js`, `server/index.js`,
`public/js/creatures.js`, `public/js/village.js`, `public/js/main.js`, `public/js/i18n.js`, `public/css/creatures.css`,
`public/css/village.css`, `public/css/style.css`, `public/admin/index.html`, `public/admin/creatures-admin.js`,
`public/js/villageAssets.js`, `i18n/it.json` + `public/js/locales/it.js` (pilote italien, sans IA),
`tools/creatures/generate-visual.js` (nouveau), `tools/village/generate-asset.js`, `art/creatures/{taupyre,opalisse}/`,
`art/village/v1/source/incubator-1-*.png`, `public/assets/village/v1/incubator-1-{256,768}.webp`,
`public/assets/news/v1/oeuf-taupyre-256.webp`, tests `test/creatures-157.test.js`, `test/e2e/incubator-157.e2e.js`.

## 4. SHA et procédure de test

- Branche `feature/157-incubateur-creatures` ; develop et SHA déployé : voir §6.
- `test/creatures-157.test.js` (9 tests) : décision unique (visuels, fiches, Parrains, bâtiment, incubation publique
  fermée) ; incubateur constructible par tous dès la maison niv. 1 et OFF du panel respecté ; œuf expérimental
  (identité, confirmation, double clic, source désactivée, aucun quota) ; incubation en temps réel (pause chaleur,
  pause soin, hors ligne, reprise, éclosion, fiche) ; reset ciblé sans suppression + réattribution + charbon rendu ;
  réglages bornés 2–4 h et figés au démarrage ; parrainage (5 filleuls distincts à 100 m, persistant entre saisons,
  révocation, garde-fous, attribution unique) ; parrain bloqué, rétroactivité, programme OFF ; HTTP (droits admin,
  actions concurrentes / reconnexion, parrainage visible). Parité des clés FR/EN/NL/ES : `creatures-135`,
  `i18n-languages` (pilote italien complété).
- Mis à jour : `creatures-135` (incubation publique → `incubation_closed`), `creatures-153` (canal `referral`).
- **E2E Chromium** `test/e2e/incubator-157.e2e.js` (serveur de test port 3101, base neuve, décision appliquée) :
  **24/24** — inscription lody (ID 1), maison + incubateur, panel (identité refusée, œuf attribué), écran dédié,
  placement → froid (pause) → charbon (30 → 27) + caresse → au chaud → soin dû (pause, 25 %) → prêt → éclosion animée
  → fiche serveur, carte parrainage 0 / 5, drapeau `creatures` resté OFF, aucune erreur JS ; captures 320 / 390 / PC.

**Recette propriétaire (à faire avant le 28/12)**
1. Village (compte `lody`) : construire l'**Incubateur** (🏗️ Construire → 🥚 Incubateur), le poser.
2. Panel → 🎅 Monuments → 🥚 Œufs fossilisés → **🧪 Recette** : pseudo `lody`, confirmation `GO` → « Attribuer ».
3. Jeu → Village → toucher l'incubateur → « Placer » l'Opalisse. Attendu : 🥶 Froid (pause).
4. « Remplir » (charbon de ton inventaire) puis « Caresser » → 🔥 Au chaud ; chaleur ≈ 45 min, soins 30 min.
5. Laisser passer 30 min sans caresser → ⏸️ En pause, rien de perdu ; caresser → reprise. Laisser la chaleur
   s'épuiser (45 min) → 🥶 pause ; recharger → reprise. Fermer l'app : la progression continue hors ligne.
6. À 100 % (≈ 2 h de chaleur et de soins) → « Faire éclore » : animation, grande image, fiche « Créature de recette »
   (Collection → 🎒 Inventaire → 🦎 Créatures).
7. Recommencer : panel → 🧪 Recette → `RESET` (retire sans supprimer, rembourse le charbon non brûlé) puis
   attribution avec `REATTRIBUER`. Durée/soins/charbon réglables dans le même bloc.
8. Parrainage : Profil → Compte → Inviter des amis → ligne « 🥚 Œuf de parrainage 1 / 5 amis à 100 m », ⓘ = règles.
9. **Me confirmer l'éclosion** dans le ticket : c'est ta condition pour ouvrir l'incubation publique et préparer
   l'exploration.

## 5. Vérifications, limites, données joueurs

- Migration additive et idempotente (colonnes `test`, `retired_at`, `retired_by` ; table de qualifications
  append-only) ; testée sur une copie de la base de production : décision appliquée une fois, rétroactif
  `{"checked":1,"qualified":1,"awarded":0}`, médias des visuels servis (200), empreintes `users`, `user_saves`,
  `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques**, `quick_check` ok ; copie supprimée.
- Aucun stock existant modifié sauf dépense volontaire (construction, charbon). Aucun œuf réel distribué au déploiement.
- Limites : à 320 px l'en-tête du village tronque le titre (« I… ») — comportement préexistant du village. Les
  durées normales par espèce (Lithor 168 h, Taupyre 120 h, Opalisse 72 h) sont des **propositions inactives**.
- Audit des drapeaux (#139) avant/après : 17 lignes, 0 restreinte, 0 « lody seul » ; `creatures` reste OFF (exception
  documentée : incubation publique non arbitrée). Les interrupteurs `building` / `referral` sont des réglages du
  module créatures (panel), pas des drapeaux d'avant-première.

## 6. Déploiement

- SHA déployé **`ed8a7e8`** (avant : `2cfc8ae`), le 21/12/2026 à 15:21 (Bruxelles), par `scripts/deploy.sh` de la
  release ; branche `feature/157-incubateur-creatures`, fusion `--no-ff` dans develop `ed8a7e8`, main avancé en
  fast-forward.
- **Tests locaux** : `npm test` branche 1805/1805 (après correction du pilote italien) ; branche sans fichier de clé IA
  (`HOME` temporaire) 1805/1805 ; develop 1805/1805 ; release `ed8a7e8` (`npm ci`, `HOME` temporaire) 1805/1805.
- **GitHub Actions** : develop `ed8a7e8` → `success` (https://github.com/ReC82/Dig/actions/runs/50817815341) ; main
  `ed8a7e8` : https://github.com/ReC82/Dig/actions/runs/50820985973 → `success`.
- **Version servie** : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+ed8a7e8`.
- Copie de la base de production démarrée sur la release (port 3122) : `/health` ok, version `1.0.0+ed8a7e8`, décision
  appliquée, empreintes des 6 tables identiques avant/après ; copie supprimée.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261221-152110-pre-deploy-ed8a7e8.sqlite`.
- Après déploiement : journal sans erreur ; décision `issue157-incubator-referral-test-2026-12-21` appliquée une fois
  (`building` ON, `referral` ON, Parrains active, Taupyre/Opalisse publiées) ; rétroactif `{"checked":1,"qualified":1,
  "awarded":0}` (aucun œuf distribué, 0 œuf en base) ; `pragma quick_check` = ok ; empreintes `users`, `user_saves`,
  `season_rankings`, `seasons`, `leagues`, `player_click_tracking` = sauvegarde pré-déploiement ; visuels servis (200).
- Drapeaux (#139) : audit avant = après (17 lignes, 0 restreinte, 0 « lody seul ») ; `creatures` reste OFF.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 2cfc8ae` + `sudo systemctl restart dig` ; les colonnes et la
  table ajoutées sont inertes pour l'ancienne version ; panel : interrupteurs « bâtiment » et « parrainage » OFF
  (respectés, jamais rejoués).
- Changelog joueur : `2026-12-21-incubateur-village` (✨ minor, registered, lien village) et
  `2026-12-21-parrainage-oeuf` (✨ major, registered, lien profil), publiés automatiquement 10 min après la mise en
  service. **Bientôt** : l'annonce `oeufs-creatures` **reste** dans l'onglet (pas de `replacesSoon`) car l'incubation
  publique des œufs n'est pas active ; aucune nouvelle annonce (l'exploration n'est pas démarrée).

## 7. Choix techniques faits seul

- Noms et designs : Taupyre (taupe de braise, liée au minage et au charbon) pour le parrainage ; Opalisse (pangolin
  d'opale, visuel neutre) pour la recette, distincte de toute espèce publique.
- Anti-abus du parrainage sans IP (exigence « pas seulement l'IP ») : 50 blocs à la main + compte ≥ 24 h en plus des
  100 m validés serveur ; seuils réglables.
- Œuf de recette = œuf réel marqué `test` (et pas bac à sable) pour tester la vraie chaîne (inventaire réel du
  charbon, hors ligne, fiche) tout en restant hors classement, quotas et échanges.
- Reset = retrait (`retired_at`) + remboursement du charbon non brûlé, jamais de suppression (triggers conservés).
- L'en-tête de l'écran incubateur est réduit et sans description : la chambre est l'écran principal, les règles sont
  derrière ⓘ.

## 8. Décisions demandées au propriétaire

1. **Confirmer l'éclosion de recette** (§4) → ensuite GO séparé pour l'incubation publique et l'exploration.
2. **Coût de l'incubateur** (actuel, inchangé depuis #135) : 12 000 pièces + 2 fragments + 10 quartz + 10 obsidienne.
   Le garder ? (réglable dans le panel Village).
3. **Seuils anti-abus du parrainage** : 50 blocs à la main et compte ≥ 24 h — les garder ?
4. **Durées normales** proposées (inactives) : Lithor 168 h (1 charbon/h, réserve 72, soin 48 h, soin manqué =
   ralenti 50 %), Taupyre 120 h (1/h, réserve 48, soin 24 h, pause), Opalisse 72 h. À valider avant l'ouverture
   publique ; aucun barème public n'est activé.

## 9. Reste à faire

- Ouverture de l'incubation publique (après ta confirmation + GO).
- Exploration (#142 ou nouveau ticket) : à cadrer séparément, rien codé ici.
- Retrait définitif de l'Opalisse de recette : sur ta décision seulement.

## Recette UX (docs/UX-MOBILE.md)

Captures réelles 320 / 390 / PC de chaque état (carte, placement, froid, au chaud, soin dû, prêt, fiche, parrainage)
+ éclosion 390, revues. Tenus : actions visibles (placer, +1 / Remplir, Caresser, Faire éclore) sans défiler à 390 et
PC, chaleur visible à 320 ; état en une ligne avec icône et couleur ; règles derrière ⓘ, aucun long texte par
défaut ; progression compacte du parrainage (une ligne + ⓘ) ; illustrations IA cohérentes (bâtiment, œufs,
créatures) ; animations désactivées avec `prefers-reduced-motion` ; 4 langues. Non tenu (préexistant) : titre tronqué
dans l'en-tête du village à 320 px ; à 320×640 le bloc Soins est sous la ligne de flottaison (défilement court).

## API IA

6 appels image facturés (une image par appel, contrôle qualité, au plus 2 essais par asset), modèle
`gpt-image-2.5-sunburst` : Taupyre créature 0,0823 · Taupyre œuf 0,0744 · Opalisse créature 0,0822 · Opalisse œuf
0,0745 (refusé au contrôle : coins non transparents) + 0,0745 (2e essai, retenu) · incubateur niv. 1 0,0819 →
**≈ 0,47 USD**. Aucun appel texte (italien traduit à la main).

```
API IA de Dig — 2026-12 : 11.20 USD estimés / garde-fou 20 USD (reste 8.80 USD)
Crédits : aucun refus « insufficient_quota » en cours
- 2026-10 : 32 appels (4 échecs), 2.11 USD
    sources : icons-cli 28× 1.93 · admin-blocks 4× 0.17
    modèles : gpt-image-2.5-flare 4× 0.21 · gpt-image-2.5-sunburst 26× 1.88 · gpt-5-mini-2025-08-07 2× 0.01
- 2026-11 : 133 appels (0 échecs), 6.37 USD
    sources : admin-collections 1× 0.01 · admin-icons 129× 6.35 · admin-badges 2× 0.01 · admin-news 1× 0.00
    modèles : gpt-5-mini-2025-08-07 56× 0.06 · gpt-image-2.5-sunburst 77× 6.31
- 2026-12 : 221 appels (37 échecs), 11.20 USD
    sources : admin-icons 192× 8.96 · village-149 8× 0.63 · news-121 6× 0.41 · monuments-132 15× 1.20
    modèles : gpt-image-2.5-sunburst 133× 10.81 · gpt-5-mini-2025-08-07 47× 0.03 · gpt-5-mini 36× 0.00 · gpt-image-2.5-flare 5× 0.36
Derniers échecs :
```

---

## Reprise du 24/12/2026 (soir) — ouverture de l'incubation publique (GO du propriétaire)

### 1. Ticket
#157 — [P1 urgent] Créatures — incubateur jouable, œuf administrateur et récompense parrainage avant 28/12 —
https://github.com/ReC82/Dig/issues/157

### 2. État réel
**Déployé en production (SHA `57df526`) — en attente de recette.** Incubation publique **ACTIVE** pour tous les inscrits
(drapeau `creatures` : `off` → `public`, décision `issue157-public-incubation-2026-12-24` appliquée au démarrage à 19:54:55).

Base : commentaires du propriétaire du 24/12 — 8035051389 (éclosion Opalisse validée, GO pour lever le verrou de l'incubation
publique, boutons « Faire éclore »/« Fermer » trop gris, persistance de la fiche à vérifier), 8035413963 (reprise de file, aucun GO
public pour l'exploration/combat/reproduction) et 8036540867 (l'Œuf moussu n° 1 de Lloyd n'est pas incubable : exécuter
l'ouverture sans nouvelle demande, pas de durée de recette pour cet œuf).

### 3. Changements
- `server/creatures.js`
  - décision unique `publicIncubation157` : passe le drapeau `creatures` à `public` **seulement** s'il est OFF par une décision
    (jamais après un OFF manuel du panel ; jamais rejouée) ; note citant le commentaire 8035051389 ;
  - œufs **réels** : paramètres d'incubation **propres à l'espèce** (fiche de l'espèce) au lieu des réglages communs —
    Mousselin 48 h, Opalisse 72 h, Taupyre 120 h, Lithor 168 h (valeurs proposées le 21/12) ; figés au placement ;
    bac à sable et œuf de recette inchangés (réglages communs / réglages de test) ;
  - `saveSpecies` accepte et borne `incubation` (durée 0,5–2000 h, charbon/h, réserve, intervalle de soin, `pause`/`slow`,
    ralentissement %) : **réglable dans le panel** (🥚 Créatures → fiche espèce, champ JSON `incubation`) ;
  - vue joueur : `rules` par œuf (aide ⓘ et durée affichée), `careMs` de l'incubation en cours.
- `public/js/creatures.js` : libellés génériques (« œuf » et non « œuf fossilisé » : l'œuf moussu n'est pas fossile), nom
  « Œuf moussu » et numéro ouvert dans la liste de placement, durée normale affichée (« ⏳ Éclosion en 2 j… »), règles ⓘ de
  l'œuf, bouton « Fermer » de la fiche d'éclosion en bouton principal.
- `public/css/creatures.css` : les boutons du volet n'héritaient d'aucun style commun (d'où l'aspect gris) → style local :
  CTA doré (dégradé, relief), « Faire éclore » avec halo pulsé discret (désactivé sous `prefers-reduced-motion`), « Fermer »
  doré pleine largeur, boutons secondaires lisibles, état désactivé distinct (opacité + gris).
- `scripts/beta-flags-audit.js` : exception `preview:creatures` remplacée par l'état ouvert (24/12).
- Changelog joueur : `server/content/changelog/2026-12-24-incubation-ouverte.json` (✨ feature, major, inscrits, lien village,
  vignette de l'incubateur). Aucune annonce Bientôt à livrer (`oeufs-creatures` déjà archivée le 19/12) ; l'annonce
  `exploration-creatures` (#158) reste dans Bientôt.
- Tests : `test/creatures-157-public.test.js` (5), `test/e2e/incubator-157-public.e2e.js` (20 contrôles), e2e
  `incubator-157` adapté au drapeau public.

### 4. SHA et procédure de test
- Branche `feature/157-ouverture-incubation-publique` (commit `d8e985f`), **develop `57df526`** (merge), déployé `57df526`.
- `npm test` : 1859/1859 (branche, HOME temporaire sans clé IA) ; 1859/1859 (release `57df526`, HOME temporaire).
- e2e Chromium (serveur de test 3101, base neuve, décisions appliquées) : `incubator-157-public` **20/20** ; `incubator-157`
  **24/24** ; captures 320/390/PC revues.
- GitHub Actions : develop `57df526` **success** (https://github.com/ReC82/Dig/actions/runs/51645552338) ; main `57df526`
  voir le commentaire du ticket (run https://github.com/ReC82/Dig/actions/runs/51647940320).

### 5. Vérifications, limites, données joueurs
- Copie de la base de production démarrée avec la release : décision appliquée, empreintes identiques (users, user_saves,
  season_rankings, seasons, leagues, player_click_tracking, creature_eggs, creatures, creature_incubations, inventory_stock).
- Sur cette copie, compte du propriétaire : Œuf moussu n° 1 **incubable** avec les paramètres normaux (48 h, soin toutes les
  24 h), incubateur libre ; Opalisse de recette **préservée** (PV 98, attaque 9, défense 16, bouclier 14, vitesse 8, stamina 100).
- Fiche persistante après reconnexion : vérifiée en e2e (nouveau navigateur, connexion par mot de passe → même créature,
  mêmes stats) et côté serveur (nouvelle lecture).
- Aucune donnée supprimée ni réécrite ; aucune migration de schéma (lecture d'un champ déjà présent dans les fiches).
- Non ouverts : exploration publique, combats, reproduction (l'exploration reste réservée à la créature de recette, #158).
- Limite : une incubation déjà en cours garde ses paramètres d'origine (voulu : pas d'effet rétroactif).

### 6. Déploiement
- Avance rapide `main` 2222f31 → `57df526`, `scripts/deploy.sh` de la release : sauvegarde vérifiée
  `~/backups/dig/dig-20261224-195454-pre-deploy-57df526.sqlite`, santé + version OK.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+57df526` ; `quick_check` ok ;
  journal sans erreur ; drapeau `creatures` = `public` ; empreintes joueurs identiques à la sauvegarde.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 2222f31` + redémarrage ; ou, sans code, 🧪 Avant-premières →
  `creatures` → OFF dans le panel (respecté, jamais rejoué).

**Test fonctionnel à faire par le propriétaire (compte lody)** :
1. Village → incubateur → l'Œuf moussu n° 1 est proposé avec « ⏳ Éclosion en 2 j au chaud et caressé » (pas « ouvre bientôt »).
2. « Placer » → état « Froid » ; « Remplir » (24 charbons de l'inventaire) + « Caresser » → « Au chaud », chaleur ≈ 1 j, soin ≈ 1 j.
3. Revenir dans 1–2 jours (caresser au moins une fois par 24 h, recharger) → « Prêt à éclore ! » avec le bouton doré pulsé →
   éclosion animée → Mousselin + numéro public #000x ; « Fermer » doré.
4. Se déconnecter / reconnecter : la fiche Mousselin et l'Opalisse restent dans Collection → Inventaire → Créatures.
Classement : **Après lancement** (contenu, pas bloquant MVP).

### 7. Choix techniques faits seul
- Paramètres normaux par espèce (valeurs proposées le 21/12, réversibles, réglables par fiche) appliqués aux œufs réels ; le
  bac à sable garde les réglages communs (horloge accélérée des tests admin).
- Garde de la décision : seul un OFF posé par une décision est rouvert ; un OFF d'un admin est respecté.
- Style local des boutons (même approche que l'exploration #158) plutôt qu'un style global `.btn` (risque d'effets de bord).

### 8. Décisions demandées au propriétaire
Aucune décision indispensable. Barèmes en service, réversibles (#139) : durées 48/72/120/168 h, coût de l'incubateur
inchangé (12 000 pièces + 2 fragments + 10 quartz + 10 obsidienne), seuils de parrainage inchangés (50 blocs à la main,
compte ≥ 24 h) — à ajuster au panel sur retour.

### 9. Reste à faire
- Recette propriétaire d'une éclosion publique réelle (≥ 2 jours pour le Mousselin).
- Exploration publique / combats / reproduction : décisions séparées (#158 et suivants).

### Recette UX
U1–U12 : actions visibles immédiatement à 320/390/PC (captures `incubator157pub-*`), règles derrière ⓘ, libellés courts.
U13 : visuels IA existants réutilisés (œuf/créature Mousselin, incubateur) — aucun placeholder ajouté. U14 : CTA d'éclosion
animé (halo), animation d'éclosion existante conservée, `prefers-reduced-motion` respecté. Aucun placeholder restant.

### API IA
Aucun appel IA (assets existants réutilisés).

### Changelog joueur / Bientôt
`2026-12-24-incubation-ouverte` ajouté (publié 10 min après la mise en service confirmée). Bientôt : aucune annonce à livrer
(`oeufs-creatures` déjà archivée) ; `exploration-creatures` conservée.
