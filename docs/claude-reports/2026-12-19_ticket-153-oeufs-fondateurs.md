# Ticket #153 — Ouverture de la découverte : Édition fondatrice, 20 œufs, avant S52

- Ticket : #153 « [P1 urgent] #135 — ouverture découverte édition fondatrice 20 œufs avant S52 » — https://github.com/ReC82/Dig/issues/153
- Session DIGORCH du 19/12/2026 (GO du propriétaire du 19/12 12:25, compléments 12:34 — visuels et talent de production — et 12:36 — bonus de minage).
- Ticket parent : #135 (œufs fossilisés, incubation), rapport `2026-12-17_ticket-135-oeufs-incubation.md`.

## 1. État réel

**Déployé en production (SHA 64316eb, 19/12/2026 17:09 Bruxelles, 19/12/2026) — drop réel ACTIF pour tous les inscrits, en attente de ta recette.**

## 2. Résultat et changements réalisés

### Ce que voient les joueurs

- **Chasse ouverte** : sous **250 m (inclus)**, un **diamant** cassé **à la main** peut cacher l'un des **20 œufs numérotés** de l'**Édition fondatrice** (espèce **Lithor**), **un seul par joueur**. Ni l'Auto-Dig (connecté ou hors ligne), ni les bombes, ni les runes, ni les blocs mixtes finis par l'Auto-Dig ne comptent. **Aucun rétro-drop** : le premier enregistrement après la mise en service pose seulement le point de départ de chaque joueur.
- À la découverte : toast + fenêtre « Œuf fossilisé découvert ! » (n° x / 20), visuel **définitif** de l'œuf ; l'œuf est rangé dans Collection → 🎒 Inventaire → 🥚 Objets spéciaux (pas d'incubateur requis) et conservé d'une saison à l'autre (jamais supprimé).
- Onglet 🥚 Objets spéciaux : nouvelle ligne de **règle de la chasse** (palier, matériau, œufs encore à trouver « r / 20 », 1 par joueur) — **la probabilité n'est jamais affichée**.
- Nouveauté joueur : `server/content/changelog/2026-12-19-oeufs-fossilises-fondateurs.json` (majeure, inscrits, lien Collection, FR/EN/NL/ES) avec `"replacesSoon": "oeufs-creatures"` → l'annonce Bientôt des œufs est archivée à la publication (10 min après la mise en service).

### Matériau choisi : diamant (audit du 19/12 sur une copie de la base)

| Candidat (≥ 250 m) | Rareté | Poids | Dès | Blocs validés en base (tous joueurs) |
|---|---|---|---|---|
| **Diamant** | légendaire | **1** (≈ 0,44 % des blocs à 250 m, ≈ 0,5–1 % avec la Chance) | **120 m** | 24 (3 joueurs) |
| Émeraude | légendaire | 2 | 70 m | 44 |
| Saphir / améthyste / fer météorique / cristal ancien | épique / légendaire | 2,5 / 2 / 1 / 0,6 | 330 / 520 / 650 / 800 m | 12 / 3 / 0 / 0 |

Le diamant est le matériau **naturel** le plus rare **déjà disponible dès le palier de 250 m** (les plus rares n'apparaissent qu'à 330–800 m, que presque personne n'atteint : seul un compte a dépassé 520 m cette saison). Population réelle : 8 comptes, 3 actifs cette saison, 1 à 2 joueurs au-delà de 250 m par semaine.

### Taux exact : 10 % par diamant éligible (`chancePerMillion = 100000`)

Diamant éligible = bloc de diamant **naturel**, fini d'un **coup manuel** non suspect, **validé par le serveur** (blocs manuels validés + blocs de diamant validés par les badges #38) et au-delà du palier. Soit ≈ **1 œuf pour ~1 700 blocs manuels au-delà de 250 m** par joueur.

Simulation Monte-Carlo (2 000 tirages par cas, diamant ≈ 0,6 % des blocs, 1 œuf max par joueur) :

| Scénario | 1er œuf (médiane / 90 %) | 10e œuf | 20e œuf | Émis en 1 an |
|---|---|---|---|---|
| Calme (2 mineurs > 250 m : 40 et 10 blocs/j) | 24 j / 78 j | — | — | 2 (= nombre de joueurs) |
| **Challenge S52 (6 mineurs : 120, 80, 60, 40, 40, 20 blocs/j)** | **4 j / 11 j** | — | — | 6 |
| Croissance (25 mineurs, 40 blocs/j) | 2 j / 4 j | 20 j | **63 j** | 20 |

Hypothèses : blocs/jour = blocs cassés à la main **au-delà de 250 m** ; limite 1 par joueur → **l'édition ne peut s'épuiser qu'avec 20 joueurs différents** qui atteignent 250 m. Comparaison : 5 % → 1er œuf ≈ 7 j au challenge, 20e ≈ 4 mois ; 25 % → 1er œuf ≈ 2 j, 20e ≈ 25 j (trop rapide si la population grandit). Réglable à tout moment dans le panel (🥚 → Drop : probabilité, matériau ciblé).

### Serveur (atomique, unicité, persistance)

- `server/creatures.js` : réglage `drop.materialId` (matériau naturel publié, ou vide = tous les blocs éligibles comme avant) ; la chance devient alors **par bloc de ce matériau** (plafond relevé à 1 000 000 par million) ; curseurs par matériau (colonnes **ajoutées** `mat_id`, `last_mat_hand`, `last_mat_valid` de `creature_cursors`) ; changement de matériau = nouveau point de départ (aucun rattrapage).
- Règle : `min(blocs éligibles #135, diamants naturels finis à la main (compteur du jeu), diamants validés par le serveur)`. Tirage, quota minage, plafond 20, limite 1 par joueur et numérotation dans **une seule transaction** (mises à jour conditionnelles existantes `issued < quota`) ; testé : 20 joueurs → numéros 1 à 20 uniques, le 21e n'obtient rien, aucun joueur avec 2 œufs.
- Provenance de l'œuf : matériau, profondeur validée, palier, saison, blocs éligibles.
- Client (`public/js/main.js`, `save.js`, `gameState.js`) : compteur de saison `handFinalByType` = blocs **naturels** finis d'un coup manuel (un bloc transformé par une rune en est exclu ; la bombe ne passe jamais par ce chemin).

### Décision du propriétaire appliquée une fois (`admin_config_decisions` id `issue153-founding-eggs-open-2026-12-19`)

1. Édition fondatrice : **20 = 20 minage / 0 classement / 0 VIP / 0 événement** (remplace 10/4/3/3 pour cette édition uniquement) — appliqué seulement parce qu'**aucun œuf réel n'existait** (vérifié dans la transaction : 0 œuf, 0 émis).
2. Talents de Lithor ajoutés à la fiche (inactifs, voir ci-dessous).
3. Visuels définitifs importés dans l'atelier d'icônes (asset + appel facturé + événements « generated / validated / applied ») et appliqués.
4. Fiche Lithor **publiée** (visuels définitifs), édition **active** (palier 250 m conservé), drop **activé** : diamant, 10 %, 1 par joueur, tous les inscrits.
Chaque étape respecte l'existant : jamais rejouée ; un OFF du panel n'est jamais réactivé ; quotas inchangés si un œuf existait.

### Visuels définitifs (API payante autorisée par le GO 12:34, limitée à ces deux images)

| Visuel | Fichier | Modèle | Coût | Référence |
|---|---|---|---|---|
| Lithor (créature) | `art/creatures/lithor/creature-f7b646c48b54d846.webp` | `gpt-image-2.5-sunburst` (pipeline OpenAI Images de l'atelier, disponibilité vérifiée par l'appel réel) | 0,0822 USD | style « pierre C » |
| Œuf fossilisé | `art/creatures/lithor/oeuf-b1210bef9741a00b.webp` | idem | 0,0744 USD | **image de la créature** |

- **2 appels au total, 0,1566 USD**, une image par appel, aucun échec, aucune boucle, aucun autre asset ; journalisés dans le registre local de dépense (`source admin-icons`) et, en production, dans `icon_studio_calls` (visibles dans 🎨 Atelier → `creature:lithor`). Provenance complète (prompt, modèle, usage, contrôles de marges/lisibilité) : `art/creatures/lithor/provenance.json`.
- Contrôle qualité : contrôles automatiques de l'atelier passés (marges, fond transparent, lisibilité) ; contrôle visuel : quadrupède de pierre gris-brun, crête de cristaux d'ambre lumineux, yeux ambrés ; œuf de roche facettée gris-brun aux fissures d'ambre lumineuses — mêmes matières, cohérent avec la fiche.
- Fournisseur : pipeline image classique de Dig (OpenAI Images) ; Claude n'a pas de génération d'image native ; « Astra » n'a pas été utilisé (aucun accès ni documentation vérifiée dans cet environnement : je ne l'invente pas).

### Talents de Lithor (préparés, sans effet avant éclosion)

- **Production — « Sécrétion d'ambre »** : une fois éclos, Lithor sécrète par les cristaux de son dos une résine minérale qui durcit en **ambre lithique** (« Résine minérale sécrétée par Lithor, tiède et lumineuse. Les anciens mineurs s'en servaient pour graver des runes et préparer des élixirs. »). Ressource **exclusive et persistante** inscrite au **catalogue générique des ressources** (#142 : source `creatures`, utilisable dans de futures recettes ; jamais un matériau de minage, ni revente, ni rune). **Aucune recette ni rendement imposé** ; production effective seulement après éclosion + interface dédiée.
- **Minage — « Affinité minérale »** : **+1 dégât additif par coup manuel** sur **Pierre** (réglable dans le catalogue : un seul matériau naturel, 0 à +5), jamais multiplié par d'autres bonus, jamais pour l'Auto-Dig, coup émoussé de la pioche respecté, aucun effet PvP ni classement. Fonction pure `miningTalentBonus` testée (Pierre +1, autre matériau 0, Auto-Dig 0, avant éclosion 0).
- Économie : +1 sur Pierre (12 PV de base, 5 pièces) n'accélère que le matériau le plus commun d'environ un coup sur dix à faible niveau, et devient négligeable quand la pioche progresse ; aucun effet sur les gemmes ni le classement.
- Affichage : fiche de la créature (Statistiques · Compétences) avec « bientôt actif ». **Moteur non branché** (aucune créature réelle ne peut éclore : l'incubation reste en avant-première privée) → branchement du bonus dans le calcul des dégâts et le détail par bloc (#133), et production d'ambre : à faire dans le lot créatures #135 (proposition ci-dessous).

### Panel

🥚 Œufs fossilisés et créatures → Drop : nouveau champ **« Matériau ciblé (#153) »** ; probabilité jusqu'à 1 000 000 par million ; le bandeau indique « par bloc de diamant ». Audit bêta (`scripts/beta-flags-audit.js`) : textes mis à jour.

## 3. SHA, branche et procédure de test

- Branche `feature/153-oeufs-fondateurs`, commit `70b0ab2` ; `develop` : **`64316eb`** (fusion `--no-ff`).
- `test/creatures-153.test.js` (8 tests) : audit diamant ; règle du matériau (bombe/rune/Auto-Dig absents du compteur manuel, diamant non validé, sous palier) ; décision unique (quotas, talents, visuels servis par `/media/icons`, 2 appels journalisés, référence créature → œuf, drop diamant 10 %, idempotence, OFF jamais rejoué, œuf existant → drop/fiche inchangés) ; tirage 10 % (0,0999 gagne, 0,1 perd), pas de rétro-drop, 1 par joueur, palier 250 m inclus, œuf jamais supprimé ; quota 20 atomique (numéros 1–20, 21e joueur rien) ; vue joueur sans probabilité ; talents (+1 Pierre après éclosion seulement, ressource au catalogue, matériau réglable, activation non forçable) ; branchements client/panel ; changelog `replacesSoon`.

## 4. Vérifications effectuées

- `npm test` sans fichier de clé IA (`HOME=$(mktemp -d)`) : branche **1710/1710** ; release au SHA exact `64316eb` : **1710/1710** (aucun nouveau passage ; un premier essai avait été faussé par deux exécutions simultanées de la suite dans le même dossier, relancé seul).
- GitHub Actions : `develop` `64316eb` → **success** (https://github.com/ReC82/Dig/actions/runs/50506161102) ; `main` : en cours à la rédaction (https://github.com/ReC82/Dig/actions/runs/50509232785).
- `node scripts/check-player-changelog.js` : 65 entrées valides.
- Copie de la base de production démarrée avec la release (port 3122) : `/health` ok, version `64316eb`, décision appliquée (quotas 20/0/0/0, talents, 2 visuels, fiche publiée, édition active, drop diamant 100000 epoch 1), `/media/icons/f7b646c48b54d846.webp` → 200 `image/webp` ; empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant/après ; `quick_check` ok ; copie supprimée.
- Production après déploiement : https://dig.lodygames.com et https://dig.lodylands.com → 200, `/api/version` = `1.0.0+64316eb`, visuel de l'œuf servi (200) ; journal : décision appliquée, aucune erreur ; `quick_check` ok ; empreintes joueurs **identiques** à la sauvegarde pré-déploiement ; réglages lus en base : drop ON diamant 100000 epoch 1, édition active, fiche publiée ; navigateur headless 390×844 et 1280×900 : 0 erreur JavaScript, compteur `handFinalByType` présent.
- Non vérifié : un vrai œuf trouvé en jeu (aléatoire) ; affichage de la règle dans un vrai navigateur connecté (contrôlé par tests de chaîne et de la vue serveur).
- Données joueurs : aucune donnée réécrite ; colonnes ajoutées ; seules les tables des créatures (édition, fiche, réglages) et de l'atelier (2 images ajoutées) changent.

## 5. Déploiement

- **SHA déployé : `64316eb`** (19/12 17:09, `scripts/deploy.sh` de la release ; `f9af2a2` → `64316eb`, `npm ci` inutile, lock inchangé).
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261219-170957-pre-deploy-64316eb.sqlite`.
- Retour arrière : couper le drop dans le panel (🥚 → Drop : décocher, aucun GO requis ; jamais réactivé automatiquement) ; ou code : `git -C /home/ubuntu/Dig reset --keep f9af2a2` + `sudo systemctl restart dig` (colonnes ajoutées seulement ; les éventuels œufs trouvés restent, jamais supprimés).
- Changelog joueur : `2026-12-19-oeufs-fossilises-fondateurs` (publié 10 min après la mise en service) ; Bientôt : `oeufs-creatures` livrée (`replacesSoon`).
- Drapeaux (`scripts/beta-flags-audit.js`) : avant « Drop réel des œufs : OFF » → après « ON, tous les inscrits » ; avant-première `creatures` (incubation) inchangée : privée `lody` (exception documentée).

### Test fonctionnel à faire par le propriétaire (≈ 10 min)

1. Panel → 🎅 Monuments → **🥚 Œufs fossilisés et créatures** : bandeau « drop réel : ACTIVÉ (100000 / million par bloc de diamant, édition fondatrice, tous les inscrits) » ; Édition fondatrice **active**, 0/20, quotas 20 minage ; Lithor « publiée » avec ses deux images (🎨 Atelier → `creature:lithor` : 2 appels, 0,16 USD).
2. Jeu, compte joueur ordinaire : Collection → 🎒 Inventaire → **🥚 Objets spéciaux** → ligne « Sous 250 m, un bloc de 💎 Diamant cassé à la main peut cacher un œuf fossilisé de l'Édition fondatrice : encore 20 / 20 à découvrir, 1 par joueur… ».
3. 🔔 Nouveautés (≈ 10 min après la mise en service) : « Chasse aux œufs fossilisés : 20 œufs de Lithor à découvrir » ; l'annonce Bientôt « œufs » disparaît.
4. En minant à la main sous 250 m : à chaque diamant, 1 chance sur 10 → fenêtre « Œuf fossilisé découvert ! » avec l'image de l'œuf, n° x / 20 ; ensuite plus aucun œuf pour ce compte. Auto-Dig, bombe ou rune : jamais.

Classement : **Après lancement** (contenu, ne bloque pas le MVP) — urgent pour le challenge S52 du 21/12.

## 6. Choix techniques faits seul

- **Diamant** plutôt qu'émeraude (2× plus fréquente) ou saphir/améthyste (hors de portée sous 330–520 m) : seul matériau à la fois très rare, naturel et accessible dès le palier.
- **10 %** : premier œuf probable pendant la semaine du challenge (≈ 4 j) sans épuiser l'édition en quelques jours si la population grandit (≈ 2 mois à 25 mineurs).
- Contrôle croisé **client × serveur** pour le matériau (le serveur ne connaît pas le type de chaque bloc) : le compteur manuel par matériau du jeu est borné par les diamants validés serveur (badges #38) et par les blocs manuels validés au-delà du palier. Limite : un diamant cassé à la main sous 250 m et un bloc ≥ 250 m dans la **même** sauvegarde pourraient compter (sauvegardes à chaque bloc : risque marginal, conservateur sinon).
- Visuels livrés comme **fichiers versionnés + import au démarrage** dans l'atelier (la base de production n'est jamais écrite hors `deploy.sh`) : les images, coûts et événements apparaissent dans l'atelier comme une génération normale.
- Ressource « ambre lithique » enregistrée comme **source du catalogue générique** (pas un matériau) : utilisable plus tard dans des recettes, sans toucher runes, bombes, revente ni Auto-Dig.
- `active: false` imposé pour les talents (non forçable depuis le panel) tant que le moteur n'est pas branché.

## 7. Décisions demandées au propriétaire

Aucune décision bloquante. Points ouverts (non bloquants) :
1. **Taux** : 10 % par diamant éligible appliqué ; à ajuster dans le panel si tu veux un rythme différent (5 % = plus lent, 25 % = plus rapide).
2. **Branchement des talents** (bonus +1 Pierre dans le calcul des dégâts et le détail par bloc ; production d'ambre lithique) : à faire avec l'incubation publique (#135) — recommandation : ticket dédié au moment où l'incubation s'ouvre.

## 8. Reste à réaliser

- Moteur des talents après éclosion (dégâts + production), avec l'incubation publique (#135).
- Canaux classement / VIP / événement : sans objet pour cette édition (20 = minage) ; disponibles pour les éditions suivantes.

---

## Session du 20/12/2026 — retour du propriétaire (capture 20/12 13:06)

> « f_creatures encore visible via Avant-premières, sandbox vide. Vérifier état réel des œufs et retirer accès sandbox côté
> joueur conformément #139, sans activer fonctionnalités non autorisées ni affecter inventaires réels. »

### 1. État réel

**Déployé en production (SHA d0c9462) — en attente de ta recette.** (Voir « Déploiement » ci-dessous pour les contrôles.)

### 2. Accès bac à sable côté joueur — déjà retiré (#139, 91dd41d, 20/12 15:18)

La session #139 a traité la même capture une heure plus tôt (commit 2279d4c, déployé 91dd41d) :
bouton « 🧪 Aperçu » et fiche « f_creatures / bac à sable » supprimés du client (`public/js/previews.js` retiré),
`GET /api/previews` renvoie une liste vide, `GET /api/previews/:key` → 404 ; décision unique
`issue139-creatures-preview-off-2026-12-20` : drapeau `creatures` private [compte propriétaire] → **off**, listes vidées.
Contrôlé ce jour sur les deux domaines : `/js/previews.js` → 404, la page d'accueil ne le référence plus.
Rien n'est refait dans ce ticket. Panel admin des avant-premières et bacs à sable inchangés (admin seulement).

### 3. État réel des œufs (base de production, lecture seule, 20/12 ~15:40)

| Élément | Valeur |
|---|---|
| Édition fondatrice | `active`, plafond 20, palier 250 m, espèce Lithor publiée |
| Quotas | minage 20 (émis **0**) ; classement / événement / VIP / admin 0 |
| Drop réel | activé, diamant, 10 %, 1 par joueur, public « tous les inscrits » (réglé hors drapeau d'avant-première → **non affecté** par le OFF #139) |
| Œufs réels / incubations / créatures | **0 / 0 / 0** — aucun inventaire réel touché |
| Joueurs ayant enregistré une partie depuis l'ouverture (19/12 17:09) | **1** (compte propriétaire) — aucun diamant fini à la main depuis l'ouverture dans sa sauvegarde |
| Vue joueur | onglet 🥚 Objets spéciaux toujours visible pour les inscrits (accès « découverte » `viewAccess`, indépendant du drapeau) ; incubation inaccessible (non autorisée) |

### 4. Défaut trouvé et corrigé : le premier diamant fini à la main n'était jamais tiré

En vérifiant l'état réel, le curseur du seul joueur actif montrait `last_mat_hand = NULL`. Cause : le client ne crée la
clé `diamant` dans `handFinalByType` qu'au premier diamant fini à la main ; le serveur lisait alors `null`, enregistrait
`null`, et à la sauvegarde suivante le passage `null → 1` donnait un delta de **0**. Le tout premier diamant éligible de
chaque joueur (dans la saison) était donc perdu pour le tirage. Impact réel : aucun (aucun diamant éligible n'avait encore
été cassé à la main), mais au S52 chaque joueur aurait perdu sa première chance.

- `server/creatures.js` `_handOf` : table présente + matériau absent = **0** ; table absente (ancien client) ou valeur
  invalide = `null` (rien n'est compté, prudence inchangée). Toujours borné par les diamants **validés par le serveur**
  (badges) et par les blocs manuels validés au-delà du palier : aucun moyen d'obtenir plus de tirages qu'avant.
- Test : `test/creatures-153.test.js` « premier diamant fini à la main compté… » (+ ancien client sans table : rien).
- Changelog joueur : `server/content/changelog/2026-12-20-oeufs-premier-diamant.json` (fix, mineure, inscrits).
- Bientôt : aucune annonce (l'annonce `oeufs-creatures` est déjà remplacée par la nouveauté du 19/12).

### 5. Tests

- Branche (= arbre de `develop` d0c9462) : `HOME=$(mktemp -d) npm test` **1788/1788**.
- `node --test test/creatures-153.test.js` 9/9 ; `node scripts/check-player-changelog.js` : 79 entrées valides.
- Release au SHA exact d0c9462 : `npm test` **1788/1788**.

### Déploiement

- `main` avancé 91dd41d → **d0c9462** (avance rapide), `scripts/deploy.sh` de la release : OK 20/12 16:05:50 Bruxelles.
- Sauvegarde pré-déploiement vérifiée : `~/backups/dig/dig-20261220-160547-pre-deploy-d0c9462.sqlite`.
- Copie de la base démarrée (port 3122) : santé ok, version d0c9462, empreintes des 6 tables joueurs identiques avant/après, quick_check ok.
- Après déploiement : 2 domaines 200 + `/api/version` = `1.0.0+d0c9462` ; journal sans erreur ; `quick_check` ok ;
  comptes de lignes identiques à la sauvegarde ; 0 œuf, drop toujours actif, drapeau `creatures` toujours `off` ;
  navigateur 390×844 et 1280×900 : 0 erreur JS, aucun bouton 🧪 / « Avant-premières ».
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep 91dd41d` + `sudo systemctl restart dig` (aucune migration).

### 6. Test fonctionnel à faire par le propriétaire

1. Sur téléphone, recharger Dig : aucun bouton 🧪 sur l'écran de minage ; Collection → 🎒 Inventaire → 🥚 Objets
   spéciaux affiche la règle de la chasse avec « 20 / 20 » restants.
2. Sous 250 m, casser **à la main** un diamant : à chaque diamant, 10 % de chance (une fenêtre « Œuf fossilisé
   découvert ! » n° x / 20). Le **premier** diamant compte désormais.

Classement : **Après lancement** (contenu bêta), urgent pour S52.

### 7. Décisions demandées

Aucune décision utilisateur nécessaire.

### 8. API IA

Aucun appel IA.

## Session du 24/12/2026 — GO prioritaire : tous les matériaux légendaires (commentaire du propriétaire du 24/12 14:28)

### 1. État réel

**Déployé en production (SHA b71acf2, 24/12/2026 17:14 Bruxelles ; règle active depuis 8a0694d à 16:50) — en attente de ta recette.**

### 2. Résultat et changements

Demande : remplacer le déclencheur « diamant seul » par **tous les matériaux de rareté légendaire du catalogue**, 10 % par bloc
éligible, sans réduire les chances existantes, en gardant le palier 250 m, le quota 20, 1 par joueur, les exclusions et l'atomicité.

- **Règle en service** (vérifiée dans la base de production après le déploiement) : `materialId = diamant` **+** `materialRarity = legendaire`
  → ensemble = **émeraude, diamant, fer météorique, cristal ancien** (catalogue publié). Chance 100 000 / million (10 %) par bloc,
  1 par joueur, édition fondatrice 20 œufs minage, palier 250 m inclus, public « inscrits » : **inchangés**. 0 / 20 œufs émis au moment du déploiement.
- **Effet attendu** (catalogue publié, Chance 0) : part des blocs éligibles 250–650 m **×3** (diamant 0,43 % → légendaires 1,28 % des blocs),
  ×4 vers 700 m, ×4,6 à 900 m. À 300 m : ≈ 1 bloc légendaire tous les 80 blocs, donc ≈ 1 œuf pour ~780 blocs cassés à la main (contre ~2 300 avant).
- **Diamant conservé** même s'il était reclassé un jour (union du matériau explicite et de la rareté) ; un nouveau matériau légendaire publié au catalogue entre automatiquement dans l'ensemble.
- **Exclusions inchangées** : seuls les blocs NATURELS finis d'un coup manuel (compteur client par matériau, ni rune ni bombe) ET validés par le serveur (badges `blocks:<matériau>`) ET au-delà du palier ET manuels validés (jamais l'Auto-Dig ni un bloc mixte) comptent ; le plus petit des quatre l'emporte. Quota, plafond et limite par joueur vérifiés dans la même transaction.
- **Transition** : le curseur de chaque joueur passe de « diamant » à l'ensemble ; la première sauvegarde après la mise en service repose le point de départ (aucun rétro-drop, au plus quelques secondes de jeu non comptées), les suivantes comptent normalement (testé).
- **Panel** (Créatures → Drop) : nouveau choix « + rareté ciblée » à côté du matériau ; la ligne d'état affiche l'ensemble résolu.
- **Textes joueurs** FR/EN/NL/ES : la règle de la chasse (🥚 Objets spéciaux) dit « chaque bloc légendaire (💚 Émeraude, 💎 Diamant, ☄ Fer météorique, 🔮 Cristal ancien) cassé à la main… » ; la ligne du bestiaire « ⛏️ Bloc légendaire 💚💎☄🔮 cassé à la main dès 250 m… ». Correction au passage : les blocs d'origine sans nom au catalogue (émeraude, diamant) s'affichaient par leur identifiant brut (« diamant ») → nom traduit du jeu.
- Décision unique `issue153-legendary-materials-2026-12-24` (admin_config_decisions, kind `legendary153`) : appliquée seulement si le panel n'a pas changé le matériau depuis #153 ; n'active rien (un OFF du panel resterait OFF) ; jamais rejouée.
- Fichiers : `server/creatures.js`, `public/js/creatures.js`, `public/admin/creatures-admin.js`, `public/admin/index.html`, `test/creatures-153-legendaires.test.js` (6 tests), `server/content/changelog/2026-12-24-oeufs-tous-legendaires.json`.

### 3. SHA, branche, procédure de test

- Branche `feature/153-oeufs-legendaires` (3d190c2, 6641540) ; `develop` : 8a0694d puis **b71acf2** ; `main` = b71acf2.
- `NODE_ENV=test node --test test/creatures-153-legendaires.test.js test/creatures-153.test.js` ; `npm test`.

### 4. Vérifications

- **Tests locaux** : branche `HOME=$(mktemp -d) npm test` (sans clé IA) 1848/1848 ; releases au SHA exact 8a0694d 1848/1848 et b71acf2 1848/1848 ; tests créatures 57/57 ; `check-player-changelog` OK (86 entrées).
- **GitHub Actions** : develop 8a0694d success (https://github.com/ReC82/Dig/actions/runs/51614067953), develop b71acf2 success (https://github.com/ReC82/Dig/actions/runs/51619813556), main b71acf2 success (https://github.com/ReC82/Dig/actions/runs/51622596893), develop 75f29e7 (rapport) success (https://github.com/ReC82/Dig/actions/runs/51622773148).
- **Copie de la base de production** (deux fois) : démarrage en production sur la copie, décision appliquée (ensemble des 4 légendaires), empreintes users / user_saves / season_rankings / seasons / leagues / player_click_tracking / creature_eggs identiques avant/après, quick_check ok, copie supprimée.
- **Production** : 2 domaines 200, `/api/version` = `1.0.0+b71acf2`, journal sans erreur, quick_check ok, empreintes identiques à la sauvegarde pré-déploiement, 0 erreur JS à 390 et 1280 (accueil).
- **Recette UX** (serveur de test, compte inscrit neuf, captures 320 / 390 / PC + EN 390) : règle lisible sans débordement de page, 0 erreur JS, noms traduits, pas de nouveau bouton ni texte long par défaut (une ligne de règle remplacée). Non tenu (préexistant, hors périmètre) : à 320 px la rangée d'onglets Inventaire/Monuments/Galerie/Objets spéciaux/Créatures défile horizontalement et décale le contenu quand on touche un onglet hors écran. Bestiaire : ligne vérifiée par test, pas capturée.
- **Non vérifié** : un vrai œuf trouvé en production sur une émeraude (dépend du hasard, 10 %).

### 5. Déploiement

- 8a0694d (16:50, sauvegarde `dig-20261224-165003-pre-deploy-8a0694d.sqlite`) puis b71acf2 (17:14, sauvegarde `dig-20261224-171441-pre-deploy-b71acf2.sqlite`), vérifiées par `deploy.sh`. Retour arrière : `git -C /home/ubuntu/Dig reset --keep 2bc0862` + redémarrage ; ou, sans redéployer, panel Créatures → Drop → « + rareté ciblée » = aucune (retour au diamant seul).
- **Test à faire en jeu** : 1) Collection → 🎒 Inventaire → 🥚 Objets spéciaux : la règle cite les 4 blocs légendaires, « encore 20 / 20 ». 2) Sous 250 m, casse à la main une **émeraude** (plus fréquente que le diamant) : environ 1 chance sur 10 d'obtenir l'œuf n° x / 20 (toast + fenêtre). 3) Une émeraude cassée par une bombe, une rune ou l'Auto-Dig ne doit jamais donner d'œuf. 4) Cloche → Quoi de neuf : « Œufs fossilisés : tous les blocs légendaires comptent » (publiée 10 min après la mise en service).
- Classement : **Après lancement** (contenu bêta, non bloquant MVP).

