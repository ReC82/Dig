# Ticket #64 — Admin : catalogue et gestion complète des reliques (effets, coûts, images IA)

Lien : https://github.com/ReC82/Dig/issues/64

## Session du 04/12/2026 — #64-D : effets des reliques possédées (signalement du propriétaire du 10/11 14:19)

### 1. État réel

**Déployé en production (SHA `104ab86`, 04/12 15:10 Bruxelles) — en attente de recette.** Correctif `470a977` (branche `feature/64-reliques-admin`), intégré dans `develop` par la fusion `104ab86`.

Classement : **Bloquant MVP public** (progression des bêta-testeurs : l'Auto-Dig s'arrêtait dès que le joueur quittait la Mine).

### 2. Signalement

Commentaire https://github.com/ReC82/Dig/issues/64#issuecomment-6769731108 : « Mon boost autodig du moteur antique (et les autres ?) ne semble plus fonctionner ». Reliques du propriétaire : Œil du mineur niv.4, Cœur d'or niv.2, Aimant, Lentille, Griffe et Moteur antique niv.1. Demande : audit chiffré des six effets, cause/SHA, correctif déployé pour tous, aucun changement de barème ni de données, test simple de 2 min.

### 3. Audit

**Données réelles (copie en lecture seule de la base de production, supprimée ensuite).**
- Le compte du propriétaire a bien les niveaux de la capture. Ses améliorations sont pioche 4 et **Auto-Dig 0**. Ses dégâts auto viennent donc **uniquement** du Moteur antique : 2 dégâts/s.
- Catalogue publié : v1 (04/11, conversion à l'identique) et **v2 publiée le 10/11 à 13:07 UTC**. La v2 diffère de la v1 **uniquement par les images** de 5 reliques. Effets, valeurs, coûts et niveaux sont identiques aux valeurs d'origine (`public/js/relics.js`). Le catalogue #64 **n'est pas la cause**.
- Serveur : les 500 dernières sauvegardes du compte (13/11 → 04/12) ont toutes été acceptées sans écrêtage (profondeur déclarée = acceptée, budget anti-bot et PV exacts jamais inférieurs). Le budget anti-bot inclut les maxima des reliques (Œil 5 et Moteur 5). L'anti-bot **ne rejette pas** les bonus.
- Indice décisif : le 04/12 de 12:03 à 13:00 UTC, le compte a envoyé une sauvegarde toutes les 12 s à 2 min, sans **aucun bloc auto détruit**. Or 2 dégâts/s auraient dû casser plusieurs blocs. La dernière sauvegarde contient un bloc à **0 PV** (pierre 66 PV, 43 m) alors que la profondeur est déjà 44 m. Le bloc était cassé, mais le bloc suivant n'est jamais apparu.

**Cause (reproduite dans Chromium, puis corrigée).** Quand un bloc est cassé, le jeu attend la fin de l'animation de casse (`animationend`) pour faire apparaître le suivant. Pendant ce temps, `blockAnimating` vaut vrai et l'Auto-Dig ne frappe pas. Depuis **#26 (`a537305`, 30/10)**, la vue Mine est réellement masquée (`display:none`) quand le joueur ouvre Collection, Améliorations, Boutique, Saison, etc. Avant #26, elle restait affichée par erreur sous les autres onglets. Une animation n'est pas jouée dans une vue masquée, donc `animationend` n'arrivait jamais. **L'Auto-Dig se figeait après un seul bloc** et ne reprenait qu'au retour sur la Mine. Même chose quand la page est en arrière-plan. Le cas touche surtout le joueur qui va regarder ses reliques en laissant tourner l'Auto-Dig. C'est une régression de #26, antérieure au catalogue #64. Les cinq autres reliques n'étaient pas touchées.

**Règle préexistante confirmée (non inventée)** : le Moteur antique **ne demande pas** de débloquer l'Auto-Dig. Ses dégâts s'ajoutent au niveau d'Auto-Dig, même au niveau 0 (`Upgrades.getAutoDigDamage()`). La carte Auto-Dig du joueur affiche déjà « 2 dégâts/s » au niveau 0. Les gains hors ligne utilisent la même valeur.

### 4. Mesures chiffrées (Chromium réel, serveur de test isolé, PC 1280×900 et mobile 390×844)

Niveaux de la capture, pioche 4, Auto-Dig 0. Le même parcours est joué sans relique puis avec les reliques (`test/e2e/relic-effects-64d.e2e.js`).

| Relique (niveau) | Attendu | Observé sans relique | Observé avec | Avant correctif |
|---|---|---|---|---|
| Œil du mineur (4) | coup = 4 + 8 = 12 PV | 4 | **12** | 12 (OK) |
| Cœur d'or (2) | bloc de récompense 100 → +130 | +100 | **+130** | OK |
| Aimant à éclats (1) | coffre « fragments » +1 (mine et boutique) | 1 → 1 | **1 → 2** | OK |
| Lentille fissurée (1) | chance ×1,20 | ×1,00 | **×1,20** | OK |
| Griffe d'obsidienne (1) | même bloc à 44 m : PV × 0,9 (arrondi sup.) | PV pleins | **−10 %** | OK |
| Moteur antique (1), vue Mine | 2 dégâts/s → ≈ 20 en 10 s | 0 | **20 en 10,0 s** | OK |
| Moteur antique (1), joueur dans Collection | l'Auto-Dig continue | — | **+3 / +4 blocs en 10 s** | **+1 bloc puis figé (ÉCHEC)** |
| F5 (reprise de partie) | 12 dégâts, 2/s, ×1,3, ×1,2, −10 %, +1 | — | **identiques** | OK |

Avant correctif, sur le même code : 4 échecs (Auto-Dig figé ×2 et lisibilité ×2). Après correctif : **40/40 OK**, 0 erreur JS.

### 5. Changements réalisés

- `public/js/main.js` : nouvelle fonction `_onBlockAnimEnd(ms, cb)`. Elle déclenche la suite une seule fois, à la fin de l'animation du bloc lui-même **ou au plus tard après 600 ms** (casse) ou 700 ms (apparition). Elle est utilisée pour le bloc normal, le coffre (sa fenêtre s'ouvre comme avant) et l'apparition. L'écouteur est retiré après usage. Les animations des éléments enfants sont ignorées. Quand la Mine est affichée, rien ne change à l'écran.
- `public/css/style.css` + `main.js` (point 6) : les boutons « Débloquer » et « Améliorer » désactivés ne sont plus à 22 % d'opacité. Ils ont un fond neutre, un texte clair (contraste ≈ 9:1) et une bordure pointillée, et restent désactivés. « (manque n) » est lisible : orange clair, gras, opacité 1. Le motif apparaît aussi en info-bulle et dans le libellé d'accessibilité.
- Tests : `test/relic-effects-64d.test.js` (5 tests : filet de minuterie, appel unique, durées CSS, absence de `animationend` seul, six bonus aux niveaux de la capture) et `test/e2e/relic-effects-64d.e2e.js` (40 contrôles PC et mobile).
- **Aucun** changement de barème, niveau, coût, fragment, objet, catalogue ou historique de joueur. Aucune migration. Aucune correction rétroactive : les blocs non cassés pendant le gel ne sont pas crédités.

