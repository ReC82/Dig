# Ticket #134 — Revente volontaire des matériaux de l'inventaire contre des pièces

Lien : https://github.com/ReC82/Dig/issues/134 · branche `feature/134-revente-materiaux`

---

# Mise à jour du 17/12/2026 — Boutique communautaire des matériaux + Boutique dans l'en-tête

## 1. État réel

**Déployé en production (SHA `b49cf4d`, 17/12 19:07 Bruxelles) — boutique communautaire ACTIVE pour tous les inscrits (drapeau `material_shop` public, décision appliquée une fois) — en attente de recette.**

Base : GO du propriétaire du 17/12 15:41 (boutique communautaire alimentée par les ventes), GO du 17/12 15:45 (Boutique
dans la barre supérieure) et priorité renforcée du 17/12 16:24 (« joueur bloqué par manque de ~80 pierres malgré ~4 M
de pièces » ; activer pour tous les inscrits après tests, politique #139 ; aucune dépense IA).

## 2. Ce qui change pour le joueur

- **🛒 Boutique dans l'en-tête**, à droite de la cloche (aide · cloche · boutique | logo | profil · paramètres),
  joignable depuis tous les écrans ; un second appui ramène à l'écran d'origine (comme Profil/Paramètres). La barre du
  bas garde toutes ses autres entrées (Dig, Amélios, Collection, Quotidien, Saison, Village) : 5 colonnes (6 avec le
  village) au lieu de 6/7. Routes et liens existants (`switchView('shop')`, liens des actualités, promotion des gemmes)
  inchangés. Très petits écrans (≤ 340 px) : boutons 35 px et logo 88 px pour ne pas chevaucher.
- **Rayons** en haut de la Boutique : 🧱 Matériaux · 💎 Gemmes · ⚡ Boosts (ancres ; extensible : consommables/runes,
  futur VIP — aucune activation commerciale nouvelle).
- **🧱 Matériaux** : chaque matériau avec son prix d'achat, le **stock commun** et « Toi » (ton stock) ; les matériaux
  en stock d'abord. « Rupture » affichée clairement (bouton grisé, ligne en rouge, message explicite). Un clic ouvre :
  prix · stock commun · prix de revente (pour comparaison) · quantité (champ + **1 / 5 / 10 / Max**, Max = min(stock
  commun, ce que tu peux payer)) · **total** · solde et stock après achat · **Confirmer l'achat** / Annuler. Rien n'est
  acheté sans ce clic. « Mes derniers achats » repliable.
- **Raccourci « 🛒 Acheter »** sur chaque ligne manquante d'une recette de 🏡 Mon village (terrain, maison, incubateur,
  bâtiments…) et de chaque monument ouvert où ton stock ne suffit pas : ouvre la Boutique sur ce matériau,
  « Il te manque N … », quantité manquante préremplie — **toujours avec confirmation**, rupture visible.
- FR/EN/NL/ES, icônes existantes des blocs (aucune image nouvelle, aucun appel IA).

## 3. Serveur (`server/materialShop.js`, routes dans `server/materialSaleRoutes.js`)

- **Stock commun `material_pool`** (portée `real` / `sandbox`, jamais mélangées) alimenté **uniquement par les ventes au
  jeu**, dans la transaction de la vente (journal `material_pool_ledger`, référence unique `sale:<id>`). Aucun stock
  créé par le jeu ni par l'admin ; les drops du minage ne changent pas.
- **Reprise de l'historique** : audit de la production du 17/12 → **aucune vente réelle** (`material_sales` vide, ventes
  ouvertes depuis la veille). Le mécanisme de reprise existe quand même (au démarrage, chaque vente réelle sans ligne
  `sale:<id>` est versée une fois — index unique, idempotent, testé) ; résultat en production : **stock commun démarré
  à zéro**, il se remplit avec les prochaines ventes.
