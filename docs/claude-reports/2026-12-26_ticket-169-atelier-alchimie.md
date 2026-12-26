# Ticket #169 — Atelier d'alchimie : fabrication d'accélérateurs d'incubation

Lien : https://github.com/ReC82/Dig/issues/169 · Branche `feature/169-alchimie` · Rapport du 26/12/2026 (session DIGORCH).

## 1. État réel

**Déployé en production (SHA `f913425`, 26/12/2026 04:01) — actif pour tous les comptes inscrits, en attente de recette**

Classement : **Après lancement** (confort de progression, pas un prérequis du MVP public).

## 2. Résultat — ce que le joueur voit

- **Mon village → Construire → Atelier d'alchimie** (2×2, un seul, dès la maison) : 6 000 pièces, 30 pierres, 15 granites,
  10 charbons. Permanent d'une saison à l'autre, visuel original, déplaçable gratuitement.
- **Dans l'atelier** : trois catalyseurs illustrés, quantité − / +, coût et stock visibles, confirmation, fabrication
  instantanée. Rien n'est fabriqué ni acheté automatiquement.
- **Dans l'écran de l'incubateur** : tuiles −10 / −30 / −60 min avec le stock. Un toucher montre « Reste 2 h → 1 h », puis
  « Utiliser ». Si une partie serait perdue, le jeu l'annonce, propose un catalyseur plus petit quand il suffit et demande
  « Utiliser quand même ».
- Utilisable sur un œuf ordinaire ou d'événement, seulement **au chaud et caressé**. À zéro : « Prêt à éclore ! » ;
  l'éclosion reste volontaire.

### Barème (réglable dans le panel, réversible)

| Catalyseur | Effet | Coût | Raison |
|---|---|---|---|
| I | −10 min | 1 gemme + 2 charbons | proposition du ticket |
| II | −30 min | 3 gemmes + 6 charbons | même coût par minute |
| III | −60 min | 6 gemmes + 12 charbons | même coût par minute |

Quantité par fabrication : 10 au plus. **Pour changer** : panel → 🏡 Mon village → ⚗️ Alchimie (minutes, recette, pause d'une
recette, quantité) ; coût du bâtiment : onglet Bâtiments, ligne `alchimie`. Le panel avertit si le coût par minute n'est plus
égal. Changer les minutes vaut aussi pour les catalyseurs déjà en stock.

### Simulation (`node tools/balance/alchemy-169-sim.js`)

| Œuf | −25 % | −50 % | −100 % |
|---|---|---|---|
| 2 h | 30 min : 3 💎 + 6 charbons | 60 min : 6 💎 + 12 charbons | 120 min : 12 💎 + 24 charbons |
| 48 h | 12 h : 72 💎 + 144 charbons | 24 h : 144 💎 + 288 charbons | 48 h : 288 💎 + 576 charbons |
| 120 h | 30 h : 180 💎 + 360 charbons | 60 h : 360 💎 + 720 charbons | 120 h : 720 💎 + 1 440 charbons |
| 168 h | 42 h : 252 💎 + 504 charbons | 84 h : 504 💎 + 1 008 charbons | 168 h : 1 008 💎 + 2 016 charbons |

Hypothèses de revenu (estimations, pas des mesures) : 4 gemmes/semaine pour un joueur occasionnel, 10 pour un régulier, 20
pour un intensif. Toutes ses gemmes de la semaine font gagner 40, 100 ou 200 minutes, soit au plus 7 % d'un œuf de 48 h et 2 %
d'un œuf de 168 h. La réserve maximale de 100 gemmes représente 16 h 40. Les gemmes ne s'achètent pas en argent réel : tout le
monde y accède en jouant, et le catalyseur n'a aucun effet sur le classement. Le barème est donc **prudent** : utile sur les
œufs de 2 h, simple coup de pouce sur les longs. Il concurrence l'Auto-Dig pour les gemmes.

## 3. Changements (fichiers)

- `server/alchemy.js` (nouveau) : tables en ajout seul (`alchemy_settings`, `alchemy_stock`, `alchemy_ledger`,
  `alchemy_audit`), recettes, stock, fabrication, vues, panel, ouverture unique au démarrage.
- `server/village.js`, `villageRoutes.js` : bâtiment `alchimie`, `POST /api/village/alchemy`, `GET|PUT /api/admin/alchemy`.
- `server/creatures.js`, `creatureRoutes.js` : `POST /api/creatures/catalyst`.
- `server/previews.js`, `discovery.js`, `index.js` : drapeau `alchemy`, point rouge « jamais consulté », démarrage.
- Client : `public/js/village.js`, `creatures.js`, `villageAssets.js`, `discover.js`, `public/css/village.css`, `creatures.css`.
- Panel : `public/admin/alchemy-admin.js`, `index.html`, `admin.js`, `docs/admin-navigation.md`.
- Visuels : `public/assets/alchemy/`, `public/assets/village/v1/alchemy-1-*.webp`, provenance dans `art/`.
- Essais : `test/alchemy-169.test.js`, `test/e2e/alchemy-169.e2e.js`, `tools/balance/alchemy-169-sim.js`.

