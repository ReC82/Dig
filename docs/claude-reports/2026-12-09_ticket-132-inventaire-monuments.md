# Ticket #132 — Inventaire permanent et monuments communautaires de Noël

Lien : https://github.com/ReC82/Dig/issues/132

# Session du 20/12/2026 — Refonte des monuments : galerie illustrée, fiche détail et stades (GO du propriétaire du 19/12 13:23)

## 1. État réel

**Déployé en production (SHA `736fc58`, 20/12 00:30) — en attente de recette UX.** Branche `feature/132-inventaire-monuments`
(commit `abc996c`), develop `736fc58`. Rien à activer : les monuments étaient déjà publics (#139) ; la nouvelle interface et les
illustrations sont visibles par tous les inscrits dès le déploiement.

## 2. Résultat et changements

- **Galerie compacte** (Collection → 🎒 Inventaire → 🎅 Monuments, et 🖼️ Galerie pour les achevés) : une tuile par monument avec
  l'**illustration réelle du stade atteint**, le nom (2 lignes max), le % de construction, une échéance courte (« ⏳ 12 j », « ⏳ 5 h »,
  « Fin le 31 déc. » au-delà de 14 j, « Dès le … », « Terminé », « ✨ Achevé ») et 🏅 si tu as contribué. **Aucune liste de matériaux
  ni long texte** sur la galerie. 2 colonnes sur téléphone (320/390 px), grille auto sur grand écran.
- **Fiche détail** (tap sur une tuile) : bouton « ← Monuments », grande image du stade avec la pastille « Stade 50 % » (ou « Monument
  achevé »), nom, état + échéance, barre de progression, « Prochaine étape à 75 % », ta part, puis **une ligne compacte par matériau** :
  icône, nom + mini-barre, donné/objectif (« Complet ✓ » si fini), « 🎒 stock », 🛒 achat **seulement s'il te manque du stock** pour
  finir ce matériau (pictogramme seul ; **rupture** = 🛒 grisé pointillé, discret), bouton **Donner**. Le formulaire de don (1/5/10/Tout,
  confirmation, clé anti-double) est inchangé. **Contributeurs** et **Règles et infos** (description, récompense, mode de collecte)
  en accordéons fermés. **Retour : la position de défilement de la galerie est rendue** et le focus revient sur la tuile.
- **Bouton « Donner » gris malgré le stock — cause trouvée** : ce n'était **pas** un vrai `disabled`. Les classes `btn btn-sm` n'ont
  aucun style dans l'écran des monuments : le navigateur affichait son bouton gris par défaut, identique à un bouton désactivé. Même
  défaut pour « Confirmer le don / Annuler » (et « Confirmer la vente » de l'inventaire). Corrigé : Donner a son propre style (bleu
  plein) ; il n'est **réellement** désactivé que si ton stock du matériau est à 0, et ce cas est visuellement distinct (pointillé, atténué,
  curseur interdit, raison au survol et pour les lecteurs d'écran : « Stock vide : mine ce matériau pour pouvoir le donner »). Vérifié
  au navigateur : 3 lignes avec stock → `disabled=false` et fond bleu ; lignes à 0 → `disabled=true` et fond transparent.
- **Stades décidés par le serveur** (`server/monuments.js`, `stageOf`) : chaque monument a une liste `{ seuil 0–100, image }` ; le stade
  affiché est le plus haut seuil atteint par la progression (calcul exact `donné × 100 ≥ seuil × besoin`) ; **le stade 100 n'est montré
  que si le monument est achevé** (jamais à 99,9 %). Pas de stade, stade non atteint ou fichier disparu → **repli** sur l'image unique
  du panel ou le pictogramme (et repli côté navigateur si l'image ne charge pas).
- **Illustrations (API autorisée par #154)** : `tools/monuments/generate-stage.js` (une image par appel, journal dédié
  `~/.local/state/dig-icons/monuments-132.jsonl` + journal commun, plafond du lot) : pour chaque Père Noël (pierre, fer, or), **d'abord
  la cible finale 100 %**, contrôlée, **puis 0/25/50/75 en édition avec la finale comme référence** (même caméra, cadrage, piédestal,
  caverne enneigée, lanternes, style low-poly). 0 = chantier vide avec échafaudage et blocs bruts ; 25 = bottes et bas du manteau ;
  50 = jusqu'à la ceinture ; 75 = corps et sac finis, tête encore brute ; 100 = statue finie. **15 appels, 15 réussis, aucun nouvel essai,
  ≈ 1,20 USD estimés** (modèles gpt-image-2.5-flare / -sunburst, qualité high). `tools/monuments/process-stages.js` → WebP 640 (détail)
  et 320 (tuile) dans `public/assets/monuments/v1/` (1,1 Mo au total), URL avec empreinte du contenu (cache immuable). Sources PNG
  conservées dans `art/monuments/v1/source/` (convention village/news).
- **Décision appliquée une fois** `issue132-monument-stages-2026-12-19` (admin_config_decisions) : stades 0/25/50/75/100 posés sur les 3
  Pères Noël **seulement s'ils n'en ont aucun** ; jamais rejouée ; un choix du panel l'emporte. **Ni recette ni contribution touchées.**
- **Panel 🎅 Monuments (réutilisable)** : vignettes des stades de chaque monument (stade réel et de test entourés/annotés), champ
  « Stades illustrés » (une ligne `seuil image`, `asset:<nom>` = illustration livrée, `sha:<empreinte>` = image IA du panel), bouton
  « ↧ Stades de « série » » qui pré-remplit une série livrée, et « 🖼️ Utiliser comme stade… » sur l'image IA candidate. Validation
  serveur : seuils entiers 0–100 uniques, ≤ 10 stades, image existante ; modification journalisée (monument_audit).
- Textes FR/EN/NL/ES (tutoiement) ; changelog joueur `2026-12-20-monuments-galerie-stades` (feature, major, vignette stade 50 de la
  pierre). Pas d'annonce Bientôt (l'ancienne « Inventaire et monuments » est archivée depuis le 16/12 ; livraison directement active).

Fichiers : `server/monuments.js`, `public/js/monuments.js`, `public/css/monuments.css`, `public/admin/monuments-admin.js`,
`tools/monuments/*.js`, `public/assets/monuments/v1/*` (30 WebP), `art/monuments/v1/source/*` (15 PNG),
`server/content/changelog/2026-12-20-monuments-galerie-stades.json`, `test/monument-stages-132.test.js`.

## 3. SHA et procédure de test

- develop `736fc58` (merge de `abc996c`), déployé `736fc58`.
- `node --test test/monument-stages-132.test.js` (5 tests : bibliothèque, seuils/100 achevé/repli, décision unique sans toucher
  recettes ni dons, validation panel, interface et style du bouton) ; `npm test`.
- Outils : `node tools/monuments/generate-stage.js <slug> <stade> --dry-run`, `node tools/monuments/process-stages.js --checks <dossier>`.

## 4. Vérifications

- `HOME=<vide> npm test` : **1744/1744** sur la branche et dans la release `736fc58` (sans clé IA).
- **GitHub Actions** develop `736fc58` : **success** — https://github.com/ReC82/Dig/actions/runs/50552655052
- Navigateur (Chromium headless, serveur de test port 3132, base de test) : 320×720, 390×844, 1280×900, et FR/EN/NL/ES à 390 px :
  tuiles avec image du stade serveur (pierre 62 % → stade 50, fer 88,5 % → stade 75, or 0 % → stade 0), aucune liste de matériaux sur
  les tuiles, aucune ligne qui déborde, don réel de 1 depuis la fiche (« Merci ! 1 × Minerai de fer donnés. », stock 3 → 2), retour avec
  défilement rendu (58 px → 58 px), aucune erreur JavaScript.