### 6. Test fonctionnel à faire par le propriétaire (≈ 2 min, téléphone ou PC, ton compte, sans admin)

1. Jeu → recharger (Ctrl+F5 sur PC, fermer/rouvrir sur téléphone). Mine : sans toucher le bloc, la barre de PV baisse de **2 PV par seconde**. C'est le Moteur antique seul, puisque ton Auto-Dig est au niveau 0. Améliorations → carte Auto-Dig : « 2 dégâts/s ».
2. Noter la **profondeur** (m). Aller dans 📦 Collection → Reliques et y rester **2 minutes** sans toucher au jeu.
3. Revenir à la Mine. **Attendu** : la profondeur a augmenté (≈ 240 dégâts en 2 min, soit 1 à 3 blocs selon leurs PV) et un nouveau bloc est en cours. Avant le correctif, elle n'avançait que d'un bloc au plus.
4. Collection → Reliques : les boutons « Améliorer » sans assez de fragments sont gris mais lisibles, avec « (manque n) » en orange clair.

### 6 bis. Vérifications et déploiement

- `npm test` : 1082/1082 (worktree du ticket, puis release sur le SHA exact `104ab86`, sans relance).
- e2e `test/e2e/relic-effects-64d.e2e.js` sur serveur de test isolé (base de test, port 3101) : 40/40 OK PC + mobile ; sur l'ancien code, 4 ÉCHECS (Auto-Dig figé, lisibilité).
- Copie de la base de prod démarrée avec la release (port 3122) : `/health` ok, version `1.0.0+104ab86`, catalogue de reliques v2 servi ; empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant/après ; copie supprimée.
- `main` avancé `8c6ee98` → `104ab86` (avance rapide) ; `scripts/deploy.sh` de la release : sauvegarde vérifiée `~/backups/dig/dig-20261204-151051-pre-deploy-104ab86.sqlite`, santé + version OK, sans `npm ci` (lock inchangé).
- Après déploiement : dig.lodygames.com et dig.lodylands.com → 200 et `1.0.0+104ab86` ; journal sans erreur ; `quick_check` ok ; empreintes joueurs = sauvegarde pré-déploiement ; Chromium 1280/390 sur la prod : page chargée, nouveau code présent, 0 erreur JS (aucune partie jouée en prod).
- Retour arrière immédiat possible : `git -C /home/ubuntu/Dig reset --keep 8c6ee98` + `sudo systemctl restart dig` (aucune migration, aucune donnée touchée).
- Impact données joueurs : aucun (code client seulement).