Choix technique : le stock a ses propres tables. Celui des potions de Rage (#166) interdit volontairement les objets
fabriqués ; cette protection reste intacte. Les cycles et durées de #168 ne sont pas modifiés.

## 4. SHA et procédure de test

- Branche : `f8bbf07` · livré : `f913425` (merge dans `develop`, puis `main`)`.
- `node scripts/validate.js` ; `node --test test/alchemy-169.test.js` ; parcours navigateur : en-tête de
  `test/e2e/alchemy-169.e2e.js`.

## 5. Vérifications

- **Tests locaux** : profil CRITIQUE, 269/269 fichiers, **2028/2028 verts** en 13 min 52 s (exécutés sur la branche `f8bbf07`,
  arbre `788c99bc6007`). `develop` et la livraison ont le même contenu : preuve réutilisée, rien relancé. Une première
  exécution a été arrêtée après un échec : le plan de navigation du panel ne citait pas l'onglet Alchimie ; corrigé.
- **GitHub Actions** : succès sur la branche (https://github.com/ReC82/Dig/actions/runs/51885923239), `develop`
  (https://github.com/ReC82/Dig/actions/runs/51887233512) et `main` (https://github.com/ReC82/Dig/actions/runs/51887530286).
- **Navigateur** (Chromium sans affichage, 320 / 390 / 1280 px, 4 langues) : **74/74** sur le SHA livré, dont double clic = une
  seule fabrication, avant → après, perte annoncée, prêt sans éclosion automatique, panel. Aucune erreur JavaScript.
- **Copie de la base de production** : deux démarrages, décision appliquée une fois, empreintes identiques sur 10 tables
  (comptes, sauvegardes, saisons, classement, village, inventaire, œufs, incubations), `quick_check` ok, copie supprimée.
- **Impact sur les données** : tables et une ligne de catalogue ajoutées ; aucune donnée joueur modifiée.

Contenu des 15 tests : construction (maison obligatoire, coût, maximum, déplacement, panne annulée) ; coût exact et
proportionnel ; refus sans débit (gemmes, charbon, quantité, recette en pause ou changée, autre appareil) ; atomicité et
rejeu ; 10/30/60 min sur œuf ordinaire et de Noël ; froid et soin ; perte annoncée ; échéance et éclosion ; œuf d'un autre
joueur ; œuf de recette exclu ; remise à zéro de la sauvegarde comme en fin de saison ; arrêt d'urgence ; journal ; panel.

**Limites des essais** : la clôture de saison réelle n'a pas été jouée (seule la sauvegarde est remise à zéro dans le test) ;
aucun essai sur un téléphone physique.

## 6. Déploiement

- `main` : avance rapide `81d5597` → `f913425`, puis `scripts/deploy.sh`.
- Sauvegarde vérifiée : `/home/ubuntu/backups/dig/dig-20261226-040117-pre-deploy-f913425.sqlite`.
- Contrôles après livraison : les deux domaines répondent 200 et servent `1.0.0+f913425`, visuels accessibles, journal sans
  erreur, empreintes des joueurs identiques, `quick_check` ok, audit des drapeaux : `alchemy` public, 0 ligne à examiner.
- L'annonce joueur est publiée automatiquement après 10 minutes de service.

## 7. Recette (5 minutes)

1. Mon village → Construire → **Atelier d'alchimie** ; pose-le sur une place libre 2×2.
2. Touche l'atelier → **Catalyseur d'éclosion I** → Fabriquer ×1 → Confirmer. Attendu : −1 gemme, −2 charbons, stock 1.
3. Ouvre l'incubateur qui contient un œuf au chaud et caressé → tuile **−10 min** → vérifie « Reste … → … » → Utiliser.
4. Attendu : le temps restant baisse de 10 minutes une seule fois, le stock revient à 0.
5. Panel → 🏡 Mon village → ⚗️ Alchimie : les deux mouvements apparaissent.

## 8. Changelog, Bientôt, API IA, Recette UX

- **Changelog** : `2026-12-26-atelier-alchimie` (nouveauté, importance majeure, comptes inscrits, vignette de l'atelier).
- **Bientôt** : aucune annonce existante à archiver et aucune à créer, la fonction est livrée active directement.
- **API IA** : 4 appels `gpt-image-2.5-sunburst` (bâtiment + 3 catalyseurs), un essai chacun, aucun échec, environ 0,33 USD
  estimés. Cumul de décembre selon `ai-usage.js` : 428 appels, 22,12 USD. Appels depuis le jeu : aucun.
- **Recette UX** (captures relues à 320, 390 et 1280 px) : actions visibles, aide repliée, textes courts, aucun débordement en
  FR/EN/NL/ES, contraste et style conformes. U13 tenu (4 visuels originaux, aucun emoji provisoire). U14 tenu (apparition du
  flacon, lueur sur la couveuse, `prefers-reduced-motion` respecté). À 320 px, le titre de l'en-tête du village est presque
  masqué par les soldes quand on a beaucoup de pièces : défaut existant de tous les écrans du village, non modifié ici.
- **Drapeaux** : `alchemy` OFF → **public** (décision `issue169-alchemy-beta-public-2026-12-26`, appliquée une seule fois ; politique bêta #139) ; aucun autre changement.

## 9. Retour arrière et suite

- **Arrêt immédiat** : panel → 🧪 Avant-premières → `alchemy` sur OFF. Ateliers et stocks conservés, jamais rouvert tout seul.
- **Retour de version** : `81d5597` ; les tables ajoutées sont ignorées par l'ancienne version.
- Décision requise : aucune. Le barème s'ajuste après quelques jours d'usage. Le reste de la vision #161 n'est pas développé.

## Nettoyage

Worktree de livraison `release-f913425`, copie de base et bases de test : supprimés. Dossier de session `/tmp/dig-session-169-40tHdU`
(27 Mo) et worktree `ticket-169` : supprimés en fin de session par `storage-hygiene.js` ; le bilan final est dans le commentaire du ticket.