- **Achat** `POST /api/shop/materials/buy {item, qty, unitCents, requestId, source, controllerId}` — UNE transaction :
  main de jeu (#35) → doublon (même clé = même résultat, aucun second débit) → prix revérifié (`price_changed`) →
  suspendu ? → stock commun (`out_of_stock`, avec le stock restant) → limite facultative 24 h (`buy_cap`) → pièces
  suffisantes dans la sauvegarde (`insufficient_coins`) → débit du stock commun → crédit de l'inventaire
  (`inventory_ledger` kind `buy`) → débit au centime (#113, nouvelle révision) → journal `material_buys` (ajout seul,
  triggers) + `user_events`. Une erreur annule tout. Achat client : sauvegarde envoyée d'abord, puis débit local du
  montant facturé (la progression faite pendant l'envoi est conservée).
- **Concurrence** : même verrou SQLite que ventes/dons/village → dernier exemplaire = un seul gagnant, jamais de stock
  négatif (CHECK `qty >= 0` + contrôle), ventes/dons/constructions sur l'inventaire inchangés.
- **Portées** (drapeau `material_shop` dans 🧪 Avant-premières, indépendant de `material_sale`) : OFF → 404 ;
  privé/pilote ou inventaire en avant-première → **achats de TEST** (stock commun de test alimenté par les ventes de
  test, stock de test, aucune pièce) ; réel seulement si inventaire ET boutique sont publics. Reset du bac à sable
  partagé = achats + stock commun de TEST effacés, le réel jamais.
- **Activation** : décision `issue134-public-material-shop-2026-12-17` appliquée **une fois** au démarrage (drapeau mis
  en public seulement s'il n'a jamais été touché dans le panel). Retour arrière : 🧪 Avant-premières → `material_shop`
  OFF (immédiat, le stock commun et les inventaires restent).

## 4. Barème provisoire bêta (réversible, panel 🎅 Monuments → 💰 Revente)

| Matériau | Récompense de base | Vente (2 %) | Achat (50 %) | 80 unités |
|---|---|---|---|---|
| Terre meuble | 1 | 0,02 | 0,50 | 40 |
| Pierre | 5 | 0,10 | **2,50** | **200** |
| Grès | 8 | 0,16 | 4,00 | 320 |
| Granite | 16 | 0,32 | 8,00 | 640 |
| Charbon | 22 | 0,44 | 11,00 | 880 |
| Minerai de fer | 50 | 1,00 | 25,00 | 2 000 |
| Diamant | 3 200 | 64,00 | 1 600,00 | 128 000 |

- Règle : **achat = 50 % de la récompense de base** (sans bonus), **vente = 2 %** ⇒ écart ×25 (même ordre que l'exemple
  fictif 25/250 du propriétaire, non imposé). Prix propre et suspension par matériau, % d'achat global ; le serveur
  refuse tout prix d'achat ≤ prix de vente et, si un prix de vente est relevé, l'achat reste au moins vente + 0,01.
- **Arbitrage impossible** : acheter puis revendre perd 96 % (2,50 → 0,10 pour la pierre).
- **Inflation (#129)** : #129 a mesuré des millions de pièces sans usage en fin de saison (≈ 2 M au meilleur compte
  après 2,7 j en S50 ; 11–68 M simulés). Chaque achat **détruit** 96 % de ce que le vendeur a reçu : la boutique est un
  puits de pièces, pas une source. Elle ne crée aucun matériau : l'offre totale = ce que les joueurs ont choisi de vendre.
- **Intersaison** : les pièces sont remises à zéro à chaque saison, les matériaux sont permanents ⇒ en fin de saison un
  compte riche peut convertir ses pièces en matériaux. C'est borné par le stock commun (rien n'est créé) ; le risque est
  l'**accaparement** du stock par un seul compte. Garde-fou prêt : **limite d'achat par joueur et par matériau sur 24 h**
  (panel, vide = aucune, **désactivée par défaut**) — question 2 ci-dessous. Le cycle inverse (vendre en début de
  saison, racheter plus tard) coûte ×25.

## 5. Panel admin (🎅 Monuments → carte 💰 Revente)

% d'achat par défaut, limite d'achat 24 h, et pour chaque matériau : achat barème, achat propre, « En boutique »,
achat appliqué · stock commun. Bandeau : drapeau `material_shop`, achats réels 24 h / total, stock commun réel, 10
derniers achats (source : boutique, village, monuments). Journal des réglages (`shop_update`, ajout seul).

## 6. SHA, tests, déploiement

- Branche `feature/134-revente-materiaux`, commit `c2e3d43` ; **develop `b49cf4d`**.
- `test/material-shop-134.test.js` (9 tests) : barème (> vente, validations), stock commun alimenté par les ventes
  (réel/test séparés, reprise idempotente, journal en ajout seul), achat réel (stock commun, inventaire, pièces au
  centime, révision, journaux, renvoi sans second débit, clé réutilisée refusée), refus sans aucun effet (rupture,
  quantité > stock, pièces, prix changé, suspendu, main de jeu, OFF), limite 24 h glissante, achats de TEST + reset
  isolé, décision unique ; **HTTP réel** : 3 joueurs × 4 achats parallèles de 3 pour un stock de 10 → 3 réussis, reste 1,
  conservation exacte et pièces = achats réussis ; dernier exemplaire disputé par 3 joueurs → 1 gagnant, stock 0 ;
  même clé 5 fois en parallèle → un seul débit ; barème admin. `test/material-sale-134.test.js` 10/10 inchangé.
- **`npm test` complet 1553/1553 sur le SHA exact `b49cf4d` sans clé IA** (`HOME` temporaire, worktree de release) ; un passage préalable sur la branche avait révélé 1 test à mettre à jour (`profile-nav` : `HEADER_VIEWS` contient désormais `shop`), corrigé. `node scripts/check-player-changelog.js` : 46 entrées valides.
- **Navigateur** (serveur de test port 3101, base de test) : mobile 390×844 et PC 1280×900 — bouton 🛒 de l'en-tête,
  rayon Matériaux, achat 5 pierres (12,50 pièces : solde 1 000 → 987,50, stock 10 → 15, stock commun −5), raccourci
  « Il te manque 8 Pierre » prérempli à 8, second appui → retour à l'écran d'origine ; aucune erreur JavaScript.
- **Déploiement** : copie de la base de production démarrée avec `b49cf4d` (port 3122) → santé OK, version OK, décision `issue134-public-material-shop-2026-12-17` appliquée, tables/colonnes AJOUTÉES seulement (`material_pool`, `material_pool_ledger`, `material_buys`, `buy_pct`, `buy_cap_units`, `buy_cents`, `buy_enabled`), **empreintes identiques** (users, user_saves, season_rankings, seasons, leagues, player_click_tracking) ; copie supprimée. `main` avancé en avance rapide 33cfb75 → b49cf4d ; `scripts/deploy.sh` (script de la release) : sauvegarde vérifiée `~/backups/dig/dig-20261217-190719-pre-deploy-b49cf4d.sqlite`, en service 19:07:21. Après : les 2 domaines → 200 et `1.0.0+b49cf4d`, journal sans erreur, `quick_check` ok, empreintes identiques à la sauvegarde pré-déploiement, drapeaux inventory/material_sale/material_shop = public, stock commun réel = 0 (aucune vente réelle jusqu'ici). Production en navigateur (390, 1280 et 320 px) : bouton 🛒 sans chevauchement du logo, vue Boutique ouverte, aucune erreur JS. Retour arrière : `material_shop` OFF dans 🧪 Avant-premières (immédiat), ou code `git reset --keep 33cfb75` (tables ajoutées inertes).
- **Changelog joueur** : `server/content/changelog/2026-12-17-boutique-materiaux.json` (feature, major, inscrits, lien Boutique), publié 10 min après la mise en service ; il déclare `"replacesSoon": "boutique-ressources"` → l'annonce 🔜 Bientôt « Une boutique plus complète » est archivée à la publication (runes et bombes gardent leurs propres annonces Bientôt).
- **GitHub Actions** : develop `b49cf4d` ✅ success (https://github.com/ReC82/Dig/actions/runs/50122068246) · main `b49cf4d` ✅ success (https://github.com/ReC82/Dig/actions/runs/50122073308). Version servie : `/api/version` = `1.0.0+b49cf4d` sur les deux domaines.

## 7. Test fonctionnel à faire par le propriétaire (en jeu)

1. Sur mobile : le **🛒** est en haut à côté de la cloche ; la barre du bas n'a plus « Boutique » mais garde les autres.
2. 🛒 → rayon **🧱 Matériaux** : au départ tout est en **Rupture** (stock commun vide : aucune vente réelle avant ce
   jour). Avec un compte, Collection → 🎒 Inventaire → **Vendre** 20 pierres.
3. Avec un **autre** compte : 🛒 → Pierre « Stock commun 20 » → Acheter → 5 → total 12,50 → Confirmer → solde −12,50,
   inventaire +5, stock commun 15.
4. 🏡 Mon village (ou un monument) avec une ressource manquante : bouton **🛒 Acheter** → la Boutique s'ouvre sur ce
   matériau, quantité manquante préremplie ; rien n'est acheté sans Confirmer.
5. Panel 🎅 Monuments → 💰 Revente : stock commun, derniers achats, prix d'achat modifiables.

Classement : **Après lancement** (économie bêta), priorité P1 renforcée par le propriétaire.

## 8. Choix techniques faits seul

- Stock commun dans des tables dédiées (pas le bac à sable #131) pour garder le réel en ajout seul ; référence unique par
  vente/achat ⇒ ni double crédit ni double débit, reprise de l'historique sûre.
- Prix d'achat dérivé de la récompense de base (comme la vente) pour que tout nouveau matériau ait un prix cohérent sans
  saisie ; invariant achat > vente vérifié à l'enregistrement ET au calcul.
- Drapeau séparé `material_shop` : la boutique peut être coupée sans couper la vente (et inversement) ; les ventes
  alimentent le stock commun même boutique fermée.
- Boutique = « vue de l'en-tête » comme Profil/Paramètres (l'onglet du bas reste allumé pour le retour).
- Raccourci = ouverture de la Boutique sur le matériau (pas d'achat en un clic depuis le village) : confirmation et
  disponibilité toujours visibles au même endroit.

## 9. Décisions demandées au propriétaire

1. **Barème d'achat** : garder **50 % de la récompense de base** (pierre 2,50, 80 pierres = 200 pièces) pendant la bêta
   (recommandé : écart ×25 avec la vente, puits de pièces) ou l'ajuster (par matériau ou globalement, dans le panel) ?
2. **Accaparement en fin de saison** : laisser **sans limite** d'achat et surveiller (recommandé tant que le stock commun
   est petit), ou activer dès maintenant une limite par joueur et par matériau, p. ex. **200 unités / 24 h** ?
3. (reprise) Barème de vente 2 % et plafond de vente 24 h : inchangés, toujours à confirmer (questions du 16/12).

## 10. Reste à faire

- Si nécessaire, raccourci depuis d'autres écrans (incubateur hors village, futures recettes) : même fonction
  `DigMatShop.open(item, qty, source)`.
- Rayons consommables/runes (#144) et bombes (#146) : à brancher dans les ancres de la Boutique par leurs tickets.

## 1. État réel (16/12/2026)

**Déployé en production (SHA `8221e98`, 16/12 21:02 Bruxelles) — vente ouverte à tous les inscrits (GO du propriétaire) — en attente de recette.**

## 2. Résultat et changements visibles

Base : demande du propriétaire du 16/12 + **GO du 16/12 16:49 UTC** (« tester la revente en public pendant la bêta, après tests et garde-fous transactionnels ; prix provisoires très faibles, configurables admin ; désactivable indépendamment ; pas de multiplicateurs, pas de vente automatique, pas de conversion sandbox ; aucun plafond arbitraire de stockage »).

**Joueur — Collection → 🎒 Inventaire** : une 5ᵉ colonne « Vendre » apparaît sur chaque ligne quand la vente est ouverte au compte. Un clic ouvre un petit formulaire sous la ligne :
prix unitaire · disponible · quantité (champ + raccourcis **1 / 5 / 10 / Tout**) · **total** · stock restant après la vente · **Confirmer la vente** / Annuler. Rien n'est vendu sans ce clic ; message « Vendu : 10 × Pierre pour 1,00 pièces. » et solde mis à jour au centime. Phrase d'aide : « Pense aux monuments avant de vendre ! ». FR/EN/NL/ES, images existantes des blocs (aucune nouvelle image).

**Serveur** (`server/materialSale.js`, `server/materialSaleRoutes.js`) :
- `GET /api/inventory/sale` (barème, stock vendable, plafond restant, 10 dernières ventes) ; `POST /api/inventory/sell` `{ item, qty, unitCents, requestId, controllerId }`.
- **Une seule transaction SQLite** : main de jeu (#35) → doublon → accès → prix (refus `price_changed` si le prix a changé depuis l'affichage) → stock (refus `insufficient_stock`) → plafond facultatif → débit du stock (`inventory_ledger` kind `sell`) → crédit du portefeuille au centime dans la sauvegarde (#113, nouvelle révision) → journal `material_sales` (ajout seul, triggers) + `user_events`. Toute erreur annule tout.
- **Idempotence** : clé de requête obligatoire ; un renvoi (réseau coupé, double clic, 5 envois parallèles) rend la même vente, un seul débit et un seul crédit.
- **Concurrence dons / ventes** : même verrou SQLite que les dons aux monuments (#132) → jamais de stock négatif, jamais vendu ET donné (test : 15 ventes + 15 dons de 7 en parallèle sur 100 pierres → vendu + donné + reste = 100, pièces = ventes réussies exactement).
- **Aucun multiplicateur** (Sac, boost, relique, souvenir, VIP) : le prix affiché est le prix payé.
- **Drapeau indépendant** `material_sale` (🧪 Avant-premières, #131) : OFF = 404 immédiat ; privé/pilote, ou inventaire en avant-première → **ventes de TEST** (stock de test débité, **aucune pièce**) ; pièces réelles seulement si inventaire ET vente sont publics. Jamais de conversion bac à sable → réel.
- **Décision du propriétaire appliquée une fois** (`issue134-public-material-sale-2026-12-16`, `admin_config_decisions`) : drapeau mis en public au démarrage **seulement s'il n'a jamais été touché dans le panel**.

**Panel — 🎅 Monuments → carte « 💰 Revente des matériaux »** : barème par défaut (% de la récompense de base), prix propre ou suspension par matériau, plafond facultatif de pièces par joueur sur 24 h (vide = aucun), surveillance des ventes réelles (24 h / 7 j / total, par matériau, plus gros vendeur 24 h), dernières ventes (réelles et TEST), journal des réglages (ajout seul). Saisie protégée contre la perte (#61).

**Changelog joueur** : `server/content/changelog/2026-12-16-revente-materiaux.json` (feature, minor, inscrits, lien Collection), publié 10 min après la mise en service.

## 3. Barème provisoire et simulations

**Règle : prix unitaire = 2 % de la récompense de base du bloc au catalogue** (1 m, sans aucun bonus), au centime, au moins 0,01.

| Matériau | Base | Prix | Matériau | Base | Prix |
|---|---|---|---|---|---|
| terre_meuble | 1 | 0,02 | minerai_or | 110 | 2,20 |
| argile | 2 | 0,04 | minerai_argent | 260 | 5,20 |
| pierre | 5 | 0,10 | minerai_platine | 520 | 10,40 |
| grès | 8 | 0,16 | rubis | 650 | 13,00 |
| granite | 16 | 0,32 | émeraude | 1 400 | 28,00 |
| charbon | 22 | 0,44 | saphir | 1 900 | 38,00 |
| obsidienne | 40 | 0,80 | améthyste | 2 600 | 52,00 |
| minerai_fer | 50 | 1,00 | diamant | 3 200 | 64,00 |
| quartz | 70 | 1,40 | fer météorique / cristal ancien | 5 200 / 9 000 | 104 / 180 |

Simulation (`node tools/balance/material-sale-sim.js <copie>`, copie en lecture seule de la production du 16/12, mélange réel des 3 188 matériaux validés depuis le début des compteurs par type, agrégats anonymes) :
- **Valeur moyenne d'un matériau : 1,55 pièce** ; les gemmes font 65 % de la valeur (diamant 25 %, rubis 21 %, émeraude 19 %).
- Vendre **tout** ce qu'a collecté chaque joueur depuis le début : 2 985 · 896 · 638 · 274 · 70 · 63 · 10 pièces.
- Par profil #129 (saison de 7 jours) : revente d'une saison de stock = 441 (occasionnel) · 964 (casual) · 1 056 (régulier) · 2 673 (assidu) · 4 130 (bot) pièces, soit **0,002 % à 0,026 % des pièces gagnées dans la saison** → effet sur l'inflation **négligeable** en cours de saison.

**Risque de liquidation intersaison (signalé, comme demandé)** : les matériaux sont permanents, les pièces saisonnières. Un joueur peut garder son stock puis tout vendre le lundi de la nouvelle saison : 1 semaine de stock ≈ 0,4 à 2,7 k pièces, 4 semaines ≈ 1,8 à 10,7 k pièces, soit l'équivalent de la Pioche 1→5 (2 450 pièces) ×0,7 à ×4,4 (×6,7 pour un bot). C'est un **petit coup de pouce des premières minutes** (à 10 m un bloc rapporte ≈ 7 pièces), sans effet mesurable sur la fin de saison où les niveaux coûtent 100 k–700 k.
- Garde-fou **préparé mais désactivé** (pas de restriction lourde sans justification) : plafond de pièces par joueur sur 24 h glissantes dans le panel. Recommandation : surveiller la ligne « plus gros vendeur 24 h » au début de S52 ; si elle dépasse ≈ 3 000 pièces, activer un plafond de 1 000 pièces / 24 h.

## 4. SHA, procédure de test

- Commit fonctionnel : `7505f3a` (branche `feature/134-revente-materiaux`) ; intégration `develop` : `8221e98` (= SHA déployé).
- `npm test` (dont `test/material-sale-134.test.js`, 10 tests : barème, accès, vente réelle atomique, refus sans effet, plafond, ventes de TEST, décision unique, surveillance, HTTP concurrent, i18n).
- `node tools/balance/material-sale-sim.js /tmp/copie.sqlite [--pct=2]` sur une copie (`sqlite3 … ".backup /tmp/copie.sqlite"`).

## 5. Vérifications, limites, impact sur les données

- Tests locaux : `npm test` **1494/1494** sur la branche, puis **1494/1494 sur le SHA exact `8221e98` dans la release, sans fichier de clé IA** (`HOME=$(mktemp -d)`).
- GitHub Actions : branche `7505f3a` ✅ success (https://github.com/ReC82/Dig/actions/runs/49889219781), `develop` `8221e98` ✅ success (https://github.com/ReC82/Dig/actions/runs/49889245084), `main` `8221e98` : voir le commentaire du ticket (en cours au moment de la rédaction).
- Navigateur (Chromium headless, serveur de test port 3101, base de test) : PC 1280×900 et téléphone 390×844 — boutons « Vendre », formulaire (prix 0,10, raccourci 10, total 1,00, « il te restera 110 »), confirmation → « Vendu : 10 × Pierre pour 1,00 pièces. », pièces 0,00 → 1,00 dans la barre du haut, stock 120 → 110 ; aucune erreur JavaScript.
- Copie de la production démarrée avec la release (port 3122) : `/health` OK, version `1.0.0+8221e98`, décision appliquée une fois (`material_sale` public, 2 %), 0 vente ; **empreintes identiques** avant/après (users, user_saves, season_rankings, seasons, leagues, player_click_tracking, inventory_stock) ; `quick_check` ok ; copie supprimée.
- Non fait : vente réelle sur un compte de production (laissée à la recette du propriétaire).

Limites :
- Le prix vu est revérifié à la confirmation (refus « le prix vient de changer ») ; les prix des futurs blocs du catalogue suivent automatiquement le barème (2 %), sans action.
- Vente en privé alors que l'inventaire est public : le stock vendable est un stock de TEST injecté par l'admin (🧪), pas le stock réel affiché.
- Une sauvegarde locale non encore envoyée est poussée juste avant la vente (comme pour les coffres et missions) ; si une autre page joue sur un autre appareil, la vente est refusée (main de jeu).

Données joueurs : **ajout seul** — tables `material_sale_settings`, `material_sale_prices`, `material_sales`, `material_sale_audit` ; aucune colonne modifiée, aucune donnée réécrite. Seule une vente confirmée par le joueur modifie son stock et ses pièces.

## 6. Déploiement et test fonctionnel

- SHA déployé : **`8221e98`** (avance rapide de `main` 5438483 → 8221e98), `scripts/deploy.sh` de la release : sauvegarde vérifiée `~/backups/dig/dig-20261216-210248-pre-deploy-8221e98.sqlite`, santé et version OK.
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200, `/api/version` = `1.0.0+8221e98` ; journal sans erreur ; décision `issue134-public-material-sale-2026-12-16` appliquée (drapeau public) ; `quick_check` ok ; empreintes joueurs **identiques** à la sauvegarde pré-déploiement.
- Retour arrière : 🧪 Avant-premières → `material_sale` OFF (immédiat, sans redéploiement, le stock reste) ; ou code : `git -C /home/ubuntu/Dig reset --keep 5438483` + redémarrage (les tables ajoutées restent inertes).

**Test à faire en jeu (propriétaire, PC et téléphone)** :
1. Collection → 🎒 Inventaire : chaque ligne a un bouton « Vendre ».
2. Pierre → « Vendre » → raccourci 10 : prix unitaire 0,10, total 1,00, « il te restera … » → « Confirmer la vente ».
3. Attendu : message « Vendu : 10 × Pierre pour 1,00 pièces. », quantité de pierre −10, pièces +1,00 dans la barre du haut ; rien n'est vendu si tu cliques « Annuler ».
4. Panel 🎅 Monuments → 💰 Revente : ta vente apparaît dans « Dernières ventes » et la surveillance 24 h.
5. (facultatif) 🧪 Avant-premières → `material_sale` OFF : le bouton disparaît après rechargement ; remettre « public » avec GO.

Classement : **Après lancement** (utilité des stocks, pas bloquant pour le MVP).

## 7. Choix techniques faits seul

- Barème = 2 % de la récompense de base (et non un prix par profondeur) : simple, lisible, très faible comme demandé, et suit automatiquement les nouveaux blocs.
- Drapeau `material_sale` dans le cadre #131 plutôt qu'un interrupteur maison : même panel, même garde « GO », bac à sable et reset déjà testés.
- Prix renvoyé par le client et revérifié : la confirmation du joueur porte toujours sur le prix réellement payé.
- Plafond 24 h livré désactivé : le GO interdit les restrictions arbitraires, mais l'outil est prêt si la surveillance montre une liquidation.
- Le crédit ajoute le total au solde local (les pièces gagnées pendant la requête ne sont pas perdues) ; un renvoi reprend le solde du serveur.

## 8. Décisions demandées au propriétaire

Aucune décision bloquante. Facultatif :
1. Barème définitif : garder 2 % (recommandé pendant la bêta), ou ajuster par matériau dans le panel.
2. Garde-fou intersaison : laisser sans plafond (recommandé) et surveiller le début de S52, ou activer dès maintenant 1 000 pièces / 24 h.

## 9. Reste à faire

- Surveiller les ventes et la ligne « plus gros vendeur 24 h » à la prochaine ouverture de saison.
- Revoir le barème avec le rééquilibrage #129 et les futurs usages des matériaux (#82 village / monuments).