### 7. Choix techniques faits seul

- Un filet de minuterie plutôt qu'un saut d'animation quand la Mine est cachée. C'est la correction minimale : un seul chemin de code, et un rendu identique quand la Mine est affichée. 600/700 ms dépassent les animations de 0,35/0,4 s ; avec la réduction des mouvements, la durée est la même.
- Un coffre cassé par l'Auto-Dig pendant que le joueur est sur un autre onglet ouvre sa fenêtre « Récupérer » comme avant #26. Le jeu attend ce clic, comme sur la Mine.
- Pas de nouvel indicateur dans l'interface : la carte Auto-Dig au niveau 0 et la baisse des PV suffisent à mesurer la contribution du Moteur.

### 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire. (Question facultative toujours ouverte : 👁 en couleur via U+FE0F, sans objet maintenant que des images de reliques sont publiées depuis la v2.)

### 9. Restant

- #64 : publication contrôlée, retour arrière et garde-fous des effets (recette admin) restent à recetter. Ce lot ne les a pas touchés.
- Page en arrière-plan sur téléphone : le navigateur suspend la page et ses minuteries. Les gains hors ligne prennent alors le relais au retour (inchangé).


## Session du 10/11/2026 (après-midi) — recette #64-B : « Actuelle en jeu » de l'Atelier

### 1. État réel

**Déployé en production (SHA `05fb3d6`), en attente de recette.** Commit du correctif : `71635c9` (branche `feature/64-reliques-admin`). Il est intégré dans `develop` par la fusion `05fb3d6`.