### 6. Choix techniques faits seul

- Ensemble dynamique (rareté du catalogue publié) plutôt qu'une liste figée : suit le catalogue, comme demandé (« tous les matériaux de rareté légendaire du catalogue »). Compteurs sommés sur l'ensemble et clé d'ensemble dans le curseur existant : aucune migration de schéma.
- Coffres et blocs festifs exclus (déjà hors du catalogue des matériaux). Barème inchangé (10 %), donc aucun réglage nouveau à justifier.
- Bientôt : aucune annonce à créer ni à retirer (la fonctionnalité est active ; l'annonce des œufs a été livrée le 19/12). #164 (popups illustrées) n'est pas livré : aucune annonce #164 à actualiser ; l'entrée du changelog suffit.
- `beta-flags-audit` non relancé : aucun drapeau ni liste restreinte modifié (seule la règle de matériau du drop).
- API IA : **aucun appel IA** (image réutilisée : `/assets/news/v1/oeuf-lithor-256.webp`).

### 7. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. (Option si c'est encore trop rare : monter la chance au panel, ou baisser le palier — décision à toi, non faite.)

### 8. Reste à réaliser

- Rien sur ce point. Suggestion hors périmètre : rangée d'onglets de l'inventaire à 320 px (à grouper avec l'audit UX #139).