- Copie de production : empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking`,
  `monument_contributions`, `inventory_stock` et recettes **identiques** avant/après démarrage ; décision appliquée une fois.
- `check-player-changelog` OK (72 entrées) ; `beta-flags-audit` : inventory/monuments déjà `public`, aucun drapeau changé.
- Non vérifié : rendu sur un vrai téléphone (iOS/Android) ; production non testée avec un compte joueur (pas d'identifiants) —
  illustration servie en 200 vérifiée.

## 5. Déploiement

- `736fc58` déployé le 20/12 00:30 par `scripts/deploy.sh` de la release ; sauvegarde vérifiée
  `dig-20261220-003051-pre-deploy-736fc58.sqlite` ; 2 domaines 200 + `/api/version` = `1.0.0+736fc58` ; journal sans erreur ;
  `quick_check` ok ; empreintes joueurs identiques à la sauvegarde ; dons réels inchangés (pierre 68/290, fer 41/200, or 21/140 →
  tous au **stade 0 %** aujourd'hui). Retour arrière : `git reset --keep 50ab543` + redémarrage (colonne `stages` ajoutée inerte).
- **Test fonctionnel (téléphone, ≈ 3 min)** :
  1. Collection → 🎒 Inventaire → 🎅 Monuments : 3 tuiles illustrées (chantier avec échafaudage), nom, %, « ⏳ 12 j » ; pas de matériaux.
  2. Toucher le Père Noël de pierre : grande image « Stade 0 % », barre, « Prochaine étape à 25 % », 3 lignes matériau ; « Donner » bleu
     sur un matériau que tu possèdes, pointillé gris uniquement si ton stock est 0 ; 🛒 seulement s'il te manque du stock.
  3. Donner 1 → message « Merci ! » ; « ← Monuments » → même position dans la galerie.
  4. Panel → 🎅 Monuments : 5 vignettes de stades par monument, « 0 % · réel » entouré ; « Modifier » → champ « Stades illustrés ».
- Classement : **Après lancement** (P1).

## 6. Choix techniques faits seul

- Stades stockés par monument (colonne JSON ajoutée) plutôt qu'en dur : réutilisable pour tout futur monument depuis le panel.
- Seuil atteint calculé en entiers (`donné × 100 ≥ seuil × besoin`) sur la progression plafonnée par matériau, donc identique à la
  barre ; 100 lié à `complete`.
- Illustrations livrées comme fichiers statiques versionnés par empreinte (pas en base) ; images IA du panel acceptées aussi (`sha:`).
- Image opaque à fond de caverne constant (pas de transparence) : lisible en vignette et cohérente entre stades.
- Bouton 🛒 réduit au pictogramme dans les lignes (libellé complet en infobulle/lecteur d'écran) pour tenir sur une ligne à 390 px ;
  à 320 px les lignes passent sur deux rangées.
- Vignette du changelog = stade 50 (pas la statue finie, réservée à l'achèvement).

## 7. Décisions demandées au propriétaire

Aucune nouvelle. Questions antérieures toujours ouvertes (rendement Auto-Dig hors ligne, catégories et calibrage des futurs
monuments — voir sessions précédentes).

## 8. Restant à réaliser

- Recette UX du propriétaire (mobile 320/390 et PC).
- Hors périmètre, signalé : à 320 px la barre d'onglets Inventaire/Monuments/Galerie/Objets spéciaux/Créatures déborde
  horizontalement (onglets #135 ajoutés après coup) — à compacter avec la refonte de navigation #155.

# Session du 18/12/2026 — Auto-Dig et matériaux : audit puis correctif (GO du propriétaire du 17/12 17:12)

## 1. État réel

**Déployé en production (SHA 9e826b6) — en attente de recette.** Activé pour tous les joueurs inscrits dès la mise en service. Cela suit la politique bêta #139 (tests verts, sauvegarde, retour arrière, puis activation sans seconde validation) et le GO écrit du propriétaire : « Auto-Dig doit créditer matériaux ordinaires à rendement normal (1 par bloc validé) ».

## 2. Audit (demande du 17/12 17:07)

| Cas | Règle #132 | Implémentation réelle | Verdict |
|---|---|---|---|
| Bloc fini à la main | 1 matériau par bloc validé | `handleBlockDestroyed` → `stats.minedByType` → `badges.processSave` (borne : profondeur retenue) → `monuments.processSave` | OK |
| Bloc fini par l'Auto-Dig, **jeu ouvert** | 1 matériau par bloc validé | Même chemin (`autoDigTick` → `handleBlockDestroyed`, jetons Auto-Dig dans la borne de profondeur) | **OK** : 2 blocs Auto-Dig sur 2 crédités dans les échantillons de production |
| Bloc mixte (main + Auto-Dig) | 1 seule fois | Compté une fois (règle `any_hit`, #118) | OK |
| **Auto-Dig hors ligne** | — | `computeOfflineGains` (client) verse **des pièces seulement** : aucun bloc cassé, donc **aucun matériau** | **Écart de règle** (pas un bug d'affichage ni de crédit) |
| Coffres, blocs festifs | exclus | exclus (`materials()`) | OK |
| Œufs (#135) | jamais via l'Auto-Dig | `creatures.processSave` : coup manuel seulement, même en bloc mixte | OK, inchangé |

**Pourquoi « l'Auto-Dig semble ne rien donner » même en jeu ouvert :** l'Auto-Dig frappe une fois par seconde. En profondeur, un bloc demande beaucoup de coups. Pour un compte à 593 m avec 6 dégâts/s, c'est environ **8 minutes par bloc** (≈ 7 matériaux par heure). Ce compte a presque tout miné à la main : sur ses 500 dernières sauvegardes, la profondeur a gagné 100 m mais l'Auto-Dig n'a fini que 2 blocs.

## 3. Correctif livré

- **Serveur — `server/autodigOffline.js` (nouveau).** Quand une **nouvelle page** reprend la partie (`POST /api/me/play/claim`), le serveur crédite **une seule fois** les matériaux de l'absence :
  - durée = maintenant − la plus récente de ces trois dates : dernière sauvegarde acceptée, dernier signe de vie de l'ancienne page, fin de la dernière absence déjà créditée ;
  - mêmes bornes que les pièces hors ligne (rien sous 1 min, plafond 4 h) : **limites Auto-Dig inchangées** ;
  - rien si une autre page jouait encore : elle était connectée, ses blocs passent par le chemin normal ;
  - dégâts/s = niveau d'Auto-Dig (borné au barème publié, 0 si les effets sont suspendus) + reliques « auto-dig » (bornées à 14) ;
  - blocs = durée ÷ secondes moyennes par bloc à la profondeur retenue (1 coup/s, PV du tirage neutre du catalogue publié, **sans** réduction de PV des reliques : estimation prudente) ;
  - nature de chaque bloc tirée dans ce même tirage : **1 matériau par bloc**, coffres et blocs festifs exclus.
- **Rien d'autre ne bouge :** ni pièces de plus (les pièces hors ligne restent celles du jeu), ni profondeur, ni classement (#73/#82), ni statistiques de badges. Donc **ni œuf, ni objet de collection ou d'événement, ni rune, ni mission**.
- **Journal :** `inventory_ledger` (kind `autodig_offline`) + table `autodig_offline_credits` (ajout seul, triggers). La télémétrie des monuments compte ces matériaux comme collectés.
- **Client — fenêtre « Pendant ton absence… » enrichie :** liste des matériaux ajoutés avec leurs **icônes officielles** (IconLibrary), quantité par matériau, nombre de blocs et total, en FR/EN/NL/ES. Les matériaux sont déjà crédités par le serveur : le bouton « Récupérer » ne crédite toujours que les pièces. Si la fenêtre des pièces n'est pas ouverte, une fenêtre « matériaux seuls » s'affiche.
- **Changelog joueur :** `server/content/changelog/2026-12-18-autodig-materiaux-absence.json` (feature, minor, inscrits). **Bientôt :** aucune annonce (ce n'était pas un chantier annoncé).
- **Test :** `test/autodig-offline-132.test.js` (6 tests : calcul, bornes, crédit unique, journal en ajout seul, refus même page / page active / < 1 min / sans Auto-Dig / inventaire fermé / suspension, plafond 4 h, fenêtre client).

## 4. Impact quantitatif (copie de production, 18/12)

Une absence de 4 h, au rendement normal :

| Compte (anonyme) | Auto-Dig | Profondeur | s/bloc | Matériaux / 4 h |
|---|---|---|---|---|
| A | 6 dégâts/s | 593 | 482 | ≈ 26 |
| B | 4 | 267 | 298 | ≈ 43 |
| C | 4 | 209 | 223 | ≈ 60 |
| D | 2 | 70 | 139 | ≈ 95 |

Table générale (4 h) : 4 dégâts/s → 2 445 matériaux à 10 m, 271 à 50 m, 133 à 100 m, 64 à 200 m, 19 à 600 m.

- **Stocks et monuments :** un joueur qui revient toutes les 4 h gagne au plus 6 × ces valeurs par jour (≈ 150 à 570 pour les comptes actuels). C'est l'ordre de grandeur du minage manuel de toute la communauté (≈ 125 blocs/jour). Les monuments de Noël actuels (630 unités) se rempliront donc plus vite. L'outil `tools/balance/monument-tiers.js` reste à jour : il lit maintenant les deux sources.
- **Joueurs peu profonds :** à 10 m, l'Auto-Dig finit presque un bloc par seconde. Ce cas reste rare, car on descend vite.
- **Vente #134 (2 %) et boutique :** la revente de ces matériaux rapporte peu de pièces par rapport aux pièces hors ligne déjà versées. Le stock de la boutique communautaire n'est alimenté que par les ventes : effet indirect.
- **Village #136 et rééquilibrage #129 :** plus de matériaux communs (pierre, grès, terre). À suivre dans la télémétrie, sans changement de barème ici.
- **Rendement réduit (non appliqué) :** un rendement de 50 % diviserait ces chiffres par deux. Le GO demande le rendement normal, donc rien n'est réduit.

## 5. Vérifications

- Tests locaux : 1 613/1 613 sans clé IA (HOME temporaire), sur la branche puis dans la release 9e826b6 ; `check-player-changelog` OK (56 entrées).
- Copie de production (HTTP réel, port 3123) : compte de la saison en cours, absence de 3 h, Auto-Dig 2 dégâts/s à 70 m → 1re prise de main : 77 blocs, **75 matériaux** (pierre 26, grès 18, charbon 11, granite 9, fer 7, rubis 2, émeraude 1, or 1), journal `autodig_offline` = 75 ; 2e page aussitôt → rien. Sauvegardes, classements, comptes et statistiques de badges identiques avant et après.
- Compte qui n'a pas encore joué la saison en cours : rien (aucune profondeur retenue dans la saison). C'est voulu et prudent.
- GitHub Actions : `develop` 9e826b6 : success — https://github.com/ReC82/Dig/actions/runs/50217936201.
- Version servie : `/api/version` = 1.0.0+9e826b6 sur dig.lodygames.com et dig.lodylands.com (200).

## 6. Déploiement

- **Déployé : 9e826b6** (`main` avancée en avance rapide depuis 9f68b85, `scripts/deploy.sh` de la release).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261218-044618-pre-deploy-9e826b6.sqlite`.
- Avant : copie de production démarrée avec la release (port 3122) : `/health` OK, version 9e826b6. Empreintes (lignes + hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques. Seule la table `autodig_offline_credits` est ajoutée.
- Après : deux domaines en 200, journal sans erreur, `pragma quick_check` = ok, comptes de lignes identiques à la sauvegarde, `monuments.js` et `index.html` servis avec la nouvelle fenêtre.
- Non fait : essai visuel en navigateur de la fenêtre (vérifiée par tests DOM statiques et par l'essai HTTP réel sur copie).
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 9f68b85` + redémarrage (aucune migration destructive ; la table ajoutée reste inerte).

**Test à faire en jeu (propriétaire) :**
1. Avec l'Auto-Dig ≥ 1, ferme tous les onglets de Dig pendant au moins 15 minutes (idéalement 1 h).
2. Rouvre Dig : la fenêtre « Pendant ton absence… » affiche les pièces **et** « ⛏️ Ton Auto-Dig a miné N blocs : +M matériaux », avec la liste par matériau et ses icônes.
3. Collection → 🎒 Inventaire : les quantités ont augmenté exactement de ces valeurs.
4. Recharge la page tout de suite : aucun nouveau matériau (une seule fois par absence).
5. Profondeur, classement, œufs et collections : inchangés par l'absence.

Classement : **Après lancement** (amélioration de gameplay, non bloquante).

## 7. Choix techniques faits seul

- **Déclenchement à la prise de main d'une nouvelle page**, et non à chaque sauvegarde. Le serveur connaît ainsi la fin réelle de l'absence (signe de vie de l'ancienne page) : aucun recouvrement avec l'Auto-Dig connecté, donc aucune double attribution.
- **Estimation prudente :** pas de réduction de PV des reliques (invérifiable), tirage neutre (sans bonus de Chance), profondeur fixe pendant l'absence, comme aujourd'hui pour les pièces.
- **Tirage aléatoire serveur par bloc** (le joueur ne peut pas l'influencer) plutôt qu'une répartition moyenne arrondie, pour que les matériaux rares restent possibles.
- **Pas d'interrupteur dans le panel :** le retour arrière se fait par déploiement du SHA précédent. Les matériaux déjà crédités restent acquis (journal en ajout seul).
- **Absence non rétroactive :** seules les absences qui se terminent après la mise en service sont créditées. Pas de rétrocrédit arbitraire.

## 8. Décisions demandées au propriétaire

Aucune décision indispensable. Questions facultatives :
1. Rendement normal confirmé après quelques jours de télémétrie, ou réduction (ex. 50 %) si les stocks gonflent trop ? *Recommandé : garder 100 % et revoir le 24/12 avec la télémétrie.*
2. Les décisions de calibrage des monuments du 17/12 (4 catégories, règle de calcul, plancher, pièces) restent ouvertes.

## 9. Restant à réaliser

- Suivi de la télémétrie (`autodig_offline`) au 24/12.
- Décisions de calibrage des futurs monuments (session précédente).

---

# Session du 17/12/2026 (après-midi) — « 13 pierres = 4,5 % » : contrôle du calcul et calibrage des futurs monuments

## 1. État réel

**Étude livrée dans `develop` — rien n'a été déployé, et c'est voulu.** Le propriétaire a écrit le 17/12 à 12:34 UTC : « Aucun changement de recette active ni barème définitif autorisé ». Cette session n'ajoute donc qu'un outil d'étude hors jeu (`tools/balance/`) et son test. Aucun code servi aux joueurs n'a changé. La production reste sur `f31eaea` et les recettes actives sont inchangées.

## 2. Résultat

### 2.1 Le calcul est juste

Mesures faites sur une copie en lecture seule de la base de production, le 17/12 vers 14:00 UTC :

| Monument | Recette active | Besoin total | Effet d'un don de 13 |
|---|---|---|---|
| Père Noël de pierre | 140 pierre + 120 grès + 30 charbon | 290 | 13/290 = 4,48 % → affiché **4,4 %** |
| Père Noël de fer | 70 fer + 90 granite + 40 charbon | 200 | 6,5 % |
| Père Noël d'or | 50 or + 20 rubis + 70 pierre | 140 | 9,2 % |

- Le premier don réel était de 13 pierres sur le Père Noël de pierre (12:10 UTC). Le serveur a calculé 13/290 et arrondi vers le bas : 4,4 %. Ce que tu as vu (≈ 4,5 %) correspond bien à ce don. Il n'y a ni double comptage ni erreur d'unité.
- **Cause réelle** : les recettes v2 du 16/12 sont petites face à la production d'un joueur engagé. Le besoin total des trois monuments réunis est de 630 unités. La communauté produit ≈ 125 blocs validés par jour, et chaque monument devait durer ≥ 7 jours parce que les dons de 4 ou 5 joueurs se répartissaient sur les trois en même temps. Un seul joueur avec du stock peut faire avancer un monument de 20 % en quelques minutes : le 17/12, tu as donné 130 unités en 46 minutes.

### 2.2 La télémétrie est juste

- Depuis l'ouverture publique (16/12 17:35 UTC), **un seul compte** a sauvegardé une partie : le tien. Aucun autre joueur ne s'est connecté. La télémétrie l'affiche correctement : 1 collecteur, 1 donateur, 12 dons, 130 unités données.
- Tu as collecté 195 matériaux et en as donné 130, soit un **taux de dons de 67 %**. Ce chiffre vient d'un seul joueur en test : il ne vaut pas mesure communautaire.
- Débit par joueur actif (semaines closes S49 et S50) : **médiane ≈ 178 blocs validés par semaine, maximum ≈ 346**. Communauté : ≈ 125 blocs par jour.
- Pièces gagnées du 09/12 au 17/12 (`stats.totalCoinsEarned`, comparaison avec une sauvegarde quotidienne) : 4 joueurs actifs, ≈ 1,38 M pièces par jour au total. Par joueur : **médiane ≈ 265 k par semaine, maximum ≈ 9,1 M par semaine**. Comme les gains dépendent de la profondeur, le joueur le plus profond pèse ≈ 94 % des pièces gagnées sur la période.

### 2.3 Calibrage proposé par catégorie (étude, rien n'est appliqué)

Calcul : besoin = durée × débit de la communauté × part donnée, avec **un seul monument ouvert par catégorie**. Le débit est de 125 blocs par jour ; la part donnée vaut 40, 60 ou 80 % pour les matériaux et 2, 5 ou 10 % des pièces gagnées pour l'objectif en pièces. Le tableau donne le scénario central, avec 60 % des matériaux et 5 % des pièces :

| Catégorie | Durée cible | Besoin en matériaux (central) | Exemple de recette (min) | Un don de 13 | Objectif en pièces (central) |
|---|---|---|---|---|---|
| Semaine | 7–14 j | **520–1 050** | 250 pierre + 180 grès + 90 charbon | 2,5–1,2 % | 0,5–1 M |
| Mois | 3–4 semaines | **1 570–2 100** | 760 pierre + 540 grès + 270 charbon | 0,8–0,6 % | 1,5–1,9 M |
| Saison | 1–3 mois | **2 250–6 740** | 1 090 pierre + 770 grès + 390 charbon | 0,6–0,2 % | 2,1–6,2 M |
| Exceptionnel | 4–6 mois | **9 000–13 500** | 4 340 pierre + 3 080 grès + 1 570 charbon | 0,1 % | 8,3–12,5 M |

Plages complètes (hypothèse prudente à engagée) : semaine 350–1 400 unités ; mois 1 050–2 800 ; saison 1 500–9 000 ; exceptionnel 6 000–18 000. Pièces : de 0,2 M (semaine, prudent) à 25 M (exceptionnel, engagé).

Recommandations, toutes **non appliquées** :
1. **Recalculer au moment de créer chaque monument** avec `tools/balance/monument-tiers.js`. Les besoins sont proportionnels au débit : si la population double, ils doivent doubler. Avec si peu de joueurs, un barème fixe serait faux dans un mois.
2. **Si plusieurs monuments sont ouverts en même temps, multiplier le besoin par leur nombre.** C'est ce qui a fait paraître les recettes v2 trop légères une fois regardées une à une.
3. **Monter la catégorie « Semaine » à au moins 1 000 unités** (le haut de la plage) tant que la communauté reste aussi petite. Un seul joueur engagé (≈ 350 blocs par semaine) ne doit pas pouvoir la finir seul en une semaine.
4. **Ne pas fixer de montant en pièces avant les contributions en pièces** (ton commentaire de 11:26). Les gains vont de 40 k à 9 M par semaine selon la profondeur. Un objectif « significatif » pour le joueur le plus profond est hors de portée des autres, et l'inverse est insignifiant pour lui. Piste : objectif en pièces exprimé en part des gains de la communauté (colonne ci-dessus), et classement des contributeurs en % de l'objectif, comme aujourd'hui pour les matériaux.
5. **Mesurer le taux de dons réel quand d'autres joueurs donnent.** La télémétrie actuelle suffit (collecté et donné sur 24 h et 7 j). Le 67 % d'aujourd'hui vient de ton seul test.

## 3. Branche, SHA et procédure de test

- Branche `feature/132-inventaire-monuments`. Le SHA d'intégration dans `develop` est indiqué dans le commentaire GitHub et dans le statut du superviseur.
- Nouveaux fichiers : `tools/balance/monument-tiers.js` (outil d'étude) et `test/monument-tiers-132.test.js` (3 tests : constat 13/290 = 4,4 %, catégories croissantes et proportionnelles au débit, refus de viser la base de production). `tools/balance/monument-sim.js` exporte en plus `scenarios`.
- Pour reproduire :
  `sqlite3 /home/ubuntu/Dig/server/data/dig.sqlite ".backup /tmp/c.sqlite"` puis
  `node tools/balance/monument-tiers.js /tmp/c.sqlite ~/backups/dig/<sauvegarde quotidienne d'il y a 7 jours>.sqlite`

## 4. Vérifications

- Copie de la base et sauvegarde ancienne lues en lecture seule, puis supprimées de `/tmp`.
- Tests : voir le commentaire GitHub (suite complète sans clé IA, GitHub Actions).
- Aucune donnée joueur touchée. Aucune recette, aucun réglage ni aucune décision de propriétaire modifiés.

## 5. Déploiement

**Aucun.** Rien de ce qui est servi aux joueurs n'a changé (outil hors jeu et test). Production : `f31eaea`. Changelog joueur : aucun, car c'est un outil d'étude interne.

**Test à faire en jeu** : rien de nouveau. Les recettes actives restent celles que tu testes. Classement : **Après lancement**.

## 6. Choix techniques faits seul

- Débit de la communauté = moyenne des deux semaines closes (même mesure que `monument-sim.js`). Pièces = différence de `totalCoinsEarned` avec la sauvegarde quotidienne d'il y a 7 jours, faute d'historique des pièces dans la base.
- Hypothèse d'un seul monument par catégorie, pour garder un repère simple. La règle de multiplication est donnée en recommandation 2.
- Arrondis : à 10 unités et à 1 000 pièces.

## 7. Décisions demandées au propriétaire

1. Catégories : garder les 4 proposées (7–14 j, 3–4 semaines, 1–3 mois, 4–6 mois) ? *Recommandé : oui.*
2. Règle de calibrage pour les futurs monuments : besoin = durée × débit mesuré au moment de la création × 60 %, multiplié par le nombre de monuments ouverts en même temps, sans barème fixe ? *Recommandé : oui.*
3. Plancher de la catégorie Semaine : ≥ 1 000 unités tant que la communauté compte moins de 10 joueurs actifs ? *Recommandé : oui.*
4. Objectif en pièces : l'exprimer en part des gains de la communauté (2–10 %) et le fixer seulement quand les contributions en pièces seront codées ? *Recommandé : oui.*
5. Questions précédentes toujours ouvertes : prolongation après le 31/12, boosts permanents, 2e monument en fer, badge, plafond IA pour les statues.

## 8. Restant à réaliser

- Refonte de l'interface des monuments (liste synthétique, fiche détaillée) et contributions en pièces (commentaires du 17/12 à 11:24 et 11:26) : en attente, sans démarrage demandé.
- Appliquer le calibrage choisi au prochain monument, après décision.

---

# Session du 16/12/2026 (soir) — monuments longs : recalibrage, contributeurs figés, étude des boosts permanents

Suite à la précision du propriétaire du 16/12 à 16:53 UTC ([commentaire](https://github.com/ReC82/Dig/issues/132#issuecomment-7778705197)), que la session de publication n'avait pas encore prise en compte.

## 1. État réel

**Déployé en production (SHA `5438483`) — en attente de recette.** L'inventaire et les monuments restent publics pour tous les inscrits (aucun changement de drapeau).

## 2. Résultat et changements

**Ce qui était faux dans l'estimation précédente.** L'estimation « 3 / 6 / 10 jours » supposait que 100 % de ce qui est miné était donné, et ne tenait pas compte des 3 monuments ouverts en même temps, qui se partagent la pierre et le charbon. Avec l'activité réelle et un taux de dons réaliste, les recettes d'origine prenaient environ **10 / 13 / 23 jours**. Le Père Noël de pierre n'atteignait pas 7 jours avec des joueurs très engagés (7,1 j). Le Père Noël d'or ne pouvait pas finir avant la fin de l'événement (31/12).

**Mesures réelles** (copie de la base de production du 16/12, lecture seule, `tools/balance/monument-sim.js` v2) :

| Semaine | Joueurs actifs | Blocs validés | Blocs / jour |
|---|---|---|---|
| S49 (close) | 4 | 869 | 124 |
| S50 (close) | 5 | 878 | 125 |
| S51 (en cours, 2,8 j) | 3 | 165 | 59 |

- Mélange réel des matériaux : pierre 28 %, grès 20 %, granite 12 %, charbon 10 %, fer 7 %, or 5 %, rubis 2,5 %.
- Taux de dons simulés : 40 % (prudent), 60 % (central) et 80 % (très engagé).
- Les dons de chaque matériau sont répartis entre les monuments ouverts qui en ont encore besoin.
- Aucun verrou temporel : les 3 monuments restent ouverts en même temps.

**Nouvelles recettes** (aucun don réel n'avait encore été fait, donc personne n'est lésé) :

| Monument | Avant | Après | Central (125 blocs/j, 60 %) | Très engagé (80 %) | Semaine faible (60 blocs/j, 60 %) |
|---|---|---|---|---|---|
| 🪨 Père Noël de pierre | 140 pierre + 30 grès + 10 charbon | **140 pierre + 120 grès + 30 charbon** | ≈ 10 j | ≈ 7,5 j | ≈ 21 j |
| ⚙️ Père Noël de fer | 70 fer + 30 granite + 30 charbon | **70 fer + 90 granite + 40 charbon** | ≈ 13 j | ≈ 10 j | ≈ 27 j |
| 🥇 Père Noël d'or | 90 or + 10 rubis + 60 pierre | **50 or + 20 rubis + 70 pierre** | ≈ 13 j | ≈ 10 j | ≈ 27 j |

- Les 3 monuments dépassent 7 jours dans tous les scénarios simulés.
- Au scénario central, ils finissent tous avant le 31/12.
- Si l'activité reste au niveau de cette semaine, le fer et l'or ne finiront pas avant le 31/12. Voir la question 1.

**Application en production** : par une décision unique au démarrage (`issue132-monument-recipes-v2-2026-12-16`, consignée dans `admin_config_decisions` et le journal 🎅 Monuments).
- Une recette n'est remplacée que si elle est encore exactement celle d'origine : un choix fait entre-temps dans le panel est conservé.
- La garde existante interdit toujours de descendre sous ce qui a déjà été donné.

**Contributeurs figés à l'achèvement** (pour une attribution future traçable, demandée par le propriétaire) :
- Nouvelle table `monument_completions` (ajout seul, triggers : jamais modifiée, jamais supprimée pour le réel).
- Au don qui achève un monument, le serveur fige la liste complète des contributeurs : rang, unités, part du besoin, détail par matériau, premier et dernier don.
- Monument déjà achevé sans instantané : figé au démarrage (aucun en production).
- Admin 🎅 Monuments, ligne 📊 Participation : « 🏁 Achevés » avec date et contributeurs.
- **Rien n'est attribué** : c'est la liste de référence pour les futurs boosts, une fois les valeurs décidées.

Fichiers : `server/monuments.js`, `public/admin/monuments-admin.js`, `tools/balance/monument-sim.js`, `test/inventory-monuments-132.test.js`.

## 3. SHA et procédure de test

- Branche `feature/132-inventaire-monuments`, SHA sur `develop` : `5438483`.
- `node --test test/inventory-monuments-132.test.js` : recalibrage appliqué une fois, choix du panel conservé, simulation ≥ 7 j et ≤ 15 j au central, instantané d'achèvement figé et retiré avec les dons de test.
- `node tools/balance/monument-sim.js <copie.sqlite>` : refait la mesure sur une copie de la base.

## 4. Vérifications

- **Tests locaux** : `npm test` **1484/1484** sans fichier de clé IA (HOME temporaire), sur la branche puis sur la release du SHA exact `5438483`. `test/inventory-monuments-132.test.js` : 13/13.
- **GitHub Actions** : branche [run 49878142865](https://github.com/ReC82/Dig/actions/runs/49878142865) success · develop [run 49878176305](https://github.com/ReC82/Dig/actions/runs/49878176305) success · main [run 49880906578](https://github.com/ReC82/Dig/actions/runs/49880906578) success.
- **Copie de la base de production** démarrée sur la release :
  - décision appliquée : 3 recettes remplacées, monuments toujours publics et actifs, 0 achèvement ;
  - empreintes de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` identiques.
- Non fait : essai navigateur (aucun changement d'interface joueur ; seule une ligne de texte change dans l'admin).

## 5. Impact sur les données des joueurs

- Aucune donnée joueur modifiée.
- Une table ajoutée (`monument_completions`).
- 3 lignes `monuments` mises à jour (recettes), car aucun don réel n'existait.
- Une ligne ajoutée dans `admin_config_decisions`.

## 6. Déploiement et test à faire

- **SHA déployé : `5438483`**, avance rapide de `main` depuis `1888678`.
- Sauvegarde vérifiée : `dig-20261216-200954-pre-deploy-5438483.sqlite`.
- `/api/version` = `1.0.0+5438483` sur dig.lodygames.com et dig.lodylands.com (HTTP 200).
- Journal du service : « Décision issue132-monument-recipes-v2-2026-12-16 appliquée », aucune erreur.
- `pragma quick_check` = ok ; empreintes joueurs identiques à la sauvegarde ; 0 don réel avant le changement, donc personne n'est lésé.
- **Retour arrière** : `git reset --keep 1888678` et redémarrage. Les recettes resteraient alors celles de la v2 ; elles se modifient dans 🎅 Monuments (jamais sous le déjà-donné).

**Test à faire en jeu**
1. Collection → 🎒 Inventaire → 🎅 Monuments. Le Père Noël de pierre demande 140 pierre, 120 grès et 30 charbon. Le fer demande 70 fer, 90 granite et 40 charbon. L'or demande 50 or, 20 rubis et 70 pierre.
2. Panel 🎅 Monuments : les nouvelles recettes s'affichent sur chaque carte. Le journal montre la mise à jour faite par la « décision issue132-monument-recipes-v2… ». La ligne 📊 Participation se termine par « 🏁 Aucun monument achevé ».
3. Dans quelques jours, au premier monument achevé : la ligne 🏁 liste les contributeurs figés.

Classement : **Après lancement** (contenu d'événement, non bloquant pour le MVP).

## 7. Choix techniques faits seul

- **Pas de verrou par date ni de plafond quotidien** : la durée vient seulement des quantités, comme demandé.
- **Or allégé** (90 → 50) : c'est le minerai le plus rare. Les rubis passent de 10 à 20 pour rester un vrai défi.
- **Instantané à l'achèvement plutôt qu'un calcul plus tard** : la liste est figée au moment exact de l'achèvement, à l'abri des renommages ou de dons de test.
- **Changelog joueur** : aucune nouvelle entrée. Il s'agit du calibrage de quantités d'un contenu publié le jour même, déjà annoncé par `2026-12-16-inventaire-monuments`, qui ne cite pas de quantités.

## 8. Décisions demandées au propriétaire

**A. Étude des boosts permanents des monuments achevés.** Ce sont des propositions de modalités, pas des chiffres définitifs. Rien n'est codé ni activé.

1. **Ce qui donne droit** : une « contribution significative » à un monument **achevé**.
   - Seuil relatif au besoin total, identique pour tous : par exemple ≥ 3 % du besoin, soit environ 9 unités sur 290.
   - Pas un rang : on ne réserve rien aux premiers contributeurs ni aux plus gros donneurs.
   - Une contribution plus petite (≥ 1 don) donne seulement la reconnaissance honorifique (badge, galerie).
2. **Montant plat, pas proportionnel** : chaque contributeur éligible reçoit le même boost pour ce monument.
   - Donner 10× plus ne donne pas 10× plus de boost : c'est ce qui évite l'effet boule de neige.
3. **Types proposés, sans effet sur le classement** : le classement compte les blocs détruits, donc un boost de dégâts avancerait les joueurs déjà forts.
   - Option a (recommandée) : **% de pièces** (`coins_pct` du moteur de micro-bonus #81) sur les blocs du matériau du monument (pierre/grès, fer/granite, or/rubis). Ordre de grandeur à discuter : +0,5 % à +1 % par monument.
   - Option b : **% de charges de pioche économisées** (`charge_save_pct`), même ciblage.
   - Option c, à éviter : dégâts (`damage_flat`), car ils agissent directement sur le classement et les ligues.
4. **Cumul à long terme** : les boosts des monuments s'additionnent d'un monument à l'autre et sont conservés entre saisons.
   - Ils restent sous un **plafond global « monuments »** (ordre de grandeur +3 % à +5 % de pièces au total), visible du joueur.
   - Au-delà du plafond, un monument achevé ne donne plus que l'honorifique.
5. **Ligues et nouveaux joueurs.**
   - Les ligues rapprochent déjà les joueurs de force voisine. Un boost de pièces plafonné ne change pas le rang.
   - Chaque nouveau monument est ouvert à tous avec le même seuil relatif : un nouveau joueur peut gagner le même boost dès le monument suivant.
   - Option : un nouveau monument « de rattrapage » par saison.
6. **Transparence (#133)** : chaque boost actif apparaît comme une ligne nommée, par exemple « Père Noël de pierre (achevé le …) », dans le détail du bloc et dans la fiche Pièces du HUD (#108). Un test est ajouté pour chaque nouvelle ligne.
7. **Attribution unique et traçable** : à partir de `monument_completions`, dans une table d'attributions à clé (monument, joueur).
   - Rejouer l'attribution ne crée jamais de double.
   - Chaque attribution est journalisée et peut être désactivée dans le panel.
   - Les monuments achevés pendant la bêta sont attribués **rétroactivement** dès que les valeurs sont décidées.

Pour décider : seuil (3 % ?), type (a ou b), montant par monument, plafond global. *Recommandé : a, seuil 3 %, montant plat, plafond global.*

**B. Autres questions**

1. **Fin des monuments** : prolonger la fin du 31/12 (par exemple au 17/01) si la télémétrie montre au 24/12 qu'un monument ne finira pas ? Le réglage est dans 🎅 Monuments, champ Fin. *Recommandé : oui, décider le 24/12 selon la télémétrie.*
2. Garder le 2ᵉ monument en **fer** (le catalogue n'a ni cuivre ni bronze) ? *Recommandé : oui.*
3. Badge honorifique « Bâtisseur de Noël 2026 » et statuette souvenir (propositions 1 et 2 de la session précédente) : toujours recommandés. La proposition « +1 fragment » est remplacée par l'étude des boosts permanents ci-dessus.
4. Images IA low poly des 3 statues : activer un plafond (par exemple 1 USD) ? Sinon, les icônes actuelles restent.

## 9. Éléments restant à réaliser

- Boosts permanents : code d'attribution et lignes #133, après la décision A.
- Revente des matériaux (#134) : ticket séparé.

---

# Session du 16/12/2026 — publication pour tous (GO du propriétaire)

## 1. État réel

**Déployé en production (SHA `f19f067`) — inventaire ET monuments ouverts à tous les joueurs inscrits — en attente de recette.**

Le propriétaire a écrit le 16/12 à 16:40 UTC (inventaire seul, drapeaux séparés), puis a rectifié à 16:49 UTC : « autorisation explicite de publier inventaire ET monuments pour tous les joueurs bêta après tests verts ». C'est cette rectification qui est appliquée.

## 2. Résultat et changements

**Deux drapeaux serveur indépendants** (`server/previews.js`, `server/monuments.js`)
- `inventory` gère la collecte et l'affichage de l'inventaire.
- `monuments` gère les dons et exige aussi l'accès à l'inventaire.
- Les dons sont **réels** seulement si les deux drapeaux sont publics pour le compte. Sinon ce sont des dons de **test** : stock de test de l'inventaire, ou stock de test « monuments » si l'inventaire est réel. Le vrai stock ne sert jamais aux tests, et l'inverse non plus.
- L'ancien drapeau commun `inventory_monuments` disparaît. Il n'avait jamais été activé en production : aucune ligne de réglage, aucune donnée.
- Chaque drapeau se règle séparément dans le panel → 🧪 Avant-premières (OFF / Privé / Pilote / Public avec GO). Fermer un drapeau masque la fonctionnalité **sans effacer les stocks réels**.

**Entrée joueur : Collection → 🎒 Inventaire** (`public/index.html`, `public/js/main.js`, `public/js/monuments.js`, `public/css/monuments.css`)
- C'est un 4ᵉ onglet de Collection. Il n'apparaît que si le serveur ouvre l'inventaire au compte (`GET /api/monuments/access`). Les invités ne le voient jamais.
- **Liste compacte**, sans grandes cartes : une ligne par matériau avec l'image officielle du bloc, le nom, la rareté (couleur de la palette du jeu) et la quantité.
  - Tri par défaut : **rareté décroissante** (les plus rares en haut), puis quantité.
  - Tris alternatifs : Quantité, Nom.
  - Champ de recherche affiché au-delà de 6 matériaux.
- Les sous-onglets 🎅 Monuments et 🖼️ Galerie s'affichent si le drapeau monuments est ouvert. Les dons restent volontaires : choix du matériau, quantité 1/5/10/Tout, puis Confirmer.
- Une fois publique, la fonctionnalité n'apparaît plus dans le bouton « 🧪 Aperçu » (sinon tout le monde aurait vu ce bouton).
- Petite correction : la date de fin s'affiche « jusqu'au 31 décembre » au lieu de « 1 janvier » (fin à minuit).

**Publication, appliquée une seule fois au démarrage** (`OWNER_DECISIONS` dans `server/monuments.js`, consignée dans `admin_config_decisions`)
- `inventory` et `monuments` passent en **public**, avec la note « GO public du propriétaire du 16/12/2026 » (journal `preview_audit`).
- Les 3 Pères Noël (pierre, fer, or) passent en visibilité **publique**. Ils utilisent les icônes déjà présentes (🪨 ⚙️ 🥇) : aucune image IA, aucune dépense.
- L'annonce 🔜 Bientôt n° 56 « Inventaire et monuments historiques » est **archivée**, donc restaurable dans le panel. La nouveauté du changelog prend le relais.
- La décision n'est jamais rejouée. Un réglage déjà modifié dans le panel n'est jamais écrasé.

**Collecte réelle**
- Elle démarre au premier enregistrement de chaque joueur après la mise en service.
- **Aucun rétro-crédit** : le curseur est posé sur les compteurs actuels.
- Rien du bac à sable n'est transféré.
- Le reste des règles existantes est inchangé : 1 bloc validé par le serveur = 1 matériau ; manuel, Auto-Dig et mixte comptent pareil ; coffres, blocs festifs et PvP sont exclus ; le stock est permanent entre saisons.

**Télémétrie de participation** (admin 🎅 Monuments, données réelles seulement)
- Inventaire : collecteurs, joueurs avec du stock, collecte sur 24 h et 7 j.
- Dons : donateurs (et % des collecteurs), nombre de dons et unités, sur 24 h et 7 j, par monument.

**Changelog joueur** : `server/content/changelog/2026-12-16-inventaire-monuments.json` (✨ feature, `major`, public `registered`, lien `collection`, FR/EN/NL/ES). Il est publié automatiquement 10 min après la mise en service confirmée.

**Tests datés réparés (tests uniquement)**
- 8 tests échouaient déjà sur `develop`, sans lien avec #132, parce que la date réelle a dépassé leur semaine :
  - décisions S49/S50 (#39) : saison automatique W51 ;
  - trace du bloc (#133) : bonus du jeudi.
- Ils jouent désormais leur scénario à une date figée (`test/helpers/frozen-clock.js`). Aucun code de jeu n'a changé pour ces tests.

## 3. SHA et procédure de test

- Branche `feature/132-inventaire-monuments` : `571a8b4` (tests datés), `67e1ee1` (fonctionnalité).
- **develop = `f19f067`**, déployé.
- Tests : `npm test` (dont `test/inventory-monuments-132.test.js`, 12 tests).

## 4. Vérifications effectuées

**Tests**
- `npm test` complet :
  - **1482/1482** sur la branche, sans fichier de clé IA (`HOME=$(mktemp -d)`) ;
  - **1482/1482** sur la release du SHA exact `f19f067`.
- Nouveaux tests :
  - drapeaux séparés : inventaire seul (dons et journal en 404) ; monuments en avant-première sur un inventaire réel (stock de test seulement, vrai stock intact) ; monuments sans inventaire (rien) ;
  - fermeture d'un drapeau sans remise à zéro ;
  - pas de bouton « Aperçu » une fois public ;
  - tri rareté ↓ / quantité / nom ;
  - même sauvegarde envoyée par 2 appareils = un seul crédit ;
  - décision du propriétaire unique : choix du panel respecté, annonce Bientôt archivée, aucun rétro-crédit au premier passage ;
  - télémétrie limitée au réel ;
  - route d'accès (invité, compte non listé, compte listé).
- Les tests existants restent verts : crédit unique, saison suivante, 25 dons concurrents, même clé ×5 = un débit, reset isolé avec empreintes.

**Essai navigateur** (Chromium headless, serveur de test port 3101, base de test)
- Mobile 390×844 et PC 1280×900, avec le même résultat :
  - onglet visible ;
  - ordre Rubis (épique) → Minerai d'or (rare) → peu communs → communs ;
  - tri par quantité et par nom corrects ;
  - recherche « pier » → Pierre ;
  - don de 5 pierres confirmé : don réel enregistré, stock 85 → 80 ;
  - aucun débordement horizontal, 0 erreur JS, pas de bouton Aperçu.
- Invité : onglet masqué.

**Base et production**
- **Copie de la base de production** démarrée en production (port 3122) : santé OK, version `f19f067`. Empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` **identiques** avant et après le démarrage. Décision appliquée comme prévu sur la copie, copie supprimée.
- **GitHub Actions** :
  - `develop` : run 49858439429, **success** ;
  - `main` : run 49861128867, **success**.
- Version réellement servie : `/api/version` = `1.0.0+f19f067` sur les 2 domaines.
- **Données des joueurs** : aucune suppression ni réécriture. Seules des lignes sont ajoutées (`preview_features`, `preview_audit`, `admin_config_decisions`) ; s'y ajoutent la visibilité des 3 monuments et le statut de l'annonce 56 (archivée, restaurable).

## 5. Impact sur les données des joueurs

Les comptes, sauvegardes, classements et monnaies ne sont pas touchés. L'inventaire réel commence vide pour chacun et se remplit avec les blocs validés **à partir de la mise en service**. Les dons réels sont en ajout seul (triggers) et ne peuvent pas être effacés.

## 6. Déploiement

- `main` avancé en avance rapide `c628712 → f19f067`, puis `scripts/deploy.sh` de la release.
- Sauvegarde vérifiée avant déploiement : `~/backups/dig/dig-20261216-183554-pre-deploy-f19f067.sqlite`.
- Après déploiement :
  - `https://dig.lodygames.com` et `https://dig.lodylands.com` → 200, `/api/version` = `1.0.0+f19f067` ;
  - `pragma quick_check` = ok ;
  - journal sans erreur ;
  - nombres de lignes identiques à la sauvegarde (users 8, user_saves 8, season_rankings 20…) et hachage de `users` identique ;
  - décision appliquée : `inventory` et `monuments` publics, 3 monuments publics, annonce 56 archivée.
- **Retour arrière** : `git -C /home/ubuntu/Dig reset --keep c628712` + redémarrage. Pour masquer sans rien effacer, il suffit aussi de passer `inventory` ou `monuments` en OFF dans 🧪 Avant-premières.

**Test fonctionnel à faire par le propriétaire (téléphone et PC)**
1. Ouvrir le jeu connecté (lody), puis Collection : un 4ᵉ onglet **🎒 Inventaire** apparaît.
2. L'inventaire est vide au départ : aucun rétro-crédit. Miner quelques blocs, attendre l'enregistrement (quelques secondes) et rouvrir l'onglet. Les matériaux apparaissent en liste compacte, les plus rares en haut. Essayer Quantité et Nom.
3. Aller dans **🎅 Monuments**, choisir un Père Noël et un matériau, puis « Donner » → 1/5/10/Tout → **Confirmer**. La barre de progression avance, ton stock baisse, ta part et ton rang s'affichent.
4. Vérifier sur un 2ᵉ appareil (même compte) : mêmes quantités, aucun double crédit.
5. Panel → 🎅 Monuments : ligne « 📊 Participation ». Panel → 🧪 Avant-premières : deux lignes « inventory » et « monuments », toutes deux PUBLIC.
6. Dans la cloche (après 10 min) : la nouveauté « Ton inventaire et les monuments de Noël ». L'onglet 🔜 Bientôt ne montre plus « Inventaire et monuments ».

**Classement MVP : « Après lancement »** (contenu d'engagement, non bloquant).

## 7. Choix techniques faits seul

- **Monuments exigent l'inventaire.** Un don sans inventaire n'a pas de sens ; on évite ainsi les états incohérents.
- **Dons réels seulement si les deux drapeaux sont publics.** C'est ce qui garantit qu'aucun transfert bac à sable → réel n'est possible.
- **Entrée dans Collection** plutôt qu'un nouveau bouton d'en-tête : pas d'encombrement du HUD, et c'est déjà là que vivent les objets possédés.
- **Publication par décision unique au démarrage** : les sessions n'ont pas accès au panel, et un choix du panel n'est jamais écrasé.
- **Annonce Bientôt archivée plutôt que « livrée »** : la nouveauté du changelog l'annonce déjà, on évite un doublon dans la cloche.
- **Tests datés réparés en figeant l'horloge** dans ces tests seulement, pour un `npm test` complet vert sur le SHA exact, condition du déploiement.

## 8. Décisions demandées au propriétaire

Les récompenses restent **honorifiques uniquement** : classement des contributeurs et galerie. Rien d'économique n'a été ajouté. Propositions demandées le 16/12, sans pay-to-win et sans effet boule de neige :

1. **Badge « Bâtisseur de Noël 2026 »** pour tout contributeur réel d'un monument achevé, en 3 niveaux honorifiques selon la part apportée : ≥ 1 don, ≥ 5 %, top 3 du monument. Aucun bonus. *Recommandé : oui.*
2. **Statuette souvenir** (objet de collection décoratif, un par monument achevé) pour chaque contributeur ayant donné au moins 10 unités. Sans boost, sans échange. *Recommandé : oui.*
3. **Récompense collective modeste, plate et plafonnée** : quand un monument est achevé, +1 fragment une seule fois à chaque contributeur ayant donné au moins 10 unités, soit 3 fragments au maximum pour les 3 monuments. La récompense est identique pour tous les contributeurs : elle n'est **pas** proportionnelle au volume, pour éviter l'effet boule de neige. *Recommandé : à décider (c'est de l'économie).*
4. **Décoration commune** : le Père Noël achevé visible pour tous dans la galerie et sur l'écran de minage jusqu'au 31/12. Purement visuel. *Recommandé : oui, après les images.*
5. **À éviter** : bonus de pièces ou de dégâts proportionnel aux dons (pay-to-win et boule de neige).

Questions toujours ouvertes de la session du 09/12 :
6. Garder le 2ᵉ monument en **fer** (le catalogue n'a ni cuivre ni bronze) ? *Recommandé : oui.*
7. Recettes 140/30/10 · 70/30/30 · 90/10/60 : valider, ou ajuster dans 🎅 Monuments en regardant la télémétrie ? *Recommandé : observer 3 jours.*
8. Images IA low poly des 3 statues : activer un plafond (ex. 1 USD) dans ⚙ Config → Budget IA ? Sans plafond, les icônes actuelles restent.

## 9. Éléments restant à réaliser

- Récompenses de contribution (§8), après arbitrage.
- Images des statues, si un plafond est activé.
- Revente des matériaux contre des pièces : ticket séparé #134, non bloquant.
- Remarque : sur une base **neuve**, l'annonce Bientôt de #121 est créée après la décision #132 et resterait publiée. Sans effet en production, où elle existait déjà et a été archivée.

---

# Session du 09/12/2026 — avant-première privée (historique)

## 1. État réel

**Déployé en production (SHA `7232a56`) — en attente de recette**, en avant-première privée.

La fonctionnalité reste **OFF** en production : aucun joueur ne voit rien et aucun crédit n'est fait tant que le propriétaire ne la passe pas en **🔒 Privé** pour lody (panel → 🧪 Avant-premières). Il n'y a eu aucune activation publique et aucun reset global.

## 2. Résultat et changements

**Inventaire permanent** (`server/monuments.js`)
- **Source.** L'inventaire est crédité par les blocs détruits **validés par le serveur**, type par type. Ce sont les compteurs `blocks:<id>` que les badges (#38) tiennent déjà, bornés par la profondeur retenue (#73/#118).
  - Les blocs manuels, Auto-Dig et mixtes comptent pareil : 1 bloc validé = 1 matériau, crédité une seule fois, indépendamment du classement.
  - Un coup sans bloc détruit, ou un compteur gonflé côté navigateur, ne crédite rien (testé).
- **Exclusions.**
  - Coffres et blocs festifs (#103).
  - Arène PvP (#126) : elle ne fait pas avancer la profondeur retenue, donc elle ne crédite jamais.
- **Aucun rétro-crédit.** Au premier passage, un curseur est posé sur les compteurs actuels sans rien créditer.
- **Permanent entre saisons, sans limite de stock** (testé avec un changement de saison).
- **Portées**, décidées par le serveur via `previews.access()` (#131) :
  - **Privé / pilote** : comptes listés seulement. Stock dans le bac à sable (`preview_sandbox_stock`, injection admin possible), dons dans `monument_contributions(scope='sandbox')`.
  - **Public** (après GO) : tables réelles `inventory_stock` + `inventory_ledger` et `monument_contributions(scope='real')`, en ajout seul (triggers). Le curseur repart de zéro, donc **aucun matériau de test ne passe dans le réel**.

**Dons aux monuments**, conformes à la précision impérative du 09/12 16:35
- **Aucun transfert automatique.** Le joueur choisit le monument, le matériau et la quantité, puis confirme.
- **Une transaction serveur** fait tout : contrôles, débit du stock, crédit du monument et journal du don.
- **Refus avec un code précis**, sans toucher au stock : stock insuffisant, plus que le besoin restant, matériau hors recette, monument pas ouvert / fermé / terminé, matériau déjà complet.
- **Clé de requête obligatoire.** Un renvoi (coupure réseau, double clic, 5 envois parallèles de la même clé) donne **un seul débit**. Une clé réutilisée pour un autre don est refusée.
- **Concurrence testée** : 25 dons parallèles pour 100 en stock → 14 acceptés, 98 donnés, jamais de stock négatif ni de dépassement.
- Ce qui n'est pas donné reste dans le stock pour de futurs monuments ou le village.

**Progression et reconnaissance**
- Progression globale et individuelle (ta part, ton rang), historique des dons.
- **Classement des contributeurs** séparé du classement de saison : part du besoin total apportée, puis unités, puis ancienneté.
- **Galerie permanente** des monuments achevés, avec la mention « 🏅 Tu as contribué ».
- **Aucun bonus économique.**

**Monuments de Noël 2026** (créés une seule fois, visibilité « avant-première », jamais publics par défaut)

| Monument | Recette | Jours estimés du groupe |
|---|---|---|
| Père Noël de pierre | 140 pierre + 30 grès + 10 charbon | ≈ 3 |
| Père Noël de **fer** | 70 minerai de fer + 30 granite + 30 charbon | ≈ 6 |
| Père Noël d'or | 90 minerai d'or + 10 rubis + 60 pierre | ≈ 10 |

- **Calibrage** par `tools/balance/monument-sim.js` sur une copie de la base du 09/12. Les 5 joueurs les plus actifs ont 3 008 blocs validés sur 16 jours d'activité, soit ≈ 188 blocs/jour pour le groupe (pierre 48/j, fer 12,2/j, or 9,4/j). Matériau principal = débit × jours ; accents = 10 à 30 % du débit.
- **Pas de cuivre ni de bronze** dans le catalogue réel (22 types) : le 2e monument est en fer (décision 1 ci-dessous).
- **Fenêtre** : du 01/12 au 01/01/2027 00:00 Bruxelles, comme l'événement festif #103.

**Administration** : rubrique **🎅 Monuments** (`public/admin/monuments-admin.js`)
- Bouton « ＋ Ajouter un monument ». Champs : noms, descriptions et récompense affichée en FR/EN/NL/ES, recette (matériaux du catalogue uniquement), dates, état (brouillon / actif / archivé), visibilité (avant-première / public, ce dernier exigeant « GO »), pictogramme, ordre, événement.
- Progression **TEST** et **RÉELLE** affichées séparément. Suppression possible seulement sans don réel. Une recette ne peut jamais descendre sous ce qui a déjà été donné en réel. Journal en ajout seul.
- **Image IA low poly statique** :
  - une seule génération à la fois, avec la référence de style jointe ;
  - en arrière-plan, pour éviter la coupure nginx de 60 s ;
  - **refusée tant qu'aucun plafond de dépense n'est actif** (⚙ Config → Budget IA), conformément à « aucune dépense IA nouvelle sans plafond autorisé » ;
  - l'image arrive comme **candidate** et n'apparaît dans le jeu qu'après « ✓ Valider ».
  - **Aucune image n'a été générée** pendant cette session.
- Le **reset du bac à sable** (🧪 Avant-premières, retaper la clé) efface aussi les dons de TEST : ceux du compte visé, ou tous pour l'état partagé ID 0. Tout le reste est intact (testé par empreintes).

**Joueur** (`public/js/monuments.js`, `public/css/monuments.css`)
- Dans la fiche « 🧪 Aperçu » de #131, trois onglets compacts : **🎅 Monuments** / **🎒 Inventaire** / **🖼️ Galerie**.
- Fiche de don : stock disponible, reste à construire, quantité, raccourcis **1 / 5 / 10 / Tout**, stock restant et manque après le don, bouton **Confirmer**.
- Inventaire avec les images de blocs existantes, les quantités et des filtres Tout / Terre / Pierre / Minerais / Gemmes.
- Textes en FR/EN/NL/ES. Aucun défilement horizontal à 390 px.

**Annonces**
- L'annonce 🔜 Bientôt existante « Inventaire et monuments historiques » (actualité 56, #121) est **réutilisée telle quelle** : rien de créé et aucune date promise.
- Pas d'entrée de changelog joueur ni de popup : `Changelog-joueur: aucun (avant-première privée OFF)`. L'annonce publique viendra au GO.

## 3. Branche, SHA et procédure de test

- Branche `feature/132-inventaire-monuments` (code `888031d`), intégrée dans `develop` en `7232a56`.
- Tests automatisés : `test/inventory-monuments-132.test.js` (8 tests : modules + HTTP réel + interface), plus `npm test` complet.
- Simulateur : `sqlite3 …/dig.sqlite ".backup /tmp/copie.sqlite" && node tools/balance/monument-sim.js /tmp/copie.sqlite 5`.

## 4. Vérifications

- **Tests locaux :** `npm test` complet 1466/1466 sur la branche puis sur la release du SHA exact `7232a56`. Le premier passage sur la branche a révélé un oubli dans `docs/admin-navigation.md` (rubrique manquante), corrigé avant intégration. **GitHub Actions** : runs verts sur `develop` (https://github.com/ReC82/Dig/actions/runs/48406870208) et `main` (https://github.com/ReC82/Dig/actions/runs/48406899280), sur un runner sans fichier de clé IA. Le test « sans clé IA » est donc couvert par la CI. `node scripts/check-player-changelog.js` : OK.
- **Essai navigateur** (serveur de test, base jetable), au format smartphone 390×844 et ordinateur 1280×900 : ouverture de la fiche, don de 10 pierres par le raccourci « 10 » puis confirmation, stock 57 → 47, onglet Inventaire filtrable, aucune erreur JS, aucun défilement horizontal. La rubrique admin 🎅 Monuments affiche les 3 monuments et le formulaire « Ajouter » sans erreur.
- **Données des joueurs :** migration en **ajout seul** (6 tables nouvelles, idempotentes). Aucune colonne ni ligne des tables existantes n'est modifiée. Les 3 monuments sont insérés une seule fois par slug.
- **Non vérifié :** génération d'une vraie image IA (non autorisée sans plafond), crédit réel issu d'un vrai minage en production (fonctionnalité OFF).

## 5. Déploiement

- SHA déployé : **`7232a56`**. `main` a été avancé de `4c245bf` à `7232a56` en avance rapide, sans --force.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261209-221450-pre-deploy-7232a56.sqlite`.
- Copie de la base de production démarrée en mode production (port 3122) : `/health` ok, version `1.0.0+7232a56`. Empreintes (nombre de lignes + hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues` et `player_click_tracking` **identiques** avant et après démarrage ; la copie a ensuite été supprimée.
- Après le déploiement :
  - https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+7232a56` ;
  - `journalctl` sans erreur ; `pragma quick_check` = ok ;
  - empreintes joueurs identiques à celles d'avant le déploiement ;
  - 3 monuments en avant-première, aucune fonctionnalité de préversion active, aucun curseur d'inventaire (rien n'est crédité) ; `/api/monuments` → 401 pour un invité.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 4c245bf` + redémarrage. Les tables ajoutées restent inertes.
- Note de transparence : pendant l'intégration, une branche `tmp-nothing` a été poussée par erreur puis supprimée aussitôt. Elle n'a eu aucun effet (son run CI est vert et elle n'existe plus).

### Test fonctionnel à faire par le propriétaire (recette privée lody)
1. Panel → 🧪 **Avant-premières** → « Inventaire permanent et monuments de Noël » : mode **🔒 PRIVÉ**, comptes privés `lody`, Appliquer.
2. Dans le jeu (compte lody) : le bouton **🧪 Aperçu** apparaît sur la mine → onglet **🎅 Monuments** : 3 Pères Noël (pierre, fer, or), à 0 %.
3. Mine quelques blocs (à la main ou en Auto-Dig) et attends une sauvegarde (≈ 30 s). Rouvre l'Aperçu → **🎒 Inventaire** : les matériaux des blocs **validés depuis l'ouverture** apparaissent. Rien n'est crédité pour avant, et rien n'est donné automatiquement.
4. Pour aller vite : 🧪 Avant-premières → ligne lody → « + Injecter » (ex. `pierre` 150, `gres` 30, `charbon` 10).
5. Monuments → Père Noël de pierre → **Donner** sur Pierre → choisis 10, puis **Tout** → lis « il te restera … / il manquera … » → **Confirmer**. Résultat attendu : stock débité exactement, barre de progression, « Ta part » et classement des contributeurs. Un don au-delà du stock ou du besoin restant est refusé avec un message clair.
6. Complète les 3 matériaux : le monument passe en **Achevé ✨** et apparaît dans **🖼️ Galerie** avec « 🏅 Tu as contribué ».
7. Un autre compte (non listé) ne voit ni bouton ni données (le serveur répond 404).
8. Reset : 🧪 Avant-premières → lody → **Réinitialiser** (retaper `inventory_monuments`). Ton stock et tes dons de test disparaissent ; ta vraie partie, ton classement et ta monnaie sont inchangés. Fais de même sur « (état partagé, ID 0) » si d'autres comptes pilotes ont donné.
9. Panel → **🎅 Monuments** : vérifie les recettes et les dates, puis essaie « Ajouter un monument » en brouillon. Le bouton « Générer UNE image IA » reste refusé tant qu'aucun plafond n'est activé dans ⚙ Config → Budget IA.

**Classement MVP : « Après lancement »** (contenu d'événement en avant-première, non bloquant pour le MVP public).

## 6. Choix techniques faits seul

- **Source du crédit = compteurs par type déjà validés par les badges**, plutôt qu'un nouveau comptage. Raison : un seul pipeline serveur borné par la profondeur retenue, sans double comptage ni crédit au clic ; c'est la recommandation de l'étude #52.
- **Curseur séparé par portée** (test / réel) : l'ouverture publique ne reprend jamais un stock de test et ne rétro-crédite rien.
- **Le reset du bac à sable efface aussi les dons de test.** Raison : la progression partagée est recalculée depuis les dons (aucun compteur séparé), donc elle reste toujours cohérente. Pour cela, `previews.js` a reçu un petit hook `registerSandboxHook`.
- **Contributeurs classés par part du besoin** (et non en unités brutes), comme proposé dans l'étude #82.
- **Les trois monuments sont ouverts en parallèle** ; la difficulté croissante vient des recettes. Un déblocage séquentiel reste possible plus tard.
- **Image IA** : réutilisation de la chaîne existante (`blockAi` : référence, process.js, journal des coûts, quota 24 h), en ajoutant l'exigence d'un plafond **actif**.

## 7. Décisions demandées au propriétaire

1. **2e monument : fer ou cuivre ?** Le catalogue réel n'a ni cuivre ni bronze. Options :
   - (a) garder **Père Noël de fer** (recommandé : aucun changement de gameplay) ;
   - (b) créer plus tard un bloc « minerai de cuivre » dans le catalogue (#37), puis modifier la recette depuis le panel.
2. **Recettes** (140/30/10 · 70/30/30 · 90/10/60, calibrées pour ≈ 3/6/10 jours d'activité des 5 joueurs) : à valider, ou à ajuster dans 🎅 Monuments après ta recette.
3. **Badge commémoratif** (proposé, non codé) : un badge honorifique « Bâtisseur de Noël 2026 » attribué à chaque contributeur réel d'un monument achevé, sans aucun bonus. Recommandé : oui, au moment du GO public.
4. **Image IA** : pour générer les 3 statues low poly, active d'abord un plafond (ex. 1 USD) dans ⚙ Config → Budget IA, puis clique une image à la fois et valide-la.
5. **GO public** (plus tard) : passer la fonctionnalité en public, rendre les monuments publics (« GO »), puis publier l'annonce et le changelog. Le crédit démarre alors au premier passage de chaque joueur, sans rétro-crédit.

## 8. Restant à réaliser

- Après ta recette : corrections éventuelles, puis le GO public (étape 5 ci-dessus), qui comprend changelog et annonce.
- Le badge commémoratif, si tu le valides.
- Les images IA, après activation d'un plafond.
- Extensions futures (village, équipes #82) : les tables gardent un stock générique par matériau, un journal de dons et une portée, sans rien qui les empêche.
