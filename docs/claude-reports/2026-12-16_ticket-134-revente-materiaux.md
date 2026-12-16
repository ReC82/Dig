# Ticket #134 — Revente volontaire des matériaux de l'inventaire contre des pièces

Lien : https://github.com/ReC82/Dig/issues/134 · branche `feature/134-revente-materiaux`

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
