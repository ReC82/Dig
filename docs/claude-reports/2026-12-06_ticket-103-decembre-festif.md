# Ticket #103 — [P1][Décembre] Flocons légers à l'écran et blocs festifs rares donnant 1 fragment garanti

Lien : https://github.com/ReC82/Dig/issues/103 — session DIGORCH du 06/12/2026.

## 1. État réel

**Déployé en production (SHA `8ae0b9c`, 06/12/2026 04:37 Bruxelles) — en attente de recette.**

## 2. Résultat visible par les joueurs

**A — Neige (tout le monde, invités compris)**
- Pendant la période (par défaut **1er décembre 00:00 → 1er janvier 00:00, heure de Bruxelles**), de petits flocons
  tombent **derrière le bloc**, dans l'écran Mine uniquement. Ils ne couvrent jamais le bloc, l'en-tête, la barre du bas,
  les menus ni les fenêtres (fenêtre anti-bot comprise) et n'interceptent aucun clic (`pointer-events: none`).
- Léger : 12 flocons (« légère », par défaut) ou 20 (« normale »), **en CSS pur** (une animation `transform` par flocon,
  aucun calcul JavaScript par image) ; 60 % du nombre sur appareil modeste ou en économie de données, 10 au plus sur
  petit écran ; aucun flocon si le système demande moins d'animations (`prefers-reduced-motion`) ou si la batterie est
  ≤ 20 % hors charge ; en pause quand l'onglet est caché. Aucun scintillement (opacité fixe).