Classement : **Après lancement** (outil d'administration). Le jeu n'a pas changé : aucune image de relique n'est publiée, et l'économie n'a pas bougé.

### 2. Retour du propriétaire (10/11, 12:30 UTC)

#64-B est **validé pour la navigation**. Le lien Reliques → Atelier ouvre la bonne fiche et la proposition est conservée. Ce parcours n'est pas redemandé.

Défaut signalé : la vignette « Actuelle en jeu » de l'Atelier (un « œil stylisé blanc sur carreau bleu ») ne semblait pas être l'icône réellement utilisée. Le propriétaire avait donc l'impression de devoir générer une image.

### 3. Audit : source exacte de l'icône des 6 reliques

Le jeu (`public/js/main.js`, carte de la relique) affiche `def.image` s'il existe, sinon l'emoji `def.icon`. Il lit le **catalogue publié** (`GET /api/relics/catalog`, version 1), jamais le brouillon. La liste Admin → Reliques utilise la même règle (image, sinon emoji).

| Relique | Servi aux joueurs (prod, 10/11) | Image publiée | Proposition IA dans l'Atelier |
|---|---|---|---|
| Œil du mineur | emoji 👁 | aucune | 1 (08/11) |
| Cœur d'or | emoji 💛 | aucune | 1 (08/11) |
| Aimant à éclats | emoji 🧲 | aucune | 1 (08/11) |
| Lentille fissurée | emoji 🔭 | aucune | 1 (09/11) |
| Griffe d'obsidienne | emoji 🖤 | aucune | 1 (09/11) |
| Moteur ancien | emoji ⚗️ | aucune | aucune |

Les images IA des 08 et 09/11 étaient dans le brouillon. Celui-ci a été **abandonné le 10/11 à 12:23 UTC** (recette #64-A) : aucune n'a jamais été en jeu.

**Cause du « carreau bleu »** : 👁 (U+1F441) n'a pas de présentation emoji par défaut. Sans sélecteur de variante, beaucoup de navigateurs le dessinent comme un **pictogramme monochrome blanc** (reproduit dans Chromium). L'Atelier le montrait à 88 px sur la vignette ardoise (#374151), d'où l'« œil blanc sur carreau bleu ». Dans le jeu, c'est le même caractère, dans une carte de 2,2rem. Sur un même appareil, le rendu est identique, seuls la taille et le fond changent.

**Défaut générique corrigé au passage** : la vignette « Actuelle » utilisait l'image du **brouillon** quand il y en avait une. Une image non publiée pouvait donc passer pour l'icône « actuelle ». Cela concerne aussi les blocs, objets de collection, missions, badges et objets d'événement. Les pictogrammes d'interface et les coffres (#66/#67) indiquaient déjà « pictogramme d'origine » ou « image appliquée » : rien n'a changé pour eux, rien à renvoyer vers #67.

### 4. Changements réalisés

- `public/admin/admin.js` :
  - `icLiveSrc()` : « Actuelle en jeu » vient du catalogue **publié** (blocs : bibliothèque v1 à défaut).
  - Légende explicite : « Actuelle en jeu : pictogramme d'origine 👁 (emoji, aucune image publiée) » ou « Actuelle en jeu (image publiée) ».
  - Une image du brouillon non publiée apparaît à part : « Dans le brouillon, pas encore en jeu — publication dans 🔮 Reliques ».
  - **Aperçu à la taille réelle du jeu** pour les reliques : carte identique à `.relic-card` (emoji 2,2rem ou image 40 × 40, police du jeu), en version actuelle et avec la proposition. Une phrase explique que l'emoji est dessiné par la police de l'appareil, comme dans le jeu.
  - Sans image publiée : « ✓ Icône actuelle conservée — aucune génération nécessaire… ». Le message rappelle que « Conserver cette image » ne remplit que le brouillon et que seule « Publier » dans 🔮 Reliques met l'image en jeu.
  - Après « Conserver », le bouton « Ouvrir l'onglet » mène à **🔮 Reliques** (🎯 Missions pour une mission). Avant, il menait à tort vers 📿 Collections.
  - « ← Retour à la fiche de la relique » affiche un message de repli si le catalogue ou la relique est introuvable, au lieu de ne rien faire.
- `public/admin/admin.css` : styles de la carte d'aperçu (`.ic-game-relic`).
- Tests : `test/relic-studio-64b.test.js` (4 tests) et l'essai navigateur `test/e2e/relic-studio-64b.e2e.js` (PC 1280×900 et smartphone 390×844).

### 5. Vérifications

- `npm test` complet : **1053/1053** dans le worktree du ticket, puis à nouveau sur le SHA exact `05fb3d6` (release).
- Essai navigateur sur une copie de la base de production (serveur de test, port 3101, `DIG_AI_FAKE=1`), PC et smartphone :
  1. « Œil du mineur » affiche « Actuelle en jeu » = 👁 sans image, la carte du jeu à 35,2 px et le message « aucune génération nécessaire ».
  2. « Conserver » écrit le brouillon seulement. Le catalogue public n'a pas d'image et « Actuelle en jeu » reste 👁. La vignette « Dans le brouillon » et le bouton « Ouvrir l'onglet 🔮 Reliques » apparaissent.
  3. « Retour à la fiche de la relique » ouvre la fiche avec l'image du brouillon.
  4. Aucun appel IA, aucune publication (version 1), aucune erreur JavaScript.
- Copie de la base de prod démarrée avec le SHA de la release : empreintes `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` identiques avant et après. Copie supprimée.
- **Non vérifié** : le rendu sur l'appareil Windows du propriétaire. La couleur de 👁 dépend de la police du système.

### 6. Déploiement

- Déployé : `05fb3d6`. Version précédente : `ab547b2`. Sauvegarde vérifiée : `~/backups/dig/dig-20261110-140235-pre-deploy-05fb3d6.sqlite`.
- Après déploiement : les deux domaines répondent 200 avec `1.0.0+05fb3d6`, `pragma quick_check` = ok, aucune erreur dans le journal, empreintes joueurs identiques à la sauvegarde. Le panel sert `admin.js?v=1.0.0+05fb3d6`.
- Retour arrière : `git -C /home/ubuntu/Dig reset --keep ab547b2` puis `sudo systemctl restart dig` (aucune migration).
- Aucune génération IA n'était en cours au moment du redémarrage (dernière génération terminée à 12:55 UTC).

**Test fonctionnel à faire par le propriétaire (recette courte #64-C)** :
1. Recharger le panel (Ctrl+F5). Ouvrir Admin → 🔮 Reliques → Œil du mineur, puis « 🎨 Générer / Refaire dans Icônes ».
2. Attendu :
   - la vignette de gauche s'intitule « Actuelle en jeu : pictogramme d'origine 👁 (emoji, aucune image publiée) » ;
   - sous la comparaison, « Taille réelle dans le jeu » montre la carte « En jeu aujourd'hui » (👁) et la carte « Avec cette proposition » ;
   - le message « ✓ Icône actuelle conservée — aucune génération nécessaire » est affiché.
3. Dans le jeu, sur le même ordinateur : Collection → Reliques. L'œil de la carte « Œil du mineur » doit avoir le même aspect que la carte « En jeu aujourd'hui » de l'Atelier (couleur ou blanc selon Windows).
4. Facultatif : « ✓ Conserver cette image » → le bouton proposé est « Ouvrir l'onglet 🔮 Reliques ». « Actuelle en jeu » reste 👁. Abandonner ensuite le brouillon dans 🔮 Reliques (rien n'est publié).

### 7. Choix techniques faits seul

- La source « en jeu » est le catalogue publié, comme dans le jeu. Je n'ai pas fait de capture d'écran serveur : un emoji est dessiné par l'appareil qui l'affiche. La carte d'aperçu reproduit donc la carte du jeu dans le navigateur du propriétaire, ce qui est la représentation la plus fidèle possible.
- Je n'ai pas ajouté de sélecteur de variante emoji (U+FE0F) à 👁, ni dans le jeu ni dans l'Atelier : cela changerait le visuel servi aux joueurs. C'est une décision visuelle du propriétaire.
- La correction « image du brouillon ≠ actuelle en jeu » s'applique à toutes les familles à catalogue, parce que la cause est commune. Le message « aucune génération nécessaire » ne concerne que les catalogues à brouillon (blocs, reliques, missions, collections).

### 8. Décisions demandées au propriétaire

1. (Facultatif, visuel) Faut-il afficher 👁 en couleur partout (ajout du sélecteur emoji U+FE0F à l'icône de l'Œil du mineur, dans le jeu et l'admin) ? Recommandation : non pour l'instant. Si une image IA est publiée plus tard, elle remplacera l'emoji.

### 9. Reste à faire sur #64

Ces points restent à démontrer :
- publication contrôlée d'une version ;
- retour arrière d'une version publiée ;
- garde-fous des effets (plafonds anti-bot) en recette réelle.

Rien n'a été publié dans cette session.

## Session du 04/11/2026 (soir)

### 1. État réel

**Intégré dans `develop` (`6916fd0`), non déployé.** Le passage complet des tests de la release a échoué sur un test sans lien avec #64, que je pense instable : `gem-ledger` « achats simultanés depuis 4 processus » (détails au § 6). Les règles de déploiement n'admettent une relance que pour `rate-limit`, donc je n'ai pas déployé. Sur le même SHA, la suite complète a réussi dans le worktree d'intégration (652/652). Ce test isolé passe aussi 3 fois sur 3. La migration a été testée sur une copie de la base de production, sans perte.

Classement : **Après lancement** (outil d'administration). Il ne bloque pas le MVP public : le jeu reste identique tant que rien n'est publié.

### 2. Audit préalable : formules du moteur

- Avant ce ticket, le catalogue n'existait que dans le client (`public/js/relics.js`, `DEFS`). Le serveur n'en connaissait qu'une copie partielle : le bonus de l'Aimant à éclats dans `server/economy.js`, pour la boutique de coffres. L'anti-bot (#25) suppose au maximum +10 dégâts/clic (Œil), +14 dégâts auto/s (Moteur) et 50 % de réduction de PV (Griffe).
- Les six effets sont réellement calculés par `Relics.applyBonuses()` :

| Effet | Calcul dans le jeu |
|---|---|
| Dégâts par clic (`damage_flat`) | clic = niveau de pioche + bonus |
| Pièces (`coins_pct`) | pièces × (1 + 0,3 × Sac) × (1 + bonus) |
| Fragments des coffres (`relic_fragment_bonus`) | fragments du coffre + bonus (calcul serveur pour la boutique) |
| Chance / blocs rares (`luck_pct`) | poids rare/épique/légendaire × (1 + 0,10 × Chance + bonus) |
| PV des blocs (`hp_reduction`) | PV × (1 − réduction), réduction totale plafonnée à 90 % |
| Auto-dig (`autodig_bonus`) | dégâts auto/s = niveau d'Auto-Dig + bonus |

- **Écart constaté, non corrigé (hors périmètre)** : les textes `relic.<id>.bonus` de `i18n.js` (« +25% pièces », « +3 dégâts auto/sec »…) ne correspondent pas aux valeurs réelles (Cœur d'or niveau 1 = +15 %). Ces textes ne sont **affichés nulle part** : le jeu calcule le bonus avec `relic.bonus_types.*`. Rien de visible pour les joueurs ; à nettoyer avec #24.
- Les « règles d'obtention » sont documentées dans la fiche (déblocage puis amélioration contre des fragments, issus des coffres minés et de la boutique de coffres ; les reliques sont permanentes). Elles ne sont **pas paramétrables** : un tel champ n'aurait aucun effet réel dans le moteur (exigence du ticket).

### 3. Changements réalisés

- **`server/relicCatalog.js`** (nouveau), sur le modèle du catalogue de blocs #37 :
  - tables ajoutées uniquement : `relic_catalog_versions` et `relic_catalog_audit` (en ajout seul, protégées par des triggers), `relic_catalog_draft` ;
  - **version 1 = les six reliques à l'identique**, relues dans `relics.js` (coûts, niveaux, effets, icônes) et `i18n.js` (noms et descriptions FR/EN/NL/ES) ;
  - validation côté serveur :
    - seuls les 6 effets réels sont acceptés, avec des bornes par niveau ;
    - les bonus ne peuvent pas baisser d'un niveau au suivant ;
    - plafonds anti-bot sur la somme des reliques d'un même effet (dégâts/clic ≤ 10, auto ≤ 14, PV ≤ 50 %) ;
    - le bonus de fragments est réservé à l'Aimant à éclats (le serveur le calcule par son niveau) ;
    - de 1 à 10 niveaux, et le nombre de niveaux ne peut jamais baisser (niveaux possédés) ;
    - une relique publiée ne peut pas être supprimée, seulement archivée ;
    - une image ne peut venir que de l'atelier (`/media/icons/…`) ;
  - cycle complet : brouillon, écarts champ par champ, **publication explicite** (note, contrôle de version périmée), abandon, annulation par relique, **retour arrière** (republie une version antérieure : les reliques ajoutées depuis sont archivées, le nombre de niveaux ne baisse jamais), journal ;
  - détenteurs par relique et par niveau, lus dans les sauvegardes cloud (lecture seule).
- **Routes** :
  - `GET /api/relics/catalog` (public) ;
  - `GET /api/admin/relics`, `PUT|DELETE /api/admin/relics/draft/relics/:id`, `POST …/:id/revert`, `DELETE /api/admin/relics/draft`, `POST /api/admin/relics/publish`, `POST /api/admin/relics/rollback`, `GET /api/admin/relics/audit` (admin).
- **Jeu** (`public/js/relics.js`, `main.js`) : le jeu lit le catalogue publié et le garde en cache, comme le catalogue de blocs. Nom et description viennent du catalogue, avec repli sur les traductions intégrées ; l'image s'affiche si elle existe. Une relique archivée reste visible pour ses détenteurs, garde son bonus, mais ne se débloque ni ne s'améliore plus. Elle est masquée pour les autres joueurs. Le bonus d'un niveau au-delà du maximum est borné (aucun bonus perdu).
- **Serveur** (`economy.js`, `chestShop.js`) : le bonus de l'Aimant à éclats (fragments des coffres achetés) suit le catalogue publié. Le serveur repasse sur les valeurs d'origine si le catalogue n'est pas initialisé.
- **Atelier d'icônes (#40)**, étendu sans être recréé : nouvelle famille « Reliques » (`relic:<id>`), consigne par défaut tirée du nom et de la description EN. « Conserver » écrit l'image dans le **brouillon** des reliques (jamais publiée directement). Bouton « ← Retour à la fiche de la relique ».
- **Admin → 🔮 Reliques** (`index.html`, `admin.js`, `admin.css`) :
  - liste compacte (visuel, nom et identifiant, effet, niveaux, coûts, bonus niveau 1 → max, détenteurs, état), recherche et filtre par état ;
  - bouton « ＋ Ajouter une relique » ;
  - carte « Brouillon non publié » (tableau avant/après, erreurs, avertissements, « Publier… », « Abandonner le brouillon ») ;
  - versions publiées avec « Revenir à cette version… » ; journal ;
  - **fiche**, avec une langue à la fois (FR/EN/NL/ES, pastilles ●/◐/○) :
    - identifiant stable (non modifiable après création), case active/archivée ;
    - emoji, image, « 🎨 Générer / Refaire dans Icônes », « Revenir à l'emoji » ;
    - effet documenté (calcul, bornes, plafond anti-bot) ; tableau des niveaux : coût, bonus total, fragments cumulés, détenteurs ;
    - **aperçu réel « niveau actuel → suivant »**, calculé avec les formules du moteur et une valeur de référence modifiable (ex. Cœur d'or niveau 0 → 1 : 100 → 115 pièces, déblocage pour 8 fragments) ;
    - comparaison avec la version en vigueur ;
    - section repliée « Règles d'obtention et calcul ».
  - Fiche protégée contre la perte de saisies (#61). Responsive PC et 390 px.

Fichiers : `server/relicCatalog.js` (nouveau), `server/index.js`, `server/economy.js`, `server/chestShop.js`, `server/iconStudio.js`, `public/js/relics.js`, `public/js/main.js`, `public/admin/{index.html,admin.js,admin.css}`, `test/relic-catalog.test.js` (nouveau), `test/i18n-languages.test.js` (le module `relicCatalog` est ajouté au contrôle du registre de langues).

### 4. SHA, branche et procédure de test

- Branche `feature/64-reliques-admin` (`b18f899`), intégrée dans **`develop` `6916fd0`**.
- Tests automatisés : `npm test` puis `node --test test/relic-catalog.test.js` (6 tests). Ils couvrent :
  - la version 1 identique au client ;
  - la validation (bornes, plafonds anti-bot, suppression et baisse de niveaux refusées) ;
  - **le scénario de recette** (modifier Cœur d'or dans un brouillon puis l'abandonner : catalogue public inchangé) ;
  - la publication, le refus d'une version périmée, le retour arrière et le journal en ajout seul ;
  - le bonus serveur de l'Aimant qui suit la publication ;
  - côté client : catalogue appliqué, relique archivée sans perte, catalogue invalide refusé ;
  - les routes HTTP (401 sans session admin, cible `relic:` de l'atelier sans aucune génération).

### 5. Vérifications effectuées

- `npm test` sur la branche : 651/652. Le seul échec venait de `i18n-languages` (liste de langues codée en dur) ; c'est corrigé, et ce test passe ensuite avec `relic-catalog`.
- `npm test` sur `develop` `6916fd0` (worktree d'intégration) : **652/652**.
- Release `6916fd0` : 651/652 (`gem-ledger`, voir § 6).
- Chromium headless, PC 1280×900 et smartphone 390×844, serveur de test (port 3101, base de test) :
  - 6 reliques listées ;
  - fiche Cœur d'or : aperçu « 100 → 115 pièces, déblocage pour 8 fragments » ;
  - bonus du niveau 1 passé de 15 à 20 → la comparaison s'affiche, et Échap demande confirmation ;
  - enregistrement dans le brouillon, puis tableau avant/après ;
  - abandon du brouillon : catalogue public toujours en version 1, valeurs [0,15…1] ;
  - « Générer / Refaire dans Icônes » ouvre l'atelier sur « Aimant à éclats », avec le bouton de retour ;
  - jeu : catalogue chargé en version 1, 6 reliques, affichage identique.
  - Aucune erreur JavaScript ; seuls des 401/404 attendus, avant la connexion admin.
- **Copie de la base de production** (release `6916fd0`, `NODE_ENV=production`, port 3122) :
  - `/health` ok, `/api/version` = `1.0.0+6916fd0`, catalogue en version 1 identique ;
  - empreintes (nombre de lignes et hachage) de `users`, `user_saves`, `season_rankings`, `seasons`, `leagues`, `player_click_tracking` **identiques** avant et après le démarrage ;
  - 3 tables `relic_catalog_*` ajoutées ; copie supprimée ensuite.
- **Impact sur les données des joueurs : aucun.** Les niveaux de reliques, les fragments et les sauvegardes ne sont ni lus en écriture ni modifiés. La version 1 reproduit exactement les valeurs actuelles.
- Non fait : aucune génération d'image (aucune dépense) ; rien n'a été publié.

### 6. Déploiement

**Non déployé.** Lors du passage complet des tests de la release `6916fd0`, un seul échec : `test/gem-ledger.test.js` « achats simultanés depuis 4 processus : jamais plus que le solde ». Les 6 achats attendus ont réussi, mais au moins un refus n'était pas « insufficient ». C'est très probablement un verrou SQLite entre les 4 processus, sur une machine chargée par l'installation et les tests. Ce test ne touche ni les reliques ni le code modifié ; il a réussi 3 fois sur 3 en relance isolée et dans le passage complet de `develop` au même SHA. La règle « tout autre échec que `rate-limit` bloque le déploiement » s'applique, comme pour #37 le 02/11. Production inchangée : `5a32746`.

Ce qui est prêt pour le prochain déploiement : migration testée sur une copie de production (empreintes identiques), retour arrière immédiat possible (code seul ; les 3 tables ajoutées sont ignorées par l'ancien code).

**Test fonctionnel à faire par le propriétaire, après déploiement** (5 min, ne rien publier) :
1. /admin/ (Ctrl+F5) → onglet **🔮 Reliques** : 6 reliques. Cœur d'or : coûts `8 / 18 / 35 / 55 / 80`, bonus `+15 % → +100 %`, colonne « Détenteurs ».
2. Cliquer **Cœur d'or** : les valeurs correspondent au jeu (Collection → Reliques). Aperçu « Niveau actuel » → choisir votre niveau : bonus actuel → suivant et coût.
3. Remplacer le bonus du niveau 1 par `20`, puis « Enregistrer dans le brouillon » : la carte « 📝 Brouillon non publié » montre `+15 % … → +20 % …`. Dans le jeu (recharger) : **rien n'a changé**.
4. « Abandonner le brouillon » → confirmer : la carte disparaît, la version 1 reste en vigueur, journal « brouillon abandonné ».
5. Facultatif : fiche → « 🎨 Générer / Refaire dans Icônes » ouvre l'atelier sur la relique (aucune génération sans clic sur Générer), avec « ← Retour à la fiche de la relique ».

### 7. Choix techniques faits seul

- Même architecture que les blocs (#37) : versions en ajout seul, brouillon unique, publication et retour arrière. C'est le modèle déjà validé dans le panel, et il garantit l'audit.
- Les reliques publiées sont **archivées, jamais supprimées**, et le nombre de niveaux ne baisse jamais : aucun niveau possédé ne devient invalide.
- Une relique archivée garde son bonus pour ses détenteurs (aucune perte de progression) mais ne se débloque ni ne s'améliore plus.
- Les plafonds anti-bot sont imposés par la validation, au lieu de faire évoluer l'anti-bot (#25) : un bonus plus fort serait une décision économique et de sécurité à part.
- Le bonus de fragments est réservé à l'Aimant à éclats : le serveur, la fenêtre des chances et le calcul des coffres raisonnent sur ce seul niveau.
- Les règles d'obtention ne sont pas paramétrables (documentées seulement) : un champ sans effet réel est exclu par le ticket.
- Aucun appel IA depuis l'onglet Reliques : l'image passe par l'atelier existant (une image par clic, budget de ⚙ Config).

### 8. Décisions demandées au propriétaire

Aucune décision utilisateur nécessaire pour cette étape. Rien n'est publié : toute modification de coût, de bonus ou d'image reste dans un brouillon jusqu'à votre « Publier… ».

### 9. Reste à réaliser

- **Déploiement de `6916fd0`** (ou du SHA `develop` suivant) dès qu'un passage complet des tests de la release réussit.
- Fiabiliser `test/gem-ledger.test.js` (attente du verrou SQLite, ou motif d'erreur affiché dans l'assertion). Le corriger relève de #49 / #17, pas de ce ticket.
- Plus tard, si souhaité : des bonus au-delà des plafonds anti-bot exigeraient de faire évoluer l'anti-bot (#25) avec le catalogue ; de nouveaux types d'effet exigeraient du code moteur.
- Nettoyer les textes `relic.<id>.bonus` inutilisés et faux dans `i18n.js` (#24).