- **Paramètres → Affichage → « ❄️ Neige de décembre »** : case à décocher, mémorisée sur l'appareil, indépendante des
  sons (#97). La case n'apparaît que pendant la période.

**B — Blocs festifs (comptes inscrits)**
- 6 blocs du **catalogue réel #37** : ⛄ Bonhomme de neige, ❄️ Boule de neige, 🎁 Paquet cadeau, 🍪 Pain d'épices,
  🎅 Bonnet de Noël, 🍾 Bouchon de réveillon (élément décoratif, pas une boisson). Emojis provisoires, aucune image IA.
  Noms FR/EN/NL/ES (+ pilote IT pour l'aide et les messages).
- Un bloc festif **remplace le bloc suivant** quand le serveur en a tiré un. Il a les **PV d'un bloc ordinaire tiré au
  même rang** (aucune puissance de classement en plus ou en moins), rapporte ses pièces (15 de base, comme une pierre
  à peu près) et compte comme **un** bloc, comme tous les autres (#73).
- Sous le bloc : « 🎄 Bloc festif : casse-le toi-même pour gagner 1 🔮 garanti ! » (+ « l'Auto-Dig l'attend » si le
  joueur a l'Auto-Dig). Bordure dorée discrète.
- Cassé **à la main** → le serveur verse **1 fragment** dans la sauvegarde : message « 🎁 Bloc festif cassé : +1 🔮
  fragment ! ». **L'Auto-Dig ne frappe pas un bloc festif** (il reprend juste après). Un coup jugé suspect qui le casse
  ne paie rien : le même bloc festif revient comme bloc suivant.
- Aide → « Coffres et collections » → **🎄 Décembre festif** (visible seulement pendant la période), avec les plafonds réels.
- Annonce « Quoi de neuf ? » : `server/content/changelog/2026-12-06-decembre-festif.json` (nouveauté, importance
  majeure, tous les joueurs, lien Mine), publiée automatiquement 10 min après une mise en service confirmée.

## 3. Règles de sécurité (côté serveur) — `server/festive.js`

| Risque | Traitement |
|---|---|
| Client modifié qui fabrique des blocs festifs | L'apparition est **tirée par le serveur** à chaque sauvegarde acceptée ; un bloc festif inventé par le navigateur ne correspond à aucune ligne `festive_blocks` et ne rapporte rien. |
| Auto-Dig, bombes, autoclick | Le tirage ne porte que sur les **blocs manuels validés** par le serveur (classement #73 : `min(effective_manual_blocks, manual_blocks)`), jamais sur la déclaration du client. Le paiement exige **au moins un bloc manuel validé après l'apparition**. Vérification anti-bot en attente ou suspension active : aucun tirage, paiement en attente. |
| F5, onglets, appareils, sauvegarde rejouée | **Un seul bloc festif en attente** par joueur : F5 ou un autre appareil retrouve le même ; aucun nouveau tirage. Paiement par `UPDATE … WHERE status='pending'` dans la transaction qui écrit la sauvegarde (même parcours que Discord #104) : rejeu, double clic, deuxième onglet → `already_claimed`, rien de plus. Contrôle du « contrôleur de jeu » #35. |
| Farming / fragments illimités | **Plafonds** : 2 blocs festifs par jour (Bruxelles) et 15 pour la période, comptés à l'**apparition** (plafond atteint = plus aucun bloc festif, jamais une promesse non payée). Rafale > 500 blocs en une sauvegarde : pas de tirage. Aucun lien avec les coffres ni la boutique : la décision #49 « pas de conversion pièces → fragments » est respectée. |
| Après décembre | Plus de tirage ; un bloc en attente **expire** (`expired`) et n'est pas payé ; les lignes, les fragments versés et le journal restent enregistrés. |
| Arrêt d'urgence | Admin → Bonus (micro-bonus) → carte **🎄 Décembre festif** : OFF = plus aucun bloc festif ni paiement ; la neige a son propre bouton. |

**Rendement prévisible** (chance 0,8 % par bloc manuel validé, plafonds 2/jour et 15/période ; un bloc apparu n'est payé
que s'il est cassé à la main) :

| Profil (blocs manuels validés / jour) | Blocs festifs / jour | Fragments sur décembre (plafond compris) |
|---|---|---|
| Novice ≈ 15 min/j (40) | 0,32 | ≈ 8 sur les 26 jours restants |
| Régulier ≈ 45 min/j (120) | 0,87 | 15 (plafond atteint vers le 23/12) |
| Assidu ≈ 2 h/j (350) | 1,71 | 15 (plafond vers le 15/12) |
| Autoclick toléré (2 000) | 2 | 15 (plafond, ≈ 8 jours) |

Repère production (06/12, lecture seule) : le joueur le plus actif de la S49 a ≈ 250 blocs manuels validés sur la
semaine (≈ 36 / jour) → ≈ 0,29 bloc festif / jour, ≈ 7 fragments sur le reste du mois. À comparer aux coffres minés
(2 à 13 🔮 / heure selon la profondeur, rapport #49) et aux reliques (5 à 25 🔮 pour un premier niveau) : au plus
15 🔮 sur le mois, gratuits, jamais achetables. Tout est réglable (chance 0–100 ‰, 0–10 / jour, 0–100 / période).

## 4. Changements techniques

- `server/festive.js` (nouveau) : réglages `admin_config` `festive_*` journalisés, tables **ajoutées** `festive_blocks`,
  `festive_cursors`, `festive_log` (journal en ajout seul, déclencheurs), tirage `processSave`, paiement `claimInto`,
  vues joueur / admin, simulation (espérance exacte de min(plafond, binomiale)).
- `server/blockCatalog.js` : migration de contenu `festive-december-2026` (nouvelle version publiée = version en vigueur
  + 6 types `festive: true`, **inactifs** pour le tirage ordinaire : pool client/serveur, simulations, PV minimum
  anti-bot et probabilités inchangés). Le validateur garde le drapeau et force l'inactivité (une publication admin ne
  peut pas les rendre tirables). **Brouillon admin en cours rebasé** : en production, le brouillon du 05/12 (4 images
  de minerais) part de la v4 ; la migration lui ajoute les 6 blocs et l'avance en v5, ses images sont conservées et il
  reste publiable (vérifié sur une copie de la base).
- `server/index.js` : `GET /api/festive/config` (public), `GET /api/me/festive`, `POST /api/me/festive/claim`,
  `festiveSpawn` dans la réponse de sauvegarde, `GET/PUT /api/admin/festive…`.
- Client : `public/js/festive.js` (neige + état), `blocks.js` (`spawn(depth, { forceType })`, drapeau `festive`),
  `main.js` (bloc suivant, Auto-Dig, paiement après sauvegarde, réglage), `help.js`, `i18n.js`, `style.css`,
  `index.html` ; pilote IT (`i18n/it.json`, `public/js/locales/it.js`, 11 clés, traduites dans la session, sans appel externe).
- Admin : carte « 🎄 Décembre festif » (ON/OFF, neige, intensité, période UTC, chance, plafonds, simulation, derniers
  blocs, par jour, journal).

## 5. SHA, branche, tests

- Branche `feature/103-decembre-neige-blocs-festifs`, commit `d751288` ; **develop** `8ae0b9c` (merge `--no-ff`, déployé).
- `test/festive-103.test.js` (8 tests) : catalogue (6 inactifs, hors pool, idempotent), apparition (jamais rétroactive,
  un seul en attente, plafonds jour/période), hasard/rafale/hors période/OFF/anti-bot, paiement unique (non validé,
  autre compte, suspension, rejeu, expiration), réglages, client (PV identiques au même rang, jamais tiré par le pool),
  neige CSS (pointer-events, z-index, reduced-motion, pause), parcours HTTP réel (sauvegarde → bloc festif → claim →
  +1 fragment dans la vraie sauvegarde, rejeu 409, autre joueur 404, invité 401, admin protégé).
- Tests existants mis à jour (versions du catalogue : v3 = blocs festifs sur base neuve) : `block-catalog`,
  `block-catalog-step-b`, `block-ai`, `depth-rule`.
- `npm test` complet : **1254 / 1254** sur la branche intégrée (`develop` 8ae0b9c) et à nouveau sur le worktree de release du SHA exact (aucun nouvel essai nécessaire).
- Navigateur (Chromium headless, serveur de test port 3101, base de test) : 320×640, 390×844, 1280×900 — neige
  présente (7 flocons sur la machine de test), `pointer-events: none`, le bloc reste l'élément cliqué au centre, aucun
  débordement horizontal, aucune erreur JS ; parcours réel 390×844 : bloc festif cassé à la main → statut `delivered`,
  `relicFragments` 0 → 1 dans la sauvegarde et à l'écran, message « +1 🔮 », bloc suivant ordinaire ; Paramètres →
  case « Neige de décembre » décochée → couche retirée, préférence mémorisée.
- Migration testée sur une copie de la base de production : v5 publiée (28 types, 22 actifs, 6 festifs), brouillon
  rebasé (images conservées, 0 erreur), second démarrage sans nouvelle version.

## 6. Déploiement

- **SHA déployé : `8ae0b9c`** (06/12/2026 04:37, `scripts/deploy.sh` de la release ; précédent `4efb31a`).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261206-043658-pre-deploy-8ae0b9c.sqlite`.
- Avant : copie de la base de production démarrée (NODE_ENV=production, port 3122) : `/health` ok, version `1.0.0+8ae0b9c`,
  catalogue v5 (28 types dont 6 festifs), brouillon admin rebasé en v5, empreintes `users`, `user_saves`,
  `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après ; copie supprimée.
- Après : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+8ae0b9c` ; journal sans
  erreur ; `pragma quick_check` = ok ; empreintes joueurs **identiques** à la sauvegarde pré-déploiement ; catalogue
  public v5 ; `/api/festive/config` : neige et blocs festifs actifs jusqu'au 31/12 23:00 UTC ; navigateur (invité,
  390×844 et 1280×900) : neige présente, aucun clic intercepté, aucune erreur JS. Aucun compte créé en production.
- Données joueurs : 3 tables **ajoutées** (`festive_blocks`, `festive_cursors`, `festive_log`), réglages `festive_*`
  (valeurs par défaut, non écrites tant que l'admin ne les change pas), une version de catalogue ajoutée (v5, en
  ajout seul) ; aucune sauvegarde, monnaie ni classement modifié.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 4efb31a` + `sudo systemctl restart dig` (aucune dépendance
  changée). Les tables ajoutées restent sans effet ; la v5 du catalogue reste publiée (6 types inactifs, sans effet sur
  l'ancien client) — l'arrêt d'urgence immédiat sans retour arrière est le bouton OFF de la carte admin.

### Test fonctionnel à faire par le propriétaire (≈ 5 min, téléphone puis PC)

1. Ouvre https://dig.lodygames.com (même sans compte) : de petits flocons tombent **derrière** le bloc dans la Mine ;
   tape le bloc, ouvre un menu, une fenêtre : rien n'est gêné. Paramètres → Affichage → décoche « ❄️ Neige de
   décembre » : la neige disparaît ; recoche : elle revient (réglage de cet appareil seulement).
2. Connecté, casse des blocs **à la main**. En moyenne un bloc festif apparaît tous les ≈ 125 blocs manuels validés
   (pour tester plus vite : Admin → Bonus → carte « 🎄 Décembre festif » → chance 100 ‰ → Enregistrer, puis remettre 8).
   Il prend la place du bloc suivant : nom festif (ex. « Bonhomme de neige »), bordure dorée, ligne « 🎄 Bloc festif :
   casse-le toi-même pour gagner 1 🔮 garanti ! ».
3. Casse-le à la main : message « 🎁 Bloc festif cassé : +1 🔮 fragment ! » et compteur FRAGS +1. F5 : le fragment
   est toujours là, aucun nouveau bloc festif n'est apparu. Dans la carte admin : ligne « payé (1 🔮) ».
4. Avec l'Auto-Dig : il s'arrête devant le bloc festif et reprend dès que tu l'as cassé.
5. Après 2 blocs festifs le même jour : plus aucun jusqu'au lendemain (carte admin → « Par jour »).
6. Aide (?) → « 🎄 Décembre festif » ; cloche → « Quoi de neuf ? » : l'annonce « ❄️ Il neige dans la mine ! ».

Résultat attendu : neige discrète, blocs festifs rares, 1 fragment exactement par bloc festif cassé à la main.

**Classement : Après lancement** (contenu saisonnier P1 ; n'affecte ni les inscriptions, ni la clôture S49, ni les
ligues).

## 7. Choix techniques faits seul

- **Apparition tirée par le serveur** (et non par le client puis vérifiée) : c'est la seule façon de garantir qu'un
  client modifié ne fabrique pas de blocs festifs ; le serveur ne connaît que les blocs manuels validés (#73), base
  la plus sûre demandée par le ticket (« préférence initiale : uniquement blocs détruits MANUELLEMENT »).
- **Blocs festifs inactifs dans le catalogue #37** (drapeau `festive`) : ils sont de vrais types (noms, couleurs,
  icônes, futurs visuels via l'atelier d'icônes), mais n'entrent dans aucun tirage pondéré, aucune simulation, aucun
  budget anti-bot : zéro effet sur les probabilités des blocs, coffres et souvenirs.
- **PV du tirage ordinaire au même rang** : aucun bloc festif plus fragile ou plus solide → classement inchangé.
- **L'Auto-Dig attend devant un bloc festif** plutôt que de le casser sans payer (sinon le bloc reviendrait sans fin) ;
  le plafond de 2 par jour limite l'attente. Un coup suspect qui le casse : pas de paiement, le même bloc revient.
- **Plafond compté à l'apparition** : un bloc annoncé « 1 fragment garanti » est toujours payable (sauf fin de période
  ou anti-bot) ; plafond atteint = plus de bloc festif.
- Valeurs par défaut : chance **0,8 %**, **2 / jour**, **15 / période**, neige **légère** ; réglables et journalisées.
- **Neige en CSS** derrière le contenu de la Mine (z-index 0, bloc z-index 1) plutôt qu'un canvas : coût quasi nul,
  aucun recouvrement possible des menus/fenêtres, pause automatique hors de la vue Mine.
- Pour les invités : neige seulement (aucun bloc festif sans compte, le fragment exige le portefeuille serveur).

## 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire pour la mise en service. Réglages ajustables à tout moment dans la carte admin
si tu trouves les blocs festifs trop rares ou trop fréquents (recommandation : garder 0,8 % / 2 par jour / 15 sur le
mois jusqu'au premier bilan de la carte, vers le 13/12).

## 9. Reste à faire

- Images dessinées des 6 blocs festifs (facultatif, via l'atelier d'icônes, sur commande/budget) : emojis en attendant.
- Après lancement : si une neige de janvier ou d'autres périodes festives sont voulues, il suffit de changer les dates
  (même mécanisme ; les blocs festifs ne s'appliquent qu'à la période réglée).
